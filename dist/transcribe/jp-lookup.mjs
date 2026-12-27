/* Japanese selection assistance; independent of transcript/player state. */
const MAX=4000, HAS_JP=/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const PAIR=Object.freeze({sourceLanguage:'ja',targetLanguage:'vi'});
const within=(promise,ms)=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('local-timeout')),ms);Promise.resolve(promise).then(v=>{clearTimeout(timer);resolve(v)},e=>{clearTimeout(timer);reject(e)})});
function boxRect(nodeOrRange){
 try{const r=nodeOrRange?.getBoundingClientRect?.();if(r&&Number.isFinite(r.top)&&Number.isFinite(r.bottom))return r;}catch{}
 return null;
}
export function selectedTranscript(rows,doc=document){
 const active=doc.activeElement;
 if(active?.matches?.('textarea')&&rows.contains(active)&&typeof active.selectionStart==='number'&&active.selectionEnd>active.selectionStart){
  return {text:active.value.slice(active.selectionStart,active.selectionEnd),rect:boxRect(active),...(active===rows?{field:active,start:active.selectionStart,end:active.selectionEnd,value:active.value}:{})};
 }
 const sel=doc.getSelection?.();
 if(!sel||!sel.rangeCount||sel.isCollapsed)return null;
 const range=sel.getRangeAt(0);
 if(!rows.contains(range.startContainer)||!rows.contains(range.endContainer))return null;
 const pieces=[];
 for(const p of rows.querySelectorAll('.segment p')){
  if(p.hidden||!range.intersectsNode(p))continue;
  const bounds=doc.createRange();bounds.selectNodeContents(p);
  const sub=range.cloneRange();
  if(range.compareBoundaryPoints(0,bounds)<0)sub.setStart(bounds.startContainer,bounds.startOffset); // START_TO_START
  if(range.compareBoundaryPoints(2,bounds)>0)sub.setEnd(bounds.endContainer,bounds.endOffset); // END_TO_END
  if(!sub.collapsed)pieces.push(sub.toString());
 }
 return pieces.length?{text:pieces.join('\n'),rect:boxRect(range)}:null;
}
export function installJapaneseSelection(doc=document,win=window,rows=doc.getElementById('rows')){
 if(!rows||doc.getElementById('kmJpLookup'))return null;
 const panel=doc.createElement('section');
 panel.id='kmJpLookup';panel.className='jp-lookup';panel.hidden=true;
 panel.setAttribute('role','region');panel.setAttribute('aria-labelledby','jpLookupTitle');
 panel.innerHTML='<div class="jp-lookup-head"><h2 id="jpLookupTitle"><span>JP</span> Hiểu lời Nhật</h2><button type="button" id="jpLookupClose" aria-label="Đóng tra cứu">×</button></div><div class="jp-lookup-scroll"><div class="jp-lookup-block"><p class="jp-lookup-key">ĐOẠN ĐÃ CHỌN</p><p id="jpLookupSource" class="jp-lookup-source" lang="ja"></p></div><div class="jp-lookup-block"><p class="jp-lookup-key">HIRAGANA</p><p id="jpLookupReading" lang="ja" class="jp-lookup-reading" aria-live="polite"></p><p id="jpLookupReadingNote" class="jp-lookup-note" aria-live="polite"></p><button type="button" id="jpLookupReadRetry" class="jp-lookup-cta" hidden>Thử tải từ điển lại</button></div><div class="jp-lookup-block"><p class="jp-lookup-key">NGHĨA TIẾNG VIỆT</p><p id="jpLookupTranslation" class="jp-lookup-translation" aria-live="polite"></p><button type="button" id="jpLookupEnable" class="jp-lookup-cta" hidden>Bật dịch trên máy</button><p class="jp-lookup-note">Dịch bằng AI của trình duyệt; kiểm tra lại ngữ cảnh.</p></div></div><div class="jp-lookup-foot"><span>Riêng tư · Xử lý cục bộ</span><a href="/transcribe/assets/jp-reading/NOTICE.md" target="_blank" rel="noopener noreferrer">Từ điển</a></div>';
 doc.body.append(panel);
 const $=id=>doc.getElementById(id);
 const source=$('jpLookupSource'),read=$('jpLookupReading'),note=$('jpLookupReadingNote'),translation=$('jpLookupTranslation'),enable=$('jpLookupEnable'),retry=$('jpLookupReadRetry');
 let active=null,seq=0,timer,down=false,inside=false,dismissed=null,worker=null,readTimer,translator=null,creating=null,abort=null;
 const field=rows.matches?.('textarea#result')?rows:null;
 const key=s=>s.field?JSON.stringify([s.start,s.end,s.text]):s.text;
 const isCurrent=id=>active!==null&&active.id===id&&(!active.field||(active.field.value===active.value&&active.field.selectionStart===active.start&&active.field.selectionEnd===active.end));
 const tell=(id,message,button=false,buttonText='Bật dịch trên máy')=>{if(!isCurrent(id))return;translation.textContent=message;enable.hidden=!button;enable.textContent=buttonText;};
 const readFail=id=>{if(!isCurrent(id))return;read.textContent='Chưa đọc được hiragana.';note.textContent='Không mở được từ điển cục bộ. Hãy thử lại khi có kết nối.';retry.hidden=false;};
 function clearReading(){
  clearTimeout(readTimer);
  if(worker){try{worker.terminate()}catch{}worker=null;}
 }
 function hide(remember=true){
  if(remember&&active)dismissed=key(active);
  active=null;seq++;panel.hidden=true;clearTimeout(timer);clearTimeout(readTimer);
  abort?.abort();abort=null;
 }
 function requestReading(id,text){
  if(!isCurrent(id))return;retry.hidden=true;read.textContent='Đang chuẩn bị cách đọc…';note.textContent='Lần đầu cần tải từ điển Nhật miễn phí (~18 MB).';
  try{
   if(!worker){
    worker=new win.Worker('/transcribe/jp-read-worker.js');
    worker.onmessage=e=>{
     const d=e.data||{};if(!isCurrent(d.id))return;clearTimeout(readTimer);
     if(d.error||typeof d.reading!=='string'||!d.reading){clearReading();readFail(d.id);return;}
     read.textContent=d.reading;
     const msg=[];
     if(Array.isArray(d.unknown)&&d.unknown.length)msg.push('Chưa rõ cách đọc các phần trong 〔…〕; không tự đoán.');
     if(d.numeric)msg.push('Số được đọc theo số đếm thường; cách đọc theo ngữ cảnh có thể khác.');
     msg.push('Tên riêng và cách đọc theo ngữ cảnh có thể cần đối chiếu.');
     note.textContent=msg.join(' ');retry.hidden=true;
    };
    worker.onerror=()=>{const id=active?.id;clearReading();if(id!=null)readFail(id)};
   }
   clearTimeout(readTimer);readTimer=setTimeout(()=>{if(isCurrent(id)){clearReading();readFail(id)}},90000);
   worker.postMessage({id,text});
  }catch{clearReading();readFail(id)}
 }
 function createLocalTranslator(){
  if(translator)return Promise.resolve(translator);
  if(creating)return creating;
  // No await before create(): for an explicit click, native user activation is still present.
  try{
   const raw=Promise.resolve(win.Translator.create({...PAIR,monitor(m){
    m.addEventListener('downloadprogress',e=>{
     if(active&&Number.isFinite(e.loaded)&&e.loaded>=0){
      tell(active.id,'Đang tải bộ dịch của trình duyệt… '+Math.min(100,Math.round(e.loaded*100))+'%');
     }
    });
   }}));
   creating=within(raw,180000).then(t=>{translator=t;creating=null;return t},e=>{creating=null;void raw.then(t=>{try{t.destroy()}catch{}},()=>{});throw e});
  }catch(e){creating=null;return Promise.reject(e)}
  return creating;
 }
 async function requestTranslation(id,text,manual=false){
  if(!isCurrent(id))return;
  const control=new AbortController();abort?.abort();abort=control;
  if(!win.Translator||typeof win.Translator.availability!=='function'||typeof win.Translator.create!=='function'){
   tell(id,'Trình duyệt này chưa hỗ trợ dịch Nhật → Việt trên thiết bị. Không gửi văn bản lên mạng.');return;
  }
  tell(id,'Đang chuẩn bị dịch…');
  try{
   let local=translator;
   if(!local){
    if(manual||creating)local=await createLocalTranslator();
    else{
     const status=await within(win.Translator.availability(PAIR),5000);if(!isCurrent(id)||control.signal.aborted)return;
     if(status==='unavailable'){tell(id,'Dịch Nhật → Việt trên máy chưa khả dụng trên thiết bị này. Không dùng dịch vụ bên ngoài.');return;}
     if(status==='downloadable'||status==='downloading'){
      tell(id,'Cần bật bộ dịch miễn phí của trình duyệt lần đầu. Văn bản vẫn ở trên máy.',true);return;
     }
     if(status!=='available'){tell(id,'Chưa xác nhận được bộ dịch trên máy.',true,'Thử bật dịch');return;}
     local=await createLocalTranslator();
    }
   }
   if(!isCurrent(id)||control.signal.aborted)return;
   if(typeof local.measureInputUsage==='function'&&Number.isFinite(local.inputQuota)){
    const usage=await within(local.measureInputUsage(text),5000);if(!isCurrent(id)||control.signal.aborted)return;
    if(usage>local.inputQuota){tell(id,'Đoạn quá dài đối với bộ dịch. Hãy bôi đen một đoạn ngắn hơn.');return;}
   }
   tell(id,'Đang dịch trên thiết bị…');
   const result=await within(local.translate(text,{signal:control.signal}),45000);
   if(!isCurrent(id)||control.signal.aborted)return;
   if(typeof result!=='string'||!result.trim())tell(id,'Bộ dịch không trả về bản dịch. Vui lòng thử đoạn khác.');
   else tell(id,result);
  }catch(e){
   if(!isCurrent(id)||control.signal.aborted)return;
   if(e?.name==='QuotaExceededError')tell(id,'Đoạn quá dài đối với bộ dịch. Hãy chọn đoạn ngắn hơn.');
   else if(e?.name==='NotAllowedError')tell(id,'Cần bạn bấm để tải và bật bộ dịch trên máy.',true);
   else if(e?.name==='NotSupportedError')tell(id,'Thiết bị hoặc cặp Nhật → Việt chưa được hỗ trợ. Không gửi văn bản lên mạng.');
   else if(e?.message==='local-timeout')tell(id,'Trình duyệt chưa phản hồi bộ dịch cục bộ. Bạn có thể thử lại.',true,'Thử bật dịch');
   else tell(id,'Chưa dịch được trên máy. Hãy thử lại sau.',true,'Thử dịch lại');
  }
 }
 function show(snapshot){
  if(!snapshot.text.trim()||!HAS_JP.test(snapshot.text))return;
  if(active&&key(active)===key(snapshot)&&(!snapshot.field||active.value===snapshot.value))return;
  const id=++seq;active={id,...snapshot};abort?.abort();abort=null;panel.hidden=false;
  const height=win.visualViewport?.height||win.innerHeight||800;
  panel.dataset.placement=snapshot.rect&&(snapshot.rect.top+snapshot.rect.bottom)/2>height*((win.innerWidth||1000)<=600?.50:.58)?'top':'bottom';
  source.textContent=snapshot.text.length>MAX?snapshot.text.slice(0,250)+'…':snapshot.text;read.textContent='';note.textContent='';translation.textContent='';enable.hidden=true;retry.hidden=true;
  if(snapshot.text.length>MAX){
   read.textContent='Đã chọn quá 4.000 ký tự.';note.textContent='Hãy bôi đen một đoạn ngắn hơn. Không cắt bớt văn bản để dịch.';translation.textContent='Chưa dịch vì đoạn quá dài.';return;
  }
  requestReading(id,snapshot.text);void requestTranslation(id,snapshot.text);
 }
 function capture(){
  if(down||inside)return;
  const sel=doc.getSelection?.();
  if(panel.contains(doc.activeElement)||(sel?.anchorNode&&panel.contains(sel.anchorNode)))return;
  const snapshot=selectedTranscript(rows,doc);
  if(!snapshot||!snapshot.text.trim()||!HAS_JP.test(snapshot.text)){dismissed=null;hide(false);return;}
  if(key(snapshot)===dismissed)return;
  show(snapshot);
 }
 function schedule(ms=120){clearTimeout(timer);timer=setTimeout(capture,ms)}
 doc.addEventListener('selectionchange',()=>schedule(150));
 rows.addEventListener('select',()=>schedule(50),true);
 rows.addEventListener('input',e=>{if(e.target?.matches?.('textarea')&&active)hide(false)},true);
 // OCR writes textarea.value directly when recognition/previous result replaces the draft.
 // Suppress programmatic selections (including the existing copy fallback) until a new user selection.
 if(field)field.addEventListener('kotoba:ocr-selection-reset',()=>{const s=selectedTranscript(rows,doc);hide(false);dismissed=s?key(s):null;});
 if(typeof win.MutationObserver==='function')new win.MutationObserver(records=>{if(active&&records.some(r=>r.removedNodes.length>0))hide(false)}).observe(rows,{childList:true});
 doc.addEventListener('pointerdown',e=>{
  if(panel.contains(e.target)){inside=true;return;}
  inside=false;down=rows.contains(e.target);if(down){dismissed=null;if(field&&!panel.hidden)hide(false);}else if(!panel.hidden)hide();
 },true);
 doc.addEventListener('pointerup',()=>{if(inside){setTimeout(()=>{inside=false;const s=selectedTranscript(rows,doc);if(s?.text&&s.text!==active?.text)schedule(10)},75);return}down=false;schedule(35)},true);
 doc.addEventListener('pointercancel',()=>{down=false;inside=false;schedule(80)},true);
 doc.addEventListener('keyup',e=>{if(!panel.contains(e.target))schedule(60)},true);
 rows.addEventListener('touchend',()=>{down=false;schedule(180)},{passive:true});
 // The existing transcript uses double-click for quick edit. A genuine
 // Japanese text selection should open lookup instead; explicit Edit still works.
 for(const type of ['click','dblclick'])rows.addEventListener(type,e=>{
  if(!e.target.closest?.('.segment p'))return;
  const s=selectedTranscript(rows,doc);
  if(s?.text.trim()&&HAS_JP.test(s.text)){e.stopPropagation();down=false;schedule(10)}
 },true);
 panel.addEventListener('mousedown',e=>{if(e.target instanceof win.HTMLButtonElement)e.preventDefault()});
 $('jpLookupClose').addEventListener('click',()=>hide());
 enable.addEventListener('click',()=>{if(active&&active.text.length<=MAX)void requestTranslation(active.id,active.text,true)});
 retry.addEventListener('click',()=>{if(active&&active.text.length<=MAX){clearReading();requestReading(active.id,active.text)}});
 doc.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){hide();} });
 win.addEventListener('pagehide',()=>{hide(false);clearReading();try{translator?.destroy()}catch{}translator=null;});
 return {capture,hide};
}
if(typeof window!=='undefined'&&typeof document!=='undefined')installJapaneseSelection(document,window,document.getElementById('rows')||document.querySelector('textarea#result'));
