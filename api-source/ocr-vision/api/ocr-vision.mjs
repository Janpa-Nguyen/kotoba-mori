// Vercel Web Standard function. Dedicated environment and separate ledger;
// no production credentials or live setup in the candidate.
import {deploymentSettings,accountVerifier,durableStore,makeService} from '../server/vision-wif-integration.mjs';
import {createVerifier,withVerifiedOidc} from '../server/groq-wif.mjs';
import {makeHandler,admission,provider,out,PATH,DISCLOSURE,MAX_BYTES} from '../server/vision-core.mjs';
import {isCustomerMode} from '../server/vision-customer.mjs';
import {ACTION as OWNER_PREVIEW_ACTION,SELF_ACTION as SELF_OWNER_PREVIEW_ACTION,SAME_SELF_ACTION as SAME_SELF_OWNER_PREVIEW_ACTION,makeOwnerPreview} from '../server/vision-owner-preview.mjs';
function shape(r,c){
 const h=r.headers,u=new URL(r.url),a=h.get('x-km-ocr-action'),n=h.get('content-length');
 return u.pathname===PATH&&!u.search&&r.method==='POST'&&h.get('origin')===c.origin&&(h.get('x-km-ocr-disclosure')===(c.disclosure||DISCLOSURE)||isCustomerMode(c.mode)&&a==='status'&&h.get('x-km-ocr-disclosure')===DISCLOSURE)&&
  /^Bearer [A-Za-z0-9_.-]{1,8192}$/.test(h.get('authorization')||'')&&['status','recognize'].includes(a)&&
  (n===null||/^\d{1,8}$/.test(n)&&Number(n)<=(a==='status'?0:MAX_BYTES))&&
  (a==='status'?!['x-km-ocr-consent','x-km-ocr-non-sensitive','x-km-ocr-job','x-km-ocr-language','x-km-ocr-layout'].some(k=>h.has(k)):
   h.get('x-km-ocr-consent')==='yes'&&h.get('x-km-ocr-non-sensitive')==='yes'&&h.get('content-type')==='image/png'&&!h.get('content-encoding')&&
   /^[a-zA-Z0-9_-]{32,64}$/.test(h.get('x-km-ocr-job')||'')&&['jpn','jpn_vert','eng','vie','jpn+eng','jpn+vie+eng'].includes(h.get('x-km-ocr-language'))&&
   ['3','5','6','7'].includes(h.get('x-km-ocr-layout'))&&(h.get('x-km-ocr-language')==='jpn_vert')===(h.get('x-km-ocr-layout')==='5'));
}
// Injection seam for network-blocked tests only. Default built handler
// executes the exact pinned WIF + Firebase Admin/Firestore constructor.
export function makeDeploymentHandler({env=process.env,network=globalThis.fetch,serviceReady=makeService,loadJose=()=>import('jose'),now=Date.now}={}){
 let saved=null;
 const ownerPreview=makeOwnerPreview({env,network,serviceReady,loadJose,now});
 return {async fetch(request){
  if([OWNER_PREVIEW_ACTION,SELF_OWNER_PREVIEW_ACTION,SAME_SELF_OWNER_PREVIEW_ACTION].includes(request.headers.get('x-km-ocr-action')))return ownerPreview(request);
  try{
   const cfg=deploymentSettings(env);
   if(!shape(request,cfg))return out(403,'vision-denied');
   if(request.signal.aborted)return out(409,'vision-cancelled');
   if(!saved||saved.binding!==cfg.binding){
    const jose=await loadJose();saved={binding:cfg.binding,verify:createVerifier(cfg.wif,{jose,network}),service:null};
   }
   const current=saved;
   return await withVerifiedOidc(request,cfg.wif,{verify:current.verify},async()=>{
    if(request.signal.aborted)return out(409,'vision-cancelled');
    current.service||=Promise.resolve(serviceReady(cfg)).catch(e=>{current.service=null;throw e});
    const service=await current.service;if(!service?.auth||!service?.db)throw Error('service');
    const s=durableStore(cfg,service.db);
    return makeHandler({cfg,verify:accountVerifier(cfg,service.auth),gate:admission(cfg,s,now),send:provider(cfg,network)}).fetch(request);
   });
  }catch{return out(503,'vision-unavailable')}
 }};
}
export default makeDeploymentHandler();
