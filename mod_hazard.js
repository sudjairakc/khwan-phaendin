/* ขวัญแผ่นดิน — mod_hazard.js: natural hazards and preparedness (world module, see MODULE_API.md)
 * - Every region gets a static hazard profile (0..1 per kind) from REG terrain / name / fertility / lat-lon / coast.
 * - National programmes (granary reserve, public health, early warning, building codes) and per-region works
 *   (dikes, storm shelters / sea walls) are bought ahead of time, cost upkeep, and lower disaster damage through
 *   hzdMult(kind, rid). Existing disasters in events.js / future.js / ww.js are wrapped with that multiplier.
 * - New occasional disasters where the game had none: floods, storms (typhoon / cyclone), earthquakes (+ tsunami).
 * - After any disaster, a short "aftermath" window allows a relief action (treasury → loyalty / returning people).
 * State: S.player.hzd = { prog{id:lv}, works{rid:{id:lv}}, after[], hist[], seen{}, stats{} } (created lazily).
 */
"use strict";

const HZD_KINDS = {
  flood: { name: "น้ำท่วม" },
  drought: { name: "ฝนแล้งและอดอยาก" },
  epidemic: { name: "โรคระบาด" },
  storm: { name: "พายุ" },
  quake: { name: "แผ่นดินไหว" },
  tsunami: { name: "สึนามิ" },
  sea: { name: "น้ำทะเลหนุน" },
};
const HZD_ALIAS = { famine: "drought", plague: "epidemic", typhoon: "storm", cyclone: "storm", earthquake: "quake", sealevel: "sea", sea_rise: "sea" };

/* ---------- static hazard profile ---------- */
// fault zones (game assumption from plate boundaries: Japan, Philippine Sea, Sunda arc, Sagaing fault, Himalaya–Yunnan, north China)
const HZD_QUAKE = {
  kyushu: 0.85, kinai: 0.9, kanto: 0.95, tohoku: 0.95, hokkaido: 0.8, ryukyu: 0.6, taiwan: 0.95,
  luzon: 0.85, visayas: 0.8, mindanao: 0.85, sulawesi: 0.85, moluccas: 0.85, papua_w: 0.8, papua: 0.85, png: 0.85,
  nusa: 0.8, eastjava: 0.75, westjava: 0.8, palembang: 0.6, minang: 0.85, aceh: 0.95,
  arakan: 0.55, pegu: 0.5, pyu: 0.55, kachin: 0.6, manipur: 0.7, shan: 0.45, mon: 0.4, tenas: 0.3,
  dali: 0.7, dian: 0.65, kham: 0.75, sichuan: 0.7, tibet: 0.65, qinghai: 0.6, gansu: 0.7, shaanxi: 0.6, shanxi: 0.6,
  henan: 0.4, hebei: 0.6, shandong: 0.45, liaoxi: 0.45, liaodong: 0.45, ordos: 0.4, hami: 0.45, mongol_w: 0.5, mongol_c: 0.35,
  fujian: 0.35, guangdong: 0.25, xsbn: 0.4, guizhou: 0.3, lanna: 0.3, kok: 0.35, nan: 0.25, lpb: 0.25, silla: 0.3,
  goguryeo: 0.2, hangang: 0.15, baekje: 0.15, primorye: 0.2,
};
const HZD_ANDAMAN = ["aceh", "tenas", "tambra", "kedah", "mon", "pegu", "arakan", "minang", "westjava", "palembang"];
const HZD_RIVER = /ลุ่ม|แม่น้ำ|ปาก|ทุ่ง|โตนเล|เจ้าพระยา|อิระวดี|แยงซี|ดงนาย/;
let hzd_PROF = null; // static cache (derived from REG / MAP, never saved)

function hzdBuildProfile(id) {
  const g = REG[id], t = g.terrain, coastal = !!MAP.coastal[id], river = HZD_RIVER.test(g.name);
  let fl = { plain: 0.55, coast: 0.45, jungle: 0.35, plateau: 0.3, island: 0.3, steppe: 0.15, mountain: 0.15, highland: 0.05, desert: 0.05 }[t] ?? 0.3;
  if (river) fl += 0.2; else if (/แอ่ง/.test(g.name)) fl += 0.1;
  fl += (g.fert - 1) * 0.5;
  if (g.lat > 38 || g.lat < -5) fl -= 0.1;
  let dr = { plateau: 0.55, steppe: 0.75, desert: 0.9, highland: 0.5, plain: 0.3, mountain: 0.3, coast: 0.25, jungle: 0.12, island: 0.15 }[t] ?? 0.3;
  dr += (1 - g.fert) * 0.35;
  if (g.lat >= 19 && g.lat <= 23 && g.lon >= 94 && g.lon <= 96.5) dr += 0.3; // Irrawaddy dry zone
  if (g.lat > 33 && g.lon > 105 && g.lon < 120) dr += 0.12; // north China plain famines
  if (Math.abs(g.lat) < 5) dr *= 0.5; // equatorial rains
  let ep = 0.3 + (coastal ? 0.12 : 0) + (g.res.includes("port") ? 0.1 : 0) + (t === "jungle" ? 0.15 : 0) + (t === "plain" ? 0.08 : 0)
    + (g.fert >= 1.2 ? 0.1 : 0) - (["highland", "steppe", "desert"].includes(t) ? 0.12 : 0);
  const { lat, lon } = g; let st;
  if (Math.abs(lat) < 6) st = 0.04;
  else if (lat < 0) st = 0.15;
  else if (lon >= 105) st = lat < 12 ? 0.35 : lat <= 27 ? 0.85 : lat <= 33 ? 0.6 : lat <= 37 ? 0.45 : 0.25; // typhoon belt
  else if (lon < 98.5 && lat >= 12) st = lat >= 20 ? 0.85 : 0.65; // Bay of Bengal cyclones
  else st = lat < 10 ? 0.2 : 0.3; // Gulf of Thailand
  if (!coastal) st *= lat > 8 && lat < 30 ? 0.3 : 0.15;
  if (t === "island") st += 0.05;
  const q = HZD_QUAKE[id] ?? (["mountain", "highland"].includes(t) ? 0.3 : 0.08);
  let ts = 0; if (coastal) { ts = HZD_ANDAMAN.includes(id) ? 0.5 : 0.06; if (q >= 0.7) ts = Math.max(ts, q * 0.75); }
  const sea = !coastal ? 0 : ["plain", "coast"].includes(t) ? 0.5 + (river ? 0.25 : 0) : t === "island" ? 0.2 : 0.1;
  const c = (v) => Math.round(clamp(v, 0, 0.95) * 100) / 100;
  return { flood: c(Math.max(0.05, fl)), drought: c(Math.max(0.05, dr)), epidemic: c(ep), storm: c(st), quake: c(q), tsunami: c(ts), sea: c(sea) };
}
function hzdProfile(id) {
  if (!hzd_PROF) hzd_PROF = {};
  if (!hzd_PROF[id]) hzd_PROF[id] = REG[id] ? hzdBuildProfile(id) : { flood: 0, drought: 0, epidemic: 0, storm: 0, quake: 0, tsunami: 0, sea: 0 };
  return hzd_PROF[id];
}
function hzdWord(e) { return e >= 0.7 ? "สูงมาก" : e >= 0.45 ? "สูง" : e >= 0.25 ? "ปานกลาง" : "ต่ำ"; }

