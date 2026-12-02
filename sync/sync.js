/* "sync my app": run with the javascript tool in the built-in browser on a tab at https://api.hypixel.net/
   The key stays in localStorage; it is only sent to api.hypixel.net and never returned.
   Result lands in window.__sync (full) and the call returns a size summary. Fill BZ_IDS before running. */
(async () => {
  const UUID = '26f390a8c6044a91abb37cb7e9ed94e1';
  const BZ_IDS = __BZ_IDS__;
  const key = localStorage.getItem('hypixelKey');
  if (!key) return {error: 'no key stored'};
  const get = async (u, k) => { const r = await fetch(u, k ? {headers: {'API-Key': key}} : {}); if (!r.ok) throw new Error(u + ' ' + r.status + ' ' + (await r.text()).slice(0, 120)); return r.json(); };
  let prof;
  try { prof = await get('/v2/skyblock/profiles?uuid=' + UUID, true); }
  catch (e) { return {error: String(e.message).replace(key, '***')}; }
  const [bz, el, sk] = await Promise.all([get('/v2/skyblock/bazaar'), get('/v2/resources/skyblock/election'), get('/v2/resources/skyblock/skills')]);
  const p = prof.profiles.find(x => x.cute_name === 'Blueberry'), m = p.members[UUID];

  /* --- NBT reader (big-endian, gzip) --- */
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
  const containers = [];
  const inv = m.inventory;
  for (const k of ['inv_contents', 'ender_chest_contents', 'personal_vault_contents', 'wardrobe_contents', 'inv_armor', 'equipment_contents']) if (inv[k] && inv[k].data) containers.push([k, inv[k].data]);
  for (const [i, b] of Object.entries(inv.backpack_contents || {})) if (b && b.data) containers.push(['backpack_' + i, b.data]);
  for (const [k, b] of Object.entries(inv.bag_contents || {})) if (k !== 'sacks_bag' && b && b.data) containers.push(['bag_' + k, b.data]);
  const rinv = (m.rift && m.rift.inventory) || {};
  for (const k of ['inv_contents', 'ender_chest_contents']) if (rinv[k] && rinv[k].data) containers.push(['rift_' + k, rinv[k].data]);
  const seen = [], gear = [], accs = [];
  const TL = {COMMON: 'C', UNCOMMON: 'U', RARE: 'R', EPIC: 'E', LEGENDARY: 'L', MYTHIC: 'M', DIVINE: 'D', SPECIAL: 'S', VERY_SPECIAL: 'V'};
  for (const [k, d] of containers) {
    const root = await nbt(d);
    let n = 0;
    for (const it of (root.i || [])) {
      const ea = it && it.tag && it.tag.ExtraAttributes; if (!ea || !ea.id) continue;
      let id = ea.id;
      if (id === 'ENCHANTED_BOOK' && ea.enchantments) { const [e, l] = Object.entries(ea.enchantments)[0] || []; if (e) id = 'ENCHANTMENT_' + e.toUpperCase() + '_' + l; }
      if (id === 'PET') continue;
      add(id, it.Count || 1); n++;
      if (k === 'bag_talisman_bag') { const lore = (it.tag.display || {}).Lore || [], last = (lore[lore.length - 1] || '').replace(/\u00a7./g, '');
        const tr = (last.match(/^(?:a )?(COMMON|UNCOMMON|RARE|EPIC|LEGENDARY|MYTHIC|DIVINE|SPECIAL|VERY SPECIAL)/) || [])[1]; accs.push([id, tr ? TL[tr.replace(' ', '_')] : '?', ea.rarity_upgrades ? 1 : 0]); continue; }
      if (k !== 'bag_talisman_bag' && (ea.modifier || ea.upgrade_level || ea.dungeon_item_level || ea.rarity_upgrades || ea.hot_potato_count)) {
        const en = ea.enchantments || {}, ult = Object.entries(en).find(([e]) => e.startsWith('ultimate_'));
        gear.push({id, at: k.replace('_contents', ''), s: ea.upgrade_level || ea.dungeon_item_level || undefined, r: ea.modifier || undefined, rc: ea.rarity_upgrades || undefined,
          hp: ea.hot_potato_count || undefined, u: ult ? ult[0].slice(9) + ' ' + ult[1] : undefined, e: Object.keys(en).length || undefined,
          g: ea.gems ? Object.keys(ea.gems).filter(x => !x.endsWith('_gem') && x !== 'unlocked_slots').length : undefined, aw: ea.art_of_war_count || undefined});
      }
    }
    seen.push(k + ':' + n);
  }

  /* --- skills --- */
  const lvl = (name, xp, extraCap) => {
    const t = sk.skills[name]; if (!t) return null;
    const max = t.maxLevel, lv = t.levels.filter(x => x.level <= max);  /* extra_level_cap does not raise the API max (Foraging max is 57) */
    let L = 0; for (const x of lv) if (xp >= x.totalExpRequired) L = x.level;
    const cur = lv.find(x => x.level === L), nxt = lv.find(x => x.level === L + 1), top = lv[lv.length - 1];
    const o = {xp: Math.round(xp), level: L, maxLevel: max, xpMax: top.totalExpRequired, toNext: nxt ? Math.round(nxt.totalExpRequired - xp) : 0};
    if (extraCap) o.extraCap = extraCap;
    return o;
  };
  const ex = m.player_data.experience, skills = {};
  for (const [k, v] of Object.entries(ex)) {
    if (!k.startsWith('SKILL_') || k.endsWith('_extra_level_cap')) continue;
    const name = k.slice(6); const r = lvl(name, v, ex[k + '_extra_level_cap']);
    if (r) skills[name.toLowerCase()] = r;
  }
  /* --- trees --- */
  const st = m.skill_tree, slotKey = (b, n) => n > 1 ? b + '_' + n : b;
  const clean = o => Object.fromEntries(Object.entries(o || {}).filter(([k]) => !k.startsWith('toggle_')));
  const HOTM_T = [0, 3000, 12000, 37000, 97000, 197000, 347000, 557000, 847000, 1247000];
  const hx = st.experience.mining; let ht = 1; HOTM_T.forEach((t, i) => { if (hx >= t) ht = i + 1; });
  const mSel = slotKey('mining', st.selected_skill_tree_slot.mining), fSel = slotKey('foraging', st.selected_skill_tree_slot.foraging);
  const trees = {}; for (const k of Object.keys(st.nodes)) if (k.startsWith('mining')) trees[k] = {name: (st[k] && st[k].custom_name) || k, nodes: clean(st.nodes[k]), ability: (st.selected_ability || {})[k] || null};
  const ftrees = {}; for (const k of Object.keys(st.nodes)) if (k.startsWith('foraging') && Object.keys(st.nodes[k]).length) ftrees[k] = {nodes: clean(st.nodes[k])};
  const mc = m.mining_core;
  /* --- shards --- */
  const owned = {}; for (const s of ((m.shards || {}).owned || [])) owned[s.type] = (owned[s.type] || 0) + s.amount_owned;
  const traps = ((m.shards || {}).traps || {}).active_traps || [];
  /* --- prices --- */
  const prices = {};
  for (const id of BZ_IDS) { const q = bz.products[id]; if (!q) continue; const b = q.buy_summary && q.buy_summary[0], s = q.sell_summary && q.sell_summary[0];
    prices[id] = [Math.round((b ? b.pricePerUnit : q.quick_status.buyPrice) * 10) / 10, Math.round((s ? s.pricePerUnit : q.quick_status.sellPrice) * 10) / 10]; }
  const now = new Date().toISOString();
  const out = {
    profile: {
      syncedAt: now, profileId: p.profile_id, cuteName: p.cute_name, sbLevel: Math.round(m.leveling.experience) / 100,
      skills,
      hotm: {xp: Math.round(hx), tier: ht, cotm: (st.nodes[mSel] || {}).core_of_the_mountain || null, selected: mSel, quickForge: (st.nodes[mSel] || {}).quick_forge || 0, tokens: st.tokens_spent, trees},
      hotf: {xp: Math.round(st.experience.foraging * 10) / 10, selected: fSel, trees: ftrees, whispers: (m.foraging_core || {}).whispers || null},
      powder: {mithril: mc.powder_mithril, gemstone: mc.powder_gemstone, glacite: mc.powder_glacite, spent: {mithril: mc.powder_spent_mithril, mithril_2: mc.powder_spent_mithril_2, gemstone: mc.powder_spent_gemstone, gemstone_2: mc.powder_spent_gemstone_2, glacite: mc.powder_spent_glacite, glacite_2: mc.powder_spent_glacite_2}},
      crystals: Object.fromEntries(Object.entries(mc.crystals || {}).map(([k, v]) => [k, v.state])),
      forge: Object.values(((m.forge || {}).forge_processes || {}).forge_1 || {}).map(f => ({slot: f.slot, id: f.id, type: f.type, start: f.startTime})),
      coins: {purse: Math.round(m.currencies.coin_purse), bank: Math.round((p.banking || {}).balance || 0), total: Math.round(m.currencies.coin_purse + ((p.banking || {}).balance || 0))},
      essence: Object.fromEntries(Object.entries(m.currencies.essence || {}).map(([k, v]) => [k, v.current])),
      collections: m.collection || {},
      glacite: m.glacite_player_data || {},
      shards: {owned, fused: (m.shards || {}).fused, stacks: (m.attributes || {}).stacks || {}, traps: traps.map(t => ({shard: t.shard, mode: t.mode, ready: t.capture_time, captured: t.captured}))},
      safari: m.safari ? {milestones: m.safari.milestone_claimed_tiers, captures: m.safari.biome_captures, tickets: m.safari.tickets} : null,
      pet: ((m.pets_data || {}).pets || []).filter(x => x.active).map(x => ({type: x.type, tier: x.tier, exp: Math.round(x.exp)}))[0] || null,
      items, containers: seen
    },
    prices: {at: now, src: 'Hypixel bazaar API, insta-buy / insta-sell (top of buy_summary / sell_summary)', items: prices},
    events: {at: now, mayor: el.mayor ? {name: el.mayor.name, perks: (el.mayor.perks || []).map(x => x.name), minister: el.mayor.minister ? {name: el.mayor.minister.name, perk: el.mayor.minister.perk && el.mayor.minister.perk.name} : null} : null,
      election: el.current ? {year: el.current.year, candidates: (el.current.candidates || []).map(c => ({name: c.name, votes: c.votes}))} : null}
  };
  /* keep the doc small: plan-relevant items only */
  const KEEP = /_GEM$|^ENCHANTED_|LOG|HONEY|VEILSHROOM|COUPON|PRIZE|SHINIEST|CRYSTAL|DRILL|PLATE|REFINED|GLACITE|UMBER|TUNGSTEN|MITHRIL|TITANIUM|TREASURITE|PLASMA|CORLEONITE|SLUDGE|GOBLIN_EGG|OMELETTE|FIESTA|FILET|SIL_EX|CONCENTRATED|METAL_HEART|FROSTY_CRUX|POWDER_OF|TALISMAN|POWER_|RECOMBOBULATOR|APPARATUS|ELECTRON|FTX|ROBOTRON|SUPERLITE|CONTROL_SWITCH|SYNTHETIC_HEART|DIVAN|JADE_BELT|SAPPHIRE_CLOAK|OIL_BARREL|ENCHANTMENT_|FIGSTONE|MANGCORE|HELIXIS|VINESAP|STRETCHING|WET_WATER|LUSHLILAC|SHARD|SAFARI|DAVIDS|COMPACTOR|HARD_STONE|STONE$|VOLTA|GEMSTONE|POLARVOID|BEJEWELED|DETECTOR|LANTERN|RELIC|ARTIFACT|RING$|FOSSIL|STARFALL|_KEY$|HUSK|TESSERACT|COBBLESTONE|INK_SACK:4|LAPIS|HYACINTH|WINDING_IVY|MORNING_DEW|SALIVA|MARSHROOM|VIAL_OF|NECKLACE|BRACELET|FEATHER|^EGG$/;
  out.profile.items = Object.fromEntries(Object.entries(items).filter(([k]) => KEEP.test(k) || BZ_IDS.includes(k)));
  /* --- combat: dungeons, slayers, Kuudra and Crimson Isle, pets, gear (written to combat/current) --- */
  const dn = m.dungeons || {}, dty = dn.dungeon_types || {};
  const fl = t => t ? {xp: t.experience != null ? Math.round(t.experience) : null, tiers: t.tier_completions || {}, highest: t.highest_tier_completed, best: t.best_score || {}, sPlus: t.fastest_time_s_plus || {}, s: t.fastest_time_s || {}} : null;
  const slay = {}; for (const [b, v] of Object.entries((m.slayer || {}).slayer_bosses || {})) {
    slay[b] = {xp: v.xp || 0, level: Object.keys(v.claimed_levels || {}).map(k => parseInt(k.split('_')[1])).filter(x => x).sort((x, y) => y - x)[0] || 0,
      kills: Object.fromEntries(Object.entries(v).filter(([k]) => k.startsWith('boss_kills_tier_')).map(([k, n]) => ['t' + (parseInt(k.slice(16)) + 1), n]))}; }
  const ni = m.nether_island_player_data || {}, ab = m.accessory_bag_storage || {}, ps = m.player_stats || {};
  out.combat = {at: now,
    dungeons: {cata: fl(dty.catacombs), master: fl(dty.master_catacombs), classes: Object.fromEntries(Object.entries(dn.player_classes || {}).map(([k, v]) => [k, Math.round(v.experience || 0)])), selected: dn.selected_dungeon_class, secrets: dn.secrets},
    slayer: slay,
    kuudra: ni.kuudra_completed_tiers || {}, faction: ni.selected_faction || null, reputation: {mages: ni.mages_reputation || 0, barbarians: ni.barbarians_reputation || 0}, dojo: ni.dojo || {},
    bestiary: {milestone: ((m.bestiary || {}).milestone || {}).last_claimed_milestone || 0},
    magicalPower: ab.highest_magical_power || null, power: ab.selected_power || null, bagUpgrades: ab.bag_upgrades_purchased || 0,
    mythos: ps.mythos ? {kills: ps.mythos.kills, burrows: (ps.mythos.burrows_dug_next || {}).total, chains: (ps.mythos.burrows_chains_complete || {}).total} : null,
    dragons: ((ps.end_island || {}).dragon_fight || {}).amount_summoned || null, soulflow: (m.item_data || {}).soulflow || 0,
    pets: ((m.pets_data || {}).pets || []).map(x => ({t: x.type, r: x.tier, xp: Math.round(x.exp), i: x.heldItem || undefined, a: x.active || undefined})),
    gear};
  /* compact rows for the doc (column names alongside), the wardrobe and equipment sets, the accessory bag, the Rift */
  const C = out.combat;
  C.petCols = ['type', 'tier', 'xp', 'item', 'active']; C.pets = C.pets.map(x => [x.t, (TL[x.r] || x.r || '?'), x.xp, x.i || '', x.a ? 1 : 0]);
  C.gearCols = ['id', 'where', 'stars', 'reforge', 'recomb', 'potato books', 'ultimate', 'gems']; C.gear = gear.map(x => [x.id, x.at, x.s || 0, x.r || '', x.rc ? 1 : 0, x.hp || 0, x.u || '', x.g || 0]);
  const brief = async d => { if (!d || !d.data) return null; const r = await nbt(d.data), it = (r.i || [])[0], ea = it && it.tag && it.tag.ExtraAttributes; if (!ea || !ea.id) return null;
    const en = ea.enchantments || {}, ult = Object.entries(en).find(([e]) => e.startsWith('ultimate_'));
    return [ea.id, ea.upgrade_level || ea.dungeon_item_level || 0, ea.modifier || '', ea.rarity_upgrades ? 1 : 0, ult ? ult[0].slice(9) + ' ' + ult[1] : '', ea.gems ? Object.keys(ea.gems).filter(x => !x.endsWith('_gem') && x !== 'unlocked_slots').length : 0]; };
  const LO = m.loadout || {}, lo = {armor: {}, equipment: {}};
  for (const kind of ['armor', 'equipment']) {
    for (const [k, set] of Object.entries(LO[kind] || {})) {
      if (!/^\d+$/.test(k) || !set || typeof set !== 'object') continue;
      const keys = kind === 'armor' ? ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'] : Object.keys(set).filter(x => set[x] && set[x].data);
      const ps = []; for (const s of keys) ps.push(await brief(set[s]));
      if (ps.some(x => x)) lo[kind][k] = ps;
    }
    lo[kind === 'armor' ? 'equippedArmor' : 'equippedEq'] = (LO[kind] || {}).equipped_set ?? null;
  }
  C.loadoutCols = ['id', 'stars', 'reforge', 'recomb', 'ultimate', 'gems']; C.loadout = lo;
  C.accCols = ['id', 'tier', 'recomb']; C.acc = accs; C.accAt = now;
  const rf = m.rift || {};
  C.rift = {timecharms: ((rf.gallery || {}).secured_trophies || []).length, enigmaSouls: ((rf.enigma || {}).found_souls || []).length, deadCats: ((rf.dead_cats || {}).found_cats || []).length,
    witherEyes: ((rf.wither_cage || {}).killed_eyes || []).length, motes: (m.currencies || {}).motes_purse || 0};
  window.__sync = out;
  return {ok: true, containers: seen, items: Object.keys(items).length, prices: Object.keys(prices).length,
    bytes: {profile: JSON.stringify(out.profile).length, items: JSON.stringify(items).length, collections: JSON.stringify(out.profile.collections).length, stacks: JSON.stringify(out.profile.shards.stacks).length, prices: JSON.stringify(out.prices).length},
    combat: JSON.stringify(out.combat).length, gear: gear.length, forge: out.profile.forge, skills: Object.fromEntries(Object.entries(skills).map(([k, v]) => [k, v.level + '/' + v.maxLevel])), events: out.events};
})()
