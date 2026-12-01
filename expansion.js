"use strict";
/* ============================================================
 * v1.15: กองเรือ · ล่าอาณานิคมเอง · สถานีการค้าโพ้นทะเล · ทางด่วน รถไฟความเร็วสูง สะพานข้ามทะเล
 * Hooks: navyPower (warfare.js) adds fleetStrength(); regionFx adds linkFx(); ecoBudget adds fleet upkeep and post income;
 * actionInfo/doAction get "colonize" through expActions/expDoAction. Deterministic (rng only).
 * ============================================================ */

/* ---------- fleet ---------- */
const SHIP_TIERS = [
  { tech: null, name: "เรือรบพาย", cost: 20, pow: 1 },
  { tech: "junk", name: "เรือสำเภารบ", cost: 45, pow: 2.5 },
  { tech: "oceannav", name: "เรือใบติดปืนใหญ่", cost: 90, pow: 6 },
  { tech: "steamship", name: "เรือกลไฟหุ้มเกราะ", cost: 220, pow: 16 },
  { tech: "steelship", name: "เรือประจัญบาน", cost: 520, pow: 40 },
  { tech: "container", name: "เรือพิฆาตติดขีปนาวุธ", cost: 1100, pow: 100 },
];
function fleet() { const P = S.player; if (!P.fleet) P.fleet = { n: 0, tier: 0 }; return P.fleet; }
function bestShipTier() { let t = 0; SHIP_TIERS.forEach((s, i) => { if (!s.tech || hasTech(s.tech)) t = i; }); return t; }
function fleetCap() { return playerRegions().reduce((a, r) => a + bldLevel(r, "port") * 4, 0) + (playerRegions().some((r) => MAP.coastal[r.id]) ? 2 : 0); }
function fleetStrength() { const F = fleet(); return F.n * SHIP_TIERS[F.tier].pow; }
function fleetUpkeep() { const F = fleet(); return F.n * SHIP_TIERS[F.tier].cost * 0.03; }
function shipInfo() {
  const P = S.player, F = fleet(), t = bestShipTier(), cap = fleetCap();
  const tier = F.n ? F.tier : t, cost = SHIP_TIERS[tier].cost;
  const why = !playerRegions().some((r) => MAP.coastal[r.id]) ? "ต้องมีเมืองติดทะเล" : F.n >= cap ? `อู่เต็ม (${F.n}/${cap}) สร้างท่าเรือเพิ่ม` : P.treasury < cost ? `ทรัพย์ไม่พอ (${cost})` : "";
  const refit = F.n && F.tier < t ? Math.round(F.n * (SHIP_TIERS[t].cost - SHIP_TIERS[F.tier].cost) * 0.6) : 0;
  return { tier, cost, cap, ok: !why, why, best: t, refit };
}
function buildShips(k) {
  const F = fleet(); let n = 0;
  for (let i = 0; i < k; i++) { const s = shipInfo(); if (!s.ok) break; S.player.treasury -= s.cost; F.n++; F.tier = s.tier; n++; }
  if (n) log(`${S.nation} ต่อ${SHIP_TIERS[F.tier].name} ${n} ลำ (กองเรือ ${F.n} ลำ)`, "info");
  return n ? { ok: true, msg: `ต่อเรือ ${n} ลำ` } : { ok: false, why: shipInfo().why };
}
function refitFleet() {
  const s = shipInfo(), F = fleet(), P = S.player;
  if (!s.refit) return { ok: false, why: "กองเรือทันสมัยแล้ว" };
  if (P.treasury < s.refit) return { ok: false, why: `ทรัพย์ไม่พอ (${s.refit})` };
  P.treasury -= s.refit; F.tier = s.best;
  log(`${S.nation} ปรับกองเรือเป็น${SHIP_TIERS[F.tier].name}`, "info");
  return { ok: true, msg: `กองเรือเป็น${SHIP_TIERS[F.tier].name}แล้ว` };
}
function scrapShips(k) { const F = fleet(); const n = Math.min(k, F.n); F.n -= n; return { ok: n > 0, msg: `ปลดระวางเรือ ${n} ลำ` }; }

