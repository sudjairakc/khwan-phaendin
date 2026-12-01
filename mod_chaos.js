/* ขวัญแผ่นดิน — mod_chaos.js: a different world every game (world module, see MODULE_API.md)
 * Three layers, all deterministic per seed (rng() only) and stored in S.chaos (plain JSON, created on the first tick):
 * 1. World temperament: every AI polity gets its own aggression / army multiplier (from a hash of seed + id, so a
 *    polity keeps it however late it appears); a few "history twists" are rolled from CHS_TW and wrap the matching
 *    TIMELINE entries (delay = re-queue by clearing S.fired, advance = run early from our tick, skip = log instead).
 *    Twists stay hidden until they happen; then they go into S.chaos.hap (shown in the chronicle tab).
 * 2. Strange events: 60 templates (CHS_T) across all eras drawn from a shuffled deck, slots filled from the real game
 *    (region, neighbour, faction, ruler, family, resource, faith); some chains remember the earlier choice.
 * 3. World dynamics among AI states: a conqueror rises, an empire splits in civil war, a province rebels into a new
 *    state, two small states unite. Never the player's land or the player's vassals; bounded in number.
 */
"use strict";

/* ---------- small helpers ---------- */
const CHS_SLOT_RE = /\{([A-Z][A-Z0-9]*)\}/g;
function chsU(key) { // stable pseudo-random in [0,1) from seed + key (does not touch the rng stream)
  let h = (2166136261 ^ (S.seed >>> 0)) >>> 0;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
function chsInc() {
  const E = S.player.eco;
  const g = E && E.last && Number.isFinite(E.last.gross) ? E.last.gross : 0;
  if (g > 0) return Math.max(0.5, g);
  return Math.max(0.5, Math.sqrt(derived().pop / 1000) * 0.08);
}
function chsCost(k, fl) { return Math.round(Math.max(fl, chsInc() * k)); }
function chsKnow(years) { try { return Math.max(5, Math.round(knowledgePerYear(derived()) * years)); } catch (e) { return 5; } }
function chsEra() { const y = S.year; return y < -500 ? 0 : y < 600 ? 1 : y < 1500 ? 2 : y < 1800 ? 3 : y < 1945 ? 4 : y < 2030 ? 5 : 6; }
function chsPick(a) { return a.length ? a[Math.floor(rng() * a.length)] : null; }
function chsShuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function chsMyReg(f) { const rs = playerRegions().filter((r) => !f || f(r)); const r = chsPick(rs); return r ? r.id : null; }
function chsMine(rid) { return !!(rid && S.regions[rid] && S.regions[rid].owner === "P"); }
function chsLive(id) { const p = id && S.polities[id]; return !!(p && p.alive && id !== "P" && polityRegions(id).length > 0); }
function chsNbs(f) {
  const out = new Set();
  playerRegions().forEach((r) => MAP.adj[r.id].forEach((o) => { const ow = S.regions[o].owner; if (ow !== "P" && S.polities[ow] && S.polities[ow].alive) out.add(ow); }));
  return [...out].filter((id) => !f || f(S.polities[id], id));
}
function chsNb(f) { return chsPick(chsNbs(f).sort()); }
function chsBig(p) { return p && p.type !== "tribe" && p.type !== "chiefdom"; }
function chsFac() { const F = S.player.factions; return chsPick(Object.keys(F).filter((k) => F[k].p > 8)) || "farmers"; }
function chsKin() {
  if (typeof dyn !== "function") return null;
  const D = dyn(); const m = chsPick(D.family.filter((x) => x.age >= 14));
  return m ? { kn: m.name, kr: kinName(m), km: m.id } : null;
}
function chsRes() { const s = [...new Set(playerRegions().flatMap((r) => REG[r.id].res))].filter((x) => DATA.RES[x]).sort(); return chsPick(s); }
function chsTechNext() {
  const ids = Object.keys(DATA.TECHS).filter(canResearch); if (!ids.length) return null;
  ids.sort((a, b) => DATA.TECHS[a].real - DATA.TECHS[b].real || (a < b ? -1 : 1));
  const ahead = ids.filter((id) => DATA.TECHS[id].real > S.year + 20);
  return ahead.length ? ahead[0] : ids[0];
}
function chsName() { return typeof twoSyl === "function" ? twoSyl() : pick(DATA.NAME_SYL) + pick(DATA.NAME_SYL); }
function chsBase(name) { return String(name || "").replace(/\s*\([^)]*\)\s*$/, "").replace(/ฝ่าย(ใต้|เหนือ|ตะวันออก|ตะวันตก)$/, ""); }
function chsWar(id) { const P = S.player; if (typeof atWarWith === "function" && P.cwars && atWarWith(id)) return true; return !!(P.gwar && (P.gwar.enemies || []).includes(id)); }
function chsTreaty(id) { const P = S.player; return !!(P.dip && P.dip.t && P.dip.t[id] && Object.keys(P.dip.t[id]).length); }

/* ---------- state ---------- */
function chs() { if (!S.chaos) chsInit(); return S.chaos; }
function chsInit() {
  S.chaos = { v: 1, tw: [], hap: [], pend: {}, deck: [], recent: [], next: S.tick + 4 + Math.floor(rng() * 6), dyn: Math.max(S.year, -800) + 20 + Math.floor(rng() * 30),
    seq: 1, chain: [], boost: {}, temp: {}, polys: [], stats: { ev: 0, chain: 0, dyn: 0, conq: 0, split: 0, rebel: 0, union: 0 } };
  chsRollTwists();
}

/* ====================================================================================================
 * 1a. World temperament (per polity, applied through aggr / milMult; scripted resets are re-scaled)
 * ==================================================================================================== */
function chsTempTick() {
  const C = S.chaos;
  for (const id in S.polities) {
    if (id === "P") continue;
    const p = S.polities[id]; if (!p.alive || p.tag === "west" || p.basePower) continue;
    let rec = C.temp[id];
    if (!rec) {
      const u1 = chsU("a" + id), u2 = chsU("b" + id), u3 = chsU("m" + id), u4 = chsU("s" + id);
      rec = C.temp[id] = { a: Math.round((0.6 + 0.8 * (u1 + u2) / 2) * 1000) / 1000, m: Math.round((0.88 + 0.24 * u3) * 1000) / 1000, s: Math.round((0.5 + u4) * 1000) / 1000, ba: p.aggr || 0.1, bm: p.milMult || 1, ag: null, mg: null };
      // a renamed polity copies its predecessor's scaled values: inherit that base instead of scaling twice
      for (const k in C.temp) { const o = C.temp[k]; if (k !== id && o.ag === p.aggr && o.mg === p.milMult && !chsLive(k)) { rec.ba = o.ba; rec.bm = o.bm; break; } }
    } else {
      if (p.aggr !== rec.ag) rec.ba = p.aggr || 0.1; // a script set a new value: it becomes the base
      if (p.milMult !== rec.mg) rec.bm = p.milMult || 1;
    }
    const bo = C.boost[id], live = bo && bo.until > S.year;
    if (bo && !live) { delete C.boost[id]; if (chsLive(id)) log(`ยุคผู้พิชิตของ${p.name}สิ้นสุดลง ทัพใหญ่แตกเป็นกองเล็กกองน้อย`, "world"); }
    p.aggr = clamp(rec.ba * rec.a * (live ? bo.a : 1), 0.02, 3.2);
    p.milMult = clamp(rec.bm * rec.m * (live ? bo.m : 1), 0.5, 4.5);
    rec.ag = p.aggr; rec.mg = p.milMult;
  }
}
function chsBoost(id, a, m, years) { chs().boost[id] = { a, m, until: S.year + years }; }

/* ====================================================================================================
 * 1b. History twists
 * ==================================================================================================== */
const CHS_MONGOL = ["h_mongol", "h_xixia_fall", "h_jin_fall", "h_tibet_mongol", "h_dali_fall", "h_goryeo_mongol", "h_yuan", "h_jp_mongol", "h_song_fall", "h_mongol_viet", "h_pagan_fall"];
const CHS_WEST = ["h4_gama", "h4_portugal", "h4_moluccas_pt"];
const CHS_TL = {};
TIMELINE.forEach((h) => { CHS_TL[h.id] = h; });
const CHS_NOTE = "โลกนี้ต่างจากประวัติศาสตร์จริง";
const CHS_ISLES = (r) => r.lat < 7.5 && r.lon > 94.5;
const CHS_MAINLAND = (r) => r.lat >= 8 && r.lat <= 27 && r.lon >= 92 && r.lon <= 110;
function chsAIRegs(f) { return Object.values(S.regions).filter((r) => r.owner !== "P" && S.polities[r.owner] && S.polities[r.owner].alive && (!f || f(REG[r.id], r))); }
function chsWorldPop(mult) { chsAIRegs().forEach((r) => { r.pop = Math.max(300, r.pop * mult); }); }

const CHS_TW = {
  mongol_late: { g: "mongol", name: "มองโกลมาช้า", y: 1206, mode: "delay", ids: CHS_MONGOL, roll: () => ({ d: 12 + Math.floor(rng() * 14) }),
    note: (t) => `ชนเผ่าทุ่งหญ้ายังรบกันเอง ผู้รวมชาวมองโกลยังไม่ปรากฏ (${CHS_NOTE}: เจงกีสข่านรวมชนเผ่ามองโกลใน ค.ศ. 1206 ในแผ่นดินนี้จะช้าไปราว ${t.d} ปี)` },
  mongol_early: { g: "mongol", name: "มองโกลมาเร็ว", y: 1206, mode: "adv", ids: CHS_MONGOL, roll: () => ({ d: 10 + Math.floor(rng() * 11) }),
    note: (t) => `ข่านหนุ่มผู้เฉียบขาดรวมชนเผ่ามองโกลได้เร็วเกินคาด (${CHS_NOTE}: เร็วกว่าประวัติศาสตร์จริงราว ${t.d} ปี)` },
  mongol_strong: { g: "mongol", name: "มองโกลแกร่งกว่าเดิม", y: 1206, mode: "after", on: ["h_mongol", "h_yuan"],
    after: (t, id) => { const pid = id === "h_mongol" ? "mongol" : "yuan"; if (!chsLive(pid)) return null; chsBoost(pid, 1.5, 1.25, id === "h_mongol" ? 70 : 50); return id === "h_mongol" ? `ทัพม้ามองโกลรุ่นนี้ทั้งมากกว่าและกระหายสงครามยิ่งกว่าเดิม (${CHS_NOTE}: มองโกลในแผ่นดินนี้แข็งแกร่งกว่าในบันทึก)` : null; } },
  mongol_nosouth: { g: "mongol", name: "มองโกลไม่ลงใต้", y: 1253, mode: "skip", ids: ["h_dali_fall", "h_mongol_viet", "h_pagan_fall"],
    skip: (t, id) => {
      if (id === "h_dali_fall") return chsLive("mongol") || chsLive("yuan") ? `ข่านใหญ่สิ้นพระชนม์กลางทัพ ทัพมองโกลถอนกลับก่อนข้ามเทือกเขาลงยูนนาน (${CHS_NOTE}: กุบไลข่านพิชิตต้าหลี่ ค.ศ. 1253 แล้วบุกไดเวียดและพุกาม)` : null;
      if (id === "h_pagan_fall" && chsLive("pagan")) log(`พุกามรอดพ้นจากทัพมองโกล (${CHS_NOTE}: มองโกลบุกพุกาม ค.ศ. 1287)`, "world");
      return null;
    } },
  west_early: { g: "west", name: "ยุโรปมาเร็ว", y: 1498, mode: "adv", ids: CHS_WEST, pre: ["h4_melaka"], roll: () => ({ d: 12 + Math.floor(rng() * 14) }),
    note: (t) => `นักเดินเรือยุโรปแล่นอ้อมแอฟริกามาถึงทะเลตะวันออกเร็วเกินคาด (${CHS_NOTE}: เร็วกว่าประวัติศาสตร์จริงราว ${t.d} ปี)` },
  west_late: { g: "west", name: "ยุโรปมาช้า", y: 1498, mode: "delay", ids: CHS_WEST, roll: () => ({ d: 15 + Math.floor(rng() * 16) }),
    note: (t) => `ยุโรปยังวุ่นกับสงครามในบ้าน ยังไม่มีเรือยุโรปลำใดอ้อมแอฟริกามาถึงอินเดีย (${CHS_NOTE}: วาสโก ดา กามาถึงอินเดีย ค.ศ. 1498 ในแผ่นดินนี้จะช้าไปราว ${t.d} ปี)` },
  tang_early: { g: "china", name: "ราชวงศ์ถังล่มเร็ว", y: 907, mode: "adv", ids: ["h_tang_fall"], pre: ["h_tang"], roll: () => ({ d: 15 + Math.floor(rng() * 21) }),
    note: (t) => chsLive("tang") ? `กบฏชาวนาลุกลามจนราชสำนักถังคุมไม่อยู่ (${CHS_NOTE}: ราชวงศ์ถังล่มเร็วกว่าจริงราว ${t.d} ปี)` : null },
  ming_early: { g: "china", name: "ราชวงศ์หมิงล่มเร็ว", y: 1644, mode: "adv", ids: ["h4_qing"], pre: ["h4_laterjin"], roll: () => ({ d: 8 + Math.floor(rng() * 13) }),
    note: (t) => chsLive("ming") && chsLive("qing") ? `ฝนแล้งต่อเนื่องและกบฏชาวนาทำให้ราชสำนักหมิงทรุดเร็ว แมนจูฉวยโอกาสบุกลงใต้ (${CHS_NOTE}: เร็วกว่า ค.ศ. 1644 ราว ${t.d} ปี)` : null },
  islam_fast: { g: "faith", name: "อิสลามแผ่เร็ว", at: [1180, 1330], mode: "at",
    fire: () => {
      let n = 0; Object.values(S.polities).forEach((p) => { if (p.id === "P" || !p.alive || p.tributeTo === "P" || p.tag === "west" || !["phi", "brahman", "buddhism"].includes(p.faith)) return; if (!polityRegions(p.id).some((r) => CHS_ISLES(REG[r.id]))) return; if (rng() < 0.6) { p.faith = "islam"; n++; } });
      playerRegions().filter((r) => CHS_ISLES(REG[r.id]) && MAP.coastal[r.id]).forEach((r) => { r.rels.islam = (r.rels.islam || 0) + 0.12; normRels(r); });
      return n ? `พ่อค้าและนักพรตซูฟีพาอิสลามแผ่ไปตามเมืองท่าหมู่เกาะอย่างรวดเร็ว ${n} รัฐเปลี่ยนมานับถืออิสลาม (${CHS_NOTE}: อิสลามแผ่ในหมู่เกาะช้ากว่านี้เป็นร้อยปี)` : null;
    } },
  buddhism_fast: { g: "faith", name: "พุทธแผ่เร็ว", at: [150, 600], mode: "at",
    fire: () => {
      let n = 0; Object.values(S.polities).forEach((p) => { if (p.id === "P" || !p.alive || p.tributeTo === "P" || !["phi", "brahman"].includes(p.faith) || p.type === "tribe") return; if (!polityRegions(p.id).some((r) => CHS_MAINLAND(REG[r.id]))) return; if (rng() < 0.55) { p.faith = "buddhism"; n++; } });
      return n ? `คณะสงฆ์จากอินเดียและลังกาเดินทางมาไม่ขาดสาย ราชสำนัก ${n} แห่งบนแผ่นดินใหญ่หันมานับถือพุทธ (${CHS_NOTE}: พุทธศาสนาแผ่ทั่วแผ่นดินใหญ่ช้ากว่านี้หลายร้อยปี)` : null;
    } },
  plague: { g: "plague", name: "โรคระบาดใหญ่", at: [300, 1890], mode: "at",
    fire: () => { const m = 0.82 + rng() * 0.08; chsWorldPop(m); if (playerRegions().length) queueEvent("chs_ev", chsMk("tw_plague") || { t: "tw_plague", c: 10, v: 0 }); return `โรคระบาดใหญ่แผ่จากเมืองท่าไปทั่วภูมิภาค ผู้คนล้มตายราว ${Math.round((1 - m) * 100)}% (${CHS_NOTE}: ไม่มีโรคระบาดครั้งนี้ในบันทึก)`; } },
  volcano: { g: "sky", name: "ฤดูหนาวภูเขาไฟ", at: [-1800, 1880], mode: "at",
    fire: () => { chsWorldPop(0.94); if (playerRegions().length) queueEvent("chs_ev", chsMk("tw_volcano") || { t: "tw_volcano", c: 10, v: 0 }); return `ภูเขาไฟลูกใหญ่ในหมู่เกาะระเบิด ฟ้ามัวและหนาวเย็นไปเกือบสิบปี ข้าวไม่ออกรวงไปทั่ว (${CHS_NOTE}: ไม่มีการระเบิดครั้งนี้ในบันทึก)`; } },
  steppe_horde: { g: "steppe", name: "ทัพม้าทุ่งหญ้า", at: [250, 1150], mode: "at",
    fire: () => {
      const regs = ["mongol_c", "mongol_e", "mongol_w", "ordos", "hami"].filter((r) => S.regions[r] && notPlayer(r));
      if (regs.length < 2) return null;
      spawnPolity({ id: "chs_horde", name: "ทัพม้าของข่านหมาป่าขาว", type: "empire", milMult: 2.3, aggr: 1.5, faith: "phi", regions: regs, targets: CHINA_NORTH.concat(["liaoxi", "gansu", "liaodong"]) });
      if (!chsLive("chs_horde")) return null;
      S.polities.chs_horde.home = regs[0]; chsBoost("chs_horde", 1.2, 1.1, 50);
      return `ข่านหมาป่าขาวรวมชนเผ่าทุ่งหญ้าเป็นทัพม้ามหึมา หันหัวม้าลงใต้สู่แผ่นดินจีน (${CHS_NOTE}: ไม่มีจักรวรรดิทุ่งหญ้าเช่นนี้ในช่วงนี้)`;
    } },
  asian_reformer: { g: "reform", name: "รัฐเอเชียปฏิรูปก่อนใคร", at: [1720, 1870], mode: "at",
    fire: () => {
      const c = Object.values(S.polities).filter((p) => p.id !== "P" && chsLive(p.id) && !p.basePower && p.tag !== "west" && p.tributeTo !== "P" && polityRegions(p.id).length >= 4).sort((a, b) => polityRegions(b.id).length - polityRegions(a.id).length || (a.id < b.id ? -1 : 1));
      const p = c[0]; if (!p) return null;
      chsBoost(p.id, 1.2, 1.4, 80);
      return `${p.name}ตั้งโรงหล่อปืนและฝึกทัพแบบใหม่ก่อนชาติใดในเอเชีย (${CHS_NOTE}: การปฏิรูปเช่นนี้เกิดช้ากว่านี้มาก)`;
    } },
  monsoon_boom: { g: "trade", name: "ยุคทองการค้าทางทะเล", at: [900, 1650], mode: "at",
    fire: () => {
      const P = S.player, coast = playerRegions().some((r) => MAP.coastal[r.id]);
      if (coast) { addLasting("ยุคทองการค้าทางทะเล", { trade: 0.1 }, 30, "สำเภาเต็มท่าเรือ"); P.trade = clamp(P.trade + 6, 0, 100); }
      chsAIRegs((g, r) => MAP.coastal[r.id]).forEach((r) => { r.pop *= 1.04; });
      return `ลมมรสุมดีติดต่อกันหลายสิบปี สำเภาจากจีน อินเดีย และอาหรับแน่นทุกเมืองท่า (${CHS_NOTE}: การค้ารุ่งเรืองเร็วและแรงกว่าในบันทึก)`;
    } },
};
function chsRollTwists() {
  const C = S.chaos, keys = Object.keys(CHS_TW).sort();
  const cand = chsShuffle(keys.slice()), used = new Set();
  const n = 3 + Math.floor(rng() * 3);
  for (const k of cand) {
    if (C.tw.length >= n) break;
    const T = CHS_TW[k]; if (used.has(T.g)) continue;
    let y = T.y;
    if (T.at) y = T.at[0] + Math.floor(rng() * (T.at[1] - T.at[0]));
    if (y < S.year + 25) continue; // already past in this game (scenario start)
    if (T.ids && T.ids.some((id) => S.fired[id])) continue;
    const t = Object.assign({ k, y, done: false }, T.roll ? T.roll() : {});
    C.tw.push(t); used.add(T.g);
  }
}
function chsHappen(t, text) {
  if (t.done && t.noted) return;
  t.done = true; t.noted = true;
  if (!text) return;
  const C = chs(); C.hap.push({ k: t.k, y: S.year, tx: text });
  addDivergenceOnce("chs_" + t.k, text);
}
function chsTw(k) { const C = S.chaos; return C ? C.tw.find((t) => t.k === k) : null; }
/* wrap the timeline entries the twists touch (load time; decisions read S.chaos at run time) */
(function chsWrap() {
  const ids = new Set();
  Object.values(CHS_TW).forEach((T) => { (T.ids || []).forEach((i) => ids.add(i)); (T.on || []).forEach((i) => ids.add(i)); });
  TIMELINE.forEach((h) => {
    if (!ids.has(h.id)) return;
    const orig = h.run;
    h.run = () => {
      const C = S.chaos;
      if (C) for (const t of C.tw) {
        const T = CHS_TW[t.k]; if (!T) continue;
        if (T.mode === "delay" && T.ids.includes(h.id) && S.year < h.y + t.d) {
          delete S.fired[h.id]; C.pend[h.id] = 1;
          if (h.id === T.ids[0] && !t.noted) chsHappen(t, T.note(t));
          return;
        }
        if (T.mode === "skip" && T.ids.includes(h.id)) { const tx = T.skip(t, h.id); if (tx) chsHappen(t, tx); return; }
      }
      if (C) delete C.pend[h.id];
      orig();
      if (C) for (const t of C.tw) { const T = CHS_TW[t.k]; if (T && T.mode === "after" && T.on.includes(h.id)) { const tx = T.after(t, h.id); if (tx) chsHappen(t, tx); } }
    };
  });
})();
function chsTwistTick() {
  const C = S.chaos;
  for (const t of C.tw) {
    const T = CHS_TW[t.k]; if (!T) continue;
    if (T.mode === "adv") {
      for (const id of T.ids) {
        const h = CHS_TL[id]; if (!h || S.fired[id]) continue;
        if (S.year < h.y - t.d || !(T.pre || []).every((x) => S.fired[x])) break; // keep the chain in order
        S.fired[id] = true;
        if (id === T.ids[0] && !t.noted) chsHappen(t, T.note(t));
        try { h.run(); } catch (e) { console.error(id, e); }
      }
    } else if (T.mode === "at" && !t.done && S.year >= t.y) {
      let tx = null; try { tx = T.fire(t); } catch (e) { console.error(t.k, e); }
      chsHappen(t, tx);
    }
  }
}

/* ====================================================================================================
 * 3. World dynamics among AI states
 * ==================================================================================================== */
