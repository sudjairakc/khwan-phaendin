"use strict";
/* ============================================================
 * ราชวงศ์และรัชทายาท (v1.5) — ทุกคนเป็นบุคคลสมมติ
 * family members are born, age, are educated and inherit according to the succession law.
 * Hooks: dynHeir() (engine.heirFor), dynRival(heir), dynCrisis(heir), dynOnNewRuler(r, old), dynTick(dt)
 * ============================================================ */
const DYN_LAWS = { kin: "best", eldestson: "eldestMale", eldest: "eldest", matri: "sisterChild", uparaja: "designate", might: "strongest", council: "none", election: "none" };
const EDU = {
  rule:    { name: "การปกครอง", desc: "ความสามารถ +1.5", ability: 1.5 },
  war:     { name: "การทหาร", desc: "ความสามารถ +0.5 อาจได้นิสัยใจกล้า", ability: 0.5, trait: "brave" },
  faith:   { name: "ศาสนาและขวัญ", desc: "ความสามารถ +0.5 อาจได้นิสัยฟังเสียงขวัญ (เชื่อฟังมาก)", ability: 0.5, trait: "attuned" },
  learn:   { name: "วิชาการ", desc: "ความสามารถ +1 อาจได้นิสัยใฝ่รู้", ability: 1, trait: "scholar" },
  trade:   { name: "การค้า", desc: "ความสามารถ +0.5 อาจได้นิสัยหัวการค้า", ability: 0.5, trait: "merchant" },
};
const BAD_TRAITS = ["lazy", "cruel", "paranoid", "lavish"];

function dyn() {
  const P = S.player;
  if (!P.dyn) { P.dyn = { house: newHouseName(), houses: 1, family: [], past: [], heirId: null, seq: 1 }; seedFamily(P.ruler); }
  return P.dyn;
}
/* a ruler arrives with brothers and sisters, and children if old enough */
function rulerPid(r) { const D = S.player.dyn; if (r.famId == null) r.famId = D.seq++; return r.famId; }
function seedFamily(r) {
  const D = S.player.dyn; if (!r) return;
  const me = rulerPid(r); if (r.ppid == null) r.ppid = D.seq++;
  const sib = Math.floor(rng() * 4);
  for (let i = 0; i < sib; i++) D.family.push(famMember("sibling", null, Math.max(10, Math.round(r.age + (rng() - 0.5) * 16)), r.ppid));
  if (r.age > 22) { const k = Math.floor(rng() * 3); for (let i = 0; i < k; i++) D.family.push(famMember("child", null, Math.round(rng() * (r.age - 20)), me, r.gender === "f")); }
}
function dynLaw() { return DYN_LAWS[S.player.gov.succession] || "best"; }
function dynastic() { return dynLaw() !== "none"; }
function newHouseName() {
  const src = S.player.gov.source;
  const pre = ["council", "athens"].includes(src) ? "ตระกูล" : S.year < 500 ? "วงศ์" : "ราชวงศ์";
  return pre + twoSyl();
}
function twoSyl() { const a = pick(DATA.NAME_SYL); return a + pick(DATA.NAME_SYL.filter((x) => x !== a)); }
function kinName(m) {
  if (m.rel === "child") return m.gender === "f" ? "ลูกสาว" : "ลูกชาย";
  if (m.rel === "sibling") return m.gender === "f" ? "พี่น้องหญิง" : "พี่น้องชาย";
  if (m.rel === "nephew") return m.parentF ? "หลาน (ลูกของพี่น้องหญิง)" : "หลาน";
  return "ญาติ";
}
function famMember(rel, gender, age, parent, parentF) {
  const D = dyn();
  const tkeys = Object.keys(DATA.TRAITS).filter((t) => t !== "attuned");
  const traits = [pick(tkeys)];
  if (rng() < 0.5) { const t = pick(tkeys); if (!traits.includes(t)) traits.push(t); }
  return { id: D.seq++, name: twoSyl(), gender: gender || (rng() < 0.5 ? "f" : "m"), age: age || 0, ability: Math.round(clamp(2 + rng() * 6 + S.player.wisdom / 50, 1, 10) * 10) / 10, traits, rel, edu: 0, born: S.year - (age || 0), parent: parent ?? null, parentF: !!parentF };
}
function adults() {
  const F = dyn().family, A = F.filter((m) => m.age >= 16);
  return A.length ? A : F.filter((m) => m.age >= 6 && m.rel === "child"); // a child ruler under a regent
}

