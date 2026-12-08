/* 返回手势 / 返回键支持
   - 手机浏览器：侧边滑动返回、系统返回键 → 先返回应用内的上一级，没有上一级再回到桌面
   - iPhone 主屏幕模式 / 没有系统手势的环境：从屏幕左边缘向右滑即可返回
   - APK：安卓返回键/返回手势走同一套逻辑（由 Capacitor 的 backButton 事件调用 WhateverBack.handle()） */
(function () {
    'use strict';
    if (window.WhateverBack) return;

    const BACK_SELECTORS = [
        '[aria-label*="返回"]', '[title*="返回"]', '[aria-label*="关闭"]', '[title*="关闭"]',
        '[aria-label="Back"]', '[aria-label="back"]', '[aria-label="Close"]',
        '.back', '.back-btn', '.btn-back', '.nav-back', '.header-back', '.icon-back',
        '[class*="back-btn"]', '[class*="-back"]', '[class*="Back"]',
        '[onclick*="close"]', '[onclick*="Close"]', '[onclick*="back"]', '[onclick*="Back"]',
        '[data-action="back"]', '[data-action="close"]'
    ].join(',');
    // 这些按钮的作用是"退出整个应用"，只有在没有更深层级时才使用
    const EXIT_RE = /exitMusicApp|exitMessagesToHome|closeApp\(|返回小手机|返回桌面|返回主屏/;

    let ignorePop = 0;
    let appEntry = false;   // 当前历史记录里是否有一条"应用已打开"的记录

    function win() { return document.getElementById('appWindow'); }
    function appOpen() {
        const w = win();
        if (!w || !w.classList.contains('active')) return false;
        // 音乐保活模式下 appWindow 可能被裁剪隐藏，此时视为桌面
        return w.style.pointerEvents !== 'none';
    }

    function isActuallyVisible(el, doc) {
        if (!el || !el.getBoundingClientRect) return false;
        const r = el.getBoundingClientRect();
        if (r.width < 4 || r.height < 4) return false;
        const view = doc.defaultView;
        if (r.bottom < 0 || r.right < 0 || r.top > view.innerHeight || r.left > view.innerWidth) return false;
        const cs = view.getComputedStyle(el);
        if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) < 0.05 || cs.pointerEvents === 'none') return false;
        const x = Math.min(view.innerWidth - 1, Math.max(0, r.left + r.width / 2));
        const y = Math.min(view.innerHeight - 1, Math.max(0, r.top + r.height / 2));
        const hit = doc.elementFromPoint(x, y);
        return !!hit && (hit === el || el.contains(hit) || hit.contains(el));
    }

    function searchRoots() {
        const roots = [];
        const w = win();
        const persistent = document.getElementById('wmc-persistent-music');
        if (persistent && persistent.querySelector('iframe') && getComputedStyle(persistent).opacity !== '0' &&
            !/100%/.test(persistent.style.clipPath || '')) {
            persistent.querySelectorAll('iframe').forEach(f => { try { if (f.contentDocument) roots.push({ doc: f.contentDocument, scope: f.contentDocument }); } catch (_) {} });
        }
        if (w) {
            w.querySelectorAll('iframe').forEach(f => { try { if (f.contentDocument) roots.push({ doc: f.contentDocument, scope: f.contentDocument }); } catch (_) {} });
            roots.push({ doc: document, scope: w });
            // 有些应用会把弹窗挂到 body 上
            roots.push({ doc: document, scope: document.body, bodyLevel: true });
        }
        return roots;
    }

    function findInnerBack() {
        let exitBtn = null;
        for (const { doc, scope, bodyLevel } of searchRoots()) {
            let list;
            try { list = Array.from(scope.querySelectorAll(BACK_SELECTORS)); } catch (_) { continue; }
            const w = win();
            const candidates = [];
            for (let el of list) {
                // 图标 <i> 之类往上找到真正可点的按钮
                const clickable = el.closest('button,a,[role="button"],[onclick]') || el;
                if (bodyLevel && w && w.contains(clickable)) continue;
                if (bodyLevel && clickable.closest('#homeScreen')) continue;
                if (candidates.includes(clickable)) continue;
                if (!isActuallyVisible(clickable, doc)) continue;
                candidates.push(clickable);
            }
            // DOM 越靠后通常越是上层（弹窗、二级页），优先使用
            for (let i = candidates.length - 1; i >= 0; i--) {
                const el = candidates[i];
                const sig = (el.getAttribute('onclick') || '') + ' ' + (el.getAttribute('aria-label') || '') + ' ' + (el.title || '');
                if (EXIT_RE.test(sig)) { exitBtn = exitBtn || el; continue; }
                return { el, exit: false };
            }
        }
        return exitBtn ? { el: exitBtn, exit: true } : null;
    }

    function pushAppEntry() {
        try { history.pushState({ whateverApp: true }, ''); appEntry = true; } catch (_) {}
    }

    /* 执行一次"返回"。返回 true 表示已处理（仍停留在小手机里） */
    function handle() {
        if (!appOpen()) return false;
        const target = findInnerBack();
        if (target && !target.exit) {
            try { target.el.click(); } catch (_) {}
            return true;
        }
        window.__whateverBackClosing = true;
        try { window.closeApp && window.closeApp(); } finally {
            setTimeout(() => { lastOpen = appOpen(); window.__whateverBackClosing = false; }, 80);
        }
        return true;
    }

    window.addEventListener('popstate', () => {
        if (ignorePop > 0) { ignorePop--; return; }
        appEntry = false;
        if (!appOpen()) return;
        handle();
        // 仍在应用里（只是返回了上一级）→ 补回一条记录，下次返回继续生效
        setTimeout(() => { if (appOpen() && !appEntry) pushAppEntry(); }, 120);
    });

    /* 监听应用窗口的打开/关闭（不改写 openApp/closeApp，兼容音乐保活等各种模块的包装） */
    let lastOpen = false;
    function syncState() {
        const open = appOpen();
        if (open === lastOpen) return;
        lastOpen = open;
        if (open) {
            if (!appEntry) pushAppEntry();
        } else if (appEntry && !window.__whateverBackClosing) {
            // 通过应用内按钮关闭时，顺手退掉多余的历史记录，避免要按很多次返回
            appEntry = false; ignorePop++;
            try { history.back(); } catch (_) { ignorePop--; }
        }
    }
    function observeWindow() {
        const w = win();
        if (!w) return false;
        let t = 0;
        new MutationObserver(() => { clearTimeout(t); t = setTimeout(syncState, 30); })
            .observe(w, { attributes: true, attributeFilter: ['class', 'style'] });
        syncState();
        return true;
    }
    if (!observeWindow()) document.addEventListener('DOMContentLoaded', observeWindow, { once: true });

    /* 左边缘右滑返回：iOS 主屏幕模式、APK 内都可用；安卓浏览器自带系统手势，不重复处理 */
    const ua = navigator.userAgent;
    const isApk = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
    const isAndroidBrowser = /Android/i.test(ua) && !isApk;
    if (!isAndroidBrowser) installEdgeSwipe();

    function installEdgeSwipe() {
        const EDGE = 24, TRIGGER = 70;
        let sx = 0, sy = 0, tracking = false, hint = null;
        function ensureHint() {
            if (hint) return hint;
            hint = document.createElement('div');
            hint.id = 'wpBackHint';
            hint.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>';
            document.body.appendChild(hint);
            return hint;
        }
        function onStart(e, doc) {
            if (!appOpen() || e.touches.length !== 1) return;
            const t = e.touches[0];
            let x = t.clientX;
            try { const fe = doc.defaultView.frameElement; if (fe) x += fe.getBoundingClientRect().left; } catch (_) {}
            if (x > EDGE) return;
            tracking = true; sx = t.screenX; sy = t.screenY;
        }
        function onMove(e) {
            if (!tracking) return;
            const t = e.touches[0];
            const dx = t.screenX - sx, dy = Math.abs(t.screenY - sy);
            if (dy > 60 && dy > dx) { tracking = false; hide(); return; }
            if (dx > 8) {
                const h = ensureHint();
                const p = Math.min(1, dx / TRIGGER);
                h.style.transform = 'translate(' + (Math.min(dx, TRIGGER) * 0.5 - 28) + 'px,-50%) scale(' + (0.7 + p * 0.3) + ')';
                h.style.opacity = String(p);
                h.style.top = (t.clientY) + 'px';
                h.classList.toggle('ready', p >= 1);
                if (e.cancelable) e.preventDefault();
            }
        }
        function hide() { if (hint) { hint.style.opacity = '0'; hint.classList.remove('ready'); } }
        function onEnd(e) {
            if (!tracking) return;
            tracking = false;
            const t = e.changedTouches[0];
            const dx = t.screenX - sx;
            hide();
            if (dx >= TRIGGER) {
                if (appEntry) history.back(); else handle();
            }
        }
        function bind(doc) {
            if (!doc || doc.__wpEdgeBound) return;
            doc.__wpEdgeBound = true;
            doc.addEventListener('touchstart', e => onStart(e, doc), { passive: true, capture: true });
            doc.addEventListener('touchmove', onMove, { passive: false, capture: true });
            doc.addEventListener('touchend', onEnd, { passive: true, capture: true });
            doc.addEventListener('touchcancel', () => { tracking = false; hide(); }, { passive: true, capture: true });
        }
        bind(document);
        // 音乐等 iframe 应用里也要能滑
        let queued = false;
        new MutationObserver(() => {
            if (queued) return; queued = true;
            setTimeout(() => {
                queued = false;
                document.querySelectorAll('#appWindow iframe, #wmc-persistent-music iframe').forEach(f => {
                    const go = () => { try { bind(f.contentDocument); } catch (_) {} };
                    go();
                    if (!f.__wpLoadBound) { f.__wpLoadBound = true; f.addEventListener('load', go); }
                });
            }, 300);
        }).observe(document.body || document.documentElement, { childList: true, subtree: true });
    }

    window.WhateverBack = { handle, appOpen };
})();
