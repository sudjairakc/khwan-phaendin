"use strict";
/* ============================================================
 * การทูต (v1.3): สัญญาไม่รุกราน สัญญาการค้า พันธมิตร
 * พันธมิตรระหว่าง AI, AI เสนอสัญญาเอง, พันธมิตรขอความช่วยเหลือ, วิทยาการของ AI
 * Hooks used by engine/events/economy: dipNoWar, dipRelBonus, dipAllyDefense, dipAllyAttacked,
 * dipAIAllied, dipAIDefMult, dipBetray, dipTradeBonus, dipTradeT, dipTick.
 * ============================================================ */

function dip() {
  const P = S.player;
  if (!P.dip) P.dip = { t: {}, ai: [], cd: {} };
  if (!P.dip.ai) P.dip.ai = [];
  if (!P.dip.cd) P.dip.cd = {};
  return P.dip;
}
function treaty(id) { return dip().t[id] || null; }
function hasNap(id) { const t = treaty(id); return !!(t && t.nap && t.nap > S.year); }
function hasTradePact(id) { const t = treaty(id); return !!(t && t.trade); }
function isAlly(id) { const t = treaty(id); return !!(t && t.ally); }
function setTreaty(id, k, v) { const D = dip(); if (!D.t[id]) D.t[id] = { since: S.year }; D.t[id][k] = v; if (!D.t[id].nap && !D.t[id].trade && !D.t[id].ally) delete D.t[id]; }
function allies() { return Object.keys(dip().t).filter((id) => isAlly(id) && S.polities[id] && S.polities[id].alive); }

const DIP_TYPES = {
  nap:   { name: "สัญญาไม่รุกราน", short: "ไม่รุกราน", minRel: -10, inf: 6, years: 25, desc: "ต่างฝ่ายไม่ยกทัพตีกัน 25 ปี ผิดสัญญาจะเสียความชอบธรรมและทุกชาติไม่ไว้ใจ" },
  trade: { name: "สัญญาการค้า", short: "การค้า", minRel: 10, inf: 8, desc: "เปิดตลาดให้กัน การค้า +3 ไมตรีค่อยๆ ดีขึ้น ถ้าเป็นจีน ยุโรป หรือญี่ปุ่น ขายสินค้าให้ได้มากขึ้น" },
  ally:  { name: "พันธมิตรทางทหาร", short: "พันธมิตร", minRel: 40, inf: 12, desc: "ช่วยกันรบเมื่อถูกรุกราน พันธมิตรจะขอให้เราไปช่วยเมื่อถูกตีด้วย ปฏิเสธจะเสียไมตรีมาก" },
};
function commonThreat(id) {
  /* a strong third party that borders both of us */
  const ours = new Set(), theirs = new Set();
  playerRegions().forEach((r) => MAP.adj[r.id].forEach((o) => ours.add(S.regions[o].owner)));
  polityRegions(id).forEach((r) => MAP.adj[r.id].forEach((o) => theirs.add(S.regions[o].owner)));
  const my = armyPower(), th = polityPower(id);
  return [...ours].filter((x) => x !== "P" && x !== id && theirs.has(x) && S.polities[x] && S.polities[x].alive && polityPower(x) > Math.max(my, th) * 1.2)[0] || null;
}
function dipOdds(id, kind) {
  const pol = S.polities[id], ratio = armyPower() / (polityPower(id) + 0.01);
  if (kind === "nap") return clamp(0.35 + pol.rel / 120 + clamp(ratio - 1, -1, 2) * 0.1, 0.05, 0.95);
  if (kind === "trade") return clamp(0.3 + pol.rel / 100 + S.player.trade / 300, 0.05, 0.95);
  return clamp(0.05 + (pol.rel - 40) / 70 + (commonThreat(id) ? 0.25 : 0) + (ratio > 0.4 && ratio < 2.5 ? 0.1 : -0.1), 0.03, 0.9);
}
function dipInfo(regionId) {
  const r = S.regions[regionId], pol = S.polities[r.owner];
  if (!pol || r.owner === "P" || !pol.alive) return null;
  const P = S.player, reach = reachOf(regionId);
  const sub = pol.tributeTo === "P" ? "เป็นเมืองบริวารของเรา" : P.tributeTo === pol.id ? "เราเป็นเมืองขึ้นของเขา" : "";
  const cd = dip().cd[pol.id] > S.year ? dip().cd[pol.id] : 0;
  const offers = Object.entries(DIP_TYPES).map(([k, T]) => {
    const have = k === "nap" ? hasNap(pol.id) : k === "trade" ? hasTradePact(pol.id) : isAlly(pol.id);
    const why = have ? "" : sub ? sub : !reach ? "อยู่ไกลเกินไป" : pol.type === "tribe" && k !== "nap" ? "ชนเผ่ายังไม่ทำสัญญาแบบนี้" : pol.rel < T.minRel ? `ไมตรีต้อง ${T.minRel}+` : cd ? `เสนอได้อีกครั้ง ${fmtYear(cd)}` : P.influence < T.inf ? "อิทธิพลไม่พอ" : "";
    return { k, T, have, ok: !have && !why, why, p: have ? 1 : dipOdds(pol.id, k) };
  });
  return { pol, offers };
}
function proposeTreaty(id, kind, roll) {
  const pol = S.polities[id], T = DIP_TYPES[kind], P = S.player;
  if (!pol || !pol.alive) return { outcome: "fail", text: "รัฐนี้ไม่อยู่แล้ว" };
  if (P.influence < T.inf) return { outcome: "fail", text: "อิทธิพลไม่พอแล้ว" };
  P.influence -= T.inf; dip().cd[id] = S.year + 8;
  const p = dipOdds(id, kind);
  if (roll < p) {
    setTreaty(id, kind, kind === "nap" ? S.year + T.years : true);
    if (kind === "ally") setTreaty(id, "nap", S.year + 50);
    pol.rel = clamp(pol.rel + 8, -100, 100);
    log(`${S.nation} ทำ${T.name}กับ${pol.name}`, "good");
    if (kind === "ally" && pol.type === "empire") addDivergenceOnce("ally_" + id, `${S.nation} เป็นพันธมิตรกับ${pol.name}`);
    return { outcome: "success", text: `${pol.name} ตอบรับ` };
  }
  pol.rel = clamp(pol.rel - 5, -100, 100);
  return { outcome: "fail", text: `${pol.name} ปฏิเสธ ไมตรี −5` };
}
function cancelTreaty(id, kind) {
  const pol = S.polities[id]; if (!pol) return;
  setTreaty(id, kind, kind === "nap" ? 0 : false);
  const pen = { ally: 20, nap: 10, trade: 5 }[kind];
  pol.rel = clamp(pol.rel - pen, -100, 100);
  log(`${S.nation} ยกเลิก${DIP_TYPES[kind].name}กับ${pol.name}`, "info");
}

