import {wordWindow} from './word-cues.js';
import {resetDoc,addSegment,setAudioAvailable} from './desk-ui.js';
import {createRecord,createRecordOnce,updateRecord,setFingerprint,fingerprint} from './history-store.js';
import {bindHistory} from './desk-history.js';
import {groqModel,cloudStatus,ownerBootstrap} from './groq-client.js';
import * as cloudAPI from './groq-client.js';
import {requestGroqConsent} from './groq-consent.js';
try{const theme=localStorage.getItem('kotoba-mori-theme');if(theme==='dark'||theme==='light')document.documentElement.dataset.theme=theme}catch{}
const $=id=>document.getElementById(id), fileInput=$('file'), start=$('start'), cancel=$('cancel'), player=$('player'), status=$('status');
const engine=$('engineMode'),engineStatus=$('engineStatus');const showEngine=x=>{if(engineStatus)engineStatus.textContent=({gpu:'Đang dùng GPU và CPU.',cpu:'Đang dùng CPU.',legacy:'Đã chuyển về CPU tiêu chuẩn.'})[x]||'';};const engineFor=key=>key==='base-word'&&['gpu','cpu'].includes(engine?.value)?engine.value:'legacy';if(engine){const gpu=engine.querySelector('option[value=gpu]');if(gpu&&!navigator.gpu)gpu.disabled=true;engine.addEventListener('change',()=>showEngine(''));}
const model=$('model'),mf=$('modelFiles'),ml=$('localOption');let modelFiles=[],cloudAttempt=false,cloudQueueAttempt=false,cloudAllowed=false,cloudMode=null,cloudIdentity=null,cloudSnapshot=null,cloudMayHaveSent=false;
// A verified cloud preference is only a fresh-page default. Any user
// interaction with the selector (including keeping a local model) wins.
let modelTouched=false,autoTurboDefault=false,internalModelChange=false,seenModel=model.value;
function touchedModel(){if(!internalModelChange){modelTouched=true;autoTurboDefault=false}}
for(const event of ['focus','pointerdown','keydown'])model.addEventListener(event,touchedModel);
// Startup hydrates controls with a synthetic change for the SAME value.
// It is not an explicit user choice. Real or changed-value events are.
model.addEventListener('change',e=>{const changed=model.value!==seenModel;seenModel=model.value;if(e.isTrusted||changed)touchedModel()});
function hideCloud(){cloudAllowed=false;cloudMode=null;cloudIdentity=null;if(groqModel(model.value)){model.value='nano';model.dispatchEvent(new Event('change'))}for(const opt of [...model.options])if(groqModel(opt.value))opt.remove()}
async function showOwnerSetup(){
 // This panel does not exist in HTML or on a normal/public route. An explicit
 // owner setup URL may check eligibility; only verified server success renders UI.
 const data=await ownerBootstrap(AbortSignal.timeout(20000));
 $('ownerCloudSetup')?.remove();
 if(!data)return;
 const panel=document.createElement('section');panel.id='ownerCloudSetup';panel.className='rail-note info';
 const title=document.createElement('h2');title.textContent='Thiết lập Groq · chủ sở hữu';
 const desc=document.createElement('p');desc.setAttribute('role','status');
 desc.textContent=data.code==='bootstrap-parked-scheduler-migration-ready'?'Giữ nguyên hạn mức và lịch sử; chuẩn bị hàng đợi chia lượt nhỏ.':data.code==='bootstrap-parked-scheduler-migration-activation-ready'?'Đã đối chiếu lượt nhỏ; mở sau khi kiểm tra biên nhận.':data.code==='bootstrap-benchmark-retirement-ready'?'Lượt đo đã kết thúc. Giữ nguyên biên nhận và hạn mức; đóng quyền đo trước khi mở bản mới.':data.code==='bootstrap-benchmark-retirement-activation-ready'?'Đã khóa lượt đo. Đối chiếu biên nhận trước khi mở bản mới.':data.code==='wif-owner-readback-ok'?'Đã xác minh phiên chủ sở hữu, WIF và quyền đọc Firestore. Chưa đủ cấu hình Groq.':data.code==='bootstrap-new-ledger'?'Kết nối đã xác minh. Có cấu hình để tạo ledger mới ở trạng thái tắt. Chỉ tạo nếu chưa tồn tại.':data.code==='bootstrap-benchmark-migration-ready'?'Ledger đang an toàn. Chuyển sang v10 ở trạng thái tắt cho đúng một lần đo Groq; giữ toàn bộ hạn mức và lịch sử.':data.code==='bootstrap-benchmark-migration-activation-ready'?'Ledger v10 đang tắt; đối chiếu biên nhận trước khi mở lần đo.':data.code==='bootstrap-all-parallel-migration-ready'?'Ledger đang an toàn. Chuyển sang v9 để dùng hàng đợi cho cả tệp ngắn, giữ nguyên lịch sử/hạn mức.':data.code==='bootstrap-all-parallel-migration-activation-ready'?'Ledger v9 đang tắt; đối chiếu biên nhận trước khi mở.':data.code==='bootstrap-parallel-migration-ready'?'Ledger đang an toàn. Chuyển sang v8 để xử lý tối đa 4 đoạn đồng thời, giữ nguyên lịch sử/hạn mức.':data.code==='bootstrap-parallel-migration-activation-ready'?'Ledger v8 đang tắt; đối chiếu biên nhận trước khi mở.':data.code==='bootstrap-restart-migration-ready'?'Ledger hiện đang an toàn. Chuyển sang v7 để hỗ trợ lượt chép mới, giữ nguyên lịch sử/hạn mức.':data.code==='bootstrap-restart-migration-activation-ready'?'Ledger v7 đang tắt. Đối chiếu biên nhận trước khi kích hoạt.':data.code==='bootstrap-consent-active-recovery-migration-ready'?'Đã xác minh lượt cũ đang dừng giữa các đoạn. Chuyển nguyên trạng sang v6; chỉ đúng tài khoản và tệp có thể bỏ lượt sau khi xác nhận.':data.code==='bootstrap-consent-active-recovery-migration-activation-ready'?'Ledger v6 đang tắt, lượt cũ vẫn được giữ nguyên. Đối chiếu biên nhận trước khi mở.':data.code==='bootstrap-consent-migration-ready'?'Ledger hàng đợi đang an toàn. Chuyển sang v6 ở trạng thái tắt, giữ nguyên hạn mức và lịch sử; kích hoạt sau đối chiếu.':data.code==='bootstrap-consent-migration-activation-ready'?'Ledger v6 đang tắt. Đối chiếu biên nhận trước khi mở.':data.code==='bootstrap-queue-migration-ready'?'Ledger khách hiện tại không có lượt đang chạy. Chuyển sang v5 hàng đợi dài ở trạng thái tắt, giữ nguyên mọi hạn mức và lịch sử; chỉ kích hoạt sau đối chiếu chính xác.':data.code==='bootstrap-queue-migration-activation-ready'?'Ledger v5 đang tắt. Cần đối chiếu biên nhận chuyển tiếp trước khi mở hàng đợi dài.':data.code==='bootstrap-migration-ready'?'Ledger hiện tại đã được xác minh không có lượt đang chạy. Có cấu hình chuyển tiếp sang v4 ở trạng thái tắt, giữ lịch sử/hạn mức; chỉ kích hoạt sau khi đọc lại và đối chiếu thành công.':data.code==='bootstrap-migration-activation-ready'?'Ledger v4 đang tắt. Sau khi đối chiếu biên nhận chuyển tiếp, có thể kích hoạt riêng mà không đổi lịch sử.':'Ledger mới đã được xác minh ở trạng thái tắt. Có cấu hình kích hoạt; không tạo lại ledger.';
 const refresh=document.createElement('button');refresh.type='button';refresh.textContent='Kiểm tra kết nối';
 refresh.onclick=()=>{refresh.disabled=true;void showOwnerSetup()};
 panel.append(title,desc,refresh);
 if(data.document){
  const copy=document.createElement('button');copy.type='button';copy.textContent='Sao chép cấu hình';
  copy.onclick=async()=>{
   const json=JSON.stringify(data,null,2);
   try{await navigator.clipboard.writeText(json);desc.textContent='Đã sao chép cấu hình an toàn. Không có khóa API hoặc token.'}
   catch{const area=document.createElement('textarea');area.readOnly=true;area.value=json;area.setAttribute('aria-label','Cấu hình ledger an toàn');panel.querySelector('textarea')?.remove();panel.append(area);area.select();desc.textContent='Chọn và sao chép cấu hình an toàn; không có khóa API hoặc token.'}
  };
  panel.append(copy);
 }
 $('setup').append(panel);
}
function validIndependentQueue(mod){return mod?.TURBO_ALTERNATE_GUARD==='alternate-journal-v1'&&mod.NEW_RUN_GUARD==='independent-run-v1'&&mod.PCM130_QUEUE_GUARD==='pcm130-v2'&&mod.REACTIVE_QUEUE_GUARD==='reactive-slot-v1'&&typeof mod.runQueueGroq==='function'&&typeof mod.abandonQueueGroq==='function'}
async function admitCloudUI(){
 const q=new URLSearchParams(location.search),owner=q.get('owner-cloud')==='1';
 if(owner&&q.get('setup')==='1'){await showOwnerSetup();return;}
 if(owner&&q.get('benchmark')==='1'){const mod=await import('./groq-benchmark-owner.js');await mod.mountBenchmark($('setup'));return;}
 // Logged-out/named-login-only tabs cannot obtain Firebase password token,
 // so no status POST. A named-login marker is a UI hint, never authentication.
 const signal=AbortSignal.timeout(20000);let mode=null,identity=null;
 // Bind the single intentional transfer action to the same already-verified
 // Firebase account. Keep only the current-user predicate, never its token.
 if(cloudAPI.INDEPENDENT_STATUS_GUARD==='independent-run-v1'&&cloudAPI.MULTI_JOB_STATUS_GUARD==='multi-slot-v1'&&cloudAPI.PCM130_STATUS_GUARD==='pcm130-v2'&&cloudAPI.REACTIVE_STATUS_GUARD==='reactive-slot-v1'&&typeof cloudAPI.token==='function')try{
  const a=await cloudAPI.token(signal);
  if(a?.isCurrent?.()===true){mode=await cloudStatus(signal,a.uid,true,true,true,true);if(a.isCurrent()===true)identity={isCurrent:a.isCurrent};}
 }catch{}
 if(!identity)mode=null;
 if(mode!=='signed-in-queue-all-parallel-available'){
  let named=false;try{named=sessionStorage.getItem('kotoba:managed:restore:1')==='1'}catch{}
  if(named){const n=document.createElement('p');n.id='groqNamedHint';n.className='hint';n.textContent='Nếu đang đăng nhập bằng tên tài khoản, Groq Cloud chưa hỗ trợ phiên này. Hãy dùng Đăng nhập email ở Bàn học trong cùng tab.';$('modelHint').after(n)}
  return;
 }
 cloudAllowed=true;cloudMode=mode;cloudIdentity=identity;
 // Do not auto-prefer a cloud model unless the matching guarded durable
 // runner is present. A mixed cached deployment must remain safe.
 let guardedQueue=false;
 if(mode==='signed-in-queue-all-parallel-available'){
  try{guardedQueue=validIndependentQueue(await import('./groq-queue-client.js'))}catch{}
  if(!cloudAllowed||cloudMode!==mode||cloudIdentity!==identity||identity.isCurrent()!==true){hideCloud();return;}if(!guardedQueue){hideCloud();return;}
 }
 const suffix=mode==='owner-pilot-available'?' (thử nghiệm chủ sở hữu)':'';
 for(const [value,text] of [['groq-turbo','Cloud · Groq Turbo'],['groq-large','Cloud · Groq Large v3']])if(!model.querySelector('option[value="'+value+'"]'))model.add(new Option(text+suffix,value));
 // Only durable, verified signed-in Cloud offers the automatic Turbo default.
 // No upload or model download here; each file still needs affirmative consent.
 if(guardedQueue&&mode==='signed-in-queue-all-parallel-available'&&!modelTouched&&!busy&&!historyRecord&&!restoreRecord&&!segments.length&&!edited&&!unsavedPartial&&!groqModel(model.value)){
  internalModelChange=true;try{model.value='groq-turbo';model.dispatchEvent(new Event('change'));autoTurboDefault=true;}finally{internalModelChange=false}
 }
}
mf.onchange=()=>{modelFiles=Array.from(mf.files||[]);$('localStatus').textContent=modelFiles.length?'Đã chọn '+modelFiles.length+' tệp mô hình':'Chưa chọn bộ riêng';$('clearModel').hidden=!modelFiles.length;};
$('clearModel').onclick=()=>{mf.value='';mf.onchange();};model.addEventListener('change',()=>{ml.hidden=model.value!=='nano';if($('engineField'))$('engineField').hidden=model.value!=='base-word';showEngine('');
 const cloud=groqModel(model.value);if($('processingFlag'))$('processingFlag').textContent=cloud?'Groq Cloud · có gửi âm thanh':'Xử lý trên thiết bị';if($('privacyLocal'))$('privacyLocal').hidden=cloud;if($('privacyCloud'))$('privacyCloud').hidden=!cloud;const label=start.lastChild;if(label?.nodeType===3)label.nodeValue=cloud?'Gửi và chép qua Groq':'Chép lời trên máy';syncGroqDirectNote();$('fileHint').textContent=cloud?(['signed-in-queue-available','signed-in-queue-parallel-available','signed-in-queue-all-parallel-available'].includes(cloudMode)?'Tối đa 60 phút · ≤ 256 MB · hàng đợi cloud':'Thử nghiệm · ≤ 25 phút · ≤ 256 MB'):'Âm thanh, video · ≤ 60 phút · ≤ 1 GB';
 $('modelHint').hidden=cloud; $('modelHint').textContent=cloud?'':model.value==='nano'?'Lần đầu tải khoảng 258 MB. Chép thành văn bản để sửa và tải TXT; Nano không tạo phụ đề SRT.':model.value==='base-word'?'Dùng Whisper Base trên thiết bị (khoảng 65 MB lần đầu). Tô theo từ hoặc cụm có mốc âm thanh ước lượng; không gửi tệp nghe.':model.value==='small'?'Lần đầu tải khoảng 263 MB, gồm trọng số từ Hugging Face. Nên dùng máy tính có nhiều RAM. Không tự chuyển sang chế độ nhẹ.':'Lần đầu tải khoảng 65 MB, toàn bộ từ Kotoba Mori. Dùng ít bộ nhớ hơn, nhưng có thể chép sai nhiều từ hơn.';
});
$('language').addEventListener('change',()=>{$('viHint').hidden=$('language').value!=='vietnamese'});
if(typeof navigator.deviceMemory==='number'&&navigator.deviceMemory<=4){const info=document.querySelector('.info');const n=document.createElement('p');n.textContent='Trình duyệt báo thiết bị có ít bộ nhớ. Hãy thử tệp vài giây; nếu đứng máy, dùng máy tính có nhiều RAM hơn.';info.append(n);}
let file=null,run=0,selectionRevision=0,busy=false,worker=null,resultURL='',resultName='',segments=[],timed=false,edited=false,hasEnds=false,lastQueueRun=null;
const durationMax=300, maxBytes=1_000_000_000,maxSeconds=3600, maxSamples=durationMax*16000;let longAbort=null,partial=false,unsavedPartial=false;
let historyRecord=null,historyUI=null,historyWrites=Promise.resolve(),historySerial=0,restoreSerial=0,restoreRecord=null,restoreAbort=null,historyTimer=null,liveDraft=null,resultGaps=[];
const directLabel='Gửi và chép qua Groq',visible=e=>!!e?.isConnected&&!e.hidden&&e.getClientRects().length>0&&getComputedStyle(e).visibility==='visible';
function syncGroqDirectNote(){
 const note=$('groqDirectDisclosure'),warning=$('groqDirectReplace'),cloud=groqModel(model.value);
 if(!note||!warning)return;note.hidden=!cloud;warning.hidden=!cloud||!(edited||unsavedPartial);
 if(cloud)start.setAttribute('aria-describedby','groqDirectDisclosure'+(warning.hidden?'':' groqDirectReplace'));else start.removeAttribute('aria-describedby');
}
function directStartReady(e,replacing){
 const identity=cloudIdentity,note=$('groqDirectDisclosure'),warning=$('groqDirectReplace');
 if(e?.isTrusted!==true||!identity||identity.isCurrent()!==true||!visible(note)||!visible(start)||start.textContent.trim()!==directLabel||!start.getAttribute('aria-describedby')?.split(' ').includes('groqDirectDisclosure')||replacing&&(!visible(warning)||!start.getAttribute('aria-describedby')?.split(' ').includes('groqDirectReplace')))return null;
 return identity;
}
// Explicit caller restoration belongs after busy state is released. Never
// steal focus when the user already moved to another visible enabled control.
function focusIfLost(target){
 const a=document.activeElement,dlg=$('groqConsent');
 const lost=!a||a===document.body||a===document.documentElement||dlg?.contains(a)||!a.isConnected||a.disabled||a.hidden||!a.getClientRects().length;
 if(lost&&target?.isConnected&&!target.disabled&&!target.hidden&&target.getClientRects().length)target.focus({preventScroll:true});
}
function restoreCallerAfterEnabled(target,valid){
 requestAnimationFrame(()=>{if(valid())focusIfLost(target)});
}
const abandonButton=document.createElement('button');abandonButton.type='button';abandonButton.textContent='Bỏ hàng đợi đã dừng';abandonButton.id='abandonQueue';abandonButton.hidden=true;start.after(abandonButton);
function sameLastQueueRun(target){return !!target&&target===lastQueueRun&&target.file===file&&target.revision===selectionRevision&&target.model===model.value&&target.lang===$('language').value&&target.mode===cloudMode}
function refreshAbandon(){if(lastQueueRun&&!sameLastQueueRun(lastQueueRun))lastQueueRun=null;abandonButton.hidden=!(cloudMode==='signed-in-queue-all-parallel-available'&&sameLastQueueRun(lastQueueRun)&&file&&!busy);abandonButton.disabled=busy}
abandonButton.onclick=async()=>{
 if(busy||!file||!sameLastQueueRun(lastQueueRun))return;const target=lastQueueRun,chosen=file,chosenModel=model.value,lang=$('language').value,selectedRevision=selectionRevision,mode=cloudMode,invoker=abandonButton,replacing=edited||unsavedPartial;let consentShown=false;active(true);cancel.hidden=true;$('stopHere').hidden=true;
 try{const mod=await import('./groq-queue-client.js');if(!validIndependentQueue(mod))throw Error('queue-preference-update');const signal=AbortSignal.timeout(120000),stillCurrent=()=>busy&&file===chosen&&selectionRevision===selectedRevision&&model.value===chosenModel&&$('language').value===lang&&cloudMode===mode;
   // Only the exact current/last failed journal captured after durable insert.
   // No old same-file search, resume, or ambiguous selection.
   const sameRunScope=()=>stillCurrent()&&sameLastQueueRun(target);if(!sameRunScope())throw Error('queue-reconcile-required');
   const r=await mod.abandonQueueGroq({file:chosen,chosenModel,lang,resumeId:target.id,signal,stillCurrent:sameRunScope,requestConsent:d=>{consentShown=true;return requestGroqConsent(d,{signal,valid:sameRunScope,invoker,deferFocus:true,replacing})}});
   if(lastQueueRun===target)lastQueueRun=null;
   if(r.hasSpeech){
    detachHistory();if(resultURL)URL.revokeObjectURL(resultURL);resultURL=URL.createObjectURL(chosen);resultName=chosen.name;player.src=resultURL;
    segments=r.segments;timed=false;hasEnds=false;partial=true;unsavedPartial=true;edited=false;resultGaps=r.gaps||[];renderGaps(resultGaps,true);
    resetDoc(resultName,lang,chosenModel,changed);segments.forEach((seg,i)=>addSegment(seg,i+1,Number.isFinite(seg.start)&&Number.isFinite(seg.end)&&seg.end>seg.start));$('srt').hidden=true;$('syncKind').textContent='Bản nháp · cần đối chiếu';$('resultTitle').textContent='Hàng đợi đã bỏ';$('results').hidden=false;buttons();
    rememberTranscript(chosen,lang,chosenModel,r.duration,r.wordTiming,'draft','cancelled',resultGaps,false,cloudHistoryIdentity(r,'draft','cancelled'));
   }
   if(!r.hasSpeech&&r.gaps?.length){resultGaps=r.gaps;renderGaps(resultGaps,false)}
   say(r.gaps?.length?'Đã bỏ hàng đợi. Đã đánh dấu chính xác khoảng mất phản hồi cần nghe lại; không gửi lại.':'Đã bỏ hàng đợi an toàn. Giữ lời đã lưu, không hoàn hạn mức hoặc gửi lại.')}
 catch(e){if(lastQueueRun===target&&['queue-already-done','queue-abandoned','queue-not-found'].includes(e.message))lastQueueRun=null;say({'queue-not-found':'Không có hàng đợi đã lưu cho đúng tệp và model này.','queue-preference-update':'Hãy cập nhật trang rồi thử lại.','queue-reconcile-required':'Lượt đang gửi hoặc chưa rõ kết quả; không thể giải phóng an toàn. Hãy đối chiếu trước.','queue-already-open':'Hàng đợi vẫn đang chờ kết quả ở tab này/tab khác.','queue-already-done':'Hàng đợi đã hoàn tất.','queue-abandon-declined':'Không thay đổi hàng đợi.','queue-parked-key-busy':'Khóa API đang dùng cho lượt khác. Thử bỏ lượt đã dừng sau.','queue-abandoned':'Hàng đợi này đã bỏ; giữ bản nháp, không gửi lại.'}[e.message]||'Chưa xác nhận được việc bỏ hàng đợi. Không thử lại nếu lượt trước chưa rõ.',true)}
 finally{active(false);if(consentShown)restoreCallerAfterEnabled(invoker,()=>!busy&&file===chosen&&selectionRevision===selectedRevision)}
};
model.addEventListener('change',refreshAbandon);
$('language').addEventListener('change',refreshAbandon);
const say=(text,error=false)=>{$('sessionStatus').hidden=!text;status.textContent=text;status.classList.toggle('error',error);status.setAttribute('role',error?'alert':'status')};
const clock=t=>new Date(Math.round(Math.max(0,t)*1000)).toISOString().slice(11,23);
let progressTimer=null,progressStarted=null,currentPct=0,allAudioAcknowledged=false;
function paintElapsed(){if(progressStarted===null)return;const sec=Math.max(0,Math.floor((performance.now()-progressStarted)/1000));$('progressElapsed').textContent=(sec>=3600?String(Math.floor(sec/3600)).padStart(2,'0')+':':'')+String(Math.floor(sec/60)%60).padStart(2,'0')+':'+String(sec%60).padStart(2,'0')}
function clearCloudPreview(){$('cloudPartialPreview')?.remove()}
function renderCloudPreview(receipt){
 const rows=receipt?.contiguousSegments;if(!Array.isArray(rows)||!rows.some(r=>r.text?.trim()))return;
 let box=$('cloudPartialPreview');if(!box){
  box=document.createElement('details');box.id='cloudPartialPreview';box.open=true;box.style.cssText='max-width:100%;margin:.5rem 0';
  const label=document.createElement('summary'),body=document.createElement('pre');
  body.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;max-height:12rem;overflow:auto;font:inherit;line-height:1.5;margin:.35rem 0';box.append(label,body);$('progressMeter').after(box)
 }
 box.querySelector('summary').textContent='Lời đã nhận liền mạch · '+receipt.contiguousChunks+'/'+receipt.totalChunks+' đoạn';
 box.querySelector('pre').textContent=rows.map(r=>r.text).join('\n\n');
}
function clearProgress(){clearCloudPreview();if(progressTimer)clearInterval(progressTimer);progressTimer=null;progressStarted=null;currentPct=0;allAudioAcknowledged=false;$('progressMeter').hidden=true;$('bar').value=0;$('progressPercent').textContent='0%';$('progressElapsed').textContent='00:00'}
function startProgress(){clearProgress();progressStarted=performance.now();$('progressMeter').hidden=false;progressTimer=setInterval(paintElapsed,1000)}
function setProgress(frac,complete=false){if(!Number.isFinite(frac)&&!complete)return;if(Number.isFinite(frac)&&frac>=1)allAudioAcknowledged=true;const value=complete?100:Math.max(currentPct,Math.min(99,Math.max(0,Math.floor(frac*100+1e-9))));currentPct=value;$('bar').max=100;$('bar').value=value;$('progressPercent').textContent=value+'%'}
function stopProgress(){paintElapsed();if(progressTimer)clearInterval(progressTimer);progressTimer=null}
const active=b=>{busy=b;historyUI?.setBusy(b);const ha=$('historyAudioFile');if(ha)ha.disabled=b;start.disabled=!file||b;fileInput.disabled=b;model.disabled=b;if(engine)engine.disabled=b;mf.disabled=b;$('clearModel').disabled=b;$('language').disabled=b;cancel.hidden=!b;$('stopHere').hidden=!b;if(!b){stopProgress();clearCloudPreview()}refreshAbandon();syncGroqDirectNote()};

