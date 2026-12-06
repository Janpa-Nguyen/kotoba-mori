from pathlib import Path
from playwright.sync_api import sync_playwright
import json,re,os
root=Path(__file__).resolve().parents[1]/'dist'
out=root.parent/'test-previews-v14'; out.mkdir(exist_ok=True)
html=(root/'index.html').read_text().replace('<link rel="stylesheet" href="style.css">','<style>'+ (root/'style.css').read_text()+'</style>')
html=re.sub(r'<script defer src="([^"]+)"></script>','',html)
scripts=''.join('<script>'+ (root/name).read_text().replace('</script>','<\\/script>')+'</script>' for name in ['cards.js','stroke-data.js','strokes.js','mori.js','flow.js','v13.js','app.js'])

def mount(ctx,saved=None,hash=''):
    saved = saved or {}
    pg=ctx.new_page()
    pg.set_default_timeout(6000)
    pg.on('dialog', lambda d:d.accept())
    setup='<script>Object.defineProperty(window,"localStorage",{value:(()=>{const db='+json.dumps(saved)+';return {db,getItem:k=>db[k]??null,setItem:(k,v)=>db[k]=String(v),removeItem:k=>delete db[k]}})()});'+('location.hash='+json.dumps(hash)+';' if hash else '')+'</script>'
    pg.set_content(html.replace('<head>','<head>'+setup).replace('</body>',scripts+'</body>'), wait_until='load')
    pg.wait_for_selector('#view > *')
    return pg

def set_theme(pg, theme, dark=False):
    pg.evaluate('(args)=>{studioSettings.theme=args.theme; studioSettings.motion="full"; studioSettings.font="serif"; studioSettings.size="normal"; document.documentElement.dataset.theme=args.dark?"dark":"light"; applyTheme(args.dark?"dark":"light"); studioApplySettings(); renderStudio();}', {'theme': theme, 'dark': dark})
    pg.wait_for_timeout(150)

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), headless=True, args=['--no-sandbox','--disable-dev-shm-usage'])
    ctx=browser.new_context(viewport={'width':1440,'height':1080}, device_scale_factor=1, reduced_motion='no-preference')
    pg=mount(ctx)
    # hero on home with Sora
    pg.click('[data-nav="studio"]')
    pg.wait_for_selector('.studio-plan')
    pg.click('[data-studio-tab="themes"]')
    pg.wait_for_timeout(100)
    set_theme(pg, 'sora', False)
    pg.screenshot(path=str(out/'01-theme-sora.png'), full_page=True)
    set_theme(pg, 'akatsuki', False)
    pg.screenshot(path=str(out/'02-theme-akatsuki.png'), full_page=True)
    set_theme(pg, 'yugure', False)
    pg.screenshot(path=str(out/'03-theme-yugure.png'), full_page=True)
    set_theme(pg, 'tsukiyo', False)
    pg.screenshot(path=str(out/'04-theme-tsukiyo.png'), full_page=True)
    set_theme(pg, 'tsukiyo', True)
    pg.screenshot(path=str(out/'05-theme-tsukiyo-dark.png'), full_page=True)
    pg.click('[data-studio-tab="adaptive"]')
    pg.wait_for_timeout(100)
    pg.select_option('#studio-deck','n5')
    pg.select_option('#studio-size',label='10')
    pg.click('[data-studio-start="adaptive"]')
    pg.wait_for_timeout(150)
    pg.screenshot(path=str(out/'06-adaptive-tsukiyo-dark.png'), full_page=True)
    pg.evaluate('location.hash="home";')
    pg.wait_for_timeout(150)
    pg.screenshot(path=str(out/'07-home-tsukiyo-dark.png'), full_page=True)
    saved=pg.evaluate('localStorage.db')
    pg.close()
    mctx=browser.new_context(viewport={'width':390,'height':844}, device_scale_factor=2, reduced_motion='no-preference')
    mpg=mount(mctx, saved, 'studio')
    mpg.click('[data-studio-tab="themes"]')
    mpg.wait_for_timeout(150)
    mpg.screenshot(path=str(out/'08-mobile-themes.png'), full_page=True)
    browser.close()
