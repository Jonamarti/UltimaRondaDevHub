// Produce only the allowlisted static website files and explicitly referenced images.
import {readFile,mkdir,copyFile,lstat,realpath} from "node:fs/promises";
import {resolve,dirname,join,relative,isAbsolute} from "node:path";
import {validate,publicMediaPaths} from "./schema.mjs";
const root=process.cwd();
const out=resolve(root,"dist");
const data=validate(JSON.parse(await readFile(join(root,"data/content.json"),"utf8")));
const files=new Set(["index.html","styles.css","app.mjs","activity.mjs","areas.mjs","evidence.mjs","schema.mjs","data/content.json"]);
for(const path of publicMediaPaths(data))files.add(path);
await mkdir(out,{recursive:false}); // refuse to reuse a directory with stale/private files
for(const path of files){
  const source=join(root,path);
  const rel=relative(root,await realpath(source));
  if(isAbsolute(rel)||rel===".."||rel.startsWith("../")||rel.startsWith("..\\")||rel!==path.split("/").join(process.platform==="win32"?"\\":"/"))throw new Error("Noncanonical or symlinked path: "+path);
  if(!(await lstat(source)).isFile())throw new Error("Not a regular file: "+path);
  const target=join(out,path);await mkdir(dirname(target),{recursive:true});await copyFile(source,target);
}
console.log("Prepared "+files.size+" public files; edition="+data.status);
