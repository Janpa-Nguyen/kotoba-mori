// V260 opt-in customer policy. No authorization granted by self-assertion,
// username, email, browser IP alone, or an uploaded document.
// All grants are externally approved adult-VN eligibility records in the
// existing fixed OCR ledger; this module does not create/modify grants.
import {createHash} from 'node:crypto';
export const CUSTOMER_MODE='approved-adult-vn-v2';
export const CUSTOMER_DISCLOSURE='ocr-vision-gemini-free-v2-adult-vn';
export const SELF_MODE='self-declared-adult-vn-v2';
export const SELF_DISCLOSURE='ocr-vision-gemini-free-v3-adult-vn-declaration';
export const SELF_SCOPE='ADULT_ONLY_CLIENT_SELF_DECLARATION_POLICY_CONFIRMED';
export const isCustomerMode=mode=>mode===CUSTOMER_MODE||mode===SELF_MODE;
// This declaration is NOT independent age verification. Only an explicitly
// adult-only online API client policy may activate this separate mode.
export function explicitAdultDeclaration(cfg,headers){
 return cfg.mode===SELF_MODE&&headers.get('x-km-ocr-disclosure')===SELF_DISCLOSURE&&
  headers.get('x-km-ocr-adult-declaration')==='18-plus'&&headers.get('x-km-ocr-free-terms')===SELF_DISCLOSURE;
}
export const CUSTOMER_SCOPE='ADULT_VN_APPROVED_COHORT_ONLY';
export const REGION_SOURCE='VERCEL_IP_COUNTRY_VERIFIED';
// Storage bound only, not per-person, per-key, or provider usage cap.
// Firestore doc must fit its supported size; attempts remain <=500.
export const GRANT_BYTES_LIMIT=500_000;
export const memberHash=uid=>createHash('sha256').update('ocr-owner:'+uid).digest('hex');
const hex=/^[a-f0-9]{64}$/;
const millis=x=>Number.isSafeInteger(x)&&x>=0;
const keys=(x,want)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===want;
export function validGrants(grants){
 if(!Array.isArray(grants))return false;
 // Validate bounded serialized length before any admission. Each exact
 // grant has finite, canonical primitive fields only. Sorted unique IDs.
 let bytes=2,prev='';
 for(const g of grants){
  if(!keys(g,'adult,approvedAt,expiresAt,member,region,terms')||typeof g.member!=='string'||!hex.test(g.member)||g.member<=prev||
     g.region!=='VN'||g.adult!==true||g.terms!==CUSTOMER_DISCLOSURE||!millis(g.approvedAt)||!millis(g.expiresAt)||g.expiresAt<=g.approvedAt)return false;
  bytes+=Buffer.byteLength(JSON.stringify(g),'utf8')+1;if(bytes>GRANT_BYTES_LIMIT)return false;
  prev=g.member;
 }
 return true;
}
export function customerPolicyConfirmed(env){
 return env.KM_OCR_VISION_CUSTOMER_SCOPE===(env.KM_OCR_VISION_PILOT===SELF_MODE?SELF_SCOPE:CUSTOMER_SCOPE)&&env.KM_OCR_VISION_CUSTOMER_REGION_SOURCE===REGION_SOURCE;
}
export function customerAllowed(cfg,s,uid,region,at,declared=false){
 // Exact, independently verified existing owner remains eligible under
 // incumbent owner terms. No customer receives owner/administration rights.
 if(uid===cfg.ownerUid)return true;
 if(!isCustomerMode(cfg.mode)||cfg.regionSource!==REGION_SOURCE||region!=='VN'||!millis(at)||!validGrants(s.grants))return false;
 // Existing approved grants are preserved as history in this mode; they
 // are not auto-created, changed, read as age proof or required for access.
 if(cfg.mode===SELF_MODE)return cfg.adultClientPolicy===SELF_SCOPE&&declared===true;
 const member=memberHash(uid),g=s.grants.find(x=>x.member===member);
 return !!g&&g.approvedAt<=at&&at<g.expiresAt;
}
// Vercel country provenance MUST be verified in actual staged runtime
// before the nonsecret REGION_SOURCE pin can be set. No browser claims,
// X-Forwarded-For or country query parameters used here. Missing, multiple,
// malformed or non-VN provider country denies nonowner.
export function verifiedArrivalRegion(cfg,headers){
 return isCustomerMode(cfg.mode)&&cfg.regionSource===REGION_SOURCE&&headers.get('x-vercel-ip-country')==='VN'?'VN':null;
}