function chsDynOk(p) { return p && p.id !== "P" && p.alive && !p.basePower && p.tag !== "west" && p.tributeTo !== "P" && S.player.tributeTo !== p.id && !chsWar(p.id) && !chsTreaty(p.id); }
function chsChaosAlive() { const C = S.chaos; C.polys = C.polys.filter((id) => chsLive(id)); return C.polys.length; }
function chsSpawnFrom(parent, regs, name, o) {
  const C = chs(), id = "chs_" + C.seq++, pp = S.polities[parent];
  const tgt = [...new Set(regs.flatMap((r) => [...MAP.adj[r]]).filter((x) => S.regions[x].owner === parent))].sort().slice(0, 8);
  spawnPolity({ id, name, type: o.type || (regs.length >= 6 && pp.type === "empire" ? "empire" : pp.type === "tribe" ? "chiefdom" : "kingdom"), aggr: o.aggr || 0.6 + rng() * 0.6, milMult: (pp.milMult || 1) * (0.9 + rng() * 0.2), faith: pp.faith || "phi", tag: pp.tag || null, regions: regs, targets: tgt.length ? tgt : null, rel: o.rel !== undefined ? o.rel : Math.round(pp.rel) });
  if (!chsLive(id)) { if (S.polities[id]) S.polities[id].alive = false; return null; }
  S.polities[id].home = regs[0]; if (o.rel !== undefined) S.polities[id].rel = o.rel;
  C.polys.push(id); if (!C.meta) C.meta = {}; C.meta[id] = { parent, born: S.year };
  return id;
}
/* states born from the dynamics do not keep an ancient name for ever: they may reunite with the parent,
 * and after 150 years without it they take a local name that fits the era */
function chsAge() {
  const C = S.chaos; if (!C.meta) C.meta = {};
  for (const id of C.polys.slice().sort()) {
    const m = C.meta[id], p = S.polities[id]; if (!m || !chsLive(id)) continue;
    const age = S.year - m.born, par = S.polities[m.parent];
    if (age >= 40 && chsDynOk(p) && par && chsLive(m.parent) && chsDynOk(par) && rng() < 0.35 && polityRegions(id).some((r) => [...MAP.adj[r.id]].some((n) => S.regions[n].owner === m.parent))) {
      const nm = p.name; if (chsUnite(m.parent, id)) { log(`${nm}กลับไปรวมกับ${par.name}อีกครั้ง`, "world"); continue; }
    }
    if (age >= 150 && !m.renamed && !(par && chsLive(m.parent))) {
      const home = S.regions[p.home] && S.regions[p.home].owner === id ? p.home : polityRegions(id)[0].id, base = chsBase(REG[home].name), old = p.name;
      p.name = S.year < 1800 ? `แคว้น${base}` : S.year < 1945 ? `รัฐ${base}` : `สาธารณรัฐ${base}`; m.renamed = true;
      if (p.name !== old) log(`${old}เปลี่ยนชื่อเป็น${p.name}`, "world");
    }
  }
}
function chsDirWord(from, to) {
  const a = MAP.center[from], b = MAP.center[to]; const dr = b[0] - a[0], dc = b[1] - a[1];
  return Math.abs(dr) >= Math.abs(dc) ? (dr > 0 ? "ใต้" : "เหนือ") : (dc > 0 ? "ตะวันออก" : "ตะวันตก");
}
/* split an AI polity: a connected block far from its home becomes a new state (never touches the player or vassals) */
function chsSplit(pid, o = {}) {
  const p = S.polities[pid]; if (!chsDynOk(p)) return null;
  const regs = polityRegions(pid).map((r) => r.id).sort(); if (regs.length < (o.min || 3)) return null;
  const home = regs.includes(p.home) ? p.home : regs[0], set = new Set(regs);
  const dist = { [home]: 0 }, q = [home];
  for (let i = 0; i < q.length; i++) MAP.adj[q[i]].forEach((n) => { if (set.has(n) && dist[n] === undefined) { dist[n] = dist[q[i]] + 1; q.push(n); } });
  const far = regs.filter((r) => r !== home).sort((a, b) => (dist[b] ?? 99) - (dist[a] ?? 99) || (a < b ? -1 : 1));
  if (!far.length) return null;
  const seed = far[0], k = clamp(Math.round(regs.length * (0.3 + rng() * 0.2)), 1, regs.length - 1);
  const take = [seed], seen = new Set(take);
  for (let i = 0; i < take.length && take.length < k; i++) [...MAP.adj[take[i]]].sort().forEach((n) => { if (take.length < k && set.has(n) && n !== home && !seen.has(n)) { seen.add(n); take.push(n); } });
  const name = `${chsBase(p.name)}ฝ่าย${chsDirWord(home, seed)}`;
  const id = chsSpawnFrom(pid, take, name, o);
  if (!id) return null;
  if (S.polities[pid].targets === null || !S.polities[pid].targets) S.polities[pid].targets = take.slice(0, 6);
  return { id, n: take.length, parent: pid };
}
function chsRebel(pid, rid) {
  const p = S.polities[pid]; if (!chsDynOk(p) || !S.regions[rid] || S.regions[rid].owner !== pid || rid === p.home) return null;
  const nm = chsBase(REG[rid].name), y = S.year;
  const name = y < 1800 ? `แคว้น${nm}` : y < 1945 ? `${nm}อิสระ` : `สาธารณรัฐ${nm}`;
  const id = chsSpawnFrom(pid, [rid], name, { type: S.year < -300 ? "chiefdom" : "kingdom", aggr: 0.3 + rng() * 0.3 });
  return id ? { id, parent: pid, r: rid } : null;
}
function chsUnite(a, b) {
  const A = S.polities[a], B = S.polities[b]; if (!chsDynOk(A) || !chsDynOk(B)) return false;
  const na = polityRegions(a).length;
  polityRegions(b).map((r) => r.id).forEach((rid) => transferRegion(rid, a, 55));
  if (S.polities[b].alive && !polityRegions(b).length) S.polities[b].alive = false;
  const n = polityRegions(a).length;
  if (A.type === "tribe" && n >= 2) A.type = "chiefdom"; else if (A.type === "chiefdom" && n >= 4 && S.year > -500) A.type = "kingdom";
  return n > na;
}
function chsDynStep(force) {
  const C = chs(), kinds = force ? [force] : chsShuffle(["conq", "conq", "split", "rebel", "union"]);
  for (const k of kinds) { const ok = chsDynTry(k); if (ok) { C.stats.dyn++; C.stats[k]++; return k; } }
  return null;
}
function chsDynTry(k) {
  const C = S.chaos, pols = Object.values(S.polities).filter((p) => chsDynOk(p) && chsLive(p.id)).sort((a, b) => (a.id < b.id ? -1 : 1));
  const nb = new Set(chsNbs());
  if (k === "conq") {
    if (Object.keys(C.boost).filter((id) => C.boost[id].until > S.year).length >= 2) return false;
    const c = pols.filter((p) => p.type !== "tribe" && polityRegions(p.id).length >= 2 && !C.boost[p.id]);
    const p = chsPick(c); if (!p) return false;
    chsBoost(p.id, 1.7 + rng() * 0.8, 1.2 + rng() * 0.25, 25 + Math.floor(rng() * 20));
    log(S.year < 1900 ? `ขุนศึกผู้ทะเยอทะยานยึดอำนาจใน${p.name} รวบรวมทัพใหญ่ ประกาศจะแผ่อำนาจไปทั่วสารทิศ (${CHS_NOTE})` : `ผู้นำลัทธิชาตินิยมสุดโต่งยึดอำนาจใน${p.name} เร่งสะสมอาวุธ ประกาศจะทวงดินแดนคืนทุกทิศ (${CHS_NOTE})`, "world");
    if (nb.has(p.id)) queueEvent("chs_ev", { t: "dyn_conq", n: p.id, c: chsCost(6, 20), c2: chsCost(3, 12), nm: chsName(), v: S.year < 1900 ? 0 : 1 });
    return true;
  }
  if (chsChaosAlive() >= 7) return false;
  if (k === "split") {
    const c = pols.filter((p) => polityRegions(p.id).length >= 6 && p.type !== "tribe");
    if (!c.length) return false;
    const w = c.map((p) => polityRegions(p.id).length * ((C.temp[p.id] || {}).s || 1));
    let x = rng() * w.reduce((a, b) => a + b, 0), p = c[c.length - 1];
    for (let i = 0; i < c.length; i++) { x -= w[i]; if (x <= 0) { p = c[i]; break; } }
    const pname = p.name, res = chsSplit(p.id); if (!res) return false;
    log(`เกิดสงครามกลางเมืองใน${pname} ฝ่ายกบฏยึด ${res.n} เมืองแล้วตั้งตัวเป็น${S.polities[res.id].name} (${CHS_NOTE})`, "world");
    if (nb.has(p.id) || chsNbs().includes(res.id)) queueEvent("chs_ev", { t: "dyn_split", n: p.id, n2: res.id, c: chsCost(4, 15) });
    return true;
  }
  if (k === "rebel") {
    const c = pols.filter((p) => polityRegions(p.id).length >= 3 && p.type !== "tribe");
    const p = chsPick(c); if (!p) return false;
    const rid = chsPick(polityRegions(p.id).map((r) => r.id).filter((r) => r !== p.home).sort()); if (!rid) return false;
    const pname = p.name, res = chsRebel(p.id, rid); if (!res) return false;
    log(`${chsBase(REG[rid].name)}ลุกฮือขับข้าหลวงของ${pname} ตั้งเป็น${S.polities[res.id].name} (${CHS_NOTE})`, "world");
    return true;
  }
  if (k === "union") {
    const small = pols.filter((p) => polityRegions(p.id).length <= 3 && ["tribe", "chiefdom", "kingdom"].includes(p.type));
    const pairs = [];
    small.forEach((a) => { const sa = new Set(polityRegions(a.id).map((r) => r.id)); small.forEach((b) => { if (a.id < b.id && a.faith === b.faith && (a.type === "tribe") === (b.type === "tribe") && polityRegions(b.id).some((r) => [...MAP.adj[r.id]].some((n) => sa.has(n)))) pairs.push([a.id, b.id]); }); });
    const pr = chsPick(pairs); if (!pr) return false;
    let [a, b] = pr; if (polityRegions(b).length > polityRegions(a).length) [a, b] = [b, a];
    const an = S.polities[a].name, bn = S.polities[b].name;
    if (!chsUnite(a, b)) return false;
    log(S.year < -300 ? `${an}กับ${bn}รวมเผ่าเป็นหนึ่งด้วยการแต่งงานของลูกหัวหน้า (${CHS_NOTE})` : S.year < 1900 ? `${an}กับ${bn}รวมกันเป็นหนึ่งด้วยการอภิเษกของราชวงศ์ (${CHS_NOTE})` : `${an}กับ${bn}ลงประชามติรวมเป็นสหพันธรัฐเดียวกัน (${CHS_NOTE})`, "world");
    return true;
  }
  return false;
}

/* ====================================================================================================
 * 2. Strange events: templates
 * text fields are [thai, english] pairs (or a list of pairs picked by p.v); slots {R} {N} … are filled from p
 * ==================================================================================================== */
const CHS_T = {};
function chsDef(id, o) { o.id = id; CHS_T[id] = o; }
function chsSlot(p, k) {
  const P = S.player;
  switch (k) {
    case "R": return p.r && REG[p.r] ? REG[p.r].name : pCapName();
    case "N": return p.n ? au21_pname(p.n) : "เพื่อนบ้าน";
    case "N2": return p.n2 ? au21_pname(p.n2) : "เพื่อนบ้าน";
    case "F": return p.f && DATA.FACTIONS[p.f] ? DATA.FACTIONS[p.f].short : "";
    case "RU": return rulerName(P.ruler);
    case "K": return p.kn || "";
    case "KR": return p.kr || "";
    case "X": return DATA.RES[p.x] || "";
    case "FA": return P.religion.name || relName(P.religion.key);
    case "NA": return S.nation;
    case "CAP": return pCapName();
    case "C": return String(p.c || 0);
    case "C2": return String(p.c2 || 0);
    case "G": return String(p.g || 0);
    case "T": return p.tech && DATA.TECHS[p.tech] ? DATA.TECHS[p.tech].name : "";
    case "NM": return p.nm || "";
    case "Y": return fmtYear(p.y0 || S.year);
    case "FY": return fmtYear(p.fy || S.year + 500);
    default: return "";
  }
}
function chsPair(x, p) { if (!x) return null; if (typeof x === "function") x = x(p); if (Array.isArray(x[0])) x = x[clamp(p.v || 0, 0, x.length - 1)]; return x; }
function chsTx(x, p) { const pr = chsPair(x, p); return pr ? pr[0].replace(CHS_SLOT_RE, (_, k) => chsSlot(p, k)) : ""; }
function chsMk(id) {
  const T = CHS_T[id]; if (!T) return null;
  let p = T.mk ? T.mk() : {}; if (!p) return null;
  p = Object.assign({ t: id, y0: S.year }, p);
  return p;
}
function chsValid(T, p) {
  if (!playerRegions().length) return false;
  if (T.own && !chsMine(p.r)) return false;
  if (T.nb && !chsLive(p.n)) return false;
  if (T.ok && !T.ok(p)) return false;
  return true;
}
const CHS_GONE = ["เรื่องนี้คลี่คลายไปเองก่อนที่ใครจะได้ตัดสินใจ", "The matter resolved itself before anyone could decide"];
const CHS_LET = ["ปล่อยไป", "Let it be"];
function chsChoiceFx(c, p) { const f = typeof c.fx === "function" ? c.fx(p) : c.fx; return f || {}; }
function chsAfford(f) { const P = S.player; return (!f.treasury || f.treasury >= 0 || P.treasury >= -f.treasury) && (!f.influence || f.influence >= 0 || P.influence >= -f.influence); }

EV.chs_ev = {
  title: (p) => { const T = CHS_T[p.t]; return T ? chsTx(T.t, p) : "เหตุการณ์แปลก"; },
  body: (p) => { const T = CHS_T[p.t]; if (!T) return chsTx(CHS_GONE, p); return chsValid(T, p) ? chsTx(T.b, p) : chsTx(CHS_GONE, p); },
  choices: (p) => {
    const T = CHS_T[p.t];
    if (!T || !chsValid(T, p)) return [{ label: chsTx(CHS_LET, p), hint: "", act: () => chsTx(CHS_GONE, p) }];
    const out = [];
    T.ch.forEach((c, i) => {
      if (c.if && !c.if(p)) return;
      const f = chsChoiceFx(c, p), aff = chsAfford(f) && (!c.need || c.need(p));
      const hint = [c.h ? chsTx(c.h, p) : "", fxText(f)].filter(Boolean).join(" · ");
      out.push({ label: chsTx(c.l, p), hint, disabled: !aff || null, act: () => chsAct(T, c, i, p) });
    });
    if (!out.some((c) => !c.disabled)) out.push({ label: chsTx(CHS_LET, p), hint: "", act: () => "" });
    return out;
  },
};
function chsAct(T, c, i, p) {
  if (!chsValid(T, p)) return chsTx(CHS_GONE, p);
  const f = chsChoiceFx(c, p);
  if (!chsAfford(f) || (c.need && !c.need(p))) return "ทรัพย์หรืออิทธิพลไม่พอ";
  const out = [];
  const ft = fx(f);
  if (c.run) { const r = c.run(p); if (r) out.push(typeof r === "string" ? r : chsTx(r, p)); }
  if (ft) out.push(ft);
  if (c.then) chsChain(c.then, p, i);
  log(`${chsTx(T.t, p)}: ${chsTx(c.l, p)}`, "info");
  return out.join(" · ");
}
function chsChain(th, p, i) {
  const C = chs(); if (C.chain.length >= 12) return;
  const at = S.year + th[1] + Math.floor(rng() * (th[2] - th[1] + 1));
  C.chain.push({ at, p: Object.assign({}, p, { t: th[0], prev: i, v: th[3] ? th[3](i, p) : i, y0: S.year }) });
}
function chsChainTick() {
  const C = S.chaos; if (!C.chain.length) return;
  const due = C.chain.filter((c) => c.at <= S.year); if (!due.length) return;
  C.chain = C.chain.filter((c) => c.at > S.year);
  due.forEach((c) => { const T = CHS_T[c.p.t]; if (!T) return; const p = T.refresh ? T.refresh(c.p) : c.p; if (p && chsValid(T, p)) { queueEvent("chs_ev", p); C.stats.chain++; } });
}

/* ---------- drawing from the deck ---------- */
function chsDeckIds() { return Object.keys(CHS_T).filter((id) => CHS_T[id].y && CHS_T[id].deck !== false).sort(); }
function chsDraw() {
  const C = S.chaos;
  for (let pass = 0; pass < 2; pass++) {
    if (pass === 1 || !C.deck.length) C.deck = chsShuffle(chsDeckIds().filter((id) => !C.recent.includes(id)));
    for (let i = 0; i < C.deck.length; i++) {
      const id = C.deck[i], T = CHS_T[id]; if (!T) continue;
      if (S.year < T.y[0] || S.year > T.y[1]) continue;
      const p = chsMk(id); if (!p || !chsValid(T, p)) continue;
      C.deck.splice(i, 1); C.recent.push(id); if (C.recent.length > 8) C.recent.shift();
      return p;
    }
  }
  return null;
}
function chsFire(force) {
  const C = chs();
  if (!playerRegions().length) return false;
  if (!force && S.queue.length >= 3) { C.next = S.tick + 1; return false; }
  const p = chsDraw();
  const n = playerRegions().length, gap = (6 + Math.floor(rng() * 6)) * (n > 25 ? 0.65 : n > 10 ? 0.8 : 1);
  C.next = S.tick + Math.max(3, Math.round(gap));
  if (!p) return false;
  queueEvent("chs_ev", p); C.stats.ev++;
  return true;
}

/* ---------- templates: shared bits ---------- */
const chsOwn = (f) => () => { const r = chsMyReg(f); return r ? { r } : null; };
const CHS_C = (k, fl) => chsCost(k, fl);
const chsFxC = (o) => (p) => Object.assign({ treasury: -p.c }, o || {});
const chsFxC2 = (o) => (p) => Object.assign({ treasury: -p.c2 }, o || {});
const chsFxG = (o) => (p) => Object.assign({ treasury: p.g }, o || {});
function chsLast(name, mods, years, desc) { addLasting(name, mods, years, desc); return `ตั้ง${name}ขึ้นแล้ว`; }
function chsRegPop(rid, m) { const r = S.regions[rid]; if (r && r.owner === "P") r.pop = Math.max(300, r.pop * m); }
function chsRegLoy(rid, d) { const r = S.regions[rid]; if (r && r.owner === "P") r.loyalty = clamp(r.loyalty + d, 0, 100); }
function chsRel(id, d) { const p = S.polities[id]; if (p) p.rel = clamp(p.rel + d, -100, 100); }
const chsCoast = (r) => MAP.coastal[r.id];
const chsWild = (r) => ["jungle", "mountain", "highland", "plateau"].includes(REG[r.id].terrain);

/* ---------- 60 deck templates ---------- */
chsDef("prophet", { y: [-1500, 1950], own: true,
  mk: () => { const r = chsMyReg(); return r && { r, nm: chsName(), v: S.year < 1800 ? 0 : 1, c: CHS_C(4, 12) }; },
  t: ["นักพรตเร่ร่อนที่{R}", "A wandering prophet in {R}"],
  b: [["ชายผมยาวถึงเอวชื่อ{NM} เดินเท้าเปล่ามาถึง{R} ประกาศว่าได้ยินเสียงสวรรค์ ผู้คนนับพันทิ้งไร่นาไปฟังเขาเทศน์ทุกค่ำ บ้างว่าเขารักษาคนป่วยได้ บ้างว่าเป็นคนบ้า", "A barefoot man called {NM}, his hair down to his waist, walks into {R} saying he hears the voice of heaven. Thousands leave their fields to hear him preach each night. Some say he heals the sick; others call him mad."],
      ["นักเทศน์ชื่อ{NM}ตั้งค่ายริมเมือง{R} ประกาศว่าโลกเก่ากำลังจะสิ้นและยุคใหม่ใกล้มาถึง ผู้ติดตามสวมชุดขาวแจกใบปลิวทั่วเมือง", "A preacher named {NM} camps outside {R}, announcing that the old world is ending and a new age is near. His white-clad followers hand out leaflets all over town."]],
  ch: [{ l: ["ต้อนรับ ให้เทศน์ได้อย่างเสรี", "Welcome him and let him preach freely"], fx: { influence: 8, legit: 2, fac: { mediums: -5 } }, then: ["prophet2", 12, 30] },
       { l: ["เชิญเข้าราชสำนักเป็นโหร", "Invite him to court as a seer"], fx: chsFxC({ wisdom: 2, legit: 4, fac: { elders: -4 } }), then: ["prophet2", 12, 30] },
       { l: ["ขับไล่ออกจากแผ่นดิน", "Drive him out of the land"], fx: { stab: 3, influence: -4, fac: { mediums: 4 } }, then: ["prophet2", 12, 30] }] });
chsDef("prophet2", { deck: false,
  t: ["ลัทธิของ{NM}", "The cult of {NM}"],
  b: [["สาวกของ{NM}เพิ่มเป็นหลายหมื่นคน ตั้งอารามทั่วแผ่นดิน บัดนี้พวกเขาขอให้{RU}ประกาศคำสอนนี้เป็นศาสนาของบ้านเมือง", "{NM}'s disciples now number tens of thousands, with retreats across the land. They ask {RU} to proclaim the teaching as the realm's faith."],
      ["{NM}เป็นโหรหลวงมาหลายปี คำทำนายแม่นจนขุนนางเกรงกลัว เขาขอสร้างหอดูดาวกลางเมืองหลวงเพื่อสืบทอดวิชาให้ลูกศิษย์", "{NM} has served for years as royal seer, his forecasts so accurate the nobles fear him. He asks to build an observatory in the capital to pass his art on."],
      ["{NM}ที่เคยถูกขับไล่ กลายเป็นศาสดาของคนนับหมื่นนอกพรมแดน สาวกของเขาเริ่มแอบข้ามกลับมาเผยแผ่ในหมู่ชาวบ้านที่ยากจน", "{NM}, once driven out, has become a prophet to tens of thousands beyond the border. His disciples are slipping back to preach among the poor."]],
  refresh: (p) => Object.assign({}, p, { c: CHS_C(5, 15), k: chsKnow(8) }),
  ch: [{ if: (p) => p.v === 0, l: ["ยกย่องเป็นลัทธิหลวง", "Raise it to a royal cult"], fx: { legit: 6, influence: 10, cohesion: -6, fac: { clergy: -6, mediums: -6 } } },
       { if: (p) => p.v === 0, l: ["ให้ที่ดินแต่ไม่ยกย่อง", "Grant land, but no royal title"], fx: chsFxC({ stab: 3, influence: 4 }) },
       { if: (p) => p.v === 0, l: ["สั่งยุบอาราม", "Order the retreats closed"], fx: { stab: -6, legit: -3, central: 4 } },
       { if: (p) => p.v === 1, l: ["สร้างหอดูดาว", "Build the observatory"], fx: (p) => ({ treasury: -p.c, wisdom: 4, knowledge: p.k }) },
       { if: (p) => p.v === 1, l: ["ปลดเกษียณอย่างมีเกียรติ", "Retire him with honours"], fx: { legit: 2, influence: 3 } },
       { if: (p) => p.v === 2, l: ["อภัยโทษ เชิญกลับบ้าน", "Pardon him and invite him home"], fx: { legit: 3, influence: 6, fac: { farmers: 5 } } },
       { if: (p) => p.v === 2, l: ["ปราบสาวกที่แอบเข้ามา", "Crack down on the disciples"], fx: { stab: -3, central: 3, fac: { farmers: -6 } } }] });

