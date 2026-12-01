"use strict";
/* ============================================================
 * สงคราม v2 (v1.4): ประกาศสงคราม แนวรบ ล้อมเมือง กองทัพเรือ คะแนนสงคราม เจรจาสันติภาพ
 * Separate from the scripted great-power wars (wars.js, P.gwar) and from single scripted strikes.
 * State: S.player.cwars = [war]. Deterministic (rng only).
 * ============================================================ */
function cw() { const P = S.player; if (!P.cwars) P.cwars = []; return P.cwars; }
function warWith(id) { return cw().find((w) => w.enemy === id || w.co.includes(id)) || null; }
function atWarWith(id) { return !!warWith(id); }
function warSide(w) { return [w.enemy, ...w.co].filter((id) => S.polities[id] && S.polities[id].alive); }

const STANCES = {
  attack:   { name: "บุก", ours: 1.4, theirs: 1.2, field: 1.1, desc: "ล้อมเมืองเร็วขึ้น แต่แนวหลังบาง" },
  balanced: { name: "สมดุล", ours: 1, theirs: 1, field: 1, desc: "" },
  defend:   { name: "ตั้งรับ", ours: 0.6, theirs: 0.5, field: 0.9, desc: "รักษาเมืองไว้ก่อน ล้อมเมืองช้าลง" },
};

/* ---------- strength ---------- */
function airShare(w) { return typeof airBalance === "function" ? airBalance(w) : { ours: 0, theirs: 0, state: "none" }; }
function ourField(w) {
  const air = airShare(w).ours * 0.5;
  const allyHelp = (typeof allies === "function" ? allies() : []).filter((id) => !warSide(w).includes(id)).reduce((a, id) => a + polityPower(id) * 0.25, 0);
  return armyPower() * STANCES[w.stance].field + allyHelp + air;
}
function theirField(w) { return warSide(w).reduce((a, id, i) => a + polityPower(id) * (i === 0 && id === w.enemy ? 0.8 : 0.4), 0) + airShare(w).theirs * 0.5; }
function navyPower() {
  let ports = 0; playerRegions().forEach((r) => { ports += bldLevel(r, "port"); });
  const t = ["junk", "oceannav", "steamship", "steelship", "container"].filter(hasTech).length;
  return ports * (1 + t * 0.5) * (0.5 + S.player.alloc.army / 50) + (typeof fleetStrength === "function" ? fleetStrength() : 0);
}
function enemyNavy(id) {
  const p = S.polities[id]; if (!p || !p.alive) return 0;
  const coast = polityRegions(id).filter((r) => MAP.coastal[r.id]).length;
  return coast * 0.4 * aiMil(p) * (1 + (p.tadv || 0)) * (p.tag === "west" ? 3 : p.tag === "china" ? 0.8 : 1);
}
function navalBalance(w) {
  const ours = navyPower(), theirs = warSide(w).reduce((a, id) => a + enemyNavy(id), 0);
  const r = ours / (theirs + 0.1);
  return { ours, theirs, r, state: r >= 1.2 ? "ours" : r <= 0.8 && theirs > 0.5 ? "theirs" : "contested" };
}
function fortOf(rid) {
  const r = S.regions[rid];
  if (r.owner === "P") return bldLevel(r, "fort") * 0.25 + (rid === S.player.capital ? 0.3 : 0);
  const p = S.polities[r.owner];
  return (p && p.home === rid ? 0.5 : 0) + (p && p.type === "empire" ? 0.3 : 0) + Math.max(0, aiMil(p || {}) - 1) * 0.04;
}

