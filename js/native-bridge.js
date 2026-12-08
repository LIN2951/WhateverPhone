/* APK 原生桥：只在安卓 APK 里生效，网页中直接跳过。
   - 音乐后台播放：开启前台服务，切到后台/锁屏也不断
   - 小巧的音乐通知：单行「歌名 · 歌手」+ 上一首/播放/下一首，不使用系统大号媒体卡片
   - 聊天后台通知：应用在后台时收到新回复，弹一条简短通知
   - 安卓返回键 / 返回手势：返回上一级，桌面再返回则退到后台（音乐不会停） */
(function () {
    'use strict';
    const Cap = window.Capacitor;
    if (!Cap || !Cap.isNativePlatform || !Cap.isNativePlatform()) return;
    const Plugins = Cap.Plugins || {};
    const Media = Plugins.WhateverMedia;
    const App = Plugins.App;

    /* ---------- 返回键 ---------- */
    if (App && App.addListener) {
        App.addListener('backButton', () => {
            if (window.WhateverBack && window.WhateverBack.appOpen()) {
                window.WhateverBack.handle();
            } else if (App.minimizeApp) {
                App.minimizeApp();   // 桌面上按返回 → 退到后台，音乐继续播放
            }
        });
    }
    if (!Media) return;

    try { Media.requestPermission && Media.requestPermission(); } catch (_) {}

    /* ---------- 音乐：找到播放器 iframe ---------- */
    function musicDoc() {
        const frames = [window.__whateverMusicFrame].concat(
            Array.from(document.querySelectorAll('#wmc-persistent-music iframe, #appWindow iframe')));
        for (const f of frames) {
            try { if (f && f.contentDocument && f.contentDocument.getElementById('realAudio')) return f.contentDocument; } catch (_) {}
        }
        return null;
    }
    function musicWin() { const d = musicDoc(); return d && d.defaultView; }

    let lastKey = '';
    function pushState(force) {
        const d = musicDoc();
        if (!d) return;
        const a = d.getElementById('realAudio');
        const hasSrc = !!(a && (a.currentSrc || a.src));
        const title = (d.getElementById('playingTrackName') || {}).textContent || '';
        const artist = (d.getElementById('playingTrackArtist') || {}).textContent || '';
        const playing = !!a && !a.paused && !a.ended;
        const key = [hasSrc, title, artist, playing].join('|');
        if (!force && key === lastKey) return;
        // 通知被用户关闭后，直到重新开始播放前都不再弹出
        if (lastKey === 'closed' && !playing) return;
        lastKey = key;
        if (!hasSrc) { Media.stop().catch(() => {}); return; }
        Media.update({ title: title.trim() || '正在播放', artist: artist.trim(), playing }).catch(() => {});
    }

    function bindAudio() {
        const d = musicDoc();
        if (!d) return;
        const a = d.getElementById('realAudio');
        if (!a || a.__wpNativeBound) return;
        a.__wpNativeBound = true;
        ['play', 'playing', 'pause', 'ended', 'loadedmetadata', 'emptied'].forEach(ev => a.addEventListener(ev, () => pushState(false)));
        pushState(true);
    }
    // 音乐 iframe 何时创建不确定，低频检查一次即可
    setInterval(() => { bindAudio(); pushState(false); }, 1500);

    Media.addListener('action', (e) => {
        const w = musicWin();
        if (!w) return;
        try {
            if (e.action === 'toggle') w.togglePlayState && w.togglePlayState();
            else if (e.action === 'next') w.nextTrack && w.nextTrack();
            else if (e.action === 'prev') w.prevTrack && w.prevTrack();
            else if (e.action === 'open') { if (window.openApp) window.openApp('music'); }
            else if (e.action === 'close') {
                const a = w.document.getElementById('realAudio');
                if (a && !a.paused) w.togglePlayState ? w.togglePlayState() : a.pause();
                lastKey = 'closed';
                return;
            }
        } catch (err) { console.warn('[Native] media action failed', err); }
        setTimeout(() => pushState(true), 300);
    });

    /* ---------- 聊天后台通知 ---------- */
    let foreground = true;
    if (App && App.addListener) App.addListener('appStateChange', s => { foreground = !!s.isActive; });
    document.addEventListener('visibilitychange', () => { foreground = !document.hidden; });
    const seen = new Map();
    window.WhateverNotifyHook = function (contacts) {
        if (!Array.isArray(contacts)) return;
        for (const c of contacts) {
            const msgs = Array.isArray(c && c.msgs) ? c.msgs : [];
            const id = String(c && c.id);
            const prev = seen.get(id);
            seen.set(id, msgs.length);
            if (prev === undefined || msgs.length <= prev || foreground) continue;
            const last = msgs[msgs.length - 1];
            if (!last || last.me || typeof last.text !== 'string' || !last.text.trim()) continue;
            const text = last.text.replace(/\s+/g, ' ').trim();
            Media.notify({
                id: Math.abs(hash(id)) % 100000 + 1000,
                title: String(c.name || '新消息'),
                body: text.length > 40 ? text.slice(0, 40) + '…' : text
            }).catch(() => {});
        }
    };
    function hash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }
})();
