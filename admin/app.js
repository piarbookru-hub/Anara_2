'use strict';

if (typeof CMS_CONFIG === 'undefined') {
    document.body.innerHTML = '<p style="padding:40px;color:#ff4444;">Не найден config.js (CMS_CONFIG). Проверьте, что файл лежит рядом с этой страницей.</p>';
    throw new Error('CMS_CONFIG is not defined');
}

const LINK_COLORS = { inherit: null, brown: '#8B4513', lightbrown: '#CD853F' };
const XHTML_NS = 'http://www.w3.org/1999/xhtml';
const SVG_NS = 'http://www.w3.org/2000/svg';
const ATTR_NAMES = ['alt', 'title', 'aria-label', 'placeholder'];
const META_FIELDS = [
    { key: 'title', label: 'Заголовок страницы (<title>)' },
    { key: 'description', label: 'Meta description', name: 'description', multiline: true },
    { key: 'og:title', label: 'og:title', property: 'og:title' },
    { key: 'og:description', label: 'og:description', property: 'og:description', multiline: true },
    { key: 'og:image:alt', label: 'og:image:alt', property: 'og:image:alt' }
];

const PREVIEW_SANDBOX = 'allow-same-origin allow-scripts allow-popups allow-popups-to-escape-sandbox';
const VIEW_SANDBOX = 'allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox';

const $ = id => document.getElementById(id);

const mkStore = st => ({
    get: k => { try { return st.getItem(k); } catch { return null; } },
    set: (k, v) => { try { st.setItem(k, v); } catch {} },
    del: k => { try { st.removeItem(k); } catch {} }
});
let ls, ss;
try { ls = mkStore(localStorage); } catch { ls = { get: () => null, set() {}, del() {} }; }
try { ss = mkStore(sessionStorage); } catch { ss = { get: () => null, set() {}, del() {} }; }

ls.del('gh_token');
let token = ss.get('gh_token');
let pending = {};
let editKind = null, editKey = null, editImagePath = null, pendingImg = null, statusTimer = null, lastFocus = null;
let editOrigText = null, editOrigImg = null, editOrigMeta = null, editOrigAttrs = null;
let imagePickGen = 0;
let currentFile = ls.get('cms_currentFile') || 'index.html';
let viewModeUrl = null;
let siteBaseUrl = '';
let siteBasePath = '/';
let repoDeployId = null;
let deployPollGen = 0;
const API = `https://api.github.com/repos/${CMS_CONFIG.owner}/${CMS_CONFIG.repo}`;

$('projectNameHeader').textContent = CMS_CONFIG.projectName || 'Редактор';

function saveCurrentFile() { ls.set('cms_currentFile', currentFile); }

try {
    const loc = window.location;
    const pathParts = loc.pathname.split('/').filter(Boolean);
    if (pathParts.length > 0) {
        const lastPart = pathParts[pathParts.length - 1];
        if (lastPart.endsWith('.html')) pathParts.pop();
        const secondLast = pathParts[pathParts.length - 1];
        if (secondLast === 'admin' || secondLast === 'panel') pathParts.pop();
        if (pathParts.length > 0) {
            siteBaseUrl = loc.origin + '/' + pathParts.join('/') + '/';
            siteBasePath = '/' + pathParts.join('/') + '/';
        } else { siteBaseUrl = loc.origin + '/'; siteBasePath = '/'; }
    } else { siteBaseUrl = loc.origin + '/'; siteBasePath = '/'; }
} catch {
    siteBaseUrl = window.location.origin + '/';
    siteBasePath = '/';
}

function siteBasePathNoSlash() {
    return siteBasePath.replace(/\/+$/, '');
}

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const encPath = p => p.split('/').map(encodeURIComponent).join('/');

function pageUrl(file = currentFile) { return new URL(encPath(file), siteBaseUrl); }

function safeAbs(href) {
    try {
        const u = new URL(href, pageUrl());
        return ['http:', 'https:', 'tel:', 'mailto:'].includes(u.protocol) ? u.href : null;
    } catch { return null; }
}
function openSafe(href) { const u = safeAbs(href); if (u) window.open(u, '_blank', 'noopener'); }
function validLinkUrl(u) {
    if (!u) return true;
    if (u.startsWith('#')) return true;
    return !!safeAbs(u);
}

function isAdminSelf(file) {
    try {
        const norm = p => p.replace(/index\.html?$/i, '').replace(/\/+$/, '');
        const u = new URL(encPath(file), siteBaseUrl);
        return u.origin === window.location.origin && norm(u.pathname) === norm(window.location.pathname);
    } catch { return false; }
}

function resolveRepoPath(src) {
    try {
        const dirUrl = new URL(encPath(currentFile), 'https://repo.local/');
        const u = new URL(src, dirUrl);
        let p = decodeURIComponent(u.pathname);
        if (src.startsWith('/') && siteBasePath !== '/' && p.startsWith(siteBasePath)) p = p.slice(siteBasePath.length);
        p = p.replace(/^\/+/, '');
        return p || null;
    } catch { return null; }
}

