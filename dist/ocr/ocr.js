'use strict';
(()=>{
const $=id=>document.getElementById(id), file=$('fileInput'), zone=$('dropZone'), workspace=$('imageWorkspace'), surface=$('previewSurface'), img=$('previewImage'), scroller=$('previewScroll'), box=$('cropBox'), result=$('result');
const LIMIT_BYTES=20*1024*1024,MAX_PIXELS=30e6,CROP_PIXELS=12e6,MAX_SIDE=4096;
const allowed=new Set(['image/png','image/jpeg','image/webp']);
let source=null,objectURL=null,selection=null,zoom=1,mode='crop',drag=null,loadGeneration=0,sequence=0,active=null,engine=null,edited=false,priorText=false,timer=null,rawText=null,rawIsJapanese=false,previousSnapshot=null,resultSource='local',declarationCurrent=null;
function theme(){try{const mode=localStorage.getItem('kotoba-mori-theme'),s=JSON.parse(localStorage.getItem('kotoba-mori-studio-settings')||'{}');document.documentElement.dataset.theme=mode==='dark'||s.theme==='midnight'?'dark':mode==='light'?'light':matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}catch{document.documentElement.dataset.theme=matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light';}}
theme();
function status(text,state='idle'){const el=$('status');el.textContent=text;el.dataset.state=state;}
function normalizedJapanese(text){return text.replace(/([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}々〆ー、。！？「」『』（）・：；]) (?=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}々〆ー、。！？「」『』（）・：；])/gu,'$1');}
// Layout only: split clear consecutive Japanese exercise numbers, not decimals,
 // dates, formulas, isolated numerals or already separated list items.
function arrangedJapanese(text){
 const matches=[];
 const horizontal=/[ \t\u3000]/u, terminal=/[。！？]/u, closing=/[」』）】〕〉》]/u;
 const lead=/^[ \t\u3000]*(?:[「『（【〔〈《][ \t\u3000]*)?[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
 const kana=/[\p{Script=Hiragana}\p{Script=Katakana}]/u;
 const math=/[=＝≤≥≠×÷±√∑∫]|[0-9０-９][ \t\u3000]*[+＋\-−*/／][ \t\u3000]*[0-9０-９]/u;
 for(const m of text.matchAll(/[1-9１-９][0-9０-９]{0,2}[.．)）]/gu)){
  const i=m.index,end=i+m[0].length;
  if(i>0&&/[0-9０-９]/u.test(text[i-1]))continue; // never match a suffix of a larger number
  let left=i;while(left>0&&horizontal.test(text[left-1]))left--;
  const lineStart=left===0||/[\r\n]/u.test(text[left-1]);
  if(!lineStart){let a=left;while(a>0&&closing.test(text[a-1]))a--;if(a===0||!terminal.test(text[a-1]))continue;}
  if(!lead.test(text.slice(end,end+24)))continue;
  matches.push({i,end,lineStart,n:Number(m[0].slice(0,-1).normalize('NFKC')),style:m[0].slice(-1).normalize('NFKC')});
 }
 const good=body=>kana.test(body)&&!math.test(body);
 const breaks=[];
 for(let i=0;i<matches.length;){
  let j=i+1;
  while(j<matches.length&&matches[j].style===matches[i].style&&matches[j].n===matches[j-1].n+1)j++;
  const first=matches[i],last=matches[j-1],tail=text.slice(last.end,matches[j]?.i??text.length);
  const clear=j-i>=3||(j-i===2&&first.n===1&&terminal.test(text.slice(first.end,last.i))&&terminal.test(tail));
  let valid=good(tail);for(let k=i;k<j-1&&valid;k++)valid=good(text.slice(matches[k].end,matches[k+1].i));
  if(clear&&valid)for(let k=i;k<j;k++)if(!matches[k].lineStart)breaks.push(matches[k].i);
  i=j;
 }
 if(!breaks.length)return text;
 const newline=text.includes('\r\n')?'\r\n':'\n';let at=0,out='';
 for(const i of breaks){out+=text.slice(at,i)+newline;at=i}
 return out+text.slice(at);
}
function formattedJapanese(text){
 const arranged=arrangedJapanese(text);
 // Cloud OCR already supplies its own whitespace; when arranging a list,
 // add line breaks only. Local OCR retains its previous space cleanup.
 return resultSource==='ai'&&arranged!==text?arranged:normalizedJapanese(arranged);
}
function displayRaw(){if(rawText===null)return;result.value=rawIsJapanese&&$('normalizeJP').checked?formattedJapanese(rawText):rawText;edited=false;priorText=!!result.value;count();result.dispatchEvent(new Event('kotoba:ocr-selection-reset'));}
function count(){ $('count').textContent=Array.from(result.value).length.toLocaleString('vi-VN')+' ký tự';$('copy').disabled=!result.value; }
function controls(){const running=!!active,ready=!!source&&!!selection;$('recognize').disabled=!ready||running;$('recognizeAi').disabled=!ready||running;$('visionPrevious').hidden=!previousSnapshot;$('visionPrevious').disabled=running;$('cancel').hidden=!running;$('imageClear').hidden=!source;$('lang').disabled=running;$('photoMode').disabled=running;$('layout').disabled=running||$('lang').value==='jpn_vert';$('normalizeJP').disabled=running;result.readOnly=running;for(const id of ['zoomOut','zoomFit','zoomIn','fullCrop','cropMode','panMode','applyCrop','cropX','cropY','cropW','cropH'])$(id).disabled=!ready||running;surface.classList.toggle('locked',running);$('progress').hidden=!running;}
function resetProgress(){const el=$('progress');el.removeAttribute('value');}
function killEngine(){if(engine)engine.terminate();engine=null;}
function end(){clearTimeout(timer);timer=null;active=null;controls();resetProgress();}
function cancel(reason='Đã hủy.'){if(!active)return;active.controller?.abort();if($('visionConsent').open)$('visionConsent').close();if($('visionEligibilityDialog').open)$('visionEligibilityDialog').close();killEngine();end();status(reason+(result.value?' Văn bản cũ vẫn được giữ.':''),'warn');}
function clearImage(){++loadGeneration;cancel();if(objectURL)URL.revokeObjectURL(objectURL);objectURL=null;source=null;selection=null;drag=null;img.removeAttribute('src');workspace.hidden=true;zone.hidden=false;file.value='';controls();status(result.value?'Đã xóa ảnh. Văn bản cũ vẫn được giữ.':'Chọn ảnh để bắt đầu.');}
function bounds(rect){const W=source.width,H=source.height;let x=Math.max(0,Math.min(W-1,Math.round(rect.x))),y=Math.max(0,Math.min(H-1,Math.round(rect.y)));let w=Math.max(1,Math.min(W-x,Math.round(rect.w))),h=Math.max(1,Math.min(H-y,Math.round(rect.h)));return {x,y,w,h};}
function setCrop(rect,announce=true){if(!source)return;selection=bounds(rect);renderCrop();if(announce&&priorText)status('Vùng chọn đã đổi. Nhận diện lại để cập nhật văn bản.');controls();}
function renderCrop(){if(!source||!selection)return;const r=selection,W=source.width,H=source.height;Object.assign(box.style,{left:(r.x/W*100)+'%',top:(r.y/H*100)+'%',width:(r.w/W*100)+'%',height:(r.h/H*100)+'%'});box.hidden=false;for(const [name,id] of [['x','cropX'],['y','cropY'],['w','cropW'],['h','cropH']])$(id).value=r[name];$('cropX').max=W-1;$('cropY').max=H-1;$('cropW').max=W-r.x;$('cropH').max=H-r.y;$('cropDims').textContent=(r.x===0&&r.y===0&&r.w===W&&r.h===H?'Toàn ảnh · ':'')+r.w+' × '+r.h;}
function fit(){if(!source)return;const fitWidth=Math.max(1,scroller.clientWidth);const fitHeight=Math.max(110,Math.min(window.innerHeight*(window.innerWidth<=830?.45:.64),560)-2);const base=Math.min(fitWidth,fitHeight*source.width/source.height);const width=Math.max(1,Math.round(base*zoom));surface.style.width=width+'px';surface.style.marginLeft=width<fitWidth?'auto':'0';surface.style.marginRight=width<fitWidth?'auto':'0';$('zoomFit').textContent=Math.round(zoom*100)+'%';}
function setZoom(z){if(!source||active)return;const cx=(scroller.scrollLeft+scroller.clientWidth/2)/Math.max(1,surface.offsetWidth),cy=(scroller.scrollTop+scroller.clientHeight/2)/Math.max(1,surface.offsetHeight);zoom=Math.max(1,Math.min(6,z));fit();scroller.scrollLeft=Math.max(0,cx*surface.offsetWidth-scroller.clientWidth/2);scroller.scrollTop=Math.max(0,cy*surface.offsetHeight-scroller.clientHeight/2);}
function setMode(next){mode=next;surface.classList.toggle('pan',mode==='pan');$('cropMode').setAttribute('aria-pressed',String(mode==='crop'));$('panMode').setAttribute('aria-pressed',String(mode==='pan'));$('cropHint').textContent=mode==='pan'?'Kéo hoặc cuộn để di chuyển ảnh.':'Kéo khung quanh câu cần nhận diện.';}
function point(e){const r=surface.getBoundingClientRect();return{x:Math.max(0,Math.min(source.width,(e.clientX-r.left)/Math.max(1,r.width)*source.width)),y:Math.max(0,Math.min(source.height,(e.clientY-r.top)/Math.max(1,r.height)*source.height))};}
function fromPoints(a,b){return{x:Math.floor(Math.min(a.x,b.x)),y:Math.floor(Math.min(a.y,b.y)),w:Math.max(1,Math.ceil(Math.max(a.x,b.x))-Math.floor(Math.min(a.x,b.x))),h:Math.max(1,Math.ceil(Math.max(a.y,b.y))-Math.floor(Math.min(a.y,b.y)))};}
surface.addEventListener('pointerdown',e=>{if(!source||active||!e.isPrimary||e.button!==0)return;e.preventDefault();surface.setPointerCapture(e.pointerId);drag={id:e.pointerId,start:point(e),clientX:e.clientX,clientY:e.clientY,left:scroller.scrollLeft,top:scroller.scrollTop,old:{...selection}};});
surface.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId||!source)return;if(mode==='pan'){scroller.scrollLeft=drag.left-(e.clientX-drag.clientX);scroller.scrollTop=drag.top-(e.clientY-drag.clientY);}else if(Math.abs(e.clientX-drag.clientX)>2||Math.abs(e.clientY-drag.clientY)>2){selection=bounds(fromPoints(drag.start,point(e)));renderCrop();}});
surface.addEventListener('pointerup',e=>{if(!drag||drag.id!==e.pointerId)return;const d=drag;drag=null;if(mode==='crop'){if(Math.abs(e.clientX-d.clientX)<3||Math.abs(e.clientY-d.clientY)<3)setCrop(d.old,false);else setCrop(fromPoints(d.start,point(e)));}try{surface.releasePointerCapture(e.pointerId)}catch{}});
surface.addEventListener('pointercancel',e=>{if(drag?.id===e.pointerId){const old=drag.old;drag=null;setCrop(old,false);}});
function acceptMagic(file,b){return (file.type==='image/png'&&b[0]===137&&b[1]===80&&b[2]===78&&b[3]===71)||(file.type==='image/jpeg'&&b[0]===255&&b[1]===216&&b[2]===255)||(file.type==='image/webp'&&String.fromCharCode(...b.slice(0,4))==='RIFF'&&String.fromCharCode(...b.slice(8,12))==='WEBP');}
async function loadImage(f){if(!f)return;const id=++loadGeneration; if(!allowed.has(f.type)||!f.size||f.size>LIMIT_BYTES){status('Chỉ nhận PNG, JPG, WebP tối đa 20 MB.','error');return;}let url=null;try{const signature=new Uint8Array(await f.slice(0,12).arrayBuffer());if(id!==loadGeneration)return;if(!acceptMagic(f,signature))throw new Error('Tệp không phải ảnh đúng định dạng.');url=URL.createObjectURL(f);const test=new Image();test.src=url;await test.decode();if(id!==loadGeneration){URL.revokeObjectURL(url);return;}if(!test.naturalWidth||!test.naturalHeight||test.naturalWidth*test.naturalHeight>MAX_PIXELS||test.naturalWidth>12000||test.naturalHeight>12000)throw new Error('Ảnh quá lớn (tối đa 30 triệu pixel, mỗi cạnh 12.000 px).');cancel('Đã hủy lượt nhận diện cũ.');if(objectURL)URL.revokeObjectURL(objectURL);objectURL=url;url=null;img.src=objectURL;await img.decode();if(id!==loadGeneration)return;source={width:img.naturalWidth,height:img.naturalHeight};if(!source.width||!source.height)throw new Error('Không đọc được ảnh.');zone.hidden=true;workspace.hidden=false;zoom=1;setMode('crop');$('imageInfo').textContent=(f.name||'Ảnh được dán')+' · '+source.width+' × '+source.height;fit();scroller.scrollTop=0;scroller.scrollLeft=0;setCrop({x:0,y:0,w:source.width,h:source.height},false);priorText=!!result.value;status(priorText?'Ảnh mới đã chọn. Văn bản cũ vẫn được giữ.':'Kéo chọn câu hoặc nhận diện toàn ảnh.');controls();}catch(e){if(url)URL.revokeObjectURL(url);if(id===loadGeneration)status(e?.message||'Không đọc được ảnh.','error');}finally{file.value='';}}
file.addEventListener('change',()=>loadImage(file.files?.[0]));$('pickBtn').onclick=$('replaceBtn').onclick=()=>file.click();$('imageClear').onclick=clearImage;
zone.addEventListener('keydown',e=>{if(e.target===zone&&(e.key==='Enter'||e.key===' ')){e.preventDefault();file.click();}});
function pasted(e){const f=Array.from(e.clipboardData?.items||[]).find(i=>i.kind==='file'&&allowed.has(i.type))?.getAsFile()||Array.from(e.clipboardData?.files||[]).find(f=>allowed.has(f.type));if(f){e.preventDefault();loadImage(f);}}
document.addEventListener('paste',pasted);$('pasteBtn').onclick=async()=>{try{if(!navigator.clipboard?.read)throw Error();const items=await navigator.clipboard.read();for(const item of items)for(const t of item.types){if(allowed.has(t)){const b=await item.getType(t);return loadImage(new File([b],'Ảnh được dán.'+(t==='image/jpeg'?'jpg':t.split('/')[1]),{type:t}));}}status('Clipboard chưa có ảnh. Sao chép ảnh rồi dán vào đây.','warn');}catch{status('Dán ảnh bằng Ctrl + V hoặc nút Chọn ảnh.','warn');zone.focus();}};
for(const target of [zone,workspace]){target.addEventListener('dragover',e=>{if(Array.from(e.dataTransfer?.types||[]).includes('Files')){e.preventDefault();zone.classList.add('dragging');}});target.addEventListener('dragleave',()=>zone.classList.remove('dragging'));target.addEventListener('drop',e=>{e.preventDefault();zone.classList.remove('dragging');const f=Array.from(e.dataTransfer?.files||[])[0];if(f)loadImage(f);else status('Thả một tệp ảnh từ thiết bị.','warn');});}
$('cropMode').onclick=()=>setMode('crop');$('panMode').onclick=()=>setMode('pan');$('zoomIn').onclick=()=>setZoom(zoom*1.5);$('zoomOut').onclick=()=>setZoom(zoom/1.5);$('zoomFit').onclick=()=>setZoom(1);$('fullCrop').onclick=()=>setCrop({x:0,y:0,w:source.width,h:source.height});$('applyCrop').onclick=()=>{const r={x:+$('cropX').value,y:+$('cropY').value,w:+$('cropW').value,h:+$('cropH').value};if(Object.values(r).some(v=>!Number.isFinite(v))||r.w<1||r.h<1){status('Tọa độ vùng cắt không hợp lệ.','warn');return;}setCrop(r);};
window.addEventListener('resize',fit);
function cropPNG(){return new Promise((resolve,reject)=>{const r=selection;if(!r||r.w<8||r.h<8)return reject(Error('Vùng chọn quá nhỏ. Kéo chọn đủ một câu.'));const scale=Math.min(1,MAX_SIDE/Math.max(r.w,r.h),Math.sqrt(CROP_PIXELS/(r.w*r.h)));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(r.w*scale));canvas.height=Math.max(1,Math.round(r.h*scale));const c=canvas.getContext('2d',{alpha:false});c.fillStyle='#fff';c.fillRect(0,0,canvas.width,canvas.height);c.drawImage(img,r.x,r.y,r.w,r.h,0,0,canvas.width,canvas.height);canvas.toBlob(async b=>{try{if(!b)throw new Error('Không tạo được vùng ảnh.');resolve({png:await b.arrayBuffer(),scaled:scale<1});}catch(e){reject(e)}finally{canvas.width=canvas.height=1;}},'image/png');});}
function engineMessage(e){const m=e.data;if(!active||m?.id!==active.id)return;if(m.type==='progress'){const phases={'loading tesseract core':'Đang tải bộ nhận diện','initializing tesseract':'Đang khởi tạo OCR','loading language traineddata':'Đang tải mô hình ngôn ngữ','initializing api':'Đang khởi tạo mô hình','preparing photo':'Đang làm rõ vùng ảnh','recognizing text':'Đang nhận diện vùng chọn'};const p=phases[m.phase]||'Đang xử lý';status(p+'…');if(Number.isFinite(m.value)&&m.value>=0&&m.value<=1)$('progress').value=m.value;else resetProgress();}else if(m.type==='result'){const scaled=active.scaled;end();const text=typeof m.text==='string'?m.text:'';if(!text.trim()){status('Không nhận diện được chữ trong vùng chọn.'+(result.value?' Văn bản cũ vẫn được giữ.':''),'warn');return;}previousSnapshot=null;resultSource='local';controls();rawText=text;const detectedLang=$('lang').value;rawIsJapanese=/jpn/.test(detectedLang);result.lang=detectedLang==='vie'?'vi':detectedLang==='eng'?'en':'ja';if(rawIsJapanese&&arrangedJapanese(text)!==text)$('normalizeJP').checked=true;$('normalizeWrap').hidden=!rawIsJapanese||formattedJapanese(text)===text;displayRaw();const score=Number.isFinite(m.confidence)?Math.round(m.confidence):null;let words=m.low?` · ${m.low} vùng dưới 80%`:'';status((score===null?'Đã nhận diện':'Tin cậy mô hình '+score+'%')+words+(scaled?' · ảnh cắt đã thu nhỏ':'')+(m.photoEnhanced?' · ảnh đã làm rõ':'')+(m.photoDisagreed?' · hai lượt đọc khác nhau':'')+'. Đối chiếu với ảnh.',score===null||score<85||m.low||m.photoDisagreed?'warn':'ok');}else if(m.type==='error'||m.type==='engine-warning'){killEngine();end();status('Không thể nhận diện. Kiểm tra kết nối khi tải mô hình hoặc thử vùng nhỏ hơn.'+(result.value?' Văn bản cũ vẫn được giữ.':''),'error');}}
$('recognize').onclick=async()=>{if(active||!source||!selection)return;if(edited&&result.value&&!confirm('Nhận diện lại sẽ thay văn bản đã chỉnh khi có kết quả mới. Tiếp tục?'))return;const id=++sequence;active={id,scaled:false};controls();resetProgress();status('Đang chuẩn bị vùng ảnh…');try{const {png,scaled}=await cropPNG();if(active?.id!==id)return;active.scaled=scaled;if(!engine){const owned=engine=new Worker('/ocr/engine.js');owned.onmessage=e=>{if(engine===owned)engineMessage(e);};owned.onerror=()=>{if(engine===owned&&active){killEngine();end();status('Bộ nhận diện không khởi động được. Thử lại.','error');}};owned.onmessageerror=()=>{if(engine===owned&&active){killEngine();end();status('Bộ nhận diện gặp lỗi dữ liệu. Thử lại.','error');}};}timer=setTimeout(()=>cancel('Đã dừng vì quá thời gian. Thử vùng cắt nhỏ hơn.'),180000);engine.postMessage({type:'recognize',id,lang:$('lang').value,psm:Number($('layout').value),photoMode:$('photoMode').value,png},[png]);}catch(err){if(active?.id===id){end();status(err?.message||'Không chuẩn bị được ảnh.','error');}}};

