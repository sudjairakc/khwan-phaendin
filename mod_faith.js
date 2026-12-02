"use strict";
/* ============================================================
 * mod_faith: ศรัทธาข้ามแดน
 *  1. วัดหลวง / มหาวิหาร / มหาวิทยาลัยสงฆ์ ในเมืองของเรา: ลูกศิษย์ต่างแดนนำศาสนากลับบ้าน
 *  2. ปฏิรูปศาสนา (เปลี่ยนหลักคำสอน 1–2 ข้อ) และการแตกนิกาย (<key>_sect)
 *  3. ศาสนาคู่แข่ง: ไมตรีลดลง คำขาด และสงครามศาสนา (declareWar ของ warfare.js)
 *  4. การกดขี่ผู้นับถือของเราในต่างแดน
 *  5. ส่งครูภาษาและอักษร: P.fth.lang = {rid: share}, รัฐที่ใช้อักษรเราได้ไมตรี การค้า และความรู้
 * Builds on expansion.js (ourFaith, missionInfo, spreadFaithAbroad). Same-faith positive drift is expansion.js's; not repeated here.
 * State: S.player.fth (lazy). Deterministic (rng only).
 * ============================================================ */

function fth() {
  const P = S.player;
  if (!P.fth) P.fth = {};
  const F = P.fth;
  if (!F.temples) F.temples = [];
  if (!F.builds) F.builds = [];
  if (F.tension === undefined) F.tension = 0;
  if (!F.reformCd) F.reformCd = 0;
  if (!F.reforms) F.reforms = [];
  if (!F.sects) F.sects = {};
  if (!F.lang) F.lang = {};
  if (!F.adopt) F.adopt = {};
  if (!F.own) F.own = [];
  if (!F.persec) F.persec = [];
  if (!F.holy) F.holy = [];
  if (!F.stat) F.stat = { students: 0, schisms: 0, reforms: 0, persec: 0, ultimatums: 0, holywars: 0, teach: 0 };
  return F;
}
const fth_ui = { o1: "", i1: "", o2: "", i2: "" };
function fth_inc() { return typeof avgIncome === "function" && S.player.eco ? avgIncome() : 3; }
function fth_rivalFaith(faith) { const k = ourFaith(); return !!(k && faith && faith !== "phi" && faith !== k && !String(faith).startsWith(k + "_")); }
function fth_zeal(faith) {
  const R = DATA.RELIGIONS[faith]; if (!R) return 1;
  const d = R.doctrines || [];
  return (d.includes("monotheism") ? 1.4 : 1) * (d.includes("ahimsa") ? 0.6 : 1) * (d.includes("holywar") ? 1.6 : 1);
}
function fth_noWar(pid) { return typeof dipNoWar === "function" && S.player.dip ? dipNoWar(pid) : false; }
/* set one faith's share in a region; the difference comes from (or goes to) the other faiths proportionally, or to toKey */
function fth_setShare(r, key, nv, toKey) {
  nv = clamp(nv, 0, 1); const cur = r.rels[key] || 0, d = nv - cur;
  if (Math.abs(d) < 1e-9) return;
  if (d < 0 && toKey && toKey !== key) { r.rels[key] = nv; r.rels[toKey] = (r.rels[toKey] || 0) - d; normRels(r); return; }
  const others = Object.keys(r.rels).filter((x) => x !== key), os = others.reduce((a, x) => a + r.rels[x], 0);
  r.rels[key] = nv;
  if (os > 0) others.forEach((x) => { r.rels[x] = Math.max(0, r.rels[x] - d * (r.rels[x] / os)); });
  else if (d < 0) r.rels.phi = (r.rels.phi || 0) - d;
  normRels(r);
}

/* ---------- 1. great temples / religious universities ---------- */
function fth_templeName(y) { return y < 600 ? "วัดหลวง" : y < 1850 ? "มหาวิหาร" : "มหาวิทยาลัยสงฆ์"; }
function fth_activeTemples() { const F = fth(); return ourFaith() ? F.temples.filter((t) => S.regions[t.r] && S.regions[t.r].owner === "P") : []; }
function fth_missionBonus() { return Math.min(0.15, fth_activeTemples().length * 0.04); }
function fth_templeCap() { return clamp(1 + Math.floor(playerRegions().length / 5), 1, 8); }
function fth_templeInfo(rid) {
  const key = ourFaith(), r = S.regions[rid], P = S.player, F = fth();
  if (!key || !r || r.owner !== "P") return null;
  if (F.temples.some((t) => t.r === rid)) return null;
  const name = fth_templeName(S.year), building = F.builds.find((b) => b.r === rid);
  const cost = Math.round(Math.max(80, fth_inc() * 6)), infl = 10, years = 12;
  const share = r.rels[key] || 0, n = F.temples.length + F.builds.length, cap = fth_templeCap();
  let why = "";
  if (building) why = `กำลังสร้าง เสร็จ ${fmtYear(building.done)}`;
  else if (n >= cap) why = `สร้างได้ ${cap} แห่งตามขนาดอาณาจักร (มีเมืองมากขึ้นสร้างได้มากขึ้น)`;
  else if (share < 0.4) why = `ผู้นับถือ${P.religion.name}ที่นี่ยังน้อย (${pct(share)}% ต้อง 40%)`;
  else if (P.treasury < cost || P.influence < infl) why = "ทรัพย์หรืออิทธิพลไม่พอ";
  return { ok: !why, why, cost, infl, years, name };
}
function fth_buildTemple(rid) {
  const k = fth_templeInfo(rid), P = S.player, F = fth();
  if (!k || !k.ok) return { ok: false, blocked: true, msg: k ? k.why : "ทำไม่ได้" };
  P.treasury -= k.cost; P.influence -= k.infl;
  F.builds.push({ r: rid, done: S.year + k.years, name: k.name });
  const msg = `เริ่มสร้าง${k.name}ที่${REG[rid].name} เสร็จราว ${fmtYear(S.year + k.years)}`;
  log(msg, "info"); return { ok: true, msg };
}
function fth_templeTick(dt) {
  const F = fth(), P = S.player, key = ourFaith();
  for (const b of F.builds.slice()) {
    if (S.regions[b.r].owner !== "P") { F.builds = F.builds.filter((x) => x !== b); log(`การสร้าง${b.name}ที่${REG[b.r].name}ต้องหยุดลงเพราะเสียเมือง`, "bad"); continue; }
    if (S.year >= b.done) {
      F.builds = F.builds.filter((x) => x !== b); F.temples.push({ r: b.r, y: S.year, name: b.name });
      log(`${b.name}ที่${REG[b.r].name}สร้างเสร็จ ลูกศิษย์จากต่างแดนเริ่มมาเล่าเรียน`, "good");
      addDivergenceOnce("fth_temple", `${S.nation}ตั้ง${b.name}ที่${REG[b.r].name} เป็นที่เล่าเรียนของผู้คนจากต่างแดน`);
    }
  }
  for (const t of F.temples.slice()) if (S.regions[t.r].owner !== "P") { F.temples = F.temples.filter((x) => x !== t); log(`${t.name}ที่${REG[t.r].name}ตกไปพร้อมเมือง`, "bad"); }
  if (!key) return;
  const T = fth_activeTemples(), n = Math.min(T.length, 6); if (!n) return;
  P.influence = clamp(P.influence + 0.04 * n * dt, 0, 100);
  P.wisdom = clamp(P.wisdom + 0.015 * n * dt, 0, 100);
  // foreign students: regions within 3 steps of a temple + the courts of friendly / script-sharing states
  const seen = new Set(T.map((t) => t.r)), targets = new Set(); let front = T.map((t) => t.r);
  for (let s = 0; s < 3; s++) {
    const next = [];
    front.forEach((f) => MAP.adj[f].forEach((o) => { if (seen.has(o)) return; seen.add(o); next.push(o); if (S.regions[o].owner !== "P") targets.add(o); }));
    front = next;
  }
  for (const pid in S.polities) {
    const pol = S.polities[pid]; if (pid === "P" || !pol.alive || !pol.home) continue;
    if ((pol.rel >= 30 || F.adopt[pid]) && S.regions[pol.home] && S.regions[pol.home].owner === pid) targets.add(pol.home);
  }
  const rate = 0.004 * Math.sqrt(n);
  targets.forEach((id) => {
    const r = S.regions[id], pol = S.polities[r.owner]; if (!pol || !pol.alive) return;
    const cur = r.rels[key] || 0; if (cur >= 0.5) return;
    const add = (0.5 - cur) * rate * dt * (fth_rivalFaith(pol.faith) ? 0.4 : 1);
    fth_setShare(r, key, cur + add); F.stat.students += add;
  });
}
/* bonus to missionary odds (expansion.js): wrap once, keeps its result shape */
if (typeof missionInfo === "function" && !missionInfo.fth) {
  const fth_baseMissionInfo = missionInfo;
  missionInfo = function (rid) { const k = fth_baseMissionInfo(rid); if (k) k.p = clamp(k.p + fth_missionBonus(), 0.08, 0.95); return k; };
  missionInfo.fth = true;
}