/* ---------- declaring ---------- */
function declareWar(id, by = "P") {
  const pol = S.polities[id], P = S.player;
  if (!pol || !pol.alive || atWarWith(id)) return null;
  const co = (typeof aiAlliesOf === "function" ? aiAlliesOf(id) : []).filter((x) => x !== "P" && S.polities[x] && S.polities[x].alive && !(typeof isAlly === "function" && isAlly(x)) && S.polities[x].tributeTo !== "P");
  const w = { enemy: id, co, start: S.year, by, battle: 0, sieges: [], esieges: [], taken: [], lost: [], stance: by === "P" ? "attack" : "defend", ewear: 0 };
  cw().push(w);
  if (typeof setTreaty === "function") [id, ...co].forEach((x) => { setTreaty(x, "trade", false); setTreaty(x, "ally", false); setTreaty(x, "nap", 0); });
  if (by === "P") {
    if (typeof dipBetray === "function") dipBetray(id);
    pol.rel = clamp(pol.rel - 40, -100, 100);
    co.forEach((x) => { S.polities[x].rel = clamp(S.polities[x].rel - 30, -100, 100); });
    log(`${S.nation} ประกาศสงครามกับ${pol.name}${co.length ? ` (พันธมิตรของเขา ${co.map((x) => S.polities[x].name).join(", ")} เข้าร่วม)` : ""}`, "war");
  } else {
    log(`${pol.name} ประกาศสงครามกับ${S.nation}${co.length ? ` พร้อมพันธมิตร ${co.map((x) => S.polities[x].name).join(", ")}` : ""}`, "war");
  }
  if (pol.type === "empire") addDivergenceOnce("cw_" + id + "_" + Math.floor(S.year / 50), `สงครามระหว่าง${S.nation}กับ${pol.name}`);
  return w;
}
function declareInfo(rid) {
  const r = S.regions[rid], pol = S.polities[r.owner], P = S.player;
  if (!pol || r.owner === "P" || pol.tributeTo === "P" || P.tributeTo === pol.id) return null;
  if (atWarWith(pol.id)) return null;
  const pact = typeof hasNap === "function" && (hasNap(pol.id) || isAlly(pol.id));
  const reach = reachOf(rid);
  const why = !reach ? "อยู่ไกลเกินไป" : P.influence < 5 ? "อิทธิพลไม่พอ" : cw().length >= 3 ? "รบอยู่หลายศึกแล้ว" : "";
  return { pol, ok: !why, why, pact };
}

/* ---------- fronts ---------- */
function maxFronts(w) { return clamp(1 + Math.floor(ourField(w) / (theirField(w) * 2 + 1)), 1, 3); }
function siegeTargets(w) {
  const side = new Set(warSide(w)), out = new Set(), nb = navalBalance(w);
  const mine = playerRegions();
  mine.forEach((r) => MAP.adj[r.id].forEach((o) => { if (side.has(S.regions[o].owner)) out.add(o); }));
  if (nb.state === "ours") {
    const range = Math.max(3, computeMods().seaRange || 0);
    const coast = mine.filter((r) => MAP.coastal[r.id]);
    Object.values(S.regions).forEach((x) => { if (side.has(x.owner) && MAP.coastal[x.id] && coast.some((c) => (MAP.seaDist[c.id][x.id] ?? 99) <= range)) out.add(x.id); });
  }
  w.sieges.forEach((s) => out.delete(s.r));
  return [...out];
}
function startSiege(w, rid) {
  if (w.sieges.length >= maxFronts(w)) return { ok: false, why: `แนวรบเต็ม (${w.sieges.length}/${maxFronts(w)})` };
  if (!siegeTargets(w).includes(rid)) return { ok: false, why: "ล้อมเมืองนี้ไม่ได้" };
  w.sieges.push({ r: rid, prog: 0, y: S.year });
  log(`ทัพ${S.nation}เข้าล้อม${REG[rid].name}`, "war");
  return { ok: true, msg: `เริ่มล้อม${REG[rid].name}` };
}
function liftSiege(w, rid) { w.sieges = w.sieges.filter((s) => s.r !== rid); }
function siegeRate(w, rid, ours) {
  const A = ourField(w), E = theirField(w), nb = navalBalance(w);
  const sea = MAP.coastal[rid] && ((ours && nb.state === "ours") || (!ours && nb.state === "theirs")) ? 1.3 : 1;
  if (ours) {
    const terr = DATA.TERRAIN[REG[rid].terrain].def;
    // a bigger army takes towns faster, with diminishing returns: equal armies ≈ 8%/yr on a plain, 4× ≈ 16%, capped at 40%/yr
    const adv = clamp(Math.sqrt(A / (E + 0.01)), 0.3, 5);
    const sky = airShare(w).state === "ours" ? 1.25 : airShare(w).state === "theirs" ? 0.8 : 1; // air superiority
    return Math.min(40, (8 * adv * STANCES[w.stance].ours * sea * sky) / (terr * (1 + fortOf(rid)) * (1 + w.taken.length * 0.1)));
  }
  // the enemy must beat the town's own defence (garrison, terrain, forts, difficulty), not only our field army
  const D = regionDefense(rid) * (1 + fortOf(rid));
  const skyE = airShare(w).state === "theirs" ? 1.25 : airShare(w).state === "ours" ? 0.8 : 1;
  return 10 * ((2 * E * 0.8) / (E * 0.8 + D + 0.01)) * STANCES[w.stance].theirs * sea * 0.5 * skyE;
}
function warScore(w) {
  const nb = navalBalance(w);
  return clamp(Math.round(w.battle + 12 * (w.taken.length - w.lost.length) + (nb.state === "ours" ? 5 : nb.state === "theirs" ? -5 : 0)), -100, 100);
}

