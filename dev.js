/* ขวัญแผ่นดิน — development systems (v0.2): provinces, buildings, domain progress, research queue.
 * No DOM access. Loaded after engine.js; engine calls these at run time. */
"use strict";

/* ---------- Provinces ---------- */
let PROV_IDX = {}; // region id -> province id (rebuilt every time ensureProvinces runs)

function ensureProvinces() {
  const P = S.player;
  if (!P.provinces) P.provinces = {};
  if (!P.provSeq) P.provSeq = 1;
  const owned = new Set();
  for (const id in S.regions) if (S.regions[id].owner === "P") owned.add(id);
  PROV_IDX = {};
  for (const pid in P.provinces) {
    const p = P.provinces[pid];
    p.regs = p.regs.filter((id) => owned.has(id) && !PROV_IDX[id]);
    if (!p.regs.length) { delete P.provinces[pid]; continue; }
    p.regs.forEach((id) => { PROV_IDX[id] = pid; });
    if (!p.regs.includes(p.seat)) p.seat = p.regs.includes(P.capital) ? P.capital : p.regs[0];
  }
  owned.forEach((id) => { if (!PROV_IDX[id]) PROV_IDX[id] = newProvince([id], "muang", defaultProvName(id)); });
}
function defaultProvName(rid) { return REG[rid].name.replace(/^(แอ่ง|ที่ราบ|ลุ่มน้ำ|ลุ่ม|ดินแดน|เทือกเขา|ที่สูง|หุบเขา)\s*/, ""); }
function newProvince(regs, type, name) {
  const P = S.player, pid = "pv" + P.provSeq++;
  P.provinces[pid] = { id: pid, name: String(name || defaultProvName(regs[0])).slice(0, 30), type, regs: [...regs], seat: regs.includes(P.capital) ? P.capital : regs[0], since: S.year, auto: P.autoDefault || null }; // newly gained land follows the realm-wide auto setting
  return pid;
}
function provOf(rid) { const pid = PROV_IDX[rid]; return pid ? S.player.provinces[pid] : null; }
function adminOf(rid) { const p = provOf(rid); return DATA.ADMIN[(p && p.type) || "muang"]; }
function provTitle(p) { return DATA.ADMIN[p.type].name + p.name; }
function provList() { return Object.values(S.player.provinces || {}); }
function detachRegion(rid) { const p = provOf(rid); if (p) p.regs = p.regs.filter((x) => x !== rid); }

/* Distance (in map cells) that weakens a region's loyalty, after roads, post and admin type */
function adminDistance(r, m) {
  const A = adminOf(r.id), p = provOf(r.id), P = S.player;
  const cap = MAP.center[P.capital], c = MAP.center[r.id];
  let dist = Math.hypot(cap[0] - c[0], cap[1] - c[1]);
  if (A.dist === "seat" && p && p.seat !== r.id) {
    const s = MAP.center[p.seat];
    dist = Math.min(dist, Math.hypot(s[0] - c[0], s[1] - c[1]) + 0.35 * Math.hypot(cap[0] - s[0], cap[1] - s[1]));
  } else if (A.dist === "seat" && p && p.seat === r.id && p.regs.length >= 2) dist *= 0.5; // a monthon needs at least two towns to have a seat
  else if (typeof A.dist === "number") dist *= A.dist;
  return dist * (m ? m.distance : 1) * regionFx(r).dist;
}

/* Admin aggregates used by derived() */
function adminTotals(regs) {
  const capEth = S.regions[S.player.capital] ? S.regions[S.player.capital].eth : null;
  let w = 0, taxPop = 0, pop = 0, central = 0, ratPop = 0;
  regs.forEach((r) => {
    const A = adminOf(r.id), pv = provOf(r.id);
    w += A.weight * (A === DATA.ADMIN.muang && pv && pv.regs.length > 1 ? 0.85 : 1); // one merged town is easier to run than several taxPop += A.tax * r.pop; pop += r.pop; central += A.central;
    if (A === DATA.ADMIN.rat) ratPop += r.pop;
  });
  return { wReg: w, taxMult: pop ? taxPop / pop : 1, adminCentral: central, ratShare: pop ? ratPop / pop : 0, capEth };
}

/* Odds that the people accept a new way of governing these regions */
function provOdds(regs, type) {
  const P = S.player, A = DATA.ADMIN[type], d = derived();
  const parts = []; let p = 0.5;
  const add = (label, v) => { if (Math.abs(v) >= 0.005) { p += v; parts.push([label, v]); } };
  const capEth = S.regions[P.capital].eth;
  const rs = regs.map((id) => S.regions[id]);
  const loy = rs.reduce((a, r) => a + r.loyalty, 0) / rs.length;
  const sim = rs.reduce((a, r) => a + ethSim(r.eth, capEth), 0) / rs.length;
  add("ความภักดีของพื้นที่", (loy - 50) / 150);
  add("เข้ากับนโยบายหัวเมืองของชาติ", (DATA.ADMIN_FIT[P.gov.provinces] || {})[type] || 0);
  add("ปัญญาของผู้คน", P.wisdom / 400);
  if (type === "changwat") { add("คนต่างวัฒนธรรมไม่อยากให้ส่วนกลางคุม", -(1 - sim) * 0.35); add("กำลังของส่วนกลาง", (P.central - 30) / 200); }
  if (type === "monthon") add("กำลังของส่วนกลาง", (P.central - 20) / 250);
  if (type === "rat") { add("คนต่างวัฒนธรรมอยากปกครองตนเอง", (1 - sim) * 0.15); if (P.central > 60) add("ส่วนกลางหวงอำนาจ", -0.1); }
  if (type === "muang") add("คืนอำนาจให้ท้องถิ่น", 0.25);
  const nd = A.needs || {};
  let def = 0;
  if (nd.central && P.central < nd.central) def += (nd.central - P.central) / 70;
  if (nd.wisdom && P.wisdom < nd.wisdom) def += (nd.wisdom - P.wisdom) / 60;
  if (nd.tech && !hasTech(nd.tech)) def += 0.2;
  if (def) add("ระบบราชการยังไม่พร้อม", -def);
  add("ผู้ปกครองเห็นด้วย", (d.obedience - 50) / 300);
  if (P.shock) add("ความตกใจล้ำยุค", -P.shock / 300);
  const known = type === "rat" && P.ideas.includes("federal");
  const ahead = known ? 0 : yearsAhead(A.origin);
  const tp = ahead ? Math.ceil(ahead / 500) : 0;
  const shock = ahead ? Math.min(25, ahead / 80) : 0;
  if (ahead && P.tp < tp) add("ไม่มีแต้มพอ เป็นความคิดที่โลกยังไม่รู้จัก", -0.15);
  return { p: clamp(p, 0.03, 0.97), parts, tp: P.tp >= tp ? tp : 0, shock, ahead, influence: 8, loy, sim };
}

