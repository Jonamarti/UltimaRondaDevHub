import assert from "node:assert/strict";
import {readFile,stat} from "node:fs/promises";
import {test} from "node:test";
import {validate,publicMediaPaths,ART_SOURCE_LABELS,ACTIVITY_AREAS,ANIMSPEC_ACTIVITY_AREAS,VIDEO_SOURCE_LABELS,MAX_VIDEO_BYTES,MAX_EDITION_VIDEO_BYTES,MAX_CAPTION_BYTES} from "../schema.mjs";

import {summarize} from "../activity.mjs";
import {summarizeArea,monthlyArea} from "../areas.mjs";

import {collectEvidence,filterEvidence} from "../evidence.mjs";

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
  for(const path of publicMediaPaths(data)){
    const file=await stat(new URL("../"+path,import.meta.url));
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

const study=()=>({id:"test-art",location:"Ubicación de prueba",date:"2000-01-02",title:"Estudio sintético",description:"Ejemplo de prueba, no pertenece al juego.",source_type:"unity_editor",before:{path:"media/test-before.png",alt:"Antes"},after:{path:"media/test-after.png",alt:"Después"}});
test("approved art studies include only their two local media paths",()=>{
  const d=fixture();d.art_studies=[study()];validate(d);assert.deepEqual(publicMediaPaths(d),["media/test-before.png","media/test-after.png"]);
  assert.deepEqual(publicMediaPaths(validate({schema:1,status:"unpublished"})),[]);
});
test("art studies reject hidden fields, invalid sources, paths and dates",()=>{
  for(const mutate of [s=>s.private_path="private",s=>s.source_type="concept",s=>s.location="Unpublished",s=>s.before.path="https://example.invalid/a.png",s=>s.after.path=s.before.path,s=>s.date="2000-01-03",s=>s.after.source="private"]){const d=fixture(),s=study();mutate(s);d.art_studies=[s];assert.throws(()=>validate(d));}
  const d=fixture();d.art_studies=[study(),study()];assert.throws(()=>validate(d));
});

test("art provenance is limited to three real Unity capture contexts",()=>{
  assert.deepEqual(Object.keys(ART_SOURCE_LABELS),["unity_editor","unity_review_build","unity_campaign_build"]);
  assert.ok(Object.isFrozen(ART_SOURCE_LABELS));
  for(const type of Object.keys(ART_SOURCE_LABELS)){
    const d=fixture();d.art_studies=[{...study(),source_type:type}];
    assert.equal(validate(d).art_studies[0].source_type,type);
  }
  for(const type of ["concept","generated","constructor","__proto__","",null,["unity_editor"],{}]){
    const d=fixture();d.art_studies=[{...study(),source_type:type}];assert.throws(()=>validate(d));
  }
});

const activityDay=(date,commits=0)=>({date,commits,
  areas:Object.fromEntries(Object.keys(ACTIVITY_AREAS).map(k=>[k,k==="models"?commits:0])),
  unclassified_commits:0,commits_with_unclassified_paths:0,
  intents:Object.fromEntries(["feature_hint","fix_hint","performance_hint","test_hint","documentation_hint","refactor_hint","art_hint","maintenance_hint","unspecified"].map(k=>[k,k==="unspecified"?commits:0]))});
const activityFixture=()=>({scope:"game_first_parent_commits",timezone:"Europe/Madrid",classification:"path_rules_v1",from:"2000-01-01",through:"2000-01-02",days:[activityDay("2000-01-01",2),activityDay("2000-01-02")]});
test("approved continuous activity and overlapping areas accepted",()=>{
  const d=fixture();d.activity=activityFixture();d.activity.days[0].areas.audio=2;assert.equal(validate(d).activity.days.length,2);
});
test("activity rejects gaps, raw evidence, invalid counts and unknown methods",()=>{
  for(const mutate of [
    a=>a.days.pop(),a=>a.days[1].date=a.days[0].date,a=>a.days[0].commit="private",
    a=>a.days[0].areas.private=1,a=>a.days[0].areas.models=3,a=>a.days[0].intents.unspecified=1,
    a=>a.days[0].unclassified_commits=1,a=>a.status="draft_review_required",
    a=>a.classification="arbitrary",a=>a.through="2000-01-03",a=>a.days[0].commits=-1
  ]){const d=fixture();d.activity=activityFixture();mutate(d.activity);assert.throws(()=>validate(d));}
});

test("v2 separates coordination and preserves backwards compatibility",()=>{
  const d=fixture();d.activity=activityFixture();d.activity.classification="path_rules_v2";
  for(const day of d.activity.days)day.coordination_only_commits=0;
  d.activity.days[0].areas.models=0;d.activity.days[0].unclassified_commits=2;d.activity.days[0].coordination_only_commits=2;
  assert.equal(validate(d).activity.days[0].coordination_only_commits,2);
  d.activity.days[0].coordination_only_commits=3;assert.throws(()=>validate(d));
  d.activity.days[0].coordination_only_commits=2;d.activity.days[0].commits_with_unclassified_paths=1;assert.throws(()=>validate(d));
  d.activity.days[0].commits_with_unclassified_paths=0;delete d.activity.days[1].coordination_only_commits;assert.throws(()=>validate(d));
  d.activity.classification="path_rules_v1";assert.throws(()=>validate(d));
});

test("thematic summaries preserve zero days and use the whole period denominator",()=>{
  const rows=[activityDay("2000-01-30",2),activityDay("2000-01-31"),activityDay("2000-02-01",4),activityDay("2000-02-02",2)];
  rows[2].areas.models=1;rows[3].areas.models=0;
  assert.deepEqual(summarizeArea(rows,"models"),{commits:3,total:8,activeDays:2,auditedDays:4,share:3/8});
  const m=monthlyArea(rows,"models");
  assert.deepEqual(m.map(x=>[x.month,x.from,x.through,x.commits,x.total,x.activeDays,x.auditedDays]),[
    ["2000-01","2000-01-30","2000-01-31",2,2,1,2],["2000-02","2000-02-01","2000-02-02",1,6,1,2]]);
  assert.equal(summarizeArea([rows[1]],"models").share,null);
  assert.equal(summarizeArea(rows,"audio").share,0);
  assert.throws(()=>summarizeArea(rows,"private"));
});

function evidenceFixture(){
  const d=fixture();
  Object.assign(d.timeline[0],{id:"synthetic-entry",areas:["narrative"]});
  d.art_studies=[{...study(),areas:["models","environments"]}];
  d.plans[0].illustrations=[{id:"test-plan",areas:["environments"],path:"media/test-plan.png",date:"2000-01-02",alt:"Test plan",caption:"Synthetic"}];
  return d;
}
test("explicit evidence metadata preserves media allowlist and selects by date and area",()=>{
  const d=validate(evidenceFixture()),items=collectEvidence(d);
  assert.equal(items.length,3);
  assert.deepEqual(filterEvidence(items,{area:"environments",from:"2000-01-02",through:"2000-01-02"}).map(x=>x.anchor),["evidence-plan-test-plan","evidence-study-test-art"]);
  assert.deepEqual(filterEvidence(items,{area:"models"}).map(x=>x.anchor),["evidence-study-test-art"]);
  assert.deepEqual(filterEvidence(items,{area:"narrative"}).map(x=>x.anchor),["evidence-milestone-synthetic-entry"]);
  assert.equal(filterEvidence(items,{area:"audio"}).length,0);
  assert.equal(filterEvidence(items,{from:"2000-01-01",through:"2000-01-01"}).length,1);
  assert.deepEqual(publicMediaPaths(d),["media/test-plan.png","media/test-before.png","media/test-after.png"]);
  assert.equal(collectEvidence(validate(fixture())).length,0);
});
test("reject invalid, duplicate, incomplete or private evidence metadata",()=>{
  for(const mutate of [
    d=>d.timeline[0].areas=[],d=>d.timeline[0].areas=["models","models"],
    d=>d.timeline[0].areas=["private"],d=>d.timeline[0].areas=["constructor"],
    d=>delete d.timeline[0].id,d=>delete d.timeline[0].areas,
    d=>d.timeline[0].id="../escape",d=>d.timeline.push({...d.timeline[0]}),
    d=>d.art_studies[0].areas="models",d=>d.art_studies[0].areas=[null],
    d=>d.plans[0].illustrations[0].private_path="secret",
    d=>d.plans[0].illustrations.push({...d.plans[0].illustrations[0]}),
    d=>delete d.plans[0].illustrations[0].id
  ]){const d=evidenceFixture();mutate(d);assert.throws(()=>validate(d));}
});

const videoClip=(role,path)=>({role,path,poster:"media/test-poster.png",description:"Descripción sintética",audio:"silent"});
const videoFixture=()=>{
  const d=fixture();
  d.video_studies=[{id:"synthetic-video",date:"2000-01-02",title:"Vídeo de prueba",description:"Solo prueba",source_type:"animspec_review",areas:["animations"],clips:[videoClip("review","media/video/test-review.webm")]}];
  return d;
};
test("local video review and pair preserve a strict media allowlist",()=>{
  const d=videoFixture();
  const review=d.video_studies[0];
  const before=videoClip("before","media/video/test-before.mp4");
  const after={...videoClip("after","media/video/test-after.webm"),audio:"speech",captions:{path:"media/video/test-after.vtt",language:"es"}};
  d.video_studies.push({...review,id:"test-pair",source_type:"unity_review_build",location:"Ubicación de prueba",clips:[before,after]});
  assert.equal(validate(d).video_studies.length,2);
  assert.deepEqual(publicMediaPaths(d),["media/video/test-review.webm","media/test-poster.png","media/video/test-before.mp4","media/video/test-after.webm","media/video/test-after.vtt"]);
  assert.deepEqual(filterEvidence(collectEvidence(d),{area:"animations",from:"2000-01-02",through:"2000-01-02"}).map(x=>x.anchor),["evidence-video-synthetic-video","evidence-video-test-pair"]);
  assert.ok(Object.isFrozen(VIDEO_SOURCE_LABELS));
  assert.equal(MAX_VIDEO_BYTES,25*1024*1024);assert.equal(MAX_EDITION_VIDEO_BYTES,150*1024*1024);assert.equal(MAX_CAPTION_BYTES,256*1024);
});
test("reject unapproved, remote, malformed, duplicate or uncaptioned video evidence",()=>{
  for(const mutate of [
    d=>d.status="draft_review_required",d=>d.video_studies[0].source_type="generated",
    d=>d.video_studies[0].source_type="constructor",d=>d.video_studies[0].areas=[],
    d=>d.video_studies[0].location="Private location",d=>d.video_studies[0].date="2000-01-03",
    d=>d.video_studies[0].clips[0].path="https://example.invalid/a.mp4",
    d=>d.video_studies[0].clips[0].path="media/video/../a.webm",
    d=>d.video_studies[0].clips[0].path="media/video/a.mov",
    d=>d.video_studies[0].clips[0].path="media/a.mp4",
    d=>d.video_studies[0].clips[0].poster="media/video/a.mp4",
    d=>d.video_studies[0].clips[0].audio="speech",d=>d.video_studies[0].clips[0].role="after",
    d=>d.video_studies[0].clips=[],d=>d.video_studies[0].clips=[videoClip("after","media/video/a.mp4"),videoClip("before","media/video/b.mp4")],
    d=>d.video_studies[0].clips=[videoClip("before","media/video/a.mp4"),videoClip("after","media/video/a.mp4")],
    d=>d.video_studies.push({...d.video_studies[0]}),
    d=>d.video_studies[0].clips[0].captions={path:"media/video/a.srt",language:"es"},
    d=>d.video_studies[0].clips[0].captions={path:"media/video/a.vtt",language:"constructor"},
    d=>d.video_studies[0].clips[0].private_source="private"
  ]){const d=videoFixture();mutate(d);assert.throws(()=>validate(d));}
});

// Activity is an independently audited stream; editorial series remain exact.
test("activity may extend beyond the editorial edition without extending metrics",()=>{
  const d=fixture();d.activity=activityFixture();d.activity.through="2000-01-03";d.activity.days.push(activityDay("2000-01-03",1));
  assert.equal(validate(d).activity.through,"2000-01-03");assert.equal(d.as_of,"2000-01-02");
  d.as_of="2000-01-03";assert.throws(()=>validate(d),/Serie no coincide con cierre/);
});

const animspecDay=(date,commits=0)=>({date,commits,
  areas:Object.fromEntries(Object.keys(ANIMSPEC_ACTIVITY_AREAS).map(k=>[k,k==="motion"?commits:0])),
  unclassified_commits:0,commits_with_unclassified_paths:0});
const animspecFixture=()=>({scope:"animspec_first_parent_commits",timezone:"Europe/Madrid",classification:"animspec_paths_v1",
  from:"2000-02-01",through:"2000-02-02",days:[animspecDay("2000-02-01",3),animspecDay("2000-02-02")]});
test("independent approved calendars retain separate counts, axes and cutoffs",()=>{
  const d=fixture();d.activity=activityFixture();d.animspec_activity=animspecFixture();
  d.animspec_activity.days[0].areas.engine=2;
  validate(d);
  assert.equal(d.as_of,"2000-01-02");
  assert.equal(d.activity.through,"2000-01-02");
  assert.equal(d.animspec_activity.through,"2000-02-02");
  const game=summarize(d.activity.days),animation=summarize(d.animspec_activity.days,ANIMSPEC_ACTIVITY_AREAS);
  assert.equal(game.commits,2);assert.equal(animation.commits,3);
  assert.deepEqual(Object.keys(animation.areas),Object.keys(ANIMSPEC_ACTIVITY_AREAS));
  assert.equal(animation.areas.motion,3);assert.equal(animation.areas.engine,2);
  assert.equal(summarize([d.animspec_activity.days[1]],ANIMSPEC_ACTIVITY_AREAS).commits,0);
  assert.deepEqual(publicMediaPaths(d),[]);
});
test("AnimSpec strict contract rejects mixed scopes, drafts, private fields and inconsistent calendars",()=>{
  for(const mutate of [
    a=>a.scope="game_first_parent_commits",a=>a.classification="path_rules_v2",a=>a.timezone="UTC",
    a=>a.status="draft_review_required",a=>a.schema=1,a=>a.sha="private",
    a=>a.days.pop(),a=>a.days[1].date=a.days[0].date,a=>a.through="2000-02-03",
    a=>a.days[0].commits=-1,a=>a.days[0].areas.motion=4,a=>a.days[0].areas.models=1,
    a=>delete a.days[0].areas.motion,a=>a.days[0].unclassified_commits=1,
    a=>a.days[0].commits_with_unclassified_paths=4,a=>a.days[0].private_path="secret",
    a=>a.days[0].intents={},a=>a.days[0].coordination_only_commits=0
  ]){const d=fixture();d.animspec_activity=animspecFixture();mutate(d.animspec_activity);assert.throws(()=>validate(d));}
  const d=fixture();d.activity=animspecFixture();assert.throws(()=>validate(d));
  d.activity=activityFixture();d.animspec_activity=activityFixture();assert.throws(()=>validate(d));
  assert.throws(()=>validate({schema:1,status:"unpublished",animspec_activity:animspecFixture()}));
});
