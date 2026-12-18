import { CAT_LABELS, itemMetaLine } from './render.js';

const $ = (id) => document.getElementById(id);
const send = (type, extra = {}) => chrome.runtime.sendMessage({ target: 'background', type, ...extra });

const SHORT = { news: 'Latest News', research: 'Latest Research', cves: 'Famous Vulnerabilities', breaches: 'Historical Breaches' };
let current = 'news';
let state = null;

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function renderTabs() {
  const nav = $('tabs');
  nav.innerHTML = '';
  for (const cat of Object.keys(SHORT)) {
    const b = el('button', cat === current ? 'on' : '');
    b.append(SHORT[cat]);
    b.appendChild(el('span', 'n', `(${state.digest.items[cat].length})`));
    b.title = CAT_LABELS[cat];
    b.onclick = () => { current = cat; renderTabs(); renderList(); };
    nav.appendChild(b);
  }
}

function renderList() {
  const main = $('content');
  main.innerHTML = '';
  const items = state.digest.items[current] || [];
  if (!items.length) {
    main.appendChild(el('div', 'empty', 'Nothing new here yet today.'));
    return;
  }
  for (const it of items) {
    const row = el('div', 'item');
    const a = el('a', null, it.title);
    a.href = it.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    row.appendChild(a);
    if (it.meta?.ransomware) row.appendChild(el('span', 'tag', 'ransomware'));
    const meta = itemMetaLine(it);
    if (meta) row.appendChild(el('div', 'meta', meta));
    if (it.summary) row.appendChild(el('div', 'sum', it.summary));
    main.appendChild(row);
  }
}

function renderStatus() {
  const { digest, counts } = state;
  const missing = Object.keys(counts).filter((c) => digest.items[c].length < counts[c]);
  const box = $('status');
  box.innerHTML = '';
  if (!missing.length) { box.hidden = true; return; }
  const parts = missing.map((c) => `${SHORT[c]} ${digest.items[c].length}/${counts[c]}`).join(', ');
  box.append(digest.errors?.length
    ? `Some sources didn't respond (${parts}). `
    : `Not enough new items yet (${parts}); will top up later. `);
  if (digest.errors?.length) box.title = digest.errors.join('\n');
  const retry = el('button', 'link', 'Retry now');
  retry.onclick = async () => {
    retry.disabled = true;
    retry.textContent = 'Retrying…';
    const r = await send('retry');
    if (r?.ok) { state.digest = r.digest; render(); }
  };
  box.appendChild(retry);
  box.hidden = false;
}

function render() {
  renderTabs();
  renderList();
  renderStatus();
}

async function init() {
  $('date').textContent = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  $('historyBtn').onclick = () => chrome.tabs.create({ url: chrome.runtime.getURL('history.html') });
  $('folderBtn').onclick = () => send('openFolder');
  $('saveBtn').onclick = async () => {
    $('saveBtn').textContent = 'Saving…';
    const r = await send('saveNow');
    $('saveBtn').textContent = r?.ok ? 'Saved ✓' : 'Save failed';
  };
  $('saveToggle').onchange = (e) => send('setSettings', { settings: { saveFiles: e.target.checked } });

  $('freshBtn').onclick = async () => {
    if (!confirm("Swap today's items for new ones you haven't seen? The current ones stay in History.")) return;
    $('content').innerHTML = '<div class="loading"><div class="spinner"></div>Fetching fresh items…</div>';
    const f = await send('freshBatch');
    if (f?.ok) { state.digest = f.digest; render(); }
  };

  const r = await send('getToday');
  if (r?.ok && r.needsSetup) { showSetup(); return; }
  if (!r?.ok) {
    $('content').innerHTML = '';
    $('content').appendChild(el('div', 'empty', 'Could not load digest: ' + (r?.error || 'unknown error')));
    return;
  }
  state = r;
  $('saveToggle').checked = r.settings.saveFiles !== false;
  render();
  send('markViewed');
}

function showSetup() {
  const main = $('content');
  main.innerHTML = '';
  const box = el('div', 'empty');
  box.appendChild(el('p', null, 'Used this extension before? Import your saved history.json (Downloads/SecurityDigest) so you never see the same items again.'));
  const imp = el('button', 'btn', 'Import history.json');
  imp.onclick = () => chrome.tabs.create({ url: chrome.runtime.getURL('history.html#import') });
  const fresh = el('button', 'btn', 'Start fresh');
  fresh.style.marginLeft = '8px';
  fresh.onclick = async () => {
    main.innerHTML = '<div class="loading"><div class="spinner"></div>Fetching today\'s digest…</div>';
    const r = await send('finishSetup');
    if (r?.ok) { state = { ...r, settings: { saveFiles: true } }; render(); send('markViewed'); }
  };
  box.append(imp, fresh);
  main.appendChild(box);
}

init();
