"use strict";
/* ============================================================
 * การทูต UI (v1.3): การ์ดในหน้าพื้นที่ + แท็บการทูต
 * ============================================================ */
function treatyTags(id) {
  const t = [];
  if (isAlly(id)) t.push(tag("พันธมิตร", "good"));
  if (hasNap(id)) t.push(tag(`ไม่รุกรานถึง ${fmtYear(treaty(id).nap)}`));
  if (hasTradePact(id)) t.push(tag("สัญญาการค้า", "gold"));
  return t;
}
function relWord(r) { return r >= 60 ? "สนิท" : r >= 30 ? "ดี" : r >= 0 ? "เฉยๆ" : r >= -40 ? "ระแวง" : "เป็นศัตรู"; }

function dipCard(regionId) {
  const D = dipInfo(regionId); if (!D) return null;
  const { pol, offers } = D;
  const aiA = aiAlliesOf(pol.id).filter((x) => S.polities[x] && S.polities[x].alive).map((x) => S.polities[x].name);
  return el("div", { class: "card", style: "margin-top:10px" },
    el("div", { class: "row between" }, el("b", { text: `การทูตกับ${pol.name}` }), el("div", { class: "tags" }, treatyTags(pol.id))),
    el("div", { class: "small muted", text: `ไมตรี ${Math.round(pol.rel)} (${relWord(pol.rel)}) · กำลัง ${Math.round(polityPower(pol.id))} เทียบเรา ${Math.round(armyPower())} · วิทยาการ ${techLabel(pol)}${aiA.length ? ` · พันธมิตรของเขา: ${aiA.join(", ")}` : ""}` }),
    el("div", { class: "list", style: "margin-top:6px" }, offers.map((o) => el("div", { class: "row between", style: "padding:5px 0;border-bottom:1px dashed #2c251e;align-items:flex-start" },
      el("div", { style: "min-width:0" }, el("div", { text: o.T.name }), el("div", { class: "small muted", text: o.have ? "มีอยู่แล้ว" : `อิทธิพล ${o.T.inf} · โอกาส ${pct(o.p)}%${o.why ? " · " + o.why : ""}` })),
      o.have ? el("button", { class: "btn ghost sm", onclick: () => { cancelTreaty(pol.id, o.k); renderAll(); } }, "ยกเลิก")
        : el("button", { class: "btn sm", disabled: !o.ok, onclick: () => rollModal({ eyebrow: "การทูต", title: `เสนอ${o.T.name}แก่${pol.name}`, body: o.T.desc, p: o.p, costLine: `อิทธิพล ${o.T.inf} · ปฏิเสธ: ไมตรี −5`, onRoll: (roll) => proposeTreaty(pol.id, o.k, roll) }) }, "เสนอ")))));
}