/* ---------- colonies overseas (regions on the map) ---------- */
function colonizeOdds(rid) {
  const r = S.regions[rid], pol = S.polities[r.owner];
  const def = regionDefense(rid) * (pol && pol.type === "tribe" ? 0.6 : 1);
  return clamp(battleOdds(fleetStrength() * 1.2 + armyPower() * 0.15, def), 0.03, 0.95);
}
function colonizeInfo(rid) {
  const P = S.player, r = S.regions[rid], pol = S.polities[r.owner];
  if (!pol || r.owner === "P" || !MAP.coastal[rid]) return null;
  if (pol.tributeTo === "P" || P.tributeTo === pol.id || (typeof dipNoWar === "function" && P.dip && dipNoWar(pol.id))) return null;
  if (pol.type === "kingdom" || pol.type === "empire") return null; // states are fought with a declared war
  const range = Math.max(3, computeMods().seaRange || 0);
  const near = playerRegions().some((m) => MAP.coastal[m.id] && (MAP.seaDist[m.id][rid] ?? 99) <= range);
  const dist = Math.min(...playerRegions().filter((m) => MAP.coastal[m.id]).map((m) => MAP.seaDist[m.id][rid] ?? 99), 99);
  const F = fleet(), cost = Math.round(30 + 6 * Math.min(dist, 20));
  const why = !near ? "อยู่ไกลเกินกองเรือจะไปถึง" : F.n < 3 ? "ต้องมีเรือรบอย่างน้อย 3 ลำ" : P.treasury < cost ? `ทรัพย์ไม่พอ (${cost})` : "";
  return { ok: !why, why, cost, p: colonizeOdds(rid) };
}
function expActions(rid) {
  const k = colonizeInfo(rid); if (!k) return [];
  return [{ id: "colonize", label: "ส่งกองเรือไปตั้งอาณานิคม", cost: `ทรัพย์ ${k.cost}`, ok: k.ok, hint: k.why || `ยึดเป็นเมืองท่าอาณานิคม · แพ้: เสียเรือ`, odds: k.p }];
}
function expDoAction(rid, act) {
  if (act === "mission") return doMission(rid);
  if (act !== "colonize") return null;
  const k = colonizeInfo(rid), P = S.player, r = S.regions[rid], pol = S.polities[r.owner], F = fleet();
  if (!k || !k.ok) return { ok: false, blocked: true, msg: k ? k.why : "ทำไม่ได้" };
  P.treasury -= k.cost;
  if (rng() < k.p) {
    const nm = pol.name; annexRegion(rid, 20); r.colony = S.year;
    P.cohesion = clamp(P.cohesion - 3, 0, 100); P.trade = clamp(P.trade + 4, 0, 100);
    if (pol.type !== "tribe") pol.rel = clamp(pol.rel - 30, -100, 100);
    addDivergenceOnce("first_colony", `${S.nation} ตั้งอาณานิคมโพ้นทะเลแห่งแรกที่${REG[rid].name}`);
    const msg = `กองเรือ${S.nation}ยึด${REG[rid].name}จาก${nm} ตั้งเป็นเมืองท่าอาณานิคม (โอกาส ${pct(k.p)}%)`; log(msg, "good"); return { ok: true, msg };
  }
  const lost = Math.max(1, Math.round(F.n * 0.3)); F.n -= lost; P.legit = clamp(P.legit - 3, 0, 100);
  const msg = `กองเรือแพ้ที่${REG[rid].name} เสียเรือ ${lost} ลำ (โอกาส ${pct(k.p)}%)`; log(msg, "bad"); return { ok: false, msg };
}

