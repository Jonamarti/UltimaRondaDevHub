// Public data boundary: strict field allowlist, no private draft or arbitrary URLs.
const allowedMetrics={
  external_models:"Modelos externos documentados",
  external_materials:"Conjuntos de materiales externos documentados",
  original_models:"Modelos originales documentados en manifiestos"
};
export const ART_SOURCE_LABELS=Object.freeze({
  unity_editor:"Capturas del editor de Unity",
  unity_review_build:"Capturas de una versión independiente de revisión artística",
  unity_campaign_build:"Capturas de una versión de campaña"
});
export const VIDEO_SOURCE_LABELS=Object.freeze({
  ...ART_SOURCE_LABELS,blender_review:"Grabación de revisión en Blender",
  animspec_review:"Grabación de revisión de AnimSpec"
});
export const CAPTION_LANGUAGES=Object.freeze({es:"Español",eu:"Euskera",en:"English"});
export const MAX_VIDEO_BYTES=25*1024*1024;
export const MAX_EDITION_VIDEO_BYTES=150*1024*1024;
export const MAX_CAPTION_BYTES=256*1024;
function fail(message){throw new Error(message);}
function object(value, required, optional=[]){
  if(!value||typeof value!=="object"||Array.isArray(value))fail("Objeto inválido");
  for(const key of required)if(!Object.hasOwn(value,key))fail("Campo ausente: "+key);
  for(const key of Object.keys(value))if(!required.includes(key)&&!optional.includes(key))fail("Campo no permitido: "+key);
}
function str(value, max=500){
  if(typeof value!=="string"||!value.trim()||value.length>max||/[\u0000-\u001f\u007f]/.test(value))fail("Texto inválido");
}
function bool(value){if(typeof value!=="boolean")fail("Booleano inválido");}
function count(value){if(!Number.isSafeInteger(value)||value<0)fail("Recuento inválido");}
function day(value){
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))fail("Fecha inválida");
  const parsed=new Date(value+"T00:00:00Z");
  if(Number.isNaN(+parsed)||parsed.toISOString().slice(0,10)!==value)fail("Fecha inválida");
  return value;
}
function array(value,max){if(!Array.isArray(value)||value.length>max)fail("Lista inválida");}
function before(value,limit){if(day(value)>limit)fail("Fecha posterior al cierre");}
export function mediaPath(value){
  if(typeof value!=="string"||!/^media\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:png|jpe?g|webp|avif)$/i.test(value))fail("Ruta de imagen no permitida");
  return value;
}
export function videoPath(value){
  if(typeof value!=="string"||!/^media\/video\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:mp4|webm)$/.test(value))fail("Ruta de vídeo no permitida");
  return value;
}
export function captionPath(value){
  if(typeof value!=="string"||!/^media\/video\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.vtt$/.test(value))fail("Ruta de subtítulos no permitida");
  return value;
}
export const ACTIVITY_AREAS=Object.freeze({
  models:"Modelos 3D",environments:"Escenarios",animations:"Animaciones",
  narrative:"Narrativa",audio:"Audio",gameplay:"Jugabilidad",
  interface:"Interfaz",technical:"Calidad técnica"
});
export const ANIMSPEC_ACTIVITY_AREAS=Object.freeze({
  motion:"Poses y movimiento",engine:"Motor",rigs_data:"Rigs y datos",
  interface:"Interfaz",tools:"Herramientas",quality:"Pruebas y CI",documentation:"Documentación"
});
function validateAreas(value){
  array(value,Object.keys(ACTIVITY_AREAS).length);
  if(!value.length||new Set(value).size!==value.length||
     value.some(k=>typeof k!=="string"||!Object.hasOwn(ACTIVITY_AREAS,k)))fail("Áreas editoriales inválidas");
}
function taggedIdentity(value,ids){
  const hasId=Object.hasOwn(value,"id"),hasAreas=Object.hasOwn(value,"areas");
  if(hasId!==hasAreas)fail("La evidencia etiquetada necesita un identificador y áreas");
  if(!hasId)return;
  if(typeof value.id!=="string"||!/^[a-z0-9][a-z0-9-]{0,79}$/.test(value.id)||ids.has(value.id))fail("Identificador de evidencia inválido o repetido");
  ids.add(value.id);validateAreas(value.areas);
}
const ACTIVITY_INTENTS=["feature_hint","fix_hint","performance_hint","test_hint",
  "documentation_hint","refactor_hint","art_hint","maintenance_hint","unspecified"];