/* ---------- preparedness ---------- */
// eff: damage multiplier per level; odds: chance multiplier per level (applied to the existing random disaster rolls)
const HZD_PROG = {
  granary: { name: "คลังสำรองข้าวหลวง", hint: "ลดความเสียหายจากฝนแล้งและอดอยาก และลดโอกาสที่ฝนแล้งจะกลายเป็นวิกฤต",
    eff: { drought: [0.75, 0.55, 0.4] }, odds: { drought: [1, 0.85, 0.7] },
    lv: [["ยุ้งฉางหลวงสำรองข้าว", "granary"], ["คลังข้าวสำรองแห่งชาติ", "statistics"], ["ระบบสำรองอาหารและประกันพืชผล", "greenrev"]] },
  medic: { name: "กักโรคและสาธารณสุข", hint: "ลดคนตายจากโรคระบาด และลดโอกาสที่โรคจะลามเป็นวงกว้าง",
    eff: { epidemic: [0.85, 0.72, 0.55, 0.42, 0.3] }, odds: { epidemic: [0.9, 0.85, 0.75, 0.65, 0.55] },
    lv: [["หมอหลวงและด่านกักโรค", "medicine"], ["โรงพยาบาลหลวง", "arogaya"], ["ปลูกฝีและวัคซีนทั่วประเทศ", "vaccine"], ["กรมควบคุมโรคและยาปฏิชีวนะ", "antibiotic"], ["ศูนย์ผลิตวัคซีนเร็ว", "genomics"]] },
  warn: { name: "ระบบเตือนภัยล่วงหน้า", hint: "ผู้คนอพยพทันก่อนพายุ น้ำหลาก และคลื่นยักษ์มาถึง",
    eff: { storm: [0.9, 0.75, 0.6, 0.45], flood: [0.95, 0.85, 0.75, 0.65], tsunami: [1, 0.85, 0.65, 0.45], drought: [0.95, 0.92, 0.88, 0.85], quake: [1, 1, 0.95, 0.9], sea: [1, 1, 0.95, 0.9] },
    lv: [["หอดูดาวและโหรหลวงพยากรณ์ฟ้าฝน", "calendar"], ["กรมอุตุนิยมวิทยาและโทรเลขเตือนภัย", "telegraph"], ["วิทยุกระจายเสียงเตือนภัย", "broadcast"], ["ดาวเทียมและทุ่นเตือนภัยสึนามิ", "satcom"]] },
  code: { name: "มาตรฐานอาคารต้านแผ่นดินไหว", hint: "บ้านเรือนไม่ถล่มทับผู้คนเมื่อแผ่นดินไหว",
    eff: { quake: [0.85, 0.6, 0.35], tsunami: [1, 0.9, 0.8] },
    lv: [["ช่างเรือนไม้ยืดหยุ่น", "cityplan"], ["กฎหมายควบคุมอาคาร", "concrete"], ["อาคารต้านแผ่นดินไหว (ฐานรับแรงสั่น)", "computer"]] },
};
const HZD_WORK = {
  dike: { name: "คันกั้นน้ำและทางผันน้ำ", kinds: "น้ำท่วม", need: (p) => p.flood >= 0.3,
    eff: { flood: [0.7, 0.5, 0.35] },
    lv: [["คันดินกั้นน้ำและแก้มลิง", "irrigation"], ["เขื่อนคอนกรีตและประตูระบายน้ำ", "concrete"], ["อุโมงค์ยักษ์และระบบระบายน้ำอัจฉริยะ", "smartcity"]] },
  wall: { name: "ที่หลบพายุและกำแพงกันคลื่น", kinds: "พายุ สึนามิ และน้ำทะเลหนุน", need: (p, rid) => !!MAP.coastal[rid] && (p.storm >= 0.25 || p.tsunami >= 0.3 || p.sea >= 0.5),
    eff: { storm: [0.75, 0.55, 0.4], tsunami: [0.85, 0.65, 0.5], sea: [0.9, 0.7, 0.5] },
    lv: [["ป่าชายเลนและศาลาหลบพายุ", "cityplan"], ["กำแพงกันคลื่นและอาคารหลบภัย", "concrete"], ["กำแพงทะเลและประตูกันคลื่นยักษ์", "nanotech"]] },
};
// new occasional disasters (the base game has no regular floods, storms or earthquakes)
const HZD_EV = {
  flood: { base: 0.012, cd: 12, pop: 3.5, rep: 5, spread: 0.45 },
  storm: { base: 0.010, cd: 12, pop: 3, rep: 5, spread: 0.4 },
  quake: { base: 0.006, cd: 25, pop: 5, rep: 8, spread: 0.6 },
};
const HZD_WATCH_CD = { drought: "drought", epidemic: "epidemic" };
const HZD_WATCH_FIRED = { h_dust: "drought", h7_flood: "flood", h7_tsunami: "tsunami", h7_covid: "epidemic", h6_flu: "epidemic", h7_sea1: "sea", h7_sea2: "sea", h7_sea3: "sea", h7_sea4: "sea" };

function hzd() {
  const P = S.player;
  if (!P.hzd) {
    P.hzd = { prog: {}, works: {}, after: [], hist: [], seen: null, stats: { n: {}, lost: 0, saved: 0, spent: 0 } };
    hzdSnapshot(P.hzd);
  }
  return P.hzd;
}
function hzdSnapshot(H) {
  H.seen = { cd: {}, fired: {} };
  for (const k in HZD_WATCH_CD) H.seen.cd[k] = S.cooldown[k] || 0;
  for (const id in HZD_WATCH_FIRED) if (S.fired[id]) H.seen.fired[id] = true;
}
function hzdInc() {
  const E = S.player.eco;
  const g = E && E.last && Number.isFinite(E.last.gross) ? E.last.gross : 0;
  if (g > 0) return Math.max(0.3, g);
  return Math.max(0.3, Math.sqrt(derived().pop / 1000) * 0.08);
}
function hzdLvMult(tab, k, lv) { return lv && tab && tab[k] ? tab[k][Math.min(lv, tab[k].length) - 1] : 1; }
function hzdProgMult(k) {
  const H = S.player.hzd; if (!H) return 1;
  let m = 1; for (const id in HZD_PROG) m *= hzdLvMult(HZD_PROG[id].eff, k, H.prog[id] || 0);
  return m;
}
function hzdRegMult(k, rid) {
  const H = S.player.hzd; let m = 1;
  const w = H && H.works[rid];
  if (w) for (const id in w) if (HZD_WORK[id]) m *= hzdLvMult(HZD_WORK[id].eff, k, w[id] || 0);
  if (k === "flood") { // synergy with existing water works
    const r = S.regions[rid];
    if (r && r.owner === "P") {
      if (bldLevel(r, "farm") >= 5) m *= 0.9;
      if (bldLevel(r, "city") >= 2) m *= 0.95;
      if ((S.player.canals || []).some((c) => c.a === rid || c.b === rid)) m *= 0.9;
    }
  }
  return m;
}
/* damage multiplier for a disaster kind (rid optional → realm average weighted by people × exposure); 1 = unprepared */
function hzdMult(kind, rid) {
  if (!S || !S.player) return 1;
  const k = HZD_ALIAS[kind] || kind; if (!HZD_KINDS[k]) return 1;
  let m = hzdProgMult(k);
  if (rid && S.regions[rid]) m *= hzdRegMult(k, rid);
  else {
    let tw = 0, tm = 0;
    playerRegions().forEach((r) => { const w = r.pop * (0.05 + hzdProfile(r.id)[k]); tw += w; tm += w * hzdRegMult(k, r.id); });
    if (tw > 0) m *= tm / tw;
  }
  return clamp(m, 0.2, 1);
}
/* chance multiplier for the existing random disaster rolls (engine.js randomEvents) */
function hzdChance(kind) {
  if (!S || !S.player || !S.player.hzd) return 1;
  const k = HZD_ALIAS[kind] || kind, H = S.player.hzd;
  let m = 1; for (const id in HZD_PROG) m *= hzdLvMult(HZD_PROG[id].odds, k, H.prog[id] || 0);
  return clamp(m, 0.4, 1);
}
function hzdNational(k) {
  const regs = playerRegions(); let tw = 0, te = 0, mx = 0, mxId = null;
  regs.forEach((r) => { const e = hzdProfile(r.id)[k]; tw += r.pop; te += r.pop * e; if (e > mx) { mx = e; mxId = r.id; } });
  return { avg: tw > 0 ? te / tw : 0, max: mx, maxId: mxId };
}