/* ---------- 2. reform & schism ---------- */
function fth_reformInfo(pairs) {
  const P = S.player, R = P.religion, F = fth(); if (!R || R.base === "phi") return null;
  const ch = (pairs || []).filter((x) => x && (x[0] || x[1]));
  const next = R.doctrines.slice(); let bad = "";
  ch.forEach(([o, i]) => {
    if (o) { if (!next.includes(o)) bad = "เลือกหลักคำสอนซ้ำ"; else next.splice(next.indexOf(o), 1); }
    if (i) { if (next.includes(i) || !DATA.DOCTRINES[i]) bad = "เลือกหลักคำสอนซ้ำ"; else next.push(i); }
  });
  const cost = 10 + 6 * Math.max(1, ch.length), age = S.year - (R.since || S.year), d = derived();
  const p = clamp(0.65 + (P.factions.clergy.s - 50) / 150 + (d.obedience - 50) / 300 + (P.legit - 50) / 300 - 0.08 * Math.max(0, ch.length - 1) - Math.min(0.25, age / 1600), 0.1, 0.92);
  let why = "";
  if (F.reformCd > S.year) why = `ปฏิรูปได้อีกครั้ง ${fmtYear(F.reformCd)}`;
  else if (!ch.length) why = "เลือกหลักคำสอนที่จะเลิกหรือรับ";
  else if (ch.length > 2) why = "เปลี่ยนได้ครั้งละไม่เกิน 2 ข้อ";
  else if (bad) why = bad;
  else if (next.length < 2) why = "ต้องเหลือหลักคำสอนอย่างน้อย 2 ข้อ";
  else if (next.length > 4) why = "มีหลักคำสอนได้ไม่เกิน 4 ข้อ";
  else if (P.influence < cost) why = `อิทธิพลไม่พอ (${cost})`;
  return { ok: !why, why, cost, p, next, n: ch.length, pairs: ch, age };
}
function fth_reform(pairs, roll) {
  const k = fth_reformInfo(pairs), P = S.player, F = fth(), R = P.religion;
  if (!k || !k.ok) return { ok: false, why: k ? k.why : "ยังไม่มีศาสนาที่ปฏิรูปได้" };
  P.influence -= k.cost; F.reformCd = S.year + 25;
  if (roll >= k.p) {
    P.factions.clergy.s = clamp(P.factions.clergy.s - 8, 0, 100); P.legit = clamp(P.legit - 4, 0, 100);
    F.tension = clamp(F.tension + 25, 0, 100);
    const msg = `นักบวชไม่ยอมรับการปฏิรูป${R.name} ความขัดแย้งในวัดรุนแรงขึ้น`; log(msg, "bad"); return { ok: false, msg };
  }
  const cl = (x) => (x && DATA.DOCTRINES[x].fac.clergy) || 0;
  const dc = -4 * k.n + k.pairs.reduce((a, [o, i]) => a + cl(i) * 0.5 - cl(o) * 0.5, 0);
  R.doctrines = k.next; P.factions.clergy.s = clamp(P.factions.clergy.s + dc, 0, 100);
  F.tension = clamp(F.tension + 15 * k.n + (k.age > 300 ? 10 : 0), 0, 100);
  const last = k.pairs[k.pairs.length - 1]; F.last = { out: last[0] || null, in: last[1] || null };
  F.reforms.push({ y: S.year, out: k.pairs.map((x) => x[0]).filter(Boolean), in: k.pairs.map((x) => x[1]).filter(Boolean) }); if (F.reforms.length > 6) F.reforms.shift();
  F.stat.reforms++;
  addDivergenceOnce("fth_reform", `${S.nation}ปฏิรูป${R.name} หลักคำสอนเปลี่ยนไปจากเดิม`);
  const msg = `ปฏิรูป${R.name}สำเร็จ หลักคำสอนใหม่: ${R.doctrines.map((x) => DATA.DOCTRINES[x].name).join(", ")}`;
  log(msg, "gov"); return { ok: true, msg };
}
const FTH_SECT_NAMES = ["ป่า", "เมือง", "ดั้งเดิม", "ใหม่", "เหนือ", "ใต้", "แสงธรรม", "รากเดิม", "ฝั่งน้ำ", "ภูเขา"];
function fth_schismParams() {
  const P = S.player, R = P.religion, F = fth();
  let drop = null, add = null;
  if (F.last && F.last.in && F.last.out && R.doctrines.includes(F.last.in) && !R.doctrines.includes(F.last.out)) { drop = F.last.in; add = F.last.out; }
  else {
    drop = R.doctrines[Math.floor(rng() * R.doctrines.length)] || null;
    const pool = Object.keys(DATA.DOCTRINES).filter((x) => !R.doctrines.includes(x));
    add = pool[Math.floor(rng() * pool.length)] || null;
  }
  return { name: `${R.name}นิกาย${FTH_SECT_NAMES[Math.floor(rng() * FTH_SECT_NAMES.length)]}`, drop, add, key: R.key };
}
function fth_makeSect(name) {
  const P = S.player, F = fth(), key = P.religion.key, sk = key + "_sect";
  const fresh = !F.sects[sk];
  if (fresh) { F.sects[sk] = { name, y: S.year, parent: key }; RELIGION_NAMES[sk] = name; }
  const regs = playerRegions().filter((r) => r.id !== P.capital && (r.rels[key] || 0) > 0.1);
  let pick = regs.filter(() => rng() < 0.45); if (!pick.length && regs.length) pick = [regs[Math.floor(rng() * regs.length)]];
  if (!pick.length && S.regions[P.capital] && S.regions[P.capital].owner === "P") pick = [S.regions[P.capital]];
  pick.forEach((r) => { const cur = r.rels[key] || 0, mv = cur * (0.15 + rng() * 0.2); r.rels[key] = cur - mv; r.rels[sk] = (r.rels[sk] || 0) + mv; });
  return { sk, n: pick.length, name: F.sects[sk].name, fresh };
}
function fth_sectShare(sk) { let t = 0, a = 0; playerRegions().forEach((r) => { t += r.pop; a += r.pop * (r.rels[sk] || 0); }); return t ? a / t : 0; }
function fth_schismTick(dt, d) {
  const P = S.player, F = fth(), R = P.religion;
  // sects: a mild drag on stability while they last; the engine's own spread slowly folds them back
  for (const sk in F.sects) {
    let mx = 0; for (const id in S.regions) mx = Math.max(mx, S.regions[id].rels[sk] || 0);
    if (mx < 0.01) {
      const par = F.sects[sk].parent;
      for (const id in S.regions) { const r = S.regions[id]; if (r.rels[sk] !== undefined) { r.rels[par] = (r.rels[par] || 0) + r.rels[sk]; delete r.rels[sk]; normRels(r); } }
      log(`${F.sects[sk].name}กลืนกลับเข้ากับ${relName(par)}`, "info"); delete F.sects[sk]; continue;
    }
    const sh = fth_sectShare(sk);
    P.stab = clamp(P.stab - 0.25 * sh * dt * (R.doctrines.includes("tolerance") ? 0.5 : 1), 0, 100);
  }
  if (!R || R.base === "phi") { F.tension = Math.max(0, F.tension - 0.3 * dt); return; }
  const age = S.year - (R.since || S.year), large = d.nReg >= 6 && religionShare() >= 0.6, cs = P.factions.clergy.s;
  const grow = (age > 250 && large ? 0.1 : 0) + (cs < 35 ? (35 - cs) * 0.02 : 0);
  F.tension = clamp(F.tension + (grow > 0 ? grow : -0.3) * dt, 0, 100);
  if (F.tension >= 40 && !(S.cooldown.fth_schism > S.year) && !S.queue.some((e) => e.def === "fth_schism") && chance(0.02 + (F.tension - 40) / 1000, dt)) {
    S.cooldown.fth_schism = S.year + 50; queueEvent("fth_schism", fth_schismParams());
  }
}
EV.fth_schism = {
  title: (p) => `${p.name}แยกตัว`,
  body: (p) => `นักบวชกลุ่มหนึ่งไม่ยอมรับแนวทางของ${relName(p.key)} ประกาศตั้ง${p.name} ผู้คนในหลายเมืองเริ่มเลือกข้าง` + (p.add && p.drop ? " · " + `พวกเขาต้องการรับหลัก${DATA.DOCTRINES[p.add].name} และเลิกหลัก${DATA.DOCTRINES[p.drop].name}` : ""),
  choices: (p) => {
    const P = S.player, F = fth(), R = P.religion;
    if (R.key !== p.key) return [{ label: "เรื่องนี้จบไปแล้ว", hint: "ศาสนาหลักเปลี่ยนไปแล้ว", act: () => { F.tension = 0; return "ความขัดแย้งจางหายไป"; } }];
    const canEmbrace = p.drop && p.add && R.doctrines.includes(p.drop) && !R.doctrines.includes(p.add);
    return [
      { label: "ยอมให้ตั้งนิกายใหม่", hint: "ผู้นับถือบางเมืองแยกไปเป็นนิกาย · เสถียรภาพ −3 กลมเกลียว −2 นักบวช +4", act: () => {
        const s = fth_makeSect(p.name); F.tension = 0; F.stat.schisms++;
        addDivergenceOnce("fth_schism", `${relName(p.key)}แตกเป็นนิกาย เกิด${s.name}`);
        log(`${s.name}${s.fresh ? "ตั้งขึ้น" : "ขยายตัว"}ใน ${s.n} เมือง`, "gov");
        return fx({ stab: -3, cohesion: -2, fac: { clergy: 4 } }) + " · " + `${s.name}มีผู้นับถือใน ${s.n} เมือง`; } },
      { label: "ปราบปรามพวกนอกรีต", hint: "ชอบธรรม −5 เสถียรภาพ −6 · โอกาส 35% ที่เมืองหนึ่งจะลุกฮือ", act: () => {
        F.tension = F.tension * 0.5; let t = fx({ legit: -5, stab: -6, fac: { clergy: 3 } });
        if (rng() < 0.35) {
          const c = playerRegions().filter((r) => r.id !== P.capital && !(S.cooldown["rebel_" + r.id] > S.year)).sort((a, b) => a.loyalty - b.loyalty)[0];
          if (c) { S.cooldown["rebel_" + c.id] = S.year + 40; c.loyalty = Math.min(c.loyalty, 20); queueEvent("rebellion", { region: c.id }); t += " · " + `${REG[c.id].name}ลุกฮือ`; }
        }
        log(`ปราบปราม${p.name}`, "bad"); return t; } },
      { label: "รับแนวทางของพวกเขา", hint: canEmbrace ? `เลิก${DATA.DOCTRINES[p.drop].name} รับ${DATA.DOCTRINES[p.add].name} · นักบวช +6 ชอบธรรม −2` : "แนวทางนี้ใช้กับหลักคำสอนตอนนี้ไม่ได้แล้ว", disabled: !canEmbrace, act: () => {
        if (!(R.doctrines.includes(p.drop) && !R.doctrines.includes(p.add))) return "หลักคำสอนเปลี่ยนไปแล้ว";
        R.doctrines = R.doctrines.map((x) => (x === p.drop ? p.add : x)); F.tension = 0; F.last = null;
        log(`${R.name}รับแนวทางของ${p.name} หลักคำสอนใหม่: ${R.doctrines.map((x) => DATA.DOCTRINES[x].name).join(", ")}`, "gov");
        return fx({ legit: -2, fac: { clergy: 6 } }); } },
    ];
  },
};

