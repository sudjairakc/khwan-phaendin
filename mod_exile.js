"use strict";
/* ============================================================
 * mod_exile: แพ้แล้วยังไม่จบ — รัฐบาลพลัดถิ่น · รัฐทายาท · ลุกฮือกู้ชาติ
 * Adds choices to the "gameover" event. Exile does not run the realm with zero regions (the engine, UI and other
 * systems assume at least one): a friendly state lends one refuge region at once, and a restoration counter may
 * later offer back the old capital. State: S.player.exile, S.player.exlMem (lazy, JSON only). Deterministic (rng only).
 * ============================================================ */
const EXL_MAX_SUCC_REGS = 30;

/* memory of who we were, refreshed every 10 years while we still hold land */
function exlRemember() {
  const P = S.player, mine = playerRegions(); if (!mine.length || !S.regions[P.capital] || S.regions[P.capital].owner !== "P") return;
  P.exlMem = { y: S.year, core: domEth(S.regions[P.capital].eth), regs: mine.sort((a, b) => b.pop - a.pop).slice(0, 60).map((r) => r.id), vas: vassals().map((v) => v.id) };
}
function exlCore() { const P = S.player; return (P.exlMem && P.exlMem.core) || domEth(S.regions[P.capital].eth); }
function exlCoreName() { const e = exlCore(); return DATA.ETH[e] ? DATA.ETH[e].name : e; }
function exlFaith() { const k = S.player.religion && S.player.religion.key; return k && k !== "phi" ? k : null; }
function exlOwnerMap() { const m = {}; for (const id in S.regions) { const o = S.regions[id].owner; (m[o] || (m[o] = [])).push(id); } return m; }
/* ties between us and a living polity */
function exlTies(id) {
  const P = S.player, p = S.polities[id], mem = P.exlMem || { vas: [], regs: [] };
  const vassal = p.tributeTo === "P", ally = typeof isAlly === "function" && !!P.dip && isAlly(id), exv = (mem.vas || []).includes(id);
  const faith = !!exlFaith() && p.faith === exlFaith();
  const home = S.regions[p.home], cult = home ? home.eth[exlCore()] || 0 : 0;
  return { vassal, ally, exv, faith, cult, score: p.rel + (vassal ? 50 : 0) + (ally ? 40 : 0) + (exv ? 25 : 0) + (faith ? 20 : 0) + cult * 40 };
}
function exlTieText(t) { return [t.vassal ? "รัฐบริวารของเรา" : "", t.ally ? "พันธมิตร" : "", t.exv ? "อดีตรัฐบริวาร" : "", t.faith ? "ศาสนาเดียวกัน" : "", t.cult >= 0.4 ? "คนวัฒนธรรมเดียวกัน" : ""].filter(Boolean).join(" ") || "เป็นมิตร"; }
function exlOccupier() { const r = S.regions[S.player.capital]; return r ? r.owner : null; }

/* (1) exile: a friendly state with 2+ regions lends one */
function exlHost() {
  const map = exlOwnerMap(), occ = exlOccupier(), mem = S.player.exlMem || { regs: [] }, old = new Set(mem.regs || []);
  let best = null;
  for (const id in S.polities) {
    const p = S.polities[id]; if (id === "P" || !p.alive) continue;
    const regs = map[id] || []; if (regs.length < 2) continue;
    const t = exlTies(id);
    if (id === occ && !t.vassal && !t.ally) continue;
    if (!(t.vassal || t.ally || t.exv || (t.faith && p.rel >= 0) || p.rel >= 25 || (t.cult >= 0.4 && p.rel >= 0)) || t.score < 30) continue;
    if (!best || t.score > best.t.score) best = { id, t, regs };
  }
  if (!best) return null;
  const cand = best.regs.filter((r) => r !== S.polities[best.id].home);
  const near = (r) => old.has(r) || [...MAP.adj[r]].some((n) => old.has(n));
  cand.sort((a, b) => (near(b) ? 1 : 0) - (near(a) ? 1 : 0) || S.regions[a].pop - S.regions[b].pop || (a < b ? -1 : 1));
  return { id: best.id, t: best.t, refuge: cand[0] };
}
/* (2) successor: a living state of our people / faith, or our vassal / ally / ex-vassal */
function exlSuccessors() {
  const map = exlOwnerMap(), occ = exlOccupier(), out = [];
  for (const id in S.polities) {
    const p = S.polities[id]; if (id === "P" || !p.alive || p.basePower || p.tag === "west") continue;
    const n = (map[id] || []).length; if (!n || n > EXL_MAX_SUCC_REGS) continue;
    const t = exlTies(id);
    if (id === occ && !t.vassal && !t.ally) continue;
    if (!(t.vassal || t.ally || t.exv || (t.faith && p.rel >= 0) || t.cult >= 0.5)) continue;
    out.push({ id, n, t });
  }
  return out.sort((a, b) => b.t.score - a.t.score || (a.id < b.id ? -1 : 1)).slice(0, 3);
}
/* (3) uprising: the foreign-held region where our people (and faith) are strongest */
function exlUprising() {
  const core = exlCore(), f = exlFaith(), old = new Set((S.player.exlMem || {}).regs || []);
  let best = null;
  for (const id in S.regions) {
    const r = S.regions[id], p = S.polities[r.owner]; if (r.owner === "P" || !p || !p.alive) continue;
    const share = r.eth[core] || 0; if (share < 0.35) continue;
    const sc = share + (f ? (r.rels[f] || 0) * 0.3 : 0) + (old.has(id) ? 0.15 : 0);
    if (!best || sc > best.sc || (sc === best.sc && id < best.id)) best = { id, sc, share, owner: r.owner };
  }
  return best;
}

