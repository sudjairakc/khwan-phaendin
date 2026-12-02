/* ---------- v1.20: automatic military and diplomacy (the "Automation" tab) ----------
 * State: S.player.autoPol = { on: {key: bool}, nx: {key: year}, last: {mil|dip: {y,t}}, armyPeace: n }
 * Every automatic action respects the same money reserve as the governors (autoReserve) and an influence floor.
 */
const AUTO_POL = {
  mil_navy:   { grp: "mil", name: "รักษากองเรือ", desc: "ต่อเรือให้เต็มครึ่งหนึ่งของอู่ และปรับเป็นเรือรุ่นใหม่เมื่อมีวิทยาการ" },
  mil_air:    { grp: "mil", name: "รักษากองทัพอากาศ", desc: "สร้างฝูงบินให้เต็มครึ่งหนึ่งของสนามบิน และปรับเป็นรุ่นใหม่" },
  mil_army:   { grp: "mil", name: "ปรับงบทัพตามศึก", desc: "มีศึก: งบทัพขึ้นเป็นอย่างน้อย 35% · ศึกสงบ: คืนค่าเดิม" },
  mil_siege:  { grp: "mil", name: "ล้อมเมืองเอง", desc: "ในสงคราม ส่งทัพล้อมเมืองศัตรูที่ตีง่ายที่สุดจนเต็มแนวรบ" },
  mil_blk:    { grp: "mil", name: "ปิดล้อมทางทะเลเอง", desc: "ถ้ากองเรือเหนือกว่า ปิดล้อมเมืองท่าของศัตรู" },
  mil_peace:  { grp: "mil", name: "เจรจาสันติภาพเอง", desc: "ชนะชัด: เรียกเมืองหรือค่าปฏิกรรม · แพ้หนัก: ขอสงบศึก (ไม่ยอมเป็นเมืองขึ้นเอง)" },
  dip_offers: { grp: "dip", name: "ตอบรับทูตที่ขอทำสัญญา", desc: "ทูตต่างแดนเสนอสัญญาการค้าหรือไม่รุกรานกัน รับให้ทันที (คำขาดและการชวนรบยังถามคุณ)" },
  dip_pacts:  { grp: "dip", name: "ทำสัญญากับรัฐที่เป็นมิตร", desc: "ส่งทูตขอทำสัญญาการค้าและไม่รุกรานกันเมื่อโอกาสสำเร็จ 55% ขึ้นไป" },
  dip_gifts:  { grp: "dip", name: "รักษาไมตรีเพื่อนบ้าน", desc: "ส่งของกำนัลให้รัฐที่มีพรมแดนติดกันเมื่อไมตรีต่ำกว่า 20" },
  dip_routes: { grp: "dip", name: "เปิดเส้นทางการค้า", desc: "เปิดเส้นทางการค้ากับรัฐที่ติดต่อได้เมื่อมีช่องว่าง" },
  dip_miss:   { grp: "dip", name: "ส่งธรรมทูต", desc: "เผยแผ่ศาสนาของเราไปเมืองต่างแดนที่โอกาสสำเร็จสูงสุด" },
  dip_teach:  { grp: "dip", name: "ส่งครูภาษาและอักษร", desc: "ส่งครูไปเมืองต่างแดนที่โอกาสสำเร็จสูงสุด" },
};
const AUTO_GAP = { mil_navy: 2, mil_air: 2, mil_army: 1, mil_siege: 1, mil_blk: 2, mil_peace: 2, dip_offers: 0, dip_pacts: 3, dip_gifts: 2, dip_routes: 5, dip_miss: 3, dip_teach: 4 };
function aup() { const P = S.player; if (!P.autoPol) P.autoPol = { on: {}, nx: {}, last: {}, inflKeep: 30 }; return P.autoPol; }
function aupOn(k) { return !!aup().on[k]; }
function aupSet(k, on) { aup().on[k] = !!on; if (k === "mil_army" && !on) aupArmyRestore(); }
function aupNote(grp, t) { const A = aup(); A.last[grp] = { y: S.year, t }; if (typeof autoNote === "function") autoNote(`${grp === "mil" ? "ทหาร" : "การทูต"}: ${t}`); }
function aupCash(cost) { return S.player.treasury - cost >= (typeof autoReserve === "function" ? autoReserve() : 30); }
function aupInfl(cost) { return S.player.influence - cost >= (aup().inflKeep || 30); }
function aupDueYear(k) { const A = aup(); if (!A.on[k] || (A.nx[k] || -1e9) > S.year) return false; A.nx[k] = S.year + (AUTO_GAP[k] || 1); return true; }
function aupForeignRegions() { return Object.keys(S.regions).filter((id) => { const r = S.regions[id]; return r.owner !== "P" && S.polities[r.owner] && S.polities[r.owner].alive; }); }

