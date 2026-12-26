import {wordRows} from './word-cues.js';
/* No telemetry. Only two explicitly pinned public GET URLs are needed for the optional model download. */
const base = new URL('./assets/',self.location.href), originalFetch = self.fetch.bind(self);
const weights={"decoder_model_merged_quantized.onnx":{"bytes":53707539,"raw":"a6beb6baabb66f00b6a686d828c95ffca6146d51900cbad0266cad38f64cf861","packed":35935673,"integrity":"sha256-D0JOC/NSH2706t5M2+ecnzVc0uliNg2E+inwWsF0uvk="},"encoder_model_quantized.onnx":{"bytes":23200850,"raw":"3e345e977b55620a37c0c2b2af0644e019afdfad562dcf71eb929bb7274285f9","packed":15138289,"integrity":"sha256-0DdGxgqoPwkb5XYv7KhfeL5kE5aRu0EbjC2np0aB85E="}};

const small='whisper-small-2d67713f';
const revision='2d67713f236afa48a18992566e7647f6ca848e13';const smallPins={"decoder_model_merged_quantized.onnx":{"size":156780950,"sha":"fcfc6100dc7339e7507e10f8b274350be7c4f8d8b575f0293f94cc0e156d6d24"},"encoder_model_quantized.onnx":{"size":92324809,"sha":"969f5ac12974340386bf7a02ea6626003e5e2dee396ffc6ab0eec282bf55ba06"}};
const smallBase=new URL('./models/'+small+'/',base),baseBase=new URL('./models/whisper-base-64da5728/',base);
const shared=new Set(['tokenizer_config.json','tokenizer.json','preprocessor_config.json']);
const transferred=new Map();let lastTick=0,announced=false;
async function checkedSmall(name,requestURL){
 const pin=smallPins[name];if(!pin)throw Error('Unrecognized model part');
 const cache=await(self.caches?.open('kotoba-asr-small-'+revision).catch(()=>null));
 if(!cache)throw Error('cache');
 const cached=await cache.match(requestURL).catch(()=>null);
 async function checked(response,external){
  if(!response?.ok||!response.body)throw Error('Missing model');
  const item=new Uint8Array(pin.size),reader=response.body.getReader();let n=0;
  try{while(true){
   const part=await reader.read();if(part.done)break;
   if(n+part.value.length>item.length)throw Error('Oversized model');
   item.set(part.value,n);n+=part.value.length;
   if(external){transferred.set(name,n);const now=Date.now();if(now-lastTick>220){lastTick=now;postMessage({stage:'weights',mb:[...transferred.values()].reduce((a,b)=>a+b,0)/1e6})}}
  }}finally{if(n!==pin.size)await reader.cancel().catch(()=>{});}
  if(n!==pin.size)throw Error('Model file incomplete');
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',item)),x=>x.toString(16).padStart(2,'0')).join('');
  if(digest!==pin.sha)throw Error('Model integrity mismatch');
  const make=()=>new Response(item,{headers:{'Content-Length':String(n),'Content-Type':'application/octet-stream'}});
  if(external){try{await cache.put(requestURL,make())}catch{throw Error('cache')}}
  return true;
 }
 if(cached){try{return await checked(cached,false)}catch{await cache.delete(requestURL).catch(()=>{})}}
 // Fixed GET route: no input (audio, transcript, language, filename, cookies or referrer) is part of the URL, headers or body.
 if(!announced){announced=true;postMessage({stage:'waiting'});}
 const address='https://huggingface.co/Xenova/whisper-small/resolve/'+revision+'/onnx/'+name+'?download=true';
 const response=await originalFetch(address,{method:'GET',mode:'cors',credentials:'omit',redirect:'follow',referrerPolicy:'no-referrer',cache:'no-store'});
 const final=new URL(response.url);
 if(final.protocol!=='https:'||!(final.hostname==='huggingface.co'||final.hostname.endsWith('.hf.co')||final.hostname.endsWith('.huggingface.co')))throw Error('Unknown model host');
 return checked(response,true);
}

