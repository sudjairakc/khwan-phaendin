"use strict";
/* ============================================================
 * mod_colony — self-rule, commonwealth (dominions) and independence movements.
 * State: S.player.colm = { self:{rid:year}, mv:{rid:0..100}, dem:{rid:year}, cw:{pid:{since,hi,cd}}, seq, cdUp, cdDem, stat:{} }
 * Movements only grow in our regions that are colonies (r.colony) or whose people differ from the capital's,
 * never in the capital, and only from the age of nationalism (1800+). Every loss goes through an event or a war.
 * ============================================================ */

function colm_state() {
  const P = S.player;
  if (!P.colm) P.colm = { self: {}, mv: {}, dem: {}, cw: {}, seq: 1, cdUp: 0, cdDem: 0, stat: {} };
  const C = P.colm;
  ["self", "mv", "dem", "cw", "stat"].forEach((k) => { if (!C[k] || typeof C[k] !== "object") C[k] = {}; });
  if (!C.seq) C.seq = 1;
  return C;
}
function colm_stat(k, n = 1) { const C = colm_state(); C.stat[k] = (C.stat[k] || 0) + n; }
function colm_inc() { const E = S.player.eco; return Math.max(2, E && E.last && Number.isFinite(E.last.gross) ? E.last.gross : 2); }
function colm_cost(k) { return Math.round(Math.max(30, colm_inc() * k)); }

/* how different a region is from the capital: 0 same people · 0.35 same language family · 0.75 another family */
function colm_distinct(rid) {
  const P = S.player, cap = S.regions[P.capital], r = S.regions[rid];
  if (!cap || !r) return 0;
  const a = domEth(r.eth), b = domEth(cap.eth);
  if (a === b) return 0;
  const fa = DATA.ETH[a] ? DATA.ETH[a].fam : a, fb = DATA.ETH[b] ? DATA.ETH[b].fam : b;
  return fa === fb ? 0.35 : 0.75;
}
/* a region where self-rule and movements apply: ours, not the capital, a colony or another people */
function colm_eligible(rid) {
  const r = S.regions[rid], P = S.player;
  if (!r || r.owner !== "P" || rid === P.capital) return false;
  return !!r.colony || colm_distinct(rid) > 0;
}
function colm_isSelf(rid) { const C = S.player.colm; return !!(C && C.self[rid] !== undefined && S.regions[rid].owner === "P"); }
function colm_mv(rid) { const C = S.player.colm; return C && C.mv[rid] ? C.mv[rid] : 0; }
/* a free state of the same people just across the border */
function colm_freeKin(rid) {
  const e = domEth(S.regions[rid].eth);
  for (const n of MAP.adj[rid]) {
    const o = S.regions[n]; if (o.owner === "P") continue;
    const pol = S.polities[o.owner];
    if (pol && pol.alive && pol.tributeTo !== "P" && domEth(o.eth) === e) return true;
  }
  return false;
}
function colm_policyMult() { const id = (S.player.minority || {}).id; return { plural: 0.6, assimilate: 1.2, repress: 1.4 }[id] || 1; }
function colm_natFactor() { return S.year < 1800 ? 0 : clamp((S.year - 1790) / 60, 0, 1); }

/* yearly growth and decline of one region's movement (also used for the explanation in the UI) */
function colm_rates(rid) {
  const P = S.player, r = S.regions[rid];
  const dz = colm_distinct(rid), col = !!r.colony, self = colm_isSelf(rid);
  const ident = col ? 0.7 + 0.4 * dz : dz;
  const far = clamp((capitalDistance(rid) - 4) / 12, 0, 1.5);
  const lowLoy = clamp((55 - r.loyalty) / 40, 0, 1);
  const kin = colm_freeKin(rid);
  const push = 0.3 + 0.5 * far + 0.8 * lowLoy + 0.5 * (P.wisdom / 100) + (kin ? 0.7 : 0);
  const decol = S.year >= 1945 ? (col ? 1.8 : 1.2) : 1;
  const thai = DATA.THAI_LAND && DATA.THAI_LAND.includes(rid) ? 0.5 : 1;
  const grow = 1.0 * colm_natFactor() * ident * push * colm_policyMult() * (self ? 0.35 : 1) * decol * thai;
  const fall = 0.8 + (self ? 2 : 0) + Math.max(0, P.cohesion - 55) / 45 * 0.8 + Math.max(0, r.loyalty - 70) / 30;
  return { grow, fall, far, kin, col, dz, self };
}

/* ---------- tick ---------- */
function colm_tick(dt, d) {
  const P = S.player;
  if (!P.colm && S.year < 1700) return; // nothing to do before anyone could care
  const C = colm_state();
  const mine = playerRegions(); if (!mine.length) return;
  const rate = 1 - Math.exp(-0.05 * dt);
  // drop entries for regions we no longer hold
  for (const rid in C.self) if (!S.regions[rid] || S.regions[rid].owner !== "P") delete C.self[rid];
  for (const rid in C.mv) if (!S.regions[rid] || S.regions[rid].owner !== "P" || rid === P.capital) delete C.mv[rid];
  let selfPop = 0;
  for (const r of mine) {
    if (r.id === P.capital) continue;
    const self = C.self[r.id] !== undefined;
    if (self) { selfPop += r.pop; r.loyalty = clamp(r.loyalty + 22 * rate, 0, 100); }
    const elig = !!r.colony || colm_distinct(r.id) > 0;
    let m = C.mv[r.id] || 0;
    if (!elig) { if (m > 0) { m = Math.max(0, m - 3 * dt); if (m > 0) C.mv[r.id] = m; else delete C.mv[r.id]; } continue; }
    if (S.year < 1800 && !m) continue;
    const k = colm_rates(r.id);
    m = clamp(m + (k.grow - k.fall) * dt, 0, 100);
    if (m > 0.05) C.mv[r.id] = Math.round(m * 100) / 100; else delete C.mv[r.id];
    if (m > 10) r.loyalty = clamp(r.loyalty - 8 * (m / 100) * rate, 0, 100);
  }
  // self-rule: the region keeps half of what it would pay
  if (selfPop > 0 && d.pop > 0) P.treasury = Math.max(0, P.treasury - colm_inc() * 0.5 * (selfPop / d.pop) * dt);
  colm_cwTick(C, dt);
  colm_triggers(C, dt);
}

function colm_cwTick(C, dt) {
  const P = S.player, cap = S.regions[P.capital];
  let bonus = 0;
  for (const pid in C.cw) {
    const pol = S.polities[pid], e = C.cw[pid];
    if (!pol || !pol.alive || !polityRegions(pid).length) { delete C.cw[pid]; continue; }
    if (!pol.col_cw) { delete C.cw[pid]; continue; }
    if (atWarWith(pid) || !isAlly(pid) || pol.tributeTo) {
      pol.col_cw = false; delete C.cw[pid];
      log(`${pol.name} ออกจากเครือจักรภพของ${S.nation}`, "bad");
      continue;
    }
    if (!hasTradePact(pid)) setTreaty(pid, "trade", true);
    const home = S.regions[pol.home] || polityRegions(pid)[0];
    const years = S.year - (e.since || S.year);
    const tgt = Math.min(95, 55 + 25 * ethSim(home.eth, cap.eth) + Math.min(15, years / 10));
    pol.rel = clamp(Math.max(50, pol.rel + (tgt - pol.rel) * (1 - Math.exp(-0.03 * dt))), -100, 100);
    const regs = polityRegions(pid);
    regs.forEach((r) => { r.pop *= 1 + 0.0004 * dt; }); // shared market: they prosper too
    bonus += colm_inc() * 0.015 * Math.min(4, regs.length);
    if (pol.rel >= 90) { if (!e.hi) e.hi = S.year; } else e.hi = 0;
    if (e.hi && S.year - e.hi >= 50 && !(e.cd > S.year) && !S.queue.some((q) => q.def === "colm_remerge")) {
      e.cd = S.year + 40; queueEvent("colm_remerge", { pol: pid });
    }
  }
  if (bonus > 0) P.treasury += Math.min(bonus, colm_inc() * 0.08) * dt;
}

