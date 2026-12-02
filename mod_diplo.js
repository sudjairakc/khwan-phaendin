"use strict";
/* ============================================================
 * mod_diplo — การทูตเชิงรุกของรัฐอื่น และองค์การระหว่างประเทศ
 * 1) รัฐอื่นส่งทูตมาหาเราเอง: พันธมิตร สัญญาการค้า ไม่รุกราน ดองสายสัมพันธ์ ชวนร่วมรบ ขอความช่วยเหลือ และยื่นคำขาด
 *    ใช้สัญญาเดียวกับ diplomacy.js (setTreaty) — ตอบรับแล้วได้ผลเหมือนเราไปขอเอง
 * 2) องค์การระหว่างประเทศที่เราก่อตั้ง: สมาชิก ค่าบำรุง มติที่ประชุม (คว่ำบาตร ส่งกองกำลังรักษาสันติภาพ
 *    ตลาดร่วม ป้องกันร่วม ไกล่เกลี่ย) สมาชิกลาออกได้ถ้าไมตรีเสื่อม
 * State: S.player.dpl (lazy). Deterministic: rng() only.
 * ============================================================ */

function dplS() {
  const P = S.player;
  if (!P.dpl) P.dpl = { cd: {}, next: 0, hits: [], loans: [], own: null, org: null, marr: {}, hist: [], stat: {} };
  const D = P.dpl;
  ["cd", "marr", "stat"].forEach((k) => { if (!D[k]) D[k] = {}; });
  ["hits", "loans", "hist"].forEach((k) => { if (!D[k]) D[k] = []; });
  return D;
}
function dplStat(k) { const D = dplS(); D.stat[k] = (D.stat[k] || 0) + 1; }
function dplIncome() { return typeof avgIncomeSafe === "function" ? avgIncomeSafe() : 2; }
function dplRel(id, v) { const p = S.polities[id]; if (p) p.rel = clamp(p.rel + v, -100, 100); }
function dplPolAlive(id) { return id !== "P" && !!S.polities[id] && S.polities[id].alive; }

/* ---------- context built once per decision (no per-polity full scans) ---------- */
function dplCtx() {
  const P = S.player, by = {}, border = new Set();
  for (const id in S.regions) { const o = S.regions[id].owner; (by[o] || (by[o] = [])).push(id); }
  (by.P || []).forEach((rid) => MAP.adj[rid].forEach((n) => { const o = S.regions[n].owner; if (o !== "P") border.add(o); }));
  const m = computeMods(), reach = new Set(), all = !!m.airReach;
  if (!all) {
    let front = (by.P || []).slice(); const seen = new Set(front);
    const steps = Math.max(2, m.landReach);
    for (let s = 0; s < steps; s++) { const nx = []; front.forEach((f) => MAP.adj[f].forEach((n) => { if (!seen.has(n)) { seen.add(n); nx.push(n); } })); front = nx; }
    seen.forEach((x) => reach.add(x));
    if (m.seaRange) {
      const coast = (by.P || []).filter((rid) => MAP.coastal[rid]);
      for (const id in S.regions) if (!reach.has(id) && MAP.coastal[id] && coast.some((c) => (MAP.seaDist[c][id] ?? 99) <= m.seaRange)) reach.add(id);
    }
  }
  const pw = {}, bd = {};
  const ctx = {
    by, border, my: armyPower() + 0.01,
    alive: (id) => dplPolAlive(id) && !!(by[id] && by[id].length),
    reach: (id) => !!(by[id] && by[id].length) && (all || by[id].some((r) => reach.has(r))),
    power: (id) => (pw[id] !== undefined ? pw[id] : (pw[id] = polityPower(id))),
    bordersOf: (id) => {
      if (bd[id]) return bd[id];
      const s = new Set(); (by[id] || []).forEach((rid) => MAP.adj[rid].forEach((n) => { const o = S.regions[n].owner; if (o !== id) s.add(o); }));
      return (bd[id] = s);
    },
  };
  return ctx;
}

/* ---------- watching AI–AI conquests (who attacked whom) ---------- */
function dplTrack() {
  const D = dplS(), ids = Object.keys(S.regions), cur = new Array(ids.length);
  for (let i = 0; i < ids.length; i++) cur[i] = S.regions[ids[i]].owner;
  if (D.own && D.own.length === ids.length) {
    const O = D.org;
    for (let i = 0; i < ids.length; i++) {
      const a = cur[i], d = D.own[i];
      if (a === d || a === "P" || d === "P") continue;
      const r = S.regions[ids[i]], pa = S.polities[a], pd = S.polities[d];
      if (!pa || !pd || !pa.alive || Math.abs(r.loyalty - 35) > 0.5) continue; // conquests set loyalty 35; scripted hand-overs do not
      if (pa.born !== undefined && pa.born >= S.year) continue;
      D.hits.push({ a, d, r: ids[i], y: S.year }); dplStat("hit");
      if (O && O.peace.some((x) => x[2] > S.year && ((x[0] === a && x[1] === d) || (x[0] === d && x[1] === a)))) {
        const pc = dplEnforceOdds(a);
        if (dplPolAlive(d) && rng() < pc) { transferRegion(ids[i], d, 40); cur[i] = d; dplRel(a, -8); log(`กองกำลังรักษาสันติภาพของ${O.name}บังคับให้${pa.name}คืน${REG[ids[i]].name}แก่${pd.name}`, "world"); }
        else log(`${pa.name} ฝ่าแนวกองกำลังรักษาสันติภาพของ${O.name} ยึด${REG[ids[i]].name}`, "world");
      } else if (O && O.defence > S.year && O.members.includes(d) && !O.members.includes(a)) {
        O.nextRes = Math.min(O.nextRes, S.year + 1); // the joint defence pact calls the members together
      }
    }
    if (D.hits.length) D.hits = D.hits.filter((h) => h.y > S.year - 30).slice(-40);
  }
  D.own = cur;
}
function dplEnforceOdds(attacker) {
  const O = dplS().org; if (!O) return 0;
  const help = O.members.filter((id) => id !== attacker && dplPolAlive(id)).reduce((a, id) => a + polityPower(id) * 0.3, 0);
  return clamp(((armyPower() * 0.5 + help) / (polityPower(attacker) + 0.01)) * 0.5, 0.1, 0.9);
}

/* ============================================================
 * 1) AI-initiated diplomacy
 * ============================================================ */
const DPL_KINDS = {
  ally: "พันธมิตรทางทหาร", trade: "สัญญาการค้า", nap: "สัญญาไม่รุกราน", marry: "ดองสายสัมพันธ์",
  joint: "ชวนร่วมรบ", aid: "ขอความช่วยเหลือ", demand: "ยื่นคำขาด",
};
function dplAidAmount() { return Math.round(Math.max(20, dplIncome() * 4)); }
function dplTributeAmount(ratio) { return Math.round(Math.max(25, dplIncome() * (3 + Math.min(4, ratio)))); }
function dplRate() { const n = playerRegions().length; return 0.2 * clamp(0.6 + n / 25, 0.6, 1.8); }

/* a common enemy of X and us: someone who took X's land and is unfriendly to us, someone at war with us next to X, or a strong neighbour of both */
function dplFoeOf(X, ctx) {
  const D = dplS(), P = S.player;
  for (let i = D.hits.length - 1; i >= 0; i--) {
    const h = D.hits[i];
    if (h.d !== X || h.a === X || h.y < S.year - 25 || !ctx.alive(h.a)) continue;
    if (P.tributeTo === h.a || S.polities[h.a].tributeTo === "P") continue;
    if (atWarWith(h.a) || S.polities[h.a].rel < 0 || ctx.border.has(h.a)) return { e: h.a, how: "took", r: h.r };
  }
  const bX = ctx.bordersOf(X);
  for (const w of cw()) for (const e of warSide(w)) if (e !== X && bX.has(e) && ctx.alive(e)) return { e, how: "war" };
  const pX = ctx.power(X);
  for (const e of ctx.border) {
    if (e === X || !bX.has(e) || !ctx.alive(e) || P.tributeTo === e || S.polities[e].tributeTo === "P" || S.polities[e].rel >= 20) continue;
    if (ctx.power(e) > Math.max(ctx.my, pX) * 1.2) return { e, how: "threat" };
  }
  return null;
}
function dplMarryCandidate() {
  if (typeof dynastic !== "function" || typeof dyn !== "function" || !dynastic()) return null;
  const D = dyn(), heir = typeof chosenHeir === "function" ? chosenHeir() : null;
  const c = D.family.filter((m) => m.age >= 16 && m.age <= 38 && (!heir || m.id !== heir.id) && m.id !== D.heirId);
  return c.length ? c[Math.floor(rng() * c.length)] : null;
}

function dplCandidates(ctx) {
  const P = S.player, D = dplS(), out = [];
  const fam = dplMarryCandidate();
  const nWar = cw().length;
  for (const id in S.polities) {
    const pol = S.polities[id];
    if (id === "P" || !ctx.alive(id) || pol.type === "tribe" || pol.tributeTo === "P" || P.tributeTo === id || D.cd[id] > S.year) continue;
    if (!ctx.reach(id) || atWarWith(id)) continue;
    const r = pol.rel, ratio = ctx.power(id) / ctx.my, faith = pol.faith === P.religion.key, bord = ctx.border.has(id);
    const foe = (r >= 15 || bord) ? dplFoeOf(id, ctx) : null;
    const base = { pol: id, faith, bord, rel: Math.round(r) };
    const add = (kind, w, extra) => { if (w > 0) out.push({ w, p: Object.assign({ kind }, base, extra || {}) }); };
    if (foe && !isAlly(id) && r >= 25) add("ally", 2 + r / 25 + (faith ? 1 : 0), { foe });
    if (foe && r >= 15 && S.year >= -200 && nWar < 3 && !atWarWith(foe.e) && !dipNoWar(foe.e) && ctx.border.has(foe.e) && !S.polities[foe.e].tributeTo) add("joint", 1.2 + (foe.how === "took" ? 1 : 0), { foe });
    if (!hasTradePact(id) && r >= 0) add("trade", 0.8 + (faith ? 1 : 0) + (partnerOf(id) ? 1 : 0) + (bord ? 0.5 : 0) + P.trade / 50, { partner: !!partnerOf(id) });
    if (!hasNap(id) && !isAlly(id) && bord && r >= -20 && (ratio < 0.8 || foe)) add("nap", 0.6 + (ratio < 0.5 ? 0.4 : 0) + (foe ? 0.5 : 0), { foe, ratio: Math.round(ratio * 10) / 10 });
    if (fam && r >= 10 && S.year < 1950 && ["kingdom", "empire", "chiefdom"].includes(pol.type) && !(D.marr[id] > S.year - 40)) add("marry", 0.8 + (faith ? 0.7 : 0) + r / 60, { who: fam.name, g: fam.gender, fid: fam.id });
    const lost = D.hits.slice().reverse().find((h) => h.d === id && h.y >= S.year - 10 && ctx.alive(h.a));
    if (lost && r >= 5) add("aid", 2 + (faith ? 0.5 : 0), { att: lost.a, r: lost.r, amt: dplAidAmount() });
    if (!(D.dem > S.year) && bord && r <= -20 && ratio >= 1.6 && !dipNoWar(id) && !pol.tributeTo && S.year >= -300 && playerRegions().length) {
      const mine = (ctx.by.P || []).filter((rid) => rid !== P.capital && [...MAP.adj[rid]].some((n) => S.regions[n].owner === id));
      const land = mine.length && (ctx.by.P || []).length > 2 && rng() < 0.45 ? mine.sort((a, b) => S.regions[a].pop - S.regions[b].pop)[0] : null;
      add("demand", 0.5 * (1 + (ratio - 1.6) * 0.5 + (-r - 20) / 40) * (0.5 + (pol.aggr || 0.5)), { type: land ? "land" : "tribute", r: land, amt: dplTributeAmount(ratio), ratio: Math.round(ratio * 10) / 10 });
    }
  }
  return out;
}
function dplPickOffer() {
  const c = dplCandidates(dplCtx());
  if (!c.length) return null;
  let tot = c.reduce((a, x) => a + x.w, 0), roll = rng() * tot;
  for (const x of c) { roll -= x.w; if (roll <= 0) return x.p; }
  return c[c.length - 1].p;
}
function dplQueueOffer(p) {
  const D = dplS();
  D.cd[p.pol] = S.year + (p.kind === "demand" ? 30 : 20);
  if (p.kind === "marry") D.marr[p.pol] = S.year;
  if (p.kind === "demand") D.dem = S.year + 40; // at most one ultimatum per 40 years from anyone
  D.next = S.year + 2 + Math.floor(rng() * 3);
  dplStat("offer_" + p.kind);
  queueEvent("dpl_" + (["ally", "trade", "nap"].includes(p.kind) ? "pact" : p.kind), p);
}
function dplOfferTick(dt) {
  const D = dplS();
  if (S.year < -500 || D.next > S.year) return;
  if (S.queue.some((e) => typeof e.def === "string" && (e.def.startsWith("dpl_") || e.def === "dip_offer" || e.def === "gameover"))) return;
  if (!chance(dplRate(), dt)) return;
  const p = dplPickOffer();
  if (!p) { D.next = S.year + 2; return; }
  dplQueueOffer(p);
}
function dplHist(p, ans) {
  const D = dplS();
  D.hist.push({ y: S.year, n: S.polities[p.pol] ? S.polities[p.pol].name : "", k: p.kind, a: ans });
  if (D.hist.length > 6) D.hist = D.hist.slice(-6);
  if (ans === "รับ") dplStat("yes_" + p.kind);
}