/* ---------- 3. religious rivalry & holy war ---------- */
function fth_missionPressure() {
  const out = {};
  for (const k in S.cooldown) {
    if (!k.startsWith("miss_") || !(S.cooldown[k] > S.year)) continue;
    const r = S.regions[k.slice(5)]; if (r && r.owner !== "P") out[r.owner] = (out[r.owner] || 0) + 1;
  }
  return out;
}
function fth_neighbors() { const s = new Set(); playerRegions().forEach((r) => MAP.adj[r.id].forEach((o) => { const w = S.regions[o].owner; if (w !== "P") s.add(w); })); return s; }
function fth_rivals() { return Object.values(S.polities).filter((p) => p.id !== "P" && p.alive && fth_rivalFaith(p.faith)); }
function fth_rivalryTick(dt, d) {
  const key = ourFaith(), P = S.player, F = fth(); if (!key) return;
  const mp = fth_missionPressure(), tol = P.religion.doctrines.includes("tolerance") ? 0.5 : 1;
  for (const pid in S.polities) {
    const pol = S.polities[pid]; if (pid === "P" || !pol.alive || !fth_rivalFaith(pol.faith)) continue;
    const m = Math.min(3, mp[pid] || 0), floor = m ? -70 : -40;
    if (pol.rel > floor) pol.rel = Math.max(floor, pol.rel - (0.2 * tol + 0.2 * m) * dt);
  }
  if (S.cooldown.fth_holy > S.year || S.queue.some((e) => e.def === "fth_ultimatum")) return;
  const era = S.year > 1950 ? 0 : S.year > 1900 ? 0.25 : 1; if (!era) return;
  const ours = armyPower(d);
  for (const pid of fth_neighbors()) {
    const pol = S.polities[pid];
    if (!pol || !pol.alive || (pol.type !== "kingdom" && pol.type !== "empire") || pol.tag === "west" || !fth_rivalFaith(pol.faith) || pol.rel > -10) continue;
    if (atWarWith(pid) || fth_noWar(pid) || P.tributeTo === pid || pol.tributeTo === "P" || S.cooldown["fthw_" + pid] > S.year) continue;
    const pr = 0.005 * fth_zeal(pol.faith) * (pol.aggr || 0.3) * 2 * (1 + 0.5 * Math.min(3, mp[pid] || 0)) * (1 + Math.max(0, -pol.rel - 10) / 30) * era;
    if (!chance(pr, dt)) continue;
    if (polityPower(pid) < ours * 0.8) continue;
    S.cooldown.fth_holy = S.year + 30; S.cooldown["fthw_" + pid] = S.year + 60; F.stat.ultimatums++;
    queueEvent("fth_ultimatum", { pid, faith: pol.faith, pay: Math.round(Math.max(30, fth_inc() * 4)) });
    return;
  }
}
/* au26: why a religious ultimatum no longer stands */
function au26_ultWhy(pol, pid) {
  if (!pol || !pol.alive || !polityRegions(pid).length) return "รัฐนั้นไม่อยู่แล้ว";
  if (pol.tributeTo === "P") return `${pol.name}เป็นเมืองบริวารของเราแล้ว`;
  if (S.player.tributeTo === pid) return `เราเป็นเมืองขึ้นของ${pol.name}แล้ว`;
  if (!fth_rivalFaith(pol.faith)) return `${pol.name}นับถือศาสนาเดียวกับเราแล้ว`;
  return "สถานการณ์เปลี่ยนไปแล้ว";
}
function fth_holyNote(pid, how) { const F = fth(); F.holy.push({ y: S.year, pid, how }); if (F.holy.length > 6) F.holy.shift(); }
EV.fth_ultimatum = {
  title: (p) => `คำขาดจาก${S.polities[p.pid] ? S.polities[p.pid].name : "เพื่อนบ้าน"}`,
  body: (p) => `ราชทูต${S.polities[p.pid] ? S.polities[p.pid].name : ""}ผู้นับถือ${relName(p.faith)} กล่าวหาว่าธรรมทูต${S.player.religion.name}ของเรามาบ่อนทำลายศรัทธาของบ้านเขา ให้ถอนธรรมทูตหรือส่งเครื่องบรรณาการขอขมา มิฉะนั้นจะยกทัพมาในนามของศาสนา`,
  choices: (p) => {
    const P = S.player, pol = S.polities[p.pid];
    if (!pol || !pol.alive || atWarWith(p.pid) || !polityRegions(p.pid).length || pol.tributeTo === "P" || P.tributeTo === p.pid || !fth_rivalFaith(pol.faith))
      return [{ label: "เรื่องนี้จบไปแล้ว", hint: au26_ultWhy(pol, p.pid), act: () => "คำขาดไม่มีผลแล้ว" }];
    return [
      { label: "ถอนธรรมทูตออกจากแดนเขา", hint: "ส่งธรรมทูตไปเขาไม่ได้ 40 ปี · ไมตรี +12 นักบวช −6 ชอบธรรม −2", act: () => {
        polityRegions(p.pid).forEach((r) => { S.cooldown["miss_" + r.id] = S.year + 40; });
        pol.rel = clamp(pol.rel + 12, -100, 100); fth_holyNote(p.pid, "withdraw");
        return fx({ legit: -2, fac: { clergy: -6 } }) + " · " + "ถอนธรรมทูตแล้ว"; } },
      { label: "ส่งเครื่องบรรณาการขอขมา", hint: `ทรัพย์ −${p.pay} · ไมตรี +18 ชอบธรรม −3`, disabled: P.treasury < p.pay, act: () => {
        if (P.treasury < p.pay) return "ทรัพย์ไม่พอแล้ว";
        P.treasury -= p.pay; pol.rel = clamp(pol.rel + 18, -100, 100); fth_holyNote(p.pid, "pay");
        return fx({ legit: -3 }) + " · " + `ส่งบรรณาการ ${p.pay}`; } },
      { label: "ไม่ยอม ศรัทธาของเราไม่ต่อรอง", hint: `${pol.name}จะประกาศสงครามศาสนา · ชอบธรรม +2 กลมเกลียว +3 นักบวช +6`, act: () => {
        const w = declareWar(p.pid, p.pid);
        if (!w) return "สงครามไม่เกิด";
        const side = new Set([p.pid, ...w.co]); const t = playerRegions().find((r) => [...MAP.adj[r.id]].some((o) => side.has(S.regions[o].owner)));
        if (t) w.esieges.push({ r: t.id, prog: 0, y: S.year });
        fth().stat.holywars++; fth_holyNote(p.pid, "war");
        addDivergenceOnce("fth_holywar", `${pol.name}ประกาศสงครามศาสนากับ${S.nation}`);
        log(`${pol.name}ประกาศสงครามในนามของ${relName(p.faith)}`, "war");
        return fx({ legit: 2, cohesion: 3, fac: { clergy: 6 } }) + " · " + "เข้าสู่สงครามศาสนา"; } },
    ];
  },
};

/* ---------- 4. persecution of our believers abroad ---------- */
function fth_persecCandidates() {
  const key = ourFaith(), out = []; if (!key) return out;
  for (const id in S.regions) {
    const r = S.regions[id]; if (r.owner === "P" || (r.rels[key] || 0) < 0.25) continue;
    const pol = S.polities[r.owner]; if (!pol || !pol.alive || !fth_rivalFaith(pol.faith)) continue;
    out.push(id);
  }
  return out;
}
function fth_persecTick(dt) {
  const F = fth(); if (!ourFaith() || S.cooldown.fth_persec > S.year || S.queue.some((e) => e.def === "fth_persec")) return;
  for (const id of fth_persecCandidates()) {
    const r = S.regions[id], pol = S.polities[r.owner];
    if (S.cooldown["fthp_" + pol.id] > S.year) continue;
    if (!chance(0.003 * fth_zeal(pol.faith) * (pol.rel < 0 ? 1 + -pol.rel / 50 : 0.7), dt)) continue;
    S.cooldown.fth_persec = S.year + 20; S.cooldown["fthp_" + pol.id] = S.year + 35; F.stat.persec++;
    queueEvent("fth_persec", { region: id, pid: pol.id });
    return;
  }
}
function fth_persecNote(p, how) { const F = fth(); F.persec.push({ y: S.year, pid: p.pid, r: p.region, how }); if (F.persec.length > 6) F.persec.shift(); }
function fth_refugeTarget(rid) {
  const P = S.player; let best = null;
  MAP.adj[rid].forEach((o) => { const x = S.regions[o]; if (x.owner === "P" && (!best || x.pop > best.pop)) best = x; });
  return best || S.regions[P.capital];
}
EV.fth_persec = {
  title: (p) => `ผู้นับถือ${S.player.religion.name}ที่${regName(p.region)}ถูกกดขี่`,
  body: (p) => `${S.polities[p.pid] ? S.polities[p.pid].name : "เจ้าเมือง"}ผู้นับถือ${S.polities[p.pid] ? relName(S.polities[p.pid].faith) : "ศาสนาอื่น"} สั่งเผาศาสนสถานและบังคับให้ผู้นับถือ${S.player.religion.name}ที่${regName(p.region)}ละทิ้งศรัทธา พวกเขาส่งคนมาขอความช่วยเหลือจากเรา`,
  choices: (p) => {
    const P = S.player, key = ourFaith(), r = S.regions[p.region], pol = S.polities[p.pid];
    if (!key || !pol || !pol.alive || r.owner !== p.pid || (r.rels[key] || 0) < 0.05) return [{ label: "เรื่องนี้จบไปแล้ว", hint: "สถานการณ์เปลี่ยนไปแล้ว", act: () => "ไม่ต้องทำอะไรแล้ว" }];
    const share = r.rels[key] || 0, odds = clamp(0.35 + (armyPower() / (polityPower(p.pid) + 0.01) - 1) * 0.2 + P.legit / 400, 0.1, 0.85);
    const canWar = !atWarWith(p.pid) && !fth_noWar(p.pid) && P.tributeTo !== p.pid && pol.tributeTo !== "P" && (typeof cw !== "function" || cw().length < 3) && reachOf(p.region) !== null;
    const tgt = fth_refugeTarget(p.region), moved = Math.min(r.pop - 300, r.pop * share * 0.3);
    if (pol.tributeTo === "P") return [
      { label: "สั่งเมืองบริวารให้หยุด", hint: "ไมตรี −4 · ผู้นับถือที่นั่นปลอดภัย", act: () => { pol.rel = clamp(pol.rel - 4, -100, 100); fth_persecNote(p, "protect"); return `${pol.name}ยอมหยุดตามคำสั่ง ผู้นับถือที่${regName(p.region)}ปลอดภัย`; } },
      { label: "นิ่งเฉย", hint: "ผู้นับถือที่นั่นลดลงมาก · ชอบธรรม −3 นักบวช −6", act: () => { fth_setShare(r, key, (r.rels[key] || 0) * 0.6, pol.faith); fth_persecNote(p, "ignore"); return fx({ legit: -3, fac: { clergy: -6 } }); } },
    ];
    return [
      { label: "กดดันทางการทูต", hint: `อิทธิพล −8 · โอกาส ${pct(odds)}% ที่เขาจะยอมหยุด · ไมตรี −8`, disabled: P.influence < 8, act: () => {
        P.influence -= 8; fth_persecNote(p, "protect");
        if (rng() < odds) { pol.rel = clamp(pol.rel - 8, -100, 100); return `${pol.name}ยอมหยุดกดขี่ ผู้นับถือที่${regName(p.region)}ปลอดภัย`; }
        pol.rel = clamp(pol.rel - 12, -100, 100); fth_setShare(r, key, (r.rels[key] || 0) * 0.75, pol.faith);
        return `${pol.name}ไม่ฟัง ผู้นับถือที่${regName(p.region)}ลดลง`; } },
      { label: "ยกทัพไปปกป้อง", hint: canWar ? "ประกาศสงครามโดยมีเหตุอันชอบธรรม · ชอบธรรม +3 นักบวช +6" : "ประกาศสงครามกับเขาตอนนี้ไม่ได้", disabled: !canWar, act: () => {
        if (atWarWith(p.pid) || fth_noWar(p.pid)) return "ประกาศสงครามไม่ได้แล้ว";
        const w = declareWar(p.pid, "P"); fth_persecNote(p, "war");
        if (w && typeof siegeTargets === "function" && siegeTargets(w).includes(p.region)) startSiege(w, p.region);
        return fx({ legit: 3, fac: { clergy: 6 } }) + " · " + `ประกาศสงครามกับ${pol.name}เพื่อปกป้องผู้นับถือ`; } },
      { label: "เปิดรับผู้ลี้ภัย", hint: `ราว ${fmtPop(Math.max(0, moved))} คนย้ายมาอยู่${REG[tgt.id].name} · ไมตรี −4 กลมเกลียว −2`, disabled: moved < 100, act: () => {
        const m = Math.min(r.pop - 300, r.pop * (r.rels[key] || 0) * 0.3); if (m < 100) return "ไม่มีใครย้ายมาได้แล้ว";
        const src = r.rels[key] || 0, left = Math.max(0, (src * r.pop - m) / (r.pop - m));
        r.pop -= m; fth_setShare(r, key, left);
        const t = S.regions[tgt.id], tp = t.pop;
        for (const k in t.rels) t.rels[k] = (t.rels[k] * tp) / (tp + m);
        t.rels[key] = (t.rels[key] || 0) + m / (tp + m); normRels(t);
        mixEth(t, r.eth, m); t.pop += m; pol.rel = clamp(pol.rel - 4, -100, 100); fth_persecNote(p, "refuge");
        log(`ผู้ลี้ภัย${S.player.religion.name} ${fmtPop(m)} คนจาก${regName(p.region)}มาตั้งรกรากที่${REG[t.id].name}`, "info");
        return fx({ cohesion: -2 }) + " · " + `รับผู้ลี้ภัย ${fmtPop(m)} คน`; } },
      { label: "นิ่งเฉย", hint: "ผู้นับถือที่นั่นลดลงมาก · ชอบธรรม −3 นักบวช −6", act: () => {
        fth_setShare(r, key, (r.rels[key] || 0) * 0.6, pol.faith); fth_persecNote(p, "ignore");
        return fx({ legit: -3, fac: { clergy: -6 } }); } },
    ];
  },
};

