// Loaded on explicit AI click only. Reuses existing Kotoba session verifier;
// does not invoke ASR, retain API keys, or send a crop for status/auth.
const endpoint='/api/ocr-vision',scope='ocr-vision-gemini-free-v1',customerScope='ocr-vision-gemini-free-v2-adult-vn',declarationScope='ocr-vision-gemini-free-v3-adult-vn-declaration',model='gemini-3.5-flash-lite';
const check=s=>{if(s.aborted)throw Error('vision-cancelled')};
const requestFailure=(code,phase)=>Object.assign(Error(code),{phase});
let configLoad;
async function config(){
 if(globalThis.KOTOBA_MORI_AUTH_SETTINGS?.firebase)return;
 configLoad ||= new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='/auth-config.js';script.onload=resolve;script.onerror=reject;document.head.append(script);
 }).catch(e=>{configLoad=null;throw e});
 await configLoad;
}
export async function session(signal){
 check(signal);await config();check(signal);
 const {token}=await import('/transcribe/groq-client.js');check(signal);
 const auth=await token(signal);check(signal);
 if(!auth||typeof auth.idToken!=='string'||auth.isCurrent?.()!==true)throw Error('vision-auth');
 return auth;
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
 return {...d,disclosure:d.disclosure||scope,declared:declared===true};
}
export async function recognize(auth,png,lang,layout,signal,disclosure,declared=false){
 if(![scope,customerScope,declarationScope].includes(disclosure)||declared===true&&disclosure!==declarationScope)throw Error('vision-unavailable');
 if(!(png instanceof ArrayBuffer)||png.byteLength<55||png.byteLength>1800000)throw Error('vision-too-large');
 const d=await call(auth,'recognize',png,{'Content-Type':'image/png','x-km-ocr-consent':'yes','x-km-ocr-non-sensitive':'yes','x-km-ocr-language':lang,'x-km-ocr-layout':String(layout),'x-km-ocr-job':crypto.randomUUID(),...(declared===true?declarationHeaders():{})},signal,36000,disclosure);
 if(d?.code!=='vision-result'||typeof d.text!=='string'||d.text.length>12000||typeof d.uncertain!=='boolean')throw requestFailure('vision-response-unreadable','recognize');
 return d;
}