/* bring the player back to life after any of the three choices */
function exlRevive() {
  const P = S.player;
  if (typeof cw === "function" && typeof endWar === "function") cw().slice().forEach((w) => endWar(w, "", "info"));
  if (P.gwar) { (P.gwar.enemies || []).forEach((id) => { if (S.polities[id]) delete S.polities[id].warBoost; }); P.gwar = null; delete S.cooldown.gw; }
  P.tributeTo = null; P.exile = null;
  S.ended = false; S.gameOver = null;
  S.sandbox = !!S.finalDone || (S.chapter || 0) >= DATA.CHAPTERS.length;
  S.queue = S.queue.filter((e) => e.def !== "gameover" && !(e.def === "rebellion" && e.params && S.regions[e.params.region] && S.regions[e.params.region].owner !== "P"));
  P.weariness = 0; P.shock = Math.min(P.shock, 30);
  P.exlCount = (P.exlCount || 0) + 1;
}
function exlFixCapital(pref) {
  const P = S.player;
  if (pref && S.regions[pref] && S.regions[pref].owner === "P") P.capital = pref;
  else { const mine = playerRegions().sort((a, b) => b.pop - a.pop || (a.id < b.id ? -1 : 1)); if (mine.length) P.capital = mine[0].id; }
  ensureProvinces();
}
function exlFloor(k, v) { S.player[k] = Math.max(S.player[k], v); }

function exlDoExile() {
  const H = exlHost(); if (!H || !H.refuge) return "ไม่มีรัฐใดรับรัฐบาลพลัดถิ่นแล้ว";
  const P = S.player, host = S.polities[H.id], oldCap = P.capital, occ = exlOccupier();
  exlRevive();
  transferRegion(H.refuge, "P", 65);
  exlFixCapital(H.refuge);
  P.exile = { host: H.id, oldCap, occ, since: S.year, n: 0 };
  host.rel = clamp(host.rel + 10, -100, 100);
  if (typeof setTreaty === "function" && P.dip) setTreaty(H.id, "nap", S.year + 30);
  exlFloor("legit", 40); exlFloor("stab", 40); exlFloor("treasury", 30); exlFloor("influence", 20);
  log(`${S.nation} ตั้งรัฐบาลพลัดถิ่นที่${regName(H.refuge)} ภายใต้การคุ้มครองของ${host.name} รอวันกลับ${regName(oldCap)}`, "gov");
  addDivergence(`${S.nation} ไม่สิ้นชาติ ตั้งรัฐบาลพลัดถิ่นใต้ร่มเงา${host.name}`);
  return `ตั้งรัฐบาลพลัดถิ่นที่${regName(H.refuge)}`;
}
function exlDoSuccessor(id) {
  const P = S.player, pol = S.polities[id];
  if (!pol || !pol.alive) return "รัฐนั้นไม่อยู่แล้ว";
  const regs = Object.keys(S.regions).filter((r) => S.regions[r].owner === id);
  if (!regs.length) return "รัฐนั้นไม่เหลือดินแดนแล้ว";
  const oldName = S.nation, home = pol.home;
  exlRevive();
  for (const pid in S.polities) if (pid !== id && S.polities[pid].tributeTo === id) S.polities[pid].tributeTo = "P";
  if (P.dip) { delete P.dip.t[id]; if (P.dip.ai) P.dip.ai = P.dip.ai.filter((x) => x[0] !== id && x[1] !== id); }
  pol.tributeTo = null;
  regs.forEach((r) => transferRegion(r, "P", 55));
  pol.alive = false;
  S.nation = pol.name; S.polities.P.name = pol.name;
  exlFixCapital(home);
  P.central = Math.round(P.central * 0.6);
  exlFloor("legit", 45); exlFloor("stab", 45); exlFloor("cohesion", 50); exlFloor("treasury", 50); exlFloor("influence", 25);
  if (S.year >= 1900) log(`รัฐบาล${oldName}ที่เหลือรอดรวมเข้ากับ${pol.name} ความรู้และตำราของ${oldName}สืบต่อในแผ่นดินใหม่`, "gov");
  else log(`ราชสำนัก${oldName}ที่เหลือรอดรวมเข้ากับ${pol.name} ความรู้และตำราของ${oldName}สืบต่อในแผ่นดินใหม่`, "gov");
  addDivergence(`${oldName}สืบทอดต่อเป็น${pol.name}`);
  return `${oldName}สืบทอดเป็น${pol.name}`;
}
function exlDoUprising() {
  const U = exlUprising(); if (!U) return "ไม่เหลือดินแดนที่คนของเราเป็นส่วนใหญ่แล้ว";
  const P = S.player, owner = U.owner, pol = S.polities[owner];
  const nOwn = Object.keys(S.regions).filter((r) => S.regions[r].owner === owner).length;
  exlRevive();
  transferRegion(U.id, "P", 70);
  exlFixCapital(U.id);
  exlFloor("legit", 50); exlFloor("stab", 45); exlFloor("treasury", 30); exlFloor("influence", 20);
  log(`ผู้คนที่${regName(U.id)}ลุกฮือขับไล่${pol.name} ตั้ง${S.nation}ขึ้นใหม่`, "war");
  addDivergence(`${S.nation} ฟื้นคืนจากการลุกฮือกู้ชาติที่${regName(U.id)}`);
  if (nOwn > 1 && pol.alive && typeof declareWar === "function") {
    const w = declareWar(owner, owner);
    if (w) { w.esieges.push({ r: U.id, prog: 0, y: S.year }); pol.rel = clamp(pol.rel - 30, -100, 100); }
    return `ลุกฮือสำเร็จที่${regName(U.id)} ${pol.name}ยกทัพมาปราบ`;
  }
  return `ลุกฮือสำเร็จที่${regName(U.id)}`;
}

