import {validate,ART_SOURCE_LABELS} from "./schema.mjs";
import {renderActivitySelector} from "./activity.mjs";
import {renderAreas} from "./areas.mjs";
import {collectEvidence,evidenceAnchor,renderAreaTags} from "./evidence.mjs";
import {renderVideos} from "./videos.mjs";
const $=id=>document.getElementById(id);
const fmt=new Intl.NumberFormat("es-ES");
const dateFmt=new Intl.DateTimeFormat("es-ES",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});
const dateLabel=d=>dateFmt.format(new Date(d+"T00:00:00Z"));
function el(tag,cls,text){const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node;}
function time(d){const t=el("time","",dateLabel(d));t.dateTime=d;return t;}
function empty(id,message){$(id).replaceChildren(el("p","empty",message));}
function state(message){$("release-state").textContent=message;}
function showEmpty(error=false){
  state(error?"No se han podido cargar datos validados.":"Portal en preparación · todavía no hay una edición publicada.");
  empty("plans","Los planos y comparativas aparecerán aquí cuando se aprueben para su publicación.");
  empty("art-studies","Las comparativas artísticas aparecerán aquí cuando se aprueben para su publicación.");
  empty("video-studies","Los vídeos históricos aparecerán aquí tras su aprobación editorial.");
  empty("activity-view","La actividad histórica aparecerá cuando se apruebe una edición con datos auditados.");
  empty("areas-view","Las vistas temáticas estarán disponibles cuando se apruebe un histórico de actividad.");
  empty("metrics","Aún no se han publicado estadísticas de producción. No se muestran valores ficticios.");
  empty("timeline","Los primeros hitos del diario aparecerán en una edición revisada.");
  $("notes").replaceChildren();
}
function chart(points){
  const ns="http://www.w3.org/2000/svg";
  const svg=document.createElementNS(ns,"svg");svg.setAttribute("viewBox","0 0 300 90");svg.setAttribute("class","metric-chart");svg.setAttribute("aria-hidden","true");
  const max=Math.max(1,...points.map(p=>p.value));
  const baseline=document.createElementNS(ns,"line");baseline.setAttribute("x1","5");baseline.setAttribute("x2","295");baseline.setAttribute("y1","85");baseline.setAttribute("y2","85");svg.append(baseline);
  const x=i=>5+(points.length===1?145:i*290/(points.length-1));
  const y=p=>85-p.value/max*75;
  const path=document.createElementNS(ns,"path");path.setAttribute("d",points.map((p,i)=>(i?"L":"M")+x(i)+" "+y(p)).join(" ")+(points.length===1?" l 0.1 0":""));svg.append(path);
  return svg;
}
function metric(m){
  const a=el("article","card"), h=el("h3","",m.label), v=el("p","metric-value",fmt.format(m.value));
  a.append(h,v,chart(m.history));
  const labels=el("div","chart-labels");labels.append(time(m.history[0].date),time(m.history.at(-1).date));a.append(labels);
  if(m.history.some(p=>p.incomplete))a.append(el("p","muted","La serie contiene días con cobertura incompleta."));
  const details=el("details","metric-details");details.append(el("summary","","Consultar serie diaria"));
  const wrap=el("div","table-scroll"),table=el("table","history-table"),head=el("thead"),tr=el("tr");
  for(const name of ["Fecha","Valor"]){const th=el("th","",name);th.scope="col";tr.append(th);}head.append(tr);table.append(head);
  const body=el("tbody");
  for(const p of m.history){const row=el("tr"),td=el("td");td.append(time(p.date));row.append(td,el("td","",fmt.format(p.value)+(p.incomplete?" *":"")));body.append(row);}
  table.append(body);wrap.append(table);details.append(wrap);a.append(details);return a;
}
function plan(p){
  const a=el("article","card"),h=el("h3","",p.label);
  const sub=el("p","muted");sub.append("Documentado desde ",time(p.first_documented)," · última revisión ",time(p.last_revision));a.append(h,sub);
  const meta=el("div","plan-meta");
  for(const [value,label] of [[p.version_events,"Revisiones documentales"],[p.room_rectangle_change_events,"Cambios en geometría de salas"]]){
    const cell=el("div");cell.append(el("strong","",fmt.format(value)),el("span","muted",label));meta.append(cell);
  }
  a.append(meta);
  if(p.illustrations?.length){
    const gallery=el("div","gallery");
    for(const i of [...p.illustrations].sort((a,b)=>a.date.localeCompare(b.date))){
      const f=el("figure"),img=el("img");if(i.id)f.id=evidenceAnchor("plan",i.id);img.src="./"+i.path;img.alt=i.alt;img.loading="lazy";img.decoding="async";
      const link=el("a","gallery-image");link.href="./"+i.path;link.setAttribute("aria-label","Ampliar: "+i.alt);link.append(img,el("span","image-expand","Ampliar comparativa ↗"));
      const cap=el("figcaption");cap.append(time(i.date)," · "+i.caption);f.append(link,cap);const tags=renderAreaTags(i.areas);if(tags)f.append(tags);gallery.append(f);
    }
    a.append(gallery);
  }else a.append(el("p","muted","Comparativas visuales pendientes de publicación."));
  return a;
}
function artStudy(s){
  const a=el("article","card art-study");a.id=evidenceAnchor("study",s.id);
  const sub=el("p","muted");sub.append(s.location," · ",time(s.date)," · "+ART_SOURCE_LABELS[s.source_type]);
  a.append(sub,el("h3","",s.title),el("p","art-description",s.description));
  const tags=renderAreaTags(s.areas);if(tags)a.append(tags);
  const pair=el("div","gallery art-pair");
  for(const [label,i] of [["Antes",s.before],["Después",s.after]]){
    const figure=el("figure","art-frame");
    const cap=el("figcaption","art-stage",label);
    const img=el("img");img.src="./"+i.path;img.alt=i.alt;img.loading="lazy";img.decoding="async";img.width=1536;img.height=864;
    const link=el("a","gallery-image");link.href="./"+i.path;link.setAttribute("aria-label","Ampliar "+label.toLowerCase()+": "+i.alt);
    link.append(img,el("span","image-expand","Ampliar captura ↗"));
    figure.append(cap,link);pair.append(figure);
  }
  a.append(pair);return a;
}
function entry(e){
  const a=el("article","entry"),body=el("div");if(e.id)a.id=evidenceAnchor("milestone",e.id);body.append(el("h3","",e.title),el("p","",e.description));const tags=renderAreaTags(e.areas);if(tags)body.append(tags);a.append(time(e.date),body);return a;
}
function show(data){
  if(data.status==="unpublished"){showEmpty();return;}
  state("Edición de contenido · "+dateLabel(data.as_of)+(data.activity?" · Actividad auditada hasta "+dateLabel(data.activity.through)+" (última jornada posiblemente parcial)":"")+(data.animspec_activity?" · AnimSpec hasta "+dateLabel(data.animspec_activity.through)+" (última jornada posiblemente parcial)":""));
  const evidence=collectEvidence(data);
  renderActivitySelector($("activity-view"),data,evidence);
  if(data.activity)renderAreas($("areas-view"),data,evidence);else empty("areas-view","Las vistas temáticas estarán disponibles cuando se apruebe un histórico de actividad.");
  if(data.plans.length)$("plans").replaceChildren(...data.plans.map(plan));else empty("plans","No hay instalaciones publicadas en esta edición.");
  if(data.art_studies?.length)$("art-studies").replaceChildren(...[...data.art_studies].sort((a,b)=>b.date.localeCompare(a.date)).map(artStudy));else empty("art-studies","No hay comparativas artísticas publicadas en esta edición.");
  renderVideos($("video-studies"),data.video_studies??[]);
  if(data.metrics.length)$("metrics").replaceChildren(...data.metrics.map(metric));else empty("metrics","No hay estadísticas publicadas en esta edición.");
  if(data.timeline.length)$("timeline").replaceChildren(...[...data.timeline].sort((a,b)=>b.date.localeCompare(a.date)).map(entry));else empty("timeline","No hay hitos publicados en esta edición.");
  $("notes").replaceChildren(...data.notes.map(n=>el("p","",n)));
  if(data.coverage.catalog_incomplete||data.coverage.plan_history_incomplete)$("notes").prepend(el("p","","La cobertura histórica de esta edición es parcial."));
  if(window.location.hash.startsWith("#evidence-"))document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
}
async function load(){
  try{
    const response=await fetch("./data/content.json",{cache:"no-cache"});
    if(!response.ok)throw new Error("Contenido no disponible");
    show(validate(await response.json()));
  }catch(error){showEmpty(true);console.error("DevHub: contenido no disponible o inválido",error.message);}
}
load();