/* ---------- tick ---------- */
function cwTick(dt) {
  const P = S.player, wars = cw();
  if (!wars.length) return;
  for (const w of wars.slice()) {
    w.co = w.co.filter((x) => S.polities[x] && S.polities[x].alive);
    const side = warSide(w);
    if (!side.length || !side.some((id) => polityRegions(id).length)) { endWar(w, `${polName(w.enemy)} ล่มสลาย สงครามจบลงด้วยชัยชนะ`, "good"); continue; }
    if (!playerRegions().length) { endWar(w, "", "bad"); continue; }
    const A = ourField(w), E = theirField(w), nb = navalBalance(w);
    // field battles
    if (chance(0.5, dt)) {
      const win = rng() < battleOdds(A, E);
      w.battle = clamp(w.battle + (win ? 6 : -6), -60, 60);
      P.weariness = clamp(P.weariness + (win ? 2 : 5), 0, 100);
      w.ewear += win ? 6 : 2;
      const push = clamp(10 * (win ? A / (E + 0.01) : E / (A + 0.01)), 4, 25); // a lost battle sets the siege back, less so when we are much stronger
      if (win) w.esieges.forEach((s) => { s.prog = Math.max(0, s.prog - push); }); else w.sieges.forEach((s) => { s.prog = Math.max(0, s.prog - push); });
      if (win && w.battle % 24 === 0) log(`ทัพ${S.nation}ชนะศึกใหญ่กับ${polName(w.enemy)}`, "war");
    }
    // our sieges
    for (const s of w.sieges.slice()) {
      const r = S.regions[s.r];
      if (!side.includes(r.owner)) { liftSiege(w, s.r); continue; }
      s.prog += siegeRate(w, s.r, true) * dt;
      if (s.prog >= 100) {
        liftSiege(w, s.r);
        const was = r.owner; r.pop *= 0.92; annexRegion(s.r, 22); w.taken.push(s.r); w.ewear += 10;
        S.polities[was] && (S.polities[was].rel = clamp(S.polities[was].rel - 10, -100, 100));
        log(`${REG[s.r].name} แตก ทัพ${S.nation}เข้ายึดเมือง`, "good"); queueToast(`ยึด${REG[s.r].name}ได้`);
      }
    }
    // enemy sieges
    w.esieges = w.esieges.filter((s) => S.regions[s.r].owner === "P");
    const emax = clamp(1 + Math.floor(E / (A + 1)), 1, 4);
    if (w.esieges.length < emax && E > A * 0.8 && chance(0.2, dt)) {
      const sset = new Set(side), cand = playerRegions().filter((r) => !w.esieges.some((s) => s.r === r.id) && ([...MAP.adj[r.id]].some((o) => sset.has(S.regions[o].owner)) || (nb.state === "theirs" && MAP.coastal[r.id])));
      if (cand.length) { const t = cand[Math.floor(rng() * cand.length)]; w.esieges.push({ r: t.id, prog: 0, y: S.year }); log(`ทัพ${polName(w.enemy)}เข้าล้อม${REG[t.id].name}`, "war"); }
    }
    for (const s of w.esieges.slice()) {
      s.prog += siegeRate(w, s.r, false) * dt;
      if (s.prog >= 100) {
        w.esieges = w.esieges.filter((x) => x !== s);
        if (playerRegions().length === 1) {
          // the last stronghold: the court submits instead of being wiped out by one siege
          if (!P.tributeTo) P.tributeTo = w.enemy;
          P.legit = clamp(P.legit - 12, 0, 100);
          endWar(w, `${S.nation} ถูกล้อมจนเหลือเมืองเดียว ยอมเป็นเมืองขึ้นของ${polName(w.enemy)}เพื่อรักษาบ้านเมือง`, "bad");
          break;
        }
        const by = side.find((id) => [...MAP.adj[s.r]].some((o) => S.regions[o].owner === id)) || w.enemy;
        S.regions[s.r].pop *= 0.92; transferRegion(s.r, by, 30); w.lost.push(s.r);
        P.legit = clamp(P.legit - 4, 0, 100);
        log(`${REG[s.r].name} ตกเป็นของ${polName(by)}`, "bad"); queueToast(`เสีย${REG[s.r].name}`);
      }
    }
    if (!cw().includes(w)) continue;
    // exhaustion, blockades
    P.weariness = clamp(P.weariness + 1.2 * dt, 0, 100);
    w.ewear = clamp(w.ewear + 1.5 * dt + (nb.state === "ours" ? 1 : 0) * dt, 0, 100);
    if (nb.state === "theirs") P.trade = clamp(P.trade - 1.5 * dt, 0, 100);
    w.score = warScore(w);
    // AI terms
    if (!S.queue.some((e) => e.def === "cw_sue" || e.def === "cw_demand") && !(w.cdTerms > S.year)) {
      if ((w.score >= 55 || (w.ewear >= 65 && w.score >= -15)) && chance(0.3, dt)) { w.cdTerms = S.year + 8; queueEvent("cw_sue", { enemy: w.enemy }); }
      else if (w.score <= -45 && chance(0.3, dt)) { w.cdTerms = S.year + 8; queueEvent("cw_demand", { enemy: w.enemy }); }
    }
    if (w.ewear >= 100 && !S.queue.some((e) => e.def === "cw_sue") && !(w.cdTerms > S.year)) { w.cdTerms = S.year + 6; queueEvent("cw_sue", { enemy: w.enemy }); } // exhausted: they ask, the player decides
    if (P.weariness >= 95 && w.score > -30) { endWar(w, `ทั้งสองฝ่ายเหนื่อยล้า สงครามกับ${polName(w.enemy)}จบลงโดยไม่มีใครชนะ`, "info"); continue; }
    if (S.year - w.start >= 40) endWar(w, `สงครามกับ${polName(w.enemy)}ยืดเยื้อ 40 ปี ทั้งสองฝ่ายหมดแรงจึงสงบศึก`, "info");
  }
}
function endWar(w, text, kind) {
  const P = S.player;
  P.cwars = cw().filter((x) => x !== w);
  S.queue = S.queue.filter((e) => !((e.def === "cw_sue" || e.def === "cw_demand") && e.params.enemy === w.enemy));
  warSide(w).forEach((id) => { if (typeof setTreaty === "function" && S.polities[id] && S.polities[id].alive) { setTreaty(id, "nap", S.year + 15); setTreaty(id, "truce", true); } S.cooldown["inv_" + id] = S.year + 20; });
  if (text) log(text, kind || "info");
}