/* ---------- restoration of the old capital ---------- */
function exlRestoreOdds(E) {
  const r = S.regions[E.oldCap], own = S.polities[r.owner], yrs = S.year - E.since;
  const weak = !!own && (atWarWith(r.owner) || polityPower(r.owner) < armyPower() * 1.5);
  return { weak, yrs, odds: clamp(0.3 + (weak ? 0.25 : 0) + Math.min(0.2, yrs / 200) + (r.eth[exlCore()] || 0) * 0.2, 0.1, 0.85) };
}
function exlTick(dt) {
  const P = S.player;
  if (!S.ended && (!P.exlMem || S.year - P.exlMem.y >= 10)) exlRemember();
  const E = P.exile; if (!E || S.ended) return;
  const oc = S.regions[E.oldCap];
  if (!oc) { P.exile = null; return; }
  if (oc.owner === "P") { P.exile = null; log(`${regName(E.oldCap)}กลับมาอยู่กับ${S.nation}แล้ว รัฐบาลพลัดถิ่นสิ้นสุดลง`, "good"); return; }
  const yrs = S.year - E.since;
  if (yrs > 150) { P.exile = null; log(`${S.nation} ลงหลักปักฐานในแผ่นดินใหม่ เลิกนับวันกลับ${regName(E.oldCap)}`, "gov"); return; }
  if (yrs < 8 || S.cooldown.exl_restore || !S.polities[oc.owner] || !S.polities[oc.owner].alive) return;
  const k = exlRestoreOdds(E);
  if (chance(0.02 + (k.weak ? 0.06 : 0) + (yrs >= 40 ? 0.04 : 0), dt)) { S.cooldown.exl_restore = S.year + 10; E.n++; queueEvent("exl_restore", { region: E.oldCap }); }
}
function exlRestore(force) {
  const P = S.player, E = P.exile; if (!E) return "รัฐบาลพลัดถิ่นสิ้นสุดไปแล้ว";
  const r = S.regions[E.oldCap], owner = r.owner, pol = S.polities[owner], yrs = S.year - E.since;
  const nOwn = Object.keys(S.regions).filter((x) => S.regions[x].owner === owner).length;
  transferRegion(E.oldCap, "P", force ? 30 : 45);
  exlFixCapital(E.oldCap);
  P.exile = null;
  P.legit = clamp(P.legit + 8, 0, 100);
  log(`${S.nation} กลับคืนสู่${regName(E.oldCap)} หลังลี้ภัย ${yrs} ปี`, "good");
  addDivergenceOnce("exl_back_" + E.oldCap + "_" + E.since, `${S.nation} กลับคืนสู่${regName(E.oldCap)}หลังเป็นรัฐบาลพลัดถิ่น ${yrs} ปี`);
  if (force && pol && pol.alive && nOwn > 1) {
    pol.rel = clamp(pol.rel - 30, -100, 100);
    if (rng() < 0.5 && typeof declareWar === "function" && !atWarWith(owner)) { const w = declareWar(owner, owner); if (w) w.esieges.push({ r: E.oldCap, prog: 0, y: S.year }); return `ยึด${regName(E.oldCap)}คืนได้ ${pol.name}ประกาศสงครามเอาคืน`; }
  }
  return `ได้${regName(E.oldCap)}คืน`;
}
EV.exl_restore = {
  title: () => "โอกาสกลับคืนเมืองหลวงเดิม",
  body: (p) => { const r = S.regions[p.region], pol = r && S.polities[r.owner]; return `ข่าวจาก${regName(p.region)}: ${pol ? pol.name : "ผู้ยึดครอง"}กำลังอ่อนแรง ชาวเมืองเดิมยังจำ${S.nation}ได้ รัฐบาลพลัดถิ่นต้องตัดสินใจ`; },
  choices: (p) => {
    const P = S.player, E = P.exile, r = S.regions[p.region], ok = !!E && E.oldCap === p.region && r && r.owner !== "P" && S.polities[r.owner] && S.polities[r.owner].alive;
    if (!ok) return [{ label: "โอกาสผ่านไปแล้ว", hint: "", act: () => "สถานการณ์เปลี่ยนไปแล้ว" }];
    const k = exlRestoreOdds(E), pol = S.polities[r.owner], c = Math.round(Math.max(50, (typeof avgIncome === "function" && P.eco ? avgIncome() : 10) * 3));
    const talk = pol.rel >= 0 || k.weak || pol.tributeTo === "P";
    const still = () => { const E2 = S.player.exile, r2 = S.regions[p.region]; return !!E2 && E2.oldCap === p.region && r2.owner !== "P" && S.polities[r2.owner] && S.polities[r2.owner].alive; };
    return [
      { label: "ลุกฮือยึดเมืองหลวงคืน", hint: `โอกาส ${pct(k.odds)}% · สำเร็จ: ได้เมืองคืน แต่${pol.name}อาจประกาศสงคราม · ล้มเหลว: ชอบธรรม −5`, act: () => { if (!still()) return "สถานการณ์เปลี่ยนไปแล้ว"; if (rng() < exlRestoreOdds(S.player.exile).odds) return exlRestore(true); S.player.legit = clamp(S.player.legit - 5, 0, 100); return "การลุกฮือถูกปราบ ชอบธรรม −5"; } },
      { label: "เจรจาขอคืนโดยสันติ", hint: talk ? `อิทธิพล −20 ทรัพย์ −${c} โอกาส 70%` : `${pol.name}ยังเป็นศัตรูและแข็งแรงเกินกว่าจะเจรจา`, disabled: !talk || P.influence < 20 || P.treasury < c, act: () => { if (!still()) return "สถานการณ์เปลี่ยนไปแล้ว"; S.player.influence -= 20; S.player.treasury = Math.max(0, S.player.treasury - c); if (rng() < 0.7) return exlRestore(false); return "เจรจาไม่สำเร็จ"; } },
      { label: "รอโอกาสต่อไป", hint: "", act: () => "รัฐบาลพลัดถิ่นรอต่อไป" },
    ];
  },
};

