/* Robust app launcher: always opens the host window, even if a module has an initialization error. */
/* 按需加载 Little Lace 的样式与脚本（只加载一次） */
function loadArchangelApp(done) {
    if (!document.querySelector('link[href$="css/archangel.css"], style[data-src="css/archangel.css"]')) {
        const l = document.createElement('link');
        l.rel = 'stylesheet'; l.href = 'css/archangel.css';
        document.head.appendChild(l);
    }
    if (window.initArchangelApp) { done(); return; }
    const existing = document.querySelector('script[data-archangel-js]');
    if (existing) { existing.addEventListener('load', done); existing.addEventListener('error', done); return; }
    const s = document.createElement('script');
    s.src = 'js/apps/archangel.js'; s.dataset.archangelJs = '1';
    s.onload = done; s.onerror = done;
    document.body.appendChild(s);
}
/* 世界：按需加载 css/world.css 与 js/apps/world.js（只加载一次） */
function loadWorldApp(done) {
    if (!document.querySelector('link[href$="css/world.css"], style[data-src="css/world.css"]')) {
        const l = document.createElement('link');
        l.rel = 'stylesheet'; l.href = 'css/world.css';
        document.head.appendChild(l);
    }
    if (window.initWorldModule) { done(); return; }
    const existing = document.querySelector('script[data-world-js]');
    if (existing) { existing.addEventListener('load', done); existing.addEventListener('error', done); return; }
    const s = document.createElement('script');
    s.src = 'js/apps/world.js'; s.dataset.worldJs = '1';
    s.onload = done; s.onerror = done;
    document.body.appendChild(s);
}
/* 备份：按需加载 js/apps/backup.js（只加载一次） */
function loadBackupApp(done) {
    if (window.initBackupApp) { done(); return; }
    const existing = document.querySelector('script[data-backup-js]');
    if (existing) { existing.addEventListener('load', done); existing.addEventListener('error', done); return; }
    const s = document.createElement('script');
    s.src = 'js/apps/backup.js'; s.dataset.backupJs = '1';
    s.onload = done; s.onerror = done;
    document.body.appendChild(s);
}
/* 音乐模块源码：首屏空闲时预取并保存在内存，打开音乐时直接使用，不再每次 no-store 重新下载 */
let __musicSourcesPromise = null;
function musicThemeIsLight() { try { return localStorage.getItem('wmc_music_theme') === 'light'; } catch (_) { return false; } }
function prefetchMusicSources() {
    if (__musicSourcesPromise) return __musicSourcesPromise;
    const required = ['js/apps/music-markup.js', 'css/music.css', 'css/music-light.css', 'js/apps/music.js', 'js/apps/music-api.js'];
    __musicSourcesPromise = Promise.all(required.map(async path => {
        const response = await fetch(path);
        if (!response.ok) throw new Error('加载 ' + path + ' 失败 (HTTP ' + response.status + ')');
        return [path, await response.text()];
    })).then(Object.fromEntries).catch(err => { __musicSourcesPromise = null; throw err; });
    return __musicSourcesPromise;
}
window.prefetchMusicSources = prefetchMusicSources;
(function scheduleMusicPrefetch() {
    const run = () => prefetchMusicSources().catch(() => {});
    const later = () => (window.requestIdleCallback ? requestIdleCallback(run, { timeout: 6000 }) : setTimeout(run, 2500));
    if (document.readyState === 'complete') later(); else window.addEventListener('load', later, { once: true });
})();
/* 音乐黑白主题切换按钮：放在顶部「刷新」旁边，选择会被记住 */
const WMC_MUSIC_THEME_TOGGLE = `(function(){
  var KEY='wmc_music_theme', root=document.documentElement;
  function isLight(){return root.classList.contains('wmc-light');}
  function paint(btn){
    var light=isLight();
    btn.innerHTML='<i class="'+(light?'ri-moon-line':'ri-sun-line')+'"></i><span>'+(light?'黑色':'白色')+'</span>';
    btn.setAttribute('aria-label',light?'切换到黑色风格':'切换到白色风格');
    btn.title=btn.getAttribute('aria-label');
  }
  function apply(light){
    root.classList.toggle('wmc-light',light);
    try{localStorage.setItem(KEY,light?'light':'dark')}catch(_){}
    try{var f=window.frameElement;if(f)f.style.background=light?'#f5f5f7':'#0a0b0e';parent.document.documentElement.classList.toggle('wmc-music-light',light)}catch(_){}
    var b=document.getElementById('wmcThemeToggle'); if(b)paint(b);
  }
  function mount(){
    var bar=document.querySelector('.top-nav-right'); if(!bar||document.getElementById('wmcThemeToggle'))return;
    var btn=document.createElement('button');
    btn.type='button';btn.id='wmcThemeToggle';btn.className='btn-action-ghost wmc-theme-toggle';
    btn.addEventListener('click',function(){apply(!isLight())});
    bar.insertBefore(btn,bar.firstChild); paint(btn);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();
  window.WhateverMusicTheme={apply:apply,isLight:isLight};
})();`;
function openApp(appId) {
    if (window.__activeSylvieApp && appId !== 'p3-app-c') {
        try { window.__activeSylvieApp.destroy(); } catch (_) {}
        window.__activeSylvieApp = null;
    }
    window.__whateverMusicLoadId = (window.__whateverMusicLoadId || 0) + 1;
    const def = (typeof APPS !== 'undefined' && APPS[appId]) || { name: appId === 'chat' ? 'chat' : appId, svg: '' };
    const home = document.getElementById('homeScreen');
    const win = document.getElementById('appWindow');
    if (!home || !win) { console.error('[Whatever] 找不到主屏幕或应用窗口容器'); return; }
    const contentArea = win.querySelector('.app-content');
    const title = document.getElementById('appTitle');
    if (title) title.textContent = def.name || '应用';
    win.classList.remove('noir-mode', 'messages-window');
    // Keep the desktop visible until the protected music view is ready.
    if (appId !== 'music') {
        home.classList.add('scaled');
        win.classList.add('active');
    }
    try {
        if (appId === 'backup') {
            win.classList.add('noir-mode');
            contentArea.innerHTML = '<div style="padding:24px;color:#fff;font-size:12px;">备份模块加载中…</div>';
            loadBackupApp(() => {
                try {
                    if (typeof getBackupAppHTML !== 'function' || typeof initBackupApp !== 'function') {
                        contentArea.innerHTML = '<div style="padding:24px;color:#fff;font-size:12px;line-height:1.7;">备份模块未加载，请确认文件位置：js/apps/backup.js</div>';
                        return;
                    }
                    contentArea.innerHTML = getBackupAppHTML();
                    initBackupApp();
                } catch (err) {
                    console.error('[Whatever] 备份应用打开失败', err);
                    contentArea.innerHTML = '<div style="padding:24px;color:#fff;font-size:12px;line-height:1.7;">备份应用打开失败：' + (err && err.message ? err.message : err) + '</div>';
                }
            });
        } else if (appId === 'settings') {
            win.classList.add('noir-mode');
            if (typeof getSettingsAppHTML === 'function') {
                contentArea.innerHTML = getSettingsAppHTML();
                if (typeof initSettingsApp === 'function') initSettingsApp();
            } else contentArea.innerHTML = '<div style="padding:24px">设置模块未加载，请检查 js/apps/settings.js 路径。</div>';
        } else if (appId === 'chat') {
            win.classList.add('messages-window');
            if (!window.MESSAGES_APP_MARKUP) {
                contentArea.innerHTML = '<div style="padding:24px;color:#fff">信息界面模板未加载。请检查 js/apps/messages-markup.js 的路径。</div>';
                console.error('[Whatever] MESSAGES_APP_MARKUP is missing'); return;
            }
            contentArea.innerHTML = window.MESSAGES_APP_MARKUP;
            const root = contentArea.querySelector('.messages-app');
            if (!root) {
                contentArea.innerHTML = '<div style="padding:24px;color:#fff">信息界面模板结构异常：未找到 .messages-app。</div>';
                console.error('[Whatever] .messages-app root is missing'); return;
            }
            // Keep initials as fallback only when avatar images are absent.
            if (!document.getElementById('wmc-messages-avatar-initial-fix')) {
                const avatarStyle = document.createElement('style');
                avatarStyle.id = 'wmc-messages-avatar-initial-fix';
                avatarStyle.textContent =
                    '.messages-app .av > img ~ .ini,' +
                    '.messages-app .pill-avatar > img ~ span,' +
                    '.messages-app .big-avatar > img ~ span,' +
                    '.messages-app .io-avatar > img ~ span' +
                    '{display:none!important}';
                document.head.appendChild(avatarStyle);
            }
            if (typeof window.initMessagesModule === 'function') {
                try { window.initMessagesModule(root); }
                catch (err) {
                    console.error('[Whatever] 信息模块初始化失败:', err);
                    const note = document.createElement('div');
                    note.style.cssText = 'position:absolute;z-index:99999;left:12px;right:12px;bottom:64px;padding:12px;border-radius:12px;background:#292929;color:#fff;font:12px/1.5 sans-serif;white-space:normal;';
                    note.textContent = '信息界面已打开，但初始化遇到错误：' + (err && err.message ? err.message : String(err)) + '。请截图反馈此提示。';
                    root.appendChild(note);
                }
            } else {
                console.error('[Whatever] initMessagesModule is missing');
                const note = document.createElement('div'); note.style.cssText = 'padding:24px;color:#fff';
                note.textContent = '信息脚本未加载，请检查 js/apps/messages.js 的路径。'; root.appendChild(note);
            }
        } else if (appId === 'book') {
            // Little Lace：Archangel 工作台，直接挂在应用窗口里（样式 css/archangel.css，脚本 js/apps/archangel.js）
            contentArea.innerHTML = '<div class="archangel-app"></div>';
            loadArchangelApp(() => {
                if (typeof window.initArchangelApp === 'function') window.initArchangelApp(contentArea.firstElementChild);
                else contentArea.innerHTML = '<div style="padding:24px;color:#fff">Little Lace 模块未加载，请检查 js/apps/archangel.js 与 css/archangel.css 的路径。</div>';
            });
        } else if (appId === 'p3-app-c') {
            // Sylvie：用户提供的知识树助手，独立应用挂载，前端测试密码锁。
            contentArea.innerHTML = '<div class="sylvie-app-host"></div>';
            const host = contentArea.firstElementChild;
            if (typeof window.initSylvieApp === 'function') {
                try { window.initSylvieApp(host); }
                catch (err) {
                    console.error('[Whatever] Sylvie 初始化失败:', err);
                    host.innerHTML = '<div style="padding:24px;color:#333;font-size:12px;">Sylvie 启动失败：' + String(err && err.message || err) + '</div>';
                }
            } else {
                host.innerHTML = '<div style="padding:24px;color:#333;font-size:12px;">Sylvie 脚本未加载，请确认 js/apps/sylvie.js 已加入受保护核心文件。</div>';
            }
        } else if (appId === 'worldbook') {
            // 世界书：样式 css/worldbook.css，脚本 js/apps/worldbook.js
            contentArea.innerHTML = '<div class="wb-host" style="height:100%;overflow:hidden;"></div>';
            const host = contentArea.firstElementChild;
            if (typeof window.initWorldbookModule === 'function') {
                try { window.initWorldbookModule(host); }
                catch (err) {
                    console.error('[Whatever] 世界书初始化失败:', err);
                    host.innerHTML = '<div style="padding:24px;color:#333">世界书初始化失败：' + String(err && err.message || err) + '</div>';
                }
            } else {
                host.innerHTML = '<div style="padding:24px;color:#333">世界书脚本未加载，请检查 js/apps/worldbook.js 的路径。</div>';
            }
        } else if (appId === 'world') {
            // 世界：样式 css/world.css，脚本 js/apps/world.js
            contentArea.innerHTML = '<div class="world-host"></div>';
            const host = contentArea.firstElementChild;
            loadWorldApp(() => {
                if (typeof window.initWorldModule === 'function') {
                    try { window.initWorldModule(host); }
                    catch (err) {
                        console.error('[Whatever] 世界初始化失败:', err);
                        host.innerHTML = '<div style="padding:24px;color:#fff">世界初始化失败：' + String(err && err.message || err) + '</div>';
                    }
                } else host.innerHTML = '<div style="padding:24px;color:#fff">世界模块未加载，请检查 js/apps/world.js 与 css/world.css 的路径。</div>';
            });
        } else if (appId === 'music') {
            win.classList.add('noir-mode');
            const musicLoadSerial=window.__whateverMusicLoadId;
            // 立即显示音乐窗口和轻量加载层，不再让用户对着桌面干等
            home.classList.add('scaled');
            win.classList.add('active');
            document.documentElement.classList.toggle('wmc-music-light', musicThemeIsLight());
            if (!contentArea.querySelector('iframe')) {
                contentArea.innerHTML = '<div class="wmc-music-boot"><i></i><span>音乐加载中</span></div>';
            }
            (async function () {
                const files=await prefetchMusicSources();
                if(musicLoadSerial!==window.__whateverMusicLoadId) return;
                const prefix='window.WHATEVER_MUSIC_MARKUP = ';
                const source=files['js/apps/music-markup.js'].trim();
                if(!source.startsWith(prefix)||!source.endsWith(';')) throw new Error('音乐页面模板格式不匹配');
                const markup=JSON.parse(source.slice(prefix.length,-1));
                if(typeof markup!=='string'||!markup.includes('id="realAudio"')) throw new Error('音乐页面结构异常');
                const escapeScript=text=>String(text).replace(/<\/script/gi,'<\\/script');
                const escapeStyle=text=>String(text).replace(/<\/style/gi,'<\\/style');
                const css=files['css/music.css'].replace(/\.\.\/assets\//g,'/assets/');
                const srcdoc='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">'+
                    '<meta name="viewport" content="width=device-width,initial-scale=1">'+
                    '<meta http-equiv="Content-Security-Policy" content="upgrade-insecure-requests">'+
                    '<link rel="stylesheet" href="'+new URL('assets/vendor/remixicon/remixicon.css',location.href).href+'">'+
                    '<style>'+escapeStyle(css)+'</style>'+
                    '<style id="wmcMusicLightCss">'+escapeStyle(files['css/music-light.css'])+'</style>'+
                    '<style>.music-lyric-edit-trigger,#musicLyricEditor{display:none!important}</style>'+
                    '<script>try{if(localStorage.getItem("wmc_music_theme")==="light")document.documentElement.classList.add("wmc-light")}catch(_){}</'+'script></head><body>'+markup+
                    '<script>'+escapeScript(files['js/apps/music.js'])+'</'+'script>'+
                    '<script>'+escapeScript(files['js/apps/music-api.js'])+'</'+'script>'+
                    '<script>'+escapeScript(WMC_MUSIC_UI_EXTENSION)+'</'+'script>'+
                    '<script>function exitMusicApp(){try{parent.closeApp()}catch(_){history.back()}}</'+'script>'+ 
                    '<script>'+escapeScript(WMC_MUSIC_THEME_TOGGLE)+'</'+'script>'+
                    '</body></html>';
                const iframe=document.createElement('iframe');
                iframe.title='音乐';iframe.allow='autoplay; clipboard-write';
                iframe.style.cssText='display:block;width:100%;height:100%;border:0;background:'+(musicThemeIsLight()?'#f5f5f7':'#0a0b0e');
                window.__whateverMusicFrame=iframe;
                iframe.srcdoc=srcdoc;
                contentArea.replaceChildren(iframe);
            })().catch(error=>{
                if(musicLoadSerial!==window.__whateverMusicLoadId) return;
                const musicProblem=String(error&&error.message||error);
                console.warn('[Music] 启动失败：'+musicProblem);
                home.classList.add('scaled');
                win.classList.add('active');
                const node=document.createElement('div');
                node.style.cssText='padding:28px;color:#fff;background:#0a0b0e;height:100%;line-height:1.7';
                node.textContent='音乐加载失败：'+String(error?.message||error);
                
                node.className='whatever-music-failure';
                node.style.cssText='box-sizing:border-box;width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:28px;color:#fff;background:#0a0b0e;line-height:1.7;font-size:14px;';
                const retry=document.createElement('button');
                retry.type='button'; retry.textContent='重试加载';
                retry.style.cssText='margin-top:20px;padding:12px 20px;border:1px solid #525565;background:#292a36;color:#fff;border-radius:12px;font-size:13px;';
                retry.addEventListener('click',()=>openApp('music'));
                node.appendChild(retry);
  
contentArea.replaceChildren(node);
            });
        } else if (appId === 'todo') {
            // app预设：样式 css/preset.css，脚本 js/apps/preset.js
            contentArea.innerHTML = '<div class="preset-app" style="width:100%;height:100%;position:relative;overflow:hidden;"></div>';
            const host = contentArea.firstElementChild;
            if (typeof window.initPresetModule === 'function') {
                try { window.initPresetModule(host); }
                catch (err) {
                    console.error('[Whatever] 预设模块初始化失败:', err);
                    host.innerHTML = '<div style="padding:24px;color:#333">预设模块初始化失败：' + String(err && err.message || err) + '</div>';
                }
            } else {
                host.innerHTML = '<div style="padding:24px;color:#333">预设脚本未加载，请检查 js/apps/preset.js 的路径。</div>';
            }
        } else {
            contentArea.innerHTML = `<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;gap:14px;"><div class="app-icon" style="width:68px;height:68px;"><div class="floating-glyph" style="width:40px;height:40px;">${def.svg || ''}</div></div><h2 style="color:var(--text-dark);font-size:17px;font-weight:600;">${def.name || '应用'}</h2><p style="font-size:13px;color:var(--text-sub);">应用开发中...</p></div>`;
        }
    } catch (err) {
        console.error('[Whatever] 打开应用失败:', err);
        contentArea.innerHTML = '<div style="padding:24px;color:#fff">应用打开失败：' + String(err && err.message || err).replace(/[&<>\"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])) + '</div>';
    }
}
function closeApp() {
    if (window.__activeSylvieApp) {
        try { window.__activeSylvieApp.destroy(); } catch (_) {}
        window.__activeSylvieApp = null;
    }
    window.__whateverMusicLoadId = (window.__whateverMusicLoadId || 0) + 1;
    try { window.__whateverMusicFrame?.contentWindow?.document?.getElementById('realAudio')?.pause(); } catch (_) {}
    window.__whateverMusicFrame = null;
    const home = document.getElementById('homeScreen'), win = document.getElementById('appWindow');
    const contentArea = win && win.querySelector('.app-content');
    if (home) home.classList.remove('scaled');
    if (win) win.classList.remove('active', 'noir-mode', 'messages-window');
    setTimeout(() => { if (win && !win.classList.contains('active') && contentArea) contentArea.innerHTML = ''; }, 300);
}
window.openApp = openApp;
window.closeApp = closeApp;

/* __wmcPrivateAppMusicGateIntegrated */

/* Floating lyric appearance editor. Only the original three-line dock is styled. */
(function (w) {
  'use strict';
  if (w.__wmcFloatingLyricEditorV2) return;
  w.__wmcFloatingLyricEditorV2 = true;

  const DEFAULTS = Object.freeze({
    active: '#ffffff', inactive: '#ffffff', shadow: '#000000',
    size: 14, blur: 6, duration: 480, shadowEnabled: true
  });
  const STORAGE_DB = 'whatever_music_floating_lyric_v1';
  const STORAGE_TABLE = 'appearance';
  const clamp = (value, min, max, fallback) => {
    const n = Number(value);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
  };
  const validColor = color => /^#[0-9a-f]{6}$/i.test(String(color));
  const normalize = value => {
    const v = value && typeof value === 'object' ? value : {};
    return {
      active: validColor(v.active) ? v.active : DEFAULTS.active,
      inactive: validColor(v.inactive) ? v.inactive : DEFAULTS.inactive,
      shadow: validColor(v.shadow) ? v.shadow : DEFAULTS.shadow,
      size: clamp(v.size, 11, 26, DEFAULTS.size),
      blur: clamp(v.blur, 0, 24, DEFAULTS.blur),
      duration: clamp(v.duration, 200, 1200, DEFAULTS.duration),
      shadowEnabled: v.shadowEnabled !== false
    };
  };
  let floatNode = null;
  let overlay = null;
  let settings = { ...DEFAULTS };

  async function readPreference() {
    if (!('indexedDB' in w)) return null;
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open(STORAGE_DB, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORAGE_TABLE))
          req.result.createObjectStore(STORAGE_TABLE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    try {
      return await new Promise((resolve, reject) => {
        const req = db.transaction(STORAGE_TABLE).objectStore(STORAGE_TABLE).get('floating');
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } finally { db.close(); }
  }

  async function savePreference() {
    if (!('indexedDB' in w)) return;
    const snapshot = { ...settings };
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open(STORAGE_DB, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORAGE_TABLE))
          req.result.createObjectStore(STORAGE_TABLE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORAGE_TABLE, 'readwrite');
        tx.objectStore(STORAGE_TABLE).put(snapshot, 'floating');
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } finally { db.close(); }
  }

  function applySettings(value) {
    settings = normalize(value);
    if (!floatNode) return;
    const row = Math.max(24, Math.ceil(settings.size * 1.5));
    const center = Math.max(30, Math.ceil(settings.size * 2.2));
    const css = floatNode.style;
    css.setProperty('--wmc-float-lyric-current', settings.active);
    css.setProperty('--wmc-float-lyric-other', settings.inactive);
    css.setProperty('--wmc-float-lyric-shadow', settings.shadow);
    css.setProperty('--wmc-float-lyric-blur', settings.blur + 'px');
    css.setProperty('--wmc-float-lyric-blur-soft', Math.round(settings.blur * 1.8) + 'px');
    css.setProperty('--wmc-float-text-shadow', settings.shadowEnabled
      ? '0 1px ' + settings.blur + 'px ' + settings.shadow + ', 0 2px ' + Math.round(settings.blur * 1.8) + 'px ' + settings.shadow
      : 'none');
    css.setProperty('--wmc-float-lyric-size', settings.size + 'px');
    css.setProperty('--wmc-float-lyric-side-size', Math.max(10, +(settings.size * .79).toFixed(1)) + 'px');
    css.setProperty('--wmc-float-lyric-side-row', row + 'px');
    css.setProperty('--wmc-float-lyric-center-row', center + 'px');
    css.setProperty('--wmc-float-lyric-duration', settings.duration + 'ms');
    css.height = (row * 2 + center + 12) + 'px';
    css.minHeight = css.height;
  }

  function fillEditor() {
    if (!overlay) return;
    overlay.querySelectorAll('[data-wmc-lyric]').forEach(input => {
      if (input.type === 'checkbox') input.checked = settings[input.dataset.wmcLyric];
      else input.value = settings[input.dataset.wmcLyric];
    });
    overlay.querySelectorAll('[data-wmc-value]').forEach(output => {
      const key = output.dataset.wmcValue;
      output.textContent = String(settings[key]) + (key === 'duration' ? 'ms' : 'px');
    });
    for (const key of ['shadow', 'blur']) {
      const field = overlay.querySelector(`[data-wmc-lyric="${key}"]`);
      if (field) field.disabled = !settings.shadowEnabled;
    }
  }

  function closeEditor() {
    if (!overlay || overlay.hidden) return;
    overlay.hidden = true;
    savePreference().catch(error => console.warn('[Music Lyrics] Save appearance failed:', error?.message));
    floatNode?.focus({ preventScroll: true });
  }

  function showEditor() {
    if (!floatNode || floatNode.hidden) return;
    if (!overlay) createEditor();
    fillEditor();
    overlay.hidden = false;
    overlay.querySelector('.wmc-lyric-editor-close')?.focus({ preventScroll: true });
  }

  function createEditor() {
    overlay = document.createElement('div');
    overlay.id = 'wmc-floating-lyric-editor-mask';
    overlay.hidden = true;
    overlay.innerHTML = `
      <section class="wmc-lyric-editor-dialog" role="dialog" aria-modal="true" aria-labelledby="wmcFloatingLyricHeading">
        <div class="ar-sheet-title ar-script">LYRIC APPEARANCE</div>
        <h2 class="ar-sheet-title" id="wmcFloatingLyricHeading">悬浮歌词</h2>
        <div class="ar-stamp">
          <div class="ar-stamp-label">歌词样式</div>
          <p class="ar-sec">仅调整屏幕上的三行悬浮歌词</p>
          <div class="wmc-lyric-editor-colors">
            <label><span>当前行</span><input type="color" data-wmc-lyric="active" aria-label="当前行歌词颜色"></label>
            <label><span>其他行</span><input type="color" data-wmc-lyric="inactive" aria-label="其他行歌词颜色"></label>
            <label><span>阴影色</span><input type="color" data-wmc-lyric="shadow" aria-label="文字阴影颜色"></label>
          </div>
          <label class="wmc-lyric-editor-shadow-toggle">
            <span>文字阴影<small>可单独开启或关闭</small></span>
            <input type="checkbox" data-wmc-lyric="shadowEnabled" aria-label="开启文字阴影">
            <span class="wmc-lyric-editor-switch" aria-hidden="true"></span>
          </label>
          <div class="wmc-lyric-editor-ranges">
            <label><span>字体大小</span><input type="range" min="11" max="26" step="1" data-wmc-lyric="size"><output data-wmc-value="size"></output></label>
            <label><span>阴影柔化</span><input type="range" min="0" max="24" step="1" data-wmc-lyric="blur"><output data-wmc-value="blur"></output></label>
            <label><span>切换速度</span><input type="range" min="200" max="1200" step="50" data-wmc-lyric="duration"><output data-wmc-value="duration"></output></label>
          </div>
        </div>
        <div class="ar-foot">
          <div class="cd-pt-row">
            <button type="button" class="ar-save wmc-lyric-editor-done">保存</button>
            <button type="button" class="ar-reset wmc-lyric-editor-reset" aria-label="恢复默认" title="恢复默认">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 2.6-6.4"/><path d="M3 4v5h5"/></svg>
            </button>
          </div>
          <button type="button" class="ar-close wmc-lyric-editor-close">关闭</button>
        </div>
      </section>`;
    document.body.appendChild(overlay);
    overlay.addEventListener('click', event => {
      if (event.target === overlay) closeEditor();
    });
    overlay.querySelector('.wmc-lyric-editor-close').addEventListener('click', closeEditor);
    overlay.querySelector('.wmc-lyric-editor-done').addEventListener('click', closeEditor);
    overlay.querySelector('.wmc-lyric-editor-reset').addEventListener('click', () => {
      applySettings(DEFAULTS);
      fillEditor();
      savePreference().catch(error => console.warn('[Music Lyrics] Reset appearance failed:', error?.message));
    });
    overlay.addEventListener('input', event => {
      const field = event.target.closest('[data-wmc-lyric]');
      if (!field) return;
      const key = field.dataset.wmcLyric;
      applySettings({ ...settings, [key]: field.type === 'checkbox' ? field.checked : field.type === 'color' ? field.value : Number(field.value) });
      fillEditor();
    });
    overlay.addEventListener('change', event => {
      if (event.target.closest('[data-wmc-lyric]'))
        savePreference().catch(error => console.warn('[Music Lyrics] Save appearance failed:', error?.message));
    });
  }

  function install() {
    if (floatNode) return true;
    const existing = document.getElementById('wmc-floating-player');
    if (!existing) return false;
    floatNode = existing;
    const style = document.createElement('style');
    style.id = 'wmc-floating-lyric-editor-style';
    style.textContent = `
      #wmc-floating-player .wmc-lyric-track { grid-template-rows: var(--wmc-float-lyric-side-row, 24px) var(--wmc-float-lyric-center-row, 30px) var(--wmc-float-lyric-side-row, 24px); }
      #wmc-floating-player .wmc-lyric-row { text-shadow: var(--wmc-float-text-shadow, 0 1px 6px #000000); }
      #wmc-floating-player .wmc-lyric-prev, #wmc-floating-player .wmc-lyric-next { font-size: var(--wmc-float-lyric-side-size, 11px); color: var(--wmc-float-lyric-other, #ffffff); line-height: var(--wmc-float-lyric-side-row, 24px); }
      #wmc-floating-player .wmc-fp-lyric { font-size: var(--wmc-float-lyric-size, 14px); color: var(--wmc-float-lyric-current, #ffffff); line-height: var(--wmc-float-lyric-center-row, 30px); }
      #wmc-floating-player .wmc-lyric-track.wmc-lyric-moving { animation: wmc-editor-lyrics-rise var(--wmc-float-lyric-duration, 480ms) cubic-bezier(.2,.7,.2,1) both; }
      @keyframes wmc-editor-lyrics-rise { from { transform:translateY(var(--wmc-float-lyric-side-row,24px)); opacity:.58; } to { transform:translateY(0); opacity:1; } }
      #wmc-floating-player { -webkit-touch-callout:none; -webkit-user-select:none; user-select:none; }
      #wmc-floating-lyric-editor-mask[hidden] { display:none!important; }
      #wmc-floating-lyric-editor-mask, #wmc-floating-lyric-editor-mask * { box-sizing:border-box; }
      #wmc-floating-lyric-editor-mask { position:fixed; inset:0; z-index:2147483565; display:grid; place-items:center; padding:16px; background:rgba(60,66,76,.07); backdrop-filter:blur(2px); -webkit-backdrop-filter:blur(2px); font-family:Inter,"Segoe UI","Microsoft YaHei",system-ui,sans-serif; color:#4b535d; }
      #wmc-floating-lyric-editor-mask:not([hidden]) { animation:wmc-prompt-fade .22s ease both; }
      @keyframes wmc-prompt-fade { from{opacity:0} to{opacity:1} }
      #wmc-floating-lyric-editor-mask .wmc-lyric-editor-dialog { width:min(330px,calc(100vw - 34px)); max-height:min(86dvh,545px); overflow-y:auto; overscroll-behavior:contain; padding:18px 18px 16px; border:0; border-radius:22px; background:rgba(255,255,255,.85); box-shadow:0 18px 40px rgba(60,66,76,.22); display:flex; flex-direction:column; gap:10px; color:#4b535d; }
      #wmc-floating-lyric-editor-mask .ar-sheet-title { margin:0; font-size:16px; line-height:1.35; font-weight:600; text-align:center; color:#4b535d; }
      #wmc-floating-lyric-editor-mask .ar-sheet-title.ar-script { font-size:10.5px; font-weight:600; letter-spacing:3px; line-height:1.5; text-transform:uppercase; color:#8a929c; }
      #wmc-floating-lyric-editor-mask .ar-stamp { position:relative; margin-top:2px; padding:13px 14px 12px; border-radius:4px; background:#fff; box-shadow:0 6px 16px rgba(120,130,145,.14); -webkit-mask:radial-gradient(circle 4px at 6px 0,#0000 98%,#000) 0 0 / 12px 100% repeat-x,radial-gradient(circle 4px at 6px 100%,#0000 98%,#000) 0 0 / 12px 100% repeat-x,radial-gradient(circle 4px at 0 6px,#0000 98%,#000) 0 0 / 100% 12px repeat-y,radial-gradient(circle 4px at 100% 6px,#0000 98%,#000) 0 0 / 100% 12px repeat-y; -webkit-mask-composite:source-in; mask:radial-gradient(circle 4px at 6px 0,#0000 98%,#000) 0 0 / 12px 100% repeat-x,radial-gradient(circle 4px at 6px 100%,#0000 98%,#000) 0 0 / 12px 100% repeat-x,radial-gradient(circle 4px at 0 6px,#0000 98%,#000) 0 0 / 100% 12px repeat-y,radial-gradient(circle 4px at 100% 6px,#0000 98%,#000) 0 0 / 100% 12px repeat-y; mask-composite:intersect; }
      #wmc-floating-lyric-editor-mask .ar-stamp-label { margin:0 0 4px; font-size:10.5px; line-height:1.4; font-weight:600; letter-spacing:3px; text-align:center; color:#8a929c; }
      #wmc-floating-lyric-editor-mask .ar-sec { margin:0 0 12px; font-size:11px; line-height:1.5; letter-spacing:.3px; text-align:center; color:#8a929c; }
      #wmc-floating-lyric-editor-mask .wmc-lyric-editor-colors { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:7px; margin-bottom:10px; }
      #wmc-floating-lyric-editor-mask .wmc-lyric-editor-colors label { display:flex; flex-direction:column; align-items:center; justify-content:center; gap:4px; min-width:0; min-height:61px; border:1px solid #ebedf0; border-radius:13px; background:#f8f9fb; font-size:10.5px; line-height:1.3; color:#69727e; cursor:pointer; }
      #wmc-floating-lyric-editor-mask .wmc-lyric-editor-colors input[type=color] { width:32px; height:25px; padding:2px; border:1px solid #d9dfe5; border-radius:999px; background:#fff; cursor:pointer; }
      #wmc-floating-lyric-editor-mask .wmc-lyric-editor-shadow-toggle { display:flex; align-items:center; justify-content:space-between; gap:7px; min-height:44px; padding:7px 10px; border:1px solid #ebedf0; border-radius:13px; background:#f4f6f8; color:#4b535d; font-size:12px; font-weight:600; cursor:pointer; }
      #wmc-floating-lyric-editor-mask .wmc-lyric-editor-shadow-toggle small { display:block; margin-top:1px; color:#929aa4; font-size:9px; font-weight:400; }
      #wmc-floating-lyric-editor-mask .wmc-lyric-editor-shadow-toggle input[type=checkbox] { position:absolute; width:1px; height:1px; opacity:0; }
      #wmc-floating-lyric-editor-mask .wmc-lyric-editor-switch { width:35px; height:20px; flex:0 0 35px; border-radius:999px; background:#cbd2da; position:relative; transition:background .2s ease; }
      #wmc-floating-lyric-editor-mask .wmc-lyric-editor-switch::after { content:''; position:absolute; width:16px; height:16px; top:2px; left:2px; border-radius:50%; background:#fff; box-shadow:0 1px 3px rgba(0,0,0,.15); transition:transform .2s ease; }
      #wmc-floating-lyric-editor-mask .wmc-lyric-editor-shadow-toggle input:checked + .wmc-lyric-editor-switch { background:#4b535d; }
      #wmc-floating-lyric-editor-mask .wmc-lyric-editor-shadow-toggle input:checked + .wmc-lyric-editor-switch::after { transform:translateX(15px); }
      #wmc-floating-lyric-editor-mask .wmc-lyric-editor-shadow-toggle input:focus-visible + .wmc-lyric-editor-switch { outline:2px solid #8a929c; outline-offset:3px; }
      #wmc-floating-lyric-editor-mask .wmc-lyric-editor-ranges { display:grid; gap:2px; margin-top:10px; }
      #wmc-floating-lyric-editor-mask .wmc-lyric-editor-ranges label { display:grid; grid-template-columns:58px minmax(0,1fr) 42px; align-items:center; column-gap:8px; min-height:32px; color:#69727e; font-size:11px; }
      #wmc-floating-lyric-editor-mask .wmc-lyric-editor-ranges input[type=range] { display:block; width:100%; margin:0; accent-color:#535d69; }
      #wmc-floating-lyric-editor-mask .wmc-lyric-editor-ranges input[type=range]:disabled { opacity:.35; }
      #wmc-floating-lyric-editor-mask .wmc-lyric-editor-ranges output { font-size:10px; color:#8a929c; text-align:right; font-variant-numeric:tabular-nums; }
      #wmc-floating-lyric-editor-mask .ar-foot { display:flex; flex-direction:column; gap:6px; margin-top:2px; }
      #wmc-floating-lyric-editor-mask .cd-pt-row { position:relative; display:block; }
      #wmc-floating-lyric-editor-mask .ar-save, #wmc-floating-lyric-editor-mask .ar-close { display:block; width:100%; height:40px; border:0; border-radius:999px; font-size:14px; font-family:inherit; cursor:pointer; }
      #wmc-floating-lyric-editor-mask .ar-save { padding:0 44px; background:#2b3138; color:#fff; font-weight:600; }
      #wmc-floating-lyric-editor-mask .ar-close { background:#eef1f5; color:#4b535d; }
      #wmc-floating-lyric-editor-mask .ar-reset { position:absolute; right:5px; top:50%; transform:translateY(-50%); display:grid; place-items:center; width:30px; height:30px; padding:0; border:0; border-radius:50%; background:#fff; color:#4b535d; box-shadow:0 2px 6px rgba(0,0,0,.14); cursor:pointer; }
      #wmc-floating-lyric-editor-mask .ar-reset svg { width:15px; height:15px; fill:none; stroke:currentColor; stroke-width:2; stroke-linecap:round; stroke-linejoin:round; }
      #wmc-floating-lyric-editor-mask button:focus-visible, #wmc-floating-lyric-editor-mask input:focus-visible { outline:2px solid #65717d; outline-offset:2px; }
      @media (max-height:570px) { #wmc-floating-lyric-editor-mask .wmc-lyric-editor-dialog { max-height:88dvh; padding:13px 14px; gap:7px; } }
      @media (prefers-reduced-motion:reduce) { #wmc-floating-player .wmc-lyric-track.wmc-lyric-moving { animation:none!important; } }
    `;
    document.head.appendChild(style);

    // Keep existing tap-to-chat and drag handlers. Long press opens settings only.
    const HOLD_MS = 560;
    let hold = null;
    let suppressClickUntil = 0;
    const clearHold = () => {
      if (!hold) return;
      w.clearTimeout(hold.timer);
      hold = null;
    };
    floatNode.addEventListener('pointerdown', event => {
      if (event.button !== 0 || event.isPrimary === false || floatNode.hidden) return;
      clearHold();
      const state = { id:event.pointerId, x:event.clientX, y:event.clientY, fired:false, timer:0 };
      hold = state;
      state.timer = w.setTimeout(() => {
        if (hold !== state || floatNode.hidden || !floatNode.isConnected) return;
        state.fired = true;
        suppressClickUntil = Date.now() + 1100;
        showEditor();
      }, HOLD_MS);
    }, true);
    floatNode.addEventListener('pointermove', event => {
      if (!hold || hold.id !== event.pointerId) return;
      if (Math.hypot(event.clientX - hold.x, event.clientY - hold.y) > 6) clearHold();
    }, true);
    const finishHold = event => {
      if (!hold || hold.id !== event.pointerId) return;
      const fired = hold.fired;
      clearHold();
      if (fired) {
        suppressClickUntil = Date.now() + 1100;
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    floatNode.addEventListener('pointerup', finishHold, true);
    floatNode.addEventListener('pointercancel', finishHold, true);
    floatNode.addEventListener('click', event => {
      if (Date.now() < suppressClickUntil) {
        event.preventDefault();
        event.stopImmediatePropagation();
        suppressClickUntil = 0;
      }
    }, true);
    floatNode.addEventListener('contextmenu', event => event.preventDefault());
    new MutationObserver(() => {
      if (floatNode.hidden) { clearHold(); closeEditor(); }
    }).observe(floatNode, { attributes:true, attributeFilter:['hidden'] });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && overlay && !overlay.hidden) closeEditor();
    });
    applySettings(DEFAULTS);
    readPreference().then(saved => {
      if (saved && (!overlay || overlay.hidden)) applySettings(saved);
    }).catch(error => console.warn('[Music Lyrics] Load appearance failed:', error?.message));
    return true;
  }

  function initialize() {
    if (install()) return;
    const observer = new MutationObserver(() => {
      if (install()) observer.disconnect();
    });
    observer.observe(document.body, { childList:true });
  }
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', initialize, { once:true });
  else initialize();
})(window);

/* Music-native UI extension: identity, avatar and reply states. */
const WMC_MUSIC_UI_EXTENSION = String.raw`(function(){
  'use strict';
  if(window.__wmcMusicIdentityAvatarUI)return;
  window.__wmcMusicIdentityAvatarUI=true;
  const DEFAULT_AVATAR='https://iili.io/nP1N3Lx.jpg';
  const BUILTIN=[
    'https://iili.io/nP1N3Lx.jpg',
    'https://iili.io/nP1CcRj.jpg',
    'https://iili.io/nP0rTD7.jpg',
    'https://iili.io/nP0rINS.jpg',
    'https://iili.io/nP0kPlp.jpg',
    'https://iili.io/nP0kUxa.jpg'
  ];
  const avatarDb='whatever_music_profile_ui_v1';
  const avatarStore='profile';
  const $=id=>document.getElementById(id);
  let localAvatar=DEFAULT_AVATAR;
  let chatIdentityApplied=false,previousMusicName='';
  const isListening=()=>!!(window.ListenTogether&&typeof ListenTogether.isActive==='function'&&ListenTogether.isActive());
  const secureAvatar=src=>typeof src==='string'&&/^http:\/\//i.test(src)?'https://'+src.slice(7):src;
  const validAvatar=src=>typeof src==='string'&&(
    /^(?:\/assets\/|assets\/)/.test(src)||/^data:image\/(?:png|jpeg|webp|gif);/i.test(src)
    ||/^https?:\/\//i.test(src)||/^blob:/i.test(src));
  const setAvatar=(img,src)=>{
    const safe=secureAvatar(src);
    if(img&&validAvatar(src)&&img.getAttribute('src')!==safe)img.setAttribute('src',safe);
  };
  async function openAvatarDb(){
    return await new Promise((resolve,reject)=>{
      const req=indexedDB.open(avatarDb,1);
      req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(avatarStore))req.result.createObjectStore(avatarStore)};
      req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
    });
  }
  async function avatarPreference(next){
    if(!window.indexedDB)return null;
    const db=await openAvatarDb();
    try{
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction(avatarStore,next===undefined?'readonly':'readwrite');
        const store=tx.objectStore(avatarStore);
        if(next===undefined){const request=store.get('avatar');request.onsuccess=()=>resolve(request.result||null);request.onerror=()=>reject(request.error)}
        else{store.put(next,'avatar');tx.oncomplete=()=>resolve(next);tx.onerror=()=>reject(tx.error)}
      });
    }finally{db.close()}
  }
  function readIdentity(){
    try{
      const id=localStorage.getItem('whatever_messages_active_identity_v1')||'self';
      let x;
      if(id==='self'){
        x=JSON.parse(localStorage.getItem('whatever_messages_me_v1')||'null');
        if(x&&typeof x==='object'&&!x.avatar)
          x.avatar=localStorage.getItem('whatever_user_avatar')||localStorage.getItem('user_avatar')||'';
      }else{
        const list=JSON.parse(localStorage.getItem('whatever_messages_identities_v2')||'[]');
        x=Array.isArray(list)?list.find(item=>String(item?.id)===id):null;
      }
      if(!x||typeof x!=='object')return null;
      return {name:String(x.name||'').trim(),avatar:validAvatar(x.avatar)?x.avatar:DEFAULT_AVATAR};
    }catch{return null}
  }
  function syncImages(){
    const profile=$('profileAvatar'),dock=$('dockAvatarImg'),me=$('duetMeImg');
    if(isListening()){
      const identity=readIdentity();
      if(identity){
        if(!chatIdentityApplied)previousMusicName=$('profileName')?.textContent||'';
        chatIdentityApplied=true;
        setAvatar(profile,identity.avatar);
        setAvatar(me,identity.avatar);
        if(identity.name){if($('duetMeName'))$('duetMeName').textContent=identity.name;
          if($('profileName'))$('profileName').textContent=identity.name}
      }
      // The dock avatar belongs to the invited partner while together. Keep its existing behavior.
      return;
    }
    if(chatIdentityApplied){
      chatIdentityApplied=false;
      if(previousMusicName&&$('profileName'))$('profileName').textContent=previousMusicName;
    }
    setAvatar(profile,localAvatar);
    setAvatar(dock,localAvatar);
    setAvatar(me,localAvatar);
    if($('duetMeName')&&$('profileName'))$('duetMeName').textContent=$('profileName').textContent;
  }
  async function chooseAvatar(src){
    localAvatar=src;
    try{await avatarPreference(src)}catch(err){console.warn('[Music Avatar] Preference save failed',err)}
    syncImages();
    const overlay=$('wmcMusicAvatarChooser');if(overlay)overlay.hidden=true;
  }
  function loadFile(file){
    if(!file||!/^image\//.test(file.type)||file.size>12*1024*1024)return;
    const reader=new FileReader();
    reader.onload=()=>{
      const img=new Image();
      img.onload=()=>{
        const canvas=document.createElement('canvas');const dim=400;
        canvas.width=dim;canvas.height=dim;
        const ctx=canvas.getContext('2d');if(!ctx)return;
        const size=Math.min(img.naturalWidth,img.naturalHeight);
        ctx.drawImage(img,(img.naturalWidth-size)/2,(img.naturalHeight-size)/2,size,size,0,0,dim,dim);
        const encoded=canvas.toDataURL('image/webp',.88);
        chooseAvatar(encoded.startsWith('data:image/')?encoded:DEFAULT_AVATAR);
      };
      img.src=reader.result;
    };
    reader.readAsDataURL(file);
  }
  function createChooser(){
    if($('wmcMusicAvatarChooser'))return $('wmcMusicAvatarChooser');
    const overlay=document.createElement('div');
    overlay.id='wmcMusicAvatarChooser';overlay.hidden=true;
    const section=document.createElement('section');section.className='wmc-music-avatar-glass';
    section.setAttribute('role','dialog');section.setAttribute('aria-modal','true');
    section.setAttribute('aria-label','选择音乐头像');
    const title=document.createElement('h2');title.className='wmc-music-avatar-title';title.textContent='音乐头像';
    const hint=document.createElement('p');hint.className='wmc-music-avatar-hint';hint.textContent='选择你喜欢的头像';
    const actions=document.createElement('div');actions.className='wmc-music-avatar-options';
    const reset=document.createElement('button');reset.type='button';reset.className='wmc-music-avatar-action';reset.textContent='恢复默认';
    const upload=document.createElement('button');upload.type='button';upload.className='wmc-music-avatar-action';upload.textContent='上传图片';
    const file=document.createElement('input');file.type='file';file.accept='image/*';file.hidden=true;
    reset.addEventListener('click',()=>chooseAvatar(DEFAULT_AVATAR));
    upload.addEventListener('click',()=>file.click());
    file.addEventListener('change',()=>{loadFile(file.files?.[0]);file.value=''});
    actions.append(reset,upload);
    const label=document.createElement('p');label.className='wmc-music-avatar-section';label.textContent='内置头像';
    const grid=document.createElement('div');grid.className='wmc-music-avatar-grid';
    for(const src of BUILTIN){
      const b=document.createElement('button');b.type='button';b.className='wmc-music-avatar-choice';
      b.setAttribute('aria-label','选择内置头像');
      const image=document.createElement('img');image.src=src;image.alt='';b.appendChild(image);
      b.addEventListener('click',()=>chooseAvatar(src));grid.appendChild(b);
    }
    const close=document.createElement('button');close.type='button';close.className='wmc-music-avatar-dismiss';close.textContent='关闭';
    close.addEventListener('click',()=>{overlay.hidden=true});
    overlay.addEventListener('click',e=>{if(e.target===overlay)overlay.hidden=true});
    overlay.addEventListener('keydown',e=>{if(e.key==='Escape')overlay.hidden=true});
    section.append(title,hint,actions,label,grid,close,file);overlay.append(section);document.body.appendChild(overlay);
    return overlay;
  }
  function setupAvatar(){
    const img=$('profileAvatar');if(!img)return;
    img.setAttribute('role','button');img.setAttribute('tabindex','0');
    img.setAttribute('aria-label','选择音乐头像');
    img.addEventListener('click',e=>{e.stopPropagation();createChooser().hidden=false});
    img.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();createChooser().hidden=false}});
    avatarPreference().then(saved=>{
      if(validAvatar(saved))localAvatar=saved;
      syncImages();
    }).catch(e=>console.warn('[Music Avatar] Preference unavailable',e));
  }
  const talkQueue=[];let queueActive=false,queueTimeout=0,replyPending=false;
  function showWaiting(flag){
    replyPending=!!flag;
    const duet=$('duetThemBubble'),thought=$('dockThought'),txt=$('dockThoughtText');
    if(flag&&!queueActive&&isListening()){
      const dots='<span class="wmc-music-reply-dots" aria-hidden="true"><i></i><i></i><i></i></span>';
      if(duet){duet.innerHTML='回复中'+dots;duet.classList.add('wmc-reply-pending')}
      if(thought&&txt){txt.innerHTML='回复中'+dots;thought.classList.add('wmc-reply-pending')}
    }else{
      duet?.classList.remove('wmc-reply-pending');
      thought?.classList.remove('wmc-reply-pending');
    }
  }
  function nextTalk(){
    clearTimeout(queueTimeout);
    const msg=talkQueue.shift();
    const thought=$('dockThought'),thoughtText=$('dockThoughtText'),duet=$('duetThemBubble');
    if(!msg||!isListening()){
      queueActive=false;
      thought?.classList.remove('wmc-reply-queued');duet?.classList.remove('wmc-reply-queued');
      if(replyPending)showWaiting(true);
      return;
    }
    queueActive=true;
    thought?.classList.remove('wmc-reply-pending');duet?.classList.remove('wmc-reply-pending');
    if(thought&&thoughtText){thoughtText.textContent=msg;thought.classList.add('wmc-reply-queued')}
    if(duet){duet.textContent=msg;duet.classList.add('wmc-reply-queued')}
    const duration=Math.max(1700,Math.min(4300,1000+msg.length*75));
    queueTimeout=setTimeout(()=>{
      thought?.classList.remove('wmc-reply-queued');duet?.classList.remove('wmc-reply-queued');
      nextTalk();
    },duration);
  }
  function addToQueue(text){
    const msg=String(text||'').trim();if(!msg||!isListening())return;
    talkQueue.push(msg);if(!queueActive)nextTalk();
  }
  function setupReplyObservation(){
    const list=$('chatList');if(!list)return;
    const observer=new MutationObserver(changes=>{
      for(const change of changes){
        for(const node of change.addedNodes){
          if(node.nodeType!==1)continue;
          const rows=[];
          if(node.matches?.('.chat-msg.them:not(.typing)'))rows.push(node);
          node.querySelectorAll?.('.chat-msg.them:not(.typing)').forEach(row=>rows.push(row));
          for(const row of rows){
            const bubble=row.querySelector('.chat-bubble');
            if(bubble)addToQueue(bubble.textContent);
          }
        }
      }
    });
    observer.observe(list,{childList:true,subtree:true});
    const applyPendingHook=()=>{
      const listen=window.ListenTogether;
      if(!listen||listen.__wmcPendingAnimationLinked)return;
      const original=typeof listen.setReplyPending==='function'?listen.setReplyPending:null;
      try{
        listen.setReplyPending=function(flag){
          if(original)original.apply(this,arguments);
          showWaiting(flag);
        };
        listen.__wmcPendingAnimationLinked=true;
      }catch(e){console.warn('[Music] Reply-state hook unavailable',e)}
    };
    applyPendingHook();
    setTimeout(applyPendingHook,700);
  }
  function syncFont(){
    try{
      const p=parent.document;
      const source=p.querySelector('.phone-container')||p.querySelector('#appWindow')||p.body||p.documentElement;
      const family=parent.getComputedStyle(source).fontFamily;
      if(family)document.documentElement.style.setProperty('--wmc-music-font',family);
    }catch(_){/* Parent style is optional in cross-origin embedding. */}
  }
  function boot(){
    if(!document.body)return;
    setupAvatar();
    setupReplyObservation();
    syncFont();syncImages();
    window.addEventListener('storage',syncImages);
    window.setInterval(()=>{syncImages();syncFont()},1500);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});
  else boot();
})();`;


/* Reuse the existing first-menu redo operation in the second long-press menu. */
(function(w){
  'use strict';
  if(w.__wmcSecondMenuRedoLinked)return;
  w.__wmcSecondMenuRedoLinked=true;
  function attach(){
    const menu=document.getElementById('mmMenu');
    const quick=document.querySelector('#quickMenu [data-quick="redo"]');
    if(!menu||!quick||!menu.querySelector('.mm-item')||menu.querySelector('[data-k="wmc-redo"]'))return;
    const btn=document.createElement('button');
    btn.type='button';btn.className='mm-item';btn.dataset.k='wmc-redo';
    const originalIcon=quick.querySelector('svg');if(originalIcon)btn.appendChild(originalIcon.cloneNode(true));
    const name=document.createElement('span');name.textContent='重回';btn.appendChild(name);
    btn.addEventListener('click',event=>{
      event.stopPropagation();
      const action=document.querySelector('#quickMenu [data-quick="redo"]');
      if(!action)return;
      const popup=document.getElementById('mmOverlay');
      popup?.classList.remove('show');
      popup?.querySelectorAll('.mm-hl').forEach(element=>element.remove());
      menu.classList.remove('show');
      action.click();
    });
    menu.insertBefore(btn,menu.firstChild);
  }
  function initialize(){
    if(!document.body)return;
    const observer=new MutationObserver(records=>{
      for(const record of records){
        if(record.target?.id==='mmMenu'||Array.from(record.addedNodes).some(el=>el.nodeType===1&&(el.id==='mmMenu'||el.querySelector?.('#mmMenu')))){
          attach();break;
        }
      }
    });
    observer.observe(document.body,{subtree:true,childList:true});
    attach();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initialize,{once:true});
  else initialize();
})(window);