function colm_triggers(C, dt) {
  const P = S.player, n = playerRegions().length;
  if (S.year < 1800 || S.ended) return;
  if (S.queue.some((q) => q.def === "colm_demand" || q.def === "colm_uprising")) return;
  const ids = Object.keys(C.mv).filter((rid) => S.regions[rid] && S.regions[rid].owner === "P" && rid !== P.capital).sort((a, b) => C.mv[b] - C.mv[a] || (a < b ? -1 : 1));
  if (!ids.length) return;
  const top = ids[0], m = C.mv[top];
  if (m >= 80 && n >= 5 && !(C.cdUp > S.year) && chance(0.12 + (m - 80) / 100, dt)) {
    C.cdUp = S.year + 25; colm_stat("up");
    queueEvent("colm_uprising", { region: top });
    return;
  }
  if (!(C.cdDem > S.year)) {
    const rid = ids.find((x) => C.mv[x] >= 45 && !(C.dem[x] > S.year));
    if (rid && chance(0.25, dt)) { C.cdDem = S.year + 8; C.dem[rid] = S.year + 30; colm_stat("dem"); queueEvent("colm_demand", { region: rid }); }
  }
  for (const rid in C.dem) if (C.dem[rid] <= S.year) delete C.dem[rid];
}

/* ---------- actions ---------- */
function colm_canRelease(regs) {
  const P = S.player;
  if (!regs.length) return "ไม่มีเมืองให้ปล่อย";
  if (regs.includes(P.capital)) return "ปล่อยเมืองหลวงไม่ได้";
  if (regs.some((rid) => S.regions[rid].owner !== "P")) return "เมืองนี้ไม่ได้อยู่ในมือเราแล้ว";
  if (playerRegions().length - regs.length < 1) return "ต้องเหลือพื้นที่ของเราอย่างน้อยหนึ่งแห่ง";
  return "";
}
function colm_grantSelf(regs, cost) {
  const C = colm_state(), P = S.player;
  regs = regs.filter((rid) => colm_eligible(rid) && C.self[rid] === undefined);
  if (!regs.length) return { ok: false, msg: "ไม่มีเมืองที่ให้ปกครองตนเองได้" };
  if (P.influence < cost) return { ok: false, msg: "อิทธิพลไม่พอ" };
  P.influence -= cost;
  regs.forEach((rid) => { C.self[rid] = S.year; S.regions[rid].loyalty = clamp(S.regions[rid].loyalty + 10, 0, 100); C.mv[rid] = Math.max(0, (C.mv[rid] || 0) - 15); });
  colm_stat("self", regs.length);
  const msg = `${S.nation} ให้${regs.map((x) => REG[x].name).join(" ")} ปกครองตนเอง`;
  log(msg, "gov");
  if (regs.some((x) => S.regions[x].colony)) addDivergenceOnce("colm_self", `${S.nation} ให้อาณานิคมปกครองตนเอง`);
  return { ok: true, msg };
}
function colm_revokeSelf(rid) {
  const C = colm_state(), P = S.player;
  if (C.self[rid] === undefined) return { ok: false, msg: "เมืองนี้ไม่ได้ปกครองตนเอง" };
  if (P.influence < 5) return { ok: false, msg: "อิทธิพลไม่พอ" };
  P.influence -= 5; delete C.self[rid];
  const r = S.regions[rid]; r.loyalty = clamp(r.loyalty - 20, 0, 100);
  if (S.year >= 1800) C.mv[rid] = clamp((C.mv[rid] || 0) + 20, 0, 100);
  const msg = `ยกเลิกการปกครองตนเองของ${REG[rid].name}`; log(msg, "gov");
  return { ok: true, msg };
}
function colm_faithOf(regs) {
  const tot = {};
  regs.forEach((rid) => { const r = S.regions[rid]; for (const k in r.rels) tot[k] = (tot[k] || 0) + r.rels[k] * r.pop; });
  let best = "phi", v = -1; for (const k in tot) if (tot[k] > v) { v = tot[k]; best = k; }
  return best;
}
/* release regions as a free state that joins our commonwealth */
function colm_makeDominion(regs) {
  const C = colm_state(), P = S.player;
  const why = colm_canRelease(regs); if (why) return { ok: false, msg: why };
  const big = regs.slice().sort((a, b) => S.regions[b].pop - S.regions[a].pop)[0];
  const nid = "colcw_" + (C.seq++);
  const name = `เครือรัฐ${REG[big].name}`;
  spawnPolity({ id: nid, name, type: regs.length > 1 ? "kingdom" : "chiefdom", regions: [], aggr: 0.05, milMult: 1.1, faith: colm_faithOf(regs), respectPlayerVassals: true });
  regs.forEach((rid) => { if (S.regions[rid].owner === "P") transferRegion(rid, nid, 70); delete C.self[rid]; delete C.mv[rid]; delete C.dem[rid]; });
  const np = S.polities[nid]; np.alive = true; np.tributeTo = null; np.rel = 70; np.home = big; np.col_cw = true;
  setTreaty(nid, "ally", true); setTreaty(nid, "trade", true); setTreaty(nid, "nap", S.year + 50);
  C.cw[nid] = { since: S.year, hi: 0, cd: 0 };
  P.legit = clamp(P.legit + 2, 0, 100);
  ensureProvinces(); colm_stat("dom");
  log(`${S.nation} ยกฐานะ${regs.map((x) => REG[x].name).join(" ")} เป็น${name} ประเทศในเครือจักรภพ`, "gov");
  addDivergenceOnce("colm_cw", `${S.nation} ตั้งเครือจักรภพ ให้${name}เป็นประเทศอิสระที่ยังเป็นพี่น้องกัน`);
  return { ok: true, msg: `ตั้ง${name}เป็นประเทศในเครือจักรภพ` };
}
function colm_grantIndep(rid, rel) {
  const C = colm_state();
  const why = colm_canRelease([rid]); if (why) return { ok: false, msg: why };
  const nid = "colfree_" + (C.seq++), name = `${REG[rid].name}เสรี`;
  spawnPolity({ id: nid, name, type: "chiefdom", regions: [], aggr: 0.1, milMult: 1.2, faith: colm_faithOf([rid]), respectPlayerVassals: true });
  transferRegion(rid, nid, 60);
  const np = S.polities[nid]; np.alive = true; np.tributeTo = null; np.rel = rel; np.home = rid;
  delete C.self[rid]; delete C.mv[rid]; delete C.dem[rid];
  ensureProvinces(); colm_stat("indep");
  log(`${REG[rid].name} ได้รับเอกราชจาก${S.nation} เป็น${name}`, "gov");
  return { ok: true, msg: `${REG[rid].name} เป็นเอกราช` };
}
/* raise one of our vassals to a commonwealth member */
function colm_raiseVassal(pid) {
  const C = colm_state(), P = S.player, pol = S.polities[pid];
  if (!pol || !pol.alive || pol.tributeTo !== "P") return { ok: false, msg: "ไม่ใช่เมืองบริวารของเรา" };
  if (P.influence < 10) return { ok: false, msg: "อิทธิพลไม่พอ" };
  P.influence -= 10;
  pol.tributeTo = null; pol.col_cw = true; pol.rel = clamp(Math.max(pol.rel, 60) + 10, -100, 100);
  setTreaty(pid, "ally", true); setTreaty(pid, "trade", true); setTreaty(pid, "nap", S.year + 50);
  C.cw[pid] = { since: S.year, hi: 0, cd: 0 }; colm_stat("raise");
  log(`${pol.name} เลิกส่งบรรณาการ เข้าร่วมเครือจักรภพของ${S.nation}`, "gov");
  return { ok: true, msg: `${pol.name} เป็นประเทศในเครือจักรภพ` };
}
function colm_remergeOk(pid) {
  const C = S.player.colm, e = C && C.cw[pid], pol = S.polities[pid];
  if (!e || !pol || !pol.col_cw) return { ok: false, why: "ไม่ใช่สมาชิกเครือจักรภพ" };
  if (atWarWith(pid)) return { ok: false, why: "กำลังรบกันอยู่" };
  if (pol.rel < 90) return { ok: false, why: `ไมตรีต้อง 90+ (ตอนนี้ ${Math.round(pol.rel)})` };
  const y = e.hi ? S.year - e.hi : 0;
  if (y < 50) return { ok: false, why: `ไมตรีสูงต่อเนื่อง ${y}/50 ปี` };
  return { ok: true, why: "" };
}
function colm_remerge(pid) {
  const C = colm_state(), pol = S.polities[pid], P = S.player;
  const k = colm_remergeOk(pid); if (!k.ok) return { ok: false, msg: k.why };
  const nm = pol.name;
  delete C.cw[pid]; pol.col_cw = false;
  setTreaty(pid, "ally", false); setTreaty(pid, "trade", false); setTreaty(pid, "nap", 0);
  annex(pid, 70);
  P.legit = clamp(P.legit + 4, 0, 100); P.cohesion = clamp(P.cohesion - 2, 0, 100);
  ensureProvinces(); colm_stat("remerge");
  log(`${nm} รวมกับ${S.nation}เป็นแผ่นดินเดียวกันอย่างสันติ`, "good");
  addDivergenceOnce("colm_remerge_" + pid, `${nm} ลงมติรวมกับ${S.nation}อย่างสันติ`);
  return { ok: true, msg: `${nm} รวมเป็นแผ่นดินเดียวกับเราแล้ว` };
}
function colm_suppressCost() { return colm_cost(1.2); }
function colm_suppress(rid) {
  const C = colm_state(), P = S.player, cost = colm_suppressCost();
  if (P.treasury < cost) return { ok: false, msg: `ทรัพย์ไม่พอ (${cost})` };
  P.treasury -= cost; P.legit = clamp(P.legit - 3, 0, 100);
  const radical = rng() < 0.25 + ((P.minority || {}).id === "repress" ? 0.1 : 0);
  if (radical) {
    C.mv[rid] = clamp((C.mv[rid] || 0) + 12, 0, 100);
    MAP.adj[rid].forEach((n) => { if (C.mv[n]) C.mv[n] = clamp(C.mv[n] + 6, 0, 100); });
    const msg = `การปราบปรามที่${REG[rid].name}ทำให้ขบวนการแข็งกร้าวขึ้น`; log(msg, "bad"); return { ok: false, msg };
  }
  C.mv[rid] = Math.max(0, (C.mv[rid] || 0) - 30);
  const msg = `ปราบปรามแกนนำขบวนการที่${REG[rid].name} กระแสลดลง`; log(msg, "gov"); return { ok: true, msg };
}