/* ---------- gameover choices ---------- */
function exlChoices() {
  const out = [];
  const H = exlHost();
  out.push(H ? { label: "ตั้งรัฐบาลพลัดถิ่น", hint: `${S.polities[H.id].name} (${exlTieText(H.t)}) ให้ที่พักพิงที่${regName(H.refuge)} อาจได้${regName(S.player.capital)}คืนภายหลัง`, act: () => exlDoExile() }
    : { label: "ตั้งรัฐบาลพลัดถิ่น", hint: "ไม่มีรัฐที่เป็นมิตรพอและมีดินแดนมากกว่าหนึ่งแห่งจะให้ที่พักพิง", disabled: true, act: () => "" });
  const succ = exlSuccessors();
  if (succ.length) succ.forEach((s) => { const p = S.polities[s.id]; out.push({ label: `สืบทอดเป็นรัฐทายาท: ${p.name}`, hint: `${exlTieText(s.t)} · ได้ ${s.n} พื้นที่ ใช้ชื่อ${p.name} วิทยาการของเรายังอยู่`, act: () => exlDoSuccessor(s.id) }); });
  else out.push({ label: "สืบทอดเป็นรัฐทายาท", hint: "ไม่มีรัฐพี่น้องร่วมวัฒนธรรม ร่วมศาสนา หรืออดีตรัฐบริวารและพันธมิตรที่ยังอยู่", disabled: true, act: () => "" });
  const U = exlUprising();
  out.push(U ? { label: "ลุกฮือกู้ชาติ", hint: `คนใน${regName(U.id)} ${pct(U.share)}% เป็น${exlCoreName()} พร้อมลุกขึ้นสู้ ${S.polities[U.owner].name}จะยกทัพมาปราบ`, act: () => exlDoUprising() }
    : { label: "ลุกฮือกู้ชาติ", hint: `ไม่เหลือดินแดนที่คนส่วนใหญ่เป็น${exlCoreName()}`, disabled: true, act: () => "" });
  return out;
}
if (EV.gameover) {
  const exlOrigBody = EV.gameover.body;
  EV.gameover.body = (p) => `${exlOrigBody(p)} · แต่ยังไม่สิ้นทุกทาง: ตั้งรัฐบาลพลัดถิ่นกับรัฐที่เป็นมิตร สืบทอดเป็นรัฐทายาทของรัฐพี่น้อง หรือลุกฮือกู้ชาติในแผ่นดินที่คนของเรายังอยู่`;
}

