import {
  COUNTS, SAVE_FOLDER, NEWS_FEEDS, RESEARCH_FEEDS,
  KEV_URLS, HIBP_URL, FAMOUS_CVES, FAMOUS_BREACHES,
} from './config.js';
import { parseFeed, stripHtml } from './feedparser.js';
import { digestToMarkdown, buildHistoryHtml } from './render.js';

const CATS = ['news', 'research', 'cves', 'breaches'];
const RETRY_AFTER_MS = 15 * 60 * 1000; // don't re-hit sources more than every 15 min
const FETCH_TIMEOUT_MS = 20000;
const NEWS_MAX_AGE_DAYS = 7;

// ---------------------------------------------------------------- utilities

export function todayKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function normalizeUrl(u) {
  try {
    const x = new URL(u);
    x.hash = '';
    for (const k of [...x.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid|mc_|ref$|source$)/i.test(k)) x.searchParams.delete(k);
    }
    const host = x.hostname.toLowerCase().replace(/^www\./, '');
    const path = x.pathname.replace(/\/+$/, '');
    return host + path + (x.search || '');
  } catch {
    return u.trim().toLowerCase();
  }
}

function normalizeTitle(t) {
  return t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function keysFor(item) {
  const keys = [];
  if (item.id) keys.push('id:' + item.id);
  if (item.url) keys.push('u:' + normalizeUrl(item.url));
  if (!item.id && item.title) {
    const t = normalizeTitle(item.title);
    if (t.length > 20) keys.push('t:' + t); // catches the same story syndicated under another URL
  }
  return keys;
}

const isSeen = (item, seen) => keysFor(item).some((k) => k in seen);
const markSeen = (item, seen, date) => keysFor(item).forEach((k) => { seen[k] = date; });

async function fetchWithTimeout(url, asJson = false) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return asJson ? await res.json() : await res.text();
  } finally {
    clearTimeout(timer);
  }
}

async function getState() {
  const s = await chrome.storage.local.get(['seen', 'digests', 'settings', 'lastDownloadId']);
  return {
    seen: s.seen || {},
    digests: s.digests || {},
    settings: { saveFiles: true, ...(s.settings || {}) },
    lastDownloadId: s.lastDownloadId ?? null,
  };
}

// ---------------------------------------------------------------- sources

async function fetchFeeds(feeds) {
  const results = await Promise.allSettled(
    feeds.map(async (f) => parseFeed(await fetchWithTimeout(f.url), f.name))
  );
  const items = [];
  const errors = [];
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') items.push(...r.value);
    else errors.push(`${feeds[i].name}: ${r.reason?.message || r.reason}`);
  });
  return { items, errors };
}

/** Round-robin across sources so one busy site can't fill the whole list. */
function pickDiverse(items, n, isTaken) {
  const bySource = new Map();
  for (const it of items) {
    if (!bySource.has(it.source)) bySource.set(it.source, []);
    bySource.get(it.source).push(it);
  }
  const time = (it) => (it.date ? Date.parse(it.date) : 0);
  const queues = [...bySource.values()]
    .map((q) => q.sort((a, b) => time(b) - time(a)))
    .sort((a, b) => time(b[0]) - time(a[0]));

  const picked = [];
  const localKeys = {};
  let progress = true;
  while (picked.length < n && progress) {
    progress = false;
    for (const q of queues) {
      while (q.length) {
        const it = q.shift();
        if (isTaken(it) || isSeen(it, localKeys)) continue;
        picked.push(it);
        markSeen(it, localKeys, 'x');
        progress = true;
        break;
      }
      if (picked.length >= n) break;
    }
  }
  return picked;
}

async function getFeedItems(feeds, n, isTaken, maxAgeDays) {
  const { items, errors } = await fetchFeeds(feeds);
  let pool = items.filter((it) => !isTaken(it));
  if (maxAgeDays) {
    const cutoff = Date.now() - maxAgeDays * 86400000;
    const recent = pool.filter((it) => it.date && Date.parse(it.date) >= cutoff);
    if (recent.length >= n) pool = recent;
  }
  return { items: pickDiverse(pool, n, isTaken), errors };
}