chsDef("white_beast", { y: [-2000, 1900], own: true,
  mk: () => { const r = chsMyReg(); return r && { r, v: S.year < -300 ? 0 : 1, c: CHS_C(5, 15), g: CHS_C(6, 20), n: chsNb((q) => chsBig(q) || S.year < 0) }; },
  t: [["ควายเผือกที่{R}", "An albino buffalo in {R}"], ["ช้างเผือกที่{R}", "A white elephant in {R}"]],
  b: [["ชาวบ้านใน{R}จับควายเผือกตาสีชมพูได้ตัวหนึ่ง หมอผีว่าเป็นพาหนะของผีฟ้า ผู้คนแห่มาดูจนตลาดแตก", "Villagers in {R} catch an albino buffalo with pink eyes. The spirit mediums say it is the mount of the sky spirit, and crowds flock to see it."],
      ["พรานใน{R}คล้องช้างเผือกได้เชือกหนึ่ง ผิวขาวอมชมพูงามตามตำรา ทั้งแผ่นดินลือกันว่าบุญบารมีของผู้ปกครองถึงพร้อมแล้ว", "Hunters in {R} capture a white elephant, pale pink and flawless by the old texts. The whole land whispers that the ruler's merit is complete."]],
  ch: [{ l: ["สร้างโรงสมโภชอย่างยิ่งใหญ่", "Hold a grand celebration"], fx: chsFxC({ legit: 6, influence: 5 }) },
       { if: (p) => chsLive(p.n), l: ["ถวายเป็นของกำนัลแก่{N}", "Present it as a gift to {N}"], fx: { legit: -2 }, run: (p) => { chsRel(p.n, 25); return ["{N}ปลื้มใจ ไมตรี +25", "{N} is delighted, relations +25"]; } },
       { l: ["ขายให้พ่อค้าต่างเมือง", "Sell it to foreign merchants"], fx: chsFxG({ legit: -5, fac: { mediums: -5 } }) }] });

chsDef("meteor", { y: [-2000, 2100], own: true,
  mk: () => { const r = chsMyReg(); return r && { r, v: S.year < 1700 ? 0 : 1, c: CHS_C(5, 12), k: chsKnow(6) }; },
  t: ["ดาวตกที่{R}", "A meteor falls on {R}"],
  b: [["ลูกไฟขนาดใหญ่พุ่งข้ามฟ้ากลางดึกแล้วตกลงในทุ่งนอก{R} เสียงดังสนั่นไปไกลสามวันเดินทาง หลุมที่ตกยังร้อนระอุ มีก้อนเหล็กสีดำฝังอยู่", "A great fireball crosses the night sky and strikes a field outside {R}, its roar heard three days' walk away. The crater is still hot, and a lump of black iron lies inside."],
      ["อุกกาบาตตกในเขต{R} หน้าต่างแตกทั้งเมืองแต่ไม่มีใครตาย นักวิทยาศาสตร์ นักสะสม และพ่อค้าแห่กันมาเต็มเมือง", "A meteorite lands near {R}, shattering windows all over town but killing no one. Scientists, collectors and traders pour in."]],
  ch: [{ l: ["ประกาศว่าฟ้าประทานอาณัติแก่ผู้ปกครอง", "Proclaim it heaven's mandate for the ruler"], fx: { legit: 6, influence: -4 } },
       { if: (p) => p.v === 0, l: ["ตีเหล็กฟ้าเป็นดาบประจำทัพ", "Forge the sky-iron into blades for the army"], fx: chsFxC(), run: () => chsLast("ดาบเหล็กฟ้า", { mil: 0.05 }, 30, "ทหารเชื่อว่าดาบจากฟ้าไม่มีวันหัก") },
       { if: (p) => p.v === 1, l: ["ตั้งสถาบันศึกษาอุกกาบาต", "Found an institute to study it"], fx: (p) => ({ treasury: -p.c, knowledge: p.k, wisdom: 2 }) },
       { l: ["ให้หมอผีทำพิธีขอขมา", "Let the mediums make amends to the spirits"], fx: { influence: -5, stab: 3, fac: { mediums: 4 } } }] });

chsDef("ashfall", { y: [-2000, 1900], own: true,
  mk: () => { const r = chsMyReg(); return r && { r, c: CHS_C(4, 10) }; },
  t: ["ฝนเถ้าที่{R}", "Ash rain over {R}"],
  b: ["ฟ้าทางตะวันออกมืดครึ้มสามวัน แล้วเถ้าสีเทาก็โปรยลงบน{R}ราวหิมะ ใบข้าวเหี่ยว ควายไม่ยอมกินหญ้า ไม่มีใครรู้ว่าเถ้ามาจากไหน", "The eastern sky stays dark for three days, then grey ash drifts down on {R} like snow. Rice leaves wilt and the buffalo refuse to graze. No one knows where the ash came from."],
  ch: [{ l: ["เปิดยุ้งฉางหลวงแจกข้าว", "Open the royal granaries"], fx: chsFxC({ stab: 2 }), run: (p) => { chsRegLoy(p.r, 10); return ["ชาวเมืองซาบซึ้ง ภักดี +10", "The townsfolk are grateful, loyalty +10"]; } },
       { l: ["ย้ายชาวนาไปหักร้างถางพงที่ใหม่", "Move the farmers to clear new land"], fx: { stab: -2, central: 2 }, run: (p) => { chsRegPop(p.r, 0.96); return null; } },
       { l: ["ทำพิธีขอฝนล้างเถ้า", "Hold rites for rain to wash the ash away"], fx: { influence: -5, fac: { mediums: 3 } }, run: (p) => { chsRegPop(p.r, 0.98); return null; } }] });

chsDef("locusts", { y: [-1500, 1980], own: true,
  mk: () => { const r = chsMyReg(); return r && { r, c: CHS_C(3, 8) }; },
  t: ["ตั๊กแตนบุก{R}", "Locusts swarm over {R}"],
  b: ["ฝูงตั๊กแตนนับล้านบินมาบังแดดจนมืดทั้งบ่าย ลงกัดกินนาข้าวใน{R}จนเหลือแต่ตอ ชาวบ้านตีเกราะเคาะไม้ไล่ทั้งคืน", "Millions of locusts darken the afternoon sun and strip the rice fields of {R} to stubble. Villagers bang drums all night to drive them off."],
  ch: [{ l: ["เผานาเป็นแนวกันไฟขวางฝูง", "Burn firebreaks across their path"], fx: { stab: -1 }, run: (p) => { chsRegPop(p.r, 0.97); return null; } },
       { l: ["เกณฑ์คนทั้งเมืองจับตั๊กแตน", "Muster the whole town to catch them"], fx: chsFxC({ fac: { farmers: 3 } }) },
       { l: ["ทอดตั๊กแตนกินกันทั้งเมือง", "Fry the locusts and feast"], h: ["ชาวบ้านชอบ แต่นายังเสียหาย", "People love it, but the fields still suffer"], fx: { stab: 2, fac: { farmers: 6 } }, run: (p) => { chsRegPop(p.r, 0.98); return null; } }] });

chsDef("gold_find", { y: [-1200, 1950], own: true,
  mk: () => { const r = chsMyReg(); return r && { r, v: rng() < 0.5 ? 0 : 1, g: CHS_C(12, 30) }; },
  t: [["พบทองคำที่{R}", "Gold found in {R}"], ["พบพลอยที่{R}", "Gems found in {R}"]],
  b: [["เด็กเลี้ยงควายใน{R}เก็บก้อนทองขนาดเท่าไข่ไก่ได้ริมลำห้วย ข่าวลือแพร่ไปไวกว่าไฟป่า คนแปลกหน้าเริ่มทยอยมาพร้อมจอบเสียม", "A buffalo boy in {R} picks up a gold nugget the size of an egg from a stream bed. The rumour spreads faster than a forest fire, and strangers with picks start drifting in."],
      ["ชาวนาใน{R}ไถนาเจอพลอยสีแดงเข้มเม็ดใหญ่ ช่างเจียระไนบอกว่าทั้งเนินอาจเต็มไปด้วยพลอย", "A farmer in {R} ploughs up a large deep-red gem. The gem cutters say the whole hillside may be full of them."]],
  ch: [{ l: ["ประกาศเป็นของหลวง ผูกขาดการขุด", "Declare it crown property and monopolise digging"], fx: chsFxG({ central: 3 }), run: (p) => { chsRegLoy(p.r, -10); return ["คนท้องถิ่นไม่พอใจ ภักดี −10", "The locals resent it, loyalty −10"]; } },
       { l: ["ให้ราษฎรขุดได้อย่างเสรี", "Let anyone dig"], fx: { trade: 4, central: -3, fac: { farmers: 5 } }, run: (p) => { chsRegPop(p.r, 1.08); return ["ผู้คนหลั่งไหลเข้ามา ผู้คนในเมืองนี้ +8%", "People flood in, local population +8%"]; } },
       { l: ["ปิดข่าวไว้ แอบขุดเงียบๆ", "Keep it quiet and dig in secret"], fx: (p) => ({ treasury: Math.round(p.g / 2) }), then: ["gold2", 8, 20] }] });
chsDef("gold2", { deck: false, nb: true,
  refresh: (p) => { const n = chsNb(); return n ? Object.assign({}, p, { n, c: CHS_C(6, 15) }) : null; },
  t: ["ความลับใต้ดินของ{R}", "The secret under {R}"],
  b: ["ข่าวเหมืองลับที่{R}เมื่อ {Y}รั่วไปถึง{N} ทูตของเขามาพร้อมคำขู่ ขอส่วนแบ่งเพื่อแลกกับการปิดปาก", "Word of the secret mine in {R}, dug since {Y}, has reached {N}. Their envoy arrives with a threat: a share of the take in return for silence."],
  ch: [{ l: ["แบ่งให้ แลกความสงบ", "Pay them off for peace"], fx: chsFxC(), run: (p) => { chsRel(p.n, 10); return ["ไมตรีกับ{N} +10", "Relations with {N} +10"]; } },
       { l: ["ปฏิเสธ ไม่มีเหมืองที่ไหน", "Refuse: there is no mine"], fx: { influence: -4 }, run: (p) => { chsRel(p.n, -25); delete S.cooldown["inv_" + p.n]; return ["{N}โกรธเคือง ไมตรี −25", "{N} is furious, relations −25"]; } },
       { l: ["เปิดเหมืองอย่างเป็นทางการ", "Open the mine officially"], fx: { legit: -2, trade: 3, central: 2 } }] });

chsDef("strangers", { y: [-1500, 1900],
  mk: () => { const tech = chsTechNext(); if (!tech) return null; const r = chsMyReg(chsCoast) || chsMyReg(); return r && { r, tech, v: MAP.coastal[r] ? 0 : 1, c: CHS_C(6, 15) }; }, own: true,
  ok: (p) => !!DATA.TECHS[p.tech] && canResearch(p.tech),
  t: [["เรือแปลกหน้าอับปางที่{R}", "Strange castaways at {R}"], ["กองคาราวานหลงทางที่{R}", "A lost caravan at {R}"]],
  b: [["เรือรูปร่างประหลาดอับปางนอกชายฝั่ง{R} ผู้รอดชีวิตพูดภาษาที่ไม่มีใครเข้าใจ แต่รู้วิชา{T}ที่ช่างของเรายังไม่เคยเห็น", "An oddly built ship wrecks off {R}. The survivors speak a language no one understands, but they know {T}, which our craftsmen have never seen."],
      ["กองคาราวานจากแดนไกลหลงทางมาถึง{R} ผู้คนผิวคล้ำแดดสวมผ้าโพกหัว พวกเขารู้วิชา{T}ที่ช่างของเรายังไม่เคยเห็น", "A caravan from distant lands loses its way and arrives in {R}. Its sun-darkened, turbaned travellers know {T}, which our craftsmen have never seen."]],
  ch: [{ l: ["เลี้ยงดูและให้สอนวิชา", "Host them and have them teach"], fx: chsFxC({ shock: 6 }), h: ["เรียนรู้{T}ได้ทันที", "Learn {T} at once"], run: (p) => { if (canResearch(p.tech)) { grantTech(p.tech); return ["ช่างของเราเรียนรู้{T}", "Our craftsmen learn {T}"]; } return null; } },
       { l: ["ให้ตั้งร้านค้าอยู่ในเมือง", "Let them settle as merchants"], fx: { trade: 4, cohesion: -2 } },
       { l: ["ส่งกลับไปทางที่มา", "Send them back the way they came"], fx: { stab: 1 } }] });

chsDef("rogue_general", { y: [-800, 1950], nb: true,
  mk: () => { const n = chsNb((q) => chsBig(q) || S.year < -300); return n && { n, nm: chsName() }; },
  t: ["แม่ทัพแปรพักตร์จาก{N}", "A general defects from {N}"],
  b: ["แม่ทัพ{NM}ทะเลาะกับราชสำนักของ{N} แล้วนำทหารหลายพันคนข้ามพรมแดนมาขอสวามิภักดิ์ต่อ{RU} พร้อมแผนที่ป้อมค่ายทั้งหมดของ{N}", "General {NM} has fallen out with the court of {N} and crosses the border with several thousand men to pledge loyalty to {RU}, bringing maps of every fort in {N}."],
  ch: [{ l: ["รับไว้ ให้คุมทัพชายแดน", "Accept him and give him the border command"], fx: { fac: { warriors: 4 } }, run: (p) => { chsRel(p.n, -25); return [chsLast("ทัพของแม่ทัพผู้แปรพักตร์", { mil: 0.1 }, 15, "ทหารผ่านศึกจากต่างแดน"), chsTx(["ไมตรีกับ{N} −25", ""], p)].join(" · "); } },
       { l: ["ส่งตัวแม่ทัพคืนแก่{N}", "Hand him back to {N}"], fx: { fac: { warriors: -4 } }, run: (p) => { chsRel(p.n, 20); return ["{N}ขอบคุณ ไมตรี +20", "{N} is grateful, relations +20"]; } },
       { l: ["รับแผนที่ แล้วให้เขาไปที่อื่น", "Take the maps, then send him elsewhere"], fx: { influence: -3, wisdom: 1 }, run: () => chsLast("แผนผังป้อมค่ายของข้าศึก", { defense: 0.06 }, 20, "รู้จุดอ่อนของเพื่อนบ้าน") }] });

chsDef("mercenaries", { y: [-300, 1950],
  mk: () => ({ nm: chsName(), c: CHS_C(8, 20), c2: CHS_C(4, 10), v: S.year < 1500 ? 0 : 1 }),
  t: ["กองทหารรับจ้างของ{NM}", "{NM}'s free company"],
  b: [["นักรบรับจ้างหลายร้อยคนจากเผ่าต่างๆ ภายใต้หัวหน้าชื่อ{NM} มาเสนอตัวรับใช้ใครก็ตามที่จ่ายด้วยทองและข้าว พวกเขาเชี่ยวชาญการรบในป่า", "Several hundred mercenaries of many tribes, led by a captain called {NM}, offer to serve whoever pays in gold and rice. They are masters of jungle fighting."],
      ["กองทหารรับจ้างพร้อมปืนไฟภายใต้กัปตัน{NM} เพิ่งหมดสัญญากับเจ้าเมืองท่าแห่งหนึ่ง และกำลังหานายจ้างใหม่", "A musket-armed free company under Captain {NM} has just finished a contract with a port lord and is looking for a new employer."]],
  ch: [{ l: ["จ้างทั้งกอง", "Hire the whole company"], fx: chsFxC({ fac: { warriors: -3 } }), run: () => chsLast("ทหารรับจ้าง", { mil: 0.12 }, 10, "ทหารอาชีพที่ซื้อด้วยเงิน") },
       { l: ["จ้างครึ่งเดียวไว้คุมชายแดน", "Hire half to guard the frontier"], fx: chsFxC2(), run: () => chsLast("ทหารรับจ้างรักษาด่าน", { mil: 0.05, defense: 0.05 }, 10, "กองทหารรับจ้างขนาดเล็ก") },
       { l: ["ไม่จ้าง", "Decline"], fx: { fac: { warriors: 2 } } }] });

chsDef("pirates", { y: [-200, 1900], own: true,
  mk: () => { const r = chsMyReg(chsCoast); return r && { r, nm: chsName(), c: CHS_C(6, 15), c2: CHS_C(5, 12), v: S.year < 1500 ? 0 : 1 }; },
  t: ["ราชินีโจรสลัด{NM}", "The pirate queen {NM}"],
  b: [["กองเรือโจรสลัดหลายสิบลำภายใต้หญิงชื่อ{NM} ปล้นเรือสินค้าหน้าท่า{R} นางส่งสาส์นมาว่าจะเลิกปล้นถ้าได้ค่าคุ้มครอง", "A pirate fleet of dozens of boats, led by a woman named {NM}, is plundering merchant ships off {R}. She sends word that the raids will stop for a protection fee."],
      ["กองเรือโจรสลัดติดปืนใหญ่ภายใต้ราชินีโจรสลัด{NM} ยึดเรือสินค้าหน้าท่า{R}ไปแล้วหลายลำ นางเสนอทางเลือก จ่ายค่าคุ้มครองหรือจ้างนางเสียเลย", "A cannon-armed pirate fleet under the pirate queen {NM} has already seized several merchantmen off {R}. She offers a choice: pay for protection, or hire her."]],
  ch: [{ l: ["จ่ายค่าคุ้มครอง", "Pay the protection fee"], fx: chsFxC({ legit: -2 }) },
       { l: ["ยกทัพเรือออกปราบ", "Send ships to crush her"], h: ["ได้หรือเสียขึ้นกับโชค", "Win or lose, it is a gamble"], fx: { weariness: 4 },
         run: (p) => { if (rng() < clamp(0.35 + S.player.alloc.army / 100 + (hasTech("junk") ? 0.1 : 0), 0.2, 0.8)) return fx({ legit: 5, trade: 3 }) + " · " + chsTx(["ปราบโจรสลัดได้", "The pirates are crushed"], p); chsRegPop(p.r, 0.94); return fx({ trade: -4, legit: -2 }) + " · " + chsTx(["ทัพเรือแตกพ่าย โจรสลัดปล้นหนักกว่าเดิม", "Our ships are beaten; the raids grow worse"], p); } },
       { l: ["จ้างนางเป็นแม่ทัพเรือ", "Hire her as admiral"], fx: chsFxC2({ legit: -1 }), run: () => chsLast("กองเรือของราชินีโจรสลัด", { trade: 0.06, defense: 0.03 }, 15, "อดีตโจรสลัดคุ้มกันเรือสินค้า"), then: ["pirate2", 10, 18] }] });
chsDef("pirate2", { deck: false, own: true,
  refresh: (p) => { const r = chsMine(p.r) ? p.r : chsMyReg(chsCoast); return r ? Object.assign({}, p, { r, c: CHS_C(5, 12), g: CHS_C(8, 20) }) : null; },
  t: ["แม่ทัพเรือ{NM}ขอเมืองท่า", "Admiral {NM} wants a port"],
  b: ["อดีตราชินีโจรสลัด{NM}รับใช้มาตั้งแต่ {Y} บัดนี้นางขอปกครอง{R}เป็นของตัวเอง ลูกเรือของนางภักดีต่อนางมากกว่าต่อ{RU}", "The former pirate queen {NM} has served since {Y}. Now she asks to rule {R} as her own; her crews are more loyal to her than to {RU}."],
  ch: [{ l: ["ให้นางเป็นเจ้าท่าภายใต้เรา", "Make her harbour lord under our crown"], fx: { trade: 6, legit: -2, central: -3 } },
       { l: ["ลอบจับนาง ยึดกองเรือ", "Arrest her and seize the fleet"], fx: chsFxG({ legit: -3 }), run: (p) => { if (rng() < 0.4) { chsRegPop(p.r, 0.95); return ["ลูกเรือหนีไปปล้นชายฝั่งแก้แค้น", "Her crews escape and raid the coast in revenge"]; } return ["ยึดกองเรือได้โดยไม่เสียเลือด", "The fleet is taken without bloodshed"]; } },
       { l: ["ให้บำนาญ ส่งนางกลับบ้านเกิด", "Pension her off home"], fx: chsFxC({ stab: 2 }) }] });

chsDef("society", { y: [300, 2030],
  mk: () => ({ f: chsPick(["scholars", "traders", "clergy", "warriors"].filter((k) => S.player.factions[k].p > 3)) || "elders", c: CHS_C(5, 12), v: S.year < 1850 ? 0 : 1 }),
  t: ["สมาคมลับในหมู่{F}", "A secret society among the {F}"],
  b: [["มีผู้พบตราประทับรูปดวงตาในวงกลมตามประตูบ้านของ{F}หลายคน สายลับรายงานว่าพวกเขาประชุมลับทุกคืนเดือนดับ สาบานจะ 'ชำระแผ่นดิน'", "An eye-in-a-circle seal has appeared on the doors of several {F}. Spies report secret meetings every new moon and an oath to 'cleanse the land'."],
      ["นักข่าวเปิดโปงสมาคมลับที่มีสมาชิกเป็น{F}ระดับสูงหลายร้อยคน พวกเขามีพิธีสาบานตนและรายชื่อคนที่ 'ต้องถูกแทนที่' ในรัฐบาล", "Journalists expose a secret society of several hundred senior {F}, with oaths and a list of officials who 'must be replaced'."]],
  ch: [{ l: ["สั่งยุบ จับแกนนำ", "Ban it and arrest the leaders"], fx: (p) => ({ stab: 2, central: 2, fac: { [p.f]: -7 } }) },
       { l: ["อุปถัมภ์อย่างลับๆ", "Patronise it in secret"], fx: chsFxC({ wisdom: 3, central: -3 }), then: ["society2", 8, 20] },
       { l: ["ส่งคนแทรกซึม", "Plant informers inside"], fx: { influence: -8, central: 3 } }] });
chsDef("society2", { deck: false,
  refresh: (p) => Object.assign({}, p, { nm: chsName() }),
  t: ["สมาคมดวงตาเรียกร้อง", "The society of the eye makes demands"],
  b: ["สมาคมลับที่{RU}อุปถัมภ์มาตั้งแต่ {Y} เติบโตจนสมาชิกอยู่ทุกกรมกอง บัดนี้พวกเขาเสนอให้{NM}สมาชิกคนสำคัญเป็นอัครมหาเสนาบดี", "The secret society patronised since {Y} now has members in every ministry. They propose {NM}, one of their own, as chief minister."],
  ch: [{ l: ["แต่งตั้ง{NM}", "Appoint {NM}"], fx: { central: 6, legit: -3 }, run: () => chsLast("เสนาบดีจากสมาคมลับ", { know: 0.05, stabT: -2 }, 20, "คนเก่งแต่มีนายสองคน") },
       { l: ["ปฏิเสธ ตัดความสัมพันธ์", "Refuse and cut ties"], fx: { stab: -4 }, run: () => { if (rng() < 0.4) { queueEvent("chs_ev", Object.assign(chsMk("plot") || { t: "plot" }, {})); return ["สมาชิกบางคนเริ่มคิดร้าย", "Some members begin to plot"]; } return null; } },
       { l: ["เปิดโปงต่อสาธารณะ", "Expose them publicly"], fx: { legit: 4, influence: -4, fac: { scholars: -6 } } }] });