/* ---- military ---- */
function aupNavy() {
  if (typeof shipInfo !== "function") return;
  const F = fleet(), s = shipInfo();
  if (s.refit && aupCash(s.refit)) { const r = refitFleet(); if (r.ok) { aupNote("mil", `ปรับกองเรือเป็น${SHIP_TIERS[F.tier].name}`); return; } }
  const want = Math.ceil(s.cap * 0.5); let n = 0;
  while (F.n < want && n < 3) { const k = shipInfo(); if (!k.ok || !aupCash(k.cost)) break; buildShips(1); n++; }
  if (n) aupNote("mil", `ต่อเรือ ${n} ลำ (กองเรือ ${F.n}/${s.cap})`);
}
function aupAir() {
  if (typeof planeInfo !== "function" || bestAirTier() < 0) return;
  const A = airforce(), s = planeInfo();
  if (s.refit && aupCash(s.refit)) { const r = refitAir(); if (r.ok) { aupNote("mil", `ปรับฝูงบินเป็น${AIR_TIERS[A.tier].name}`); return; } }
  const want = Math.ceil(s.cap * 0.5); let n = 0;
  while (A.n < want && n < 3) { const k = planeInfo(); if (!k.ok || !aupCash(k.cost)) break; buildPlanes(1); n++; }
  if (n) aupNote("mil", `สร้างฝูงบิน ${n} ฝูง (${A.n}/${s.cap})`);
}
function aupArmy() {
  const A = aup(), P = S.player, war = cw().length > 0;
  if (war && P.alloc.army < 35) { if (A.armyPeace == null) A.armyPeace = P.alloc.army; setAlloc("army", 35); aupNote("mil", "มีศึก เพิ่มงบทัพเป็น 35%"); }
  else if (!war && A.armyPeace != null) aupArmyRestore();
}
function aupArmyRestore() { const A = aup(); if (A.armyPeace == null) return; setAlloc("army", A.armyPeace); aupNote("mil", `ศึกสงบ คืนงบทัพเป็น ${A.armyPeace}%`); A.armyPeace = null; }
function aupSiege() {
  for (const w of cw()) {
    let n = 0;
    while (w.sieges.length < maxFronts(w) && n < 3) {
      const ts = siegeTargets(w); if (!ts.length) break;
      ts.sort((a, b) => siegeRate(w, b, true) - siegeRate(w, a, true) || (a < b ? -1 : 1));
      const r = startSiege(w, ts[0]); if (!r.ok) break; n++; aupNote("mil", `ล้อม${REG[ts[0]].name}`);
    }
  }
}
function aupBlockade() {
  if (typeof trd_blockadeInfo !== "function") return;
  for (const w of cw()) { const k = trd_blockadeInfo(w); if (k && k.ok && aupInfl(TRD_INF) && aupCash(k.cost * 3)) { const r = trd_declareBlockade(w); if (r.ok) aupNote("mil", r.msg); } }
}
function aupPeace() {
  for (const w of cw().slice()) {
    if (S.year - (w.start ?? S.year) < 2) continue;
    const sc = warScore(w), opts = peaceOptions(w);
    let pick = null;
    if (sc >= 25) pick = ["annex", "cede", "rep", "white"].map((id) => opts.find((o) => o.id === id && o.p >= 0.6)).find(Boolean);
    else if (sc <= -40) pick = opts.find((o) => o.id === "white" && o.p >= 0.35) || opts.find((o) => o.id === "yield" && S.player.treasury - (o.pay || 0) >= 0);
    if (!pick) continue;
    const r = makePeace(w, pick.id, rng());
    aupNote("mil", r.outcome === "success" ? `ทำสันติภาพกับ${polName(w.enemy)}: ${pick.label}` : `เสนอสันติภาพแก่${polName(w.enemy)} แต่ถูกปฏิเสธ`);
  }
}

