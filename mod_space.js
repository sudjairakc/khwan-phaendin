"use strict";
/* ============================================================
 * mod_space: โครงการอวกาศยุคปลาย (สถานีวงโคจร → ดวงจันทร์ → ดาวอังคาร → แถบดาวเคราะห์น้อย → ดาวเคราะห์รอบนอก
 * → ยานสำรวจข้ามดวงดาว → ยานอาณานิคม → ดาวฤกษ์ดวงที่สอง → เครือข่ายดาราจักร)
 * State: S.player.space (lazy). Effects reach computeMods() through one P.lasting entry ("โครงการอวกาศ").
 * Works before 2100 and in sandbox after it. Deterministic (rng only).
 * ============================================================ */
const SPC_LAST = "โครงการอวกาศ";
const SPC_STAGES = [
  { id: "station", name: "สถานีอวกาศถาวร", techs: ["orbit", "crewed"], port: 3, after: [], fr: 0, years: 8, mult: 3, floor: 1500,
    mods: { know: 0.08, legitT: 2 }, desc: "ห้องทดลองไร้น้ำหนักในวงโคจร ฝึกคนอยู่ในอวกาศนานเป็นปี" },
  { id: "moon", name: "ฐานถาวรบนดวงจันทร์", techs: ["reusable", "fusion"], port: 4, after: ["station"], fr: 0, years: 15, mult: 5, floor: 4000,
    col: { name: "ดวงจันทร์", seed: 150, cap: 20000, rate: 0.08 }, mods: { know: 0.1, output: 0.05 }, desc: "ขุดน้ำแข็งที่ขั้วดวงจันทร์ เตาฟิวชันให้พลังงานตลอดคืนยาวสองสัปดาห์" },
  { id: "mars", name: "อาณานิคมดาวอังคาร", techs: ["mars"], port: 5, after: ["moon"], fr: 4, years: 25, mult: 10, floor: 8000,
    col: { name: "ดาวอังคาร", seed: 1000, cap: 2000000, rate: 0.06 }, mods: { know: 0.2, legitT: 3, cohesionT: 2 }, desc: "เมืองใต้โดมและอุโมงค์ลาวา ปลูกพืชด้วยดินที่ล้างเกลือเปอร์คลอเรตออก" },
  { id: "probe", name: "ยานสำรวจข้ามดวงดาว", techs: ["agi", "fusion"], port: 0, after: ["mars"], fr: 6, years: 12, mult: 8, floor: 10000, travel: 45,
    mods: { know: 0.25 }, desc: "ยานจิ๋วขับด้วยใบเรือแสงเลเซอร์ เดินทางราวหนึ่งในสิบของความเร็วแสงไปอัลฟาเซนทอรี" },
  { id: "belt", name: "เหมืองแถบดาวเคราะห์น้อย", techs: ["nanotech", "agi"], port: 0, after: ["mars"], fr: 5, years: 15, mult: 6, floor: 8000,
    col: { name: "แถบดาวเคราะห์น้อย", seed: 500, cap: 150000, rate: 0.07 }, mods: { output: 0.25, treasury: 0.1 }, desc: "หุ่นยนต์ขุดโลหะหายากจากดาวเคราะห์น้อย ส่งวัตถุดิบลงมาโดยไม่ต้องขุดแผ่นดินโลก" },
  { id: "outer", name: "สถานีดวงจันทร์ดาวพฤหัสและดาวเสาร์", techs: ["fusion", "agi"], port: 0, after: ["belt"], fr: 7, years: 25, mult: 10, floor: 12000,
    col: { name: "ยูโรปาและไททัน", seed: 800, cap: 500000, rate: 0.05 }, mods: { know: 0.15, output: 0.1 }, desc: "เมืองใต้น้ำแข็งยูโรปาและบนไททัน ไกลจากดวงอาทิตย์จนต้องใช้ฟิวชันล้วน" },
  { id: "ark", name: "ยานอาณานิคมข้ามดวงดาว", techs: ["longevity", "fusion"], port: 0, after: ["outer", "probe"], arrived: "probe", fr: 10, solar: 10, years: 25, mult: 20, floor: 25000, travel: 40,
    col: { name: "ดาวขวัญใหม่ (อัลฟาเซนทอรี)", seed: 20000, cap: 5000000, rate: 0.03 }, mods: { know: 0.2, legitT: 4 }, desc: "ยานขนาดเมืองพาคนสองหมื่นคนข้ามเวลาสี่สิบปีไปตั้งถิ่นฐานบนดาวเคราะห์ที่ยานสำรวจพบ" },
];
const SPC_TIERS = ["อารยธรรมบนพื้นโลก", "อารยธรรมวงโคจร", "อารยธรรมสองโลก", "อารยธรรมหลายดาวเคราะห์", "อารยธรรมทั่วระบบสุริยะ",
  "อารยธรรมระหว่างดวงดาว", "อารยธรรมสองดาวฤกษ์", "เครือข่ายดาวฤกษ์", "เครือข่ายแขนดาราจักร", "อารยธรรมดาราจักร"];