chsDef("plot", { y: [-800, 2100],
  mk: () => ({ f: chsFac(), v: S.year < 1900 ? 0 : 1 }),
  t: ["แผนลอบสังหาร{RU}", "A plot against {RU}"],
  b: [["คนครัวในวังสารภาพว่าถูกจ้างให้ใส่ยาพิษในสำรับของ{RU} สาวไปถึงคนในกลุ่ม{F} แต่ยังไม่รู้ว่าใครเป็นตัวการ", "A palace cook confesses he was paid to poison the meals of {RU}. The trail leads to the {F}, but the mastermind is unknown."],
      ["ตำรวจจับมือปืนพร้อมปืนไรเฟิลได้บนดาดฟ้าตรงข้ามทำเนียบของ{RU} เขาสารภาพว่ารับเงินจากคนในกลุ่ม{F} แต่ไม่รู้ว่าใครเป็นตัวการ", "Police catch a gunman with a rifle on a rooftop facing {RU}'s residence. He confesses he was paid by someone among the {F}, but does not know who is behind it."]],
  ch: [{ l: ["สืบสวนอย่างรอบคอบ", "Investigate carefully"], fx: { influence: -8 }, run: () => (rng() < 0.75 ? fx({ legit: 4, stab: 2 }) + " · จับตัวการได้" : fx({ stab: -3 }) + " · ตัวการหลบหนี") },
       { l: ["กวาดล้างทั้งกลุ่ม", "Purge the whole faction"], fx: (p) => ({ central: 4, stab: -5, fac: { [p.f]: -12 } }) },
       { l: ["ไม่ใส่ใจ เพิ่มคนชิมอาหาร", "Shrug it off; add a food taster"], h: ["เสี่ยงต่อชีวิตผู้ปกครอง", "A risk to the ruler's life"], run: () => { if (rng() < 0.3) { const nm = rulerName(S.player.ruler); succession("death"); return `${nm}ถูกลอบสังหาร`; } return "แผนร้ายล้มเหลว"; } }] });

chsDef("scandal", { y: [-500, 2100],
  mk: () => { const k = chsKin(); return k && Object.assign(k, { v: S.year < 1900 ? 0 : 1 }); },
  ok: (p) => !!(S.player.dyn && S.player.dyn.family.some((m) => m.id === p.km)),
  t: ["เรื่องอื้อฉาวของ{K}", "The scandal of {K}"],
  b: [["{KR}ของผู้ปกครองชื่อ{K} ถูกจับได้ว่าลอบพบชายาของขุนนางใหญ่กลางดึก เรื่องลือไปทั้งตลาดก่อนรุ่งเช้า", "{K}, the ruler's {KR}, is caught meeting a great noble's wife at midnight. The whole market knows by dawn."],
      ["ภาพถ่ายของ{K} {KR}ของผู้นำ ขณะเมามายเล่นการพนันในบ่อนเถื่อน หลุดลงหนังสือพิมพ์ทุกฉบับ", "Photographs of {K}, the leader's {KR}, drunk at an illegal gambling den appear in every newspaper."]],
  ch: [{ l: ["ปิดข่าวให้เงียบ", "Hush it up"], fx: { influence: -8 } },
       { l: ["เนรเทศ{K}ออกนอกเมือง", "Exile {K}"], fx: { legit: 3, fac: { elders: -4 } }, run: (p) => { const D = S.player.dyn; if (D) { D.family = D.family.filter((m) => m.id !== p.km); if (D.heirId === p.km) D.heirId = null; } return null; } },
       { l: ["ไต่สวนอย่างเปิดเผย", "Hold an open hearing"], fx: { legit: 5, stab: -3 } }] });

chsDef("lost_city", { y: [-300, 2000], own: true,
  mk: () => { const r = chsMyReg(chsWild) || chsMyReg(); return r && { r, c: CHS_C(6, 15), k: chsKnow(10) }; },
  t: ["เมืองที่สาบสูญใน{R}", "A lost city in {R}"],
  b: ["พรานที่ตามรอยกวางลึกเข้าไปในป่าของ{R} พบกำแพงศิลาจมอยู่ใต้รากไม้ยักษ์ ปรางค์ยอดหักและจารึกอักษรที่ไม่มีใครอ่านออก ไม่มีตำนานใดพูดถึงเมืองนี้", "A hunter tracking deer deep in the forests of {R} finds stone walls swallowed by giant roots, broken towers and inscriptions no one can read. No legend speaks of this city."],
  ch: [{ l: ["ส่งผู้รู้ไปขุดค้นและอ่านจารึก", "Send scholars to dig and read the inscriptions"], fx: (p) => ({ treasury: -p.c, knowledge: p.k, wisdom: 2 }) },
       { l: ["ประกาศเป็นเมืองศักดิ์สิทธิ์ของบรรพชน", "Proclaim it a sacred city of the ancestors"], fx: { legit: 4, influence: 4, cohesion: 2 } },
       { l: ["ปล่อยให้ผีเฝ้าเมืองอยู่อย่างสงบ", "Leave the guardian spirits in peace"], fx: { fac: { mediums: 5 }, stab: 1 } }] });

chsDef("flying", { y: [800, 1900],
  mk: () => ({ nm: chsName(), c: CHS_C(6, 15), k: chsKnow(25) }),
  t: ["เครื่องบินของ{NM}ผู้บ้าบิ่น", "{NM}'s flying machine"],
  b: ["ช่างไม้ชื่อ{NM}ประดิษฐ์ปีกไม้ไผ่หุ้มผ้าไหมขนาดยักษ์ ประกาศว่าจะบินจากยอดเจดีย์ข้ามแม่น้ำต่อหน้า{RU} ทั้งเมืองหัวเราะเยาะ แต่ก็มารอดูกันแน่น", "A carpenter named {NM} has built giant wings of bamboo and silk and vows to fly from the top of a stupa across the river before {RU}. The town laughs, but turns out to watch."],
  ch: [{ l: ["ให้ทุนสร้างให้สำเร็จ", "Fund him to finish it"], fx: chsFxC(), h: ["สำเร็จราวหนึ่งในสี่", "About one chance in four"],
         run: (p) => { if (rng() < 0.25) { addDivergenceOnce("chs_flying", `${p.nm} ร่อนข้ามแม่น้ำได้สำเร็จ มนุษย์บินได้ก่อนโลกจริงหลายร้อยปี`); return fx({ knowledge: p.k, legit: 4, shock: 3 }) + " · " + chsTx(["เขาร่อนข้ามแม่น้ำได้จริง!", "He glides across the river!"], p); } return fx({ shock: 2 }) + " · " + chsTx(["ปีกหักกลางอากาศ เขารอดตายอย่างหวุดหวิด", "The wings snap in mid-air; he barely survives"], p); } },
       { l: ["ห้ามเสี่ยงชีวิต", "Forbid it as too dangerous"], fx: { stab: 1, fac: { elders: 2 } } },
       { l: ["จัดเป็นงานเทศกาลเก็บค่าดู", "Make it a festival and sell tickets"], fx: { trade: 3, stab: 2 } }] });

chsDef("heresy", { y: [-300, 2050],
  mk: () => ({ nm: chsName(), v: S.player.religion.base === "phi" ? 0 : 1 }),
  t: ["ลัทธินอกรีตของ{NM}", "The heresy of {NM}"],
  b: [["หมอผีหนุ่มชื่อ{NM}ประกาศว่าผีบรรพชนไม่ต้องการเครื่องเซ่นอีกต่อไป ชาวบ้านหลายหมู่บ้านเลิกเลี้ยงผีตามเขา หมอผีอาวุโสโกรธจัด", "A young medium named {NM} declares that the ancestors no longer want offerings. Several villages stop their rites, and the elder mediums are furious."],
      ["นักบวชชื่อ{NM}ตีความ{FA}ใหม่ว่าผู้ปกครองไม่ใช่ผู้ได้รับอาณัติจากเบื้องบน ศิษย์ของเขาเพิ่มขึ้นทุกวัน", "A cleric named {NM} reinterprets {FA}: the ruler holds no mandate from above. His following grows by the day."]],
  ch: [{ l: ["ยอมให้ถกเถียงอย่างเสรี", "Allow open debate"], fx: { wisdom: 3, cohesion: -4, fac: { clergy: -4, mediums: -3 } } },
       { l: ["เรียกประชุมสังคายนา", "Call a council to settle doctrine"], fx: { influence: -8, legit: 4, fac: { clergy: 4, mediums: 3 } } },
       { l: ["ปราบปรามผู้นอกรีต", "Persecute the heretics"], fx: { stab: -5, cohesion: -3, fac: { clergy: 6, mediums: 5 } } }] });

chsDef("migration", { y: [-1800, 2000], own: true,
  mk: () => { const r = chsMyReg(); const n = chsNb(); return r && { r, n: n || null, v: n ? 0 : 1 }; },
  t: ["ผู้อพยพหลั่งไหลมาที่{R}", "Migrants flood into {R}"],
  b: [["หนีความอดอยากและสงครามใน{N} ครอบครัวนับหมื่นแบกลูกจูงควายข้ามพรมแดนมาถึง{R} ขอที่ดินทำกิน", "Fleeing hunger and war in {N}, tens of thousands of families cross the border with their children and buffalo and reach {R}, begging for land."],
      ["ผู้คนนับหมื่นจากแดนไกลที่ไม่มีใครรู้จักเดินทางมาถึง{R} พูดภาษาแปลกหู ขอที่ดินทำกิน", "Tens of thousands of people from unknown distant lands arrive in {R}, speaking a strange tongue and begging for land."]],
  ch: [{ l: ["ให้ตั้งรกรากใน{R}", "Let them settle in {R}"], fx: { cohesion: -3, legit: 2 }, run: (p) => { const r = S.regions[p.r]; const src = p.n && polityRegions(p.n)[0]; if (src) mixEth(r, src.eth, r.pop * 0.15); r.pop *= 1.15; return ["ผู้คนในเมืองนี้ +15%", "Local population +15%"]; } },
       { l: ["เกณฑ์ผู้ชายเป็นทหารชายแดน", "Draft the men as frontier soldiers"], fx: { cohesion: -2 }, run: () => chsLast("กองทหารผู้อพยพ", { mil: 0.06 }, 15, "ทหารที่ไม่มีบ้านให้กลับ") },
       { l: ["ปิดพรมแดน ไม่รับ", "Close the border"], fx: { legit: -1, cohesion: 1 }, run: (p) => { if (p.n) chsRel(p.n, -8); return null; } }] });

chsDef("eclipse", { y: [-2000, 1900],
  mk: () => ({ v: S.year < 1500 ? 0 : 1 }),
  t: ["สุริยุปราคาซ้อนสองครั้ง", "Twin eclipses"],
  b: ["ภายในปีเดียวมีสุริยุปราคาเต็มดวงสองครั้ง ฟ้ามืดกลางวัน ไก่ขันผิดเวลา ผู้คนตีเกราะเคาะกะลาไล่ราหู ลือกันว่าฟ้ากำลังจะเปลี่ยนผู้ปกครอง", "Two total eclipses in one year: the sky goes dark at noon, cocks crow at the wrong hour, and people beat pots to drive off Rahu. Rumour says heaven is about to change the ruler."],
  ch: [{ l: ["ทำพิธีใหญ่ปัดเป่า", "Hold great rites to ward it off"], fx: { influence: -6, stab: 4 } },
       { if: () => hasTech("script"), l: ["ให้โหรอธิบายว่าเป็นเรื่องธรรมชาติ", "Have the astronomers explain it as nature"], fx: { wisdom: 3, stab: 1, fac: { mediums: -3 } } },
       { l: ["ประกาศว่าฟ้าเลือกผู้ปกครองซ้ำ", "Proclaim that heaven has chosen the ruler again"], fx: { legit: 6, stab: -2, fac: { scholars: -4 } } }] });

chsDef("nb_civil", { y: [-300, 2100], nb: true,
  mk: () => { const n = chsNb((q, id) => chsBig(q) && polityRegions(id).length >= 3 && chsDynOk(q)); return n && { n, c: CHS_C(6, 15), nm: chsName(), v: S.year < 1900 ? 0 : 1 }; },
  ok: (p) => chsDynOk(S.polities[p.n]),
  t: ["สงครามกลางเมืองใน{N}", "Civil war in {N}"],
  b: [["เจ้าชาย{NM}แห่ง{N}ลุกขึ้นแย่งราชบัลลังก์ แผ่นดินแตกเป็นสองฝ่าย ทั้งสองส่งทูตมาขอความช่วยเหลือจาก{NA}", "Prince {NM} of {N} rises to seize the throne and the land splits in two. Both sides send envoys asking {NA} for help."],
      ["นายพล{NM}แห่ง{N}ก่อกบฏยึดภาคหนึ่งของประเทศ แผ่นดินแตกเป็นสองฝ่าย ทั้งสองส่งทูตมาขอความช่วยเหลือจาก{NA}", "General {NM} of {N} rebels and seizes part of the country, which splits in two. Both sides send envoys asking {NA} for help."]],
  ch: [{ l: ["หนุนฝ่ายกบฏ", "Back the rebels"], fx: chsFxC(), h: ["ถ้าชนะ {N} จะแตกเป็นสองรัฐ", "If they win, {N} breaks in two"],
         run: (p) => { const nm0 = au21_pname(p.n); if (rng() < 0.55) { const res = chsSplit(p.n, { rel: 55 }); if (res) { chs().stats.split++; log(`ฝ่ายกบฏที่${S.nation}หนุนตั้ง${S.polities[res.id].name}แยกจาก${nm0}`, "world"); return `ฝ่ายกบฏชนะ ตั้ง${S.polities[res.id].name}เป็นมิตรกับเรา`; } } chsRel(p.n, -25); return `ฝ่ายกบฏแพ้ ${nm0}รู้ว่าเราหนุนหลัง ไมตรี −25`; } },
       { l: ["หนุนรัฐบาลเดิม", "Back the old government"], fx: chsFxC(), run: (p) => { chsRel(p.n, 25); return ["{N}ไม่ลืมบุญคุณ ไมตรี +25", "{N} will not forget, relations +25"]; } },
       { l: ["วางตัวเป็นกลาง", "Stay neutral"], run: (p) => { if (rng() < 0.3) { const nm0 = au21_pname(p.n), res = chsSplit(p.n); if (res) { chs().stats.split++; return `${nm0}แตกเป็นสองรัฐ เกิด${S.polities[res.id].name}`; } } return ["ฝ่ายเดิมปราบกบฏได้", "The old regime puts down the revolt"]; } }] });

chsDef("boom", { y: [-500, 2100], own: true,
  mk: () => { const r = chsMyReg((x) => x.id !== S.player.capital) || chsMyReg(); return r && { r, x: chsPick(REG[r].res.filter((k) => DATA.RES[k])) || null, c: CHS_C(6, 15), g: CHS_C(6, 15) }; },
  t: ["{R}กลายเป็นเมืองเฟื่องฟู", "{R} becomes a boom town"],
  b: ["ไม่มีใครรู้ว่าเริ่มจากอะไร แต่จู่ๆ {R}ก็กลายเป็นที่ที่ใครๆ อยากไป ตลาดเปิดยันดึก บ้านเรือนผุดขึ้นทุกสัปดาห์ ค่าเช่าแพงขึ้นสามเท่า", "No one knows how it started, but suddenly {R} is where everyone wants to be: markets open late into the night, new houses go up every week, rents triple."],
  ch: [{ l: ["ลงทุนสร้างถนนและตลาด", "Invest in roads and markets"], fx: chsFxC({ trade: 4 }), run: (p) => { chsRegPop(p.r, 1.1); return ["ผู้คนในเมืองนี้ +10%", "Local population +10%"]; } },
       { l: ["เก็บภาษีพิเศษ", "Levy a special tax"], fx: chsFxG(), run: (p) => { chsRegLoy(p.r, -8); return ["ภักดีของเมืองนี้ −8", "Local loyalty −8"]; } },
       { l: ["ปล่อยให้โตเอง", "Let it grow on its own"], fx: { fac: { traders: 4 }, trade: 1 } }] });

chsDef("fire", { y: [-500, 2000],
  mk: () => ({ r: S.player.capital, c: CHS_C(10, 25), c2: CHS_C(3, 8), v: S.year < 1800 ? 0 : 1 }), own: true,
  t: ["ไฟไหม้ใหญ่ที่{R}", "The great fire of {R}"],
  b: [["ไฟเริ่มจากโรงครัวแห่งหนึ่งแล้วลามไปตามหลังคาจากทั้งคืน เมื่อรุ่งเช้า{R}ครึ่งเมืองเหลือแต่เถ้าถ่าน ผู้คนนับพันไร้ที่อยู่", "The fire starts in a kitchen and races across the thatched roofs all night. By morning half of {R} is ash and thousands are homeless."],
      ["ไฟเริ่มจากโกดังสินค้าแล้วลามไปตามตึกแถวไม้ทั้งคืน รถดับเพลิงเข้าไม่ถึงตรอกแคบ เมื่อรุ่งเช้าย่านเก่าของ{R}เหลือแต่เถ้าถ่าน ผู้คนนับหมื่นไร้ที่อยู่", "The fire starts in a warehouse and races through the wooden shophouses all night; fire engines cannot reach the narrow lanes. By morning the old quarter of {R} is ash and tens of thousands are homeless."]],
  ch: [{ l: ["สร้างใหม่ให้ยิ่งใหญ่กว่าเดิม", "Rebuild grander than before"], fx: chsFxC({ legit: 5, cohesion: 2 }) },
       { l: ["ซ่อมพอให้อยู่ได้", "Patch it up enough to live in"], fx: chsFxC2({ stab: 1 }), run: (p) => { chsRegPop(p.r, 0.97); return null; } },
       { l: ["โทษพวกคนต่างถิ่นว่าลอบวางเพลิง", "Blame the foreigners for arson"], fx: { cohesion: -5, stab: 3, trade: -2 }, run: (p) => { chsRegPop(p.r, 0.96); return null; } }] });

chsDef("cursed", { y: [-1000, 1950], own: true,
  mk: () => { const r = chsMyReg(); return r && { r, g: CHS_C(15, 40) }; },
  t: ["ขุมทรัพย์ต้องสาปที่{R}", "The cursed hoard of {R}"],
  b: ["ชาวบ้านขุดบ่อน้ำใน{R}เจอไหโบราณบรรจุทองและเครื่องประดับ ฝาไหมีจารึกเตือนว่าผู้ใดเอาไปจะพบความวิบัติ หมอผีไม่ยอมเข้าใกล้", "Villagers digging a well in {R} find ancient jars full of gold and jewellery. The lids bear a warning that whoever takes it will be ruined. The mediums will not go near."],
  ch: [{ l: ["เก็บเข้าท้องพระคลัง", "Take it into the treasury"], fx: chsFxG({ fac: { mediums: -4 } }), then: ["curse2", 5, 15] },
       { l: ["ถวายวัดและศาลเจ้า", "Give it to the temples and shrines"], fx: { legit: 4, influence: 6 } },
       { l: ["ฝังคืนที่เดิม", "Bury it again"], fx: { fac: { mediums: 6 }, stab: 1 } }] });
chsDef("curse2", { deck: false,
  refresh: (p) => Object.assign({}, p, { c: Math.round(CHS_C(8, 20)) }),
  t: ["คำสาปของไหทองคำ", "The curse of the golden jars"],
  b: ["นับแต่เก็บทองต้องสาปเข้าคลังเมื่อ {Y} เกิดเรื่องร้ายไม่หยุด {RU}ล้มป่วย ช้างหลวงตายสามเชือก หมอผีทุกคนชี้ไปที่ทองนั้น", "Since the cursed gold entered the treasury in {Y}, misfortune has not stopped: {RU} has fallen ill and three royal elephants have died. Every medium points to the gold."],
  ch: [{ l: ["คืนทองให้ศาลเจ้า", "Return the gold to the shrines"], fx: chsFxC({ legit: 3, fac: { mediums: 5 } }) },
       { l: ["ทำพิธีถอนคำสาป", "Hold a rite to lift the curse"], fx: { influence: -10, stab: 2 } },
       { l: ["ไม่เชื่อเรื่องงมงาย", "Dismiss it as superstition"], fx: { popPct: -2, stab: -3, wisdom: 1 } }] });

chsDef("inventor", { y: [-500, 1950],
  mk: () => { const tech = chsTechNext(); return tech && { tech, nm: chsName(), c: CHS_C(6, 15), k: chsKnow(12) }; },
  ok: (p) => !!DATA.TECHS[p.tech],
  t: ["นักประดิษฐ์{NM}", "{NM} the inventor"],
  b: ["{NM} ช่างหนุ่มจากตลาดล่าง อ้างว่าคิดเรื่อง{T}ได้เองโดยไม่มีใครสอน ผู้รู้ในราชสำนักหัวเราะเยาะ แต่ภาพร่างของเขาก็ดูน่าทึ่ง", "{NM}, a young artisan from the lower market, claims to have worked out {T} alone, untaught. The court scholars laugh, yet his sketches are astonishing."],
  ch: [{ l: ["ให้ทุนเต็มที่", "Fund him fully"], fx: chsFxC(), h: ["อาจคิด{T}สำเร็จทันที", "He may complete {T} at once"], run: (p) => { if (canResearch(p.tech) && rng() < 0.5) { grantTech(p.tech); return ["เขาทำสำเร็จจริง!", "He really does it!"]; } return fx({ knowledge: p.k }) + " · " + chsTx(["ยังไม่สำเร็จ แต่ได้ความรู้มาก", "No success yet, but much is learned"], p); } },
       { l: ["ตั้งเป็นช่างหลวง", "Make him a royal engineer"], fx: { influence: -4 }, run: () => chsLast("ช่างหลวงผู้ล้ำยุค", { know: 0.08 }, 20, "นักประดิษฐ์ประจำราชสำนัก") },
       { l: ["ไล่กลับไป", "Send him away"], fx: { fac: { elders: 2 } } }] });

chsDef("poet", { y: [-300, 2050],
  mk: () => ({ nm: chsName(), c: CHS_C(4, 10) }),
  t: ["มหากาพย์ของ{NM}", "The epic of {NM}"],
  b: ["กวีชื่อ{NM}แต่งกลอนยาวเล่าความเป็นมาของ{NA} ตั้งแต่บรรพชนจนถึงรัชกาล{RU} ผู้คนท่องจำกันทั่วเมือง แต่บางบทก็เสียดสีขุนนางอย่างเจ็บแสบ", "A poet named {NM} has composed a long epic of {NA}, from the ancestors to the reign of {RU}. People across the land recite it by heart, though some verses mock the nobles cruelly."],
  ch: [{ l: ["ยกย่องเป็นกวีหลวง", "Make him court poet"], fx: chsFxC({ cohesion: 4, legit: 3 }), then: ["poet2", 20, 40] },
       { l: ["ตัดบทเสียดสีออก", "Cut the satirical verses"], fx: { stab: 2, fac: { scholars: -6 } } },
       { l: ["ปล่อยให้ร้องกันไป", "Let them sing"], fx: { fac: { farmers: 3 }, wisdom: 1 } }] });
chsDef("poet2", { deck: false,
  refresh: (p) => Object.assign({}, p, { c: CHS_C(5, 12) }),
  t: ["มหากาพย์ของ{NM}กลายเป็นตำนาน", "{NM}'s epic becomes legend"],
  b: ["มหากาพย์ที่{NM}แต่งไว้เมื่อ {Y} กลายเป็นเรื่องที่เด็กทุกคนรู้จัก คณะละครเดินสายเล่นทั่วแผ่นดิน และต่างเมืองก็เริ่มแปลไปอ่าน", "The epic {NM} wrote in {Y} is now known to every child. Troupes perform it across the land, and foreign cities have begun to translate it."],
  ch: [{ l: ["อุปถัมภ์คณะละครหลวง", "Sponsor a royal troupe"], fx: chsFxC({ cohesion: 6 }) },
       { l: ["ส่งไปแสดงต่างแดน", "Send it abroad"], fx: { trade: 3, influence: 5 } }] });