/* reasons shown in every offer body */
function dplWhy(p) {
  const P = S.player, out = [];
  if (p.foe) {
    const e = polName(p.foe.e);
    if (p.foe.how === "took") out.push(`เพราะมีศัตรูร่วมกันคือ${e} ซึ่งเพิ่งยึด${regName(p.foe.r)}ไปจากเขา`);
    else if (p.foe.how === "war") out.push(`เพราะมีศัตรูร่วมกันคือ${e} ซึ่งกำลังรบกับเราและมีพรมแดนติดเขา`);
    else out.push(`เพราะมีศัตรูร่วมกันคือ${e} รัฐใหญ่ที่มีพรมแดนติดทั้งสองฝ่าย`);
  }
  if (p.kind === "nap" && p.ratio < 0.8) out.push(`เพราะเกรงกำลังทัพของเรา (ทัพเขาราว ${Math.round(p.ratio * 100)}% ของทัพเรา)`);
  if (p.kind === "trade" && p.partner) out.push("เพราะพ่อค้าของเขาอยากได้สินค้าจากแดนเรา");
  if (p.kind === "trade" && p.bord) out.push("เพราะมีพรมแดนติดกัน ค้าขายได้สะดวก");
  if (p.kind === "marry") out.push("เพื่อผูกสองราชวงศ์ให้เป็นเครือญาติ");
  if (p.faith && p.kind !== "demand") out.push(`เพราะนับถือ${P.religion.name}เหมือนกัน`);
  if (p.kind !== "demand") out.push(`ไมตรีระหว่างกันอยู่ที่ ${p.rel}`);
  else out.push(`เพราะทัพของเขาใหญ่กว่าเราราว ${p.ratio} เท่า และไม่ไว้ใจเรา (ไมตรี ${p.rel})`);
  return out.join(" · ");
}
/* au26: is there any other living state with land? · a joint-war target that is gone or no longer a fair target */
function au26_anyOther() { for (const id in S.polities) if (dplPolAlive(id) && polityRegions(id).length) return true; return false; }
function au26_foeGone(e) { return !dplPolAlive(e) || !polityRegions(e).length || S.polities[e].tributeTo === "P" || S.player.tributeTo === e; }
function au26_foeWhy(e) { return !dplPolAlive(e) || !polityRegions(e).length ? `${polName(e)}ไม่อยู่แล้ว` : S.polities[e].tributeTo === "P" ? `${polName(e)}เป็นเมืองบริวารของเราแล้ว` : `${polName(e)}เป็นเจ้าเหนือหัวของเรา`; }
function dplGone(p) { return !dplPolAlive(p.pol) || !polityRegions(p.pol).length; }
function dplGoneChoice() { return [{ label: "ทูตกลับไปแล้ว", hint: "", act: () => "รัฐนั้นไม่อยู่แล้ว" }]; }

/* the same pact the player would get by asking (diplomacy.js) */
function dplMakePact(id, kind, relUp) {
  setTreaty(id, kind, kind === "nap" ? S.year + DIP_TYPES.nap.years : true);
  if (kind === "ally") setTreaty(id, "nap", S.year + 50);
  dplRel(id, relUp);
  log(`${S.nation} ทำ${DIP_TYPES[kind].name}กับ${polName(id)}`, "good");
  if (kind === "ally" && S.polities[id].type === "empire") addDivergenceOnce("ally_" + id, `${S.nation} เป็นพันธมิตรกับ${polName(id)}`);
}

EV.dpl_pact = {
  title: (p) => `${polName(p.pol)} ส่งทูตมาเสนอ${DIP_TYPES[p.kind].name}`,
  body: (p) => `คณะทูตของ${polName(p.pol)}มาถึงเมืองหลวง ${DIP_TYPES[p.kind].desc} · ${dplWhy(p)}`,
  choices: (p) => {
    if (dplGone(p)) return dplGoneChoice();
    const blocked = atWarWith(p.pol) || S.polities[p.pol].tributeTo === "P" || S.player.tributeTo === p.pol;
    const have = p.kind === "nap" ? hasNap(p.pol) : p.kind === "trade" ? hasTradePact(p.pol) : isAlly(p.pol);
    return [
      { label: "ตอบรับ", disabled: blocked || have || null, hint: blocked ? "ตอนนี้ทำสัญญากันไม่ได้แล้ว" : have ? "มีสัญญานี้อยู่แล้ว" : p.kind === "ally" ? "ต้องไปช่วยเมื่อเขาถูกตี · ไมตรี +10" : p.kind === "trade" ? "การค้า +3 · ไมตรี +10" : "ไม่รุกรานกัน 25 ปี · ไมตรี +10",
        act: () => { if (dplGone(p) || atWarWith(p.pol)) return "ทูตกลับไปแล้ว"; dplMakePact(p.pol, p.kind, 10); dplHist(p, "รับ"); return `ทำ${DIP_TYPES[p.kind].name}แล้ว`; } },
      { label: "ปฏิเสธอย่างสุภาพ", hint: "ไมตรี −6", act: () => { dplRel(p.pol, -6); dplHist(p, "ปฏิเสธ"); return "ปฏิเสธ"; } },
    ];
  },
};

EV.dpl_marry = {
  title: (p) => `${polName(p.pol)} ขอดองสายสัมพันธ์ทางการแต่งงาน`,
  body: (p) => `ราชสำนักของ${polName(p.pol)}ส่งทูตมาสู่ขอ${p.who}ให้แต่งงานกับเชื้อสายของเจ้าผู้ครองแคว้นนั้น ถ้ายอม ${p.who}จะย้ายไปอยู่ราชสำนักของเขาและพ้นจากสายสืบทอด · ${dplWhy(p)}`,
  choices: (p) => {
    if (dplGone(p)) return dplGoneChoice();
    const here = typeof dyn === "function" && dyn().family.some((m) => m.id === p.fid);
    return [
      { label: `ยอมให้${p.who}ไป`, disabled: !here || null, hint: here ? "ไมตรี +20 · ไม่รุกรานกัน 25 ปี · ชอบธรรม +2" : "ผู้นี้ไม่อยู่ในราชสำนักแล้ว", act: () => {
        if (dplGone(p)) return "ทูตกลับไปแล้ว";
        const D = dyn(); D.family = D.family.filter((m) => m.id !== p.fid); if (D.heirId === p.fid) D.heirId = null;
        dplRel(p.pol, 20); if (!isAlly(p.pol) && !atWarWith(p.pol)) setTreaty(p.pol, "nap", Math.max(hasNap(p.pol) ? treaty(p.pol).nap : 0, S.year + 25));
        S.player.legit = clamp(S.player.legit + 2, 0, 100);
        log(`${p.who}แต่งงานกับเชื้อสายราชสำนัก${polName(p.pol)} สองราชวงศ์กลายเป็นเครือญาติ`, "good");
        dplHist(p, "รับ"); return "ดองสายสัมพันธ์แล้ว"; } },
      { label: "ขอให้คู่สมรสมาอยู่ที่นี่แทน", hint: "ไมตรี +10 · ไม่เสียคนในราชสำนัก", act: () => { if (dplGone(p)) return "ทูตกลับไปแล้ว"; dplRel(p.pol, 10); dplHist(p, "รับ"); return `${polName(p.pol)} ยอมส่งคู่สมรสมา`; } },
      { label: "ปฏิเสธ", hint: "ไมตรี −10", act: () => { dplRel(p.pol, -10); dplHist(p, "ปฏิเสธ"); return "ปฏิเสธการสู่ขอ"; } },
    ];
  },
};

EV.dpl_joint = {
  title: (p) => `${polName(p.pol)} ชวนร่วมรบกับ${polName(p.foe.e)}`,
  body: (p) => `ทูตของ${polName(p.pol)}เสนอให้ยกทัพตี${polName(p.foe.e)}พร้อมกัน ถ้าตอบรับ เราจะเป็นพันธมิตรกันและประกาศสงครามทันที · ${dplWhy(p)}`,
  choices: (p) => {
    if (dplGone(p)) return dplGoneChoice();
    if (au26_foeGone(p.foe.e)) return [{ label: "โอกาสผ่านไปแล้ว", hint: au26_foeWhy(p.foe.e), act: () => { dplHist(p, "ตกไป"); return "โอกาสผ่านไปแล้ว"; } }];
    const e = p.foe.e, can = dplPolAlive(e) && polityRegions(e).length && !atWarWith(e) && !dipNoWar(e) && !atWarWith(p.pol) && S.polities[e].tributeTo !== "P" && S.player.tributeTo !== e;
    const help = polityPower(p.pol), them = polityPower(e) || 0;
    const cost = Math.round(Math.max(10, dplIncome() * 1.5));
    return [
      { label: "ร่วมรบ", disabled: !can || null, hint: can ? `ทัพเรา ${Math.round(armyPower())} + ทัพเขา ${Math.round(help)} ต่อ ${Math.round(them)} · เป็นพันธมิตรกัน` : "ตอนนี้ประกาศสงครามไม่ได้แล้ว", act: () => {
        if (dplGone(p) || !dplPolAlive(e) || atWarWith(e) || dipNoWar(e)) return "โอกาสผ่านไปแล้ว";
        if (!isAlly(p.pol)) dplMakePact(p.pol, "ally", 15); else dplRel(p.pol, 15);
        declareWar(e, "P"); dplHist(p, "รับ");
        return `ประกาศสงครามกับ${polName(e)} ร่วมกับ${polName(p.pol)}`; } },
      { label: "ส่งเสบียงให้แต่ไม่ส่งทัพ", disabled: S.player.treasury < cost || null, hint: `ทรัพย์ −${cost} · ไมตรี +6`, act: () => { S.player.treasury = Math.max(0, S.player.treasury - cost); dplRel(p.pol, 6); dplHist(p, "บางส่วน"); return "ส่งเสบียงไปช่วย"; } },
      { label: "ปฏิเสธ", hint: "ไมตรี −6", act: () => { dplRel(p.pol, -6); dplHist(p, "ปฏิเสธ"); return "ไม่เข้าร่วมศึก"; } },
    ];
  },
};

EV.dpl_aid = {
  title: (p) => `${polName(p.pol)} ขอความช่วยเหลือ`,
  body: (p) => `${polName(p.pol)}เพิ่งเสีย${regName(p.r)}ให้${polName(p.att)} คลังว่างและผู้คนอดอยาก ทูตมาขอทรัพย์ ${p.amt} · ${dplWhy(p)}`,
  choices: (p) => {
    if (dplGone(p)) return dplGoneChoice();
    const P = S.player, poor = P.treasury < p.amt;
    return [
      { label: "ให้เปล่า", disabled: poor || null, hint: `ทรัพย์ −${p.amt} · ไมตรี +22 · ชอบธรรม +1`, act: () => { if (P.treasury < p.amt) return "ทรัพย์ไม่พอแล้ว"; P.treasury -= p.amt; dplRel(p.pol, 22); P.legit = clamp(P.legit + 1, 0, 100); log(`${S.nation} ส่งทรัพย์ช่วย${polName(p.pol)}`, "good"); dplHist(p, "รับ"); return "ส่งความช่วยเหลือแล้ว"; } },
      { label: "ให้กู้ คืน 125% ใน 10 ปี", disabled: poor || null, hint: `ทรัพย์ −${p.amt} · ไมตรี +10 · ได้คืน ${Math.round(p.amt * 1.25)} ถ้าเขายังอยู่และยังดีกับเรา`, act: () => { if (P.treasury < p.amt) return "ทรัพย์ไม่พอแล้ว"; P.treasury -= p.amt; dplRel(p.pol, 10); dplS().loans.push({ pol: p.pol, amt: Math.round(p.amt * 1.25), due: S.year + 10 }); dplHist(p, "รับ"); return "ให้กู้แล้ว"; } },
      { label: "ปฏิเสธ", hint: "ไมตรี −6", act: () => { dplRel(p.pol, -6); dplHist(p, "ปฏิเสธ"); return "ปฏิเสธคำขอ"; } },
    ];
  },
};