async function localFetch(input,init){
 const url = new URL(typeof input==='string'||input instanceof URL ? input : input.url,self.location.href);
 if(url.origin!==base.origin || !url.pathname.startsWith(base.pathname) || url.search || url.hash ||
   (init?.method||input?.method||'GET').toUpperCase()!=='GET' || init?.body || input?.body) throw Error('Unexpected resource request');
 if(url.href.startsWith(smallBase.href)){
   const rel=url.href.slice(smallBase.href.length);
   if(!smallSelected)throw Error('Model not requested');
   if(shared.has(rel))return originalFetch(new URL(rel,baseBase),{method:'GET',credentials:'omit'});
   if(rel.startsWith('onnx/')){
     if(!smallPins[rel.slice(5)])throw Error('Unknown model part');
     // A short-lived prep worker verified both raw hashes immediately before this run.
     // It terminates to free verification buffers *before* ONNX compiles either network.
     const verified=await (await caches.open('kotoba-asr-small-'+revision)).match(url.href);
     if(!verified||Number(verified.headers.get('Content-Length'))!==smallPins[rel.slice(5)].size)throw Error('cache');
     return verified;
   }
   if(!['config.json','generation_config.json'].includes(rel))throw Error('Unknown model metadata');
 }
 const mid=new URL('./models/whisper-base-64da5728/onnx/',base).href;
 if(!url.href.startsWith(mid)||!url.pathname.endsWith('.onnx'))return originalFetch(input,init);
 const name=url.href.slice(mid.length),pin=weights[name];if(!pin||typeof pin.raw!=='string')throw Error('Unknown model weight');
 const compressedURL=new URL(name.replace(/\.onnx$/,'.kmw'),mid);
 // An application envelope prevents confusion with HTTP Content-Encoding, including on static CDNs.
 // Subresource Integrity checks exactly the versioned bytes before any decompression.
 const response=await originalFetch(compressedURL,{method:'GET',credentials:'omit',redirect:'error',integrity:pin.integrity});
 if(!response.ok||!response.body)throw Error('Cannot load model');
 let consumed=0,packed=0,decoded=0;
 const header='KMASR001';
 const checked=response.body.pipeThrough(new TransformStream({
  transform(chunk,controller){
   packed+=chunk.byteLength;if(packed>pin.packed)throw Error('Invalid weight size');let i=0;
   while(i<chunk.length&&consumed<header.length){if(chunk[i++]!==header.charCodeAt(consumed++))throw Error('Invalid weight header')}
   if(i<chunk.length)controller.enqueue(chunk.subarray(i));
  },flush(){if(packed!==pin.packed||consumed!==header.length)throw Error('Incomplete model package')}
 })).pipeThrough(new DecompressionStream('gzip')).pipeThrough(new TransformStream({
  transform(chunk,controller){decoded+=chunk.byteLength;if(decoded>pin.bytes)throw Error('Invalid model size');controller.enqueue(chunk)},
  flush(){if(decoded!==pin.bytes)throw Error('Incomplete model')}
 }));
 return new Response(checked,{headers:{'Content-Type':'application/octet-stream','Content-Length':String(pin.bytes)}});
}
let resident=null,residentModel='';
let smallSelected=false;self.fetch=localFetch;
self.onmessage = async ({data}) => {
 try {
  if(data.type==='prepareSmall'){
   for(const name of Object.keys(smallPins)){
    await checkedSmall(name,new URL('onnx/'+name,smallBase).href);
   }
   postMessage({stage:'prepared'});return;
  }
  const {audio,language,model}=data;const wordMode=model==='base-word';if(!wordMode&&model!=='base'&&model!=='small')throw Error('model');smallSelected=model==='small';
  if(!(audio instanceof Float32Array)||audio.length<1600||audio.length>16000*300)throw Error('duration');
  const {pipeline, env}=await import('./assets/runtime-v2.17.2/transformers.min.js');
  env.backends.onnx.logLevel="error";if(smallSelected)env.useBrowserCache=false;env.allowLocalModels=true;env.allowRemoteModels=false;env.localModelPath=new URL('./models/',base).pathname;
  env.backends.onnx.wasm.numThreads=1;env.backends.onnx.wasm.proxy=false;
  env.backends.onnx.wasm.wasmPaths=new URL('./runtime-v2.17.2/',base).href;
  const progress=new Map();let prev=0;
  const asr=resident&&residentModel===model?resident:await pipeline('automatic-speech-recognition',smallSelected?small:'whisper-base-64da5728',{
   quantized:true,local_files_only:true,progress_callback:x=>{
    if(x.status==='progress'){progress.set(x.file,x.loaded||0);const now=Date.now();if(now-prev>250){prev=now;postMessage({stage:'download',mb:[...progress.values()].reduce((a,b)=>a+b,0)/1000000});}}
   }});
  // In the pinned 2.17.2 pipeline num_frames is counted in 10-ms mel hops;
  // its DTW extraction, however, slices the decoder's 20-ms encoder axis
  // directly. Feeding mel frame count includes padding / zero-variance frames.
  if(wordMode&&!asr.model.__kmWordFrames){
   const cfg=asr.processor.feature_extractor.config, M=asr.model.config.max_source_positions;
   const ratio=cfg.chunk_length*cfg.sampling_rate/(cfg.hop_length*M);
   if(ratio!==2||typeof asr.model._extract_token_timestamps!=='function')throw Error('word-runtime');
   const extract=asr.model._extract_token_timestamps.bind(asr.model);
   asr.model._extract_token_timestamps=(out,heads,n)=>{
    try{return extract(out,heads,Math.max(1,Math.min(M,Math.ceil(n/ratio))))}
    finally{out.cross_attentions=null;out.decoder_attentions=null}
   };asr.model.__kmWordFrames=true;
  }
  if(data.stream===true){resident=asr;residentModel=model;}
  postMessage({stage:'recognizing',n:0});
  let n=0,covered=0;
  const out=await asr(audio,{task:'transcribe',...(['japanese','english','vietnamese'].includes(language)?{language}:{}),return_timestamps:wordMode?'word':true,chunk_length_s:30,stride_length_s:5,do_sample:false,num_beams:1,
     chunk_callback:c=>{const i=n++;postMessage({stage:'recognizing',n});
       if(data.stream===true||!Array.isArray(c?.stride)||c.stride.length!==3||!c.stride.every(x=>Number.isFinite(x)&&x>=0))return;
       const [length,left,right]=c.stride.map(x=>Math.round(x*16000)),start=i*20*16000,a=start+left,b=Math.min(audio.length,start+length-right);
       if(length>30*16000||left>5*16000||right>5*16000||a>covered||b<=covered||b<a)return;
       covered=b;postMessage({stage:'audio-progress',processedSamples:covered,totalSamples:audio.length})}});
  if(wordMode){const chunks=wordRows(out,audio.length/16000);postMessage({stage:'done',text:out.text,chunks,wordTiming:'whisper-dtw'});}
  else postMessage({stage:'done',text:out.text,chunks:out.chunks});
 } catch(e){postMessage({stage:'error',reason:String(e?.message||e).slice(0,400)});}
};
