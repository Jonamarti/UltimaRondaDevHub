// Produce only the allowlisted static website files and explicitly referenced images.
import {readFile,mkdir,copyFile,lstat,realpath} from "node:fs/promises";
import {resolve,dirname,join,relative,isAbsolute} from "node:path";
import {validate,publicMediaPaths,MAX_VIDEO_BYTES,MAX_EDITION_VIDEO_BYTES,MAX_CAPTION_BYTES} from "./schema.mjs";
const root=process.cwd();
const out=resolve(root,"dist");
const data=validate(JSON.parse(await readFile(join(root,"data/content.json"),"utf8")));
const files=new Set(["index.html","styles.css","app.mjs","activity.mjs","areas.mjs","evidence.mjs","videos.mjs","schema.mjs","data/content.json"]);
for(const path of publicMediaPaths(data))files.add(path);
const videos=new Set((data.video_studies??[]).flatMap(s=>s.clips.map(c=>c.path)));
const captions=new Set((data.video_studies??[]).flatMap(s=>s.clips.filter(c=>c.captions).map(c=>c.captions.path)));
let videoBytes=0;
await mkdir(out,{recursive:false}); // refuse to reuse a directory with stale/private files
for(const path of files){
  const source=join(root,path);
  const rel=relative(root,await realpath(source));
  if(isAbsolute(rel)||rel===".."||rel.startsWith("../")||rel.startsWith("..\\")||rel!==path.split("/").join(process.platform==="win32"?"\\":"/"))throw new Error("Noncanonical or symlinked path: "+path);
  const info=await lstat(source);
  if(!info.isFile())throw new Error("Not a regular file: "+path);
  if(videos.has(path)){
    if(info.size===0||info.size>MAX_VIDEO_BYTES)throw new Error("Video size out of bounds: "+path);
    videoBytes+=info.size;if(videoBytes>MAX_EDITION_VIDEO_BYTES)throw new Error("Edition video budget exceeded");
  }
  if(captions.has(path)){
    if(info.size===0||info.size>MAX_CAPTION_BYTES)throw new Error("Caption size out of bounds: "+path);
    const vtt=await readFile(source,"utf8");if(!/^\uFEFF?WEBVTT(?:[ \t]|\r?\n|$)/.test(vtt)&&!/^WEBVTT(?:[ \t]|\r?\n|$)/.test(vtt))throw new Error("Invalid WebVTT header: "+path);
  }
  const target=join(out,path);await mkdir(dirname(target),{recursive:true});await copyFile(source,target);
}
console.log("Prepared "+files.size+" public files; edition="+data.status);