function paneDip() {
  const P = S.player, out = [el("h2", { text: "การทูตและสงคราม" }), ...warPanel(), navyCard(), airCard()];
  out.push(el("p", { class: "small muted", text: "รัฐที่ติดต่อได้ ความสัมพันธ์ สัญญา และพันธมิตรระหว่างรัฐอื่น แตะชื่อเพื่อไปที่พื้นที่ของรัฐนั้น" }));
  const A = allies();
  if (A.length) out.push(el("div", { class: "card small", style: "border-color:var(--jade)" }, el("b", { text: "พันธมิตรของเรา: " }), A.map((id) => S.polities[id].name).join(", "), el("div", { class: "muted", text: `ถ้าถูกรุกราน กำลังป้องกัน ×${(Math.round(dipAllyDefense("-") * 100) / 100)}` })));
  // known polities: ones we border, or reach, or have treaties with
  const border = new Set();
  playerRegions().forEach((r) => MAP.adj[r.id].forEach((o) => border.add(S.regions[o].owner)));
  const list = Object.values(S.polities).filter((p) => p.alive && p.id !== "P" && polityRegions(p.id).length && (border.has(p.id) || treaty(p.id) || p.tributeTo === "P" || P.tributeTo === p.id || (p.type !== "tribe" && p.rel !== undefined && Math.abs(p.rel) >= 20)));
  list.sort((a, b) => (treaty(b.id) ? 1 : 0) - (treaty(a.id) ? 1 : 0) || polityPower(b.id) - polityPower(a.id));
  out.push(el("h3", { text: `รัฐที่เกี่ยวข้อง (${list.length})` }));
  out.push(el("div", { class: "list" }, list.slice(0, 40).map((p) => {
    const reg = (S.regions[p.home] && S.regions[p.home].owner === p.id ? p.home : polityRegions(p.id)[0].id);
    const st = p.tributeTo === "P" ? "เมืองบริวารของเรา" : P.tributeTo === p.id ? "เจ้าเหนือหัวของเรา" : p.tributeTo && S.polities[p.tributeTo] ? `ขึ้นกับ${S.polities[p.tributeTo].name}` : "";
    return el("div", { style: "padding:6px 0;border-bottom:1px dashed #2c251e" },
      el("div", { class: "row between" }, el("button", { class: "linkbtn", style: "background:none;border:0;color:var(--paper);padding:0;cursor:pointer;text-align:left", onclick: () => selectRegion(reg) }, el("b", { text: p.name })), el("div", { class: "tags" }, treatyTags(p.id))),
      el("div", { class: "small muted", text: [`ไมตรี ${Math.round(p.rel)} (${relWord(p.rel)})`, `กำลัง ${Math.round(polityPower(p.id))}`, `วิทยาการ ${techLabel(p)}`, border.has(p.id) ? "ติดพรมแดน" : "", st].filter(Boolean).join(" · ") }));
  })));
  // AI alliances
  const ai = dip().ai.filter((x) => S.polities[x[0]] && S.polities[x[1]]);
  out.push(el("h3", { text: "พันธมิตรระหว่างรัฐอื่น" }));
  out.push(ai.length ? el("div", { class: "list" }, ai.map((x) => el("div", { class: "small", style: "padding:3px 0", text: `${S.polities[x[0]].name} — ${S.polities[x[1]].name} (ตั้งแต่ ${fmtYear(x[2])})` })))
    : el("p", { class: "small muted", text: "ยังไม่มี รัฐเล็กจะจับมือกันเมื่อมีรัฐใหญ่คุกคามร่วมกัน" }));
  out.push(el("p", { class: "small muted", text: "ทำสัญญาได้จากหน้าพื้นที่ของรัฐนั้น · ฉีกสัญญาด้วยการยกทัพตี: ชอบธรรม −15 และทุกชาติไมตรี −10" }));
  return out;
}

