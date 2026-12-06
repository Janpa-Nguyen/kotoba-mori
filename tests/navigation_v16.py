from pathlib import Path
from playwright.sync_api import sync_playwright
import json,re,os
root=Path(__file__).resolve().parents[1]/'dist'
out=Path(os.environ.get('PREVIEW_DIR',str(root.parent/'regression-nav-previews')));out.mkdir(exist_ok=True,parents=True)
html=(root/'index.html').read_text().replace('<link rel="stylesheet" href="style.css">','<style>'+ (root/'style.css').read_text()+'</style>')
html=re.sub(r'<script defer src="([^\"]+)"></script>','',html)
scripts=''.join('<script>'+ (root/name).read_text().replace('</script>','<\\/script>')+'</script>' for name in ['cards.js','stroke-data.js','strokes.js','mori.js','flow.js','v13.js','science-content.js','science-memory.js','science.js','app.js'])
errors=[]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 ctx=b.new_context(viewport={'width':1440,'height':1000},device_scale_factor=1,reduced_motion='reduce')
 def mount(saved=None,hash=''):
  pg=ctx.new_page();pg.set_default_timeout(4000);pg.on('pageerror',lambda e:errors.append(str(e)));pg.on('dialog',lambda d:d.accept())
  cfg={'kotoba-mori-studio-settings':json.dumps({'theme':'sora','font':'serif','size':'normal','motion':'reduce','appearanceVersion':15}),'kotoba-mori-theme':'light',**(saved or {})}
  setup='<script>Object.defineProperty(window,"localStorage",{value:(()=>{const db='+json.dumps(cfg)+';return {db,getItem:k=>db[k]??null,setItem:(k,v)=>db[k]=String(v),removeItem:k=>delete db[k]}})()});'+('location.hash='+json.dumps(hash)+';' if hash else '')+'</script>'
  pg.set_content(html.replace('<head>','<head>'+setup).replace('</body>',scripts+'</body>'),wait_until='load');pg.wait_for_selector('#view > *');return pg
 def click(s):pg.locator(s).first.click()
 def fast(s):pg.locator(s).first.evaluate('(el)=>el.click()')
 def ev(s):return pg.evaluate(s)
 def go(t):
  target=pg.locator('a[data-nav="'+t+'"]');
  if not target.is_visible():pg.locator('.km-legacy-nav summary').click()
  target.click();pg.wait_for_timeout(100)
 def shot(name):pg.evaluate('window.scrollTo(0,0)');pg.screenshot(path=str(out/name),full_page=True,animations='disabled')
 def modal(source,id):
  state=ev('JSON.stringify(data)');click('[data-study-history="'+source+'"]');assert pg.locator('#study-history-dialog').is_visible();assert pg.locator('.history-glyph').inner_text()==ev('data.cards.find(c=>c.id==='+json.dumps(id)+').jp');assert ev('JSON.stringify(data)')==state
  click('#history-newer');assert not pg.locator('#study-history-dialog').is_visible();assert ev('JSON.stringify(data)')==state
 def rate(n):click('#reveal');click('[data-rate="'+str(n)+'"]')
 pg=mount(hash='review');pg.locator('#review-deck').select_option('n5')
 assert pg.locator('#review-order').input_value()=='random';assert pg.locator('[data-study-history="review"]').is_disabled()
 # The order is randomized once per session, not every time it renders.
 order=ev('regularSession.order');original=ev('filteredCards().map(c=>c.id)');assert sorted(order)==sorted(original) and order!=original
 first=ev('currentCardId');assert first==order[0]
 click('#reveal');assert ev('regularSession.order')==order and ev('currentCardId')==first
 click('[data-rate="0"]');second=ev('currentCardId');assert second!=first
 # Reopening history must keep the active card, reveal state, progress, stats and review schedule.
 click('#reveal');before=ev('JSON.stringify(data)');active=ev('[currentCardId,answerShown,regularSession.grades.length]');shot('01-random-flashcard.png')
 click('[data-study-history="review"]');assert pg.locator('.history-glyph').inner_text()==ev('data.cards.find(c=>c.id==='+json.dumps(first)+').jp');assert 'Quên' in pg.locator('#study-history-position').inner_text();shot('02-previous-card.png');click('#history-newer');assert ev('JSON.stringify(data)')==before and ev('[currentCardId,answerShown,regularSession.grades.length]')==active
 click('[data-rate="2"]');rate(2);rate(2);assert ev('currentCardId')==first,'3 other cards before repeat'
 rate(1);seen=[]
 for _ in range(6):
  assert ev('currentCardId')!=first;seen.append(ev('currentCardId'));rate(2)
 assert ev('currentCardId')==first,'6 other cards before repeat'
 # Earlier occurrences are retained individually, even repeated ids.
 click('[data-study-history="review"]');assert pg.locator('#history-older').is_enabled();before=ev('JSON.stringify(data)');click('#history-older');click('#history-newer');pg.keyboard.press('Escape');assert ev('JSON.stringify(data)')==before
 print('PASS stable shuffle, read-only previous, exact 3/6 card spacing',flush=True)
 # Order switch: persist choice, do not alter data. Shuffle unrevealed remaining or retain revealed current.
 before=ev('JSON.stringify(data)');pg.locator('#review-order').select_option('ordered');assert ev('localStorage.getItem("kotoba-mori-review-order")')=='ordered';assert ev('JSON.stringify(data)')==before
 pg.locator('#review-order').select_option('random');old=ev('regularSession.order');click('[data-review-shuffle]');assert ev('regularSession.order')!=old;assert ev('JSON.stringify(data)')==before
 click('#reveal');cur=ev('currentCardId');click('[data-review-shuffle]');assert ev('currentCardId')==cur and ev('answerShown')
 # Mix and test queues preserve recorded answers and pending count.
 pg.locator('.mix summary').click();pg.locator('[name="mix-deck"][value="n5"]').check();pg.locator('[name="mix-deck"][value="kana"]').check();click('[data-mix-start]');fid=ev('currentCardId');click('#reveal');click('[data-mix-rate="done"]');before=ev('JSON.stringify(data)');q=ev('mixedSession.queue.slice()');modal('review',fid);assert ev('mixedSession.queue')==q and ev('JSON.stringify(data)')==before
 click('[data-mix-exit]');click('[data-test-start]');fid=ev('currentCardId');click('#reveal');click('[data-mix-rate="done"]');modal('review',fid)
 print('PASS order preference, shuffle remaining, mixed learning, test history',flush=True)
 # New Explore is shuffled. Resume a previous Flow session without changing queue/index.
 pg.close();pg=mount(hash='flow');pg.locator('[name="flow-deck"][value="n5"]').check();click('[data-flow-start]');s=ev('flowSession()');assert [t['id'] for t in s['queues'][0]]!=s['ids'];fid=s['queues'][0][0]['id'];click('[data-flow-explore]');modal('flow',fid);shot('03-learning-flow.png')
 saved=ev('localStorage.db');state=ev('JSON.stringify(flowSession())');pg.close();pg=mount(saved,'flow');assert ev('JSON.stringify(flowSession())')==state;modal('flow',fid)
 n=ev('flowSession().ids.length');
 for i in range(n-1):fast('[data-flow-explore]')
 click('[data-flow-stage-next]');fid=ev('flowSession().queues[1][0].id');click('[data-flow-reveal]');click('[data-flow-rating="2"]');modal('flow',fid)
 print('PASS randomized Explore, read-only previous, persisted Flow resume',flush=True)
 # Practice Lab quizzes already shuffle; preserve current unfinished question, including input text.
 go('practice');pg.locator('#practice-deck').select_option('n5');click('[data-mode="choice"]');click('[data-practice-start]');fid=ev('practiceSession.questions[0].id');click('[data-option="0"]');click('[data-practice-next]');modal('practice',fid);shot('04-practice-lab.png')
 # Adaptive group remains selected by priority, then randomized. History works after resume.
 go('studio');pg.locator('#studio-deck').select_option('n5');pg.locator('#studio-size').select_option(label='10');click('[data-studio-start="adaptive"]');fid=ev('studioRun().queue[0].id');click('[data-studio-skip]');click('[data-studio-next]');modal('studio',fid);shot('05-adaptive.png');saved=ev('localStorage.db');pg.close();pg=mount(saved,'studio');modal('studio',fid)
 print('PASS quiz and adaptive history, adaptive resume',flush=True)
 # Mobile: actual interaction and no horizontal overflow.
 go('review');pg.locator('#review-deck').select_option('n5');fid=ev('currentCardId');rate(2);pg.set_viewport_size({'width':390,'height':844});assert ev('document.documentElement.scrollWidth<=innerWidth');shot('06-mobile-review.png');click('[data-study-history="review"]');assert pg.locator('#study-history-dialog').is_visible();assert ev('document.documentElement.scrollWidth<=innerWidth');shot('07-mobile-previous.png');click('#history-newer');assert not errors,errors
 print('PASS mobile layout and modal; ALL V16 NAVIGATION TESTS PASSED',flush=True);b.close()