/* ---- diplomacy ---- */
function aupOffers() {
  const keep = [];
  for (const e of S.queue) {
    if (e.def === "dpl_pact" && e.params && (e.params.kind === "trade" || e.params.kind === "nap")) {
      const c = EV.dpl_pact.choices(e.params).find((x) => !x.disabled && x.label === "ตอบรับ");
      if (c) { c.act(); aupNote("dip", `ตอบรับ${DIP_TYPES[e.params.kind].name}กับ${polName(e.params.pol)}`); continue; }
    }
    keep.push(e);
  }
  if (keep.length !== S.queue.length) S.queue = keep;
}
function aupPacts() {
  if (typeof dipInfo !== "function") return;
  let best = null;
  for (const pid in S.polities) {
    const pol = S.polities[pid]; if (pid === "P" || !pol.alive || pol.rel < 10 || atWarWith(pid) || dip().cd[pid] > S.year) continue;
    const rid = polityRegions(pid)[0]; if (!rid) continue;
    const di = dipInfo(rid.id); if (!di) continue;
    for (const o of di.offers) if (o.ok && o.k !== "ally" && o.p >= 0.55 && aupInfl(o.T.inf) && (!best || o.p > best.o.p)) best = { pid, o };
  }
  if (!best) return;
  const r = proposeTreaty(best.pid, best.o.k, rng());
  aupNote("dip", `ขอทำ${best.o.T.name}กับ${polName(best.pid)}: ${r.text}`);
}
function aupGifts() {
  const seen = new Set(); let n = 0;
  for (const r of playerRegions()) for (const o of MAP.adj[r.id]) {
    const owner = S.regions[o].owner, pol = S.polities[owner];
    if (n >= 2 || owner === "P" || seen.has(owner) || !pol || !pol.alive || pol.rel >= 20 || atWarWith(owner)) continue;
    seen.add(owner);
    const a = actionInfo(o).find((x) => x.id === "gift" && x.ok); if (!a || !aupCash(15)) continue;
    const res = doAction(o, "gift", {}); if (res && res.ok !== false) { n++; aupNote("dip", `ส่งของกำนัลให้${pol.name}`); }
  }
}
function aupBestForeign(actId) {
  let best = null;
  for (const id of aupForeignRegions()) {
    if (reachOf(id) === null) continue;
    const a = actionInfo(id).find((x) => x.id === actId && x.ok); if (!a) continue;
    const s = (a.odds || 0.5) + (S.polities[S.regions[id].owner].rel || 0) / 400;
    if (!best || s > best.s) best = { id, s };
  }
  return best && best.id;
}
function aupForeignAct(actId, label, infl) {
  if (!aupInfl(infl)) return;
  const id = aupBestForeign(actId); if (!id) return;
  if (!aupCash(0)) return;
  const r = doAction(id, actId, {}); if (r) aupNote("dip", `${label}ที่${REG[id].name}${r && r.ok === false ? " (ไม่สำเร็จ)" : ""}`);
}
function aupRoutes() {
  if (typeof trd_routeInfo !== "function") return;
  for (const id of aupForeignRegions()) {
    if (reachOf(id) === null) continue;
    const a = actionInfo(id).find((x) => (x.id === "trd_land" || x.id === "trd_sea") && x.ok); if (!a) continue;
    if (!aupCash(0) || !aupInfl(10)) return;
    const r = doAction(id, a.id, {});
    if (r && r.ok) { aupNote("dip", `เปิด${a.label.replace("เปิด", "")}กับ${polName(S.regions[id].owner)}`); return; }
    return;
  }
}

