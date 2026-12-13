/* =====================================================================
   Dion Gabriel L. Tabanao — Portfolio v2
   script.js — the "site builds itself" engine + core UI.

   How it works
   ------------
   • Every <section class="module"> is a build module.
   • Every element with class "b" inside it is a build unit. Until it is
     built, CSS draws it as a dashed wireframe labelled with data-tag.
   • When a module scrolls into view it "compiles": units are mounted one
     by one (wireframe wipes away), and server-style logs are written to
     the module's .build-log, the log drawer and the bottom status bar.
   • Other scripts can write logs / hydrate new units via window.SiteBuild.
   ===================================================================== */

(function () {
    'use strict';

    const root      = document.documentElement;
    const BUILD_ON  = root.classList.contains('build-on');
    const sleep     = (ms) => new Promise((r) => setTimeout(r, ms));
    const clamp     = (v, min, max) => Math.min(max, Math.max(min, v));
    const $         = (sel, ctx = document) => ctx.querySelector(sel);
    const $$        = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

    const escapeHtml = (s) => String(s)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

    function timestamp() {
        const d = new Date();
        const p = (n, l = 2) => String(n).padStart(l, '0');
        return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}`;
    }

    /* ─────────────────────────────────────────────────────────────────
       LOGGER — writes to a module's .build-log and to the log drawer
       ───────────────────────────────────────────────────────────────── */
    const LEVEL_LABEL = { info: 'INFO', debug: 'DEBUG', ok: 'OK', warn: 'WARN', err: 'ERROR' };
    const logBody     = $('#logBody');
    const MAX_INLINE  = 4;

    function logLine(level, msgHtml, extraClass = '') {
        const ln = document.createElement('div');
        ln.className = `ln ${extraClass}`.trim();
        ln.innerHTML =
            `<span class="ts">${timestamp()}</span>` +
            `<span class="lvl ${level}">${LEVEL_LABEL[level] || level.toUpperCase()}</span>` +
            `<span class="msg">${msgHtml}</span>`;
        return ln;
    }

    /**
     * log(moduleName, level, message, { html })
     * message is escaped unless opts.html === true.
     */
    function log(moduleName, level, message, opts = {}) {
        const msg  = opts.html ? message : escapeHtml(message);
        const tag  = moduleName ? `<span class="t-dim">[${escapeHtml(moduleName)}]</span> ` : '';
        const done = opts.done ? 'done' : '';

        if (logBody) {
            logBody.appendChild(logLine(level, tag + msg, done));
            while (logBody.children.length > 400) logBody.firstChild.remove();
            logBody.scrollTop = logBody.scrollHeight;
        }

        if (moduleName) {
            const mod = modules.find((m) => m.name === moduleName);
            const box = mod && mod.logEl;
            if (box) {
                box.appendChild(logLine(level, msg, done));
                while (box.children.length > MAX_INLINE) box.firstChild.remove();
            }
        }
    }

    /* ─────────────────────────────────────────────────────────────────
       STATUS BAR
       ───────────────────────────────────────────────────────────────── */
    const bar     = $('#statusbar');
    const sbText  = $('#sbText');
    const sbBar   = $('#sbBar');
    const sbCount = $('#sbCount');
    const sbTime  = $('#sbTime');

    let compileMs = 0;
    let announced = false;

    function updateStatus() {
        const total    = modules.length;
        const built    = modules.filter((m) => m.status === 'built').length;
        const building = modules.filter((m) => m.status === 'building');

        if (sbCount) sbCount.textContent = `${built}/${total} modules`;
        if (sbBar)   sbBar.style.width   = `${(built / total) * 100}%`;
        if (sbTime)  sbTime.textContent  = `Σ ${(compileMs / 1000).toFixed(2)}s`;

        if (built === total) {
            bar && bar.classList.add('success');
            if (sbText) sbText.textContent = '✓ build succeeded';
            if (!announced) {
                announced = true;
                log(null, 'ok', `<b class="t-ok">BUILD SUCCESSFUL</b> — ${total}/${total} modules deployed in ${(compileMs / 1000).toFixed(2)}s`, { html: true });
                toast(`<b>✓ Build succeeded</b> — all ${total} modules deployed`);
            }
        } else if (building.length) {
            if (sbText) sbText.textContent = `compiling ${building.map((m) => m.name).join(', ')}…`;
        } else {
            if (sbText) sbText.textContent = 'idle · scroll to build';
        }
    }

    function toast(html) {
        const t = document.createElement('div');
        t.className = 'toast';
        t.setAttribute('role', 'status');
        t.innerHTML = html;
        document.body.appendChild(t);
        requestAnimationFrame(() => requestAnimationFrame(() => t.classList.add('show')));
        setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 500); }, 3600);
    }

    /* ─────────────────────────────────────────────────────────────────
       EFFECTS — text scramble, count-up, hero terminal
       ───────────────────────────────────────────────────────────────── */
    const GLYPHS = '!<>-_\\/[]{}=+*^?#01ABCDEF';

    function scramble(el, duration = 750) {
        const nodes = [];
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
            acceptNode: (n) => (n.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
        });
        while (walker.nextNode()) nodes.push({ node: walker.currentNode, text: walker.currentNode.nodeValue });
        if (!nodes.length) return;

        const label = el.textContent.replace(/\s+/g, ' ').trim();
        el.setAttribute('aria-label', label);

        const total = nodes.reduce((sum, n) => sum + n.text.length, 0);
        const start = performance.now();

        function frame(now) {
            const progress = clamp((now - start) / duration, 0, 1);
            let revealUpTo = Math.floor(progress * total);
            nodes.forEach(({ node, text }) => {
                let out = '';
                for (let i = 0; i < text.length; i++) {
                    const ch = text[i];
                    if (revealUpTo > 0 || /\s/.test(ch)) out += ch;
                    else out += GLYPHS[(Math.random() * GLYPHS.length) | 0];
                    revealUpTo--;
                }
                node.nodeValue = out;
            });
            if (progress < 1) requestAnimationFrame(frame);
            else {
                nodes.forEach(({ node, text }) => { node.nodeValue = text; });
                el.removeAttribute('aria-label');
            }
        }
        requestAnimationFrame(frame);
    }

    function countUp(el) {
        const target = parseInt(el.dataset.count, 10);
        const pad    = parseInt(el.dataset.pad || '0', 10);
        const suffix = el.dataset.suffix || '';
        const start  = performance.now();
        const dur    = 900;
        (function tick(now) {
            const p = clamp((now - start) / dur, 0, 1);
            const v = Math.round(target * (1 - Math.pow(1 - p, 3)));
            el.textContent = String(v).padStart(pad, '0') + suffix;
            if (p < 1) requestAnimationFrame(tick);
        })(start);
    }

    /* Hero terminal: types a curl request and streams the JSON response */
    const TERM_CMD = 'curl -s localhost:8080/api/v1/whoami';
    const TERM_RESPONSE = [
        [['t-dim', 'HTTP/1.1 200 OK · application/json · 12ms']],
        [['', '{']],
        [['', '  '], ['t-key', '"name"'], ['', ': '], ['t-str', '"Dion Gabriel L. Tabanao"'], ['', ',']],
        [['', '  '], ['t-key', '"role"'], ['', ': '], ['t-str', '"Backend Developer"'], ['', ',']],
        [['', '  '], ['t-key', '"course"'], ['', ': '], ['t-str', '"BS Information Technology"'], ['', ',']],
        [['', '  '], ['t-key', '"school"'], ['', ': '], ['t-str', '"Camarines Norte State College"'], ['', ',']],
        [['', '  '], ['t-key', '"stack"'], ['', ': ['], ['t-str', '"Java"'], ['', ', '], ['t-str', '"Node.js"'], ['', ', '], ['t-str', '"MySQL"'], ['', ', '], ['t-str', '"SQLite"'], ['', '],']],
        [['', '  '], ['t-key', '"projects"'], ['', ': '], ['t-num', '5'], ['', ',']],
        [['', '  '], ['t-key', '"status"'], ['', ': '], ['t-str', '"building"']],
        [['', '}']],
    ];

    const seg = (cls, text) => (cls ? `<span class="${cls}">${escapeHtml(text)}</span>` : escapeHtml(text));
    const renderLine = (parts) => parts.map(([c, t]) => seg(c, t)).join('');

    let terminalStarted = false;
    async function typeTerminal() {
        const code = $('#heroTerm code');
        if (!code || terminalStarted) return;
        terminalStarted = true;

        const prompt = '<span class="t-prompt">$</span> ';
        const cursor = '<span class="t-cursor"></span>';

        for (let i = 0; i <= TERM_CMD.length; i++) {
            code.innerHTML = prompt + escapeHtml(TERM_CMD.slice(0, i)) + cursor;
            await sleep(18 + Math.random() * 26);
        }
        await sleep(260);

        let html = prompt + escapeHtml(TERM_CMD) + '\n';
        for (const line of TERM_RESPONSE) {
            html += renderLine(line) + '\n';
            code.innerHTML = html + cursor;
            await sleep(70);
        }
        code.innerHTML = html + prompt + cursor;
        log('hero', 'info', 'GET /api/v1/whoami → 200 (12ms)');
    }

    /* Hooks run when an individual unit finishes compiling */
    function onUnitBuilt(unit) {
        if (unit.hasAttribute('data-scramble')) scramble(unit);
        $$('[data-count]', unit).forEach(countUp);
        if (unit.classList.contains('term-card')) setTimeout(typeTerminal, 350);
    }

    /* ─────────────────────────────────────────────────────────────────
       BUILD ENGINE
       ───────────────────────────────────────────────────────────────── */
    const modules = $$('.module').map((el) => ({
        el,
        name:   el.dataset.module || el.id || 'module',
        logEl:  $('[data-log]', el),
        status: 'pending',
    }));

    function unitLabel(unit) {
        return (unit.getAttribute('data-tag') || unit.tagName.toLowerCase()).replace(/\s+/g, ' ');
    }

    async function buildModule(mod) {
        if (mod.status !== 'pending') return;
        mod.status = 'building';
        mod.el.classList.add('building');
        updateStatus();

        const t0 = performance.now();
        let mounted = 0;
        let units = $$('.b:not(.is-built)', mod.el);

        log(mod.name, 'info', `GET /modules/${mod.name} → compiling`);
        log(mod.name, 'debug', `resolved ${units.length} components`);

        // Keep going until no unbuilt units remain (handles cards injected mid-build)
        while (units.length) {
            const step = clamp(1100 / units.length, 55, 150);
            for (const unit of units) {
                if (!unit.isConnected) continue;
                unit.classList.add('is-building');
                await sleep(step);
                unit.classList.remove('is-building');
                unit.classList.add('is-built');
                mounted++;
                onUnitBuilt(unit);
                log(mod.name, 'debug', `mount ${unitLabel(unit)}`);
            }
            units = $$('.b:not(.is-built)', mod.el);
        }

        const dt = Math.round(performance.now() - t0);
        compileMs += dt;
        mod.status = 'built';
        mod.el.classList.remove('building');
        mod.el.classList.add('built');
        log(mod.name, 'ok', `✓ compiled <b>${escapeHtml(mod.name)}</b> in ${dt}ms · ${mounted} components`, { html: true, done: true });
        updateStatus();
    }

    /** Mark freshly injected units inside an already-built module as built. */
    async function hydrate(container) {
        const mod = modules.find((m) => m.el.contains(container));
        if (!BUILD_ON || !mod) {
            $$('.b', container).forEach((u) => u.classList.add('is-built'));
            return;
        }
        if (mod.status !== 'built') return; // pending/building modules pick them up themselves
        const units = $$('.b:not(.is-built)', container);
        for (const unit of units) {
            unit.classList.add('is-building');
            await sleep(90);
            unit.classList.remove('is-building');
            unit.classList.add('is-built');
            onUnitBuilt(unit);
            log(mod.name, 'debug', `hot-reload ${unitLabel(unit)}`);
        }
    }

    function startBuildObserver() {
        const io = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                const mod = modules.find((m) => m.el === entry.target);
                if (mod) { io.unobserve(entry.target); buildModule(mod); }
            });
        }, { threshold: 0.08, rootMargin: '0px 0px -12% 0px' });

        modules.forEach((m) => { if (m.status === 'pending') io.observe(m.el); });
    }

    /* ─────────────────────────────────────────────────────────────────
       BOOT SEQUENCE
       ───────────────────────────────────────────────────────────────── */
    async function runBoot() {
        const boot   = $('#boot');
        const out    = $('#bootOut');
        const barEl  = $('#bootBar');
        const skipEl = $('#bootSkip');
        if (!boot || !out) return;

        let skipped = false;
        const skip = () => { skipped = true; };
        const onKey = (e) => { if (['Enter', 'Escape', ' '].includes(e.key)) { e.preventDefault(); skip(); } };
        skipEl && skipEl.addEventListener('click', skip);
        boot.addEventListener('click', (e) => { if (e.target === boot) skip(); });
        document.addEventListener('keydown', onKey);
        root.style.overflow = 'hidden';
        skipEl && skipEl.focus({ preventScroll: true });

        const t0       = performance.now();
        const imgCount = document.images.length;
        const routes   = $$('.nav-link').map((a) => '/' + a.textContent.replace(/^\d+/, '').trim()).join(' ');
        const cmd      = 'npm run build';
        const cursor   = '<span class="cursor"></span>';
        let html       = '';

        const wait = async (ms) => { if (!skipped) await sleep(ms); };
        const paint = (extra = '') => { out.innerHTML = html + extra; };
        const progress = (p) => { if (barEl) barEl.style.width = `${p}%`; };

        // 1 — type the command
        for (let i = 0; i <= cmd.length && !skipped; i++) {
            paint(`<span class="p">dion@portfolio</span>:<span class="inf">~</span>$ <span class="c">${cmd.slice(0, i)}</span>${cursor}`);
            await sleep(32 + Math.random() * 30);
        }
        html += `<span class="p">dion@portfolio</span>:<span class="inf">~</span>$ <span class="c">${cmd}</span>\n`;
        html += `<span class="dim">&gt; dion-portfolio@2.0.0 build\n&gt; node build.js --env=production</span>\n\n`;
        paint(cursor);
        progress(12);
        await wait(260);

        // 2 — stream build steps
        const steps = [
            ['inf', 'info', `loading environment ........ production`],
            ['inf', 'info', `resolving assets ........... ${imgCount} files`],
            ['inf', 'info', `mapping routes ............. ${routes}`],
            ['inf', 'info', `registering services ....... github-api · emailjs · leaflet`],
            ['inf', 'info', `queueing modules ........... ${modules.length} (lazy, on scroll)`],
        ];
        for (let i = 0; i < steps.length; i++) {
            const [cls, lvl, text] = steps[i];
            html += `  <span class="${cls}">${lvl}</span>  ${escapeHtml(text)}\n`;
            paint(cursor);
            progress(12 + ((i + 1) / steps.length) * 76);
            await wait(170 + Math.random() * 120);
        }

        const ms = Math.round(performance.now() - t0);
        html += `  <span class="ok">ok</span>    compiled app shell in ${ms}ms\n\n`;
        html += `<span class="ok">→</span> <span class="c">ready.</span> <span class="dim">modules will compile as you scroll.</span>\n`;
        paint(cursor);
        progress(100);
        await wait(520);

        // 3 — dismiss
        document.removeEventListener('keydown', onKey);
        boot.classList.add('done');
        root.style.overflow = '';
        try { sessionStorage.setItem('dgt-booted', '1'); } catch (_) { /* private mode */ }
        log(null, 'info', `app shell ready in ${ms}ms — ${modules.length} modules queued`);
        setTimeout(() => boot.remove(), 600);
    }

    /* ─────────────────────────────────────────────────────────────────
       NAVIGATION
       ───────────────────────────────────────────────────────────────── */
    function initNav() {
        const nav    = $('#nav');
        const toggle = $('.nav-toggle');
        const menu   = $('#navMenu');
        const links  = $$('.nav-link');

        const closeMenu = () => {
            if (!menu || !toggle) return;
            menu.classList.remove('open');
            toggle.classList.remove('open');
            toggle.setAttribute('aria-expanded', 'false');
        };

        toggle && toggle.addEventListener('click', (e) => {
            e.stopPropagation();
            const open = menu.classList.toggle('open');
            toggle.classList.toggle('open', open);
            toggle.setAttribute('aria-expanded', String(open));
        });
        links.forEach((l) => l.addEventListener('click', closeMenu));
        document.addEventListener('click', (e) => {
            if (menu && toggle && !menu.contains(e.target) && !toggle.contains(e.target)) closeMenu();
        });
        window.addEventListener('resize', () => { if (window.innerWidth > 960) closeMenu(); });

        // Smooth scroll for in-page anchors, offset by the fixed nav
        $$('a[href^="#"]').forEach((a) => {
            a.addEventListener('click', (e) => {
                const id = a.getAttribute('href');
                if (id.length < 2) return;
                const target = $(id);
                if (!target) return;
                e.preventDefault();
                const top = id === '#home' ? 0 : target.getBoundingClientRect().top + window.scrollY - (nav ? nav.offsetHeight : 0) + 1;
                window.scrollTo({ top, behavior: BUILD_ON ? 'smooth' : 'auto' });
                history.replaceState(null, '', id);
            });
        });

        // Active link + nav background
        const sections = links.map((l) => $(l.getAttribute('href'))).filter(Boolean);
        function onScroll() {
            const y = window.scrollY;
            nav && nav.classList.toggle('scrolled', y > 20);

            let current = sections[0];
            const probe = y + window.innerHeight * 0.35;
            sections.forEach((s) => { if (s.offsetTop <= probe) current = s; });
            if (window.innerHeight + y >= document.body.scrollHeight - 4) current = sections[sections.length - 1];

            links.forEach((l) => l.classList.toggle('active', current && l.getAttribute('href') === `#${current.id}`));
        }
        window.addEventListener('scroll', onScroll, { passive: true });
        onScroll();
    }

    /* ─────────────────────────────────────────────────────────────────
       STATUS BAR BUTTONS + LOG DRAWER
       ───────────────────────────────────────────────────────────────── */
    function initStatusbar() {
        const drawer = $('#logDrawer');
        const btn    = $('#sbLogs');
        const close  = $('#logClose');
        const top    = $('#sbTop');

        const setOpen = (open) => {
            if (!drawer || !btn) return;
            drawer.classList.toggle('open', open);
            drawer.setAttribute('aria-hidden', String(!open));
            btn.setAttribute('aria-expanded', String(open));
            if (open && logBody) logBody.scrollTop = logBody.scrollHeight;
        };

        btn   && btn.addEventListener('click', () => setOpen(!drawer.classList.contains('open')));
        close && close.addEventListener('click', () => setOpen(false));
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });
        top   && top.addEventListener('click', () => window.scrollTo({ top: 0, behavior: BUILD_ON ? 'smooth' : 'auto' }));
    }

    /* ─────────────────────────────────────────────────────────────────
       OTHER PROJECTS TOGGLE
       ───────────────────────────────────────────────────────────────── */
    function initOtherProjects() {
        const btn   = $('#otherProjectsToggle');
        const panel = $('#otherProjectsPanel');
        if (!btn || !panel) return;

        btn.addEventListener('click', () => {
            const open = !panel.classList.contains('open');
            panel.classList.toggle('open', open);
            btn.setAttribute('aria-expanded', String(open));
            panel.setAttribute('aria-hidden', String(!open));
            log('projects', 'info', open ? '$ ls ./other-projects → 3 items' : 'collapsed ./other-projects');
            if (open) setTimeout(() => panel.scrollIntoView({ behavior: BUILD_ON ? 'smooth' : 'auto', block: 'nearest' }), 250);
        });
    }

    /* ─────────────────────────────────────────────────────────────────
       INIT
       ───────────────────────────────────────────────────────────────── */
    window.SiteBuild = { log, hydrate };

    const year = $('#year');
    if (year) year.textContent = new Date().getFullYear();

    initNav();
    initStatusbar();
    initOtherProjects();

    if (!BUILD_ON) {
        // Reduced motion / no animation: everything is "pre-built"
        $('#boot') && $('#boot').remove();
        $$('.b').forEach((u) => u.classList.add('is-built'));
        modules.forEach((m) => { m.status = 'built'; m.el.classList.add('built'); });
        announced = true;
        updateStatus();
        log(null, 'ok', 'reduced motion: serving pre-built bundle');
        return;
    }

    updateStatus();

    let firstVisit = true;
    try { firstVisit = !sessionStorage.getItem('dgt-booted'); } catch (_) { /* ignore */ }
    const skipBoot = !firstVisit || (location.hash && location.hash.length > 1);

    (skipBoot ? Promise.resolve($('#boot') && $('#boot').remove()) : runBoot()).then(() => {
        startBuildObserver();
    });

    /* Console greeting */
    console.log('%c dion@backend:~$ %c hey, thanks for reading the source!',
        'background:#3ee6a0;color:#04140d;font-weight:700;padding:2px 4px;border-radius:3px;',
        'color:#aab6c4;');
    console.log('%cTip: click "logs" in the status bar to tail the build log.', 'color:#6e7b8c;');
})();
