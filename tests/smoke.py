from pathlib import Path
from playwright.sync_api import sync_playwright
import json,re,sys,os
root=Path(__file__).resolve().parents[1]/'dist';preview=root.parent/'test-previews';preview.mkdir(exist_ok=True)
html=(root/'index.html').read_text().replace('<link rel="stylesheet" href="style.css">','<style>'+ (root/'style.css').read_text()+'</style>')
html=re.sub(r'<script defer src="([^\"]+)"></script>','',html)
scripts=''.join('<script>'+ (root/name).read_text().replace('</script>','<\\/script>')+'</script>' for name in ['cards.js','stroke-data.js','strokes.js','mori.js','flow.js','v13.js','science-content.js','science-memory.js','science.js','app.js'])
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage']);ctx=b.new_context(viewport={'width':1440,'height':1050},device_scale_factor=1,reduced_motion='reduce');errors=[]
 def mount(saved={},hash=''):
  pg=ctx.new_page();pg.set_default_timeout(4000);pg.on('pageerror',lambda e:(errors.append(str(e)),print('PAGEERROR',e,flush=True)));pg.on('dialog',lambda d:d.accept());setup='<script>Object.defineProperty(window,"localStorage",{value:(()=>{const db='+json.dumps(saved)+';return {db,getItem:k=>db[k]??null,setItem:(k,v)=>db[k]=String(v),removeItem:k=>delete db[k]}})()});'+ ('location.hash='+json.dumps(hash)+';' if hash else '')+'</script>';pg.set_content(html.replace('<head>','<head>'+setup).replace('</body>',scripts+'</body>'),wait_until='load');pg.wait_for_selector('#view > *');return pg
 def go(h):pg.evaluate('(h)=>location.hash=h',h);pg.wait_for_timeout(100)
 def click(sel):
  if 'data-nav=' in sel and not pg.locator(sel).first.is_visible():pg.locator('.km-legacy-nav summary').click()
  pg.locator(sel).first.click()
 def fast(sel):pg.locator(sel).first.evaluate('(e)=>e.click()')
 def shot(name):pg.screenshot(path=str(preview/name),full_page=True,animations='disabled')
 def tab(t):click('[data-studio-tab="'+t+'"]')
 def run():return pg.evaluate('studioRun()')
 def verify():assert pg.evaluate('studioValidRun(studioRun(),data.cards)');assert pg.evaluate('JSON.stringify(parseBackup(localStorage.getItem(storageKey)).studio.run)===JSON.stringify(studioRun())')
 def grade(ok=True,wrong=False):
  s=run();t=s['queue'][s['index']];
  if not ok:
   if wrong and len(t['options'])>1:
    k=next((i for i,o in enumerate(t['options']) if o not in t['accepted']),None); assert k is not None;fast('[data-studio-option="%s"]'%k)
   else:fast('[data-studio-skip]')
  elif t['options']:fast('[data-studio-option="%s"]'%t['options'].index(t['accepted'][0]))
  else:pg.locator('#studio-answer').fill(t['accepted'][0]);fast('#studio-answer-form button')
  assert run()['feedback']['ok']==ok
 def advance():fast('[data-studio-next]')
 pg=mount();assert pg.evaluate('data.cards.length')==142;shot('01-dashboard.png');click('[data-nav="studio"]');pg.wait_for_selector('.studio-plan');pg.locator('#studio-deck').select_option('n5');pg.locator('#studio-size').select_option(label='10');shot('02-adaptive-setup.png');click('[data-studio-start="adaptive"]');verify();shot('03-adaptive-question.png');assert len(run()['queue'])==10;grade(False,True);verify();assert len(run()['queue'])==11;assert run()['queue'][4]['id']==run()['queue'][0]['id'];assert run()['queue'][4]['mode']!=run()['queue'][0]['mode'];shot('04-repeat-feedback.png');before=pg.evaluate('studioState().events.length');state=run();saved=pg.evaluate('localStorage.db');pg.close();pg=mount(saved,'studio');assert run()==state;assert pg.evaluate('studioState().events.length')==before;verify();advance();
 while run()['index']<len(run()['queue']):grade();advance()
 click('[data-studio-phase]');assert run()['phase']=='test';assert len(run()['queue'])==10;shot('05-full-test.png');
 while run()['index']<len(run()['queue']):grade(run()['index']!=0);advance()
 click('[data-studio-phase]');verify();assert run()['phase']=='done' and len(run()['test'])==10 and len(pg.evaluate('studioState().sessions'))==1;shot('06-checkpoint.png');tab('errors');assert pg.locator('[data-studio-detail]').count()>=1;assert pg.locator('[data-studio-pair]').count()>=1;click('[data-studio-pair]');click('[data-studio-conf-answer]');shot('07-error-notebook.png');tab('analytics');shot('08-analytics.png');tab('toolkit');pg.locator('#studio-query').fill('truong hoc');assert '学校' in pg.locator('#studio-dictionary-results').inner_text();shot('09-dictionary.png');click('[data-toolkit-tab="kanji"]');pg.locator('#studio-kanji').select_option('木');shot('10-kanji-explorer.png');click('[data-studio-kanji="休"]');assert '休' in pg.locator('.studio-kanji-center').inner_text();click('[data-studio-write="休"]');assert pg.locator('#stroke-dialog').evaluate('(d)=>d.open');click('#close-strokes');click('[data-toolkit-tab="sentence"]');
 for i in range(5):fast('[data-studio-sentence-add="%d"]'%i)
 click('[data-studio-sentence-check]');assert pg.evaluate('studioSentenceFeedback')==True;shot('11-sentence-builder.png');tab('themes');click('[data-studio-theme="sakura"]');assert pg.evaluate('document.documentElement.dataset.studioTheme')=='sakura';shot('12-theme-studio.png');click('[data-studio-theme="midnight"]');assert pg.evaluate('document.documentElement.dataset.theme')=='dark';shot('13-midnight.png');tab('backup');pg.locator('#studio-deck').select_option('n5');pg.locator('#studio-tsv').fill('水\tみず\tnước\n森\tもり\trừng\n森\tもり\trừng\nbad');click('[data-studio-preview]');assert '1 thẻ mới · 2 trùng · 1 lỗi' in pg.locator('.studio-import-preview').inner_text();shot('14-smart-import.png');click('[data-studio-merge]');assert pg.evaluate('data.cards.length')==143;assert pg.evaluate('data.cards.find(c=>c.jp==="森").reviews')==0;print('PASS adaptive, error notebook, toolkit, analytics, themes, import',flush=True)
 go('flow');pg.locator('[name="flow-deck"][value="n5"]').check();click('[data-flow-start]');n=pg.evaluate('data.learningFlow.ids.length');assert n==31
 for _ in range(n):fast('[data-flow-explore]')
 fast('[data-flow-stage-next]');
 for i in range(n):fast('[data-flow-reveal]');fast('[data-flow-rating="%d"]'%(0 if i==0 else 2))
 fast('[data-flow-stage-next]');assert pg.evaluate('validLearningFlow(data.learningFlow)');
 def flow_grade(ok=True):
  t=pg.evaluate('(()=>{const s=data.learningFlow;return s.queues[s.stage][s.index]})()');
  if not ok:fast('[data-flow-skip]')
  elif t['options']:fast('[data-flow-option="%d"]'%t['options'].index(t['accepted'][0]))
  else:pg.locator('#flow-typing-answer').fill(t['accepted'][0]);fast('#flow-typing-form button')
  assert pg.evaluate('data.learningFlow.feedback.ok')==ok;fast('[data-flow-next]')
 for i in range(n):flow_grade(i!=0)
 fast('[data-flow-stage-next]');weak=pg.evaluate('data.learningFlow.queues[3].length');assert weak>=1
 for _ in range(weak):flow_grade()
 fast('[data-flow-stage-next]');assert pg.evaluate('data.learningFlow.queues[4].length')==n;shot('15-learning-flow-v13.png')
 for _ in range(n):flow_grade()
 fast('[data-flow-stage-next]');assert pg.evaluate('data.learningFlow.stage')==5;assert pg.evaluate('validLearningFlow(data.learningFlow)');assert pg.evaluate('studioState().sessions.at(-1).kind')=='flow';assert pg.evaluate('data.cards.every(c=>c.reviews===0)');print('PASS flow all 5 stages and legacy review count preserved',flush=True)
 go('practice');pg.locator('#practice-deck').select_option('n5');click('[data-mode="smart"]');click('[data-practice-start]');q=pg.evaluate('practiceSession.questions[0]');assert q['mode'] in ['choice','reverse','reading','production'];
 if q['options']:fast('[data-option="%d"]'%q['options'].index(q['accepted'][0]))
 else:pg.locator('#typing-answer').fill(q['accepted'][0]);fast('#typing-form button')
 assert pg.evaluate('practiceSession.feedback.ok');assert pg.evaluate('studioState().events.at(-1).source')=='practice';go('review');pg.locator('#review-deck').select_option('kana');click('#reveal');click('[data-rate="0"]') if pg.locator('[data-rate="0"]').count() else fast('[data-grade="0"]');assert pg.evaluate('data.cards.some(c=>c.practiceAfter!==undefined)');print('PASS legacy practice and flashcard',flush=True)
 go('studio');tab('adaptive');pg.evaluate('studioRunKind="setup";renderStudio()');pg.locator('#studio-deck').select_option('n5');click('[data-studio-start="diagnostic"]');go('classic');assert pg.locator('#studio-island').is_visible();shot('16-dynamic-island.png');saved=pg.evaluate('localStorage.db');pg.close();pg=mount(saved,'studio');pg.set_viewport_size({'width':390,'height':844});pg.wait_for_timeout(100);shot('17-mobile-study.png');assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth');tab('errors');assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth');shot('18-mobile-errors.png');tab('themes');assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth');shot('19-mobile-themes.png');
 old=pg.evaluate('initialData()');old['cards'][0]['reviews']=3;old['cards'][0]['due']=123;assert pg.evaluate('(x)=>{let d=parseBackup(JSON.stringify(x));return d.cards[0].reviews===3&&d.cards[0].due===123&&d.cards.length===142}',old);assert not errors,errors;print('ALL CHECKS PASSED',flush=True);b.close()