function spc() { const P = S.player; if (!P.space) P.space = { done: {}, cur: null, col: {}, fl: [], arr: {}, d2: 0, d2cd: 0, sys: 0, acc: 0, tier: 0, bonus: 0 }; return P.space; }
function spcStage(id) { return SPC_STAGES.find((s) => s.id === id); }
function spcInc() { return typeof avgIncome === "function" && S.player.eco ? avgIncome() : 10; }
function spcFr() { const F = S.player.frontier; return F ? F.lv : 0; }
function spcPortLv() { let lv = 0; for (const id in S.regions) { const r = S.regions[id]; if (r.owner === "P" && r.bld && r.bld.space > lv) lv = r.bld.space; } return lv; }
function spcCost(st) { return Math.round(Math.max(st.floor, spcInc() * st.mult)); }
function spcColCap(st) { return Math.round(st.col.cap * (1 + spcFr() * 0.05)); }
function spcInfo(id) {
  const st = spcStage(id), X = S.player.space || { done: {}, arr: {} }, P = S.player;
  if (!st) return { ok: false, why: "ไม่มีขั้นนี้" };
  const cost = spcCost(st);
  if (X.done[id]) return { ok: false, cost, why: "สำเร็จแล้ว" };
  const miss = st.techs.filter((t) => !hasTech(t));
  const after = st.after.filter((a) => !X.done[a]);
  const why = X.cur ? `กำลังสร้าง${spcStage(X.cur.id).name}` : miss.length ? `ต้องมี${miss.map((t) => DATA.TECHS[t].name).join(" ")}`
    : after.length ? `ต้องมี${after.map((a) => spcStage(a).name).join(" ")}ก่อน` : st.arrived && !X.arr[st.arrived] ? "รอยานสำรวจไปถึงดาวฤกษ์เป้าหมายก่อน"
    : st.port && spcPortLv() < st.port ? `ต้องมี${DATA.BUILD.space.lv[st.port - 1][0]}` : spcFr() < st.fr ? `ต้องก้าวพ้นพรมแดนความรู้ขั้นที่ ${st.fr}`
    : st.solar && (P.solar || 0) < st.solar ? `ต้องดึงพลังงานดวงอาทิตย์ได้ ${st.solar}%` : P.treasury < cost ? `ทรัพย์ไม่พอ (${cost})` : "";
  return { ok: !why, why, cost };
}
function spcStart(id) {
  const k = spcInfo(id), st = spcStage(id), P = S.player; if (!k.ok) return { ok: false, why: k.why };
  const X = spc(); P.treasury -= k.cost;
  X.cur = { id, start: S.year, end: S.year + st.years, cost: k.cost };
  log(`${S.nation} เริ่มสร้าง${st.name} คาดว่าเสร็จราว ${fmtYear(X.cur.end)}`, "tech");
  return { ok: true, msg: `เริ่มสร้าง${st.name}` };
}
function spcFinish(X) {
  const st = spcStage(X.cur.id); X.cur = null; X.done[st.id] = S.year;
  if (st.travel) {
    X.fl.push({ k: st.id, l: S.year, a: S.year + st.travel, seed: st.col ? st.col.seed : 0 });
    log(`${st.name}ของ${S.nation}ออกเดินทาง ถึงที่หมายราว ${fmtYear(S.year + st.travel)}`, "tech");
    addDivergenceOnce("spc_" + st.id, st.id === "probe" ? `${S.nation} ปล่อยยานสำรวจมุ่งสู่ดาวฤกษ์ดวงอื่น` : `ยานอาณานิคมของ${S.nation}ออกเดินทางสู่ดาวฤกษ์ดวงอื่น`);
    return;
  }
  if (st.col) X.col[st.id] = { pop: st.col.seed };
  log(`${S.nation} สร้าง${st.name}สำเร็จ`, "tech");
  const div = { station: `${S.nation} มีสถานีอวกาศถาวรของตนเอง`, moon: `${S.nation} ตั้งฐานถาวรบนดวงจันทร์ มีคนเกิดและเติบโตนอกโลก`,
    mars: `${S.nation} ตั้งอาณานิคมถาวรบนดาวอังคาร`, belt: `${S.nation} ขุดแร่จากดาวเคราะห์น้อยมาใช้บนโลก`, outer: `${S.nation} ตั้งสถานีถาวรที่ดวงจันทร์ของดาวพฤหัสและดาวเสาร์` }[st.id];
  if (div) addDivergenceOnce("spc_" + st.id, div);
}
/* yearly effects: each stage's mods, scaled by how full its colony is */
function spcMods() {
  const X = S.player.space, m = {}; if (!X) return m;
  const add = (src, k) => { for (const key in src) m[key] = (m[key] || 0) + src[key] * k; };
  SPC_STAGES.forEach((st) => {
    if (!X.done[st.id]) return;
    if (st.travel && !st.col && !X.arr[st.id]) return; // the probe pays off when it arrives
    if (st.col) { const c = X.col[st.id]; if (!c) return; add(st.mods, 0.4 + 0.6 * Math.min(1, c.pop / spcColCap(st))); }
    else add(st.mods, 1);
  });
  if (X.d2) { m.output = (m.output || 0) + X.d2 * 0.004; m.know = (m.know || 0) + X.d2 * 0.003; }
  if (X.sys) { const l = Math.log2(1 + X.sys); m.output = (m.output || 0) + l * 0.05; m.know = (m.know || 0) + l * 0.05; }
  if (X.bonus) m.know = (m.know || 0) + X.bonus;
  for (const k in m) m[k] = Math.round(m[k] * 1000) / 1000;
  return m;
}
function spcApplyMods() {
  const P = S.player, m = spcMods(), has = Object.keys(m).length > 0;
  let l = P.lasting.find((x) => x.name === SPC_LAST);
  if (!has) { if (l) P.lasting = P.lasting.filter((x) => x !== l); return; }
  if (!l) { l = { name: SPC_LAST, mods: {}, desc: "สถานี อาณานิคม และพลังงานจากอวกาศ", until: null }; P.lasting.push(l); }
  l.mods = m;
}
function spcColPop() { const X = S.player.space; if (!X) return 0; let n = 0; for (const k in X.col) n += X.col[k].pop; return n; }
function spcTier() {
  const X = S.player.space; if (!X) return 0;
  const tot = X.sys;
  return tot >= 1000 ? 9 : tot >= 100 ? 8 : tot >= 10 ? 7 : X.d2 >= 100 ? 6 : X.col.ark ? 5 : X.done.outer ? 4 : X.done.mars ? 3 : X.done.moon ? 2 : X.done.station ? 1 : 0;
}
/* Kardashev: K = (log10(watts) − 6) / 10 */
function spcWatts() {
  const P = S.player, X = P.space || { d2: 0, sys: 0 };
  let pop = 0; for (const id in S.regions) if (S.regions[id].owner === "P") pop += S.regions[id].pop;
  return Math.max(1e7, pop * 3000 * (1 + civProgress() / 50) + spcColPop() * 20000 + (P.solar || 0) / 100 * 3.8e26 + (X.d2 || 0) / 100 * 1.5e26 + (X.sys || 0) * 6e25);
}
function spcKardashev() { return (Math.log10(spcWatts()) - 6) / 10; }
/* second star: harness the colony star 10% at a time, every 5 years */
function spcD2Info() {
  const P = S.player, X = P.space || { col: {}, d2: 0, d2cd: 0 }, pct = X.d2 || 0;
  const cost = Math.round(Math.max(spcInc(), 40) * (10 + pct * 0.3));
  const why = pct >= 100 ? "ครบ 100% แล้ว" : !X.col.ark ? "ต้องมีอาณานิคมที่ดาวฤกษ์ดวงอื่นก่อน" : (P.solar || 0) < 100 ? "ต้องดึงพลังงานดวงอาทิตย์ได้ 100% ก่อน"
    : X.d2cd > S.year ? `ขั้นถัดไปได้ ${fmtYear(X.d2cd)}` : P.treasury < cost ? `ทรัพย์ไม่พอ (${cost})` : "";
  return { pct, cost, ok: !why, why };
}
function spcD2Stage() {
  const k = spcD2Info(), P = S.player; if (!k.ok) return { ok: false, why: k.why };
  const X = spc(); P.treasury -= k.cost; X.d2 = Math.min(100, X.d2 + 10); X.d2cd = S.year + 5;
  log(`${S.nation} ปล่อยแผงดักพลังงานรอบดาวฤกษ์ดวงที่สองเพิ่ม ดึงพลังงานได้ ${X.d2}%`, "tech");
  if (X.d2 === 10) addDivergenceOnce("spc_d2", `${S.nation} เริ่มดึงพลังงานจากดาวฤกษ์ดวงที่สอง`);
  if (X.d2 >= 100) addDivergenceOnce("spc_d2full", `${S.nation} ห่อหุ้มดาวฤกษ์ได้สองดวง`);
  return { ok: true, msg: `พลังงานดาวฤกษ์ดวงที่สอง ${X.d2}%` };
}
/* galactic network: seed ships that found new systems, which in turn seed others */
function spcSeedInfo() {
  const P = S.player, X = P.space || { d2: 0, fl: [] };
  const cost = Math.round(Math.max(25000, spcInc() * 15)), flying = (X.fl || []).filter((f) => f.k === "seed").length;
  const why = (X.d2 || 0) < 50 ? "ต้องดึงพลังงานดาวฤกษ์ดวงที่สองได้ 50% ก่อน" : spcFr() < 14 ? "ต้องก้าวพ้นพรมแดนความรู้ขั้นที่ 14"
    : flying >= 3 ? "มียานเมล็ดพันธุ์กำลังเดินทาง 3 ลำแล้ว" : S.cooldown.spc_seed > S.year ? `ส่งลำถัดไปได้ ${fmtYear(S.cooldown.spc_seed)}` : P.treasury < cost ? `ทรัพย์ไม่พอ (${cost})` : "";
  return { cost, ok: !why, why, flying };
}
function spcSeed() {
  const k = spcSeedInfo(), P = S.player; if (!k.ok) return { ok: false, why: k.why };
  const X = spc(); P.treasury -= k.cost; S.cooldown.spc_seed = S.year + 10;
  const yrs = 50 + Math.floor(rng() * 41);
  X.fl.push({ k: "seed", l: S.year, a: S.year + yrs, seed: 0 });
  log(`${S.nation} ส่งยานเมล็ดพันธุ์ไปยังดาวฤกษ์ที่ห่างออกไป ถึงราว ${fmtYear(S.year + yrs)}`, "tech");
  return { ok: true, msg: "ส่งยานเมล็ดพันธุ์แล้ว" };
}