/* ---------- trading posts beyond the map ---------- */
const POSTS = {
  india:  { name: "อินเดีย", from: -200, need: "monsoon", ships: 3, cost: 60, partner: "india" },
  arab:   { name: "อ่าวเปอร์เซีย", from: 700, need: "monsoon", ships: 4, cost: 90, partner: "arab" },
  africa: { name: "แอฟริกาตะวันออก", from: 900, need: "oceannav", ships: 6, cost: 160, income: 0.08 },
  west:   { name: "ยุโรป", from: 1500, need: "oceannav", ships: 8, cost: 260, partner: "west" },
  usa:    { name: "ทวีปอเมริกา", from: 1600, need: "steamship", ships: 10, cost: 400, partner: "usa", income: 0.04 },
};
function posts() { const P = S.player; if (!P.posts) P.posts = {}; return P.posts; }
function postInfo(id) {
  const T = POSTS[id], P = S.player, F = fleet();
  if (S.year < T.from) return null;
  const cost = Math.round(T.cost * Math.max(1, (typeof avgIncome === "function" && P.eco ? avgIncome() : 5) / 40));
  const why = posts()[id] ? "ตั้งแล้ว" : !hasTech(T.need) ? `ต้องมี${DATA.TECHS[T.need].name}` : F.n < T.ships ? `ต้องมีเรือรบ ${T.ships} ลำ` : P.treasury < cost ? `ทรัพย์ไม่พอ (${cost})` : "";
  return { T, cost, ok: !why, why };
}
function foundPost(id) {
  const k = postInfo(id); if (!k || !k.ok) return { ok: false, why: k ? k.why : "ยังไม่ถึงยุค" };
  S.player.treasury -= k.cost; posts()[id] = S.year;
  if (S.year >= 1850 && typeof addWestPressure === "function" && (id === "india" || id === "africa" || id === "arab")) addWestPressure(8);
  log(`${S.nation} ตั้งสถานีการค้าที่${k.T.name}`, "good");
  addDivergenceOnce("post_" + id, `${S.nation} มีสถานีการค้าที่${k.T.name}`);
  return { ok: true, msg: `ตั้งสถานีการค้าที่${k.T.name}แล้ว` };
}
/* economy hooks: a post opens that partner's market wider; Africa and America pay in gold and silver directly */
function postTradeBonus(partner) { return Object.keys(posts()).some((id) => POSTS[id] && POSTS[id].partner === partner) ? 0.3 : 0; }
function postIncome(base) { return Object.keys(posts()).reduce((a, id) => a + (POSTS[id] && POSTS[id].income ? base * POSTS[id].income : 0), 0); }

/* ---------- great links: expressway, high-speed rail, sea bridge ---------- */
const LINKS = {
  expressway: { name: "ทางด่วน", tech: "highway", base: 300, per: 120, years: 6, trade: 1.5, dist: 0.93 },
  hsr:        { name: "รถไฟความเร็วสูง", tech: "hsr", base: 700, per: 250, years: 8, trade: 2.5, dist: 0.86 },
  bridge:     { name: "สะพานข้ามทะเล", tech: "concrete", tech2: "steel", base: 500, per: 300, years: 10, trade: 3, dist: 0.9 },
};
function links() { const P = S.player; if (!P.links) P.links = []; return P.links; }
function hasLink(a, b, type) { return links().some((l) => l.type === type && ((l.a === a && l.b === b) || (l.a === b && l.b === a))); }
function linkBuilding(a, b, type) { return Object.values(S.regions).some((r) => (r.projs || []).some((p) => p.link && p.link.type === type && ((p.link.a === a && p.link.b === b) || (p.link.a === b && p.link.b === a)))); }
/* expressways and rail join neighbours (rail also one step further); bridges cross up to two sea cells to our own coast */
function linkTargets(a, type) {
  const mine = new Set(playerRegions().map((r) => r.id)); const out = new Set();
  if (type === "bridge") { if (!MAP.coastal[a]) return []; mine.forEach((b) => { if (b !== a && MAP.coastal[b] && !MAP.adj[a].has(b) && (MAP.seaDist[a][b] ?? 99) <= 3) out.add(b); }); }
  else { MAP.adj[a].forEach((b) => { if (mine.has(b)) out.add(b); if (type === "hsr") MAP.adj[b].forEach((c) => { if (c !== a && mine.has(c) && mine.has(b)) out.add(c); }); }); }
  return [...out].filter((b) => !hasLink(a, b, type) && !linkBuilding(a, b, type));
}
function linkInfo(a, b, type) {
  const L = LINKS[type], P = S.player;
  const d = type === "bridge" ? (MAP.seaDist[a][b] ?? 3) : cellDist(a, b);
  const cost = Math.round(L.base + L.per * d);
  const why = !hasTech(L.tech) || (L.tech2 && !hasTech(L.tech2)) ? `ต้องมี${DATA.TECHS[L.tech].name}${L.tech2 ? "และ" + DATA.TECHS[L.tech2].name : ""}` : S.regions[a].owner !== "P" || S.regions[b].owner !== "P" ? "ต้องเป็นพื้นที่ของเราทั้งสองฝั่ง" : !freeSlot(a) ? slotWhy(a) : P.treasury < cost ? `ทรัพย์ไม่พอ (${cost})` : "";
  return { L, cost, years: L.years, ok: !why, why };
}
function linkName(a, b, type) { return `${LINKS[type].name}${REG[a].name.split(/[ (-]/)[0]}–${REG[b].name.split(/[ (-]/)[0]}`; }
function startLink(a, b, type) {
  const k = linkInfo(a, b, type); if (!k.ok) return { ok: false, why: k.why };
  S.player.treasury -= k.cost;
  projs(S.regions[a]).push({ link: { a, b, type }, name: linkName(a, b, type), start: S.year, done: S.year + k.years, cost: k.cost });
  log(`เริ่มสร้าง${linkName(a, b, type)} (${k.years} ปี)`, "info");
  return { ok: true, msg: `เริ่มสร้าง${linkName(a, b, type)}` };
}
function finishLink(pj) {
  const l = pj.link; links().push({ a: l.a, b: l.b, type: l.type, y: S.year });
  log(`${linkName(l.a, l.b, l.type)}เปิดใช้แล้ว`, "good"); queueToast(`${linkName(l.a, l.b, l.type)} เปิดใช้แล้ว`);
  if (l.type === "bridge") addDivergenceOnce("bridge1", `${S.nation} สร้างสะพานข้ามทะเลสายแรก`);
  if (l.type === "hsr") addDivergenceOnce("hsr1", `${S.nation} เปิดรถไฟความเร็วสูงสายแรก`);
}
function linkFx(rid) {
  const out = { trade: 0, dist: 1 };
  const P = S.player; if (!P || !P.links) return out;
  P.links.forEach((l) => { if (l.a !== rid && l.b !== rid) return; const L = LINKS[l.type]; out.trade += L.trade; out.dist *= L.dist; });
  return out;
}