function updatePageIndicator() {
    const el = $('currentPageIndicator');
    const box = $('pageIndicatorBox');
    if (!el) return;
    if (viewModeUrl) {
        el.textContent = 'просмотр: ' + viewModeUrl.replace(/^https?:\/\//, '');
        if (box) { box.classList.add('viewmode'); box.title = 'Режим просмотра (без редактирования).'; }
    } else {
        el.textContent = currentFile;
        if (box) { box.classList.remove('viewmode'); box.title = 'Текущая страница (сохраняется при F5)'; }
    }
}

function newDeployId() { return 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

function readDeployId(html) {
    const m = html.match(/<meta\s+name=["']cms-deploy-id["']\s+content=["']([^"']+)["']/i);
    return m ? m[1] : null;
}

function stampDeployId(html, id) {
    const tag = `<meta name="cms-deploy-id" content="${id}">`;
    if (/<meta\s+name=["']cms-deploy-id["']/i.test(html)) {
        return html.replace(/<meta\s+name=["']cms-deploy-id["'][^>]*>/i, tag);
    }
    if (/<meta\s+charset[^>]*>/i.test(html)) return html.replace(/<meta\s+charset[^>]*>/i, m => m + '\n' + tag);
    if (/<head(\s[^>]*)?>/.test(html)) return html.replace(/<head(\s[^>]*)?>/i, m => m + '\n' + tag);
    return html.replace(/^(<!DOCTYPE[^>]*>\s*)?/i, m => m + tag + '\n');
}

function setDeployBadge(state, html) {
    const b = $('deployBadge');
    if (!b) return;
    if (state === 'idle') { b.className = 'deploy-badge'; b.style.display = 'none'; b.innerHTML = ''; return; }
    b.className = 'deploy-badge ' + state;
    b.style.display = 'inline-flex';
    b.innerHTML = html;
}

async function fetchLiveDeployId() {
    const u = pageUrl();
    u.searchParams.set('cb', Date.now());
    const res = await fetch(u.href, { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return readDeployId(await res.text());
}

async function verifyDeploy(expectedId, singleCheck) {
    const gen = ++deployPollGen;
    if (!expectedId) { setDeployBadge('unknown', 'ℹ Нет метки'); return; }
    try {
        const live = await fetchLiveDeployId();
        if (gen !== deployPollGen) return;
        if (live === expectedId) { setDeployBadge('live', '<span class="spin">✓</span> Сайт обновлён'); return; }
        setDeployBadge('pending', '<span class="spin">⟳</span> Деплой...');
        if (singleCheck) return;
        for (let i = 0; i < 30; i++) {
            await new Promise(r => setTimeout(r, 4000));
            if (gen !== deployPollGen) return;
            let live2 = null;
            try { live2 = await fetchLiveDeployId(); } catch {}
            if (gen !== deployPollGen) return;
            if (live2 === expectedId) {
                setDeployBadge('live', '<span class="spin">✓</span> Сайт обновлён');
                showStatus('✓ Хостинг задеплоил изменения — сайт обновлён!', 'success');
                return;
            }
        }
        setDeployBadge('unknown', '? Долгий деплой (клик — проверить)');
    } catch (e) {
        if (gen !== deployPollGen) return;
        setDeployBadge('unknown', '? Не проверить');
    }
}

const b64d = b => {
    const clean = String(b).replace(/\s+/g, '');
    try { return new TextDecoder().decode(Uint8Array.from(atob(clean), c => c.charCodeAt(0))); }
    catch (e) { return atob(clean); }
};
const b64e = s => {
    const bytes = new TextEncoder().encode(s);
    let result = '';
    for (let i = 0; i < bytes.length; i += 8192) result += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(result);
};
const keepWs = (old, nv) => old.match(/^\s*/)[0] + nv.trim() + old.match(/\s*$/)[0];

function showStatus(msg, type = 'success') {
    const bar = $('statusBar');
    clearTimeout(statusTimer);
    bar.textContent = msg;
    bar.className = 'status-bar show ' + type;
    const timeout = type === 'error' ? 8000 : 4500;
    statusTimer = setTimeout(() => bar.classList.remove('show'), timeout);
}

function markUnsaved() { $('unsavedBadge').classList.toggle('show', Object.keys(pending).length > 0); }

async function gh(url, opts = {}) {
    const res = await fetch(url, {
        ...opts, cache: 'no-store',
        headers: { 'Authorization': 'Bearer ' + token, 'Accept': 'application/vnd.github+json', ...(opts.headers || {}) }
    });
    if (!res.ok) {
        const raw = await res.text();
        let msg = raw;
        try { msg = (JSON.parse(raw)).message || raw; } catch {}
        const err = new Error(`HTTP ${res.status}: ${msg}`);
        err.status = res.status; err.body = msg;
        throw err;
    }
    return res;
}

async function getFile(path, ref = CMS_CONFIG.branch) {
    const url = `${API}/contents/${encPath(path)}?ref=${encodeURIComponent(ref)}`;
    const d = await (await gh(url)).json();
    let text;
    if (d.encoding === 'base64' && d.content) text = b64d(d.content);
    else text = await (await gh(url, { headers: { 'Accept': 'application/vnd.github.raw+json' } })).text();
    return { text, sha: d.sha };
}

async function getSha(path) {
    try { return (await (await gh(`${API}/contents/${encPath(path)}?ref=${encodeURIComponent(CMS_CONFIG.branch)}`)).json()).sha; }
    catch (e) { if (e.status === 404) return null; throw e; }
}

async function putFile(path, b64, sha, message) {
    const body = { message: message || `Обновление ${path}`, content: b64, branch: CMS_CONFIG.branch };
    if (sha) body.sha = sha;
    return (await gh(`${API}/contents/${encPath(path)}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    })).json();
}

function branchRefPath() {
    return 'heads/' + String(CMS_CONFIG.branch).split('/').map(encodeURIComponent).join('/');
}

async function getBranchHead() {
    const refPath = branchRefPath();
    const ref = await (await gh(`${API}/git/ref/${refPath}`)).json();
    if (!ref.object || !ref.object.sha) throw new Error(`Не удалось получить ветку "${CMS_CONFIG.branch}"`);
    return { refPath, sha: ref.object.sha };
}

async function commitFiles(ref, files, message) {
    const jsonHeaders = { 'Content-Type': 'application/json' };
    const unique = new Map();
    files.forEach(f => { if (f && f.path) unique.set(f.path, f); });
    const baseCommit = await (await gh(`${API}/git/commits/${ref.sha}`)).json();
    if (!baseCommit.tree || !baseCommit.tree.sha) throw new Error('Не удалось получить дерево ветки');

    const tree = [];
    for (const file of unique.values()) {
        const blob = await (await gh(`${API}/git/blobs`, {
            method: 'POST', headers: jsonHeaders,
            body: JSON.stringify({ content: file.contentB64, encoding: 'base64' })
        })).json();
        if (!blob.sha) throw new Error('Не удалось создать blob для ' + file.path);
        tree.push({ path: file.path.replace(/^\/+/, ''), mode: '100644', type: 'blob', sha: blob.sha });
    }

    const newTree = await (await gh(`${API}/git/trees`, {
        method: 'POST', headers: jsonHeaders,
        body: JSON.stringify({ base_tree: baseCommit.tree.sha, tree })
    })).json();
    if (!newTree.sha) throw new Error('Не удалось создать дерево коммита');

    const commit = await (await gh(`${API}/git/commits`, {
        method: 'POST', headers: jsonHeaders,
        body: JSON.stringify({ message, tree: newTree.sha, parents: [ref.sha] })
    })).json();
    if (!commit.sha) throw new Error('Не удалось создать коммит');

    await gh(`${API}/git/refs/${ref.refPath}`, {
        method: 'PATCH', headers: jsonHeaders,
        body: JSON.stringify({ sha: commit.sha, force: false })
    });
    return commit;
}

function interpretError(status, body = '') {
    const b = String(body);
    if (status === 401) return { title: 'Токен недействителен или истёк', fix: 'Создайте новый токен и войдите заново.' };
    if (status === 403 || status === 429) {
        if (/rate limit/i.test(b)) return { title: 'Превышен лимит запросов GitHub API', fix: 'Подождите минуту и повторите.' };
        if (/scope|permission|not accessible/i.test(b)) return { title: 'У токена нет нужных прав', fix: 'Создайте НОВЫЙ токен с правами Contents: Read and write на этот репозиторий.' };
        return { title: 'Доступ запрещён', fix: 'Проверьте, что токен выдан на этот репозиторий и имеет право записи.' };
    }
    if (status === 404) return { title: 'Репозиторий или файл не найден', fix: `Проверьте имя файла и ветку "${CMS_CONFIG.branch}".` };
    if (status === 409) return { title: 'Конфликт версий (файл был изменён)', fix: 'Кто-то изменил файл в репозитории. Нажмите "Обновить" и примените правки заново.' };
    if (status === 422) return { title: 'Конфликт при сохранении', fix: 'Ветка репозитория изменилась во время сохранения или данные некорректны. Нажмите «Обновить», проверьте изменения и повторите.' };
    return { title: 'Ошибка запроса', fix: 'Проверьте интернет-соединение и повторите. Если не помогает — создайте новый токен.' };
}

function showErrorDetails(title, status, body, fix) {
    $('errorDetails').innerHTML = `<div class="error-details">
        <div class="err-title"><span style="color: #ff4444;">⚠</span> ${esc(title)}</div>
        <div class="err-status">Код: ${esc(status)}</div>
        <div style="color: #888; font-size: 12px; margin-bottom: 8px;">${esc(body)}</div>
        <div class="err-fix">✓ ${esc(fix)}</div>
    </div>`;
}

async function checkToken() {
    const box = $('tokenInfo');
    box.textContent = 'Проверка токена...';
    $('errorDetails').innerHTML = '';
    try {
        const user = await (await gh('https://api.github.com/user')).json();
        const repo = await (await gh(API)).json();
        let hasIndex = true;
        try { await gh(`${API}/contents/index.html?ref=${encodeURIComponent(CMS_CONFIG.branch)}`); } catch { hasIndex = false; }
        const canPush = repo.permissions ? !!repo.permissions.push : null;
        box.innerHTML = `
            <div class="token-info"><span class="label"><span style="color: #00cc66;">✓</span> Пользователь:</span> ${esc(user.login)}</div>
            <div class="token-info" style="margin-top: 8px;"><span class="label"><span style="color: #00cc66;">✓</span> Репозиторий:</span> ${esc(repo.full_name)} (${repo.private ? 'приватный' : 'публичный'})</div>
            <div class="token-info" style="margin-top: 8px;"><span class="label"><span style="color: ${canPush === false ? '#ff4444' : '#00cc66'};">${canPush === false ? '✕' : '✓'}</span> Запись в репозиторий:</span> ${canPush === null ? 'нет данных' : canPush ? 'есть' : 'НЕТ — сохранение не удастся'}</div>
            <div class="token-info" style="margin-top: 8px;"><span class="label"><span style="color: ${hasIndex ? '#00cc66' : '#ff9900'};">${hasIndex ? '✓' : '!'}</span> index.html в ветке ${esc(CMS_CONFIG.branch)}:</span> ${hasIndex ? 'найден' : 'НЕ НАЙДЕН'}</div>
        `;
        if (canPush === false) showErrorDetails('Нет прав записи', 'WARNING', '', 'Выдайте токену право Contents: Read and write на этот репозиторий.');
        else if (!hasIndex) showErrorDetails('Файл index.html не найден', '404', `Ветка "${CMS_CONFIG.branch}" или файл не существует`, 'Создайте index.html в корне репозитория или проверьте ветку в config.js.');
        const ok = hasIndex && canPush !== false;
        showStatus(ok ? 'Токен валиден' : 'Есть проблемы — см. подробности', ok ? 'success' : 'error');
        return ok;
    } catch (e) {
        const i = interpretError(e.status, e.body);
        box.innerHTML = `<div class="token-info"><span class="label"><span style="color: #ff4444;">✕</span> Ошибка:</span> ${esc(e.message)}</div>`;
        showErrorDetails(i.title, e.status || 'сеть', e.body || e.message, i.fix);
        showStatus('✗ ' + i.title, 'error');
        return false;
    }
}

async function login() {
    const t = $('tokenInput').value.trim();
    const errEl = $('loginError');
    if (!t) {
        errEl.innerHTML = '<strong>Введите Personal Access Token</strong><br><small>Если токена нет — создайте его по ссылке ниже.</small>';
        errEl.classList.add('show');
        $('tokenInput').focus();
        return;
    }
    errEl.classList.remove('show');
    const btn = $('loginBtn');
    btn.disabled = true; btn.textContent = 'Проверка...';
    token = t;
    try {
        await gh('https://api.github.com/user');
        ss.set('gh_token', t);
        enterApp();
    } catch (e) {
        token = null;
        const i = interpretError(e.status, e.body);
        errEl.innerHTML = `<strong>${esc(i.title)}</strong><br><small>${esc(i.fix)}</small>`;
        errEl.classList.add('show');
        btn.disabled = false; btn.textContent = 'Войти';
    }
}

$('loginBtn').addEventListener('click', login);
$('tokenInput').addEventListener('keydown', e => { if (e.key === 'Enter') login(); });

async function enterApp() {
    $('loginScreen').style.display = 'none';
    $('editorApp').classList.add('active');
    updatePageIndicator();
    try {
        let f;
        try { f = await getFile(currentFile); }
        catch (e) {
            if (e.status === 404 && currentFile !== 'index.html') {
                showStatus(`⚠ Файл "${currentFile}" не найден — переключаемся на index.html`, 'info');
                currentFile = 'index.html'; saveCurrentFile(); updatePageIndicator();
                f = await getFile(currentFile);
            } else throw e;
        }
        if (isAdminSelf(currentFile)) {
            showSetup();
            showErrorDetails('Админка лежит в корне сайта', 'CONFIG', 'Текущий файл совпадает с файлом самой админ-панели.', 'Переместите этот файл в папку admin/ (admin/index.html), а сайт оставьте в корневом index.html. Иначе редактор будет править сам себя.');
            return;
        }
        if (f.text.includes('data-edit="')) {
            repoDeployId = readDeployId(f.text);
            showEditor();
        } else { showSetup(); await checkToken(); }
    } catch (e) {
        showSetup();
        if (e.status === 404) showErrorDetails('Файл не найден', 404, `В репозитории ${CMS_CONFIG.owner}/${CMS_CONFIG.repo} ветка ${CMS_CONFIG.branch}`, 'Проверьте имя файла.');
        else if (e.status === 401 || e.status === 403) await checkToken();
        else { const i = interpretError(e.status, e.body); showErrorDetails(i.title, e.status || 'unknown', e.body || e.message, i.fix); }
    }
}

if (token) enterApp().catch(err => console.error('[enterApp]', err));

function logout() {
    if (Object.keys(pending).length && !confirm('Есть несохранённые изменения. Выйти?')) return;
    ss.del('gh_token');
    ls.del('cms_currentFile');
    pending = {};
    location.reload();
}

function showSetup() {
    $('setupScreen').classList.add('active');
    $('iframeWrapper').style.display = 'none';
    $('hintBanner').style.display = 'none';
    $('prepareBtn').disabled = false;
    $('prepareBtn').innerHTML = '↓ Подготовить страницу';
    $('setupTitle').textContent = 'Подготовка ' + currentFile;
}

function showEditor() {
    $('setupScreen').classList.remove('active');
    $('iframeWrapper').style.display = 'block';
    $('hintBanner').style.display = 'block';
    loadSite();
}

function buildPreviewHtml(text) {
    const d = new DOMParser().parseFromString(text, 'text/html');
    d.querySelectorAll('meta[http-equiv="refresh" i]').forEach(n => n.remove());
    d.querySelectorAll('base').forEach(b => b.remove());
    const fixStyle = d.createElement('style');
    fixStyle.textContent = `
        .animate-on-scroll { opacity: 1 !important; transform: none !important; }
        .fade-in, .fade-in-up, .fade-in-down { opacity: 1 !important; transform: none !important; }
        [data-aos], [data-scroll], [data-scroll-reveal] { opacity: 1 !important; transform: none !important; }
        .hidden-on-load, .invisible { opacity: 1 !important; visibility: visible !important; }
    `;
    d.head.appendChild(fixStyle);
    const base = d.createElement('base');
    base.setAttribute('href', pageUrl().href);
    d.head.insertBefore(base, d.head.firstChild);
    return '<!DOCTYPE html>\n' + d.documentElement.outerHTML;
}

async function loadSite(skipVerify = false) {
    viewModeUrl = null;
    updatePageIndicator();
    const ifr = $('siteIframe');
    const loader = $('iframeLoader');
    const status = $('loaderStatus');
    loader.classList.remove('hidden');
    ifr.setAttribute('sandbox', PREVIEW_SANDBOX);
    status.textContent = 'Загрузка ' + currentFile + ' из GitHub...';
    try {
        const f = await getFile(currentFile);
        status.textContent = 'Подготовка превью...';
        repoDeployId = readDeployId(f.text);
        const html = buildPreviewHtml(f.text);
        ifr.onload = () => {
            hookIframe();
            loader.classList.add('hidden');
            if (!skipVerify) verifyDeploy(repoDeployId, true);
        };
        ifr.srcdoc = html;
    } catch (e) {
        status.textContent = 'Ошибка: ' + e.message;
        setTimeout(() => {
            ifr.removeAttribute('srcdoc');
            ifr.onload = () => { hookIframe(); loader.classList.add('hidden'); };
            ifr.src = pageUrl().href + '?t=' + Date.now();
        }, 1000);
    }
}

function reloadPreview() {
    if (Object.keys(pending).length) {
        if (!confirm('Несохранённые правки в превью пропадут. Обновить?')) return;
        pending = {}; markUnsaved();
    }
    loadSite();
    showStatus('Обновляем превью...', 'info');
}

function isInternalPage(href) {
    if (href === undefined || href === null) return false;
    if (href.trim().startsWith('#')) return false;
    if (href === '' || href === '/' || href === './') return true;
    const clean = href.split(/[?#]/)[0];
    if (/^(tel:|mailto:|javascript:|data:)/i.test(clean)) return false;
    if (!/^(https?:|\/\/)/i.test(clean)) {
        if (clean === '' || clean === '.') return true;
        if (clean.endsWith('/')) return true;
        if (clean.startsWith('/') && clean.replace(/\/+$/, '') === siteBasePathNoSlash()) return true;
        return /\.html?$/i.test(clean);
    }
    try {
        const url = new URL(clean.startsWith('//') ? 'https:' + clean : clean);
        const base = new URL(siteBaseUrl);
        if (url.hostname !== base.hostname) return false;
        const normalizedUrlPath = url.pathname.replace(/\/+$/, '');
        const normalizedBasePath = base.pathname.replace(/\/+$/, '');
        if (normalizedUrlPath === normalizedBasePath) return true;
        if (normalizedBasePath && !url.pathname.startsWith(normalizedBasePath + '/')) return false;
        return /\.html?$/i.test(url.pathname);
    } catch { return false; }
}

function normalizePagePath(href) {
    if (href === '' || href === '/' || href === './') return 'index.html';
    let p = href.split(/[?#]/)[0];
    if (/^(https?:|\/\/)/i.test(p)) {
        try {
            const u = new URL(p.startsWith('//') ? 'https:' + p : p);
            const basePathNoSlash = siteBasePathNoSlash();
            const up = u.pathname.replace(/\/+$/, '');
            if (up === basePathNoSlash) return 'index.html';
            p = u.pathname;
        } catch {}
        try { p = decodeURIComponent(p); } catch {}
        if (siteBasePath !== '/' && p.startsWith(siteBasePath)) p = p.slice(siteBasePath.length);
        p = p.replace(/^\/+/, '');
    } else {
        try { p = decodeURIComponent(p); } catch {}
        if (p.startsWith('/')) {
            const basePathNoSlash = siteBasePathNoSlash();
            const pp = p.replace(/\/+$/, '');
            if (pp === basePathNoSlash) return 'index.html';
            if (siteBasePath !== '/' && p.startsWith(siteBasePath)) p = p.slice(siteBasePath.length);
            p = p.replace(/^\/+/, '');
        } else {
            if (p === '' || p === '.') return 'index.html';
            if (p.endsWith('/')) {
                const resolved = resolveRepoPath(p + 'index.html');
                return resolved || 'index.html';
            }
            const r = resolveRepoPath(p);
            p = r || '';
        }
    }
    p = p.replace(/^(\.\/)+/, '');
    if (!p || p === '.') return 'index.html';
    if (p.split('/').some(s => s === '..')) return '';
    return p;
}

async function prepareCurrentFile(logContainer = null) {
    const btn = $('prepareBtn');
    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spin">⟳</span> Подготовка...'; }
    const fileBeingPrepared = currentFile;
    $('errorDetails').innerHTML = '';
    const li = (msg, type = '') => {
        if (logContainer) {
            const div = document.createElement('div');
            div.className = 'log-item ' + type;
            div.textContent = (type === 'done' ? '✓ ' : type === 'error' ? '✗ ' : '→ ') + msg;
            logContainer.appendChild(div);
            logContainer.scrollTop = logContainer.scrollHeight;
        }
    };
    try {
        if (isAdminSelf(fileBeingPrepared)) {
            li('⚠ Операция отменена: это файл самой админ-панели', 'error');
            showStatus('Админку нельзя редактировать через саму себя. Переместите её в папку admin/.', 'error');
            return false;
        }
        li('Загрузка ' + fileBeingPrepared + ' из репозитория...', 'working');
        const f = await getFile(fileBeingPrepared);
        if (!f.text.trim()) throw new Error(fileBeingPrepared + ' пуст или не прочитан');
        li(`${fileBeingPrepared} загружен (${(f.text.length / 1024).toFixed(1)} КБ)`, 'done');
        if (f.text.includes('data-edit="') || f.text.includes('data-img=') || f.text.includes('data-cms-attrs=')) {
            li('Обнаружены старые метки — очищаем...', 'working');
            const cleaned = cleanHtmlMarks(f.text);
            f.text = cleaned.html;
            li(`Удалено: ${cleaned.removedEdit} text-меток, ${cleaned.removedImg} img-меток и ${cleaned.removedAttrs} меток атрибутов`, 'done');
        }
        li('Анализ контента и расстановка меток...', 'working');
        const r = processHtml(f.text);
        li(`Найдено ${r.textCount} текстов и ${r.imgCount} картинок${r.attrCount ? `, ${r.attrCount} блоков атрибутов` : ''}`, 'done');
        li('Сохранение подготовленного ' + fileBeingPrepared + '...', 'working');
        const deployId = newDeployId();
        const stamped = stampDeployId(r.html, deployId);
        await putFile(fileBeingPrepared, b64e(stamped), f.sha, `Подготовка ${fileBeingPrepared} к редактированию`);
        repoDeployId = deployId;
        li(fileBeingPrepared + ' обновлён в репозитории', 'done');
        li('Подготовка завершена!', 'done');
        return true;
    } catch (e) {
        li('Ошибка: ' + e.message, 'error');
        const i = interpretError(e.status, e.body);
        showErrorDetails(i.title, e.status || 'ошибка', e.body || e.message, i.fix);
        showStatus(`✗ ${i.title}`, 'error');
        return false;
    } finally {
        if (btn) { btn.disabled = false; btn.innerHTML = '↓ Подготовить страницу'; }
    }
}

async function prepareSite() {
    const log = $('progressLog');
    log.style.display = 'block'; log.innerHTML = '';
    $('errorDetails').innerHTML = '';
    const ok = await prepareCurrentFile(log);
    if (ok) setTimeout(() => { showStatus('Страница подготовлена! Открываем редактор...'); setTimeout(showEditor, 500); }, 300);
}

async function navigateTo(href) {
    const cleanPath = normalizePagePath(href);
    if (!cleanPath) { showStatus('Не удалось определить страницу по ссылке: ' + href, 'error'); return; }
    if (isAdminSelf(cleanPath)) {
        showStatus('⚠ Это файл самой админ-панели — редактировать его нельзя.', 'error');
        return;
    }
    if (cleanPath === currentFile && !viewModeUrl) { reloadPreview(); return; }
    if (Object.keys(pending).length) {
        if (!confirm('Есть несохранённые правки. При переходе они будут потеряны. Продолжить?')) return;
        pending = {}; markUnsaved();
    }
    const prevFile = currentFile;
    const prevView = viewModeUrl;
    currentFile = cleanPath;
    saveCurrentFile();
    viewModeUrl = null;
    updatePageIndicator();
    showStatus('Открываю ' + cleanPath + '...', 'info');
    try {
        const f = await getFile(currentFile);
        if (f.text.includes('data-edit="')) {
            repoDeployId = readDeployId(f.text);
            showEditor();
            showStatus('✓ ' + cleanPath + ' открыта для редактирования', 'success');
        } else {
            showSetup();
            $('setupTitle').textContent = 'Подготовка ' + cleanPath;
            $('errorDetails').innerHTML = '';
            const log = $('progressLog');
            log.style.display = 'block'; log.innerHTML = '';
            showStatus('Страница не подготовлена — подготавливаю ' + cleanPath + '...', 'info');
            const ok = await prepareCurrentFile(log);
            if (ok) {
                showEditor();
                showStatus('✓ Страница ' + cleanPath + ' готова к редактированию!', 'success');
            } else {
                currentFile = prevFile;
                viewModeUrl = prevView;
                saveCurrentFile();
                updatePageIndicator();
                $('setupScreen').classList.remove('active');
                showEditor();
            }
        }
    } catch (e) {
        const i = interpretError(e.status, e.body);
        showStatus('✗ Не удалось открыть ' + cleanPath + ': ' + i.title, 'error');
        currentFile = prevFile;
        viewModeUrl = prevView;
        saveCurrentFile();
        updatePageIndicator();
        $('setupScreen').classList.remove('active');
        showEditor();
    }
}

function openExternalInIframe(url) {
    viewModeUrl = url;
    updatePageIndicator();
    const ifr = $('siteIframe');
    $('iframeLoader').classList.remove('hidden');
    $('loaderStatus').textContent = 'Открываю ссылку в режиме просмотра...';
    ifr.setAttribute('sandbox', VIEW_SANDBOX);
    ifr.removeAttribute('srcdoc');
    ifr.onload = () => { $('iframeLoader').classList.add('hidden'); };
    ifr.src = url;
    showStatus('Режим просмотра: редактирование недоступно. Нажмите «Домой» для возврата.', 'info');
}

function goHome() {
    if (currentFile === 'index.html' && !viewModeUrl) { reloadPreview(); return; }
    navigateTo('index.html');
}

function openLiveSite() { window.open(viewModeUrl ? viewModeUrl : pageUrl().href, '_blank', 'noopener'); }

function hookIframe() {
    let d;
    try { d = $('siteIframe').contentDocument; } catch { d = null; }
    if (!d || !d.head) {
        showStatus('Нет доступа к превью (sandbox)', 'error');
        return;
    }
    if (d.__cmsAdminHooked) return;
    d.__cmsAdminHooked = true;

    const st = d.createElement('style');
    st.textContent = `
        [data-edit]:hover, [data-img]:hover { outline: 2px dashed #F40009; outline-offset: 2px; cursor: pointer; }
        img[data-img] { pointer-events: auto !important; }
        .cards__item::after { pointer-events: none !important; }
        .cards__body { pointer-events: none !important; }
        .cards__body [data-edit] { pointer-events: auto !important; }
        .character__media, .character__bg { pointer-events: auto !important; }
        .character__in { pointer-events: none !important; }
        .character__in [data-edit] { pointer-events: auto !important; }
        .media__link::after { pointer-events: none !important; }
    `;
    d.head.appendChild(st);

    function hideLoadedPlaceholders() {
        d.querySelectorAll('.placeholder-label').forEach(ph => {
            const holder = ph.parentElement;
            if (!holder) return;
            const img = holder.querySelector('img');
            if (!img) return;
            const hide = () => {
                if (img.complete && img.naturalWidth > 0) ph.style.display = 'none';
            };
            if (img.complete) hide();
            img.addEventListener('load', hide);
            img.addEventListener('error', () => { if (ph.style.display !== 'none') ph.style.display = ''; });
        });
    }
    hideLoadedPlaceholders();

    const handleModifierOpen = ev => {
        const linkEl = ev.target.closest && ev.target.closest('a[href]');
        if (!linkEl) return false;
        ev.preventDefault(); ev.stopPropagation();
        openSafe((linkEl.getAttribute('href') || '').trim());
        return true;
    };

    d.addEventListener('auxclick', ev => { if (ev.button === 1) handleModifierOpen(ev); }, true);

    d.addEventListener('click', ev => {
        if (ev.altKey) {
            const linkEl = ev.target.closest && ev.target.closest('a[href]');
            if (linkEl) {
                ev.preventDefault();
                ev.stopPropagation();
                const href = (linkEl.getAttribute('href') || '').trim();
                if (href === '') return;
                if (/^(tel:|mailto:)/i.test(href)) { openSafe(href); return; }
                if (href.startsWith('#')) {
                    const id = href.slice(1);
                    const target = id ? (d.getElementById(id) || d.querySelector(`[name="${CSS.escape(id)}"]`)) : null;
                    if (target) target.scrollIntoView({ behavior: 'smooth' });
                    return;
                }
                if (isInternalPage(href)) { navigateTo(href); return; }
                const abs = safeAbs(href);
                if (abs && /^https?:/i.test(abs)) openExternalInIframe(abs);
                return;
            }
            ev.preventDefault();
            return;
        }
        if (ev.ctrlKey || ev.metaKey) {
            if (handleModifierOpen(ev)) return;
        }
        const textEl = ev.target.closest && ev.target.closest('[data-edit]');
        if (textEl) { ev.preventDefault(); ev.stopPropagation(); openText(textEl.getAttribute('data-edit'), textEl.textContent); return; }
        const imgEl = ev.target.closest && ev.target.closest('[data-img]');
        if (imgEl) {
            ev.preventDefault(); ev.stopPropagation();
            const path = imgEl.getAttribute('data-img');
            const imgId = imgEl.getAttribute('data-img-id') || '';
            const actualImg = imgEl.tagName === 'IMG' ? imgEl : imgEl.querySelector('img');
            openImage(path, actualImg ? (actualImg.currentSrc || actualImg.src) : '', imgId);
            return;
        }
        const linkEl = ev.target.closest && ev.target.closest('a[href]');
        if (linkEl) ev.preventDefault();
    }, true);

    d.addEventListener('keydown', ev => {
        if (ev.key === 'Escape' && $('editPanel').classList.contains('active')) closePanel();
    });
}

document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && $('editPanel').classList.contains('active')) closePanel();
});

function syncHref(el, newValue) {
    const link = el.closest('a[href]');
    if (!link || link.hasAttribute('data-cms-link')) return;
    const href = link.getAttribute('href') || '';
    const v = newValue.trim();
    if (/^tel:/i.test(href)) {
        const clean = v.replace(/[^\d+]/g, '');
        if (clean.length >= 7) link.setAttribute('href', 'tel:' + clean);
        return;
    }
    if (/^mailto:/i.test(href)) {
        if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) link.setAttribute('href', 'mailto:' + v);
        return;
    }
    let host = '';
    try { host = new URL(href, 'https://x.invalid').hostname.replace(/^www\./, '').toLowerCase(); } catch { return; }
    if (host === 't.me' || host === 'telegram.me') {
        const u = v.replace(/^@/, '').replace(/^https?:\/\/(t\.me|telegram\.me)\//, '');
        if (/^[a-zA-Z0-9_]{3,}$/.test(u)) link.setAttribute('href', 'https://t.me/' + u);
    } else if (host === 'wa.me') {
        const clean = v.replace(/[^\d]/g, '');
        if (clean.length >= 7) link.setAttribute('href', 'https://wa.me/' + clean);
    } else if (host === 'vk.com') {
        const u = v.replace(/^@/, '').replace(/^https?:\/\/(www\.)?vk\.com\//, '');
        if (/^[a-zA-Z0-9_.]+$/.test(u)) link.setAttribute('href', 'https://vk.com/' + u);
    } else if (host === 'instagram.com') {
        const u = v.replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//, '');
        if (/^[a-zA-Z0-9_.]+$/.test(u)) link.setAttribute('href', 'https://instagram.com/' + u);
    }
}

function findImageLink(target) {
    if (!target) return null;
    if (target.tagName === 'A') return target;
    let linkEl = target.closest ? target.closest('a') : null;
    if (!linkEl && target.querySelector) {
        const inner = target.querySelector('img');
        linkEl = inner ? inner.closest('a') : null;
    }
    return linkEl;
}

function readLinkTarget(link, fallback) {
    if (!link) return fallback;
    return (link.getAttribute('target') || '').toLowerCase() === '_blank' ? '_blank' : '_self';
}

function setLinkHref(link, url, linkTarget) {
    link.setAttribute('href', url);
    const target = linkTarget === '_self' ? '_self' : '_blank';
    link.setAttribute('target', target);
    const tokens = (link.getAttribute('rel') || '').split(/\s+/).filter(Boolean)
        .filter(t => t.toLowerCase() !== 'noopener');
    if (target === '_blank') tokens.push('noopener');
    const unique = [];
    tokens.forEach(t => {
        if (!unique.some(x => x.toLowerCase() === t.toLowerCase())) unique.push(t);
    });
    if (unique.length) link.setAttribute('rel', unique.join(' '));
    else link.removeAttribute('rel');
}

function unwrapLink(link) {
    if (!link || !link.parentNode) return;
    const parent = link.parentNode;
    while (link.firstChild) parent.insertBefore(link.firstChild, link);
    parent.removeChild(link);
}

function deactivateLink(link) {
    if (!link) return;
    const styled = link.hasAttribute('data-link-color') || link.hasAttribute('data-keep-color');
    ['href', 'target', 'rel', 'data-cms-link', 'data-link-color', 'data-keep-color'].forEach(a => link.removeAttribute(a));
    if (styled) {
        link.style.removeProperty('color');
        link.style.removeProperty('text-decoration');
        if (link.getAttribute('style') === '') link.removeAttribute('style');
    }
}

function isNavLink(link) {
    if (!link) return false;
    if (link.matches && link.matches('.dnav__link')) return true;
    return !!(link.closest && link.closest('.drawer__list'));
}

function findImgTargets(doc, key, path) {
    if (!doc) return [];
    if (key && /^img_\d+$/.test(key)) {
        const el = doc.querySelector(`[data-img-id="${CSS.escape(key)}"]`);
        return el ? [el] : [];
    }
    const lookupPath = path || key;
    if (!lookupPath) return [];
    return Array.from(doc.querySelectorAll(`[data-img="${CSS.escape(lookupPath)}"]`));
}

function readTextLink(key) {
    const dflt = { url: '', linkColor: 'inherit', linkTarget: '_blank' };
    let d = null;
    try { d = $('siteIframe').contentDocument; } catch {}
    if (!d) return dflt;
    const el = d.querySelector(`[data-edit="${CSS.escape(key)}"]`);
    if (!el) return dflt;
    const link = el.closest ? el.closest('a') : null;
    if (!link) return dflt;
    const storedColor = link.getAttribute('data-link-color') || 'inherit';
    return {
        url: link.getAttribute('href') || '',
        linkColor: LINK_COLORS[storedColor] !== undefined ? storedColor : 'inherit',
        linkTarget: readLinkTarget(link, '_self')
    };
}

function readImageLink(key, path) {
    let d = null;
    try { d = $('siteIframe').contentDocument; } catch {}
    if (!d) return { url: '', linkTarget: '_blank' };
    const targets = findImgTargets(d, key, path);
    if (!targets.length) return { url: '', linkTarget: '_blank' };
    const linkEl = findImageLink(targets[0]);
    if (!linkEl) return { url: '', linkTarget: '_blank' };
    return {
        url: linkEl.getAttribute('href') || '',
        linkTarget: readLinkTarget(linkEl, '_self')
    };
}

function applyLinkToText(doc, el, url, keepColor, linkColor, linkTarget) {
    if (!el) return;
    let link = el.closest ? el.closest('a') : null;
    const cleanUrl = (url || '').trim();
    const created = !link;
    if (cleanUrl) {
        if (!link) {
            link = doc.createElement('a');
            el.parentNode.insertBefore(link, el);
            link.appendChild(el);
        }
        setLinkHref(link, cleanUrl, linkTarget);
        if (created) link.setAttribute('data-cms-link', 'created');
        else if (!link.hasAttribute('data-cms-link')) link.setAttribute('data-cms-link', '1');
        const colorKey = linkColor && LINK_COLORS[linkColor] !== undefined ? linkColor : 'inherit';
        if (colorKey === 'brown' || colorKey === 'lightbrown') {
            link.style.color = LINK_COLORS[colorKey];
            link.style.textDecoration = 'underline';
            link.setAttribute('data-link-color', colorKey);
            link.removeAttribute('data-keep-color');
        } else if (link.getAttribute('data-cms-link') === 'created') {
            link.style.color = 'inherit';
            link.style.textDecoration = 'none';
            link.setAttribute('data-link-color', 'inherit');
            if (keepColor) link.setAttribute('data-keep-color', '1');
            else link.removeAttribute('data-keep-color');
        } else {
            const wasStyled = link.hasAttribute('data-link-color') || link.hasAttribute('data-keep-color');
            if (wasStyled) {
                link.style.removeProperty('color');
                link.style.removeProperty('text-decoration');
            }
            link.removeAttribute('data-link-color');
            link.removeAttribute('data-keep-color');
            if (wasStyled && link.getAttribute('style') === '') link.removeAttribute('style');
        }
    } else if (link) {
        if (link.getAttribute('data-cms-link') === 'created' || isNavLink(link)) unwrapLink(link);
        else deactivateLink(link);
    }
}

function applyLinkToImage(doc, target, url, linkTarget = '_blank') {
    if (!target) return;
    const cleanUrl = (url || '').trim();
    let link = findImageLink(target);
    if (!cleanUrl) {
        if (!link) return;
        if (link.getAttribute('data-cms-link') === 'created') unwrapLink(link);
        else deactivateLink(link);
        return;
    }
    const created = !link;
    if (!link) {
        const hasInnerA = target.querySelector && target.querySelector('a');
        const wrapNode = hasInnerA ? (target.querySelector('img') || target) : target;
        link = doc.createElement('a');
        wrapNode.parentNode.insertBefore(link, wrapNode);
        link.appendChild(wrapNode);
    }
    setLinkHref(link, cleanUrl, linkTarget);
    if (created) link.setAttribute('data-cms-link', 'created');
    else if (!link.hasAttribute('data-cms-link')) link.setAttribute('data-cms-link', '1');
}

function cleanHtmlMarks(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const beforeEdit = doc.querySelectorAll('[data-edit]').length;
    const beforeImg = doc.querySelectorAll('[data-img]').length;
    const beforeAttrs = doc.querySelectorAll('[data-cms-attrs]').length;
    doc.querySelectorAll('[data-edit]').forEach(el => {
        const parent = el.parentNode;
        if (!parent) return;
        // Служебная обёртка = span только с data-edit и, возможно, со стилем-защитой цвета.
        const guardStyle = (el.getAttribute('style') || '').replace(/\s+/g, '').replace(/;+$/, '').toLowerCase();
        const onlyServiceAttrs = Array.from(el.attributes).every(a =>
            a.name === 'data-edit' || (a.name === 'style' && guardStyle === 'color:inherit'));
        const pure = el.tagName === 'SPAN' && onlyServiceAttrs;
        if (pure) {
            while (el.firstChild) parent.insertBefore(el.firstChild, el);
            parent.removeChild(el);
        } else el.removeAttribute('data-edit');
    });
    doc.querySelectorAll('[data-img], [data-img-id]').forEach(el => {
        el.removeAttribute('data-img');
        el.removeAttribute('data-img-id');
    });
    doc.querySelectorAll('[data-cms-attrs]').forEach(el => el.removeAttribute('data-cms-attrs'));
    doc.body.normalize();
    return {
        html: '<!DOCTYPE html>\n' + doc.documentElement.outerHTML,
        removedEdit: beforeEdit, removedImg: beforeImg, removedAttrs: beforeAttrs
    };
}

function processHtml(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    let textCounter = 0;
    doc.querySelectorAll('[data-edit^="auto_"]').forEach(el => {
        const m = el.getAttribute('data-edit').match(/^auto_(\d+)$/);
        if (m) {
            const n = parseInt(m[1], 10);
            if (n > textCounter) textCounter = n;
        }
    });
    let attrCounter = 0;
    doc.querySelectorAll('[data-cms-attrs]').forEach(el => {
        const m = (el.getAttribute('data-cms-attrs') || '').match(/^attr_(\d+)$/);
        if (m) {
            const n = parseInt(m[1], 10);
            if (n > attrCounter) attrCounter = n;
        }
    });
    const SKIP_TAGS = new Set(['script', 'style', 'title', 'meta', 'noscript', 'input', 'textarea', 'select', 'option', 'head', 'link', 'template']);
    const extra = (CMS_CONFIG.extraEditableSelectors || []).concat('[data-editable]').join(', ');
    const forced = new Set();
    try { doc.querySelectorAll(extra).forEach(el => forced.add(el)); } catch {}

    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
            const parent = node.parentElement;
            if (!parent) return NodeFilter.FILTER_REJECT;
            if (parent.namespaceURI !== XHTML_NS) return NodeFilter.FILTER_REJECT;
            if (parent.closest('svg, math, script, style, textarea, select, noscript, template')) return NodeFilter.FILTER_REJECT;
            if (!forced.has(parent) && SKIP_TAGS.has(parent.tagName.toLowerCase())) return NodeFilter.FILTER_REJECT;
            if (parent.hasAttribute('data-edit')) return NodeFilter.FILTER_REJECT;
            const text = node.textContent;
            if (!text || !text.trim()) return NodeFilter.FILTER_REJECT;
            return /[\p{L}\p{N}]/u.test(text) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
        }
    });
    const nodesToProcess = [];
    let node;
    while (node = walker.nextNode()) nodesToProcess.push(node);
    let textCount = 0;
    nodesToProcess.forEach(textNode => {
        const span = doc.createElement('span');
        span.setAttribute('data-edit', `auto_${++textCounter}`);
        // Служебная обёртка не должна красить текст: правила сайта вида
        // ".hero-title span { color: ... }" начинают попадать и на неё.
        // color: inherit делает обёртку прозрачной для цвета — как обычный текстовый узел.
        span.setAttribute('style', 'color: inherit');
        span.textContent = textNode.textContent;
        textNode.parentElement.replaceChild(span, textNode);
        textCount++;
    });
    doc.querySelectorAll('[data-editable]').forEach(el => el.removeAttribute('data-editable'));

    const CORE_IMAGE_WRAPPERS = [
        '.img-wrapper', '.gallery-item', '.team-photo',
        '.about-img-wrapper', '.hero-img-wrapper', '.product-image',
        '.portfolio-card', '.space-card', '.portfolio-item'
    ];
    const wrapperSelector = [...CORE_IMAGE_WRAPPERS, ...(CMS_CONFIG.imageWrappers || [])].join(', ');
    let imgCount = 0, imgIdCounter = 0;
    doc.querySelectorAll('img').forEach(img => {
        if (img.hasAttribute('data-img')) return;
        const src = img.getAttribute('src');
        if (!src || /^(data:|blob:|https?:|\/\/)/i.test(src)) return;
        const path = resolveRepoPath(src);
        if (!path) return;
        let wrapper = null;
        try { wrapper = img.closest(wrapperSelector); } catch {}
        if (wrapper && wrapper.hasAttribute('data-img')) return;
        const imgId = 'img_' + (++imgIdCounter);
        const holder = wrapper || img;
        holder.setAttribute('data-img', path);
        holder.setAttribute('data-img-id', imgId);
        imgCount++;
    });

    let attrCount = 0;
    doc.querySelectorAll('[title], [aria-label], [placeholder], img[alt]').forEach(el => {
        if (el.hasAttribute('data-cms-attrs')) return;
        if (el.closest('svg, math, script, style, noscript, template')) return;
        if (el.tagName === 'IMG' && el.closest('[data-img]')) return;
        const names = ATTR_NAMES.filter(n => el.hasAttribute(n));
        if (!names.length) return;
        el.setAttribute('data-cms-attrs', 'attr_' + (++attrCounter));
        attrCount++;
    });
    return { html: '<!DOCTYPE html>\n' + doc.documentElement.outerHTML, textCount, imgCount, attrCount };
}

async function cleanMarks() {
    if (Object.keys(pending).length > 0) {
        if (!confirm('У вас есть несохранённые правки. Они будут потеряны при очистке. Продолжить?')) return;
        pending = {}; markUnsaved();
    }
    if (!confirm('Удалить ВСЕ метки редактирования (data-edit, data-img, data-img-id, data-cms-attrs) из ' + currentFile + '?\n\nПравки текстов, изображений и ручные ссылки СОХРАНЯТСЯ.\nПосле очистки нужно снова нажать «Подготовить страницу».\n\nПродолжить?')) return;
    const btn = $('cleanBtn');
    btn.disabled = true;
    btn.innerHTML = '<span class="spin">⟳</span> Очищаю...';
    try {
        showStatus('Загружаю ' + currentFile + '...', 'info');
        const f = await getFile(currentFile);
        if (!f.text.includes('data-edit="') && !f.text.includes('data-img=') && !f.text.includes('data-cms-attrs=')) {
            showStatus('Меток в файле нет — очищать нечего', 'info');
            return;
        }
        showStatus('Удаляю метки...', 'info');
        const result = cleanHtmlMarks(f.text);
        const deployId = newDeployId();
        const stamped = stampDeployId(result.html, deployId);
        showStatus('Сохраняю очищенный файл...', 'info');
        await putFile(currentFile, b64e(stamped), f.sha, `Очистка меток редактирования в ${currentFile}`);
        repoDeployId = deployId;
        showStatus(`✓ Очищено: ${result.removedEdit} text-меток, ${result.removedImg} img-меток и ${result.removedAttrs} меток атрибутов.`, 'success');
        setTimeout(() => { showSetup(); $('setupTitle').textContent = 'Страница очищена — готова к подготовке'; }, 1500);
    } catch (e) {
        const i = interpretError(e.status, e.body);
        showStatus(`✗ Ошибка: ${i.title}`, 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = '🧹 Очистить метки';
    }
}

function getSiteDoc() {
    try { return $('siteIframe').contentDocument; } catch { return null; }
}

function getMetaFieldElement(doc, field) {
    if (!doc || !doc.head) return null;
    if (field.name) return doc.head.querySelector(`meta[name="${field.name}"]`);
    if (field.property) return doc.head.querySelector(`meta[property="${field.property}"]`);
    return null;
}

function readPageMeta(doc) {
    const out = {};
    META_FIELDS.forEach(field => {
        if (field.key === 'title') {
            const t = doc && doc.head ? doc.head.querySelector('title') : null;
            out.title = t ? t.textContent : '';
        } else {
            const el = getMetaFieldElement(doc, field);
            out[field.key] = el ? (el.getAttribute('content') || '') : '';
        }
    });
    return out;
}

function applyPageMeta(doc, fields) {
    if (!doc || !doc.head) return;
    META_FIELDS.forEach(field => {
        if (!Object.prototype.hasOwnProperty.call(fields, field.key)) return;
        const value = String(fields[field.key] ?? '');
        if (field.key === 'title') {
            let t = doc.head.querySelector('title');
            if (!t) { t = doc.createElement('title'); doc.head.appendChild(t); }
            t.textContent = value;
            return;
        }
        const el = getMetaFieldElement(doc, field);
        if (value === '') {
            if (el) el.remove();
            return;
        }
        if (el) el.setAttribute('content', value);
        else {
            const tag = doc.createElement('meta');
            if (field.name) tag.setAttribute('name', field.name);
            else tag.setAttribute('property', field.property);
            tag.setAttribute('content', value);
            doc.head.appendChild(tag);
        }
    });
}

function openMetaPanel() {
    const d = getSiteDoc();
    if (!d || !d.head) return showStatus('Превью ещё не загружено', 'error');
    editKind = 'meta'; editKey = 'meta';
    openPanel('Метаданные страницы', 'title · description · Open Graph');
    const values = readPageMeta(d);
    editOrigMeta = values;
    const fieldsHtml = META_FIELDS.map(field => {
        const id = 'metaField_' + field.key.replace(/[^a-z0-9]+/gi, '_');
        const value = values[field.key] || '';
        const input = field.multiline
            ? `<textarea id="${id}" data-meta-key="${esc(field.key)}" rows="3">${esc(value)}</textarea>`
            : `<input type="text" id="${id}" data-meta-key="${esc(field.key)}" value="${esc(value)}">`;
        return `<div class="panel-field"><label class="field-label" for="${id}">${esc(field.label)}</label>${input}</div>`;
    }).join('');
    $('editPanelContent').innerHTML = `
        <div class="link-hint" style="margin-top:0;margin-bottom:12px;">Заголовок и метатеги сохранятся в &lt;head&gt; вместе с остальными правками.</div>
        ${fieldsHtml}
    `;
}

function describeAttrElement(el) {
    const tag = el.tagName.toLowerCase();
    const cls = (el.getAttribute('class') || '').trim().split(/\s+/).filter(Boolean).slice(0, 2).join('.');
    let info = tag + (cls ? '.' + cls : '');
    if (tag === 'input' && el.getAttribute('type')) info += `[type=${el.getAttribute('type')}]`;
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (text) info += ` — «${text.slice(0, 50)}${text.length > 50 ? '…' : ''}»`;
    return info;
}

function openAttrsPanel() {
    const d = getSiteDoc();
    if (!d) return showStatus('Превью ещё не загружено', 'error');
    const els = Array.from(d.querySelectorAll('[data-cms-attrs]')).filter(el =>
        ATTR_NAMES.some(n => el.hasAttribute(n)));
    if (!els.length) return showStatus('На странице нет размеченных атрибутов. Нажмите «Переподготовить», чтобы добавить метки.', 'error');
    editKind = 'attrs'; editKey = 'attrs';
    openPanel('Атрибуты элементов', 'title · aria-label · placeholder · alt');
    const orig = {};
    const blocks = els.map(el => {
        const marker = el.getAttribute('data-cms-attrs');
        const names = ATTR_NAMES.filter(n => el.hasAttribute(n));
        const values = {};
        names.forEach(n => { values[n] = el.getAttribute(n) || ''; });
        orig[marker] = values;
        const fieldsHtml = names.map(n => {
            const id = `attrField_${marker}_${n.replace(/[^a-z0-9]+/gi, '_')}`;
            return `<div class="attr-field">
                <label class="field-label" for="${id}">${esc(n)}</label>
                <input type="text" id="${id}" data-attr-marker="${esc(marker)}" data-attr-name="${esc(n)}" value="${esc(values[n])}">
            </div>`;
        }).join('');
        return `<div class="attr-block" data-attr-block="${esc(marker)}">
            <div class="attr-head">${esc(describeAttrElement(el))}</div>
            ${fieldsHtml}
        </div>`;
    }).join('');
    editOrigAttrs = orig;
    $('editPanelContent').innerHTML = `
        <div class="link-hint" style="margin-top:0;margin-bottom:12px;">Атрибуты title, aria-label, placeholder и alt для элементов, у которых нет отдельной карточки изображения.</div>
        <div class="attr-list">${blocks}</div>
    `;
}

function applyAttrValue(el, name, value) {
    if (!el) return;
    const v = String(value ?? '');
    if (name === 'alt') { el.setAttribute('alt', v); return; }
    if (v === '') el.removeAttribute(name);
    else el.setAttribute(name, v);
}

function openPanel(title, key) {
    lastFocus = document.activeElement;
    $('editTitle').textContent = title;
    $('editKey').textContent = key;
    $('editPanel').classList.add('active');
}

function openText(key, value) {
    editKind = 'text'; editKey = key;
    openPanel('Редактирование текста', key);
    const linkData = readTextLink(key);
    editOrigText = linkData;
    $('editPanelContent').innerHTML = `
        <textarea id="editTextArea" aria-label="Текст"></textarea>
        <div class="link-section">
            <label class="field-label" for="editLink"><span style="color:#F40009;">🔗</span> Ссылка при клике на текст (необязательно)</label>
            <input type="url" id="editLink" placeholder="https://..." autocomplete="off">
            <div class="link-hint">Оставьте поле пустым, чтобы убрать ссылку с текста.</div>
        </div>
        <div class="link-option">
            <span class="field-label"><span style="color:#CD853F;">🎨</span> Цвет ссылки</span>
            <div class="option-group">
                <label class="radio-label"><input type="radio" name="linkColor" value="inherit"><span class="color-preview inherit">Текущий</span></label>
                <label class="radio-label"><input type="radio" name="linkColor" value="brown"><span class="color-preview brown">Коричневый</span></label>
                <label class="radio-label"><input type="radio" name="linkColor" value="lightbrown"><span class="color-preview lightbrown">Светло-коричневый</span></label>
            </div>
        </div>
        <div class="link-option">
            <span class="field-label"><span style="color:#c9a961;">↗</span> Открывать ссылку</span>
            <div class="option-group">
                <label class="radio-label"><input type="radio" name="linkTarget" value="_blank"><span class="target-label">В новой вкладке</span></label>
                <label class="radio-label"><input type="radio" name="linkTarget" value="_self"><span class="target-label">В том же окне</span></label>
            </div>
        </div>
    `;
    const ta = $('editTextArea');
    ta.value = pending['t:' + key] ? pending['t:' + key].value : value.trim();
    $('editLink').value = linkData.url;
    const colorRadio = document.querySelector(`input[name="linkColor"][value="${linkData.linkColor}"]`) || document.querySelector('input[name="linkColor"][value="inherit"]');
    if (colorRadio) colorRadio.checked = true;
    const targetRadio = document.querySelector(`input[name="linkTarget"][value="${linkData.linkTarget}"]`) || document.querySelector('input[name="linkTarget"][value="_blank"]');
    if (targetRadio) targetRadio.checked = true;
    setTimeout(() => ta.focus(), 100);
}

const IMAGE_MIME_BY_EXT = {
    jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif',
    bmp: 'image/bmp', ico: 'image/x-icon', svg: 'image/svg+xml'
};
const IMAGE_SUPPORTED_LABEL = 'JPG/JPEG, PNG, WebP, GIF, BMP, ICO, SVG';
const IMAGE_ACCEPT_ALL = '.jpg,.jpeg,.png,.webp,.gif,.bmp,.ico,.svg,image/jpeg,image/png,image/webp,image/gif,image/bmp,image/x-icon,image/svg+xml';

function normalizeImageExt(ext) {
    const e = String(ext || '').toLowerCase().replace(/^\./, '');
    return e === 'jpeg' ? 'jpg' : e;
}

function bytesToBase64(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 8192) {
        binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    }
    return btoa(binary);
}

function readFileBytes(file) {
    return new Promise((resolve, reject) => {
        const rd = new FileReader();
        rd.onload = () => resolve(new Uint8Array(rd.result));
        rd.onerror = () => reject(new Error('Не удалось прочитать файл'));
        rd.readAsArrayBuffer(file);
    });
}

function sniffImageFormat(bytes) {
    if (!bytes || bytes.length < 4) return null;
    const b = bytes;
    if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return 'jpg';
    if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47 &&
        b[4] === 0x0D && b[5] === 0x0A && b[6] === 0x1A && b[7] === 0x0A) return 'png';
    if (b.length >= 6 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38 &&
        (b[4] === 0x37 || b[4] === 0x39) && b[5] === 0x61) return 'gif';
    if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
        b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'webp';
    if (b[0] === 0x42 && b[1] === 0x4D) return 'bmp';
    if (b[0] === 0x00 && b[1] === 0x00 && b[2] === 0x01 && b[3] === 0x00) return 'ico';
    try {
        const head = new TextDecoder('utf-8').decode(b.subarray(0, Math.min(b.length, 8192)));
        const stripped = head.replace(/^\uFEFF/, '')
            .replace(/<\?xml[\s\S]*?\?>/gi, '')
            .replace(/<!--[\s\S]*?-->/g, '')
            .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
            .trimStart();
        if (/^<svg(?:\s|>)/i.test(stripped)) return 'svg';
    } catch {}
    return null;
}

function loadImageDimensions(dataUrl) {
    return new Promise((resolve, reject) => {
        const probe = new Image();
        probe.onload = () => {
            const width = probe.naturalWidth || probe.width;
            const height = probe.naturalHeight || probe.height;
            if (width > 0 && height > 0) resolve({ width, height });
            else reject(new Error('Не удалось определить размеры изображения'));
        };
        probe.onerror = () => reject(new Error('Файл повреждён или не открывается как изображение'));
        probe.src = dataUrl;
    });
}

function parseSvgDimensions(root) {
    const parseLen = value => {
        const m = String(value ?? '').trim().match(/^([0-9]*\.?[0-9]+)(?:px)?$/i);
        return m ? parseFloat(m[1]) : null;
    };
    let width = parseLen(root.getAttribute('width'));
    let height = parseLen(root.getAttribute('height'));
    if (!(width > 0)) width = null;
    if (!(height > 0)) height = null;
    const parts = (root.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
    const vbW = parts.length === 4 && isFinite(parts[2]) && parts[2] > 0 ? parts[2] : null;
    const vbH = parts.length === 4 && isFinite(parts[3]) && parts[3] > 0 ? parts[3] : null;
    const ratio = (width && height) ? width / height : ((vbW && vbH) ? vbW / vbH : null);
    if (!width && !height && vbW && vbH) { width = vbW; height = vbH; }
    else if (width && !height && ratio) height = width / ratio;
    else if (height && !width && ratio) width = height * ratio;
    return { width: width || null, height: height || null, ratio };
}

function sanitizeSvg(rawText) {
    if (/<!ENTITY/i.test(rawText)) throw new Error('SVG с ENTITY не поддерживается');
    const doc = new DOMParser().parseFromString(rawText, 'image/svg+xml');
    const root = doc.documentElement;
    if (!root || (root.localName || '').toLowerCase() !== 'svg' || doc.querySelector('parsererror')) {
        throw new Error('SVG повреждён или не является корректным SVG-документом');
    }
    if (root.namespaceURI !== SVG_NS) root.setAttribute('xmlns', SVG_NS);
    const forbidden = new Set([
        'script', 'foreignobject', 'iframe', 'object', 'embed', 'applet', 'link', 'meta', 'base',
        'audio', 'video', 'canvas', 'handler', 'set', 'animate', 'animatemotion', 'animatetransform',
        'animatecolor', 'discard'
    ]);
    const dangerousCss = value => /expression\s*\(|javascript:|vbscript:|@import|behavior\s*:|url\s*\(\s*['"]?\s*(?:javascript:|data:text\/html)/i.test(value);
    let removed = 0;
    Array.from(root.querySelectorAll('*')).forEach(el => {
        const name = (el.localName || el.tagName || '').toLowerCase();
        if (forbidden.has(name)) {
            removed++;
            if (el.parentNode) el.remove();
        }
    });
    const walkPis = node => {
        Array.from(node.childNodes || []).forEach(child => {
            if (child.nodeType === 7) {
                removed++;
                if (child.parentNode) child.parentNode.removeChild(child);
            } else if (child.nodeType === 1) walkPis(child);
        });
    };
    walkPis(root);
    const all = [root, ...Array.from(root.querySelectorAll('*'))];
    all.forEach(el => {
        if (el !== root && !el.parentNode) return;
        if ((el.localName || '').toLowerCase() === 'style' && dangerousCss(el.textContent || '')) {
            removed++;
            if (el.parentNode) el.remove();
            return;
        }
        Array.from(el.attributes || []).forEach(attr => {
            const n = (attr.name || '').toLowerCase();
            const ln = (attr.localName || n).toLowerCase();
            if (n.startsWith('on') || ln.startsWith('on')) {
                el.removeAttribute(attr.name); removed++; return;
            }
            if (n === 'href' || n === 'xlink:href' || ln === 'href') {
                const v = String(attr.value || '').trim();
                const safe = v === '' || v.startsWith('#') || /^(https?:|mailto:|tel:)/i.test(v) ||
                    /^data:image\/(png|jpe?g|gif|webp);base64,/i.test(v);
                if (!safe) { el.removeAttribute(attr.name); removed++; }
                return;
            }
            if (n === 'style' && dangerousCss(attr.value || '')) {
                el.removeAttribute(attr.name); removed++;
            }
        });
    });
    const dims = parseSvgDimensions(root);
    return { svg: new XMLSerializer().serializeToString(root), removed, ...dims };
}

function makeImageSlug(name) {
    const slug = String(name || '').replace(/\.[^.]+$/, '').toLowerCase()
        .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
    return slug || 'image';
}

function randomImageToken() {
    try {
        const bytes = new Uint8Array(4);
        crypto.getRandomValues(bytes);
        return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
    } catch {
        return Math.random().toString(16).slice(2, 10).padEnd(8, '0');
    }
}

function buildNewImagePath(originalName, format) {
    const now = new Date();
    const p = n => String(n).padStart(2, '0');
    const stamp = `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}`;
    return `images/${makeImageSlug(originalName)}-${stamp}-${randomImageToken()}.${format}`;
}

async function prepareImageFile(file, path) {
    const fileExt = normalizeImageExt(file.name.includes('.') ? file.name.split('.').pop() : '');
    if (!IMAGE_MIME_BY_EXT[fileExt]) {
        throw new Error(`Неподдерживаемое расширение файла: .${fileExt || 'без расширения'}. Допустимы: ${IMAGE_SUPPORTED_LABEL}`);
    }
    if (file.size > 2 * 1024 * 1024) throw new Error('Файл слишком большой (максимум 2 МБ)');
    const bytes = await readFileBytes(file);
    const format = sniffImageFormat(bytes);
    if (!format || !IMAGE_MIME_BY_EXT[format]) {
        throw new Error(`Не удалось распознать формат изображения. Допустимы: ${IMAGE_SUPPORTED_LABEL}`);
    }
    if (fileExt !== format) {
        throw new Error(`Содержимое файла (${format.toUpperCase()}) не совпадает с расширением .${fileExt}`);
    }
    const newPath = buildNewImagePath(file.name, format);
    if (format === 'svg') {
        const raw = new TextDecoder('utf-8').decode(bytes);
        const clean = sanitizeSvg(raw);
        return {
            data: 'data:image/svg+xml;base64,' + b64e(clean.svg),
            width: clean.width, height: clean.height, ratio: clean.ratio, isSvg: true,
            note: clean.removed ? `Из SVG удалено активное/опасное содержимое: ${clean.removed}.` : '',
            format, size: file.size, name: file.name, path: newPath
        };
    }
    const dataUrl = `data:${IMAGE_MIME_BY_EXT[format]};base64,${bytesToBase64(bytes)}`;
    const dims = await loadImageDimensions(dataUrl);
    return {
        data: dataUrl, width: dims.width, height: dims.height,
        ratio: dims.width / dims.height, isSvg: false, note: '',
        format, size: file.size, name: file.name, path: newPath
    };
}

function stripResponsiveImageSources(img) {
    if (!img) return;
    img.removeAttribute('srcset');
    const pic = img.closest ? img.closest('picture') : null;
    if (pic) Array.from(pic.querySelectorAll('source')).forEach(s => s.remove());
}

function applyImageDimensions(img, entry) {
    if (!img || !entry) return;
    const w = entry.width > 0 ? Number(entry.width) : null;
    const h = entry.height > 0 ? Number(entry.height) : null;
    const ratio = (w && h) ? w / h : (entry.ratio > 0 ? Number(entry.ratio) : null);
    if (!ratio) return;
    if (entry.isSvg) {
        const hasW = img.hasAttribute('width');
        const hasH = img.hasAttribute('height');
        if (!hasW && !hasH) return;
        const oldW = parseFloat(img.getAttribute('width'));
        const oldH = parseFloat(img.getAttribute('height'));
        let nw = w, nh = h;
        if (!nw || !nh) {
            if (hasW && isFinite(oldW) && oldW > 0) { nw = oldW; nh = oldW / ratio; }
            else if (hasH && isFinite(oldH) && oldH > 0) { nh = oldH; nw = oldH * ratio; }
            else return;
        }
        img.setAttribute('width', String(Math.round(nw)));
        img.setAttribute('height', String(Math.round(nh)));
        return;
    }
    if (!w || !h) return;
    img.setAttribute('width', String(Math.round(w)));
    img.setAttribute('height', String(Math.round(h)));
}

function openImage(path, src, imgId) {
    editKind = 'image';
    editKey = imgId || path;
    editImagePath = path;
    pendingImg = null;
    imagePickGen++;
    openPanel('Замена изображения', path);
    const imgLinkData = readImageLink(editKey, path);
    const previewDoc = getSiteDoc();
    const previewTargets = previewDoc ? findImgTargets(previewDoc, editKey, path) : [];
    const previewTarget = previewTargets.length ? previewTargets[0] : null;
    const previewImg = previewTarget ? (previewTarget.tagName === 'IMG' ? previewTarget : previewTarget.querySelector('img')) : null;
    const origAlt = previewImg ? (previewImg.getAttribute('alt') || '') : '';
    const origTitle = previewImg ? (previewImg.getAttribute('title') || '') : '';
    editOrigImg = { ...imgLinkData, alt: origAlt, title: origTitle };

    const currentExt = normalizeImageExt(path.includes('.') ? path.split('.').pop() : '');
    const extDisplay = currentExt ? `<code style="background:#2a2a2a;padding:2px 6px;border-radius:3px;font-size:11px;">.${esc(currentExt)}</code>` : '';
    const accept = IMAGE_ACCEPT_ALL;

    $('editPanelContent').innerHTML = `
        <div style="margin-bottom: 16px;">
            <div style="color: #888; font-size: 13px; margin-bottom: 8px;">Текущее фото ${extDisplay}:</div>
            <img id="curImg" alt="" style="max-width: 100%; max-height: 180px; border-radius: 8px;">
        </div>
        <label class="file-upload">
            ↑
            <div class="upload-text"><strong>Выберите новое изображение</strong><br><small>Поддерживаются: ${esc(IMAGE_SUPPORTED_LABEL)}. Максимум 2 МБ. Файл будет сохранён под новым именем, ссылка в этом месте обновится автоматически. Текущий файл: <code style="background:#2a2a2a;padding:1px 5px;border-radius:3px;">${esc(path)}</code>.</small></div>
            <input type="file" id="imageFileInput" accept="${esc(accept)}">
        </label>
        <div id="imagePreview" style="margin-top: 12px;"></div>
        <div class="panel-field">
            <label class="field-label" for="imgAlt">ALT — описание изображения</label>
            <input type="text" id="imgAlt" value="${esc(origAlt)}" autocomplete="off">
            <div class="link-hint">Для декоративного изображения можно оставить пустым.</div>
        </div>
        <div class="panel-field">
            <label class="field-label" for="imgTitle">TITLE — подсказка при наведении</label>
            <input type="text" id="imgTitle" value="${esc(origTitle)}" autocomplete="off">
        </div>
        <div class="link-section">
            <label class="field-label" for="imgLink"><span style="color:#F40009;">🔗</span> Ссылка при клике на фото (необязательно)</label>
            <input type="url" id="imgLink" placeholder="https://..." autocomplete="off">
            <div class="link-hint">Куда переходить при клике по картинке. Оставьте пустым, чтобы убрать ссылку.</div>
        </div>
        <div class="link-option">
            <span class="field-label"><span style="color:#c9a961;">↗</span> Открывать ссылку</span>
            <div class="option-group">
                <label class="radio-label"><input type="radio" name="imgLinkTarget" value="_blank"><span class="target-label">В новой вкладке</span></label>
                <label class="radio-label"><input type="radio" name="imgLinkTarget" value="_self"><span class="target-label">В том же окне</span></label>
            </div>
        </div>
    `;
    if (src) $('curImg').src = src;
    $('imgLink').value = imgLinkData.url;
    const r = document.querySelector(`input[name="imgLinkTarget"][value="${imgLinkData.linkTarget}"]`) || document.querySelector('input[name="imgLinkTarget"][value="_blank"]');
    if (r) r.checked = true;

    $('imageFileInput').addEventListener('change', async e => {
        const input = e.target;
        const file = input.files[0];
        if (!file) return;
        const gen = ++imagePickGen;
        pendingImg = null;
        $('imagePreview').innerHTML = '<div style="color:#888;font-size:13px;">Проверка файла...</div>';
        try {
            const entry = await prepareImageFile(file, path);
            if (gen !== imagePickGen || editKind !== 'image') return;
            pendingImg = entry;
            const dims = entry.width && entry.height ? ` · ${Math.round(entry.width)}×${Math.round(entry.height)}` : '';
            const note = entry.note ? `<div style="color:#fbbf24;font-size:12px;margin-top:4px;">${esc(entry.note)}</div>` : '';
            const newName = entry.path ? `<div style="color:#aaa;font-size:12px;margin-top:4px;">Новое имя: <code>${esc(entry.path)}</code></div>` : '';
            $('imagePreview').innerHTML = `<div style="color: #00cc66; font-size: 13px;">✓ Файл: <strong>${esc(file.name)}</strong> (${(file.size / 1024).toFixed(0)} КБ${dims}) — готов к загрузке</div>${newName}${note}`;
        } catch (err) {
            if (gen !== imagePickGen) return;
            pendingImg = null;
            input.value = '';
            $('imagePreview').innerHTML = '';
            showStatus(err.message || 'Ошибка выбора изображения', 'error');
        }
    });
}

function applyEdit() {
    let d = null;
    try { d = $('siteIframe').contentDocument; } catch {}

    if (editKind === 'text') {
        const v = $('editTextArea').value;
        const linkUrl = $('editLink').value.trim();
        if (!validLinkUrl(linkUrl)) return showStatus('Недопустимая ссылка (разрешены http, https, tel, mailto, #)', 'error');
        const colorEl = document.querySelector('input[name="linkColor"]:checked');
        const targetEl = document.querySelector('input[name="linkTarget"]:checked');
        const linkColor = colorEl ? colorEl.value : 'inherit';
        const linkTarget = targetEl ? targetEl.value : '_blank';
        const keepColor = linkColor === 'inherit';
        const o = editOrigText || { url: '', linkColor: 'inherit', linkTarget: '_blank' };
        const prev = pending['t:' + editKey];
        const changed = linkUrl !== o.url || (!!linkUrl && (linkColor !== o.linkColor || linkTarget !== o.linkTarget));
        const linkChanged = changed || !!(prev && prev.linkChanged);
        pending['t:' + editKey] = {
            type: 'text', value: v, link: linkUrl, keepColor, linkColor, linkTarget, linkChanged
        };
        if (d) {
            const el = d.querySelector(`[data-edit="${CSS.escape(editKey)}"]`);
            if (el) {
                el.textContent = keepWs(el.textContent, v);
                if (linkChanged) applyLinkToText(d, el, linkUrl, keepColor, linkColor, linkTarget);
                if (!linkChanged) syncHref(el, v);
            }
        }
        showStatus((linkUrl ? 'Изменения и ссылка применены.' : 'Изменения применены.') + ' Сохраните в GitHub.');
    } else if (editKind === 'image') {
        const imgAlt = $('imgAlt').value;
        const imgTitle = $('imgTitle').value;
        const imgLinkUrl = $('imgLink').value.trim();
        if (!validLinkUrl(imgLinkUrl)) return showStatus('Недопустимая ссылка (разрешены http, https, tel, mailto, #)', 'error');
        const imgTargetEl = document.querySelector('input[name="imgLinkTarget"]:checked');
        const imgLinkTarget = imgTargetEl ? imgTargetEl.value : '_blank';
        const o = editOrigImg || { url: '', linkTarget: '_blank', alt: '', title: '' };
        const prev = pending['i:' + editKey];
        const changed = imgLinkUrl !== o.url || (!!imgLinkUrl && imgLinkTarget !== o.linkTarget);
        const linkChanged = changed || !!(prev && prev.linkChanged);
        const altChanged = imgAlt !== (o.alt ?? '') || !!(prev && prev.altChanged);
        const titleChanged = imgTitle !== (o.title ?? '') || !!(prev && prev.titleChanged);
        const prevFile = prev && prev.data ? {
            data: prev.data, width: prev.width, height: prev.height, ratio: prev.ratio, isSvg: !!prev.isSvg,
            path: prev.newPath || prev.path
        } : null;
        const fileEntry = pendingImg || prevFile;
        if (!fileEntry && !linkChanged && !altChanged && !titleChanged) {
            return showStatus('Выберите файл или измените ссылку/атрибуты', 'error');
        }
        const oldPath = (prev && (prev.oldPath || prev.path)) || editImagePath || editKey;
        const newPath = fileEntry ? fileEntry.path : null;
        pending['i:' + editKey] = {
            type: 'image', data: fileEntry ? fileEntry.data : null,
            oldPath, newPath, key: editKey,
            width: fileEntry ? fileEntry.width : null,
            height: fileEntry ? fileEntry.height : null,
            ratio: fileEntry ? fileEntry.ratio : null,
            isSvg: !!(fileEntry && fileEntry.isSvg),
            link: imgLinkUrl, linkTarget: imgLinkTarget, linkChanged,
            alt: imgAlt, title: imgTitle, altChanged, titleChanged
        };
        if (d) {
            const lookupPath = editImagePath || oldPath;
            findImgTargets(d, editKey, lookupPath).forEach(target => {
                const img = target.tagName === 'IMG' ? target : target.querySelector('img');
                if (fileEntry && newPath) target.setAttribute('data-img', newPath);
                if (img && pendingImg) {
                    stripResponsiveImageSources(img);
                    img.src = pendingImg.data;
                    applyImageDimensions(img, pendingImg);
                }
                if (img && altChanged) img.setAttribute('alt', imgAlt);
                if (img && titleChanged) {
                    if (imgTitle === '') img.removeAttribute('title');
                    else img.setAttribute('title', imgTitle);
                }
                if (linkChanged) applyLinkToImage(d, target, imgLinkUrl, imgLinkTarget);
            });
        }
        showStatus('Изменения применены. Сохраните в GitHub.');
    } else if (editKind === 'meta') {
        const fields = {};
        Array.from(document.querySelectorAll('#editPanelContent [data-meta-key]')).forEach(inp => {
            fields[inp.getAttribute('data-meta-key')] = inp.value;
        });
        const o = editOrigMeta || {};
        const prev = pending['meta'];
        const changed = {};
        let any = false;
        META_FIELDS.forEach(field => {
            const isChanged = String(fields[field.key] ?? '') !== String(o[field.key] ?? '') ||
                !!(prev && prev.changed && prev.changed[field.key]);
            if (isChanged) { changed[field.key] = true; any = true; }
        });
        if (!any) return showStatus('Вы не изменили метаданные', 'error');
        pending['meta'] = { type: 'meta', fields, changed };
        if (d) {
            const applyFields = {};
            Object.keys(changed).forEach(key => { if (changed[key]) applyFields[key] = fields[key] ?? ''; });
            applyPageMeta(d, applyFields);
        }
        showStatus('Метаданные применены. Сохраните в GitHub.');
    } else if (editKind === 'attrs') {
        const byMarker = {};
        Array.from(document.querySelectorAll('#editPanelContent [data-attr-name]')).forEach(inp => {
            const marker = inp.getAttribute('data-attr-marker');
            const name = inp.getAttribute('data-attr-name');
            if (!byMarker[marker]) byMarker[marker] = {};
            byMarker[marker][name] = inp.value;
        });
        const o = editOrigAttrs || {};
        let appliedAny = false;
        Object.keys(byMarker).forEach(marker => {
            const prev = pending['a:' + marker];
            const origVals = o[marker] || {};
            const values = byMarker[marker];
            const changes = {};
            let any = false;
            ATTR_NAMES.forEach(name => {
                if (!(name in values)) return;
                const isChanged = String(values[name] ?? '') !== String(origVals[name] ?? '') ||
                    !!(prev && prev.changes && prev.changes[name]);
                if (isChanged) { changes[name] = true; any = true; }
            });
            if (!any) return;
            pending['a:' + marker] = { type: 'attrs', marker, values, changes };
            appliedAny = true;
            if (d) {
                const el = d.querySelector(`[data-cms-attrs="${CSS.escape(marker)}"]`);
                if (el) ATTR_NAMES.forEach(name => { if (changes[name]) applyAttrValue(el, name, values[name]); });
            }
        });
        if (!appliedAny) return showStatus('Вы не изменили атрибуты', 'error');
        showStatus('Атрибуты применены. Сохраните в GitHub.');
    }
    markUnsaved();
    closePanel();
}

function closePanel() {
    $('editPanel').classList.remove('active');
    editKind = editKey = editImagePath = pendingImg = editOrigText = editOrigImg = editOrigMeta = editOrigAttrs = null;
    imagePickGen++;
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch {} }
    lastFocus = null;
}

async function saveAll() {
    const keys = Object.keys(pending);
    if (!keys.length) return showStatus('Нет изменений для сохранения', 'info');
    const btn = $('saveBtn');
    btn.disabled = true;
    btn.innerHTML = '<span class="spin">⟳</span> Сохранение...';
    const done = [], failed = [];
    try {
        const ref = await getBranchHead();
        const f = await getFile(currentFile, ref.sha);
        const doc = new DOMParser().parseFromString(f.text, 'text/html');
        const files = [];
        const texts = keys.filter(k => pending[k].type === 'text');
        const images = keys.filter(k => pending[k].type === 'image');
        const attrKeys = keys.filter(k => pending[k].type === 'attrs');

        for (const k of images) {
            const p = pending[k];
            const oldPath = p.oldPath || p.path || '';
            const targets = findImgTargets(doc, p.key || k.slice(2), oldPath);
            const targetImgs = targets.map(t => t.tagName === 'IMG' ? t : t.querySelector('img')).filter(Boolean);
            const hasData = !!p.data;
            const hasMeta = !!(p.linkChanged || p.altChanged || p.titleChanged);
            if (!hasData && !hasMeta) { if (!failed.includes(k)) failed.push(k); continue; }
            if (!targets.length) { if (!failed.includes(k)) failed.push(k); continue; }
            if ((hasData || p.altChanged || p.titleChanged) && !targetImgs.length) { if (!failed.includes(k)) failed.push(k); continue; }
            let ok = false;
            if (hasData) {
                const newPath = p.newPath;
                const payload = p.data.includes(',') ? p.data.split(',')[1] : '';
                if (!newPath || !payload) { if (!failed.includes(k)) failed.push(k); continue; }
                files.push({ path: newPath, contentB64: payload });
                targets.forEach(t => t.setAttribute('data-img', newPath));
                targetImgs.forEach(img => {
                    img.setAttribute('src', newPath);
                    stripResponsiveImageSources(img);
                    applyImageDimensions(img, p);
                });
                ok = true;
            }
            if (hasMeta) {
                if (targetImgs.length && (p.altChanged || p.titleChanged)) {
                    targetImgs.forEach(img => {
                        if (p.altChanged) img.setAttribute('alt', p.alt || '');
                        if (p.titleChanged) {
                            if ((p.title || '') === '') img.removeAttribute('title');
                            else img.setAttribute('title', p.title);
                        }
                    });
                }
                if (p.linkChanged) {
                    targets.forEach(t => applyLinkToImage(doc, t, p.link || '', p.linkTarget || '_blank'));
                }
                ok = true;
            }
            if (ok && !done.includes(k)) done.push(k);
        }

        for (const k of texts) {
            const p = pending[k];
            const el = doc.querySelector(`[data-edit="${CSS.escape(k.slice(2))}"]`);
            if (!el) { if (!failed.includes(k)) failed.push(k); continue; }
            el.textContent = keepWs(el.textContent, p.value);
            if (p.linkChanged) applyLinkToText(doc, el, p.link || '', p.keepColor || false, p.linkColor || 'inherit', p.linkTarget || '_blank');
            if (!p.linkChanged) syncHref(el, p.value);
            if (!done.includes(k)) done.push(k);
        }

        if (pending['meta']) {
            const p = pending['meta'];
            const fields = {};
            Object.keys(p.changed || {}).forEach(key => {
                if (p.changed[key]) fields[key] = p.fields ? p.fields[key] : '';
            });
            if (Object.keys(fields).length) {
                applyPageMeta(doc, fields);
                if (!done.includes('meta')) done.push('meta');
            } else if (!failed.includes('meta')) failed.push('meta');
        }

        for (const k of attrKeys) {
            const p = pending[k];
            const marker = p.marker || k.slice(2);
            const el = doc.querySelector(`[data-cms-attrs="${CSS.escape(marker)}"]`);
            if (!el) { if (!failed.includes(k)) failed.push(k); continue; }
            let applied = false;
            Object.keys(p.changes || {}).forEach(name => {
                if (!p.changes[name]) return;
                applyAttrValue(el, name, p.values ? p.values[name] : '');
                applied = true;
            });
            if (applied) { if (!done.includes(k)) done.push(k); }
            else if (!failed.includes(k)) failed.push(k);
        }

        const successful = done.filter(k => !failed.includes(k));
        if (!successful.length) {
            showStatus('Не удалось применить изменения. Проверьте разметку и повторите.', 'error');
            return;
        }

        const deployId = newDeployId();
        const stamped = stampDeployId('<!DOCTYPE html>\n' + doc.documentElement.outerHTML, deployId);
        files.push({ path: currentFile, contentB64: b64e(stamped) });
        await commitFiles(ref, files, `Редактирование ${currentFile}`);
        repoDeployId = deployId;

        successful.forEach(k => delete pending[k]);
        markUnsaved();
        if (failed.length) {
            showStatus(`Сохранено: ${successful.length}. Не сохранено: ${failed.length} (см. консоль).`, 'error');
        } else {
            showStatus('Сохранено! Ждём деплой хостинга...', 'success');
            setDeployBadge('pending', '<span class="spin">⟳</span> Деплой...');
            setTimeout(() => { loadSite(true); verifyDeploy(repoDeployId, false); }, 500);
        }
    } catch (e) {
        const i = interpretError(e.status, e.body);
        console.error('[saveAll]', e.status, e.body, e);
        showStatus(`✗ ${i.title}. ${i.fix}`, 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = '↑ Сохранить в GitHub';
    }
}

async function resetSite() {
    if (Object.keys(pending).length && !confirm('Есть несохранённые правки, они будут потеряны. Продолжить?')) return;
    if (!confirm('Переподготовить страницу ' + currentFile + '? Метки будут обновлены.')) return;
    pending = {}; markUnsaved();
    showSetup();
    $('setupTitle').textContent = 'Переподготовка ' + currentFile;
    $('progressLog').style.display = 'none';
    $('errorDetails').innerHTML = '';
}

$('checkBtn').addEventListener('click', checkToken);
$('checkBtn2').addEventListener('click', checkToken);
$('reloadBtn').addEventListener('click', reloadPreview);
$('metaBtn').addEventListener('click', openMetaPanel);
$('attrsBtn').addEventListener('click', openAttrsPanel);
$('cleanBtn').addEventListener('click', cleanMarks);
$('resetBtn').addEventListener('click', resetSite);
$('saveBtn').addEventListener('click', saveAll);
$('logoutBtn').addEventListener('click', logout);
$('prepareBtn').addEventListener('click', prepareSite);
$('applyBtn').addEventListener('click', applyEdit);
$('cancelBtn').addEventListener('click', closePanel);
$('closePanelBtn').addEventListener('click', closePanel);
$('homeBtn').addEventListener('click', goHome);
$('openSiteBtn').addEventListener('click', openLiveSite);
$('deployBadge').addEventListener('click', () => verifyDeploy(repoDeployId, true));

window.addEventListener('beforeunload', e => { if (Object.keys(pending).length) { e.preventDefault(); e.returnValue = ''; } });