function spcTick(dt) {
  const P = S.player, X = P.space; if (!X || !playerRegions().length) return; // no programme runs while the realm itself is lost
  if (X.cur && S.year >= X.cur.end) spcFinish(X);
  // arrivals
  for (const f of X.fl.slice()) {
    if (S.year < f.a) continue;
    X.fl = X.fl.filter((x) => x !== f);
    if (f.k === "probe") { X.arr.probe = S.year; queueEvent("spc_probe_arrive", {}); addDivergenceOnce("spc_probe_arr", `ยานสำรวจของ${S.nation}ถึงระบบดาวอัลฟาเซนทอรี ส่งภาพดาวเคราะห์ที่อยู่อาศัยได้กลับมา`); }
    else if (f.k === "ark") { X.arr.ark = S.year; X.col.ark = { pop: Math.max(1000, Math.round(f.seed || 20000)) }; queueEvent("spc_ark_arrive", { pop: X.col.ark.pop }); addDivergenceOnce("spc_ark_arr", `${S.nation} ตั้งอาณานิคมแห่งแรกนอกระบบสุริยะ`); }
    else if (f.k === "seed") { X.sys++; log(`ยานเมล็ดพันธุ์ของ${S.nation}ถึงดาวฤกษ์ใหม่ เครือข่ายมี ${X.sys} ระบบดาว`, "tech"); }
  }
  // colonies grow toward their cap; settlers keep arriving while there is room
  for (const id in X.col) {
    const st = spcStage(id), c = X.col[id], cap = spcColCap(st);
    c.pop = Math.max(50, c.pop + (c.pop * st.col.rate * (1 - c.pop / cap) + (c.pop < cap ? cap * 0.001 : 0)) * dt);
  }
  // the network seeds itself: each system ~0.8% a year
  if (X.sys > 0) { X.acc += X.sys * 0.008 * dt; while (X.acc >= 1) { X.acc -= 1; X.sys++; } }
  // risks
  if (X.cur && !S.cooldown.spc_acc && chance(0.012, dt)) { S.cooldown.spc_acc = S.year + 12; queueEvent("spc_accident", { id: X.cur.id }); }
  const cols = Object.keys(X.col);
  if (cols.length && !S.cooldown.spc_col && chance(0.008 * Math.sqrt(cols.length), dt)) { S.cooldown.spc_col = S.year + 15; queueEvent("spc_colony", { id: cols[Math.floor(rng() * cols.length)] }); }
  const fl = X.fl.filter((f) => f.k === "probe" || f.k === "ark");
  if (fl.length && !S.cooldown.spc_fl && chance(0.006, dt)) { S.cooldown.spc_fl = S.year + 20; const f = fl[0]; queueEvent("spc_flight", { k: f.k, l: f.l }); }
  // civilisation tier
  const t = spcTier();
  if (t > X.tier) { X.tier = t; log(`${S.nation} ก้าวเป็น${SPC_TIERS[t]}`, "tech"); if (t >= 5) addDivergenceOnce("spc_tier" + t, `${S.nation} ก้าวเป็น${SPC_TIERS[t]}`); }
  spcApplyMods();
}

/* ---------- events ---------- */
EV.spc_accident = {
  title: () => "อุบัติเหตุในโครงการอวกาศ",
  body: (p) => { const st = spcStage(p.id); return `จรวดขนส่งชิ้นส่วน${st ? st.name : "โครงการอวกาศ"}ระเบิดหลังปล่อยไม่กี่นาที ชิ้นส่วนสำคัญเสียหาย สภาถามว่าจะทำอย่างไรต่อ`; },
  choices: (p) => {
    const X = S.player.space, cur = X && X.cur && X.cur.id === p.id ? X.cur : null, c = cur ? Math.round(cur.cost * 0.15) : 0;
    const gone = "โครงการนั้นไม่ได้กำลังสร้างอยู่แล้ว";
    return [
      { label: "หยุดสอบสวนให้ถี่ถ้วน", hint: "งานช้าลง 3 ปี ชอบธรรม −2", act: () => { const X2 = S.player.space; if (!X2 || !X2.cur || X2.cur.id !== p.id) return gone; X2.cur.end += 3; S.player.legit = clamp(S.player.legit - 2, 0, 100); return "งานช้าลง 3 ปี"; } },
      { label: "ทุ่มงบสร้างชิ้นส่วนใหม่ทันที", hint: `ทรัพย์ −${c} งานไม่ช้า`, disabled: !cur || S.player.treasury < c, act: () => { const X2 = S.player.space; if (!X2 || !X2.cur || X2.cur.id !== p.id) return gone; const cc = Math.round(X2.cur.cost * 0.15); if (S.player.treasury < cc) { X2.cur.end += 3; return "ทรัพย์ไม่พอ งานช้าลง 3 ปี"; } S.player.treasury -= cc; return `ทรัพย์ −${cc}`; } },
      { label: "เดินหน้าต่อโดยไม่หยุด", hint: "ไม่เสียอะไรตอนนี้ แต่เสี่ยงซ้ำ 35%: งานช้าลง 6 ปี ชอบธรรม −5", act: () => { const X2 = S.player.space; if (!X2 || !X2.cur || X2.cur.id !== p.id) return gone; if (rng() < 0.35) { X2.cur.end += 6; S.player.legit = clamp(S.player.legit - 5, 0, 100); log("จรวดระเบิดซ้ำ โครงการอวกาศถูกวิจารณ์หนัก", "bad"); return "ระเบิดซ้ำ งานช้าลง 6 ปี ชอบธรรม −5"; } return "เที่ยวบินถัดไปผ่านไปด้วยดี"; } },
    ];
  },
};
const SPC_COL_TROUBLE = { moon: "พายุสุริยะทำให้ระบบไฟฟ้าของฐานดวงจันทร์ล่ม โดมบางส่วนรั่ว", mars: "พายุฝุ่นทั่วดาวอังคารบังแสงหลายเดือน ไร่ใต้โดมขาดพลังงาน",
  belt: "ดาวเคราะห์น้อยที่กำลังขุดแตกออก เศษหินพุ่งชนสถานีเหมือง", outer: "รังสีจากสนามแม่เหล็กดาวพฤหัสทะลุเกราะกำบัง ผู้คนป่วยจำนวนมาก",
  ark: "โรคที่ไม่เคยพบบนโลกระบาดในอาณานิคมดาวขวัญใหม่" };
EV.spc_colony = {
  title: () => "วิกฤตในอาณานิคมอวกาศ",
  body: (p) => SPC_COL_TROUBLE[p.id] || "อาณานิคมอวกาศเกิดเหตุร้าย",
  choices: (p) => {
    const c = Math.round(Math.max(500, spcInc() * 3));
    const gone = "อาณานิคมนั้นไม่อยู่แล้ว";
    return [
      { label: "อพยพส่วนที่เสียหาย", hint: "ประชากรอาณานิคม −25%", act: () => { const X = S.player.space, cl = X && X.col[p.id]; if (!cl) return gone; cl.pop = Math.max(50, cl.pop * 0.75); return "ประชากรอาณานิคม −25%"; } },
      { label: "ส่งยานกู้ภัยและเสบียง", hint: `ทรัพย์ −${c} ประชากรอาณานิคม −5% ชอบธรรม +1`, disabled: S.player.treasury < c, act: () => { const X = S.player.space, cl = X && X.col[p.id]; if (!cl) return gone; if (S.player.treasury < c) { cl.pop = Math.max(50, cl.pop * 0.75); return "ทรัพย์ไม่พอ ต้องอพยพ ประชากรอาณานิคม −25%"; } S.player.treasury -= c; cl.pop = Math.max(50, cl.pop * 0.95); S.player.legit = clamp(S.player.legit + 1, 0, 100); return `ทรัพย์ −${c} ช่วยไว้ได้เกือบทั้งหมด`; } },
    ];
  },
};
EV.spc_flight = {
  title: (p) => p.k === "probe" ? "ขาดการติดต่อกับยานสำรวจ" : "วิกฤตบนยานอาณานิคม",
  body: (p) => p.k === "probe" ? "สัญญาณจากยานสำรวจข้ามดวงดาวเงียบไปกลางทาง อาจโดนฝุ่นระหว่างดาวหรือระบบขัดข้อง" : "คนรุ่นที่เกิดบนยานไม่ยอมรับกฎที่คนรุ่นก่อนตั้งไว้ เกิดการชิงอำนาจในยาน",
  choices: (p) => {
    const c = Math.round(Math.max(2000, spcInc() * 5));
    const find = () => { const X = S.player.space; return X ? X.fl.find((f) => f.k === p.k && f.l === p.l) : null; };
    const lose = (f) => { const X = S.player.space; X.fl = X.fl.filter((x) => x !== f); delete X.done[f.k]; log(p.k === "probe" ? "ยานสำรวจข้ามดวงดาวสูญหาย ต้องสร้างลำใหม่" : "ยานอาณานิคมสูญหายในห้วงอวกาศ", "bad"); };
    if (p.k === "probe") return [
      { label: "รอสัญญาณ", hint: "60% ยานกลับมาติดต่อได้ ถ้าไม่ ต้องสร้างใหม่", act: () => { const f = find(); if (!f) return "ยานไม่ได้อยู่ระหว่างเดินทางแล้ว"; if (rng() < 0.6) return "ยานส่งสัญญาณกลับมาแล้ว"; lose(f); return "ยานสูญหาย ต้องสร้างใหม่"; } },
      { label: "ส่งคำสั่งกู้ระบบด้วยเลเซอร์กำลังสูง", hint: `ทรัพย์ −${c} 90% กู้ได้`, disabled: S.player.treasury < c, act: () => { const f = find(); if (!f) return "ยานไม่ได้อยู่ระหว่างเดินทางแล้ว"; S.player.treasury = Math.max(0, S.player.treasury - c); if (rng() < 0.9) return "กู้ระบบยานได้"; lose(f); return "กู้ไม่ได้ ยานสูญหาย"; } },
    ];
    return [
      { label: "ให้สภายานเลือกผู้นำใหม่", hint: "ผู้ตั้งถิ่นฐานลดลง 10% แต่ยานปลอดภัย", act: () => { const f = find(); if (!f) return "ยานไม่ได้อยู่ระหว่างเดินทางแล้ว"; f.seed = Math.round(f.seed * 0.9); return "ยานสงบลง ผู้ตั้งถิ่นฐาน −10%"; } },
      { label: "ส่งผู้ไกล่เกลี่ย AI จากโลก", hint: `ทรัพย์ −${c} 85% สงบโดยไม่เสียใคร ไม่งั้นเสียผู้ตั้งถิ่นฐาน 25%`, disabled: S.player.treasury < c, act: () => { const f = find(); if (!f) return "ยานไม่ได้อยู่ระหว่างเดินทางแล้ว"; S.player.treasury = Math.max(0, S.player.treasury - c); if (rng() < 0.85) return "ยานสงบลง"; f.seed = Math.round(f.seed * 0.75); return "ไกล่เกลี่ยไม่สำเร็จ ผู้ตั้งถิ่นฐาน −25%"; } },
    ];
  },
};
EV.spc_probe_arrive = {
  title: () => "ยานสำรวจถึงอัลฟาเซนทอรี",
  body: () => `ยานสำรวจของ${S.nation}ผ่านระบบดาวอัลฟาเซนทอรี ส่งภาพดาวเคราะห์ที่มีน้ำและบรรยากาศกลับมา สัญญาณใช้เวลาสี่ปีกว่าจะถึงโลก`,
  choices: () => [
    { label: "เปิดข้อมูลให้ทั้งโลก", hint: "ชอบธรรม +5 ความรู้ถาวร +5%", act: () => { const X = spc(); X.bonus = (X.bonus || 0) + 0.05; S.player.legit = clamp(S.player.legit + 5, 0, 100); return "ชอบธรรม +5 ความรู้ +5%"; } },
    { label: "เก็บข้อมูลเป็นของรัฐ", hint: "ความรู้ถาวร +10%", act: () => { const X = spc(); X.bonus = (X.bonus || 0) + 0.1; return "ความรู้ +10%"; } },
  ],
};
EV.spc_ark_arrive = {
  title: () => "อาณานิคมแรกนอกระบบสุริยะ",
  body: (p) => `ยานอาณานิคมของ${S.nation}ลงจอดบนดาวขวัญใหม่ ผู้ตั้งถิ่นฐาน ${fmtPop(p.pop || 0)} คนก้าวลงบนแผ่นดินใต้ดวงอาทิตย์สองดวง`,
  choices: () => [
    { label: "ฉลองทั่วแผ่นดิน", hint: "ชอบธรรม +6 กลมเกลียว +4", act: () => { S.player.legit = clamp(S.player.legit + 6, 0, 100); S.player.cohesion = clamp(S.player.cohesion + 4, 0, 100); return "ชอบธรรม +6 กลมเกลียว +4"; } },
  ],
};
/* the gameover / other modules never see our colonies as land, so no region is ever lost here */