/* ---------- uprising: crackdown, or the rebels hold the town and fight a war ---------- */
function colm_rebelPower(rid) {
  const r = S.regions[rid], m = colm_mv(rid);
  return (r.pop / 1000) * 0.3 * DATA.TERRAIN[REG[rid].terrain].def * (1 + m / 100) * (r.colony ? 1.3 : 1);
}
/* a far colony is a guerrilla war: even a great army cannot be sure to crush it */
function colm_crackOdds(rid) {
  const land = [...MAP.adj[rid]].some((n) => S.regions[n].owner === "P");
  const far = clamp((capitalDistance(rid) - 4) / 12, 0, 1.5), m = colm_mv(rid);
  const cap = clamp(0.9 - 0.2 * far - (S.regions[rid].colony ? 0.1 : 0) - Math.max(0, m - 80) / 100, 0.35, 0.9);
  return clamp(battleOdds(armyPower() * (land ? 1 : 0.6), colm_rebelPower(rid)), 0.05, cap);
}
function colm_rebelWar(rid) {
  const C = colm_state();
  const nid = "colreb_" + (C.seq++), name = `ขบวนการกู้เอกราช${REG[rid].name}`;
  spawnPolity({ id: nid, name, type: "kingdom", regions: [], aggr: 0.1, milMult: 1.6, faith: colm_faithOf([rid]), respectPlayerVassals: true });
  transferRegion(rid, nid, 60);
  const np = S.polities[nid]; np.alive = true; np.tributeTo = null; np.rel = -40; np.home = rid;
  delete C.self[rid]; delete C.mv[rid]; delete C.dem[rid];
  ensureProvinces(); colm_stat("upLost");
  const w = declareWar(nid, nid);
  if (w && siegeTargets(w).includes(rid) && w.sieges.length < maxFronts(w)) startSiege(w, rid);
  addDivergenceOnce("colm_war_" + rid, `${REG[rid].name} ลุกขึ้นสู้เพื่อเอกราชจาก${S.nation}`);
  return name;
}

/* ---------- events ---------- */
EV.colm_demand = {
  title: (p) => `${regName(p.region)} เรียกร้องสิทธิ`,
  body: (p) => {
    const m = Math.round(colm_mv(p.region)), r = S.regions[p.region];
    return `ผู้นำท้องถิ่นใน${regName(p.region)}${r.colony ? " อาณานิคมของเรา" : ""} รวมตัวกันยื่นข้อเรียกร้อง กระแสเรียกร้องเอกราชที่นั่นแรงถึง ${m}% ถ้าปล่อยไว้จนเกิน 80% อาจลุกฮือเป็นสงคราม`;
  },
  choices: (p) => {
    const rid = p.region, r = S.regions[rid], C = colm_state(), P = S.player;
    if (!r || r.owner !== "P") return [{ label: "เรื่องนี้จบไปแล้ว", hint: `${regName(rid)} ไม่ได้อยู่ในมือเราแล้ว`, act: () => "" }];
    if (rid === P.capital) return [{ label: "เรื่องนี้จบไปแล้ว", hint: `${regName(rid)} เป็นเมืองหลวงของเราแล้ว`, act: () => { delete C.mv[rid]; return ""; } }];
    const out = [];
    const self = C.self[rid] !== undefined, cost = colm_suppressCost();
    if (!self) out.push({ label: "ปฏิรูป ให้ปกครองตนเอง", hint: "ภักดี +22 รายได้จากเมืองนี้ครึ่งหนึ่ง กระแส −25", act: () => { if (S.regions[rid].owner !== "P") return "สายไปแล้ว"; C.self[rid] = S.year; colm_stat("self"); C.mv[rid] = Math.max(0, colm_mv(rid) - 25); log(`${S.nation} ให้${regName(rid)}ปกครองตนเอง`, "gov"); return fx({ legit: -1 }) + ` · ${regName(rid)} ปกครองตนเอง`; } });
    else out.push({ label: "ตั้งสภาท้องถิ่นเพิ่มอำนาจ", hint: `ทรัพย์ −${cost} กระแส −15`, disabled: P.treasury < cost, act: () => { if (S.regions[rid].owner !== "P") return "สายไปแล้ว"; P.treasury = Math.max(0, P.treasury - cost); C.mv[rid] = Math.max(0, colm_mv(rid) - 15); return "ผู้คนพอใจขึ้น"; } });
    out.push({ label: "ปราบปรามแกนนำ", hint: `ทรัพย์ −${cost} ชอบธรรม −3 · มีโอกาสราว 1 ใน 4 ที่ขบวนการจะแข็งกร้าวขึ้น`, disabled: P.treasury < cost, act: () => { if (S.regions[rid].owner !== "P") return "สายไปแล้ว"; return colm_suppress(rid).msg; } });
    const rel = colm_canRelease([rid]);
    out.push({ label: "เจรจาให้เป็นประเทศในเครือจักรภพ", hint: rel || "เป็นอิสระ แต่เป็นพันธมิตรและคู่ค้าถาวร ชอบธรรม +2", disabled: !!rel, act: () => colm_makeDominion([rid]).msg });
    out.push({ label: "ยอมให้เอกราช", hint: rel || "เสียเมือง แต่จากกันด้วยดี ไมตรี 30", disabled: !!rel, act: () => colm_grantIndep(rid, 30).msg });
    out.push({ label: "รับเรื่องไว้ก่อน", hint: "ไม่ทำอะไร กระแส +5", act: () => { if (S.regions[rid].owner === "P") C.mv[rid] = clamp(colm_mv(rid) + 5, 0, 100); return "ข้อเรียกร้องถูกเก็บเข้าลิ้นชัก"; } });
    return out;
  },
};
EV.colm_uprising = {
  title: (p) => `${regName(p.region)} ลุกฮือเรียกร้องเอกราช`,
  body: (p) => `ขบวนการกู้เอกราชใน${regName(p.region)} จับอาวุธขึ้นสู้ กระแสแรงถึง ${Math.round(colm_mv(p.region))}% ถ้าปราบไม่สำเร็จ พวกเขาจะยึดเมืองไว้และกลายเป็นสงคราม เรายึดคืนได้ด้วยการล้อมเมือง`,
  choices: (p) => {
    const rid = p.region, r = S.regions[rid], C = colm_state();
    if (!r || r.owner !== "P") return [{ label: "เรื่องนี้จบไปแล้ว", hint: `${regName(rid)} ไม่ได้อยู่ในมือเราแล้ว`, act: () => "" }];
    if (rid === S.player.capital) return [{ label: "เรื่องนี้จบไปแล้ว", hint: `${regName(rid)} เป็นเมืองหลวงของเราแล้ว`, act: () => { delete C.mv[rid]; return ""; } }];
    const odds = colm_crackOdds(rid), rel = colm_canRelease([rid]);
    const out = [{ label: "ส่งทัพปราบ", hint: `โอกาส ${pct(odds)}% · แพ้: เขายึดเมืองไว้และเกิดสงคราม`, act: () => {
      if (S.regions[rid].owner !== "P") return "สายไปแล้ว";
      if (rel || rng() < odds) { r.pop *= 0.95; r.loyalty = Math.max(r.loyalty, 30); C.mv[rid] = Math.max(0, colm_mv(rid) - 45); colm_stat("crushed"); log(`ทัพ${S.nation}ปราบการลุกฮือที่${regName(rid)}`, "war"); return fx({ weariness: 8, legit: -2 }) + " · ปราบสำเร็จ"; }
      const nm = colm_rebelWar(rid); return fx({ weariness: 10, legit: -4 }) + ` · ${nm}ยึด${regName(rid)} เกิดสงคราม ดูแนวรบที่แท็บการทูต`;
    } }];
    out.push({ label: "ยอมเป็นประเทศในเครือจักรภพ", hint: rel || "ชอบธรรม −3 แต่ยังเป็นพันธมิตรกัน", disabled: !!rel, act: () => { const k = colm_makeDominion([rid]); return k.ok ? fx({ legit: -5 }) + " · " + k.msg : k.msg; } });
    out.push({ label: "ยอมให้เอกราช", hint: rel || "ชอบธรรม −5", disabled: !!rel, act: () => { const k = colm_grantIndep(rid, 10); return k.ok ? fx({ legit: -5 }) + " · " + k.msg : k.msg; } });
    return out;
  },
};
EV.colm_remerge = {
  title: (p) => `${polName(p.pol)} ขอรวมเป็นแผ่นดินเดียว`,
  body: (p) => `ผู้คนใน${polName(p.pol)} ผูกพันกับ${S.nation}มานาน ไมตรีสูงต่อเนื่องหลายสิบปี สภาของเขาลงมติขอกลับมารวมกันอย่างสันติ`,
  choices: (p) => {
    const pol0 = S.polities[p.pol];
    if (!pol0 || !pol0.alive || !polityRegions(p.pol).length) return [{ label: "เรื่องนี้จบไปแล้ว", hint: "รัฐนั้นไม่อยู่แล้ว", act: () => "" }];
    const k = colm_remergeOk(p.pol);
    return [
      { label: "รับรวมเป็นแผ่นดินเดียว", hint: k.ok ? "ได้ดินแดนคืนโดยไม่ต้องรบ ชอบธรรม +4 กลมเกลียว −2" : k.why, disabled: !k.ok, act: () => colm_remerge(p.pol).msg },
      { label: "คงความเป็นพี่น้องไว้แบบเดิม", hint: "ไมตรี +5", act: () => { const pol = S.polities[p.pol]; if (pol && pol.alive) pol.rel = clamp(pol.rel + 5, -100, 100); return "เครือจักรภพยังคงเดิม"; } },
    ];
  },
};

