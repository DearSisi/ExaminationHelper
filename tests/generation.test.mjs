import test from "node:test";
import assert from "node:assert/strict";
import {prebuiltAppConfig} from "../docs/llm.mjs";
import {generate, buildRequest, modelConfig, modelId, failureMessage} from "../docs/generation.mjs";
import planner from "../docs/plan.js";
import mock from "./fake.cjs";

const file = {role:"material",name:"课件",pages:[{label:"第 1 页", text:"计算命中率是多少？"}]};
const job = {role:"instruction", preferences:"只用中文", schema:{}};
function engine(...answers) {
  return {resetChat(){}, chat:{completions:{async create(req) {
    assert.equal(req.extra_body.enable_thinking,false);
    assert.match(req.messages[0].content,/English/);
    const next=answers.shift();
    assert.ok(next);
    return {choices:[{finish_reason:"stop",message:{content:"<think>\n\n</think>\n\n"+JSON.stringify(next)}}]};
  }}}};
}

test("Use the pinned 2B snapshot, with native stop tokens and the matching WebGPU library",()=>{
  const [m]=modelConfig(prebuiltAppConfig).model_list;
  assert.equal(modelId,"Qwen3.5-2B-q4f32_1-MLC");
  assert.match(m.model,/\/resolve\/d835e5c41aa56174d915e8a3940cde599d3f5a30\/$/);
  assert.ok(m.model_lib.includes("Qwen3.5-2B-q4f32_1"));
  assert.deepEqual(m.overrides.conv_config.stop_token_ids,[248046,248044]);
});
test("Every agent gets English output instructions. The preference rewrite respects edits",async()=>{
  for(const draft of [undefined,"Study definitions first."]){
    const plan=planner.build([file,{...file,role:"syllabus"}],"十分钟",draft);
    await planner.run(plan,{async generate(r){
      const request=buildRequest(r);
      assert.match(request.messages[0].content,/English only/);
      if(r.role==="instruction")assert.equal(JSON.parse(request.messages[1].content).preferences,draft||"十分钟");
      return mock.generate(r);
    }});
  }
});
test("Translate only non-English fields, retaining citations and formulas",async()=>{
  const answer=await generate(engine({questions:[{source:"C1",question:"计算",answer:"π × 2"}]},
    {english0:"Calculate the circumference."}),{role:"final",schema:{}});
  assert.deepEqual(answer.questions,[{source:"C1",question:"Calculate the circumference.",answer:"π × 2"}]);
  await assert.rejects(generate(engine({text:"中文"},{english0:"还是中文"}),job),/non-English/);
});
test("Bind translated quotations to their source part and block invented quotations",async()=>{
  const plan=planner.build([file]);
  const sample={concept:"Cache",example:file.pages[0].text,solution:"Divide hits by total requests.",variant:"Try 3/5.",variantAnswer:"60%",question:"Try 1/2.",answer:"50%"};
  const run=example=>planner.run(plan,{generate:r=>r.role==="study"?
    generate(engine({...sample,example},{english0:"Calculate the hit rate."}),r):mock.generate(r)});
  const result=await run(sample.example);
  assert.equal(result.notes[0].example,"Translation (P1): Calculate the hit rate.");
  assert.equal((await run("虚构的题目")).notes[0].example,"");
  assert.equal((await run("Translation (P3): Invented")).notes[0].variant,"");
});