MODS.push({
  id: "auto",
  tick(dt) { if (typeof autoModeOnce === "function" && autoModeOnce()) return; aupRun(false); },
  autoOnce() { aupRun(true); },
  fuzz(r) { const ks = Object.keys(AUTO_POL); const k = ks[Math.floor(r() * ks.length)]; aupSet(k, r() < 0.75); if (r() < 0.2) aup().inflKeep = [10, 30, 50][Math.floor(r() * 3)];
    if (r() < 0.05) S.settings.autoMode = r() < 0.5 ? "once" : "always"; if (r() < 0.1) autoRunOnce(); },
});
/* one pass of the switched-on military and diplomacy jobs; force = the player asked for one round, so ignore the waiting gaps */
function aupRun(force) {
    const A = aup(); if (!Object.values(A.on).some(Boolean)) return;
    const aupDue = force ? (k) => { if (!A.on[k]) return false; A.nx[k] = S.year + (AUTO_GAP[k] || 1); return true; } : aupDueYear;
    if (A.on.mil_army) aupArmy();
    if (aupDue("mil_siege")) aupSiege();
    if (aupDue("mil_peace")) aupPeace();
    if (aupDue("mil_blk")) aupBlockade();
    if (aupDue("mil_navy")) aupNavy();
    if (aupDue("mil_air")) aupAir();
    if (A.on.dip_offers) aupOffers();
    if (aupDue("dip_gifts")) aupGifts();
    if (aupDue("dip_pacts")) aupPacts();
    if (aupDue("dip_routes")) aupRoutes();
    if (aupDue("dip_miss")) aupForeignAct("mission", "ส่งธรรมทูต", 6);
    if (aupDue("dip_teach")) aupForeignAct("fth_teach", "ส่งครูภาษา", 6);
}

