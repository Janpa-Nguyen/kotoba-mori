// Server-only Vercel OIDC -> GCP Workload Identity Federation.
// No service-account private key, ADC fallback, access token in file, or emulator.
import {AsyncLocalStorage} from 'node:async_hooks';
import {markBootstrap,bootstrapStep,hasBootstrapTrace} from './groq-bootstrap-diagnostic.mjs';
const scope='https://www.googleapis.com/auth/cloud-platform';
const id=(v,re)=>typeof v==='string'&&re.test(v);
const slugRE=/^[a-z0-9][a-z0-9_-]{0,99}$/;
export function wifConfig(env){
 markBootstrap('CFG_WIF_MODE');
 if(env.KM_GCP_AUTH_MODE!=='vercel-wif'||env.VERCEL_ENV!=='production'||env.KM_FIREBASE_ADMIN_JSON||env.GOOGLE_APPLICATION_CREDENTIALS||env.FIREBASE_AUTH_EMULATOR_HOST||env.FIRESTORE_EMULATOR_HOST)throw Error('wif-disabled');
 const project=env.GCP_PROJECT_ID,projectNumber=env.GCP_PROJECT_NUMBER,sa=env.GCP_SERVICE_ACCOUNT_EMAIL,team=env.KM_VERCEL_TEAM_SLUG,teamId=env.KM_VERCEL_TEAM_ID,name=env.KM_VERCEL_PROJECT_NAME,projectId=env.KM_VERCEL_PROJECT_ID,pool=env.GCP_WORKLOAD_IDENTITY_POOL_ID,provider=env.GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID;
 markBootstrap('CFG_WIF_IDS');
 if(project!==env.KM_FIREBASE_PROJECT||!id(project,/^[a-z][a-z0-9-]{4,29}$/)||!id(projectNumber,/^[0-9]{6,20}$/)||
 !id(sa,/^[a-z][a-z0-9-]{4,29}@[a-z][a-z0-9-]{4,29}\.iam\.gserviceaccount\.com$/)||!sa.endsWith('@'+project+'.iam.gserviceaccount.com')||
 !id(pool,/^[a-z][a-z0-9-]{3,31}$/)||!id(provider,/^[a-z][a-z0-9-]{3,31}$/)||!id(team,slugRE)||!id(name,slugRE)||!id(teamId,/^team_[A-Za-z0-9]{8,64}$/)||!id(projectId,/^prj_[A-Za-z0-9]{8,64}$/)||
 env.VERCEL_PROJECT_ID&&env.VERCEL_PROJECT_ID!==projectId||env.VERCEL_TARGET_ENV&&env.VERCEL_TARGET_ENV!=='production'||
 !id(env.VERCEL_DEPLOYMENT_ID,/^dpl_[A-Za-z0-9]{8,64}$/))throw Error('invalid-wif-config');
 return Object.freeze({project,projectNumber,sa,pool,provider,team,teamId,name,projectId,issuer:'https://oidc.vercel.com/'+team,jwtAudience:'https://vercel.com/'+team,
 subject:'owner:'+team+':project:'+name+':environment:production',stsAudience:'//iam.googleapis.com/projects/'+projectNumber+'/locations/global/workloadIdentityPools/'+pool+'/providers/'+provider,deploymentId:env.VERCEL_DEPLOYMENT_ID});
}
export function requireClaims(c,claims,now=Math.floor(Date.now()/1000)){
 // Local defense in depth, called only AFTER JWT cryptographic verification.
 if(claims.iss!==c.issuer||claims.aud!==c.jwtAudience||claims.sub!==c.subject||claims.owner!==c.team||claims.owner_id!==c.teamId||
 claims.project!==c.name||claims.project_id!==c.projectId||claims.environment!=='production'||!id(claims.deployment_id,/^dpl_[A-Za-z0-9]{8,64}$/)||
 claims.deployment_id!==c.deploymentId||!Number.isSafeInteger(claims.iat)||!Number.isSafeInteger(claims.nbf)||!Number.isSafeInteger(claims.exp)||
 claims.nbf>now+5||claims.iat>now+5||claims.exp<=now||Math.abs(claims.nbf-claims.iat)>60||claims.exp<=claims.nbf||claims.exp-claims.iat>7230||
 Object.hasOwn(claims,'custom_environment_id')||Object.hasOwn(claims,'user_id'))throw Error('oidc-claim-mismatch');
 return true;
}
export function verifierOptions(c){return {algorithms:['RS256'],issuer:c.issuer,audience:c.jwtAudience,subject:c.subject,clockTolerance:5,
 requiredClaims:['iss','aud','sub','iat','nbf','exp','owner','owner_id','project','project_id','environment','deployment_id']}}