/* ---------- engine hooks ---------- */
function dipNoWar(id) { return hasNap(id) || isAlly(id); }
function dipRelBonus(id) { const t = treaty(id); if (!t) return 0; return (t.nap && t.nap > S.year ? 10 : 0) + (t.trade ? 10 : 0) + (t.ally ? 25 : 0); }
/* allies send help when we are invaded: up to ×2.5 defence */
function dipAllyDefense(attacker) {
  const A = allies().filter((id) => id !== attacker);
  if (!A.length) return 1;
  const help = A.reduce((a, id) => a + polityPower(id) * 0.3, 0);
  return 1 + Math.min(1.5, help / (armyPower() + 1));
}
/* the player betrays a pact by attacking */
function dipBetray(id) {
  const P = S.player;
  if (!hasNap(id) && !isAlly(id)) return "";
  setTreaty(id, "nap", 0); setTreaty(id, "ally", false);
  P.legit = clamp(P.legit - 15, 0, 100);
  for (const k in S.polities) { const p = S.polities[k]; if (p.alive && k !== id && k !== "P") p.rel = clamp((p.rel || 0) - 10, -100, 100); }
  log(`${S.nation} ฉีกสัญญากับ${S.polities[id].name} ทุกชาติเลิกไว้ใจ`, "bad");
  return " · ผิดสัญญา: ชอบธรรม −15";
}
/* trade pacts open foreign markets for the economy (partner ids from economy.js) */
function partnerOf(id) {
  const p = S.polities[id]; if (!p) return null;
  if (p.tag === "china") return "china";
  if (p.tag === "west") return id === "usa" ? "usa" : "west";
  if (id === "japan" || /ญี่ปุ่น/.test(p.name)) return "japan";
  return null;
}
function dipTradeBonus(partner) {
  return Object.keys(dip().t).some((id) => hasTradePact(id) && S.polities[id] && S.polities[id].alive && partnerOf(id) === partner) ? 0.25 : 0;
}
function dipTradeT() { return Math.min(12, Object.keys(dip().t).filter((id) => hasTradePact(id) && S.polities[id] && S.polities[id].alive).length * 3); }