function dplRefuseWarOdds(p) { const pol = S.polities[p.pol]; return clamp(0.25 + (p.ratio - 1.5) * 0.2 + ((pol && pol.aggr) || 0.5) * 0.3, 0.15, 0.85); }
EV.dpl_demand = {
  title: (p) => `${polName(p.pol)} ยื่นคำขาด`,
  body: (p) => `ทูตของ${polName(p.pol)}มาพร้อมกองทหารคุ้มกัน เรียก${p.type === "land" ? `ให้ยก${regName(p.r)}ให้` : `บรรณาการ ${p.amt}`} ถ้าไม่ยอม อาจเกิดสงคราม · ${dplWhy(p)}`,
  choices: (p) => {
    if (dplGone(p)) return dplGoneChoice();
    if (S.polities[p.pol].tributeTo === "P") return [{ label: "คำขาดตกไป", hint: `${polName(p.pol)}กลายเป็นเมืองบริวารของเราแล้ว`, act: () => { dplHist(p, "ตกไป"); return "คำขาดตกไป"; } }];
    const P = S.player, pw = dplRefuseWarOdds(p);
    const landOk = p.type === "land" && p.r && S.regions[p.r].owner === "P" && p.r !== P.capital && playerRegions().length > 1;
    const out = [];
    if (p.type === "land") out.push({ label: `ยก${regName(p.r)}ให้`, disabled: !landOk || null, hint: "ไมตรี +15 · ไม่รุกรานกัน 20 ปี · ชอบธรรม −6", act: () => {
      if (!(S.regions[p.r].owner === "P" && p.r !== P.capital && playerRegions().length > 1) || dplGone(p)) return "คำขาดตกไป";
      transferRegion(p.r, p.pol, 40); dplRel(p.pol, 15); if (!atWarWith(p.pol)) setTreaty(p.pol, "nap", S.year + 20); P.legit = clamp(P.legit - 6, 0, 100);
      log(`${S.nation} ยอมยก${regName(p.r)}ให้${polName(p.pol)}ตามคำขาด`, "bad"); dplHist(p, "ยอม"); return `ยก${regName(p.r)}ให้แล้ว`; } });
    else out.push({ label: `จ่ายบรรณาการ ${p.amt}`, disabled: P.treasury < p.amt || null, hint: "ไมตรี +12 · ไม่รุกรานกัน 15 ปี · ชอบธรรม −3", act: () => {
      if (P.treasury < p.amt || dplGone(p)) return "คำขาดตกไป";
      P.treasury -= p.amt; dplRel(p.pol, 12); if (!atWarWith(p.pol)) setTreaty(p.pol, "nap", S.year + 15); P.legit = clamp(P.legit - 3, 0, 100);
      log(`${S.nation} จ่ายบรรณาการ ${p.amt} แก่${polName(p.pol)}`, "bad"); dplHist(p, "ยอม"); return "จ่ายบรรณาการแล้ว"; } });
    out.unshift({ label: "ปฏิเสธ", hint: `โอกาสเกิดสงคราม ${pct(pw)}% · ถ้าไม่รบ ชอบธรรม +3 ไมตรี −15`, act: () => {
      dplHist(p, "ปฏิเสธ");
      if (dplGone(p)) return "คำขาดตกไป";
      if (!atWarWith(p.pol) && !dipNoWar(p.pol) && S.player.tributeTo !== p.pol && rng() < pw) {
        const w = declareWar(p.pol, p.pol);
        const tgt = p.type === "land" && S.regions[p.r].owner === "P" ? p.r : null;
        if (w && tgt && !w.esieges.some((s) => s.r === tgt)) w.esieges.push({ r: tgt, prog: 0, y: S.year });
        return `${polName(p.pol)} ประกาศสงคราม ดูแนวรบที่แท็บการทูต`;
      }
      dplRel(p.pol, -15); P.legit = clamp(P.legit + 3, 0, 100);
      return `${polName(p.pol)} ถอยไปก่อน แต่ยังผูกใจเจ็บ`; } });
    return out;
  },
};

function dplLoanTick() {
  const D = dplS(); if (!D.loans.length) return;
  D.loans = D.loans.filter((l) => {
    if (l.due > S.year) return true;
    if (dplPolAlive(l.pol) && S.polities[l.pol].rel > -20) { S.player.treasury += l.amt; dplRel(l.pol, 5); log(`${polName(l.pol)} ใช้หนี้คืน ${l.amt}`, "good"); }
    else log(`${polName(l.pol)} ไม่ใช้หนี้ ${l.amt} ที่ยืมไป`, "bad");
    return false;
  });
}

/* ============================================================
 * 2) International organisation
 * ============================================================ */
const DPL_NAMES_OLD = ["สมาพันธ์ลุ่มน้ำโขง", "สมาพันธ์แว่นแคว้นสุวรรณภูมิ", "สหพันธ์เมืองแหลมทอง", "สมาพันธ์ไมตรีแห่งขวัญ"];
const DPL_NAMES_NEW = ["สมาคมประชาชาติลุ่มน้ำโขง", "สันนิบาตสุวรรณภูมิ", "ประชาคมอุษาคเนย์", "สหพันธ์ทะเลใต้", "สมัชชาแห่งขวัญ"];
const DPL_MAX = 16;
function dplOrg() { return S.player.dpl ? S.player.dpl.org : null; }
function dplModern() { return S.year >= 1900; }
function dplNames() { return (dplModern() ? DPL_NAMES_NEW : DPL_NAMES_OLD).concat([`สันนิบาตแห่ง${S.nation}`]); }
function dplFoundCost() { return Math.round(Math.max(30, dplIncome() * 3)); }
function dplDues() { const O = dplOrg(); return O ? Math.max(0.5, dplIncome() * (0.03 + 0.004 * O.members.length)) : 0; }
function dplFounders() {
  const P = S.player, set = new Set();
  allies().forEach((id) => set.add(id));
  vassals().forEach((v) => set.add(v.id));
  if (dplModern()) Object.keys(dip().t).forEach((id) => { if (hasTradePact(id) && dplPolAlive(id) && S.polities[id].rel >= 15) set.add(id); });
  return [...set].filter((id) => dplPolAlive(id) && id !== P.tributeTo && polityRegions(id).length).slice(0, 10);
}
function dplFoundInfo() {
  const P = S.player;
  if (dplOrg()) return null;
  if (S.year < -300 || !playerRegions().length) return null;
  const f = dplFounders(), cost = dplFoundCost();
  const why = P.tributeTo ? "เราเป็นเมืองขึ้นอยู่ ก่อตั้งองค์การไม่ได้"
    : f.length < 2 && !au26_anyOther() ? "ไม่เหลือรัฐอื่นบนแผนที่ให้ร่วมก่อตั้ง เราครองทุกแผ่นดินแล้ว"
    : f.length < 2 ? (dplModern() ? "ต้องมีพันธมิตร เมืองบริวาร หรือคู่สัญญาการค้า (ไมตรี 15+) อย่างน้อย 2 รัฐ" : "ต้องมีพันธมิตรหรือเมืองบริวารอย่างน้อย 2 รัฐ")
    : P.influence < 20 ? "อิทธิพลไม่พอ (ต้องการ 20)" : P.treasury < cost ? `ทรัพย์ไม่พอ (ต้องการ ${cost})` : "";
  return { ok: !why, why, founders: f, cost };
}
function dplFound(name) {
  const k = dplFoundInfo(), P = S.player, D = dplS();
  if (!k || !k.ok) return { ok: false, msg: k ? k.why : "ก่อตั้งไม่ได้" };
  name = String(name || dplNames()[0]).slice(0, 60);
  P.influence -= 20; P.treasury -= k.cost;
  D.org = { name, since: S.year, members: k.founders.slice(), joined: {}, nextRes: S.year + 4 + Math.floor(rng() * 3), market: false, defence: 0, peace: [], arrears: 0, inv: {}, log: [], votes: 0 };
  k.founders.forEach((id) => { D.org.joined[id] = S.year; dplRel(id, 5); });
  P.legit = clamp(P.legit + 3, 0, 100);
  log(`${S.nation} ก่อตั้ง${name} สมาชิกแรกเริ่ม ${k.founders.map(polName).join(", ")}`, "diverge");
  addDivergenceOnce("dpl_org", `${S.nation} ก่อตั้ง${name}`);
  dplSyncLasting();
  return { ok: true, msg: `ก่อตั้ง${name}แล้ว` };
}
function dplDisband() {
  const D = dplS(), O = D.org; if (!O) return { ok: false, msg: "ไม่มีองค์การ" };
  O.members.forEach((id) => dplRel(id, -5));
  S.player.legit = clamp(S.player.legit - 3, 0, 100);
  log(`${S.nation} ยุบ${O.name}`, "info");
  D.org = null; dplSyncLasting();
  return { ok: true, msg: `ยุบ${O.name}แล้ว` };
}
function dplInviteOdds(id) {
  const P = S.player, pol = S.polities[id], O = dplOrg();
  return clamp(0.15 + pol.rel / 90 + (pol.faith === P.religion.key ? 0.15 : 0) + (hasTradePact(id) ? 0.15 : 0) + (isAlly(id) ? 0.25 : 0) + (pol.tributeTo === "P" ? 0.4 : 0) + (O ? O.members.length * 0.02 : 0) - (pol.type === "empire" ? 0.15 : 0), 0.03, 0.95);
}
function dplInviteInfo(id, reachable) {
  const O = dplOrg(), P = S.player, pol = S.polities[id];
  if (!O || !pol || id === "P" || O.members.includes(id)) return null;
  const cd = O.inv[id] > S.year ? O.inv[id] : 0;
  const why = !pol.alive ? "รัฐนี้ไม่อยู่แล้ว" : !reachable ? "อยู่ไกลเกินไป" : pol.type === "tribe" ? "ชนเผ่ายังไม่เข้าร่วมองค์การ"
    : pol.tributeTo && pol.tributeTo !== "P" ? `เป็นเมืองขึ้นของ${polName(pol.tributeTo)}` : P.tributeTo === id ? "เป็นเจ้าเหนือหัวของเรา"
    : atWarWith(id) ? "กำลังรบกันอยู่" : O.members.length >= DPL_MAX ? "สมาชิกเต็มแล้ว" : cd ? `เชิญได้อีกครั้ง ${fmtYear(cd)}` : P.influence < 8 ? "อิทธิพลไม่พอ" : "";
  return { ok: !why, why, p: dplInviteOdds(id) };
}
function dplInvite(id, roll) {
  const O = dplOrg(), P = S.player;
  if (!O) return { ok: false, msg: "ยังไม่มีองค์การ" };
  if (P.influence < 8 || !dplPolAlive(id) || O.members.includes(id)) return { ok: false, msg: "เชิญไม่ได้" };
  P.influence -= 8;
  const p = dplInviteOdds(id);
  if (roll < p) {
    O.members.push(id); O.joined[id] = S.year; dplRel(id, 5);
    dplOrgLog(`${polName(id)} เข้าร่วม`);
    log(`${polName(id)} เข้าร่วม${O.name}`, "good"); dplSyncLasting(); dplStat("join");
    return { ok: true, msg: `${polName(id)} ตอบรับเข้าร่วม${O.name}` };
  }
  O.inv[id] = S.year + 10; dplRel(id, -4);
  return { ok: false, msg: `${polName(id)} ปฏิเสธคำเชิญ ไมตรี −4` };
}
function dplExpel(id) {
  const O = dplOrg(); if (!O || !O.members.includes(id)) return { ok: false, msg: "ไม่ใช่สมาชิก" };
  dplLeave(id, "ถูกขับออก"); dplRel(id, -20);
  return { ok: true, msg: `ขับ${polName(id)}ออกจาก${O.name}` };
}
function dplLeave(id, why) {
  const O = dplOrg(); if (!O) return;
  O.members = O.members.filter((x) => x !== id); delete O.joined[id];
  O.inv[id] = S.year + 15;
  dplOrgLog(`${polName(id)} ${why}`);
  log(`${polName(id)} ออกจาก${O.name} (${why})`, "world"); dplSyncLasting(); dplStat("leave");
}
function dplOrgLog(t) { const O = dplOrg(); if (!O) return; O.log.push({ y: S.year, t }); if (O.log.length > 5) O.log = O.log.slice(-5); }

