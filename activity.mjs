import {ACTIVITY_AREAS} from "./schema.mjs";
const KEYS=Object.keys(ACTIVITY_AREAS);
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
export function summarize(days){
  const out={commits:0,activeDays:0,unclassified:0,coordination:0,partial:0,areas:Object.fromEntries(KEYS.map(k=>[k,0]))};
  for(const d of days){
    out.commits+=d.commits;out.activeDays+=d.commits>0?1:0;
    out.unclassified+=d.unclassified_commits;out.coordination+=d.coordination_only_commits??0;out.partial+=d.commits_with_unclassified_paths;
    for(const k of KEYS)out.areas[k]+=d.areas[k];
  }
  return out;
}
function radar(summary){
  const svg=svgEl("svg",{viewBox:"0 0 360 310",class:"activity-radar",role:"img","aria-label":"Radar: proporción de commits relacionados con cada área"});
  svg.append(svgEl("title",{},"Actividad por área; escala común de 0 a 100 % de los commits del periodo"));
  const point=(i,r)=>[180+100*r*Math.sin(i*Math.PI/4),150-100*r*Math.cos(i*Math.PI/4)];
  const points=r=>KEYS.map((_,i)=>point(i,r).join(",")).join(" ");
  for(const r of [.25,.5,.75,1])svg.append(svgEl("polygon",{points:points(r),class:"ring"}));
  KEYS.forEach((k,i)=>{
    const [x,y]=point(i,1);
    svg.append(svgEl("line",{x1:180,y1:150,x2:x,y2:y,class:"axis"}));
    const [lx,ly]=point(i,1.13);
    const anchor=i===0||i===4?"middle":i<4?"start":"end";
    const text=svgEl("text",{x:lx,y:ly+3,"text-anchor":anchor},ACTIVITY_AREAS[k]);
    if(i===2){text.setAttribute("x","350");text.setAttribute("text-anchor","end");text.setAttribute("y",ly-10)}
    if(i===6){text.setAttribute("x","10");text.setAttribute("text-anchor","start");text.setAttribute("y",ly-10)}
    if(i===1||i===3){text.setAttribute("x","350");text.setAttribute("text-anchor","end")}
    if(i===5||i===7){text.setAttribute("x","10");text.setAttribute("text-anchor","start")}
    svg.append(text);
  });
  const shares=KEYS.map(k=>summary.commits?summary.areas[k]/summary.commits:0);
  svg.append(svgEl("polygon",{points:shares.map((r,i)=>point(i,r).join(",")).join(" "),class:"profile"}));
  return svg;
}
function control(label,select){
  const node=el("label","",label);node.append(select);return node;
}
function option(value,label){const n=el("option","",label);n.value=value;return n}
function statistic(value,label){
  const node=el("div");node.append(el("strong","",fmt.format(value)),el("span","muted",label));return node;
}
export function renderActivity(root,data){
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
  area.append(option("all","Todas las áreas"),...KEYS.map(k=>option(k,ACTIVITY_AREAS[k])));
  const reset=el("button","","Volver al periodo");reset.type="button";reset.hidden=true;
  toolbar.append(control("Mes del calendario",month),control("Periodo del perfil",range),control("Área del calendario",area),reset);
  const layout=el("div","activity-layout"),left=el("article","card"),right=el("article","card");
  const calTitle=el("h3","","Calendario"),cal=el("div","activity-calendar");
  cal.setAttribute("aria-label","Días del mes seleccionado");
  left.append(calTitle,el("p","muted","Los números indican commits del área seleccionada, o el total. Un guion indica un día fuera del periodo auditado."),cal);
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
  function drawDetail(){
    const visible=periodDays(),summary=summarize(visible);
    const heading=selected?dateLabel(selected):range.value==="month"?mf.format(dayDate(month.value+"-01")):range.value==="all"?"Todo el histórico":"Últimos "+range.value+" días";
    const stat=el("div","activity-summary");
    stat.append(statistic(summary.commits,"commits"),statistic(summary.activeDays,"días activos"));
    const coverage=el("p","muted",data.classification==="path_rules_v2"?fmt.format(summary.coordination)+" solo coordinación · "+fmt.format(summary.unclassified-summary.coordination)+" otros sin área asignada · "+fmt.format(summary.partial)+" con rutas sin clasificar.":fmt.format(summary.unclassified)+" sin área asignada · "+fmt.format(summary.partial)+" con rutas sin clasificar.");
    const table=el("div","activity-areas");
    for(const k of KEYS){
      const row=el("div","activity-area"),bar=el("div","activity-bar"),fill=el("span");
      fill.style.width=(summary.commits?summary.areas[k]/summary.commits*100:0)+"%";
      bar.setAttribute("aria-hidden","true");bar.append(fill);
      row.append(el("span","",ACTIVITY_AREAS[k]),bar,el("strong","",fmt.format(summary.areas[k])));table.append(row);
    }
    detail.replaceChildren(el("h3","",heading),stat,radar(summary),table,coverage);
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
      b.setAttribute("aria-label",dateLabel(iso)+": "+(d?total+" commits":"fuera del periodo auditado"));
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
  reset.addEventListener("click",()=>{selected=null;updateSelection()});
  drawCalendar();
}