function scripted(reply) {
  const calls=[];
  return {calls, resetChat(){},chat:{completions:{async create(req) {
    calls.push(req);
    const {reason="stop", content, usage}=reply(req,calls.length);
    return {usage,choices:[{finish_reason:reason,message:{content}}]};
  }}}};
}
test("Retry a cut-off study card without losing its evidence",async()=>{
  const model=scripted((req,n)=> n===1 ? {reason:"length",content:'{"concept":"partial'} :
    {content:JSON.stringify({concept:"Filtering",example:"",solution:"",variant:"",variantAnswer:"",question:"How?",answer:"Average."})});
  const progress=[];
  const result=await planner.run(planner.build([file]),{generate:r=>r.role==='study'?
    generate(model,r,s=>progress.push(s)):mock.generate(r)});
  assert.equal(progress.length,1);
  assert.equal(result.notes[0].concept,"Filtering");
  assert.equal(model.calls[0].messages[1].content,model.calls[1].messages[1].content);
  assert.notEqual(model.calls[0].messages[0].content,model.calls[1].messages[0].content);
});
test("Regenerate cut-off papers question by question with original source constraints",async()=>{
  let count=0;
  const prompts=new Set();
  const model=scripted(req=>{
    const schema=JSON.parse(req.response_format.schema);
    if(schema.properties.questions){
      count++;
      prompts.clear();
      assert.equal(schema.properties.questions.maxItems,count===1?3:5);
      return {reason:"length",content:'{"questions":['};
    }
    assert.deepEqual(schema.properties.source.enum,["C1"]);
    prompts.add(req.messages[0].content);
    return {content:JSON.stringify({question:"Q"+(prompts.size-1),answer:"A",source:"C1"})};
  });
  const result=await planner.run(planner.build([file]),{generate:r=>["chapter","final"].includes(r.role)?
    generate(model,r):mock.generate(r)});
  assert.equal(model.calls.length,10);
  assert.equal(result.chapters[0].questions.length,3);
  assert.deepEqual(result.final.map(q=>q.question),["Q0","Q1","Q2","Q3","Q4"]);
});
test("Bound retries and distinguish malformed output, context limits and device errors",async()=>{
  for(const [code,reply,calls] of [
    ["JSON",()=>({content:'{"private"'}),2],
    ["EMPTY",()=>({content:""}),2],
    ["LIMIT",()=>({reason:"length"}),2],
    ["CONTEXT",()=>({reason:"length",usage:{prompt_tokens:7992,completion_tokens:200}}),1],
    ["GPU",()=>{throw Error("WebGPU device lost private")},1],
    ["ENGINE",()=>{throw Error("private")},1]
  ]){
    const model=scripted(reply);
    await assert.rejects(generate(model,job),e=>{
      const msg=failureMessage(e,true);
      assert.ok(msg.includes("["+code+"]")&&!msg.includes("private"));
      return true;
    });
    assert.equal(model.calls.length,calls);
  }
});

test("Rotate evidence on split papers and retain syllabus guidance without citing it",async()=>{
  const plan=planner.build([{...file,role:"syllabus"},file,file,file]);
  const seen=[];
  const model=scripted(req=>{
    const schema=JSON.parse(req.response_format.schema);
    if(schema.properties.questions)return {reason:"length"};
    const {allowed,inputs}=JSON.parse(req.messages[1].content);
    assert.ok(inputs.some(input=>input.citations.includes("C1")));
    assert.deepEqual(schema.properties.source.enum,allowed);
    assert.equal(allowed.length,1);
    seen.push(allowed[0]);
    return {content:JSON.stringify({question:"What?",answer:"Test",source:allowed[0]})};
  });
  await planner.run(plan,{generate:r=>r.role==="final"?generate(model,r):mock.generate(r)});
  assert.deepEqual(seen,["C2","C3","C4","C2","C3"]);
});

test("A looping individual question retries once, preserving earlier questions",async()=>{
  const model=scripted((req,n)=>{
    if(n===1 || n===4)return {reason:"length",content:'{"question":"repeat repeat'};
    return {content:JSON.stringify({question:"Q"+n,answer:"A",source:"C1"})};
  });
  const result=await planner.run(planner.build([file]),{generate:r=>r.role==="chapter"?
    generate(model,r):mock.generate(r)});
  assert.deepEqual(result.chapters[0].questions.map(q=>q.question),["Q2","Q3","Q5"]);
  assert.ok(model.calls[4].repetition_penalty>model.calls[3].repetition_penalty);
  const stuck=scripted(()=>({reason:"length"}));
  await assert.rejects(planner.run(planner.build([file]),{generate:r=>r.role==="chapter"?
    generate(stuck,r):mock.generate(r)}),/limit/);
  assert.equal(stuck.calls.length,3);
});

test("Discard orphan or incomplete exercise fields without losing core study material",async()=>{
  const original="What is a linear filter?";
  const plan=planner.build([{...file,pages:[{text:original}]}]);
  for (const extra of [
    {solution:"unlinked"}, {example:original,solution:"incomplete"},
    {example:"Invented",solution:"unverified",variant:"Try",variantAnswer:"Answer"},
    {example:original,solution:"x".repeat(5000),variant:"Try",variantAnswer:"Answer"}
  ]){
    const result=await planner.run(plan,{generate:async r=>{
      if (r.role==="study")return generate(engine({...await mock.generate(r),...extra}),r);
      if (r.role==="chapter")assert.equal(r.inputs.at(-1).text,"explanation\npractice\nsolution");
      return mock.generate(r);
    }});
    const note=result.notes[0];
    assert.equal(note.exerciseOmitted,true);
    for(const key of ["example","solution","variant","variantAnswer"])assert.equal(note[key],"");
    assert.equal(note.source,"C1");
  }
});