/* ---------- UI ---------- */
function spcBar(v) { return el("div", { class: "bar gold" }, el("span", { style: `width:${clamp(v, 0, 100)}%` })); }
function spcBtn(label, k, fn) {
  return el("button", { class: "btn sm", style: "margin-top:4px", disabled: !k.ok || null, title: k.why || "", onclick: () => { const r = fn(); queueToast(r.msg || r.why); flushToasts(); renderAll(); } }, k.ok ? label : k.why);
}
function spcCard() {
  const P = S.player, X = P.space || { done: {}, col: {}, fl: [], arr: {}, d2: 0, sys: 0, cur: null };
  if (!hasTech("orbit") && !P.space) return null;
  const t = spcTier(), K = spcKardashev(), colPop = spcColPop();
  const kids = [el("div", { class: "row between" }, el("b", { text: SPC_LAST }), tag(SPC_TIERS[t], "gold")),
    el("div", { class: "small muted", text: `มาตราคาร์ดาเชฟ ${K.toFixed(2)} · ประชากรนอกโลก ${fmtPop(colPop)} คน` })];
  if (X.cur) {
    const st = spcStage(X.cur.id), prog = (S.year - X.cur.start) / Math.max(1, X.cur.end - X.cur.start) * 100;
    kids.push(el("div", { class: "small", style: "margin-top:6px", text: `กำลังสร้าง${st.name} · เสร็จราว ${fmtYear(X.cur.end)}` }), spcBar(prog));
  }
  const next = SPC_STAGES.filter((st) => !X.done[st.id] && (!X.cur || X.cur.id !== st.id) && st.after.every((a) => X.done[a]) && !X.fl.some((f) => f.k === st.id));
  next.forEach((st) => {
    const k = spcInfo(st.id);
    kids.push(el("div", { style: "margin-top:8px" }, el("div", { class: "row between" }, el("b", { class: "small", text: st.name }), el("span", { class: "small muted", text: `${st.years} ปี${st.travel ? ` + เดินทาง ${st.travel} ปี` : ""}` })),
      el("div", { class: "small muted", text: st.desc }), spcBtn(`เริ่มสร้าง · ทรัพย์ ${k.cost}`, k, () => spcStart(st.id))));
  });
  Object.keys(X.col).forEach((id) => { const st = spcStage(id); kids.push(el("div", { class: "small", style: "margin-top:4px", text: `${st.col.name}: ${fmtPop(X.col[id].pop)} คน (รองรับได้ ${fmtPop(spcColCap(st))})` })); });
  X.fl.forEach((f) => kids.push(el("div", { class: "small", style: "margin-top:4px", text: `${f.k === "probe" ? "ยานสำรวจ" : f.k === "ark" ? "ยานอาณานิคม" : "ยานเมล็ดพันธุ์"} ถึงที่หมายราว ${fmtYear(f.a)}` })));
  if (X.col.ark || X.d2) {
    const k = spcD2Info();
    kids.push(el("div", { style: "margin-top:8px" }, el("div", { class: "row between" }, el("b", { class: "small", text: `ดาวฤกษ์ดวงที่สอง ${k.pct}%` }), el("span", { class: "small muted", text: `ผลผลิต +${Math.round(k.pct * 0.4)}% ความรู้ +${Math.round(k.pct * 0.3)}%` })), spcBar(k.pct),
      spcBtn(`เพิ่มอีก 10% · ทรัพย์ ${k.cost}`, k, spcD2Stage)));
  }
  if (X.d2 >= 50 || X.sys) {
    const k = spcSeedInfo();
    kids.push(el("div", { style: "margin-top:8px" }, el("b", { class: "small", text: `เครือข่ายดาราจักร ${X.sys} ระบบดาว` }),
      el("div", { class: "small muted", text: "ยานเมล็ดพันธุ์พาเครื่องจักรสร้างตัวเองและตัวอ่อนแช่แข็งไปตั้งระบบใหม่ ระบบใหม่ส่งยานต่อไปเองราว 0.8% ต่อปี" }),
      spcBtn(`ส่งยานเมล็ดพันธุ์ · ทรัพย์ ${k.cost}`, k, spcSeed)));
  }
  if (!X.cur && !next.length && !X.col.ark && !X.fl.length && X.done.station) kids.push(el("div", { class: "small muted", style: "margin-top:6px", text: "ขั้นต่อไปยังไม่เปิด" }));
  return el("div", { class: "card", style: "border-color:var(--gold-dim)" }, ...kids);
}
function spcOverview() {
  const X = S.player.space; if (!X || !spcTier()) return null;
  return el("div", { class: "card" }, el("div", { class: "row between" }, el("b", { text: SPC_TIERS[spcTier()] }), tag(`คาร์ดาเชฟ ${spcKardashev().toFixed(2)}`, "gold")),
    el("div", { class: "small muted", text: `ประชากรนอกโลก ${fmtPop(spcColPop())} คน${X.cur ? ` · กำลังสร้าง${spcStage(X.cur.id).name}` : ""}` }));
}