/* ---------- war panel (v1.4) ---------- */
function warPanel() {
  const wars = (S.player.cwars || []);
  if (!wars.length) return [];
  const out = [el("h3", { text: `สงคราม (${wars.length})` })];
  wars.forEach((w) => {
    const sc = warScore(w), nb = navalBalance(w), A = ourField(w), E = theirField(w);
    const side = warSide(w).map((id) => S.polities[id].name);
    const tg = siegeTargets(w); if (!UI.siegePick) UI.siegePick = {};
    if (!tg.includes(UI.siegePick[w.id])) UI.siegePick[w.id] = tg[0];
    const sel = pickChips({ label: "เลือกเมืองที่จะล้อม", value: UI.siegePick[w.id], onChange: (v) => { UI.siegePick[w.id] = v; renderPane(); },
      items: tg.map((rid) => { const rate = Math.round(siegeRate(w, rid, true)), f = typeof fortOf === "function" ? fortOf(rid) : 0, ter = DATA.TERRAIN[REG[rid].terrain];
        return { v: rid, icon: "🏰", t: REG[rid].name, sub: `${S.polities[S.regions[rid].owner].name} · ${ter.name}`,
          stats: [pkStat("ตีได้", rate, `~${rate}%/ปี`, true), pkStat("ป้อม", Math.round(f * 100) / 100, f ? `+${Math.round(f * 100)}%` : "ไม่มี", false), pkStat("คน", S.regions[rid].pop, fmtPop(S.regions[rid].pop), true), MAP.coastal[rid] ? pkStat("", 0, "⚓ ริมทะเล") : null] }; }) });
    out.push(el("div", { class: "card", style: "border-color:var(--vermilion)" },
      el("div", { class: "row between" }, el("b", { text: `สงครามกับ${side.join(" + ")}` }), el("span", { class: "small muted", text: `${w.by === "P" ? "เราประกาศ" : "เขาประกาศ"} ${fmtYear(w.start)} · ${S.year - w.start} ปี` })),
      el("div", { class: "row between small", style: "margin-top:6px" }, el("span", { text: "คะแนนสงคราม" }), el("b", { class: "num", style: `color:var(${sc >= 0 ? "--jade" : "--vermilion"})`, text: (sc > 0 ? "+" : "") + sc })),
      bar((sc + 100) / 2, sc >= 0 ? "jade" : ""),
      (() => { const ab = airBalance(w); return el("div", { class: "small", style: "margin-top:4px", text: `ทัพบก ${Math.round(armyPower())} ต่อ ${Math.round(warSide(w).reduce((a, id) => a + polityPower(id), 0))} · ทัพเรือ ${Math.round(nb.ours)} ต่อ ${Math.round(nb.theirs)} · ทัพอากาศ ${Math.round(ab.ours)} ต่อ ${Math.round(ab.theirs)}${ab.state === "ours" ? " (เราครองน่านฟ้า)" : ab.state === "theirs" ? " (ข้าศึกครองน่านฟ้า)" : ""}` }); })(),
      el("div", { class: "small muted", style: "margin-top:4px", text: `ทัพเรา ${Math.round(A)} · ทัพข้าศึก ${Math.round(E)} · ทัพเรือ ${Math.round(nb.ours)} ต่อ ${Math.round(nb.theirs)} (${nb.state === "ours" ? "เราคุมทะเล ปิดอ่าวข้าศึกได้" : nb.state === "theirs" ? "ข้าศึกคุมทะเล การค้าของเราลด" : "ทะเลยังไม่มีใครคุม"}) · ความล้าข้าศึก ${Math.round(w.ewear)}` }),
      el("div", { class: "row", style: "gap:6px;margin-top:8px;flex-wrap:wrap" }, Object.entries(STANCES).map(([k, T]) => el("button", { class: "btn sm" + (w.stance === k ? "" : " ghost"), title: T.desc, onclick: () => { w.stance = k; renderAll(); } }, T.name))),
      el("div", { class: "small", style: "margin-top:8px", text: `แนวรบของเรา ${w.sieges.length}/${maxFronts(w)}` }),
      w.sieges.map((s) => el("div", { class: "row between small", style: "gap:8px" }, el("span", { text: `ล้อม${REG[s.r].name}` }), el("div", { style: "flex:1" }, bar(s.prog, "gold")), el("button", { class: "btn ghost sm", onclick: () => { liftSiege(w, s.r); renderAll(); } }, "ถอน"))),
      w.sieges.length < maxFronts(w) && tg.length ? el("div", { style: "margin-top:4px" }, sel, el("button", { class: "btn sm", onclick: () => { const r = startSiege(w, UI.siegePick[w.id]); queueToast(r.msg || r.why); flushToasts(); renderAll(); } }, `ล้อม${REG[UI.siegePick[w.id]].name}`)) : null,
      w.esieges.length ? el("div", { class: "small", style: "margin-top:8px;color:var(--vermilion)", text: "ข้าศึกล้อมเมืองของเรา" }) : null,
      w.esieges.map((s) => el("div", { class: "row between small", style: "gap:8px" }, el("span", { text: REG[s.r].name }), el("div", { style: "flex:1" }, bar(s.prog)))),
      (w.taken.length || w.lost.length) ? el("div", { class: "small muted", style: "margin-top:6px", text: [w.taken.length ? `ยึดได้: ${w.taken.map((r) => REG[r].name).join(", ")}` : "", w.lost.length ? `เสียไป: ${w.lost.map((r) => REG[r].name).join(", ")}` : ""].filter(Boolean).join(" · ") }) : null,
      el("div", { class: "small", style: "margin-top:8px", text: "เจรจาสันติภาพ" }),
      el("div", { class: "list" }, peaceOptions(w).map((o) => el("div", { class: "row between", style: "padding:4px 0;border-bottom:1px dashed #2c251e" },
        el("div", { style: "min-width:0" }, el("div", { class: "small", text: o.label }), el("div", { class: "small muted", text: `${o.hint} · โอกาสรับ ${pct(o.p)}%` })),
        el("button", { class: "btn ghost sm", onclick: () => rollModal({ eyebrow: "เจรจาสันติภาพ", title: o.label, body: `คะแนนสงครามตอนนี้ ${sc > 0 ? "+" : ""}${sc} ยิ่งสูงยิ่งเรียกได้มาก ข้าศึกยิ่งล้ายิ่งยอมง่าย`, p: o.p, costLine: "ถ้าไม่รับ สงครามดำเนินต่อ", onRoll: (roll) => makePeace(w, o.id, roll) }) }, "เสนอ"))))));
  });
  return out;
}