/* ---------- costs and upkeep ---------- */
function hzdProgCost(lv) { const i = Math.min(lv, 5) - 1; return Math.round(Math.max([15, 40, 90, 180, 300][i], hzdInc() * [10, 16, 24, 32, 42][i])); }
function hzdShare(rid) { const tot = playerRegions().reduce((a, r) => a + r.pop, 0) || 1; return (S.regions[rid].pop || 0) / tot; }
function hzdWorkCost(rid, lv) { const i = Math.min(lv, 3) - 1; return Math.round(Math.max([8, 25, 70][i], hzdInc() * [4, 8, 14][i] * (0.4 + hzdShare(rid)))); }
function hzdReliefCost(rid) { return Math.round(Math.max(6, hzdInc() * 2 * (0.5 + hzdShare(rid)))); }
function hzdUpkeep() {
  const H = S.player.hzd; if (!H) return 0;
  let lv = 0, w = 0, tot = 0;
  for (const id in H.prog) lv += H.prog[id] || 0;
  for (const rid in H.works) { const r = S.regions[rid]; if (!r || r.owner !== "P") continue; for (const id in H.works[rid]) w += (H.works[rid][id] || 0) * r.pop; }
  if (w > 0) { tot = playerRegions().reduce((a, r) => a + r.pop, 0) || 1; w /= tot; } // works: level × the region's share of our people
  return (lv || w) ? hzdInc() * (0.004 * lv + 0.008 * w) : 0;
}
function hzdUpkeepTick(dt) {
  const H = S.player.hzd, P = S.player; if (!H) return;
  const due = hzdUpkeep() * dt; if (due <= 0) return;
  if (P.treasury >= due) { P.treasury -= due; H.stats.spent += due; return; }
  if (S.cooldown.hzd_lapse) return;
  S.cooldown.hzd_lapse = S.year + 5;
  // can't pay: the highest programme (or else the highest work) falls back one level
  let best = null, bl = 0;
  for (const id in H.prog) if ((H.prog[id] || 0) > bl) { bl = H.prog[id]; best = id; }
  if (best) { H.prog[best]--; log(`ขาดงบดูแล${HZD_PROG[best].name} ลดลงเหลือระดับ ${H.prog[best]}`, "bad"); return; }
  for (const rid in H.works) for (const id in H.works[rid]) if ((H.works[rid][id] || 0) > bl && S.regions[rid].owner === "P") { bl = H.works[rid][id]; best = [rid, id]; }
  if (best) { H.works[best[0]][best[1]]--; log(`ขาดงบดูแล${HZD_WORK[best[1]].name}ที่${regName(best[0])} ลดลงเหลือระดับ ${H.works[best[0]][best[1]]}`, "bad"); }
}

/* ---------- actions ---------- */
function hzdProgInfo(id) {
  const D = HZD_PROG[id], H = hzd(), lv = H.prog[id] || 0;
  if (lv >= D.lv.length) return { ok: false, lv, max: true, why: "ถึงระดับสูงสุดแล้ว" };
  const [nm, tech] = D.lv[lv], cost = hzdProgCost(lv + 1);
  const known = hasTech(tech);
  const why = !known ? `ต้องมีวิทยาการ${DATA.TECHS[tech] ? DATA.TECHS[tech].name : tech}` : S.player.treasury < cost ? `ทรัพย์ไม่พอ (ต้องใช้ ${cost})` : "";
  return { ok: !why, lv, next: nm, cost, known, why };
}
function hzdBuyProg(id) {
  const D = HZD_PROG[id]; if (!D) return { ok: false, msg: "ทำไม่ได้" };
  const k = hzdProgInfo(id); if (!k.ok) return { ok: false, msg: k.why };
  const H = hzd(); S.player.treasury -= k.cost; H.prog[id] = k.lv + 1;
  log(`ตั้ง${k.next} (${D.name} ระดับ ${H.prog[id]})`, "gov");
  return { ok: true, msg: `ตั้ง${k.next} · ทรัพย์ −${k.cost}` };
}
function hzdWorkInfo(rid, id) {
  const W = HZD_WORK[id], r = S.regions[rid]; if (!W || !r || r.owner !== "P") return null;
  if (!W.need(hzdProfile(rid), rid)) return null;
  const H = hzd(), lv = (H.works[rid] && H.works[rid][id]) || 0;
  if (lv >= W.lv.length) return null;
  const [nm, tech] = W.lv[lv]; if (!hasTech(tech)) return null;
  const cost = hzdWorkCost(rid, lv + 1);
  return { ok: S.player.treasury >= cost, lv, next: nm, cost, why: S.player.treasury >= cost ? "" : `ทรัพย์ไม่พอ (ต้องใช้ ${cost})` };
}
function hzdBuildWork(rid, id) {
  const k = hzdWorkInfo(rid, id); if (!k || !k.ok) return { ok: false, msg: k ? k.why : "ทำไม่ได้" };
  const H = hzd(); if (!H.works[rid]) H.works[rid] = {};
  S.player.treasury -= k.cost; H.works[rid][id] = k.lv + 1;
  const msg = `สร้าง${k.next}ที่${regName(rid)}`;
  log(msg, "good");
  return { ok: true, msg: `${msg} · ทรัพย์ −${k.cost}` };
}
function hzdAfterOf(rid) { const H = S.player.hzd; if (!H) return null; return H.after.find((a) => a.until > S.year && a.regs.includes(rid) && !a.done.includes(rid)) || null; }
function hzdReliefInfo(rid) {
  const r = S.regions[rid]; if (!r || r.owner !== "P") return null;
  const a = hzdAfterOf(rid); if (!a) return null;
  const cost = hzdReliefCost(rid);
  return { ok: S.player.treasury >= cost, cost, a, why: S.player.treasury >= cost ? "" : `ทรัพย์ไม่พอ (ต้องใช้ ${cost})` };
}
function hzdRelief(rid) {
  const k = hzdReliefInfo(rid); if (!k || !k.ok) return { ok: false, msg: k ? k.why : "ไม่มีผู้ประสบภัยในพื้นที่นี้" };
  const r = S.regions[rid];
  S.player.treasury -= k.cost; k.a.done.push(rid);
  r.loyalty = clamp(r.loyalty + 8, 0, 100); r.pop *= 1.01;
  S.player.stab = clamp(S.player.stab + 1, 0, 100);
  const msg = `ส่งข้าว ยา และช่างไปช่วยผู้ประสบภัยที่${regName(rid)}`;
  log(msg, "good");
  return { ok: true, msg: `${msg} · ทรัพย์ −${k.cost} ภักดี +8` };
}
function hzdReliefAll() {
  const H = hzd(); const ids = [...new Set(H.after.filter((a) => a.until > S.year).flatMap((a) => a.regs))].filter((rid) => hzdReliefInfo(rid));
  let n = 0, last = null;
  for (const rid of ids) { const k = hzdReliefInfo(rid); if (!k || !k.ok) break; last = hzdRelief(rid); n++; }
  return n ? { ok: true, msg: `ช่วยเหลือผู้ประสบภัย ${n} พื้นที่` } : { ok: false, msg: last ? last.msg : "ทรัพย์ไม่พอ" };
}

/* ---------- aftermath tracking (also for the game's own disasters) ---------- */
function hzdAfter(k, regs) {
  const H = hzd(), P = S.player;
  let ids = (regs || []).filter((rid) => S.regions[rid] && S.regions[rid].owner === "P");
  if (!regs) {
    const mine = playerRegions();
    if (k === "epidemic") ids = mine.slice().sort((a, b) => b.pop - a.pop).slice(0, 3).map((r) => r.id);
    else ids = mine.filter((r) => hzdProfile(r.id)[k] >= 0.25).sort((a, b) => b.pop * hzdProfile(b.id)[k] - a.pop * hzdProfile(a.id)[k]).slice(0, 4).map((r) => r.id);
    if (k === "epidemic" && S.regions[P.capital] && S.regions[P.capital].owner === "P" && !ids.includes(P.capital)) ids.unshift(P.capital);
  }
  if (!ids.length) return;
  H.after.push({ k, regs: ids.slice(0, 5), until: S.year + 8, done: [] });
  if (H.after.length > 4) H.after.splice(0, H.after.length - 4);
}
function hzdWatch() {
  const H = hzd(); if (!H.seen) { hzdSnapshot(H); return; }
  for (const key in HZD_WATCH_CD) { const v = S.cooldown[key] || 0; if (v && v !== H.seen.cd[key]) { H.seen.cd[key] = v; hzdAfter(HZD_WATCH_CD[key], null); } }
  for (const id in HZD_WATCH_FIRED) if (S.fired[id] && !H.seen.fired[id]) {
    H.seen.fired[id] = true;
    const k = HZD_WATCH_FIRED[id];
    if (id === "h7_flood") { if (S.regions.central && S.regions.central.owner === "P") hzdAfter(k, ["central"]); }
    else if (id === "h7_tsunami") hzdAfter(k, ["chaiya", "tambra", "tenas", "kedah", "aceh"]);
    else hzdAfter(k, null);
  }
}

