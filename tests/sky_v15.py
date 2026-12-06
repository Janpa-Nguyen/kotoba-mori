from pathlib import Path
from playwright.sync_api import sync_playwright
import json,re,os
root=Path(__file__).resolve().parents[1]/'dist'
out=Path(os.environ.get('PREVIEW_DIR',str(root.parent/'sky-previews')));out.mkdir(exist_ok=True,parents=True)
html=(root/'index.html').read_text().replace('<link rel="stylesheet" href="style.css">','<style>'+ (root/'style.css').read_text()+'</style>')
html=re.sub(r'<script defer src="([^\"]+)"></script>','',html)
scripts=''.join('<script>'+ (root/name).read_text().replace('</script>','<\\/script>')+'</script>' for name in ['cards.js','stroke-data.js','strokes.js','mori.js','flow.js','v13.js','science-content.js','science-memory.js','science.js','app.js'])
errors=[]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 def mount(saved=None,viewport=None,reduced='no-preference',hash=''):
  ctx=b.new_context(viewport=viewport or {'width':1440,'height':1000},device_scale_factor=1,reduced_motion=reduced)
  pg=ctx.new_page();pg.set_default_timeout(5000);pg.on('pageerror',lambda e:errors.append(str(e)));pg.on('dialog',lambda d:d.accept())
  setup='<script>Object.defineProperty(window,"localStorage",{value:(()=>{const db='+json.dumps(saved or {})+';return {db,getItem:k=>db[k]??null,setItem:(k,v)=>db[k]=String(v),removeItem:k=>delete db[k]}})()});'+('location.hash='+json.dumps(hash)+';' if hash else '')+'</script>'
  pg.set_content(html.replace('<head>','<head>'+setup).replace('</body>',scripts+'</body>'),wait_until='load');pg.wait_for_selector('#view > *');return pg
 def tab(pg,t):pg.locator(f'.studio-tabs button[data-studio-tab="{t}"]').click()
 def go(pg,t):
  target=pg.locator(f'a[data-nav="{t}"]');
  if not target.is_visible():pg.locator('.km-legacy-nav summary').click()
  target.click();pg.wait_for_timeout(120)
 def shot(pg,name):pg.evaluate("window.scrollTo(0,0)");pg.wait_for_timeout(400);pg.screenshot(path=str(out/name),full_page=True)
 def select(pg,t,mode):
  pg.locator(f'button[data-studio-theme="{t}"]').click();pg.wait_for_timeout(330)
  assert pg.evaluate('document.documentElement.dataset.studioTheme')==t
  assert pg.evaluate('document.documentElement.dataset.theme')==mode
  assert pg.locator(f'button[data-studio-theme="{t}"]').get_attribute('aria-pressed')=='true'
  assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth')
  assert pg.evaluate('JSON.parse(localStorage.getItem("kotoba-mori-studio-settings")).theme')==t
  assert pg.evaluate('localStorage.getItem("kotoba-mori-theme")')==mode
 # Reproduce the reported v14 state: Sora paired with dark mode.
 old={'kotoba-mori-theme':'dark','kotoba-mori-studio-settings':json.dumps({'theme':'sora','font':'serif','size':'normal','motion':'full'})}
 pg=mount(old);assert pg.evaluate('document.documentElement.dataset.theme')=='light';assert pg.evaluate('data.cards.length')==142
 assert pg.locator('#notice').is_hidden();shot(pg,'01-sora-dashboard.png')
 go(pg,'studio');tab(pg,'themes');shot(pg,'02-sora-theme-studio.png')
 # Keep the data unchanged by appearance settings.
 before=pg.evaluate('JSON.stringify(data)')
 for theme,mode in [('akatsuki','light'),('yugure','light'),('tsukiyo','dark'),('sora','light')]:
  select(pg,theme,mode)
  if theme!='sora':
   shot(pg,f'{theme}-studio.png');go(pg,'home');shot(pg,f'{theme}-dashboard.png');go(pg,'studio');tab(pg,'themes')
 assert pg.evaluate('JSON.stringify(data)')==before
 # Manual mode is not overwritten by typography settings or reload.
 pg.locator('#theme-toggle').click();assert pg.evaluate('document.documentElement.dataset.theme')=='dark'
 pg.locator('#studio-font').select_option('sans');assert pg.evaluate('document.documentElement.dataset.theme')=='dark'
 saved=pg.evaluate('localStorage.db');pg.close();pg=mount(saved,hash='studio');assert pg.evaluate('document.documentElement.dataset.theme')=='dark';tab(pg,'themes');select(pg,'sora','light')
 pg.locator('#studio-ambient').select_option('static');assert pg.evaluate('getComputedStyle(document.body,"::before").animationName')=='none'
 pg.locator('#studio-ambient').select_option('off');assert pg.evaluate('getComputedStyle(document.body,"::before").display')=='none'
 pg.locator('#studio-ambient').select_option('on');assert pg.evaluate('getComputedStyle(document.body,"::before").animationName')=='sky-drift-right'
 pg.locator('#studio-motion').select_option('reduce');assert pg.evaluate('getComputedStyle(document.body,"::before").animationName')=='none'
 pg.locator('#studio-motion').select_option('full');assert pg.evaluate('getComputedStyle(document.body,"::before").animationName')=='sky-drift-right'
 pg.locator('#studio-font').select_option('serif');tab(pg,'adaptive');pg.locator('#studio-deck').select_option('n5');pg.locator('#studio-size').select_option(label='10');pg.locator('[data-studio-start="adaptive"]').click();shot(pg,'03-sora-adaptive.png');go(pg,'flow');shot(pg,'04-sora-learning-flow.png');go(pg,'review');pg.locator('#review-deck').select_option('n5');pg.locator('#reveal').click();shot(pg,'05-sora-flashcard.png')
 # Non-sky themes must not display sky layers.
 go(pg,'studio');tab(pg,'themes');select(pg,'mori','light');assert pg.evaluate('getComputedStyle(document.body,"::before").content')=='none';select(pg,'sora','light')
 saved=pg.evaluate('localStorage.db');pg.close()
 pg=mount({k:v for k,v in saved.items() if k!='kotoba-mori-v1'},{'width':390,'height':844},'reduce','studio');tab(pg,'themes');assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth');assert pg.evaluate('getComputedStyle(document.body,"::before").animationName')=='none';shot(pg,'06-mobile-studio.png');go(pg,'home');assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth');shot(pg,'07-mobile-dashboard.png')
 assert not errors,errors
 print('PASS v14 dark-Sora migration, four theme defaults, actual click selection, manual mode persistence, motion and ambient controls, learning views, classic theme isolation, mobile layout; no JS errors')
 b.close()