MODS.push({
  id: "space",
  tick(dt) { spcTick(dt); },
  pane(tab) { if (tab === "tech") { const c = spcCard(); return c ? [c] : []; } if (tab === "overview") { const c = spcOverview(); return c ? [c] : []; } return []; },
  load() { if (S.player.space && !S.player.lasting.some((x) => x.name === SPC_LAST)) spcApplyMods(); }, // the saved entry is already right; recomputing here would drift from a game that was never reloaded
  fuzz(r) {
    // the harness calls this rarely, so each call pushes the programme a few steps (granting missing gates)
    const P = S.player; if (S.year < 1600) return;
    const X = spc(); P.treasury += 2e5;
    for (let i = 0; i < 3; i++) {
      const st = SPC_STAGES.find((s) => !X.done[s.id] && s.after.every((a) => X.done[a]) && !X.fl.some((f) => f.k === s.id));
      if (st && !X.cur && r() < 0.8) {
        st.techs.forEach((t) => { if (!hasTech(t)) grantTech(t); });
        const cap = S.regions[P.capital]; if (cap && cap.owner === "P" && st.port) { cap.bld = cap.bld || {}; cap.bld.space = Math.max(cap.bld.space || 0, st.port); }
        if (!P.frontier) P.frontier = { lv: 0, prog: 0 }; P.frontier.lv = Math.max(P.frontier.lv, st.fr);
        if (st.solar) P.solar = Math.max(P.solar || 0, st.solar);
        if (st.arrived && !X.arr[st.arrived] && !X.fl.some((f) => f.k === st.arrived)) X.arr[st.arrived] = S.year;
        spcStart(st.id);
      }
      if (r() < 0.6) { if (X.cur) X.cur.end = Math.min(X.cur.end, S.year); X.fl.forEach((f) => { f.a = Math.min(f.a, S.year); }); spcTick(1); }
    }
    if (X.col.ark && r() < 0.7) { P.solar = 100; X.d2cd = 0; spcD2Stage(); }
    if (X.d2 >= 50 && r() < 0.7) { if (!P.frontier) P.frontier = { lv: 0, prog: 0 }; P.frontier.lv = Math.max(P.frontier.lv, 14); delete S.cooldown.spc_seed; spcSeed(); }
  },
});

GUIDE_MOD.push({ id: "space_programme", title: "โครงการอวกาศยุคปลาย", body: [
  "เมื่อมีวิทยาการดาวเทียมดวงแรก การ์ด 'โครงการอวกาศ' จะขึ้นในแท็บวิทยาการ สร้างได้ทีละขั้น จ่ายทรัพย์ครั้งเดียวตอนเริ่ม: ค่าสร้าง = max(ขั้นต่ำ, รายได้เฉลี่ยต่อปี × ตัวคูณ)",
  "สถานีอวกาศถาวร: ดาวเทียมดวงแรก + ส่งคนไปดวงจันทร์ + ศูนย์อวกาศ (ฐานอวกาศระดับ 3) · 8 ปี · ×3 (ขั้นต่ำ 1,500) · ความรู้ +8% ชอบธรรม +2",
  "ฐานถาวรบนดวงจันทร์: จรวดใช้ซ้ำ + ฟิวชัน + ท่าอวกาศ (ระดับ 4) · 15 ปี · ×5 (4,000) · ความรู้ +10% ผลผลิต +5% · ประชากรเต็มที่ 20,000",
  "อาณานิคมดาวอังคาร: วิทยาการอาณานิคมดาวอังคาร + ศูนย์บัญชาการ (ระดับ 5) + พรมแดนความรู้ขั้น 4 · 25 ปี · ×10 (8,000) · ความรู้ +20% ชอบธรรม +3 กลมเกลียว +2 · ประชากรเต็มที่ 2 ล้าน",
  "ยานสำรวจข้ามดวงดาว: หลังดาวอังคาร + AGI + พรมแดนขั้น 6 · สร้าง 12 ปี เดินทาง 45 ปี · ×8 (10,000) · ถึงแล้วความรู้ +25% และเลือกรับโบนัสเพิ่ม",
  "เหมืองแถบดาวเคราะห์น้อย: หลังดาวอังคาร + นาโนเทค + AGI + พรมแดนขั้น 5 · 15 ปี · ×6 (8,000) · ผลผลิต +25% รายได้ +10%",
  "สถานีดวงจันทร์ดาวพฤหัสและดาวเสาร์: หลังเหมือง + พรมแดนขั้น 7 · 25 ปี · ×10 (12,000) · ความรู้ +15% ผลผลิต +10%",
  "ยานอาณานิคมข้ามดวงดาว: หลังสถานีรอบนอก + ยานสำรวจไปถึงแล้ว + นาโนเวชศาสตร์ + พรมแดนขั้น 10 + ดวงอาทิตย์ 10% · สร้าง 25 ปี เดินทาง 40 ปี · ×20 (25,000) · ตั้งอาณานิคม 20,000 คน เต็มที่ 5 ล้าน",
  "ผลของอาณานิคม = ผลพื้นฐาน × (0.4 + 0.6 × ประชากร/ประชากรเต็มที่) · ประชากรอาณานิคมโตปีละ อัตรา × ประชากร × (1 − ประชากร/เต็มที่) + ผู้อพยพ 0.1% ของที่รองรับ · ที่รองรับ × (1 + พรมแดนความรู้ × 5%)",
  "ดาวฤกษ์ดวงที่สอง: มีอาณานิคมนอกระบบและดวงอาทิตย์ 100% แล้ว เพิ่มทีละ 10% ทุก 5 ปี ค่า = รายได้ × (10 + % × 0.3) · ผลผลิต +0.4% และความรู้ +0.3% ต่อ 1%",
  "เครือข่ายดาราจักร: ดาวฤกษ์ดวงที่สอง 50% + พรมแดนขั้น 14 · ยานเมล็ดพันธุ์ลำละ max(25,000, รายได้ × 15) เดินทาง 50–90 ปี บินพร้อมกันได้ 3 ลำ ห่างกัน 10 ปี · แต่ละระบบส่งยานต่อเองปีละ 0.8% · ผลผลิตและความรู้ +5% × log2(1 + จำนวนระบบ)",
  "ความเสี่ยง: ระหว่างสร้าง อุบัติเหตุปีละ 1.2% (เว้น 12 ปี) · อาณานิคม วิกฤตปีละ 0.8% × √จำนวนอาณานิคม (เว้น 15 ปี) · ยานระหว่างทาง ปีละ 0.6% (เว้น 20 ปี) ทุกเหตุมีทางเลือกเสมอ",
  "มาตราคาร์ดาเชฟ K = (log10 วัตต์ − 6) / 10 · วัตต์ = ประชากร × 3,000 × (1 + ความก้าวหน้าอารยธรรม/50) + ประชากรนอกโลก × 20,000 + ดวงอาทิตย์% × 3.8×10²⁶ + ดาวฤกษ์ดวงที่สอง% × 1.5×10²⁶ + ระบบดาว × 6×10²⁵ · ดึงพลังงานดวงอาทิตย์ได้แม้ 10% ก็เกือบถึงระดับ 2 แล้ว เพราะดวงอาทิตย์ให้พลังงานมากกว่าที่โลกได้รับราวสองพันล้านเท่า",
  "ขั้นอารยธรรม: บนพื้นโลก → วงโคจร (สถานี) → สองโลก (ดวงจันทร์) → หลายดาวเคราะห์ (ดาวอังคาร) → ทั่วระบบสุริยะ (ดาวพฤหัส/เสาร์) → ระหว่างดวงดาว (อาณานิคมนอกระบบ) → สองดาวฤกษ์ (ดวงที่สอง 100%) → เครือข่ายดาวฤกษ์ (10 ระบบ) → แขนดาราจักร (100) → อารยธรรมดาราจักร (1,000)",
] });

