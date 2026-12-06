/* Real Chromium SW lifecycle tests with in-memory versioned HTTP fixtures. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const crypto=require('node:crypto');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.join(__dirname,'..','dist');
const source=fs.readFileSync(path.join(root,'sw.js'),'utf8');
const names=JSON.parse(source.match(/const FILES=(\[.*?\]);/)[1].replaceAll("'",'"'));
function release(version){
  const assets=Object.fromEntries(names.map(n=>[n,fs.readFileSync(path.join(root,n))]));
  assets['index.html']=Buffer.from(assets['index.html'].toString().replace('</head>',`<meta name="test-version" content="${version}"></head>`));
  const hashes=Object.fromEntries(names.map(n=>[n,crypto.createHash('sha256').update(assets[n]).digest('hex')]));
  assets['sw.js']=Buffer.from(source.replace(/const VERSION='[^']*';/,`const VERSION='${version}';`).replace('const ASSET_HASHES=null;',`const ASSET_HASHES=${JSON.stringify(hashes)};`));
  return assets;
}
module.exports=async function run(browser){
  let assets=release('one'),corrupt=false;
  const types={'.js':'application/javascript','.html':'text/html; charset=utf-8','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
  const server=http.createServer((req,res)=>{
    const pathname=new URL(req.url,'http://localhost').pathname;
    const name=pathname.replace(/^\/kotoba-mori\//,'')||'index.html';
    if(!pathname.startsWith('/kotoba-mori/')||!assets[name]){res.writeHead(404);res.end();return;}
    res.writeHead(200,{'Content-Type':types[path.extname(name)]||'text/plain','Cache-Control':'no-store'});
    res.end(corrupt&&name==='cards.js'?Buffer.from('BROKEN'):assets[name]);
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const url=`http://127.0.0.1:${server.address().port}/kotoba-mori/`;
  const context=await browser.newContext();
  const p=await context.newPage();
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  const version=()=>p.locator('meta[name="test-version"]').getAttribute('content');
  try{
    await p.goto(url);
    await p.evaluate(()=>navigator.serviceWorker.ready);
    await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await p.reload();
    assert.equal(await version(),'one');
    await p.evaluate(async()=>{await caches.open('unrelated-app');localStorage.setItem('update-test','keep');});
    // Use real app state, including a persisted unfinished study session.
    await p.locator('[data-km-start]').first().click();
    const baseline=await p.evaluate(()=>localStorage.getItem('kotoba-mori-v1'));
    assert.ok(baseline,'study state must persist');
    await p.evaluate(()=>{window.testUnsent='do not reload';});
    assets=release('two');
    await p.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update();});
    await p.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting);
    await p.locator('#km-update-notice button').waitFor();
    assert.equal(await version(),'one');
    assert.equal(await p.evaluate(()=>window.testUnsent),'do not reload');
    await p.reload();
    assert.equal(await version(),'one','refresh while worker waiting must stay coherent');
    const other=await context.newPage();await other.goto(url);
    p.on('dialog',d=>d.accept());
    const refusal=p.waitForEvent('dialog',{predicate:d=>d.type()==='alert'});
    await p.locator('#km-update-notice button').click();await refusal;
    assert.equal(await version(),'one','other tab prevents replacement');
    await other.close();
    await p.locator('#km-update-notice button').click();
    await p.waitForFunction(()=>document.querySelector('meta[name="test-version"]').content==='two');
    assert.equal(await p.evaluate(()=>localStorage.getItem('kotoba-mori-v1')),baseline,'study data survives activation');
    assert.equal(await p.evaluate(()=>localStorage.getItem('update-test')),'keep');
    assert.ok(await p.evaluate(()=>caches.has('unrelated-app')));
    await context.setOffline(true);await p.reload();
    assert.equal(await version(),'two','full application reloads offline');
    assert.equal(await p.evaluate(()=>localStorage.getItem('kotoba-mori-v1')),baseline);
    await context.setOffline(false);
    assets=release('three');corrupt=true;
    await p.evaluate(async()=>{
      const r=await navigator.serviceWorker.getRegistration();
      window.badUpdateDone=new Promise(resolve=>r.addEventListener('updatefound',()=>{const w=r.installing;w.addEventListener('statechange',()=>{if(w.state==='redundant')resolve(true);});},{once:true}));
      await r.update();
    });
    await p.evaluate(()=>window.badUpdateDone);
    assert.equal(await p.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting),false);
    await p.reload();assert.equal(await version(),'two','mismatched release cannot replace cache');
    assert.deepEqual(errors,[]);
    console.log('PASS PWA: coherent two-release update; pending-study preservation; multi-tab refusal; explicit activation; offline; checksum failure; unrelated cache preservation');
  }finally{await context.close();await new Promise(r=>server.close(r));}
};
if(require.main===module){(async()=>{const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});try{await module.exports(browser);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});}