/* ---------- AI–AI alliances ---------- */
function dipAIAllied(a, b) { return dip().ai.some((x) => (x[0] === a && x[1] === b) || (x[0] === b && x[1] === a)); }
function aiAlliesOf(id) { return dip().ai.filter((x) => x[0] === id || x[1] === id).map((x) => (x[0] === id ? x[1] : x[0])); }
function dipAIDefMult(defender, attacker) {
  const A = aiAlliesOf(defender).filter((x) => x !== attacker && S.polities[x] && S.polities[x].alive);
  if (!A.length) return 1;
  const own = polityPower(defender) + 0.01;
  return 1 + Math.min(1, A.reduce((a, x) => a + polityPower(x) * 0.25, 0) / own);
}
function polityBorders() {
  const B = {};
  for (const id in S.regions) {
    const o = S.regions[id].owner;
    MAP.adj[id].forEach((n) => { const o2 = S.regions[n].owner; if (o2 !== o) { (B[o] || (B[o] = new Set())).add(o2); } });
  }
  return B;
}
function formAIAlliances(B) {
  const D = dip();
  const big = Object.values(S.polities).filter((p) => p.alive && p.type !== "tribe" && p.tributeTo === null && polityRegions(p.id).length > 0);
  for (const threat of big) {
    const tp = polityPower(threat.id);
    const nb = [...(B[threat.id] || [])].filter((x) => x !== "P" && S.polities[x] && S.polities[x].alive && S.polities[x].type !== "tribe" && !S.polities[x].tributeTo && polityPower(x) * 1.4 < tp);
    for (let i = 0; i < nb.length; i++) for (let j = i + 1; j < nb.length; j++) {
      const a = nb[i], b = nb[j];
      if (dipAIAllied(a, b) || D.ai.length >= 14 || !(B[a] && B[a].has(b))) continue;
      if (rng() < 0.25) {
        D.ai.push([a, b, S.year]);
        log(`${S.polities[a].name} กับ${S.polities[b].name} ทำพันธไมตรีต้าน${threat.name}`, "world");
        return;
      }
    }
  }
}

/* ---------- AI technology ---------- */
function aiTechTick(dt) {
  const P = S.player, myLead = P.techs.length;
  for (const id in S.polities) {
    const p = S.polities[id]; if (!p.alive || id === "P") continue;
    if (p.tadv === undefined) p.tadv = 0;
    let tgt = p.type === "empire" ? 0.08 : p.type === "tribe" ? -0.12 : 0;
    if (hasTradePact(id) || isAlly(id)) tgt += 0.06; // our engineers and merchants travel there
    if (p.tag === "china" && S.year >= 1840 && S.year < 1950) tgt -= 0.1; // the century of humiliation
    if (p.tag === "west" && S.year >= 1760) tgt += 0.05;
    const prev = p.tadv;
    p.tadv = clamp(p.tadv + (tgt - p.tadv) * (1 - Math.exp(-0.02 * dt)) + (rng() - 0.5) * 0.03 * Math.sqrt(dt), -0.3, 0.5);
    if (prev < 0.2 && p.tadv >= 0.2 && p.type !== "tribe" && !(p.flagTech > S.year) && polityRegions(id).length) { p.flagTech = S.year + 80; log(`${p.name} ปฏิรูปกองทัพและวิทยาการ ก้าวหน้ากว่าเพื่อนบ้าน`, "world"); }
  }
}
function techLabel(p) { const t = p.tadv || 0; return t >= 0.12 ? `ก้าวหน้า (+${Math.round(t * 100)}%)` : t <= -0.08 ? `ล้าหลัง (${Math.round(t * 100)}%)` : "ทัดเทียม"; }

/* ---------- player's allies get attacked ---------- */
function dipAllyAttacked(attacker, defender, regionId) {
  if (!isAlly(defender) || attacker === "P") return false;
  if (dip().cd["call_" + defender] > S.year) return false;
  dip().cd["call_" + defender] = S.year + 12;
  queueEvent("ally_call", { att: attacker, def: defender, region: regionId });
  return true;
}