Object.assign(I18N_MOD, {
  "โครงการอวกาศ": "Space programme",
  "สถานีอวกาศถาวร": "Permanent space station", "ฐานถาวรบนดวงจันทร์": "Permanent Moon base", "อาณานิคมดาวอังคาร": "Mars colony",
  "ยานสำรวจข้ามดวงดาว": "Interstellar probe", "เหมืองแถบดาวเคราะห์น้อย": "Asteroid-belt mining", "สถานีดวงจันทร์ดาวพฤหัสและดาวเสาร์": "Stations on the moons of Jupiter and Saturn",
  "ยานอาณานิคมข้ามดวงดาว": "Interstellar colony ship",
  "ห้องทดลองไร้น้ำหนักในวงโคจร ฝึกคนอยู่ในอวกาศนานเป็นปี": "A weightless laboratory in orbit; crews learn to live in space for years",
  "ขุดน้ำแข็งที่ขั้วดวงจันทร์ เตาฟิวชันให้พลังงานตลอดคืนยาวสองสัปดาห์": "Mine the polar ice; fusion reactors power the base through the two-week lunar night",
  "เมืองใต้โดมและอุโมงค์ลาวา ปลูกพืชด้วยดินที่ล้างเกลือเปอร์คลอเรตออก": "Towns under domes and in lava tubes, farming soil washed free of perchlorate",
  "ยานจิ๋วขับด้วยใบเรือแสงเลเซอร์ เดินทางราวหนึ่งในสิบของความเร็วแสงไปอัลฟาเซนทอรี": "A tiny laser-sail craft travelling at about a tenth of light speed to Alpha Centauri",
  "หุ่นยนต์ขุดโลหะหายากจากดาวเคราะห์น้อย ส่งวัตถุดิบลงมาโดยไม่ต้องขุดแผ่นดินโลก": "Robots mine rare metals from asteroids and ship them down without digging up the Earth",
  "เมืองใต้น้ำแข็งยูโรปาและบนไททัน ไกลจากดวงอาทิตย์จนต้องใช้ฟิวชันล้วน": "Towns under Europa's ice and on Titan, so far from the Sun they run on fusion alone",
  "ยานขนาดเมืองพาคนสองหมื่นคนข้ามเวลาสี่สิบปีไปตั้งถิ่นฐานบนดาวเคราะห์ที่ยานสำรวจพบ": "A city-sized ship carries twenty thousand people on a forty-year voyage to the planet the probe found",
  "ดวงจันทร์": "Moon", "ดาวอังคาร": "Mars", "แถบดาวเคราะห์น้อย": "Asteroid belt", "ยูโรปาและไททัน": "Europa and Titan", "ดาวขวัญใหม่ (อัลฟาเซนทอรี)": "New Khwan (Alpha Centauri)",
  "อารยธรรมบนพื้นโลก": "Earthbound civilisation", "อารยธรรมวงโคจร": "Orbital civilisation", "อารยธรรมสองโลก": "Two-world civilisation", "อารยธรรมหลายดาวเคราะห์": "Multi-planet civilisation",
  "อารยธรรมทั่วระบบสุริยะ": "Solar-system civilisation", "อารยธรรมระหว่างดวงดาว": "Interstellar civilisation", "อารยธรรมสองดาวฤกษ์": "Two-star civilisation",
  "เครือข่ายดาวฤกษ์": "Stellar network", "เครือข่ายแขนดาราจักร": "Galactic-arm network", "อารยธรรมดาราจักร": "Galactic civilisation",
  "ไม่มีขั้นนี้": "No such stage", "สำเร็จแล้ว": "Done", "กำลังสร้าง${…}": "Building {1}", "ต้องมี${…}": "Requires {1}", "ต้องมี${…}ก่อน": "Requires {1} first",
  "รอยานสำรวจไปถึงดาวฤกษ์เป้าหมายก่อน": "Wait for the probe to reach the target star", "ต้องก้าวพ้นพรมแดนความรู้ขั้นที่ ${…}": "Requires knowledge frontier step {1}",
  "ต้องดึงพลังงานดวงอาทิตย์ได้ ${…}%": "Requires {1}% of the Sun harnessed", "ทรัพย์ไม่พอ (${…})": "Not enough treasury ({1})",
  "${…} เริ่มสร้าง${…} คาดว่าเสร็จราว ${…}": "{1} begins building the {2}, expected around {3}", "เริ่มสร้าง${…}": "Started the {1}",
  "${…}ของ${…}ออกเดินทาง ถึงที่หมายราว ${…}": "{2}'s {1} departs, arriving around {3}",
  "${…} ปล่อยยานสำรวจมุ่งสู่ดาวฤกษ์ดวงอื่น": "{1} launches a probe toward another star", "ยานอาณานิคมของ${…}ออกเดินทางสู่ดาวฤกษ์ดวงอื่น": "{1}'s colony ship sets out for another star",
  "${…} สร้าง${…}สำเร็จ": "{1} completes the {2}", "${…} มีสถานีอวกาศถาวรของตนเอง": "{1} has its own permanent space station",
  "${…} ตั้งฐานถาวรบนดวงจันทร์ มีคนเกิดและเติบโตนอกโลก": "{1} builds a permanent Moon base; people are born and raised off Earth",
  "${…} ตั้งอาณานิคมถาวรบนดาวอังคาร": "{1} founds a permanent colony on Mars", "${…} ขุดแร่จากดาวเคราะห์น้อยมาใช้บนโลก": "{1} mines asteroids for use on Earth",
  "${…} ตั้งสถานีถาวรที่ดวงจันทร์ของดาวพฤหัสและดาวเสาร์": "{1} sets up permanent stations on the moons of Jupiter and Saturn",
  "สถานี อาณานิคม และพลังงานจากอวกาศ": "Stations, colonies and energy from space",
  "ครบ 100% แล้ว": "Already 100%", "ต้องมีอาณานิคมที่ดาวฤกษ์ดวงอื่นก่อน": "Requires a colony at another star first", "ต้องดึงพลังงานดวงอาทิตย์ได้ 100% ก่อน": "Requires 100% of the Sun harnessed first",
  "ขั้นถัดไปได้ ${…}": "Next step {1}", "${…} ปล่อยแผงดักพลังงานรอบดาวฤกษ์ดวงที่สองเพิ่ม ดึงพลังงานได้ ${…}%": "{1} launches more collectors around the second star, harnessing {2}%",
  "${…} เริ่มดึงพลังงานจากดาวฤกษ์ดวงที่สอง": "{1} begins harnessing a second star", "${…} ห่อหุ้มดาวฤกษ์ได้สองดวง": "{1} has enclosed two stars",
  "พลังงานดาวฤกษ์ดวงที่สอง ${…}%": "Second-star energy {1}%",
  "ต้องดึงพลังงานดาวฤกษ์ดวงที่สองได้ 50% ก่อน": "Requires 50% of the second star harnessed first", "ต้องก้าวพ้นพรมแดนความรู้ขั้นที่ 14": "Requires knowledge frontier step 14",
  "มียานเมล็ดพันธุ์กำลังเดินทาง 3 ลำแล้ว": "Three seed ships are already under way", "ส่งลำถัดไปได้ ${…}": "Next launch {1}",
  "${…} ส่งยานเมล็ดพันธุ์ไปยังดาวฤกษ์ที่ห่างออกไป ถึงราว ${…}": "{1} sends a seed ship to a distant star, arriving around {2}", "ส่งยานเมล็ดพันธุ์แล้ว": "Seed ship launched",
  "ยานสำรวจของ${…}ถึงระบบดาวอัลฟาเซนทอรี ส่งภาพดาวเคราะห์ที่อยู่อาศัยได้กลับมา": "{1}'s probe reaches Alpha Centauri and sends back images of a habitable planet",
  "${…} ตั้งอาณานิคมแห่งแรกนอกระบบสุริยะ": "{1} founds its first colony beyond the Solar System",
  "ยานเมล็ดพันธุ์ของ${…}ถึงดาวฤกษ์ใหม่ เครือข่ายมี ${…} ระบบดาว": "{1}'s seed ship reaches a new star; the network now spans {2} systems",
  "${…} ก้าวเป็น${…}": "{1} becomes a {2}",
  "อุบัติเหตุในโครงการอวกาศ": "Space programme accident",
  "จรวดขนส่งชิ้นส่วน${…}ระเบิดหลังปล่อยไม่กี่นาที ชิ้นส่วนสำคัญเสียหาย สภาถามว่าจะทำอย่างไรต่อ": "A rocket carrying parts for the {1} explodes minutes after launch; key components are lost. The council asks what to do",
  "โครงการนั้นไม่ได้กำลังสร้างอยู่แล้ว": "That project is no longer under construction",
  "หยุดสอบสวนให้ถี่ถ้วน": "Stop and investigate thoroughly", "งานช้าลง 3 ปี ชอบธรรม −2": "Work delayed 3 years, legitimacy −2", "งานช้าลง 3 ปี": "Work delayed 3 years",
  "ทุ่มงบสร้างชิ้นส่วนใหม่ทันที": "Pay to rebuild the parts at once", "ทรัพย์ −${…} งานไม่ช้า": "Treasury −{1}, no delay", "ทรัพย์ไม่พอ งานช้าลง 3 ปี": "Not enough treasury; work delayed 3 years", "ทรัพย์ −${…}": "Treasury −{1}",
  "เดินหน้าต่อโดยไม่หยุด": "Press on without pause", "ไม่เสียอะไรตอนนี้ แต่เสี่ยงซ้ำ 35%: งานช้าลง 6 ปี ชอบธรรม −5": "No cost now, but 35% risk of another failure: work delayed 6 years, legitimacy −5",
  "จรวดระเบิดซ้ำ โครงการอวกาศถูกวิจารณ์หนัก": "Another rocket explodes; the space programme is heavily criticised", "ระเบิดซ้ำ งานช้าลง 6 ปี ชอบธรรม −5": "Another explosion: work delayed 6 years, legitimacy −5",
  "เที่ยวบินถัดไปผ่านไปด้วยดี": "The next flight goes well",
  "พายุสุริยะทำให้ระบบไฟฟ้าของฐานดวงจันทร์ล่ม โดมบางส่วนรั่ว": "A solar storm knocks out the Moon base's power; some domes leak",
  "พายุฝุ่นทั่วดาวอังคารบังแสงหลายเดือน ไร่ใต้โดมขาดพลังงาน": "A planet-wide dust storm blots out the Sun on Mars for months; the dome farms lose power",
  "ดาวเคราะห์น้อยที่กำลังขุดแตกออก เศษหินพุ่งชนสถานีเหมือง": "An asteroid being mined breaks apart; debris strikes the mining station",
  "รังสีจากสนามแม่เหล็กดาวพฤหัสทะลุเกราะกำบัง ผู้คนป่วยจำนวนมาก": "Radiation from Jupiter's magnetic field breaks through the shielding; many fall ill",
  "โรคที่ไม่เคยพบบนโลกระบาดในอาณานิคมดาวขวัญใหม่": "A disease unknown on Earth spreads through the New Khwan colony",
  "วิกฤตในอาณานิคมอวกาศ": "Crisis in a space colony", "อาณานิคมอวกาศเกิดเหตุร้าย": "Disaster strikes a space colony", "อาณานิคมนั้นไม่อยู่แล้ว": "That colony no longer exists",
  "อพยพส่วนที่เสียหาย": "Evacuate the damaged sections", "ประชากรอาณานิคม −25%": "Colony population −25%",
  "ส่งยานกู้ภัยและเสบียง": "Send rescue ships and supplies", "ทรัพย์ −${…} ประชากรอาณานิคม −5% ชอบธรรม +1": "Treasury −{1}, colony population −5%, legitimacy +1",
  "ทรัพย์ไม่พอ ต้องอพยพ ประชากรอาณานิคม −25%": "Not enough treasury; evacuation: colony population −25%", "ทรัพย์ −${…} ช่วยไว้ได้เกือบทั้งหมด": "Treasury −{1}; nearly everyone is saved",
  "ขาดการติดต่อกับยานสำรวจ": "Contact lost with the probe", "วิกฤตบนยานอาณานิคม": "Crisis aboard the colony ship",
  "สัญญาณจากยานสำรวจข้ามดวงดาวเงียบไปกลางทาง อาจโดนฝุ่นระหว่างดาวหรือระบบขัดข้อง": "The interstellar probe falls silent mid-voyage: interstellar dust or a system fault",
  "คนรุ่นที่เกิดบนยานไม่ยอมรับกฎที่คนรุ่นก่อนตั้งไว้ เกิดการชิงอำนาจในยาน": "The generation born aboard rejects the rules their parents set; a power struggle breaks out",
  "ยานสำรวจข้ามดวงดาวสูญหาย ต้องสร้างลำใหม่": "The interstellar probe is lost; a new one must be built", "ยานอาณานิคมสูญหายในห้วงอวกาศ": "The colony ship is lost in deep space",
  "รอสัญญาณ": "Wait for a signal", "60% ยานกลับมาติดต่อได้ ถ้าไม่ ต้องสร้างใหม่": "60% the probe calls back; otherwise it must be rebuilt",
  "ยานไม่ได้อยู่ระหว่างเดินทางแล้ว": "The craft is no longer in flight", "ยานส่งสัญญาณกลับมาแล้ว": "The probe is transmitting again", "ยานสูญหาย ต้องสร้างใหม่": "Probe lost; it must be rebuilt",
  "ส่งคำสั่งกู้ระบบด้วยเลเซอร์กำลังสูง": "Beam recovery commands by high-power laser", "ทรัพย์ −${…} 90% กู้ได้": "Treasury −{1}, 90% recovery",
  "กู้ระบบยานได้": "The probe is recovered", "กู้ไม่ได้ ยานสูญหาย": "Recovery fails; the probe is lost",
  "ให้สภายานเลือกผู้นำใหม่": "Let the ship's council choose new leaders", "ผู้ตั้งถิ่นฐานลดลง 10% แต่ยานปลอดภัย": "Settlers −10%, but the ship is safe",
  "ยานสงบลง ผู้ตั้งถิ่นฐาน −10%": "Calm returns; settlers −10%", "ส่งผู้ไกล่เกลี่ย AI จากโลก": "Send an AI mediator from Earth",
  "ทรัพย์ −${…} 85% สงบโดยไม่เสียใคร ไม่งั้นเสียผู้ตั้งถิ่นฐาน 25%": "Treasury −{1}; 85% calm with no losses, otherwise settlers −25%",
  "ยานสงบลง": "Calm returns", "ไกล่เกลี่ยไม่สำเร็จ ผู้ตั้งถิ่นฐาน −25%": "Mediation fails; settlers −25%",
  "ยานสำรวจถึงอัลฟาเซนทอรี": "The probe reaches Alpha Centauri",
  "ยานสำรวจของ${…}ผ่านระบบดาวอัลฟาเซนทอรี ส่งภาพดาวเคราะห์ที่มีน้ำและบรรยากาศกลับมา สัญญาณใช้เวลาสี่ปีกว่าจะถึงโลก": "{1}'s probe passes through Alpha Centauri and sends back images of a planet with water and air; the signal takes four years to reach Earth",
  "เปิดข้อมูลให้ทั้งโลก": "Share the data with the world", "ชอบธรรม +5 ความรู้ถาวร +5%": "Legitimacy +5, knowledge +5% permanently", "ชอบธรรม +5 ความรู้ +5%": "Legitimacy +5, knowledge +5%",
  "เก็บข้อมูลเป็นของรัฐ": "Keep the data for the state", "ความรู้ถาวร +10%": "Knowledge +10% permanently", "ความรู้ +10%": "Knowledge +10%",
  "อาณานิคมแรกนอกระบบสุริยะ": "The first colony beyond the Solar System",
  "ยานอาณานิคมของ${…}ลงจอดบนดาวขวัญใหม่ ผู้ตั้งถิ่นฐาน ${…} คนก้าวลงบนแผ่นดินใต้ดวงอาทิตย์สองดวง": "{1}'s colony ship lands on New Khwan; {2} settlers step onto ground under two suns",
  "ฉลองทั่วแผ่นดิน": "Celebrate across the land", "ชอบธรรม +6 กลมเกลียว +4": "Legitimacy +6, cohesion +4",
  "มาตราคาร์ดาเชฟ ${…} · ประชากรนอกโลก ${…} คน": "Kardashev scale {1} · Off-world population {2}",
  "กำลังสร้าง${…} · เสร็จราว ${…}": "Building {1} · done around {2}", "${…} ปี${…}": "{1} years{2}", " + เดินทาง ${…} ปี": " + {1}-year voyage",
  "เริ่มสร้าง · ทรัพย์ ${…}": "Start · Treasury {1}", "${…}: ${…} คน (รองรับได้ ${…})": "{1}: {2} people (room for {3})",
  "${…} ถึงที่หมายราว ${…}": "{1} arrives around {2}", "ยานสำรวจ": "Probe", "ยานอาณานิคม": "Colony ship", "ยานเมล็ดพันธุ์": "Seed ship",
  "ดาวฤกษ์ดวงที่สอง ${…}%": "Second star {1}%", "ผลผลิต +${…}% ความรู้ +${…}%": "Output +{1}% Knowledge +{2}%", "เพิ่มอีก 10% · ทรัพย์ ${…}": "Add 10% · Treasury {1}",
  "เครือข่ายดาราจักร ${…} ระบบดาว": "Galactic network: {1} star systems",
  "ยานเมล็ดพันธุ์พาเครื่องจักรสร้างตัวเองและตัวอ่อนแช่แข็งไปตั้งระบบใหม่ ระบบใหม่ส่งยานต่อไปเองราว 0.8% ต่อปี": "Seed ships carry self-replicating machines and frozen embryos to found new systems, which send ships of their own at about 0.8% a year",
  "ส่งยานเมล็ดพันธุ์ · ทรัพย์ ${…}": "Launch a seed ship · Treasury {1}", "ขั้นต่อไปยังไม่เปิด": "The next stage is not open yet",
  "คาร์ดาเชฟ ${…}": "Kardashev {1}", "ประชากรนอกโลก ${…} คน${…}": "Off-world population {1}{2}", " · กำลังสร้าง${…}": " · building {1}",
  "โครงการอวกาศยุคปลาย": "Late-game space programme",
  "เมื่อมีวิทยาการดาวเทียมดวงแรก การ์ด 'โครงการอวกาศ' จะขึ้นในแท็บวิทยาการ สร้างได้ทีละขั้น จ่ายทรัพย์ครั้งเดียวตอนเริ่ม: ค่าสร้าง = max(ขั้นต่ำ, รายได้เฉลี่ยต่อปี × ตัวคูณ)": "Once you have the first satellite, a 'Space programme' card appears in the Technology tab. One stage at a time, paid once at the start: cost = max(floor, average yearly income × multiplier)",
  "สถานีอวกาศถาวร: ดาวเทียมดวงแรก + ส่งคนไปดวงจันทร์ + ศูนย์อวกาศ (ฐานอวกาศระดับ 3) · 8 ปี · ×3 (ขั้นต่ำ 1,500) · ความรู้ +8% ชอบธรรม +2": "Permanent space station: first satellite + crewed Moon landing + space centre (spaceport level 3) · 8 years · ×3 (floor 1,500) · knowledge +8%, legitimacy +2",
  "ฐานถาวรบนดวงจันทร์: จรวดใช้ซ้ำ + ฟิวชัน + ท่าอวกาศ (ระดับ 4) · 15 ปี · ×5 (4,000) · ความรู้ +10% ผลผลิต +5% · ประชากรเต็มที่ 20,000": "Permanent Moon base: reusable rockets + fusion + spaceport (level 4) · 15 years · ×5 (4,000) · knowledge +10%, output +5% · up to 20,000 people",
  "อาณานิคมดาวอังคาร: วิทยาการอาณานิคมดาวอังคาร + ศูนย์บัญชาการ (ระดับ 5) + พรมแดนความรู้ขั้น 4 · 25 ปี · ×10 (8,000) · ความรู้ +20% ชอบธรรม +3 กลมเกลียว +2 · ประชากรเต็มที่ 2 ล้าน": "Mars colony: Mars-colony technology + command centre (level 5) + knowledge frontier step 4 · 25 years · ×10 (8,000) · knowledge +20%, legitimacy +3, cohesion +2 · up to 2 million people",
  "ยานสำรวจข้ามดวงดาว: หลังดาวอังคาร + AGI + พรมแดนขั้น 6 · สร้าง 12 ปี เดินทาง 45 ปี · ×8 (10,000) · ถึงแล้วความรู้ +25% และเลือกรับโบนัสเพิ่ม": "Interstellar probe: after Mars + AGI + frontier step 6 · 12 years to build, 45 to travel · ×8 (10,000) · on arrival knowledge +25% plus a bonus of your choice",
  "เหมืองแถบดาวเคราะห์น้อย: หลังดาวอังคาร + นาโนเทค + AGI + พรมแดนขั้น 5 · 15 ปี · ×6 (8,000) · ผลผลิต +25% รายได้ +10%": "Asteroid mining: after Mars + nanotech + AGI + frontier step 5 · 15 years · ×6 (8,000) · output +25%, income +10%",
  "สถานีดวงจันทร์ดาวพฤหัสและดาวเสาร์: หลังเหมือง + พรมแดนขั้น 7 · 25 ปี · ×10 (12,000) · ความรู้ +15% ผลผลิต +10%": "Jupiter/Saturn moon stations: after the mines + frontier step 7 · 25 years · ×10 (12,000) · knowledge +15%, output +10%",
  "ยานอาณานิคมข้ามดวงดาว: หลังสถานีรอบนอก + ยานสำรวจไปถึงแล้ว + นาโนเวชศาสตร์ + พรมแดนขั้น 10 + ดวงอาทิตย์ 10% · สร้าง 25 ปี เดินทาง 40 ปี · ×20 (25,000) · ตั้งอาณานิคม 20,000 คน เต็มที่ 5 ล้าน": "Interstellar colony ship: after the outer stations + the probe has arrived + nanomedicine + frontier step 10 + Sun 10% · 25 years to build, 40 to travel · ×20 (25,000) · lands 20,000 settlers, room for 5 million",
  "ผลของอาณานิคม = ผลพื้นฐาน × (0.4 + 0.6 × ประชากร/ประชากรเต็มที่) · ประชากรอาณานิคมโตปีละ อัตรา × ประชากร × (1 − ประชากร/เต็มที่) + ผู้อพยพ 0.1% ของที่รองรับ · ที่รองรับ × (1 + พรมแดนความรู้ × 5%)": "Colony effect = base × (0.4 + 0.6 × population/capacity) · colonies grow each year by rate × population × (1 − population/capacity) + settlers equal to 0.1% of capacity · capacity × (1 + frontier × 5%)",
  "ดาวฤกษ์ดวงที่สอง: มีอาณานิคมนอกระบบและดวงอาทิตย์ 100% แล้ว เพิ่มทีละ 10% ทุก 5 ปี ค่า = รายได้ × (10 + % × 0.3) · ผลผลิต +0.4% และความรู้ +0.3% ต่อ 1%": "Second star: needs the extrasolar colony and the Sun at 100%; 10% every 5 years, cost = income × (10 + % × 0.3) · output +0.4% and knowledge +0.3% per 1%",
  "เครือข่ายดาราจักร: ดาวฤกษ์ดวงที่สอง 50% + พรมแดนขั้น 14 · ยานเมล็ดพันธุ์ลำละ max(25,000, รายได้ × 15) เดินทาง 50–90 ปี บินพร้อมกันได้ 3 ลำ ห่างกัน 10 ปี · แต่ละระบบส่งยานต่อเองปีละ 0.8% · ผลผลิตและความรู้ +5% × log2(1 + จำนวนระบบ)": "Galactic network: second star 50% + frontier step 14 · seed ships cost max(25,000, income × 15) and take 50–90 years; up to 3 in flight, 10 years apart · each system seeds another at 0.8% a year · output and knowledge +5% × log2(1 + systems)",
  "ความเสี่ยง: ระหว่างสร้าง อุบัติเหตุปีละ 1.2% (เว้น 12 ปี) · อาณานิคม วิกฤตปีละ 0.8% × √จำนวนอาณานิคม (เว้น 15 ปี) · ยานระหว่างทาง ปีละ 0.6% (เว้น 20 ปี) ทุกเหตุมีทางเลือกเสมอ": "Risks: accidents during construction 1.2% a year (12-year gap) · colony crises 0.8% × √colonies a year (15-year gap) · craft in flight 0.6% a year (20-year gap); every event has a way out",
  "มาตราคาร์ดาเชฟ K = (log10 วัตต์ − 6) / 10 · วัตต์ = ประชากร × 3,000 × (1 + ความก้าวหน้าอารยธรรม/50) + ประชากรนอกโลก × 20,000 + ดวงอาทิตย์% × 3.8×10²⁶ + ดาวฤกษ์ดวงที่สอง% × 1.5×10²⁶ + ระบบดาว × 6×10²⁵ · ดึงพลังงานดวงอาทิตย์ได้แม้ 10% ก็เกือบถึงระดับ 2 แล้ว เพราะดวงอาทิตย์ให้พลังงานมากกว่าที่โลกได้รับราวสองพันล้านเท่า": "Kardashev K = (log10 watts − 6) / 10 · watts = population × 3,000 × (1 + civilisation progress/50) + off-world population × 20,000 + Sun% × 3.8×10²⁶ + second star% × 1.5×10²⁶ + systems × 6×10²⁵ · even 10% of the Sun puts you near Type II, because the Sun puts out about two billion times what reaches Earth",
  "ขั้นอารยธรรม: บนพื้นโลก → วงโคจร (สถานี) → สองโลก (ดวงจันทร์) → หลายดาวเคราะห์ (ดาวอังคาร) → ทั่วระบบสุริยะ (ดาวพฤหัส/เสาร์) → ระหว่างดวงดาว (อาณานิคมนอกระบบ) → สองดาวฤกษ์ (ดวงที่สอง 100%) → เครือข่ายดาวฤกษ์ (10 ระบบ) → แขนดาราจักร (100) → อารยธรรมดาราจักร (1,000)": "Civilisation tiers: Earthbound → Orbital (station) → Two-world (Moon) → Multi-planet (Mars) → Solar-system (Jupiter/Saturn) → Interstellar (extrasolar colony) → Two-star (second star 100%) → Stellar network (10 systems) → Galactic arm (100) → Galactic (1,000)",
});
