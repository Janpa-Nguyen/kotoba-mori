/* Optional email/password accounts. Study state is local and is never accessed here. */
(() => {
  'use strict';
  const script = document.currentScript;
  const id = (name) => document.getElementById(name);
  const dialog = id('km-account-dialog');
  const openButton = id('km-account-open');
  if (!dialog?.showModal || !openButton || !script?.src) return;
  const controls = id('km-auth-controls');
  const form = id('km-auth-form');
  const email = id('km-auth-email');
  const password = id('km-auth-password');
  const confirmation = id('km-auth-confirm');
  const message = id('km-auth-message');
  const submit = id('km-auth-submit');
  const retry = id('km-auth-retry');
  const out = id('km-auth-sign-out');
  const modeLinks = [...dialog.querySelectorAll('[data-km-auth-mode]')];
  const setup = globalThis.KOTOBA_MORI_AUTH_SETTINGS;
  const officialConfig = (v) => v && typeof v === 'object' && !Array.isArray(v) &&
    Object.keys(v).sort().join(',') === 'apiKey,appId,authDomain,projectId' &&
    typeof v.apiKey === 'string' && /^AIza[A-Za-z0-9_-]{35}$/.test(v.apiKey) &&
    typeof v.projectId === 'string' && /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(v.projectId) &&
    typeof v.appId === 'string' && /^1:\d{4,20}:web:[a-f0-9]{8,64}$/.test(v.appId) &&
    v.authDomain === v.projectId + '.firebaseapp.com';
  const secureOrigin = location.protocol === 'https:' ||
    (location.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(location.hostname));
  const modes = {login:'Đăng nhập',signup:'Tạo tài khoản',reset:'Đặt lại mật khẩu'};
  const noticeReset = 'Nếu email có tài khoản, bạn sẽ nhận được liên kết đặt lại mật khẩu. Hãy kiểm tra cả thư rác.';
  const noticeOffline = 'Đang ngoại tuyến. Hãy kết nối mạng để dùng tài khoản, hoặc tiếp tục học không cần đăng nhập.';
  let state = 'idle', mode = 'login', busy = false, client = null, currentUser = null;
  let lastResetAt = 0, initPromise = null;
  let unavailable = '';
  const say = (text='',kind='info') => {
    message.dataset.kind = kind;
    message.textContent = text;
  };
  const clearPasswords = () => { password.value = ''; confirmation.value = ''; };
  const online = () => navigator.onLine !== false;
  // Invalidate only the OCR declaration across explicit Firebase account transitions.
  // This random revision carries no identity; it also fences same-second re-login.
  function invalidateOcrDeclaration(){
    try{localStorage.removeItem('kotoba:ocr-declaration:v3')}catch{}
    try{localStorage.setItem('kotoba:ocr-declaration-session:v1',crypto.randomUUID())}
    catch{try{localStorage.removeItem('kotoba:ocr-declaration-session:v1')}catch{}}
  }
  // This version intentionally leaves the hosted method OFF until an owned tenant is verified.
  // Build-time only; never obtain the issuer, client or return URL from query strings or local storage.
  const namedConfig = null; /* KOTOBA_OWNED_AUTH0_SPA */
  const home = 'https://kotoba-mori.vercel.app/';
  const cfgOK = namedConfig && location.origin === new URL(home).origin &&
    /^([a-z0-9-]{1,63}\.){1,2}auth0\.com$/.test(namedConfig.domain) &&
    /^[A-Za-z0-9_-]{24,64}$/.test(namedConfig.clientId) &&
    /^[A-Za-z0-9_-]{1,100}$/.test(namedConfig.connection);
  const pendingKey = 'kotoba:managed:restore:1'; // Boolean hint only; never contains tokens or identity.
  let namedClientP, namedExpiryTimer, namedPrincipal=null, namedBusy=false, method='name', didCheck=false;
  let chooser,namedActions,otherMethod,goName,goSignup,info;
  const startURL = new URL(location.href);
  const ret = startURL.pathname==='/' && startURL.searchParams.get('km_login')==='1'
    && (startURL.searchParams.has('code') || startURL.searchParams.has('error'));
  if (ret) history.replaceState(history.state, '', startURL.pathname);
  function rememberActive(on) {try{if(on)sessionStorage.setItem(pendingKey,'1');else sessionStorage.removeItem(pendingKey);}catch{}}
  function hadNamed(){try{return sessionStorage.getItem(pendingKey)==='1';}catch{return false;}}
  const hosted = () => {
    if (!cfgOK) throw Error('not-enabled');
    return namedClientP ||= import('./km-auth0-sdk.js').then(({Auth0Client}) => new Auth0Client({
      domain:namedConfig.domain, clientId:namedConfig.clientId, cacheLocation:'memory',useRefreshTokens:false,
      useCookiesForTransactions:false, authorizeTimeoutInSeconds:8,httpTimeoutInSeconds:10,
      authorizationParams:{scope:'openid profile',redirect_uri:home+'?km_login=1', connection:namedConfig.connection}
    })).catch(e=>{namedClientP=null;throw e;});
  };
  function expireNamed() {
    clearTimeout(namedExpiryTimer);namedPrincipal=null;rememberActive(false);
  }
  async function validateNamed(){
    if(!namedPrincipal || namedBusy)return;
    const prior=namedPrincipal;
    try{
      const c=await hosted(), u=await c.getUser(),claims=await c.getIdTokenClaims();
      if(prior!==namedPrincipal)return;
      if(currentUser || !u || u.sub!==prior.sub || !claims || claims.sub!==prior.sub ||
          !Number.isFinite(claims.exp) || claims.exp*1000<=Date.now() || !await c.isAuthenticated())throw Error('expired');
    }catch{if(prior===namedPrincipal){expireNamed();say('Phiên đăng nhập bằng tên đã hết. Hãy đăng nhập lại.','info');render();}}
  }
  async function namedState() {
    if(!cfgOK || namedBusy || currentUser || (!ret && (!hadNamed() || didCheck)))return;
    if(didCheck)return;
    didCheck=true; namedBusy=true; render();
    try {
      const c=await hosted();
      if(ret) await c.handleRedirectCallback(startURL.href); else await c.checkSession();
      const u=await c.getUser(),claims=await c.getIdTokenClaims();
      if(!u || typeof u.sub!=='string' || !u.sub.startsWith('auth0|') || !(await c.isAuthenticated())) throw Error('session');
      if(currentUser || !claims || claims.sub!==u.sub || !Number.isFinite(claims.exp) || claims.exp*1000<=Date.now())throw Error('session');
      namedPrincipal={sub:u.sub,expires:claims.exp*1000,label:(typeof u.nickname==='string' && u.nickname.slice(0,90)) || 'Tài khoản tên đăng nhập'};
      clearTimeout(namedExpiryTimer);namedExpiryTimer=setTimeout(()=>void validateNamed(),Math.min(2147483000,Math.max(5,namedPrincipal.expires-Date.now()+100)));
      rememberActive(true);say('Đã đăng nhập bằng tên.','success');
    } catch { namedPrincipal=null;rememberActive(false);
      say(ret ? 'Không hoàn tất đăng nhập bằng tên. Vui lòng bắt đầu lại từ đây.' :
        'Vui lòng đăng nhập lại bằng tên. Tiến độ trên thiết bị vẫn còn.','error');
    } finally {namedBusy=false;render();}
  }
  async function namedGo(signup) {
    if(!cfgOK || namedBusy || busy || currentUser || namedPrincipal)return;
    if(!online()){say(noticeOffline,'error');return;}
    // Never send a locally typed password or email to a hosted provider.
    clearPasswords();email.value='';namedBusy=true;say('Đang chuyển tới trang tài khoản…');render();
    try {const c=await hosted();await c.loginWithRedirect({authorizationParams:{connection:namedConfig.connection,...(signup?{screen_hint:'signup'}:{})}});}
    catch {say('Không mở được trang tài khoản. Vui lòng thử lại khi có mạng.','error');}
    finally{namedBusy=false;render();}
  }
  if(cfgOK){
    chooser=document.createElement('div');chooser.className='km-auth-actions';
    namedActions=document.createElement('section');namedActions.id='km-auth-named';
    info=document.createElement('p');info.className='km-auth-note';
    info.textContent='Dùng tên đăng nhập và mật khẩu, không cần email. Hãy giữ mật khẩu vì tài khoản này không thể nhận liên kết đặt lại qua email.';
    namedActions.append(info); const actions=document.createElement('div');actions.className='km-auth-actions';namedActions.append(actions);
    const btn=(txt,fn,where,klass='quiet')=>{const b=document.createElement('button');b.type='button';b.className=klass;b.textContent=txt;b.addEventListener('click',fn);where.append(b);return b;};
    goName=btn('Đăng nhập bằng tên',()=>void namedGo(false),actions,'primary');
    goSignup=btn('Tạo tài khoản bằng tên',()=>void namedGo(true),actions);
    otherMethod=btn('Dùng email',()=>{if(busy||namedBusy)return;clearPasswords();email.value='';method=method==='name'?'email':'name';mode='login';say('');render();(method==='name'?goName:email).focus();},chooser);
    controls.prepend(namedActions,chooser);
  }
  function render() {
    const ready = state === 'ready';
    const signed = Boolean((ready && currentUser) || namedPrincipal);
    const namedUI = Boolean(cfgOK && method === 'name');
    const register = mode === 'signup';
    const reset = mode === 'reset';
    openButton.textContent = signed ? 'Tài khoản' : 'Đăng nhập';
    id('km-account-title').textContent = !ready || signed ? 'Tài khoản' : modes[mode];
    controls.setAttribute('aria-busy', String(busy || state === 'loading'));
    form.hidden = !ready || signed || namedUI || namedBusy;
    if(chooser){
      chooser.hidden=signed || state==='loading';namedActions.hidden=signed || !namedUI || state==='loading';
      goName.disabled=goSignup.disabled=busy||namedBusy||!online()||!ready;
      otherMethod.disabled=busy||namedBusy||!ready;
      otherMethod.textContent=method==='name'?'Dùng email thay vì tên đăng nhập':'Dùng tên đăng nhập thay vì email';
    }
    id('km-auth-links').hidden = form.hidden;
    id('km-auth-signed-in').hidden = !signed;
    id('km-auth-password-field').hidden = reset;
    id('km-auth-confirm-field').hidden = !register;
    const help = id('km-auth-form-help');
    help.hidden = !register && !reset;
    help.textContent = register
      ? 'Dùng ít nhất 6 ký tự. Bạn có thể học ngay sau khi tạo tài khoản.'
      : reset ? 'Hệ thống sẽ gửi liên kết nếu email có tài khoản.' : '';
    password.required = !reset;
    password.minLength = register ? 6 : 1;
    password.autocomplete = register ? 'new-password' : 'current-password';
    confirmation.required = register;
    confirmation.minLength = register ? 6 : 0;
    submit.textContent = busy ? 'Đang xử lý…' : (reset ? 'Gửi liên kết đặt lại' : modes[mode]);
    email.disabled = busy;
    password.disabled = busy || reset;
    confirmation.disabled = busy || !register;
    submit.disabled = busy || !online();
    for (const link of modeLinks) {
      link.hidden = link.dataset.kmAuthMode === mode || (reset && link.dataset.kmAuthMode === 'signup');
      link.disabled = busy;
    }
    id('km-auth-signed-email').textContent = signed ? (currentUser?.email || namedPrincipal?.label || 'Đã đăng nhập') : '';
    out.disabled = busy || namedBusy;
    retry.hidden = state !== 'error';
    retry.disabled = !online() || busy;
  }
  function errorText(error, action) {
    const code = error?.code;
    if (!online()) return noticeOffline;
    if (code === 'auth/network-request-failed') return action === 'signup'
      ? 'Chưa nhận được phản hồi tạo tài khoản. Nếu vừa đăng ký, hãy thử đăng nhập trước. Nếu chưa được, kiểm tra kết nối rồi thử lại.'
      : 'Không kết nối được dịch vụ tài khoản. Kiểm tra kết nối rồi thử lại.';
    if (code === 'auth/too-many-requests' || code === 'auth/quota-exceeded') return 'Có quá nhiều yêu cầu. Hãy đợi một lúc trước khi thử lại.';
    if (code === 'auth/weak-password' || code === 'auth/password-does-not-meet-requirements') return 'Mật khẩu chưa đạt yêu cầu. Hãy dùng ít nhất 6 ký tự.';
    if (code === 'auth/invalid-email') return 'Email chưa đúng định dạng.';
    if (action === 'login' && ['auth/invalid-credential','auth/wrong-password','auth/user-not-found','auth/user-disabled','auth/invalid-login-credentials'].includes(code)) return 'Không đăng nhập được với thông tin này. Kiểm tra email, mật khẩu hoặc dùng Quên mật khẩu.';
    if (action === 'signup' && code === 'auth/email-already-in-use') return 'Không tạo được tài khoản với email này. Nếu đã có tài khoản, hãy thử đăng nhập hoặc đặt lại mật khẩu.';
    if (['auth/operation-not-allowed','auth/invalid-api-key','auth/unauthorized-domain','auth/app-not-authorized'].includes(code)) return 'Dịch vụ tài khoản chưa sẵn sàng trên địa chỉ này.';
    return 'Chưa thực hiện được yêu cầu. Hãy thử lại sau.';
  }
  function setStateFromAuth() {
    currentUser = client.auth.currentUser;
    if(currentUser){expireNamed();}
  }
  async function connect() {
    if (state === 'ready' || state === 'disabled' || initPromise) return initPromise;
    if (!secureOrigin || new URL(script.src).origin !== location.origin) {
      state = 'disabled';
      unavailable = 'Tài khoản chỉ hoạt động trên website HTTPS. Bạn vẫn có thể học bình thường.';
      say(unavailable); render(); return;
    }
    if (!online()) { state = 'error'; say(noticeOffline); render(); return; }
    state = 'loading'; say('Đang kết nối dịch vụ tài khoản…'); render();
    initPromise = (async () => {
      let timer;
      try {
        // Restore the official same-origin Firebase session on page open.
        const timeout = new Promise((_, reject) => {timer = setTimeout(() => reject(new Error('auth init timeout')), 12000);});

        if (!client) {
          const conf = setup;
          if (!conf || Object.keys(conf).join(',') !== 'firebase') throw new Error('auth config invalid');
          if (conf.firebase === null) {
            state = 'disabled';
            unavailable = 'Bản này chưa bật tài khoản. Bạn vẫn có thể học bình thường.';
            say(unavailable); return;
          }
          if (!officialConfig(conf.firebase)) throw new Error('auth config invalid');
          const sdk = await Promise.race([import('./km-firebase-auth-persistent.js'), timeout]);
          if(typeof sdk.initializeKotobaPersistentAuth!=='function')throw new Error('auth sdk update required');
          const auth = await Promise.race([sdk.initializeKotobaPersistentAuth(conf.firebase),timeout]);
          auth.languageCode = 'vi';
          // Keep a single initialized Firebase client: do not create sessions on retries.
          client = {auth,sdk};
        }
        const {auth,sdk} = client;
        await Promise.race([auth.authStateReady(), timeout]);
        state = 'ready';
        setStateFromAuth();
        sdk.onAuthStateChanged(auth, () => {setStateFromAuth(); if (!busy) render();});
        say(online() ? '' : noticeOffline);

      } catch {
        state = 'error';
        say(client
          ? 'Phiên tài khoản chưa phản hồi. Hãy tải lại trang khi có mạng; tiến độ học vẫn lưu trên thiết bị.'
          : online() ? 'Chưa kết nối được tài khoản. Thử lại hoặc tải lại trang khi có mạng.' : noticeOffline,'error');
      } finally {
        clearTimeout(timer); render();
        if (dialog.open && state === 'ready' && !currentUser && !namedPrincipal && online()) (cfgOK && method==='name'?goName:email).focus();
      }
    })();
    try { await initPromise; } finally { initPromise = null; }
  }
  function announceResume() {
    if (busy || state === 'loading') return;
    if (state === 'disabled') say(unavailable);
    else if (!online()) say(noticeOffline);
    else if (state === 'error') say('Chưa kết nối được tài khoản. Bạn có thể thử kết nối lại.');
  }
  function selectMode(next) {
    if (busy || state !== 'ready' || currentUser || !modes[next]) return;
    mode = next; clearPasswords(); say(online() ? '' : noticeOffline);
    render(); email.focus();
  }
  async function perform(action, work, network = true) {
    if (busy || state !== 'ready' || !client) return;
    if (network && !online()) {say(noticeOffline,'error'); render(); return;}
    const previousFocus = document.activeElement;
    busy = true; say('Đang xử lý…'); render();
    try { await work(client); }
    catch (error) { say(errorText(error,action),'error'); }
    finally {
      setStateFromAuth(); busy = false; render();
      if (dialog.open && (!document.activeElement || !dialog.contains(document.activeElement) || previousFocus?.hidden || previousFocus?.closest('[hidden]'))) {
        (currentUser ? out : email).focus();
      }
    }
  }
  openButton.disabled = false;
  openButton.addEventListener('click', () => {
    if (dialog.open) return;
    dialog.showModal();
    announceResume(); render();
    if (state === 'ready' && !currentUser && !namedPrincipal) (cfgOK && method==='name'?goName:email).focus();
    if(namedPrincipal)void validateNamed();
    if (state === 'idle') void connect().then(()=>{if(state==='ready')return namedState();});
    else if(state==='ready')void namedState();
  });
  id('km-account-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    clearPasswords(); email.value = '';
    if (!busy && state === 'ready') {mode='login'; say(''); render();}
    openButton.focus();
  });
  retry.addEventListener('click', () => { if (state === 'error') void connect().then(()=>{if(state==='ready')return namedState();}); });
  for (const link of modeLinks) link.addEventListener('click', () => selectMode(link.dataset.kmAuthMode));
  dialog.addEventListener('keydown',(event) => {
    if (event.key === 'Escape') return;
    event.stopPropagation();
  });
  window.addEventListener('offline', () => {if(dialog.open && !busy && state !== 'disabled') say(noticeOffline); render();});
  window.addEventListener('online', () => {if(dialog.open && !busy && message.textContent === noticeOffline) say('Kết nối đã trở lại. Bạn có thể thử lại.'); render();});
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (busy || namedBusy || (cfgOK && method==='name') || state !== 'ready' || currentUser || namedPrincipal) return;
    const value = email.value.trim();
    const secret = password.value;
    const action = mode;
    if (action === 'signup' && (secret.length < 6 || secret !== confirmation.value)) {
      say(secret.length < 6 ? 'Hãy nhập mật khẩu ít nhất 6 ký tự.' : 'Hai mật khẩu chưa khớp.','error');
      (secret.length < 6 ? password : confirmation).focus();
      return;
    }
    if (action === 'reset' && Date.now() - lastResetAt < 30000) {say(noticeReset); return;}
    clearPasswords();
    void perform(action,async ({auth,sdk}) => {
      if (action === 'login') {
        invalidateOcrDeclaration();try{await sdk.signInWithEmailAndPassword(auth,value,secret)}finally{invalidateOcrDeclaration()}
        say('Đã đăng nhập.','success');
      } else if (action === 'signup') {
        invalidateOcrDeclaration();try{await sdk.createUserWithEmailAndPassword(auth,value,secret)}finally{invalidateOcrDeclaration()}
        say('Đã tạo tài khoản và đăng nhập. Bạn có thể học ngay.','success');
      } else if (action === 'reset') {
        try { await sdk.sendPasswordResetEmail(auth,value); }
        catch (error) { if (error?.code !== 'auth/user-not-found') throw error; }
        lastResetAt = Date.now();
        say(noticeReset);
      }
    });
  });
  out.addEventListener('click', () => {
    if(namedPrincipal && !currentUser) {
      if(namedBusy || busy)return;
      if(!online()){say('Hãy kết nối mạng để đăng xuất khỏi trang tài khoản.','error');return;}
      namedBusy=true;render();
      void hosted().then(c=>c.logout({logoutParams:{returnTo:home},openUrl:(url)=>{
        expireNamed();location.assign(url);
      }})).catch(()=>{
        say('Chưa xác nhận được đăng xuất khỏi trang tài khoản. Vui lòng thử lại khi có mạng.','error');
      }).finally(()=>{namedBusy=false;render();});return;
    }
    if (!currentUser) return;
    void perform('logout', async ({auth,sdk}) => {
      invalidateOcrDeclaration();try{await sdk.signOut(auth)}finally{invalidateOcrDeclaration()}
      clearPasswords(); email.value = ''; mode = 'login';
      say('Đã đăng xuất. Tiến độ trên thiết bị vẫn được giữ.','success');
    }, false);
  });
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void validateNamed();});
  render();
  if(!ret)void connect();
  if(ret){dialog.showModal();
    if(!cfgOK){say('Phương thức đăng nhập bằng tên chưa được bật trên website này.','error');}
    else {void connect().then(()=>{if(state==='ready' && !currentUser)return namedState();
      say('Không mở được phiên đăng nhập bằng tên. Nếu đang dùng email, hãy đăng xuất trước.','error');});}
  }
})();
