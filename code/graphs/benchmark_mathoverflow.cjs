"use strict";
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),crypto=require("node:crypto");
const engine=require("../../assets/viz/mathoverflow-engine.js");
const directory=path.resolve(__dirname,"../../data/graphs");
(async()=>{
  const bytes=fs.readFileSync(path.join(directory,"mathoverflow.bin"));
  const metadata=JSON.parse(fs.readFileSync(path.join(directory,"mathoverflow-meta.json"),"utf8"));
  if(crypto.createHash("sha256").update(bytes).digest("hex")!==metadata.binarySha256)throw Error("Binary SHA-256 mismatch; rerun preprocessing.");
  const buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),full=engine.decode(buffer);
  const result=await engine.run(full,{size:1000,fraction:1,sourceMode:"high",model:"frequency",repeats:5,seed:42,algorithm:"all",suite:"all"},p=>{
    if(p.stage==="measured")console.log(p.kind,p.size,Math.round(p.progress*100)+"%");
  });
  Object.assign(result,{kind:"reference",environment:{runtime:"Node.js "+process.version,v8:process.versions.v8,platform:process.platform,arch:process.arch,cpu:os.cpus()[0]?.model||"unknown"},dataset:metadata});
  for(const record of result.records)for(const row of Object.values(record.algorithms))if(!row.validation.passed)throw Error(row.validation.message);
  fs.writeFileSync(path.join(directory,"mathoverflow-reference.json"),JSON.stringify(result,null,2)+"\n");
  fs.writeFileSync(path.join(directory,"mathoverflow-reference.js"),"globalThis.MATHOVERFLOW_REFERENCE="+JSON.stringify(result)+";\n");
  console.log("Saved real reference benchmark:",result.records.length,"graphs; all correctness certificates passed.");
})().catch(error=>{console.error(error);process.exitCode=1;});
