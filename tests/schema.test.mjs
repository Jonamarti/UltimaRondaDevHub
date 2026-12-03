import assert from "node:assert/strict";
import {readFile,stat} from "node:fs/promises";
import {test} from "node:test";
import {validate} from "../schema.mjs";

const fixture=()=>({
  schema:1,status:"approved",as_of:"2000-01-02",
  metrics:[{id:"external_models",label:"Modelos externos documentados",value:2,
    history:[{date:"2000-01-01",value:1,incomplete:false},{date:"2000-01-02",value:2,incomplete:false}]}],
  timeline:[{date:"2000-01-01",title:"Dato de prueba",description:"Ejemplo sintético, no pertenece al videojuego."}],
  plans:[{label:"Ubicación de prueba",first_documented:"2000-01-01",last_revision:"2000-01-02",version_events:2,room_rectangle_change_events:1}],
  coverage:{catalog_incomplete:false,plan_history_incomplete:false},notes:["Ejemplo sintético de prueba."]
});
test("public edition is empty or approved and every image exists",async()=>{
  const data=validate(JSON.parse(await readFile(new URL("../data/content.json",import.meta.url),"utf8")));
  if(data.status==="approved")for(const p of data.plans)for(const i of p.illustrations??[]){
    const file=await stat(new URL("../"+i.path,import.meta.url));
    assert.ok(file.isFile());
  }
});
test("approved minimal synthetic fixture",()=>assert.equal(validate(fixture()).status,"approved"));
test("draft and unapproved extra data rejected",()=>{
  assert.throws(()=>validate({schema:1,status:"draft_review_required"}));
  assert.throws(()=>validate({schema:1,status:"unpublished",private:"not permitted"}));
  const d=fixture();d.plans[0].coordinates=[0,0];assert.throws(()=>validate(d));
});
test("reject remote and traversing media",()=>{
  for(const path of ["https://example.invalid/a.png","media/../private.png","media/a.svg","media/a.png?x=1"]){
    const d=fixture();d.plans[0].illustrations=[{path,alt:"Test",caption:"Test",date:"2000-01-01"}];
    assert.throws(()=>validate(d));
  }
});
test("invalid metrics, dates and private fields",()=>{
  for(const mutate of [
    d=>d.metrics[0].value=3,d=>d.metrics[0].history[1].date="2000-02-31",
    d=>d.metrics[0].source="PRIVATE",d=>d.timeline[0].date="2000-01-03",
    d=>d.plans[0].room_rectangle_change_events=3,d=>d.metrics.push(d.metrics[0])
  ]){const d=fixture();mutate(d);assert.throws(()=>validate(d));}
});
