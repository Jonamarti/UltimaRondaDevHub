import {ACTIVITY_AREAS,ANIMSPEC_ACTIVITY_AREAS} from "./schema.mjs";
import {filterEvidence,renderEvidenceList} from "./evidence.mjs";
const NS="http://www.w3.org/2000/svg";
const fmt=new Intl.NumberFormat("es-ES");
const df=new Intl.DateTimeFormat("es-ES",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});
const mf=new Intl.DateTimeFormat("es-ES",{month:"long",year:"numeric",timeZone:"UTC"});
const dayDate=s=>new Date(s+"T00:00:00Z");
const dateLabel=s=>df.format(dayDate(s));
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
function svgEl(tag,attrs={},text){
  const n=document.createElementNS(NS,tag);
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));
  if(text!==undefined)n.textContent=text;
  return n;
}
export function summarize(days,areas=ACTIVITY_AREAS){
  const KEYS=Object.keys(areas);
  const out={commits:0,activeDays:0,unclassified:0,coordination:0,partial:0,areas:Object.fromEntries(KEYS.map(k=>[k,0]))};
  for(const d of days){
    out.commits+=d.commits;out.activeDays+=d.commits>0?1:0;
    out.unclassified+=d.unclassified_commits;out.coordination+=d.coordination_only_commits??0;out.partial+=d.commits_with_unclassified_paths;
    for(const k of KEYS)out.areas[k]+=d.areas[k];
  }
  return out;
}
const percent=(summary,k)=>summary.commits?100*summary.areas[k]/summary.commits:null;
const pctFmt=new Intl.NumberFormat("es-ES",{maximumFractionDigits:1});
const formatPercent=n=>n===null?"—":pctFmt.format(n)+" %";
function periodLabel(days){return days.length?dateLabel(days[0].date)+(days.length>1?" – "+dateLabel(days.at(-1).date):""):"Sin cobertura auditada"}
function radar(summary,comparison=null,areas=ACTIVITY_AREAS){
  const KEYS=Object.keys(areas);
  const step=2*Math.PI/KEYS.length;
  const svg=svgEl("svg",{viewBox:"0 0 360 310",class:"activity-radar",role:"img","aria-label":"Radar: proporción de commits relacionados con cada área"});
  svg.append(svgEl("title",{},"Actividad por área; escala común de 0 a 100 % de los commits del periodo"));
  const point=(i,r)=>[180+100*r*Math.sin(i*step),150-100*r*Math.cos(i*step)];
  const points=r=>KEYS.map((_,i)=>point(i,r).join(",")).join(" ");
  for(const r of [.25,.5,.75,1])svg.append(svgEl("polygon",{points:points(r),class:"ring"}));
  KEYS.forEach((k,i)=>{
    const [x,y]=point(i,1);
    svg.append(svgEl("line",{x1:180,y1:150,x2:x,y2:y,class:"axis"}));
    const [lx,ly]=point(i,1.13);
    const side=Math.sin(i*step);
    const anchor=Math.abs(side)<.001?"middle":side>0?"start":"end";
    const text=svgEl("text",{x:lx,y:ly+3,"text-anchor":anchor},areas[k]);
    if(KEYS.length===8){
      if(i===2){text.setAttribute("x","350");text.setAttribute("text-anchor","end");text.setAttribute("y",ly-10)}
      if(i===6){text.setAttribute("x","10");text.setAttribute("text-anchor","start");text.setAttribute("y",ly-10)}
      if(i===1||i===3){text.setAttribute("x","350");text.setAttribute("text-anchor","end")}
      if(i===5||i===7){text.setAttribute("x","10");text.setAttribute("text-anchor","start")}
    }else if(Math.abs(side)>.001){
      text.setAttribute("x",side>0?"350":"10");
      text.setAttribute("text-anchor",side>0?"end":"start");
    }
    svg.append(text);
  });
  function profile(s,cls){
    if(!s||!s.commits)return;
    const shares=KEYS.map(k=>s.areas[k]/s.commits);
    svg.append(svgEl("polygon",{points:shares.map((r,i)=>point(i,r).join(",")).join(" "),class:cls}));
  }
  profile(comparison,"profile comparison-profile");
  profile(summary,"profile");
  if(comparison)svg.setAttribute("aria-label","Radar comparativo: proporción de commits de cada periodo relacionados con cada área; los periodos sin commits no tienen perfil");
  return svg;
}
function control(label,select){
  const node=el("label","",label);node.append(select);return node;
}
function option(value,label){const n=el("option","",label);n.value=value;return n}
function statistic(value,label){
  const node=el("div");node.append(el("strong","",fmt.format(value)),el("span","muted",label));return node;
}
export function renderActivity(root,data,evidence=[]){
  const animspec=data.scope==="animspec_first_parent_commits";
  const areas=animspec?ANIMSPEC_ACTIVITY_AREAS:ACTIVITY_AREAS;
  const KEYS=Object.keys(areas);
  if(animspec)evidence=[]; // The game's evidence is not an AnimSpec association.
  const days=data.days;
  const byDay=new Map(days.map(d=>[d.date,d]));
  const months=[...new Set(days.map(d=>d.date.slice(0,7)))];
  const toolbar=el("div","activity-controls");
  const month=el("select");month.id="activity-month";
  months.forEach(m=>month.append(option(m,mf.format(dayDate(m+"-01")))));
  month.value=months.at(-1);
  const range=el("select");range.id="activity-range";
  range.append(option("month","Mes seleccionado"),option("7","Últimos 7 días"),option("30","Últimos 30 días"),option("all","Todo el histórico"));
  const area=el("select");area.id="activity-area";
  area.append(option("all","Todas las áreas"),...KEYS.map(k=>option(k,areas[k])));
  const compare=el("select");compare.id="activity-compare";
  compare.append(option("none","Sin comparación"),option("previous","Periodo anterior equivalente"),...months.map(m=>option(m,mf.format(dayDate(m+"-01")))));
  const reset=el("button","","Volver al periodo");reset.type="button";reset.hidden=true;
  toolbar.append(control("Mes del calendario",month),control("Periodo del perfil",range),control("Área del calendario",area),control("Comparar con",compare),reset);
  const layout=el("div","activity-layout"),left=el("article","card"),right=el("article","card");
  const calTitle=el("h3","","Calendario"),cal=el("div","activity-calendar");
  cal.setAttribute("aria-label","Días del mes seleccionado");
  left.append(calTitle,el("p","muted","Los números indican commits del área seleccionada, o el total. Un guion indica un día fuera del periodo auditado. "+(animspec?"":" El punto dorado señala evidencias públicas etiquetadas para ese día y área.")),cal);
  const detail=el("div");detail.id="activity-detail";detail.setAttribute("aria-live","polite");right.append(detail);
  layout.append(left,right);
  const caveat=el("p","muted activity-disclaimer","Clasificación automática por rutas, no exclusiva. La suma de áreas puede superar el total. Un cero no demuestra ausencia de trabajo local o en otros repositorios. No equivale al porcentaje terminado.");
  root.replaceChildren(toolbar,layout,caveat);
  let selected=null;
  function periodDays(){
    if(selected)return [byDay.get(selected)];
    if(range.value==="month")return days.filter(d=>d.date.startsWith(month.value));
    if(range.value==="all")return days;
    const start=dayDate(data.through);start.setUTCDate(start.getUTCDate()-Number(range.value)+1);
    return days.filter(d=>dayDate(d.date)>=start);
  }
  function comparisonDays(visible){
    if(compare.value==="none")return null;
    if(compare.value!=="previous")return days.filter(d=>d.date.startsWith(compare.value));
    if(!visible.length)return [];
    const end=dayDate(visible[0].date);
    end.setUTCDate(end.getUTCDate()-1);
    const start=new Date(end);
    start.setUTCDate(start.getUTCDate()-visible.length+1);
    return days.filter(d=>dayDate(d.date)>=start&&dayDate(d.date)<=end);
  }
  function legend(visible,other,summary,reference){
    const node=el("div","activity-legend");
    for(const [cls,label,window,s] of [["current","A · Periodo seleccionado",visible,summary],["reference","B · Periodo de referencia",other,reference]]){
      const row=el("div","legend-row"),swatch=el("span","activity-swatch "+cls);
      swatch.setAttribute("aria-hidden","true");
      const desc=el("div");desc.append(el("strong","",label),el("span","muted",periodLabel(window)+" · "+fmt.format(window.length)+" días auditados · "+fmt.format(s.commits)+" commits"));
      row.append(swatch,desc);node.append(row);
    }
    if(compare.value==="previous"&&other.length!==visible.length)node.append(el("p","muted","La cobertura anterior es parcial o inexistente; no se imputan días sin auditar."));
    if(!summary.commits||!reference.commits)node.append(el("p","muted","Los periodos sin commits no tienen porcentaje ni polígono en el radar."));
    return node;
  }
  function comparisonTable(summary,reference){
    const table=el("table","activity-compare-table"),head=el("thead"),tr=el("tr");
    for(const title of ["Área","A","B","Δ pp"]){const th=el("th","",title);th.scope="col";tr.append(th);}
    head.append(tr);table.append(head);
    const body=el("tbody");
    for(const k of KEYS){
      const row=el("tr"),th=el("th","",areas[k]);th.scope="row";row.append(th);
      const a=percent(summary,k),b=percent(reference,k);
      for(const [s,n] of [[summary,a],[reference,b]]){
        const td=el("td");td.append(el("strong","",formatPercent(n)),el("span","muted",fmt.format(s.areas[k])+" commits"));row.append(td);
      }
      const delta=a===null||b===null?null:a-b;
      row.append(el("td","",delta===null?"—":(delta>0?"+":"")+pctFmt.format(delta)));body.append(row);
    }
    table.append(body);
    const cap=el("caption","muted","Proporción de commits de cada periodo; Δ = A − B en puntos porcentuales.");
    table.prepend(cap);return table;
  }
  function drawDetail(){
    const visible=periodDays(),summary=summarize(visible,areas);
    const other=comparisonDays(visible),reference=other===null?null:summarize(other,areas);
    const heading=selected?dateLabel(selected):range.value==="month"?mf.format(dayDate(month.value+"-01")):range.value==="all"?"Todo el histórico":"Últimos "+range.value+" días";
    const stat=el("div","activity-summary");
    stat.append(statistic(summary.commits,"commits"),statistic(summary.activeDays,"días activos"));
    const coverage=el("p","muted",data.classification==="path_rules_v2"?fmt.format(summary.coordination)+" solo coordinación · "+fmt.format(summary.unclassified-summary.coordination)+" otros sin área asignada · "+fmt.format(summary.partial)+" con rutas sin clasificar.":fmt.format(summary.unclassified)+" sin área asignada · "+fmt.format(summary.partial)+" con rutas sin clasificar.");
    const table=el("div","activity-areas");
    for(const k of KEYS){
      const row=el("div","activity-area"),bar=el("div","activity-bar"),fill=el("span");
      fill.style.width=(summary.commits?summary.areas[k]/summary.commits*100:0)+"%";
      bar.setAttribute("aria-hidden","true");bar.append(fill);
      row.append(el("span","",areas[k]),bar,el("strong","",fmt.format(summary.areas[k])));table.append(row);
    }
    const elements=[el("h3","",heading),stat];
    if(reference)elements.push(legend(visible,other,summary,reference));
    elements.push(radar(summary,reference,areas),table,coverage);
    if(reference){
      const referenceCoverage=data.classification==="path_rules_v2"?fmt.format(reference.coordination)+" solo coordinación · "+fmt.format(reference.unclassified-reference.coordination)+" otros sin área asignada":fmt.format(reference.unclassified)+" sin área asignada";
      elements.push(comparisonTable(summary,reference),el("p","muted","Cobertura B: "+referenceCoverage+" · "+fmt.format(reference.partial)+" con rutas sin clasificar."));
    }
    if(!animspec)elements.push(renderEvidenceList(evidence,{area:area.value,from:visible[0]?.date,through:visible.at(-1)?.date},reference?"Evidencias del periodo A":"Evidencias del periodo"));
    else elements.push(el("p","muted","Sin asociaciones editoriales de AnimSpec en este calendario. Los commits no equivalen a clips creados, aprobados o integrados en el juego."));
    detail.replaceChildren(...elements);
    reset.hidden=selected===null;
  }
  function updateSelection(){
    for(const b of cal.querySelectorAll("button[data-date]"))b.setAttribute("aria-pressed",String(b.dataset.date===selected));
    drawDetail();
  }
  function drawCalendar(){
    const first=dayDate(month.value+"-01");
    calTitle.textContent=mf.format(first);
    const pad=(first.getUTCDay()+6)%7;
    const count=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
    const nodes=["L","M","X","J","V","S","D"].map(x=>el("span","calendar-weekday",x));
    for(let i=0;i<pad;i++)nodes.push(el("span"));
    const value=d=>area.value==="all"?d.commits:d.areas[area.value];
    const max=Math.max(1,...days.filter(d=>d.date.startsWith(month.value)).map(value));
    for(let n=1;n<=count;n++){
      const iso=month.value+"-"+String(n).padStart(2,"0"),d=byDay.get(iso);
      const b=el("button","calendar-day");b.type="button";b.dataset.date=iso;b.disabled=!d;
      const total=d?value(d):null;
      b.dataset.level=String(total?Math.min(4,Math.ceil(total/max*4)):0);
      const evidenceCount=d?filterEvidence(evidence,{area:area.value,from:iso,through:iso}).length:0;
      b.dataset.evidence=String(evidenceCount);
      b.setAttribute("aria-label",dateLabel(iso)+": "+(d?total+" commits":"fuera del periodo auditado")+(evidenceCount?", "+evidenceCount+" evidencias":""));
      b.setAttribute("aria-pressed",String(iso===selected));
      b.append(el("span","",String(n)),el("strong","",d?fmt.format(total):"–"));
      b.addEventListener("click",()=>{selected=iso;updateSelection()});
      nodes.push(b);
    }
    cal.replaceChildren(...nodes);
    drawDetail();
  }
  month.addEventListener("change",()=>{selected=null;range.value="month";drawCalendar()});
  range.addEventListener("change",()=>{selected=null;updateSelection()});
  area.addEventListener("change",drawCalendar);
  compare.addEventListener("change",drawDetail);
  reset.addEventListener("click",()=>{selected=null;updateSelection()});
  drawCalendar();
}

export function renderActivitySelector(root,edition,evidence=[]){
  const source=el("select");source.id="activity-source";
  source.append(option("game","Última Ronda"),option("animspec","AnimSpec"));
  const toolbar=el("div","activity-controls");
  toolbar.append(control("Proyecto",source));
  const status=el("p","muted");status.id="activity-source-status";status.setAttribute("aria-live","polite");
  const panel=el("div");panel.id="activity-source-panel";
  root.replaceChildren(toolbar,status,panel);
  function draw(){
    const animspec=source.value==="animspec";
    const name=animspec?"AnimSpec":"Última Ronda";
    const data=animspec?edition.animspec_activity:edition.activity;
    status.textContent=name+(data?" · Actividad auditada hasta "+dateLabel(data.through)+" (última jornada posiblemente parcial).":" · Sin actividad auditada aprobada para publicación.");
    if(data)renderActivity(panel,data,animspec?[]:evidence);
    else panel.replaceChildren(el("p","empty","El calendario y radar de "+name+" aparecerán cuando se aprueben sus datos. No se muestran valores ficticios."));
  }
  source.addEventListener("change",draw);
  draw();
}