/* ---------- UI ---------- */
function colm_tagFor(m) { return m >= 80 ? "warn" : m >= 45 ? "gold" : ""; }
function colm_toast(r) { queueToast(r.msg || r.why || ""); flushToasts(); renderAll(); }
function colm_paneCard() {
  const P = S.player, C = P.colm;
  const elig = playerRegions().filter((r) => colm_eligible(r.id));
  const cws = C ? Object.keys(C.cw).filter((pid) => S.polities[pid] && S.polities[pid].alive) : [];
  const vas = vassals();
  if (!elig.length && !cws.length && !(vas.length && S.year >= 1700)) return null;
  const out = [el("div", { class: "row between" }, el("b", { text: "อาณานิคม ปกครองตนเอง และเครือจักรภพ" }), S.year >= 1800 ? tag("ยุคชาตินิยม", "warn") : null)];
  out.push(el("div", { class: "small muted", text: "เมืองที่เป็นอาณานิคมหรือคนต่างวัฒนธรรมกับเมืองหลวง ให้ปกครองตนเองได้ (ภักดีขึ้นมาก รายได้จากเมืองนั้นลดครึ่ง) แล้วค่อยยกเป็นประเทศในเครือจักรภพ ตั้งแต่ปี 1800 กระแสเรียกร้องเอกราชจะเติบโตในเมืองเหล่านี้" }));
  // top movements
  const top = Object.keys((C && C.mv) || {}).filter((rid) => S.regions[rid] && S.regions[rid].owner === "P" && C.mv[rid] >= 1).sort((a, b) => C.mv[b] - C.mv[a]).slice(0, 6);
  if (top.length) {
    out.push(el("div", { class: "small", style: "margin-top:6px" }, el("b", { text: "กระแสเรียกร้องเอกราช" })));
    top.forEach((rid) => {
      const k = colm_rates(rid), m = C.mv[rid];
      out.push(el("div", { class: "row between small" },
        el("span", { text: `${REG[rid].name}${S.regions[rid].colony ? " (อาณานิคม)" : ""}${C.self[rid] !== undefined ? " · ปกครองตนเอง" : ""}` }),
        el("span", {}, tag(`${Math.round(m)}%`, colm_tagFor(m)), el("span", { class: "muted", text: ` ${k.grow - k.fall >= 0 ? "+" : ""}${(k.grow - k.fall).toFixed(1)}/ปี` }))));
    });
  }
  // culture groups
  const groups = cultureGroups("eth").map((g) => Object.assign({}, g, { regs: g.regs.filter(colm_eligible) })).filter((g) => g.regs.length);
  groups.slice(0, 5).forEach((g) => {
    const notSelf = g.regs.filter((rid) => !(C && C.self[rid] !== undefined));
    const cost = 6 + 2 * notSelf.length;
    const ready = g.regs.every((rid) => C && C.self[rid] !== undefined && S.year - C.self[rid] >= 10);
    const relWhy = colm_canRelease(g.regs), inf = 12 + 2 * g.regs.length;
    out.push(el("div", { class: "row between small", style: "margin-top:6px;gap:6px;flex-wrap:wrap" },
      el("span", { text: `${g.name} · ${g.regs.length} เมือง${notSelf.length ? "" : " · ปกครองตนเองแล้ว"}` }),
      notSelf.length ? el("button", { class: "btn sm", disabled: P.influence < cost || null, title: "ภักดี +22 · รายได้จากกลุ่มนี้ลดครึ่ง · กระแสโตช้าลงและลดลงเร็ว", onclick: () => colm_toast(colm_grantSelf(notSelf, cost)) }, `ให้ทั้งกลุ่มปกครองตนเอง (อิทธิพล ${cost})`) : null,
      !notSelf.length ? el("button", { class: "btn sm", disabled: !ready || !!relWhy || P.influence < inf || null, title: relWhy || (ready ? "เป็นประเทศอิสระ เป็นพันธมิตรและคู่ค้าถาวร" : "ต้องปกครองตนเองครบ 10 ปีก่อน"), onclick: () => { if (P.influence < inf) return; P.influence -= inf; const k = colm_makeDominion(g.regs.slice()); if (!k.ok) P.influence += inf; colm_toast(k); } }, `ยกเป็นประเทศในเครือจักรภพ (อิทธิพล ${inf})`) : null));
  });
  if (cws.length) {
    out.push(el("div", { class: "small", style: "margin-top:6px" }, el("b", { text: "สมาชิกเครือจักรภพ" })));
    cws.forEach((pid) => {
      const pol = S.polities[pid], k = colm_remergeOk(pid);
      out.push(el("div", { class: "row between small" }, el("span", { text: `${pol.name} · ${polityRegions(pid).length} เมือง` }),
        el("span", {}, tag(`ไมตรี ${Math.round(pol.rel)}`, pol.rel >= 90 ? "good" : ""), k.ok ? el("button", { class: "btn sm", onclick: () => colm_toast(colm_remerge(pid)) }, "รวมเป็นแผ่นดินเดียว") : el("span", { class: "muted", text: ` ${k.why}` }))));
    });
  }
  const st = (C && C.stat) || {};
  if (st.dem || st.up || st.dom || st.indep) out.push(el("div", { class: "small muted", style: "margin-top:6px", text: `ที่ผ่านมา: ข้อเรียกร้อง ${st.dem || 0} · ลุกฮือ ${st.up || 0} · ปราบได้ ${st.crushed || 0} · กลายเป็นสงคราม ${st.upLost || 0} · เครือจักรภพ ${st.dom || 0} · ให้เอกราช ${st.indep || 0}` }));
  return el("div", { class: "card" }, ...out);
}

