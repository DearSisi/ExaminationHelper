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
