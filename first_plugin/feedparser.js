// Small RSS 2.0 / Atom parser that works inside an MV3 service worker
// (service workers have no DOMParser, so this uses careful regexes).

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export function decodeEntities(s) {
  if (!s) return '';
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    const v = NAMED[e.toLowerCase()];
    return v !== undefined ? v : m;
  });
}

function stripCdata(s) {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
}

export function stripHtml(s) {
  return decodeEntities(
    s.replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  ).replace(/\s+/g, ' ').trim();
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getTag(block, name) {
  const re = new RegExp(`<${escapeRe(name)}(?:\\s[^>]*)?>([\\s\\S]*?)</${escapeRe(name)}>`, 'i');
  const m = block.match(re);
  return m ? stripCdata(m[1]).trim() : '';
}

function getAtomLink(block) {
  const links = [...block.matchAll(/<link\b([^>]*?)\/?>/gi)].map((m) => m[1]);
  let fallback = '';
  for (const attrs of links) {
    const href = (attrs.match(/href\s*=\s*["']([^"']+)["']/i) || [])[1];
    if (!href) continue;
    const rel = (attrs.match(/rel\s*=\s*["']([^"']+)["']/i) || [])[1];
    if (!rel || rel === 'alternate') return decodeEntities(href);
    if (!fallback && rel !== 'self' && rel !== 'edit' && rel !== 'replies') fallback = decodeEntities(href);
  }
  return fallback;
}

function truncate(s, n) {
  return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s;
}

/**
 * Parse an RSS or Atom document.
 * @returns {Array<{title:string,url:string,date:string|null,summary:string,source:string}>}
 */
export function parseFeed(xml, sourceName) {
  const out = [];
  let blocks = xml.match(/<item\b[\s\S]*?<\/item>/gi);
  const isAtom = !blocks || blocks.length === 0;
  if (isAtom) blocks = xml.match(/<entry\b[\s\S]*?<\/entry>/gi) || [];

  for (const b of blocks) {
    const title = stripHtml(getTag(b, 'title'));
    let url = getTag(b, 'feedburner:origLink');
    if (!url) {
      url = isAtom ? getAtomLink(b) : decodeEntities(getTag(b, 'link'));
      if (!url) url = getAtomLink(b);
    }
    if (!url) {
      const guid = getTag(b, 'guid');
      if (/^https?:\/\//i.test(guid)) url = decodeEntities(guid);
    }
    if (!title || !url) continue;

    const rawDate = getTag(b, 'pubDate') || getTag(b, 'published') || getTag(b, 'updated') || getTag(b, 'dc:date');
    const d = rawDate ? new Date(rawDate) : null;
    const date = d && !isNaN(d) ? d.toISOString() : null;

    const rawSummary = getTag(b, 'description') || getTag(b, 'summary') || getTag(b, 'content:encoded') || getTag(b, 'content');
    const summary = truncate(stripHtml(rawSummary), 280);

    out.push({ title, url: url.trim(), date, summary, source: sourceName });
  }
  return out;
}