/* ---------- registration ---------- */
MODS.push({
  id: "colony",
  tick(dt, d) { colm_tick(dt, d); },
  ownActions(rid) {
    const P = S.player, C = P.colm, r = S.regions[rid];
    if (rid === P.capital || !colm_eligible(rid)) return [];
    const m = colm_mv(rid), self = !!(C && C.self[rid] !== undefined), out = [];
    const mvTxt = S.year >= 1800 ? `กระแสเอกราช ${Math.round(m)}%` : "ยังไม่มีกระแสชาตินิยม";
    if (!self) out.push({ id: "colm_self", label: "ให้ปกครองตนเอง", cost: "อิทธิพล 8", ok: P.influence >= 8, hint: `${mvTxt} · ภักดี +22 รายได้จากเมืองนี้ลดครึ่ง กระแสโตช้าลง` });
    else {
      const yrs = S.year - C.self[rid], why = colm_canRelease([rid]) || (yrs < 10 ? `ปกครองตนเองมา ${yrs}/10 ปี` : P.influence < 12 ? "อิทธิพลไม่พอ" : "");
      out.push({ id: "colm_dominion", label: "ยกเป็นประเทศในเครือจักรภพ", cost: "อิทธิพล 12", ok: !why, hint: why || `${mvTxt} · เป็นอิสระ แต่เป็นพันธมิตร คู่ค้า และไมตรีไม่ต่ำกว่า 50` });
      out.push({ id: "colm_unself", label: "ยกเลิกการปกครองตนเอง", cost: "อิทธิพล 5", ok: P.influence >= 5, hint: "ภักดี −20 กระแส +20" });
    }
    if (m >= 20) { const c = colm_suppressCost(); out.push({ id: "colm_suppress", label: "ปราบปรามขบวนการเอกราช", cost: `ทรัพย์ ${c}`, ok: P.treasury >= c, hint: `${mvTxt} · กระแส −30 ชอบธรรม −3 · 1 ใน 4 อาจแข็งกร้าวขึ้น` }); }
    return out;
  },
  regionActions(rid) {
    const P = S.player, pol = S.polities[S.regions[rid].owner];
    if (!pol || !pol.alive) return [];
    if (pol.tributeTo === "P" && S.year >= 1700) return [{ id: "colm_raise", label: "ยกฐานะเป็นประเทศในเครือจักรภพ", cost: "อิทธิพล 10", ok: P.influence >= 10, hint: "เลิกส่งบรรณาการ แต่เป็นพันธมิตรและคู่ค้าถาวร ไมตรีไม่ต่ำกว่า 50" }];
    if (pol.col_cw && P.colm && P.colm.cw[pol.id]) { const k = colm_remergeOk(pol.id); return [{ id: "colm_remerge", label: "รวมกลับเป็นแผ่นดินเดียวอย่างสันติ", cost: "—", ok: k.ok, hint: k.why || "เขาพร้อมรวมกับเราแล้ว" }]; }
    return [];
  },
  doAction(rid, act) {
    const P = S.player, pol = S.polities[S.regions[rid].owner];
    if (act === "colm_self") return colm_grantSelf([rid], 8);
    if (act === "colm_unself") return colm_revokeSelf(rid);
    if (act === "colm_dominion") { if (P.influence < 12) return { ok: false, msg: "อิทธิพลไม่พอ" }; P.influence -= 12; const k = colm_makeDominion([rid]); if (!k.ok) P.influence += 12; return k; }
    if (act === "colm_suppress") return colm_suppress(rid);
    if (act === "colm_raise" && pol) return colm_raiseVassal(pol.id);
    if (act === "colm_remerge" && pol) return colm_remerge(pol.id);
    return null;
  },
  pane(tab) { if (tab !== "prov") return []; const c = colm_paneCard(); return c ? [c] : []; },
  load() { if (S.player.colm) colm_state(); },
  fuzz(r) {
    const P = S.player, C = colm_state();
    P.influence = Math.max(P.influence, 40); P.treasury = Math.max(P.treasury, colm_cost(2));
    const elig = playerRegions().filter((x) => colm_eligible(x.id)).map((x) => x.id);
    const k = r();
    if (k < 0.25 && elig.length) { const rid = elig[Math.floor(r() * elig.length)]; if (C.self[rid] === undefined) doAction(rid, "colm_self", {}); else if (r() < 0.5) { C.self[rid] = Math.min(C.self[rid], S.year - 10); doAction(rid, "colm_dominion", {}); } else doAction(rid, "colm_unself", {}); }
    else if (k < 0.4 && elig.length) { const rid = elig[Math.floor(r() * elig.length)]; C.mv[rid] = clamp((C.mv[rid] || 0) + 30, 0, 100); if (C.mv[rid] >= 20) doAction(rid, "colm_suppress", {}); }
    else if (k < 0.55 && elig.length && S.year >= 1800) { const rid = elig[Math.floor(r() * elig.length)]; C.mv[rid] = 50 + Math.floor(r() * 50); queueEvent(r() < 0.5 ? "colm_demand" : "colm_uprising", { region: rid }); }
    else if (k < 0.7) { const v = vassals(); if (v.length) { const reg = polityRegions(v[0].id)[0]; if (reg) doAction(reg.id, "colm_raise", {}); } }
    else if (k < 0.8) { const ids = Object.keys(C.cw); if (ids.length) { const pid = ids[Math.floor(r() * ids.length)]; const pol = S.polities[pid]; if (pol && pol.alive) { pol.rel = 95; C.cw[pid].hi = S.year - 50; if (r() < 0.5) queueEvent("colm_remerge", { pol: pid }); else { const reg = polityRegions(pid)[0]; if (reg) doAction(reg.id, "colm_remerge", {}); } } } }
    else if (k < 0.9) { const gs = cultureGroups("eth").map((g) => g.regs.filter(colm_eligible)).filter((x) => x.length); if (gs.length) { const g = gs[Math.floor(r() * gs.length)]; colm_grantSelf(g, 6 + 2 * g.length); } }
    else if (elig.length) { const rid = elig[Math.floor(r() * elig.length)]; if (!S.regions[rid].colony && r() < 0.5) S.regions[rid].colony = S.year; }
  },
});