/* ---------- who inherits ---------- */
function defaultHeir() {
  const law = dynLaw(), A = adults(), D = dyn();
  if (!A.length || law === "none") return null;
  const byAge = A.slice().sort((a, b) => b.age - a.age);
  const kids = byAge.filter((m) => m.rel === "child");
  if (law === "designate") return A.find((m) => m.id === D.heirId) || A.slice().sort((a, b) => b.ability - a.ability)[0];
  if (law === "eldestMale") return kids.find((m) => m.gender === "m") || byAge.find((m) => m.gender === "m") || kids[0] || byAge[0];
  if (law === "eldest") return kids[0] || byAge[0];
  if (law === "sisterChild") return byAge.find((m) => m.rel === "nephew" && m.parentF) || byAge.find((m) => m.rel === "nephew") || kids[0] || byAge[0];
  if (law === "strongest") return A.slice().sort((a, b) => (b.ability + (b.traits.includes("brave") ? 2 : 0)) - (a.ability + (a.traits.includes("brave") ? 2 : 0)))[0];
  // best in the kin group: ability, but the elders also weigh youth and direct descent
  const kinScore = (m) => m.ability - Math.max(0, m.age - 45) * 0.25 + (m.rel === "child" ? 1 : 0);
  return A.slice().sort((a, b) => kinScore(b) - kinScore(a))[0];
}
function chosenHeir() {
  const D = dyn();
  const pickd = D.heirId != null ? D.family.find((m) => m.id === D.heirId && m.age >= 6) : null; // a designated child rules under a regent
  return pickd || defaultHeir();
}
function rulerFromMember(m) {
  const src = DATA.GOV.source.opts[S.player.gov.source];
  const obedience = clamp(50 + m.traits.reduce((a, t) => a + DATA.TRAITS[t].obey, 0) + (m.edu || 0) * 3, 5, 95);
  return { name: m.name, title: m.gender === "f" ? src.title[1] : src.title[0], gender: m.gender, age: Math.round(m.age), regent: m.age < 16, traits: m.traits.slice(0, 3), ability: Math.round(clamp(m.ability, 1, 10)), obedience, dream: 0, since: S.year, famId: m.id, ppid: m.parent, rel: m.rel };
}
function dynHeir() {
  if (!dynastic()) return null;
  const m = chosenHeir();
  return m ? rulerFromMember(m) : null;
}
/* a passed-over default claimant becomes the rival in a crisis */
function dynRival(heir) {
  if (!heir || !heir.famId) return null;
  const def = defaultHeir();
  if (def && def.id !== heir.famId) return rulerFromMember(def);
  const amb = adults().find((m) => m.id !== heir.famId && m.traits.includes("ambitious"));
  return amb ? rulerFromMember(amb) : null;
}
function dynCrisis(heir) {
  if (!heir || !heir.famId) return dynastic() ? 0.15 : 0; // no family heir: an outsider takes power
  const def = defaultHeir();
  let c = def && def.id !== heir.famId && dynLaw() !== "designate" ? 0.2 : 0;
  if (heir.age < 16) c += 0.1; // a regency invites rivals
  if (adults().some((m) => m.id !== heir.famId && m.traits.includes("ambitious"))) c += 0.08;
  return c;
}

/* ---------- a new ruler takes the seat ---------- */
function dynOnNewRuler(r, old) {
  const D = dyn();
  if (old && old !== r && !old._rec) {
    old._rec = true;
    D.past.push({ name: rulerName(old), house: D.house, from: old.since, to: S.year, ability: old.ability, traits: old.traits.slice(), gender: old.gender });
    if (D.past.length > 200) D.past.shift();
  }
  if (r.famId != null && D.family.some((m) => m.id === r.famId)) {
    // the family stays; relations are recomputed from parents
    const me = D.family.find((m) => m.id === r.famId);
    D.family = D.family.filter((m) => m !== me);
    const sibs = new Set(D.family.filter((m) => me.parent != null && m.parent === me.parent).map((m) => m.id));
    if (old && old.famId != null && me.rel === "sibling") sibs.add(old.famId);
    D.family.forEach((m) => { m.rel = m.parent === me.id ? "child" : sibs.has(m.id) ? "sibling" : sibs.has(m.parent) ? "nephew" : "kin"; });
  } else if (dynastic()) {
    const oldHouse = D.house;
    D.house = newHouseName(); D.houses++; D.family = []; seedFamily(r);
    if (S.year > -2000) log(`สิ้น${oldHouse} ${rulerName(r)} ตั้ง${D.house}`, "ruler");
    addDivergenceOnce("house" + D.houses, `${S.nation} เปลี่ยนเป็น${D.house}`);
  }
  D.heirId = null;
}