/* membership bonus as a standing institution: trade (×35 on the trade target), and treasury with a common market */
function dplSyncLasting() {
  const P = S.player, O = dplOrg();
  const cur = P.lasting.find((l) => l.dplOrg);
  if (!O) { if (cur) P.lasting = P.lasting.filter((l) => !l.dplOrg); return; }
  const mods = { trade: Math.round((Math.min(0.15, 0.015 * O.members.length) + (O.market ? 0.06 : 0)) * 1000) / 1000 };
  if (O.market) mods.treasury = 0.03;
  const name = `ความร่วมมือใน${O.name}`;
  if (cur && cur.name === name && JSON.stringify(cur.mods) === JSON.stringify(mods)) return;
  P.lasting = P.lasting.filter((l) => !l.dplOrg);
  P.lasting.push({ name, mods, desc: `สมาชิก ${O.members.length} รัฐ${O.market ? " · ตลาดร่วม" : ""}`, until: null, dplOrg: true });
}

const DPL_RES = {
  mediate:  { name: "ไกล่เกลี่ยสงครามระหว่างเรากับสมาชิก", prior: 0.65 },
  sanction: { name: "คว่ำบาตรสมาชิกที่รุกรานผู้อื่น", prior: 0.5 },
  peace:    { name: "ส่งกองกำลังรักษาสันติภาพ", prior: 0.55 },
  market:   { name: "ตั้งตลาดร่วม", prior: 0.6 },
  defence:  { name: "สัญญาป้องกันร่วม", prior: 0.5 },
  fund:     { name: "กองทุนพัฒนาร่วม", prior: 0.7 },
};
function dplPeaceCost() { return Math.round(Math.max(15, dplIncome() * 2)); }
function dplFundCost() { return Math.round(Math.max(10, dplDues() * 4)); }
function dplPickRes(ctx) {
  const O = dplOrg(), D = dplS(), out = [], mem = O.members;
  cw().forEach((w) => { const e = warSide(w).find((id) => mem.includes(id)); if (e) out.push({ w: 5, p: { k: "mediate", a: e } }); });
  const seen = new Set();
  D.hits.filter((h) => h.y > S.year - 12 && ctx.alive(h.a) && ctx.alive(h.d)).forEach((h) => {
    const key = h.a + ">" + h.d; if (seen.has(key)) return; seen.add(key);
    const near = (id) => mem.includes(id) || ctx.border.has(id);
    if (mem.includes(h.a) && near(h.d)) out.push({ w: 4, p: { k: "sanction", a: h.a, b: h.d, r: h.r } });
    else if ((mem.includes(h.d) || (ctx.border.has(h.a) && ctx.border.has(h.d))) && !O.peace.some((x) => x[2] > S.year && x[0] === h.a && x[1] === h.d)) out.push({ w: 3, p: { k: "peace", a: h.a, b: h.d, r: h.r } });
  });
  if (!O.market && mem.length >= 3) out.push({ w: 2, p: { k: "market" } });
  if (!(O.defence > S.year) && mem.length >= 2) out.push({ w: 2, p: { k: "defence" } });
  if (!(O.lastFund > S.year - 25)) out.push({ w: 1, p: { k: "fund" } });
  if (!out.length) return null;
  let roll = rng() * out.reduce((a, x) => a + x.w, 0);
  for (const x of out) { roll -= x.w; if (roll <= 0) return x.p; }
  return out[out.length - 1].p;
}
/* each AI member: half its own leaning (prior), half following the player by relations; parties to the case vote their interest */
function dplVoteP(p, id, mine) {
  const pr = DPL_RES[p.k].prior, rel = S.polities[id] ? S.polities[id].rel : 0;
  if ((p.k === "sanction" || p.k === "peace") && id === p.a) return 0;
  if ((p.k === "sanction" || p.k === "peace") && id === p.b) return 1;
  if (p.k === "mediate" && id === p.a) { const w = warWith(id); return w && warScore(w) > 0 ? 0.9 : 0.4; }
  const follow = clamp(0.5 + rel / 100, 0.05, 0.95);
  return mine === true ? pr * 0.5 + follow * 0.5 : mine === false ? pr * 0.5 + (1 - follow) * 0.5 : pr;
}
function dplExpectYes(p, mine) { const O = dplOrg(); return O ? O.members.reduce((a, id) => a + dplVoteP(p, id, mine), 0) : 0; }
function dplResText(p) {
  const O = dplOrg();
  if (p.k === "mediate") return `${polName(p.a)}ซึ่งเป็นสมาชิก กำลังรบกับเรา สมาชิกอื่นเสนอให้สงบศึกโดยต่างฝ่ายถือครองที่ยึดได้`;
  if (p.k === "sanction") return `${polName(p.a)}ซึ่งเป็นสมาชิก ยึด${regName(p.r)}ไปจาก${polName(p.b)} ที่ประชุมเสนอให้คว่ำบาตร ตัดการค้า และเรียกให้คืนเมือง ถ้าไม่ยอม จะถูกขับออก`;
  if (p.k === "peace") return `${polName(p.a)}ยึด${regName(p.r)}ไปจาก${polName(p.b)} ที่ประชุมเสนอให้ส่งกองกำลังรักษาสันติภาพไปคั่นกลาง 20 ปี และเรียกให้คืนเมือง เราออกค่าใช้จ่าย ${dplPeaceCost()}`;
  if (p.k === "market") return `เสนอให้ลดด่านภาษีระหว่างสมาชิกทั้ง ${O.members.length} รัฐ การค้าและรายได้ของเราเพิ่มขึ้น`;
  if (p.k === "defence") return "เสนอให้สมาชิกทุกรัฐสัญญาไม่รุกรานกันและร่วมกันป้องกัน 30 ปี ถ้าสมาชิกถูกรัฐนอกองค์การรุกราน ที่ประชุมจะเรียกประชุมทันที";
  return `เสนอให้ตั้งกองทุนช่วยสมาชิกที่ยากจน เราออกทุน ${dplFundCost()}`;
}
function dplApplyRes(p) {
  const O = dplOrg(), P = S.player;
  if (p.k === "mediate") { const w = warWith(p.a); if (!w) return "สงครามจบไปแล้ว"; return makePeace(w, "white", 0).text; }
  if (p.k === "sanction") {
    dplRel(p.a, -15); setTreaty(p.a, "trade", false); dplRel(p.b, 8);
    if (S.regions[p.r].owner === p.a && dplPolAlive(p.b)) {
      if (rng() < dplEnforceOdds(p.a)) { transferRegion(p.r, p.b, 40); log(`${polName(p.a)} ยอมคืน${regName(p.r)}แก่${polName(p.b)}ตามมติของ${O.name}`, "world"); return `${polName(p.a)} ยอมคืน${regName(p.r)}`; }
      if (O.members.includes(p.a)) dplLeave(p.a, "ไม่ยอมรับมติคว่ำบาตร");
      return `${polName(p.a)} ไม่ยอมคืนเมืองและออกจากองค์การ`;
    }
    return `คว่ำบาตร${polName(p.a)}แล้ว`;
  }
  if (p.k === "peace") {
    P.treasury = Math.max(0, P.treasury - dplPeaceCost());
    O.peace.push([p.a, p.b, S.year + 20]); dplRel(p.b, 10); dplRel(p.a, -10); P.legit = clamp(P.legit + 2, 0, 100);
    if (S.regions[p.r].owner === p.a && dplPolAlive(p.b) && rng() < dplEnforceOdds(p.a)) { transferRegion(p.r, p.b, 40); log(`กองกำลังรักษาสันติภาพของ${O.name}คืน${regName(p.r)}แก่${polName(p.b)}`, "world"); return `กองกำลังรักษาสันติภาพเข้าประจำการ ${polName(p.a)} คืน${regName(p.r)}`; }
    return "กองกำลังรักษาสันติภาพเข้าประจำการ 20 ปี";
  }
  if (p.k === "market") { O.market = true; O.members.forEach((id) => dplRel(id, 4)); dplSyncLasting(); return "ตั้งตลาดร่วมแล้ว"; }
  if (p.k === "defence") {
    O.defence = S.year + 30;
    O.members.forEach((id) => { dplRel(id, 5); if (!atWarWith(id) && S.polities[id].tributeTo !== "P" && P.tributeTo !== id) setTreaty(id, "nap", Math.max(hasNap(id) ? treaty(id).nap : 0, O.defence)); });
    return "สมาชิกลงนามป้องกันร่วม 30 ปี";
  }
  O.lastFund = S.year;
  const c = dplFundCost(); P.treasury = Math.max(0, P.treasury - c); O.members.forEach((id) => dplRel(id, 5)); P.legit = clamp(P.legit + 1, 0, 100);
  return `ตั้งกองทุนแล้ว ทรัพย์ −${c}`;
}
function dplVote(p, mine) {
  const O = dplOrg(); let yes = mine === true ? 2 : 0, no = mine === false ? 2 : 0;
  O.members.forEach((id) => { if (rng() < dplVoteP(p, id, mine)) yes++; else no++; });
  const passed = yes > no;
  O.votes = (O.votes || 0) + 1; dplStat(passed ? "res_pass" : "res_fail"); dplStat("res_" + p.k);
  let res = "";
  if (passed) res = dplApplyRes(p);
  else if (mine === true) { S.player.legit = clamp(S.player.legit - 1, 0, 100); }
  const t = `มติ${DPL_RES[p.k].name} ${passed ? "ผ่าน" : "ตกไป"} (${yes} ต่อ ${no})`;
  dplOrgLog(t);
  log(`ที่ประชุม${O.name}: ${t}`, "world");
  return res ? `${t} · ${res}` : t;
}
EV.dpl_res = {
  title: (p) => `ที่ประชุม${dplOrg() ? dplOrg().name : "องค์การ"}: ${DPL_RES[p.k].name}`,
  body: (p) => { const O = dplOrg(); if (!O) return "องค์การถูกยุบไปแล้ว"; if (!O.members.length) return "ไม่เหลือรัฐสมาชิกให้ประชุมแล้ว"; return `${dplResText(p)} · ในฐานะผู้ก่อตั้ง เรามี 2 เสียง สมาชิก ${O.members.length} รัฐลงคะแนนตามไมตรีกับเรา · ถ้าเราสนับสนุน คาดว่าจะได้เสียงเห็นชอบราว ${Math.round(dplExpectYes(p, true))} จาก ${O.members.length}`; },
  choices: (p) => {
    const O = dplOrg();
    const stale = !O || !O.members.length || (p.a && !dplPolAlive(p.a)) || (p.b && !dplPolAlive(p.b)) || (p.k === "mediate" && !warWith(p.a))
      || (p.k === "sanction" && !O.members.includes(p.a)) || ((p.k === "sanction" || p.k === "peace") && p.r && (!S.regions[p.r] || S.regions[p.r].owner !== p.a));
    if (stale) return [{ label: "วาระนี้ตกไป", hint: "", act: () => "วาระนี้ตกไป" }];
    const cost = p.k === "peace" ? dplPeaceCost() : p.k === "fund" ? dplFundCost() : 0;
    return [
      { label: "สนับสนุนและนำเสนอ", hint: `คาดว่าเห็นชอบ ${Math.round(dplExpectYes(p, true))}/${O.members.length}${cost ? ` · ถ้าผ่าน ทรัพย์ −${cost}` : ""}`, act: () => (dplOrg() ? dplVote(p, true) : "") },
      { label: "คัดค้าน", hint: `คาดว่าเห็นชอบ ${Math.round(dplExpectYes(p, false))}/${O.members.length}`, act: () => (dplOrg() ? dplVote(p, false) : "") },
      { label: "งดออกเสียง", hint: "ให้สมาชิกตัดสินกันเอง", act: () => (dplOrg() ? dplVote(p, null) : "") },
    ];
  },
};