/* ---------- 5. language & script export ---------- */
function fth_langOn() { return hasTech("script"); }
function fth_teachInfo(rid) {
  if (!fth_langOn()) return null;
  const P = S.player, F = fth(), r = S.regions[rid]; if (!r || r.owner === "P") return null;
  const pol = S.polities[r.owner]; if (!pol || !pol.alive) return null;
  const share = F.lang[rid] || 0, cd = S.cooldown["fthl_" + rid], cost = Math.round(Math.max(15, fth_inc() * 1.5)), infl = 4;
  const cap = S.regions[P.capital], sim = cap ? ethSim(r.eth, cap.eth) : 0;
  const pact = typeof hasTradePact === "function" && P.dip ? hasTradePact(pol.id) : false;
  const p = clamp(0.45 + sim * 0.25 + (pol.rel || 0) / 400 + Math.min(fth_activeTemples().length, 5) * 0.03 + (hasTech("printing") ? 0.08 : 0) + (F.adopt[pol.id] ? 0.1 : 0) + (pact ? 0.08 : 0), 0.08, 0.9);
  let why = "";
  if (reachOf(rid) === null) why = "ยังไม่มีทางติดต่อ (ต้องมีพรมแดนหรือเส้นทางเรือ)";
  else if (share >= 0.9) why = "ใช้อักษรของเรากันทั่วเมืองแล้ว";
  else if (cd > S.year) why = `ส่งได้อีกครั้ง ${fmtYear(cd)}`;
  else if (P.treasury < cost || P.influence < infl) why = "ทรัพย์หรืออิทธิพลไม่พอ";
  return { ok: !why, why, p, cost, infl, share, pol };
}
function fth_teach(rid) {
  const k = fth_teachInfo(rid), P = S.player, F = fth();
  if (!k || !k.ok) return { ok: false, blocked: true, msg: k ? k.why : "ทำไม่ได้" };
  P.treasury -= k.cost; P.influence -= k.infl; S.cooldown["fthl_" + rid] = S.year + 6; F.stat.teach++;
  const place = REG[rid].name;
  if (rng() < k.p) {
    const nv = Math.min(0.95, k.share + 0.15 + rng() * 0.1); F.lang[rid] = nv;
    k.pol.rel = clamp(k.pol.rel + 2, -100, 100);
    addDivergenceOnce("fth_teach", `ครูจาก${S.nation}เริ่มสอนภาษาและอักษรของเราในต่างแดน`);
    const msg = `ครูของเราสอนอักษรที่${place}ได้ผล ผู้ใช้อักษรเรา ${pct(nv)}%`; log(msg, "good"); return { ok: true, msg };
  }
  k.pol.rel = clamp(k.pol.rel - 3, -100, 100);
  const msg = `${k.pol.name}ไม่ต้อนรับครูของเราที่${place}`; log(msg, "bad"); return { ok: false, msg };
}
function fth_adopters() { const F = fth(); return Object.keys(F.adopt).filter((pid) => S.polities[pid] && S.polities[pid].alive); }
function fth_langTick(dt, d) {
  const F = fth(), P = S.player, L = F.lang;
  const nowOwn = playerRegions().map((r) => r.id), nowSet = new Set(nowOwn);
  const on = fth_langOn();
  if (on) F.own.forEach((id) => { if (!nowSet.has(id) && S.regions[id] && S.regions[id].owner !== "P") L[id] = Math.max(L[id] || 0, 0.85); });
  F.own = nowOwn;
  for (const id in L) if (S.regions[id].owner === "P") delete L[id];
  if (!on) return;
  const pacts = typeof hasTradePact === "function" && P.dip;
  const mult = 0.0015 * (1 + P.wisdom / 100) * (1 + 0.1 * Math.min(fth_activeTemples().length, 6)) * (1 + P.trade / 200) * (hasTech("printing") ? 1.3 : 1);
  const tot = {}, sh = {};
  for (const id in S.regions) {
    const r = S.regions[id]; if (r.owner === "P") continue;
    const pol = S.polities[r.owner]; if (!pol || !pol.alive) continue;
    let src = 0; MAP.adj[id].forEach((o) => { const x = S.regions[o]; src = Math.max(src, x.owner === "P" ? 0.8 : L[o] || 0); });
    const pact = pacts && hasTradePact(r.owner);
    if (pact) src = Math.max(src, 0.4);
    const cur = L[id] || 0, tgt = src * 0.85;
    let nv = cur;
    if (src >= 0.3 && cur < tgt) nv = cur + (tgt - cur) * Math.min(0.5, mult * (pact ? 1.6 : 1) * dt);
    else if (cur > tgt + 0.05) nv = cur - (cur - tgt) * 0.003 * dt;
    if (nv >= 0.005) L[id] = Math.round(nv * 10000) / 10000; else delete L[id];
    tot[r.owner] = (tot[r.owner] || 0) + r.pop; sh[r.owner] = (sh[r.owner] || 0) + r.pop * (L[id] || 0);
  }
  for (const pid in F.adopt) if (!S.polities[pid] || !S.polities[pid].alive) delete F.adopt[pid];
  for (const pid in tot) {
    const pol = S.polities[pid], s = sh[pid] / tot[pid];
    if (!F.adopt[pid] && s >= 0.5) {
      F.adopt[pid] = S.year; pol.rel = clamp(pol.rel + 10, -100, 100);
      log(`${pol.name}รับอักษรของ${S.nation}มาใช้ ไมตรี +10`, "good");
      addDivergenceOnce("fth_script", `${pol.name}เป็นรัฐแรกที่ใช้อักษรของ${S.nation}`);
    } else if (F.adopt[pid] && s < 0.35) { delete F.adopt[pid]; log(`${pol.name}เลิกใช้อักษรของ${S.nation}`, "info"); }
  }
  const ad = fth_adopters(), n = Math.min(ad.length, 5); if (!n) return;
  ad.forEach((pid) => { const pol = S.polities[pid]; if (pol.rel < 50) pol.rel = Math.min(50, pol.rel + 0.3 * dt); });
  P.trade = clamp(P.trade + 0.08 * n * dt, 0, 100);
  applyKnowledge(knowledgePerYear(d) * 0.03 * n * dt);
}
function fth_langSummary() {
  const F = fth(); let towns = 0; for (const id in F.lang) if (F.lang[id] >= 0.3) towns++;
  const ad = fth_adopters(), n = Math.min(ad.length, 5);
  return { towns, states: ad.map((pid) => S.polities[pid].name), trade: Math.round(0.08 * n / 0.045), know: 3 * n };
}