/* ---------- new disasters ---------- */
function hzdPickWeighted(list, wf) { const tot = list.reduce((a, x) => a + wf(x), 0); let v = rng() * tot; for (const x of list) { v -= wf(x); if (v <= 0) return x; } return list[list.length - 1]; }
function hzdMakeEvent(k, regs) {
  const cand = regs.filter((r) => hzdProfile(r.id)[k] >= 0.2); if (!cand.length) return null;
  const c = hzdPickWeighted(cand, (r) => hzdProfile(r.id)[k] ** 2 * (k === "flood" ? Math.sqrt(hzdRegMult("flood", r.id)) : 1));
  const e = hzdProfile(c.id)[k], C = HZD_EV[k];
  const out = [c.id];
  [...MAP.adj[c.id]].forEach((n) => { if (out.length < 4 && S.regions[n].owner === "P" && hzdProfile(n)[k] >= C.spread && rng() < hzdProfile(n)[k] * 0.8) out.push(n); });
  const sev = Math.round((0.6 + rng() * 0.8) * (0.7 + 0.6 * e) * 100) / 100;
  const tsu = k === "quake" && MAP.coastal[c.id] && hzdProfile(c.id).tsunami >= 0.4 && rng() < 0.4;
  return { k, regs: out, sev, tsu: !!tsu };
}
function hzdRoll(dt, regs) {
  if (S.cooldown.hzd_any || S.queue.some((q) => q.def === "hzd_disaster")) return;
  for (const k in HZD_EV) {
    if (S.cooldown["hzd_" + k]) continue;
    let s = 0;
    regs.forEach((r) => { const e = hzdProfile(r.id)[k]; if (e >= 0.2) s += e * e * (k === "flood" ? Math.sqrt(hzdRegMult("flood", r.id)) : 1); });
    if (s <= 0) continue;
    const f = s / (1 + s / 2);
    if (!chance(HZD_EV[k].base * f * badMult(), dt)) continue;
    const p = hzdMakeEvent(k, regs); if (!p) continue;
    S.cooldown["hzd_" + k] = S.year + HZD_EV[k].cd; S.cooldown.hzd_any = S.year + 5;
    queueEvent("hzd_disaster", p);
    return;
  }
}
function hzdEstimate(p) { // expected % of people lost in the first region, before the player's choice
  const C = HZD_EV[p.k]; const rid = p.regs[0];
  let v = C.pop * p.sev * hzdMult(p.k, rid);
  if (p.tsu) v += 4 * p.sev * hzdMult("tsunami", rid);
  return v;
}
function hzdHit(p, factor, loy) {
  const H = hzd(), C = HZD_EV[p.k]; let lost = 0, saved = 0; const hit = [];
  p.regs.forEach((rid, i) => {
    const r = S.regions[rid]; if (!r || r.owner !== "P") return;
    const pc = C.pop * p.sev * (i === 0 ? 1 : 0.6) * factor;
    let loss = r.pop * pc * hzdMult(p.k, rid) / 100, raw = r.pop * pc / 100;
    if (p.tsu && MAP.coastal[rid]) { const t = 4 * p.sev * (i === 0 ? 1 : 0.6) * factor; loss += r.pop * t * hzdMult("tsunami", rid) / 100; raw += r.pop * t / 100; }
    loss = Math.max(0, Math.min(loss, r.pop - 300));
    r.pop -= loss; lost += loss; saved += Math.max(0, raw - loss);
    r.loyalty = clamp(r.loyalty + loy, 0, 100);
    hit.push(rid);
  });
  H.stats.n[p.k] = (H.stats.n[p.k] || 0) + 1; H.stats.lost += lost; H.stats.saved += saved;
  H.hist.push({ y: S.year, k: p.k, r: hit[0] || p.regs[0], lost: Math.round(lost), saved: Math.round(saved) });
  if (H.hist.length > 8) H.hist.shift();
  if (hit.length) { hzdAfter(p.k, hit); if (p.tsu) hzdAfter("tsunami", hit.filter((rid) => MAP.coastal[rid])); }
  const t = `ผู้คนล้มตายและพลัดถิ่นราว ${fmtPop(lost)} คน`;
  log(`ภัยพิบัติที่${regName(hit[0] || p.regs[0])}: ${EV.hzd_disaster.title(p)} · ${t}`, "bad");
  return saved >= 1 ? `${t} · การเตรียมพร้อมช่วยไว้ได้ราว ${fmtPop(saved)} คน` : t;
}

EV.hzd_disaster = {
  title: (p) => ({ flood: "น้ำหลากท่วมใหญ่", storm: "พายุใหญ่พัดถล่ม", quake: "แผ่นดินไหวรุนแรง" })[p.k] || "ภัยพิบัติ",
  body: (p) => {
    const mine = p.regs.filter((rid) => S.regions[rid] && S.regions[rid].owner === "P"), names = (mine.length ? mine : p.regs).map(regName).join(", ");
    const coast = (mine.length ? mine : p.regs).some((rid) => MAP.coastal[rid]);
    const what = p.k === "flood" ? `ฝนตกหนักติดกันหลายสัปดาห์ น้ำป่าและน้ำหลากท่วม${names} นาข้าวและบ้านเรือนจมน้ำ`
      : p.k === "storm" ? (coast ? `พายุใหญ่จากทะเลพัดขึ้นฝั่งที่${names} ลมแรงและคลื่นซัดบ้านเรือนพัง` : `พายุใหญ่พัดลึกเข้ามาถึง${names} ลมแรงและฝนกระหน่ำจนบ้านเรือนพัง`)
      : `แผ่นดินไหวรุนแรงที่${names} บ้านเรือนและศาสนสถานพังทลาย`;
    const m = hzdMult(p.k, p.regs[0]);
    const parts = [what];
    if (p.tsu) parts.push("คลื่นยักษ์ซัดเข้าชายฝั่งตามมา");
    parts.push(`คาดว่าผู้คนในพื้นที่จะล้มตายและพลัดถิ่นราว ${hzdEstimate(p).toFixed(1)}%`);
    parts.push(m < 0.98 ? `การเตรียมพร้อมของเราลดความเสียหายลงราว ${pct(1 - m)}%` : "เรายังไม่ได้เตรียมรับมือภัยแบบนี้ไว้เลย");
    return parts.join(" · ");
  },
  choices: (p) => {
    const P = S.player, R = Math.round(Math.max(12, hzdInc() * HZD_EV[p.k].rep * p.sev * Math.sqrt(hzdMult(p.k, p.regs[0]))));
    const gone = () => !p.regs.some((rid) => S.regions[rid] && S.regions[rid].owner === "P");
    return [
      { label: "ระดมกู้ภัยและซ่อมบ้านเรือน", hint: `ทรัพย์ −${R} ความเสียหาย −40% ภักดีในพื้นที่ +3`, disabled: P.treasury < R,
        act: () => { if (gone()) return "ภัยผ่านไปแล้ว พื้นที่นั้นไม่ได้อยู่ในการปกครองของเรา"; P.treasury = Math.max(0, P.treasury - R); return hzdHit(p, 0.6, 3); } },
      { label: "เกณฑ์ไพร่พลช่วยกันเอง", hint: "อิทธิพล −6 ความเสียหาย −15% ภักดีในพื้นที่ −2", disabled: P.influence < 6,
        act: () => { if (gone()) return "ภัยผ่านไปแล้ว พื้นที่นั้นไม่ได้อยู่ในการปกครองของเรา"; P.influence = Math.max(0, P.influence - 6); return hzdHit(p, 0.85, -2); } },
      { label: "ปล่อยให้ท้องถิ่นรับมือเอง", hint: "ภักดีในพื้นที่ −6 เสถียรภาพ −3",
        act: () => { if (gone()) return "ภัยผ่านไปแล้ว พื้นที่นั้นไม่ได้อยู่ในการปกครองของเรา"; P.stab = clamp(P.stab - 3, 0, 100); return hzdHit(p, 1, -6); } },
    ];
  },
};

