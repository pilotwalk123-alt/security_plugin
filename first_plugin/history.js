import { historyApp, HISTORY_CSS } from './render.js';

const $ = (id) => document.getElementById(id);
const send = (type, extra = {}) => chrome.runtime.sendMessage({ target: 'background', type, ...extra });
const say = (t) => { $('msg').textContent = t; };

$('sharedCss').textContent = HISTORY_CSS;

async function draw() {
  const { digests = {} } = await chrome.storage.local.get('digests');
  historyApp(digests, $('app'));
}

$('save').onclick = async () => {
  say('Saving…');
  const r = await send('saveNow');
  say(r?.ok ? 'Saved to Downloads/SecurityDigest.' : 'Save failed: ' + r?.error);
};

$('fresh').onclick = async () => {
  if (!confirm("Swap today's items for new ones you haven't seen? The current ones stay listed here.")) return;
  say('Fetching fresh items…');
  const r = await send('freshBatch');
  say(r?.ok ? 'Done — open the popup to see them.' : 'Failed: ' + r?.error);
};

if (location.hash === '#import') say('Choose your history.json (Downloads/SecurityDigest) with the "Import history.json" button above.');

$('folder').onclick = () => send('openFolder');

$('export').onclick = async () => {
  const { digests = {} } = await chrome.storage.local.get('digests');
  const blob = new Blob(
    [JSON.stringify({ app: 'security-daily-digest', version: 1, exportedAt: new Date().toISOString(), digests }, null, 2)],
    { type: 'application/json' }
  );
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'security-digest-history.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};

$('import').onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const payload = JSON.parse(await file.text());
    const r = await send('import', { payload });
    if (!r?.ok) throw new Error(r?.error);
    say(`Imported ${r.days} day(s); ${r.items} item(s) marked as already seen.`);
    draw();
  } catch (err) {
    say('Import failed: ' + err.message);
  }
  e.target.value = '';
};

chrome.storage.onChanged.addListener((changes) => { if (changes.digests) draw(); });
draw();