function dplOrgTick(dt) {
  const D = dplS(), O = D.org, P = S.player; if (!O) return;
  O.members.slice().forEach((id) => {
    const pol = S.polities[id];
    if (!pol || !pol.alive || !polityRegions(id).length) { O.members = O.members.filter((x) => x !== id); dplOrgLog(`${pol ? pol.name : id} สิ้นสภาพรัฐ`); dplSyncLasting(); return; }
    if (pol.tributeTo && pol.tributeTo !== "P") { dplLeave(id, `ตกเป็นเมืองขึ้นของ${polName(pol.tributeTo)}`); return; }
    if (P.tributeTo === id) dplLeave(id, "กลายเป็นเจ้าเหนือหัวของเรา");
  });
  if (!O.members.length) { // nobody left to cooperate with (e.g. we now hold their lands): the body ends, no dues for nothing
    log(`${O.name} สิ้นสภาพ เพราะไม่เหลือรัฐสมาชิกนอกจาก${S.nation}`, "info");
    D.org = null; dplSyncLasting(); return;
  }
  O.peace = O.peace.filter((x) => x[2] > S.year);
  // dues
  const due = dplDues() * dt;
  if (P.treasury >= due + O.arrears) { P.treasury -= due + O.arrears; O.arrears = 0; }
  else { const pay = Math.min(P.treasury, due); P.treasury -= pay; O.arrears += due - pay; }
  // members drift closer, or apart when we do not pay
  O.members.forEach((id) => { const pol = S.polities[id]; if (O.arrears > 0) pol.rel = clamp(pol.rel - 0.3 * dt, -100, 100); else if (pol.rel < 60) pol.rel = clamp(pol.rel + 0.25 * dt, -100, 100); });
  // soured members leave
  O.members.slice().forEach((id) => {
    const rel = S.polities[id].rel;
    const pLeave = (rel < -10 ? 0.06 : 0) + (O.arrears > dplDues() * 8 ? 0.03 : 0);
    if (pLeave && chance(pLeave, dt)) dplLeave(id, O.arrears > dplDues() * 8 && rel >= -10 ? "เพราะเราค้างค่าบำรุง" : "เพราะไมตรีเสื่อมลง");
  });
  // resolutions
  if (O.members.length && S.year >= O.nextRes && !S.queue.some((e) => e.def === "dpl_res" || e.def === "gameover")) {
    O.nextRes = S.year + 5 + Math.floor(rng() * 4);
    const p = dplPickRes(dplCtx());
    if (p) queueEvent("dpl_res", p);
  }
  dplSyncLasting();
}

/* ============================================================
 * register
 * ============================================================ */
MODS.push({
  id: "diplo",
  tick(dt) {
    if (!playerRegions().length) return;
    dplTrack();
    dplLoanTick();
    dplOfferTick(dt);
    dplOrgTick(dt);
  },
  regionActions(rid) {
    const O = dplOrg(), r = S.regions[rid]; if (!O || !r) return [];
    const pol = S.polities[r.owner]; if (!pol) return [];
    if (O.members.includes(pol.id)) return [];
    const k = dplInviteInfo(pol.id, reachOf(rid) !== null); if (!k) return [];
    return [{ id: "dpl_invite", label: `เชิญเข้าร่วม${O.name}`, cost: "อิทธิพล 8", ok: k.ok, hint: k.ok ? "สมาชิกไมตรีค่อยๆ ดีขึ้น การค้าเพิ่ม" : k.why, odds: k.p }];
  },
  doAction(rid, act) {
    if (act !== "dpl_invite") return null;
    const r = S.regions[rid]; if (!r) return { ok: false, msg: "ทำไม่ได้" };
    const res = dplInvite(r.owner, rng());
    return { ok: res.ok, msg: res.msg };
  },
  pane(tab) { return tab === "dip" ? dplPane() : []; },
  load() { const D = S.player.dpl; if (D) { dplS(); if (D.org) { const O = D.org; ["joined", "inv"].forEach((k) => { if (!O[k]) O[k] = {}; }); ["peace", "log", "members"].forEach((k) => { if (!O[k]) O[k] = []; }); } } },
  fuzz(r) {
    const P = S.player, k = r();
    P.influence = Math.min(100, P.influence + 25); P.treasury += 200;
    if (k < 0.3) { const p = dplPickOffer(); if (p) dplQueueOffer(p); return; }
    if (!dplOrg()) {
      const f = dplFoundInfo();
      if (f && !f.ok && f.founders.length < 2 && S.year >= -300 && r() < 0.3) {
        // make friends so the organisation can be founded in this run
        const ctx = dplCtx(); const ids = Object.keys(S.polities).filter((id) => ctx.alive(id) && ctx.reach(id) && S.polities[id].type !== "tribe" && !atWarWith(id) && !S.polities[id].tributeTo && P.tributeTo !== id);
        ids.slice(0, 3).forEach((id) => { S.polities[id].rel = Math.max(S.polities[id].rel, 45); if (!isAlly(id)) dplMakePact(id, "ally", 0); });
      }
      const g = dplFoundInfo(); if (g && g.ok) { const ns = dplNames(); dplFound(ns[Math.floor(r() * ns.length)]); }
      return;
    }
    const O = dplOrg();
    if (k < 0.6) { const ctx = dplCtx(); const ids = Object.keys(S.polities).filter((id) => ctx.alive(id) && ctx.reach(id)); if (ids.length) { const id = ids[Math.floor(r() * ids.length)]; const i = dplInviteInfo(id, true); if (i && i.ok) dplInvite(id, r()); } }
    else if (k < 0.8) { O.nextRes = S.year; }
    else if (k < 0.85 && O.members.length) dplExpel(O.members[Math.floor(r() * O.members.length)]);
    else if (k < 0.87) dplDisband();
  },
});

/* ---------- dip tab ---------- */
function dplPane() {
  const out = [], O = dplOrg(), D = S.player.dpl;
  if (O) {
    const ctx = dplCtx(), dues = dplDues();
    const cands = Object.keys(S.polities).filter((id) => ctx.alive(id) && !O.members.includes(id) && S.polities[id].type !== "tribe" && ctx.reach(id))
      .map((id) => ({ id, k: dplInviteInfo(id, true) })).filter((x) => x.k).sort((a, b) => b.k.p - a.k.p).slice(0, 5);
    out.push(el("div", { class: "card", style: "border-color:var(--gold)" },
      el("div", { class: "row between" }, el("b", { text: O.name }), tag(dplModern() ? "องค์การระหว่างประเทศ" : "สมาพันธ์", "gold")),
      el("div", { class: "small muted", text: `ก่อตั้ง ${fmtYear(O.since)} · สมาชิก ${O.members.length} รัฐ · ค่าบำรุงปีละ ${Math.round(dues * 10) / 10}${O.arrears > 0 ? ` · ค้างจ่าย ${Math.round(O.arrears)}` : ""}` }),
      el("div", { class: "tags", style: "margin:4px 0" }, O.market ? tag("ตลาดร่วม", "good") : null, O.defence > S.year ? tag(`ป้องกันร่วมถึง ${fmtYear(O.defence)}`, "good") : null, O.peace.length ? tag(`กองกำลังรักษาสันติภาพ ${O.peace.length}`, "") : null, tag(`ประชุมครั้งหน้า ${fmtYear(O.nextRes)}`, "")),
      el("div", { class: "list" }, O.members.map((id) => el("div", { class: "row between small", style: "padding:2px 0" },
        el("span", { text: `${polName(id)} · ไมตรี ${Math.round(S.polities[id].rel)}` }),
        el("button", { class: "btn ghost sm", onclick: () => { const r = dplExpel(id); queueToast(r.msg); flushToasts(); renderAll(); } }, "ขับออก")))),
      O.log.length ? el("div", { class: "small muted", style: "margin-top:4px", text: O.log.slice(-3).map((x) => `${fmtYear(x.y)} ${x.t}`).join(" · ") }) : null,
      cands.length ? el("div", { class: "small", style: "margin-top:6px", text: "เชิญเข้าร่วม (อิทธิพล 8)" }) : null,
      cands.map((x) => el("div", { class: "row between small", style: "padding:2px 0" },
        el("span", { text: `${polName(x.id)} · โอกาส ${pct(x.k.p)}%` }),
        el("button", { class: "btn sm", disabled: !x.k.ok || null, title: x.k.why || "", onclick: () => { const r = dplInvite(x.id, rng()); queueToast(r.msg); flushToasts(); renderAll(); } }, "เชิญ"))),
      el("div", { class: "small muted", style: "margin-top:6px", text: "สมาชิกไมตรีค่อยๆ ดีขึ้น การค้าเพิ่มตามจำนวนสมาชิก มติที่ประชุมมาเป็นเหตุการณ์ทุก 5–8 ปี" }),
      el("button", { class: "btn ghost sm", style: "margin-top:6px", onclick: () => { const r = dplDisband(); queueToast(r.msg); flushToasts(); renderAll(); } }, "ยุบองค์การ")));
  } else {
    const k = dplFoundInfo();
    if (k) {
      const names = dplNames(); if (!names.includes(UI.dplName)) UI.dplName = names[0];
      const sel = pickChips({ label: "เลือกชื่อองค์การ", cls: "wide", value: UI.dplName, onChange: (v) => { UI.dplName = v; renderPane(); }, items: names.map((n) => ({ v: n, icon: "🤝", t: n })) });
      out.push(el("div", { class: "card" },
        el("div", { class: "row between" }, el("b", { text: dplModern() ? "ก่อตั้งองค์การระหว่างประเทศ" : "ก่อตั้งสมาพันธ์" }), tag(`ทรัพย์ ${k.cost} อิทธิพล 20`, "")),
        el("div", { class: "small muted", text: k.founders.length ? `สมาชิกแรกเริ่ม: ${k.founders.map(polName).join(", ")}` : "ยังไม่มีรัฐที่พร้อมร่วมก่อตั้ง" }),
        el("div", { style: "margin-top:6px" }, sel,
          el("button", { class: "btn sm", disabled: !k.ok || null, title: k.why || "", onclick: () => { const r = dplFound(UI.dplName); queueToast(r.msg); flushToasts(); renderAll(); } }, "ก่อตั้ง")),
        k.ok ? null : el("div", { class: "small muted", text: k.why })));
    }
  }
  if (D && D.hist.length) {
    out.push(el("div", { class: "card small" }, el("b", { text: "ทูตต่างแดนที่มาหาเรา" }),
      D.hist.slice().reverse().map((h) => el("div", { class: "muted", text: `${fmtYear(h.y)} ${h.n}: ${DPL_KINDS[h.k] || h.k} (${h.a})` }))));
  }
  return out;
}