// Independent explicit cloud path. The original local crop/worker remain unchanged.
function cloudCrop(){
 return new Promise((resolve,reject)=>{
  const r=selection;if(!r||r.w<8||r.h<8)return reject(Error('vision-invalid-crop'));
  const scale=Math.min(1,2048/Math.max(r.w,r.h),Math.sqrt(4000000/(r.w*r.h)));
  const c=document.createElement('canvas');c.width=Math.max(1,Math.floor(r.w*scale));c.height=Math.max(1,Math.floor(r.h*scale));
  const w=c.width,h=c.height,ctx=c.getContext('2d',{alpha:false});ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.drawImage(img,r.x,r.y,r.w,r.h,0,0,w,h);
  c.toBlob(async b=>{try{if(!b||b.size>1800000)throw Error('vision-too-large');resolve({png:await b.arrayBuffer(),width:w,height:h,scaled:scale<1,whole:r.x===0&&r.y===0&&r.w===source.width&&r.h===source.height})}catch(e){reject(e)}finally{c.width=c.height=1}},'image/png');
 });
}
function captureSnapshot(){return {value:result.value,rawText,rawIsJapanese,edited,resultSource,lang:result.lang,normalized:$('normalizeJP').checked,hidden:$('normalizeWrap').hidden}}
function restoreSnapshot(s){result.value=s.value;rawText=s.rawText;rawIsJapanese=s.rawIsJapanese;edited=s.edited;resultSource=s.resultSource;result.lang=s.lang;$('normalizeJP').checked=s.normalized;$('normalizeWrap').hidden=s.hidden;priorText=!!result.value;count();controls();result.dispatchEvent(new Event('kotoba:ocr-selection-reset'));}
$('visionPrevious').onclick=()=>{if(active||!previousSnapshot)return;const old=previousSnapshot;previousSnapshot=captureSnapshot();restoreSnapshot(old);status(resultSource==='ai'?'Đang xem bản AI Gemini · đối chiếu ảnh.':'Đang xem bản trước · chưa thay đổi.','warn');};
function confirmEligibility(signal){
 const d=$('visionEligibilityDialog'),adult=$('visionEligibilityAdult'),minor=$('visionEligibilityMinor'),terms=$('visionEligibilityTerms'),yes=$('visionEligibilityYes'),no=$('visionEligibilityNo');
 return new Promise(resolve=>{
  if(signal.aborted||typeof d.showModal!=='function')return resolve(false);
  adult.checked=false;minor.checked=false;terms.checked=false;terms.disabled=true;yes.disabled=true;
  const refresh=()=>{terms.disabled=!adult.checked;if(!adult.checked)terms.checked=false;yes.disabled=!(adult.checked&&terms.checked);};
  let done=false;const finish=ok=>{if(done)return;done=true;signal.removeEventListener('abort',abort);d.removeEventListener('close',closed);adult.onchange=minor.onchange=terms.onchange=yes.onclick=no.onclick=null;if(d.open)d.close();resolve(ok===true);};
  const abort=()=>finish(false),closed=()=>finish(false);signal.addEventListener('abort',abort,{once:true});d.addEventListener('close',closed,{once:true});adult.onchange=minor.onchange=terms.onchange=refresh;no.onclick=()=>finish(false);yes.onclick=()=>finish(adult.checked&&terms.checked);d.showModal();no.focus();
 });
}
function confirmVision(crop,signal,disclosure){
 const d=$('visionConsent');return new Promise(resolve=>{
  if(signal.aborted||typeof d.showModal!=='function')return resolve(false);
  $('visionConsentSize').textContent=(crop.whole?'Toàn ảnh · ':'Vùng cắt · ')+crop.width+' × '+crop.height+' px · '+Math.ceil(crop.png.byteLength/1024)+' KB'+(crop.scaled?' · đã giảm kích thước':'');
  $('visionConsentReplace').hidden=!result.value;
  $('visionEligibility').hidden=!['ocr-vision-gemini-free-v2-adult-vn','ocr-vision-gemini-free-v3-adult-vn-declaration'].includes(disclosure);
  $('visionNonSensitive').checked=false;$('visionYes').disabled=true;$('visionNonSensitive').onchange=()=>{$('visionYes').disabled=!$('visionNonSensitive').checked};
  let done=false;const finish=yes=>{if(done)return;done=true;signal.removeEventListener('abort',abort);d.removeEventListener('close',closed);$('visionNo').onclick=$('visionYes').onclick=$('visionNonSensitive').onchange=null;if(d.open)d.close();resolve(yes)};
  const abort=()=>finish(false),closed=()=>finish(false);
  signal.addEventListener('abort',abort,{once:true});d.addEventListener('close',closed,{once:true});$('visionNo').onclick=()=>finish(false);$('visionYes').onclick=()=>finish($('visionNonSensitive').checked===true);d.showModal();$('visionNo').focus();
 });
}
$('recognizeAi').onclick=async()=>{
 if(active||!source||!selection)return;
 const id=++sequence,controller=new AbortController(),signal=controller.signal;
 const lang=$('lang').value,layout=Number($('layout').value);active={id,controller,cloud:true};controls();resetProgress();status('Đang kiểm tra quyền dùng AI…');
 let v=null,declarationContext=null;
 try{
  v=await import('/ocr/vision-client.js');const auth=await v.session(signal);if(active?.id!==id)return;
  const cacheReady=v.DECLARATION_CACHE_VERSION==='ocr-declaration-session-v3'&&typeof v.declarationContext==='function'&&typeof v.rememberConfirmedDeclaration==='function'&&typeof v.forgetDeclaration==='function';
  declarationContext=cacheReady?await v.declarationContext(auth,signal):null;if(active?.id!==id)return;if(auth.isCurrent?.()!==true)throw Error('vision-auth');
  if(!declarationCurrent||declarationCurrent.isCurrent?.()!==true||!declarationContext?.fingerprint||!declarationContext?.revision||declarationCurrent.fingerprint!==declarationContext.fingerprint||declarationCurrent.revision!==declarationContext.revision)declarationCurrent=null;
  let declared=declarationContext?.remembered===true||declarationCurrent!==null;
  let availability=await v.available(auth,signal,declared);if(active?.id!==id)return;if(auth.isCurrent?.()!==true)throw Error('vision-auth');
  if(availability.eligibilityRequired===true){
   declarationCurrent=null;if(cacheReady)v.forgetDeclaration(declarationContext);
   if(!await confirmEligibility(signal)||active?.id!==id){if(active?.id===id){end();status('Chưa xác nhận điều kiện AI. Bạn vẫn dùng được OCR cục bộ.','warn')}return}
   status('Đang xác nhận điều kiện AI…');availability=await v.available(auth,signal,true);if(active?.id!==id)return;if(auth.isCurrent?.()!==true)throw Error('vision-auth');
   if(availability.declared!==true)throw Error('vision-unavailable');
   if(cacheReady&&declarationContext?.fingerprint&&declarationContext?.revision){declarationCurrent={fingerprint:declarationContext.fingerprint,revision:declarationContext.revision,isCurrent:auth.isCurrent};v.rememberConfirmedDeclaration(auth,declarationContext,availability);}
   declared=true;
  }
  const crop=await cloudCrop();if(active?.id!==id)return;if(auth.isCurrent?.()!==true)throw Error('vision-auth');
  if(!await confirmVision(crop,signal,availability.disclosure)||active?.id!==id){if(active?.id===id){end();status('Đã hủy. Chưa gửi vùng ảnh; bản trước giữ nguyên.','warn')}return}
  status('Đang gửi vùng chọn đến Google Gemini…');timer=setTimeout(()=>cancel('Đã dừng chờ AI.'),40000);
  const m=await v.recognize(auth,crop.png,lang,layout,signal,availability.disclosure,availability.declared===true);if(active?.id!==id)return;if(auth.isCurrent?.()!==true)throw Error('vision-auth');
  end();
  if(!m.text.trim()){status('AI không đọc được chữ. Văn bản cũ vẫn được giữ.','warn');return;}
  previousSnapshot=result.value?captureSnapshot():null;resultSource='ai';rawText=m.text;rawIsJapanese=/jpn/.test(lang);result.lang=lang==='vie'?'vi':lang==='eng'?'en':'ja';
  $('normalizeJP').checked=rawIsJapanese&&arrangedJapanese(rawText)!==rawText;$('normalizeWrap').hidden=!rawIsJapanese||formattedJapanese(rawText)===rawText;displayRaw();controls();
  status('AI Gemini · '+(m.uncertain||m.text.includes('〔?〕')?'〔?〕 là chữ chưa đọc rõ. ':'')+'Đối chiếu với ảnh.','warn');
 }catch(e){
  if(active?.id!==id)return;end();
  if(['vision-auth','groq-auth','vision-denied','vision-unavailable','vision-eligibility-required'].includes(e?.message)){declarationCurrent=null;v?.forgetDeclaration?.(declarationContext);}
  const msg={'vision-auth':'Cần đăng nhập Kotoba để dùng AI.','groq-auth':'Cần đăng nhập Kotoba để dùng AI.','vision-eligibility-required':'Cần xác nhận điều kiện 18+ và điều khoản AI. OCR cục bộ vẫn dùng được.','vision-denied':'Tài khoản chưa đủ điều kiện AI 18+ tại Việt Nam. Bạn vẫn dùng được OCR cục bộ.','vision-too-large':'Vùng cắt vượt giới hạn AI. Chọn vùng nhỏ hơn.','vision-rate-limit':'Đã đạt giới hạn AI. Chờ hoặc dùng OCR cục bộ.','vision-duplicate':'Yêu cầu này đã được ghi nhận. Không tự gửi lại.','vision-invalid-crop':'Vùng cắt chưa hợp lệ.','vision-unavailable':'AI trực tuyến chưa sẵn sàng. Bạn vẫn dùng được OCR cục bộ.'};
  const kind=e?.message,after=e?.phase==='recognize';
  const transport=kind==='vision-transport'?(after?'Chưa nhận được kết quả Gemini. Không tự gửi lại.':'Không kết nối được Gemini. Chưa gửi ảnh.'):kind==='vision-response-unreadable'?(after?'Không đọc được kết quả Gemini. Không tự gửi lại.':'Phản hồi kiểm tra Gemini không hợp lệ. Chưa gửi ảnh.'):kind==='vision-failed'?'Gemini không trả kết quả hợp lệ.':null;
  status((transport||msg[kind]||'Không nhận được kết quả AI.')+(result.value?' Bản cũ được giữ.':''),'warn');
 }
};

