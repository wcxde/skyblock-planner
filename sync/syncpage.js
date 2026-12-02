// Spliced into page.html at /*@SYNC@*/ by build_page.py. Needs S, render, esc, fmt, svg, slot, ago, twTime, live,
// planOf/PL (not used), and the db handle S.dbh from the page.
/* SYNC START */
/* ---------- in-app sync: paste the bookmark's data, write the same documents Claude's sync writes ---------- */
const SY = {text: '', data: null, err: null, busy: false, done: null, force: false, bm: null, bmErr: null, copied: null};
// the KEEP filter from build/sync.js: plan-relevant items only, so profile/current stays small
const SY_KEEP = /_GEM$|^ENCHANTED_|LOG|HONEY|VEILSHROOM|COUPON|PRIZE|SHINIEST|CRYSTAL|DRILL|PLATE|REFINED|GLACITE|UMBER|TUNGSTEN|MITHRIL|TITANIUM|TREASURITE|PLASMA|CORLEONITE|SLUDGE|GOBLIN_EGG|OMELETTE|FIESTA|FILET|SIL_EX|CONCENTRATED|METAL_HEART|FROSTY_CRUX|POWDER_OF|TALISMAN|POWER_|RECOMBOBULATOR|APPARATUS|ELECTRON|FTX|ROBOTRON|SUPERLITE|CONTROL_SWITCH|SYNTHETIC_HEART|DIVAN|JADE_BELT|SAPPHIRE_CLOAK|OIL_BARREL|ENCHANTMENT_|FIGSTONE|MANGCORE|HELIXIS|VINESAP|STRETCHING|WET_WATER|LUSHLILAC|SHARD|SAFARI|DAVIDS|COMPACTOR|HARD_STONE|STONE$|VOLTA|GEMSTONE|POLARVOID|BEJEWELED|DETECTOR|LANTERN|RELIC|ARTIFACT|RING$|FOSSIL|STARFALL|_KEY$|HUSK|TESSERACT|COBBLESTONE|INK_SACK:4|LAPIS|HYACINTH|WINDING_IVY|MORNING_DEW|SALIVA|MARSHROOM|VIAL_OF|NECKLACE|BRACELET|FEATHER|^EGG$/;
const SY_COLL = ['FIG_LOG', 'GEMSTONE_COLLECTION', 'GLACITE', 'HARD_STONE', 'HELIX_LOG', 'HONEYCOMB', 'MANGROVE_LOG', 'MITHRIL_ORE', 'RUBY_VEILSHROOM', 'TUNGSTEN', 'UMBER'];
// every item id the plans can count: content leaves and countAs sources, recipe outputs and inputs, forge flips
function syPlanIds() {
  const s = new Set();
  for (const c of Object.values(S.content)) {
    Object.keys(c.leaf || {}).forEach(k => s.add(k));
    for (const [k, L] of Object.entries(c.countAs || {})) { s.add(k); (L || []).forEach(x => s.add(x[0])); }
    Object.keys(c.reserve || {}).forEach(k => s.add(k));
  }
  for (const [id, r] of Object.entries((S.recipes && S.recipes.recipes) || {})) { s.add(id); Object.keys(r.in || {}).forEach(k => s.add(k)); }
  ((S.forge && S.forge.flips) || []).forEach(f => s.add(f.id));
  return s;
}
async function syDecode(text) {
  const t = String(text || '').replace(/\s+/g, '');
  if (!t) return null;
  if (!t.startsWith('SBSYNC1.')) throw new Error("That isn't sync data from the bookmark. It starts with SBSYNC1.");
  let j;
  try {
    const bin = Uint8Array.from(atob(t.slice(8)), c => c.charCodeAt(0));
    j = JSON.parse(await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
  } catch (e) { throw new Error('The sync data is cut off or damaged. Copy it again from the bookmark and paste the whole thing.'); }
  if (!j || j.v !== 1 || !j.profile || !j.profile.skills || !j.profile.syncedAt) throw new Error("The sync data doesn't have the expected shape.");
  if (j.profile.cuteName !== 'Blueberry') throw new Error(`This is the ${j.profile.cuteName} profile, not Blueberry.`);
  return j;
}
// the four documents, in the same shape as Claude's "sync my app"
function syBuild(j) {
  const ids = syPlanIds(), bz = j.bazaar || {}, at = j.profile.syncedAt;
  const priceIds = new Set([...Object.keys((S.prices && S.prices.items) || {}), ...[...ids].filter(k => bz[k])]);
  const prices = {at, src: 'Hypixel bazaar API, insta-buy / insta-sell (top of buy_summary / sell_summary)', via: 'bookmark', items: Object.fromEntries([...priceIds].filter(k => bz[k]).sort().map(k => [k, bz[k]]))};
  const all = j.profile.items || {};
  const items = Object.fromEntries(Object.entries(all).filter(([k]) => SY_KEEP.test(k) || ids.has(k) || priceIds.has(k)));
  const profile = Object.assign({}, j.profile, {items, via: 'bookmark', itemsNote: 'Trimmed to mining, foraging and hunting relevant items plus common commodities; combat, fishing and event gear left out to keep the doc small.'});
  const H = S.content.hunting, st = (j.profile.shards || {}).stacks || {};
  let maxed = 0; if (H) for (const [a, r] of Object.entries(H.rarity)) if ((st[a] || 0) >= H.maxBy[r]) maxed++;
  const gate = new Set(SY_COLL);
  for (const c of Object.values(S.content)) (c.grinds || []).forEach(g => (g.gates || []).forEach(t => { if (t.kind === 'collection') gate.add(t.id); }));
  const col = j.profile.collections || {}, pw = j.profile.powder || {};
  const snap = {at, via: 'bookmark', coins: (j.profile.coins || {}).total, sb: j.profile.sbLevel,
    collections: Object.fromEntries([...gate].filter(k => col[k] != null).sort().map(k => [k, col[k]])),
    hotm: (j.profile.hotm || {}).xp, hotf: (j.profile.hotf || {}).xp, hotfXp: (j.profile.hotf || {}).xp, maxed,
    items: Object.fromEntries(Object.entries(items).filter(([k]) => ids.has(k)).sort()),
    powder: {gemstone: pw.gemstone, glacite: pw.glacite, mithril: pw.mithril},
    skills: Object.fromEntries(Object.entries(j.profile.skills).map(([k, v]) => [k, v.xp]))};
  const events = Object.assign({}, j.events || {}, {via: 'bookmark'});
  return {profile, prices, events, snap, at};
}
async function sySave() {
  if (!SY.data || SY.busy) return;
  if (!S.dbh) { SY.err = "The app's data store isn't connected here, so nothing can be saved. Open the app on claude.ai while signed in."; render(); return; }
  SY.busy = true; SY.err = null; render();
  try {
    const d = syBuild(SY.data), db = S.dbh;
    await db.doc('profile/current').set(d.profile);
    await db.doc('prices/current').set(d.prices);
    await db.doc('events/current').set(d.events);
    await db.doc('snapshots/' + d.at).set(d.snap);
    S.prices = d.prices; S.events = d.events;
    try { const q = await db.collection('snapshots').orderBy('at', 'desc').limit(200).get(); S.snaps = q.docs.map(x => x.data()); } catch (e) { S.snaps = [d.snap].concat(S.snaps.slice(0, 1)); }
    SY.done = {at: d.at, items: Object.keys(d.profile.items).length, prices: Object.keys(d.prices.items).length, maxed: d.snap.maxed};
    SY.data = null; SY.text = ''; SY.force = false;
  } catch (e) { SY.err = "Couldn't save: " + String(e.message || e) + '. Nothing may have changed; try Save again.'; }
  SY.busy = false; render();
}
function syLoadBookmark() {
  if (SY.bm || SY.bmLoading) return; SY.bmLoading = true;
  fetch('content/bookmark.json').then(r => { if (!r.ok) throw new Error('bookmark.json answered ' + r.status); return r.json(); })
    .then(d => { SY.bm = d.url; }).catch(e => { SY.bmErr = String(e.message || e); }).finally(() => { SY.bmLoading = false; render(); });
}
function viewSync() {
  syLoadBookmark();
  const p = live() ? S.profile : null, d = SY.data, newer = d && p && new Date(d.profile.syncedAt) <= new Date(p.syncedAt);
  const lastVia = p ? ({bookmark: 'from the bookmark', schedule: 'by the daily sync'}[p.via] || 'by Claude') : '';
  const preview = d ? (() => { const sk = d.profile.skills, row = (k, v) => `<div class="gate">${slot(k, 's')}<div class="lab">${esc(nameOf(k))}</div><b class="lab">${v}</b></div>`;
    return `<div class="sypre">${row('SKILL_MINING', 'level ' + sk.mining.level)}${row('SKILL_FORAGING', 'level ' + sk.foraging.level)}${row('SKILL_HUNTING', 'level ' + sk.hunting.level)}${row('HOTM', fmt(d.profile.hotm.xp) + ' XP')}</div>
      <p class="small muted">Read ${esc(twTime(d.profile.syncedAt))} Taiwan · ${fmt(Object.keys(d.profile.items || {}).length)} item types · ${fmt(Object.keys(d.bazaar || {}).length)} bazaar prices · ${fmt(Object.keys(((d.profile.shards || {}).owned) || {}).length)} shards in the box</p>`; })() : '';
  const saveBtn = d ? (newer && !SY.force ? `<p class="small" style="color:var(--warn)">This data (${esc(twTime(d.profile.syncedAt))}) isn't newer than what the app already has (${esc(twTime(p.syncedAt))}).</p><button class="btn" data-sy="force">Save it anyway</button>`
    : `<button class="btn sybig" data-sy="save"${SY.busy ? ' disabled' : ''}>${svg('ok')}${SY.busy ? 'Saving...' : 'Save sync'}</button>`) : '';
  const done = SY.done ? `<div class="sydone">${svg('ok', 'px')}<div><b>Synced ${esc(twTime(SY.done.at))}.</b> <span class="small muted">${fmt(SY.done.items)} items, ${fmt(SY.done.prices)} prices, ${SY.done.maxed} attributes maxed.</span><div class="row" style="margin-top:8px"><a class="btn" href="#changes">What changed</a><a class="btn" href="#hub">Home</a></div></div></div>` : '';
  const bm = SY.bm ? `<button class="btn sybig" data-sy="copybm">${SY.copied === 'bm' ? svg('ok') + 'Copied' : 'Copy bookmark'}</button>${SY.copied === 'fail' ? `<p class="small">Your browser blocked copying. Select everything in this box and copy it:</p><textarea class="sycode" readonly>${esc(SY.bm)}</textarea>` : ''}<span class="lab">${fmt(Math.round(SY.bm.length / 1024))} KB of code, made for this planner</span>`
    : SY.bmErr ? `<p class="small">Couldn't load the bookmark: ${esc(SY.bmErr)}</p>` : '<p class="small muted">Loading the bookmark...</p>';
  const step = (t, body) => `<li><b>${t}</b>${body ? `<div class="small">${body}</div>` : ''}</li>`;
  return `<section class="dhead win">${slot('SKILL_HUNTING', 'l', '', '', 'Sync')}<div style="display:grid;gap:10px">
      <div class="row"><span class="lab">Profile sync</span>${p ? `<span class="chip st-done">${svg('ok')}Synced ${esc(ago(p.syncedAt))}</span>` : '<span class="chip st-todo">Not synced</span>'}</div>
      <h1 style="font-size:clamp(22px,5vw,30px)">Sync your profile</h1>
      <p class="sum">${p ? `Last sync ${esc(twTime(p.syncedAt))} Taiwan, ${lastVia}.` : 'No sync saved yet.'} Run the bookmark on api.hypixel.net, then paste what it copies here.</p></div></section>
    <div class="dgrid"><div style="display:grid;gap:16px;align-content:start">
      <section class="win sec"><h2>Paste</h2>
        <textarea id="sytext" class="sytext" placeholder="Paste the sync data here (it starts with SBSYNC1.)" spellcheck="false" autocomplete="off">${esc(SY.text)}</textarea>
        ${SY.err ? `<p class="small" style="color:var(--bad)">${esc(SY.err)}</p>` : ''}${preview}${saveBtn}${done}</section>
      <section class="win sec"><h2>Other ways</h2><p class="small">Ask Claude in this project: "sync my app". A daily sync also runs at 16:10 Taiwan when your computer is on with the Claude app open.</p></section></div>
      <div style="display:grid;gap:16px;align-content:start">
      <section class="win sec"><h2>Set up the bookmark once</h2>
        <div class="row" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px">${bm}</div>
        <ol class="syol">${step('Copy the bookmark', 'The button above copies it.')}
          ${step('Make a bookmark and paste it as the address', '<b>Chrome or Edge on a computer:</b> right-click the bookmarks bar, Add page, name it "Sync planner", paste into URL, Save. <b>iPhone Safari:</b> bookmark any page, then Bookmarks, Edit, tap it and replace the address with the paste. <b>Android Chrome:</b> star any page, Edit, replace the URL with the paste.')}
          ${step('Open api.hypixel.net and tap the bookmark', '<a class="lnk" href="https://api.hypixel.net/" target="_blank" rel="noopener">api.hypixel.net</a>. On Android, type "Sync planner" in the address bar and tap the bookmark. The first time, it asks for your Hypixel API key from developer.hypixel.net.')}
          ${step('Come back and paste', 'It copies the sync data for you. Paste it in the box here and tap Save sync.')}</ol></section>
      <section class="win sec"><h2>Your key</h2><p class="small">The bookmark keeps the key in that browser, only for api.hypixel.net, and sends it only to Hypixel. It never goes into the sync data, this app or the chat. Development keys expire after a few days; when that happens, the bookmark asks for a new one. To remove it, clear api.hypixel.net's site data in that browser.</p></section></div></div>`;
}
function syClick(e) {
  const b = e.target.closest('[data-sy]'); if (!b) return false;
  const a = b.dataset.sy;
  if (a === 'save') sySave();
  else if (a === 'force') { SY.force = true; render(); }
  else if (a === 'copybm' && SY.bm) {
    const ok = () => { SY.copied = 'bm'; render(); setTimeout(() => { if (SY.copied === 'bm') { SY.copied = null; render(); } }, 2500); };
    try { navigator.clipboard.writeText(SY.bm).then(ok, () => { SY.copied = 'fail'; render(); }); } catch (err) { SY.copied = 'fail'; render(); }
  }
  return true;
}
let syT = null;
function syInput(e) {
  if (!e.target || e.target.id !== 'sytext') return;
  SY.text = e.target.value; SY.done = null; SY.force = false; clearTimeout(syT);
  syT = setTimeout(async () => {
    try { SY.data = await syDecode(SY.text); SY.err = null; } catch (err) { SY.data = null; SY.err = String(err.message || err); }
    if (!SY.text.trim()) { SY.err = null; SY.data = null; }
    render();
    const ta = document.getElementById('sytext'); if (ta) { ta.blur(); }
  }, 150);
}
document.addEventListener('input', syInput);
/* SYNC END */