/* ---------- births, ageing, deaths ---------- */
function dynTick(dt) {
  const D = dyn(), P = S.player, r = P.ruler;
  if (!dynastic()) return; // the old royal family is remembered if the realm returns to hereditary rule
  const kids = D.family.filter((m) => m.rel === "child").length;
  if (r.age >= 16 && r.age <= 45 && kids < 6 && chance(0.09, dt)) D.family.push(famMember("child", null, 0, rulerPid(r), r.gender === "f"));
  D.family.filter((m) => m.rel === "sibling" && m.age >= 18 && m.age <= 40).forEach((m) => { if (D.family.length < 14 && chance(0.03, dt)) D.family.push(famMember("nephew", null, 0, m.id, m.gender === "f")); });
  const med = (hasTech("medicine") ? 0.8 : 1) * (hasTech("vaccine") ? 0.5 : 1) * (hasTech("antibiotic") ? 0.5 : 1);
  const lifespan = computeMods().lifespan || 0;
  D.family = D.family.filter((m) => {
    m.age += dt;
    const p = (m.age < 5 ? 0.03 * med : 0.004) + Math.max(0, m.age - 55 - lifespan) * 0.004;
    if (chance(p, dt)) { if (m.age >= 12 && m.id === D.heirId) log(`${m.name} ผู้ที่ถูกวางตัวเป็นทายาทสิ้นชีวิต`, "ruler"); return false; }
    return true;
  });
  const rank = { child: 0, sibling: 1, nephew: 2, kin: 3 };
  if (D.family.length > 14) D.family = D.family.sort((a, b) => (rank[a.rel] ?? 3) - (rank[b.rel] ?? 3) || a.age - b.age).slice(0, 14);
  if (D.heirId != null && !D.family.some((m) => m.id === D.heirId)) D.heirId = null;
}

/* ---------- player actions ---------- */
function eduCost(m) { const inc = typeof avgIncome === "function" && S.player.eco ? avgIncome() : 3; return Math.round((4 + inc * 1.5) * (m.edu + 1)); }
function educate(id, focus) {
  const D = dyn(), m = D.family.find((x) => x.id === id), E = EDU[focus], P = S.player;
  if (!m || !E) return { ok: false, why: "ไม่มีคนนี้แล้ว" };
  if (m.edu >= 3) return { ok: false, why: "เรียนครบแล้ว" };
  if (m.age >= 30) return { ok: false, why: "อายุเกินจะเริ่มเรียนใหม่" };
  const c = eduCost(m); if (P.treasury < c) return { ok: false, why: `ทรัพย์ไม่พอ (${c})` };
  P.treasury -= c; m.edu++;
  m.ability = Math.round(clamp(m.ability + E.ability + (P.wisdom / 100), 1, 10) * 10) / 10;
  let note = "";
  if (E.trait && !m.traits.includes(E.trait) && rng() < 0.5) { m.traits.push(E.trait); note = ` ได้นิสัย${DATA.TRAITS[E.trait].name}`; }
  const bad = m.traits.find((t) => BAD_TRAITS.includes(t));
  if (bad && rng() < 0.4) { m.traits = m.traits.filter((t) => t !== bad); note += ` เลิกนิสัย${DATA.TRAITS[bad].name}`; }
  if (m.traits.length > 3) m.traits = m.traits.slice(-3);
  return { ok: true, msg: `${m.name} เรียน${E.name}${note}` };
}
function designateCost(m) { return dynLaw() === "designate" ? 4 : 10; }
function designateHeir(id) {
  const D = dyn(), m = D.family.find((x) => x.id === id), P = S.player;
  if (!m) return { ok: false, why: "ไม่มีคนนี้แล้ว" };
  const c = designateCost(m); if (P.influence < c) return { ok: false, why: "อิทธิพลไม่พอ" };
  P.influence -= c; D.heirId = id;
  const def = defaultHeir();
  if (dynLaw() !== "designate" && def && def.id !== id) P.legit = clamp(P.legit - 3, 0, 100);
  log(`วางตัว${m.name} (${kinName(m)}) เป็นทายาท`, "ruler");
  return { ok: true, msg: `${m.name} เป็นทายาท` };
}