/* what each switch is doing right now (shown beside it) */
function aupStatus(k) {
  const P = S.player, wars = cw().length;
  switch (k) {
    case "mil_navy": { if (typeof shipInfo !== "function") return ""; if (!playerRegions().some((r) => MAP.coastal[r.id])) return "ไม่มีเมืองติดทะเล"; const s = shipInfo(); return `กองเรือ ${fleet().n}/${s.cap} ลำ`; }
    case "mil_air": { if (typeof planeInfo !== "function") return ""; if (bestAirTier() < 0) return "ยังไม่มีวิทยาการบอลลูน"; return `ฝูงบิน ${airforce().n}/${planeInfo().cap}`; }
    case "mil_army": return `งบทัพ ${P.alloc.army}%${aup().armyPeace != null ? ` (ปกติ ${aup().armyPeace}%)` : ""}`;
    case "mil_siege": return wars ? `ล้อมอยู่ ${cw().reduce((a, w) => a + w.sieges.length, 0)} เมือง` : "ไม่มีศึก รอใช้งาน";
    case "mil_blk": return wars ? `ปิดล้อม ${cw().filter((w) => w.trd_blk).length}/${wars} ศึก` : "ไม่มีศึก รอใช้งาน";
    case "mil_peace": return wars ? cw().map((w) => `${polName(w.enemy)} ${Math.round(warScore(w))}`).join(" · ") : "ไม่มีศึก รอใช้งาน";
    case "dip_offers": return "รอทูตต่างแดน";
    case "dip_pacts": { const t = Object.keys(dip().t); return `สัญญาการค้า ${t.filter((id) => hasTradePact(id) && S.polities[id] && S.polities[id].alive).length} · ไม่รุกราน ${t.filter((id) => hasNap(id) && S.polities[id] && S.polities[id].alive).length}`; }
    case "dip_gifts": { const low = new Set(); playerRegions().forEach((r) => MAP.adj[r.id].forEach((o) => { const ow = S.regions[o].owner, pol = S.polities[ow]; if (ow !== "P" && pol && pol.alive && pol.rel < 20) low.add(ow); })); if (low.size) return `เพื่อนบ้านไมตรีต่ำ ${low.size} รัฐ`; return playerRegions().some((r) => [...MAP.adj[r.id]].some((o) => S.regions[o].owner !== "P" && S.polities[S.regions[o].owner] && S.polities[S.regions[o].owner].alive)) ? "เพื่อนบ้านไมตรีดีทุกรัฐ" : "ไม่มีรัฐเพื่อนบ้านแล้ว"; }
    case "dip_routes": { const T = P.trd; const n = T && T.routes ? (Array.isArray(T.routes) ? T.routes.length : Object.keys(T.routes).length) : 0; return `เส้นทาง ${n}`; }
    case "dip_miss": return typeof ourFaith === "function" && ourFaith() ? (typeof faithAbroad === "function" ? `นอกแดน ${faithAbroad().towns} เมือง` : "") : "ต้องมีศาสนาของเราก่อน (ไม่ใช่ผี)";
    case "dip_teach": return "";
  }
  return "";
}
/* ---- UI (Automation tab) ---- */
function aupCard(grp, title) {
  const A = aup(), keys = Object.keys(AUTO_POL).filter((k) => AUTO_POL[k].grp === grp), on = keys.filter((k) => A.on[k]).length;
  const last = A.last[grp];
  return el("div", { class: "card", style: on ? "border-color:var(--jade)" : "" },
    el("div", { class: "row between" }, el("b", { text: title }), tag(on ? `⚙ เปิด ${on}/${keys.length}` : "ปิด", on ? "good" : "")),
    last ? el("div", { class: "small", style: "color:var(--jade);margin-top:4px", text: `ล่าสุด ${fmtYear(last.y)}: ${last.t}` }) : null,
    el("div", { style: "display:grid;gap:6px;margin-top:8px" }, keys.map((k) => el("label", { class: "row", style: "gap:8px;align-items:flex-start;cursor:pointer" },
      el("input", { type: "checkbox", checked: A.on[k] || null, style: "margin-top:3px", onchange: (e) => { aupSet(k, e.target.checked); renderAll(); } }),
      el("div", {}, el("div", { class: "row", style: "gap:6px;flex-wrap:wrap" }, el("span", { class: "small", style: "font-weight:600", text: AUTO_POL[k].name }), aupStatus(k) ? tag(aupStatus(k), A.on[k] ? "good" : "") : null), el("div", { class: "small muted", text: AUTO_POL[k].desc }))))),
    el("div", { class: "row", style: "gap:8px;margin-top:8px;flex-wrap:wrap" },
      el("button", { class: "btn sm ghost", onclick: () => { keys.forEach((k) => aupSet(k, true)); renderAll(); } }, "เปิดทั้งหมด"),
      el("button", { class: "btn sm ghost", onclick: () => { keys.forEach((k) => aupSet(k, false)); renderAll(); } }, "ปิดทั้งหมด")));
}
function aupInflCard() {
  const A = aup();
  return el("div", { class: "row small", style: "gap:8px;margin:4px 0 8px" }, el("span", { class: "muted", text: "อิทธิพลที่ระบบอัตโนมัติไม่แตะ" }),
    pickChips({ label: "อิทธิพลสำรอง", cls: "sm", value: A.inflKeep || 30, onChange: (v) => { A.inflKeep = v; renderAll(); }, items: [10, 30, 50, 70].map((v) => { const free = Math.max(0, Math.floor(S.player.influence - v)); return { v, icon: "✨", t: String(v), stats: [pkStat("ใช้ได้ตอนนี้", free, String(free))] }; }) }));
}
MODS.push({ id: "auto_ui", autoTop() { return [el("h3", { text: "ทหารและการทูต" }), aupInflCard(), aupCard("mil", "ทหารอัตโนมัติ"), aupCard("dip", "การทูตอัตโนมัติ")]; } });

