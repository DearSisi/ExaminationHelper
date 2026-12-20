import test from "node:test";
import assert from "node:assert/strict";
import {prebuiltAppConfig} from "../docs/llm.mjs";
import {generate, buildRequest, modelConfig, modelId} from "../docs/generation.mjs";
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
