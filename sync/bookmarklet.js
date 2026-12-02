/* SkyBlock planner sync bookmark. Tap it on a tab at https://api.hypixel.net/ in your own browser.
   It reads your Hypixel API key from this browser's storage for api.hypixel.net (asks once), sends it only to
   api.hypixel.net, and builds one line of sync data (no key in it) to paste into the app's Sync page.
   Built by build/build_sync.py into the app's "Copy bookmark" button. Same pull as build/sync.js. */
(async () => {
  const UUID = '26f390a8c6044a91abb37cb7e9ed94e1', PROFILE = 'Blueberry', KK = 'hypixelKey';
  if (location.hostname !== 'api.hypixel.net') {
    if (confirm('The sync bookmark runs on api.hypixel.net. Open it now? Then tap the bookmark again.')) location.href = 'https://api.hypixel.net/';
    return;
  }
  const old = document.getElementById('sbsync'); if (old) old.remove();
  const box = document.createElement('div'); box.id = 'sbsync';
  box.style.cssText = 'position:fixed;inset:12px;z-index:99999;display:flex;align-items:center;justify-content:center;background:#0c0a14ee;font:16px/1.45 system-ui,sans-serif;color:#f2eefb';
  const card = document.createElement('div');
  card.style.cssText = 'max-width:440px;width:100%;padding:18px;background:#1a1729;border:3px solid #3d355c;display:grid;gap:12px';
  box.appendChild(card); document.body.appendChild(box);
  const btn = (t, f, main) => { const b = document.createElement('button'); b.textContent = t; b.onclick = f;
    b.style.cssText = 'min-height:44px;padding:0 14px;font:600 16px system-ui,sans-serif;border:2px solid ' + (main ? '#ff9a3c;background:#ff9a3c;color:#140c00' : '#7f789b;background:transparent;color:#f2eefb'); return b; };
  const show = (html, ...buttons) => { card.innerHTML = '<b style="font-size:18px">SkyBlock planner sync</b><div>' + html + '</div>'; const r = document.createElement('div'); r.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px'; buttons.forEach(b => r.appendChild(b)); card.appendChild(r); };
  const close = btn('Close', () => box.remove());
  const askKey = (why) => {
    const k = (prompt((why ? why + '\n\n' : '') + 'Paste your Hypixel API key. It stays in this browser, only for api.hypixel.net, and is never copied into the sync data.') || '').trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(k)) return null;
    localStorage.setItem(KK, k); return k;
  };
  let key = localStorage.getItem(KK) || askKey();
  if (!key) { show('No key saved, so nothing was synced. Get one at developer.hypixel.net, then tap the bookmark again.', close); return; }
  show('Reading your profile...');
  const get = async (u, k) => { const r = await fetch(u, k ? {headers: {'API-Key': key}} : {}); if (!r.ok) { const e = new Error(u.split('?')[0] + ' answered ' + r.status); e.status = r.status; throw e; } return r.json(); };
  let prof;
  try { prof = await get('/v2/skyblock/profiles?uuid=' + UUID, true); }
  catch (e) {
    if (e.status === 403) {
      localStorage.removeItem(KK); key = askKey('Hypixel says the saved key is invalid or expired (development keys expire).');
      if (!key) { show('The key was rejected and no new one was saved. Nothing was synced.', close); return; }
      try { prof = await get('/v2/skyblock/profiles?uuid=' + UUID, true); } catch (e2) { show('Hypixel still refused: ' + String(e2.message) + '. Nothing was synced.', close); return; }
    } else if (e.status === 429) { show('Hypixel says too many requests. Wait a minute and tap the bookmark again.', close); return; }
    else { show('Couldn\'t reach Hypixel: ' + String(e.message) + '. Nothing was synced.', close); return; }
  }
  try {
    const [bz, el, sk] = await Promise.all([get('/v2/skyblock/bazaar'), get('/v2/resources/skyblock/election'), get('/v2/resources/skyblock/skills')]);
    const p = (prof.profiles || []).find(x => x.cute_name === PROFILE), m = p && p.members[UUID];
    if (!m) { show('Couldn\'t find the ' + PROFILE + ' profile. Nothing was synced.', close); return; }
    async function nbt(b64) {
      const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
      const buf = await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      const dv = new DataView(buf); let o = 0;
      const str = () => { const n = dv.getUint16(o); o += 2; const s = new TextDecoder().decode(new Uint8Array(buf, o, n)); o += n; return s; };
      const pay = t => {
        switch (t) {
          case 1: return dv.getInt8(o++);
          case 2: { const v = dv.getInt16(o); o += 2; return v; }
          case 3: { const v = dv.getInt32(o); o += 4; return v; }
          case 4: { const v = Number(dv.getBigInt64(o)); o += 8; return v; }
          case 5: { const v = dv.getFloat32(o); o += 4; return v; }
          case 6: { const v = dv.getFloat64(o); o += 8; return v; }
          case 7: { const n = dv.getInt32(o); o += 4 + n; return null; }
          case 8: return str();
          case 9: { const et = dv.getInt8(o++), n = dv.getInt32(o); o += 4; const a = []; for (let i = 0; i < n; i++) a.push(pay(et)); return a; }
          case 10: { const c = {}; for (;;) { const tt = dv.getInt8(o++); if (tt === 0) break; const nm = str(); c[nm] = pay(tt); } return c; }
          case 11: { const n = dv.getInt32(o); o += 4 + 4 * n; return null; }
          case 12: { const n = dv.getInt32(o); o += 4 + 8 * n; return null; }
          default: throw new Error('nbt tag ' + t);
        }
      };
      const t = dv.getInt8(o++); str(); return pay(t);
    }
    const items = {}, add = (id, n) => { if (id && n) items[id] = (items[id] || 0) + n; };
    for (const [id, n] of Object.entries(m.inventory.sacks_counts || {})) add(id, n);
    const containers = [], inv = m.inventory;
    for (const k of ['inv_contents', 'ender_chest_contents', 'personal_vault_contents', 'wardrobe_contents', 'inv_armor', 'equipment_contents']) if (inv[k] && inv[k].data) containers.push([k, inv[k].data]);
    for (const [i, b] of Object.entries(inv.backpack_contents || {})) if (b && b.data) containers.push(['backpack_' + i, b.data]);
    for (const [k, b] of Object.entries(inv.bag_contents || {})) if (k !== 'sacks_bag' && b && b.data) containers.push(['bag_' + k, b.data]);
    const rinv = (m.rift && m.rift.inventory) || {};
    for (const k of ['inv_contents', 'ender_chest_contents']) if (rinv[k] && rinv[k].data) containers.push(['rift_' + k, rinv[k].data]);
    const seen = [];
    for (const [k, d] of containers) {
      const root = await nbt(d); let n = 0;
      for (const it of (root.i || [])) {
        const ea = it && it.tag && it.tag.ExtraAttributes; if (!ea || !ea.id) continue;
        let id = ea.id;
        if (id === 'ENCHANTED_BOOK' && ea.enchantments) { const [e, l] = Object.entries(ea.enchantments)[0] || []; if (e) id = 'ENCHANTMENT_' + e.toUpperCase() + '_' + l; }
        if (id === 'PET') continue;
        add(id, it.Count || 1); n++;
      }
      seen.push(k + ':' + n);
    }
    const lvl = (name, xp, extraCap) => {
      const t = sk.skills[name]; if (!t) return null;
      const max = t.maxLevel, lv = t.levels.filter(x => x.level <= max);
      let L = 0; for (const x of lv) if (xp >= x.totalExpRequired) L = x.level;
      const nxt = lv.find(x => x.level === L + 1), top = lv[lv.length - 1];
      const o = {xp: Math.round(xp), level: L, maxLevel: max, xpMax: top.totalExpRequired, toNext: nxt ? Math.round(nxt.totalExpRequired - xp) : 0};
      if (extraCap) o.extraCap = extraCap;
      return o;
    };
    const ex = m.player_data.experience, skills = {};
    for (const [k, v] of Object.entries(ex)) { if (!k.startsWith('SKILL_') || k.endsWith('_extra_level_cap')) continue; const r = lvl(k.slice(6), v, ex[k + '_extra_level_cap']); if (r) skills[k.slice(6).toLowerCase()] = r; }
    const st = m.skill_tree, slotKey = (b, n) => n > 1 ? b + '_' + n : b;
    const clean = o => Object.fromEntries(Object.entries(o || {}).filter(([k]) => !k.startsWith('toggle_')));
    const HOTM_T = [0, 3000, 12000, 37000, 97000, 197000, 347000, 557000, 847000, 1247000];
    const hx = st.experience.mining; let ht = 1; HOTM_T.forEach((t, i) => { if (hx >= t) ht = i + 1; });
    const mSel = slotKey('mining', st.selected_skill_tree_slot.mining), fSel = slotKey('foraging', st.selected_skill_tree_slot.foraging);
    const trees = {}; for (const k of Object.keys(st.nodes)) if (k.startsWith('mining')) trees[k] = {name: (st[k] && st[k].custom_name) || k, nodes: clean(st.nodes[k]), ability: (st.selected_ability || {})[k] || null};
    const ftrees = {}; for (const k of Object.keys(st.nodes)) if (k.startsWith('foraging') && Object.keys(st.nodes[k]).length) ftrees[k] = {nodes: clean(st.nodes[k])};
    const mc = m.mining_core;
    const owned = {}; for (const s of ((m.shards || {}).owned || [])) owned[s.type] = (owned[s.type] || 0) + s.amount_owned;
    const traps = ((m.shards || {}).traps || {}).active_traps || [];
    const bazaar = {};
    for (const [id, q] of Object.entries(bz.products || {})) { const b = q.buy_summary && q.buy_summary[0], s = q.sell_summary && q.sell_summary[0];
      bazaar[id] = [Math.round((b ? b.pricePerUnit : q.quick_status.buyPrice) * 10) / 10, Math.round((s ? s.pricePerUnit : q.quick_status.sellPrice) * 10) / 10]; }
    const now = new Date().toISOString(), bank = (p.banking || {}).balance || 0;
    const out = {v: 1, via: 'bookmark', profile: {
        syncedAt: now, profileId: p.profile_id, cuteName: p.cute_name, sbLevel: Math.round(m.leveling.experience) / 100, skills,
        hotm: {xp: Math.round(hx), tier: ht, cotm: (st.nodes[mSel] || {}).core_of_the_mountain || null, selected: mSel, quickForge: (st.nodes[mSel] || {}).quick_forge || 0, tokens: st.tokens_spent, trees},
        hotf: {xp: Math.round(st.experience.foraging * 10) / 10, selected: fSel, trees: ftrees, whispers: (m.foraging_core || {}).whispers || null},
        powder: {mithril: mc.powder_mithril, gemstone: mc.powder_gemstone, glacite: mc.powder_glacite, spent: {mithril: mc.powder_spent_mithril, mithril_2: mc.powder_spent_mithril_2, gemstone: mc.powder_spent_gemstone, gemstone_2: mc.powder_spent_gemstone_2, glacite: mc.powder_spent_glacite, glacite_2: mc.powder_spent_glacite_2}},
        crystals: Object.fromEntries(Object.entries(mc.crystals || {}).map(([k, v]) => [k, v.state])),
        forge: Object.values(((m.forge || {}).forge_processes || {}).forge_1 || {}).map(f => ({slot: f.slot, id: f.id, type: f.type, start: f.startTime})),
        coins: {purse: Math.round(m.currencies.coin_purse), bank: Math.round(bank), total: Math.round(m.currencies.coin_purse + bank)},
        essence: Object.fromEntries(Object.entries(m.currencies.essence || {}).map(([k, v]) => [k, v.current])),
        collections: m.collection || {}, glacite: m.glacite_player_data || {},
        shards: {owned, fused: (m.shards || {}).fused, stacks: (m.attributes || {}).stacks || {}, traps: traps.map(t => ({shard: t.shard, mode: t.mode, ready: t.capture_time, captured: t.captured}))},
        safari: m.safari ? {milestones: m.safari.milestone_claimed_tiers, captures: m.safari.biome_captures, tickets: m.safari.tickets} : null,
        pet: ((m.pets_data || {}).pets || []).filter(x => x.active).map(x => ({type: x.type, tier: x.tier, exp: Math.round(x.exp)}))[0] || null,
        items, containers: seen},
      bazaar, events: {at: now, mayor: el.mayor ? {name: el.mayor.name, perks: (el.mayor.perks || []).map(x => x.name), minister: el.mayor.minister ? {name: el.mayor.minister.name, perk: el.mayor.minister.perk && el.mayor.minister.perk.name} : null} : null,
        election: el.current ? {year: el.current.year, candidates: (el.current.candidates || []).map(c => ({name: c.name, votes: c.votes}))} : null}};
    const json = JSON.stringify(out);
    if (json.includes(key)) throw new Error('the key turned up in the data, so it was not copied');
    const gz = new Uint8Array(await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
    let bin = ''; for (let i = 0; i < gz.length; i += 0x8000) bin += String.fromCharCode.apply(null, gz.subarray(i, i + 0x8000));
    const text = 'SBSYNC1.' + btoa(bin);
    const done = (ok) => show((ok ? '<b style="color:#5ee68f">Copied.</b> ' : '') + 'Open the planner, tap the sync chip, then <b>Paste</b> on the Sync page.<br><span style="color:#b3abcb;font-size:14px">' + Math.round(text.length / 1024) + ' KB, read ' + new Date(now).toLocaleTimeString() + '. No key inside.</span>', btn(ok ? 'Copy again' : 'Copy', copy, !ok), close);
    const copy = async () => { try { await navigator.clipboard.writeText(text); done(true); } catch (e) {
      const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'width:100%;height:90px;font:12px monospace'; card.appendChild(ta); ta.focus(); ta.select();
      try { if (document.execCommand('copy')) { done(true); return; } } catch (e2) {}
      show('Your browser blocked copying. Select all in the box below and copy it yourself.', close); card.appendChild(ta); ta.select(); } };
    try { await navigator.clipboard.writeText(text); done(true); } catch (e) { done(false); }
  } catch (e) { show('Sync failed: ' + String(e.message || e).split(key).join('***') + '. Nothing was copied.', close); }
})();
