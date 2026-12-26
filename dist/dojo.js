/* Kotoba Mori / Bàn học. UI state only; study history belongs to the original planner. */
"use strict";
const dojoEsc = s => String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dojoIcons = {
  cards:'M4 5h6c1 0 2 1 2 2 0-1 1-2 2-2h6v14h-6c-1 0-2 1-2 2 0-1-1-2-2-2H4Z M12 7v14',
  kanji:'M3 6h14 M10 3v3 M6 6c.5 5 4 9 10 12 M15 6c-.5 5-4 9-11 13 M15 21l4-11 4 11 M17 17h4',
  sound:'M2 10v4 M6 7v10 M10 3v18 M14 5v14 M18 8v8 M22 10v4',
  dialogue:'M4 4h16v12h-7l-6 5v-5H4Z M7 8h10 M7 12h6',
  arrow:'M4 12h15 M13 6l6 6-6 6'
};
function dojoSvg(icon){return '<svg class="do-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="'+dojoIcons[icon]+'"/></svg>';}
function dojoMap(){return '<svg class="do-map" viewBox="0 0 400 220" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs><pattern id="do-grid" width="28" height="28" patternUnits="userSpaceOnUse"><path d="M28 0H0v28" fill="none" stroke="#9dbd99" opacity=".16"/></pattern></defs><rect width="400" height="220" fill="url(#do-grid)"/><circle cx="294" cy="74" r="36" fill="#e1bd78"/><path d="M0 174 48 151 99 156 198 89 244 119 291 111 365 67 400 75V220H0Z" fill="#386355"/><path d="M0 190 64 171 119 181 221 124 272 142 350 113 400 122V220H0Z" fill="#274e43"/><path d="M0 210 81 191 151 200 229 169 283 173 351 148 400 150V220H0Z" fill="#153b34"/><g fill="none" stroke="#a9c4a2" opacity=".6"><path d="M36 205l61-17 49 3 75-33 63 4 75-26 41 5"/><path d="M145 184l71-34 65 3 72-25 47 7"/><path d="M174 141l29-20 45 18 30-3"/><path d="m172 129 28-17 41 17"/><path d="M311 106l56-30 33 8"/></g></svg>'}
function dojoHome({active,plan,scope}){
 const host=view.querySelector('.km-atlas'); if(!host)return;
 const legend=host.querySelector('.km-plan'),method=host.querySelector('.km-method');if(!legend||!method)return;
 const wk=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-6+i);const key=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');return {count:Number(data.history[key])||0,day:['CN','T2','T3','T4','T5','T6','T7'][d.getDay()],key};});
 const max=Math.max(1,...wk.map(d=>d.count));
 const cards=[['kanji','#kanji-n4','漢','Kanji N4'],['cards','#cards','語','Từ vựng'],['sound','#shadowing','声','Luyện nhại'],['sound','/transcribe/','聴','Chép lời từ tệp'],['dialogue','#context','話','Hội thoại'],['scan','/ocr/','読','Quét câu hỏi']];
 host.className="do-home";host.innerHTML=`<div class="do-topgrid">
 <section class="do-hero">${dojoMap()}<div class="do-herotext"><h2>${active?'Tiếp tục buổi học':'Buổi học hôm nay'}</h2>${!active&&!plan.ids.length?'<p>Chưa có thẻ trong kế hoạch. Chọn kỹ năng bên dưới.</p>':''}<button class="do-start" ${active?'data-km-resume':'data-km-start'} ${!active&&!plan.ids.length?'disabled':''}>${active?'Học tiếp':'Vào buổi học'} ${dojoSvg('arrow')}</button></div></section>
 <section class="do-agenda" aria-label="Nội dung dự kiến"><h3>Trong buổi học</h3><dl><div><dt>Ôn thẻ cũ</dt><dd>${plan.selectedOld.length}</dd></div><div><dt>Làm quen từ mới</dt><dd>${plan.selectedNew.length}</dd></div></dl><button type="button" class="do-text" data-do-config>Chỉnh phạm vi · ${scope} bộ thẻ →</button></section></div>
 <section class="do-modules"><header><h3>Chọn kỹ năng</h3></header><div class="do-tiles">${cards.map(([icon,href,glyph,title],i)=>`<a href="${href}" class="do-tile do-tone-${i}"><span class="do-glyph" lang="ja" aria-hidden="true">${glyph}</span><strong>${title}</strong><span class="do-edge">${dojoSvg('arrow')}</span></a>`).join('')}</div></section>
 <section class="do-week"><div><div class="do-label">NHỊP HỌC · 7 NGÀY</div><h3>${wk.reduce((a,d)=>a+d.count,0)} lượt ôn</h3><a class="do-text" href="#progress">Xem tiến độ trên máy này →</a></div><ol>${wk.map((d,i)=>`<li class="${i===6?'do-current':''}" aria-label="${d.key}: ${d.count} lượt"><b>${d.count}</b><span style="--height:${Math.round(d.count/max*36)}px"></span><small>${d.day}</small></li>`).join('')}</ol></section>`;
 const details=document.createElement('details');details.className='do-config';
 const summary=document.createElement('summary');summary.textContent='Tùy chỉnh buổi học';details.append(summary,legend);host.append(details,method);
 host.querySelector('[data-do-config]').onclick=()=>{details.open=true;summary.focus();summary.scrollIntoView({block:'center'});};
 if(window.dojoConfigOpen)details.open=true;
 details.ontoggle=()=>{if(details.isConnected)window.dojoConfigOpen=details.open;};
}
let dojoPick=-1, dojoFilter='all',dojoEyes=false;
function dojoShadow(focus=''){
 const all=studioN4Lessons.map((entry,i)=>({entry,i,clip:studioN4Clip(entry,'sentence')}));
 if(!all.some(x=>x.clip?.type==='human'))dojoFilter='all';
 const group=all.filter(x=>dojoFilter==='all'||x.clip?.type==='human').sort((a,b)=>Number(b.clip?.type==='human')-Number(a.clip?.type==='human')||a.i-b.i);
 if(!group.length){view.innerHTML='<p>Chưa có câu luyện nghe.</p>';return;}
 const ix=Math.max(0,group.findIndex(x=>x.i===dojoPick)),{entry:e,i,clip}=group[ix];dojoPick=i;
 const hide=dojoEyes, esc=dojoEsc;const resolved=window.KM_AUDIO.resolveVoice(window.KM_AUDIO.sentenceKey(e[7]),clip,dojoFilter==='human');const src=resolved.label,anchor=resolved.anchor||(clip?'n4-'+e[0].codePointAt(0).toString(16)+'-sentence':'');
 view.innerHTML=`<div class="do-shadow"><div class="do-shead"><p>Nghe, nhắc lại rồi đối chiếu lời. Không thu âm hay chấm điểm.</p></div><div class="do-split"><aside class="do-pick"><h3>Chọn câu luyện</h3><label for="do-voice">Nguồn âm thanh</label><select id="do-voice"><option value="all" ${dojoFilter==='all'?'selected':''}>Tất cả · theo Cài đặt</option><option value="human" ${all.some(x=>x.clip?.type==='human')?'':'disabled'} ${dojoFilter==='human'?'selected':''}>Chỉ bản thu người thật</option></select><label for="do-sentence">Câu theo từ khóa</label><select id="do-sentence">${group.map(x=>`<option value="${x.i}" ${x.i===i?'selected':''}>${esc(x.entry[0])} · ${esc(x.entry[1])}</option>`).join('')}</select></aside>
 <section class="do-player"><div class="do-playerhead"><span class="do-badge">${esc(src)}</span><span>Câu ${ix+1} / ${group.length}</span></div><div class="do-script">${hide?'<p class="do-hidden">Lời câu đang ẩn</p>':'<p lang="ja">'+esc(e[7])+'</p>'}<button class="do-text" id="do-eyes" aria-pressed="${hide}">${hide?'Hiện lời tiếng Nhật':'Ẩn lời để luyện nghe'}</button></div><div class="do-controls"><button class="do-start" id="do-play" aria-pressed="false">${dojoSvg('sound')} Nghe câu mẫu</button><button class="quiet" data-km-audio-stop id="do-stop" hidden>Dừng phát</button><details class="do-meaning"><summary>Nghĩa tiếng Việt</summary><p>${esc(e[8])}</p></details></div><p class="help" id="do-status" role="status"></p><footer><button class="quiet" id="do-prev" ${ix===0?'disabled':''}>← Trước</button>${anchor?`<a class="do-source" href="n4-audio-credits.html#${esc(anchor)}" target="_blank" rel="noopener">Nguồn bản thu</a>`:''}<button class="secondary" id="do-next" ${ix+1===group.length?'disabled':''}>Câu tiếp →</button></footer></section></div></div>`;
 const update=(f)=>{window.KM_AUDIO.stop();dojoShadow(f);};
 byId('do-voice').onchange=e=>{dojoFilter=e.target.value;update('do-voice');};
 byId('do-sentence').onchange=e=>{dojoPick=Number(e.target.value);update('do-sentence');};
 byId('do-next').onclick=()=>{if(ix+1<group.length){dojoPick=group[ix+1].i;update(ix+2===group.length?'do-prev':'do-next');}};
 byId('do-prev').onclick=()=>{if(ix>0){dojoPick=group[ix-1].i;update(ix===1?'do-next':'do-prev');}};
 byId('do-eyes').onclick=()=>{dojoEyes=!dojoEyes;update('do-eyes');};
 byId('do-play').onclick=()=>window.KM_AUDIO.play({text:e[7],record:clip,key:window.KM_AUDIO.sentenceKey(e[7]),preferHuman:dojoFilter==='human',button:byId('do-play'),stopButton:byId('do-stop'),status:byId('do-status')});
 if(focus)byId(focus)?.focus();
}