/* ---------- map drawing ---------- */
function drawLinks(c, ox, oy, cs) {
  const P = S.player; if (!P.links || !P.links.length) return;
  c.save(); c.lineCap = "round";
  P.links.forEach((l) => {
    const [r1, c1] = MAP.center[l.a], [r2, c2] = MAP.center[l.b];
    const x1 = ox + c1 * cs + cs / 2, y1 = oy + r1 * cs + cs / 2, x2 = ox + c2 * cs + cs / 2, y2 = oy + r2 * cs + cs / 2;
    const path = () => { c.beginPath(); c.moveTo(x1, y1); if (l.type === "bridge") c.quadraticCurveTo((x1 + x2) / 2, (y1 + y2) / 2 - cs * 0.6, x2, y2); else c.lineTo(x2, y2); };
    if (l.type === "hsr") { c.strokeStyle = "rgba(20,10,10,.8)"; c.lineWidth = Math.max(2.4, cs * 0.12); path(); c.stroke(); c.strokeStyle = "#e0624a"; c.lineWidth = Math.max(1.2, cs * 0.06); path(); c.stroke(); }
    else if (l.type === "bridge") { c.strokeStyle = "rgba(10,10,10,.8)"; c.lineWidth = Math.max(3, cs * 0.14); path(); c.stroke(); c.strokeStyle = "#e8e4da"; c.lineWidth = Math.max(1.5, cs * 0.07); path(); c.stroke(); }
    else { c.strokeStyle = "rgba(20,14,8,.8)"; c.lineWidth = Math.max(2.6, cs * 0.13); path(); c.stroke(); c.strokeStyle = "#f3d27e"; c.lineWidth = Math.max(1.2, cs * 0.06); path(); c.stroke(); }
  });
  c.restore();
}

