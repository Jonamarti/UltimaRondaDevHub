import {ACTIVITY_AREAS} from "./schema.mjs";
import {renderEvidenceList} from "./evidence.mjs";
const keys=Object.keys(ACTIVITY_AREAS);
const fmt=new Intl.NumberFormat("es-ES");
const pct=new Intl.NumberFormat("es-ES",{style:"percent",maximumFractionDigits:1});
const df=new Intl.DateTimeFormat("es-ES",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});
const mf=new Intl.DateTimeFormat("es-ES",{month:"long",year:"numeric",timeZone:"UTC"});
const dayDate=d=>new Date(d+"T00:00:00Z");
const dateLabel=d=>df.format(dayDate(d));
const monthLabel=m=>mf.format(dayDate(m+"-01"));
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
const descriptions={
  models:"Actividad relacionada con personajes, vestuario, objetos y modelos 3D.",
  environments:"Actividad relacionada con escenarios, planos, arquitectura, iluminación y materiales.",
  animations:"Actividad registrada en el repositorio del juego. No incluye todo el trabajo independiente de AnimSpec ni distingue todavía la procedencia de cada animación.",
  narrative:"Actividad relacionada con guion, diálogos y documentación narrativa. No se muestran detalles privados del argumento.",
  audio:"Actividad relacionada con música, voces, sonido y sus herramientas.",
  gameplay:"Actividad relacionada con combate, movimiento, interacción y sistemas del juego.",
  interface:"Actividad relacionada con menús, HUD, controles y accesibilidad.",
  technical:"Actividad relacionada con pruebas, arquitectura, rendimiento e infraestructura. La coordinación por sí sola no se incluye en este eje en v2."
};
const metricIds={models:["external_models","original_models"],environments:["external_materials"]};
export function summarizeArea(days,key){
  if(!Object.hasOwn(ACTIVITY_AREAS,key))throw new Error("Unknown activity area");
  const result={commits:0,total:0,activeDays:0,auditedDays:days.length,share:null};
  for(const d of days){
    result.commits+=d.areas[key];result.total+=d.commits;
    if(d.areas[key]>0)result.activeDays++;
  }
  if(result.total)result.share=result.commits/result.total;
  return result;
}
export function monthlyArea(days,key){
  const months=new Map();
  for(const d of days){const m=d.date.slice(0,7);if(!months.has(m))months.set(m,[]);months.get(m).push(d);}
  return [...months.entries()].map(([month,rows])=>({month,from:rows[0].date,through:rows.at(-1).date,...summarizeArea(rows,key)}));
}
function stat(label,value){
  const node=el("div","area-stat");
  node.append(el("strong","",value),el("span","muted",label));return node;
}
function related(key,data){
  const node=el("div","area-evidence");
  const metrics=(metricIds[key]??[]).map(id=>data.metrics.find(m=>m.id===id)).filter(Boolean);
  if(metrics.length){
    node.append(el("h4","","Inventario documentado de la edición"));
    const grid=el("div","area-evidence-summary");
    for(const m of metrics){
      const card=el("div");card.append(el("strong","",fmt.format(m.value)),el("span","muted",m.label));grid.append(card);
    }
    node.append(grid,el("p","muted","Cierre: "+dateLabel(data.as_of)+". Estas cifras son identidades documentadas, no commits, recursos definitivos ni un inventario del mes seleccionado."));
  }
  const links=el("div","area-related");
  const add=(href,label)=>{const a=el("a","",label);a.href=href;links.append(a)};
  if(metrics.length)add("#progreso","Consultar series de inventario");
  if(key==="environments"&&data.plans.length)add("#instalaciones","Explorar planos e instalaciones");
  if((key==="models"||key==="environments")&&data.art_studies?.length)add("#arte","Ver galería general de comparativas");
  if(data.timeline.length)add("#devlog","Consultar diario general");
  if(links.childElementCount)node.append(links);
  node.append(el("p","muted","Los enlaces anteriores llevan a las secciones generales. Las evidencias relacionadas específicamente con esta área se muestran en el periodo seleccionado."));
  return node;
}
function dailyTable(days,key){
  const detail=el("details","area-daily metric-details");
  detail.append(el("summary","","Consultar actividad diaria"));
  const wrap=el("div","table-scroll"),table=el("table","history-table");
  const head=el("thead"),tr=el("tr");
  for(const label of ["Fecha","Área","Total"]){const th=el("th","",label);th.scope="col";tr.append(th);}
  head.append(tr);table.append(head);
  const body=el("tbody");
  for(const d of days){
    const row=el("tr");row.dataset.date=d.date;
    const time=el("time","",dateLabel(d.date));time.dateTime=d.date;
    const td=el("td");td.append(time);
    row.append(td,el("td","",fmt.format(d.areas[key])),el("td","",fmt.format(d.commits)));body.append(row);
  }
  table.append(body);wrap.append(table);detail.append(wrap);return detail;
}
function panel(key,data,evidence){
  const activity=data.activity,days=activity.days,months=monthlyArea(days,key);
  const node=el("article","card area-panel");node.id="area-"+key;node.hidden=true;
  const header=el("div","area-panel-header"),title=el("div");
  title.append(el("h3","",ACTIVITY_AREAS[key]),el("p","muted",descriptions[key]));
  const label=el("label","area-period","Periodo de actividad");
  const select=el("select");select.id="area-period-"+key;
  const option=(value,text)=>{const n=el("option","",text);n.value=value;return n};
  select.append(option("all","Todo el histórico"),...months.map(m=>option(m.month,monthLabel(m.month))));
  label.append(select);header.append(title,label);
  const detail=el("div","area-detail");detail.setAttribute("aria-live","polite");
  const monthly=el("div","area-months");
  const max=Math.max(1,...months.map(m=>m.commits));
  for(const m of months){
    const row=el("div","area-month-row"),month=el("div");
    month.append(el("span","",monthLabel(m.month)),el("span","muted",dateLabel(m.from)+" – "+dateLabel(m.through)));
    const bar=el("div","activity-bar"),fill=el("span");
    fill.style.width=(100*m.commits/max)+"%";bar.append(fill);bar.setAttribute("aria-hidden","true");
    row.append(month,bar,el("strong","",fmt.format(m.commits)));monthly.append(row);
  }
  function draw(){
    const visible=select.value==="all"?days:days.filter(d=>d.date.startsWith(select.value));
    const s=summarizeArea(visible,key);
    const stats=el("div","area-stat-grid");
    stats.append(stat("Commits del área",fmt.format(s.commits)),
                 stat("Días con actividad del área",fmt.format(s.activeDays)+" / "+fmt.format(s.auditedDays)),
                 stat("Proporción de commits",s.share===null?"—":pct.format(s.share)));
    const period=el("p","muted",dateLabel(visible[0].date)+" – "+dateLabel(visible.at(-1).date)+" · "+fmt.format(s.total)+" commits totales en el periodo.");
    const bounds=select.value==="all"?{area:key}:{area:key,from:visible[0].date,through:visible.at(-1).date};
    detail.replaceChildren(stats,period,dailyTable(visible,key),renderEvidenceList(evidence,bounds));
  }
  select.addEventListener("change",draw);
  draw();
  node.append(header,detail,el("h4","","Evolución mensual · histórico completo"),monthly,
              el("p","muted","Los meses inicial y final pueden estar auditados solo parcialmente. Las barras indican recuentos, no ritmo de trabajo ni porcentaje de finalización."),related(key,data));
  return node;
}
export function renderAreas(root,data,evidence=[]){
  const nav=el("nav","area-nav");nav.setAttribute("aria-label","Disciplinas de desarrollo");
  const links=new Map(),panels=new Map();
  for(const k of keys){
    const a=el("a","area-link");a.href="#area-"+k;
    a.append(el("span","area-name",ACTIVITY_AREAS[k]),el("strong","",fmt.format(summarizeArea(data.activity.days,k).commits)),el("span","muted","commits relacionados"));
    links.set(k,a);nav.append(a);panels.set(k,panel(k,data,evidence));
  }
  root.replaceChildren(nav,...panels.values(),el("p","muted","Clasificación automática y no exclusiva del historial principal. Los commits pueden pertenecer a varias áreas; no sumar los recuentos como si fueran entregas únicas."));
  function activate(key){
    for(const k of keys){panels.get(k).hidden=k!==key;if(k===key)links.get(k).setAttribute("aria-current","true");else links.get(k).removeAttribute("aria-current");}
  }
  function keyFromHash(){
    const hash=window.location.hash;
    return keys.find(k=>hash==="#area-"+k);
  }
  const initial=keyFromHash();
  activate(initial??keys[0]);
  if(initial)panels.get(initial).scrollIntoView();
  window.addEventListener("hashchange",()=>{
    if(!root.isConnected)return;
    const key=keyFromHash();
    if(key){activate(key);panels.get(key).scrollIntoView();}
  });
}
