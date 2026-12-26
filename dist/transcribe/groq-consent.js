// Native HTML dialog; no browser confirm, no stored agreement or identity/token.
let pending=false;
const $=id=>document.getElementById(id);
const modelName=m=>m==='groq-large'?'Groq Large v3':'Groq Turbo';
const elapsed=s=>{const n=Math.max(0,Math.round(s));return Math.floor(n/60)+' phút '+String(n%60).padStart(2,'0')+' giây'};
export function requestGroqConsent(details,{signal,valid=()=>true,replacing=false,invoker=null,deferFocus=false}={}){
 const dlg=$('groqConsent'),cancel=$('groqConsentCancel'),yes=$('groqConsentAccept');
 const current=()=>{try{return !signal?.aborted&&valid()===true}catch{return false}};
 if(pending||!dlg||typeof dlg.showModal!=='function'||!current()||!details||!['transcribe','abandon'].includes(details.kind)||
  typeof details.fileName!=='string'||!['groq-large','groq-turbo'].includes(details.model))return Promise.resolve(false);
 const abandon=details.kind==='abandon';
 if(!abandon&&(!Number.isFinite(details.duration)||details.duration<=0||!Number.isSafeInteger(details.parts)||details.parts<1||details.parts>3))return Promise.resolve(false);
 $('groqConsentTitle').textContent=abandon?(details.terminalKnown?'Đóng bản nháp cũ?':'Bỏ hàng đợi?'):details.restart?'Chép lại từ đầu?':details.resume?'Tiếp tục qua Groq?':'Gửi tệp đến Groq?';
 $('groqConsentFile').textContent=details.fileName;
 $('groqConsentMeta').textContent=modelName(details.model)+(abandon?'':' · '+elapsed(details.duration)+(details.parts>1?' · '+details.parts+' phần, có thể chờ hạn mức':details.queue?' · có thể chờ hạn mức':''));
 const missing=abandon&&details.missing;
 const mark=s=>new Date(Math.round(s*1000)).toISOString().slice(11,23);
 $('groqConsentNotice').textContent=abandon?(missing?'Thiếu phản hồi '+(details.missingRanges?.length>1?details.missingRanges.map(g=>mark(g.start)+'–'+mark(g.end)).join('; '):'từ '+mark(missing.start)+' đến '+mark(missing.end))+'. Các khoảng sẽ được đánh dấu cần nghe lại. ':'')+(details.terminalKnown?'Máy chủ đã hoàn tất; chỉ ghi nhận bản nháp trên thiết bị, không gửi lại.':'Giữ lời đã nhận; không hoàn hạn mức, không gửi lại.'):(details.restart?'Lượt mới, tính hạn mức lại; bản cũ được giữ. ':'')+'Groq xử lý âm thanh tại Mỹ. Có thể lưu đến 30 ngày (lâu hơn nếu luật yêu cầu).';
 $('groqConsentPolicy').hidden=abandon;
 $('groqConsentReplace').hidden=!replacing;
 $('groqConsentReplace').textContent=abandon?'Bản chép đang sửa có thể bị thay bằng phần lời đã lưu. Hãy hủy và xuất TXT trước nếu cần giữ.':'Bản chép đang sửa sẽ được thay khi tệp này có lời.';
 const showDetails=!abandon&&Number.isSafeInteger(details.requests)&&details.requests>0&&Number.isSafeInteger(details.billed)&&details.billed>0;
 const more=$('groqConsentDetails');more.open=false;more.hidden=!showDetails;
 $('groqConsentInfo').textContent=showDetails?details.requests+' lượt · '+elapsed(details.billed)+' tính hạn mức (gồm phần chồng). Có thể phát sinh phí theo gói; không tự gửi lại khi kết quả chưa rõ. Chưa xác minh chế độ không lưu dữ liệu.':'';
 yes.textContent=abandon?(details.terminalKnown?'Giữ bản nháp và đóng':'Bỏ hàng đợi'):details.restart?'Chép lại từ đầu':details.resume?'Gửi tiếp':'Gửi và chép lời';
 const before=invoker?.isConnected?invoker:document.activeElement;
 pending=true;
 return new Promise(resolve=>{
  let settled=false;
  const finish=(allow)=>{
   if(settled)return;settled=true;pending=false;
   yes.removeEventListener('click',accept);cancel.removeEventListener('click',decline);dlg.removeEventListener('cancel',escape);dlg.removeEventListener('close',closed);signal?.removeEventListener('abort',decline);window.removeEventListener('pagehide',decline);
   if(dlg.open)dlg.close();resolve(allow===true&&current());
   if(!deferFocus)requestAnimationFrame(()=>{if(!allow){const el=before?.isConnected&&!before.disabled?before:$('start');if(el?.isConnected&&!el.disabled&&el.getClientRects().length&&(!document.activeElement||[document.body,dlg,yes,cancel].includes(document.activeElement)))el.focus({preventScroll:true})}});
  };
  const accept=e=>{if(e.isTrusted)finish(true)},decline=()=>finish(false),escape=e=>{e.preventDefault();finish(false)},closed=()=>finish(false);
  yes.addEventListener('click',accept);cancel.addEventListener('click',decline);dlg.addEventListener('cancel',escape);dlg.addEventListener('close',closed);signal?.addEventListener('abort',decline,{once:true});window.addEventListener('pagehide',decline,{once:true});
  if(!current()){finish(false);return}
  try{dlg.showModal();cancel.focus({preventScroll:true})}catch{finish(false)}
 });
}
