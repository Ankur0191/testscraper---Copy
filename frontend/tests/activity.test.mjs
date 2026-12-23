import test from "node:test";
import assert from "node:assert/strict";
import {activeDelta,screenName,parseSegment,actionName} from "../src/lib/activity/events.ts";

test("idle, wake and frozen clock",()=>{
  assert.equal(activeDelta(0,15000,0),15000);
  assert.equal(activeDelta(55000,70000,0),5000);
  assert.equal(activeDelta(70000,85000,0),0);
  assert.equal(activeDelta(70000,85000,70000),15000);
  assert.equal(activeDelta(0,300000,0),0);
});
test("no slugs, free text or unknown query values",()=>{
  assert.equal(screenName("/competitors/dnv","#overview"),"Competitor · overview");
  assert.equal(screenName("/competitors/dnv","#secret"),"Competitors detail");
  assert.equal(screenName("/hiring",""),"Hiring");
  assert.equal(screenName("/arbitrary-private-url",""),"Other");
  assert.equal(actionName({getAttribute:()=>null,textContent:"Example customer",matches:()=>false}),"Button");
});
test("allowlist strips identity fields and rejects invalid metrics",()=>{
  const id=crypto.randomUUID();
  const valid={id,session_id:id,visit_id:id,screen:"Briefing",active_ms:15000,actions:{Button:2}};
  assert.deepEqual(parseSegment({...valid,user_id:"other",organization_id:"other",extra:"xyz"}),valid);
  for(const invalid of [{active_ms:90000},{active_ms:-2},{actions:{secret:1}},{actions:{Button:0.2}},{screen:"/secret"},{id:"oops"}])
    assert.equal(parseSegment({...valid,...invalid}),null);
});
test("only recognized component tags are emitted",()=>{
  const button = tag => ({getAttribute:key=>key==="data-activity"?tag:null,textContent:"private label",matches:()=>false});
  assert.equal(actionName(button("Download report")),"Download report");
  assert.equal(actionName(button("private")),"Button");
});