async function fetchKev() {
  let lastErr;
  for (const url of KEV_URLS) {
    try {
      const data = await fetchWithTimeout(url, true);
      if (Array.isArray(data?.vulnerabilities)) return data.vulnerabilities;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('KEV catalogue unavailable');
}

async function getCves(n, isTaken) {
  try {
    const vulns = await fetchKev();
    const byId = new Map(vulns.map((v) => [v.cveID, v]));
    const famous = Object.keys(FAMOUS_CVES).map((id) => byId.get(id)).filter(Boolean);
    const famousSet = new Set(famous.map((v) => v.cveID));
    const desc = (a, b) => (b.dateAdded || '').localeCompare(a.dateAdded || '');
    const ransomware = vulns.filter((v) => !famousSet.has(v.cveID) && v.knownRansomwareCampaignUse === 'Known').sort(desc);
    const rest = vulns.filter((v) => !famousSet.has(v.cveID) && v.knownRansomwareCampaignUse !== 'Known').sort(desc);

    const picked = [];
    for (const v of [...famous, ...ransomware, ...rest]) {
      const nick = FAMOUS_CVES[v.cveID];
      const item = {
        id: v.cveID,
        title: `${v.cveID} — ${nick || v.vulnerabilityName}`,
        url: `https://nvd.nist.gov/vuln/detail/${v.cveID}`,
        source: 'CISA KEV',
        date: v.dateAdded ? new Date(v.dateAdded + 'T00:00:00Z').toISOString() : null,
        summary: v.shortDescription || '',
        meta: {
          vendor: v.vendorProject,
          product: v.product,
          name: v.vulnerabilityName,
          nickname: nick || null,
          ransomware: v.knownRansomwareCampaignUse === 'Known',
          addedToKev: v.dateAdded,
        },
      };
      if (isTaken(item)) continue;
      picked.push(item);
      if (picked.length >= n) break;
    }
    return { items: picked, errors: [] };
  } catch (e) {
    return { items: [], errors: [`CISA KEV: ${e.message || e}`] };
  }
}

async function getBreaches(n, isTaken) {
  try {
    const all = await fetchWithTimeout(HIBP_URL, true);
    const usable = all.filter((b) => !b.IsFabricated && !b.IsSpamList && !b.IsMalware && !b.IsStealerLog);
    const byName = new Map(usable.map((b) => [b.Name, b]));
    const famous = FAMOUS_BREACHES.map((name) => byName.get(name)).filter(Boolean);
    const famousSet = new Set(famous.map((b) => b.Name));
    const rest = usable
      .filter((b) => !famousSet.has(b.Name))
      .sort((a, b) => (b.IsVerified - a.IsVerified) || (b.PwnCount - a.PwnCount));

    const picked = [];
    for (const b of [...famous, ...rest]) {
      const year = (b.BreachDate || '').slice(0, 4);
      const item = {
        id: 'hibp:' + b.Name,
        title: `${b.Title}${year ? ` (${year})` : ''}`,
        url: `https://haveibeenpwned.com/Breach/${encodeURIComponent(b.Name)}`,
        source: 'Have I Been Pwned',
        date: b.BreachDate ? new Date(b.BreachDate + 'T00:00:00Z').toISOString() : null,
        summary: stripHtml(b.Description || '').slice(0, 400),
        meta: {
          domain: b.Domain,
          pwnCount: b.PwnCount,
          breachDate: b.BreachDate,
          dataClasses: (b.DataClasses || []).slice(0, 6),
        },
      };
      if (isTaken(item)) continue;
      picked.push(item);
      if (picked.length >= n) break;
    }
    return { items: picked, errors: [] };
  } catch (e) {
    return { items: [], errors: [`Have I Been Pwned: ${e.message || e}`] };
  }
}

// ---------------------------------------------------------------- digest

let fillLock = null;

function isComplete(digest) {
  return CATS.every((c) => (digest.items[c] || []).length >= COUNTS[c]);
}

export function fillDigest(force = false) {
  if (!fillLock) fillLock = doFill(force).finally(() => { fillLock = null; });
  return fillLock;
}

async function doFill(force) {
  // After a fresh install, wait until the user imports their history or chooses
  // to start fresh, so previously seen items are never shown again.
  const { needsSetup } = await chrome.storage.local.get('needsSetup');
  if (needsSetup) return null;
  const date = todayKey();
  const state = await getState();
  const digest = state.digests[date] || {
    date,
    createdAt: new Date().toISOString(),
    items: { news: [], research: [], cves: [], breaches: [] },
    errors: [],
    lastAttempt: 0,
    viewed: false,
  };

  if (isComplete(digest)) return digest;
  if (!force && digest.lastAttempt && Date.now() - digest.lastAttempt < RETRY_AFTER_MS) return digest;

  const { seen } = state;
  const isTaken = (it) => isSeen(it, seen);
  const need = (c) => Math.max(0, COUNTS[c] - (digest.items[c] || []).length);

  const jobs = {
    news: () => getFeedItems(NEWS_FEEDS, need('news'), isTaken, NEWS_MAX_AGE_DAYS),
    research: () => getFeedItems(RESEARCH_FEEDS, need('research'), isTaken, 0),
    cves: () => getCves(need('cves'), isTaken),
    breaches: () => getBreaches(need('breaches'), isTaken),
  };
  const wanted = CATS.filter((c) => need(c) > 0);
  const results = await Promise.all(wanted.map((c) => jobs[c]()));

  let added = 0;
  const errors = [];
  wanted.forEach((c, i) => {
    const { items, errors: errs } = results[i];
    errors.push(...errs);
    for (const it of items) {
      if (isSeen(it, seen)) continue; // also guards against overlap between categories
      it.shownOn = date;
      digest.items[c].push(it);
      markSeen(it, seen, date);
      added++;
    }
  });

  digest.errors = errors;
  digest.lastAttempt = Date.now();
  if (added > 0) digest.viewed = false;

  state.digests[date] = digest;
  await chrome.storage.local.set({ seen, digests: state.digests });
  await updateBadge();

  if (added > 0 && state.settings.saveFiles) {
    saveFiles(date).catch((e) => console.warn('[digest] saving files failed', e));
  }
  return digest;
}

async function updateBadge() {
  const { digests } = await getState();
  const d = digests[todayKey()];
  const unseen = d && !d.viewed && CATS.some((c) => (d.items[c] || []).length);
  await chrome.action.setBadgeBackgroundColor({ color: '#d93025' });
  await chrome.action.setBadgeText({ text: unseen ? 'NEW' : '' });
}

// ---------------------------------------------------------------- files

async function ensureOffscreen() {
  const ctx = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  if (ctx.length) return;
  await chrome.offscreen.createDocument({
    url: 'offscreen.html',
    reasons: ['BLOBS'],
    justification: 'Create blob URLs so the daily digest can be saved as files.',
  });
}

function waitForDownload(id, timeoutMs = 30000) {
  return new Promise((resolve) => {
    const done = (state) => {
      chrome.downloads.onChanged.removeListener(onChanged);
      clearTimeout(timer);
      resolve(state);
    };
    const onChanged = (delta) => {
      if (delta.id === id && delta.state && delta.state.current !== 'in_progress') done(delta.state.current);
    };
    const timer = setTimeout(() => done('timeout'), timeoutMs);
    chrome.downloads.onChanged.addListener(onChanged);
    chrome.downloads.search({ id }).then(([d]) => {
      if (d && d.state !== 'in_progress') done(d.state);
    });
  });
}

let saveChain = Promise.resolve();

export function saveFiles(date = todayKey()) {
  saveChain = saveChain.then(() => doSave(date), () => doSave(date));
  return saveChain;
}

async function doSave(date) {
  const { digests, lastDownloadId } = await getState();
  const digest = digests[date];
  if (!digest) return;

  const files = [
    { name: `${SAVE_FOLDER}/${date}.md`, mime: 'text/markdown', text: digestToMarkdown(digest), keep: true },
    {
      name: `${SAVE_FOLDER}/history.json`,
      mime: 'application/json',
      text: JSON.stringify({ app: 'security-daily-digest', version: 1, exportedAt: new Date().toISOString(), digests }, null, 2),
    },
    { name: `${SAVE_FOLDER}/history.html`, mime: 'text/html', text: buildHistoryHtml(digests) },
  ];

  await ensureOffscreen();
  try { await chrome.downloads.setUiOptions({ enabled: false }); } catch { /* older Chrome */ }
  let keptId = null;
  try {
    for (const f of files) {
      const { url } = await chrome.runtime.sendMessage({ target: 'offscreen', type: 'makeBlobUrl', text: f.text, mime: f.mime });
      const id = await chrome.downloads.download({ url, filename: f.name, conflictAction: 'overwrite', saveAs: false });
      const state = await waitForDownload(id);
      if (state !== 'complete') console.warn('[digest] download', f.name, state);
      if (f.keep && state === 'complete') keptId = id;
      else chrome.downloads.erase({ id }).catch(() => {});
    }
  } finally {
    try { await chrome.downloads.setUiOptions({ enabled: true }); } catch { /* ignore */ }
    try { await chrome.offscreen.closeDocument(); } catch { /* ignore */ }
  }

  if (keptId !== null) {
    if (lastDownloadId !== null && lastDownloadId !== keptId) chrome.downloads.erase({ id: lastDownloadId }).catch(() => {});
    await chrome.storage.local.set({ lastDownloadId: keptId, lastSavedAt: new Date().toISOString() });
  }
}

async function openFolder() {
  const { lastDownloadId } = await getState();
  if (lastDownloadId !== null) {
    const [d] = await chrome.downloads.search({ id: lastDownloadId });
    if (d && d.exists) { chrome.downloads.show(lastDownloadId); return; }
  }
  chrome.downloads.showDefaultFolder();
}

// ---------------------------------------------------------------- import

async function importHistory(payload) {
  const incoming = payload?.digests;
  if (!incoming || typeof incoming !== 'object') throw new Error('Not a Security Digest history.json file');
  const state = await getState();
  let days = 0;
  let items = 0;
  for (const [date, d] of Object.entries(incoming)) {
    if (!d?.items) continue;
    if (!state.digests[date]) { state.digests[date] = { ...d, viewed: true }; days++; }
    const batches = [d.items, ...(d.earlier || []).map((x) => x.items || {})];
    for (const c of CATS) {
      for (const it of batches.flatMap((bt) => bt[c] || [])) {
        if (!isSeen(it, state.seen)) items++;
        markSeen(it, state.seen, date);
      }
    }
  }
  await chrome.storage.local.set({ seen: state.seen, digests: state.digests });
  await chrome.storage.local.remove('needsSetup');
  return { days, items };
}

// ---------------------------------------------------------------- wiring

function scheduleTick() {
  chrome.alarms.create('tick', { delayInMinutes: 0.2, periodInMinutes: 60 });
}

chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason === 'install') {
    const { digests } = await chrome.storage.local.get('digests');
    if (!digests || !Object.keys(digests).length) await chrome.storage.local.set({ needsSetup: true });
  }
  scheduleTick();
});
chrome.runtime.onStartup.addListener(scheduleTick);
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === 'tick') fillDigest(false).catch((e) => console.warn('[digest]', e));
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.target !== 'background') return false;
  (async () => {
    switch (msg.type) {
      case 'getToday': {
        const digest = await fillDigest(false);
        if (!digest) return { needsSetup: true };
        const s = await chrome.storage.local.get(['settings', 'lastSavedAt']);
        return { digest, counts: COUNTS, settings: { saveFiles: true, ...(s.settings || {}) }, lastSavedAt: s.lastSavedAt || null };
      }
      case 'finishSetup':
        await chrome.storage.local.remove('needsSetup');
        return { digest: await fillDigest(true), counts: COUNTS };
      case 'freshBatch': {
        await fillLock;
        const { digests } = await getState();
        const d = digests[todayKey()];
        if (d && CATS.some((c) => (d.items[c] || []).length)) {
          d.earlier = d.earlier || [];
          d.earlier.push({ replacedAt: new Date().toISOString(), items: d.items });
          d.items = { news: [], research: [], cves: [], breaches: [] };
          d.lastAttempt = 0;
          await chrome.storage.local.set({ digests });
        }
        return { digest: await fillDigest(true), counts: COUNTS };
      }
      case 'retry':
        return { digest: await fillDigest(true), counts: COUNTS };
      case 'markViewed': {
        const { digests } = await getState();
        const d = digests[todayKey()];
        if (d) { d.viewed = true; await chrome.storage.local.set({ digests }); }
        await updateBadge();
        return { ok: true };
      }
      case 'saveNow':
        await saveFiles(msg.date || todayKey());
        return { ok: true };
      case 'openFolder':
        await openFolder();
        return { ok: true };
      case 'setSettings': {
        const { settings } = await getState();
        await chrome.storage.local.set({ settings: { ...settings, ...msg.settings } });
        return { ok: true };
      }
      case 'import':
        return await importHistory(msg.payload);
      default:
        throw new Error('Unknown message ' + msg.type);
    }
  })()
    .then((r) => sendResponse({ ok: true, ...r }))
    .catch((e) => sendResponse({ ok: false, error: e.message || String(e) }));
  return true;
});