/* ---------- v1.16: air force ---------- */
const AIR_TIERS = [
  { tech: "balloon", name: "บอลลูนสอดแนม", cost: 30, pow: 1 },
  { tech: "airplane", name: "เครื่องบินใบพัด", cost: 140, pow: 8 },
  { tech: "jet", name: "เครื่องบินขับไล่ไอพ่น", cost: 420, pow: 30 },
  { tech: "rocket", name: "ฝูงขีปนาวุธ", cost: 650, pow: 50, need2: "jet" },
  { tech: "drone", name: "ฝูงโดรนรบ", cost: 520, pow: 80 },
  { tech: "shield", name: "ยานรบอวกาศ", cost: 1500, pow: 240 },
];
function airforce() { const P = S.player; if (!P.air) P.air = { n: 0, tier: 0 }; return P.air; }
function bestAirTier() { let t = -1; AIR_TIERS.forEach((a, i) => { if (hasTech(a.tech) && (!a.need2 || hasTech(a.need2))) t = i; }); return t; }
function airCap() { return playerRegions().reduce((a, r) => a + bldLevel(r, "air") * 5, 0) + (bestAirTier() >= 0 ? 3 : 0); }
function airStrength() { const A = airforce(); return A.n ? A.n * AIR_TIERS[A.tier].pow : 0; }
function airUpkeep() { const A = airforce(); return A.n ? A.n * AIR_TIERS[A.tier].cost * 0.04 : 0; }
function planeInfo() {
  const P = S.player, A = airforce(), t = bestAirTier(), cap = airCap();
  if (t < 0) return { ok: false, why: `ต้องมี${DATA.TECHS.balloon.name}`, cap, best: t, refit: 0, tier: 0, cost: 0 };
  const tier = A.n ? A.tier : t, cost = AIR_TIERS[tier].cost;
  const why = A.n >= cap ? `สนามบินเต็ม (${A.n}/${cap}) สร้างลานบินเพิ่ม` : P.treasury < cost ? `ทรัพย์ไม่พอ (${cost})` : "";
  const refit = A.n && A.tier < t ? Math.round(A.n * (AIR_TIERS[t].cost - AIR_TIERS[A.tier].cost) * 0.6) : 0;
  return { tier, cost, cap, ok: !why, why, best: t, refit };
}
function buildPlanes(k) {
  const A = airforce(); let n = 0;
  for (let i = 0; i < k; i++) { const s = planeInfo(); if (!s.ok) break; S.player.treasury -= s.cost; A.n++; A.tier = s.tier; n++; }
  if (n) log(`${S.nation} สร้าง${AIR_TIERS[A.tier].name} ${n} ฝูง (รวม ${A.n} ฝูง)`, "info");
  return n ? { ok: true, msg: `สร้าง ${n} ฝูง` } : { ok: false, why: planeInfo().why };
}
function refitAir() {
  const s = planeInfo(), A = airforce(), P = S.player;
  if (!s.refit) return { ok: false, why: "ทันสมัยแล้ว" };
  if (P.treasury < s.refit) return { ok: false, why: `ทรัพย์ไม่พอ (${s.refit})` };
  P.treasury -= s.refit; A.tier = s.best; log(`${S.nation} ปรับกองทัพอากาศเป็น${AIR_TIERS[A.tier].name}`, "info");
  return { ok: true, msg: `เป็น${AIR_TIERS[A.tier].name}แล้ว` };
}
function scrapPlanes(k) { const A = airforce(); const n = Math.min(k, A.n); A.n -= n; return { ok: n > 0, msg: `ปลดประจำการ ${n} ฝูง` }; }
/* AI air power appears after 1914 and grows with the century */
function enemyAir(id) {
  const p = S.polities[id]; if (!p || !p.alive || S.year < 1914) return 0;
  const share = S.year < 1939 ? 0.03 : S.year < 1960 ? 0.08 : S.year < 2000 ? 0.12 : 0.16;
  return polityPower(id) * share * (p.tag === "west" ? 1.3 : 1);
}
function airBalance(w) {
  const ours = airStrength(), theirs = warSide(w).reduce((a, id) => a + enemyAir(id), 0);
  const r = ours / (theirs + 0.1);
  return { ours, theirs, r, state: ours + theirs < 1 ? "none" : r >= 1.5 ? "ours" : r <= 0.67 ? "theirs" : "contested" };
}