GUIDE_MOD.push({
  id: "colony_selfrule",
  title: "อาณานิคม การปกครองตนเอง เครือจักรภพ และขบวนการเอกราช",
  body: [
    "ใช้กับเมืองของเราที่ไม่ใช่เมืองหลวง และเป็นอาณานิคม (ยึดด้วยกองเรือ) หรือผู้คนส่วนใหญ่เป็นคนละชาติพันธุ์กับเมืองหลวง เมืองที่เป็นคนกลุ่มเดียวกับเมืองหลวงไม่มีขบวนการเอกราช",
    "ให้ปกครองตนเอง (รายเมือง อิทธิพล 8 หรือทั้งกลุ่มวัฒนธรรมในแท็บหัวเมือง อิทธิพล 6 + 2×จำนวนเมือง): ภักดีเป้าหมาย +22 · เสียรายได้ปีละ 50% × (ประชากรเมืองที่ปกครองตนเอง ÷ ประชากรทั้งหมด) × รายได้รวม · กระแสโต ×0.35 และลดเพิ่มปีละ 2",
    "ปกครองตนเองครบ 10 ปี ยกเป็นประเทศในเครือจักรภพได้ (อิทธิพล 12 ต่อเมือง หรือ 12 + 2×จำนวนเมืองทั้งกลุ่ม): เป็นรัฐอิสระที่เป็นพันธมิตร มีสัญญาการค้า และสัญญาไม่รุกราน 50 ปี ไมตรีไม่ต่ำกว่า 50 · เราได้รายได้เพิ่มปีละ 1.5% × จำนวนเมืองของเขา (สูงสุด 4) รวมไม่เกิน 8% ของรายได้ · ประชากรของเขาโตเพิ่ม 0.04%/ปี · ช่วยรบตามกลไกพันธมิตร",
    "เมืองบริวารยกฐานะเป็นสมาชิกเครือจักรภพได้ (อิทธิพล 10) เลิกส่งบรรณาการแต่เป็นพันธมิตรถาวร · ถ้าเราประกาศสงครามหรือยกเลิกพันธมิตร เขาจะออกจากเครือจักรภพ",
    "ไมตรีของสมาชิกค่อย ๆ เข้าหา 55 + 25×ความเหมือนทางชาติพันธุ์ + ปีที่เป็นสมาชิก/10 (สูงสุด 15) · ถ้าไมตรี 90+ ต่อเนื่อง 50 ปี เขาจะขอรวมเป็นแผ่นดินเดียวอย่างสันติ",
    "กระแสเอกราช (0–100) เริ่มตั้งแต่ปี 1800 เต็มแรงปี 1850 · โตปีละ 1.0 × ยุคชาตินิยม × ตัวตน × แรงผลัก × นโยบาย × (หลังปี 1945: อาณานิคม ×1.8 อื่น ๆ ×1.2) × (ดินแดนไทยเดิม ×0.5)",
    "ตัวตน: อาณานิคม 0.7 + 0.4×ความต่าง · เมืองต่างวัฒนธรรม = ความต่าง (ภาษาตระกูลเดียวกัน 0.35 ต่างตระกูล 0.75) · แรงผลัก = 0.3 + 0.5×ความห่างไกล (0–1.5) + 0.8×ภักดีต่ำกว่า 55 + 0.5×ปัญญา/100 + 0.7 ถ้าเพื่อนบ้านชาติเดียวกันเป็นรัฐอิสระ · นโยบายความหลากหลาย: อยู่ร่วมกัน ×0.6 หลอมรวม ×1.2 กดขี่ ×1.4",
    "ลดลงปีละ 0.8 + 2 ถ้าปกครองตนเอง + 0.8×(กลมเกลียว − 55)/45 + (ภักดี − 70)/30 · ปลุกขวัญเมืองช่วยทางอ้อมเพราะภักดีขึ้น · กระแสสูงดึงภักดีลงเล็กน้อย",
    "กระแส 45+: ข้อเรียกร้อง (ปฏิรูปให้ปกครองตนเอง กระแส −25 · ปราบปราม ทรัพย์ราวรายได้ 1.2 ปี ชอบธรรม −3 กระแส −30 แต่ 25% แข็งกร้าวขึ้น +12 · เจรจาเป็นเครือจักรภพ · ให้เอกราช · รับเรื่องไว้ กระแส +5) เมืองละครั้งใน 30 ปี",
    "กระแส 80+ และเรามี 5 เมืองขึ้นไป: ลุกฮือ (ทั้งอาณาจักรไม่เกินครั้งละ 25 ปี) ส่งทัพปราบได้ตามโอกาสรบ (สูงสุด 90% − 20%×ความห่างไกล − 10% ถ้าเป็นอาณานิคม − (กระแส − 80)% ไม่ต่ำกว่า 35%) ถ้าแพ้ ขบวนการยึดเมืองและประกาศสงคราม ยึดคืนได้ด้วยการล้อมเมือง",
  ],
});