GUIDE_MOD.push({ id: "auto_mil_dip", title: "ทหารและการทูตอัตโนมัติ", body: [
  "เปิดได้ทีละเรื่องในแท็บอัตโนมัติ ทุกอย่างใช้เงินไม่ต่ำกว่าเงินสำรองของข้าหลวง และใช้อิทธิพลไม่ต่ำกว่าค่าที่ตั้งไว้ (ค่าเริ่ม 30)",
  "กองเรือ/กองบิน: ทุก 2 ปีสร้างครั้งละไม่เกิน 3 จนถึงครึ่งหนึ่งของอู่หรือสนามบิน ปรับรุ่นก่อนถ้ามีรุ่นใหม่",
  "ล้อมเมือง: ทุกปีเติมแนวรบจนเต็ม เลือกเมืองที่ล้อมได้เร็วที่สุด · ปิดล้อมทางทะเลเมื่อกองเรือเหนือกว่า 1.3 เท่า",
  "สันติภาพ: คะแนนศึก ≥ 25 เลือกผนวก > ยกเมือง > ค่าปฏิกรรม > สงบศึก ที่โอกาส ≥ 60% · คะแนน ≤ −40 ขอสงบศึก (โอกาส ≥ 35%) หรือจ่ายค่าปฏิกรรม ไม่ยอมเป็นเมืองขึ้นเอง",
  "การทูต: รับทูตที่เสนอสัญญาการค้า/ไม่รุกรานทันที · ขอทำสัญญาเองทุก 3 ปีเมื่อโอกาส ≥ 55% · ของกำนัลแก่เพื่อนบ้านที่ไมตรี < 20 (สูงสุด 2 รัฐต่อรอบ) · เส้นทางการค้าทุก 5 ปี · ธรรมทูตทุก 3 ปี · ครูภาษาทุก 4 ปี",
] });

