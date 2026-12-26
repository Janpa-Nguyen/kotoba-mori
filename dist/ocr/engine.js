'use strict';
// This outer owned Worker can be terminated even during OCR initialization; no image leaves it.
let engine=null, loadedLanguage=null, busy=false, active=null;
const base=new URL('/ocr/',self.location.origin).href;
const allowed=new Set(['jpn','jpn_vert','eng','vie','jpn+eng','jpn+vie+eng']);
try{importScripts(base+'photo.js');}catch{/* Original OCR remains available when enhancement asset is unavailable. */}
const notify=(type,detail={})=>self.postMessage({type,id:active,...detail});
async function prepare(language){
 if(engine&&loadedLanguage===language)return;
 if(engine){await engine.terminate();engine=null;loadedLanguage=null;}
 if(!self.Tesseract)importScripts(base+'vendor/tesseract.min.js');
 engine=await self.Tesseract.createWorker(language,1,{
   workerPath:base+'vendor/worker.min.js',corePath:base+'vendor/core/tesseract-core-lstm.wasm.js',langPath:base+'models',
   workerBlobURL:false,legacyCore:false,legacyLang:false,gzip:false,
   cachePath:'kotoba-ocr-tessbest410-v7',cacheMethod:'write',
   logger:msg=>notify('progress',{phase:String(msg.status||''),value:Number.isFinite(msg.progress)?msg.progress:null}),
   errorHandler:err=>notify('engine-warning',{message:String(err?.message||err)})
 });
 loadedLanguage=language;
}
self.onmessage=async ({data:m})=>{
 if(!m||m.type!=='recognize'||busy||!allowed.has(m.lang)||![3,5,6,7].includes(m.psm)||!(m.png instanceof ArrayBuffer))return;
 active=m.id;busy=true;
 try{
  await prepare(m.lang);await engine.setParameters({tessedit_pageseg_mode:String(m.psm)});
  const mode=['auto','photo','original'].includes(m.photoMode)?m.photoMode:'auto';
  let image={bytes:new Uint8Array(m.png),changed:false};
  try{if(mode!=='original'&&self.KotobaPhoto?.prepare){notify('progress',{phase:'preparing photo',value:null});image=await self.KotobaPhoto.prepare(image.bytes,mode,m.psm);}}catch{/* Original chosen crop is the fallback. */}
  let data=(await engine.recognize(image.bytes,{}, {text:true,blocks:true})).data;
  // Auto can be harmful for a character touching an answer rule. A low-confidence
  // transformed photo is a reason to compare the untouched crop, not to guess text.
  // Model confidence is only a heuristic; the explicit original option still exists.
  let compared=false,disagree=false;
  if(mode==='auto'&&image.changed){
   notify('progress',{phase:'recognizing text',value:null});
   const original=(await engine.recognize(new Uint8Array(m.png),{}, {text:true,blocks:true})).data;
   compared=true;
   const comparable=x=>String(x?.text||'').normalize('NFKC').replace(/\s+/gu,'');
   disagree=comparable(data)!==comparable(original);
   const oldScore=Number.isFinite(original.confidence)?original.confidence:0;
   const newScore=Number.isFinite(data.confidence)?data.confidence:0;
   if(String(original.text||'').trim()&&(!String(data.text||'').trim()||oldScore>=newScore+5)){data=original;image={changed:false};}
  }
  let low=0,total=0;
  for(const block of(data.blocks||[]))for(const p of(block.paragraphs||[]))for(const l of(p.lines||[]))for(const w of(l.words||[]))if(String(w.text||'').trim()&&Number.isFinite(w.confidence)){total++;if(w.confidence<80)low++;}
  notify('result',{text:typeof data.text==='string'?data.text:'',confidence:Number.isFinite(data.confidence)?data.confidence:null,low,total,photoEnhanced:image.changed,photoCompared:compared,photoDisagreed:disagree});
 }catch(err){notify('error',{message:String(err?.message||err).slice(0,240)});try{if(engine)await engine.terminate()}catch{}engine=null;loadedLanguage=null;}
 finally{busy=false;active=null;}
};