MODS.push({
  id: "exile",
  tick(dt) { exlTick(dt); },
  gameoverChoices() { return exlChoices(); },
  pane(tab) {
    const E = S.player.exile; if (tab !== "overview" || !E) return [];
    const r = S.regions[E.oldCap], pol = r && S.polities[r.owner];
    return [el("div", { class: "card" }, el("div", { class: "row between" }, el("b", { text: "รัฐบาลพลัดถิ่น" }), tag(`${S.year - E.since} ปี`, "warn")),
      el("div", { class: "small muted", text: `รอวันกลับ${regName(E.oldCap)}${pol ? ` (ตอนนี้อยู่ในมือ${pol.name})` : ""} · โอกาสมาถึงบ่อยขึ้นเมื่อผู้ยึดครองอ่อนแอหรือทำสงครามกับเรา` }))];
  },
  load() { const P = S.player; if (P.exile && (!S.regions[P.exile.oldCap])) P.exile = null; },
  fuzz(r) {
    const P = S.player; if (S.ended || S.year < -500 || r() > 0.2 || (P.exlCount || 0) >= 4) return;
    // force a defeat: hand every region to a neighbour, then take one of our own choices at random
    const mine = playerRegions().map((x) => x.id);
    const near = [...new Set(mine.flatMap((x) => [...MAP.adj[x]]))].map((x) => S.regions[x].owner).filter((o) => o !== "P" && S.polities[o] && S.polities[o].alive);
    if (!near.length) return;
    const conq = near[Math.floor(r() * near.length)];
    mine.filter((x) => x !== P.capital).forEach((x) => transferRegion(x, conq, 30));
    transferRegion(P.capital, conq, 30);
    const i = S.queue.findIndex((e) => e.def === "gameover"); if (i < 0) return;
    const e = S.queue.splice(i, 1)[0];
    const ch = exlChoices().filter((c) => !c.disabled);
    if (!ch.length) { S.queue.unshift(e); return; } // nothing possible: the harness sees a real game over
    ch[Math.floor(r() * ch.length)].act();
  },
});

GUIDE_MOD.push({ id: "exile_successor", title: "แพ้แล้วไปต่อ: รัฐบาลพลัดถิ่น รัฐทายาท กู้ชาติ", body: [
  "เมื่อเสียพื้นที่สุดท้าย เหตุการณ์ 'สิ้นแผ่นดิน' มีทางไปต่อสามทาง ทางที่ทำไม่ได้จะเป็นสีเทาพร้อมเหตุผล ทุกทางล้างสงครามเดิมทั้งหมด (สงบศึก 15 ปี) เลิกส่งบรรณาการ และเกมเดินต่อ (หลัง ค.ศ. 2100 เป็นโหมดเล่นต่อไม่สิ้นสุด)",
  "ความผูกพันกับรัฐอื่น = ความสัมพันธ์ + รัฐบริวาร 50 + พันธมิตร 40 + อดีตรัฐบริวาร 25 + ศาสนาเดียวกัน 20 + สัดส่วนคนวัฒนธรรมของเราในเมืองหลักของเขา × 40 (วัฒนธรรมของเรา = ชนกลุ่มใหญ่ในเมืองหลวง จำไว้ทุก 10 ปี)",
  "รัฐบาลพลัดถิ่น: รัฐที่มีความผูกพัน ≥ 30 และเป็นบริวาร พันธมิตร อดีตบริวาร ร่วมศาสนา ความสัมพันธ์ ≥ 25 หรือร่วมวัฒนธรรม ≥ 40% และมีอย่างน้อยสองพื้นที่ ยกพื้นที่เล็กที่สุดที่ไม่ใช่เมืองหลักให้หนึ่งแห่ง (เลือกที่ติดดินแดนเก่าก่อน) ได้สัญญาไม่รุกราน 30 ปี",
  "กู้เมืองหลวงเดิม: หลังลี้ภัย 8 ปี โอกาสปีละ 2% + 6% ถ้าผู้ยึดครองอ่อนแอ (กำลังน้อยกว่า 1.5 เท่าของเราหรือรบกับเรา) + 4% หลัง 40 ปี เว้น 10 ปีต่อครั้ง · ลุกฮือสำเร็จ = 30% + 25% ถ้าอ่อนแอ + min(20%, ปี/200) + สัดส่วนคนของเราในเมือง × 20% (10–85%) ผู้ยึดครองโกรธและอาจประกาศสงคราม 50% · เจรจา 70% ใช้อิทธิพล 20 และทรัพย์ รายได้ × 3 · พ้น 150 ปีเลิกนับ",
  "รัฐทายาท: รัฐที่ยังอยู่ ไม่เกิน 30 พื้นที่ ไม่ใช่มหาอำนาจจากแดนไกล และเป็นบริวาร พันธมิตร อดีตบริวาร ร่วมศาสนา หรือคนวัฒนธรรมเดียวกัน ≥ 50% เลือกได้สูงสุดสามรัฐ เรารับทุกพื้นที่ ชื่อรัฐ และบริวารของเขา วิทยาการ ศาสนา และผู้ปกครองของเรายังอยู่ อำนาจส่วนกลาง × 0.6",
  "ลุกฮือกู้ชาติ: พื้นที่ของผู้อื่นที่คนวัฒนธรรมเรามีอย่างน้อย 35% คะแนน = สัดส่วนคนของเรา + ศาสนาเรา × 0.3 + 0.15 ถ้าเคยเป็นของเรา ได้พื้นที่นั้นคืน (ภักดี 70) และเจ้าของเดิมประกาศสงครามปราบทันทีถ้ายังเหลือดินแดนอื่น",
] });