/* ---------- pane (religion tab) ---------- */
/* v1.26: pick up to two doctrines to drop and up to two to take (chips instead of four dropdowns) */
function fth_doctrinePick(fields, opts, label, icon) {
  const cur = fields.map((f) => fth_ui[f]).filter(Boolean);
  return pickChips({ multi: true, label, cls: "sm", value: cur, onChange: (v) => { const k = v.slice(-2); fields.forEach((f, i) => { fth_ui[f] = k[i] || ""; }); renderAll(); },
    items: opts.map((k) => { const D = DATA.DOCTRINES[k]; return { v: k, icon, t: D.name, stats: Object.entries(D.mods || {}).map(([mk, mv]) => { const tx = modsText({ [mk]: mv }); return tx ? pkStat("", 0, tx) : null; }).concat(D.phi ? [pkStat("ใกล้ความเชื่อผี", D.phi, String(D.phi))] : []) }; }) });
}
function fth_pane() {
  const P = S.player, F = fth(), key = ourFaith(), R = P.religion, out = [];
  if (key) {
    const T = fth_activeTemples(), nm = fth_templeName(S.year);
    out.push(el("div", { class: "card" },
      el("div", { class: "row between" }, el("b", { text: "ศูนย์ศึกษาศาสนา" }), tag(`${T.length} แห่ง`, T.length ? "good" : "")),
      el("div", { class: "small muted", text: `สร้าง${nm}ได้ที่หน้าเมืองของเรา ลูกศิษย์ต่างแดนมาเรียนแล้วนำ${R.name}กลับบ้าน` }),
      ...T.map((t) => el("div", { class: "small", text: `${t.name}${REG[t.r].name} (ตั้งแต่ ${fmtYear(t.y)})` })),
      ...F.builds.map((b) => el("div", { class: "small muted", text: `กำลังสร้าง${b.name}ที่${REG[b.r].name} เสร็จ ${fmtYear(b.done)}` })),
      T.length ? el("div", { class: "small", text: `ธรรมทูต +${pct(fth_missionBonus())}% · อิทธิพล +${(0.04 * Math.min(T.length, 6)).toFixed(2)}/ปี · ปัญญา +${(0.015 * Math.min(T.length, 6)).toFixed(2)}/ปี` }) : null));
  }
  if (R && R.base !== "phi") {
    const pairs = [[fth_ui.o1, fth_ui.i1], [fth_ui.o2, fth_ui.i2]], k = fth_reformInfo(pairs);
    const others = Object.keys(DATA.DOCTRINES).filter((x) => !R.doctrines.includes(x));
    out.push(el("div", { class: "card" },
      el("div", { class: "row between" }, el("b", { text: "ปฏิรูปศาสนา" }), tag(`ความขัดแย้งในวัด ${Math.round(F.tension)}`, F.tension >= 40 ? "warn" : "")),
      el("div", { class: "small muted", text: `เปลี่ยนหลักคำสอนได้ครั้งละ 1–2 ข้อ นักบวชอาจไม่พอใจ ความขัดแย้งถึง 40 อาจแตกนิกาย` }),
      el("div", { class: "small", style: "margin-top:6px", text: "เลิกหลักคำสอน (เลือกได้ไม่เกิน 2)" }), fth_doctrinePick(["o1", "o2"], R.doctrines, "หลักคำสอนที่จะเลิก", "➖"),
      el("div", { class: "small", text: "รับหลักคำสอนใหม่ (เลือกได้ไม่เกิน 2)" }), fth_doctrinePick(["i1", "i2"], others, "หลักคำสอนที่จะรับ", "➕"),
      el("div", { class: "row between", style: "margin-top:6px" },
        tag(k.ok ? `อิทธิพล ${k.cost} · โอกาส ${pct(k.p)}%` : k.why, k.ok ? "gold" : ""),
        el("button", { class: "btn sm", disabled: !k.ok || null, title: k.why || "", onclick: () => {
          const r = fth_reform(pairs, rng()); fth_ui.o1 = fth_ui.i1 = fth_ui.o2 = fth_ui.i2 = "";
          queueToast(r.msg || r.why); flushToasts(); renderAll(); } }, "ปฏิรูป"))));
  }
  const sk = Object.keys(F.sects);
  if (sk.length) out.push(el("div", { class: "card" },
    el("div", { class: "row between" }, el("b", { text: "นิกาย" }), tag(`${sk.length} นิกาย`, "warn")),
    el("div", { class: "small muted", text: "นิกายทำให้เสถียรภาพลดลงเล็กน้อย และค่อย ๆ กลืนกลับเมื่อศาสนาหลักเติบโต" }),
    ...sk.map((s) => el("div", { class: "small", text: `${F.sects[s].name} (ตั้งแต่ ${fmtYear(F.sects[s].y)}) ผู้นับถือในแดนเรา ${pct(fth_sectShare(s))}%` }))));
  if (key) {
    const rv = fth_rivals().filter((p) => p.rel < 0).sort((a, b) => a.rel - b.rel), cand = fth_persecCandidates();
    const howP = { protect: "กดดัน", war: "ยกทัพ", refuge: "รับผู้ลี้ภัย", ignore: "นิ่งเฉย" }, howH = { withdraw: "ถอนธรรมทูต", pay: "ส่งบรรณาการ", war: "สงคราม" };
    out.push(el("div", { class: "card" },
      el("div", { class: "row between" }, el("b", { text: "ศาสนาคู่แข่ง" }), tag(cand.length ? `ชุมชนเสี่ยงถูกกดขี่ ${cand.length} เมือง` : "ไม่มีชุมชนเสี่ยง", cand.length ? "warn" : "good")),
      el("div", { class: "small muted", text: "รัฐที่นับถือศาสนาอื่นไม่ไว้ใจเรา ยิ่งส่งธรรมทูตไปยิ่งไม่พอใจ" }),
      rv.length ? el("div", { class: "small", text: rv.slice(0, 4).map((p) => `${p.name} (${relName(p.faith)}) ไมตรี ${Math.round(p.rel)}`).join(" · ") } ) : null,
      ...F.persec.slice(-3).map((x) => el("div", { class: "small muted", text: `${fmtYear(x.y)} กดขี่ที่${REG[x.r].name}: ${howP[x.how] || x.how}` })),
      ...F.holy.slice(-3).map((x) => el("div", { class: "small muted", text: `${fmtYear(x.y)} คำขาดจาก${S.polities[x.pid] ? S.polities[x.pid].name : "?"}: ${howH[x.how] || x.how}` }))));
  }
  if (fth_langOn()) {
    const L = fth_langSummary();
    out.push(el("div", { class: "card" },
      el("div", { class: "row between" }, el("b", { text: "ภาษาและอักษรของเรา" }), tag(`${L.towns} เมืองต่างแดน`, L.towns ? "gold" : "")),
      el("div", { class: "small muted", text: "ส่งครูได้ที่หน้าเมืองต่างแดน อักษรยังแพร่ไปเองตามพรมแดน การค้า และศูนย์ศึกษาศาสนา" }),
      el("div", { class: "small", text: L.states.length ? `รัฐที่ใช้อักษรเรา: ${L.states.join(", ")}` : "ยังไม่มีรัฐใดใช้อักษรเรา (ต้องใช้กันเกินครึ่งของประชากร)" }),
      L.states.length ? el("div", { class: "small", text: `การค้า +${L.trade} · ความรู้ +${L.know}% · ไมตรีกับรัฐเหล่านั้นเพิ่มขึ้นเรื่อย ๆ` }) : null));
  }
  return out;
}

/* ---------- register ---------- */
MODS.push({
  id: "faith",
  tick(dt, d) {
    fth();
    fth_templeTick(dt);
    fth_schismTick(dt, d);
    fth_rivalryTick(dt, d);
    fth_persecTick(dt);
    fth_langTick(dt, d);
  },
  ownActions(rid) {
    const k = fth_templeInfo(rid); if (!k) return [];
    return [{ id: "fth_temple", label: `สร้าง${k.name}`, cost: `ทรัพย์ ${k.cost} อิทธิพล ${k.infl}`, ok: k.ok, hint: k.why || `ใช้เวลา ${k.years} ปี · ลูกศิษย์ต่างแดนนำศาสนากลับบ้าน ธรรมทูตได้ผลขึ้น อิทธิพลและปัญญาเพิ่ม` }];
  },
  regionActions(rid) {
    const k = fth_teachInfo(rid); if (!k) return [];
    return [{ id: "fth_teach", label: "ส่งครูภาษาและอักษร", cost: `ทรัพย์ ${k.cost} อิทธิพล ${k.infl}`, ok: k.ok, odds: k.p, hint: k.why || `ใช้อักษรของเรา ${pct(k.share)}% · สำเร็จ +15–25% · ใช้กันเกินครึ่งทั้งรัฐ เขาจะรับอักษรเรา` }];
  },
  doAction(rid, act) {
    if (act === "fth_temple") return fth_buildTemple(rid);
    if (act === "fth_teach") return fth_teach(rid);
    return null;
  },
  pane(tab) { return tab === "religion" ? fth_pane() : []; },
  load() {
    const F = fth();
    for (const sk in F.sects) if (!RELIGION_NAMES[sk]) RELIGION_NAMES[sk] = F.sects[sk].name;
  },
  fuzz(r) { for (let i = 0; i < 3; i++) fth_fuzzOnce(r); },
});
function fth_fuzzOnce(r) {
    const P = S.player, F = fth(), mine = playerRegions(); if (!mine.length) return;
    const k = r();
    if (P.religion.base === "phi") {
      if (!(P.relCooldown > S.year) && k < 0.3) { P.influence += 20; applyReligion({ base: "custom", name: "ลัทธิทดสอบ", doctrines: Object.keys(DATA.DOCTRINES).slice(0, 3), syncretic: true }, 0.01); }
      else if (k > 0.6) { const ts = Object.keys(S.regions).filter((id) => { const t = fth_teachInfo(id); return t && t.ok; }); if (ts.length) { P.treasury += 50; P.influence += 5; doAction(ts[Math.floor(r() * ts.length)], "fth_teach", {}); } }
      return;
    }
    if (k < 0.2) { // temple
      const x = mine[Math.floor(r() * mine.length)]; P.treasury += Math.max(100, fth_inc() * 7); P.influence += 12;
      if (fth_templeInfo(x.id) && fth_templeInfo(x.id).ok) doAction(x.id, "fth_temple", {});
    } else if (k < 0.35) { // reform
      const R = P.religion, others = Object.keys(DATA.DOCTRINES).filter((x) => !R.doctrines.includes(x));
      const o = R.doctrines[Math.floor(r() * R.doctrines.length)], i = others[Math.floor(r() * others.length)];
      const pairs = r() < 0.5 ? [[o, i]] : [[o, i], [null, others.filter((x) => x !== i)[0]]];
      P.influence += 25; F.reformCd = 0; fth_reform(pairs, r());
    } else if (k < 0.45) { F.tension = clamp(F.tension + 45, 0, 100); delete S.cooldown.fth_schism; }
    else if (k < 0.65) { // teachers
      const ts = Object.keys(S.regions).filter((id) => { const t = fth_teachInfo(id); return t && t.ok; });
      if (ts.length) { P.treasury += Math.max(50, fth_inc() * 2); P.influence += 5; doAction(ts[Math.floor(r() * ts.length)], "fth_teach", {}); }
    } else if (k < 0.8) { // persecution
      let c = fth_persecCandidates();
      if (!c.length) { const rv = fth_rivals(); if (rv.length) { const rg = polityRegions(rv[Math.floor(r() * rv.length)].id); if (rg.length) { fth_setShare(rg[0], ourFaith(), 0.3); c = [rg[0].id]; } } }
      if (c.length && !S.queue.some((e) => e.def === "fth_persec")) { const id = c[Math.floor(r() * c.length)]; queueEvent("fth_persec", { region: id, pid: S.regions[id].owner }); }
    } else if (k < 0.92) { // ultimatum from a rival neighbour
      let nb = [...fth_neighbors()].filter((pid) => S.polities[pid] && S.polities[pid].alive && fth_rivalFaith(S.polities[pid].faith) && !atWarWith(pid));
      if (!nb.length) nb = fth_rivals().filter((p) => !atWarWith(p.id)).map((p) => p.id);
      if (nb.length && !S.queue.some((e) => e.def === "fth_ultimatum")) { const pid = nb[Math.floor(r() * nb.length)]; queueEvent("fth_ultimatum", { pid, faith: S.polities[pid].faith, pay: Math.round(Math.max(30, fth_inc() * 4)) }); }
    } else { // pane-only helpers
      fth_langSummary(); fth_reformInfo([[fth_ui.o1, fth_ui.i1]]); fth_rivals();
    }
}