/* ---------- peace ---------- */
function peaceOptions(w) {
  const sc = warScore(w), pol = S.polities[w.enemy], P = S.player;
  const acc = (req) => clamp(0.5 + (sc - req) / 40 + w.ewear / 250, 0.03, 0.97);
  const inc = typeof avgIncome === "function" && P.eco ? avgIncome() : 5;
  const out = [];
  out.push({ id: "white", label: "สงบศึก ต่างฝ่ายถือครองที่ยึดได้", req: -10, p: acc(-10), hint: `เมืองที่ยึดได้ ${w.taken.filter((r) => S.regions[r].owner === "P").length} · เสียไป ${w.lost.filter((r) => S.regions[r].owner !== "P").length}` });
  const lost = w.lost.filter((r) => S.regions[r].owner !== "P" && warSide(w).includes(S.regions[r].owner));
  if (lost.length) out.push({ id: "return", label: `ให้คืน${lost.map((r) => REG[r].name).join(", ")}`, req: 20, p: acc(20 + lost.length * 6), hint: "เมืองที่เสียไปกลับมา" });
  const theirShare = clamp(warSide(w).reduce((a, id) => a + polityPower(id), 0) / (armyPower() + 1), 0.05, 1); // a small loser cannot pay a great power's ransom
  const rep = Math.round(inc * (2 + Math.max(0, sc) / 15) * theirShare);
  out.push({ id: "rep", label: `เรียกค่าปฏิกรรมสงคราม ${rep}`, req: 25, p: acc(25), hint: "ทรัพย์เข้าคลัง ไมตรี −20", rep });
  const border = new Set(); playerRegions().forEach((r) => MAP.adj[r.id].forEach((o) => { if (S.regions[o].owner === w.enemy) border.add(o); }));
  const cede = [...border].sort((a, b) => S.regions[b].pop - S.regions[a].pop)[0];
  if (cede && polityRegions(w.enemy).length > 1) out.push({ id: "cede", label: `ให้ยก${REG[cede].name}`, req: 45, p: acc(45), hint: "ได้เมืองโดยไม่ต้องล้อม", cede });
  const lastTown = polityRegions(w.enemy);
  if (lastTown.length === 1 && [...MAP.adj[lastTown[0].id]].some((n) => S.regions[n].owner === "P")) out.push({ id: "annex", label: `ผนวก${REG[lastTown[0].id].name} เมืองสุดท้ายของ${pol.name}`, req: 55, p: acc(55), hint: "รัฐนั้นสิ้นสุดลง", annex: lastTown[0].id });
  if (pol && pol.type !== "empire" && !pol.tributeTo) out.push({ id: "vassal", label: `ให้${pol.name}ยอมเป็นเมืองขึ้น`, req: 70, p: acc(70), hint: "ส่งบรรณาการทุกปี" });
  if (sc < 0) {
    const pay = Math.round(inc * (1 + -sc / 25));
    out.push({ id: "yield", label: `ยอมความ จ่ายค่าปฏิกรรม ${pay}`, req: -100, p: 0.97, hint: "ชอบธรรม −8", pay });
    if (sc <= -50 && !P.tributeTo) out.push({ id: "submit", label: `ยอมส่งบรรณาการแก่${pol ? pol.name : "ศัตรู"}`, req: -100, p: 0.97, hint: "เป็นเมืองขึ้น ชอบธรรม −12" });
  }
  return out;
}
function makePeace(w, optId, roll) {
  const o = peaceOptions(w).find((x) => x.id === optId), P = S.player, pol = S.polities[w.enemy];
  if (!o || !cw().includes(w)) return { outcome: "fail", text: "สงครามนี้จบไปแล้ว" };
  if (roll >= o.p) { w.ewear = Math.max(0, w.ewear - 5); return { outcome: "fail", text: `${polName(w.enemy)} ไม่ยอมรับข้อเสนอ` }; }
  let text = "";
  if (o.id === "return") { w.lost.filter((r) => warSide(w).includes(S.regions[r].owner)).forEach((r) => transferRegion(r, "P", 40)); text = "ได้เมืองคืน"; }
  if (o.id === "rep") { P.treasury += o.rep; if (pol) pol.rel = clamp(pol.rel - 20, -100, 100); text = `ได้ค่าปฏิกรรม ${o.rep}`; }
  if (o.id === "cede" && S.regions[o.cede].owner === w.enemy) { annexRegion(o.cede, 35); text = `ได้${REG[o.cede].name}`; }
  if (o.id === "annex" && S.regions[o.annex].owner === w.enemy) { annexRegion(o.annex, 30); text = `ผนวก${REG[o.annex].name}`; }
  if (o.id === "vassal" && pol) { pol.tributeTo = "P"; pol.rel = clamp(pol.rel - 10, -100, 100); text = `${pol.name} เป็นเมืองขึ้น`; }
  if (o.id === "yield") { P.treasury = Math.max(0, P.treasury - o.pay); P.legit = clamp(P.legit - 8, 0, 100); text = `จ่าย ${o.pay}`; }
  if (o.id === "submit") { P.tributeTo = w.enemy; P.legit = clamp(P.legit - 12, 0, 100); text = "ยอมเป็นเมืองขึ้น"; }
  if (o.req >= 0 && warScore(w) > 0 && typeof noteWin === "function") warSide(w).forEach((id) => { if (S.polities[id] && S.polities[id].tag === "west") noteWin(id); });
  endWar(w, `${S.nation} ทำสัญญาสันติภาพกับ${polName(w.enemy)}: ${o.label}`, o.req >= 0 ? "good" : "bad");
  return { outcome: "success", text: text || "สงบศึกแล้ว" };
}