/* ---------- tick ---------- */
function dipTick(dt) {
  const D = dip(), P = S.player;
  if (P.tributeTo && (!S.polities[P.tributeTo] || !S.polities[P.tributeTo].alive || !polityRegions(P.tributeTo).length)) { log(`${S.nation} พ้นจากการเป็นเมืองขึ้น เพราะ${S.polities[P.tributeTo] ? S.polities[P.tributeTo].name : "เจ้าเหนือหัว"}ไม่เหลืออำนาจในภูมิภาค`, "gov"); P.tributeTo = null; }
  // expire and clean up
  for (const id in D.t) {
    const t = D.t[id];
    if (!S.polities[id] || !S.polities[id].alive) { delete D.t[id]; continue; }
    if (t.nap && t.nap <= S.year) { t.nap = 0; log(`${t.truce ? "สัญญาสงบศึก" : DIP_TYPES.nap.name}กับ${S.polities[id].name} หมดอายุ`, "info"); t.truce = false; }
    if (S.polities[id].tributeTo === "P" || P.tributeTo === id) { delete D.t[id]; continue; }
    if (!t.nap && !t.trade && !t.ally) delete D.t[id];
  }
  D.ai = D.ai.filter((x) => S.polities[x[0]] && S.polities[x[0]].alive && S.polities[x[1]] && S.polities[x[1]].alive && S.polities[x[0]].tributeTo !== x[1] && S.polities[x[1]].tributeTo !== x[0]);
  if (D.ai.length && chance(0.012 * D.ai.length, dt)) { const x = D.ai[Math.floor(rng() * D.ai.length)]; if (S.year - x[2] > 30) { D.ai = D.ai.filter((y) => y !== x); log(`พันธไมตรีระหว่าง${S.polities[x[0]].name}กับ${S.polities[x[1]].name} สิ้นสุดลง`, "world"); } }
  aiTechTick(dt);
  if (S.year < -500) return; // before states there is little diplomacy
  if (chance(0.03, dt)) formAIAlliances(polityBorders());
  // AI proposals to the player
  if (!S.queue.some((e) => e.def === "dip_offer") && !(D.cd.offer > S.year) && chance(0.04, dt)) {
    const cands = Object.values(S.polities).filter((p) => p.alive && p.type !== "tribe" && p.tributeTo !== "P" && P.tributeTo !== p.id && polityRegions(p.id).length && p.rel >= 8 && !(D.cd[p.id] > S.year));
    if (cands.length) {
      const p = cands[Math.floor(rng() * cands.length)];
      const reachable = polityRegions(p.id).some((r) => reachOf(r.id) !== null);
      if (reachable) {
        const kind = !isAlly(p.id) && p.rel >= 45 && commonThreat(p.id) ? "ally" : !hasTradePact(p.id) && p.rel >= 15 ? "trade" : !hasNap(p.id) && !isAlly(p.id) ? "nap" : null;
        if (kind) { D.cd.offer = S.year + 15; D.cd[p.id] = S.year + 20; queueEvent("dip_offer", { pol: p.id, kind }); }
      }
    }
  }
}