/* ---------- guide ---------- */
GUIDE_MOD.push(
  { id: "fth_temples", title: "วัดหลวง มหาวิหาร และมหาวิทยาลัยสงฆ์", body: [
    "สร้างได้ที่หน้าเมืองของเรา เมื่อมีศาสนาที่ไม่ใช่ผี และผู้นับถือในเมืองนั้น 40% ขึ้นไป ชื่อตามยุค: ก่อน ค.ศ. 600 วัดหลวง · ถึง 1850 มหาวิหาร · หลังจากนั้นมหาวิทยาลัยสงฆ์",
    "ค่าสร้าง = ทรัพย์ max(80, รายได้ต่อปี × 6) + อิทธิพล 10 ใช้เวลา 12 ปี สร้างได้ 1 + จำนวนเมือง/5 แห่ง (ไม่เกิน 8) เมืองละแห่ง",
    "ลูกศิษย์ต่างแดน: เมืองต่างแดนในระยะ 3 ก้าวจากศูนย์ศึกษา และเมืองหลวงของรัฐที่ไมตรี 30+ หรือใช้อักษรเรา ผู้นับถือเพิ่ม (50% − ปัจจุบัน) × 0.004 × √n ต่อปี (รัฐศาสนาอื่น ×0.4)",
    "ธรรมทูตได้โอกาส +4% ต่อแห่ง (ไม่เกิน +15%) · อิทธิพล +0.04 และปัญญา +0.015 ต่อแห่งต่อปี (นับไม่เกิน 6 แห่ง) · เสียเมืองก็เสียศูนย์ศึกษา"] },
  { id: "fth_reform", title: "ปฏิรูปศาสนาและการแตกนิกาย", body: [
    "ปฏิรูป: เลิกหรือรับหลักคำสอนครั้งละ 1–2 ข้อ (ต้องเหลือ 2–4 ข้อ) อิทธิพล 10 + 6 × จำนวนที่เปลี่ยน ทำได้ทุก 25 ปี",
    "โอกาส = 0.65 + (พอใจนักบวช − 50)/150 + (เชื่อฟัง − 50)/300 + (ชอบธรรม − 50)/300 − 0.08 ถ้าเปลี่ยน 2 ข้อ − min(0.25, อายุศาสนา/1600)",
    "สำเร็จ: นักบวช −4 ต่อข้อ ± ผลของหลักคำสอนต่อนักบวช ความขัดแย้งในวัด +15 ต่อข้อ (+10 ถ้าศาสนาอายุเกิน 300 ปี) · ล้มเหลว: นักบวช −8 ชอบธรรม −4 ความขัดแย้ง +25",
    "ความขัดแย้งเพิ่ม 0.1/ปี เมื่อศาสนาเก่ากว่า 250 ปีและใหญ่ (6 เมืองขึ้นไป ผู้นับถือ 60%+) และ (35 − พอใจนักบวช) × 0.02/ปี เมื่อนักบวชไม่พอใจ ไม่เช่นนั้นลด 0.3/ปี",
    "ความขัดแย้ง 40+ : โอกาสแตกนิกาย 2% + (ความขัดแย้ง − 40)/1000 ต่อปี เว้นอย่างน้อย 50 ปี เลือกยอมให้ตั้งนิกาย ปราบปราม (35% มีเมืองลุกฮือ) หรือรับแนวทางของเขา",
    "นิกายแบ่งผู้นับถือ 15–35% ในบางเมือง เสถียรภาพ −0.25 × สัดส่วนนิกาย ต่อปี (ขันติธรรมลดครึ่ง) แล้วค่อย ๆ กลืนกลับเมื่อศาสนาหลักเติบโต"] },
  { id: "fth_rivalry", title: "ศาสนาคู่แข่ง สงครามศาสนา และการกดขี่", body: [
    "รัฐที่นับถือศาสนาจัดตั้งอื่น (ไม่ใช่ผี) ไมตรีลด 0.2/ปี (ขันติธรรมครึ่งเดียว) ถึง −40 และอีก 0.2/ปีต่อเมืองที่เราเพิ่งส่งธรรมทูตไป (ไม่เกิน 3 เมือง) ถึง −70 รัฐศาสนาเดียวกันได้ไมตรีเพิ่มตามระบบธรรมทูตเดิม",
    "คำขาด: อาณาจักรหรือจักรวรรดิเพื่อนบ้านศาสนาอื่น (ไม่นับมหาอำนาจตะวันตก) ที่ไมตรี −10 หรือต่ำกว่า และทัพอย่างน้อย 0.8 เท่าของเรา โอกาส 0.005 × ความเคร่ง × ความก้าวร้าว × 2 × (1 + 0.5 × ธรรมทูตที่ส่งไป) × (1 + (−ไมตรี − 10)/30) ต่อปี (หลัง ค.ศ. 1900 ×0.25 หลัง 1950 ไม่มี) เว้น 30 ปี",
    "ความเคร่ง: พระเจ้าองค์เดียว ×1.4 · อหิงสา ×0.6 · สงครามศักดิ์สิทธิ์ ×1.6 · เลือกถอนธรรมทูต (ส่งไม่ได้ 40 ปี) ส่งบรรณาการ (รายได้ × 4) หรือไม่ยอมแล้วเขาประกาศสงคราม",
    "การกดขี่: เมืองต่างแดนที่มีผู้นับถือเรา 25%+ ใต้ผู้ปกครองศาสนาอื่น โอกาส 0.003 × ความเคร่ง × (1 + ไมตรีติดลบ/50) ต่อปี เว้น 20 ปี",
    "ทางเลือก: กดดันทางการทูต (อิทธิพล 8) · ยกทัพไปปกป้อง (ชอบธรรม +3) · เปิดรับผู้ลี้ภัย (ผู้นับถือ 30% ย้ายมาเมืองชายแดนของเรา) · นิ่งเฉย (ผู้นับถือเหลือ 60% ชอบธรรม −3 นักบวช −6)"] },
  { id: "fth_script", title: "ส่งครูภาษาและอักษร", body: [
    "ต้องมีวิทยาการตัวอักษร ส่งครูได้ที่หน้าเมืองต่างแดน ทรัพย์ max(15, รายได้ × 1.5) อิทธิพล 4 เว้น 6 ปี สำเร็จได้ผู้ใช้อักษรเรา +15–25%",
    "โอกาส = 0.45 + ความคล้ายทางวัฒนธรรม × 0.25 + ไมตรี/400 + 0.03 ต่อศูนย์ศึกษา + 0.08 ถ้ามีการพิมพ์ + 0.1 ถ้ารัฐนั้นใช้อักษรเราแล้ว + 0.08 ถ้ามีสัญญาการค้า",
    "แพร่เอง: เมืองที่ติดพรมแดนเรา (ต้นทาง 0.8) หรือเมืองที่ใช้อักษรเรา 30%+ เข้าหา 85% ของต้นทาง ที่อัตรา 0.0015 × (1 + ปัญญา/100) × (1 + 0.1 × ศูนย์ศึกษา) × (1 + การค้า/200) ต่อปี สัญญาการค้า ×1.6 และต้นทางอย่างน้อย 0.4",
    "รัฐที่ประชากรเกินครึ่งใช้อักษรเรา รับอักษรเรา: ไมตรี +10 แล้วค่อย ๆ ขึ้นถึง 50 · การค้า +0.08 ต่อรัฐต่อปี (ราว +2) · ความรู้ +3% ต่อรัฐ (ไม่เกิน 5 รัฐ) · ต่ำกว่า 35% จะเลิกใช้",
    "เมืองที่เราเสียไปยังใช้อักษรเรา 85%"] },
);