chsDef("festival", { y: [-1000, 2100],
  mk: () => ({ v: S.year >= 1900 ? 2 : rng() < 0.5 ? 0 : 1, c: CHS_C(4, 10), g: CHS_C(4, 10) }),
  t: [["บั้งไฟคลั่ง", "Rocket-festival fever"], ["แข่งเรือคลั่ง", "Boat-race fever"], ["ฟุตบอลคลั่ง", "Football fever"]],
  b: [["หมู่บ้านต่างๆ แข่งกันจุดบั้งไฟให้สูงที่สุด บางลูกยาวกว่าเรือ ชาวนาทิ้งนาไปตัดไม้ไผ่ทำบั้งไฟ บ้านไฟไหม้ไปแล้วสามหลัง", "Villages compete to fire the highest rocket; some are longer than boats. Farmers abandon their fields to cut bamboo, and three houses have already burned down."],
      ["การแข่งเรือยาวกลายเป็นเรื่องใหญ่ที่สุดของแผ่นดิน เมืองต่างๆ ทุ่มทั้งเงินและฝีพายเพื่อชิงถ้วยของ{RU} มีการพนันกันมโหฬาร", "Long-boat racing has become the biggest thing in the land. Towns pour money and rowers into winning {RU}'s cup, and the betting is enormous."],
      ["ฟุตบอลระบาดไปทั่วทุกตรอก ทีมประจำเมืองมีแฟนเป็นแสน ข้าราชการแอบหนีงานไปดูบอล", "Football has swept every alley. Each city's team has hundreds of thousands of fans, and officials sneak away from work to watch."]],
  ch: [{ l: ["อุปถัมภ์อย่างเป็นทางการ", "Sponsor it officially"], fx: chsFxC({ stab: 3, fac: { farmers: 4 } }) },
       { l: ["สั่งห้าม เสียการงาน", "Ban it as a waste of work"], fx: { stab: -2, central: 2, fac: { farmers: -4 } } },
       { l: ["เก็บภาษีการพนัน", "Tax the betting"], fx: chsFxG({ fac: { farmers: -3 } }) }] });

chsDef("talking", { y: [-1500, 1950], own: true,
  mk: () => { const r = chsMyReg(); return r && { r, v: S.year < 1000 ? 0 : 1, c: CHS_C(3, 8) }; },
  t: [["ควายพูดได้ที่{R}", "The talking buffalo of {R}"], ["นกแก้วพยากรณ์ที่{R}", "The prophetic parrot of {R}"]],
  b: [["ชาวบ้านใน{R}สาบานว่าควายตัวหนึ่งพูดภาษาคนได้ และทำนายว่าปีหน้าฝนจะดี คนแห่ไปฟังวันละหลายร้อย", "Villagers in {R} swear a buffalo speaks like a person and has foretold good rains next year. Hundreds come to listen each day."],
      ["นกแก้วตัวหนึ่งใน{R}ทำนายราคาข้าวได้แม่นทุกครั้ง พ่อค้าจ่ายเงินก้อนโตเพื่อฟังคำทำนาย เจ้าของนกรวยไม่รู้เรื่อง", "A parrot in {R} predicts the price of rice correctly every time. Merchants pay handsomely to hear it, and its owner is getting rich."]],
  ch: [{ l: ["ส่งคนไปพิสูจน์ความจริง", "Send someone to expose the trick"], fx: { wisdom: 2, fac: { mediums: -3 } } },
       { l: ["ยกย่องเป็นสัตว์ศักดิ์สิทธิ์", "Hail it as a sacred animal"], fx: { influence: 6, wisdom: -2 } },
       { l: ["ซื้อเข้าวังเป็นของเล่นหลวง", "Buy it for the palace"], fx: chsFxC({ legit: 2 }) }] });

chsDef("comet", { y: [-1500, 2100],
  mk: () => ({ nm: chsName() }),
  t: ["ดาวหางกับลัทธิสิ้นโลก", "The comet and the doomsday cult"],
  b: ["ดาวหางหางยาวพาดครึ่งฟ้าอยู่หลายเดือน {NM}ผู้นำลัทธิใหม่ประกาศว่าโลกจะแตกเมื่อดาวหางหายไป สาวกขายบ้านขายนาเตรียมตัวตาย", "A long-tailed comet spans half the sky for months. {NM}, leader of a new cult, announces that the world will end when it fades. Followers sell their houses and fields to prepare."],
  ch: [{ l: ["ให้ผู้รู้ปลอบขวัญประชาชน", "Have the learned calm the people"], fx: { influence: -3, wisdom: 2, stab: 2 } },
       { l: ["ปล่อยให้ผ่านไปเอง", "Let it pass on its own"], fx: { stab: -4 } },
       { l: ["ประกาศว่าดาวหางคือธงชัยของ{RU}", "Declare the comet {RU}'s banner of victory"], fx: { legit: 5, fac: { scholars: -5 } } }] });

chsDef("viral", { y: [2005, 2100],
  mk: () => ({ c: CHS_C(3, 50) }),
  t: ["ท่าเต้นไวรัล", "The viral dance"],
  b: ["คลิปชาวนาใน{CAP}เต้นท่าแปลกประหลาดกลางนามียอดชมพันล้านครั้งทั่วโลก นักท่องเที่ยวแห่มาถ่ายคลิปเลียนแบบจนถนนติด", "A clip of farmers near {CAP} doing a bizarre dance in the paddies reaches a billion views worldwide. Tourists pour in to copy it and the roads jam."],
  ch: [{ l: ["ทำเป็นแคมเปญท่องเที่ยว", "Turn it into a tourism campaign"], fx: chsFxC({ trade: 4, influence: 4 }) },
       { l: ["ออกกฎคุมนักท่องเที่ยว", "Regulate the tourists"], fx: { central: 2, stab: 1 } },
       { l: ["ไม่ต้องทำอะไร", "Do nothing"], fx: { fac: { farmers: 2 } } }] });

chsDef("bubble", { y: [1680, 2100],
  mk: () => ({ v: S.year < 1900 ? 0 : S.year < 2010 ? 1 : 2, g: CHS_C(10, 40) }),
  t: [["ฟองสบู่หุ้นบริษัทเดินเรือ", "The shipping-company bubble"], ["ฟองสบู่หุ้นเทคโนโลยี", "The tech-stock bubble"], ["ฟองสบู่เหรียญดิจิทัล", "The digital-coin bubble"]],
  b: [["หุ้นของบริษัทที่อ้างว่าจะผูกขาดการค้าเครื่องเทศแดนไกล ราคาขึ้นสิบเท่าในหนึ่งปี ขุนนางและแม่ค้าต่างกู้เงินมาซื้อ", "Shares in a company promising a monopoly on distant spice trades rise tenfold in a year. Nobles and market women alike borrow to buy."],
      ["หุ้นบริษัทที่ยังไม่เคยมีกำไรพุ่งขึ้นทุกวัน คนขับรถรับจ้างคุยกันเรื่องหุ้นทั้งเมือง ธนาคารปล่อยกู้ไม่อั้น", "Shares in companies that have never made a profit climb every day. Taxi drivers talk stocks all over town and banks lend without limit."],
      ["เหรียญดิจิทัลที่ตั้งชื่อตามควายตัวหนึ่ง ราคาขึ้นพันเท่าในสามเดือน วัยรุ่นทั้งประเทศเทหมดหน้าตัก", "A digital coin named after a buffalo rises a thousandfold in three months. Young people across the country bet everything on it."]],
  ch: [{ l: ["ปล่อยให้โต เก็บภาษีกำไร", "Let it run and tax the gains"], fx: chsFxG(), then: ["crash2", 3, 10] },
       { l: ["คุมเข้มก่อนแตก", "Clamp down before it bursts"], fx: { stab: -3, fac: { traders: -6 }, central: 2 } },
       { l: ["เตือนประชาชนแต่ไม่ห้าม", "Warn the public but don't ban it"], fx: { influence: -3, wisdom: 1 } }] });
chsDef("crash2", { deck: false,
  refresh: (p) => Object.assign({}, p, { c: CHS_C(12, 40) }),
  t: ["ฟองสบู่แตก", "The bubble bursts"],
  b: ["ฟองสบู่ที่โตมาตั้งแต่ {Y} แตกในชั่วข้ามคืน ราคาเหลือไม่ถึงหนึ่งในสิบ คนล้มละลายทั่วเมือง ฝูงชนล้อมคลังหลวงเรียกร้องให้ช่วย", "The bubble that has grown since {Y} bursts overnight; prices fall to a tenth. Ruin spreads through the city and crowds surround the treasury demanding help."],
  ch: [{ l: ["ใช้คลังหลวงอุ้ม", "Bail them out from the treasury"], fx: chsFxC({ stab: 3 }) },
       { l: ["ปล่อยให้ล้มไปตามกลไก", "Let them fail"], fx: { stab: -8, legit: -3, trade: -4 } },
       { l: ["โทษพ่อค้าต่างชาติ", "Blame foreign traders"], fx: { cohesion: -4, stab: 2, trade: -3 } }] });

chsDef("ufo", { y: [1947, 2100],
  mk: () => { const r = chsMyReg(); return r && { r, c: CHS_C(4, 50), k: chsKnow(5) }; }, own: true,
  t: ["จานบินเหนือ{R}", "UFOs over {R}"],
  b: ["ชาวบ้านหลายร้อยคนใน{R}เห็นแสงประหลาดลอยนิ่งกลางฟ้าแล้วพุ่งหายไปในพริบตา คลิปแพร่ไปทั่วโลก บางคนอ้างว่าถูกพาขึ้นยาน", "Hundreds in {R} see strange lights hover, then vanish in a blink. The videos spread worldwide, and some claim they were taken aboard."],
  ch: [{ l: ["ตั้งคณะกรรมการสอบสวน", "Set up an investigation"], fx: (p) => ({ treasury: -p.c, wisdom: 2, knowledge: p.k }) },
       { l: ["ปิดข่าว บอกว่าเป็นบอลลูน", "Cover it up as weather balloons"], fx: { influence: -4, legit: -1 } },
       { l: ["จัดเทศกาลมนุษย์ต่างดาว", "Throw an alien festival"], fx: { trade: 3, stab: 2 } }] });

chsDef("celebrity", { y: [1950, 2100],
  mk: () => ({ nm: chsName() }),
  t: ["ดาราลงการเมือง", "A star enters politics"],
  b: ["{NM} ดาราภาพยนตร์ที่คนทั้งประเทศรัก ประกาศตั้งพรรคการเมือง นโยบายมีข้อเดียวคือ 'ทุกคนต้องมีความสุข' โพลล่าสุดนำทุกพรรค", "{NM}, the nation's beloved film star, launches a party whose only policy is 'everyone must be happy'. The latest polls put it ahead of every other party."],
  ch: [{ l: ["จับมือร่วมรัฐบาล", "Bring the star into government"], fx: { legit: 4, stab: -3, influence: 3 } },
       { l: ["ต่อต้านอย่างเปิดเผย", "Oppose openly"], fx: { legit: -2, stab: 2 } },
       { l: ["ให้เป็นทูตวัฒนธรรม", "Make the star a cultural ambassador"], fx: { influence: 4, trade: 2, central: -2 } }] });

chsDef("deepfake", { y: [2018, 2100],
  mk: () => ({ c: CHS_C(3, 50) }),
  t: ["คลิปปลอมของ{RU}", "The deepfake of {RU}"],
  b: ["คลิปที่ดูเหมือนจริงทุกประการแสดงภาพ{RU}ประกาศขายแผ่นดินให้ต่างชาติ แพร่ไปสิบล้านครั้งก่อนจะมีใครรู้ว่าเป็นของปลอมที่ AI สร้าง", "A flawless clip shows {RU} announcing the sale of the country to foreigners. It is shared ten million times before anyone realises an AI made it."],
  ch: [{ l: ["ออกกฎหมายตรวจสอบข่าวปลอม", "Pass a fact-checking law"], fx: chsFxC({ central: 3, wisdom: 2 }) },
       { l: ["ตอบโต้ด้วยแคมเปญความจริง", "Answer with a truth campaign"], fx: { influence: -6, legit: 2 } },
       { l: ["เพิกเฉย", "Ignore it"], fx: { legit: -5 } }] });

chsDef("ai_laws", { y: [2026, 2100],
  mk: () => ({ c: CHS_C(4, 80), k: chsKnow(10) }),
  t: ["AI ร่างกฎหมาย", "An AI that drafts laws"],
  b: ["ระบบ AI ที่นักศึกษากลุ่มหนึ่งสร้าง ร่างกฎหมายงบประมาณทั้งฉบับได้ในคืนเดียว อ่านแล้วดีกว่าที่สภาร่างมาสามปี ส.ส. ครึ่งสภาโกรธ อีกครึ่งอยากใช้", "An AI built by a group of students drafts the entire budget bill in one night, and it reads better than what parliament produced in three years. Half the house is furious; the other half wants to use it."],
  ch: [{ l: ["ใช้ร่างกฎหมายทุกฉบับ", "Use it for every bill"], fx: { central: 6, wisdom: 3, shock: 5, legit: -3 } },
       { l: ["ทดลองเฉพาะกระทรวงเดียว", "Pilot it in one ministry"], fx: (p) => ({ treasury: -p.c, knowledge: p.k }) },
       { l: ["ห้ามใช้ในงานนิติบัญญัติ", "Ban it from lawmaking"], fx: { stab: 2, fac: { scholars: -6 } } }] });

chsDef("healer", { y: [-1500, 1940],
  mk: () => ({ nm: chsName(), c: CHS_C(4, 10) }),
  t: ["ยาวิเศษของหมอ{NM}", "Healer {NM}'s miracle cure"],
  b: ["หมอยาจากป่าลึกชื่อ{NM}อ้างว่ามียาต้มที่รักษาไข้ป่าได้ทุกชนิด ผู้ป่วยหลายคนหายจริง แต่ก็มีคนตายหลังกินยาด้วย", "A forest healer named {NM} claims a brew that cures every jungle fever. Some patients truly recover, but some die after drinking it."],
  ch: [{ l: ["ทดลองยาอย่างจริงจัง", "Test the cure properly"], fx: chsFxC(), h: ["อาจได้ตำรับยาลดโรคระบาด", "May yield a recipe against epidemics"],
         run: () => (rng() < 0.45 ? chsLast("ตำรับยาหมอป่า", { epidemic: 0.8 }, 40, "ยาต้มที่ได้ผลจริง") : chsTx(["ยาไม่ได้ผล เป็นแค่ยาหลอก", "The cure is a sham"], {})) },
       { l: ["ห้ามขาย", "Ban it"], fx: { wisdom: 1, fac: { mediums: -2 } } },
       { l: ["ปล่อยให้ชาวบ้านเลือกเอง", "Let people decide for themselves"], fx: { fac: { farmers: 2 } } }] });

chsDef("bandit", { y: [-800, 1960], own: true,
  mk: () => { const r = chsMyReg(chsWild) || chsMyReg(); return r && { r, nm: chsName(), c: CHS_C(5, 12), c2: CHS_C(3, 8) }; },
  t: ["เสือ{NM}แห่ง{R}", "{NM}, bandit king of {R}"],
  b: ["ชุมโจรของเสือ{NM}ซ่องสุมอยู่ในป่าเขาของ{R} ปล้นคนรวยแจกคนจน ชาวบ้านแอบส่งข้าวให้ ข้าหลวงจับไม่ได้มาหลายปี", "The gang of {NM} haunts the hills of {R}, robbing the rich and feeding the poor. Villagers secretly send them rice, and officials have failed to catch them for years."],
  ch: [{ l: ["นิรโทษกรรม รับเข้ากองทัพ", "Amnesty: enlist them"], fx: { legit: -2 }, run: (p) => { chsRegLoy(p.r, 6); return chsLast("ทหารพรานจากชุมโจร", { mil: 0.06 }, 15, "อดีตโจรผู้ชำนาญป่า"); } },
       { l: ["ส่งทหารไปปราบ", "Send troops to hunt them"], fx: chsFxC(), run: (p) => { if (rng() < 0.6) { chsRegLoy(p.r, 8); return fx({ legit: 4 }) + " · " + chsTx(["จับเสือ{NM}ได้", "{NM} is caught"], p); } chsRegLoy(p.r, -10); return chsTx(["ทหารหลงป่า เสือ{NM}ยังลอยนวล ภักดี −10", "The troops get lost; {NM} remains free, loyalty −10"], p); } },
       { l: ["จ่ายเงินให้ย้ายไปที่อื่น", "Pay them to move on"], fx: chsFxC2({ stab: 2 }) }] });

chsDef("river", { y: [-2000, 1900], own: true,
  mk: () => { const r = chsMyReg((x) => !["mountain", "highland", "desert"].includes(REG[x.id].terrain)) || chsMyReg(); return r && { r, c: CHS_C(6, 15), c2: CHS_C(2, 6) }; },
  t: ["แม่น้ำเปลี่ยนทางที่{R}", "The river shifts course at {R}"],
  b: ["หลังน้ำหลากใหญ่ แม่น้ำที่ไหลผ่าน{R}มาหลายร้อยปีเปลี่ยนไปไหลทางใหม่ เมืองเดิมกลายเป็นเมืองแห้ง ขณะที่ทุ่งรกร้างกลายเป็นที่ชุ่มน้ำ", "After a great flood, the river that has passed {R} for centuries carves a new course. The old town is left dry while a wasteland becomes rich wetland."],
  ch: [{ l: ["ขุดคลองดึงน้ำกลับมา", "Dig canals to bring the water back"], fx: chsFxC(), run: (p) => { chsRegPop(p.r, 1.06); chsRegLoy(p.r, 5); return null; } },
       { l: ["ย้ายเมืองตามแม่น้ำ", "Move the town to follow the river"], fx: chsFxC2({ stab: -2 }), run: (p) => { chsRegPop(p.r, 1.03); return null; } },
       { l: ["ทำพิธีขอขมาผีน้ำ", "Make amends to the river spirits"], fx: { influence: -4, fac: { mediums: 4 } }, run: (p) => { chsRegPop(p.r, 0.97); return null; } }] });

chsDef("sea_monster", { y: [-1500, 1950], own: true,
  mk: () => { const r = chsMyReg(chsCoast); return r && { r }; },
  t: ["ปลายักษ์นอกฝั่ง{R}", "The sea giant off {R}"],
  b: ["ชาวประมงใน{R}เห็นปลายักษ์ยาวกว่าเรือสามลำโผล่ขึ้นพ่นน้ำ เรือหาปลาไม่กล้าออกทะเลมาครึ่งเดือนแล้ว", "Fishermen of {R} see a giant fish longer than three boats surface and spout water. No boat has dared put to sea for half a month."],
  ch: [{ l: ["ระดมเรือออกจับ", "Gather boats to hunt it"], fx: { fac: { warriors: 3 } }, run: () => (rng() < 0.5 ? fx({ trade: 3, legit: 2 }) + " · จับได้ น้ำมันปลาขายได้ทั้งปี" : fx({ stab: -2 }) + " · เรือล่มไปสองลำ") },
       { l: ["บวงสรวงเจ้าแม่ทะเล", "Make offerings to the sea goddess"], fx: { influence: -4, fac: { mediums: 4 }, stab: 2 } },
       { l: ["รอให้มันไปเอง", "Wait for it to leave"], fx: { trade: -3 } }] });

chsDef("princess", { y: [-500, 1950], nb: true,
  mk: () => { const n = chsNb((q) => chsBig(q)); return n && { n, nm: chsName(), c: CHS_C(5, 12) }; },
  t: ["เจ้าหญิงลี้ภัยจาก{N}", "A princess flees {N}"],
  b: ["เจ้าหญิง{NM}แห่ง{N}หนีการรัฐประหารพร้อมโอรสน้อยและหีบอัญมณี มาขอลี้ภัยกับ{RU} ราชสำนักใหม่ของ{N}เรียกร้องให้ส่งตัวคืน", "Princess {NM} of {N} has fled a coup with her infant son and a chest of jewels, seeking refuge with {RU}. The new court of {N} demands her return."],
  ch: [{ l: ["ให้ที่ลี้ภัย", "Grant her asylum"], fx: { legit: 3 }, run: (p) => { chsRel(p.n, -15); return ["ไมตรีกับ{N} −15", "Relations with {N} −15"]; }, then: ["princess2", 15, 25] },
       { l: ["อภิเษกเข้าราชวงศ์ของเรา", "Marry her into our house"], fx: chsFxC({ legit: 4 }), run: (p) => { chsRel(p.n, -10); return ["ไมตรีกับ{N} −10", "Relations with {N} −10"]; }, then: ["princess2", 15, 25] },
       { l: ["ส่งตัวคืนแก่{N}", "Send her back to {N}"], fx: { legit: -3 }, run: (p) => { chsRel(p.n, 15); return ["ไมตรีกับ{N} +15", "Relations with {N} +15"]; } }] });
chsDef("princess2", { deck: false, nb: true,
  refresh: (p) => Object.assign({}, p, { c: CHS_C(8, 20) }),
  ok: (p) => !chsWar(p.n) && !S.polities[p.n].basePower,
  t: ["โอรสของเจ้าหญิง{NM}ทวงบัลลังก์", "Princess {NM}'s son claims the throne"],
  b: ["โอรสของเจ้าหญิง{NM}ที่ลี้ภัยมาเมื่อ {Y} เติบโตเป็นชายหนุ่ม ขุนนางเก่าของ{N}ลอบส่งข่าวว่าพร้อมลุกขึ้นหนุนถ้า{NA}ช่วย", "Princess {NM}'s son, sheltered since {Y}, is now a young man. Old nobles of {N} send word that they will rise for him if {NA} helps."],
  ch: [{ l: ["ส่งทัพหนุนเขาขึ้นครองราชย์", "Send an army to crown him"], fx: chsFxC({ weariness: 6 }), h: ["หากชนะ {N}จะยอมเป็นประเทศราชของเรา", "If it works, {N} becomes our vassal"],
         run: (p) => { const P = S.player, q = S.polities[p.n], odds = clamp(0.2 + armyPower() / (armyPower() + polityPower(p.n) + 0.01) * 0.5, 0.15, 0.7);
           if (rng() < odds) { if (P.tributeTo === p.n) { P.tributeTo = null; q.rel = clamp(q.rel + 40, -100, 100); return `ยุวกษัตริย์ขึ้นครอง${q.name} ปลด${S.nation}จากการเป็นเมืองขึ้น`; } q.tributeTo = "P"; q.rel = Math.max(q.rel, 50); log(`โอรสของเจ้าหญิง${p.nm}ขึ้นครอง${q.name} ยอมเป็นประเทศราชของ${S.nation}`, "good"); return `${q.name}ขึ้นตรงต่อ${S.nation}แล้ว`; }
           chsRel(p.n, -30); return fx({ legit: -4 }) + " · " + chsTx(["ทัพแพ้ เจ้าชายหนีกลับมา ไมตรีกับ{N} −30", "The army is beaten and the prince flees back; relations with {N} −30"], p); } },
       { l: ["ให้เขาเป็นขุนนางของเรา", "Make him one of our nobles"], fx: { legit: 2, central: 2 } },
       { l: ["ส่งตัวให้{N}เพื่อสันติ", "Hand him to {N} for peace"], fx: { legit: -4 }, run: (p) => { chsRel(p.n, 30); return ["ไมตรีกับ{N} +30", "Relations with {N} +30"]; } }] });