/* ---------- v1.15: navy ---------- */
function navyCard() {
  const P = S.player, F = fleet(), si = shipInfo();
  const coast = playerRegions().some((r) => MAP.coastal[r.id]);
  if (!coast && !F.n) return el("div", { class: "card small muted", style: "margin-top:8px", text: "กองทัพเรือ: ต้องมีเมืองติดทะเลก่อน" });
  const act = (fn) => () => { const r = fn(); queueToast(r.msg || r.why); flushToasts(); renderAll(); };
  return el("div", { class: "card", style: "margin-top:8px" },
    el("div", { class: "row between" }, el("b", { text: "กองทัพเรือ" }), tag(`กำลัง ${Math.round(fleetStrength())}`, F.n ? "good" : "")),
    el("div", { class: "small muted", text: `${F.n} ลำ · ${SHIP_TIERS[F.n ? F.tier : si.tier].name} · อู่รองรับ ${si.cap} ลำ (ท่าเรือระดับละ 4) · ค่าบำรุง ${Math.round(fleetUpkeep() * 10) / 10}/ปี` }),
    el("div", { class: "small muted", text: "เรือรบเพิ่มกำลังทางทะเลในสงคราม ใช้ปิดอ่าว ไปตั้งอาณานิคมที่เมืองชายฝั่งของชนเผ่า และตั้งสถานีการค้าโพ้นทะเล (แท็บเศรษฐกิจ)" }),
    el("div", { class: "row", style: "gap:6px;margin-top:6px;flex-wrap:wrap" },
      el("button", { class: "btn sm", disabled: !si.ok, title: si.why, onclick: act(() => buildShips(1)) }, si.ok ? `ต่อเรือ 1 ลำ · ทรัพย์ ${si.cost}` : si.why),
      el("button", { class: "btn sm ghost", disabled: !si.ok, onclick: act(() => buildShips(5)) }, "ต่อ 5 ลำ"),
      si.refit ? el("button", { class: "btn sm ghost", disabled: P.treasury < si.refit, onclick: act(refitFleet) }, `ปรับเป็น${SHIP_TIERS[si.best].name} · ${si.refit}`) : null,
      F.n ? el("button", { class: "btn sm ghost", onclick: act(() => scrapShips(1)) }, "ปลดระวาง 1 ลำ") : null));
}


/* ---------- v1.16: air force ---------- */
function airCard() {
  const P = S.player, A = airforce(), si = planeInfo();
  if (si.best < 0 && !A.n) return el("div", { class: "card small muted", style: "margin-top:8px", text: `กองทัพอากาศ: ต้องมีวิทยาการ${DATA.TECHS.balloon.name}ก่อน` });
  const act = (fn) => () => { const r = fn(); queueToast(r.msg || r.why); flushToasts(); renderAll(); };
  return el("div", { class: "card", style: "margin-top:8px" },
    el("div", { class: "row between" }, el("b", { text: "กองทัพอากาศ" }), tag(`กำลัง ${Math.round(airStrength())}`, A.n ? "good" : "")),
    el("div", { class: "small muted", text: `${A.n} ฝูง · ${AIR_TIERS[A.n ? A.tier : Math.max(0, si.best)].name} · สนามบินรองรับ ${si.cap} ฝูง (ลานบินระดับละ 5) · ค่าบำรุง ${Math.round(airUpkeep() * 10) / 10}/ปี` }),
    el("div", { class: "small muted", text: "ครองน่านฟ้า (อากาศเรา 1.5 เท่าของข้าศึก) ล้อมเมืองเร็วขึ้น 25% และข้าศึกล้อมเมืองเราช้าลง กำลังอากาศครึ่งหนึ่งเสริมทัพภาคสนาม" }),
    el("div", { class: "row", style: "gap:6px;margin-top:6px;flex-wrap:wrap" },
      el("button", { class: "btn sm", disabled: !si.ok, title: si.why, onclick: act(() => buildPlanes(1)) }, si.ok ? `สร้าง 1 ฝูง · ทรัพย์ ${si.cost}` : si.why),
      el("button", { class: "btn sm ghost", disabled: !si.ok, onclick: act(() => buildPlanes(5)) }, "สร้าง 5 ฝูง"),
      si.refit ? el("button", { class: "btn sm ghost", disabled: P.treasury < si.refit, onclick: act(refitAir) }, `ปรับเป็น${AIR_TIERS[si.best].name} · ${si.refit}`) : null,
      A.n ? el("button", { class: "btn sm ghost", onclick: act(() => scrapPlanes(1)) }, "ปลดประจำการ 1 ฝูง") : null));
}