function waitHistory(){return historyWrites.catch(()=>{})}
function historyNotice(failed,reason=''){const box=$('historySaveError');if(!box)return;box.hidden=!failed;const text=box.querySelector('span'),retry=$('historyRetry');if(text)text.textContent=reason==='stale-history'?'Bản lưu đã được cập nhật ở tab khác. Mở lại lịch sử hoặc xuất TXT.':'Chưa lưu được lịch sử. Xuất TXT hoặc thử lại.';if(retry)retry.hidden=reason==='stale-history';}
function cancelRestore(){restoreSerial++;restoreAbort?.abort();restoreAbort=null;restoreRecord=null;const box=$('historyAudioPanel');if(box)box.hidden=true;const picker=$('historyAudioFile');if(picker){picker.value='';picker.disabled=false}$('historyAudioStatus')&&($('historyAudioStatus').textContent='')}
function detachHistory(){if(historyTimer)persistHistory();historyRecord=null;historySerial++;cancelRestore();historyNotice(false);resultGaps=[];renderGaps([],false);setAudioAvailable(true)}
function changed(){edited=true;buttons();if(historyRecord)persistHistory()}
function snapshot(h){return {...h.record,updatedAt:Math.max(Date.now(),h.record.updatedAt||0),gaps:h.record.gaps?.map(g=>({...g}))||[],timed,hasEnds,segments:segments.map(s=>({text:s.text,...(s.timingKind==='word-range'?{timingKind:'word-range'}:{}),...(['overlap','timing'].includes(s.reviewReason)?{reviewReason:s.reviewReason}:{}),...(Number.isFinite(s.start)?{start:s.start,end:s.end}:{}),...(Number.isFinite(s.sourceStart)?{sourceStart:s.sourceStart,sourceEnd:s.sourceEnd}:{}),...(Array.isArray(s.words)?{words:s.words.map(w=>({...w}))}:{})}))}}
function persistHistory(){
 if(historyTimer){clearTimeout(historyTimer);historyTimer=null}
 const h=historyRecord;if(!h||h.deleted)return;
 const rec=snapshot(h),serial=++historySerial;h.record.updatedAt=rec.updatedAt;
 historyWrites=historyWrites.catch(()=>{}).then(async()=>{
  if(h.deleted)return;
  try{
   const ok=h.saved?await updateRecord(rec):h.once?await createRecordOnce(rec):await createRecord(rec);
   if(!ok){h.deleted=true;if(historyRecord===h){historyRecord=null;historyNotice(false)}return}
   h.saved=true;
   if(historyRecord===h&&historySerial===serial&&!historyTimer){edited=false;unsavedPartial=false;historyNotice(false);syncGroqDirectNote()}
  }catch(e){if(historyRecord===h&&historySerial===serial){edited=true;historyNotice(true,e?.message);syncGroqDirectNote()}}
 });
}
// One immutable creation ID for each acknowledged checkpoint of a Groq
// attempt. Repeated stale display does not create or overwrite history.
// A genuinely newer checkpoint or new attempt may be saved separately to
// preserve any edits made to the earlier draft.
function cloudHistoryIdentity(result,state,reason){
 if(!result||!/^[-A-Za-z0-9]{32,64}$/.test(result.attemptId||'')||!Number.isSafeInteger(result.attemptCreatedAt)||result.attemptCreatedAt<=0||!Number.isSafeInteger(result.knownChunks)||result.knownChunks<1)return null;
 const suffix=state==='complete'?'complete':result.gaps?.some(g=>g.reason==='response-lost')?'lost':reason==='cancelled'?'cancelled':'draft';
 return {id:'groq-'+result.attemptId+'-'+result.knownChunks+'-'+suffix,createdAt:result.attemptCreatedAt};
}
function rememberTranscript(source,language,model,duration,wordTiming,state,reason,gaps,processedToEnd,identity=null,audioProcessed=false){
 if(!$('historyToggle')||!source||!segments.some(s=>s.text.trim()))return null;
 const now=Date.now(),id=identity?.id||(crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4)),v=>v.toString(16).padStart(8,'0')).join(''));
 const rec={version:2,id,createdAt:identity?.createdAt||now,updatedAt:now,name:source.name,sourceSize:source.size,language,model,duration:Number.isFinite(duration)&&duration>0?duration:Number.isFinite(player.duration)?player.duration:null,wordTiming:wordTiming==='whisper-dtw'?'whisper-dtw':wordTiming==='groq-verbose-json-v1'?'groq-verbose-json-v1':null,audioKey:null,state,...(audioProcessed?{audioProcessed:true}:{}),draftReason:reason,gaps:gaps.map(g=>({...g})),processedToEnd};
 const h={record:rec,saved:false,deleted:false,once:!!identity};historyRecord=h;edited=true;persistHistory();
 // A missing fingerprint must never prevent the textual record from committing.
 void fingerprint(source).then(async key=>{h.record.audioKey=key;await waitHistory();if(h.saved&&!h.deleted)await setFingerprint(id,key)}).catch(()=>{});
 return h;
}
function rememberCompleted(source,language,model,duration,wordTiming){
 if(partial)return null;
 return rememberTranscript(source,language,model,duration,wordTiming,'complete',null,[],true);
}
function renderGaps(gaps,canPlay){
 let box=$('lecture-gap-list');if(!gaps.length){box?.remove();return}
 if(!box){box=document.createElement('details');box.id='lecture-gap-list';box.append(document.createElement('summary'),document.createElement('ul'));$('status').after(box)}
 box.querySelector('summary').textContent=gaps.length+' khoảng cần nghe lại';
 const list=box.querySelector('ul');list.replaceChildren();
 for(const g of gaps){
  const li=document.createElement('li'),bt=document.createElement('button');bt.type='button';bt.className='gap-listen';bt.textContent=clock(g.start).slice(0,8)+' – '+clock(g.end).slice(0,8);bt.setAttribute('aria-label','Nghe lại khoảng '+bt.textContent);bt.disabled=!canPlay;bt.onclick=()=>{if(!resultURL||!Number.isFinite(player.duration))return;player.currentTime=Math.min(player.duration,g.start);void player.play().catch(()=>{})};
  li.append(bt,document.createTextNode(' '+(g.reason==='response-lost'?'máy chủ đã xử lý nhưng phản hồi không được giữ trên thiết bị.':g.reason==='weak'?'tín hiệu quá nhỏ để chép tin cậy.':g.reason==='weak-passed'?'đã đưa vào bộ nhận dạng nhưng âm lượng rất nhỏ; hãy nghe đối chiếu.':'không có lời được trả về trong khoảng này.')));list.append(li);
 }
 $('sessionStatus').hidden=false;
}
function checkpointDraft(d,immediate=false){
 if(!d||d.run!==run||!segments.some(s=>s.text.trim()))return;
 resultGaps=d.gaps.slice();
 const wordTiming=d.model==='base-word'&&segments.some(s=>s.words?.length)?'whisper-dtw':null;
 if(!d.history){d.history=rememberTranscript(d.source,d.language,d.model,d.duration,wordTiming,'draft','working',d.gaps,false);return}
 if(d.history!==historyRecord||d.history.deleted)return;
 d.history.record.gaps=d.gaps.map(g=>({...g}));if(wordTiming)d.history.record.wordTiming=wordTiming;
 if(d.history.record.duration==null&&Number.isFinite(player.duration))d.history.record.duration=player.duration;
 unsavedPartial=true;historySerial++;
 // First text is committed immediately; many later rows share one bounded
 // checkpoint. Edits, cancel, error, and normal EOF flush the latest snapshot.
 if(immediate)persistHistory();
 else if(!historyTimer)historyTimer=setTimeout(()=>{historyTimer=null;persistHistory()},1400);
}
function finishDraft(d,reason,processedToEnd){
 if(!d||d.run!==run||(!d.history&&!segments.some(s=>s.text.trim())))return;
 partial=reason!==null;unsavedPartial=partial;resultGaps=d.gaps.slice();
 const wordTiming=d.model==='base-word'&&segments.some(s=>s.words?.length)?'whisper-dtw':null;
 if(!d.history){d.history=rememberTranscript(d.source,d.language,d.model,d.duration,wordTiming,partial?'draft':'complete',reason,d.gaps,processedToEnd);return}
 if(d.history!==historyRecord||d.history.deleted)return;
 Object.assign(d.history.record,{state:partial?'draft':'complete',draftReason:reason,gaps:d.gaps.map(g=>({...g})),processedToEnd,wordTiming:wordTiming||d.history.record.wordTiming});
 if(d.history.record.duration==null&&Number.isFinite(player.duration))d.history.record.duration=player.duration;
 persistHistory();
}
function useHistoricalSync(rec,attached){
 const hasWords=['whisper-dtw','groq-verbose-json-v1'].includes(rec.wordTiming)&&rec.segments.some(s=>s.words?.length),hasTimes=rec.segments.some(s=>Number.isFinite(s.start)&&Number.isFinite(s.end)),hasWindows=rec.segments.some(s=>Number.isFinite(s.sourceStart)&&Number.isFinite(s.sourceEnd));
 const label=hasWords?'Mốc từ/cụm ước lượng từ âm thanh':hasTimes?'Mốc đoạn ước lượng':hasWindows?'Mốc theo đoạn âm thanh, không phải từng câu':'Không có mốc thời gian';
 $('syncKind').textContent=label+(rec.segments.some(s=>s.reviewReason)?' · ! cần đối chiếu':'')+(rec.hasEnds?' · cuối theo độ dài tệp':'')+(!attached&&(hasWords||hasTimes||hasWindows)?' · chưa gắn âm thanh':'');
}
async function openHistory(rec){
 if(busy)return false;await waitHistory();
 if((edited||unsavedPartial)&&!confirm('Bản hiện tại chưa được lưu đầy đủ. Mở lịch sử sẽ thay bản này. Tiếp tục?'))return false;
 detachHistory();if(resultURL)URL.revokeObjectURL(resultURL);resultURL='';player.pause();player.removeAttribute('src');player.load();
 file=null;selectionRevision++;clearProgress();fileInput.value='';$('selected').hidden=true;$('selected').textContent='Chưa chọn tệp';active(false);
 resultName=rec.name;segments=rec.segments;timed=rec.timed;hasEnds=rec.hasEnds;partial=rec.state==='draft';unsavedPartial=false;edited=false;resultGaps=rec.gaps||[];
 resetDoc(rec.name,rec.language,rec.model,changed);setAudioAvailable(false);
 segments.forEach((seg,i)=>addSegment(seg,i+1,Number.isFinite(seg.start)&&Number.isFinite(seg.end)&&seg.end>seg.start));
 $('srt').hidden=rec.model==='nano';$('resultTitle').textContent=partial?'Chưa hoàn tất':'Đã lưu';$('results').hidden=false;buttons();say(partial&&rec.audioProcessed?'Đã xử lý hết âm thanh · bản chép cần đối chiếu.':partial&&resultGaps.length&&rec.processedToEnd?'Chép đến cuối tệp; còn khoảng cần nghe lại.':'');renderGaps(resultGaps,false);
 useHistoricalSync(rec,false);historyRecord={record:rec,saved:true,deleted:false};restoreRecord=rec;
 const box=$('historyAudioPanel'),chooser=$('historyAudioChooser'),st=$('historyAudioStatus');if(box){box.hidden=false;chooser.hidden=!rec.audioKey;st.textContent=rec.audioKey?'':'Chưa xác minh được tệp gốc · chỉ đọc bản chép';}
 $('resultTitle').focus();return true;
}
function removedHistory(id){if(historyRecord?.record.id===id){if(historyTimer){clearTimeout(historyTimer);historyTimer=null}historyRecord.deleted=true;historyRecord=null;historyNotice(false)}}
function checkAttachDuration(url){
 return new Promise((resolve,reject)=>{const a=document.createElement('audio'),finish=(v,e)=>{clearTimeout(timer);a.onloadedmetadata=a.onerror=null;a.removeAttribute('src');a.load();e?reject(Error('audio')):resolve(v)},timer=setTimeout(()=>finish(null,true),12000);a.preload='metadata';a.onloadedmetadata=()=>finish(a.duration,!Number.isFinite(a.duration)||a.duration<=0);a.onerror=()=>finish(null,true);a.src=url});
}
async function attachHistoryAudio(){
 const picker=$('historyAudioFile'),f=picker?.files?.[0],rec=restoreRecord;if(!f||!rec||busy)return;
 const serial=++restoreSerial;restoreAbort?.abort();const ctl=new AbortController();restoreAbort=ctl;picker.disabled=true;const st=$('historyAudioStatus');st.textContent='Đang đối chiếu tệp…';let url='';
 try{
  if(!rec.audioKey||f.size!==rec.sourceSize||await fingerprint(f,ctl.signal)!==rec.audioKey){if(serial===restoreSerial)st.textContent='Tệp không khớp bản gốc.';return}
  if(serial!==restoreSerial||restoreRecord!==rec||busy)return;
  url=URL.createObjectURL(f);const d=await checkAttachDuration(url);
  if(serial!==restoreSerial||restoreRecord!==rec||busy)return;
  if(rec.duration!=null&&Math.abs(d-rec.duration)>.35){st.textContent='Thời lượng tệp không khớp.';return}
  if(resultURL)URL.revokeObjectURL(resultURL);resultURL=url;url='';player.src=resultURL;setAudioAvailable(true);useHistoricalSync(rec,true);renderGaps(resultGaps,true);$('historyAudioPanel').hidden=true;
 }catch{if(serial===restoreSerial)st.textContent='Không đọc được tệp. Thử lại.'}
 finally{if(url)URL.revokeObjectURL(url);if(serial===restoreSerial){picker.disabled=false;picker.value='';restoreAbort=null}}
}
function cleanupWorker(){worker?.terminate();worker=null}
function choose(f){if(!f)return;selectionRevision++;if(busy)return;clearProgress();if(f.size<=0||f.size>maxBytes){file=null;$('selected').hidden=true;$('selected').textContent='Chưa chọn tệp';active(false);say('Tệp phải có dữ liệu và không lớn hơn 1 GB.',true);return}file=f;$('selected').hidden=false;$('selected').textContent='Đã chọn: '+f.name+' · '+(f.size/1000000).toFixed(1)+' MB';say('Sẵn sàng. Chưa tải mô hình và chưa chép lời.');active(false)}
fileInput.addEventListener('change',()=>choose(fileInput.files?.[0]));for(const event of ['dragenter','dragover'])$('drop').addEventListener(event,e=>{e.preventDefault();if(!busy)$('drop').classList.add('drag')});for(const event of ['dragleave','drop'])$('drop').addEventListener(event,e=>{e.preventDefault();$('drop').classList.remove('drag');if(event==='drop')choose(e.dataTransfer?.files?.[0])});
let abortLoad=null,pendingURL='';
function durationOf(url){return new Promise((resolve,reject)=>{const tag=document.createElement('audio');let ended=false;const finish=(v,err)=>{if(ended)return;ended=true;clearTimeout(id);tag.onloadedmetadata=tag.onerror=null;tag.removeAttribute('src');tag.load();abortLoad=null;err?reject(Error(v)):resolve(v)};abortLoad=()=>finish('cancel',true);const id=setTimeout(()=>finish('metadata',true),15000);tag.onloadedmetadata=()=>{const d=tag.duration;finish(d,!(Number.isFinite(d)&&d>0))};tag.onerror=()=>finish('metadata',true);tag.preload='metadata';tag.src=url})}
function addResults(out,url,name,duration){
 const raw=Array.isArray(out.chunks)?out.chunks.filter(s=>s.text?.trim()):[], merged=String(out.text??'').trim();if(!merged)throw Error('empty');
 let prev=0,usedEnd=false;
 const temp=raw.map((s,i)=>{const [a,b]=s.timestamp||[];let end=b;if(end==null&&i===raw.length-1){end=duration;usedEnd=true}
 const good=typeof a==='number'&&Number.isFinite(a)&&a>=0&&a>=prev-.021&&typeof end==='number'&&Number.isFinite(end)&&end>Math.max(a,prev)&&a<duration&&end<=duration+.5;
 const start=Math.max(a,prev),stop=Math.min(end,duration);prev=stop;return {start,end:stop,text:s.text.trim(),good:good&&stop-start>=.001};});
 partial=false;unsavedPartial=false;$('resultTitle').textContent='Nghe và sửa lời';timed=temp.length>0&&temp.every(s=>s.good);
 const windowRows=out.textOnly&&Array.isArray(out.sourceWindows)?out.sourceWindows:null;let previousStop=0;
 const validWindows=windowRows?.length&&windowRows.every(w=>{const ok=typeof w.text==='string'&&w.text.trim()&&Number.isFinite(w.sourceStart)&&Number.isFinite(w.sourceEnd)&&w.sourceStart>=previousStop&&w.sourceEnd>w.sourceStart&&w.sourceEnd<=duration+.005;previousStop=w.sourceEnd;return ok})&&windowRows.map(w=>w.text.trim()).join('\n')===merged;
 segments=timed?temp:validWindows?windowRows.map(w=>({text:w.text.trim(),sourceStart:w.sourceStart,sourceEnd:w.sourceEnd})):[{text:merged}];hasEnds=usedEnd&&timed;
 if(out.wordTiming==='whisper-dtw'){const rows=wordWindow(out,0,duration,0,0);if(rows?.length){segments=rows;timed=rows.every(s=>Number.isFinite(s.start)&&s.end>s.start)}else{segments=[{text:merged}];timed=false}hasEnds=false}
 detachHistory();if(resultURL)URL.revokeObjectURL(resultURL);resultURL=url;resultName=name;player.src=url;
 resetDoc(name,$('language').value,model.value,changed);
 segments.forEach((s,i)=>addSegment(s,i+1,timed||Number.isFinite(s.start)&&s.end>s.start));
 $('srt').hidden=!!out.textOnly;
 // Keep necessary timing caveats in the existing single status line.
 if(!out.textOnly&&!timed)$('syncKind').textContent='Thiếu mốc tin cậy · chỉ TXT';
 else if(hasEnds)$('syncKind').textContent='Mốc phụ đề ước lượng · cuối theo độ dài tệp';
 if(out.wordTiming==='whisper-dtw'&&!segments.some(s=>s.words?.length))$('syncKind').textContent=timed?'Chưa có mốc từ · mốc đoạn ước lượng':'Thiếu mốc từ tin cậy · chỉ TXT';
 edited=false;$('results').hidden=false;buttons();$('resultTitle').focus();
}
function buttons(){const valid=segments.some(s=>s.text.trim());$('txt').disabled=!valid;$('srt').disabled=!valid||!timed;syncGroqDirectNote()}
function save(ext){const nonempty=segments.filter(s=>s.text.trim());if(!nonempty.length||(ext==='srt'&&!timed))return;
 const toSrt=t=>clock(t).replace('.',',');const body=ext==='txt'?nonempty.map(s=>s.text.trim()).join('\n'):nonempty.map((s,i)=>String(i+1)+'\n'+toSrt(s.start)+' --> '+toSrt(s.end)+'\n'+s.text.trim().replace(/\r/g,'').replace(/\n\s*\n/g,'\n')).join('\n\n');
 const url=URL.createObjectURL(new Blob([body+'\n'],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=(resultName.replace(/\.[^.]*$/,'')||'ban-chep')+(partial?'-mot-phan':'')+'.'+ext;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);edited=false;unsavedPartial=false;syncGroqDirectNote();}
$('txt').onclick=()=>save('txt');$('srt').onclick=()=>save('srt');
function cloudPartialReason(reason){
 if(['queue-ledger-capacity','ledger-capacity'].includes(reason))return 'Kho lưu trữ máy chủ cần bảo trì. Đã giữ phần lời đã nhận.';
 if(['segment-only','missing-words','invalid-words','unanchored-text'].includes(reason))return 'Đã giữ bản nháp. Một số mốc cần đối chiếu.';
 if(['seam-review','part-seam-review','overlap','part-overlap'].includes(reason))return 'Đã giữ bản nháp. Cần nghe lại các đoạn chưa khớp.';
 if(['empty-window','no-words','no-speech'].includes(reason))return 'Có đoạn chưa rõ lời. Hãy nghe đối chiếu.';
 if(reason==='groq-auth-timeout')return 'Đã giữ bản nháp. Kiểm tra đăng nhập để tiếp tục.';
 if(['groq-auth','groq-auth-required','queue-auth-required'].includes(reason))return 'Đã giữ bản nháp. Vui lòng đăng nhập lại.';
 if(['queue-reconcile-required','queue-unknown','groq-unknown','queue-unknown-no-retry','groq-unknown-no-retry'].includes(reason))return 'Chưa rõ kết quả. Đã giữ bản nháp; không tự gửi lại.';
 if(reason==='queue-review-required')return 'Dịch vụ cần kiểm tra trạng thái chung. Đã giữ bản nháp.';
 if(reason==='queue-storage')return 'Không lưu được tiến độ. Hãy tải bản nháp để giữ lời đã nhận.';
 if(['queue-provider-quota','groq-provider-quota'].includes(reason))return 'Groq đã trả giới hạn (429). Đã giữ bản nháp; không tự gửi lại.';
 if(['queue-provider-spend-limit','groq-provider-spend-limit'].includes(reason))return 'Dịch vụ tạm gián đoạn. Đã giữ bản nháp.';
 if(['queue-limit-wait','queue-budget-wait','groq-budget-wait','groq-key-wait','queue-key-wait','groq-quota-wait'].includes(reason))return 'Chưa thể chép tiếp. Đã giữ bản nháp.';
 if(['queue-pilot-unavailable','queue-configuration-changed','groq-pilot-unavailable','groq-configuration-changed'].includes(reason))return 'Dịch vụ tạm gián đoạn. Đã giữ bản nháp.';
 if(reason==='queue-abandoned'||reason==='abandoned')return 'Đã bỏ lượt. Đã giữ bản nháp.';
 return 'Chưa hoàn tất. Đã giữ bản nháp; không tự gửi lại.';
}
const errors={durationLong:'Tệp vượt quá 60 phút. Hãy chia tệp dài hơn trước khi chép.',empty:'Không nhận được lời nói. Thử đoạn có tiếng nói rõ hơn hoặc chọn ngôn ngữ cụ thể.',duration:'Thời lượng giải mã không khớp thông tin tệp. Hãy xuất lại tệp âm thanh rồi thử lại.',metadata:'Không đọc được thời lượng. Hãy lưu một bản WAV hoặc MP3 rồi thử lại.',decode:'Trình duyệt không giải mã được âm thanh này. Hãy thử WAV hoặc MP3.',silent:'Không phát hiện tín hiệu âm thanh trong tệp.'};
start.onclick=async e=>{
 if(!file||busy)return;if(groqModel(model.value)&&!cloudAllowed){hideCloud();return}const replacing=edited||unsavedPartial;const clickIdentity=groqModel(model.value)?directStartReady(e,replacing):null;if(groqModel(model.value)&&!clickIdentity){syncGroqDirectNote();if(!cloudIdentity||cloudIdentity.isCurrent()!==true)hideCloud();return;}if(replacing&&!groqModel(model.value)&&!confirm('Khi tệp mới có phần chữ đầu tiên, bản hiện tại sẽ bị thay ngay, kể cả nếu bạn hủy sau đó. Đã tải phần muốn giữ?'))return;
 if(restoreAbort){restoreAbort.abort();restoreAbort=null;restoreSerial++;const st=$('historyAudioStatus');if(st)st.textContent=''}
 renderGaps([],false);liveDraft=null;
 const id=++run,chosen=file,lang=$('language').value,chosenModel=model.value,selectedRevision=selectionRevision,modeAtStart=cloudMode,chosenEngine=engineFor(model.value), url=URL.createObjectURL(chosen),invoker=start;let keep=false,consentShown=false,directConsumed=false;pendingURL=url;showEngine('');
 const finish=()=>{if(pendingURL===url)pendingURL='';if(!keep)URL.revokeObjectURL(url);if(id===run){if(!keep&&resultGaps.length)renderGaps(resultGaps,!!resultURL);if(liveDraft?.run===id)liveDraft=null;cleanupWorker();active(false);if((consentShown||cloudAttempt)&&!keep)restoreCallerAfterEnabled(invoker,()=>id===run&&!busy&&!keep)}};
 active(true);startProgress();cloudAttempt=groqModel(chosenModel);cloudSnapshot=null;cloudMayHaveSent=false;say('Đang đọc âm thanh trên thiết bị…');
 if(cloudAttempt){
  const ctl=new AbortController();longAbort=ctl;
  function showCloudResult(result,reason=null){
   detachHistory();if(resultURL&&resultURL!==url)URL.revokeObjectURL(resultURL);resultURL=url;keep=true;resultName=chosen.name;player.src=url;
   segments=result.segments;timed=result.timed;hasEnds=false;partial=!!result.review||reason!==null;unsavedPartial=partial;edited=false;resultGaps=result.gaps||[];renderGaps(resultGaps,true);
   resetDoc(resultName,lang,chosenModel,changed);segments.forEach((seg,i)=>addSegment(seg,i+1,Number.isFinite(seg.start)&&Number.isFinite(seg.end)&&seg.end>seg.start));$('srt').hidden=!timed;
   $('syncKind').textContent=(result.wordTiming?'Mốc từ do Groq trả về · ước lượng':segments.some(s=>Number.isFinite(s.start)&&Number.isFinite(s.end))?'Mốc đoạn do Groq trả về · ước lượng':segments.some(s=>Number.isFinite(s.sourceStart))?'Mốc cửa sổ âm thanh · không phải mốc câu':'Chỉ văn bản · không đủ mốc tin cậy')+(segments.some(s=>s.reviewReason)?' · ! cần đối chiếu':'');
   $('resultTitle').textContent=partial?'Bản chép cần đối chiếu':'Nghe và sửa lời';$('results').hidden=false;buttons();$('resultTitle').focus();
   if(!result.suppressHistory){
    if(partial){if(result.hasSpeech)rememberTranscript(chosen,lang,chosenModel,result.duration,result.wordTiming,'draft',reason||'error',result.gaps||[],false,cloudHistoryIdentity(result,'draft',reason||'error'),allAudioAcknowledged)}
    else rememberTranscript(chosen,lang,chosenModel,result.duration,result.wordTiming,'complete',null,[],true,cloudHistoryIdentity(result,'complete'));
   }
  }
  try{
   let duration;try{duration=await durationOf(url)}catch{duration=null}
   if(id!==run)return;
   // No selected-file POST before affirmative consent. Runner rechecks same UID/eligibility after dialog.
   const stillCurrent=()=>id===run&&busy&&selectionRevision===selectedRevision&&file===chosen&&model.value===chosenModel&&$('language').value===lang&&cloudAllowed&&cloudMode===modeAtStart&&cloudIdentity===clickIdentity&&clickIdentity?.isCurrent?.()===true;
   if(!stillCurrent())return;
   say('Đang chuẩn bị âm thanh.');
   cloudQueueAttempt=cloudMode==='signed-in-queue-all-parallel-available';
   if(!cloudQueueAttempt)throw Error('queue-preference-update');
   let mod;try{mod=await import('./groq-queue-client.js')}catch{throw Error('queue-preference-update')}
   if(!validIndependentQueue(mod))throw Error('queue-preference-update');
   const runner=mod.runQueueGroq;
   if(id!==run)return;
   const result=await runner({file:chosen,duration,chosenModel,lang,resumeId:null,signal:ctl.signal,expectedCloudMode:modeAtStart,stillCurrent,onRunIdentity:qid=>{if(stillCurrent()&&typeof qid==='string'&&/^[a-f0-9]{64}$/.test(qid))lastQueueRun={id:qid,uiRun:id,file:chosen,revision:selectedRevision,model:chosenModel,lang,mode:modeAtStart}},requestConsent:async d=>{
    // The trusted, provider-named primary action already disclosed the
    // destination and storage before local preparation. Consume it once,
    // only for this exact NEW file/model scope, never a resumed/old run.
    if(directConsumed||ctl.signal.aborted||!stillCurrent()||(!replacing&&(edited||unsavedPartial))||d?.kind!=='transcribe'||d.fileName!==chosen.name||d.model!==chosenModel||d.newRun!==true||d.queue!==true||d.resume||d.restart||!Number.isFinite(d.duration)||d.duration<=0||!Number.isSafeInteger(d.parts)||d.parts<1||d.parts>3||!Number.isSafeInteger(d.requests)||d.requests<1||!Number.isSafeInteger(d.billed)||d.billed<1)return false;
    directConsumed=true;consentShown=true;focusIfLost($('stopHere'));return true},onPhase:text=>{if(id===run)say(text)},onShortFallback:()=>{if(id===run)cloudQueueAttempt=false},onAttempt:()=>{if(id===run)cloudMayHaveSent=true},onPartial:known=>{if(id===run){cloudSnapshot={show:()=>showCloudResult(known,'cancelled'),count:known.knownChunks,total:known.totalChunks};if(['signed-in-queue-parallel-available','signed-in-queue-all-parallel-available'].includes(modeAtStart)&&cloudQueueAttempt)renderCloudPreview(known)}},progress:(text,f)=>{if(id!==run)return;say(text);setProgress(f);}});
   if(id!==run)return;
   showCloudResult(result);
   if(lastQueueRun?.uiRun===id&&(!partial||result.knownChunks===result.totalChunks))lastQueueRun=null;
   if(partial){if(allAudioAcknowledged){setProgress(1,true);$('progressPercent').textContent='100% âm thanh'}say((allAudioAcknowledged?'Đã xử lý hết âm thanh. ':'')+cloudPartialReason(result.reason),true);}
   else {setProgress(1,true);say('Đã nhận bản chép từ Groq. Hãy nghe đối chiếu.')}
  }catch(e){
   if(id===run){
    const msg={
     'queue-ledger-capacity':'Kho lưu trữ máy chủ cần bảo trì. Đã dừng chép.',
     'queue-decode':'Không đọc được tệp; chưa gửi âm thanh.',
     'queue-abandoned':'Lượt cũ đã bỏ. Xác nhận chép lại để tạo lượt mới.',
     'queue-parked-key-busy':'Khóa API đang dùng cho lượt khác. Có thể bỏ lượt đã dừng sau.',
     'queue-restart-not-eligible':'Chưa rõ kết quả lượt cũ. Chưa gửi âm thanh mới.',
     'queue-duplicate-job':'Tệp này đã có lượt trước. Chưa gửi lại âm thanh.',
     'queue-resume-large':'Có lượt cũ dùng Large v3. Không tự tiếp tục lượt cũ.',
     'queue-resume-turbo':'Có lượt cũ dùng Turbo. Không tự tiếp tục lượt cũ.',
     'queue-preference-update':'Cần tải lại trang để đối chiếu hàng đợi giữa hai model. Chưa gửi âm thanh.',
     'queue-duration':'Tệp phải từ 0,1 giây đến 60 phút, tối đa 256 MB.',
     'queue-paused':'Đã tạm dừng. Giữ phần lời đã nhận.',
     'queue-storage':'Không lưu được tiến độ. Đã dừng gửi.',
     'queue-reconcile-required':'Chưa rõ kết quả lượt này. Không tự gửi lại.',
     'queue-review-required':'Dịch vụ cần kiểm tra trạng thái chung. Chưa thể chép qua Groq.',
     'queue-already-open':'Tệp đang được chép ở tab khác.',
     'queue-limit-wait':'Chưa thể chép tiếp.',
     'groq-limit':'Tối đa 25 phút, 256 MB. Tệp dài hơn hãy chép trên máy.',
     'groq-cancelled':cloudMayHaveSent?'Đã dừng chờ. Có thể đã phát sinh phí; không gửi lại.':'Đã hủy trước khi gửi.',
     'groq-decode':'Không đọc được tệp; chưa gửi âm thanh.',
     'groq-connection':'Chưa gửi âm thanh. Kiểm tra kết nối rồi thử lại.',
     'groq-auth-timeout':'Chưa gửi đoạn tiếp theo. Kiểm tra đăng nhập và kết nối.',
     'groq-auth':'Đăng nhập bằng email ở Bàn học, trong cùng tab.',
     'groq-owner-only':'Chế độ này chưa mở cho khách hàng.',
     'groq-auth-required':'Vui lòng đăng nhập lại.',
     'groq-pilot-unavailable':'Dịch vụ tạm gián đoạn. Có thể chép trên máy.',
     'groq-budget-wait':'Chưa thể chép qua Groq. Có thể chép trên máy.',
     'groq-key-wait':'Chưa đến lượt chép qua Groq. Có thể chép trên máy.',
     'groq-job-active':'Đang có lượt chép chưa kết thúc.',
     'groq-quota-wait':'Chưa đến lượt chép qua Groq. Có thể chép trên máy.',
     'groq-provider-quota':'Groq đã trả giới hạn (429). Không tự gửi lại.',
     'queue-provider-quota':'Groq đã trả giới hạn (429). Không tự gửi lại.',
     'groq-provider-spend-limit':'Dịch vụ tạm gián đoạn. Đã dừng gửi.',
     'groq-pilot-disabled':'Groq đang tạm dừng. Có thể chép trên máy.',
     'groq-configuration-changed':'Dịch vụ tạm gián đoạn. Không tự gửi lại.',
     'groq-review-required':'Chưa rõ kết quả lượt trước. Không tự gửi lại.',
     'groq-duplicate-job':'Lượt này đã ghi nhận. Không tự gửi lại.',
     'groq-duplicate-payload':'Tệp này đã ghi nhận. Không tự gửi lại.',
     'groq-credential-review':'Dịch vụ tạm gián đoạn. Không tự gửi lại.',
     'empty':'Groq không trả về lời nói. Không tự gửi lại.'
    };
    if(['groq-owner-only','groq-auth-required','groq-pilot-unavailable','groq-pilot-disabled','groq-configuration-changed'].includes(e.message))hideCloud();
    say(msg[e.message]||'Chưa rõ kết quả; có thể đã phát sinh phí. Không tự gửi lại.',true);
   }
  }finally{if(longAbort===ctl)longAbort=null;if(id===run){cloudAttempt=false;cloudQueueAttempt=false;cloudSnapshot=null;cloudMayHaveSent=false}finish();}
  return;
 }
 try{if(!window.crypto?.subtle||!window.OfflineAudioContext||!window.Worker||!window.WebAssembly||(chosenModel!=='nano'&&(!window.DecompressionStream||!window.TransformStream)))throw Error('unsupported');
  let md;try{md=await durationOf(url);}catch{md=null;}if(id!==run){finish();return}
  if(md!==null&&(md<.1||md>maxSeconds+.26))throw Error('durationLong');
  if(md===null||md>durationMax||(chosenEngine!=='legacy'&&md>30)||chosen.size>64_000_000){
    const ctl=new AbortController();longAbort=ctl;
    try{
      const {runLecture}=await import('/transcribe/desk-long-run.js');
      if(id!==run)return;
      let produced=false,gapDataFault=false;const gaps=[];
      function onGap(g){
        if(id!==run)return;
        if(!g||!Number.isFinite(g.start)||!Number.isFinite(g.end)||g.start<0||g.end<=g.start||!['weak','weak-passed','unrecognized'].includes(g.reason)){gapDataFault=true;return}
        gaps.push({start:g.start,end:g.end,reason:g.reason});renderGaps(gaps,produced&&!!resultURL);
        if(produced&&liveDraft?.run===id)checkpointDraft(liveDraft);
      }
      const accept=(msg)=>{
        if(id!==run)return;
        const received=Array.isArray(msg.segments)?msg.segments.filter(seg=>typeof seg?.text==='string'&&seg.text.trim()):[];
        if(!received.length)return;
        if(!produced){
          detachHistory();if(resultURL)URL.revokeObjectURL(resultURL);resultURL=url;resultName=chosen.name;player.src=url;
          keep=produced=true;segments=[];timed=chosenModel!=='nano';edited=false;hasEnds=false;resetDoc(chosen.name,lang,chosenModel,changed);$('results').hidden=false;
          $('srt').hidden=chosenModel==='nano';$('resultTitle').textContent='Chưa hoàn tất';partial=true;
          liveDraft={run:id,source:chosen,language:lang,model:chosenModel,duration:md,gaps,history:null};
        }
        unsavedPartial=true;
        if(chosenModel!=='nano'&&!msg.timed)timed=false;
        for(const seg of received){segments.push(seg);addSegment(seg,segments.length,msg.timed)}
        if(chosenModel!=='nano'&&!timed)$('syncKind').textContent='Thiếu mốc tin cậy · chỉ TXT';
        else if(chosenModel==='base-word'&&!segments.some(s=>s.words?.length))$('syncKind').textContent='Chưa có mốc từ · mốc đoạn ước lượng';
        renderGaps(gaps,true);checkpointDraft(liveDraft);buttons();
      };
      const update=(text,frac)=>{if(id!==run)return;say(text);setProgress(frac)};
      const report=await runLecture({engine:chosenEngine,onCompute:showEngine,file:chosen,language:lang,model:chosenModel,modelFiles:chosenModel==='nano'?modelFiles:[],signal:ctl.signal,maxSeconds,maxBytes,onText:accept,onProgress:update,onGap});
      if(id!==run)return;
      if(!produced)throw Error(gaps.length?'empty':'silent');
      if(gapDataFault||!Number.isSafeInteger(report?.gaps)||report.gaps!==gaps.length){partial=true;$('resultTitle').textContent='Chưa hoàn tất';say('Thông tin khoảng cần nghe lại chưa đủ. Đã giữ bản chép chưa hoàn tất.',true);finishDraft(liveDraft,'error',false);}
      else if(gaps.length){partial=true;$('resultTitle').textContent='Chưa hoàn tất';say('Đã xử lý đến cuối tệp nhưng còn khoảng cần nghe lại.',true);finishDraft(liveDraft,'gaps',true);}
      else{partial=false;unsavedPartial=false;setProgress(1,true);$('resultTitle').textContent='Nghe và sửa lời';say('Đã chép xong toàn bộ tệp. Hãy nghe đối chiếu trước khi dùng.');finishDraft(liveDraft,null,true);}
      buttons();
    }catch(e){
      if(id!==run)return;
      if(keep){partial=true;$('resultTitle').textContent='Chưa hoàn tất';finishDraft(liveDraft,'error',false);}
      const known={unsupportedCodec:'Trình duyệt không giải mã theo luồng được âm thanh trong tệp. Hãy dùng Chrome/Edge mới trên máy tính, hoặc đổi sang WAV PCM 16-bit, MP3 hay M4A (AAC).',durationLong:'Bản này nhận tệp tối đa 60 phút và 1 GB.',empty:'Không nhận được lời nào. Hãy mở danh sách khoảng cần nghe lại, kiểm tra âm lượng hoặc chọn ngôn ngữ cụ thể.',silent:'Không phát hiện tín hiệu âm thanh.',limit:'Tệp vượt giới hạn 60 phút hoặc 1 GB.',decode:'Không đọc được luồng âm thanh. Hãy thử WAV PCM 16-bit, MP3 hoặc M4A (AAC).',simd:'Thiết bị không chạy được Nano. Hãy thử chế độ Whisper Base trên máy tính.','local-invalid':'Bộ mô hình trên máy không khớp bản Nano đã kiểm.',weights:'Không tải hoặc xác minh được mô hình. Tệp nghe không được gửi lên mạng.',model:'Bộ nhận dạng không hoàn thành được. Kiểm tra mạng khi tải mô hình lần đầu, hoặc thử máy nhiều bộ nhớ hơn.'};
      say((known[e.message]||known.decode)+(keep?' Đã giữ phần đã chép; bạn có thể sửa và tải xuống.':''),true);
    }finally{if(longAbort===ctl)longAbort=null;finish();}
    return;
  }
  const ctx=new OfflineAudioContext(1,1,16000);let audio;try{audio=await ctx.decodeAudioData(await chosen.arrayBuffer())}catch{throw Error('decode')}
  if(id!==run){finish();return}if(audio.length>maxSamples||audio.length<1600)throw Error('duration');
  const samples=new Float32Array(audio.length),num=audio.numberOfChannels;
  for(let c=0;c<num;c++){const x=audio.getChannelData(c);for(let i=0;i<samples.length;i++)samples[i]+=x[i]/num;}
  let peak=0;for(const s of samples)peak=Math.max(peak,Math.abs(s));if(peak<.00015)throw Error('silent');
  say('Đang chuẩn bị bộ nhận dạng…');const createWorker=()=>new Worker(new URL(chosenModel==='nano'?'./desk-nano.js':chosenEngine!=='legacy'?'./asr-accelerated.js?engine='+chosenEngine:'./recognizer.js',import.meta.url),{type:'module'});
  const duration=audio.duration;audio=null;
  const onError=()=>{if(id!==run)return;say('Không khởi động được bộ nhận dạng. Hãy tải lại trang trong Chrome, Edge hoặc Safari mới và thử đoạn ngắn hơn.',true);finish()};
  const onMessage=({data:d})=>{if(id!==run)return;if(d.stage==='compute'){showEngine(d.engine);return}switch(d.stage){case 'nano-download':say('Đang tải mô hình từ SPE Labs: '+d.mb.toFixed(1)+' / 257,3 MB. Tệp nghe vẫn ở máy.');break;case 'nano-recognize':say('Cohere Nano đang chép đoạn '+d.part+' / '+d.total+' trên máy…');break;case 'prepared':cleanupWorker();say('Đã kiểm tra bộ nhận dạng. Đang khởi động Whisper Small…');worker=createWorker();worker.onerror=onError;worker.onmessage=onMessage;startEngine();break;case 'waiting':say('Đang kết nối để tải Whisper Small lần đầu (khoảng 249 MB trọng số). Có thể mất vài phút; bạn có thể hủy.');break;case 'weights':say('Đang tải trọng số từ Hugging Face: '+d.mb.toFixed(1)+' / 249,1 MB. Tệp của bạn vẫn ở trên máy.');break;case 'download':say('Đang nạp dữ liệu bộ nhận dạng: '+d.mb.toFixed(1)+' MB trong bộ nhớ. Tệp của bạn vẫn ở trên máy.');break;case 'recognizing':say(d.n?'Đang chép lời: đã xử lý '+d.n+' đoạn.':'Đang nhận dạng giọng nói trên máy…');break;case 'error':say(chosenModel==='nano'?({simd:'Thiết bị không hỗ trợ WASM SIMD cho Nano. Hãy dùng trình duyệt mới trên máy tính hoặc tự chọn Whisper Base.','local-invalid':'Bộ mô hình bạn chọn không khớp bản Nano Q4. Chọn đúng 11 phần, hoặc bấm Bỏ chọn để tải tự động.',empty:errors.empty,'part-size':'Trọng số tải về chưa đủ. Hãy thử lại; bài nghe không được gửi lên mạng.','part-integrity':'Trọng số tải về không khớp bản đã kiểm. Kotoba đã dừng, không dùng tệp sai.'}[d.reason]||'Chưa chạy được Nano. Kiểm tra mạng và bộ nhớ, dùng bộ mô hình đã tải hoặc chọn Whisper Base.'):chosenModel==='small'?'Chưa chạy được Whisper Small. Kiểm tra mạng, dung lượng lưu trữ và RAM, hoặc tự chọn “Nhẹ hơn · Whisper Base” rồi bấm Chép lời. Tệp của bạn không được tải lên.':'Bộ nhận dạng chưa chạy được. Kiểm tra mạng để tải mô hình lần đầu, hoặc thử tệp ngắn hơn trên máy tính.',true);finish();break;case 'audio-progress':if(Number.isSafeInteger(d.processedSamples)&&Number.isSafeInteger(d.totalSamples)&&d.totalSamples===Math.round(duration*16000)&&d.processedSamples>=0&&d.processedSamples<=d.totalSamples)setProgress(d.processedSamples/d.totalSamples);break;case 'done':try{addResults(d,url,chosen.name,duration);keep=true;setProgress(1,true);say('Đã chép xong. Hãy nghe đối chiếu trước khi dùng.');rememberCompleted(chosen,lang,chosenModel,duration,d.wordTiming)}catch(e){say(errors[e.message]||'Không đọc được kết quả.',true)}finish();break}};
  const startEngine=()=>worker.postMessage({audio:samples,language:lang,model:chosenModel,modelFiles:chosenModel==='nano'?modelFiles:[]},[samples.buffer]);
  worker=createWorker();worker.onerror=onError;worker.onmessage=onMessage;
  if(chosenModel==='small'){say('Đang kiểm tra bộ nhận dạng đã lưu trên máy…');worker.postMessage({type:'prepareSmall'});}else{if(chosenModel==='nano')say(modelFiles.length?'Đang kiểm tra bộ mô hình trên máy…':'Đang kiểm tra mô hình đã lưu hoặc kết nối SPE Labs để tải lần đầu…');startEngine();}
 }catch(e){if(id===run)say(errors[e.message]||(e.message==='unsupported'?'Trình duyệt này không hỗ trợ xử lý trên thiết bị. Hãy dùng trình duyệt mới trên máy tính.':errors.metadata),true);finish()}
};
cancel.onclick=()=>{if(!busy)return;const cloud=cloudAttempt,queue=cloudQueueAttempt,known=cloudSnapshot,maySend=cloudMayHaveSent;cloudAttempt=false;cloudQueueAttempt=false;cloudSnapshot=null;cloudMayHaveSent=false;const d=liveDraft?.run===run?liveDraft:null;
 if(cloud&&known){known.show();$('resultTitle').textContent='Chưa hoàn tất'}
 else if(d){finishDraft(d,'cancelled',false);$('resultTitle').textContent='Chưa hoàn tất'}else renderGaps(resultGaps,!!resultURL);
 liveDraft=null;++run;longAbort?.abort();longAbort=null;if(pendingURL){if(pendingURL!==resultURL)URL.revokeObjectURL(pendingURL);pendingURL=''}abortLoad?.();cleanupWorker();active(false);
 say(queue?'Đã tạm dừng. Giữ lời đã nhận; lượt đã gửi có thể tính phí.':cloud?(known?'Đã dừng và giữ '+known.count+'/'+known.total+' đoạn trong bản nháp. Lượt đã gửi có thể vẫn tính phí.':maySend?'Đã dừng chờ. Lượt đã gửi có thể vẫn xử lý/tính phí; không tự gửi lại.':'Đã dừng trước khi gửi âm thanh tới Groq.'):d?'Đã dừng. Bản chép chưa hoàn tất; phần đã có vẫn sửa và tải được.':'Đã hủy. Tệp của bạn không được tải lên.')};
window.addEventListener('pagehide',()=>{if(historyTimer)persistHistory();longAbort?.abort();restoreAbort?.abort();cleanupWorker()});window.addEventListener('beforeunload',e=>{if(edited||unsavedPartial||busy){e.preventDefault();e.returnValue=''}});

$('stopHere').onclick=()=>cancel.click();

historyUI=bindHistory({onOpen:openHistory,onDelete:removedHistory,flush:waitHistory,isBusy:()=>busy});if($('historyRetry'))$('historyRetry').onclick=persistHistory;if($('historyAudioFile'))$('historyAudioFile').onchange=attachHistoryAudio;

void admitCloudUI();