/* ---------- v1.16: harnessing the sun (0–100%) ---------- */
const SOLAR_NEEDS = ["orbit", "solar", "fusion"];
function solarInfo() {
  const P = S.player, pct = P.solar || 0, cd = S.cooldown.solar > S.year ? S.cooldown.solar : 0;
  const inc = typeof avgIncome === "function" && P.eco ? avgIncome() : 10;
  const cost = Math.round(Math.max(inc, 40) * (15 + pct * 0.6)); // never trivially cheap, even before the first budget is known
  const miss = SOLAR_NEEDS.filter((t) => !hasTech(t));
  const why = pct >= 100 ? "ครบ 100% แล้ว" : miss.length ? `ต้องมี${miss.map((t) => DATA.TECHS[t].name).join(", ")}` : cd ? `ขั้นถัดไปได้ ${fmtYear(cd)}` : P.treasury < cost ? `ทรัพย์ไม่พอ (${cost})` : "";
  return { pct, cost, ok: !why, why };
}
function buildSolarStage() {
  const k = solarInfo(), P = S.player; if (!k.ok) return { ok: false, why: k.why };
  P.treasury -= k.cost; P.solar = Math.min(100, (P.solar || 0) + 10); S.cooldown.solar = S.year + 4;
  log(`${S.nation} ปล่อยแผงดักพลังงานรอบดวงอาทิตย์เพิ่ม ดึงพลังงานได้ ${P.solar}%`, "tech");
  if (P.solar >= 100) { addDivergenceOnce("dyson", `${S.nation} ดึงพลังงานจากดวงอาทิตย์ได้เต็ม 100% กลายเป็นอารยธรรมระดับดาวฤกษ์`); log(`${S.nation} ห่อหุ้มดวงอาทิตย์ด้วยกลุ่มแผงพลังงาน ใช้พลังงานของดวงดาวได้ทั้งดวง`, "diverge"); }
  else if (P.solar === 10) addDivergenceOnce("dyson10", `${S.nation} เริ่มดึงพลังงานจากดวงอาทิตย์โดยตรงในอวกาศ`);
  return { ok: true, msg: `พลังงานดวงอาทิตย์ ${P.solar}%` };
}
function civProgress() { return Math.round(S.player.techs.length / Object.keys(DATA.TECHS).length * 100); }