/* ---------- UI cards (run only inside pane()) ---------- */
function hzdKindsShown(prof, coastal) {
  return Object.keys(HZD_KINDS).filter((k) => {
    if (k === "sea" && S.year < 1950) return false;
    if ((k === "tsunami" || k === "sea") && !coastal) return false;
    return prof[k] >= 0.1;
  });
}
function hzdRegionCard(id) {
  const prof = hzdProfile(id), mine = S.regions[id].owner === "P";
  const kinds = hzdKindsShown(prof, !!MAP.coastal[id]).sort((a, b) => prof[b] - prof[a]);
  const top = kinds[0];
  const rows = kinds.map((k) => {
    const m = mine ? hzdMult(k, id) : 1;
    const txt = `${HZD_KINDS[k].name}: เสี่ยง${hzdWord(prof[k])} (${pct(prof[k])}%)${mine && m < 0.98 ? ` · ป้องกันได้ ${pct(1 - m)}%` : ""}`;
    return el("div", { class: "small", text: txt });
  });
  const H = S.player.hzd, w = mine && H && H.works[id];
  const works = [];
  if (w) for (const wid in w) if (w[wid] > 0 && HZD_WORK[wid]) works.push(el("div", { class: "small", style: "color:var(--gold)", text: `${HZD_WORK[wid].name} ระดับ ${w[wid]}: ${HZD_WORK[wid].lv[w[wid] - 1][0]}` }));
  const a = mine ? hzdAfterOf(id) : null;
  return el("div", { class: "card" },
    el("div", { class: "row between" }, el("b", { text: "ภัยธรรมชาติในพื้นที่" }), top ? tag(`${HZD_KINDS[top].name} ${hzdWord(prof[top])}`, prof[top] >= 0.45 ? "warn" : "") : null),
    ...rows, ...works,
    a ? el("div", { class: "small", style: "color:var(--warn, #d9822b)", text: `พื้นที่ประสบ${HZD_KINDS[a.k].name} ช่วยเหลือได้ถึง ${fmtYear(a.until)}` }) : null,
    mine ? el("div", { class: "small muted", text: "สร้างเครื่องป้องกันในพื้นที่ได้จากรายการคำสั่งด้านบน ภัยมาเมื่อไรเตรียมไม่ทัน" }) : null);
}
function hzdOverviewCard() {
  const H = hzd(), out = [];
  const coastal = playerRegions().some((r) => MAP.coastal[r.id]);
  const rows = Object.keys(HZD_KINDS).filter((k) => !(k === "sea" && S.year < 1950) && !((k === "tsunami" || k === "sea") && !coastal)).map((k) => [k, hzdNational(k)])
    .filter(([, n]) => n.avg >= 0.15 || n.max >= 0.35).sort((a, b) => b[1].max - a[1].max);
  rows.forEach(([k, n]) => {
    const m = hzdMult(k);
    out.push(el("div", { class: "small", text: `${HZD_KINDS[k].name}: เสี่ยง${hzdWord(n.avg)} (สูงสุดที่${regName(n.maxId)} ${pct(n.max)}%) · ความเสียหายเหลือ ${pct(m)}%` }));
  });
  Object.keys(HZD_PROG).forEach((id) => {
    const D = HZD_PROG[id], k = hzdProgInfo(id), lv = H.prog[id] || 0;
    if (!lv && !k.known) return;
    out.push(el("div", { class: "row between", style: "margin-top:6px;gap:6px" },
      el("div", { style: "min-width:0" }, el("div", { text: `${D.name} ระดับ ${lv}/${D.lv.length}${lv ? `: ${D.lv[lv - 1][0]}` : ""}` }), el("div", { class: "small muted", text: D.hint })),
      k.max ? tag("สูงสุด", "good") : el("button", { class: "btn sm", disabled: !k.ok || null, title: k.why || "",
        onclick: () => { const r = hzdBuyProg(id); queueToast(r.msg); flushToasts(); renderAll(); } }, k.known ? `${k.next} (ทรัพย์ ${k.cost})` : "ยังไม่มีวิทยาการ")));
  });
  const act = H.after.filter((a) => a.until > S.year && a.regs.some((rid) => !a.done.includes(rid) && S.regions[rid].owner === "P"));
  if (act.length) {
    const left = [...new Set(act.flatMap((a) => a.regs.filter((rid) => !a.done.includes(rid) && S.regions[rid].owner === "P")))];
    const cost = left.reduce((s, rid) => s + hzdReliefCost(rid), 0);
    out.push(el("div", { class: "small", style: "margin-top:6px", text: `ผู้ประสบภัยรอความช่วยเหลือ: ${left.map(regName).join(", ")}` }),
      el("button", { class: "btn sm", disabled: S.player.treasury < hzdReliefCost(left[0]) || null, onclick: () => { const r = hzdReliefAll(); queueToast(r.msg); flushToasts(); renderAll(); } }, `ช่วยเหลือทุกพื้นที่ (ทรัพย์ ${cost})`));
  }
  const last = H.hist[H.hist.length - 1];
  if (last) out.push(el("div", { class: "small muted", style: "margin-top:4px", text: `ครั้งล่าสุด: ${HZD_KINDS[last.k].name}ที่${regName(last.r)} ${fmtYear(last.y)} เสียผู้คน ${fmtPop(last.lost)} คน${last.saved >= 1 ? ` (ช่วยไว้ได้ ${fmtPop(last.saved)})` : ""}` }));
  const up = hzdUpkeep();
  return el("div", { class: "card" },
    el("div", { class: "row between" }, el("b", { text: "ภัยธรรมชาติและการเตรียมรับมือ" }), act.length ? tag("มีพื้นที่ประสบภัย", "warn") : up > 0 ? tag(`ค่าดูแล ${up >= 10 ? Math.round(up) : up.toFixed(1)}/ปี`, "gold") : null),
    el("div", { class: "small muted", text: "ภัยมาเป็นครั้งคราวและเตรียมไม่ทันเมื่อมาถึง ต้องลงทุนไว้ก่อน" }),
    ...out);
}

/* ---------- registration ---------- */
MODS.push({
  id: "hazard",
  tick(dt, d) {
    if (!S.player || !d.regs.length) return;
    const H = hzd();
    hzdUpkeepTick(dt);
    hzdWatch();
    if (H.after.length) H.after = H.after.filter((a) => a.until > S.year);
    hzdRoll(dt, d.regs);
  },
  ownActions(rid) {
    const out = [];
    for (const id in HZD_WORK) {
      const k = hzdWorkInfo(rid, id); if (!k) continue;
      const W = HZD_WORK[id], eff = Object.values(W.eff)[0][k.lv];
      out.push({ id: "hzd_" + id, label: `${W.name}: ${k.next}`, cost: `ทรัพย์ ${k.cost}`, ok: k.ok, hint: k.why || `ความเสียหายจาก${W.kinds}ในพื้นที่เหลือ ${pct(eff)}% (ค่าดูแลรายปี)` });
    }
    const rk = hzdReliefInfo(rid);
    if (rk) out.push({ id: "hzd_relief", label: "ช่วยเหลือผู้ประสบภัย", cost: `ทรัพย์ ${rk.cost}`, ok: rk.ok, hint: rk.why || `หลัง${HZD_KINDS[rk.a.k].name} ภักดี +8 ผู้คนกลับคืนถิ่น +1%` });
    return out;
  },
  doAction(rid, act) {
    if (act === "hzd_relief") return hzdRelief(rid);
    if (act === "hzd_dike") return hzdBuildWork(rid, "dike");
    if (act === "hzd_wall") return hzdBuildWork(rid, "wall");
    return null;
  },
  pane(tab) {
    if (!S || !S.player) return [];
    if (tab === "region") { const id = UI.selected; return id && REG[id] && S.regions[id] ? [hzdRegionCard(id)] : []; }
    if (tab === "overview") return playerRegions().length ? [hzdOverviewCard()] : [];
    return [];
  },
  load() {
    hzd_PROF = null;
    const H = S.player && S.player.hzd; if (!H) return;
    H.prog = H.prog || {}; H.works = H.works || {}; H.after = H.after || []; H.hist = H.hist || [];
    H.stats = Object.assign({ n: {}, lost: 0, saved: 0, spent: 0 }, H.stats || {});
    if (!H.seen) hzdSnapshot(H);
  },
  fuzz(r) {
    const P = S.player, mine = playerRegions(); if (!mine.length) return;
    const H = hzd(), k = r();
    if (k < 0.3) { const ids = Object.keys(HZD_PROG); const id = ids[Math.floor(r() * ids.length)]; const i = hzdProgInfo(id); if (!i.max && i.known) { P.treasury += i.cost; hzdBuyProg(id); } }
    else if (k < 0.55) { const x = mine[Math.floor(r() * mine.length)]; const acts = modList("ownActions", x.id).filter((a) => a.id.startsWith("hzd_")); if (acts.length) { const a = acts[Math.floor(r() * acts.length)]; P.treasury += 2000; if (actionInfo(x.id).find((b) => b.id === a.id && b.ok)) doAction(x.id, a.id, {}); } }
    else if (k < 0.75) { const ks = Object.keys(HZD_EV); const p = hzdMakeEvent(ks[Math.floor(r() * ks.length)], mine); if (p) queueEvent("hzd_disaster", p); }
    else if (k < 0.9) { hzdAfter(["drought", "epidemic", "flood"][Math.floor(r() * 3)], null); const ids = [...new Set(H.after.flatMap((a) => a.regs))]; if (ids.length) { P.treasury += 500; if (r() < 0.5) hzdReliefAll(); else { const id = ids[Math.floor(r() * ids.length)]; if (actionInfo(id).find((b) => b.id === "hzd_relief" && b.ok)) doAction(id, "hzd_relief", {}); } } }
    else { hzdMult(["flood", "drought", "epidemic", "storm", "quake", "tsunami", "sea", "famine"][Math.floor(r() * 8)], r() < 0.5 ? mine[0].id : undefined); hzdChance("epidemic"); hzdUpkeep(); }
  },
});