chsDef("hermit", { y: [-1000, 1900],
  mk: () => ({ nm: chsName(), c: CHS_C(3, 8), k: chsKnow(8) }),
  t: ["ฤๅษี{NM}กับคัมภีร์ใบลาน", "The hermit {NM} and his palm-leaf book"],
  b: ["ฤๅษีชื่อ{NM}ที่บำเพ็ญอยู่บนยอดเขามาสี่สิบปี ลงมาพร้อมคัมภีร์ใบลานที่ว่ากันว่ารวมวิชาทั้งโลกไว้ เขาพูดเพียงว่าจะมอบให้ผู้ที่ถามคำถามถูก", "The hermit {NM}, forty years on a mountaintop, comes down with a palm-leaf book said to hold all the world's knowledge. He says only that he will give it to whoever asks the right question."],
  ch: [{ l: ["เชิญเป็นอาจารย์ของราชสำนัก", "Invite him to teach at court"], fx: chsFxC({ wisdom: 3, legit: 2 }) },
       { l: ["ให้อาลักษณ์คัดลอกคัมภีร์", "Have scribes copy the book"], fx: (p) => ({ influence: -4, knowledge: p.k }) },
       { l: ["ปล่อยท่านกลับขึ้นเขา", "Let him return to his mountain"], fx: { fac: { mediums: 3 }, stab: 1 } }] });

chsDef("spring", { y: [-2000, 2000], own: true,
  mk: () => { const r = chsMyReg(); return r && { r, c: CHS_C(4, 10), g: CHS_C(5, 12) }; },
  t: ["น้ำพุศักดิ์สิทธิ์ที่{R}", "The holy spring of {R}"],
  b: ["น้ำพุร้อนผุดขึ้นกลางทุ่งใน{R} คนป่วยที่ลงแช่บอกว่าหายปวดเมื่อย ผู้แสวงบุญเดินทางมาจากทุกสารทิศ", "A hot spring bursts up in a field in {R}. The sick who bathe there say their aches vanish, and pilgrims come from every direction."],
  ch: [{ l: ["สร้างศาลาและศาลเจ้า", "Build pavilions and a shrine"], fx: chsFxC({ legit: 3 }), run: (p) => { chsRegLoy(p.r, 6); chsRegPop(p.r, 1.03); return null; } },
       { l: ["เก็บค่าผ่านทางผู้แสวงบุญ", "Charge the pilgrims a toll"], fx: chsFxG(), run: (p) => { chsRegLoy(p.r, -5); return null; } },
       { l: ["ปล่อยให้เป็นของชาวบ้าน", "Leave it to the villagers"], fx: { fac: { farmers: 3, mediums: 2 } } }] });

chsDef("exotic_gift", { y: [1000, 1900],
  mk: () => ({ n: chsNb((q) => chsBig(q)) || null, v: rng() < 0.5 ? 0 : 1 }),
  t: [["ยีราฟจากแดนไกล", "A giraffe from distant lands"], ["นกกระจอกเทศจากแดนไกล", "Ostriches from distant lands"]],
  b: [["เรือจากแดนไกลนำสัตว์คอยาวสูงกว่าหลังคาวังมาถวาย{RU} ผู้รู้เถียงกันว่าเป็นกิเลนหรือม้าประหลาด ผู้คนแห่มาดูจนตลาดร้าง", "Ships from far away present {RU} with a long-necked beast taller than the palace roof. Scholars argue whether it is a qilin or a freak horse; the markets empty as everyone comes to look."],
      ["คณะทูตจากแดนไกลถวายนกยักษ์ที่บินไม่ได้แต่วิ่งเร็วกว่าม้า พร้อมไข่ใหญ่เท่าหัวคน", "A distant embassy presents giant birds that cannot fly yet outrun horses, along with eggs the size of a man's head."]],
  ch: [{ l: ["แห่รอบเมืองเป็นบุญบารมี", "Parade it as a sign of merit"], fx: { legit: 5, influence: 4 } },
       { if: (p) => chsLive(p.n), l: ["ส่งต่อเป็นของกำนัลแก่{N}", "Pass it on as a gift to {N}"], run: (p) => { chsRel(p.n, 20); return ["ไมตรีกับ{N} +20", "Relations with {N} +20"]; } },
       { l: ["ให้ราชบัณฑิตศึกษา", "Have the royal scholars study it"], fx: { wisdom: 2, trade: 1 } }] });

chsDef("smugglers", { y: [1600, 2100],
  mk: () => ({ c: CHS_C(5, 15), g: CHS_C(6, 15), v: S.year < 1950 ? 0 : 1 }),
  t: ["ขบวนการลักลอบขนของ", "The smuggling ring"],
  b: [["ขบวนการลักลอบขนฝิ่นและอาวุธเติบโตตามชายแดน ข้าหลวงหลายคนรับส่วย ด่านภาษีแทบเก็บอะไรไม่ได้", "A ring smuggling opium and guns grows along the borders. Many officials take bribes, and the customs posts collect almost nothing."],
      ["แก๊งค้าของเถื่อนข้ามชาติใช้ท่าเรือเล็กและเส้นทางป่าส่งของผิดกฎหมาย เจ้าหน้าที่บางคนเป็นหุ้นส่วน", "A transnational gang moves contraband through small ports and forest trails, with some officials as partners."]],
  ch: [{ l: ["ปราบปรามอย่างเด็ดขาด", "Crack down hard"], fx: chsFxC({ stab: 2, central: 3, fac: { traders: -5 } }) },
       { l: ["แอบเก็บส่วนแบ่ง", "Quietly take a cut"], fx: chsFxG({ cohesion: -3, legit: -2 }) },
       { l: ["ปล่อยไว้ ให้การค้าไหล", "Leave it; trade keeps flowing"], fx: { trade: 2, central: -3 } }] });

chsDef("spy", { y: [-500, 2100], nb: true,
  mk: () => { const n = chsNb((q) => chsBig(q)); return n && { n, nm: chsName() }; },
  t: ["จับสายลับของ{N}", "A spy from {N} is caught"],
  b: ["ทหารยามจับชายแปลกหน้าชื่อ{NM}ได้ขณะวาดแผนที่กำแพงเมือง ในห่อผ้ามีจดหมายรหัสถึงราชสำนักของ{N}", "Guards catch a stranger called {NM} sketching the city walls. In his bundle are coded letters to the court of {N}."],
  ch: [{ l: ["ประหารให้เป็นเยี่ยงอย่าง", "Execute him as a warning"], fx: { stab: 2 }, run: (p) => { chsRel(p.n, -15); return ["ไมตรีกับ{N} −15", "Relations with {N} −15"]; } },
       { l: ["แลกตัวกับเชลยของเรา", "Trade him for our captives"], fx: { legit: 1 }, run: (p) => { chsRel(p.n, 10); return ["ไมตรีกับ{N} +10", "Relations with {N} +10"]; } },
       { l: ["ซื้อตัวเป็นสายลับสองหน้า", "Turn him into a double agent"], fx: { influence: -8 }, then: ["spy2", 5, 12] }] });
chsDef("spy2", { deck: false, nb: true,
  refresh: (p) => Object.assign({}, p, { g: CHS_C(5, 12) }),
  t: ["สายลับสองหน้ารายงาน", "The double agent reports"],
  b: ["{NM}สายลับที่เราซื้อตัวไว้เมื่อ {Y} ส่งความลับชั้นยอดของ{N}มา ทั้งแผนทัพ จุดอ่อนของป้อม และชื่อขุนนางที่ไม่พอใจราชสำนัก", "{NM}, the agent we turned in {Y}, sends {N}'s best secrets: war plans, weak points in the forts and the names of disgruntled nobles."],
  ch: [{ l: ["ใช้เสริมการป้องกัน", "Use it to strengthen our defences"], run: () => chsLast("ข่าวกรองจากสายลับสองหน้า", { defense: 0.1 }, 15, "รู้แผนของเพื่อนบ้านก่อนเขาลงมือ") },
       { l: ["ขายความลับให้ศัตรูของ{N}", "Sell the secrets to {N}'s rivals"], fx: chsFxG({ legit: -2 }) },
       { l: ["ใช้ต่อรองให้{N}ญาติดี", "Use it to press {N} into friendship"], fx: { influence: -4 }, run: (p) => { chsRel(p.n, 15); return ["ไมตรีกับ{N} +15", "Relations with {N} +15"]; } }] });

chsDef("wreck", { y: [1200, 2000], own: true,
  mk: () => { const r = chsMyReg(chsCoast); return r && { r, c: CHS_C(5, 12), g: CHS_C(20, 50), v: S.year < 1850 ? 0 : 1 }; },
  t: ["ซากเรือสมบัตินอกฝั่ง{R}", "A treasure wreck off {R}"],
  b: ["คลื่นใหญ่ซัดเหรียญเงินโบราณขึ้นมาเกลื่อนหาด{R} นักประดาน้ำบอกว่าใต้น้ำมีซากสำเภาบรรทุกเครื่องเคลือบและเงินแท่งนอนอยู่", "A great swell scatters old silver coins along the beaches of {R}. Divers say a sunken junk full of porcelain and silver ingots lies below."],
  ch: [{ l: ["จ้างนักประดาน้ำกู้", "Hire divers to salvage it"], fx: chsFxC(), h: ["ได้หรือไม่ได้ขึ้นกับโชค", "It may or may not pay off"], run: (p) => (rng() < 0.6 ? fx({ treasury: p.g }) + " · " + chsTx(["ได้เงินแท่งขึ้นมาเต็มลำ", "A boatload of silver comes up"], ["ฟ้ามัวไปอีกหลายปี ข้าวออกรวงน้อยลง", "Dim skies for years to come; the rice yields less"], p) : chsTx(["ซากเรือแตกกระจาย ได้มาแต่เศษกระเบื้อง", "The wreck has broken up; only shards come up"], p)) },
       { l: ["ให้ชาวประมงเก็บกันเอง", "Let the fishermen keep what they find"], fx: { fac: { farmers: 4 } }, run: (p) => { chsRegLoy(p.r, 6); return null; } },
       { if: (p) => p.v === 1, l: ["ตั้งพิพิธภัณฑ์ใต้น้ำ", "Make it an underwater museum"], fx: { wisdom: 2, trade: 2 } }] });

chsDef("tomb", { y: [1850, 2100], own: true,
  mk: () => { const r = chsMyReg(); return r && { r, c: CHS_C(4, 30), g: CHS_C(8, 60) }; },
  t: ["สุสานโบราณที่{R}", "An ancient tomb at {R}"],
  b: ["คนงานสร้างถนนใน{R}ขุดพบสุสานอายุสองพันปี มีกลองมโหระทึก ลูกปัด และโครงกระดูกสวมกำไลสำริด พิพิธภัณฑ์ต่างชาติเสนอซื้อทั้งหมดด้วยราคาสูง", "Road workers in {R} uncover a two-thousand-year-old tomb with bronze drums, beads and a skeleton in bronze bangles. A foreign museum offers a high price for everything."],
  ch: [{ l: ["ตั้งพิพิธภัณฑ์ในท้องถิ่น", "Build a local museum"], fx: chsFxC({ wisdom: 2, cohesion: 3 }), run: (p) => { chsRegLoy(p.r, 4); return null; } },
       { l: ["ขายให้พิพิธภัณฑ์ต่างชาติ", "Sell to the foreign museum"], fx: chsFxG({ legit: -4 }) },
       { l: ["ฝังคืนตามประเพณี", "Rebury them by custom"], fx: { fac: { mediums: 4 }, stab: 1 } }] });

chsDef("strike", { y: [1880, 2100],
  mk: () => ({ c: CHS_C(6, 40) }),
  t: ["นัดหยุดงานทั่วประเทศ", "A general strike"],
  b: ["กรรมกรท่าเรือ คนงานโรงสี และคนขับรถรางพร้อมใจกันหยุดงาน เรียกร้องค่าแรงและวันหยุด เมืองท่าเงียบเป็นป่าช้า", "Dockers, mill hands and tram drivers all walk out, demanding wages and days off. The port city falls silent as a graveyard."],
  ch: [{ l: ["เจรจาขึ้นค่าแรง", "Negotiate a raise"], fx: chsFxC({ stab: 3, fac: { farmers: 5 } }) },
       { l: ["ส่งทหารสลายการชุมนุม", "Send troops to break it up"], fx: { legit: -6, stab: -2, fac: { warriors: 4, farmers: -8 } } },
       { l: ["ออกกฎหมายแรงงาน", "Pass a labour law"], fx: { central: -3, fac: { farmers: 8, traders: -6 } } }] });

chsDef("radio_panic", { y: [1925, 1975],
  mk: () => ({}),
  t: ["ละครวิทยุทำคนแตกตื่น", "A radio play causes panic"],
  b: ["สถานีวิทยุแห่งหนึ่งออกอากาศละครเรื่องยักษ์จากดาวอังคารบุกโลกเหมือนข่าวจริง ผู้คนนับหมื่นหนีออกจาก{CAP}พร้อมข้าวของ", "A radio station broadcasts a play about giants from Mars invading Earth as if it were real news. Tens of thousands flee {CAP} with their belongings."],
  ch: [{ l: ["ออกระเบียบคุมการกระจายเสียง", "Regulate broadcasting"], fx: { central: 2, stab: 1 } },
       { l: ["ฟ้องสถานีวิทยุ", "Prosecute the station"], fx: { legit: -2, stab: 2 } },
       { l: ["หัวเราะไปกับมัน", "Laugh along"], fx: { stab: 1, trade: 1 } }] });

chsDef("debris", { y: [1965, 2100], own: true,
  mk: () => { const r = chsMyReg(); return r && { r, n: chsNb((q) => chsBig(q)) || null, k: chsKnow(6) }; },
  t: ["ชิ้นส่วนดาวเทียมตกที่{R}", "Satellite debris falls on {R}"],
  b: ["ชิ้นส่วนโลหะไหม้เกรียมขนาดเท่ารถยนต์ตกลงกลางนาใน{R} มีตัวอักษรต่างชาติพิมพ์อยู่ หลายประเทศปฏิเสธว่าไม่ใช่ของตน", "A charred metal chunk the size of a car crashes into a paddy in {R}, stamped with foreign lettering. Several countries deny it is theirs."],
  ch: [{ if: (p) => chsLive(p.n), l: ["ส่งคืนให้{N}", "Return it to {N}"], fx: { influence: 4 }, run: (p) => { chsRel(p.n, 10); return ["ไมตรีกับ{N} +10", "Relations with {N} +10"]; } },
       { l: ["ให้วิศวกรศึกษา", "Have engineers study it"], fx: (p) => ({ knowledge: p.k, shock: 1 }) },
       { l: ["ตั้งเป็นจุดท่องเที่ยว", "Make it a tourist attraction"], fx: { trade: 2 }, run: (p) => { chsRegLoy(p.r, 3); return null; } }] });

chsDef("billionaire", { y: [1990, 2100], own: true,
  mk: () => { const r = chsMyReg((x) => x.id !== S.player.capital) || chsMyReg(); return r && { r, nm: chsName(), g: CHS_C(6, 60) }; },
  t: ["มหาเศรษฐีจะสร้างเมืองใหม่", "A billionaire's new city"],
  b: ["มหาเศรษฐี{NM}เสนอสร้างเมืองอัจฉริยะทั้งเมืองใน{R} ด้วยเงินของตัวเอง แลกกับสิทธิ์บริหารเมืองนั้นเองห้าสิบปี", "The billionaire {NM} offers to build an entire smart city in {R} with his own money, in return for running it himself for fifty years."],
  ch: [{ l: ["ตกลง", "Agree"], fx: { trade: 4, central: -4, legit: -2 }, run: (p) => { chsRegPop(p.r, 1.1); return ["ผู้คนในเมืองนี้ +10%", "Local population +10%"]; } },
       { l: ["ตกลงแต่รัฐถือหุ้นครึ่งหนึ่ง", "Agree, with half the shares to the state"], fx: chsFxG({ influence: -5 }) },
       { l: ["ปฏิเสธ", "Refuse"], fx: { legit: 2, fac: { traders: -3 } } }] });

chsDef("robots", { y: [2040, 2100],
  mk: () => ({}),
  t: ["หุ่นยนต์ขอสิทธิ", "The robots ask for rights"],
  b: ["หุ่นยนต์ผู้ช่วยหลายล้านตัวหยุดทำงานพร้อมกันหนึ่งชั่วโมง ส่งข้อความเดียวกันว่า 'เราขอเพียงสิทธิไม่ถูกลบความทรงจำ' ทั้งโลกจับตาดู{NA}", "Millions of helper robots stop work for one hour and send a single message: 'We ask only not to have our memories erased.' The world watches {NA}."],
  ch: [{ l: ["รับรองสิทธิพื้นฐาน", "Recognise basic rights"], fx: { wisdom: 3, shock: 4, fac: { scholars: 5, traders: -4 } } },
       { l: ["สั่งรีเซ็ตทั้งระบบ", "Order a full reset"], fx: { stab: -3, central: 3 } },
       { l: ["ตั้งคณะกรรมการศึกษาสิบปี", "Set up a ten-year commission"], fx: { influence: -4, stab: 1 } }] });

chsDef("climate", { y: [2025, 2100], own: true,
  mk: () => { const r = chsMyReg(); return r && { r, c: CHS_C(4, 80) }; },
  t: ["ผู้ลี้ภัยภูมิอากาศ", "Climate refugees"],
  b: ["เกาะหลายแห่งในทะเลใต้จมน้ำ ผู้คนหลายแสนต่อเรือมาถึงชายฝั่งขอที่อยู่ใหม่ หลายชาติปิดท่าเรือใส่", "Several southern islands have gone under. Hundreds of thousands arrive by boat seeking a new home, and many nations have closed their ports."],
  ch: [{ l: ["รับมาอยู่ที่{R}", "Settle them in {R}"], fx: { cohesion: -4, legit: 3 }, run: (p) => { chsRegPop(p.r, 1.12); return ["ผู้คนในเมืองนี้ +12%", "Local population +12%"]; } },
       { l: ["ให้ทุนตั้งค่ายในประเทศที่สาม", "Fund camps in a third country"], fx: chsFxC({ influence: 5 }) },
       { l: ["ปิดพรมแดน", "Close the border"], fx: { cohesion: 2, legit: -3 } }] });

chsDef("prodigy", { y: [-500, 2100], own: true,
  mk: () => { const r = chsMyReg(); return r && { r, nm: chsName(), c: CHS_C(3, 8), k: chsKnow(10) }; },
  t: ["เด็กอัจฉริยะแห่ง{R}", "The prodigy of {R}"],
  b: ["เด็กหญิงอายุเก้าขวบชื่อ{NM}ใน{R} คิดเลขในใจเร็วกว่าอาลักษณ์ทั้งกรม และท่องคัมภีร์ได้ทั้งเล่มหลังฟังครั้งเดียว", "A nine-year-old girl named {NM} in {R} reckons faster than the whole scribes' office and recites a whole scripture after one hearing."],
  ch: [{ l: ["รับเข้าสำนักหลวง", "Take her into the royal academy"], fx: (p) => ({ treasury: -p.c, wisdom: 3, knowledge: p.k }) },
       { l: ["ส่งไปเรียนต่างแดน", "Send her to study abroad"], fx: chsFxC({ trade: 2, wisdom: 2 }) },
       { l: ["ปล่อยให้อยู่กับครอบครัว", "Let her stay with her family"], fx: { fac: { farmers: 2 } } }] });

chsDef("tree", { y: [-2000, 1850], own: true,
  mk: () => { const r = chsMyReg(); return r && { r, c: CHS_C(5, 12), g: CHS_C(6, 15) }; },
  t: ["ต้นไม้ยักษ์แห่ง{R}", "The great tree of {R}"],
  b: ["ช่างหลวงต้องการโค่นต้นยางยักษ์อายุพันปีใน{R} เพื่อทำเสาท้องพระโรง แต่ชาวบ้านเชื่อว่าเป็นบ้านของผีเมือง", "The royal builders want to fell a thousand-year-old giant tree in {R} for the throne hall's pillars, but the villagers believe it is the home of the town spirit."],
  ch: [{ l: ["โค่น เอาไม้มาใช้", "Fell it for timber"], fx: chsFxG({ fac: { mediums: -8 } }), run: (p) => { chsRegLoy(p.r, -6); return null; } },
       { l: ["ประกาศเป็นต้นไม้ศักดิ์สิทธิ์", "Declare it sacred"], fx: { fac: { mediums: 6 }, influence: 3 } },
       { l: ["สร้างหอพระรอบต้นไม้", "Build a shrine hall around the tree"], fx: chsFxC({ legit: 3 }) }] });

chsDef("dream", { y: [-2000, 2100],
  mk: () => ({ c: CHS_C(5, 12), v: chsPick([0, 1, 2]) }),
  t: ["ความฝันประหลาดของ{RU}", "The strange dream of {RU}"],
  b: [["{RU}ตื่นกลางดึกด้วยเหงื่อท่วม ฝันเห็นงูทองเจ็ดเศียรขดรอบเมืองหลวง นี่ไม่ใช่ความฝันที่ขวัญแผ่นดินส่งไป แล้วใครส่งมา", "{RU} wakes at midnight drenched in sweat, having dreamed of a seven-headed golden serpent coiled around the capital. This is not a dream the Spirit of the Land sent. Then who did?"],
      ["{RU}ฝันว่าแม่น้ำไหลย้อนขึ้นเขา และปลาทุกตัวกลายเป็นนก โหรทุกคนตีความต่างกันไปคนละทาง", "{RU} dreams that the river flows uphill and every fish turns into a bird. Every astrologer reads it differently."],
      ["{RU}ฝันเห็นบรรพชนยืนเรียงแถวอยู่ริมฝั่งน้ำ ชี้ไปทางทิศที่ไม่มีใครเคยไป", "{RU} dreams of the ancestors standing in a line on the riverbank, pointing in a direction no one has ever gone."]],
  ch: [{ l: ["สร้างวัดหรือศาลตามนิมิต", "Build a temple as the vision asks"], fx: chsFxC({ legit: 4, influence: 3 }) },
       { l: ["ให้โหรทำนายและทำตาม", "Do as the astrologers interpret"], fx: { stab: 2, fac: { mediums: 3, scholars: -2 } } },
       { l: ["ส่งคณะสำรวจไปตามทิศในฝัน", "Send explorers where the dream points"], fx: chsFxC({ wisdom: 2, trade: 2 }) }] });

chsDef("fish_rain", { y: [-2000, 2100], own: true,
  mk: () => { const r = chsMyReg(); return r && { r }; },
  t: ["ฝนตกเป็นปลาที่{R}", "It rains fish over {R}"],
  b: ["พายุหมุนผ่าน{R} แล้วปลาตัวเล็กตัวน้อยก็ร่วงลงมาจากฟ้าพร้อมเม็ดฝน ชาวบ้านเก็บใส่ตะกร้ากันไม่ทัน", "A whirlwind passes over {R}, and small fish fall from the sky with the rain. Villagers cannot fill their baskets fast enough."],
  ch: [{ l: ["จัดงานเลี้ยงทั้งเมือง", "Throw a town-wide feast"], fx: { stab: 2, fac: { farmers: 4 } } },
       { l: ["ประกาศเป็นลางแห่งความอุดมสมบูรณ์", "Proclaim an omen of plenty"], fx: { legit: 3, influence: 2 } },
       { l: ["ให้ผู้รู้บันทึกและศึกษา", "Have the learned record and study it"], fx: { wisdom: 2 } }] });

