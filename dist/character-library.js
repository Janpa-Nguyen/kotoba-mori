/* Read-only character reference. It never inserts the dictionary into study cards or user storage. */
const kmCharacterLibrary=(()=>{
"use strict";
const DATA_DIR="/assets/character-library/v1/",STROKE_DIR="/assets/kanjivg/v1/";
const DATA_MANIFEST_PIN="a0eefc7445c4d5e75a832bfed927a1cf335d8516ef96dc5ce3f02fe691e91200",STROKE_MANIFEST_PIN="707e6c60cca8986bbcf4c5cd939ad9fd6f8165f0ef3b63b2950aecf3740e258f";
const PART_DIR="/assets/kanjivg/components-r20260714/",PART_MANIFEST_PIN="d5729c93c2b6431eda7c93ec1e4542ee86b0c665140f06c9926ea742002cb240";
const FONT_CSS="/assets/character-library/fonts/v1/library-glyphs.css";
const VIETNAMESE_PIN="bbe38407dac6fc9aebc1005c55af48de7b6ba3c63ab4fe01419212f156ba5a11",VIETNAMESE_BYTES=488669;
const MEANING_PIN="b2a87cb34db58a2290e854dd7aeb2748845f52c00fa6490023e32a24bddeef88",MEANING_BYTES=71951;
const PAGE=60,nf=new Intl.NumberFormat("vi-VN"),fmt=n=>nf.format(n);
const cp=g=>g.codePointAt(0),hex=n=>n.toString(16).toUpperCase().padStart(4,"0"),cpLabel=g=>[...g].map(c=>"U+"+hex(cp(c))).join(" ");
const html=(tag,klass,text)=>{const e=document.createElement(tag);if(klass)e.className=klass;if(text!==undefined)e.textContent=String(text);return e};
const button=(label,klass="quiet")=>{const e=html("button",klass,label);e.type="button";return e};
const link=(label,url,klass="")=>{const a=html("a",klass,label);a.href=url;if(url.startsWith("https://")||url.startsWith("/assets/")){a.target="_blank";a.rel="noopener noreferrer"}return a};
const jp=e=>{e.lang="ja";e.classList.add("km-char-jp");return e};
const isKana=s=>/^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u.test(s);
const literalOK=g=>typeof g==="string"&&[...g].length===1&&cp(g)!==0&&!/^[\uD800-\uDFFF]$/u.test(g);
const listOK=a=>Array.isArray(a)&&a.length<=250&&a.every(x=>typeof x==="string"&&x.length<=2048);
const positive=n=>n===null||Number.isSafeInteger(n)&&n>0;
const groupGrade=g=>g>=1&&g<=6||g===8?"joyo":g===9||g===10?"name":"other";
const groupLabels={joyo:"Jōyō",name:"Chữ dùng trong tên",other:"JIS khác",basic:"Cơ bản",voiced:"Âm đục / chữ nhỏ",combo:"Âm ghép",old:"Hiếm / lịch sử",half:"Nửa chiều rộng",sign:"Dấu / ký hiệu"};
const gradeName=g=>g>=1&&g<=6?"Jōyō · lớp "+g:g===8?"Jōyō · sau tiểu học":g===9?"Jinmeiyō · dùng trong tên":g===10?"Jinmeiyō · biến thể dùng trong tên":"Kanji JIS khác";
// Preserve Vietnamese tone marks. Fold only for explicit unaccented input, never for raw glyph identity.
const normalizeExact=s=>String(s??"").normalize("NFKC").toLocaleLowerCase("vi").replace(/[\u30a1-\u30f6\u30fd-\u30fe]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60)).normalize("NFC").trim();
const normalizeSearch=s=>normalizeExact(s).normalize("NFD").replace(/(\p{Script=Latin})\p{M}+/gu,"$1").replace(/đ/g,"d").normalize("NFC");
const localVoice=()=>{try{return Array.from(window.speechSynthesis?.getVoices()||[]).some(v=>v.localService===true&&/^ja(?:[-_]|$)/i.test(v.lang))}catch{return false}};
const compact=s=>String(s||"").replace(/[.\-]/g,"");
let catalogPromise=null,strokePromise=null,strokeManifest=null,partPromise=null,activeMount=0,strokeOwner=null,fontsLoaded=false;
const partCache=new Map();
const shardCache=new Map(),state={script:"kanji",group:"all",q:"",page:0};
function safeURL(dir,name){if(!/^[a-zA-Z0-9._-]+$/.test(name)||name.includes(".."))throw Error("file");const u=new URL(dir+name,location.origin);if(u.origin!==location.origin||!u.pathname.startsWith(dir))throw Error("origin");return u.href}
async function verifiedJSON(dir,name,pin,bytes,max,cache="default"){
 if(!/^[a-f0-9]{64}$/.test(pin)||!Number.isSafeInteger(max)||max<=0)throw Error("pin");
 const res=await fetch(safeURL(dir,name),{credentials:"omit",redirect:"error",cache});
 if(!res.ok)throw Error("download");
 const buf=await res.arrayBuffer();if(buf.byteLength<=0||buf.byteLength>max||bytes!==null&&buf.byteLength!==bytes)throw Error("size");
 if(!crypto.subtle)throw Error("hash");const d=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",buf)),v=>v.toString(16).padStart(2,"0")).join("");if(d!==pin)throw Error("digest");
 return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(buf));
}
const kanaBasicH=[["あ","a"],["い","i"],["う","u"],["え","e"],["お","o"],["か","ka"],["き","ki"],["く","ku"],["け","ke"],["こ","ko"],["さ","sa"],["し","shi"],["す","su"],["せ","se"],["そ","so"],["た","ta"],["ち","chi"],["つ","tsu"],["て","te"],["と","to"],["な","na"],["に","ni"],["ぬ","nu"],["ね","ne"],["の","no"],["は","ha"],["ひ","hi"],["ふ","fu"],["へ","he"],["ほ","ho"],["ま","ma"],["み","mi"],["む","mu"],["め","me"],["も","mo"],["や","ya"],["ゆ","yu"],["よ","yo"],["ら","ra"],["り","ri"],["る","ru"],["れ","re"],["ろ","ro"],["わ","wa"],["を","wo (o)"],["ん","n"]];
const toK=s=>s.replace(/[\u3041-\u3096]/g,c=>String.fromCharCode(c.charCodeAt(0)+0x60));
const basicH=new Map(kanaBasicH),basicK=new Map(kanaBasicH.map(([c,r])=>[toK(c),r]));
const extH=new Map([["が","ga"],["ぎ","gi"],["ぐ","gu"],["げ","ge"],["ご","go"],["ざ","za"],["じ","ji"],["ず","zu"],["ぜ","ze"],["ぞ","zo"],["だ","da"],["ぢ","ji / di"],["づ","zu / du"],["で","de"],["ど","do"],["ば","ba"],["び","bi"],["ぶ","bu"],["べ","be"],["ぼ","bo"],["ぱ","pa"],["ぴ","pi"],["ぷ","pu"],["ぺ","pe"],["ぽ","po"],["ゔ","vu"],["ぁ","a (nhỏ)"],["ぃ","i (nhỏ)"],["ぅ","u (nhỏ)"],["ぇ","e (nhỏ)"],["ぉ","o (nhỏ)"],["っ","âm ngắt (sokuon)"],["ゃ","ya (nhỏ)"],["ゅ","yu (nhỏ)"],["ょ","yo (nhỏ)"],["ゎ","wa (nhỏ)"],["ゕ","ka (nhỏ)"],["ゖ","ke (nhỏ)"],["ゐ","wi (cổ)"],["ゑ","we (cổ)"]]);
const extK=new Map([...extH].map(([c,r])=>[toK(c),r]));[["ヷ","va"],["ヸ","vi"],["ヹ","ve"],["ヺ","vo"]].forEach(x=>extK.set(...x));
const stems=[["き","ky"],["ぎ","gy"],["し","sh"],["じ","j"],["ち","ch"],["ぢ","j / dy"],["に","ny"],["ひ","hy"],["び","by"],["ぴ","py"],["み","my"],["り","ry"]];
const yoon=[];for(const [stem,r] of stems)for(const [tail,v] of [["ゃ","a"],["ゅ","u"],["ょ","o"]]){
 const rom=r.includes(" / ")?r.split(" / ").map(z=>z+v).join(" / "):r+v;const g=stem+tail;yoon.push(["hira",g,rom],["kata",toK(g),rom]);
}
const loan=[["シェ","she"],["ジェ","je"],["チェ","che"],["ツァ","tsa"],["ツィ","tsi"],["ツェ","tse"],["ツォ","tso"],["ティ","ti"],["ディ","di"],["デュ","dyu"],["ファ","fa"],["フィ","fi"],["フェ","fe"],["フォ","fo"],["ウィ","wi"],["ウェ","we"],["ウォ","wo"],["イェ","ye"],["クァ","kwa"],["グァ","gwa"],["テュ","tyu"],["トゥ","tu"],["ドゥ","du"],["フュ","fyu"],["ヴァ","va"],["ヴィ","vi"],["ヴェ","ve"],["ヴォ","vo"],["ヴュ","vyu"]];
function kanaInfo(g,script,name,category){
 const basic=script==="Hiragana"?basicH:script==="Katakana"?basicK:null, ext=script==="Hiragana"?extH:script==="Katakana"?extK:null;
 if(!basic)return {kind:"signs",group:"sign",roman:""};
 if(basic.has(g))return {kind:script==="Hiragana"?"hira":"kata",group:"basic",roman:basic.get(g)};
 const kind=script==="Hiragana"?"hira":"kata";
 if(/^[\uff65-\uff9f]$/u.test(g)){const k=g.normalize("NFKC");return {kind,group:"half",roman:basicK.get(k)||extK.get(k)||""}}
 if(ext.has(g))return {kind,group:["ゐ","ゑ","ヰ","ヱ"].includes(g)?"old":"voiced",roman:ext.get(g)};
 return {kind,group:"old",roman:""};
}
function prepareCatalog(m,kr,ka){
 if(m.schema!=="km-kanjidic-v1"||m.count!==13108||m.license!=="CC-BY-SA-4.0"||!Array.isArray(kr)||kr.length!==m.count||!Array.isArray(ka)||ka.length!==m.kana.count)throw Error("schema");
 const seen=new Set(),entries=[];
 for(const r of kr){
  if(!Array.isArray(r)||r.length!==10||!literalOK(r[0])||seen.has(r[0])||![null,1,2,3,4,5,6,8,9,10].includes(r[1])||![r[2],r[3],r[4]].every(positive)||r[3]!==null&&r[3]>214||!r.slice(5,9).every(listOK)||!(r[9]===null||typeof r[9]==="string"))throw Error("kanji row");
  const [glyph,grade,strokes,radical,freq,on,kun,nanori,en,hv]=r;seen.add(glyph);
  entries.push({id:"han:"+hex(cp(glyph)),kind:"kanji",glyph,grade,strokes,radical,freq,on,kun,nanori,en,hv,group:groupGrade(grade),name:"",roman:"",category:"Lo"});
 }
 const kanjiCount=entries.length,groupCounts={joyo:0,name:0,other:0};
 for(const e of entries)groupCounts[e.group]++;
 if(groupCounts.joyo!==2136)throw Error("joyo count");
 const kanaSeen=new Set();
 for(const r of ka){
  if(!Array.isArray(r)||r.length!==6||!literalOK(r[0])||typeof r[1]!=="string"||Number.parseInt(r[1],16)!==cp(r[0])||kanaSeen.has(r[0])||seen.has(r[0])||typeof r[2]!=="string"||typeof r[3]!=="string"||typeof r[4]!=="string"||!Array.isArray(r[5]))throw Error("kana row");
  const [glyph,_,script,name,category,extensions]=r,inf=kanaInfo(glyph,script,name,category);kanaSeen.add(glyph);
  entries.push({id:"kana:"+hex(cp(glyph)),glyph,name,category,script,extensions,...inf});
 }
 for(const [kind,glyph,roman] of [...yoon,...loan.map(([g,r])=>["kata",g,r])])if(!kanaSeen.has(glyph)&&[...glyph].every(c=>kanaSeen.has(c))){
  entries.push({id:"combo:"+[...glyph].map(c=>hex(cp(c))).join("-"),glyph,kind,group:"combo",roman,name:yoon.some(x=>x[1]===glyph)?"Yōon · âm ghép":"Âm vay mượn",category:"combo"});
 }
 const baseOrder={kanji:0,hira:1,kata:2,signs:3},gradeOrder={joyo:0,name:1,other:2},kanaOrder={basic:0,voiced:1,combo:2,old:3,half:4,sign:5};
 entries.sort((a,b)=>baseOrder[a.kind]-baseOrder[b.kind]||(a.kind==="kanji"?gradeOrder[a.group]-gradeOrder[b.group]||(a.grade??99)-(b.grade??99)||(a.freq??99999)-(b.freq??99999)||cp(a.glyph)-cp(b.glyph):kanaOrder[a.group]-kanaOrder[b.group]||cp(a.glyph)-cp(b.glyph)||a.glyph.localeCompare(b.glyph,"ja")));
 return {entries,manifest:m,kanjiCount,groupCounts,kanaCount:ka.length,comboCount:entries.length-kanjiCount-ka.length};
}
function mergeVietnamese(catalog,data){
 if(data?.schema!=="km-vietnamese-readings-v1"||data.baseKanjidicSHA256!==catalog.manifest.sha256||data.license!=="CC-BY-SA-4.0"||!Array.isArray(data.rows)||data.rows.length!==11328)throw Error("Vietnamese reading schema");
 const entries=new Map(catalog.entries.filter(e=>e.kind==="kanji").map(e=>[e.glyph,e])),map=new Map();
 const validReads=x=>listOK(x)&&x.length<=24&&x.every(v=>v.length>0&&v.length<=40&&v===v.normalize("NFC")&&/^[\p{Script=Latin}\p{M}]+$/u.test(v))&&new Set(x).size===x.length;
 let kd=0,tc=0,ph=0,variant=0,gloss=0;
 for(const row of data.rows){
  if(!Array.isArray(row)||row.length!==6||!literalOK(row[0])||!entries.has(row[0])||map.has(row[0])||!row.slice(1,4).every(validReads)||!listOK(row[5])||row[5].length>5)throw Error("Vietnamese reading row");
  const [g,kanjidic,thieu,phong,v,glosses]=row;
  if(v!==null&&(!Array.isArray(v)||v.length!==2||g!=="𠮟"||v[0]!=="叱"||!validReads(v[1])||v[1].length!==1||v[1][0]!=="sất"))throw Error("variant reference");
  kd+=Number(!!kanjidic.length);tc+=Number(!!thieu.length);ph+=Number(!!phong.length);variant+=Number(!!v);gloss+=Number(!!glosses.length);
  map.set(g,{kanjidic,thieu,phong,variant:v,glosses});
 }
 const hasDirect=e=>{const d=map.get(e.glyph);return !!e.hv||!!(d?.kanjidic.length||d?.thieu.length||d?.phong.length)};
 const total=[...entries.values()].filter(e=>hasDirect(e)||map.get(e.glyph)?.variant).length;
 const joyo=[...entries.values()].filter(e=>e.group==="joyo"&&(hasDirect(e)||map.get(e.glyph)?.variant)).length;
 if(kd!==11068||tc!==7892||ph!==121||variant!==1||gloss!==3||total!==11379||joyo!==2136||data.counts?.unionWithVariant!==total||data.counts?.joyoWithVariant!==joyo)throw Error("reading coverage");
 for(const [g,v] of map)entries.get(g).vn=v;
 catalog.vnLoaded=true;catalog.vnCount=total;return catalog;
}
function mergeMeanings(catalog,data){
 if(data?.schema!=="km-vietnamese-meanings-v1"||data.baseKanjidicSHA256!==catalog.manifest.sha256||data.license!=="CC-BY-SA-4.0"||!Array.isArray(data.rows)||data.rows.length!==2387)throw Error("Vietnamese meaning schema");
 const entries=new Map(catalog.entries.filter(e=>e.kind==="kanji").map(e=>[e.glyph,e])),map=new Map();
 let dino=0,orme=0,joyo=0;
 for(const row of data.rows){
  if(!Array.isArray(row)||row.length!==3||!literalOK(row[0])||!entries.has(row[0])||map.has(row[0])||typeof row[1]!=="string"||!row[1].trim()||row[1].length>256||row[1]!==row[1].normalize("NFC")||/[<>\u0000-\u001f\u007f]/u.test(row[1])||![0,1].includes(row[2]))throw Error("Vietnamese meaning row");
  const [g,text,source]=row,e=entries.get(g);if(!e.en?.length)throw Error("meaning source");
  dino+=Number(source===0);orme+=Number(source===1);joyo+=Number(e.group==="joyo");map.set(g,{text,source});
 }
 if(dino!==2140||orme!==247||joyo!==2136||data.counts?.total!==map.size||data.counts?.joyo!==joyo)throw Error("meaning coverage");
 const add=data.additionalTranslations;
 if(!Array.isArray(add)||add.length!==1||!Array.isArray(add[0])||add[0].length!==3||add[0][0]!=="並"||JSON.stringify(add[0][1])!==JSON.stringify(entries.get("並")?.en)||typeof add[0][2]!=="string"||!add[0][2].trim()||add[0][2].length>256||add[0][2]!==add[0][2].normalize("NFC")||/[<>\u0000-\u001f\u007f]/u.test(add[0][2])||!map.has("並"))throw Error("translated English meaning");
 map.get("並").full=add[0][2];
 for(const [g,v] of map)entries.get(g).viMeaning=v;
 catalog.meaningsLoaded=true;
}
function knownMeaning(entry,curated){
 const c=curated.get(entry.glyph),v=entry.vn;
 return c?.meaning||v?.glosses?.at(-1)||entry.viMeaning?.text||"";
}
function loadCatalog(){
 if(!catalogPromise)catalogPromise=(async()=>{const m=await verifiedJSON(DATA_DIR,"manifest.json",DATA_MANIFEST_PIN,null,200000,"no-cache");if(m.schema!=="km-kanjidic-v1"||!m.kana||m.kana.file!=="kana-script.json")throw Error("manifest");
 const [kr,ka,vr,vm]=await Promise.all([verifiedJSON(DATA_DIR,"kanjidic.json",m.sha256,m.bytes,12000000),verifiedJSON(DATA_DIR,m.kana.file,m.kana.sha256,m.kana.bytes,1000000),verifiedJSON(DATA_DIR,"vietnamese-readings.json",VIETNAMESE_PIN,VIETNAMESE_BYTES,2000000).catch(()=>null),verifiedJSON(DATA_DIR,"vietnamese-meanings.json",MEANING_PIN,MEANING_BYTES,1000000).catch(()=>null)]);
 const catalog=prepareCatalog(m,kr,ka);catalog.vnLoaded=false;catalog.meaningsLoaded=false;catalog.vnCount=catalog.entries.filter(e=>e.kind==="kanji"&&e.hv).length;
 if(vr)try{mergeVietnamese(catalog,vr)}catch{/* Keep the verified incumbent data available; don't claim missing supplement. */}
 if(vm)try{mergeMeanings(catalog,vm)}catch{/* Curated and English data remain available. */}
 return catalog})().catch(e=>{catalogPromise=null;throw e});
 return catalogPromise;
}
function loadStrokeManifest(){
 if(!strokePromise)strokePromise=(async()=>{
 const m=await verifiedJSON(STROKE_DIR,"manifest.json",STROKE_MANIFEST_PIN,null,2000000,"no-cache");
 if(m.version!=="r20260714"||JSON.stringify(m.viewBox)!=="[0,0,109,109]"||!m.shards||!Number.isSafeInteger(m.glyphCount))throw Error("stroke manifest");
 const set=new Set();
 for(const [prefix,row] of Object.entries(m.shards)){
  if(!/^[a-f0-9]{4}$/.test(prefix)||row.file!=="shard-"+prefix+".json"||!Number.isSafeInteger(row.bytes)||row.bytes<=0||!/^[a-f0-9]{64}$/.test(row.sha256)||!Array.isArray(row.codepoints)||row.codepoints.length>256)throw Error("stroke shard");
  let prev=-1;for(const n of row.codepoints){if(!Number.isSafeInteger(n)||n<=prev||Math.floor(n/256)!==Number.parseInt(prefix,16)||n>0x10ffff||n>=0xd800&&n<=0xdfff||set.has(n))throw Error("stroke index");set.add(n);prev=n;}
 }
 if(set.size!==m.glyphCount)throw Error("stroke count");
 strokeManifest={...m,coverage:set};return strokeManifest;
 })().catch(e=>{strokePromise=null;throw e});
 return strokePromise;
}
async function loadParts(){
 if(!partPromise)partPromise=(async()=>{const m=await verifiedJSON(PART_DIR,"manifest.json",PART_MANIFEST_PIN,null,2000000,"no-cache");
 if(m.version!=="r20260714"||!m.shards||!Number.isSafeInteger(m.glyphCount))throw Error("component manifest");
 const coverage=new Set();
 for(const [prefix,d] of Object.entries(m.shards)){
  if(!/^[a-f0-9]{4}$/.test(prefix)||d.file!=="shard-"+prefix+".json"||!Number.isSafeInteger(d.bytes)||d.bytes<=0||!/^[a-f0-9]{64}$/.test(d.sha256)||!Array.isArray(d.codepoints)||d.codepoints.length>256)throw Error("component index");
  let previous=-1;for(const n of d.codepoints){if(!Number.isSafeInteger(n)||n<=previous||Math.floor(n/256)!==Number.parseInt(prefix,16)||n>0x10ffff||n>=0xd800&&n<=0xdfff||coverage.has(n))throw Error("component codepoint");coverage.add(n);previous=n}
 }
 if(coverage.size!==m.glyphCount)throw Error("component count");
 return {...m,coverage};
 })().catch(e=>{partPromise=null;throw e});return partPromise;
}
const validComponentRow=r=>r&&Array.isArray(r.groups)&&r.groups.length<=100&&Number.isSafeInteger(r.directStrokeCount)&&r.directStrokeCount>=0&&r.groups.every(g=>g&&(g.element===null||typeof g.element==="string"&&g.element.length<=64)&&Number.isSafeInteger(g.strokeCount)&&g.strokeCount>=0&&(!g.original||typeof g.original==="string"&&g.original.length<=64));
async function fetchParts(glyph){
 const m=await loadParts(),n=cp(glyph);if(!m.coverage.has(n))return null;
 const prefix=Math.floor(n/256).toString(16).padStart(4,"0"),d=m.shards[prefix];
 let data=partCache.get(prefix);
 if(!data){data=await verifiedJSON(PART_DIR,d.file,d.sha256,d.bytes,4000000);if(!data||Array.isArray(data)||Object.keys(data).length!==d.codepoints.length)throw Error("component shard");
 for(const [key,row] of Object.entries(data))if(!literalOK(key)||!d.codepoints.includes(cp(key))||!validComponentRow(row))throw Error("component shape");
 }else partCache.delete(prefix);
 partCache.set(prefix,data);while(partCache.size>4)partCache.delete(partCache.keys().next().value);
 return Object.hasOwn(data,glyph)?data[glyph]:null;
}
// Original teaching mnemonics; only show when direct named components and source meaning match.
const memoryClues=new Map([
 ["休",[["亻","木"],"rest","Hình dung người tựa vào gốc cây để nghỉ ngơi."]],
 ["林",[["木","木"],"forest|grove","Hai cây cạnh nhau thành một lùm cây."]],
 ["森",[["木","林"],"forest|woods","Ba cây gợi hình một khu rừng rậm."]],
 ["明",[["日","月"],"bright|light","Mặt trời và mặt trăng cùng gợi nhớ ánh sáng."]],
 ["好",[["女","子"],"fond|pleasing|like","Hình dung người mẹ và đứa trẻ trong khoảnh khắc yêu thương."]],
 ["男",[["田","力"],"male","Liên tưởng hình người dùng sức làm việc trên đồng ruộng."]],
 ["体",[["亻","本"],"body","Nhớ 本 là nền tảng, bên cạnh người 亻: nền tảng của người là thân thể."]],
 ["信",[["亻","言"],"faith|trust","Người giữ lời nói thì đáng tin cậy."]],
 ["問",[["門","口"],"question|ask","Mở miệng hỏi ở trước cổng."]],
 ["間",[["門","日"],"interval|space","Ánh nắng lọt qua khoảng giữa hai cánh cửa."]],
 ["聞",[["門","耳"],"hear|listen","Đặt tai gần cửa để nghe."]],
 ["家",[["宀","豕"],"house|home","Liên tưởng một mái nhà và vật nuôi dưới mái: nơi ở của gia đình."]],
 ["秋",[["禾","火"],"autumn","Lúa chín vàng như màu lửa gợi cảnh mùa thu."]],
 ["炎",[["火","火"],"flame|blaze","Hai ngọn lửa chồng nhau thành ngọn lửa lớn."]],
 ["河",[["氵","可"],"river","Gợi nhớ dòng sông qua bộ nước ở bên trái; 可 giúp nhận ra hình chữ."]],
 ["海",[["氵","毎"],"sea|ocean","Hình dung mỗi ngày đều nhìn thấy nước mênh mông ngoài biển."]],
 ["泳",[["氵","永"],"swim","Bơi trong nước thật lâu; 氵 là nước, 永 gợi lâu dài."]],
 ["語",[["言","吾"],"word|speech|language","Lời nói 言 của mình 吾 tạo thành ngôn ngữ."]],
 ["話",[["言","舌"],"talk|tale","Dùng lưỡi 舌 để nói 言."]],
 ["読",[["言","売"],"read","Liên tưởng một người đọc thành lời 言 những cuốn sách đang bán 売."]],
 ["見",[["目","儿"],"see|look","Hình dung con mắt đặt trên đôi chân: đi nhìn tận mắt."]],
 ["忘",[["亡","心"],"forget","Điều đã mất khỏi lòng 心 thì không còn nhớ."]],
 ["思",[["田","心"],"think","Hình dung chia những ý nghĩ trong lòng thành từng ô như ruộng."]],
 ["志",[["士","心"],"intention|resolve|aspire","Hình dung một người giữ chí hướng trong lòng."]],
 ["池",[["氵","也"],"pond|pool","Gợi nhớ ao nước bằng bộ nước; 也 giúp nhận dạng hình chữ."]],
 ["雪",[["雨","彐"],"snow","Hình dung mưa đông rơi thành tuyết; phần dưới giúp phân biệt với 雨."]]
]);
function memoryFor(entry,row){
 const item=memoryClues.get(entry.glyph);if(!item||!row||row.directStrokeCount||row.groups.some(g=>!g.element||g.elementKind||g.part))return "";
 const actual=row.groups.map(g=>g.element).sort().join("|");if(actual!==item[0].slice().sort().join("|")||!(entry.en||[]).some(x=>new RegExp(item[1],"i").test(x)))return "";
 return item[2];
}
async function showComponents(entry,part,dialog,c){
 try{
  const row=await fetchParts(entry.glyph);if(!dialog.open||!part.isConnected)return;part.replaceChildren();
  if(row?.groups?.some(g=>g.element)){
   const h=html("h3","","Thành phần hình chữ");part.append(h);
   const line=html("p","km-char-components");
   row.groups.forEach((g,i)=>{if(i)line.append(html("span","km-char-plus","+"));const label=g.elementKind==="source-code"?"Mã "+g.element:g.elementKind==="ids"?"IDS "+g.element:g.element||"Nét chưa có tên",s=html("span","km-char-part",label);if(g.element&&!g.elementKind)jp(s);if(g.part)s.append(html("small",""," · phần "+g.part));s.title=fmt(g.strokeCount)+" nét"+(g.original?" · dạng gốc "+g.original:"")+(g.part?" · phần "+g.part:"");line.append(s)});
   if(row.directStrokeCount){if(row.groups.length)line.append(html("span","km-char-plus","+"));line.append(html("span","",""+fmt(row.directStrokeCount)+" nét riêng"))}
   part.append(line);
   const variants=row.groups.filter(g=>g.element&&g.original&&g.original!==g.element).map(g=>g.element+" → "+g.original);if(variants.length)part.append(jp(html("small","km-char-variants","Dạng gốc: "+[...new Set(variants)].join(" · "))));
   const memory=memoryFor(entry,row);if(memory){const tip=html("p","km-char-memory"),label=html("strong","","Mẹo nhớ: ");tip.append(label,document.createTextNode(memory));part.append(tip)}
   else if(c?.n4?.[2]){const tip=html("p","km-char-memory");tip.append(html("strong","","Gợi ý N4: "),document.createTextNode(c.n4[2]));part.append(tip)}
   part.append(html("small","km-char-part-source","KanjiVG · cấu tạo nhìn thấy, không phải từ nguyên."));
  }else if(c?.n4?.[2]){part.append(html("h3","","Gợi ý N4"),html("p","km-char-memory",c.n4[2]))}
  else part.textContent="Chưa có dữ liệu thành phần được xác minh.";
 }catch{if(dialog.open&&part.isConnected)part.textContent="Chưa tải được cấu tạo chữ."}
}
function hasCuratedStroke(g){return typeof strokeData!=="undefined"&&Object.hasOwn(strokeData,g)&&Array.isArray(strokeData[g])&&strokeData[g].length>0}
const validPaths=paths=>Array.isArray(paths)&&paths.length>0&&paths.length<=100&&paths.every(x=>typeof x==="string"&&x.length>0&&x.length<=10000&&/^[MmCcSsLlHhVvQqTtAaZz0-9eE+.,\s-]+$/.test(x));
async function fetchStroke(g){
 if(hasCuratedStroke(g))return strokeData[g];
 const m=await loadStrokeManifest();if(!m.coverage.has(cp(g)))return null;
 const prefix=Math.floor(cp(g)/256).toString(16).padStart(4,"0"),desc=m.shards[prefix];
 let data=shardCache.get(prefix);
 if(!data){data=await verifiedJSON(STROKE_DIR,desc.file,desc.sha256,desc.bytes,4000000);if(!data||Array.isArray(data)||Object.keys(data).length!==desc.codepoints.length)throw Error("stroke shard shape");
 for(const [key,val] of Object.entries(data))if(!literalOK(key)||!desc.codepoints.includes(cp(key))||!validPaths(val))throw Error("stroke glyph");
 shardCache.set(prefix,data);while(shardCache.size>4)shardCache.delete(shardCache.keys().next().value);
 }else{shardCache.delete(prefix);shardCache.set(prefix,data)}
 return Object.hasOwn(data,g)&&validPaths(data[g])?data[g]:null;
}
function strokeAvailable(g){const chars=[...g];return chars.every(c=>hasCuratedStroke(c)||strokeManifest?.coverage.has(cp(c)))}
async function showStrokes(entry,opener,dialog,status){
 const glyphs=[...entry.glyph],loaded=[];opener.disabled=true;status.textContent="Đang mở nét mẫu…";
 try{
  const paths=await Promise.all(glyphs.map(fetchStroke));if(!dialog.open||!opener.isConnected)return;
  if(paths.some(x=>!x)){status.textContent="Chưa có mẫu nét cho đúng ký tự này.";return}
  for(let i=0;i<glyphs.length;i++){const g=glyphs[i];if(!hasCuratedStroke(g)){strokeData[g]=paths[i];loaded.push(g)}}
  if(strokeDialog.open){for(const g of loaded)delete strokeData[g];return}
  strokeOwner={dialog,opener,loaded};const cleanup=()=>{for(const g of loaded)delete strokeData[g];strokeOwner=null;if(opener.isConnected)opener.focus({preventScroll:true})};
  status.textContent="";
  // For one character use exact raw codepoint, not the older word guide's NFC folding.
  openStrokeGuide(entry.glyph,{ordered:glyphs.length>1,opener});
  if(strokeDialog.open)strokeDialog.addEventListener("close",cleanup,{once:true});else{cleanup();status.textContent="Chưa mở được nét mẫu cho ký tự này."}
 }catch{for(const g of loaded)delete strokeData[g];status.textContent="Chưa mở được dữ liệu nét. Thử lại khi có kết nối."}
 finally{if(opener.isConnected)opener.disabled=false}
}
window.addEventListener("hashchange",()=>{if(strokeOwner&&strokeDialog.open)strokeDialog.close()});
function curatedMap(cards,n4){
 const map=new Map();
 for(const c of cards||[])if(typeof c.jp==="string"&&[...c.jp].length===1&&typeof c.vi==="string"&&c.vi.trim()&&!/^(kana|katakana)$/.test(c.deck))map.set(c.jp,{meaning:c.vi,reading:c.reading||"",label:"Thẻ học",card:c});
 for(const row of n4||[])if(Array.isArray(row)&&typeof row[0]==="string"&&typeof row[1]==="string"){
  const old=map.get(row[0])||{};map.set(row[0],{...old,meaning:row[1],label:"N4 chọn lọc",n4:row});
 }
 return map;
}
const tokenList=s=>s.match(/[\p{L}\p{M}\p{N}]+/gu)||[];
function field(values){
 const exact=values.filter(x=>typeof x==="string"&&x.trim()).map(normalizeExact),fold=exact.map(normalizeSearch);
 return {exact:[...new Set(exact)],fold:[...new Set(fold)],exactTokens:new Set(exact.flatMap(tokenList)),foldTokens:new Set(fold.flatMap(tokenList))};
}
function readingGroups(e){
 const v=e.vn;
 return [
  {label:"Hán–Việt",values:v?.thieu||[],rank:5},
  {label:"Âm Việt",values:v?.kanjidic||[],rank:7},
  {label:"Hán–Việt",values:v?.phong||[],rank:8},
  {label:"Âm Việt",values:e.hv?[e.hv]:[],rank:9},
  {label:v?.variant?"Âm theo dị thể "+v.variant[0]:"Âm theo dị thể",values:v?.variant?.[1]||[],rank:10}
 ];
}
function searchIndex(e,curated){
 const c=curated.get(e.glyph),v=e.vn,reads=readingGroups(e).map(x=>({...x,field:field(x.values)}));
 return {glyph:normalizeExact(e.glyph),codes:[...e.glyph].map(g=>"u+"+hex(cp(g)).toLowerCase()),reads,
  gloss:field(v?.glosses||[]),vi:field([c?.meaning,c?.card?.vi,e.viMeaning?.text,e.viMeaning?.full]),en:field(e.en||[]),
  roman:field([e.roman]),name:field([e.name]),
  ja:[e.glyph,...(e.on||[]),...(e.kun||[]),...(e.nanori||[]),c?.reading].filter(Boolean).flatMap(x=>[normalizeExact(x),normalizeExact(compact(x))])
 };
}
function queryFor(raw){
 const exact=normalizeExact(raw),fold=normalizeSearch(raw),code=/^u\+[0-9a-f]{4,6}$/i.test(exact)?exact:null;
 return {raw,exact,fold,code,japanese:/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\u30fc]/u.test(exact),
  accented:exact!==fold&&/\p{Script=Latin}/u.test(exact),words:tokenList(exact),foldWords:tokenList(fold)};
}
// Whole vocabulary tokens and exact field phrases (not arbitrary cross-field substring).
// Prefix suggestions are shown only when there are no complete matches.
function matchField(f,q,folded=false,prefix=false){
 const needle=folded?q.fold:q.exact,words=folded?q.foldWords:q.words,vs=folded?f.fold:f.exact,tokens=folded?f.foldTokens:f.exactTokens;
 if(!needle||!words.length)return -1;
 if(vs.includes(needle))return 0;
 if(words.every(w=>tokens.has(w)))return words.length===1?1:2;
 if(prefix&&words.every(w=>w.length>=2&&[...tokens].some(t=>t.startsWith(w))))return 3;
 return -1;
}
function scoreEntry(e,i,q){
 if(!q.raw)return 0;
 if(e.glyph===q.raw)return 0;
 if(q.code)return i.codes.includes(q.code)?([...e.glyph].length===1?1:2):-1;
 if(q.japanese){
  if(i.glyph===q.exact)return 1;
  if(i.ja.includes(q.exact))return 3;
  if(i.ja.some(x=>x.startsWith(q.exact)))return 4;
  if(i.ja.some(x=>x.includes(q.exact)))return 5;
  return -1;
 }
 if(!q.words.length)return -1;
 let best=Infinity;
 const take=(f,start,folded=false,prefix=false)=>{const n=matchField(f,q,folded,prefix);if(n>=0)best=Math.min(best,start+n)};
 for(const rd of i.reads)take(rd.field,rd.rank);
 take(i.gloss,6);take(i.vi,12);
 if(!q.accented){
  for(const rd of i.reads)take(rd.field,20+rd.rank,true);
  take(i.gloss,22,true);take(i.vi,30,true);
  take(i.roman,14);take(i.en,16);take(i.name,18);
 }
 if(best!==Infinity)return best;
 if(q.exact.length>=3){
  for(const rd of i.reads)take(rd.field,100+rd.rank,false,true);
  take(i.vi,112,false,true);take(i.gloss,106,false,true);
  if(!q.accented){
   for(const rd of i.reads)take(rd.field,120+rd.rank,true,true);
   take(i.vi,132,true,true);take(i.gloss,126,true,true);take(i.roman,114,false,true);take(i.en,116,false,true);take(i.name,118,false,true);
  }
 }
 return best===Infinity?-1:best;
}
function summary(entry,curated,q=null){
 const v=entry.vn,meaning=knownMeaning(entry,curated);
 if(entry.kind!=="kanji")return entry.roman||groupLabels[entry.group]||"";
 if(q?.raw&&!q.japanese&&!q.code){
  for(const g of readingGroups(entry)){
   const f=field(g.values);if(matchField(f,q)>=0||!q.accented&&matchField(f,q,true)>=0)return (meaning?meaning+" · ":"")+g.label+": "+g.values.join(" · ");
  }
  if(v?.glosses.length&&(matchField(field(v.glosses),q)>=0||!q.accented&&matchField(field(v.glosses),q,true)>=0))return v.glosses[v.glosses.length-1];
 }
 if(meaning)return meaning;
 if(entry.en?.length)return "EN: "+entry.en[0];
 if(v?.thieu.length)return "Hán–Việt: "+v.thieu.join(" · ");
 if(v?.kanjidic.length)return "Âm Việt: "+v.kanjidic.join(" · ");
 if(v?.phong.length)return "Hán–Việt: "+v.phong.join(" · ");
 if(v?.variant)return "Âm theo "+v.variant[0]+": "+v.variant[1].join(" · ");
 if(entry.hv)return "Âm Việt: "+entry.hv;
 return entry.on?.[0]||entry.kun?.[0]||cpLabel(entry.glyph);
}
function audioInfo(entry,c){
 const api=window.KM_AUDIO;if(!api)return null;
 let term="",reading="",record=null,isExample=false;
 if(c?.n4){const row=c.n4;term=row[5];reading=row[6];record=typeof studioN4Clip==="function"?studioN4Clip(row,"word"):null;isExample=true}
 else if(entry.kind==="kanji"){
  term=entry.glyph;reading=compact(c?.reading||entry.kun?.[0]||entry.on?.[0]);
 }else if(entry.roman&&entry.kind!=="signs"&&entry.group!=="old"){
  term=entry.glyph.normalize("NFKC");reading=term;
 }
 if(!term||!reading||!isKana(reading))return null;
 const index=window.KM_WORD_AUDIO,old=index?.[term+"|"+reading];
 if(!record&&old?.text===term&&old?.reading===reading)record=old;
 const key=api.wordKey(term,reading),choice=api.resolveVoice(key,record);
 if(!choice.item&&!localVoice())return null;
 return {term,reading,key,record,choice,isExample,label:isExample?"Nghe từ "+term:"Nghe "+reading};
}
function detailRow(list,label,value,lang=false){
 if(value===null||value===undefined||value==="")return;
 const dt=html("dt","",label),dd=html("dd","",value);if(lang)jp(dd);list.append(dt,dd);
}
function openDetail(host,entry,curated,opener){
 const old=host.querySelector(".km-char-detail");if(old?.open)old.close();old?.remove();
 const dialog=html("dialog","km-char-detail");dialog.setAttribute("aria-labelledby","km-char-detail-title");
 const head=html("header","km-char-detail-head"),title=html("h2","",entry.kind==="kanji"?"Chi tiết Kanji":"Chi tiết kana");title.id="km-char-detail-title";const close=button("×");close.setAttribute("aria-label","Đóng chi tiết chữ");head.append(title,close);dialog.append(head);
 const hero=html("div","km-char-detail-hero"),glyph=jp(html("div","km-char-detail-glyph",entry.category?.startsWith("M")?"◌"+entry.glyph:entry.glyph)),meta=html("div","km-char-id");
 const type=entry.kind==="kanji"?gradeName(entry.grade):entry.kind==="hira"?"Hiragana":entry.kind==="kata"?"Katakana":"Dấu dùng chung";meta.append(html("strong","",type),html("small","",cpLabel(entry.glyph)));hero.append(glyph,meta);dialog.append(hero);
 const c=curated.get(entry.glyph),dl=html("dl","km-char-info");
 if(entry.kind==="kanji"){
  if(c?.meaning)detailRow(dl,"Nghĩa Việt · "+c.label,c.meaning);
  if(c?.card?.vi&&c.card.vi!==c.meaning)detailRow(dl,"Nghĩa Việt · Thẻ học",c.card.vi);
  if(!c?.meaning){const gloss=entry.vn?.glosses?.at(-1),v=entry.viMeaning;if(gloss)detailRow(dl,"Nghĩa tiếng Việt",gloss);else if(v)detailRow(dl,v.source===0?"Nghĩa tiếng Việt":"Nghĩa tiếng Việt · bản dịch tham khảo",v.full||v.text)}
  detailRow(dl,"Âm On",(entry.on||[]).join(" · "),true);
  detailRow(dl,"Âm Kun",(entry.kun||[]).join(" · "),true);
  if(entry.nanori?.length)detailRow(dl,"Tên riêng",(entry.nanori||[]).join(" · "),true);
  const v=entry.vn,shown=new Set();
  const showReading=(label,values)=>{const distinct=values.filter(x=>!shown.has(normalizeExact(x)));if(distinct.length){detailRow(dl,label,distinct.join(" · "));distinct.forEach(x=>shown.add(normalizeExact(x)))}};
  if(v){showReading("Hán–Việt (Thiều Chửu)",v.thieu);showReading("Âm Việt (KANJIDIC2)",v.kanjidic);showReading("Hán–Việt (Phong Phan)",v.phong);
   if(v.variant)detailRow(dl,"Âm theo dị thể "+v.variant[0],v.variant[1].join(" · ")+" (KANJIDIC2)");
  }
  if(entry.hv)showReading("Âm Việt (Unihan)",[entry.hv]);
  if(entry.en?.length)detailRow(dl,"Nghĩa tiếng Anh",entry.en.join("; "));else if(!knownMeaning(entry,curated))detailRow(dl,"Nghĩa","Chưa có dữ liệu nghĩa");
  if(entry.strokes)detailRow(dl,"Số nét (KANJIDIC2)",entry.strokes);
  if(entry.radical)detailRow(dl,"Bộ thủ",String.fromCodePoint(0x2f00+entry.radical-1)+" · số "+entry.radical,true);
  if(entry.freq)detailRow(dl,"Tần suất",fmt(entry.freq)+" (KANJIDIC2)");
  if(c?.n4&&c.n4[5])detailRow(dl,"Ví dụ N4",c.n4[5]+" · "+c.n4[6],true);
 }else{detailRow(dl,"Nhóm",groupLabels[entry.group]||"Kana");if(entry.roman)detailRow(dl,"Romaji",entry.roman);else detailRow(dl,"Cách đọc","Chưa có romaji được xác minh");detailRow(dl,"Tên nguồn",entry.name);}
 dialog.append(dl);
 if(entry.kind==="kanji"){const part=html("section","km-char-component-section","Đang tải thành phần chữ…");part.setAttribute("aria-live","polite");dialog.append(part);void showComponents(entry,part,dialog,c)}
 const actions=html("div","km-char-actions"),status=html("p","km-char-detail-status");status.setAttribute("role","status");status.setAttribute("aria-live","polite");
 const w=button("Cách viết","secondary");w.setAttribute("aria-haspopup","dialog");
 if(strokeAvailable(entry.glyph)||!strokeManifest){w.onclick=()=>void showStrokes(entry,w,dialog,status);actions.append(w)}
 else actions.append(html("span","km-char-missing","Chưa có nét mẫu KanjiVG."));
 const audio=audioInfo(entry,c);
 if(audio){const a=button(audio.label),stop=button("Dừng");stop.hidden=true;stop.setAttribute("data-km-audio-stop","");a.setAttribute("aria-pressed","false");
  a.onclick=()=>window.KM_AUDIO.play({text:audio.reading,record:audio.record,key:audio.key,button:a,status,stopButton:stop});actions.append(a,stop);
 }else actions.append(html("span","km-char-missing","Chưa có âm thanh."));
 dialog.append(actions,status);
 const foot=html("footer","km-char-detail-foot");
 if(entry.kind==="kanji")foot.append(link("KANJIDIC2","https://www.edrdg.org/wiki/KANJIDIC_Project.html"),html("span","", " · "),link("Unihan","https://www.unicode.org/reports/tr38/"),html("span",""," · "),link("Nguồn âm Việt",DATA_DIR+"VIETNAMESE-READINGS-NOTICE.txt"));
 if(entry.kind==="kanji"&&entry.viMeaning)foot.append(html("span",""," · "),link("Nguồn nghĩa Việt",DATA_DIR+"VIETNAMESE-MEANINGS-NOTICE.txt"));
  else if(entry.kind!=="kanji")foot.append(link("Unicode 18.0","https://www.unicode.org/versions/Unicode18.0.0/"));
 foot.append(html("span",""," · "),link("KanjiVG","https://kanjivg.tagaini.net/"));dialog.append(foot);
 close.onclick=()=>dialog.close();dialog.addEventListener("close",()=>{if(strokeOwner?.dialog===dialog&&strokeDialog.open)strokeDialog.close();window.KM_AUDIO?.stop();if(opener.isConnected)opener.focus({preventScroll:true});dialog.remove()},{once:true});
 host.append(dialog);dialog.showModal();close.focus({preventScroll:true});
}
function mount(host,{cards=[],n4=[]}={}){
 const gen=++activeMount,curated=curatedMap(cards,n4),live=()=>host.isConnected&&gen===activeMount;
 if(!fontsLoaded&&FONT_CSS.startsWith("/assets/")){const l=document.createElement("link");l.rel="stylesheet";l.href=FONT_CSS;document.head.append(l);fontsLoaded=true}
 host.replaceChildren();
 const panel=html("section","panel km-character-catalog");panel.setAttribute("aria-label","Thư viện ký tự Nhật");
 const top=html("div","km-char-top"),scope=html("p","km-char-scope","13.108 Kanji JIS · kana Unicode 18");top.append(scope,link("Thẻ học →","#cards","quiet"));panel.append(top);
 const tabs=html("div","km-char-tabs");tabs.setAttribute("role","group");tabs.setAttribute("aria-label","Loại ký tự");
 const scriptLabels={all:"Tất cả",kanji:"Kanji",hira:"Hiragana",kata:"Katakana",signs:"Dấu"};
 const tabButtons={};for(const [k,v] of Object.entries(scriptLabels)){const b=button(v,"km-char-tab");b.dataset.script=k;b.setAttribute("aria-pressed",String(state.script===k));b.disabled=true;tabs.append(b);tabButtons[k]=b}panel.append(tabs);
 const filter=html("div","km-char-filter"),q=html("input","");q.type="search";q.placeholder="Tìm chữ, Hán–Việt, nghĩa, Unicode…";q.setAttribute("aria-label","Tìm ký tự");q.value=state.q;q.disabled=true;const group=html("select","");group.setAttribute("aria-label","Nhóm ký tự");group.disabled=true;filter.append(q,group);panel.append(filter);
 const count=html("p","km-char-count","Đang tải dữ liệu chữ…");count.setAttribute("role","status");count.setAttribute("aria-live","polite");panel.append(count);
 const grid=html("div","km-char-grid");grid.setAttribute("aria-label","Kết quả ký tự");panel.append(grid);
 const retry=button("Thử lại");retry.hidden=true;panel.append(retry);
 const pag=html("div","km-char-page"),prev=button("‹ Trước"),next=button("Sau ›"),pageBox=html("input");pageBox.type="number";pageBox.min="1";pageBox.step="1";pageBox.setAttribute("aria-label","Trang thư viện");const totalPages=html("span","","/ 1");pag.append(prev,pageBox,totalPages,next);pag.hidden=true;panel.append(pag);
 const foot=html("footer","km-char-sources");foot.append(link("KANJIDIC2 · CC BY-SA 4.0","https://www.edrdg.org/edrdg/licence.html"),html("span",""," · "),link("Unicode / Unihan","https://www.unicode.org/license.txt"),html("span",""," · "),link("KanjiVG · CC BY-SA 3.0","https://kanjivg.tagaini.net/"),html("span",""," · "),link("Nguồn dữ liệu",DATA_DIR+"NOTICE.txt"));panel.append(foot);
 host.append(panel);
 let catalog=null,entries=[],found=[],index=new Map(),timer;
 function options(){const groups=state.script==="kanji"?["joyo","name","other"]:state.script==="hira"||state.script==="kata"?["basic","voiced","combo","old","half"]:[];if(state.group!=="all"&&!groups.includes(state.group))state.group="all";group.replaceChildren(new Option("Mọi nhóm","all"),...groups.map(k=>new Option(groupLabels[k],k)));group.value=state.group;group.hidden=!groups.length}
 function select(){if(!catalog)return;const query=queryFor(state.q.trim());
 const candidates=entries.filter(e=>(state.script==="all"||e.kind===state.script)&&(state.group==="all"||e.group===state.group));
 if(query.raw){let ranked=candidates.map(e=>({e,score:scoreEntry(e,index.get(e.id),query)})).filter(x=>x.score>=0);if(ranked.some(x=>x.score<100))ranked=ranked.filter(x=>x.score<100);ranked.sort((a,b)=>a.score-b.score);found=ranked.map(x=>x.e)}
 else found=candidates;
 const pages=Math.max(1,Math.ceil(found.length/PAGE));state.page=Math.max(0,Math.min(state.page,pages-1));const start=state.page*PAGE,end=Math.min(start+PAGE,found.length);const cards=document.createDocumentFragment();
 for(const e of found.slice(start,end)){const c=button("","km-char-tile"),g=jp(html("strong","km-char-glyph",e.category?.startsWith("M")?"◌"+e.glyph:e.glyph)),label=summary(e,curated,query),s=html("span","km-char-summary",label);c.append(g,s);c.setAttribute("aria-label",e.glyph+" · "+label);c.title=cpLabel(e.glyph);c.onclick=()=>openDetail(panel,e,curated,c);cards.append(c)}grid.replaceChildren(cards);
 count.textContent=found.length?fmt(found.length)+" mục · "+fmt(start+1)+"–"+fmt(end):"Không tìm thấy ký tự.";
 pag.hidden=found.length<=PAGE;pageBox.max=String(pages);pageBox.value=String(state.page+1);totalPages.textContent="/ "+fmt(pages);prev.disabled=state.page===0;next.disabled=state.page>=pages-1;
 for(const [k,b] of Object.entries(tabButtons))b.setAttribute("aria-pressed",String(state.script===k));
 }
 function pageTo(n){state.page=n;select();grid.scrollIntoView({block:"nearest",behavior:"instant"})}
 prev.onclick=()=>pageTo(state.page-1);next.onclick=()=>pageTo(state.page+1);
 pageBox.onchange=()=>pageTo((Number.parseInt(pageBox.value,10)||1)-1);
 pageBox.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();pageBox.blur()}};
 for(const [k,b] of Object.entries(tabButtons))b.onclick=()=>{if(state.script===k)return;state.script=k;state.group="all";state.page=0;options();select()};
 group.onchange=()=>{state.group=group.value;state.page=0;select()};
 q.oninput=()=>{state.q=q.value;state.page=0;clearTimeout(timer);timer=setTimeout(()=>{if(live())select()},70)};
 function strokeScope(){if(!live()||!catalog)return;const n=strokeManifest?catalog.entries.filter(e=>e.kind==="kanji"&&(hasCuratedStroke(e.glyph)||strokeManifest.coverage.has(cp(e.glyph)))).length:null;scope.textContent=fmt(catalog.kanjiCount)+" Kanji JIS · "+fmt(catalog.kanaCount)+" ký tự kana Unicode 18 · "+fmt(catalog.comboCount)+" âm ghép"+(n===null?"":" · "+fmt(n)+"/"+fmt(catalog.kanjiCount)+" Kanji có nét mẫu")+" · Âm Việt "+fmt(catalog.vnCount)+"/"+fmt(catalog.kanjiCount)+(catalog.vnLoaded?"":" (chưa tải bổ sung)")+" · Nghĩa Việt "+fmt(catalog.entries.filter(e=>e.kind==="kanji"&&knownMeaning(e,curated)).length)+"/"+fmt(catalog.kanjiCount)+(catalog.meaningsLoaded?"":" (chưa tải bổ sung)")}
 async function boot(){retry.hidden=true;count.textContent="Đang tải dữ liệu chữ…";try{catalog=await loadCatalog();if(!live())return;entries=catalog.entries;index=new Map(entries.map(e=>[e.id,searchIndex(e,curated)]));for(const [k,b] of Object.entries(tabButtons)){const n=k==="all"?entries.length:entries.filter(e=>e.kind===k).length;b.textContent=scriptLabels[k]+" "+fmt(n);b.disabled=false}q.disabled=group.disabled=false;options();strokeScope();select();retry.hidden=catalog.vnLoaded&&catalog.meaningsLoaded;void loadStrokeManifest().then(strokeScope).catch(()=>{})}catch{if(live()){count.textContent="Chưa tải được thư viện chữ. Kiểm tra kết nối.";retry.hidden=false;}}}
 retry.onclick=()=>{if(catalog&&(!catalog.vnLoaded||!catalog.meaningsLoaded))catalogPromise=null;void boot()};void boot();
}
return Object.freeze({mount});
})();
