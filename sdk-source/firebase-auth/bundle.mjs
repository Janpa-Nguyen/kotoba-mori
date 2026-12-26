import {build} from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
const result=await build({entryPoints:['entry.mjs'],bundle:true,platform:'browser',format:'esm',target:'es2020',minify:true,legalComments:'inline',sourcemap:false,metafile:true,outfile:process.argv[2],define:{'process.env.NODE_ENV':'"production"'}});
fs.writeFileSync('bundle-meta.json',JSON.stringify(result.metafile,null,2)+'\n');
console.log(JSON.stringify({inputs:Object.keys(result.metafile.inputs).length,outputs:Object.keys(result.metafile.outputs).length,external:Object.values(result.metafile.outputs).flatMap(o=>o.imports).filter(i=>i.external).length}));