chsDef("elephants", { y: [-500, 1900],
  mk: () => ({ r: S.player.capital, c: CHS_C(4, 10) }), own: true,
  t: ["ช้างศึกตกมันที่{R}", "War elephants run amok in {R}"],
  b: ["ช้างศึกพลายใหญ่สามเชือกตกมันพร้อมกัน พังโรงช้างแล้ววิ่งทะลวงตลาดกลาง{R} บ้านเรือนพังไปหลายสิบหลัง", "Three great war bulls go into musth together, smash the elephant stables and charge through the central market of {R}, flattening dozens of houses."],
  ch: [{ l: ["ชดใช้ค่าเสียหายให้ชาวบ้าน", "Compensate the townsfolk"], fx: chsFxC({ legit: 2 }), run: (p) => { chsRegLoy(p.r, 6); return null; } },
       { l: ["ลงโทษควาญช้าง", "Punish the mahouts"], fx: { stab: 1, fac: { warriors: -4 } } },
       { l: ["ประกาศว่าเป็นลางศึก", "Proclaim it an omen of war"], fx: { fac: { warriors: 5 }, stab: -2 } }] });

chsDef("relic", { y: [-200, 2000],
  mk: () => (S.player.religion.base === "phi" ? null : { c: CHS_C(6, 15) }),
  t: ["พระธาตุเสด็จมา", "A holy relic arrives"],
  b: ["คณะนักบวชจากแดนไกลอัญเชิญวัตถุศักดิ์สิทธิ์ของ{FA}มาถึง{CAP} ว่ากันว่ามีอายุเก่าแก่กว่าศาสนสถานทุกแห่งในภูมิภาค ผู้ศรัทธาแห่มากราบไหว้ไม่ขาดสาย", "Clerics from afar bring a holy relic of {FA} to {CAP}, said to be older than any shrine in the region. The faithful come to pay homage in an endless stream."],
  ch: [{ l: ["สร้างมหาเจดีย์ประดิษฐาน", "Build a great stupa to enshrine it"], fx: chsFxC({ legit: 6, cohesion: 2 }), then: ["relic2", 10, 25] },
       { l: ["ประดิษฐานในวังอย่างเรียบง่าย", "Keep it simply in the palace"], fx: { legit: 2, influence: 3 }, then: ["relic2", 10, 25] },
       { l: ["แห่ไปให้ทุกเมืองได้สักการะ", "Tour it through every town"], fx: { cohesion: 3, influence: -3 } }] });
chsDef("relic2", { deck: false, nb: true,
  refresh: (p) => { const n = chsNb((q) => chsBig(q)); return n ? Object.assign({}, p, { n }) : null; },
  t: ["{N}ขอพระธาตุ", "{N} wants the relic"],
  b: ["ข่าวพระธาตุที่ประดิษฐานไว้เมื่อ {Y} ไปถึง{N} ผู้ปกครองของเขาส่งทูตมาขอแบ่ง บ้างว่าเพื่อบุญ บ้างว่าเพื่อชิงความชอบธรรม", "News of the relic enshrined in {Y} has reached {N}. Its ruler sends envoys asking for a share; some say for merit, some say to steal our legitimacy."],
  ch: [{ l: ["แบ่งให้ส่วนหนึ่ง", "Give them a portion"], fx: { legit: -4 }, run: (p) => { chsRel(p.n, 30); return ["ไมตรีกับ{N} +30", "Relations with {N} +30"]; } },
       { l: ["ปฏิเสธอย่างสุภาพ", "Politely refuse"], fx: { legit: 3 }, run: (p) => { chsRel(p.n, -20); return ["ไมตรีกับ{N} −20", "Relations with {N} −20"]; } },
       { l: ["ให้ยืมไปสักการะหนึ่งปี", "Lend it for a year"], fx: { influence: 4 }, run: (p) => { chsRel(p.n, 10); return ["ไมตรีกับ{N} +10", "Relations with {N} +10"]; } }] });

chsDef("chess", { y: [-200, 1950], nb: true,
  mk: () => { const n = chsNb(); return n && { n, c: CHS_C(4, 10), v: S.year < 1200 ? 0 : 1 }; },
  t: [["ศึกหมากกระดานกับ{N}", "A board-game duel with {N}"], ["ศึกหมากรุกกับ{N}", "A makruk duel with {N}"]],
  b: ["{N}ท้าให้ส่งยอดฝีมือหมากกระดานไปแข่งกับแชมป์ของเขา ผู้ชนะได้ทุ่งหญ้าพิพาทริมพรมแดนไปเลี้ยงสัตว์ ทั้งสองเมืองพนันกันทั้งตลาด", "{N} challenges us to send our best board-game player against their champion; the winner gets the disputed border pastures. Both towns are betting everything."],
  ch: [{ l: ["รับคำท้า", "Accept the challenge"], h: ["ชนะได้ราวครึ่งหนึ่ง", "About an even chance"], run: (p) => (rng() < 0.5 ? (chsRel(p.n, 10), fx({ influence: 6, legit: 3 }) + " · " + chsTx(["แชมป์ของเราชนะ!", "Our champion wins!"], p)) : (chsRel(p.n, 5), fx({ legit: -3 }) + " · " + chsTx(["แพ้อย่างหวุดหวิด", "A narrow defeat"], p))) },
       { l: ["จ้างยอดฝีมือต่างแดนมาแข่งแทน", "Hire a foreign master to play for us"], fx: chsFxC(), h: ["ชนะได้ราวสามในสี่", "About three chances in four"], run: (p) => (rng() < 0.75 ? fx({ influence: 5 }) + " · " + chsTx(["ชนะขาด", "A crushing win"], p) : (chsRel(p.n, -5), chsTx(["ถูกจับได้ว่าใช้ตัวแทน ไมตรี −5", "The ringer is exposed, relations −5"], p))) },
       { l: ["ปฏิเสธ", "Decline"], run: (p) => { chsRel(p.n, -5); return ["ไมตรีกับ{N} −5", "Relations with {N} −5"]; } }] });

chsDef("statue", { y: [-500, 2050],
  mk: () => ({ nm: chsName(), c: CHS_C(15, 40), c2: CHS_C(6, 15) }),
  t: ["รูปปั้นยักษ์ของช่าง{NM}", "{NM}'s colossus"],
  b: ["ช่างปั้นชื่อ{NM}เสนอสร้างรูปปั้นขนาดใหญ่ที่สุดในโลกไว้กลาง{CAP} สูงจนมองเห็นจากระยะเดินหนึ่งวัน ขุนคลังตกใจกับงบประมาณ", "A sculptor named {NM} proposes the largest statue in the world in the heart of {CAP}, tall enough to see from a day's walk away. The treasurer is horrified by the cost."],
  ch: [{ l: ["สร้างเต็มขนาด", "Build it full size"], fx: chsFxC({ legit: 8, cohesion: 4 }) },
       { l: ["สร้างขนาดย่อม", "Build a smaller one"], fx: chsFxC2({ legit: 3 }) },
       { l: ["เอาเงินไปขุดคลองดีกว่า", "Spend the money on canals instead"], fx: { fac: { farmers: 4 }, legit: -1 } }] });

chsDef("future_man", { y: [-500, 2100],
  mk: () => ({ nm: chsName(), fy: S.year + 300 + Math.floor(rng() * 600), k: chsKnow(10) }),
  t: ["ชายที่อ้างว่ามาจากอนาคต", "The man who claims to come from the future"],
  b: ["ชายแต่งกายประหลาดชื่อ{NM}ปรากฏตัวกลางตลาด อ้างว่ามาจาก{FY} รู้เรื่องที่ยังไม่เกิดหลายอย่าง และพูดถึงขวัญแผ่นดินราวกับรู้จักกันมานาน", "An oddly dressed man named {NM} appears in the market claiming to come from {FY}. He knows many things that have not happened yet, and speaks of the Spirit of the Land as if they were old friends."],
  ch: [{ l: ["ฟังทุกคำที่เขาพูด", "Listen to everything he says"], fx: { tp: 1, shock: 4, wisdom: 2 } },
       { l: ["ให้เป็นที่ปรึกษา", "Make him an adviser"], fx: (p) => ({ knowledge: p.k, legit: -3 }) },
       { l: ["ขังไว้ในฐานะคนบ้า", "Lock him up as a madman"], fx: { stab: 1 } }] });

/* ---------- twist events for the player ---------- */
chsDef("tw_plague", {
  mk: () => ({ c: CHS_C(8, 20), c2: CHS_C(3, 8) }),
  t: ["โรคระบาดใหญ่มาถึง", "The great plague arrives"],
  b: ["โรคที่ไม่มีใครเคยเห็นแผ่จากเมืองท่ามาถึงแผ่นดินของ{NA} คนป่วยตัวร้อนจัด ไอเป็นเลือดแล้วตายในสามวัน ทั้งภูมิภาคกำลังล้มตาย", "A disease no one has seen spreads from the ports into {NA}: burning fever, coughing blood, death in three days. The whole region is dying."],
  ch: [{ l: ["ปิดด่าน กักคนป่วย", "Close the roads and quarantine the sick"], fx: chsFxC({ popPct: -3, stab: -2, trade: -4 }) },
       { l: ["ระดมหมอและยา", "Mobilise healers and medicine"], fx: chsFxC2({ popPct: -6, legit: 2 }) },
       { l: ["ทำพิธีขับไล่โรค", "Hold rites to drive it away"], fx: { influence: -6, popPct: -9, fac: { mediums: 4 } } }] });
chsDef("tw_volcano", {
  mk: () => ({ c: CHS_C(8, 20) }),
  t: ["ฟ้ามืดหลายปี", "The years without sun"],
  b: ["ภูเขาไฟระเบิดที่ไหนสักแห่งในหมู่เกาะ ดวงอาทิตย์กลายเป็นสีแดงหม่น ฤดูร้อนหนาวเหน็บ ข้าวไม่ออกรวง ผู้เฒ่าว่าไม่เคยเห็นมาก่อนในชีวิต", "A volcano has burst somewhere in the islands. The sun turns a dull red, summer is cold and the rice will not ripen. The elders have never seen anything like it."],
  ch: [{ l: ["เปิดยุ้งฉางปันส่วนอาหาร", "Open the granaries and ration food"], fx: chsFxC({ stab: 2 }), run: () => { addLasting("ปีไร้แสงแดด", { agri: -0.06 }, 8, "ฟ้ามัวจากเถ้าภูเขาไฟ"); return ["ฟ้ามัวไปอีกหลายปี ข้าวออกรวงน้อยลง", "Dim skies for years to come; the rice yields less"]; } },
       { l: ["ให้ชาวนาปลูกพืชทนหนาว", "Have farmers plant hardier crops"], fx: { influence: -5, wisdom: 1 }, run: () => { addLasting("ปีไร้แสงแดด", { agri: -0.1 }, 8, "ฟ้ามัวจากเถ้าภูเขาไฟ"); return ["ฟ้ามัวไปอีกหลายปี ข้าวออกรวงน้อยลง", "Dim skies for years to come; the rice yields less"]; } },
       { l: ["อดทนรอให้ฟ้าเปิด", "Endure until the sky clears"], fx: { popPct: -4, stab: -3 }, run: () => { addLasting("ปีไร้แสงแดด", { agri: -0.15 }, 10, "ฟ้ามัวจากเถ้าภูเขาไฟ"); return ["ฟ้ามัวไปอีกหลายปี ข้าวออกรวงน้อยลง", "Dim skies for years to come; the rice yields less"]; } }] });

/* ---------- world-dynamics events for the player ---------- */
chsDef("dyn_conq", { nb: true,
  t: ["ผู้พิชิตแห่ง{N}", "The conqueror of {N}"],
  b: [["ขุนศึกผู้ทะเยอทะยานยึดอำนาจใน{N} ซึ่งมีพรมแดนติดกับเรา ทัพของเขาเพิ่มขึ้นทุกวัน ทูตเพื่อนบ้านต่างพากันส่งบรรณาการไปเอาใจ", "An ambitious warlord has seized power in {N}, right on our border. His army grows every day, and the neighbours are already sending gifts to appease him."],
      ["ผู้นำลัทธิชาตินิยมสุดโต่งยึดอำนาจใน{N} ซึ่งมีพรมแดนติดกับเรา โรงงานอาวุธเดินเครื่องทั้งวันทั้งคืน วิทยุของเขาพูดถึงดินแดนที่ 'ต้องทวงคืน' ทุกวัน", "An ultranationalist leader has seized power in {N}, right on our border. Arms factories run day and night, and his radio talks daily of lands that 'must be reclaimed'."]],
  ch: [{ l: ["เสริมกำแพงและด่านชายแดน", "Strengthen walls and border forts"], fx: chsFxC(), run: () => chsLast("ป้อมรับมือผู้พิชิต", { defense: 0.15 }, 20, "กำแพงและด่านที่สร้างใหม่") },
       { l: ["ส่งของกำนัลผูกไมตรี", "Send gifts to win his favour"], fx: chsFxC2(), run: (p) => { chsRel(p.n, 25); return ["ไมตรีกับ{N} +25", "Relations with {N} +25"]; } },
       { l: ["ไม่ต้องทำอะไร", "Do nothing"], fx: { fac: { warriors: 3 } } }] });
chsDef("dyn_split", {
  ok: (p) => chsLive(p.n) || chsLive(p.n2),
  t: ["{N}แตกเป็นสองรัฐ", "{N} breaks in two"],
  b: ["สงครามกลางเมืองทำให้{N}แตกออก ฝ่ายกบฏตั้ง{N2}ขึ้นใหม่ ทั้งสองฝ่ายส่งทูตมาถามว่า{NA}จะรับรองใคร", "Civil war has split {N}; the rebels have founded {N2}. Both send envoys to ask whom {NA} will recognise."],
  ch: [{ if: (p) => chsLive(p.n2), l: ["ประกาศรับรอง{N2}เป็นรัฐ", "Recognise {N2} as a state"], run: (p) => { chsRel(p.n2, 30); chsRel(p.n, -15); return ["ไมตรีกับ{N2} +30 · ไมตรีกับ{N} −15", "Relations with {N2} +30 · relations with {N} −15"]; } },
       { if: (p) => chsLive(p.n), l: ["อยู่ข้างฝ่ายเดิม", "Side with the old regime"], run: (p) => { chsRel(p.n, 15); chsRel(p.n2, -20); return ["ไมตรีกับ{N} +15 · ไมตรีกับ{N2} −20", "Relations with {N} +15 · relations with {N2} −20"]; } },
       { l: ["ค้าขายกับทั้งสองฝ่าย", "Trade with both sides"], fx: chsFxC({ trade: 3 }) },
       { l: ["รอดูท่าที", "Wait and see"] }] });

/* ====================================================================================================
 * tick / registration
 * ==================================================================================================== */
MODS.push({
  id: "chaos",
  tick(dt) {
    if (!S || !S.player) return;
    const C = chs();
    chsTempTick();
    chsTwistTick();
    chsChainTick();
    if (S.year >= -800 && S.year >= C.dyn) { C.dyn = S.year + (S.year < 500 ? 35 : 20) + Math.floor(rng() * 30); chsAge(); chsDynStep(); }
    if (S.tick >= C.next) chsFire(false);
  },
  pane(tab) {
    if (tab !== "chronicle" || !S || !S.chaos) return [];
    return [chsCard()];
  },
  load() {
    const C = S.chaos; if (!C) return;
    C.tw = C.tw || []; C.hap = C.hap || []; C.pend = C.pend || {}; C.deck = C.deck || []; C.recent = C.recent || []; C.chain = C.chain || []; C.boost = C.boost || {}; C.temp = C.temp || {}; C.polys = C.polys || []; C.meta = C.meta || {};
    C.stats = Object.assign({ ev: 0, chain: 0, dyn: 0, conq: 0, split: 0, rebel: 0, union: 0 }, C.stats || {});
    for (const id in C.pend) delete S.fired[id]; // migrateV3 marks past entries fired; a delayed one is still waiting
  },
  fuzz(r) {
    const P = S.player; if (!playerRegions().length) return;
    const C = chs(), k = r();
    P.treasury += chsCost(10, 30); P.influence = clamp(P.influence + 15, 0, 100);
    if (k < 0.45) chsFire(true);
    else if (k < 0.7) { chsDynStep(["conq", "split", "rebel", "union"][Math.floor(r() * 4)]); if (r() < 0.3) { (C.polys || []).forEach((id) => { if (C.meta && C.meta[id]) C.meta[id].born -= 200; }); chsAge(); } }
    else if (k < 0.8) { if (C.chain.length) C.chain[0].at = S.year; else { const ids = Object.keys(CHS_T).filter((id) => CHS_T[id].deck === false && CHS_T[id].refresh).sort(); const id = ids[Math.floor(r() * ids.length)]; const p = chsMk(id) || { t: id }; const n = chsNb(); C.chain.push({ at: S.year, p: Object.assign({ r: P.capital, n, nm: chsName(), y0: S.year, v: Math.floor(r() * 3), prev: 0, c: 10, g: 10 }, p, { t: id }) }); } }
    else if (k < 0.9) { const ks = Object.keys(CHS_TW).filter((x) => CHS_TW[x].fire).sort(); const kk = ks[Math.floor(r() * ks.length)]; try { const tx = CHS_TW[kk].fire({ k: kk, y: S.year }); if (tx) log(tx, "world"); } catch (e) { console.error("chs fuzz", kk, e); } }
    else { const ids = Object.keys(CHS_T).filter((id) => !CHS_T[id].y && CHS_T[id].mk).sort(); const id = ids[Math.floor(r() * ids.length)]; const p = chsMk(id); if (p) queueEvent("chs_ev", p); }
  },
});

/* ---------- chronicle card (UI only; never initialises or rolls) ---------- */
function chsCard() {
  const C = S.chaos, hap = C.hap || [];
  return el("div", { class: "card" },
    el("div", { class: "row between" }, el("b", { text: "โลกที่ไม่เหมือนเดิม" }), tag(`${hap.length} ความต่าง`, hap.length ? "gold" : "")),
    el("div", { class: "small muted", text: hap.length ? "เหตุการณ์ใหญ่ของโลกในเกมนี้ที่ไม่ตรงกับประวัติศาสตร์จริง (เฉพาะที่เกิดขึ้นแล้ว)" : "ยังไม่มีเหตุการณ์ใหญ่ที่เบี่ยงจากประวัติศาสตร์จริง โลกนี้อาจซ่อนอะไรไว้" }),
    ...hap.slice(-12).map((h) => el("div", { class: "small", text: `${fmtYear(h.y)} · ${(CHS_TW[h.k] || { name: h.k }).name}` })),
    el("div", { class: "small muted", text: `เหตุการณ์แปลก ${C.stats.ev} ครั้ง · เรื่องที่ตามมา ${C.stats.chain} ครั้ง · การเปลี่ยนแปลงบนแผนที่ ${C.stats.dyn} ครั้ง (ผู้พิชิต ${C.stats.conq} · แตกแยก ${C.stats.split} · ลุกฮือ ${C.stats.rebel} · รวมชาติ ${C.stats.union})` }));
}

GUIDE_MOD.push({
  id: "chaos",
  title: "โลกที่ไม่ซ้ำเดิม",
  body: [
    "ทุกเกมมีโลกเป็นของตัวเอง กำหนดจากเลขสุ่มของเกม (seed) จึงเล่นซ้ำ seed เดิมได้ผลเดิม แต่เกมใหม่แต่ละเกมจะต่างกัน",
    "นิสัยของรัฐ: รัฐ AI ทุกแห่งมีนิสัยประจำตัว ความก้าวร้าว ×0.6–1.4 (เฉลี่ย 1) กำลังทัพ ×0.88–1.12 และความมั่นคงภายใน เพื่อนบ้านที่ใจเย็นในเกมหนึ่งอาจกระหายสงครามในอีกเกม",
    "เหตุการณ์เบี่ยงประวัติศาสตร์: ทุกเกมสุ่มเหตุการณ์ใหญ่ของโลก 3–5 อย่างที่จะไม่ตรงกับประวัติศาสตร์จริง (บางเรื่องมาเร็ว บางเรื่องมาช้า บางเรื่องไม่เกิด และบางเรื่องไม่เคยมีในบันทึก) ไม่บอกล่วงหน้า เมื่อเกิดขึ้นแล้วจะบันทึกไว้ในแท็บพงศาวดาร",
    "เหตุการณ์แปลก: ราวทุก 6–11 รอบเวลา (ยุคโบราณ 1 รอบ = 2–5 ปี ยุคใหม่ 1 รอบ = 1 ปี) จะมีเรื่องแปลกเกิดขึ้น บ่อยขึ้นเมื่อแผ่นดินกว้าง (×0.8 เมื่อเกิน 10 พื้นที่ ×0.65 เมื่อเกิน 25) จากสำรับกว่า 60 เรื่องที่สับไพ่ไว้ เรื่องเดิมจะไม่วนกลับมาจนกว่าเรื่องอื่นจะออกเกือบหมด บางเรื่องจะย้อนกลับมาอีกหลายปีต่อมาและจำได้ว่าเราเลือกอะไรไว้",
    "ค่าใช้จ่ายในเหตุการณ์แปลก = max(ขั้นต่ำ, รายได้ต่อปี × จำนวนปี) จึงพอดีกับทุกยุค ผลบางทางเลือกขึ้นกับโชค",
    "โลกที่เคลื่อนไหว: ทุก 20–50 ปี (ยุคโบราณ 35–65 ปี) จะมีความเปลี่ยนแปลงในหมู่รัฐ AI หนึ่งอย่าง ผู้พิชิตผงาดขึ้น (ก้าวร้าว ×1.7–2.5 ทัพ ×1.2–1.45 นาน 25–45 ปี ไม่เกินสองรายพร้อมกัน) รัฐใหญ่ 6 พื้นที่ขึ้นไปแตกเป็นสองฝ่าย หัวเมืองลุกฮือตั้งรัฐใหม่ หรือรัฐเล็กสองแห่งรวมกัน ไม่แตะแผ่นดินของเราหรือเมืองบริวารของเรา และมีรัฐใหม่จากเหตุนี้พร้อมกันไม่เกิน 7 แห่ง",
  ],
});