/* spec: { op: "create"|"type"|"merge", regs: [...], type, name?, pid?, into? } */
function provSpecError(spec) {
  const P = S.player;
  if (!spec.regs || !spec.regs.length) return "ยังไม่ได้เลือกพื้นที่";
  if (spec.regs.some((id) => !S.regions[id] || S.regions[id].owner !== "P")) return "เลือกได้เฉพาะพื้นที่ของเรา";
  const A = DATA.ADMIN[spec.type]; if (!A) return "ไม่รู้จักแบบการปกครองนี้";
  const mp = spec.op === "merge" ? (spec.pids || [spec.pid]) : [];
  if (spec.op === "merge" && (!mp.length || !P.provinces[spec.into] || mp.some((x) => !P.provinces[x] || x === spec.into))) return "เลือกเขตที่จะรวมให้ถูกต้อง";
  const total = spec.op === "merge" ? P.provinces[spec.into].regs.length + spec.regs.length : spec.regs.length;
  if (A.maxRegs && total > A.maxRegs) return `${A.name}มีได้ไม่เกิน ${A.maxRegs} พื้นที่`;
  return null;
}
function provNeedsRoll(spec) { return spec.regs.some((id) => { const p = provOf(id); return !p || p.type !== spec.type; }); }
function applyProvince(spec, roll) {
  const P = S.player;
  ensureProvinces(); // regions may have changed hands since the player opened the dialog
  const err = provSpecError(spec); if (err) return { outcome: "fail", msg: err };
  const od = provOdds(spec.regs, spec.type), needRoll = provNeedsRoll(spec);
  let outcome = "success";
  if (needRoll) {
    P.influence = Math.max(0, P.influence - od.influence); P.tp -= od.tp;
    outcome = roll < od.p ? "success" : roll < od.p + 0.15 ? "partial" : "fail";
  } else P.influence = Math.max(0, P.influence - 3);
  const A = DATA.ADMIN[spec.type];
  if (outcome === "fail") {
    spec.regs.forEach((id) => { S.regions[id].loyalty = clamp(S.regions[id].loyalty - 10, 0, 100); });
    P.legit = clamp(P.legit - 3, 0, 100);
    log(`การตั้ง${A.name}ที่${spec.regs.map((id) => REG[id].name).join(" ")} ล้มเหลว ผู้คนไม่ยอมรับ`, "bad");
    return { outcome, odds: od };
  }
  let pid;
  if (spec.op === "create") {
    const parts = provPartsOf(spec.regs);
    spec.regs.forEach(detachRegion); pid = newProvince(spec.regs, spec.type, spec.name);
    if (parts.length > 1 || (parts[0] && parts[0].regs.length < spec.regs.length)) P.provinces[pid].parts = parts;
  }
  else if (spec.op === "type") { pid = spec.pid; P.provinces[pid].type = spec.type; P.provinces[pid].since = S.year; }
  else if (spec.op === "merge") {
    pid = spec.into; const a = P.provinces[pid];
    if (!a.parts) a.parts = [{ name: a.name, type: a.type, regs: a.regs.slice(), seat: a.seat, y: S.year }];
    (spec.pids || [spec.pid]).forEach((bid) => { // v1.26: several provinces can merge in one go
      const b = P.provinces[bid]; if (!b || bid === pid) return;
      a.parts.push({ name: b.name, type: b.type, regs: b.regs.slice(), seat: b.seat, y: S.year, auto: b.auto || null }, ...(b.parts || []).slice(1));
      a.regs.push(...b.regs); delete P.provinces[bid];
    });
  }
  if (needRoll) P.shock = clamp(P.shock + od.shock, 0, 100);
  if (outcome === "partial") spec.regs.forEach((id) => { S.regions[id].loyalty = clamp(S.regions[id].loyalty - 8, 0, 100); });
  ensureProvinces();
  const p = P.provinces[pid];
  if (p) log(`ตั้ง${provTitle(p)} รวม ${p.regs.length} พื้นที่${outcome === "partial" ? " ท่ามกลางเสียงคัดค้าน" : ""}`, "gov");
  if (needRoll && od.ahead >= 100) addDivergence(`ปกครองแบบ${A.name}เร็วกว่าที่โลกรู้จักราว ${od.ahead.toLocaleString("th-TH")} ปี`);
  return { outcome, odds: od, pid };
}
function splitRegion(rid) {
  const p = provOf(rid); if (!p || p.regs.length < 2) return false;
  detachRegion(rid);
  newProvince([rid], p.type === "special" ? "muang" : p.type, defaultProvName(rid));
  S.player.influence = Math.max(0, S.player.influence - 2);
  ensureProvinces(); log(`แยก${REG[rid].name}ออกจาก${provTitle(p)}`, "gov");
  return true;
}
/* v1.22: easy splitting. All splits cost a flat 3 influence and need no roll (going back to smaller units is never resisted). */
const SPLIT_INF = 3;
function provPartsOf(regs) {
  const by = {}; regs.forEach((id) => { const p = provOf(id); const k = p ? p.id : "_"; if (!by[k]) by[k] = { name: p ? p.name : defaultProvName(id), type: p ? p.type : "muang", regs: [], seat: p ? p.seat : id, y: S.year }; by[k].regs.push(id); });
  return Object.values(by);
}
function splitCheck(pid, rids) {
  const P = S.player, p = P.provinces[pid];
  if (!p) return "ไม่มีเขตนี้";
  if (P.influence < SPLIT_INF) return `อิทธิพลไม่พอ (ต้องใช้ ${SPLIT_INF})`;
  rids = (rids || []).filter((id) => p.regs.includes(id));
  if (!rids.length) return "ยังไม่ได้เลือกพื้นที่";
  if (rids.length >= p.regs.length) return null; // whole province: fine (dissolve)
  return null;
}
function splitSingleType(p) { return p.type === "special" || (DATA.ADMIN[p.type] && DATA.ADMIN[p.type].maxRegs === 1) ? "muang" : p.type === "monthon" || p.type === "rat" ? "muang" : p.type; }
/* take the chosen regions out: together = one new province, otherwise each on its own */
function splitRegions(pid, rids, together, name) {
  const P = S.player, p = P.provinces[pid], why = splitCheck(pid, rids); if (why) return { ok: false, why };
  rids = rids.filter((id) => p.regs.includes(id));
  const all = rids.length >= p.regs.length, keep = all ? [p.seat] : [];
  const move = rids.filter((id) => !keep.includes(id));
  if (!move.length) return { ok: false, why: "ไม่มีพื้นที่ให้แยก" };
  move.forEach(detachRegion);
  if (together && move.length > 1) newProvince(move, p.type, name || defaultProvName(move[0]));
  else move.forEach((id) => newProvince([id], splitSingleType(p), defaultProvName(id)));
  if (p.parts) p.parts = p.parts.map((x) => ({ ...x, regs: x.regs.filter((id) => p.regs.includes(id)) })).filter((x) => x.regs.length);
  if (p.parts && p.parts.length < 2) delete p.parts;
  P.influence -= SPLIT_INF; ensureProvinces();
  const msg = `แยก ${move.length} พื้นที่ออกจาก${provTitle(p)}${together && move.length > 1 ? " ตั้งเป็นเขตใหม่" : ""}`;
  log(msg, "gov"); return { ok: true, msg };
}
function dissolveProvince(pid) { const p = S.player.provinces[pid]; if (!p) return { ok: false, why: "ไม่มีเขตนี้" }; return splitRegions(pid, p.regs.slice(), false); }
/* parts of a province: the recorded merge history, or (provinces merged before v1.22) every area as the town it used to be */
function provPartsView(p) {
  if (p.parts && p.parts.length > 1) return p.parts;
  if (!p || p.regs.length < 2) return [];
  return p.regs.map((id) => ({ name: id === p.seat ? p.name : defaultProvName(id), type: id === p.seat ? p.type : "muang", regs: [id], seat: id, y: p.since || S.year, legacy: true }));
}
/* undo a merge: the part goes back to being the province it was before */
function unmergePart(pid, idx) {
  const P = S.player, p = P.provinces[pid]; if (p && !(p.parts && p.parts.length > 1)) p.parts = provPartsView(p).map((x) => ({ ...x, regs: x.regs.slice() }));
  if (!p || !p.parts || !p.parts[idx]) return { ok: false, why: "ไม่มีข้อมูลการรวม" };
  if (P.influence < SPLIT_INF) return { ok: false, why: `อิทธิพลไม่พอ (ต้องใช้ ${SPLIT_INF})` };
  const part = p.parts[idx], regs = part.regs.filter((id) => p.regs.includes(id));
  if (!regs.length || regs.length >= p.regs.length) return { ok: false, why: "แยกส่วนนี้ไม่ได้ (เหลือพื้นที่เดียวในเขต)" };
  regs.forEach(detachRegion);
  const nid = newProvince(regs, part.type, part.name); if (part.auto) P.provinces[nid].auto = part.auto;
  if (regs.includes(part.seat)) P.provinces[nid].seat = part.seat;
  p.parts.splice(idx, 1);
  if (p.parts.length < 2) { const base = p.parts[0]; if (base && p.regs.every((id) => base.regs.includes(id))) { p.name = base.name; p.type = base.type; } delete p.parts; }
  P.influence -= SPLIT_INF; ensureProvinces();
  const msg = `แยก${provTitle(P.provinces[nid])}กลับเป็นเขตเดิม`; log(msg, "gov"); return { ok: true, msg };
}
/* peoples inside one province: each people that is not the seat's becomes its own province */
function provCultureSplit(pid, by) {
  const p = S.player.provinces[pid]; if (!p) return [];
  const g = {}; p.regs.forEach((id) => { const k = cultureKey(id, by || "eth"); (g[k] = g[k] || []).push(id); });
  const seatK = cultureKey(p.seat, by || "eth");
  return Object.entries(g).map(([k, regs]) => ({ key: k, name: cultureName(k, by || "eth"), regs, core: k === seatK }));
}
function splitByCulture(pid, by) {
  const P = S.player, p = P.provinces[pid], groups = provCultureSplit(pid, by).filter((x) => !x.core);
  if (!groups.length) return { ok: false, why: "ทั้งเขตเป็นคนกลุ่มเดียวกันแล้ว" };
  if (P.influence < SPLIT_INF) return { ok: false, why: `อิทธิพลไม่พอ (ต้องใช้ ${SPLIT_INF})` };
  groups.forEach((x) => { x.regs.forEach(detachRegion); newProvince(x.regs, x.regs.length > 1 ? p.type : splitSingleType(p), x.name.split(/[ (]/)[0]); });
  if (p.parts) delete p.parts;
  P.influence -= SPLIT_INF; ensureProvinces();
  const msg = `แยก${provTitle(p)}ตามชาติพันธุ์ ได้เขตใหม่ ${groups.length} เขต`; log(msg, "gov"); return { ok: true, msg };
}
function renameProvince(pid, name) { const p = S.player.provinces[pid]; if (!p) return; const n = String(name || "").trim().slice(0, 30); if (n) { log(`เปลี่ยนชื่อ${provTitle(p)}เป็น${DATA.ADMIN[p.type].name}${n}`, "gov"); p.name = n; } }
function setProvinceSeat(pid, rid) { const p = S.player.provinces[pid]; if (p && p.regs.includes(rid)) p.seat = rid; }
function randomProvName() { return pick(DATA.NAME_SYL) + pick(DATA.NAME_SYL); }
function capitalCost() { return 10 + Math.round(S.player.treasury * 0.12); }

/* ---------- Megaproject: canal across the Kra isthmus ---------- */
const KRA_REGIONS = ["chaiya", "phet", "tenas"];
function kraTier() {
  if (hasTech("automation")) return { f: 0.15, years: 8, tool: "หุ่นยนต์และเครื่องจักรขุดอัตโนมัติ" };
  if (hasTech("concrete")) return { f: 0.25, years: 12, tool: "รถขุด ไดนาไมต์ และคอนกรีตเสริมเหล็ก" };
  if (hasTech("steam")) return { f: 0.4, years: 25, tool: "เครื่องขุดไอน้ำ" };
  if (hasTech("blast")) return { f: 0.6, years: 55, tool: "จอบเหล็กหล่อและแรงงานนับหมื่น" };
  if (hasTech("iron")) return { f: 0.75, years: 70, tool: "จอบเหล็กและแรงงานนับหมื่น" };
  return { f: 1, years: 90, tool: "จอบไม้ ตะกร้า และแรงงานนับแสน" };
}
function kraInfo(rid, paid) {
  const P = S.player, t = kraTier();
  const cost = Math.round(1600 * t.f * (paid ? 1.5 : 1));
  const p = clamp(0.3 + P.central / 250 + P.wisdom / 300 + (1 - t.f) * 0.35, 0.05, 0.92);
  const r = S.regions[rid];
  const why = P.flags.kra ? "มีคลองแล้ว" : !KRA_REGIONS.includes(rid) ? "ต้องอยู่บนคอคอด" : !r || r.owner !== "P" ? "ต้องเป็นพื้นที่ของเรา" : kraBuilding() ? "กำลังขุดอยู่แล้ว" : !freeSlot(rid) ? slotWhy(rid) : P.treasury < cost ? `ทรัพย์ไม่พอ (ต้องใช้ ${cost})` : "";
  return { cost, years: t.years, tool: t.tool, p, ok: !why, why, paid };
}
function startKra(rid, paid, roll) {
  const P = S.player, k = kraInfo(rid, paid);
  if (!k.ok) return { outcome: "fail", text: k.why };
  P.treasury -= k.cost;
  const ok = roll < k.p, partial = !ok && roll < k.p + 0.15;
  if (!ok && !partial) { P.treasury += Math.floor(k.cost * 0.4); P.stab = clamp(P.stab - 5, 0, 100); log(`การขุดคลองข้ามคอคอดที่${REG[rid].name}ล้มเหลว ดินถล่มและไข้ป่าคร่าแรงงานจำนวนมาก`, "bad"); return { outcome: "fail", text: "เสียทรัพย์ 60% เสถียรภาพ −5" }; }
  const years = Math.round(k.years * (partial ? 1.5 : 1));
  const work = { name: "คลองข้ามคอคอดกระ", desc: "เรือแล่นจากอ่าวไทยสู่อันดามันได้โดยไม่ต้องอ้อมช่องแคบมะละกา", local: { trade: 6, loyalty: -3 }, mods: { trade: 0.25 }, chronicle: `คลองข้ามคอคอดที่${REG[rid].name}ขุดเสร็จ เรือจากจีนแล่นตรงไปอินเดียได้`, kra: true };
  projs(r0(rid)).push({ custom: work, name: work.name, start: S.year, done: S.year + years, cost: k.cost });
  if (!paid) addLasting("เกณฑ์แรงงานขุดคลอง", { stabT: -4, growth: -0.05 }, years, "ไพร่ถูกเกณฑ์ไปขุดคลองหลายปี", { farmers: -8 });
  addDivergence(`${S.nation} เริ่มขุดคลองข้ามคอคอดกระ (${k.tool})`);
  return { outcome: partial ? "partial" : "success", text: `เริ่มขุด เสร็จราว ${fmtYear(S.year + years)}${partial ? " (ช้ากว่าแผน)" : ""}` };
}
function r0(rid) { return S.regions[rid]; }

/* ---------- Construction slots: several works at once per region ---------- */
function projs(r) { if (!r.projs) r.projs = []; return r.projs; }
function buildSlots(rid) {
  let n = 1;
  if (hasTech("bureaucracy")) n++;
  if (hasTech("cityplan")) n++;
  if (hasTech("assembly")) n++;
  if (rid === S.player.capital) n++;
  return Math.min(5, n);
}
function customCount(r) { return (r.custom || []).length + projs(r).filter((p) => p.custom && !p.custom.kra).length; }
function freeSlot(rid) { return projs(S.regions[rid]).length < buildSlots(rid); }
function slotWhy(rid) { return `ช่องก่อสร้างเต็ม (${projs(S.regions[rid]).length}/${buildSlots(rid)})`; }
function kraBuilding() { return Object.values(S.regions).some((r) => (r.projs || []).some((p) => p.custom && p.custom.kra)); }
function canalBuilding(a, b) { return Object.values(S.regions).some((r) => (r.projs || []).some((p) => p.canal && ((p.canal.a === a && p.canal.b === b) || (p.canal.a === b && p.canal.b === a)))); }

/* ---------- Canals between any two neighbouring regions ---------- */
const TERRAIN_DIG = { plain: 1, coast: 1, island: 1.2, steppe: 1, desert: 1.3, plateau: 1.5, jungle: 1.6, mountain: 3, highland: 3.5 };
function canals() { const P = S.player; if (!P.canals) P.canals = []; return P.canals; }
function hasCanal(a, b) { return canals().some((c) => (c.a === a && c.b === b) || (c.a === b && c.b === a)); }
function cellDist(a, b) { const x = MAP.center[a], y = MAP.center[b]; return Math.hypot(x[0] - y[0], x[1] - y[1]); }
/* sea route the canal would cut short (in sea cells); 0 if not a coast-to-coast shortcut */
/* At 1° the peninsula is one cell wide, so sea distance cannot tell the two coasts apart:
 * the real isthmus shortcuts are listed by hand (value = sea route saved, in map cells). */
const ISTHMUS = { "phet|tenas": 16, "kedah|pattani": 11, "kedah|kelantan": 10 };
function canalShortcut(a, b) { return ISTHMUS[[a, b].sort().join("|")] || 0; }
function canalTargets(rid) {
  const P = S.player;
  return [...MAP.adj[rid]].filter((n) => {
    if (hasCanal(rid, n)) return false;
    const o = S.regions[n].owner;
    if (o === "P") return true;
    const pol = S.polities[o];
    return pol && pol.alive && (pol.tributeTo === "P" || pol.rel >= 40);
  });
}
function canalInfo(a, b, paid) {
  const P = S.player, t = kraTier(), ra = S.regions[a], rb = S.regions[b];
  const dist = cellDist(a, b), dig = Math.max(TERRAIN_DIG[REG[a].terrain] || 1, TERRAIN_DIG[REG[b].terrain] || 1);
  const cost = Math.round((120 + 60 * dist) * dig * t.f * (paid ? 1.5 : 1));
  const years = Math.max(2, Math.round((10 + 6 * dist) * dig * (t.years / 90)));
  const p = clamp(0.35 + P.central / 250 + P.wisdom / 300 + (1 - t.f) * 0.3 - (dig - 1) * 0.08, 0.05, 0.93);
  const shortcut = canalShortcut(a, b);
  const joint = rb && rb.owner !== "P";
  const why = !ra || ra.owner !== "P" ? "ต้องเป็นพื้นที่ของเรา" : !freeSlot(a) ? slotWhy(a) : hasCanal(a, b) ? "มีคลองแล้ว" : canalBuilding(a, b) ? "กำลังขุดอยู่แล้ว" : !MAP.adj[a].has(b) ? "ต้องติดกัน" : P.treasury < cost ? `ทรัพย์ไม่พอ (ต้องใช้ ${cost})` : "";
  return { cost, years, p, dig, shortcut, joint, tool: t.tool, ok: !why, why, paid };
}
function canalName(a, b) { return `คลอง${REG[a].name.split(/[ (-]/)[0]}–${REG[b].name.split(/[ (-]/)[0]}`; }
function startCanal(a, b, paid, roll) {
  const P = S.player, k = canalInfo(a, b, paid);
  if (!k.ok) return { outcome: "fail", text: k.why };
  P.treasury -= k.cost;
  const ok = roll < k.p, partial = !ok && roll < k.p + 0.15;
  if (!ok && !partial) { P.treasury += Math.floor(k.cost * 0.4); P.stab = clamp(P.stab - 2, 0, 100); log(`การขุด${canalName(a, b)}ล้มเหลว`, "bad"); return { outcome: "fail", text: "ได้ทรัพย์คืน 40% เสถียรภาพ −2" }; }
  const years = Math.round(k.years * (partial ? 1.5 : 1));
  projs(S.regions[a]).push({ canal: { a, b, shortcut: k.shortcut, joint: k.joint }, name: canalName(a, b), start: S.year, done: S.year + years, cost: k.cost });
  if (!paid && years >= 5) addLasting(`เกณฑ์แรงงานขุด${canalName(a, b)}`, { stabT: -2 }, years, "ไพร่ถูกเกณฑ์ไปขุดคลอง", { farmers: -3 });
  log(`เริ่มขุด${canalName(a, b)} (${years} ปี)`, "info");
  return { outcome: partial ? "partial" : "success", text: `เสร็จราว ${fmtYear(S.year + years)}${partial ? " (ช้ากว่าแผน)" : ""}` };
}
function finishCanal(pj) {
  const P = S.player, c = pj.canal;
  canals().push({ a: c.a, b: c.b, y: S.year, shortcut: c.shortcut });
  P.lasting = P.lasting.filter((l) => l.name !== `เกณฑ์แรงงานขุด${canalName(c.a, c.b)}`);
  const other = S.regions[c.b];
  if (c.joint && other.owner !== "P" && S.polities[other.owner]) S.polities[other.owner].rel = clamp(S.polities[other.owner].rel + 20, -100, 100);
  log(`${canalName(c.a, c.b)}ขุดเสร็จ${c.shortcut ? " เรือแล่นลัดข้ามแผ่นดินได้" : ""}`, "good");
  queueToast(`${canalName(c.a, c.b)} เปิดใช้แล้ว`);
  if (c.shortcut && !S.fired.div_canal_short) { S.fired.div_canal_short = S.year; addDivergence(`${S.nation} ขุด${canalName(c.a, c.b)} เป็นทางลัดเดินเรือข้ามแผ่นดิน`); }
  if (canals().length === 1) addDivergence(`${S.nation} ขุดคลองเชื่อมหัวเมืองสายแรก`);
}
/* local effects of canals touching this region */
function canalFx(rid) {
  const out = { trade: 0, dist: 1, popCap: 0 };
  const P = S.player; if (!P || !P.canals) return out;
  P.canals.forEach((c) => {
    if (c.a !== rid && c.b !== rid) return;
    out.trade += 2 + (c.shortcut ? 3 : 0); out.dist *= 0.93;
    if (["plain", "plateau", "coast"].includes(REG[rid].terrain)) out.popCap += 0.08;
  });
  return out;
}

/* ---------- Buildings ---------- */
function bldLevel(r, line) { return (r.bld && r.bld[line]) || 0; }
/* can this kind of work exist in this region at all (sea coast, ore, river) */
function bldFits(line, rid) { const B = DATA.BUILD[line]; return !!B && (!B.coastal || !!MAP.coastal[rid]) && (!B.where || B.where(rid)); }
function bldNext(r, line) {
  const B = DATA.BUILD[line], lv = bldLevel(r, line);
  if (lv >= B.lv.length) return null;
  let [name, tech] = B.lv[lv];
  if (line === "mine" && lv === 0) { const o = bldOres(r.id); if (o.length) name = `บ่อ${o.map((x) => BLD_ORE[x]).join("และ")}`; } // name the first mine after its ore
  const m = computeMods();
  const years = Math.max(1, Math.round(DATA.BUILD_YEARS[lv] / (1 + m.output * 0.3)));
  return { level: lv + 1, name, tech, cost: DATA.BUILD_COST[lv], years, techOk: !tech || hasTech(tech) };
}
function canBuild(rid, line) {
  const r = S.regions[rid], B = DATA.BUILD[line];
  if (r.owner !== "P") return { ok: false, why: "ไม่ใช่พื้นที่ของเรา" };
  if (B.coastal && !MAP.coastal[rid]) return { ok: false, why: "ต้องติดทะเล" };
  if (B.where && !B.where(rid)) return { ok: false, why: B.whereText || "พื้นที่นี้สร้างไม่ได้" };
  if (projs(r).some((p) => p.line === line)) return { ok: false, why: "กำลังสร้างสายนี้อยู่" };
  if (!freeSlot(rid)) return { ok: false, why: slotWhy(rid) };
  const n = bldNext(r, line);
  if (!n) return { ok: false, why: "สร้างครบทุกระดับแล้ว" };
  if (!n.techOk) return { ok: false, why: "ต้องมี" + DATA.TECHS[n.tech].name, next: n };
  if (S.player.treasury < n.cost) return { ok: false, why: `ทรัพย์ไม่พอ (ต้องใช้ ${n.cost})`, next: n };
  return { ok: true, next: n };
}
function startBuild(rid, line) {
  const c = canBuild(rid, line); if (!c.ok) return c;
  const r = S.regions[rid], n = c.next;
  S.player.treasury -= n.cost;
  projs(r).push({ line, level: n.level, name: n.name, start: S.year, done: S.year + n.years, cost: n.cost });
  log(`เริ่มสร้าง${n.name}ที่${REG[rid].name} (${n.years} ปี)`, "info");
  return { ok: true, msg: `เริ่มสร้าง${n.name}` };
}
function cancelBuild(rid, idx = 0) {
  const r = S.regions[rid], pj = projs(r)[idx]; if (!pj) return;
  S.player.treasury += Math.floor((pj.cost || 0) * 0.5);
  if (pj.canal) S.player.lasting = S.player.lasting.filter((l) => l.name !== `เกณฑ์แรงงานขุด${canalName(pj.canal.a, pj.canal.b)}`);
  if (pj.custom && pj.custom.kra) S.player.lasting = S.player.lasting.filter((l) => l.name !== "เกณฑ์แรงงานขุดคลอง");
  log(`ยกเลิกการสร้าง${pj.name}ที่${REG[rid].name} ได้ทรัพย์คืนครึ่งหนึ่ง`, "info");
  projs(r).splice(idx, 1);
}
function updateBuild() {
  for (const id in S.regions) {
    const r = S.regions[id]; if (!r.projs || !r.projs.length) continue;
    if (r.owner !== "P") { r.projs = []; continue; }
    const done = r.projs.filter((p) => S.year >= p.done);
    if (!done.length) continue;
    r.projs = r.projs.filter((p) => S.year < p.done);
    done.forEach((pj) => finishProj(id, r, pj));
  }
}
function finishProj(id, r, pj) {
    if (pj.canal) { finishCanal(pj); return; }
    if (pj.link) { if (typeof finishLink === "function") finishLink(pj); return; }
    if (pj.custom) {
      if (!r.custom) r.custom = [];
      r.custom.push(pj.custom);
      if (pj.custom.kra) { S.player.flags.kra = true; if (S.player.fut) S.player.fut.kra = true; S.player.contacts.india = true; S.player.contacts.china = true; S.player.lasting = S.player.lasting.filter((l) => l.name !== "เกณฑ์แรงงานขุดคลอง"); }
      log(pj.custom.chronicle || `${pj.custom.name}ที่${REG[id].name}สร้างเสร็จ`, "claude");
      queueToast(`${pj.custom.name} สร้างเสร็จ`);
      return;
    }
    if (!r.bld) r.bld = {};
    r.bld[pj.line] = Math.max(r.bld[pj.line] || 0, pj.level);
    log(`${pj.name}ที่${REG[id].name}สร้างเสร็จ`, "good");
    queueToast(`${pj.name} (${REG[id].name}) สร้างเสร็จ`);
    if (pj.line === "space" && pj.level === 1) addDivergenceOnce("space1", `${S.nation} มีฐานจรวดของตนเอง`);
}
function addDivergenceOnce(key, text) { if (!S.fired["div_" + key]) { S.fired["div_" + key] = S.year; addDivergence(text); } }
function totalBuildLevels() { return playerRegions().reduce((a, r) => a + Object.values(r.bld || {}).reduce((x, y) => x + y, 0) + (r.custom || []).length, 0); }

/* Effects of this region's own buildings, Claude-made works and province type */
function regionFx(r) {
  const fx = { popCap: 0, growth: 0, dist: 1, loy: 0, def: 0, trade: 0 };
  if (r.bld) for (const line in r.bld) {
    const lv = r.bld[line], B = DATA.BUILD[line]; if (!lv || !B || !B.local) continue;
    const L = B.local;
    if (L.popCap) fx.popCap += L.popCap * lv;
    if (L.growth) fx.growth += L.growth * lv;
    if (L.dist) fx.dist *= Math.pow(L.dist, lv);
    if (L.loy) fx.loy += L.loy * lv;
    if (L.def) fx.def += L.def * lv;
    if (L.trade) fx.trade += L.trade * lv;
  }
  (r.custom || []).forEach((c) => {
    const l = c.local || {};
    fx.popCap += l.popCap || 0; fx.growth += l.growth || 0; fx.loy += l.loyalty || 0; fx.def += l.defense || 0; fx.trade += l.trade || 0;
  });
  if (r.owner === "P") { const A = adminOf(r.id); fx.popCap += A.popCap || 0; fx.trade += A.trade || 0; const cf = canalFx(r.id); fx.trade += cf.trade; fx.dist *= cf.dist; fx.popCap += cf.popCap; if (typeof linkFx === "function") { const lf = linkFx(r.id); fx.trade += lf.trade; fx.dist *= lf.dist; } }
  return fx;
}
/* National effects of buildings, weighted by how many people each region holds */
function addBuildingMods(m) {
  const regs = playerRegions(); const tot = regs.reduce((a, r) => a + r.pop, 0) || 1;
  let spaceLv = 0, spaceEq = false, nCustom = 0;
  regs.forEach((r) => {
    const share = r.pop / tot;
    if (r.bld) for (const line in r.bld) {
      const B = DATA.BUILD[line], lv = r.bld[line]; if (!lv || !B) continue;
      if (B.nat) addMods(m, B.nat, lv * share);
      if (B.space && lv > spaceLv) { spaceLv = lv; spaceEq = REG[r.id].lat < 12; }
    }
    (r.custom || []).forEach((c) => { if (nCustom++ < 12) addMods(m, c.mods, 0.5); });
  });
  if (spaceLv) addMods(m, { legitT: 2, know: 0.06, wisdomT: 1 }, spaceLv * (spaceEq ? 1.3 : 1));
  // coast-to-coast shortcut canals the player still holds an end of carry national trade
  (S.player.canals || []).forEach((c) => { if (c.shortcut && (S.regions[c.a].owner === "P" || S.regions[c.b].owner === "P")) addMods(m, { trade: Math.min(0.25, c.shortcut * 0.015) }); });
}

/* ---------- Domains: how far ahead of / behind the world ---------- */
function domainStatus(dom) {
  const list = Object.values(DATA.TECHS).filter((t) => t.dom === dom).sort((a, b) => a.real - b.real);
  let own = 0, world = 0, behind = 0, ahead = 0;
  list.forEach((t) => {
    const h = hasTech(t.id);
    if (h) own++;
    if (t.real <= S.year) world++;
    if (!h && t.real <= S.year) behind = Math.max(behind, S.year - t.real);
    if (h && t.real > S.year) ahead = Math.max(ahead, t.real - S.year);
  });
  return { total: list.length, own, world, behind, ahead, list };
}
function domainsLeading() { return DATA.DOMAINS.filter((d) => domainStatus(d.id).ahead > 0).length; }

/* ---------- Research queue (adds missing prerequisites automatically) ---------- */
function enqueueTech(id) {
  const P = S.player; if (!P.rqueue) P.rqueue = [];
  const order = [], seen = new Set();
  (function visit(k) { if (seen.has(k) || hasTech(k)) return; seen.add(k); DATA.TECHS[k].req.forEach(visit); order.push(k); })(id);
  let added = 0;
  order.forEach((k) => { if (!P.rqueue.includes(k) && P.research !== k) { P.rqueue.push(k); added++; } });
  if (!P.research) nextResearch();
  return added;
}
function dequeueTech(id) { const P = S.player; P.rqueue = (P.rqueue || []).filter((k) => k !== id); }
/* v1.26: automation mode. "always" (default): the switched-on systems act every year by themselves.
 * "once": they act only when the player asks for one round (autoRunOnce), like a turn-based game. */
function autoModeOnce() { return !!(S.settings && S.settings.autoMode === "once"); }
function nextResearch(force) {
  const P = S.player; if (!P.rqueue) P.rqueue = [];
  P.rqueue = P.rqueue.filter((k) => DATA.TECHS[k] && !hasTech(k) && k !== P.research);
  const i = P.rqueue.findIndex(canResearch);
  if (i >= 0) { P.research = P.rqueue.splice(i, 1)[0]; return true; }
  if (S.settings && S.settings.autoResearch && (force || !autoModeOnce())) {
    const av = Object.keys(DATA.TECHS).filter(canResearch).sort((a, b) => techCost(a) - techCost(b));
    if (av.length) { P.research = av[0]; return true; }
  }
  return false;
}
function queueCost() { const P = S.player; return (P.rqueue || []).reduce((a, k) => a + techCost(k), P.research ? Math.max(0, techCost(P.research) - (P.progress[P.research] || 0)) : 0); }

/* ---------- Quests about development ---------- */
function checkDevQuests() {
  const P = S.player, has = (q, cond) => { if (!questDone(q) && cond) completeQuest(q); };
  const ty = (t) => P.techYear[t];
  has("q_doms", DATA.DOMAINS.every((d) => domainStatus(d.id).own > 0));
  has("q_provinces", provList().filter((p) => p.type !== "muang").length >= 3);
  has("q_build30", totalBuildLevels() >= 30);
  has("q_printEarly", hasTech("printing") && ty("printing") < 1040);
  has("q_steamEarly", hasTech("steam") && ty("steam") < 1700);
  has("q_railEarly", hasTech("railway") && ty("railway") < 1825);
  has("q_orbitEarly", hasTech("orbit") && ty("orbit") < 1957);
  has("q_moonEarly", hasTech("crewed") && ty("crewed") < 1969);
  has("q_mars", hasTech("mars"));
  has("q_uhc", hasTech("uhc") && ty("uhc") < 2002);
  has("q_lead5", domainsLeading() >= 5);
}

/* ---------- Save migration from v0.1 ---------- */
function migrateDev() {
  const P = S.player;
  if (!P.provinces) P.provinces = {};
  if (!P.provSeq) P.provSeq = 1;
  if (!P.rqueue) P.rqueue = [];
  if (!P.canals) P.canals = [];
  if (!S.settings) S.settings = {};
  if (S.settings.autoResearch === undefined) S.settings.autoResearch = true;
  for (const id in S.regions) { const r = S.regions[id]; if (!r.bld) r.bld = {}; if (!r.custom) r.custom = []; if (!r.projs) r.projs = r.proj ? [r.proj] : []; delete r.proj; }
  P.techs = P.techs.filter((t) => DATA.TECHS[t]);
  if (P.research && !DATA.TECHS[P.research]) P.research = null;
  P.rqueue = P.rqueue.filter((t) => DATA.TECHS[t]);
  ensureProvinces();
}

/* ---------- v1.11: a merged town is managed as one place ---------- */
function townOf(rid) { const p = provOf(rid); return p && p.regs.length > 1 ? p : null; }
function townPlan(pid, line) {
  const p = S.player.provinces[pid]; if (!p) return { items: [], cost: 0 };
  const items = p.regs.map((rid) => ({ rid, c: canBuild(rid, line) })).filter((x) => x.c.ok).sort((a, b) => a.c.next.level - b.c.next.level || a.c.next.cost - b.c.next.cost);
  return { items, cost: items.reduce((a, x) => a + x.c.next.cost, 0) };
}
/* upgrades this line in every part of the town that can take it, cheapest first, as far as the treasury goes */
function startTownBuild(pid, line) {
  const pl = townPlan(pid, line); let n = 0;
  for (const x of pl.items) { if (S.player.treasury < x.c.next.cost) break; if (startBuild(x.rid, line).ok) n++; }
  return n ? { ok: true, msg: `เริ่มสร้าง${DATA.BUILD[line].name} ${n} แห่ง` } : { ok: false, why: pl.items.length ? "ทรัพย์ไม่พอ" : "สร้างเพิ่มไม่ได้ตอนนี้" };
}
function rouseTownCost(pid) { const p = S.player.provinces[pid]; return 6 + 3 * (p ? p.regs.length : 1); }
function rouseTown(pid) {
  const P = S.player, p = P.provinces[pid], c = rouseTownCost(pid);
  if (!p || P.influence < c) return { ok: false, why: "อิทธิพลไม่พอ" };
  P.influence -= c; p.regs.forEach((rid) => { const r = S.regions[rid]; r.loyalty = clamp(r.loyalty + 15, 0, 100); });
  log(`ปลุกขวัญทั่ว${provTitle(p)}`, "good");
  return { ok: true, msg: `ความภักดีทั้งเมือง +15` };
}

/* ---------- v1.12: automatic building per town / province ---------- */
const AUTO_FOCUS = {
  balanced:  { name: "สมดุล", icon: "⚖️", w: {} },
  economy:   { name: "เศรษฐกิจและการค้า", icon: "💰", w: { farm: 3, market: 3, road: 2, port: 2.5, industry: 2.5, power: 2, mine: 2.5, craft: 2, fishery: 2, weir: 1.5 } },
  military:  { name: "การทหาร", icon: "⚔️", w: { fort: 3.5, road: 2, industry: 2, port: 1.5, power: 1.5, mine: 2, granary: 1.5 } },
  knowledge: { name: "ความรู้", icon: "📚", w: { school: 3.5, lab: 3.5, post: 2, health: 1.5, craft: 1 } },
  people:    { name: "ความเป็นอยู่", icon: "🏡", w: { health: 3, farm: 2.5, city: 2.5, shrine: 2, school: 1.5, weir: 2.5, granary: 2.5, fishery: 1.5 } },
};
/* best next upgrade for a region: highest focus weight per cost, lowest level first */
function autoPick(rid, focus) {
  const W = (AUTO_FOCUS[focus] || AUTO_FOCUS.balanced).w; let best = null, bs = -1;
  for (const line in DATA.BUILD) {
    const c = canBuild(rid, line); if (!c.ok) continue;
    const s = (W[line] || 1) / Math.sqrt(c.next.cost) / (1 + c.next.level * 0.15);
    if (s > bs) { bs = s; best = { line, c }; }
  }
  return best;
}
function autoReserve() { const E = S.player.eco; return Math.max(15, (E && E.last ? E.last.gross : 2) * (S.player.autoResYears || 4)); }
/* fills free construction slots in the given regions; spends down to the reserve, at most `budget` */
function autoFill(regs, focus, budget) {
  const P = S.player; let spent = 0, n = 0, progress = true; const why = { full: 0, done: 0, money: 0, reserve: 0, need: Infinity }; const started = [];
  while (progress) {
    progress = false;
    for (const rid of regs) {
      if (!freeSlot(rid)) { why.full++; continue; }
      const pk = autoPick(rid, focus); if (!pk) { why.done++; continue; }
      const cost = pk.c.next.cost;
      if (P.treasury - cost < autoReserve()) { why.reserve++; why.need = Math.min(why.need, cost); continue; }
      if (spent + cost > budget) { why.money++; why.need = Math.min(why.need, cost); continue; }
      if (startBuild(rid, pk.line).ok) { spent += cost; n++; progress = true; started.push(`${pk.c.next.name}ที่${REG[rid].name}`); }
    }
  }
  return { n, spent, why, started };
}
function buildAllNow(pid) {
  const p = S.player.provinces[pid]; if (!p) return { ok: false, why: "ไม่มีเขตนี้" };
  const r = autoFill(p.regs, p.auto || "balanced", Infinity);
  return r.n ? { ok: true, msg: `เริ่มสร้าง ${r.n} งาน ใช้ทรัพย์ ${r.spent}` } : { ok: false, why: `ไม่มีอะไรสร้างได้ (หรือทรัพย์ต่ำกว่าเงินสำรอง ${Math.round(autoReserve())})` };
}
function setAutoBuild(pid, focus) { const p = S.player.provinces[pid]; if (p) p.auto = focus && AUTO_FOCUS[focus] ? focus : null; }
/* each year the governors spend up to 25% of the treasury above the reserve on the towns set to automatic */
function autoBuildTick(dt, force) {
  if (!force && autoModeOnce()) return;
  const P = S.player, all = provList(); const provs = all.filter((p) => p.auto);
  if (!provs.length && !all.some((p) => p.autoCanal || p.autoWorks)) return;
  // the governors' fund: each year 25% of the treasury above the reserve is set aside; unspent allowance carries over
  const E = P.eco, gross = E && E.last ? E.last.gross : 2, cap = Math.max(60, gross * 8);
  if (!force) P.autoFund = Math.min(cap, (P.autoFund || 0) + Math.max(0, P.treasury - autoReserve()) * Math.min(1, 0.25 * dt));
  if (!P.autoStat) P.autoStat = {};
  const fund0 = P.autoFund || 0, start = force ? Math.max(fund0, P.treasury - autoReserve()) : fund0; // one round asked for: everything above the reserve
  let budget = start;
  for (const p of provs) {
    const r = autoFill(p.regs, p.auto, budget); budget -= r.spent;
    const st = P.autoStat[p.id] = P.autoStat[p.id] || {}; st.y = S.year; st.wait = autoWhy(r.why, budget);
    if (r.n) { st.last = { y: S.year, t: r.started.slice(0, 3).join(", ") + (r.started.length > 3 ? ` และอีก ${r.started.length - 3} งาน` : "") }; autoNote(`${provTitle(p)}: เริ่ม${st.last.t}`); }
  }
  budget = autoExtraTick(budget);
  P.autoFund = force ? Math.max(0, fund0 - (start - budget)) : Math.max(0, budget);
  for (const id in P.autoStat) if (!P.provinces[id]) delete P.autoStat[id];
}
/* one round of every switched-on system, now (works in either mode) */
function autoRunOnce() {
  const P = S.player, h0 = (P.autoHist || []).length, r0 = P.research;
  autoBuildTick(1, true);
  if (!P.research) nextResearch(true);
  modHook("autoOnce");
  const n = (P.autoHist || []).length - h0 + (P.research && P.research !== r0 ? 1 : 0);
  return n;
}
function autoWhy(w, budget) {
  if (w.reserve) return `รอเงิน: ทรัพย์ต้องเหลือเกินเงินสำรอง ${Math.round(autoReserve())} (งานถัดไป ${w.need})`;
  if (w.money) return `รอเงินสะสมของข้าหลวง ${Math.round(Math.max(0, budget))}/${w.need}`;
  if (w.full && !w.done) return "ทุกเมืองกำลังสร้างอยู่ (ช่องก่อสร้างเต็ม)";
  if (w.done && !w.full) return "สร้างครบเท่าที่วิทยาการตอนนี้ให้";
  if (w.full && w.done) return "ช่องเต็มหรือสร้างครบแล้ว";
  return "";
}
function autoNote(t) { const P = S.player; if (!P.autoHist) P.autoHist = []; P.autoHist.push({ y: S.year, t }); if (P.autoHist.length > 40) P.autoHist.splice(0, P.autoHist.length - 40); }
function autoActive(rid) { const p = typeof provOf === "function" ? provOf(rid) : null; return !!(p && (p.auto || p.autoCanal || p.autoWorks)); }
/* v1.18: the governor can also dig canals and build other works (flood defences, shelters, great temples) */
const AUTO_WORK_RE = /^(hzd_(?!relief)|fth_temple$)/;
function setAutoExtra(pid, kind, on) { const p = S.player.provinces[pid]; if (p) p[kind === "canal" ? "autoCanal" : "autoWorks"] = !!on; }
function autoCanalPick(p) {
  let best = null;
  p.regs.forEach((a) => canalTargets(a).forEach((b) => {
    const k = canalInfo(a, b, false); if (!k.ok) return;
    const score = (k.shortcut ? 1000 : 0) + (S.regions[b].owner === "P" ? 50 : 0) - k.cost / 10 + k.p * 40;
    if (!best || score > best.score) best = { a, b, k, score };
  }));
  return best;
}
function autoExtraTick(budget) {
  const provs = provList().filter((p) => p.autoCanal || p.autoWorks); if (!provs.length) return budget;
  const P = S.player;
  for (const p of provs) {
    if (budget <= 0) break;
    if (p.autoCanal && !p.regs.some((id) => projs(S.regions[id]).some((pj) => pj.canal))) {
      const c = autoCanalPick(p);
      if (c) { const paid = canalInfo(c.a, c.b, true); const usePaid = paid.ok && paid.cost <= budget; const cost = usePaid ? paid.cost : c.k.cost;
        if (cost <= budget && P.treasury - cost >= autoReserve() * 0.5) { const t0 = P.treasury; const res = startCanal(c.a, c.b, usePaid, rng()); budget -= t0 - P.treasury; autoNote(`${provTitle(p)}: ${res.outcome === "fail" ? "ขุด" + canalName(c.a, c.b) + "ไม่สำเร็จ" : "เริ่มขุด" + canalName(c.a, c.b)}`); } }
    }
    if (p.autoWorks) for (const id of p.regs) {
      if (budget <= 0) break;
      const a = actionInfo(id).find((x) => x.ok && AUTO_WORK_RE.test(x.id)); if (!a) continue;
      const t0 = P.treasury; const res = doAction(id, a.id, {}); const spent = t0 - P.treasury; if (res && res.ok) autoNote(`${provTitle(p)}: ${a.label}ที่${REG[id].name}`);
      if (spent > 0) budget -= spent; if (P.treasury < autoReserve()) { budget = 0; break; }
    }
  }
  return budget;
}

/* ---------- v1.13: organise provinces by culture; release a whole people as its own state ---------- */
const FAM_NAME = { AA: "ออสโตรเอเชียติก (มอญ-เขมร)", TK: "ไท-กะได", AN: "ออสโตรนีเซียน (มลายู-จาม)", NEG: "เนกริโต", ST: "จีน-ทิเบต", HM: "ม้ง-เมี่ยน", IE: "อินโด-ยุโรเปียน", JM: "ญี่ปุ่น-ริวกิว", JP: "ญี่ปุ่น", KO: "เกาหลี", MG: "มองโกล", PAP: "ปาปัว", TG: "ทังกุส-แมนจู" };
function cultureKey(rid, by) { const e = domEth(S.regions[rid].eth); return by === "fam" ? DATA.ETH[e].fam : e; }
function cultureName(key, by) { return by === "fam" ? (FAM_NAME[key] || key) : (DATA.ETH[key] ? DATA.ETH[key].name : key); }
/* connected groups of our regions that share the same dominant people (or language family) */
function cultureGroups(by) {
  const P = S.player, mine = new Set(playerRegions().map((r) => r.id)), seen = new Set(), out = [];
  for (const start of mine) {
    if (seen.has(start)) continue;
    const key = cultureKey(start, by), regs = [], q = [start]; seen.add(start);
    while (q.length) { const x = q.shift(); regs.push(x); MAP.adj[x].forEach((n) => { if (mine.has(n) && !seen.has(n) && cultureKey(n, by) === key) { seen.add(n); q.push(n); } }); }
    const pop = regs.reduce((a, id) => a + S.regions[id].pop, 0);
    const share = regs.reduce((a, id) => a + (by === "fam" ? Object.entries(S.regions[id].eth).filter(([e]) => DATA.ETH[e].fam === key).reduce((s, [, v]) => s + v, 0) : S.regions[id].eth[key] || 0) * S.regions[id].pop, 0) / Math.max(1, pop);
    const big = regs.slice().sort((a, b) => S.regions[b].pop - S.regions[a].pop)[0];
    const pv = provOf(regs[0]);
    const already = !!pv && pv.regs.length === regs.length && regs.every((id) => pv.regs.includes(id));
    out.push({ key, name: cultureName(key, by), regs, pop, share, core: regs.includes(P.capital), big, already });
  }
  return out.sort((a, b) => (b.core ? 1 : 0) - (a.core ? 1 : 0) || b.pop - a.pop);
}
/* make every culture group its own province; core people get coreType, the others otherType */
function organiseByCulture(by, coreType, otherType) {
  const P = S.player, groups = cultureGroups(by).filter((g) => !g.already);
  let made = 0, failed = 0, skipped = 0;
  for (const g of groups) {
    const type = g.core ? coreType : otherType;
    const spec = { op: "create", regs: g.regs.slice(), type, name: defaultProvName(g.big) };
    if (provSpecError(spec)) { skipped++; continue; }
    if (provNeedsRoll(spec) && P.influence < provOdds(spec.regs, type).influence) { skipped++; continue; }
    const r = applyProvince(spec, rng());
    if (r.outcome === "fail") failed++; else made++;
  }
  return { made, failed, skipped, total: groups.length };
}
function releaseCultureCost(g) { return 8 + 2 * g.regs.length; }
/* hand a whole people their own state, which stays our tributary */
function releaseCulture(by, key, regs) {
  const P = S.player;
  if (regs.includes(P.capital)) return { ok: false, why: "ปล่อยกลุ่มที่มีเมืองหลวงไม่ได้" };
  if (regs.length >= playerRegions().length) return { ok: false, why: "ต้องเหลือพื้นที่ของเราอย่างน้อยหนึ่งแห่ง" };
  const c = 8 + 2 * regs.length; if (P.influence < c) return { ok: false, why: "อิทธิพลไม่พอ" };
  P.influence -= c;
  const nm = by === "fam" ? `รัฐ${defaultProvName(regs[0])}` : `รัฐของ${cultureName(key, by).split(/[ (]/)[0]}`;
  const nid = "cul_" + (P.provSeq++);
  spawnPolity({ id: nid, name: nm, type: regs.length > 1 ? "kingdom" : "chiefdom", regions: [], aggr: 0.15, milMult: 1.1, respectPlayerVassals: true });
  regs.forEach((rid) => { if (S.regions[rid].owner === "P") transferRegion(rid, nid, 65); });
  const np = S.polities[nid]; np.tributeTo = "P"; np.rel = 55; np.home = regs[0]; np.alive = true;
  P.legit = clamp(P.legit + 2, 0, 100);
  ensureProvinces();
  log(`${S.nation} ยอมให้${cultureName(key, by)}ตั้ง${nm} เป็นรัฐบริวารปกครองตนเอง`, "gov");
  addDivergenceOnce("release_" + key, `${S.nation} ให้${cultureName(key, by)}ปกครองตนเองเป็น${nm}`);
  return { ok: true, msg: `ตั้ง${nm}แล้ว` };
}