/* ---------- v1.17: spreading our faith abroad ---------- */
function ourFaith() { const R = S.player.religion; return R && R.key && R.key !== "phi" ? R.key : null; }
function missionInfo(rid) {
  const key = ourFaith(), r = S.regions[rid], P = S.player; if (!key || !r || r.owner === "P") return null;
  const pol = S.polities[r.owner]; if (!pol || !pol.alive) return null;
  const reach = reachOf(rid), share = r.rels[key] || 0, cd = S.cooldown["miss_" + rid];
  const cost = 20, infl = 6;
  const fit = religionPhi(P.religion), same = pol.faith === key, rival = pol.faith && pol.faith !== "phi" && !same;
  const p = clamp(0.45 + fit / 200 + (P.factions.clergy.s - 50) / 250 + (same ? 0.3 : 0) - (rival ? 0.2 : 0) + (pol.tributeTo === "P" ? 0.15 : 0) + (pol.rel || 0) / 400, 0.08, 0.92);
  let why = null;
  if (reach === null) why = "ยังไม่มีทางติดต่อ (ต้องมีพรมแดนหรือเส้นทางเรือ)";
  else if (share >= 0.9) why = "นับถือกันทั่วเมืองแล้ว";
  else if (cd > S.year) why = `ส่งได้อีกครั้ง ${fmtYear(cd)}`;
  else if (P.treasury < cost || P.influence < infl) why = "ทรัพย์หรืออิทธิพลไม่พอ";
  return { ok: !why, why, p, cost, infl, share, same, rival, pol };
}
function relActions(rid) {
  const k = missionInfo(rid); if (!k) return [];
  const nm = S.player.religion.name;
  return [{ id: "mission", label: `ส่งธรรมทูตเผยแผ่${nm}`, cost: `ทรัพย์ ${k.cost} อิทธิพล ${k.infl}`, ok: k.ok, odds: k.p,
    hint: k.why || `ผู้นับถือที่นี่ ${pct(k.share)}% · สำเร็จ +15–25%${k.rival ? " · เจ้าเมืองนับถือศาสนาอื่น อาจไม่พอใจ" : ""}` }];
}
function doMission(rid) {
  const k = missionInfo(rid), P = S.player, r = S.regions[rid], key = ourFaith();
  if (!k || !k.ok) return { ok: false, blocked: true, msg: k ? k.why : "ทำไม่ได้" };
  P.treasury -= k.cost; P.influence -= k.infl; S.cooldown["miss_" + rid] = S.year + 5;
  const nm = P.religion.name, place = REG[rid].name;
  if (rng() < k.p) {
    const add = 0.15 + rng() * 0.1, cur = r.rels[key] || 0, nv = Math.min(0.95, cur + add), d = nv - cur;
    const others = Object.keys(r.rels).filter((x) => x !== key), os = others.reduce((a, x) => a + r.rels[x], 0);
    r.rels[key] = nv; if (os > 0) others.forEach((x) => { r.rels[x] = Math.max(0, r.rels[x] - d * (r.rels[x] / os)); }); normRels(r);
    if (k.rival) k.pol.rel = clamp(k.pol.rel - 3, -100, 100); else k.pol.rel = clamp(k.pol.rel + 2, -100, 100);
    addDivergenceOnce("mission_" + key, `ธรรมทูตของ${S.nation}เริ่มเผยแผ่${nm}ออกนอกแดน`);
    const msg = `ธรรมทูตเผยแผ่${nm}ที่${place}ได้ผล ผู้นับถือ ${pct(nv)}%`; log(msg, "good"); return { ok: true, msg };
  }
  k.pol.rel = clamp(k.pol.rel - (k.rival ? 8 : 4), -100, 100);
  const msg = `${k.pol.name}ขับไล่ธรรมทูต${nm}ออกจาก${place}`; log(msg, "bad"); return { ok: false, msg };
}
/* passive spread across borders + whole states converting */
function spreadFaithAbroad(dt) {
  const key = ourFaith(), P = S.player; if (!key) return;
  const fit = religionPhi(P.religion), base = 0.004 * (1 + P.alloc.ritual / 60) * (1 + fit / 60) * (P.factions.clergy.s / 60);
  for (const id in S.regions) {
    const r = S.regions[id]; if (r.owner === "P") continue;
    const pol = S.polities[r.owner]; if (!pol || !pol.alive) continue;
    let src = 0; MAP.adj[id].forEach((o) => { src = Math.max(src, S.regions[o].rels[key] || 0); });
    const cur = r.rels[key] || 0; if (src < 0.4 || cur >= src) continue;
    const resist = pol.faith && pol.faith !== "phi" && pol.faith !== key ? 0.4 : 1;
    const nv = Math.min(src * 0.9, cur + (src - cur) * base * resist * dt); const d = nv - cur; if (d <= 0) continue;
    const others = Object.keys(r.rels).filter((x) => x !== key), os = others.reduce((a, x) => a + r.rels[x], 0);
    r.rels[key] = nv; if (os > 0) others.forEach((x) => { r.rels[x] = Math.max(0, r.rels[x] - d * (r.rels[x] / os)); });
  }
  for (const pid in S.polities) {
    const pol = S.polities[pid]; if (pid === "P" || !pol.alive) continue;
    if (pol.faith === key) { if (pol.rel < 40) pol.rel = Math.min(40, pol.rel + 0.6 * dt); continue; }
    const regs = polityRegions(pid); if (!regs.length) continue;
    const tot = regs.reduce((a, r) => a + (r.pop || 1), 0), sh = regs.reduce((a, r) => a + (r.pop || 1) * (r.rels[key] || 0), 0) / tot;
    if (sh >= 0.5) {
      pol.faith = key; pol.rel = clamp(pol.rel + 15, -100, 100); P.legit = clamp(P.legit + 2, 0, 100);
      log(`${pol.name}หันมานับถือ${P.religion.name} ศาสนาของ${S.nation} ไมตรี +15`, "good");
      addDivergenceOnce("convert_" + key, `${pol.name}เป็นรัฐแรกที่รับ${P.religion.name}จาก${S.nation}`);
    }
  }
}
function faithAbroad() {
  const key = ourFaith(); if (!key) return null;
  let towns = 0; for (const id in S.regions) { const r = S.regions[id]; if (r.owner !== "P" && (r.rels[key] || 0) >= 0.3) towns++; }
  const states = Object.values(S.polities).filter((p) => p.id !== "P" && p.alive && p.faith === key).map((p) => p.name);
  return { towns, states };
}