Object.assign(I18N_MOD, {
  "น้ำท่วม": "Flood", "ฝนแล้งและอดอยาก": "Drought and famine", "โรคระบาด": "Epidemic", "พายุ": "Storm", "แผ่นดินไหว": "Earthquake",
  "สึนามิ": "Tsunami", "น้ำทะเลหนุน": "Sea-level rise", "สูงมาก": "very high", "สูง": "high", "ปานกลาง": "moderate", "ต่ำ": "low",
  "คลังสำรองข้าวหลวง": "Royal rice reserve",
  "ลดความเสียหายจากฝนแล้งและอดอยาก และลดโอกาสที่ฝนแล้งจะกลายเป็นวิกฤต": "Less damage from drought and famine, and a lower chance that a dry year becomes a crisis",
  "ยุ้งฉางหลวงสำรองข้าว": "Royal reserve granaries", "คลังข้าวสำรองแห่งชาติ": "National rice reserve", "ระบบสำรองอาหารและประกันพืชผล": "Food reserves and crop insurance",
  "กักโรคและสาธารณสุข": "Quarantine and public health",
  "ลดคนตายจากโรคระบาด และลดโอกาสที่โรคจะลามเป็นวงกว้าง": "Fewer deaths from epidemics, and a lower chance that disease spreads widely",
  "หมอหลวงและด่านกักโรค": "Royal physicians and quarantine posts", "โรงพยาบาลหลวง": "Royal hospitals", "ปลูกฝีและวัคซีนทั่วประเทศ": "Nationwide inoculation and vaccines",
  "กรมควบคุมโรคและยาปฏิชีวนะ": "Disease control department and antibiotics", "ศูนย์ผลิตวัคซีนเร็ว": "Rapid vaccine centre",
  "ระบบเตือนภัยล่วงหน้า": "Early-warning system", "ผู้คนอพยพทันก่อนพายุ น้ำหลาก และคลื่นยักษ์มาถึง": "People evacuate before storms, floods and great waves arrive",
  "หอดูดาวและโหรหลวงพยากรณ์ฟ้าฝน": "Observatory and court astrologers forecasting the rains", "กรมอุตุนิยมวิทยาและโทรเลขเตือนภัย": "Meteorological department and telegraph warnings",
  "วิทยุกระจายเสียงเตือนภัย": "Radio warnings", "ดาวเทียมและทุ่นเตือนภัยสึนามิ": "Satellites and tsunami buoys",
  "มาตรฐานอาคารต้านแผ่นดินไหว": "Earthquake building codes", "บ้านเรือนไม่ถล่มทับผู้คนเมื่อแผ่นดินไหว": "Houses don't collapse on people when the earth shakes",
  "ช่างเรือนไม้ยืดหยุ่น": "Flexible timber-house builders", "กฎหมายควบคุมอาคาร": "Building control law", "อาคารต้านแผ่นดินไหว (ฐานรับแรงสั่น)": "Earthquake-proof buildings (base isolation)",
  "คันกั้นน้ำและทางผันน้ำ": "Dikes and flood channels", "คันดินกั้นน้ำและแก้มลิง": "Earth levees and retention ponds",
  "เขื่อนคอนกรีตและประตูระบายน้ำ": "Concrete dams and sluice gates", "อุโมงค์ยักษ์และระบบระบายน้ำอัจฉริยะ": "Giant tunnels and smart drainage",
  "ที่หลบพายุและกำแพงกันคลื่น": "Storm shelters and sea walls", "พายุ สึนามิ และน้ำทะเลหนุน": "storms, tsunamis and sea-level rise",
  "ป่าชายเลนและศาลาหลบพายุ": "Mangroves and storm shelters", "กำแพงกันคลื่นและอาคารหลบภัย": "Breakwaters and refuge buildings", "กำแพงทะเลและประตูกันคลื่นยักษ์": "Sea walls and storm-surge barriers",
  "ขาดงบดูแล${…} ลดลงเหลือระดับ ${…}": "No funds to maintain {1}: it falls to level {2}",
  "ขาดงบดูแล${…}ที่${…} ลดลงเหลือระดับ ${…}": "No funds to maintain {1} in {2}: it falls to level {3}",
  "ถึงระดับสูงสุดแล้ว": "Already at the highest level", "ต้องมีวิทยาการ${…}": "Requires the technology {1}", "ทรัพย์ไม่พอ (ต้องใช้ ${…})": "Not enough treasury (needs {1})",
  "ทำไม่ได้": "Can't do that", "ตั้ง${…} (${…} ระดับ ${…})": "Set up {1} ({2} level {3})", "ตั้ง${…} · ทรัพย์ −${…}": "Set up {1} · Treasury −{2}",
  "สร้าง${…}ที่${…}": "Built {1} in {2}", "${…} · ทรัพย์ −${…}": "{1} · Treasury −{2}", "ไม่มีผู้ประสบภัยในพื้นที่นี้": "No disaster victims in this area",
  "ส่งข้าว ยา และช่างไปช่วยผู้ประสบภัยที่${…}": "Sent rice, medicine and builders to help the victims in {1}",
  "${…} · ทรัพย์ −${…} ภักดี +8": "{1} · Treasury −{2} Loyalty +8", "ช่วยเหลือผู้ประสบภัย ${…} พื้นที่": "Helped disaster victims in {1} areas", "ทรัพย์ไม่พอ": "Not enough treasury",
  "ผู้คนล้มตายและพลัดถิ่นราว ${…} คน": "About {1} people died or were displaced",
  "ภัยพิบัติที่${…}: ${…} · ${…}": "Disaster in {1}: {2} · {3}",
  "${…} · การเตรียมพร้อมช่วยไว้ได้ราว ${…} คน": "{1} · Preparedness saved about {2} people",
  "น้ำหลากท่วมใหญ่": "Great flood", "พายุใหญ่พัดถล่ม": "Great storm strikes", "แผ่นดินไหวรุนแรง": "Severe earthquake", "ภัยพิบัติ": "Disaster",
  "ฝนตกหนักติดกันหลายสัปดาห์ น้ำป่าและน้ำหลากท่วม${…} นาข้าวและบ้านเรือนจมน้ำ": "Weeks of heavy rain send flash floods and river floods over {1}; rice fields and houses are under water",
  "พายุใหญ่จากทะเลพัดขึ้นฝั่งที่${…} ลมแรงและคลื่นซัดบ้านเรือนพัง": "A great storm from the sea makes landfall at {1}; wind and waves wreck houses",
  "พายุใหญ่พัดลึกเข้ามาถึง${…} ลมแรงและฝนกระหน่ำจนบ้านเรือนพัง": "A great storm drives far inland to {1}; wind and torrential rain wreck houses",
  "แผ่นดินไหวรุนแรงที่${…} บ้านเรือนและศาสนสถานพังทลาย": "A severe earthquake strikes {1}; houses and temples collapse",
  "คลื่นยักษ์ซัดเข้าชายฝั่งตามมา": "A great wave follows and sweeps the coast",
  "คาดว่าผู้คนในพื้นที่จะล้มตายและพลัดถิ่นราว ${…}%": "About {1}% of the local people are expected to die or flee",
  "การเตรียมพร้อมของเราลดความเสียหายลงราว ${…}%": "Our preparedness cuts the damage by about {1}%",
  "เรายังไม่ได้เตรียมรับมือภัยแบบนี้ไว้เลย": "We have made no preparations for a disaster like this",
  "ระดมกู้ภัยและซ่อมบ้านเรือน": "Mobilise rescue and rebuild homes", "ทรัพย์ −${…} ความเสียหาย −40% ภักดีในพื้นที่ +3": "Treasury −{1} Damage −40% Local loyalty +3",
  "ภัยผ่านไปแล้ว พื้นที่นั้นไม่ได้อยู่ในการปกครองของเรา": "The disaster has passed; that area is no longer ours",
  "เกณฑ์ไพร่พลช่วยกันเอง": "Levy the people to help each other", "อิทธิพล −6 ความเสียหาย −15% ภักดีในพื้นที่ −2": "Influence −6 Damage −15% Local loyalty −2",
  "ปล่อยให้ท้องถิ่นรับมือเอง": "Leave it to the locals", "ภักดีในพื้นที่ −6 เสถียรภาพ −3": "Local loyalty −6 Stability −3",
  " · ป้องกันได้ ${…}%": " · {1}% protected", "${…}: เสี่ยง${…} (${…}%)${…}": "{1}: {2} risk ({3}%){4}", "${…} ระดับ ${…}: ${…}": "{1} level {2}: {3}",
  "ภัยธรรมชาติในพื้นที่": "Natural hazards here", "พื้นที่ประสบ${…} ช่วยเหลือได้ถึง ${…}": "Hit by {1}; relief possible until {2}",
  "สร้างเครื่องป้องกันในพื้นที่ได้จากรายการคำสั่งด้านบน ภัยมาเมื่อไรเตรียมไม่ทัน": "Build local defences from the action list above; once a disaster comes it is too late to prepare",
  "${…}: เสี่ยง${…} (สูงสุดที่${…} ${…}%) · ความเสียหายเหลือ ${…}%": "{1}: {2} risk (highest in {3} {4}%) · damage at {5}%",
  "${…} ระดับ ${…}/${…}${…}": "{1} level {2}/{3}{4}", "สูงสุด": "Max", "${…} (ทรัพย์ ${…})": "{1} (Treasury {2})", "ยังไม่มีวิทยาการ": "Technology not yet known",
  "ผู้ประสบภัยรอความช่วยเหลือ: ${…}": "Victims awaiting help: {1}", "ช่วยเหลือทุกพื้นที่ (ทรัพย์ ${…})": "Help every area (Treasury {1})",
  " (ช่วยไว้ได้ ${…})": " ({1} saved)", "ครั้งล่าสุด: ${…}ที่${…} ${…} เสียผู้คน ${…} คน${…}": "Last: {1} in {2}, {3}, {4} people lost{5}",
  "ภัยธรรมชาติและการเตรียมรับมือ": "Natural disasters and preparedness", "มีพื้นที่ประสบภัย": "Areas hit by disaster", "ค่าดูแล ${…}/ปี": "Upkeep {1}/yr",
  "ภัยมาเป็นครั้งคราวและเตรียมไม่ทันเมื่อมาถึง ต้องลงทุนไว้ก่อน": "Disasters come now and then, and there is no time to prepare once they arrive: invest beforehand",
  "ทรัพย์ ${…}": "Treasury {1}", "ความเสียหายจาก${…}ในพื้นที่เหลือ ${…}% (ค่าดูแลรายปี)": "Local damage from {1} down to {2}% (yearly upkeep)",
  "ช่วยเหลือผู้ประสบภัย": "Help disaster victims", "หลัง${…} ภักดี +8 ผู้คนกลับคืนถิ่น +1%": "After the {1}: Loyalty +8, people return +1%",
  "ทุกพื้นที่มีระดับความเสี่ยง 0–95% ต่อภัยแต่ละชนิด คิดจากภูมิประเทศ ชื่อลุ่มน้ำ ความอุดมสมบูรณ์ ละติจูด-ลองจิจูด และการติดทะเล เช่น ที่ราบลุ่มแม่น้ำเสี่ยงน้ำท่วม ที่ราบสูงและทุ่งหญ้าเสี่ยงแล้ง ญี่ปุ่น ฟิลิปปินส์ สุมาตรา-ชวา ยูนนาน-เสฉวนอยู่แนวรอยเลื่อน ชายฝั่งทะเลจีนใต้และอ่าวเบงกอลเสี่ยงพายุ":
    "Every area has a 0–95% risk for each hazard, from terrain, river-basin names, fertility, latitude/longitude and coast: river plains flood, plateaus and steppe suffer drought, Japan, the Philippines, Sumatra–Java and Yunnan–Sichuan lie on fault lines, and the South China Sea and Bay of Bengal coasts face storms",
  "ภัยมาเป็นครั้งคราวและเตรียมไม่ทันเมื่อมาถึง: ความเสียหายจริง = ความเสียหายเดิม × ตัวคูณการเตรียมพร้อม (ต่ำสุด 0.2) ตัวคูณ = ผลคูณของโครงการระดับชาติ × เครื่องป้องกันในพื้นที่ ถ้าภัยไม่ระบุพื้นที่จะเฉลี่ยตามจำนวนคน × ความเสี่ยงของแต่ละพื้นที่":
    "Disasters come now and then and can't be prepared for once they arrive: actual damage = base damage × preparedness multiplier (min 0.2); multiplier = product of national programmes × local defences; for realm-wide disasters it is averaged by people × risk of each area",
  "คลังสำรองข้าวหลวง (ยุ้งฉาง → สถิติแห่งชาติ → ปฏิวัติเขียว): ความเสียหายจากแล้ง ×0.75 / 0.55 / 0.4 และโอกาสเกิดวิกฤตแล้ง ×1 / 0.85 / 0.7":
    "Royal rice reserve (granary → national statistics → green revolution): drought damage ×0.75 / 0.55 / 0.4 and drought-crisis chance ×1 / 0.85 / 0.7",
  "กักโรคและสาธารณสุข (หมอยา → อโรคยศาลา → วัคซีน → ยาปฏิชีวนะ → จีโนมิกส์): คนตายจากโรคระบาด ×0.85 / 0.72 / 0.55 / 0.42 / 0.3 และโอกาสระบาด ×0.9 / 0.85 / 0.75 / 0.65 / 0.55":
    "Quarantine and public health (herbal medicine → state hospitals → vaccine → antibiotics → genomics): epidemic deaths ×0.85 / 0.72 / 0.55 / 0.42 / 0.3 and outbreak chance ×0.9 / 0.85 / 0.75 / 0.65 / 0.55",
  "ระบบเตือนภัยล่วงหน้า (ปฏิทินดาราศาสตร์ → โทรเลข → วิทยุ → ดาวเทียมสื่อสาร): พายุ ×0.9 / 0.75 / 0.6 / 0.45 น้ำท่วม ×0.95 / 0.85 / 0.75 / 0.65 สึนามิ ×1 / 0.85 / 0.65 / 0.45":
    "Early warning (astronomical calendar → telegraph → radio → communication satellites): storms ×0.9 / 0.75 / 0.6 / 0.45, floods ×0.95 / 0.85 / 0.75 / 0.65, tsunamis ×1 / 0.85 / 0.65 / 0.45",
  "มาตรฐานอาคารต้านแผ่นดินไหว (ผังเมือง → คอนกรีต → คอมพิวเตอร์): แผ่นดินไหว ×0.85 / 0.6 / 0.35":
    "Earthquake building codes (city planning → concrete → computers): earthquakes ×0.85 / 0.6 / 0.35",
  "เครื่องป้องกันในพื้นที่: คันกั้นน้ำและทางผันน้ำ (ความเสี่ยงน้ำท่วม ≥ 30%) น้ำท่วม ×0.7 / 0.5 / 0.35 และลดโอกาสน้ำท่วมใหญ่ตามรากที่สอง ที่หลบพายุและกำแพงกันคลื่น (พื้นที่ติดทะเล) พายุ ×0.75 / 0.55 / 0.4 สึนามิ ×0.85 / 0.65 / 0.5 น้ำทะเลหนุน ×0.9 / 0.7 / 0.5 · คลองที่ขุดไว้ ×0.9 เขื่อน (นาระดับ 5) ×0.9 บาราย (ผังเมืองระดับ 2) ×0.95 ต่อน้ำท่วม":
    "Local defences: dikes and flood channels (flood risk ≥ 30%) floods ×0.7 / 0.5 / 0.35 and great-flood chance by the square root; storm shelters and sea walls (coastal areas) storms ×0.75 / 0.55 / 0.4, tsunamis ×0.85 / 0.65 / 0.5, sea-level rise ×0.9 / 0.7 / 0.5 · a dug canal ×0.9, dams (farms level 5) ×0.9, barays (city plan level 2) ×0.95 against floods",
  "ค่าใช้จ่าย: โครงการระดับ n = max(15/40/90/180/300, รายได้ต่อปี × 10/16/24/32/42) เครื่องป้องกันในพื้นที่ = max(8/25/70, รายได้ × 4/8/14 × (0.4 + สัดส่วนคนในพื้นที่)) ค่าดูแลต่อปี = รายได้ × (0.4% × ระดับโครงการรวม + 0.8% × ผลรวมของระดับเครื่องป้องกัน × สัดส่วนคนในพื้นที่นั้น) จ่ายไม่ไหวจะลดลงทีละระดับ":
    "Costs: programme level n = max(15/40/90/180/300, yearly income × 10/16/24/32/42); local defence = max(8/25/70, income × 4/8/14 × (0.4 + the area's share of people)); upkeep per year = income × (0.4% × total programme levels + 0.8% × sum of defence levels × that area's share of people); if unpaid, one level is lost at a time",
  "ภัยใหม่: น้ำหลากท่วมใหญ่ พายุใหญ่ แผ่นดินไหว (อาจมีสึนามิตาม) โอกาสต่อปี = ฐาน (0.012 / 0.010 / 0.006) × s/(1+s/2) × ตัวคูณภัย โดย s = ผลรวมความเสี่ยงยกกำลังสองของพื้นที่เรา คนตาย 3.5% / 3% / 5% × ความรุนแรง × ตัวคูณการเตรียมพร้อม (พื้นที่ข้างเคียง ×0.6)":
    "New disasters: great floods, great storms, earthquakes (sometimes with a tsunami). Chance per year = base (0.012 / 0.010 / 0.006) × s/(1+s/2) × disaster multiplier, where s = sum of squared risks of our areas; deaths 3.5% / 3% / 5% × severity × preparedness multiplier (neighbouring areas ×0.6)",
  "หลังภัยทุกชนิด (รวมฝนแล้ง โรคระบาด และภัยตามประวัติศาสตร์) มีเวลา 8 ปีให้ช่วยเหลือผู้ประสบภัยในพื้นที่: ทรัพย์ max(6, รายได้ × 2 × (0.5 + สัดส่วนคน)) ภักดี +8 ผู้คนกลับคืน +1% เสถียรภาพ +1":
    "After any disaster (including droughts, epidemics and historical disasters) there are 8 years to help the victims in each area: treasury max(6, income × 2 × (0.5 + share of people)), Loyalty +8, people return +1%, Stability +1",
});