/* ---------- UI card (overview pane) ---------- */
const UIDYN = { open: false, edu: "rule" };
function dynCard() {
  const D = dyn(), P = S.player;
  if (!dynastic()) return el("div", { class: "card small muted", style: "margin-top:8px", text: `${DATA.GOV.succession.opts[P.gov.succession].name}: ผู้นำมาจากการเลือก ดำรงตำแหน่งตามวาระ ไม่สืบสายเลือด · ผู้นำในอดีต ${D.past.length} คน${D.family.length ? ` · ${D.house} ยังอยู่ ${D.family.length} คน` : ""}` });
  const heir = chosenHeir(), def = defaultHeir();
  const fam = D.family.slice().sort((a, b) => b.age - a.age);
  const eduSel = pickChips({ label: "วิชาที่จะให้เรียน", cls: "wide", value: UIDYN.edu, onChange: (v) => { UIDYN.edu = v; }, items: Object.entries(EDU).map(([k, E], i) => ({ v: k, icon: { rule: "📜", war: "⚔️", faith: "🕉️", learn: "📚", trade: "💰" }[k] || "📚", t: E.name, stats: [pkStat("ความสามารถ", E.ability, `+${E.ability}`, true), E.trait ? pkStat("อาจได้นิสัย", 0, (DATA.TRAITS[E.trait] || {}).name || E.trait) : null] })) });
  const row = (m) => el("div", { style: "padding:6px 0;border-bottom:1px dashed #2c251e" },
    el("div", { class: "row between" }, el("div", {}, el("b", { text: m.name }), el("span", { class: "small muted", text: ` · ${kinName(m)} · อายุ ${Math.floor(m.age)} · ความสามารถ ${m.ability.toFixed(1)}/10` })),
      el("div", { class: "tags" }, heir && heir.id === m.id ? tag("ทายาท", "gold") : null, def && def.id === m.id && (!heir || heir.id !== m.id) ? tag("ทายาทตามกฎ") : null)),
    el("div", { class: "small muted", text: `${m.traits.map((t) => DATA.TRAITS[t].name).join(" · ")}${m.edu ? ` · เรียนแล้ว ${m.edu}/3` : ""}` }),
    el("div", { class: "row", style: "gap:6px;margin-top:4px;flex-wrap:wrap" },
      m.edu < 3 && m.age < 30 ? el("button", { class: "btn ghost sm", disabled: P.treasury < eduCost(m), onclick: () => { const r = educate(m.id, UIDYN.edu); queueToast(r.msg || r.why); flushToasts(); renderAll(); } }, `ให้เรียน · ทรัพย์ ${eduCost(m)}`) : null,
      !(heir && heir.id === m.id) ? el("button", { class: "btn ghost sm", disabled: P.influence < designateCost(m), title: dynLaw() === "designate" ? "" : "ข้ามทายาทตามกฎ: ชอบธรรม −3 และเสี่ยงศึกชิงอำนาจ", onclick: () => { const r = designateHeir(m.id); queueToast(r.msg || r.why); flushToasts(); renderAll(); } }, `วางตัวเป็นทายาท · อิทธิพล ${designateCost(m)}`) : null));
  const past = D.past.slice(-12).reverse();
  return el("div", { class: "card", style: "margin-top:8px" },
    el("div", { class: "row between" }, el("b", { text: D.house }), el("span", { class: "small muted", text: `ผู้นำในอดีต ${D.past.length} คน · ${D.houses} วงศ์` })),
    el("div", { class: "small", style: "margin:4px 0", text: heir ? `ทายาท: ${heir.name} (${kinName(heir)} อายุ ${Math.floor(heir.age)})` : "ยังไม่มีทายาทที่โตพอ ถ้าผู้นำสิ้นชีวิตตอนนี้ จะมีคนนอกวงศ์ขึ้นแทน" }),
    el("div", { class: "small muted", text: `กฎสืบทอด: ${DATA.GOV.succession.opts[P.gov.succession].name}` }),
    el("details", { open: UIDYN.open || null, ontoggle: (e) => { UIDYN.open = e.target.open; }, style: "margin-top:6px" },
      el("summary", { class: "small", style: "cursor:pointer", text: `ครอบครัว ${fam.length} คน · ผู้นำในอดีต` }),
      fam.length ? [el("div", { class: "small", style: "margin:6px 0" }, el("div", { text: "วิชาที่จะให้เรียน" }), eduSel), el("div", { class: "list" }, fam.map(row))] : el("p", { class: "small muted", text: "ยังไม่มีลูกหลาน" }),
      past.length ? el("div", { class: "small muted", style: "margin-top:8px" }, el("div", { text: "ผู้นำในอดีต (ล่าสุดก่อน)" }), past.map((x) => el("div", { text: `${x.name} · ${x.house} · ${fmtYear(x.from)}–${fmtYear(x.to)} · ความสามารถ ${x.ability}` }))) : null));
}
