/* All user audio stays in this worker. Network input consists exclusively of fixed checked public model files. */
import {TsttWasm,hasSimd128} from './assets/nano-q4-6aa6585d/tstt-wasm.mjs';
const P={"file":"cohere_nano.q4.tstt","bytes":257251836,"sha256":"6aa6585dd473c971d7029cbce13bf3293f885aee09c13f0fe8aa21b6093809ca","chunk_bytes":25165824,"chunks":[{"url":"cohere_nano.q4.tstt.part0","bytes":25165824,"sha256":"c8f85b31f14ed136758822d56862f3fbe1e93e2acb5699f0c98bdc31dd7850a4"},{"url":"cohere_nano.q4.tstt.part1","bytes":25165824,"sha256":"1c5281b9dac06aba32b4637f5fc81b375db2891c3f058d3ec1e2543ce2ad7f60"},{"url":"cohere_nano.q4.tstt.part2","bytes":25165824,"sha256":"db0fe64099497686db40db5fc5d1595bb162afc5020008dbe9313c48f1edf6ff"},{"url":"cohere_nano.q4.tstt.part3","bytes":25165824,"sha256":"88cae87de7b91fbff8501c643701b8f3440b57afa7635b45daa0a0857648eb54"},{"url":"cohere_nano.q4.tstt.part4","bytes":25165824,"sha256":"b785fa88539470a28e9f13415d5455babe98097ab9de2b92da36a57543634559"},{"url":"cohere_nano.q4.tstt.part5","bytes":25165824,"sha256":"bcaf39fdb61dac9e744d69c0be71b723567e466f17392135561c6fd50ec55170"},{"url":"cohere_nano.q4.tstt.part6","bytes":25165824,"sha256":"dab0cdebc23c34f7433337d8956e9760ed957527418af4e8052fc41415251707"},{"url":"cohere_nano.q4.tstt.part7","bytes":25165824,"sha256":"e5f301cfbe84a0fa2712a40ed09112df5b6460650a817a790ec1a1fa966af6fb"},{"url":"cohere_nano.q4.tstt.part8","bytes":25165824,"sha256":"20199d3318bc3d2d0de2f2749183fe2a2148167386e6107f85acd8535506efa3"},{"url":"cohere_nano.q4.tstt.part9","bytes":25165824,"sha256":"44bf863a9f2fe968830799d9935d4af8bc2fa305037c28039966948fa9323bdc"},{"url":"cohere_nano.q4.tstt.part10","bytes":5593596,"sha256":"d3815e1e4a69f25e5e4c7d8ba6ff0b7e14a729973477754dad424d760af2e490"}]}, ROOT='https://tstt.spelabs.ai/models/', keyroot=new URL('./assets/nano-q4-6aa6585d/checked-parts/',import.meta.url);
const LANG=Object.freeze({japanese:'ja',english:'en',vietnamese:'vi',auto:'auto'});
const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
async function bytesChecked(resp,part,onProgress){
 if(!resp?.ok||!resp.body)throw Error('part-fetch');
 // Fixed-size allocation and length cap before parsing. Never pass external bytes to WASM before verification.
 const arr=new Uint8Array(part.bytes),reader=resp.body.getReader();let n=0;
 try{for(;;){const q=await reader.read();if(q.done)break;if(n+q.value.length>arr.length)throw Error('part-size');arr.set(q.value,n);n+=q.value.length;onProgress?.(q.value.length);}}
 finally{if(n!==arr.length)await reader.cancel().catch(()=>{});}
 if(n!==arr.length)throw Error('part-size');if(await digest(arr)!==part.sha256)throw Error('part-integrity');return arr;
}
function manualSource(source){
 if(!Array.isArray(source)||source.length===0)return null;
 if(source.length===1&&source[0] instanceof Blob&&source[0].size===P.bytes)return {whole:source[0]};
 if(source.length===P.chunks.length){
  const map=new Map(source.map(f=>[f.name,f]));
  if(P.chunks.every(c=>map.get(c.url) instanceof Blob&&map.get(c.url).size===c.bytes))return {chunks:map};
 }
 throw Error('local-invalid');
}
function slices(pcm){
 const rate=16000,max=rate*28,min=rate*18;let pos=0;const res=[];
 while(pos<pcm.length){
  if(pcm.length-pos<=max){res.push([pos,pcm.length]);break;}
  // Pick a quiet point before the 28-second bound. Tie-break toward the middle of an actual quiet stretch.
  const energy=at=>{let sm=0;const lo=Math.max(pos,at-1920),hi=Math.min(pcm.length,at+1920);for(let j=lo;j<hi;j+=8)sm+=pcm[j]*pcm[j];return sm/Math.max(1,(hi-lo)/8)};
  let cut=pos+min,score=Infinity;
  for(let i=pos+min;i<=pos+max-3200;i+=320){const e=energy(i);if(e<score){cut=i;score=e;}}
  res.push([pos,cut]);pos=cut;
 }
 return res;
}
let resident=null;
self.onmessage=async ({data:d})=>{
 let eng=resident,ok=false;
 try{
 if(d.model!=='nano'||!(d.audio instanceof Float32Array)||d.audio.length<1600||d.audio.length>4800000||!Object.hasOwn(LANG,d.language))throw Error('invalid');
 if(!hasSimd128())throw Error('simd');
 if(!eng){
 const manual=manualSource(d.modelFiles);
 const runtime=await fetch(new URL('./assets/nano-q4-6aa6585d/tstt-cohere.wasm',import.meta.url),{method:'GET',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',integrity:'sha256-EQRm5KSkikDxLWjyj/JsLPF1IVfClGV9sU4C2oS6HZw='});
 if(!runtime.ok)throw Error('wasm');eng=await TsttWasm.create(await runtime.arrayBuffer(),{log:()=>{}});
 const slot=eng.reserve(P.bytes),cache=manual?null:await self.caches?.open('kotoba-nano-sha256-'+P.sha256).catch(()=>null);
 const idxOffsets=P.chunks.map((_,i)=>P.chunks.slice(0,i).reduce((n,p)=>n+p.bytes,0));
 let committed=0,downloaded=0,last=0;const remoteBytes=inc=>{downloaded+=inc;const t=Date.now();if(t-last>200){last=t;postMessage({stage:'nano-download',mb:downloaded/1e6})}};
 async function part(i){
  const c=P.chunks[i],key=new URL(c.url,keyroot).href;let bytes;
  if(manual){
   const blob=manual.whole?manual.whole.slice(idxOffsets[i],idxOffsets[i]+c.bytes):manual.chunks.get(c.url);
   try{bytes=await bytesChecked(new Response(blob),c)}catch{throw Error('local-invalid')}
  }else{
   const old=await cache?.match(key).catch(()=>null);
   if(old)try{bytes=await bytesChecked(old,c)}catch{await cache.delete(key).catch(()=>{})}
   if(!bytes){
    const response=await fetch(ROOT+c.url,{method:'GET',mode:'cors',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store'});
    bytes=await bytesChecked(response,c,remoteBytes);
    if(cache)await cache.put(key,new Response(bytes,{headers:{'Content-Length':String(c.bytes),'Content-Type':'application/octet-stream'}})).catch(()=>{});
   }
  }
  eng.write(slot,idxOffsets[i],bytes);committed+=bytes.byteLength;
 }
 // Each of 11 known digests covers one exact ordered interval of the aggregate pinned model.
 let next=0;const group=async()=>{while(next<P.chunks.length)await part(next++)};await Promise.all([group(),group()]);
 if(committed!==P.bytes)throw Error('part-size');
 eng.loadReserved(slot);if(d.stream===true)resident=eng;
 }
 eng.setLanguage(LANG[d.language]);eng.setMode('verbatim');
 if(d.stream===true&&d.audio.length>29*16000)throw Error('invalid');
 const ranges=d.stream===true?[[0,d.audio.length]]:slices(d.audio),texts=[],sourceWindows=[];
 for(let i=0;i<ranges.length;i++){
  const [a,b]=ranges[i],input=d.audio.subarray(a,b);let peak=0;for(const z of input)peak=Math.max(peak,Math.abs(z));
  postMessage({stage:'nano-recognize',part:i+1,total:ranges.length});
  if(peak>.00015){const s=eng.transcribe(input).trim();if(s){texts.push(s);sourceWindows.push({text:s,sourceStart:a/16000,sourceEnd:b/16000})}}
  if(d.stream!==true)postMessage({stage:'audio-progress',processedSamples:b,totalSamples:d.audio.length});
 }
 if(!texts.length&&d.stream!==true)throw Error('empty');ok=true;postMessage({stage:'done',text:texts.join('\n'),chunks:[],textOnly:true,sourceWindows});
 }catch(e){postMessage({stage:'error',reason:['simd','local-invalid','empty','part-integrity','part-size'].includes(e?.message)?e.message:'nano-failed'})}
 finally{if(!ok||d.stream!==true){resident=null;try{eng?.destroy()}catch{}}}
};