/* ---------- manual ---------- */
GUIDE_MOD.push({
  id: "dpl_offers", title: "ทูตต่างแดนมาเสนอเอง",
  body: [
    "ตั้งแต่ 500 ปีก่อน ค.ศ. รัฐอื่นส่งทูตมาหาเราเอง โอกาสต่อปี = 0.2 × (0.6 + จำนวนเมืองของเรา/25) จำกัด 0.6–1.8 เท่า และเว้นอย่างน้อย 2–4 ปีระหว่างคณะทูต เฉลี่ยราวทุก 6–10 ปี อาณาจักรใหญ่ได้รับบ่อยกว่า รัฐเดียวกันจะไม่มาซ้ำภายใน 20 ปี (คำขาด 30 ปี)",
    "ผู้ที่มาต้องติดต่อถึงกันได้ ไม่ใช่ชนเผ่า ไม่ใช่เมืองบริวารหรือเจ้าเหนือหัวของเรา น้ำหนักของข้อเสนอขึ้นกับไมตรี ศาสนาเดียวกัน ศัตรูร่วม กำลังทัพเทียบกัน และการมีพรมแดนติดกัน",
    "ศัตรูร่วม: รัฐที่เพิ่งยึดเมืองของเขา (25 ปี) และไม่เป็นมิตรกับเรา หรือรัฐที่กำลังรบกับเราและติดพรมแดนเขา หรือรัฐใหญ่ที่ติดทั้งสองฝ่ายและแข็งกว่าเกิน 1.2 เท่า",
    "พันธมิตร: ไมตรี 25+ และมีศัตรูร่วม · ชวนร่วมรบ: ไมตรี 15+ ศัตรูร่วมติดพรมแดนเรา ตอบรับ = เป็นพันธมิตรและประกาศสงครามทันที · สัญญาการค้า: ไมตรี 0+ · ไม่รุกราน: ติดพรมแดน ไมตรี −20+ และเขาอ่อนกว่า (ทัพน้อยกว่า 80% ของเรา) หรือมีศัตรูร่วม — ตอบรับแล้วได้สัญญาเดียวกับที่เราไปขอเอง",
    "ดองสายสัมพันธ์: เฉพาะเมื่อเราสืบทอดอำนาจทางสายเลือด และมีญาติอายุ 16–38 ที่ไม่ใช่รัชทายาท ยอมให้ไป = ไมตรี +20 ไม่รุกรานกัน 25 ปี ชอบธรรม +2 แต่ญาติผู้นั้นพ้นจากสายสืบทอด",
    "ขอความช่วยเหลือ: รัฐที่เพิ่งเสียเมือง (10 ปี) ขอทรัพย์ = max(20, รายได้ × 4) ให้เปล่าไมตรี +22 หรือให้กู้ ได้คืน 125% ใน 10 ปีถ้าเขายังอยู่และไมตรีเกิน −20",
    "คำขาด: เพื่อนบ้านที่ทัพใหญ่กว่าเรา 1.6 เท่าขึ้นไปและไมตรี −20 หรือต่ำกว่า เรียกบรรณาการ max(25, รายได้ × (3 + อัตราส่วนทัพ จำกัด 4)) หรือเมืองชายแดน ปฏิเสธได้เสมอ โอกาสเกิดสงคราม = 0.25 + (อัตราส่วน − 1.5) × 0.2 + ความก้าวร้าว × 0.3 จำกัด 15–85% ถ้าไม่รบ ชอบธรรม +3 ไม่มีการเสียเมืองโดยไม่รู้ตัว",
  ],
});
GUIDE_MOD.push({
  id: "dpl_org", title: "องค์การระหว่างประเทศ",
  body: [
    "ก่อตั้งได้ตั้งแต่ 300 ปีก่อน ค.ศ. เป็นสมาพันธ์ ต้องมีพันธมิตรหรือเมืองบริวารอย่างน้อย 2 รัฐ ตั้งแต่ ค.ศ. 1900 เป็นองค์การสมัยใหม่ นับคู่สัญญาการค้าที่ไมตรี 15+ ด้วย ค่าก่อตั้ง ทรัพย์ max(30, รายได้ × 3) อิทธิพล 20 ตั้งได้ครั้งละหนึ่งองค์การ",
    "เชิญรัฐอื่น (อิทธิพล 8): โอกาส = 0.15 + ไมตรี/90 + ศาสนาเดียวกัน 0.15 + สัญญาการค้า 0.15 + พันธมิตร 0.25 + เมืองบริวาร 0.4 + สมาชิก × 0.02 − จักรวรรดิ 0.15 จำกัด 3–95% ปฏิเสธแล้วเชิญใหม่ได้ใน 10 ปี สมาชิกได้สูงสุด 16 รัฐ",
    "ค่าบำรุงต่อปี = max(0.5, รายได้ × (0.03 + 0.004 × จำนวนสมาชิก)) ถ้าค้างจ่าย ไมตรีสมาชิก −0.3/ปี และถ้าค้างเกิน 8 ปี สมาชิกอาจลาออก",
    "ประโยชน์: ไมตรีสมาชิก +0.25/ปี (ถึง 60) การค้า +min(0.15, 0.015 × สมาชิก) × 35 ที่เป้าการค้า ตลาดร่วมเพิ่มอีก 0.06 × 35 และรายได้ +3% สมาชิกที่ไมตรีต่ำกว่า −10 ลาออกได้ราว 6%/ปี",
    "มติที่ประชุมมาทุก 5–8 ปี: ไกล่เกลี่ยสงครามเรากับสมาชิก (สงบศึกแบบต่างฝ่ายถือครอง) คว่ำบาตรสมาชิกที่ยึดเมืองผู้อื่น ส่งกองกำลังรักษาสันติภาพ 20 ปี ตั้งตลาดร่วม สัญญาป้องกันร่วม 30 ปี (ไม่รุกรานกันทุกสมาชิก) และกองทุนพัฒนา",
    "การลงคะแนน: เรามี 2 เสียงในฐานะผู้ก่อตั้ง สมาชิกแต่ละรัฐเห็นชอบด้วยโอกาส = ครึ่งหนึ่งตามความเห็นของตัวเอง + ครึ่งหนึ่งตามเรา (0.5 + ไมตรี/100) ผู้ถูกกล่าวหาคัดค้านเสมอ ผู้เสียหายเห็นชอบเสมอ มติผ่านเมื่อเห็นชอบมากกว่าคัดค้าน",
    "ผู้รุกรานจะคืนเมืองด้วยโอกาส = (ทัพเรา × 0.5 + กำลังสมาชิกอื่น × 0.3) / กำลังผู้รุกราน × 0.5 จำกัด 10–90% ถ้าไม่ยอมจะถูกขับออก ระหว่างมีกองกำลังรักษาสันติภาพ ถ้ายังยึดเมืองกันอีก จะถูกบังคับคืนด้วยโอกาสเดียวกัน",
  ],
});