GUIDE_MOD.push({
  id: "hazard",
  title: "ภัยธรรมชาติและการเตรียมรับมือ",
  body: [
    "ทุกพื้นที่มีระดับความเสี่ยง 0–95% ต่อภัยแต่ละชนิด คิดจากภูมิประเทศ ชื่อลุ่มน้ำ ความอุดมสมบูรณ์ ละติจูด-ลองจิจูด และการติดทะเล เช่น ที่ราบลุ่มแม่น้ำเสี่ยงน้ำท่วม ที่ราบสูงและทุ่งหญ้าเสี่ยงแล้ง ญี่ปุ่น ฟิลิปปินส์ สุมาตรา-ชวา ยูนนาน-เสฉวนอยู่แนวรอยเลื่อน ชายฝั่งทะเลจีนใต้และอ่าวเบงกอลเสี่ยงพายุ",
    "ภัยมาเป็นครั้งคราวและเตรียมไม่ทันเมื่อมาถึง: ความเสียหายจริง = ความเสียหายเดิม × ตัวคูณการเตรียมพร้อม (ต่ำสุด 0.2) ตัวคูณ = ผลคูณของโครงการระดับชาติ × เครื่องป้องกันในพื้นที่ ถ้าภัยไม่ระบุพื้นที่จะเฉลี่ยตามจำนวนคน × ความเสี่ยงของแต่ละพื้นที่",
    "คลังสำรองข้าวหลวง (ยุ้งฉาง → สถิติแห่งชาติ → ปฏิวัติเขียว): ความเสียหายจากแล้ง ×0.75 / 0.55 / 0.4 และโอกาสเกิดวิกฤตแล้ง ×1 / 0.85 / 0.7",
    "กักโรคและสาธารณสุข (หมอยา → อโรคยศาลา → วัคซีน → ยาปฏิชีวนะ → จีโนมิกส์): คนตายจากโรคระบาด ×0.85 / 0.72 / 0.55 / 0.42 / 0.3 และโอกาสระบาด ×0.9 / 0.85 / 0.75 / 0.65 / 0.55",
    "ระบบเตือนภัยล่วงหน้า (ปฏิทินดาราศาสตร์ → โทรเลข → วิทยุ → ดาวเทียมสื่อสาร): พายุ ×0.9 / 0.75 / 0.6 / 0.45 น้ำท่วม ×0.95 / 0.85 / 0.75 / 0.65 สึนามิ ×1 / 0.85 / 0.65 / 0.45",
    "มาตรฐานอาคารต้านแผ่นดินไหว (ผังเมือง → คอนกรีต → คอมพิวเตอร์): แผ่นดินไหว ×0.85 / 0.6 / 0.35",
    "เครื่องป้องกันในพื้นที่: คันกั้นน้ำและทางผันน้ำ (ความเสี่ยงน้ำท่วม ≥ 30%) น้ำท่วม ×0.7 / 0.5 / 0.35 และลดโอกาสน้ำท่วมใหญ่ตามรากที่สอง ที่หลบพายุและกำแพงกันคลื่น (พื้นที่ติดทะเล) พายุ ×0.75 / 0.55 / 0.4 สึนามิ ×0.85 / 0.65 / 0.5 น้ำทะเลหนุน ×0.9 / 0.7 / 0.5 · คลองที่ขุดไว้ ×0.9 เขื่อน (นาระดับ 5) ×0.9 บาราย (ผังเมืองระดับ 2) ×0.95 ต่อน้ำท่วม",
    "ค่าใช้จ่าย: โครงการระดับ n = max(15/40/90/180/300, รายได้ต่อปี × 10/16/24/32/42) เครื่องป้องกันในพื้นที่ = max(8/25/70, รายได้ × 4/8/14 × (0.4 + สัดส่วนคนในพื้นที่)) ค่าดูแลต่อปี = รายได้ × (0.4% × ระดับโครงการรวม + 0.8% × ผลรวมของระดับเครื่องป้องกัน × สัดส่วนคนในพื้นที่นั้น) จ่ายไม่ไหวจะลดลงทีละระดับ",
    "ภัยใหม่: น้ำหลากท่วมใหญ่ พายุใหญ่ แผ่นดินไหว (อาจมีสึนามิตาม) โอกาสต่อปี = ฐาน (0.012 / 0.010 / 0.006) × s/(1+s/2) × ตัวคูณภัย โดย s = ผลรวมความเสี่ยงยกกำลังสองของพื้นที่เรา คนตาย 3.5% / 3% / 5% × ความรุนแรง × ตัวคูณการเตรียมพร้อม (พื้นที่ข้างเคียง ×0.6)",
    "หลังภัยทุกชนิด (รวมฝนแล้ง โรคระบาด และภัยตามประวัติศาสตร์) มีเวลา 8 ปีให้ช่วยเหลือผู้ประสบภัยในพื้นที่: ทรัพย์ max(6, รายได้ × 2 × (0.5 + สัดส่วนคน)) ภักดี +8 ผู้คนกลับคืน +1% เสถียรภาพ +1",
  ],
});