function validateActivity(a,animspec=false){
  object(a,["scope","timezone","classification","from","through","days"]);
  const areas=animspec?ANIMSPEC_ACTIVITY_AREAS:ACTIVITY_AREAS;
  const scope=animspec?"animspec_first_parent_commits":"game_first_parent_commits";
  const methods=animspec?["animspec_paths_v1"]:["path_rules_v1","path_rules_v2"];
  if(a.scope!==scope||a.timezone!=="Europe/Madrid"||!methods.includes(a.classification))fail("Método de actividad no permitido");
  day(a.from);day(a.through);
  if(a.from>a.through)fail("Periodo de actividad invertido");
  array(a.days,4000);
  const start=Date.parse(a.from+"T00:00:00Z");
  const duration=(Date.parse(a.through+"T00:00:00Z")-start)/86400000+1;
  if(a.days.length!==duration)fail("Calendario de actividad incompleto");
  for(const [i,d] of a.days.entries()){
    const fields=["date","commits","areas","unclassified_commits","commits_with_unclassified_paths"];
    if(!animspec)fields.push("intents");
    if(a.classification==="path_rules_v2")fields.push("coordination_only_commits");
    object(d,fields);
    if(d.date!==new Date(start+i*86400000).toISOString().slice(0,10))fail("Día de actividad ausente, repetido o desordenado");
    count(d.commits);
    object(d.areas,Object.keys(areas));
    if(!animspec)object(d.intents,ACTIVITY_INTENTS);
    count(d.unclassified_commits);count(d.commits_with_unclassified_paths);
    for(const n of [...Object.values(d.areas),...(animspec?[]:Object.values(d.intents)),d.unclassified_commits,d.commits_with_unclassified_paths]){
      count(n);if(n>d.commits)fail("Recuento de actividad incoherente");
    }
    if(a.classification==="path_rules_v2"){
      count(d.coordination_only_commits);
      if(d.coordination_only_commits>d.unclassified_commits||d.commits_with_unclassified_paths>d.commits-d.coordination_only_commits)fail("Recuento de coordinación incoherente");
    }
    const classified=d.commits-d.unclassified_commits;
    if(Math.max(...Object.values(d.areas))>classified||Object.values(d.areas).reduce((a,b)=>a+b,0)<classified)fail("Cobertura de clasificación incoherente");
    if(!animspec&&Object.values(d.intents).reduce((a,b)=>a+b,0)!==d.commits)fail("Intenciones incoherentes");
  }
}

