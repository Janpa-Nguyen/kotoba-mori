from pathlib import Path
from playwright.sync_api import sync_playwright
import json,re,os
root=Path(__file__).resolve().parents[1]/'dist';out=Path(os.environ.get('PREVIEW_DIR','/mnt/data/km_v20_previews'));out.mkdir(exist_ok=True,parents=True)
html=(root/'index.html').read_text().replace('<link rel="stylesheet" href="style.css">','<style>'+ (root/'style.css').read_text()+'</style>')
html=re.sub(r'<script defer src="([^"]+)"></script>','',html)
scripts=''.join('<script>'+ (root/name).read_text().replace('</script>','<\\/script>')+'</script>' for name in ['cards.js','stroke-data.js','strokes.js','mori.js','flow.js','v13.js','science-content.js','science-memory.js','science.js','app.js'])
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage']);errors=[]
 def mount(saved=None,hash='',viewport=None):
  ctx=b.new_context(viewport=viewport or {'width':1440,'height':1000},device_scale_factor=1,reduced_motion='reduce');pg=ctx.new_page();pg.set_default_timeout(3500);pg.on('pageerror',lambda e:(errors.append(str(e)),print('PAGEERROR',e,flush=True)));pg.on('dialog',lambda d:d.accept());setup='<script>Object.defineProperty(window,"localStorage",{value:(()=>{const db='+json.dumps(saved or {})+';return {db,getItem:k=>db[k]??null,setItem:(k,v)=>db[k]=String(v),removeItem:k=>delete db[k]}})()});'+('location.hash='+json.dumps(hash)+';' if hash else '')+'</script>';pg.set_content(html.replace('<head>','<head>'+setup).replace('</body>',scripts+'</body>'),wait_until='load');pg.wait_for_selector('#view > *');return pg
 def click(sel):pg.locator(sel).first.click()
 def fast(sel):pg.locator(sel).first.evaluate('(e)=>e.click()')
 def go(h):pg.evaluate('(h)=>location.hash=h',h);pg.wait_for_timeout(120)
 def shot(name):pg.evaluate('scrollTo(0,0)');pg.wait_for_timeout(120);pg.screenshot(path=str(out/name),full_page=True,animations='disabled')
 def run():return pg.evaluate('kmRun()')
 def valid():assert pg.evaluate('kmValidRun(kmRun(),data.cards)');assert pg.evaluate('JSON.stringify(parseBackup(localStorage.getItem(storageKey)).science.run)===JSON.stringify(kmRun())')
 def grade(ok=True):
  q=pg.evaluate('(()=>{let t=kmRun().queue[kmRun().index];return kmQuestion(kmCard(t.id),t.mode)})()')
  if q['accepted']:
   pg.locator('#km-answer').fill(q['accepted'][0] if ok else 'zzzz incorrect');fast('#km-answer-form button')
  else:fast('[data-km-reveal]');fast('[data-km-grade="3"]' if ok else '[data-km-grade="1"]')
  assert run()['feedback']['ok']==ok
 def advance():fast('[data-km-next]')
 pg=mount();assert pg.evaluate('data.cards.length')==142;assert pg.evaluate('document.documentElement.dataset.studioTheme')=='sora';shot('01-today.png')
 # Select N5, set group to 10, make sure persisted settings and stable shuffled queue.
 pg.evaluate('kmPref({decks:["n5"],newLimit:10,reviewLimit:20});kmRenderHome()');shot('02-plan.png');click('[data-km-start]');pg.wait_for_selector('.km-preview');assert run()['phase']=='intro' and len(run()['intro'])==10;valid();shot('03-intro.png');advance();assert pg.locator('[data-study-history="science"]').is_enabled();before=pg.evaluate('JSON.stringify(data)');click('[data-study-history="science"]');assert pg.locator('#study-history-dialog').evaluate('(d)=>d.open');click('#history-close');assert pg.evaluate('JSON.stringify(data)')==before
 for _ in range(9):advance()
 assert run()['phase']=='learn';shot('04-active-recall.png');assert pg.locator('.quiz-option').count()==0
 first=run()['queue'][0];grade(False);assert run()['queue'][4]['id']==first['id'] and run()['queue'][4]['repeat']==1;assert pg.evaluate('(id)=>kmMemory(kmCard(id)).needsReview',first['id']);shot('05-feedback.png');valid();saved=pg.evaluate('localStorage.db');state=run();count=pg.evaluate('kmState().events.length');pg.close();pg=mount(saved,'learn');assert run()==state and pg.evaluate('kmState().events.length')==count;advance()
 while run()['phase']=='learn':
  s=run();i=s['index'];t=s['queue'][i];grade(not(t['id']==first['id'] and t['repeat']==1));
  if t['id']==first['id'] and t['repeat']==1:assert run()['queue'][min(i+7,len(run()['queue'])-1)]['id']==first['id']
  advance()
 assert run()['phase']=='context';shot('06-context-reading.png');scene=pg.evaluate('kmScenes.find(c=>c.id===kmRun().contextId)');pg.locator('#km-context-answer').fill(scene['ra'][0]);click('#km-context-form button');assert run()['contextFeedback']['ok'];click('[data-km-context-next]');shot('07-context-listening.png');assert pg.locator('#km-context-form button').is_disabled();click('[data-km-context-skip]');assert run()['contextFeedback']['skipped'];click('[data-km-context-next]');pg.locator('#km-context-answer').fill(scene['ga'][0]);click('#km-context-form button');assert run()['contextFeedback']['ok'];click('[data-km-context-next]');pg.locator('#km-output-text').fill('日本語を勉強します。');click('[data-km-context-reveal]');shot('08-context-output.png');click('[data-km-context-self="1"]');click('[data-km-context-self="1"]');click('[data-km-context-finish]');assert run()['phase']=='test' and len(run()['queue'])==10;shot('09-checkpoint.png');
 while run()['phase']=='test':grade(run()['index']!=0);advance()
 assert run()['phase']=='done' and len(run()['testResults'])==10;valid();shot('10-results.png');assert pg.evaluate('kmState().sessions.length')==1;go('progress');shot('11-progress.png');assert 'Chưa đo' in pg.locator('#view').inner_text();print('PASS full study loop, 3/6, persisted run, context, test, data-only history',flush=True)
 # Due / FSRS model, no inflation on same day, objective retention evidence and choices.
 assert pg.evaluate('(()=>{let c=initialData().cards.find(c=>c.deck==="n5");let base={...initialData(),cards:[c]};let t=1700000000000;let r={id:c.id,mode:"meaning",ok:true,evidence:"typed"};let a=kmRecord(base,[r],"unit",t);let due=a.cards[0].due;let same=kmRecord(a,[r],"unit",t+5000);if(same.cards[0].due!==due)return false;let old=kmRecord(same,[r],"unit",t+8*KM_DAY);if(old.science.events.at(-1).delayed!==7)return false;let long=kmRecord(old,[r],"unit",t+40*KM_DAY);if(long.science.events.at(-1).delayed!==30)return false;let choice=kmRecord(long,[{id:c.id,mode:"choice",ok:true}],"unit",t+41*KM_DAY);if(choice.cards[0].due!==long.cards[0].due)return false;let bad=kmRecord(choice,[{id:c.id,mode:"choice",ok:false}],"unit",t+42*KM_DAY);if(bad.cards[0].due!==t+42*KM_DAY||!kmMemory(bad.cards[0]).needsReview)return false;let touch=kmTouch(long,[c.id],t+46*KM_DAY),next=kmRecord(touch,[r],"unit",t+47*KM_DAY);return next.science.events.at(-1).delayed===0})()')
 assert pg.evaluate('(()=>{let m=kmFSRS(null,3,1000);return Math.abs(m.stability-3.7145)<1e-10&&m.interval===4*KM_DAY&&Math.abs(m.difficulty-5.1618)<1e-10&&Math.abs((1+19/81)**-.5-.9)<1e-10})()');print('PASS FSRS formula fixture, due & recognition policy, 7/30 data, exposure',flush=True)
 # Legacy backup roundtrip: do not change existing dates / metadata on loading.
 legacy=pg.evaluate('initialData()');legacy['cards'][0].update({'reviews':3,'due':12345678,'interval':86400000,'moriRating':2});legacy['history']['2026-12-01']=3
 assert pg.evaluate('(x)=>{const a=parseBackup(JSON.stringify(x));return a.cards[0].due===x.cards[0].due&&a.cards[0].reviews===3&&a.history["2026-12-01"]===3&&!a.science}',legacy)
 assert pg.evaluate('(()=>{const c=kmCard(kmRun().ids[0]);const m=kmMemory(c);const k=kmAvailable(c).find(k=>m.skills[k]?.correct>0);if(!k)return true;const copy={...c,km20:{...m,lastExposure:Date.now()-8*KM_DAY}};return !!kmRetentionMode(copy)&&!kmRetentionMode(c)})()')
 # Test selection and actual delayed assessment from a deterministic simulated old answer.
 pg.evaluate('(()=>{const c=data.cards.find(c=>c.deck==="n5"),now=Date.now()-8*KM_DAY;let x=kmRecord(data,[{id:c.id,mode:"meaning",ok:true,evidence:"typed"}],"fixture",now);x.cards=x.cards.map(t=>t.id===c.id?{...t,km20:{...t.km20,lastExposure:now}}:t);commit(x);kmPref({decks:["n5"]});kmRenderProgress()})()');assert pg.locator('[data-km-retention]').is_enabled();click('[data-km-retention]');pg.wait_for_selector('#km-answer');assert run()['kind']=='retention' and run()['phase']=='test';grade(True);assert pg.evaluate('kmState().events.at(-1).delayed')==7;advance();assert run()['phase']=='done';print('PASS targeted retention assessment after simulated 8-day gap',flush=True)
 old=pg.evaluate('localStorage.db');pg.close();pg=mount(old,'home',{'width':390,'height':844});shot('12-mobile-today.png');assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth');go('progress');shot('13-mobile-progress.png');assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth');go('context');shot('14-mobile-context.png');assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth');go('settings');shot('15-methods.png');assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth');assert not errors,errors;print('ALL V20 TESTS PASSED',flush=True);b.close()