test("Repair only missing core material, preserving verified examples",async()=>{
  const original="What is the image size?";
  const plan=planner.build([{...file,pages:[{text:original}]}]);
  const card={concept:"Pixel dimensions",question:"What?",answer:"A",example:original,solution:"S",variant:"V",variantAnswer:"VA"};
  for(const [broken,keys] of [[{concept:" "},["concept"]],[{answer:null},["question","answer"]],
    [{question:""},["question","answer"]],[{concept:"x".repeat(4900)},["concept","question","answer"]]]){
    const model=scripted((req,n)=>{
      if(n===1)return {content:JSON.stringify({...card,...broken})};
      assert.equal(JSON.parse(req.messages[1].content).source.parts[0].text,original);
      assert.deepEqual(JSON.parse(req.response_format.schema).required,keys);
      return {content:JSON.stringify({...card,example:"Injected",source:"C999"})};
    });
    const result=await planner.run(plan,{generate:r=>r.role==="study"?generate(model,r):mock.generate(r)});
    assert.deepEqual(result.notes[0],{...card,source:"C1"});
    assert.equal(model.calls.length,2);
  }
});

test("A failed core repair gives a field-specific error and never enters the checkpoint",async()=>{
  for(const [key,code] of [["answer","ANSWER"],["concept","CONCEPT"],["question","QUESTION"],["size","SIZE"]]){
    const completed=new Map();
    const sample={...await mock.generate({role:"study"}),...(key==="size"?{concept:"x".repeat(4900)}:{[key]:" "})};
    const model=scripted(()=>({content:JSON.stringify(sample)}));
    await assert.rejects(planner.run(planner.build([file]),{generate:r=>r.role==="study"?
      generate(model,r):mock.generate(r)},{completed}),e=>failureMessage(e,true).includes("["+code+"]"));
    assert.deepEqual([...completed.keys()],["P"]);
    assert.equal(model.calls.length,2);
  }
});

test("18 files and 186 tasks survive missing answers at AC13 and inconsistent exercise data at AC28",async()=>{
  const files=Array.from({length:18},(_,i)=>({...file,type:"pdf",name:"lecture"+i+".pdf",
    pages:Array.from({length:10*(i<2?9:i<9?7:6)},(_,position)=>({text:"Image filtering",position}))}));
  const p=planner.build(files);
  assert.deepEqual([p.chunks.length,p.tasks.length,p.units.length],[121,186,18]);
  const completed=new Map();
  const calls=[];
  const model=scripted(req=>{
    const {source}=JSON.parse(req.messages[1].content);
    const props=JSON.parse(req.response_format.schema).properties;
    if(!props.example)return {content:JSON.stringify({question:"Repaired?",answer:"Yes"})};
    calls.push(source.id);
    return {content:JSON.stringify({concept:"Filter",example:"",solution:source.id==="C28"?"unlinked":"",
      variant:"",variantAnswer:"",question:"Practice?",answer:source.id==="C13"?"":"A"})};
  });
  const result=await planner.run(p,{generate:r=>r.role==="study"?generate(model,r):mock.generate(r)},{completed});
  assert.equal(completed.size,186);
  assert.equal(result.notes[12].answer,"Yes");
  assert.equal(result.notes[27].solution,"");
  assert.equal(result.chapters.length,18);
  assert.equal(result.final.length,5);
  assert.equal(calls.length,121);
});