/* ---------- English ---------- */
Object.assign(I18N_MOD, {
  "กองกำลังรักษาสันติภาพของ${…}บังคับให้${…}คืน${…}แก่${…}": "The peacekeepers of {1} force {2} to return {3} to {4}",
  "${…} ฝ่าแนวกองกำลังรักษาสันติภาพของ${…} ยึด${…}": "{1} breaks through the peacekeepers of {2} and takes {3}",
  "พันธมิตรทางทหาร": "Military alliance",
  "สัญญาการค้า": "Trade pact",
  "สัญญาไม่รุกราน": "Non-aggression pact",
  "ดองสายสัมพันธ์": "Royal marriage",
  "ชวนร่วมรบ": "Joint war",
  "ขอความช่วยเหลือ": "Request for aid",
  "ยื่นคำขาด": "Ultimatum",
  "รับ": "accepted",
  "เพราะมีศัตรูร่วมกันคือ${…} ซึ่งเพิ่งยึด${…}ไปจากเขา": "because we share an enemy, {1}, which recently took {2} from them",
  "เพราะมีศัตรูร่วมกันคือ${…} ซึ่งกำลังรบกับเราและมีพรมแดนติดเขา": "because we share an enemy, {1}, which is at war with us and borders them",
  "เพราะมีศัตรูร่วมกันคือ${…} รัฐใหญ่ที่มีพรมแดนติดทั้งสองฝ่าย": "because we share an enemy, {1}, a great power bordering us both",
  "เพราะเกรงกำลังทัพของเรา (ทัพเขาราว ${…}% ของทัพเรา)": "because they fear our army (theirs is about {1}% of ours)",
  "เพราะพ่อค้าของเขาอยากได้สินค้าจากแดนเรา": "because their merchants want our goods",
  "เพราะมีพรมแดนติดกัน ค้าขายได้สะดวก": "because we share a border and trade is easy",
  "เพื่อผูกสองราชวงศ์ให้เป็นเครือญาติ": "to bind the two dynasties as kin",
  "เพราะนับถือ${…}เหมือนกัน": "because we both follow {1}",
  "ไมตรีระหว่างกันอยู่ที่ ${…}": "relations stand at {1}",
  "เพราะทัพของเขาใหญ่กว่าเราราว ${…} เท่า และไม่ไว้ใจเรา (ไมตรี ${…})": "because their army is about {1}× ours and they distrust us (relations {2})",
  "ทูตกลับไปแล้ว": "The envoys have gone home",
  "${…}ไม่อยู่แล้ว": "{1} is gone",
  "${…}เป็นเมืองบริวารของเราแล้ว": "{1} is already our vassal",
  "${…}เป็นเจ้าเหนือหัวของเรา": "{1} is our overlord",
  "${…}กลายเป็นเมืองบริวารของเราแล้ว": "{1} has become our vassal",
  "ไม่เหลือรัฐสมาชิกให้ประชุมแล้ว": "No member states are left to meet",
  "${…} สิ้นสภาพ เพราะไม่เหลือรัฐสมาชิกนอกจาก${…}": "The {1} ceases to exist: no member state is left besides {2}",
  "ไม่เหลือรัฐอื่นบนแผนที่ให้ร่วมก่อตั้ง เราครองทุกแผ่นดินแล้ว": "No other state is left on the map to co-found it; we hold every land",
  "รัฐนั้นไม่อยู่แล้ว": "That state is gone",
  "${…} ทำ${…}กับ${…}": "{1} makes a {2} with {3}",
  "${…} เป็นพันธมิตรกับ${…}": "{1} allies with {2}",
  "${…} ส่งทูตมาเสนอ${…}": "{1} sends envoys offering a {2}",
  "คณะทูตของ${…}มาถึงเมืองหลวง ${…} · ${…}": "Envoys of {1} arrive at the capital. {2} · {3}",
  "ตอบรับ": "Accept",
  "ตอนนี้ทำสัญญากันไม่ได้แล้ว": "A pact is no longer possible",
  "มีสัญญานี้อยู่แล้ว": "This pact already exists",
  "ต้องไปช่วยเมื่อเขาถูกตี · ไมตรี +10": "Must help when they are attacked · relations +10",
  "การค้า +3 · ไมตรี +10": "Trade +3 · relations +10",
  "ไม่รุกรานกัน 25 ปี · ไมตรี +10": "No attacks for 25 years · relations +10",
  "ทำ${…}แล้ว": "{1} made",
  "ปฏิเสธอย่างสุภาพ": "Decline politely",
  "ไมตรี −6": "Relations −6",
  "ปฏิเสธ": "Refuse",
  "${…} ขอดองสายสัมพันธ์ทางการแต่งงาน": "{1} proposes a royal marriage",
  "ราชสำนักของ${…}ส่งทูตมาสู่ขอ${…}ให้แต่งงานกับเชื้อสายของเจ้าผู้ครองแคว้นนั้น ถ้ายอม ${…}จะย้ายไปอยู่ราชสำนักของเขาและพ้นจากสายสืบทอด · ${…}": "The court of {1} asks for {2} to marry into its ruling house. If we agree, {3} moves to their court and leaves our line of succession · {4}",
  "ยอมให้${…}ไป": "Let {1} go",
  "ไมตรี +20 · ไม่รุกรานกัน 25 ปี · ชอบธรรม +2": "Relations +20 · no attacks for 25 years · legitimacy +2",
  "ผู้นี้ไม่อยู่ในราชสำนักแล้ว": "This person is no longer at court",
  "${…}แต่งงานกับเชื้อสายราชสำนัก${…} สองราชวงศ์กลายเป็นเครือญาติ": "{1} marries into the court of {2}; the two dynasties become kin",
  "ดองสายสัมพันธ์แล้ว": "Marriage alliance made",
  "ขอให้คู่สมรสมาอยู่ที่นี่แทน": "Ask the spouse to come here instead",
  "ไมตรี +10 · ไม่เสียคนในราชสำนัก": "Relations +10 · no one leaves our court",
  "${…} ยอมส่งคู่สมรสมา": "{1} agrees to send the spouse",
  "ไมตรี −10": "Relations −10",
  "ปฏิเสธการสู่ขอ": "Proposal refused",
  "${…} ชวนร่วมรบกับ${…}": "{1} invites us to war against {2}",
  "ทูตของ${…}เสนอให้ยกทัพตี${…}พร้อมกัน ถ้าตอบรับ เราจะเป็นพันธมิตรกันและประกาศสงครามทันที · ${…}": "Envoys of {1} propose a joint attack on {2}. If we accept we become allies and declare war at once · {3}",
  "ร่วมรบ": "Join the war",
  "ทัพเรา ${…} + ทัพเขา ${…} ต่อ ${…} · เป็นพันธมิตรกัน": "Our army {1} + theirs {2} against {3} · become allies",
  "ตอนนี้ประกาศสงครามไม่ได้แล้ว": "War can no longer be declared",
  "โอกาสผ่านไปแล้ว": "The moment has passed",
  "ประกาศสงครามกับ${…} ร่วมกับ${…}": "War declared on {1} together with {2}",
  "ส่งเสบียงให้แต่ไม่ส่งทัพ": "Send supplies, not troops",
  "ทรัพย์ −${…} · ไมตรี +6": "Treasury −{1} · relations +6",
  "บางส่วน": "partly",
  "ส่งเสบียงไปช่วย": "Supplies sent",
  "ไม่เข้าร่วมศึก": "We stay out of the war",
  "${…} ขอความช่วยเหลือ": "{1} asks for help",
  "${…}เพิ่งเสีย${…}ให้${…} คลังว่างและผู้คนอดอยาก ทูตมาขอทรัพย์ ${…} · ${…}": "{1} has just lost {2} to {3}; its treasury is empty and its people hungry. Envoys ask for {4} · {5}",
  "ให้เปล่า": "Give it freely",
  "ทรัพย์ −${…} · ไมตรี +22 · ชอบธรรม +1": "Treasury −{1} · relations +22 · legitimacy +1",
  "ทรัพย์ไม่พอแล้ว": "Not enough treasury now",
  "${…} ส่งทรัพย์ช่วย${…}": "{1} sends aid to {2}",
  "ส่งความช่วยเหลือแล้ว": "Aid sent",
  "ให้กู้ คืน 125% ใน 10 ปี": "Lend it, 125% back in 10 years",
  "ทรัพย์ −${…} · ไมตรี +10 · ได้คืน ${…} ถ้าเขายังอยู่และยังดีกับเรา": "Treasury −{1} · relations +10 · {2} back if they survive and stay friendly",
  "ให้กู้แล้ว": "Loan made",
  "ปฏิเสธคำขอ": "Request refused",
  "${…} ยื่นคำขาด": "{1} issues an ultimatum",
  "ให้ยก${…}ให้": "the cession of {1}",
  "บรรณาการ ${…}": "a tribute of {1}",
  "ทูตของ${…}มาพร้อมกองทหารคุ้มกัน เรียก${…} ถ้าไม่ยอม อาจเกิดสงคราม · ${…}": "Envoys of {1} arrive with an armed escort and demand {2}. Refusing may mean war · {3}",
  "ยก${…}ให้": "Cede {1}",
  "ไมตรี +15 · ไม่รุกรานกัน 20 ปี · ชอบธรรม −6": "Relations +15 · no attacks for 20 years · legitimacy −6",
  "คำขาดตกไป": "The ultimatum lapses",
  "${…} ยอมยก${…}ให้${…}ตามคำขาด": "{1} cedes {2} to {3} under an ultimatum",
  "ยอม": "gave in",
  "ยก${…}ให้แล้ว": "{1} ceded",
  "จ่ายบรรณาการ ${…}": "Pay tribute of {1}",
  "ไมตรี +12 · ไม่รุกรานกัน 15 ปี · ชอบธรรม −3": "Relations +12 · no attacks for 15 years · legitimacy −3",
  "${…} จ่ายบรรณาการ ${…} แก่${…}": "{1} pays a tribute of {2} to {3}",
  "จ่ายบรรณาการแล้ว": "Tribute paid",
  "โอกาสเกิดสงคราม ${…}% · ถ้าไม่รบ ชอบธรรม +3 ไมตรี −15": "War chance {1}% · if no war, legitimacy +3, relations −15",
  "${…} ประกาศสงคราม ดูแนวรบที่แท็บการทูต": "{1} declares war; see the fronts in the Diplomacy tab",
  "${…} ถอยไปก่อน แต่ยังผูกใจเจ็บ": "{1} backs down for now but bears a grudge",
  "${…} ใช้หนี้คืน ${…}": "{1} repays {2}",
  "${…} ไม่ใช้หนี้ ${…} ที่ยืมไป": "{1} does not repay the {2} it borrowed",
  "สมาพันธ์ลุ่มน้ำโขง": "Mekong Confederation",
  "สมาพันธ์แว่นแคว้นสุวรรณภูมิ": "Confederation of the Golden Land",
  "สหพันธ์เมืองแหลมทอง": "League of the Golden Peninsula Cities",
  "สมาพันธ์ไมตรีแห่งขวัญ": "Khwan Concord",
  "สมาคมประชาชาติลุ่มน้ำโขง": "Association of Mekong Nations",
  "สันนิบาตสุวรรณภูมิ": "Suvarnabhumi League",
  "ประชาคมอุษาคเนย์": "Southeast Asian Community",
  "สหพันธ์ทะเลใต้": "Southern Seas Union",
  "สมัชชาแห่งขวัญ": "Assembly of Khwan",
  "สันนิบาตแห่ง${…}": "League of {1}",
  "เราเป็นเมืองขึ้นอยู่ ก่อตั้งองค์การไม่ได้": "We are a tributary; we cannot found an organisation",
  "ต้องมีพันธมิตร เมืองบริวาร หรือคู่สัญญาการค้า (ไมตรี 15+) อย่างน้อย 2 รัฐ": "Needs at least 2 allies, vassals or trade partners (relations 15+)",
  "ต้องมีพันธมิตรหรือเมืองบริวารอย่างน้อย 2 รัฐ": "Needs at least 2 allies or vassals",
  "อิทธิพลไม่พอ (ต้องการ 20)": "Not enough influence (needs 20)",
  "ทรัพย์ไม่พอ (ต้องการ ${…})": "Not enough treasury (needs {1})",
  "ก่อตั้งไม่ได้": "Cannot found",
  "${…} ก่อตั้ง${…} สมาชิกแรกเริ่ม ${…}": "{1} founds the {2}; founding members {3}",
  "${…} ก่อตั้ง${…}": "{1} founds the {2}",
  "ก่อตั้ง${…}แล้ว": "{1} founded",
  "ไม่มีองค์การ": "No organisation",
  "${…} ยุบ${…}": "{1} dissolves the {2}",
  "ยุบ${…}แล้ว": "{1} dissolved",
  "รัฐนี้ไม่อยู่แล้ว": "This state is gone",
  "อยู่ไกลเกินไป": "Too far away",
  "ชนเผ่ายังไม่เข้าร่วมองค์การ": "Tribes do not join organisations yet",
  "เป็นเมืองขึ้นของ${…}": "A tributary of {1}",
  "เป็นเจ้าเหนือหัวของเรา": "Our overlord",
  "กำลังรบกันอยู่": "We are at war",
  "สมาชิกเต็มแล้ว": "Membership is full",
  "เชิญได้อีกครั้ง ${…}": "Can invite again {1}",
  "อิทธิพลไม่พอ": "Not enough influence",
  "ยังไม่มีองค์การ": "No organisation yet",
  "เชิญไม่ได้": "Cannot invite",
  "${…} เข้าร่วม": "{1} joins",
  "${…} เข้าร่วม${…}": "{1} joins the {2}",
  "${…} ตอบรับเข้าร่วม${…}": "{1} agrees to join the {2}",
  "${…} ปฏิเสธคำเชิญ ไมตรี −4": "{1} declines the invitation; relations −4",
  "ไม่ใช่สมาชิก": "Not a member",
  "ถูกขับออก": "expelled",
  "ขับ${…}ออกจาก${…}": "{1} expelled from the {2}",
  "${…} ออกจาก${…} (${…})": "{1} leaves the {2} ({3})",
  "ความร่วมมือใน${…}": "Cooperation in the {1}",
  "สมาชิก ${…} รัฐ${…}": "{1} member states{2}",
  "ไกล่เกลี่ยสงครามระหว่างเรากับสมาชิก": "Mediate our war with a member",
  "คว่ำบาตรสมาชิกที่รุกรานผู้อื่น": "Sanction a member that attacked another",
  "ส่งกองกำลังรักษาสันติภาพ": "Send peacekeepers",
  "ตั้งตลาดร่วม": "Create a common market",
  "สัญญาป้องกันร่วม": "Joint defence pact",
  "กองทุนพัฒนาร่วม": "Joint development fund",
  "${…}ซึ่งเป็นสมาชิก กำลังรบกับเรา สมาชิกอื่นเสนอให้สงบศึกโดยต่างฝ่ายถือครองที่ยึดได้": "{1}, a member, is at war with us. The other members propose a truce where each side keeps what it holds",
  "${…}ซึ่งเป็นสมาชิก ยึด${…}ไปจาก${…} ที่ประชุมเสนอให้คว่ำบาตร ตัดการค้า และเรียกให้คืนเมือง ถ้าไม่ยอม จะถูกขับออก": "{1}, a member, took {2} from {3}. The assembly proposes sanctions, cutting trade and demanding the town back; refusal means expulsion",
  "${…}ยึด${…}ไปจาก${…} ที่ประชุมเสนอให้ส่งกองกำลังรักษาสันติภาพไปคั่นกลาง 20 ปี และเรียกให้คืนเมือง เราออกค่าใช้จ่าย ${…}": "{1} took {2} from {3}. The assembly proposes peacekeepers between them for 20 years and the town's return; we pay {4}",
  "เสนอให้ลดด่านภาษีระหว่างสมาชิกทั้ง ${…} รัฐ การค้าและรายได้ของเราเพิ่มขึ้น": "A proposal to lower customs between all {1} members; our trade and income rise",
  "เสนอให้สมาชิกทุกรัฐสัญญาไม่รุกรานกันและร่วมกันป้องกัน 30 ปี ถ้าสมาชิกถูกรัฐนอกองค์การรุกราน ที่ประชุมจะเรียกประชุมทันที": "A proposal that all members pledge non-aggression and joint defence for 30 years; if an outsider attacks a member, the assembly meets at once",
  "เสนอให้ตั้งกองทุนช่วยสมาชิกที่ยากจน เราออกทุน ${…}": "A proposal to fund poorer members; we contribute {1}",
  "สงครามจบไปแล้ว": "The war is already over",
  "${…} ยอมคืน${…}แก่${…}ตามมติของ${…}": "{1} returns {2} to {3} by resolution of the {4}",
  "${…} ยอมคืน${…}": "{1} returns {2}",
  "ไม่ยอมรับมติคว่ำบาตร": "rejected the sanctions",
  "${…} ไม่ยอมคืนเมืองและออกจากองค์การ": "{1} refuses to return the town and leaves the organisation",
  "คว่ำบาตร${…}แล้ว": "{1} sanctioned",
  "กองกำลังรักษาสันติภาพของ${…}คืน${…}แก่${…}": "The peacekeepers of {1} return {2} to {3}",
  "กองกำลังรักษาสันติภาพเข้าประจำการ ${…} คืน${…}": "Peacekeepers deployed; {1} returns {2}",
  "กองกำลังรักษาสันติภาพเข้าประจำการ 20 ปี": "Peacekeepers deployed for 20 years",
  "ตั้งตลาดร่วมแล้ว": "Common market created",
  "สมาชิกลงนามป้องกันร่วม 30 ปี": "Members sign a 30-year joint defence pact",
  "ตั้งกองทุนแล้ว ทรัพย์ −${…}": "Fund created; treasury −{1}",
  "มติ${…} ${…} (${…} ต่อ ${…})": "Resolution \"{1}\" {2} ({3} to {4})",
  "ผ่าน": "passed",
  "ตกไป": "failed",
  "ที่ประชุม${…}: ${…}": "Assembly of the {1}: {2}",
  "องค์การถูกยุบไปแล้ว": "The organisation has been dissolved",
  "${…} · ในฐานะผู้ก่อตั้ง เรามี 2 เสียง สมาชิก ${…} รัฐลงคะแนนตามไมตรีกับเรา · ถ้าเราสนับสนุน คาดว่าจะได้เสียงเห็นชอบราว ${…} จาก ${…}": "{1} · As founder we have 2 votes; {2} members vote by their relations with us · If we support it, expect about {3} of {4} in favour",
  "วาระนี้ตกไป": "The item is dropped",
  "สนับสนุนและนำเสนอ": "Support and lead",
  " · ถ้าผ่าน ทรัพย์ −${…}": " · if passed, treasury −{1}",
  "คาดว่าเห็นชอบ ${…}/${…}${…}": "Expected in favour {1}/{2}{3}",
  "คัดค้าน": "Oppose",
  "คาดว่าเห็นชอบ ${…}/${…}": "Expected in favour {1}/{2}",
  "งดออกเสียง": "Abstain",
  "ให้สมาชิกตัดสินกันเอง": "Let the members decide",
  "${…} สิ้นสภาพรัฐ": "{1} ceases to exist",
  "ตกเป็นเมืองขึ้นของ${…}": "became a tributary of {1}",
  "กลายเป็นเจ้าเหนือหัวของเรา": "became our overlord",
  "เพราะเราค้างค่าบำรุง": "because we owe dues",
  "เพราะไมตรีเสื่อมลง": "because relations soured",
  "เชิญเข้าร่วม${…}": "Invite to join the {1}",
  "อิทธิพล 8": "Influence 8",
  "สมาชิกไมตรีค่อยๆ ดีขึ้น การค้าเพิ่ม": "Members' relations slowly improve; trade rises",
  "ทำไม่ได้": "Not possible",
  "องค์การระหว่างประเทศ": "International organisation",
  "สมาพันธ์": "Confederation",
  " · ค้างจ่าย ${…}": " · arrears {1}",
  "ก่อตั้ง ${…} · สมาชิก ${…} รัฐ · ค่าบำรุงปีละ ${…}${…}": "Founded {1} · {2} members · dues {3}/year{4}",
  "ตลาดร่วม": "Common market",
  "ป้องกันร่วมถึง ${…}": "Joint defence until {1}",
  "กองกำลังรักษาสันติภาพ ${…}": "Peacekeeping missions {1}",
  "ประชุมครั้งหน้า ${…}": "Next assembly {1}",
  "${…} · ไมตรี ${…}": "{1} · relations {2}",
  "ขับออก": "Expel",
  "เชิญเข้าร่วม (อิทธิพล 8)": "Invite to join (influence 8)",
  "${…} · โอกาส ${…}%": "{1} · chance {2}%",
  "เชิญ": "Invite",
  "สมาชิกไมตรีค่อยๆ ดีขึ้น การค้าเพิ่มตามจำนวนสมาชิก มติที่ประชุมมาเป็นเหตุการณ์ทุก 5–8 ปี": "Members' relations slowly improve and trade grows with membership. Resolutions arrive as events every 5–8 years",
  "ยุบองค์การ": "Dissolve",
  "เลือกชื่อองค์การ": "Choose the organisation's name",
  "ก่อตั้งองค์การระหว่างประเทศ": "Found an international organisation",
  "ก่อตั้งสมาพันธ์": "Found a confederation",
  "ทรัพย์ ${…} อิทธิพล 20": "Treasury {1}, influence 20",
  "สมาชิกแรกเริ่ม: ${…}": "Founding members: {1}",
  "ยังไม่มีรัฐที่พร้อมร่วมก่อตั้ง": "No state is ready to co-found yet",
  "ก่อตั้ง": "Found",
  "ทูตต่างแดนที่มาหาเรา": "Foreign envoys who came to us",
  "ทูตต่างแดนมาเสนอเอง": "Foreign envoys approach us",
  "ตั้งแต่ 500 ปีก่อน ค.ศ. รัฐอื่นส่งทูตมาหาเราเอง โอกาสต่อปี = 0.2 × (0.6 + จำนวนเมืองของเรา/25) จำกัด 0.6–1.8 เท่า และเว้นอย่างน้อย 2–4 ปีระหว่างคณะทูต เฉลี่ยราวทุก 6–10 ปี อาณาจักรใหญ่ได้รับบ่อยกว่า รัฐเดียวกันจะไม่มาซ้ำภายใน 20 ปี (คำขาด 30 ปี)": "From 500 BCE other states send envoys on their own. Chance per year = 0.2 × (0.6 + our towns/25), limited to 0.6–1.8×, with at least 2–4 years between embassies: about one every 6–10 years, more often for a large realm. The same state does not return within 20 years (30 for ultimatums)",
  "ผู้ที่มาต้องติดต่อถึงกันได้ ไม่ใช่ชนเผ่า ไม่ใช่เมืองบริวารหรือเจ้าเหนือหัวของเรา น้ำหนักของข้อเสนอขึ้นกับไมตรี ศาสนาเดียวกัน ศัตรูร่วม กำลังทัพเทียบกัน และการมีพรมแดนติดกัน": "The sender must be in contact, not a tribe, and not our vassal or overlord. Which offer comes depends on relations, shared faith, common enemies, relative army strength and a shared border",
  "ศัตรูร่วม: รัฐที่เพิ่งยึดเมืองของเขา (25 ปี) และไม่เป็นมิตรกับเรา หรือรัฐที่กำลังรบกับเราและติดพรมแดนเขา หรือรัฐใหญ่ที่ติดทั้งสองฝ่ายและแข็งกว่าเกิน 1.2 เท่า": "Common enemy: a state that took one of their towns (within 25 years) and is unfriendly to us, a state at war with us that borders them, or a great power bordering both and over 1.2× stronger",
  "พันธมิตร: ไมตรี 25+ และมีศัตรูร่วม · ชวนร่วมรบ: ไมตรี 15+ ศัตรูร่วมติดพรมแดนเรา ตอบรับ = เป็นพันธมิตรและประกาศสงครามทันที · สัญญาการค้า: ไมตรี 0+ · ไม่รุกราน: ติดพรมแดน ไมตรี −20+ และเขาอ่อนกว่า (ทัพน้อยกว่า 80% ของเรา) หรือมีศัตรูร่วม — ตอบรับแล้วได้สัญญาเดียวกับที่เราไปขอเอง": "Alliance: relations 25+ and a common enemy · Joint war: relations 15+ and the enemy borders us; accepting = alliance and immediate war · Trade pact: relations 0+ · Non-aggression: shared border, relations −20+, and they are weaker (army under 80% of ours) or share an enemy — accepting gives the same pact as asking ourselves",
  "ดองสายสัมพันธ์: เฉพาะเมื่อเราสืบทอดอำนาจทางสายเลือด และมีญาติอายุ 16–38 ที่ไม่ใช่รัชทายาท ยอมให้ไป = ไมตรี +20 ไม่รุกรานกัน 25 ปี ชอบธรรม +2 แต่ญาติผู้นั้นพ้นจากสายสืบทอด": "Royal marriage: only under hereditary succession, with a relative aged 16–38 who is not the heir. Letting them go = relations +20, no attacks for 25 years, legitimacy +2, but that relative leaves the line of succession",
  "ขอความช่วยเหลือ: รัฐที่เพิ่งเสียเมือง (10 ปี) ขอทรัพย์ = max(20, รายได้ × 4) ให้เปล่าไมตรี +22 หรือให้กู้ ได้คืน 125% ใน 10 ปีถ้าเขายังอยู่และไมตรีเกิน −20": "Aid request: a state that lost a town (within 10 years) asks for max(20, income × 4). A gift gives relations +22; a loan returns 125% in 10 years if they survive and relations stay above −20",
  "คำขาด: เพื่อนบ้านที่ทัพใหญ่กว่าเรา 1.6 เท่าขึ้นไปและไมตรี −20 หรือต่ำกว่า เรียกบรรณาการ max(25, รายได้ × (3 + อัตราส่วนทัพ จำกัด 4)) หรือเมืองชายแดน ปฏิเสธได้เสมอ โอกาสเกิดสงคราม = 0.25 + (อัตราส่วน − 1.5) × 0.2 + ความก้าวร้าว × 0.3 จำกัด 15–85% ถ้าไม่รบ ชอบธรรม +3 ไม่มีการเสียเมืองโดยไม่รู้ตัว": "Ultimatum: a neighbour with 1.6× our army or more and relations −20 or lower demands tribute of max(25, income × (3 + army ratio, max 4)) or a border town. It can always be refused; war chance = 0.25 + (ratio − 1.5) × 0.2 + aggression × 0.3, limited to 15–85%. Without war, legitimacy +3. No town is ever lost silently",
  "ก่อตั้งได้ตั้งแต่ 300 ปีก่อน ค.ศ. เป็นสมาพันธ์ ต้องมีพันธมิตรหรือเมืองบริวารอย่างน้อย 2 รัฐ ตั้งแต่ ค.ศ. 1900 เป็นองค์การสมัยใหม่ นับคู่สัญญาการค้าที่ไมตรี 15+ ด้วย ค่าก่อตั้ง ทรัพย์ max(30, รายได้ × 3) อิทธิพล 20 ตั้งได้ครั้งละหนึ่งองค์การ": "From 300 BCE a confederation can be founded with at least 2 allies or vassals; from 1900 CE a modern organisation, also counting trade partners with relations 15+. Cost: treasury max(30, income × 3), influence 20. One organisation at a time",
  "เชิญรัฐอื่น (อิทธิพล 8): โอกาส = 0.15 + ไมตรี/90 + ศาสนาเดียวกัน 0.15 + สัญญาการค้า 0.15 + พันธมิตร 0.25 + เมืองบริวาร 0.4 + สมาชิก × 0.02 − จักรวรรดิ 0.15 จำกัด 3–95% ปฏิเสธแล้วเชิญใหม่ได้ใน 10 ปี สมาชิกได้สูงสุด 16 รัฐ": "Inviting (influence 8): chance = 0.15 + relations/90 + same faith 0.15 + trade pact 0.15 + ally 0.25 + vassal 0.4 + members × 0.02 − empire 0.15, limited to 3–95%. After a refusal, invite again in 10 years. At most 16 members",
  "ค่าบำรุงต่อปี = max(0.5, รายได้ × (0.03 + 0.004 × จำนวนสมาชิก)) ถ้าค้างจ่าย ไมตรีสมาชิก −0.3/ปี และถ้าค้างเกิน 8 ปี สมาชิกอาจลาออก": "Yearly dues = max(0.5, income × (0.03 + 0.004 × members)). In arrears, members' relations −0.3/year, and beyond 8 years of arrears members may leave",
  "ประโยชน์: ไมตรีสมาชิก +0.25/ปี (ถึง 60) การค้า +min(0.15, 0.015 × สมาชิก) × 35 ที่เป้าการค้า ตลาดร่วมเพิ่มอีก 0.06 × 35 และรายได้ +3% สมาชิกที่ไมตรีต่ำกว่า −10 ลาออกได้ราว 6%/ปี": "Benefits: members' relations +0.25/year (up to 60); trade target +min(0.15, 0.015 × members) × 35; a common market adds 0.06 × 35 more and income +3%. Members below −10 relations leave at about 6%/year",
  "มติที่ประชุมมาทุก 5–8 ปี: ไกล่เกลี่ยสงครามเรากับสมาชิก (สงบศึกแบบต่างฝ่ายถือครอง) คว่ำบาตรสมาชิกที่ยึดเมืองผู้อื่น ส่งกองกำลังรักษาสันติภาพ 20 ปี ตั้งตลาดร่วม สัญญาป้องกันร่วม 30 ปี (ไม่รุกรานกันทุกสมาชิก) และกองทุนพัฒนา": "Resolutions every 5–8 years: mediate our war with a member (truce, each keeps what it holds), sanction a member that took another's town, send peacekeepers for 20 years, a common market, a 30-year joint defence pact (non-aggression with every member), and a development fund",
  "การลงคะแนน: เรามี 2 เสียงในฐานะผู้ก่อตั้ง สมาชิกแต่ละรัฐเห็นชอบด้วยโอกาส = ครึ่งหนึ่งตามความเห็นของตัวเอง + ครึ่งหนึ่งตามเรา (0.5 + ไมตรี/100) ผู้ถูกกล่าวหาคัดค้านเสมอ ผู้เสียหายเห็นชอบเสมอ มติผ่านเมื่อเห็นชอบมากกว่าคัดค้าน": "Voting: as founder we have 2 votes. Each member votes yes with chance = half its own leaning + half following us (0.5 + relations/100). The accused always votes no, the victim always yes. A resolution passes with more yes than no",
  "ผู้รุกรานจะคืนเมืองด้วยโอกาส = (ทัพเรา × 0.5 + กำลังสมาชิกอื่น × 0.3) / กำลังผู้รุกราน × 0.5 จำกัด 10–90% ถ้าไม่ยอมจะถูกขับออก ระหว่างมีกองกำลังรักษาสันติภาพ ถ้ายังยึดเมืองกันอีก จะถูกบังคับคืนด้วยโอกาสเดียวกัน": "The aggressor returns the town with chance = (our army × 0.5 + other members' power × 0.3) / aggressor's power × 0.5, limited to 10–90%; otherwise it is expelled. While peacekeepers are deployed, any new conquest is reversed with the same chance",
});

/* passive default first: the cautious answer leads the list */
{ const jc = EV.dpl_joint.choices; EV.dpl_joint.choices = (p) => { const c = jc(p); if (c.length > 1 && c[0].label === "ร่วมรบ") c.push(c.shift()); return c; }; }