/* ---------- events ---------- */
EV.dip_offer = {
  title: (p) => `${polName(p.pol)} ส่งทูตมาเสนอ${DIP_TYPES[p.kind].name}`,
  body: (p) => {
    const th = p.kind === "ally" ? commonThreat(p.pol) : null;
    return `${S.year >= 1850 ? `คณะทูตของ${polName(p.pol)}มาเยือนเมืองหลวง` : `คณะทูตของ${polName(p.pol)}นำเครื่องบรรณาการมาถึงเมืองหลวง`} ${DIP_TYPES[p.kind].desc}${th ? ` เขาเกรงอำนาจของ${polName(th)}เช่นเดียวกับเรา` : ""}`;
  },
  choices: (p) => {
    const alive = S.polities[p.pol] && S.polities[p.pol].alive;
    if (!alive) return [{ label: "ทูตกลับไปแล้ว", hint: "", act: () => "" }];
    return [
      { label: "ตอบรับ", hint: p.kind === "ally" ? "ต้องไปช่วยเมื่อเขาถูกตี" : p.kind === "trade" ? "การค้า +3" : "ไม่รุกรานกัน 25 ปี", act: () => {
        setTreaty(p.pol, p.kind, p.kind === "nap" ? S.year + DIP_TYPES.nap.years : true);
        if (p.kind === "ally") setTreaty(p.pol, "nap", S.year + 50);
        S.polities[p.pol].rel = clamp(S.polities[p.pol].rel + 10, -100, 100);
        log(`${S.nation} ทำ${DIP_TYPES[p.kind].name}กับ${polName(p.pol)}`, "good");
        return `ทำ${DIP_TYPES[p.kind].name}แล้ว`; } },
      { label: "ปฏิเสธอย่างสุภาพ", hint: "ไมตรี −8", act: () => { S.polities[p.pol].rel = clamp(S.polities[p.pol].rel - 8, -100, 100); return "ปฏิเสธ"; } },
    ];
  },
};
EV.ally_call = {
  title: (p) => `${polName(p.def)} ขอให้ช่วยรบ`,
  body: (p) => `${polName(p.att)} ยกทัพมาตี${regName(p.region)}ของ${polName(p.def)} พันธมิตรของเรา ทูตมาขอให้ส่งทัพไปช่วยตามสัญญา${S.polities[p.att] && S.polities[p.att].tributeTo === "P" ? ` (ผู้รุกรานคือเมืองขึ้นของเราเอง)` : ""}`,
  choices: (p) => {
    const ok = S.polities[p.att] && S.polities[p.att].alive && S.polities[p.def] && S.polities[p.def].alive && S.regions[p.region].owner === p.def;
    if (!ok) return [{ label: "ศึกนี้จบไปแล้ว", hint: "", act: () => "ศึกจบไปแล้ว" }];
    if (S.polities[p.att].tributeTo === "P") return [ // the attacker is our own vassal: we can simply order it back
      { label: `สั่ง${polName(p.att)}ถอยทัพ`, hint: `${polName(p.att)} เป็นเมืองขึ้นของเรา ไมตรีกับเขา −10 กับพันธมิตร +6`, act: () => { S.polities[p.att].rel = clamp(S.polities[p.att].rel - 10, -100, 100); S.polities[p.def].rel = clamp(S.polities[p.def].rel + 6, -100, 100); return `${polName(p.att)} ถอยทัพกลับ`; } },
      { label: "ปล่อยให้เมืองขึ้นกับพันธมิตรรบกันเอง", hint: "พันธมิตรไม่พอใจ ไมตรี −20", act: () => { S.polities[p.def].rel = clamp(S.polities[p.def].rel - 20, -100, 100); if (rng() < battleOdds(regionDefense(p.region), polityPower(p.att) * 0.8)) return `${polName(p.def)} ต้านไว้ได้เอง`; transferRegion(p.region, p.att, 35); return `${polName(p.def)} เสีย${regName(p.region)}`; } },
    ];
    const help = armyPower() * 0.5;
    const pDef = battleOdds(regionDefense(p.region) + help, polityPower(p.att) * 0.8);
    const pAlone = battleOdds(regionDefense(p.region), polityPower(p.att) * 0.8);
    return [
      { label: "ส่งทัพไปช่วย", hint: `โอกาสรักษาเมืองไว้ ${pct(pDef)}% · ความล้าสงคราม +10`, act: () => {
        const P = S.player; P.weariness = clamp(P.weariness + 10, 0, 100);
        S.polities[p.def].rel = clamp(S.polities[p.def].rel + 12, -100, 100); S.polities[p.att].rel = clamp(S.polities[p.att].rel - 25, -100, 100);
        if (rng() < pDef) { P.legit = clamp(P.legit + 3, 0, 100); log(`ทัพ${S.nation}ช่วย${polName(p.def)}ต้าน${polName(p.att)}ไว้ได้ที่${regName(p.region)}`, "good"); return "ต้านไว้ได้"; }
        transferRegion(p.region, p.att, 35); log(`${polName(p.att)} ยึด${regName(p.region)} แม้${S.nation}ส่งทัพไปช่วย`, "war"); return "เสียเมืองไป";
      } },
      { label: "ส่งเสบียงและอาวุธแทน", hint: `ทรัพย์ −${Math.round(15 + avgIncomeSafe() * 2)} โอกาส ${pct(clamp(pAlone + 0.12, 0, 0.95))}%`, act: () => {
        const P = S.player, cost = Math.round(15 + avgIncomeSafe() * 2); P.treasury = Math.max(0, P.treasury - cost);
        S.polities[p.def].rel = clamp(S.polities[p.def].rel + 4, -100, 100);
        if (rng() < clamp(pAlone + 0.12, 0, 0.95)) return `${polName(p.def)} รักษา${regName(p.region)}ไว้ได้`;
        transferRegion(p.region, p.att, 35); return `${polName(p.def)} เสีย${regName(p.region)}`;
      } },
      { label: "ไม่ไปช่วย", hint: "พันธมิตรอาจยกเลิกสัญญา ไมตรี −30", act: () => {
        S.polities[p.def].rel = clamp(S.polities[p.def].rel - 30, -100, 100);
        if (S.polities[p.def].rel < 30) { setTreaty(p.def, "ally", false); log(`${polName(p.def)} ยกเลิกพันธมิตรกับ${S.nation}`, "bad"); }
        if (rng() < pAlone) return `${polName(p.def)} ต้านไว้ได้เอง`;
        transferRegion(p.region, p.att, 35); return `${polName(p.def)} เสีย${regName(p.region)}`;
      } },
    ];
  },
};
function avgIncomeSafe() { return typeof avgIncome === "function" && S.player.eco ? avgIncome() : 2; }
