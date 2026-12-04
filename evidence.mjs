// Explicit editorial associations only. Do not infer area or commit identity
// from a title, media filename, date, or location.
import {ACTIVITY_AREAS,ART_SOURCE_LABELS,VIDEO_SOURCE_LABELS} from "./schema.mjs";

const dateFmt=new Intl.DateTimeFormat("es-ES",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});
const dateLabel=d=>dateFmt.format(new Date(d+"T00:00:00Z"));
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
const kindLabels=Object.freeze({milestone:"Hito",study:"Comparativa",plan:"Plano",video:"Vídeo"});
export function evidenceAnchor(kind,id){
  return "evidence-"+kind+"-"+id;
}
export function collectEvidence(data){
  const records=[];
  const add=(kind,item,title,context)=>{
    if(!item.areas?.length||!item.id)return;
    records.push({anchor:evidenceAnchor(kind,item.id),kind,date:item.date,title,context,areas:[...item.areas]});
  };
  for(const entry of data.timeline)add("milestone",entry,entry.title,"");
  for(const study of data.art_studies??[])add("study",study,study.title,study.location+" · "+ART_SOURCE_LABELS[study.source_type]);
  for(const video of data.video_studies??[])add("video",video,video.title,[video.location,VIDEO_SOURCE_LABELS[video.source_type]].filter(Boolean).join(" · "));
  for(const plan of data.plans)for(const illustration of plan.illustrations??[])add("plan",illustration,"Comparativa de plano: "+plan.label,"Esquema de diseño");
  return records.sort((a,b)=>b.date.localeCompare(a.date)||a.anchor.localeCompare(b.anchor));
}
export function filterEvidence(items,{area="all",from,through}={}){
  return items.filter(e=>(area==="all"||e.areas.includes(area))&&
    (!from||e.date>=from)&&(!through||e.date<=through));
}
export function renderAreaTags(areas){
  if(!areas?.length)return null;
  const row=el("p","evidence-tags");row.setAttribute("aria-label","Áreas relacionadas");
  for(const key of areas){const a=el("a","evidence-tag",ACTIVITY_AREAS[key]);a.href="#area-"+key;row.append(a);}
  return row;
}
export function renderEvidenceList(items,filters={},heading="Evidencias del periodo"){
  const visible=filterEvidence(items,filters);
  const section=el("section","period-evidence");
  section.append(el("h4","",heading+" · "+visible.length));
  if(!visible.length){
    section.append(el("p","muted","No hay evidencias públicas etiquetadas en esta selección. Puede existir trabajo sin material publicado."));
    return section;
  }
  const list=el("ul","evidence-list");
  for(const item of visible){
    const row=el("li","evidence-link-row");row.dataset.kind=item.kind;row.dataset.date=item.date;
    const time=el("time","",dateLabel(item.date));time.dateTime=item.date;
    const meta=el("p","muted");meta.append(time," · "+kindLabels[item.kind]);
    if(item.context)meta.append(" · "+item.context);
    const link=el("a","",item.title);link.href="#"+item.anchor;
    row.append(meta,link);list.append(row);
  }
  section.append(list,el("p","muted","Fechas documentadas de los materiales; no implican relación con un commit concreto ni una versión definitiva."));
  return section;
}