Object.assign(I18N_MOD, {
  "ไม่มีรัฐเพื่อนบ้านแล้ว": "No neighbouring states left",
  "ไม่มีเมืองติดทะเล": "No coastal town", "กองเรือ ${…}/${…} ลำ": "Fleet {1}/{2}", "ยังไม่มีวิทยาการบอลลูน": "No balloons yet", "ฝูงบิน ${…}/${…}": "Air wings {1}/{2}", "งบทัพ ${…}%${…}": "Army budget {1}%{2}", " (ปกติ ${…}%)": " (normally {1}%)", "ล้อมอยู่ ${…} เมือง": "Besieging {1} towns", "ไม่มีศึก รอใช้งาน": "No war, standing by", "ปิดล้อม ${…}/${…} ศึก": "Blockading {1}/{2} wars", "รอทูตต่างแดน": "Waiting for envoys", "สัญญาการค้า ${…} · ไม่รุกราน ${…}": "Trade pacts {1} · non-aggression {2}", "เพื่อนบ้านไมตรีต่ำ ${…} รัฐ": "{1} neighbours with low relations", "เพื่อนบ้านไมตรีดีทุกรัฐ": "All neighbours friendly", "เส้นทาง ${…}": "Routes {1}", "นอกแดน ${…} เมือง": "{1} towns abroad", "ต้องมีศาสนาของเราก่อน (ไม่ใช่ผี)": "Needs our own faith first (not spirit worship)",
  "รักษากองเรือ": "Maintain the navy", "ต่อเรือให้เต็มครึ่งหนึ่งของอู่ และปรับเป็นเรือรุ่นใหม่เมื่อมีวิทยาการ": "Build ships up to half the dock capacity and refit to newer ships when technology allows",
  "รักษากองทัพอากาศ": "Maintain the air force", "สร้างฝูงบินให้เต็มครึ่งหนึ่งของสนามบิน และปรับเป็นรุ่นใหม่": "Build wings up to half the airfield capacity and refit to newer aircraft",
  "ปรับงบทัพตามศึก": "Army budget follows war", "มีศึก: งบทัพขึ้นเป็นอย่างน้อย 35% · ศึกสงบ: คืนค่าเดิม": "At war: army budget at least 35% · at peace: back to what it was",
  "ล้อมเมืองเอง": "Besiege automatically", "ในสงคราม ส่งทัพล้อมเมืองศัตรูที่ตีง่ายที่สุดจนเต็มแนวรบ": "In war, besiege the easiest enemy towns until every front is used",
  "ปิดล้อมทางทะเลเอง": "Blockade automatically", "ถ้ากองเรือเหนือกว่า ปิดล้อมเมืองท่าของศัตรู": "If our fleet is stronger, blockade the enemy's ports",
  "เจรจาสันติภาพเอง": "Negotiate peace automatically", "ชนะชัด: เรียกเมืองหรือค่าปฏิกรรม · แพ้หนัก: ขอสงบศึก (ไม่ยอมเป็นเมืองขึ้นเอง)": "Clearly winning: demand towns or reparations · badly losing: ask for a truce (never submits as a vassal)",
  "ตอบรับทูตที่ขอทำสัญญา": "Accept envoys offering treaties", "ทูตต่างแดนเสนอสัญญาการค้าหรือไม่รุกรานกัน รับให้ทันที (คำขาดและการชวนรบยังถามคุณ)": "Foreign envoys offering trade or non-aggression pacts are accepted at once (ultimatums and war invitations still ask you)",
  "ทำสัญญากับรัฐที่เป็นมิตร": "Make treaties with friendly states", "ส่งทูตขอทำสัญญาการค้าและไม่รุกรานกันเมื่อโอกาสสำเร็จ 55% ขึ้นไป": "Propose trade and non-aggression pacts when the odds are 55% or better",
  "รักษาไมตรีเพื่อนบ้าน": "Keep neighbours friendly", "ส่งของกำนัลให้รัฐที่มีพรมแดนติดกันเมื่อไมตรีต่ำกว่า 20": "Send gifts to bordering states whose relations fall below 20",
  "เปิดเส้นทางการค้า": "Open trade routes", "เปิดเส้นทางการค้ากับรัฐที่ติดต่อได้เมื่อมีช่องว่าง": "Open trade routes with reachable states when a slot is free",
  "ส่งธรรมทูต": "Send missionaries", "เผยแผ่ศาสนาของเราไปเมืองต่างแดนที่โอกาสสำเร็จสูงสุด": "Spread our faith to the foreign town with the best odds",
  "ส่งครูภาษาและอักษร": "Send language and script teachers", "ส่งครูไปเมืองต่างแดนที่โอกาสสำเร็จสูงสุด": "Send teachers to the foreign town with the best odds",
  "ทหาร: ${…}": "Military: {1}", "การทูต: ${…}": "Diplomacy: {1}",
  "ปรับกองเรือเป็น${…}": "Refitted the fleet to {1}", "ต่อเรือ ${…} ลำ (กองเรือ ${…}/${…})": "Built {1} ships (fleet {2}/{3})",
  "ปรับฝูงบินเป็น${…}": "Refitted the air force to {1}", "สร้างฝูงบิน ${…} ฝูง (${…}/${…})": "Built {1} wings ({2}/{3})",
  "มีศึก เพิ่มงบทัพเป็น 35%": "At war: army budget raised to 35%", "ศึกสงบ คืนงบทัพเป็น ${…}%": "Peace: army budget back to {1}%",
  "ล้อม${…}": "Besieging {1}", "ทำสันติภาพกับ${…}: ${…}": "Peace with {1}: {2}", "เสนอสันติภาพแก่${…} แต่ถูกปฏิเสธ": "Offered peace to {1} but was refused",
  "ตอบรับ${…}กับ${…}": "Accepted {1} with {2}", "ขอทำ${…}กับ${…}: ${…}": "Proposed {1} to {2}: {3}", "ส่งของกำนัลให้${…}": "Sent gifts to {1}",
  "${…}ที่${…}${…}": "{1} at {2}{3}", " (ไม่สำเร็จ)": " (failed)", "ส่งครูภาษา": "Sent language teachers", "เปิด${…}กับ${…}": "Opened {1} with {2}",
  "⚙ เปิด ${…}/${…}": "⚙ On {1}/{2}", "ล่าสุด ${…}: ${…}": "Last {1}: {2}", "เปิดทั้งหมด": "Turn all on", "ปิดทั้งหมด": "Turn all off",
  "อิทธิพลที่ระบบอัตโนมัติไม่แตะ": "Influence automation leaves alone", "อิทธิพลสำรอง": "Influence reserve",
  "ทหารและการทูต": "Military and diplomacy", "ทหารอัตโนมัติ": "Automatic military", "การทูตอัตโนมัติ": "Automatic diplomacy",
  "ทหารและการทูตอัตโนมัติ": "Automatic military and diplomacy",
  "เปิดได้ทีละเรื่องในแท็บอัตโนมัติ ทุกอย่างใช้เงินไม่ต่ำกว่าเงินสำรองของข้าหลวง และใช้อิทธิพลไม่ต่ำกว่าค่าที่ตั้งไว้ (ค่าเริ่ม 30)": "Switch each one on in the Automation tab. Nothing spends below the governors' money reserve or below the influence floor you set (default 30)",
  "กองเรือ/กองบิน: ทุก 2 ปีสร้างครั้งละไม่เกิน 3 จนถึงครึ่งหนึ่งของอู่หรือสนามบิน ปรับรุ่นก่อนถ้ามีรุ่นใหม่": "Navy/air: every 2 years build up to 3 at a time until half the docks or airfields are used; refit first when a newer model exists",
  "ล้อมเมือง: ทุกปีเติมแนวรบจนเต็ม เลือกเมืองที่ล้อมได้เร็วที่สุด · ปิดล้อมทางทะเลเมื่อกองเรือเหนือกว่า 1.3 เท่า": "Sieges: every year fill all fronts with the towns that fall fastest · blockade when our fleet is 1.3× stronger",
  "สันติภาพ: คะแนนศึก ≥ 25 เลือกผนวก > ยกเมือง > ค่าปฏิกรรม > สงบศึก ที่โอกาส ≥ 60% · คะแนน ≤ −40 ขอสงบศึก (โอกาส ≥ 35%) หรือจ่ายค่าปฏิกรรม ไม่ยอมเป็นเมืองขึ้นเอง": "Peace: war score ≥ 25 picks annex > cede a town > reparations > truce with odds ≥ 60% · score ≤ −40 asks for a truce (odds ≥ 35%) or pays reparations; never submits as a vassal on its own",
  "การทูต: รับทูตที่เสนอสัญญาการค้า/ไม่รุกรานทันที · ขอทำสัญญาเองทุก 3 ปีเมื่อโอกาส ≥ 55% · ของกำนัลแก่เพื่อนบ้านที่ไมตรี < 20 (สูงสุด 2 รัฐต่อรอบ) · เส้นทางการค้าทุก 5 ปี · ธรรมทูตทุก 3 ปี · ครูภาษาทุก 4 ปี": "Diplomacy: accept envoys offering trade/non-aggression at once · propose pacts every 3 years when odds ≥ 55% · gifts to neighbours below 20 relations (at most 2 per round) · trade routes every 5 years · missionaries every 3 years · teachers every 4 years",
});