/* ---------- English ---------- */
Object.assign(I18N_MOD, {
  "รัฐนั้นไม่อยู่แล้ว": "That state no longer exists",
  "${…}เป็นเมืองบริวารของเราแล้ว": "{1} is now our vassal",
  "เราเป็นเมืองขึ้นของ${…}แล้ว": "We are now a tributary of {1}",
  "${…}นับถือศาสนาเดียวกับเราแล้ว": "{1} now shares our faith",
  "สั่งเมืองบริวารให้หยุด": "Order our vassal to stop",
  "ไมตรี −4 · ผู้นับถือที่นั่นปลอดภัย": "Relations −4 · the believers there are safe",
  "${…}ยอมหยุดตามคำสั่ง ผู้นับถือที่${…}ปลอดภัย": "{1} obeys and stops; the believers in {2} are safe",
  "วัดหลวง": "Royal Temple",
  "มหาวิหาร": "Great Monastery",
  "มหาวิทยาลัยสงฆ์": "Monastic University",
  "กำลังสร้าง เสร็จ ${…}": "Under construction, done {1}",
  "สร้างได้ ${…} แห่งตามขนาดอาณาจักร (มีเมืองมากขึ้นสร้างได้มากขึ้น)": "Realm size allows {1} (more cities allow more)",
  "ผู้นับถือ${…}ที่นี่ยังน้อย (${…}% ต้อง 40%)": "Too few followers of {1} here ({2}%, need 40%)",
  "ทรัพย์หรืออิทธิพลไม่พอ": "Not enough treasury or influence",
  "ทำไม่ได้": "Not possible",
  "เริ่มสร้าง${…}ที่${…} เสร็จราว ${…}": "Began building a {1} at {2}, done around {3}",
  "การสร้าง${…}ที่${…}ต้องหยุดลงเพราะเสียเมือง": "Work on the {1} at {2} stopped: the city was lost",
  "${…}ที่${…}สร้างเสร็จ ลูกศิษย์จากต่างแดนเริ่มมาเล่าเรียน": "The {1} at {2} is finished; students from abroad begin to arrive",
  "${…}ตั้ง${…}ที่${…} เป็นที่เล่าเรียนของผู้คนจากต่างแดน": "{1} founded a {2} at {3}, a place of study for people from abroad",
  "${…}ที่${…}ตกไปพร้อมเมือง": "The {1} at {2} fell with the city",
  "เลือกหลักคำสอนซ้ำ": "Duplicate doctrine chosen",
  "ปฏิรูปได้อีกครั้ง ${…}": "Can reform again {1}",
  "เลือกหลักคำสอนที่จะเลิกหรือรับ": "Choose doctrines to drop or adopt",
  "เปลี่ยนได้ครั้งละไม่เกิน 2 ข้อ": "At most 2 changes at a time",
  "ต้องเหลือหลักคำสอนอย่างน้อย 2 ข้อ": "At least 2 doctrines must remain",
  "มีหลักคำสอนได้ไม่เกิน 4 ข้อ": "At most 4 doctrines",
  "อิทธิพลไม่พอ (${…})": "Not enough influence ({1})",
  "ยังไม่มีศาสนาที่ปฏิรูปได้": "No religion to reform yet",
  "นักบวชไม่ยอมรับการปฏิรูป${…} ความขัดแย้งในวัดรุนแรงขึ้น": "The clergy reject the reform of {1}; strife in the temples grows",
  "${…}ปฏิรูป${…} หลักคำสอนเปลี่ยนไปจากเดิม": "{1} reformed {2}; its doctrines changed",
  "ปฏิรูป${…}สำเร็จ หลักคำสอนใหม่: ${…}": "Reform of {1} succeeded. New doctrines: {2}",
  "ป่า": "Forest",
  "เมือง": "City",
  "ดั้งเดิม": "Old",
  "ใหม่": "New",
  "เหนือ": "Northern",
  "ใต้": "Southern",
  "แสงธรรม": "Light of Dharma",
  "รากเดิม": "Old Root",
  "ฝั่งน้ำ": "Riverbank",
  "ภูเขา": "Mountain",
  "${…}นิกาย${…}": "{1}, {2} school",
  "${…}กลืนกลับเข้ากับ${…}": "{1} merged back into {2}",
  "${…}แยกตัว": "{1} breaks away",
  "นักบวชกลุ่มหนึ่งไม่ยอมรับแนวทางของ${…} ประกาศตั้ง${…} ผู้คนในหลายเมืองเริ่มเลือกข้าง": "A group of clergy rejects the way of {1} and proclaims the {2}. People in several cities are taking sides",
  "พวกเขาต้องการรับหลัก${…} และเลิกหลัก${…}": "They want to adopt {1} and drop {2}",
  "เรื่องนี้จบไปแล้ว": "This is already over",
  "ศาสนาหลักเปลี่ยนไปแล้ว": "Our main religion has changed",
  "ความขัดแย้งจางหายไป": "The dispute faded away",
  "ยอมให้ตั้งนิกายใหม่": "Tolerate the new school",
  "ผู้นับถือบางเมืองแยกไปเป็นนิกาย · เสถียรภาพ −3 กลมเกลียว −2 นักบวช +4": "Some cities' followers split off · Stability −3 Cohesion −2 Clergy +4",
  "${…}แตกเป็นนิกาย เกิด${…}": "{1} split into schools: the {2} was born",
  "ตั้งขึ้น": "was founded",
  "ขยายตัว": "grew",
  "${…}${…}ใน ${…} เมือง": "{1} {2} in {3} cities",
  "${…}มีผู้นับถือใน ${…} เมือง": "{1} has followers in {2} cities",
  "ปราบปรามพวกนอกรีต": "Suppress the heretics",
  "ชอบธรรม −5 เสถียรภาพ −6 · โอกาส 35% ที่เมืองหนึ่งจะลุกฮือ": "Legitimacy −5 Stability −6 · 35% chance a city rises up",
  "${…}ลุกฮือ": "{1} rises up",
  "ปราบปราม${…}": "Suppressed the {1}",
  "รับแนวทางของพวกเขา": "Embrace their reform",
  "เลิก${…} รับ${…} · นักบวช +6 ชอบธรรม −2": "Drop {1}, adopt {2} · Clergy +6 Legitimacy −2",
  "แนวทางนี้ใช้กับหลักคำสอนตอนนี้ไม่ได้แล้ว": "No longer fits our current doctrines",
  "หลักคำสอนเปลี่ยนไปแล้ว": "The doctrines have already changed",
  "${…}รับแนวทางของ${…} หลักคำสอนใหม่: ${…}": "{1} embraced the way of the {2}. New doctrines: {3}",
  "เพื่อนบ้าน": "a neighbour",
  "คำขาดจาก${…}": "Ultimatum from {1}",
  "ราชทูต${…}ผู้นับถือ${…} กล่าวหาว่าธรรมทูต${…}ของเรามาบ่อนทำลายศรัทธาของบ้านเขา ให้ถอนธรรมทูตหรือส่งเครื่องบรรณาการขอขมา มิฉะนั้นจะยกทัพมาในนามของศาสนา": "Envoys of {1}, followers of {2}, accuse our {3} missionaries of undermining their faith. Withdraw the missionaries or send tribute in apology, or they will march in the name of their religion",
  "สถานการณ์เปลี่ยนไปแล้ว": "The situation has changed",
  "คำขาดไม่มีผลแล้ว": "The ultimatum no longer applies",
  "ถอนธรรมทูตออกจากแดนเขา": "Withdraw our missionaries from their land",
  "ส่งธรรมทูตไปเขาไม่ได้ 40 ปี · ไมตรี +12 นักบวช −6 ชอบธรรม −2": "No missions there for 40 years · Relations +12 Clergy −6 Legitimacy −2",
  "ถอนธรรมทูตแล้ว": "Missionaries withdrawn",
  "ส่งเครื่องบรรณาการขอขมา": "Send tribute in apology",
  "ทรัพย์ −${…} · ไมตรี +18 ชอบธรรม −3": "Treasury −{1} · Relations +18 Legitimacy −3",
  "ทรัพย์ไม่พอแล้ว": "No longer enough treasury",
  "ส่งบรรณาการ ${…}": "Sent tribute {1}",
  "ไม่ยอม ศรัทธาของเราไม่ต่อรอง": "Refuse: our faith is not negotiable",
  "${…}จะประกาศสงครามศาสนา · ชอบธรรม +2 กลมเกลียว +3 นักบวช +6": "{1} will declare a holy war · Legitimacy +2 Cohesion +3 Clergy +6",
  "สงครามไม่เกิด": "No war broke out",
  "${…}ประกาศสงครามศาสนากับ${…}": "{1} declared a holy war on {2}",
  "${…}ประกาศสงครามในนามของ${…}": "{1} declared war in the name of {2}",
  "เข้าสู่สงครามศาสนา": "A holy war begins",
  "ผู้นับถือ${…}ที่${…}ถูกกดขี่": "Followers of {1} persecuted in {2}",
  "เจ้าเมือง": "The ruler",
  "ศาสนาอื่น": "another faith",
  "${…}ผู้นับถือ${…} สั่งเผาศาสนสถานและบังคับให้ผู้นับถือ${…}ที่${…}ละทิ้งศรัทธา พวกเขาส่งคนมาขอความช่วยเหลือจากเรา": "{1}, followers of {2}, burned the shrines and forced the followers of {3} in {4} to renounce their faith. They have sent word asking for our help",
  "ไม่ต้องทำอะไรแล้ว": "Nothing to do any more",
  "กดดันทางการทูต": "Apply diplomatic pressure",
  "อิทธิพล −8 · โอกาส ${…}% ที่เขาจะยอมหยุด · ไมตรี −8": "Influence −8 · {1}% chance they stop · Relations −8",
  "${…}ยอมหยุดกดขี่ ผู้นับถือที่${…}ปลอดภัย": "{1} stopped the persecution; the followers in {2} are safe",
  "${…}ไม่ฟัง ผู้นับถือที่${…}ลดลง": "{1} did not listen; followers in {2} dwindle",
  "ยกทัพไปปกป้อง": "March to protect them",
  "ประกาศสงครามโดยมีเหตุอันชอบธรรม · ชอบธรรม +3 นักบวช +6": "Declare war with just cause · Legitimacy +3 Clergy +6",
  "ประกาศสงครามกับเขาตอนนี้ไม่ได้": "Cannot declare war on them now",
  "ประกาศสงครามไม่ได้แล้ว": "Can no longer declare war",
  "ประกาศสงครามกับ${…}เพื่อปกป้องผู้นับถือ": "Declared war on {1} to protect the faithful",
  "เปิดรับผู้ลี้ภัย": "Offer refuge",
  "ราว ${…} คนย้ายมาอยู่${…} · ไมตรี −4 กลมเกลียว −2": "About {1} people move to {2} · Relations −4 Cohesion −2",
  "ไม่มีใครย้ายมาได้แล้ว": "No one can move any more",
  "ผู้ลี้ภัย${…} ${…} คนจาก${…}มาตั้งรกรากที่${…}": "{2} refugees of {1} from {3} settled in {4}",
  "รับผู้ลี้ภัย ${…} คน": "Took in {1} refugees",
  "นิ่งเฉย": "Ignore it",
  "ผู้นับถือที่นั่นลดลงมาก · ชอบธรรม −3 นักบวช −6": "Followers there fall sharply · Legitimacy −3 Clergy −6",
  "ยังไม่มีทางติดต่อ (ต้องมีพรมแดนหรือเส้นทางเรือ)": "No contact yet (needs a border or a sea route)",
  "ใช้อักษรของเรากันทั่วเมืองแล้ว": "The whole city already uses our script",
  "ส่งได้อีกครั้ง ${…}": "Can send again {1}",
  "ครูจาก${…}เริ่มสอนภาษาและอักษรของเราในต่างแดน": "Teachers from {1} begin teaching our language and script abroad",
  "ครูของเราสอนอักษรที่${…}ได้ผล ผู้ใช้อักษรเรา ${…}%": "Our teachers succeeded in {1}; {2}% now use our script",
  "${…}ไม่ต้อนรับครูของเราที่${…}": "{1} turned our teachers away at {2}",
  "${…}รับอักษรของ${…}มาใช้ ไมตรี +10": "{1} adopted the script of {2}; relations +10",
  "${…}เป็นรัฐแรกที่ใช้อักษรของ${…}": "{1} became the first state to use the script of {2}",
  "${…}เลิกใช้อักษรของ${…}": "{1} stopped using the script of {2}",
  "ศูนย์ศึกษาศาสนา": "Religious learning centres",
  "${…} แห่ง": "{1} sites",
  "สร้าง${…}ได้ที่หน้าเมืองของเรา ลูกศิษย์ต่างแดนมาเรียนแล้วนำ${…}กลับบ้าน": "Build a {1} from one of our cities' panels; foreign students carry {2} home",
  "${…}${…} (ตั้งแต่ ${…})": "{1} {2} (since {3})",
  "กำลังสร้าง${…}ที่${…} เสร็จ ${…}": "Building a {1} at {2}, done {3}",
  "ธรรมทูต +${…}% · อิทธิพล +${…}/ปี · ปัญญา +${…}/ปี": "Missions +{1}% · Influence +{2}/yr · Wisdom +{3}/yr",
  "ปฏิรูปศาสนา": "Religious reform",
  "ความขัดแย้งในวัด ${…}": "Temple strife {1}",
  "เปลี่ยนหลักคำสอนได้ครั้งละ 1–2 ข้อ นักบวชอาจไม่พอใจ ความขัดแย้งถึง 40 อาจแตกนิกาย": "Change 1–2 doctrines at a time. The clergy may object; strife of 40+ can cause a schism",
  "— ไม่เลิก —": "— drop none —",
  "— ไม่รับ —": "— adopt none —",
  "อิทธิพล ${…} · โอกาส ${…}%": "Influence {1} · Chance {2}%",
  "ปฏิรูป": "Reform",
  "นิกาย": "Schools",
  "${…} นิกาย": "{1} schools",
  "นิกายทำให้เสถียรภาพลดลงเล็กน้อย และค่อย ๆ กลืนกลับเมื่อศาสนาหลักเติบโต": "Schools lower stability slightly and are slowly reabsorbed as the main faith grows",
  "${…} (ตั้งแต่ ${…}) ผู้นับถือในแดนเรา ${…}%": "{1} (since {2}) followers in our realm {3}%",
  "กดดัน": "pressure",
  "ยกทัพ": "war",
  "รับผู้ลี้ภัย": "refuge",
  "ถอนธรรมทูต": "withdrew missions",
  "ส่งบรรณาการ": "paid tribute",
  "สงคราม": "war",
  "ศาสนาคู่แข่ง": "Rival faiths",
  "ชุมชนเสี่ยงถูกกดขี่ ${…} เมือง": "{1} communities at risk of persecution",
  "ไม่มีชุมชนเสี่ยง": "No communities at risk",
  "รัฐที่นับถือศาสนาอื่นไม่ไว้ใจเรา ยิ่งส่งธรรมทูตไปยิ่งไม่พอใจ": "States of other faiths distrust us, more so when we send missionaries",
  "${…} (${…}) ไมตรี ${…}": "{1} ({2}) relations {3}",
  "${…} กดขี่ที่${…}: ${…}": "{1} persecution in {2}: {3}",
  "${…} คำขาดจาก${…}: ${…}": "{1} ultimatum from {2}: {3}",
  "ภาษาและอักษรของเรา": "Our language and script",
  "${…} เมืองต่างแดน": "{1} foreign cities",
  "ส่งครูได้ที่หน้าเมืองต่างแดน อักษรยังแพร่ไปเองตามพรมแดน การค้า และศูนย์ศึกษาศาสนา": "Send teachers from a foreign city's panel. The script also spreads across borders, trade and learning centres",
  "รัฐที่ใช้อักษรเรา: ${…}": "States using our script: {1}",
  "ยังไม่มีรัฐใดใช้อักษรเรา (ต้องใช้กันเกินครึ่งของประชากร)": "No state uses our script yet (needs over half the population)",
  "การค้า +${…} · ความรู้ +${…}% · ไมตรีกับรัฐเหล่านั้นเพิ่มขึ้นเรื่อย ๆ": "Trade +{1} · Knowledge +{2}% · Relations with them keep rising",
  "สร้าง${…}": "Build a {1}",
  "ทรัพย์ ${…} อิทธิพล ${…}": "Treasury {1} Influence {2}",
  "ใช้เวลา ${…} ปี · ลูกศิษย์ต่างแดนนำศาสนากลับบ้าน ธรรมทูตได้ผลขึ้น อิทธิพลและปัญญาเพิ่ม": "Takes {1} years · Foreign students carry the faith home, missions work better, influence and wisdom rise",
  "ส่งครูภาษาและอักษร": "Send language and script teachers",
  "ใช้อักษรของเรา ${…}% · สำเร็จ +15–25% · ใช้กันเกินครึ่งทั้งรัฐ เขาจะรับอักษรเรา": "Uses our script {1}% · Success +15–25% · Over half the state and they adopt our script",
  "ลัทธิทดสอบ": "Test Cult",
  "วัดหลวง มหาวิหาร และมหาวิทยาลัยสงฆ์": "Royal temples, great monasteries and monastic universities",
  "สร้างได้ที่หน้าเมืองของเรา เมื่อมีศาสนาที่ไม่ใช่ผี และผู้นับถือในเมืองนั้น 40% ขึ้นไป ชื่อตามยุค: ก่อน ค.ศ. 600 วัดหลวง · ถึง 1850 มหาวิหาร · หลังจากนั้นมหาวิทยาลัยสงฆ์": "Built from one of our cities' panels once we follow a religion other than the spirits and the city is 40%+ faithful. Name by era: before 600 CE Royal Temple · until 1850 Great Monastery · after that Monastic University",
  "ค่าสร้าง = ทรัพย์ max(80, รายได้ต่อปี × 6) + อิทธิพล 10 ใช้เวลา 12 ปี สร้างได้ 1 + จำนวนเมือง/5 แห่ง (ไม่เกิน 8) เมืองละแห่ง": "Cost = treasury max(80, yearly income × 6) + influence 10, takes 12 years. Up to 1 + cities/5 sites (max 8), one per city",
  "ลูกศิษย์ต่างแดน: เมืองต่างแดนในระยะ 3 ก้าวจากศูนย์ศึกษา และเมืองหลวงของรัฐที่ไมตรี 30+ หรือใช้อักษรเรา ผู้นับถือเพิ่ม (50% − ปัจจุบัน) × 0.004 × √n ต่อปี (รัฐศาสนาอื่น ×0.4)": "Foreign students: foreign cities within 3 steps of a centre, and the capitals of states with relations 30+ or using our script, gain followers at (50% − current) × 0.004 × √n per year (states of another faith ×0.4)",
  "ธรรมทูตได้โอกาส +4% ต่อแห่ง (ไม่เกิน +15%) · อิทธิพล +0.04 และปัญญา +0.015 ต่อแห่งต่อปี (นับไม่เกิน 6 แห่ง) · เสียเมืองก็เสียศูนย์ศึกษา": "Missions +4% chance per site (max +15%) · Influence +0.04 and wisdom +0.015 per site per year (up to 6 sites) · Losing the city loses the centre",
  "ปฏิรูปศาสนาและการแตกนิกาย": "Religious reform and schism",
  "ปฏิรูป: เลิกหรือรับหลักคำสอนครั้งละ 1–2 ข้อ (ต้องเหลือ 2–4 ข้อ) อิทธิพล 10 + 6 × จำนวนที่เปลี่ยน ทำได้ทุก 25 ปี": "Reform: drop or adopt 1–2 doctrines at a time (2–4 must remain). Influence 10 + 6 × changes, once every 25 years",
  "โอกาส = 0.65 + (พอใจนักบวช − 50)/150 + (เชื่อฟัง − 50)/300 + (ชอบธรรม − 50)/300 − 0.08 ถ้าเปลี่ยน 2 ข้อ − min(0.25, อายุศาสนา/1600)": "Chance = 0.65 + (clergy satisfaction − 50)/150 + (obedience − 50)/300 + (legitimacy − 50)/300 − 0.08 for 2 changes − min(0.25, religion age/1600)",
  "สำเร็จ: นักบวช −4 ต่อข้อ ± ผลของหลักคำสอนต่อนักบวช ความขัดแย้งในวัด +15 ต่อข้อ (+10 ถ้าศาสนาอายุเกิน 300 ปี) · ล้มเหลว: นักบวช −8 ชอบธรรม −4 ความขัดแย้ง +25": "Success: clergy −4 per change ± the doctrines' clergy effect, temple strife +15 per change (+10 if the religion is over 300 years old) · Failure: clergy −8, legitimacy −4, strife +25",
  "ความขัดแย้งเพิ่ม 0.1/ปี เมื่อศาสนาเก่ากว่า 250 ปีและใหญ่ (6 เมืองขึ้นไป ผู้นับถือ 60%+) และ (35 − พอใจนักบวช) × 0.02/ปี เมื่อนักบวชไม่พอใจ ไม่เช่นนั้นลด 0.3/ปี": "Strife rises 0.1/yr when the religion is over 250 years old and large (6+ cities, 60%+ followers), and (35 − clergy satisfaction) × 0.02/yr when the clergy are unhappy; otherwise it falls 0.3/yr",
  "ความขัดแย้ง 40+ : โอกาสแตกนิกาย 2% + (ความขัดแย้ง − 40)/1000 ต่อปี เว้นอย่างน้อย 50 ปี เลือกยอมให้ตั้งนิกาย ปราบปราม (35% มีเมืองลุกฮือ) หรือรับแนวทางของเขา": "Strife 40+: schism chance 2% + (strife − 40)/1000 per year, at least 50 years apart. Choose to tolerate the school, suppress it (35% a city rises up) or embrace its reform",
  "นิกายแบ่งผู้นับถือ 15–35% ในบางเมือง เสถียรภาพ −0.25 × สัดส่วนนิกาย ต่อปี (ขันติธรรมลดครึ่ง) แล้วค่อย ๆ กลืนกลับเมื่อศาสนาหลักเติบโต": "A school takes 15–35% of the faithful in some cities, stability −0.25 × school share per year (halved by tolerance), and is slowly reabsorbed as the main faith grows",
  "ศาสนาคู่แข่ง สงครามศาสนา และการกดขี่": "Rival faiths, holy wars and persecution",
  "รัฐที่นับถือศาสนาจัดตั้งอื่น (ไม่ใช่ผี) ไมตรีลด 0.2/ปี (ขันติธรรมครึ่งเดียว) ถึง −40 และอีก 0.2/ปีต่อเมืองที่เราเพิ่งส่งธรรมทูตไป (ไม่เกิน 3 เมือง) ถึง −70 รัฐศาสนาเดียวกันได้ไมตรีเพิ่มตามระบบธรรมทูตเดิม": "States of another organised faith (not the spirits) lose 0.2 relations/yr (half with tolerance) down to −40, plus 0.2/yr per city we recently sent missionaries to (max 3), down to −70. Same-faith states gain relations through the existing mission system",
  "คำขาด: อาณาจักรหรือจักรวรรดิเพื่อนบ้านศาสนาอื่น (ไม่นับมหาอำนาจตะวันตก) ที่ไมตรี −10 หรือต่ำกว่า และทัพอย่างน้อย 0.8 เท่าของเรา โอกาส 0.005 × ความเคร่ง × ความก้าวร้าว × 2 × (1 + 0.5 × ธรรมทูตที่ส่งไป) × (1 + (−ไมตรี − 10)/30) ต่อปี (หลัง ค.ศ. 1900 ×0.25 หลัง 1950 ไม่มี) เว้น 30 ปี": "Ultimatum: a neighbouring kingdom or empire of another faith (not Western powers) with relations −10 or lower and an army at least 0.8× ours: chance 0.005 × zeal × aggression × 2 × (1 + 0.5 × missions sent) × (1 + (−relations − 10)/30) per year (after 1900 ×0.25, none after 1950), 30 years apart",
  "ความเคร่ง: พระเจ้าองค์เดียว ×1.4 · อหิงสา ×0.6 · สงครามศักดิ์สิทธิ์ ×1.6 · เลือกถอนธรรมทูต (ส่งไม่ได้ 40 ปี) ส่งบรรณาการ (รายได้ × 4) หรือไม่ยอมแล้วเขาประกาศสงคราม": "Zeal: one god ×1.4 · non-violence ×0.6 · holy war ×1.6 · Choose to withdraw missionaries (none for 40 years), pay tribute (income × 4), or refuse and they declare war",
  "การกดขี่: เมืองต่างแดนที่มีผู้นับถือเรา 25%+ ใต้ผู้ปกครองศาสนาอื่น โอกาส 0.003 × ความเคร่ง × (1 + ไมตรีติดลบ/50) ต่อปี เว้น 20 ปี": "Persecution: a foreign city 25%+ of our faith under a ruler of another faith, chance 0.003 × zeal × (1 + negative relations/50) per year, 20 years apart",
  "ทางเลือก: กดดันทางการทูต (อิทธิพล 8) · ยกทัพไปปกป้อง (ชอบธรรม +3) · เปิดรับผู้ลี้ภัย (ผู้นับถือ 30% ย้ายมาเมืองชายแดนของเรา) · นิ่งเฉย (ผู้นับถือเหลือ 60% ชอบธรรม −3 นักบวช −6)": "Choices: diplomatic pressure (influence 8) · march to protect them (legitimacy +3) · offer refuge (30% of the faithful move to our border city) · ignore (60% of followers remain, legitimacy −3, clergy −6)",
  "ต้องมีวิทยาการตัวอักษร ส่งครูได้ที่หน้าเมืองต่างแดน ทรัพย์ max(15, รายได้ × 1.5) อิทธิพล 4 เว้น 6 ปี สำเร็จได้ผู้ใช้อักษรเรา +15–25%": "Needs Writing. Send teachers from a foreign city's panel: treasury max(15, income × 1.5), influence 4, every 6 years; success adds +15–25% script users",
  "โอกาส = 0.45 + ความคล้ายทางวัฒนธรรม × 0.25 + ไมตรี/400 + 0.03 ต่อศูนย์ศึกษา + 0.08 ถ้ามีการพิมพ์ + 0.1 ถ้ารัฐนั้นใช้อักษรเราแล้ว + 0.08 ถ้ามีสัญญาการค้า": "Chance = 0.45 + cultural similarity × 0.25 + relations/400 + 0.03 per learning centre + 0.08 with printing + 0.1 if the state already uses our script + 0.08 with a trade pact",
  "แพร่เอง: เมืองที่ติดพรมแดนเรา (ต้นทาง 0.8) หรือเมืองที่ใช้อักษรเรา 30%+ เข้าหา 85% ของต้นทาง ที่อัตรา 0.0015 × (1 + ปัญญา/100) × (1 + 0.1 × ศูนย์ศึกษา) × (1 + การค้า/200) ต่อปี สัญญาการค้า ×1.6 และต้นทางอย่างน้อย 0.4": "Spreads by itself: cities bordering ours (source 0.8) or cities 30%+ on our script move toward 85% of the source at 0.0015 × (1 + wisdom/100) × (1 + 0.1 × centres) × (1 + trade/200) per year; a trade pact gives ×1.6 and a source of at least 0.4",
  "รัฐที่ประชากรเกินครึ่งใช้อักษรเรา รับอักษรเรา: ไมตรี +10 แล้วค่อย ๆ ขึ้นถึง 50 · การค้า +0.08 ต่อรัฐต่อปี (ราว +2) · ความรู้ +3% ต่อรัฐ (ไม่เกิน 5 รัฐ) · ต่ำกว่า 35% จะเลิกใช้": "A state where over half the people use our script adopts it: relations +10, then rising to 50 · trade +0.08 per state per year (about +2) · knowledge +3% per state (max 5 states) · below 35% they drop it",
  "เมืองที่เราเสียไปยังใช้อักษรเรา 85%": "Cities we lose keep using our script at 85%",
});