Object.assign(I18N_MOD, {
  "รัฐบริวารของเรา": "our vassal", "พันธมิตร": "ally", "อดีตรัฐบริวาร": "former vassal", "ศาสนาเดียวกัน": "same faith", "คนวัฒนธรรมเดียวกัน": "same people", "เป็นมิตร": "friendly",
  "ไม่มีรัฐใดรับรัฐบาลพลัดถิ่นแล้ว": "No state will host a government in exile any more",
  "${…} ตั้งรัฐบาลพลัดถิ่นที่${…} ภายใต้การคุ้มครองของ${…} รอวันกลับ${…}": "{1} sets up a government in exile at {2} under the protection of {3}, waiting to return to {4}",
  "${…} ไม่สิ้นชาติ ตั้งรัฐบาลพลัดถิ่นใต้ร่มเงา${…}": "{1} does not perish: a government in exile under the shelter of {2}",
  "ตั้งรัฐบาลพลัดถิ่นที่${…}": "Government in exile set up at {1}",
  "รัฐนั้นไม่อยู่แล้ว": "That state no longer exists", "รัฐนั้นไม่เหลือดินแดนแล้ว": "That state has no land left",
  "ราชสำนัก${…}ที่เหลือรอดรวมเข้ากับ${…} ความรู้และตำราของ${…}สืบต่อในแผ่นดินใหม่": "The surviving court of {1} joins {2}; the knowledge and books of {3} live on in the new realm",
  "รัฐบาล${…}ที่เหลือรอดรวมเข้ากับ${…} ความรู้และตำราของ${…}สืบต่อในแผ่นดินใหม่": "The surviving government of {1} joins {2}; the knowledge and books of {3} live on in the new realm",
  "${…}สืบทอดต่อเป็น${…}": "{1} lives on as {2}", "${…}สืบทอดเป็น${…}": "{1} continues as {2}",
  "ไม่เหลือดินแดนที่คนของเราเป็นส่วนใหญ่แล้ว": "No land is left where our people are the majority",
  "ผู้คนที่${…}ลุกฮือขับไล่${…} ตั้ง${…}ขึ้นใหม่": "The people of {1} rise and drive out {2}, re-founding {3}",
  "${…} ฟื้นคืนจากการลุกฮือกู้ชาติที่${…}": "{1} is reborn in a national uprising at {2}",
  "ลุกฮือสำเร็จที่${…} ${…}ยกทัพมาปราบ": "The uprising at {1} succeeds; {2} marches to crush it", "ลุกฮือสำเร็จที่${…}": "The uprising at {1} succeeds",
  "${…}กลับมาอยู่กับ${…}แล้ว รัฐบาลพลัดถิ่นสิ้นสุดลง": "{1} is back with {2}; the government in exile ends",
  "${…} ลงหลักปักฐานในแผ่นดินใหม่ เลิกนับวันกลับ${…}": "{1} has put down roots in its new land and stops counting the days until it returns to {2}",
  "รัฐบาลพลัดถิ่นสิ้นสุดไปแล้ว": "The government in exile has already ended",
  "${…} กลับคืนสู่${…} หลังลี้ภัย ${…} ปี": "{1} returns to {2} after {3} years in exile",
  "${…} กลับคืนสู่${…}หลังเป็นรัฐบาลพลัดถิ่น ${…} ปี": "{1} returns to {2} after {3} years as a government in exile",
  "ยึด${…}คืนได้ ${…}ประกาศสงครามเอาคืน": "{1} retaken; {2} declares war to win it back", "ได้${…}คืน": "{1} regained",
  "โอกาสกลับคืนเมืองหลวงเดิม": "A chance to regain the old capital",
  "ข่าวจาก${…}: ${…}กำลังอ่อนแรง ชาวเมืองเดิมยังจำ${…}ได้ รัฐบาลพลัดถิ่นต้องตัดสินใจ": "News from {1}: {2} is weakening and the townsfolk still remember {3}. The government in exile must decide",
  "ผู้ยึดครอง": "the occupier", "โอกาสผ่านไปแล้ว": "The chance has passed", "สถานการณ์เปลี่ยนไปแล้ว": "The situation has changed",
  "ลุกฮือยึดเมืองหลวงคืน": "Rise up and retake the capital",
  "โอกาส ${…}% · สำเร็จ: ได้เมืองคืน แต่${…}อาจประกาศสงคราม · ล้มเหลว: ชอบธรรม −5": "{1}% chance · success: the town is ours again, but {2} may declare war · failure: legitimacy −5",
  "การลุกฮือถูกปราบ ชอบธรรม −5": "The uprising is crushed; legitimacy −5",
  "เจรจาขอคืนโดยสันติ": "Negotiate a peaceful return", "อิทธิพล −20 ทรัพย์ −${…} โอกาส 70%": "Influence −20, treasury −{1}, 70% chance",
  "${…}ยังเป็นศัตรูและแข็งแรงเกินกว่าจะเจรจา": "{1} is still hostile and too strong to negotiate with", "เจรจาไม่สำเร็จ": "The talks fail",
  "รอโอกาสต่อไป": "Wait for a better chance", "รัฐบาลพลัดถิ่นรอต่อไป": "The government in exile waits on",
  "ตั้งรัฐบาลพลัดถิ่น": "Form a government in exile",
  "${…} (${…}) ให้ที่พักพิงที่${…} อาจได้${…}คืนภายหลัง": "{1} ({2}) offers refuge at {3}; {4} may be regained later",
  "ไม่มีรัฐที่เป็นมิตรพอและมีดินแดนมากกว่าหนึ่งแห่งจะให้ที่พักพิง": "No state friendly enough, and with more than one region, can offer refuge",
  "สืบทอดเป็นรัฐทายาท: ${…}": "Continue as successor state: {1}", "สืบทอดเป็นรัฐทายาท": "Continue as a successor state",
  "${…} · ได้ ${…} พื้นที่ ใช้ชื่อ${…} วิทยาการของเรายังอยู่": "{1} · gain {2} regions under the name {3}; our technologies remain",
  "ไม่มีรัฐพี่น้องร่วมวัฒนธรรม ร่วมศาสนา หรืออดีตรัฐบริวารและพันธมิตรที่ยังอยู่": "No surviving kindred state of our people or faith, nor any former vassal or ally",
  "ลุกฮือกู้ชาติ": "National uprising",
  "คนใน${…} ${…}% เป็น${…} พร้อมลุกขึ้นสู้ ${…}จะยกทัพมาปราบ": "{2}% of the people of {1} are {3} and ready to rise; {4} will march to crush it",
  "ไม่เหลือดินแดนที่คนส่วนใหญ่เป็น${…}": "No land is left where most people are {1}",
  "แต่ยังไม่สิ้นทุกทาง: ตั้งรัฐบาลพลัดถิ่นกับรัฐที่เป็นมิตร สืบทอดเป็นรัฐทายาทของรัฐพี่น้อง หรือลุกฮือกู้ชาติในแผ่นดินที่คนของเรายังอยู่": "But not every road is closed: form a government in exile with a friendly state, continue as the successor of a kindred state, or rise up where our people still live",
  "${…} · แต่ยังไม่สิ้นทุกทาง: ตั้งรัฐบาลพลัดถิ่นกับรัฐที่เป็นมิตร สืบทอดเป็นรัฐทายาทของรัฐพี่น้อง หรือลุกฮือกู้ชาติในแผ่นดินที่คนของเรายังอยู่": "{1} · But not every road is closed: form a government in exile with a friendly state, continue as the successor of a kindred state, or rise up where our people still live",
  "รัฐบาลพลัดถิ่น": "Government in exile", "${…} ปี": "{1} years",
  "รอวันกลับ${…}${…} · โอกาสมาถึงบ่อยขึ้นเมื่อผู้ยึดครองอ่อนแอหรือทำสงครามกับเรา": "Waiting to return to {1}{2} · chances come more often when the occupier is weak or at war with us",
  " (ตอนนี้อยู่ในมือ${…})": " (now held by {1})",
  "แพ้แล้วไปต่อ: รัฐบาลพลัดถิ่น รัฐทายาท กู้ชาติ": "After defeat: exile, successor state, uprising",
  "เมื่อเสียพื้นที่สุดท้าย เหตุการณ์ 'สิ้นแผ่นดิน' มีทางไปต่อสามทาง ทางที่ทำไม่ได้จะเป็นสีเทาพร้อมเหตุผล ทุกทางล้างสงครามเดิมทั้งหมด (สงบศึก 15 ปี) เลิกส่งบรรณาการ และเกมเดินต่อ (หลัง ค.ศ. 2100 เป็นโหมดเล่นต่อไม่สิ้นสุด)": "When the last region falls, the 'End of the realm' event offers three ways on; impossible ones are greyed out with a reason. Each ends all old wars (15-year truce), cancels any tribute and resumes the game (after 2100 in endless mode)",
  "ความผูกพันกับรัฐอื่น = ความสัมพันธ์ + รัฐบริวาร 50 + พันธมิตร 40 + อดีตรัฐบริวาร 25 + ศาสนาเดียวกัน 20 + สัดส่วนคนวัฒนธรรมของเราในเมืองหลักของเขา × 40 (วัฒนธรรมของเรา = ชนกลุ่มใหญ่ในเมืองหลวง จำไว้ทุก 10 ปี)": "Ties to a state = relations + vassal 50 + ally 40 + former vassal 25 + same faith 20 + share of our people in its home region × 40 (our people = the majority in our capital, remembered every 10 years)",
  "รัฐบาลพลัดถิ่น: รัฐที่มีความผูกพัน ≥ 30 และเป็นบริวาร พันธมิตร อดีตบริวาร ร่วมศาสนา ความสัมพันธ์ ≥ 25 หรือร่วมวัฒนธรรม ≥ 40% และมีอย่างน้อยสองพื้นที่ ยกพื้นที่เล็กที่สุดที่ไม่ใช่เมืองหลักให้หนึ่งแห่ง (เลือกที่ติดดินแดนเก่าก่อน) ได้สัญญาไม่รุกราน 30 ปี": "Exile: a state with ties ≥ 30 that is a vassal, ally, former vassal, same faith, relations ≥ 25 or ≥ 40% our people, and holds at least two regions, lends its smallest non-home region (next to our old land first) and a 30-year non-aggression pact",
  "กู้เมืองหลวงเดิม: หลังลี้ภัย 8 ปี โอกาสปีละ 2% + 6% ถ้าผู้ยึดครองอ่อนแอ (กำลังน้อยกว่า 1.5 เท่าของเราหรือรบกับเรา) + 4% หลัง 40 ปี เว้น 10 ปีต่อครั้ง · ลุกฮือสำเร็จ = 30% + 25% ถ้าอ่อนแอ + min(20%, ปี/200) + สัดส่วนคนของเราในเมือง × 20% (10–85%) ผู้ยึดครองโกรธและอาจประกาศสงคราม 50% · เจรจา 70% ใช้อิทธิพล 20 และทรัพย์ รายได้ × 3 · พ้น 150 ปีเลิกนับ": "Regaining the capital: after 8 years in exile, a chance each year of 2% + 6% if the occupier is weak (under 1.5× our strength or at war with us) + 4% after 40 years, at most once per 10 years · uprising success = 30% + 25% if weak + min(20%, years/200) + share of our people there × 20% (10–85%); the occupier is angered and declares war 50% of the time · talks succeed 70% for 20 influence and income × 3 · the count stops after 150 years",
  "รัฐทายาท: รัฐที่ยังอยู่ ไม่เกิน 30 พื้นที่ ไม่ใช่มหาอำนาจจากแดนไกล และเป็นบริวาร พันธมิตร อดีตบริวาร ร่วมศาสนา หรือคนวัฒนธรรมเดียวกัน ≥ 50% เลือกได้สูงสุดสามรัฐ เรารับทุกพื้นที่ ชื่อรัฐ และบริวารของเขา วิทยาการ ศาสนา และผู้ปกครองของเรายังอยู่ อำนาจส่วนกลาง × 0.6": "Successor state: a surviving state of at most 30 regions, not a distant great power, that is our vassal, ally, former vassal, same faith or ≥ 50% our people; up to three are offered. We take all its regions, its name and its vassals; our technologies, faith and ruler remain; centralisation × 0.6",
  "ลุกฮือกู้ชาติ: พื้นที่ของผู้อื่นที่คนวัฒนธรรมเรามีอย่างน้อย 35% คะแนน = สัดส่วนคนของเรา + ศาสนาเรา × 0.3 + 0.15 ถ้าเคยเป็นของเรา ได้พื้นที่นั้นคืน (ภักดี 70) และเจ้าของเดิมประกาศสงครามปราบทันทีถ้ายังเหลือดินแดนอื่น": "National uprising: a foreign-held region at least 35% our people; score = our share + our faith × 0.3 + 0.15 if it was once ours. We take it (loyalty 70) and its owner declares war at once if it holds other land",
});