$('lang').onchange=()=>{if($('lang').value==='jpn_vert')$('layout').value='5';else if($('layout').value==='5')$('layout').value='6';controls();};$('normalizeJP').onchange=()=>{if(rawText===null)return;if(edited&&!confirm('Khôi phục văn bản OCR sẽ thay phần đã chỉnh. Tiếp tục?')){$('normalizeJP').checked=!$('normalizeJP').checked;return;}displayRaw();};$('cancel').onclick=()=>cancel();result.addEventListener('input',()=>{edited=true;priorText=!!result.value;count();});$('copy').onclick=async()=>{if(!result.value)return;try{await navigator.clipboard.writeText(result.value);status('Đã sao chép văn bản.','ok');}catch{result.focus();result.select();result.dispatchEvent(new Event('kotoba:ocr-selection-reset'));try{if(document.execCommand('copy')){status('Đã sao chép văn bản.','ok');return;}}catch{}status('Văn bản đã được chọn. Nhấn Ctrl + C để sao chép.','warn');}};
window.addEventListener('pagehide',e=>{if(active)cancel('Đã dừng khi rời trang.');else killEngine();if(!e.persisted&&objectURL){URL.revokeObjectURL(objectURL);objectURL=null;}});window.addEventListener('pageshow',e=>{if(e.persisted){fit();controls();count();}});$('pickBtn').disabled=false;$('pasteBtn').disabled=false;status('Chọn ảnh để bắt đầu.');controls();count();
})();