export function createVerifier(c,{jose,network}){
 let keysPromise;
 async function setup(){
  // Trust only the fixed Vercel team discovery URL; never follow caller JWT URLs.
  const res=await network(c.issuer+'/.well-known/openid-configuration',{redirect:'error',signal:AbortSignal.timeout(5000)});
  if(!res.ok)throw Error('discovery');const text=await res.text();if(text.length>65536)throw Error('discovery-limit');
  const doc=JSON.parse(text),url=new URL(doc.jwks_uri);
  if(doc.issuer!==c.issuer||url.origin!=='https://oidc.vercel.com'||url.username||url.password||url.search||url.hash)throw Error('untrusted-jwks');
  return jose.createRemoteJWKSet(url,{timeoutDuration:5000,cacheMaxAge:600000,[jose.customFetch]:(url,opts)=>network(url,{...opts,redirect:'error'})});
 }
 return async token=>{
  markBootstrap('OIDC_FORMAT');
  if(typeof token!=='string'||token.length>16384||!/^[-\w]+\.[-\w]+\.[-\w]+$/.test(token))throw Error('no-oidc');
  markBootstrap('OIDC_DISCOVERY');
  keysPromise ||= setup().catch(e=>{keysPromise=null;throw e});
  const jwks=await keysPromise;
  markBootstrap('OIDC_SIGNATURE');
  const check=await jose.jwtVerify(token,jwks,verifierOptions(c));
  markBootstrap('OIDC_CLAIMS');
  requireClaims(c,check.payload);return true;
 };
}
export const requestOidc=new AsyncLocalStorage();
export function clients(c,{ExternalAccountClient,GoogleAuth},tokenSupplier=async()=>{
 const token=requestOidc.getStore();if(!token)throw Error('no-verified-request-token');return token;
}){
 // Official Google STS external-account exchange + service account impersonation;
 // provider also verifies issuer/signature/audience and immutable attributes.
 const external=ExternalAccountClient.fromJSON({type:'external_account',audience:c.stsAudience,subject_token_type:'urn:ietf:params:oauth:token-type:jwt',
 token_url:'https://sts.googleapis.com/v1/token',
 service_account_impersonation_url:'https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/'+c.sa+':generateAccessToken',
 subject_token_supplier:{getSubjectToken:tokenSupplier}});
 if(!external)throw Error('wif-client');
 // Observe existing Google SDK transport only. No added request, retry, or log
 // of options, URL, headers, response, or error. Nested stages restore on success.
 // google-auth-library 11.4.1 uses a separate STS credential transporter.
 // Deduplicate in case they are shared; all original options and receiver unchanged.
 try{for(const transporter of new Set([external.transporter,external.stsCredential?.transporter])){
  try{
   if(!transporter||typeof transporter.request!=='function')continue;
   const original=transporter.request;
   transporter.request=function(options,...args){
    if(!hasBootstrapTrace())return original.call(this,options,...args);
    let stage=null;try{const url=String(options?.url||'');stage=url==='https://sts.googleapis.com/v1/token'?'WIF_STS':url==='https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/'+c.sa+':generateAccessToken'?'WIF_IMPERSONATION':null}catch{}
    return stage?bootstrapStep(stage,()=>original.call(this,options,...args)):original.call(this,options,...args);
   };
  }catch{/* unsupported/read-only transport: keep original behavior, coarse stage */}
 }}catch{/* telemetry is never a prerequisite for credentials */}
 external.scopes=[scope];
 const auth=new GoogleAuth({authClient:external,projectId:c.project,scopes:[scope]});
 const credential={async getAccessToken(){return bootstrapStep('WIF_EXCHANGE',async()=>{
  const t=await external.getAccessToken();markBootstrap('WIF_TOKEN_SHAPE');const expiry=external.credentials?.expiry_date,expires=Math.floor((expiry-Date.now())/1000);
  if(typeof t?.token!=='string'||!t.token||!Number.isFinite(expires)||expires<=0)throw Error('wif-token');
  return {access_token:t.token,expires_in:expires};
 })}};
 return {auth,credential};
}
export async function withVerifiedOidc(request,c,{verify},fn){
 markBootstrap('OIDC_HEADER');
 const raw=request.headers.get('x-vercel-oidc-token');
 if(!raw)throw Error('no-vercel-request-token');
 // Vercel documents x-vercel-oidc-token in the Web Request for Function runtime.
 // Reading only this header avoids the SDK's development CLI/file/env fallback.
 if(await verify(raw)!==true)throw Error('oidc-unverified');return requestOidc.run(raw,fn);
}

