// Rendering shared by the background worker (files) and the extension pages.

export const CAT_LABELS = {
  news: '📰 Latest News',
  research: '🔬 Latest Research',
  cves: '🐞 Famous Vulnerabilities',
  breaches: '💥 Historical Breaches',
};

export function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function itemMetaLine(it) {
  const m = it.meta || {};
  if (it.id && it.id.startsWith('CVE-')) {
    return [
      [m.vendor, m.product].filter(Boolean).join(' '),
      m.ransomware ? 'used in ransomware' : '',
      m.addedToKev ? `added to CISA KEV ${m.addedToKev}` : '',
    ].filter(Boolean).join(' · ');
  }
  if (it.id && it.id.startsWith('hibp:')) {
    return [
      m.pwnCount ? `${Number(m.pwnCount).toLocaleString('en-GB')} accounts` : '',
      m.domain || '',
      (m.dataClasses || []).join(', '),
    ].filter(Boolean).join(' · ');
  }
  return [it.source, fmtDate(it.date)].filter(Boolean).join(' · ');
}

export function digestToMarkdown(d) {
  const lines = [`# Security Daily Digest — ${d.date}`, ''];
  for (const [cat, label] of Object.entries(CAT_LABELS)) {
    const items = d.items[cat] || [];
    lines.push(`## ${label} (${items.length})`, '');
    if (!items.length) lines.push('_Nothing new today._', '');
    items.forEach((it, i) => {
      const title = it.title.replace(/[[\]]/g, '');
      lines.push(`${i + 1}. [${title}](${it.url})  `);
      const meta = itemMetaLine(it);
      if (meta) lines.push(`   *${meta}*  `);
      if (it.summary) lines.push(`   ${it.summary}`);
      lines.push('');
    });
  }
  for (const batch of d.earlier || []) {
    const t = new Date(batch.replacedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    lines.push(`## Earlier batch (replaced at ${t})`, '');
    for (const cat of Object.keys(CAT_LABELS)) {
      for (const it of batch.items[cat] || []) lines.push(`- [${it.title.replace(/[[\]]/g, '')}](${it.url})`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

export const HISTORY_CSS = `
:root{--bg:#0f1115;--card:#171a21;--muted:#8b93a7;--text:#e6e9ef;--accent:#4f8cff;--line:#262b36;--red:#ff5c5c}
@media (prefers-color-scheme: light){:root{--bg:#f6f7f9;--card:#fff;--muted:#5d6475;--text:#1b1f27;--accent:#2563eb;--line:#e3e6ec;--red:#d93025}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:14px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
.wrap{max-width:900px;margin:0 auto;padding:24px 16px 64px}
h1{font-size:22px;margin:0 0 4px}.sub{color:var(--muted);margin:0 0 16px}
.bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;position:sticky;top:0;background:var(--bg);padding:10px 0;z-index:2;border-bottom:1px solid var(--line)}
.bar input[type=search]{flex:1;min-width:200px;padding:8px 10px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--text)}
.chip{padding:6px 10px;border-radius:999px;border:1px solid var(--line);background:var(--card);color:var(--text);cursor:pointer;font-size:13px}
.chip.on{background:var(--accent);border-color:var(--accent);color:#fff}
.day{margin-top:22px}.day>h2{font-size:16px;margin:0 0 8px;color:var(--muted);font-weight:600}
.cat{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:10px 14px;margin-bottom:10px}
.cat h3{font-size:13px;margin:2px 0 6px;color:var(--muted);font-weight:600;text-transform:uppercase;letter-spacing:.03em}
.it{padding:7px 0;border-top:1px solid var(--line)}.it:first-of-type{border-top:0}
.it a{color:var(--text);text-decoration:none;font-weight:600}.it a:hover{color:var(--accent);text-decoration:underline}
.meta{color:var(--muted);font-size:12px}.sum{font-size:13px;margin-top:2px;opacity:.9}
.tag{display:inline-block;font-size:11px;padding:1px 6px;border-radius:4px;background:var(--red);color:#fff;margin-left:6px;vertical-align:middle}
.empty{color:var(--muted);padding:40px 0;text-align:center}
`;

/**
 * Self-contained renderer. It must not reference anything outside its own body,
 * because its source is also embedded into the saved offline history.html file.
 */
export function historyApp(digests, root) {
  const LABELS = {
    news: '📰 Latest News', research: '🔬 Latest Research', cves: '🐞 Famous Vulnerabilities', breaches: '💥 Historical Breaches',
  };
  const fmt = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    return isNaN(d) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  };
  const metaLine = (it) => {
    const m = it.meta || {};
    if (it.id && it.id.indexOf('CVE-') === 0) return [[m.vendor, m.product].filter(Boolean).join(' '), m.addedToKev ? 'added to KEV ' + m.addedToKev : ''].filter(Boolean).join(' · ');
    if (it.id && it.id.indexOf('hibp:') === 0) return [m.pwnCount ? Number(m.pwnCount).toLocaleString('en-GB') + ' accounts' : '', (m.dataClasses || []).join(', ')].filter(Boolean).join(' · ');
    return [it.source, fmt(it.date)].filter(Boolean).join(' · ');
  };
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };

  let query = '';
  let filter = 'all';
  const dates = Object.keys(digests).sort().reverse();
  const itemsOf = (d, cat) => ((d.items || {})[cat] || []).concat(...(d.earlier || []).map((b) => (b.items || {})[cat] || []));
  const total = dates.reduce((n, d) => n + ['news', 'research', 'cves', 'breaches'].reduce((a, c) => a + itemsOf(digests[d], c).length, 0), 0);

  root.innerHTML = '';
  root.appendChild(el('h1', null, 'Security Digest — History'));
  root.appendChild(el('p', 'sub', `${total} items across ${dates.length} day${dates.length === 1 ? '' : 's'}`));

  const bar = el('div', 'bar');
  const search = el('input');
  search.type = 'search';
  search.placeholder = 'Search titles, sources, CVE IDs…';
  bar.appendChild(search);
  const chips = {};
  for (const key of ['all', 'news', 'research', 'cves', 'breaches']) {
    const c = el('button', 'chip' + (key === 'all' ? ' on' : ''), key === 'all' ? 'All' : LABELS[key]);
    c.onclick = () => { filter = key; Object.values(chips).forEach((x) => x.classList.remove('on')); c.classList.add('on'); draw(); };
    chips[key] = c;
    bar.appendChild(c);
  }
  root.appendChild(bar);
  const list = el('div');
  root.appendChild(list);
  search.oninput = () => { query = search.value.trim().toLowerCase(); draw(); };

  function draw() {
    list.innerHTML = '';
    let shown = 0;
    for (const date of dates) {
      const d = digests[date];
      const day = el('div', 'day');
      let dayCount = 0;
      for (const cat of ['news', 'research', 'cves', 'breaches']) {
        if (filter !== 'all' && filter !== cat) continue;
        const items = itemsOf(d, cat).filter((it) => !query ||
          (it.title + ' ' + (it.source || '') + ' ' + (it.summary || '') + ' ' + (it.id || '')).toLowerCase().indexOf(query) !== -1);
        if (!items.length) continue;
        const box = el('div', 'cat');
        box.appendChild(el('h3', null, LABELS[cat]));
        for (const it of items) {
          const row = el('div', 'it');
          const a = el('a', null, it.title);
          a.href = it.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
          row.appendChild(a);
          if (it.meta && it.meta.ransomware) row.appendChild(el('span', 'tag', 'ransomware'));
          row.appendChild(el('div', 'meta', metaLine(it)));
          if (it.summary) row.appendChild(el('div', 'sum', it.summary));
          box.appendChild(row);
          dayCount++;
        }
        day.appendChild(box);
      }
      if (dayCount) {
        const h = el('h2', null, new Date(date + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
        day.insertBefore(h, day.firstChild);
        list.appendChild(day);
        shown += dayCount;
      }
    }
    if (!shown) list.appendChild(el('div', 'empty', dates.length ? 'No matches.' : 'No digests yet.'));
  }
  draw();
}

export function buildHistoryHtml(digests) {
  const data = JSON.stringify(digests).replace(/</g, '\\u003c').replace(new RegExp('[\\u2028\\u2029]', 'g'), (c) => (c === '\\u2028' ? '\\\\u2028' : '\\\\u2029'));
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Security Digest — History</title>
<style>${HISTORY_CSS}</style></head>
<body><div class="wrap" id="app"></div>
<script>
(${historyApp.toString()})(${data}, document.getElementById('app'));
</script></body></html>`;
}
