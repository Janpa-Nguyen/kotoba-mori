/* One click-driven channel for verified local recordings and local Japanese TTS. */
(() => {
  "use strict";
  const base = new URL("./", document.currentScript.src);
  const srcPattern = /^(?:voice-(?:hibana|nemo|nemo-f3)|word-audio-[0-9a-f]{4,6}|n4-audio-[0-9a-f]{4,6}-(?:word|sentence))-[0-9a-f]{12}\.mp3$/;
  let active = null;
  const voiceOptions = Object.freeze({
    hibana: {name:"Hibana · nữ",credit:"VOICEVOX:四国めたん",license:"Điều khoản VOICEVOX và nhân vật"},
    nemo: {name:"Nemo nam 2",credit:"VOICEVOX Nemo",license:"Điều khoản VOICEVOX Nemo"},
    "nemo-f3": {name:"Nemo nữ 3",credit:"VOICEVOX Nemo",license:"Điều khoản VOICEVOX Nemo"},
    original: {name:"Ưu tiên bản thu người thật"}
  });
  const prefKey="kotoba-mori-reading-voice"; let preference="hibana";
  try{const saved=localStorage.getItem(prefKey); if(Object.hasOwn(voiceOptions,saved))preference=saved;}catch{}
  const wordKey=(t,r)=>"W:"+t+"|"+(r||t), sentenceKey=t=>"S:"+t;
  let humanIndex=null;
  function findHuman(key){
    if(!humanIndex){
      const index=new Map();
      for(const [hex,row] of Object.entries(window.KM_N4_AUDIO||{})){
        for(const kind of ["word","sentence"]){const c=row[kind];if(c?.type!=="human")continue;
          const k=kind==="word"?wordKey(c.text,c.reading):sentenceKey(c.text);
          index.set(k,{item:c,label:"Bản thu người thật",anchor:"n4-"+hex+"-"+kind});}
      }
      for(const c of Object.values(window.KM_WORD_AUDIO||{})){
        if(c?.type==="human" && /^[a-f0-9]{64}$/.test(c.sha256))
          index.set(wordKey(c.text,c.reading),{item:c,label:"Bản thu người thật",anchor:"n5-"+c.sha256.slice(0,12)});
      }
      humanIndex=index;
    }
    return humanIndex.get(key);
  }
  function resolveVoice(key,old,preferHuman=false){
    const id=preferHuman?"original":preference;
    if(id==="original" && old?.type==="human")return {item:old,label:"Bản thu người thật",anchor:null};
    if(id==="original"){const alt=findHuman(key);if(alt)return alt;}
    const use=id==="original"?"hibana":id;
    const group=window.KM_VOICE_PACK?.[use];
    const rec=group&&typeof key==="string"&&Object.hasOwn(group,key)?group[key]:null;
    const label=voiceOptions[use].name;
    if(rec && typeof rec.sha256==="string" && /^[a-f0-9]{64}$/.test(rec.sha256) && rec.src==="voice-"+use+"-"+rec.sha256.slice(0,12)+".mp3"){
      const prefix=id==="original"?"Chưa có bản thu người thật · ":"";
      return {item:{...rec,type:"neural",credit:label+" · "+voiceOptions[use].credit,license:voiceOptions[use].license},label:prefix+label+" · giọng tổng hợp",anchor:"voice-"+use,prefix};
    }
    return {item:old||null,label:old?.type==="human"?"Bản thu người thật":old?"Giọng tổng hợp gốc":"Giọng máy trên thiết bị",anchor:null};
  }
  function settingsHTML(){
    const options=Object.entries(voiceOptions).map(([value,opt])=>'<option value="'+value+'"'+(value===preference?' selected':'')+'>'+opt.name+'</option>').join("");
    return '<section class="panel km-reading-voice"><h3><label for="km-reading-voice">Giọng đọc tiếng Nhật</label></h3><select id="km-reading-voice" aria-describedby="km-voice-help">'+options+'</select><p class="help" id="km-voice-help">Hibana và hai giọng Nemo là giọng tổng hợp. Nếu ưu tiên người thật, mục chưa có bản thu sẽ dùng Hibana. Lựa chọn chỉ lưu trên thiết bị này.</p><p><a href="n4-audio-credits.html#voices" target="_blank" rel="noopener">Nguồn và giấy phép giọng đọc</a></p><p id="km-reading-voice-status" role="status" aria-live="polite"></p></section>';
  }
  document.addEventListener("change",e=>{
    if(e.target?.id!=="km-reading-voice"||!Object.hasOwn(voiceOptions,e.target.value))return;
    stop();preference=e.target.value;let stored=true;try{localStorage.setItem(prefKey,preference);}catch{stored=false;}
    textAt(document.getElementById("km-reading-voice-status"),"Đã chọn "+voiceOptions[preference].name+(stored?".":". Trình duyệt không cho lưu; lựa chọn chỉ dùng trong phiên này."));
  });
  window.addEventListener("storage",e=>{if(e.key===prefKey){stop();preference=Object.hasOwn(voiceOptions,e.newValue)?e.newValue:"hibana";const picker=document.getElementById("km-reading-voice");if(picker)picker.value=preference;}});

  const textAt = (el, text) => { if (el) el.textContent = text; };
  const bounded = (x, max) => typeof x === "string" && x.trim() && x.length <= max;
  function clipFor(item) {
    if (!item || !["human","neural"].includes(item.type) ||
        !bounded(item.credit, 250) || !bounded(item.license, 80) ||
        typeof item.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(item.sha256)) return null;
    const name = typeof item.src === "string" ? item.src.replace(/^\.\//, "") : "";
    if (!srcPattern.test(name) || !name.endsWith("-"+item.sha256.slice(0,12)+".mp3")) return null;
    const url = new URL(name, base);
    if (url.origin !== location.origin || url.pathname !== base.pathname + name) return null;
    return {url: url.href,
      label: (item.type === "human" ? "Bản thu tiếng Nhật" : "Giọng tổng hợp tiếng Nhật") +
        " · " + item.credit + " · " + item.license};
  }
  function state(job, visible) {
    if (job.button) job.button.setAttribute("aria-pressed", String(visible));
    if (job.stopButton) job.stopButton.hidden = !visible;
  }
  function releaseAudio(job) {
    if (!job.audio) return;
    const audio = job.audio;
    job.audio = null;
    audio.onplaying = audio.onended = audio.onerror = null;
    try { audio.pause(); audio.removeAttribute("src"); audio.load(); } catch {}
  }
  function finish(job, message, heard=false) {
    if (active !== job) return;
    active = null; clearTimeout(job.timer); releaseAudio(job); state(job, false);
    if (message !== undefined) textAt(job.status, message);
    if(heard && typeof job.onHeard==="function")job.onHeard();
  }
  function stop({announce = false} = {}) {
    const job = active;
    if (job) finish(job, announce ? "Đã dừng âm thanh." : "");
    try { window.speechSynthesis?.cancel(); } catch {}
    return Boolean(job);
  }
  function localJapaneseVoice() {
    try {
      const voices = Array.from(window.speechSynthesis?.getVoices() || []);
      const eligible = voices.filter(v => v.localService === true && /^ja(?:[-_]|$)/i.test(v.lang));
      return eligible.find(v => /natural|neural/i.test(v.name)) ||
        eligible.find(v => /^ja[-_]JP$/i.test(v.lang)) || eligible[0];
    } catch { return undefined; }
  }
  function speak(job, fromClip = false) {
    if (active !== job) return;
    const voice = localJapaneseVoice();
    if (!job.text || !voice || typeof SpeechSynthesisUtterance !== "function") {
      finish(job, (fromClip ? "Không phát được tệp. " : "") +
        "Chưa có giọng tiếng Nhật cục bộ. Hãy cài giọng Nhật trên thiết bị.");
      return;
    }
    const caption = (fromClip ? "Tệp không phát được. " : "") +
      "Giọng tổng hợp tiếng Nhật trên thiết bị" + (voice.name ? " · "+voice.name : "") + ".";
    try {
      const statement = new SpeechSynthesisUtterance(job.text);
      statement.lang = "ja-JP";
      statement.voice = voice;
      statement.rate = job.rate;
      statement.onend = () => finish(job, caption,true);
      statement.onerror = e => finish(job, ["interrupted","canceled"].includes(e.error) ?
        "Đã dừng âm thanh." : "Thiết bị không phát được giọng tiếng Nhật cục bộ.");
      textAt(job.status, caption);
      window.speechSynthesis.speak(statement);
    } catch { finish(job, "Thiết bị không phát được giọng tiếng Nhật cục bộ."); }
  }
  function play({text, record, key, preferHuman=false, button, status, stopButton, onHeard, rate = 1} = {}) {
    if (active && button && active.button === button) {
      stop({announce:true}); return false;
    }
    stop();
    const job = {text:typeof text === "string" ? text.trim() : "", button, status, stopButton, onHeard,
      rate:Number.isFinite(rate) ? Math.min(1.2, Math.max(.5, rate)) : 1, audio:null};
    active = job;
    state(job, true);
    const resolved=resolveVoice(key || (record?.reading?wordKey(record.text,record.reading):sentenceKey(record?.text||text)),record,preferHuman);
    const clip=clipFor(resolved.item);
    if(clip && resolved.prefix)clip.label=resolved.prefix+clip.label;
    if (!clip) { speak(job); return active === job; }
    try {
      const audio = new Audio();
      job.audio = audio;
      audio.preload = "none";
      const fallback = () => {
        if (active !== job || job.audio !== audio) return;
        clearTimeout(job.timer); releaseAudio(job); speak(job, true);
      };
      audio.onplaying = () => {
        if (active !== job || job.audio !== audio) return;
        clearTimeout(job.timer); textAt(job.status, clip.label);
      };
      audio.onended = () => { if (active === job && job.audio === audio) finish(job, clip.label,true); };
      audio.onerror = fallback;
      textAt(job.status, "Đang mở âm thanh…");
      job.timer = setTimeout(fallback, 12000);
      audio.src = clip.url;
      Promise.resolve(audio.play()).catch(fallback);
    } catch { clearTimeout(job.timer); releaseAudio(job); speak(job, true); }
    return active === job;
  }
  document.addEventListener("click", event => {
    const button = event.target.closest?.("[data-km-audio-stop]");
    if (!button || active?.stopButton !== button) return;
    event.preventDefault();
    const source = active.button;
    stop({announce:true});
    if (source?.isConnected) source.focus();
  });
  document.addEventListener("close", event => {
    if (active?.button && event.target.contains?.(active.button)) stop();
  }, true);
  document.addEventListener("visibilitychange", () => { if (document.hidden && active) stop(); });
  window.addEventListener("hashchange", () => { if (active) stop(); });
  window.addEventListener("pagehide", () => { if (active) stop(); });
  new MutationObserver(() => {
    if (active && (active.button?.isConnected === false || active.status?.isConnected === false)) stop();
  }).observe(document.documentElement,{subtree:true,childList:true});
  window.KM_AUDIO = Object.freeze({play,stop,resolveVoice,settingsHTML,wordKey,sentenceKey,getPreference:()=>preference});
})();