Object.assign(I18N_MOD, {
  "${…} เป็นเมืองหลวงของเราแล้ว": "{1} is now our capital",
  "รัฐนั้นไม่อยู่แล้ว": "That state no longer exists",
  "ไม่มีเมืองให้ปล่อย": "No towns to release",
  "ปล่อยเมืองหลวงไม่ได้": "The capital cannot be released",
  "เมืองนี้ไม่ได้อยู่ในมือเราแล้ว": "This town is no longer ours",
  "ต้องเหลือพื้นที่ของเราอย่างน้อยหนึ่งแห่ง": "We must keep at least one region",
  "ไม่มีเมืองที่ให้ปกครองตนเองได้": "No town can be given self-rule",
  "อิทธิพลไม่พอ": "Not enough influence",
  "${…} ให้${…} ปกครองตนเอง": "{1} grants self-rule to {2}",
  "${…} ให้อาณานิคมปกครองตนเอง": "{1} grants self-rule to its colonies",
  "เมืองนี้ไม่ได้ปกครองตนเอง": "This town has no self-rule",
  "ยกเลิกการปกครองตนเองของ${…}": "Self-rule of {1} revoked",
  "เครือรัฐ${…}": "Commonwealth of {1}",
  "${…} ยกฐานะ${…} เป็น${…} ประเทศในเครือจักรภพ": "{1} raises {2} to {3}, a commonwealth realm",
  "${…} ตั้งเครือจักรภพ ให้${…}เป็นประเทศอิสระที่ยังเป็นพี่น้องกัน": "{1} founds a commonwealth: {2} becomes a free sister nation",
  "ตั้ง${…}เป็นประเทศในเครือจักรภพ": "{1} is now a commonwealth realm",
  "${…}เสรี": "Free {1}",
  "${…} ได้รับเอกราชจาก${…} เป็น${…}": "{1} gains independence from {2} as {3}",
  "${…} เป็นเอกราช": "{1} is independent",
  "ไม่ใช่เมืองบริวารของเรา": "Not our vassal",
  "${…} เลิกส่งบรรณาการ เข้าร่วมเครือจักรภพของ${…}": "{1} stops paying tribute and joins the commonwealth of {2}",
  "${…} เป็นประเทศในเครือจักรภพ": "{1} is a commonwealth realm",
  "ไม่ใช่สมาชิกเครือจักรภพ": "Not a commonwealth member",
  "กำลังรบกันอยู่": "We are at war with them",
  "ไมตรีต้อง 90+ (ตอนนี้ ${…})": "Relations must be 90+ (now {1})",
  "ไมตรีสูงต่อเนื่อง ${…}/50 ปี": "High relations for {1}/50 years",
  "${…} รวมกับ${…}เป็นแผ่นดินเดียวกันอย่างสันติ": "{1} peacefully unites with {2}",
  "${…} ลงมติรวมกับ${…}อย่างสันติ": "{1} votes to unite peacefully with {2}",
  "${…} รวมเป็นแผ่นดินเดียวกับเราแล้ว": "{1} has united with us",
  "ทรัพย์ไม่พอ (${…})": "Not enough treasury ({1})",
  "การปราบปรามที่${…}ทำให้ขบวนการแข็งกร้าวขึ้น": "The crackdown in {1} radicalises the movement",
  "ปราบปรามแกนนำขบวนการที่${…} กระแสลดลง": "Movement leaders in {1} arrested; the movement weakens",
  "ขบวนการกู้เอกราช${…}": "{1} Independence Movement",
  "${…} ลุกขึ้นสู้เพื่อเอกราชจาก${…}": "{1} rises up for independence from {2}",
  "${…} ออกจากเครือจักรภพของ${…}": "{1} leaves the commonwealth of {2}",
  "${…} เรียกร้องสิทธิ": "{1} demands its rights",
  " อาณานิคมของเรา": " (our colony)",
  "ผู้นำท้องถิ่นใน${…}${…} รวมตัวกันยื่นข้อเรียกร้อง กระแสเรียกร้องเอกราชที่นั่นแรงถึง ${…}% ถ้าปล่อยไว้จนเกิน 80% อาจลุกฮือเป็นสงคราม": "Local leaders in {1}{2} band together and present their demands. The independence movement there stands at {3}%; left above 80% it may rise up in war",
  "เรื่องนี้จบไปแล้ว": "This is already over",
  "${…} ไม่ได้อยู่ในมือเราแล้ว": "{1} is no longer ours",
  "ปฏิรูป ให้ปกครองตนเอง": "Reform: grant self-rule",
  "ภักดี +22 รายได้จากเมืองนี้ครึ่งหนึ่ง กระแส −25": "Loyalty +22, half the income from this town, movement −25",
  "สายไปแล้ว": "Too late",
  "${…} ให้${…}ปกครองตนเอง": "{1} grants self-rule to {2}",
  "${…} ปกครองตนเอง": "{1} rules itself",
  " · ${…} ปกครองตนเอง": " · {1} rules itself",
  " · ปราบสำเร็จ": " · Uprising crushed",
  " · ${…}ยึด${…} เกิดสงคราม ดูแนวรบที่แท็บการทูต": " · {1} holds {2}; war begins, see the fronts in the diplomacy tab",
  "ตั้งสภาท้องถิ่นเพิ่มอำนาจ": "Empower a local assembly",
  "ทรัพย์ −${…} กระแส −15": "Treasury −{1}, movement −15",
  "ผู้คนพอใจขึ้น": "People are more content",
  "ปราบปรามแกนนำ": "Arrest the leaders",
  "ทรัพย์ −${…} ชอบธรรม −3 · มีโอกาสราว 1 ใน 4 ที่ขบวนการจะแข็งกร้าวขึ้น": "Treasury −{1}, legitimacy −3 · about a 1 in 4 chance the movement radicalises",
  "เจรจาให้เป็นประเทศในเครือจักรภพ": "Negotiate commonwealth status",
  "เป็นอิสระ แต่เป็นพันธมิตรและคู่ค้าถาวร ชอบธรรม +2": "Independent, but a permanent ally and trade partner. Legitimacy +2",
  "ยอมให้เอกราช": "Grant independence",
  "เสียเมือง แต่จากกันด้วยดี ไมตรี 30": "Lose the town, but part as friends. Relations 30",
  "รับเรื่องไว้ก่อน": "Take note and wait",
  "ไม่ทำอะไร กระแส +5": "Do nothing. Movement +5",
  "ข้อเรียกร้องถูกเก็บเข้าลิ้นชัก": "The petition is shelved",
  "${…} ลุกฮือเรียกร้องเอกราช": "{1} rises for independence",
  "ขบวนการกู้เอกราชใน${…} จับอาวุธขึ้นสู้ กระแสแรงถึง ${…}% ถ้าปราบไม่สำเร็จ พวกเขาจะยึดเมืองไว้และกลายเป็นสงคราม เรายึดคืนได้ด้วยการล้อมเมือง": "The independence movement in {1} takes up arms; support stands at {2}%. If the crackdown fails they hold the town and it becomes a war; we can retake it by siege",
  "ส่งทัพปราบ": "Send the army",
  "โอกาส ${…}% · แพ้: เขายึดเมืองไว้และเกิดสงคราม": "Odds {1}% · if we lose: they hold the town and a war begins",
  "ทัพ${…}ปราบการลุกฮือที่${…}": "The army of {1} crushes the uprising in {2}",
  "ปราบสำเร็จ": "Uprising crushed",
  "${…}ยึด${…} เกิดสงคราม ดูแนวรบที่แท็บการทูต": "{1} holds {2}; war begins, see the fronts in the diplomacy tab",
  "ยอมเป็นประเทศในเครือจักรภพ": "Accept commonwealth status",
  "ชอบธรรม −3 แต่ยังเป็นพันธมิตรกัน": "Legitimacy −3, but they stay our ally",
  "ชอบธรรม −5": "Legitimacy −5",
  "${…} ขอรวมเป็นแผ่นดินเดียว": "{1} asks to unite with us",
  "ผู้คนใน${…} ผูกพันกับ${…}มานาน ไมตรีสูงต่อเนื่องหลายสิบปี สภาของเขาลงมติขอกลับมารวมกันอย่างสันติ": "The people of {1} have long been close to {2}; after decades of warm relations their assembly votes to reunite peacefully",
  "รับรวมเป็นแผ่นดินเดียว": "Accept the union",
  "ได้ดินแดนคืนโดยไม่ต้องรบ ชอบธรรม +4 กลมเกลียว −2": "Regain the land without war. Legitimacy +4, cohesion −2",
  "คงความเป็นพี่น้องไว้แบบเดิม": "Stay sister nations as before",
  "ไมตรี +5": "Relations +5",
  "เครือจักรภพยังคงเดิม": "The commonwealth stays as it is",
  "อาณานิคม ปกครองตนเอง และเครือจักรภพ": "Colonies, self-rule and commonwealth",
  "ยุคชาตินิยม": "Age of nationalism",
  "เมืองที่เป็นอาณานิคมหรือคนต่างวัฒนธรรมกับเมืองหลวง ให้ปกครองตนเองได้ (ภักดีขึ้นมาก รายได้จากเมืองนั้นลดครึ่ง) แล้วค่อยยกเป็นประเทศในเครือจักรภพ ตั้งแต่ปี 1800 กระแสเรียกร้องเอกราชจะเติบโตในเมืองเหล่านี้": "Colonies and towns of another people than the capital can be given self-rule (much more loyal, half the income) and later raised to commonwealth realms. From 1800 independence movements grow in these towns",
  "กระแสเรียกร้องเอกราช": "Independence movements",
  " (อาณานิคม)": " (colony)",
  " · ปกครองตนเอง": " · self-rule",
  " ${…}${…}/ปี": " {1}{2}/yr",
  "${…} · ${…} เมือง${…}": "{1} · {2} towns{3}",
  " · ปกครองตนเองแล้ว": " · already self-ruling",
  "ภักดี +22 · รายได้จากกลุ่มนี้ลดครึ่ง · กระแสโตช้าลงและลดลงเร็ว": "Loyalty +22 · half the income from this group · movements grow slower and fade faster",
  "ให้ทั้งกลุ่มปกครองตนเอง (อิทธิพล ${…})": "Self-rule for the whole group (influence {1})",
  "เป็นประเทศอิสระ เป็นพันธมิตรและคู่ค้าถาวร": "Becomes independent, a permanent ally and trade partner",
  "ต้องปกครองตนเองครบ 10 ปีก่อน": "Needs 10 years of self-rule first",
  "ยกเป็นประเทศในเครือจักรภพ (อิทธิพล ${…})": "Raise to commonwealth realm (influence {1})",
  "สมาชิกเครือจักรภพ": "Commonwealth members",
  "${…} · ${…} เมือง": "{1} · {2} towns",
  "ไมตรี ${…}": "Relations {1}",
  "รวมเป็นแผ่นดินเดียว": "Unite as one land",
  "ที่ผ่านมา: ข้อเรียกร้อง ${…} · ลุกฮือ ${…} · ปราบได้ ${…} · กลายเป็นสงคราม ${…} · เครือจักรภพ ${…} · ให้เอกราช ${…}": "So far: demands {1} · uprisings {2} · crushed {3} · became wars {4} · commonwealth realms {5} · granted independence {6}",
  "กระแสเอกราช ${…}%": "Independence movement {1}%",
  "ยังไม่มีกระแสชาตินิยม": "No nationalist movement yet",
  "ให้ปกครองตนเอง": "Grant self-rule",
  "อิทธิพล 8": "Influence 8",
  "${…} · ภักดี +22 รายได้จากเมืองนี้ลดครึ่ง กระแสโตช้าลง": "{1} · loyalty +22, half the income from this town, slower movement growth",
  "ปกครองตนเองมา ${…}/10 ปี": "Self-rule for {1}/10 years",
  "ยกเป็นประเทศในเครือจักรภพ": "Raise to commonwealth realm",
  "อิทธิพล 12": "Influence 12",
  "${…} · เป็นอิสระ แต่เป็นพันธมิตร คู่ค้า และไมตรีไม่ต่ำกว่า 50": "{1} · independent, but an ally and trade partner with relations never below 50",
  "ยกเลิกการปกครองตนเอง": "Revoke self-rule",
  "อิทธิพล 5": "Influence 5",
  "ภักดี −20 กระแส +20": "Loyalty −20, movement +20",
  "ปราบปรามขบวนการเอกราช": "Suppress the independence movement",
  "ทรัพย์ ${…}": "Treasury {1}",
  "${…} · กระแส −30 ชอบธรรม −3 · 1 ใน 4 อาจแข็งกร้าวขึ้น": "{1} · movement −30, legitimacy −3 · 1 in 4 may radicalise",
  "ยกฐานะเป็นประเทศในเครือจักรภพ": "Raise to commonwealth realm",
  "อิทธิพล 10": "Influence 10",
  "เลิกส่งบรรณาการ แต่เป็นพันธมิตรและคู่ค้าถาวร ไมตรีไม่ต่ำกว่า 50": "No more tribute, but a permanent ally and trade partner with relations never below 50",
  "รวมกลับเป็นแผ่นดินเดียวอย่างสันติ": "Reunite peacefully",
  "เขาพร้อมรวมกับเราแล้ว": "They are ready to unite with us",
  "อาณานิคม การปกครองตนเอง เครือจักรภพ และขบวนการเอกราช": "Colonies, self-rule, commonwealth and independence movements",
  "ใช้กับเมืองของเราที่ไม่ใช่เมืองหลวง และเป็นอาณานิคม (ยึดด้วยกองเรือ) หรือผู้คนส่วนใหญ่เป็นคนละชาติพันธุ์กับเมืองหลวง เมืองที่เป็นคนกลุ่มเดียวกับเมืองหลวงไม่มีขบวนการเอกราช": "Applies to our towns other than the capital that are colonies (taken by fleet) or whose majority is a different people from the capital. Towns of the capital's own people have no independence movement",
  "ให้ปกครองตนเอง (รายเมือง อิทธิพล 8 หรือทั้งกลุ่มวัฒนธรรมในแท็บหัวเมือง อิทธิพล 6 + 2×จำนวนเมือง): ภักดีเป้าหมาย +22 · เสียรายได้ปีละ 50% × (ประชากรเมืองที่ปกครองตนเอง ÷ ประชากรทั้งหมด) × รายได้รวม · กระแสโต ×0.35 และลดเพิ่มปีละ 2": "Self-rule (per town, influence 8; or a whole culture group in the provinces tab, influence 6 + 2×towns): loyalty target +22 · yearly income lost 50% × (self-ruling population ÷ total population) × gross income · movement growth ×0.35 and an extra −2 per year",
  "ปกครองตนเองครบ 10 ปี ยกเป็นประเทศในเครือจักรภพได้ (อิทธิพล 12 ต่อเมือง หรือ 12 + 2×จำนวนเมืองทั้งกลุ่ม): เป็นรัฐอิสระที่เป็นพันธมิตร มีสัญญาการค้า และสัญญาไม่รุกราน 50 ปี ไมตรีไม่ต่ำกว่า 50 · เราได้รายได้เพิ่มปีละ 1.5% × จำนวนเมืองของเขา (สูงสุด 4) รวมไม่เกิน 8% ของรายได้ · ประชากรของเขาโตเพิ่ม 0.04%/ปี · ช่วยรบตามกลไกพันธมิตร": "After 10 years of self-rule a town can become a commonwealth realm (influence 12 per town, or 12 + 2×towns for a group): a free state with an alliance, a trade pact and a 50-year non-aggression pact, relations never below 50 · we gain 1.5% of income per year per town of theirs (max 4), at most 8% in total · their population grows 0.04%/yr faster · they help in wars through the alliance rules",
  "เมืองบริวารยกฐานะเป็นสมาชิกเครือจักรภพได้ (อิทธิพล 10) เลิกส่งบรรณาการแต่เป็นพันธมิตรถาวร · ถ้าเราประกาศสงครามหรือยกเลิกพันธมิตร เขาจะออกจากเครือจักรภพ": "A vassal can be raised to a commonwealth member (influence 10): no more tribute, but a permanent ally · declaring war on them or cancelling the alliance makes them leave",
  "ไมตรีของสมาชิกค่อย ๆ เข้าหา 55 + 25×ความเหมือนทางชาติพันธุ์ + ปีที่เป็นสมาชิก/10 (สูงสุด 15) · ถ้าไมตรี 90+ ต่อเนื่อง 50 ปี เขาจะขอรวมเป็นแผ่นดินเดียวอย่างสันติ": "Members' relations drift toward 55 + 25×ethnic similarity + years of membership/10 (max 15) · after 50 years at 90+ they ask to unite peacefully",
  "กระแสเอกราช (0–100) เริ่มตั้งแต่ปี 1800 เต็มแรงปี 1850 · โตปีละ 1.0 × ยุคชาตินิยม × ตัวตน × แรงผลัก × นโยบาย × (หลังปี 1945: อาณานิคม ×1.8 อื่น ๆ ×1.2) × (ดินแดนไทยเดิม ×0.5)": "Independence movement (0–100) starts in 1800, full strength by 1850 · grows 1.0 × nationalism × identity × push × policy × (after 1945: colonies ×1.8, others ×1.2) × (old Thai lands ×0.5) per year",
  "ตัวตน: อาณานิคม 0.7 + 0.4×ความต่าง · เมืองต่างวัฒนธรรม = ความต่าง (ภาษาตระกูลเดียวกัน 0.35 ต่างตระกูล 0.75) · แรงผลัก = 0.3 + 0.5×ความห่างไกล (0–1.5) + 0.8×ภักดีต่ำกว่า 55 + 0.5×ปัญญา/100 + 0.7 ถ้าเพื่อนบ้านชาติเดียวกันเป็นรัฐอิสระ · นโยบายความหลากหลาย: อยู่ร่วมกัน ×0.6 หลอมรวม ×1.2 กดขี่ ×1.4": "Identity: colony 0.7 + 0.4×difference · other-culture town = difference (same language family 0.35, other family 0.75) · push = 0.3 + 0.5×remoteness (0–1.5) + 0.8×loyalty below 55 + 0.5×wisdom/100 + 0.7 if a free state of the same people borders it · diversity policy: pluralism ×0.6, assimilation ×1.2, repression ×1.4",
  "ลดลงปีละ 0.8 + 2 ถ้าปกครองตนเอง + 0.8×(กลมเกลียว − 55)/45 + (ภักดี − 70)/30 · ปลุกขวัญเมืองช่วยทางอ้อมเพราะภักดีขึ้น · กระแสสูงดึงภักดีลงเล็กน้อย": "Falls 0.8 per year + 2 with self-rule + 0.8×(cohesion − 55)/45 + (loyalty − 70)/30 · rousing a town helps indirectly by raising loyalty · a strong movement drags loyalty down a little",
  "กระแส 45+: ข้อเรียกร้อง (ปฏิรูปให้ปกครองตนเอง กระแส −25 · ปราบปราม ทรัพย์ราวรายได้ 1.2 ปี ชอบธรรม −3 กระแส −30 แต่ 25% แข็งกร้าวขึ้น +12 · เจรจาเป็นเครือจักรภพ · ให้เอกราช · รับเรื่องไว้ กระแส +5) เมืองละครั้งใน 30 ปี": "Movement 45+: demands (reform to self-rule, movement −25 · suppress, about 1.2 years of income, legitimacy −3, movement −30 but 25% radicalise +12 · negotiate commonwealth · grant independence · shelve it, movement +5), once per town every 30 years",
  "กระแส 80+ และเรามี 5 เมืองขึ้นไป: ลุกฮือ (ทั้งอาณาจักรไม่เกินครั้งละ 25 ปี) ส่งทัพปราบได้ตามโอกาสรบ (สูงสุด 90% − 20%×ความห่างไกล − 10% ถ้าเป็นอาณานิคม − (กระแส − 80)% ไม่ต่ำกว่า 35%) ถ้าแพ้ ขบวนการยึดเมืองและประกาศสงคราม ยึดคืนได้ด้วยการล้อมเมือง": "Movement 80+ and we hold 5+ towns: uprising (at most one per 25 years in the whole realm). Crush it by battle odds (at most 90% − 20%×remoteness − 10% for a colony − (movement − 80)%, never capped below 35%); if that fails the movement holds the town and declares war, and we can retake it by siege",
});
