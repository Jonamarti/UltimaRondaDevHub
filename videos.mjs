import {VIDEO_SOURCE_LABELS,CAPTION_LANGUAGES} from "./schema.mjs";
import {evidenceAnchor,renderAreaTags} from "./evidence.mjs";
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
const fmt=new Intl.DateTimeFormat("es-ES",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});
const roleLabels=Object.freeze({review:"Revisión",before:"Antes",after:"Después"});
export function renderVideos(root,studies){
  if(!studies.length){
    root.replaceChildren(el("p","empty","Todavía no hay vídeos aprobados para su publicación. Las grabaciones originales se conservan y revisan por separado."));
    return;
  }
  const cards=[...studies].sort((a,b)=>b.date.localeCompare(a.date)).map(study=>{
    const card=el("article","card video-study");card.id=evidenceAnchor("video",study.id);
    const date=el("time","",fmt.format(new Date(study.date+"T00:00:00Z")));date.dateTime=study.date;
    const sub=el("p","muted");if(study.location)sub.append(study.location+" · ");sub.append(date," · "+VIDEO_SOURCE_LABELS[study.source_type]);
    card.append(sub,el("h3","",study.title),el("p","",study.description),renderAreaTags(study.areas));
    const grid=el("div","video-grid"+(study.clips.length===2?" video-pair":""));
    for(const clip of study.clips){
      const f=el("figure","video-frame"),title=el("figcaption","",roleLabels[clip.role]);
      const video=el("video");video.controls=true;video.preload="none";video.playsInline=true;video.poster="./"+clip.poster;
      video.setAttribute("aria-label",study.title+" · "+roleLabels[clip.role]);
      const source=el("source");source.src="./"+clip.path;source.type=clip.path.endsWith(".webm")?"video/webm":"video/mp4";video.append(source);
      if(clip.captions){
        const track=el("track");track.kind="captions";track.src="./"+clip.captions.path;track.srclang=clip.captions.language;track.label=CAPTION_LANGUAGES[clip.captions.language];track.default=true;video.append(track);
      }
      const fallback=el("a","","Abrir vídeo directamente");fallback.href="./"+clip.path;video.append("Tu navegador no puede reproducir este vídeo. ",fallback);
      const desc=el("p","muted",clip.description);
      const direct=el("a","video-open","Abrir archivo de vídeo");direct.href="./"+clip.path;
      f.append(title,video,desc,direct);grid.append(f);
    }
    card.append(grid);
    if(study.clips.length===2)card.append(el("p","muted","Los dos reproductores tienen controles independientes; las grabaciones no se sincronizan automáticamente."));
    return card;
  });
  root.replaceChildren(...cards);
}
