// Loaded on explicit AI click only. Reuses existing Kotoba session verifier;
// does not invoke ASR, retain API keys, or send a crop for status/auth.
const endpoint='/api/ocr-vision',scope='ocr-vision-gemini-free-v2-adult-vn',model='gemini-3.5-flash-lite';
const check=s=>{if(s.aborted)throw Error('vision-cancelled')};
const requestFailure=(code,phase)=>Object.assign(Error(code),{phase});
// Existing auth revision is only a same-session fence, not eligibility. Older
// client self-declarations are ignored; this mode never reads or creates them.
const declarationKey='kotoba:ocr-declaration:v3',declarationRevisionKey='kotoba:ocr-declaration-session:v1';
const revisionPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const availableProofs=new WeakMap();
function declarationRevision(){
 try{
  let r=localStorage.getItem(declarationRevisionKey);
  if(!revisionPattern.test(r||'')){localStorage.setItem(declarationRevisionKey,crypto.randomUUID());r=localStorage.getItem(declarationRevisionKey);}
  return revisionPattern.test(r||'')?r:null;
 }catch{return null}
}
// Public SDK auth observer: also fences an old account tab's logout while
// an updated OCR page is observing the same browser-local Firebase session.
let authWatchReady=null,authWatchHealthy=false;
function rotateOcrDeclarationRevision(){
 try{localStorage.removeItem(declarationKey)}catch{}
 try{localStorage.setItem(declarationRevisionKey,crypto.randomUUID())}
 catch{try{localStorage.removeItem(declarationRevisionKey)}catch{}}
}
function watchUid(user){return user&&!user.isAnonymous&&typeof user.uid==='string'?user.uid:null}
async function ensureDeclarationWatch(){
 if(authWatchReady)return authWatchReady;
 authWatchReady=(async()=>{
  const sdk=await import('/km-firebase-auth-persistent.js');
  if(typeof sdk.initializeKotobaPersistentAuth!=='function'||typeof sdk.onAuthStateChanged!=='function')return false;
  const a=await sdk.initializeKotobaPersistentAuth(globalThis.KOTOBA_MORI_AUTH_SETTINGS.firebase);
  let previous=watchUid(a.currentUser),failed=false,unsubscribe=null;
  unsubscribe=sdk.onAuthStateChanged(a,user=>{
   const next=watchUid(user);
   if(next!==previous){previous=next;rotateOcrDeclarationRevision()}
  },()=>{
   failed=true;authWatchHealthy=false;authWatchReady=null;rotateOcrDeclarationRevision();
   try{unsubscribe?.()}catch{}
  });
  authWatchHealthy=!failed;return authWatchHealthy;
 })().catch(()=>{authWatchHealthy=false;authWatchReady=null;return false});
 return authWatchReady;
}
function revisionCurrent(r){
 if(r===null)return true;
 try{return revisionPattern.test(r)&&localStorage.getItem(declarationRevisionKey)===r}catch{return false}
}
let configLoad;
async function config(){
 if(globalThis.KOTOBA_MORI_AUTH_SETTINGS?.firebase)return;
 configLoad ||= new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='/auth-config.js';script.onload=resolve;script.onerror=reject;document.head.append(script);
 }).catch(e=>{configLoad=null;throw e});
 await configLoad;
}
export async function session(signal){
 check(signal);const declarationRevisionSnapshot=declarationRevision();await config();check(signal);
 const {token}=await import('/transcribe/groq-client.js');check(signal);
 const auth=await token(signal);check(signal);
 if(!auth||typeof auth.idToken!=='string'||auth.isCurrent?.()!==true||!revisionCurrent(declarationRevisionSnapshot))throw Error('vision-auth');
 const watched=await ensureDeclarationWatch();check(signal);if(!watched||!authWatchHealthy||!revisionPattern.test(declarationRevisionSnapshot||'')||auth.isCurrent?.()!==true||!revisionCurrent(declarationRevisionSnapshot))throw Error('vision-auth');
 const revision=declarationRevisionSnapshot;
 return {...auth,declarationRevision:revision,isCurrent:()=>auth.isCurrent?.()===true&&authWatchHealthy&&revisionCurrent(revision)};
}
async function call(auth,action,body,extra,signal,ms,disclosure=scope){
 check(signal);if(auth.isCurrent?.()!==true)throw Error('vision-auth');
 let res;try{res=await fetch(endpoint,{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(ms)]),
  headers:{Authorization:'Bearer '+auth.idToken,'x-km-ocr-action':action,'x-km-ocr-disclosure':disclosure,...extra},body});}catch{check(signal);if(auth.isCurrent?.()!==true)throw Error('vision-auth');throw requestFailure('vision-transport',action);}
 check(signal);if(auth.isCurrent?.()!==true)throw Error('vision-auth');
 let data;try{data=await res.json();}catch{check(signal);if(auth.isCurrent?.()!==true)throw Error('vision-auth');throw requestFailure('vision-response-unreadable',action);}
 check(signal);if(auth.isCurrent?.()!==true)throw Error('vision-auth');
 if(!res.ok){throw Error(['vision-rate-limit','vision-duplicate','vision-invalid-crop','vision-too-large','vision-denied','vision-failed'].includes(data?.code)?data.code:'vision-unavailable');}
 return data;
}
// Availability comes only from the live fixed-cohort server gate; zero body.
export async function available(auth,signal){
 const d=await call(auth,'status',new Uint8Array(0),{},signal,12000,scope);
 if(d?.code!=='vision-available'||d.provider!=='Google Gemini'||d.model!==model||d.maxBytes!==1800000||d.maxSide!==2048||d.maxPixels!==4000000||d.disclosure!==scope)throw requestFailure('vision-response-unreadable','status');
 const proof=Object.freeze({...d});availableProofs.set(proof,auth);return proof;
}
export async function recognize(auth,png,lang,layout,signal,availability){
 check(signal);if(auth.isCurrent?.()!==true)throw Error('vision-auth');
 if(!availability||availableProofs.get(availability)!==auth||availability.disclosure!==scope)throw Error('vision-unavailable');
 availableProofs.delete(availability);
 if(!(png instanceof ArrayBuffer)||png.byteLength<55||png.byteLength>1800000)throw Error('vision-too-large');
 const d=await call(auth,'recognize',png,{'Content-Type':'image/png','x-km-ocr-consent':'yes','x-km-ocr-non-sensitive':'yes','x-km-ocr-language':lang,'x-km-ocr-layout':String(layout),'x-km-ocr-job':crypto.randomUUID()},signal,36000,scope);
 if(d?.code!=='vision-result'||typeof d.text!=='string'||d.text.length>12000||typeof d.uncertain!=='boolean')throw requestFailure('vision-response-unreadable','recognize');
 return d;
}