/* ---------- AI declares war instead of a single raid ---------- */
function cwAIDeclare(id, region) {
  const p = S.polities[id];
  if (!p || p.type === "tribe" || p.type === "chiefdom" || S.year < -200 || atWarWith(id) || cw().length >= 3) return false;
  if (rng() < 0.45) return false; // sometimes it is still a single raid
  queueEvent("cw_declared", { polity: id, region });
  return true;
}

/* ---------- events ---------- */
EV.cw_declared = {
  title: (p) => `${polName(p.polity)} ประกาศสงคราม`,
  body: (p) => `ทูตของ${polName(p.polity)}นำสาส์นประกาศสงครามมาถึง กองทัพของเขาชุมนุมที่ชายแดนใกล้${regName(p.region)} สงครามครั้งนี้จะยืดเยื้อ ต้องรักษาเมือง ล้อมเมืองของเขา และหาจังหวะเจรจา`,
  choices: (p) => {
    if (!S.polities[p.polity] || !S.polities[p.polity].alive) return [{ label: "ข้าศึกล่มสลายไปเอง", hint: "", act: () => "" }];
    const out = [{ label: "รับศึก", hint: `ทัพเรา ${Math.round(armyPower())} · ทัพเขา ${Math.round(polityPower(p.polity))}`, act: () => { const w = declareWar(p.polity, p.polity); if (w && S.regions[p.region] && S.regions[p.region].owner === "P") w.esieges.push({ r: p.region, prog: 0, y: S.year }); return "เข้าสู่สงคราม ดูแนวรบที่แท็บการทูต"; } }];
    if (!S.player.tributeTo) out.push({ label: "ส่งบรรณาการขอสงบ", hint: "เป็นเมืองขึ้น ชอบธรรม −8", act: () => { S.player.tributeTo = p.polity; return fx({ legit: -8 }); } });
    if (S.regions[p.region] && S.regions[p.region].owner === "P" && playerRegions().length > 1) out.push({ label: `ยก${regName(p.region)}ให้`, hint: "ชอบธรรม −6", act: () => { transferRegion(p.region, p.polity, 40); return fx({ legit: -6 }); } });
    return out;
  },
};
EV.cw_sue = {
  title: (p) => `${polName(p.enemy)} ขอสงบศึก`,
  body: (p) => { const w = warWith(p.enemy); return `${polName(p.enemy)} ${w && w.score >= 55 ? "แพ้ศึกติดต่อกัน" : "เหนื่อยล้าจากสงคราม"} ทูตมาขอเจรจา ยอมรับเงื่อนไขข้อหนึ่ง`; },
  choices: (p) => {
    const w = warWith(p.enemy); if (!w) return [{ label: "สงครามจบไปแล้ว", hint: "", act: () => "" }];
    const opts = peaceOptions(w).filter((o) => o.req <= Math.max(0, w.score) && o.req >= -10).slice(0, 3);
    return [...opts.map((o) => ({ label: o.label, hint: o.hint, act: () => makePeace(w, o.id, 0).text })), { label: "รบต่อ", hint: "คะแนนสงครามอาจสูงขึ้นอีก", act: () => "รบต่อ" }];
  },
};
EV.cw_demand = {
  title: (p) => `${polName(p.enemy)} ยื่นเงื่อนไขสงบศึก`,
  body: (p) => `ทัพของเราเสียเปรียบ ${polName(p.enemy)} ส่งทูตมายื่นเงื่อนไข ถ้าไม่รับ สงครามจะดำเนินต่อไป`,
  choices: (p) => {
    const w = warWith(p.enemy); if (!w) return [{ label: "สงครามจบไปแล้ว", hint: "", act: () => "" }];
    const opts = peaceOptions(w).filter((o) => o.req < 0 || o.id === "white");
    return [...opts.map((o) => ({ label: o.label, hint: o.hint, act: () => makePeace(w, o.id, 0).text })), { label: "สู้ต่อ", hint: "ความล้าสงครามสะสม", act: () => "สู้ต่อ" }];
  },
};

/* ---------- map markers ---------- */
function drawWarMarkers(c, ox, oy, cs) {
  if (!S.player.cwars || !S.player.cwars.length) return;
  const ring = (rid, prog, col) => {
    const [r, cl] = MAP.center[rid], x = ox + cl * cs + cs / 2, y = oy + r * cs + cs / 2, rad = Math.max(5, cs * 0.75);
    c.lineWidth = Math.max(2, cs * 0.16); c.strokeStyle = "rgba(0,0,0,.55)"; c.beginPath(); c.arc(x, y, rad, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = col; c.beginPath(); c.arc(x, y, rad, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(prog / 100, 0.02, 1)); c.stroke();
    c.fillStyle = col; c.font = `${Math.max(9, cs * 0.7)}px sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("⚔", x, y);
  };
  S.player.cwars.forEach((w) => { w.sieges.forEach((s) => ring(s.r, s.prog, "#e2b866")); w.esieges.forEach((s) => ring(s.r, s.prog, "#e0624a")); });
}
