import {listRecords,getRecord,deleteRecord} from './history-store.js';
const $=id=>document.getElementById(id);
const names={nano:'Cohere Nano',base:'Whisper Base',small:'Whisper Small','base-word':'Whisper Base · theo từ','groq-large':'Groq Cloud · Large v3 (thử nghiệm)','groq-turbo':'Groq Cloud · Turbo (thử nghiệm)'},languages={auto:'Tự nhận diện',japanese:'Tiếng Nhật',english:'Tiếng Anh',vietnamese:'Tiếng Việt'};
const time=t=>new Intl.DateTimeFormat('vi-VN',{dateStyle:'short',timeStyle:'short'}).format(new Date(t));
function row(rec,onOpen,onDelete){
 const li=document.createElement('li'),open=document.createElement('button'),label=document.createElement('strong'),meta=document.createElement('span'),remove=document.createElement('button');
 li.className='history-item';open.className='history-open';open.type='button';label.textContent=rec.name;meta.textContent=time(rec.createdAt)+' · '+languages[rec.language]+' · '+names[rec.model];
 if(rec.state==='draft'){const mark=document.createElement('b');mark.className='history-draft-mark';mark.textContent=' · Chưa hoàn tất';meta.append(mark)}
 open.append(label,meta);open.onclick=()=>onOpen(rec.id);remove.type='button';remove.className='history-remove';remove.textContent='Xóa';remove.setAttribute('aria-label','Xóa bản chép '+rec.name);remove.onclick=()=>onDelete(rec);
 li.append(open,remove);return li;
}
export function bindHistory({onOpen,onDelete,flush,isBusy}){
 const toggle=$('historyToggle'),dialog=$('historyDialog'),list=$('historyList'),empty=$('historyEmpty'),error=$('historyError');
 // Safe with an old cached document.
 if(!toggle||!dialog||!list||!empty||!error)return {setBusy(){}};
 let acting=false;
 const fail=()=>{error.textContent='Không mở hoặc lưu được lịch sử trên trình duyệt này.';error.hidden=false};
 const controls=b=>{acting=b;for(const x of list.querySelectorAll('button'))x.disabled=b};
 async function refresh(){error.hidden=true;empty.hidden=true;list.replaceChildren();try{const records=await listRecords();for(const rec of records)list.append(row(rec,open,remove));empty.hidden=records.length>0;controls(acting)}catch{fail()}}
 async function open(id){if(acting||isBusy())return;controls(true);try{await flush();const rec=await getRecord(id);if(!rec){await refresh();return}if(await onOpen(rec)){dialog.close();requestAnimationFrame(()=>$('resultTitle')?.focus({preventScroll:true}))}}catch{fail()}finally{controls(false)}}
 async function remove(rec){if(acting||isBusy()||!confirm('Xóa bản chép “'+rec.name+'” khỏi lịch sử trên thiết bị này?'))return;controls(true);try{await flush();await deleteRecord(rec.id);onDelete(rec.id);await refresh()}catch{fail()}finally{controls(false)}}
 toggle.hidden=false;toggle.onclick=async()=>{if(isBusy())return;dialog.showModal();await refresh()};
 $('historyClose').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{if(!toggle.disabled)toggle.focus({preventScroll:true})});
 return {setBusy(b){toggle.disabled=b;if(b&&dialog.open)dialog.close()}};
}