export function validate(data){
  if(!data||data.schema!==1)fail("Versión de esquema no admitida");
  if(data.status==="unpublished"){object(data,["schema","status"]);return data;}
  if(data.status!=="approved")fail("El contenido no está aprobado");
  object(data,["schema","status","as_of","metrics","timeline","plans","coverage","notes"],["art_studies","activity","video_studies","animspec_activity"]);
  const end=day(data.as_of);
  array(data.metrics,3);const ids=new Set();
  for(const m of data.metrics){
    object(m,["id","label","value","history"]);
    if(!Object.hasOwn(allowedMetrics,m.id)||ids.has(m.id)||m.label!==allowedMetrics[m.id])fail("Métrica no permitida");
    ids.add(m.id);count(m.value);array(m.history,4000);
    if(!m.history.length)fail("Serie vacía");
    let last="";
    for(const point of m.history){
      object(point,["date","value","incomplete"]);before(point.date,end);
      if(point.date<=last)fail("Fechas repetidas o desordenadas");
      last=point.date;count(point.value);bool(point.incomplete);
    }
    if(last!==end||m.history.at(-1).value!==m.value)fail("Serie no coincide con cierre");
  }
  array(data.timeline,500);const timelineIds=new Set();
  for(const e of data.timeline){
    object(e,["date","title","description"],["id","areas"]);before(e.date,end);str(e.title,140);str(e.description,1500);taggedIdentity(e,timelineIds);
  }
  array(data.plans,30);const labels=new Set(),illustrationIds=new Set();
  for(const p of data.plans){
    object(p,["label","first_documented","last_revision","version_events","room_rectangle_change_events"],["illustrations"]);
    str(p.label,100);if(labels.has(p.label))fail("Ubicación repetida");labels.add(p.label);
    before(p.first_documented,end);before(p.last_revision,end);
    if(p.last_revision<p.first_documented)fail("Fechas de plano invertidas");
    count(p.version_events);count(p.room_rectangle_change_events);
    if(p.room_rectangle_change_events>p.version_events)fail("Revisiones incoherentes");
    if(Object.hasOwn(p,"illustrations")){
      array(p.illustrations,24);
      for(const img of p.illustrations){
        object(img,["path","alt","caption","date"],["id","areas"]);mediaPath(img.path);str(img.alt,250);str(img.caption,350);before(img.date,end);taggedIdentity(img,illustrationIds);
      }
    }
  }
  if(Object.hasOwn(data,"art_studies")){
    array(data.art_studies,50);const studyIds=new Set();
    for(const study of data.art_studies){
      object(study,["id","location","date","title","description","source_type","before","after"],["areas"]);
      if(Object.hasOwn(study,"areas"))validateAreas(study.areas);
      if(typeof study.id!=="string"||!/^[a-z0-9][a-z0-9-]{0,79}$/.test(study.id)||studyIds.has(study.id))fail("Identificador de estudio inválido o repetido");
      studyIds.add(study.id);
      if(!labels.has(study.location))fail("Ubicación de estudio no publicada");
      before(study.date,end);str(study.title,140);str(study.description,1000);
      if(typeof study.source_type!=="string"||!Object.hasOwn(ART_SOURCE_LABELS,study.source_type))fail("Tipo de fuente visual no permitido");
      for(const img of [study.before,study.after]){
        object(img,["path","alt"]);mediaPath(img.path);str(img.alt,250);
      }
      if(study.before.path===study.after.path)fail("Comparativa con imágenes idénticas");
    }
  }
  if(Object.hasOwn(data,"video_studies")){
    array(data.video_studies,30);
    const videoIds=new Set(),videoPaths=new Set();
    for(const study of data.video_studies){
      object(study,["id","date","title","description","source_type","areas","clips"],["location"]);
      if(typeof study.id!=="string"||!/^[a-z0-9][a-z0-9-]{0,79}$/.test(study.id)||videoIds.has(study.id))fail("Identificador de vídeo inválido o repetido");
      videoIds.add(study.id);before(study.date,end);str(study.title,140);str(study.description,1000);validateAreas(study.areas);
      if(typeof study.source_type!=="string"||!Object.hasOwn(VIDEO_SOURCE_LABELS,study.source_type))fail("Fuente de vídeo no permitida");
      if(Object.hasOwn(study,"location")&&!labels.has(study.location))fail("Ubicación de vídeo no publicada");
      array(study.clips,2);
      const roles=study.clips.map(c=>c?.role).join(",");
      if(roles!=="review"&&roles!=="before,after")fail("Se requiere una revisión o una pareja antes/después");
      for(const clip of study.clips){
        object(clip,["role","path","poster","description","audio"],["captions"]);
        videoPath(clip.path);mediaPath(clip.poster);str(clip.description,500);
        if(videoPaths.has(clip.path))fail("Vídeo repetido");videoPaths.add(clip.path);
        if(!["silent","non_speech","speech"].includes(clip.audio))fail("Tipo de audio no permitido");
        if(clip.audio==="speech"&&!Object.hasOwn(clip,"captions"))fail("El vídeo con voz necesita subtítulos");
        if(Object.hasOwn(clip,"captions")){
          object(clip.captions,["path","language"]);captionPath(clip.captions.path);
          if(typeof clip.captions.language!=="string"||!Object.hasOwn(CAPTION_LANGUAGES,clip.captions.language))fail("Idioma de subtítulos no permitido");
        }
      }
    }
  }
  if(Object.hasOwn(data,"activity"))validateActivity(data.activity);
  if(Object.hasOwn(data,"animspec_activity"))validateActivity(data.animspec_activity,true);
  object(data.coverage,["catalog_incomplete","plan_history_incomplete"]);
  bool(data.coverage.catalog_incomplete);bool(data.coverage.plan_history_incomplete);
  array(data.notes,12);for(const n of data.notes)str(n,700);
  return data;
}

// Call only with validated data; shared by the staging allowlist and tests.
export function publicMediaPaths(data){
  if(data.status!=="approved")return [];
  return [...new Set([...data.plans.flatMap(p=>(p.illustrations??[]).map(i=>i.path)),...(data.art_studies??[]).flatMap(s=>[s.before.path,s.after.path]),...(data.video_studies??[]).flatMap(s=>s.clips.flatMap(c=>[c.path,c.poster,...(c.captions?[c.captions.path]:[])]))])];
}
