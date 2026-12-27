// Loaded on explicit AI click only. Reuses existing Kotoba session verifier;
// does not invoke ASR, retain API keys, or send a crop for status/auth.
const endpoint='/api/ocr-vision',scope='ocr-vision-gemini-free-v1',customerScope='ocr-vision-gemini-free-v2-adult-vn',declarationScope='ocr-vision-gemini-free-v3-adult-vn-declaration',model='gemini-3.5-flash-lite';
const check=s=>{if(s.aborted)throw Error('vision-cancelled')};
const requestFailure=(code,phase)=>Object.assign(Error(code),{phase});
// A convenience cache only, never eligibility authority. No UID, token, age or image is retained.
export const DECLARATION_CACHE_VERSION='ocr-declaration-session-v3';
const declarationKey='kotoba:ocr-declaration:v3',declarationRevisionKey='kotoba:ocr-declaration-session:v1';
const revisionPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const digestPattern=/^[a-f0-9]{64}$/;
const declarationProofs=new WeakMap(),declarationContexts=new WeakMap();
function sealDeclarationContext(context,auth){Object.freeze(context);declarationContexts.set(context,auth);return context}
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
async function declarationFingerprint(auth,signal){
 check(signal);if(auth.isCurrent?.()!==true)throw Error('vision-auth');
 // Only a cache discriminator from the SDK session; the server authenticates
 // the signed token and verifies eligibility again before any crop is sent.
 try{
  if(typeof auth.uid!=='string'||!auth.uid||auth.uid.length>128||typeof auth.idToken!=='string'||auth.idToken.length>8192)return null;
  const parts=auth.idToken.split('.');if(parts.length!==3||!parts.every(p=>/^[A-Za-z0-9_-]+$/.test(p)))return null;
  const encoded=parts[1].replace(/-/g,'+').replace(/_/g,'/'),raw=atob(encoded.padEnd(Math.ceil(encoded.length/4)*4,'='));
  const c=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(raw,x=>x.charCodeAt(0))));
  if(c.sub!==auth.uid||typeof c.aud!=='string'||!/^[a-z][a-z0-9-]{4,29}$/.test(c.aud)||c.iss!=='https://securetoken.google.com/'+c.aud||!Number.isSafeInteger(c.auth_time)||c.auth_time<=0||c.auth_time>Math.floor(Date.now()/1000)+300||c.firebase?.sign_in_provider!=='password'||Object.hasOwn(c.firebase,'tenant'))return null;
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(['kotoba-ocr-affirmative-declaration',declarationScope,c.iss,c.aud,auth.uid,c.auth_time])));
  check(signal);if(auth.isCurrent?.()!==true)throw Error('vision-auth');
  return Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
 }catch(e){check(signal);if(auth.isCurrent?.()!==true||e?.message==='vision-auth')throw Error('vision-auth');return null}
}
function matchingDeclaration(raw,context){
 try{const x=JSON.parse(raw);return x&&Object.keys(x).length===3&&x.scope===declarationScope&&x.fingerprint===context.fingerprint&&x.revision===context.revision}catch{return false}
}
export async function declarationContext(auth,signal){
 const revision=revisionPattern.test(auth.declarationRevision||'')?auth.declarationRevision:null;
 const fingerprint=await declarationFingerprint(auth,signal);
 check(signal);if(auth.isCurrent?.()!==true||!revisionCurrent(revision))throw Error('vision-auth');
 const context={fingerprint,revision,remembered:false};
 if(!fingerprint||!revision)return sealDeclarationContext(context,auth);
 try{
  const raw=localStorage.getItem(declarationKey);
  context.remembered=matchingDeclaration(raw,context);
  if(raw&&!context.remembered&&revisionCurrent(revision)&&localStorage.getItem(declarationKey)===raw)localStorage.removeItem(declarationKey);
 }catch{}
 return sealDeclarationContext(context,auth);
}
export function forgetDeclaration(context){
 // A stale account must not delete a newer tab's different declaration.
 if(!context?.fingerprint||!context.revision||!revisionCurrent(context.revision))return;
 try{const raw=localStorage.getItem(declarationKey);if(matchingDeclaration(raw,context)&&localStorage.getItem(declarationKey)===raw)localStorage.removeItem(declarationKey)}catch{}
}
export function rememberConfirmedDeclaration(auth,context,availability){
 // Only the result produced by available() after an actual successful V3
 // zero-body status is accepted. ocr.js calls this only after affirmative UI.
 if(declarationProofs.get(availability)!==auth||declarationContexts.get(context)!==auth)return false;
 declarationProofs.delete(availability);
 if(!digestPattern.test(context?.fingerprint||'')||!revisionPattern.test(context?.revision||'')||auth.isCurrent?.()!==true||!revisionCurrent(context.revision))return false;
 try{
  const raw=JSON.stringify({scope:declarationScope,fingerprint:context.fingerprint,revision:context.revision});
  localStorage.setItem(declarationKey,raw);
  if(auth.isCurrent?.()!==true||!revisionCurrent(context.revision)){
   if(localStorage.getItem(declarationKey)===raw)localStorage.removeItem(declarationKey);
   return false;
  }
  return localStorage.getItem(declarationKey)===raw;
 }catch{return false}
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
 const watched=await ensureDeclarationWatch();check(signal);if(auth.isCurrent?.()!==true||!revisionCurrent(declarationRevisionSnapshot))throw Error('vision-auth');
 const revision=watched&&authWatchHealthy?declarationRevisionSnapshot:null;
 return {...auth,declarationRevision:revision,isCurrent:()=>auth.isCurrent?.()===true&&(revision===null||authWatchHealthy&&revisionCurrent(revision))};
}
async function call(auth,action,body,extra,signal,ms,disclosure=scope){
 check(signal);if(auth.isCurrent?.()!==true)throw Error('vision-auth');
 let res;try{res=await fetch(endpoint,{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(ms)]),
  headers:{Authorization:'Bearer '+auth.idToken,'x-km-ocr-action':action,'x-km-ocr-disclosure':disclosure,...extra},body});}catch{check(signal);if(auth.isCurrent?.()!==true)throw Error('vision-auth');throw requestFailure('vision-transport',action);}
 check(signal);if(auth.isCurrent?.()!==true)throw Error('vision-auth');
 let data;try{data=await res.json();}catch{check(signal);if(auth.isCurrent?.()!==true)throw Error('vision-auth');throw requestFailure('vision-response-unreadable',action);}
 check(signal);if(auth.isCurrent?.()!==true)throw Error('vision-auth');
 if(!res.ok){if(action==='status'&&disclosure===scope&&res.status===403&&data?.code==='vision-eligibility-required'&&data.disclosure===declarationScope)return {code:'vision-eligibility-required',disclosure:declarationScope};throw Error(['vision-rate-limit','vision-duplicate','vision-invalid-crop','vision-too-large','vision-denied','vision-failed'].includes(data?.code)?data.code:'vision-unavailable');}
 return data;
}
const declarationHeaders=()=>({'x-km-ocr-adult-declaration':'18-plus','x-km-ocr-free-terms':declarationScope});
export async function available(auth,signal,declared=false){
 const d=await call(auth,'status',new Uint8Array(0),declared===true?declarationHeaders():{},signal,12000,declared===true?declarationScope:scope);
 if(declared!==true&&d?.code==='vision-eligibility-required'&&d.disclosure===declarationScope)return {eligibilityRequired:true,disclosure:declarationScope};
 if(d?.code!=='vision-available'||d.provider!=='Google Gemini'||d.model!==model||d.maxBytes!==1800000||d.maxSide!==2048||d.maxPixels!==4000000||d.disclosure!==undefined&&![customerScope,declarationScope].includes(d.disclosure)||declared===true&&d.disclosure!==declarationScope)throw requestFailure('vision-response-unreadable','status');
 const result={...d,disclosure:d.disclosure||scope,declared:declared===true};
 if(result.declared===true)declarationProofs.set(result,auth);
 return result;
}
export async function recognize(auth,png,lang,layout,signal,disclosure,declared=false){
 if(![scope,customerScope,declarationScope].includes(disclosure)||declared===true&&disclosure!==declarationScope)throw Error('vision-unavailable');
 if(!(png instanceof ArrayBuffer)||png.byteLength<55||png.byteLength>1800000)throw Error('vision-too-large');
 const d=await call(auth,'recognize',png,{'Content-Type':'image/png','x-km-ocr-consent':'yes','x-km-ocr-non-sensitive':'yes','x-km-ocr-language':lang,'x-km-ocr-layout':String(layout),'x-km-ocr-job':crypto.randomUUID(),...(declared===true?declarationHeaders():{})},signal,36000,disclosure);
 if(d?.code!=='vision-result'||typeof d.text!=='string'||d.text.length>12000||typeof d.uncertain!=='boolean')throw requestFailure('vision-response-unreadable','recognize');
 return d;
}