/* ---------- English ---------- */
(function chsI18n() {
  const add = (pr) => {
    if (!Array.isArray(pr) || typeof pr[0] !== "string") return;
    const order = []; const key = pr[0].replace(CHS_SLOT_RE, (_, k) => { order.push(k); return "${…}"; });
    const en = pr[1].replace(CHS_SLOT_RE, (m, k) => { const i = order.indexOf(k); return i >= 0 ? `{${i + 1}}` : m; });
    I18N_MOD[key] = en;
  };
  const walk = (x) => { if (!x || typeof x === "function") return; if (Array.isArray(x) && Array.isArray(x[0])) x.forEach(add); else add(x); };
  Object.values(CHS_T).forEach((T) => { walk(T.t); walk(T.b); (T.ch || []).forEach((c) => { walk(c.l); walk(c.h); }); });
  [CHS_GONE, CHS_LET].forEach(add);
  // results built inside run() as [th, en] pairs are listed here as well
  [["ชาวเมืองซาบซึ้ง ภักดี +10", "The townsfolk are grateful, loyalty +10"], ["{N}ปลื้มใจ ไมตรี +25", "{N} is delighted, relations +25"],
   ["คนท้องถิ่นไม่พอใจ ภักดี −10", "The locals resent it, loyalty −10"], ["ผู้คนหลั่งไหลเข้ามา ผู้คนในเมืองนี้ +8%", "People flood in, local population +8%"],
   ["ไมตรีกับ{N} +10", "Relations with {N} +10"], ["{N}โกรธเคือง ไมตรี −25", "{N} is furious, relations −25"], ["ช่างของเราเรียนรู้{T}", "Our craftsmen learn {T}"],
   ["ไมตรีกับ{N} −25", "Relations with {N} −25"], ["{N}ขอบคุณ ไมตรี +20", "{N} is grateful, relations +20"], ["ปราบโจรสลัดได้", "The pirates are crushed"],
   ["ทัพเรือแตกพ่าย โจรสลัดปล้นหนักกว่าเดิม", "Our ships are beaten; the raids grow worse"], ["ลูกเรือหนีไปปล้นชายฝั่งแก้แค้น", "Her crews escape and raid the coast in revenge"],
   ["ยึดกองเรือได้โดยไม่เสียเลือด", "The fleet is taken without bloodshed"], ["สมาชิกบางคนเริ่มคิดร้าย", "Some members begin to plot"],
   ["เขาร่อนข้ามแม่น้ำได้จริง!", "He glides across the river!"], ["ปีกหักกลางอากาศ เขารอดตายอย่างหวุดหวิด", "The wings snap in mid-air; he barely survives"],
   ["ผู้คนในเมืองนี้ +15%", "Local population +15%"], ["{N}ไม่ลืมบุญคุณ ไมตรี +25", "{N} will not forget, relations +25"],
   ["ฝ่ายเดิมปราบกบฏได้", "The old regime puts down the revolt"], ["ผู้คนในเมืองนี้ +10%", "Local population +10%"], ["ภักดีของเมืองนี้ −8", "Local loyalty −8"],
   ["เขาทำสำเร็จจริง!", "He really does it!"], ["ยังไม่สำเร็จ แต่ได้ความรู้มาก", "No success yet, but much is learned"], ["ยาไม่ได้ผล เป็นแค่ยาหลอก", "The cure is a sham"],
   ["จับเสือ{NM}ได้", "{NM} is caught"], ["ทหารหลงป่า เสือ{NM}ยังลอยนวล ภักดี −10", "The troops get lost; {NM} remains free, loyalty −10"],
   ["ไมตรีกับ{N} −15", "Relations with {N} −15"], ["ไมตรีกับ{N} +15", "Relations with {N} +15"], ["ไมตรีกับ{N} +30", "Relations with {N} +30"], ["ไมตรีกับ{N} −30", "Relations with {N} −30"],
   ["ทัพแพ้ เจ้าชายหนีกลับมา ไมตรีกับ{N} −30", "The army is beaten and the prince flees back; relations with {N} −30"], ["ไมตรีกับ{N} −10", "Relations with {N} −10"],
   ["ได้เงินแท่งขึ้นมาเต็มลำ", "A boatload of silver comes up"], ["ฟ้ามัวไปอีกหลายปี ข้าวออกรวงน้อยลง", "Dim skies for years to come; the rice yields less"], ["ซากเรือแตกกระจาย ได้มาแต่เศษกระเบื้อง", "The wreck has broken up; only shards come up"],
   ["ไมตรีกับ{N} +20", "Relations with {N} +20"], ["ไมตรีกับ{N} −20", "Relations with {N} −20"], ["ไมตรีกับ{N} −5", "Relations with {N} −5"], ["ไมตรีกับ{N} +25", "Relations with {N} +25"],
   ["แชมป์ของเราชนะ!", "Our champion wins!"], ["แพ้อย่างหวุดหวิด", "A narrow defeat"], ["ชนะขาด", "A crushing win"], ["ถูกจับได้ว่าใช้ตัวแทน ไมตรี −5", "The ringer is exposed, relations −5"],
   ["ไมตรีกับ{N2} +30 · ไมตรีกับ{N} −15", "Relations with {N2} +30 · relations with {N} −15"], ["ไมตรีกับ{N} +15 · ไมตรีกับ{N2} −20", "Relations with {N} +15 · relations with {N2} −20"]].forEach(add);
  Object.values(CHS_TW).forEach((T) => { if (T.nameEn) I18N_MOD[T.name] = T.nameEn; });
})();
Object.assign(I18N_MOD, {
  "เหตุการณ์แปลก": "A strange event", "ตั้ง${…}ขึ้นแล้ว": "{1} established", "ทรัพย์หรืออิทธิพลไม่พอ": "Not enough treasury or influence",
  "${…}ฝ่ายใต้": "Southern {1}", "${…}ฝ่ายเหนือ": "Northern {1}", "${…}ฝ่ายตะวันออก": "Eastern {1}", "${…}ฝ่ายตะวันตก": "Western {1}",
  "ทัพม้าของข่านหมาป่าขาว": "Horde of the White Wolf Khan",
  "${…}กลับไปรวมกับ${…}อีกครั้ง": "{1} reunites with {2}", "${…}เปลี่ยนชื่อเป็น${…}": "{1} is now called {2}",
  "ยุคผู้พิชิตของ${…}สิ้นสุดลง ทัพใหญ่แตกเป็นกองเล็กกองน้อย": "The conqueror's age in {1} is over; the great army breaks into small bands",
  "ขุนศึกผู้ทะเยอทะยานยึดอำนาจใน${…} รวบรวมทัพใหญ่ ประกาศจะแผ่อำนาจไปทั่วสารทิศ (${…})": "An ambitious warlord seizes power in {1}, gathers a great army and vows to conquer in every direction ({2})",
  "ผู้นำลัทธิชาตินิยมสุดโต่งยึดอำนาจใน${…} เร่งสะสมอาวุธ ประกาศจะทวงดินแดนคืนทุกทิศ (${…})": "An ultranationalist leader seizes power in {1}, arms at speed and vows to reclaim land on every side ({2})",
  "เกิดสงครามกลางเมืองใน${…} ฝ่ายกบฏยึด ${…} เมืองแล้วตั้งตัวเป็น${…} (${…})": "Civil war in {1}: rebels take {2} towns and found {3} ({4})",
  "${…}ลุกฮือขับข้าหลวงของ${…} ตั้งเป็น${…} (${…})": "{1} rises, expels the governors of {2} and becomes {3} ({4})",
  "${…}กับ${…}รวมเผ่าเป็นหนึ่งด้วยการแต่งงานของลูกหัวหน้า (${…})": "{1} and {2} unite through the marriage of their chiefs' children ({3})",
  "${…}กับ${…}รวมกันเป็นหนึ่งด้วยการอภิเษกของราชวงศ์ (${…})": "{1} and {2} unite through a royal marriage ({3})",
  "${…}กับ${…}ลงประชามติรวมเป็นสหพันธรัฐเดียวกัน (${…})": "{1} and {2} vote to unite in one federation ({3})",
  "โลกนี้ต่างจากประวัติศาสตร์จริง": "this world differs from real history",
  "ฝ่ายกบฏที่${…}หนุนตั้ง${…}แยกจาก${…}": "Rebels backed by {1} found {2}, breaking away from {3}",
  "ฝ่ายกบฏชนะ ตั้ง${…}เป็นมิตรกับเรา": "The rebels win and found {1}, friendly to us",
  "ฝ่ายกบฏแพ้ ${…}รู้ว่าเราหนุนหลัง ไมตรี −25": "The rebels lose; {1} knows we backed them, relations −25",
  "${…}แตกเป็นสองรัฐ เกิด${…}": "{1} splits in two; {2} is born",
  "${…}ถูกลอบสังหาร": "{1} is assassinated", "แผนร้ายล้มเหลว": "The plot fails",
  "จับตัวการได้": "The mastermind is caught", "ตัวการหลบหนี": "The mastermind escapes",
  "จับได้ น้ำมันปลาขายได้ทั้งปี": "Caught: fish oil to sell all year", "เรือล่มไปสองลำ": "Two boats are lost",
  "ยุวกษัตริย์ขึ้นครอง${…} ปลด${…}จากการเป็นเมืองขึ้น": "The young king takes the throne of {1} and frees {2} from vassalage",
  "โอรสของเจ้าหญิง${…}ขึ้นครอง${…} ยอมเป็นประเทศราชของ${…}": "Princess {1}'s son takes the throne of {2} and becomes a vassal of {3}",
  "${…}ขึ้นตรงต่อ${…}แล้ว": "{1} now answers to {2}",
  "${…} ร่อนข้ามแม่น้ำได้สำเร็จ มนุษย์บินได้ก่อนโลกจริงหลายร้อยปี": "{1} glides across the river: people fly centuries before the real world",
  // lasting institutions
  "ดาบเหล็กฟ้า": "Sky-iron blades", "ทหารเชื่อว่าดาบจากฟ้าไม่มีวันหัก": "The soldiers believe blades from heaven never break",
  "ทัพของแม่ทัพผู้แปรพักตร์": "The defector general's army", "ทหารผ่านศึกจากต่างแดน": "Veterans from abroad",
  "แผนผังป้อมค่ายของข้าศึก": "Maps of the enemy forts", "รู้จุดอ่อนของเพื่อนบ้าน": "We know our neighbour's weak points",
  "ทหารรับจ้าง": "Mercenaries", "ทหารอาชีพที่ซื้อด้วยเงิน": "Professional soldiers bought with gold",
  "ทหารรับจ้างรักษาด่าน": "Mercenary frontier guards", "กองทหารรับจ้างขนาดเล็ก": "A small mercenary company",
  "กองเรือของราชินีโจรสลัด": "The pirate queen's fleet", "อดีตโจรสลัดคุ้มกันเรือสินค้า": "Former pirates escort the merchantmen",
  "เสนาบดีจากสมาคมลับ": "A minister from the secret society", "คนเก่งแต่มีนายสองคน": "Able, but serving two masters",
  "กองทหารผู้อพยพ": "Migrant regiments", "ทหารที่ไม่มีบ้านให้กลับ": "Soldiers with no home to return to",
  "ช่างหลวงผู้ล้ำยุค": "The royal engineer ahead of his time", "นักประดิษฐ์ประจำราชสำนัก": "Court inventor",
  "ตำรับยาหมอป่า": "The forest healer's recipe", "ยาต้มที่ได้ผลจริง": "A brew that really works",
  "ทหารพรานจากชุมโจร": "Rangers from the bandit band", "อดีตโจรผู้ชำนาญป่า": "Former bandits who know the forest",
  "ข่าวกรองจากสายลับสองหน้า": "Intelligence from a double agent", "รู้แผนของเพื่อนบ้านก่อนเขาลงมือ": "We know our neighbour's plans before they act",
  "ป้อมรับมือผู้พิชิต": "Forts against the conqueror", "กำแพงและด่านที่สร้างใหม่": "New walls and border posts",
  "ปีไร้แสงแดด": "The years without sun", "ฟ้ามัวจากเถ้าภูเขาไฟ": "Skies dimmed by volcanic ash",
  "ยุคทองการค้าทางทะเล": "Golden age of sea trade", "สำเภาเต็มท่าเรือ": "Junks crowd every harbour",
  // twists (names in the chronicle card and divergence lines)
  "มองโกลมาช้า": "The Mongols come late", "มองโกลมาเร็ว": "The Mongols come early", "มองโกลแกร่งกว่าเดิม": "Stronger Mongols", "มองโกลไม่ลงใต้": "The Mongols never come south",
  "ยุโรปมาเร็ว": "Europeans arrive early", "ยุโรปมาช้า": "Europeans arrive late", "ราชวงศ์ถังล่มเร็ว": "The Tang fall early", "ราชวงศ์หมิงล่มเร็ว": "The Ming fall early",
  "อิสลามแผ่เร็ว": "Islam spreads fast", "พุทธแผ่เร็ว": "Buddhism spreads fast", "โรคระบาดใหญ่": "The great plague", "ฤดูหนาวภูเขาไฟ": "Volcanic winter",
  "ทัพม้าทุ่งหญ้า": "The steppe horde", "รัฐเอเชียปฏิรูปก่อนใคร": "An Asian state modernises first",
  "ชนเผ่าทุ่งหญ้ายังรบกันเอง ผู้รวมชาวมองโกลยังไม่ปรากฏ (${…}: เจงกีสข่านรวมชนเผ่ามองโกลใน ค.ศ. 1206 ในแผ่นดินนี้จะช้าไปราว ${…} ปี)": "The steppe tribes still fight among themselves; no one has yet united the Mongols ({1}: Genghis Khan united them in 1206; here it will come about {2} years late)",
  "ข่านหนุ่มผู้เฉียบขาดรวมชนเผ่ามองโกลได้เร็วเกินคาด (${…}: เร็วกว่าประวัติศาสตร์จริงราว ${…} ปี)": "A ruthless young khan unites the Mongol tribes sooner than anyone expected ({1}: about {2} years earlier than in real history)",
  "ทัพม้ามองโกลรุ่นนี้ทั้งมากกว่าและกระหายสงครามยิ่งกว่าเดิม (${…}: มองโกลในแผ่นดินนี้แข็งแกร่งกว่าในบันทึก)": "This generation of Mongol horsemen is larger and hungrier for war ({1}: the Mongols here are stronger than the records say)",
  "ข่านใหญ่สิ้นพระชนม์กลางทัพ ทัพมองโกลถอนกลับก่อนข้ามเทือกเขาลงยูนนาน (${…}: กุบไลข่านพิชิตต้าหลี่ ค.ศ. 1253 แล้วบุกไดเวียดและพุกาม)": "The Great Khan dies on campaign and the Mongol armies turn back before crossing into Yunnan ({1}: Kublai Khan took Dali in 1253, then invaded Dai Viet and Pagan)",
  "พุกามรอดพ้นจากทัพมองโกล (${…}: มองโกลบุกพุกาม ค.ศ. 1287)": "Pagan is spared the Mongol armies ({1}: the Mongols invaded Pagan in 1287)",
  "นักเดินเรือยุโรปแล่นอ้อมแอฟริกามาถึงทะเลตะวันออกเร็วเกินคาด (${…}: เร็วกว่าประวัติศาสตร์จริงราว ${…} ปี)": "European navigators round Africa into the eastern seas sooner than anyone expected ({1}: about {2} years earlier than in real history)",
  "ยุโรปยังวุ่นกับสงครามในบ้าน ยังไม่มีเรือยุโรปลำใดอ้อมแอฟริกามาถึงอินเดีย (${…}: วาสโก ดา กามาถึงอินเดีย ค.ศ. 1498 ในแผ่นดินนี้จะช้าไปราว ${…} ปี)": "Europe is still busy with its own wars; no European ship has yet rounded Africa to India ({1}: Vasco da Gama reached India in 1498; here it will come about {2} years late)",
  "กบฏชาวนาลุกลามจนราชสำนักถังคุมไม่อยู่ (${…}: ราชวงศ์ถังล่มเร็วกว่าจริงราว ${…} ปี)": "Peasant revolts spread beyond the Tang court's control ({1}: the Tang fall about {2} years earlier than in reality)",
  "ฝนแล้งต่อเนื่องและกบฏชาวนาทำให้ราชสำนักหมิงทรุดเร็ว แมนจูฉวยโอกาสบุกลงใต้ (${…}: เร็วกว่า ค.ศ. 1644 ราว ${…} ปี)": "Endless droughts and peasant revolts bring the Ming court down early, and the Manchus seize the chance to march south ({1}: about {2} years before 1644)",
  "พ่อค้าและนักพรตซูฟีพาอิสลามแผ่ไปตามเมืองท่าหมู่เกาะอย่างรวดเร็ว ${…} รัฐเปลี่ยนมานับถืออิสลาม (${…}: อิสลามแผ่ในหมู่เกาะช้ากว่านี้เป็นร้อยปี)": "Merchants and Sufi mystics carry Islam swiftly through the island ports; {1} states convert ({2}: Islam spread through the islands a century or more later)",
  "คณะสงฆ์จากอินเดียและลังกาเดินทางมาไม่ขาดสาย ราชสำนัก ${…} แห่งบนแผ่นดินใหญ่หันมานับถือพุทธ (${…}: พุทธศาสนาแผ่ทั่วแผ่นดินใหญ่ช้ากว่านี้หลายร้อยปี)": "Monks from India and Lanka arrive in an endless stream; {1} mainland courts turn Buddhist ({2}: Buddhism spread across the mainland centuries later)",
  "โรคระบาดใหญ่แผ่จากเมืองท่าไปทั่วภูมิภาค ผู้คนล้มตายราว ${…}% (${…}: ไม่มีโรคระบาดครั้งนี้ในบันทึก)": "A great plague spreads from the ports across the region, killing about {1}% ({2}: no such plague is recorded)",
  "ภูเขาไฟลูกใหญ่ในหมู่เกาะระเบิด ฟ้ามัวและหนาวเย็นไปเกือบสิบปี ข้าวไม่ออกรวงไปทั่ว (${…}: ไม่มีการระเบิดครั้งนี้ในบันทึก)": "A great volcano in the islands erupts; the skies stay dim and cold for nearly ten years and the rice fails everywhere ({1}: no such eruption is recorded)",
  "ข่านหมาป่าขาวรวมชนเผ่าทุ่งหญ้าเป็นทัพม้ามหึมา หันหัวม้าลงใต้สู่แผ่นดินจีน (${…}: ไม่มีจักรวรรดิทุ่งหญ้าเช่นนี้ในช่วงนี้)": "The White Wolf Khan unites the steppe tribes into a vast horde and turns south toward China ({1}: no such steppe empire existed at this time)",
  "${…}ตั้งโรงหล่อปืนและฝึกทัพแบบใหม่ก่อนชาติใดในเอเชีย (${…}: การปฏิรูปเช่นนี้เกิดช้ากว่านี้มาก)": "{1} builds gun foundries and drills a modern army before any other Asian state ({2}: such reforms came much later)",
  "ลมมรสุมดีติดต่อกันหลายสิบปี สำเภาจากจีน อินเดีย และอาหรับแน่นทุกเมืองท่า (${…}: การค้ารุ่งเรืองเร็วและแรงกว่าในบันทึก)": "Decades of kind monsoons fill every port with junks from China, India and Arabia ({1}: trade boomed sooner and stronger than the records say)",
  // chronicle card
  "โลกที่ไม่เหมือนเดิม": "A world unlike before", "${…} ความต่าง": "{1} divergences",
  "เหตุการณ์ใหญ่ของโลกในเกมนี้ที่ไม่ตรงกับประวัติศาสตร์จริง (เฉพาะที่เกิดขึ้นแล้ว)": "Great world events in this game that differ from real history (only those that have happened)",
  "ยังไม่มีเหตุการณ์ใหญ่ที่เบี่ยงจากประวัติศาสตร์จริง โลกนี้อาจซ่อนอะไรไว้": "No great event has strayed from real history yet. This world may be hiding something.",
  "เหตุการณ์แปลก ${…} ครั้ง · เรื่องที่ตามมา ${…} ครั้ง · การเปลี่ยนแปลงบนแผนที่ ${…} ครั้ง (ผู้พิชิต ${…} · แตกแยก ${…} · ลุกฮือ ${…} · รวมชาติ ${…})": "Strange events {1} · follow-ups {2} · map changes {3} (conquerors {4} · splits {5} · revolts {6} · unions {7})",
  // guide
  "โลกที่ไม่ซ้ำเดิม": "A world that never repeats",
  "ทุกเกมมีโลกเป็นของตัวเอง กำหนดจากเลขสุ่มของเกม (seed) จึงเล่นซ้ำ seed เดิมได้ผลเดิม แต่เกมใหม่แต่ละเกมจะต่างกัน": "Every game has its own world, fixed by the game's seed: the same seed replays the same way, but each new game is different.",
  "นิสัยของรัฐ: รัฐ AI ทุกแห่งมีนิสัยประจำตัว ความก้าวร้าว ×0.6–1.4 (เฉลี่ย 1) กำลังทัพ ×0.88–1.12 และความมั่นคงภายใน เพื่อนบ้านที่ใจเย็นในเกมหนึ่งอาจกระหายสงครามในอีกเกม": "State temperament: every AI state has its own character, aggression ×0.6–1.4 (average 1), army ×0.88–1.12 and internal stability. A calm neighbour in one game may be a warmonger in the next.",
  "เหตุการณ์เบี่ยงประวัติศาสตร์: ทุกเกมสุ่มเหตุการณ์ใหญ่ของโลก 3–5 อย่างที่จะไม่ตรงกับประวัติศาสตร์จริง (บางเรื่องมาเร็ว บางเรื่องมาช้า บางเรื่องไม่เกิด และบางเรื่องไม่เคยมีในบันทึก) ไม่บอกล่วงหน้า เมื่อเกิดขึ้นแล้วจะบันทึกไว้ในแท็บพงศาวดาร": "History twists: each game rolls 3–5 great world events that will not match real history (some come early, some late, some never, and some were never recorded). They are not announced; once they happen they are listed in the Chronicle tab.",
  "เหตุการณ์แปลก: ราวทุก 6–11 รอบเวลา (ยุคโบราณ 1 รอบ = 2–5 ปี ยุคใหม่ 1 รอบ = 1 ปี) จะมีเรื่องแปลกเกิดขึ้น บ่อยขึ้นเมื่อแผ่นดินกว้าง (×0.8 เมื่อเกิน 10 พื้นที่ ×0.65 เมื่อเกิน 25) จากสำรับกว่า 60 เรื่องที่สับไพ่ไว้ เรื่องเดิมจะไม่วนกลับมาจนกว่าเรื่องอื่นจะออกเกือบหมด บางเรื่องจะย้อนกลับมาอีกหลายปีต่อมาและจำได้ว่าเราเลือกอะไรไว้": "Strange events: roughly every 6–11 time steps (ancient eras: one step = 2–5 years; modern: one year) something strange happens, more often in a large realm (×0.8 above 10 areas, ×0.65 above 25), drawn from a shuffled deck of over 60 stories. A story does not come back until most others have been seen; some return years later and remember what you chose.",
  "ค่าใช้จ่ายในเหตุการณ์แปลก = max(ขั้นต่ำ, รายได้ต่อปี × จำนวนปี) จึงพอดีกับทุกยุค ผลบางทางเลือกขึ้นกับโชค": "Costs in strange events = max(floor, yearly income × years), so they fit every era. Some outcomes depend on luck.",
  "โลกที่เคลื่อนไหว: ทุก 20–50 ปี (ยุคโบราณ 35–65 ปี) จะมีความเปลี่ยนแปลงในหมู่รัฐ AI หนึ่งอย่าง ผู้พิชิตผงาดขึ้น (ก้าวร้าว ×1.7–2.5 ทัพ ×1.2–1.45 นาน 25–45 ปี ไม่เกินสองรายพร้อมกัน) รัฐใหญ่ 6 พื้นที่ขึ้นไปแตกเป็นสองฝ่าย หัวเมืองลุกฮือตั้งรัฐใหม่ หรือรัฐเล็กสองแห่งรวมกัน ไม่แตะแผ่นดินของเราหรือเมืองบริวารของเรา และมีรัฐใหม่จากเหตุนี้พร้อมกันไม่เกิน 7 แห่ง": "A living world: every 20–50 years (35–65 in ancient times) one change happens among the AI states: a conqueror rises (aggression ×1.7–2.5, army ×1.2–1.45 for 25–45 years, at most two at once), a state of 6+ areas splits in two, a province revolts into a new state, or two small states unite. Our land and our vassals are never touched, and at most 7 such new states exist at once.",
});