test("Resume at exam-0-4 using the original validated chapter IDs, including older summaries",async()=>{
  const files=Array.from({length:18},(_,i)=>({...file,type:"pdf",name:"lecture"+i+".pdf",
    pages:Array.from({length:10*(i<2?9:i<9?7:6)},(_,position)=>({text:"Image filtering",position}))}));
  const p=planner.build(files),completed=new Map(),calls=[];
  const stopped={generate:async r=>{
    // The serial browser worker terminates before the queued sibling can finish.
    if (r.task==="exam-1-0") {
      await new Promise(resolve=>setImmediate(resolve));
      throw Error("worker terminated");
    }
    if (r.task==="exam-0-4")return {text:"bad",citations:["C999"]};
    return mock.generate(r);
  }};
  for(let n=0;n<4;n++){
    await assert.rejects(planner.run(p,stopped,{completed}),/exam-0-4/);
    assert.equal(completed.size,182);
  }
  const result=await planner.run(p,{generate:async r=>{
    calls.push(r.task);
    if(r.role==="merge")return generate(null,r);
    assert.equal(r.role,"final");
    assert.ok(r.allowed.includes("C121")||r.allowed.includes("C116"));
    assert.ok(!r.allowed.includes("C999"));
    return mock.generate(r);
  }},{completed});
  assert.deepEqual(calls,["exam-0-4","exam-1-0","exam-1-1","T"]);
  assert.equal(completed.size,186);
  assert.equal(result.chapters.length,18);
  assert.equal(result.final.length,5);
  assert.deepEqual(completed.get("exam-0-4").citations,
    [...completed.get("U17").citations,...completed.get("U18").citations]);
});

test("Exam excerpts bound size and preserve all input groups without trusting inline IDs",async()=>{
  const allowed=["C1","C2","C3","C4"];
  const inputs=allowed.map(id=>({text:"["+id+"] "+"long ".repeat(410)+"\n["+id+"] End "+id,citations:[id]}));
  const job={role:"merge",task:"exam-0-0",inputs,allowed};
  const result=await generate(null,job);
  assert.ok(result.text.length<=2400 && JSON.stringify(result).length<=4800);
  assert.deepEqual(result.citations,allowed);
  for(const id of allowed)assert.ok(result.text.includes("End "+id));
  const legacy={text:"Summary mentioning [C999]",citations:["C1"]};
  assert.deepEqual((await generate(null,{...job,inputs:[legacy]})).citations,["C1"]);
  for(const invalid of [{text:"",citations:["C1"]},{text:"bad",citations:["C999"]},{text:"bad",citations:[]}]){
    await assert.rejects(generate(null,{...job,inputs:[invalid]}),e=>failureMessage(e,true).includes("[EVIDENCE]"));
  }
  const fallback=await generate(engine({text:"Invented",citations:["C999"]}),{...job,task:"U14-0-0"});
  assert.deepEqual(fallback,result);
});

test("A paper grammar failure switches to single questions, with strict checks even without a grammar",async()=>{
  const p=planner.build([file]);
  const model=scripted(req=>{
    if(req.response_format)throw Error("Grammar matcher rejected the newly sampled token.");
    return {content:JSON.stringify({question:"Question?",answer:"Answer",source:"C1"})};
  });
  const result=await planner.run(p,{generate:r=>r.role==="chapter"?generate(model,r):mock.generate(r)});
  assert.equal(result.chapters[0].questions.length,3);
  assert.equal(model.calls.length,7);
  const bad=scripted(req=>{
    if(req.response_format)throw Error("grammar bitmask");
    return {content:JSON.stringify({question:"Question?",answer:"Answer",source:"C999"})};
  });
  await assert.rejects(planner.run(p,{generate:r=>r.role==="chapter"?generate(bad,r):mock.generate(r)}),
    e=>failureMessage(e,true).includes("[PAPER]"));
  assert.equal(bad.calls.length,3);
});

test("A single question may use a bracketed ID only from its own evidence", async()=>{
  const plan=planner.build(Array.from({length:6},()=>file));
  const seen=[];
  const model=scripted(req=>{
    if(req.response_format)throw Error("Grammar matcher rejected the newly sampled token.");
    const {inputs,allowed}=JSON.parse(req.messages[1].content);
    assert.equal(allowed.length,1);
    assert.ok(inputs.some(input=>input.text.startsWith("["+allowed[0]+"]")));
    seen.push(allowed[0]);
    return {content:JSON.stringify({question:"Try",answer:"Result",source:"["+allowed[0]+"]"})};
  });
  const result=await planner.run(plan,{generate:r=>["merge","final"].includes(r.role)?
    generate(model,r):mock.generate(r)});
  assert.deepEqual(seen,["C1","C2","C4","C5","C6"]);
  assert.deepEqual(result.final.map(q=>q.source),seen);
});
