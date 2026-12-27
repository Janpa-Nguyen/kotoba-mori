'use strict';
// Kuromoji and its IPADIC dictionary are same-origin assets. No selected text is fetched or sent off device.
let tokenizerPromise=null;
function tokenizer(){
 if(!tokenizerPromise){
  tokenizerPromise=new Promise((ok,no)=>{
   try{
    if(!self.kuromoji)importScripts('/transcribe/assets/jp-reading/kuromoji.js');
    self.kuromoji.builder({dicPath:'/transcribe/assets/jp-reading/dict/'}).build((err,t)=>err?no(err):ok(t));
   }catch(e){no(e)}
  }).catch(e=>{tokenizerPromise=null;throw e});
 }
 return tokenizerPromise;
}
const kana=s=>s.normalize('NFKC').replace(/[\u30a1-\u30f6\u30fd-\u30fe]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60));
const digits='れい いち に さん よん ご ろく なな はち きゅう'.split(' ');
function small(n){
 let out='',a=Math.floor(n/1000)%10,b=Math.floor(n/100)%10,c=Math.floor(n/10)%10,d=n%10;
 if(a)out+=a===1?'せん':a===3?'さんぜん':a===8?'はっせん':digits[a]+'せん';
 if(b)out+=b===1?'ひゃく':b===3?'さんびゃく':b===6?'ろっぴゃく':b===8?'はっぴゃく':digits[b]+'ひゃく';
 if(c)out+=c===1?'じゅう':digits[c]+'じゅう';
 if(d)out+=digits[d];
 return out;
}
function readInteger(s){
 if(s.length>16||/^0\d/.test(s))return Array.from(s,x=>digits[Number(x)]).join('');
 if(/^0+$/.test(s))return digits[0];
 const units=['','まん','おく','ちょう'];
 let out='',k=0;
 for(let i=s.length;i>0;i-=4,k++){const n=Number(s.slice(Math.max(0,i-4),i));if(n)out=small(n)+units[k]+out;}
 return out;
}
function reading(t,input){
 const source=input.normalize('NFKC');
 const tokens=t.tokenize(source);
 if(tokens.map(x=>x.surface_form).join('')!==source)throw Error('Tokenizer lost text');
 let text='',unknown=[],numeric=false;
 for(let i=0;i<tokens.length;i++){
  const token=tokens[i],s=token.surface_form;
  // Consecutive number tokens are a single Arabic numeral; use the standard
  // cardinal reading (counters, dates and proper names may need context).
  if(/^\d+$/.test(s)){
   let n=s;while(i+1<tokens.length&&/^\d+$/.test(tokens[i+1].surface_form))n+=tokens[++i].surface_form;
   text+=readInteger(n);numeric=true;continue;
  }
  // IPADIC can prefer the adverbial reading of the homograph 何分.
  // Resolve to the minute counter only with explicit adjacent time context.
  // Keep the dictionary reading for isolated 何分, 何分にも, punctuation,
  // and all other ambiguous contexts.
  if(s==='何分'&&token.reading==='ナニブン'){
   const next=tokens[i+1];
   if(next&&(['間','前','後'].includes(next.surface_form)||['かかる','掛かる','待つ','経つ','過ぎる'].includes(next.basic_form))){
    text+='なんぷん';continue;
   }
  }
  if(token.reading&&token.reading!=='*'){
   const r=kana(token.reading);
   if(/\p{Script=Han}/u.test(r)){unknown.push(s);text+='〔'+s+'〕'}else text+=r;
  }else if(/\p{Script=Han}/u.test(s)){
   unknown.push(s);text+='〔'+s+'〕';
  }else text+=kana(s); // kana, symbols and Latin characters are retained, not guessed.
 }
 return {reading:text,unknown:Array.from(new Set(unknown)),numeric};
}
self.onmessage=async e=>{
 const {id,text}=e.data||{};
 if(!Number.isSafeInteger(id)||typeof text!=='string'||!text.trim()||text.length>4000)return;
 try{const t=await tokenizer();self.postMessage({id,...reading(t,text)})}
 catch{self.postMessage({id,error:'Không mở được từ điển hiragana. Hãy thử lại khi có kết nối.'})}
};
