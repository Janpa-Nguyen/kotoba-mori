/* Kotoba Mori v20. FSRS-4.5 equations from the published model; locally written
   integration, not ts-fsrs or the official Anki scheduler. No network dependency. */
"use strict";
const KM_DAY=86400000;
const KM_W=Object.freeze([.4872,1.4003,3.7145,13.8206,5.1618,1.2298,.8975,.031,1.6474,.1367,1.0461,2.1072,.0793,.3246,1.587,.2272,2.8755]);
const kmClamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const kmTime=x=>Number.isFinite(x)&&x>=0&&x<=8640000000000000;
const kmInt=x=>Number.isSafeInteger(x)&&x>=0;
const kmSig=c=>JSON.stringify([c.deck,c.jp,c.reading,c.vi,c.prompt||"",c.example]);
const kmModes=["meaning","reading","production","grammar-text","recall"];
const kmLabels={meaning:"Nhớ nghĩa",reading:"Nhớ cách đọc",production:"Tự tạo mặt chữ", "grammar-text":"Ngữ pháp",recall:"Tự gợi nhớ",recognition:"Nhận diện",writing:"Tự đánh giá nét viết",typing:"Nhập hỗn hợp",listening:"Nhận diện âm thanh"};
function kmFSRS(old,g,now){
  const w=KM_W; let stability,difficulty;
  if(!old||!kmTime(old.lastModel)||!Number.isFinite(old.stability)||!Number.isFinite(old.difficulty)){
    stability=w[g-1];difficulty=kmClamp(w[4]-(g-3)*w[5],1,10);
  }else{
    const S=kmClamp(old.stability,.01,36500),D=kmClamp(old.difficulty,1,10),t=Math.max(0,(now-old.lastModel)/KM_DAY),R=(1+19*t/(81*S))**-.5;
    difficulty=kmClamp(w[7]*w[4]+(1-w[7])*(D-w[6]*(g-3)),1,10);
    stability=g===1?Math.min(S,w[11]*D**(-w[12])*((S+1)**w[13]-1)*Math.exp(w[14]*(1-R))):S*(1+Math.exp(w[8])*(11-D)*S**(-w[9])*Math.expm1(w[10]*(1-R))*(g===2?w[15]:1)*(g===4?w[16]:1));
  }
  stability=kmClamp(stability,.01,36500);
  // Retention target 0.90; interval equals S in FSRS-4.5. Round/cap for legacy schema.
  return {stability,difficulty,lastModel:now,interval:kmClamp(Math.round(81*stability/19*(.9**-2-1)),1,365)*KM_DAY};
}
function kmMemory(c){const m=c?.km20;return m&&m.sig===kmSig(c)?m:null;}
function kmState(base=data){return {version:1,events:[],sessions:[],context:[],prefs:{decks:null,newLimit:10,reviewLimit:20},...(base.science||{})};}
function kmSeen(c){return !!(c.reviews||c.moriPractice?.attempts||Object.keys(c.studioSkills||{}).length||kmMemory(c)?.attempts);}
function kmDue(c,now=Date.now()){return kmSeen(c)&&(!c.reviews&&!kmMemory(c)?.attempts||c.due<=now||!!kmMemory(c)?.needsReview);}
function kmEvidence(r){if(r.evidence)return r.evidence;if(r.mode==="recall"||r.mode==="writing")return "self";if(["reading","production","typing","grammar-text","meaning-text","meaning"].includes(r.mode))return "typed";return "recognition";}
function kmSkill(r,c){if(r.mode==="meaning-text"||r.mode==="meaning")return "meaning";if(r.mode==="listen")return "listening";if(["choice","reverse","match","grammar"].includes(r.mode))return "recognition";return kmLabels[r.mode]?r.mode:(c.deck===grammarDeck.id?"grammar-text":"recognition");}
function kmRecord(base,results,source,now=Date.now()){
  const x=kmState(base);let cards=[...base.cards],events=[...x.events];
  for(const r of results){const i=cards.findIndex(c=>c.id===r.id);if(i<0)continue;let c=cards[i];const prev=kmMemory(c),ev=kmEvidence(r),skill=kmSkill(r,c),ok=!!r.ok,independent=ev==="typed"||ev==="self"&&skill!=="writing";
    const m={sig:kmSig(c),attempts:0,skills:{},needsReview:false,...prev};const prior=m.skills[skill]||{typed:0,correct:0,self:0,selfCorrect:0,recognition:0,recognitionCorrect:0};const field=ev==="typed"?"typed":ev==="self"?"self":"recognition",good=ev==="typed"?"correct":ev==="self"?"selfCorrect":"recognitionCorrect";
    // Retention samples are unassisted, typed, first attempt of the same skill after
    // a recorded no-exposure gap. Never use self-report or choice as objective retention.
    const gap=kmTime(m.lastExposure)?Math.max(0,(now-m.lastExposure)/KM_DAY):null;
    const delayed=ev==="typed"&&prior.correct>0&&gap!==null&&gap>=7?(gap>=30?30:7):0;
    m.skills={...m.skills,[skill]:{...prior,[field]:prior[field]+1,[good]:prior[good]+Number(ok),lastOK:ok,last:now}};m.attempts++;m.lastExposure=now;
    events.push({id:c.id,sig:m.sig,time:now,skill,evidence:ev,ok,delayed,source});
    if(skill!=="writing"){
      if(!ok){
        // Wrong answer in ANY mode makes the same card due. Only genuine recall
        // updates the model. Multiple lapses in a day don't repeatedly shrink S.
        if(independent&&(!kmTime(m.lastModel)||now-m.lastModel>=KM_DAY||m.lastModelOK===true&&(!kmTime(m.lastLapse)||now-m.lastLapse>=KM_DAY))){
          const model=kmFSRS(m,1,now);Object.assign(m,model,{lastModelOK:false,lastLapse:now});
        }
        m.needsReview=true;c={...c,due:now,interval:0};
      }else if(independent){
        const g=[2,3,4].includes(r.grade)?r.grade:3;
        const newModel=!kmTime(m.lastModel)||now-m.lastModel>=KM_DAY;
        if(newModel){const model=kmFSRS(m,g,now);Object.assign(m,model,{lastModelOK:true});c={...c,interval:model.interval,due:now+model.interval};}
        else if(m.needsReview||m.lastModelOK===false){
          // Same-session relearning: graduate to tomorrow, not an inflated interval.
          c={...c,interval:KM_DAY,due:now+KM_DAY};
        }else if(source==="flashcard"&&r.previousDue!==undefined){c={...c,due:r.previousDue,interval:r.previousInterval};}
        m.needsReview=false;m.lastModelOK=true;
        if(source!=="flashcard")delete c.practiceAfter;
      }
      if(source==="flashcard"&&r.legacyRating<2){m.needsReview=true;c.due=now;}
      if(source==="science"&&independent){c.reviews+=1;c.moriRating=ok?(r.grade===4?3:2):0;}
    }
    cards[i]={...c,km20:m};
  }
  return {...base,cards,science:{...x,events:events.slice(-12000)}};
}
function kmTouch(base,ids,now=Date.now()){
  const set=new Set(ids);return {...base,cards:base.cards.map(c=>set.has(c.id)?{...c,km20:{sig:kmSig(c),attempts:0,skills:{},needsReview:false,...kmMemory(c),lastExposure:now}}:c)};
}
function kmValidMemory(m,c){return m&&m.sig===kmSig(c)&&kmInt(m.attempts)&&typeof m.needsReview==="boolean"&&m.skills&&typeof m.skills==="object"&&!Array.isArray(m.skills)&&(!Object.hasOwn(m,"lastExposure")||kmTime(m.lastExposure))&&(!Object.hasOwn(m,"lastModel")||(kmTime(m.lastModel)&&Number.isFinite(m.stability)&&m.stability>=.01&&m.stability<=36500&&Number.isFinite(m.difficulty)&&m.difficulty>=1&&m.difficulty<=10&&typeof m.lastModelOK==="boolean"))&&Object.entries(m.skills).every(([k,p])=>Object.hasOwn(kmLabels,k)&&p&&["typed","correct","self","selfCorrect","recognition","recognitionCorrect"].every(a=>kmInt(p[a]))&&p.correct<=p.typed&&p.selfCorrect<=p.self&&p.recognitionCorrect<=p.recognition&&typeof p.lastOK==="boolean"&&kmTime(p.last));}
function kmValidRun(s,cards){
 if(!s||s.version!==1||!["daily","cumulative","retry","retention"].includes(s.kind)||!["intro","learn","context","test","done"].includes(s.phase)||!Array.isArray(s.ids)||!s.ids.length||new Set(s.ids).size!==s.ids.length||!Array.isArray(s.signatures)||s.signatures.length!==s.ids.length||!s.ids.every((id,i)=>cards.some(c=>c.id===id&&kmSig(c)===s.signatures[i])))return false;
 const inRun=id=>s.ids.includes(id),task=t=>t&&inRun(t.id)&&kmModes.includes(t.mode)&&kmInt(t.repeat)&&t.repeat<=2, result=r=>r&&task(r)&&typeof r.ok==="boolean"&&["typed","self"].includes(r.evidence)&&typeof r.selected==="string"&&[1,2,3,4].includes(r.grade);
 return Array.isArray(s.intro)&&s.intro.every(inRun)&&Array.isArray(s.queue)&&s.queue.every(task)&&Array.isArray(s.history)&&s.history.every(result)&&Array.isArray(s.testResults)&&s.testResults.every(result)&&kmInt(s.index)&&s.index<=(s.phase==="intro"?s.intro.length:s.queue.length)&&(!["intro","learn","test"].includes(s.phase)||s.index<(s.phase==="intro"?s.intro.length:s.queue.length))&&(s.phase!=="context"||!!s.contextId)&&typeof s.revealed==="boolean"&&(!s.feedback||(result(s.feedback)&&s.feedback.id===s.queue[s.index]?.id&&s.feedback.mode===s.queue[s.index]?.mode))&&kmTime(s.started)&&kmInt(s.contextStep)&&s.contextStep<=4&&(!s.contextId||kmScenes.some(c=>c.id===s.contextId))&&(!s.contextFeedback||typeof s.contextFeedback.ok==="boolean"&&typeof s.contextFeedback.selected==="string")&&(!s.contextShown||typeof s.contextShown==="boolean");
}
function kmClean(input){
 for(const c of input.cards)if(c.km20&&!kmValidMemory(c.km20,c))delete c.km20;
 if(!input.science||typeof input.science!=="object"||Array.isArray(input.science)||input.science.version!==1){delete input.science;return input;}
 const x=input.science,ids=new Set(input.cards.map(c=>c.id)),ds=new Set(input.decks.map(d=>d.id));
 x.events=(Array.isArray(x.events)?x.events:[]).filter(e=>e&&ids.has(e.id)&&typeof e.sig==="string"&&kmTime(e.time)&&Object.hasOwn(kmLabels,e.skill)&&["typed","self","recognition"].includes(e.evidence)&&typeof e.ok==="boolean"&&[0,7,30].includes(e.delayed)&&typeof e.source==="string").slice(-12000);
 x.sessions=(Array.isArray(x.sessions)?x.sessions:[]).filter(s=>s&&kmTime(s.time)&&kmInt(s.total)&&kmInt(s.correct)&&s.correct<=s.total&&kmInt(s.typed)&&s.typed<=s.total).slice(-300);
 x.context=(Array.isArray(x.context)?x.context:[]).filter(r=>r&&kmTime(r.time)&&kmScenes.some(s=>s.id===r.id)&&["reading","listening","grammar","output","fluency"].includes(r.kind)&&typeof r.ok==="boolean").slice(-2000);
 const p=x.prefs||{};x.prefs={decks:Array.isArray(p.decks)?[...new Set(p.decks.filter(d=>ds.has(d)))]:null,newLimit:[0,5,10,15].includes(p.newLimit)?p.newLimit:10,reviewLimit:[10,20,40,80].includes(p.reviewLimit)?p.reviewLimit:20};
 if(x.run&&!kmValidRun(x.run,input.cards))delete x.run;
 return input;
}
