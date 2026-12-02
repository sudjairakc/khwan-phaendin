/* ขวัญแผ่นดิน — UI for development (v0.2): 15-domain tech, provinces, buildings, Claude free-build.
 * Loaded before ui.js; uses its helpers (el, tag, bar, UI…) only at run time. All text goes through textContent. */
"use strict";

const UIDEV = { techDom: "now", provDraft: { regs: [], type: "changwat", name: "" }, provSel: {}, build: { rid: null, text: "", result: null, busy: false, stream: "" }, showLocked: false, townDetail: {} };

/* ---------- Tech: 15 domains ---------- */
function domTag(st) {
  if (st.ahead) return tag(`นำโลก ${st.ahead.toLocaleString("th-TH")} ปี`, "good");
  if (st.behind) return tag(`ตามโลก ${st.behind.toLocaleString("th-TH")} ปี`, "warn");
  return tag("ทันโลก", "gold");
}
function techStatusTags(t) {
  const P = S.player, out = [];
  if (hasTech(t.id)) {
    out.push(tag(`ได้เมื่อ ${fmtYear(P.techYear[t.id])}`, "gold"));
    const lead = t.real - P.techYear[t.id];
    if (lead > 0) out.push(tag(`เร็วกว่าโลก ${lead.toLocaleString("th-TH")} ปี`, "good"));
    else if (lead < 0) out.push(tag(`ช้ากว่าโลก ${(-lead).toLocaleString("th-TH")} ปี`));
    return out;
  }
  out.push(tag(`โลกจริง ${fmtYear(t.real)}`));
  const ahead = t.real - S.year;
  if (ahead > 0) out.push(tag(`ล้ำยุค ${ahead.toLocaleString("th-TH")} ปี`, "warn"));
  else out.push(tag("โลกมีแล้ว ลอกแบบได้ถูกลง", "good"));
  return out;
}
function techCard(k) {
  const P = S.player, t = DATA.TECHS[k], own = hasTech(k), can = canResearch(k), queued = (P.rqueue || []).includes(k);
  const missing = t.req.filter((x) => !hasTech(x));
  const right = own ? el("span")
    : el("div", { style: "text-align:right" },
      el("div", { class: "num small", text: `${techCost(k).toLocaleString("th-TH")} ความรู้` }),
      el("div", { class: "row", style: "gap:4px;justify-content:flex-end;margin-top:4px" },
        can ? el("button", { class: "btn sm", disabled: P.research === k, onclick: () => { P.research = k; dequeueTech(k); renderAll(); } }, P.research === k ? "กำลังวิจัย" : "วิจัย") : null,
        P.research === k ? null : el("button", { class: "btn ghost sm", disabled: queued, onclick: () => { const n = enqueueTech(k); queueToast(n > 1 ? `เข้าคิว ${n} ขั้น (รวมขั้นที่ต้องมีก่อน)` : "เข้าคิวแล้ว"); flushToasts(); renderAll(); } }, queued ? "อยู่ในคิว" : "เข้าคิว")));
  return el("div", { class: "tech" + (own ? " own" : "") + (P.research === k ? " res" : "") },
    el("div", { style: "min-width:0" }, el("b", { text: t.name }), el("div", { class: "tags", style: "margin-top:4px" }, techStatusTags(t))),
    right,
    el("div", { class: "d", text: [t.desc, modsText(t.mods), !own && missing.length ? "ต้องมี " + missing.map((x) => DATA.TECHS[x].name).join(", ") : ""].filter(Boolean).join(" · ") }));
}
function paneTech() {
  const P = S.player, out = [el("h2", { text: "วิทยาการ 15 ด้าน" })];
  out.push(el("div", { class: "card" }, el("div", { class: "row between" }, el("b", { text: `ความก้าวหน้าอารยธรรม ${civProgress()}%` }), el("span", { class: "small muted", text: `${P.techs.length}/${Object.keys(DATA.TECHS).length} วิทยาการ` })), bar(civProgress(), "gold"),
    el("div", { class: "small muted", text: "ยิ่งรู้มาก ค้นพบต่อยิ่งเร็ว (ความรู้ ×(1 + วิทยาการ/100)) ผู้เล่นที่ทุ่มการเรียนรู้เต็มที่ไปถึง 100% ได้ก่อนสงครามโลกครั้งที่ 1" })));
  if (P.histPace !== undefined) out.push(el("div", { class: "card" }, el("label", { class: "row", style: "gap:8px;cursor:pointer" }, el("input", { type: "checkbox", checked: !!P.histPace || null, onchange: (e) => { P.histPace = e.target.checked; renderAll(); } }), el("b", { text: "วิจัยตามจังหวะประวัติศาสตร์" })),
    el("div", { class: "small muted", text: "เปิด: วิทยาการที่ล้ำปีจริงเกิน 3 ปีจะแพงขึ้นเรื่อย ๆ (ล้ำ 12 ปี ×2 · 24 ปี ×5) ปิด: วิจัยได้เร็วเต็มที่" })));
  { const si = solarInfo();
    out.push(el("div", { class: "card", style: "border-color:var(--gold-dim)" }, el("div", { class: "row between" }, el("b", { text: `ดึงพลังงานจากดวงอาทิตย์ ${si.pct}%` }), el("span", { class: "small muted", text: `ผลผลิต +${Math.round(si.pct * 0.5)}% ความรู้ +${Math.round(si.pct * 0.4)}%` })), bar(si.pct, "gold"),
      el("div", { class: "small muted", text: "ปล่อยแผงดักพลังงานรอบดวงอาทิตย์ทีละ 10% (ทุก 4 ปี) จนห่อหุ้มดวงอาทิตย์ได้ทั้งดวง" }),
      el("button", { class: "btn sm", style: "margin-top:6px", disabled: !si.ok, title: si.why, onclick: () => { const r = buildSolarStage(); queueToast(r.msg || r.why); flushToasts(); renderAll(); } }, si.ok ? `เพิ่มอีก 10% · ทรัพย์ ${si.cost}` : si.why))); }
  if (P.frontier || (S.year > 1900 && !Object.keys(DATA.TECHS).some(canResearch))) {
    const F = P.frontier || { lv: 0, prog: 0 }, c = frontierCost(F.lv);
    out.push(el("div", { class: "card", style: "border-color:var(--gold-dim)" }, el("div", { class: "row between" }, el("b", { text: `พรมแดนความรู้ ขั้นที่ ${F.lv}` }), el("span", { class: "small muted", text: `ผลผลิตและความรู้ +${F.lv * 3}%` })), bar((F.prog / c) * 100, "gold"), el("div", { class: "small muted", text: `${Math.round(F.prog).toLocaleString("en-US")} / ${c.toLocaleString("en-US")} · รู้ครบทุกวิทยาการแล้ว ความรู้ทั้งหมดไปที่นี่` })));
  }
  const rate = knowledgeRate();
  if (P.research) {
    const c = techCost(P.research), g = P.progress[P.research] || 0;
    out.push(el("div", { class: "card" }, el("div", { class: "row between" }, el("b", { text: DATA.TECHS[P.research].name }), el("span", { class: "num small", text: `${Math.floor(g).toLocaleString("th-TH")} / ${c.toLocaleString("th-TH")}` })), bar((g / c) * 100),
      el("div", { class: "small muted", style: "margin-top:4px", text: `ได้ความรู้ราว ${rate.toFixed(1)} ต่อปี · อีกราว ${Math.max(0, Math.ceil((c - g) / Math.max(rate, 0.01))).toLocaleString("th-TH")} ปี` })));
  } else out.push(el("p", { class: "small", style: "color:var(--vermilion)", text: `ยังไม่ได้เลือกสิ่งที่จะวิจัย ความรู้ที่สะสมไว้ ${Math.floor(P.knowledge).toLocaleString("th-TH")} จะถูกใช้เมื่อเลือก` }));
  const q = P.rqueue || [];
  if (q.length) {
    const tot = queueCost();
    out.push(el("div", { class: "card", style: "margin-top:8px" },
      el("div", { class: "row between" }, el("span", { class: "small muted", text: `คิววิจัย ${q.length} ขั้น · รวมราว ${Math.ceil(tot / Math.max(rate, 0.01)).toLocaleString("th-TH")} ปีด้วยอัตรานี้` }), el("button", { class: "btn ghost sm", onclick: () => { P.rqueue = []; renderAll(); } }, "ล้างคิว")),
      el("div", { class: "tags", style: "margin-top:6px" }, q.map((k) => el("button", { class: "tag", style: "background:none;cursor:pointer", title: "เอาออกจากคิว", onclick: () => { dequeueTech(k); renderAll(); } }, `${DATA.TECHS[k].name} ×`)))));
  }
  out.push(el("label", { class: "row small", style: "margin-top:8px" }, el("input", { type: "checkbox", checked: S.settings.autoResearch || null, onchange: (e) => { S.settings.autoResearch = e.target.checked; if (e.target.checked && !P.research) nextResearch(); renderAll(); } }), "วิจัยอัตโนมัติเมื่อคิวว่าง (เลือกอย่างที่ถูกที่สุด)"));
  out.push(el("p", { class: "small muted", text: "ล้ำหน้าโลกได้ แต่ยิ่งล้ำยิ่งแพงแบบทวีคูณ (นำร้อยสองร้อยปีพอไหว นำพันปีแทบเป็นไปไม่ได้) ถ้าโลกมีแล้วจะลอกแบบได้ถูกลง ยิ่งค้าขายมากยิ่งถูก กด 'เข้าคิว' ที่วิทยาการไกลๆ เช่น จรวด เกมจะใส่ขั้นที่ต้องมีก่อนให้เอง" }));
  // domain grid
  const grid = el("div", { style: "display:grid;grid-template-columns:repeat(auto-fill,minmax(132px,1fr));gap:6px;margin-top:8px" });
  const chip = (id, label, extra) => el("button", { class: "opt" + (UIDEV.techDom === id ? " cur" : ""), style: "text-align:left;margin:0;padding:7px 9px", "aria-pressed": String(UIDEV.techDom === id), onclick: () => { UIDEV.techDom = id; renderPane(); } }, el("div", { style: "font-weight:600;font-size:13px", text: label }), extra);
  const nowN = Object.keys(DATA.TECHS).filter(canResearch).length;
  grid.append(chip("now", "วิจัยได้ตอนนี้", el("div", { class: "small muted", text: `${nowN} อย่าง` })));
  DATA.DOMAINS.forEach((d) => {
    const st = domainStatus(d.id);
    grid.append(chip(d.id, d.short, [el("div", { class: "row", style: "gap:6px;margin:3px 0" }, bar((st.own / st.total) * 100, st.ahead ? "jade" : ""), el("span", { class: "num small", text: `${st.own}/${st.total}` })), domTag(st)]));
  });
  out.push(grid);
  if (UIDEV.techDom === "now") {
    const avail = Object.keys(DATA.TECHS).filter(canResearch).sort((a, b) => techCost(a) - techCost(b));
    out.push(el("h3", { text: "วิจัยได้ตอนนี้" }), el("div", {}, avail.length ? avail.map(techCard) : el("p", { class: "small muted", text: "ไม่มี ลองเข้าคิววิทยาการที่อยากได้ในแต่ละด้าน" })));
  } else {
    const dm = DATA.DOMAINS.find((d) => d.id === UIDEV.techDom), st = domainStatus(dm.id);
    out.push(el("h3", { text: dm.name }));
    out.push(el("p", { class: "small muted", text: `มีแล้ว ${st.own} จาก ${st.total} · โลกจริงมีแล้ว ${st.world} อย่าง ณ ${fmtYear(S.year)}` }));
    out.push(el("div", {}, st.list.map((t) => techCard(t.id))));
    const lines = Object.entries(DATA.BUILD).filter(([, B]) => B.dom === dm.id);
    if (lines.length) out.push(el("p", { class: "small muted", style: "margin-top:8px", text: `สิ่งก่อสร้างของด้านนี้: ${lines.map(([, B]) => B.name).join(", ")} สร้างได้ที่แท็บพื้นที่ (แตะพื้นที่ของเราบนแผนที่)` }));
  }
  return out;
}

/* ---------- Region: province, buildings, Claude free-build ---------- */
function mergeTargets(id) {
  const p = provOf(id); if (!p) return [];
  const seen = new Set(), out = [];
  p.regs.forEach((rid) => MAP.adj[rid].forEach((n) => { const q = S.regions[n].owner === "P" ? provOf(n) : null; if (q && q.id !== p.id && !seen.has(q.id)) { seen.add(q.id); out.push(q); } }));
  return out;
}
function regionDevSection(id) {
  const P = S.player, r = S.regions[id], out = [];
  const p = provOf(id);
  const mt = mergeTargets(id);
  if (p && mt.length) {
    out.push(el("div", { class: "card", style: "margin-top:8px" },
      el("b", { text: "รวมเมืองข้างเคียงเข้ามา" }),
      el("div", { class: "small muted", text: `รวมแล้วเป็นผืนเดียวบนแผนที่ ใช้ชื่อและแบบการปกครองของ${provTitle(p)} ถ้าเป็นแบบ "เมือง" ภาระปกครองลด 15%` }),
      el("div", { class: "row", style: "gap:6px;flex-wrap:wrap;margin-top:6px" }, mt.map((q) => el("button", { class: "btn sm ghost", onclick: () => openProvModal({ op: "merge", pid: q.id, into: p.id, regs: q.regs.slice(), type: p.type }) }, `รวม${provTitle(q)}`)))));
  }
  if (p) {
    const A = DATA.ADMIN[p.type];
    out.push(el("h3", { text: "เขตปกครอง" }));
    out.push(el("div", { class: "card" },
      el("div", { class: "row between" }, el("b", { text: provTitle(p) }), el("div", { class: "tags" }, id === P.capital ? tag("เมืองหลวง", "gold") : null, p.seat === id && p.regs.length > 1 ? tag("ที่ตั้งเขต") : null)),
      el("div", { class: "small muted", text: `${A.full} · ${p.regs.length} พื้นที่: ${p.regs.map((x) => REG[x].name).join(", ")}` }),
      el("button", { class: "btn ghost sm", style: "margin-top:6px", onclick: () => { UI.tab = "prov"; renderTabs(); renderPane(); } }, "จัดการหัวเมือง")));
  }
  const kc = kraCard(id); if (kc) out.push(kc);
  const cc = canalCard(id); if (cc) out.push(cc);
  if (r.owner === "P") out.push(linkCard([id]));
  out.push(el("h3", { text: "สิ่งก่อสร้าง" }));
  if (p) out.push(autoBuildCard(p));
  out.push(el("div", { class: "small muted", text: `ช่องก่อสร้าง ${projs(r).length}/${buildSlots(id)} (เพิ่มได้จากระบบราชการ ผังเมือง สายพานการผลิต และการเป็นเมืองหลวง)` }));
  projs(r).forEach((pj, idx) => {
    const k = clamp((S.year - pj.start) / Math.max(1, pj.done - pj.start), 0, 1);
    out.push(el("div", { class: "card" },
      el("div", { class: "row between" }, el("b", { text: `กำลังสร้าง: ${pj.name}` }), el("span", { class: "small muted", text: `เสร็จราว ${fmtYear(pj.done)}` })),
      bar(k * 100, "jade"),
      el("button", { class: "btn ghost sm", style: "margin-top:6px", onclick: () => { cancelBuild(id, idx); renderAll(); } }, "ยกเลิก (ได้ทรัพย์คืนครึ่งหนึ่ง)")));
  });
  const rows = [], locked = [];
  Object.entries(DATA.BUILD).forEach(([line, B]) => {
    if (!bldFits(line, id)) return;
    const lv = bldLevel(r, line), n = bldNext(r, line), c = canBuild(id, line);
    const cur = lv ? B.lv[lv - 1][0] : "ยังไม่มี";
    const row = el("div", { class: "row between", style: "padding:6px 0;border-bottom:1px dashed #2c251e;align-items:flex-start" },
      el("div", { style: "min-width:0" },
        el("div", {}, el("span", { text: B.name }), el("span", { class: "small muted", text: ` · ระดับ ${lv}/${B.lv.length} ${cur}` })),
        n ? el("div", { class: "small muted", text: `ถัดไป: ${n.name} · ทรัพย์ ${n.cost} · ${n.years} ปี${n.techOk ? "" : ` · ต้องมี${DATA.TECHS[n.tech].name}`}` }) : el("div", { class: "small", style: "color:var(--jade)", text: "ครบทุกระดับ" })),
      n ? el("button", { class: "btn sm", disabled: !c.ok, title: c.ok ? "" : c.why, onclick: () => { const res = startBuild(id, line); queueToast(res.msg || res.why); flushToasts(); renderAll(); } }, "สร้าง") : el("span"));
    if (n && !n.techOk && !lv) locked.push(row); else rows.push(row);
  });
  out.push(el("div", { class: "list" }, rows));
  if (locked.length) {
    const det = el("details", { style: "margin-top:6px", open: UIDEV.showLocked || null, ontoggle: (e) => { UIDEV.showLocked = e.target.open; } }, el("summary", { class: "small muted", style: "cursor:pointer", text: `ยังสร้างไม่ได้ ${locked.length} อย่าง (ต้องมีวิทยาการก่อน)` }), el("div", { class: "list" }, locked));
    out.push(det);
  }
  if ((r.custom || []).length) out.push(el("div", { class: "card", style: "margin-top:8px" }, el("div", { class: "small", style: "color:var(--gold)", text: "งานพิเศษที่สร้างไว้" }), r.custom.map((c) => el("div", { class: "small", text: `${c.name}${c.desc ? " — " + c.desc : ""}` }))));
  return out;
}
function localText(l) {
  if (!l) return "";
  const L = { popCap: ["รองรับประชากร", 100, "%"], growth: ["ประชากรโต", 100, "%"], loyalty: ["ภักดี", 1, ""], defense: ["ป้องกัน", 100, "%"], trade: ["การค้า", 1, ""] };
  return Object.entries(l).filter(([k]) => L[k]).map(([k, v]) => `${L[k][0]}ในพื้นที่ ${signed(v * L[k][1])}${L[k][2]}`).join(" · ");
}
async function runBuildEval(id) {
  const B = UIDEV.build; B.busy = true; B.stream = ""; B.result = null; renderPane();
  const gen = UI.gen;
  let res = null;
  try { res = await aiBuild(id, B.text, ({ text }) => { if (UI.gen === gen && UIDEV.build.rid === id) UIDEV.build.stream = text; }); }
  catch (e) { if (UI.gen === gen) { queueToast(aiErrorText(e)); flushToasts(); } }
  if (UI.gen !== gen || UIDEV.build.rid !== id) return; // the player moved on to another region or game
  UIDEV.build.result = res; UIDEV.build.busy = false; renderPane();
}

/* ---------- Provinces & capital ---------- */
function provHue(pid) { const n = parseInt(String(pid).replace(/\D/g, ""), 10) || 0; return (n * 67 + 20) % 360; }
function paneProv() {
  const P = S.player, d = derived(), out = [el("h2", { text: "หัวเมืองและเมืองหลวง" })];
  out.push(el("p", { class: "small muted", text: "รวมหลายพื้นที่เป็นเขตเดียว แยกออก ตั้งชื่อใหม่ หรือเปลี่ยนแบบการปกครองเป็นเมือง มณฑล จังหวัด รัฐ หรือเขตปกครองพิเศษ การเปลี่ยนแบบต้องทอยชะตาว่าคนในพื้นที่ยอมรับไหม" }));
  // capital
  const regs = d.regs.slice().sort((a, b) => REG[a.id].name.localeCompare(REG[b.id].name, "th"));
  const capSel = pickChips({ label: "ย้ายเมืองหลวงไปที่", cls: "sm", value: UIDEV.capPick || P.capital, onChange: (v) => { UIDEV.capPick = v; renderPane(); },
    items: regs.map((r) => { const c = MAP.center[r.id], far = d.regs.reduce((a, o) => a + Math.hypot(MAP.center[o.id][0] - c[0], MAP.center[o.id][1] - c[1]), 0) / Math.max(1, d.regs.length);
      return { v: r.id, icon: r.id === P.capital ? "👑" : MAP.coastal[r.id] ? "⚓" : "🏘️", t: REG[r.id].name, sub: r.id === P.capital ? "ปัจจุบัน" : null,
        stats: regStats([r.id]).concat([pkStat("ไกลเมืองอื่นเฉลี่ย", Math.round(far * 10) / 10, `${Math.round(far * 10) / 10} ช่อง`, false)]) }; }) });
  const pick = UIDEV.capPick && UIDEV.capPick !== P.capital && S.regions[UIDEV.capPick] && S.regions[UIDEV.capPick].owner === "P" ? UIDEV.capPick : null;
  const dreamBox = el("input", { type: "checkbox", id: "capDream", checked: UI.dream || null, onchange: (e) => { UI.dream = e.target.checked; } });
  out.push(el("div", { class: "card" },
    el("div", { class: "row between" }, el("div", {}, el("div", { class: "small muted", text: "เมืองหลวง" }), el("b", { style: "font-family:var(--f-head);font-size:17px", text: REG[P.capital].name })), tag(`ผู้ปกครองทำตาม ${pct(obeyChance(false))}%`)),
    el("p", { class: "small muted", text: "เมืองที่อยู่ไกลเมืองหลวงจะภักดีน้อยลง ถนน รถไฟ ไปรษณีย์ และโทรเลขช่วยให้ระยะทางสำคัญน้อยลง" }),
    el("div", { class: "small muted", text: "ย้ายเมืองหลวงไปที่" }), capSel,
    el("label", { class: "row small", style: "margin:6px 0" }, dreamBox, "เข้าฝันก่อนสั่ง (อิทธิพล 10)"),
    el("button", { class: "btn sm", disabled: !pick || P.influence < 15 || P.treasury < capitalCost(), onclick: () => { runAction(pick, { id: "capital", label: "ย้ายเมืองหลวง" }, dreamBox.checked); UIDEV.capPick = null; } }, `ย้ายเมืองหลวง · อิทธิพล 15 ทรัพย์ ${capitalCost()}`)));
  // provinces
  const provs = provList().sort((a, b) => (b.regs.includes(P.capital) ? 1 : 0) - (a.regs.includes(P.capital) ? 1 : 0) || b.regs.length - a.regs.length);
  out.push(provBulkCard(provs));
  out.push(cultureCard());
  out.push(el("h3", { text: `เขตปกครอง (${provs.length})` }));
  provs.forEach((p) => {
    const A = DATA.ADMIN[p.type], sel = UIDEV.provSel[p.id] || (UIDEV.provSel[p.id] = { type: p.type, merge: "", name: "" });
    const loy = p.regs.reduce((a, id) => a + S.regions[id].loyalty, 0) / p.regs.length;
    const typeSel = adminChips(sel.type, (v) => { sel.type = v; renderPane(); }, "แบบการปกครอง");
    const nameIn = el("input", { type: "text", maxlength: 30, placeholder: "ชื่อใหม่", value: sel.name, oninput: (e) => { sel.name = e.target.value; } });
    out.push(el("div", { class: "opt", style: `border-left:4px solid hsl(${provHue(p.id)} 45% 50%)` },
      el("div", { class: "row between" }, el("span", { class: "t", text: provTitle(p) }), el("div", { class: "tags" }, p.regs.includes(P.capital) ? tag("เมืองหลวง", "gold") : null, tag(`ภักดี ${Math.round(loy)}`, loy < 35 ? "warn" : ""))),
      el("div", { class: "d", text: A.full }),
      el("div", { class: "tags", style: "margin-bottom:6px" }, p.regs.map((id) => el("span", { class: "tag" + (id === p.seat ? " gold" : "") }, el("button", { style: "background:none;border:0;padding:0;color:inherit;cursor:pointer", title: "ดูพื้นที่", onclick: () => selectRegion(id) }, (id === p.seat && p.regs.length > 1 ? "★ " : "") + REG[id].name),
        p.regs.length > 1 ? el("button", { style: "background:none;border:0;padding:0 0 0 4px;color:var(--muted);cursor:pointer", title: "แยกออกเป็นเขตใหม่", "aria-label": `แยก${REG[id].name}ออก`, onclick: () => { splitRegion(id); renderAll(); } }, "⇱") : null,
        p.regs.length > 1 && id !== p.seat && A.dist === "seat" ? el("button", { style: "background:none;border:0;padding:0 0 0 4px;color:var(--muted);cursor:pointer", title: "ตั้งเป็นที่ตั้งมณฑล", "aria-label": `ตั้ง${REG[id].name}เป็นที่ตั้งมณฑล`, onclick: () => { setProvinceSeat(p.id, id); renderAll(); } }, "★") : null))),
      typeSel,
      el("div", { style: "display:grid;grid-template-columns:1fr auto auto;gap:6px;align-items:center" },
        nameIn, el("button", { class: "btn ghost sm", onclick: () => { renameProvince(p.id, sel.name); sel.name = ""; renderAll(); } }, "ตั้งชื่อ"),
        el("button", { class: "btn sm" + (sel.type !== p.type ? "" : " ghost"), disabled: sel.type === p.type || null, onclick: () => openProvModal({ op: "type", pid: p.id, regs: p.regs.slice(), type: sel.type }) }, sel.type !== p.type ? `เปลี่ยนเป็น${DATA.ADMIN[sel.type].name}` : "เปลี่ยนแบบ")),
      p.regs.length > 1 ? provSplitToggle(p) : null,
      p.regs.length > 1 && UIDEV.splitOpen && UIDEV.splitOpen[p.id] ? provSplitPanel(p) : null));
  });
  // new province
  const D = UIDEV.provDraft;
  D.regs = D.regs.filter((id) => S.regions[id] && S.regions[id].owner === "P");
  out.push(el("h3", { text: "ตั้งเขตปกครองใหม่" }));
  out.push(el("div", { class: "card" },
    el("div", { class: "small muted", text: "เลือกพื้นที่ที่จะรวมเป็นเขตใหม่ (ดึงออกจากเขตเดิม)" }),
    pickChips({ multi: true, all: true, label: "พื้นที่ของเขตใหม่", cls: "sm", value: D.regs, onChange: (v) => { D.regs = v; renderPane(); },
      items: regs.map((r) => { const pv = provOf(r.id); return { v: r.id, icon: r.id === P.capital ? "👑" : MAP.coastal[r.id] ? "⚓" : "🏘️", t: REG[r.id].name, sub: pv ? pv.name : "", stats: regStats([r.id]) }; }) }),
    adminChips(D.type, (v) => { D.type = v; renderPane(); }, "แบบการปกครองของเขตใหม่"),
    el("div", { style: "display:grid;grid-template-columns:1fr;gap:6px" },
      el("div", { class: "row", style: "gap:4px;min-width:0" }, el("input", { type: "text", maxlength: 30, placeholder: "ชื่อเขต", style: "min-width:0", value: D.name, oninput: (e) => { D.name = e.target.value; } }), el("button", { class: "btn ghost sm", title: "สุ่มชื่อ", onclick: () => { D.name = randomProvName(); renderPane(); } }, "สุ่ม"))),
    D.regs.length ? el("div", { class: "small", style: "margin-top:6px", text: provPreviewText(D) }) : null,
    el("button", { class: "btn sm", style: "margin-top:8px", disabled: !D.regs.length, onclick: () => openProvModal({ op: "create", regs: D.regs.slice(), type: D.type, name: D.name || defaultProvName(D.regs[0]) }) }, "ตั้งเขต")));
  // admin types
  out.push(minorityCard());
  out.push(el("h3", { text: "แบบการปกครองหัวเมือง" }));
  out.push(el("div", {}, Object.entries(DATA.ADMIN).map(([k, A]) => el("div", { class: "opt" },
    el("div", { class: "row between" }, el("span", { class: "t", text: A.full }), tag(A.origin > S.year ? `ล้ำยุค ${(A.origin - S.year).toLocaleString("th-TH")} ปี` : `โลกรู้จัก ${fmtYear(A.origin)}`, A.origin > S.year ? "warn" : "")),
    el("div", { class: "d", text: A.desc }),
    el("div", { class: "tags" }, tag(`ภาษี ×${A.tax}`), tag(`ภาระปกครอง ×${A.weight}`), tag(`รวมศูนย์ ${signed(A.central)}/พื้นที่`), tag(`ภักดี ${signed(A.loy)}`), tag(`คนต่างวัฒนธรรม ${signed(A.loyDiverse)}`, A.loyDiverse < 0 ? "warn" : "good"),
      A.needs ? tag(`ต้องมี ${[A.needs.central ? `รวมศูนย์ ${A.needs.central}+` : "", A.needs.wisdom ? `ปัญญา ${A.needs.wisdom}+` : "", A.needs.tech ? DATA.TECHS[A.needs.tech].name : ""].filter(Boolean).join(" ")}`) : null)))));
  out.push(el("p", { class: "small muted", style: "margin-top:8px", text: `นโยบายหัวเมืองระดับชาติตอนนี้: ${govOpt("provinces", P.gov.provinces).name} (เปลี่ยนได้ที่แท็บการปกครอง) ทำให้บางแบบผ่านง่ายหรือยากขึ้น` }));
  return out;
}
function provPreviewText(D) {
  const A = DATA.ADMIN[D.type];
  if (A.maxRegs && D.regs.length > A.maxRegs) return `${A.name}มีได้ไม่เกิน ${A.maxRegs} พื้นที่`;
  const spec = { op: "create", regs: D.regs, type: D.type };
  if (!provNeedsRoll(spec)) return "แบบเดิม ไม่ต้องทอย (อิทธิพล 3)";
  const od = provOdds(D.regs, D.type);
  return `โอกาสผู้คนยอมรับ ${pct(od.p)}% · อิทธิพล ${od.influence}${od.tp ? ` · แต้มกาลเวลา ${od.tp}` : ""}${od.shock ? ` · ตกใจล้ำยุค +${Math.round(od.shock)}` : ""}`;
}
function openProvModal(spec) {
  const err = provSpecError(spec);
  if (err) { queueToast(err); flushToasts(); return; }
  if (!provNeedsRoll(spec)) { applyProvince(spec, 0); if (spec.op === "create") UIDEV.provDraft = { regs: [], type: UIDEV.provDraft.type, name: "" }; if (spec.op === "merge") UIDEV.provPick = []; queueToast(spec.op === "merge" ? "รวมเขตแล้ว" : "จัดเขตใหม่แล้ว"); flushToasts(); renderAll(); return; }
  const A = DATA.ADMIN[spec.type];
  const build = () => {
    const od = provOdds(spec.regs, spec.type);
    rollModal({
      eyebrow: spec.op === "merge" ? "รวมเขตปกครอง" : spec.op === "type" ? "เปลี่ยนแบบการปกครอง" : "ตั้งเขตปกครองใหม่",
      title: `${A.name}${spec.name || (spec.pid && S.player.provinces[spec.pid] ? S.player.provinces[spec.op === "merge" ? spec.into : spec.pid].name : "")}`,
      body: `${A.desc}\nพื้นที่: ${spec.regs.map((id) => REG[id].name).join(", ")}`,
      p: od.p, parts: od.parts,
      costLine: `อิทธิพลขวัญ ${od.influence}${od.tp ? ` · แต้มกาลเวลา ${od.tp}` : ""}${od.shock ? ` · ตกใจล้ำยุค +${Math.round(od.shock)}` : ""} · ล้มเหลว: ภักดีในพื้นที่ −10`,
      extra: S.player.ruler.dream > 0 ? null : el("button", { class: "btn ghost sm", disabled: S.player.influence < 10 + od.influence, onclick: () => { dreamRuler(); build(); } }, "เข้าฝันก่อน (อิทธิพล 10)"),
      onRoll: (roll) => { const r = applyProvince(spec, roll); if (r.outcome !== "fail" && spec.op === "create") UIDEV.provDraft = { regs: [], type: spec.type, name: "" }; if (spec.pid) delete UIDEV.provSel[spec.pid]; if (spec.into) delete UIDEV.provSel[spec.into]; (spec.pids || []).forEach((x) => delete UIDEV.provSel[x]); if (r.outcome !== "fail" && spec.op === "merge") UIDEV.provPick = []; return { outcome: r.outcome, text: r.msg || (r.outcome === "fail" ? "ภักดีในพื้นที่ −10" : r.outcome === "partial" ? "ได้ แต่ผู้คนไม่พอใจ ภักดี −8" : "") }; },
    });
  };
  build();
}

/* ---------- Colonial pressure card (overview) ---------- */
function colonialCard() {
  if (S.year < 1780 && !westPowers().length) return null;
  const P = S.player, C = colState();
  const powers = westPowers().map((w) => [w, C.pressure[w.id] || 0, powerNearness(w.id)]).sort((a, b) => b[1] - a[1]);
  const treaty = P.lasting.find((l) => l.name === "สนธิสัญญาไม่เป็นธรรม");
  return el("div", { class: "card", style: "margin-top:8px;border-color:rgba(207,82,54,.45)" },
    el("div", { class: "row between" }, el("b", { text: "ภัยอาณานิคม" }), el("div", { class: "tags" }, C.buffer ? tag("รัฐกันชน", "good") : null, C.lost.length ? tag(`เสียดินแดน ${C.lost.length}`, "warn") : null)),
    el("p", { class: "small muted", text: S.year < 1800 ? "แรงกดดันเริ่มสะสมหลัง ค.ศ. 1800 ครบ 100 แล้วชาติตะวันตกจะยื่นคำขาด ยิ่งอาวุธและอุตสาหกรรมของเราตามหลังโลกมาก ยิ่งสะสมเร็ว ปัญญาและการรวมศูนย์ช่วยชะลอ" : "ครบ 100 แล้วจะยื่นคำขาด ยิ่งอาวุธและอุตสาหกรรมตามหลังโลก ยิ่งสะสมเร็ว ปัญญาและการรวมศูนย์ช่วยชะลอ" }),
    powers.length ? powers.map(([w, v, near]) => el("div", { class: "stat" }, el("span", { class: "small", text: w.name.replace(/ \(.*\)$/, "") }), bar(v, v >= 80 ? "red" : ""), el("span", { class: "num small", text: Math.round(v) }))) : el("p", { class: "small muted", text: "ยังไม่มีชาติตะวันตกในภูมิภาค" }),
    el("div", { class: "small muted", style: "margin-top:8px", text: "นโยบายต่อชาติตะวันตก" }),
    el("div", { class: "row", style: "gap:4px;flex-wrap:wrap;margin-top:4px" }, Object.entries(COL_STANCES).map(([k, st]) => el("button", { class: "btn sm" + (C.stance === k ? "" : " ghost"), "aria-pressed": String(C.stance === k), title: st.desc, onclick: () => { if (C.stance !== k) { C.stance = k; log(`เปลี่ยนนโยบายต่อชาติตะวันตกเป็น${st.name}`, "gov"); } renderAll(); } }, st.name))),
    el("p", { class: "small", style: "margin-top:4px", text: colStance().desc }),
    treaty ? el("div", { class: "row between", style: "margin-top:6px" },
      el("span", { class: "small", style: "color:var(--vermilion)", text: `สนธิสัญญาไม่เป็นธรรม ${C.treaties} ฉบับ · ${modsText(treaty.mods)}` }),
      el("button", { class: "btn sm ghost", disabled: P.influence < 15, onclick: () => rollModal({ eyebrow: "ภัยอาณานิคม", title: "เจรจายกเลิกสนธิสัญญาไม่เป็นธรรม", body: "ต้องแสดงให้ชาติตะวันตกเห็นว่าเรามีศาล กฎหมาย และราชการทันสมัยพอ สยามจริงยกเลิกได้ครบใน ค.ศ. 1938", p: renegotiateOdds(), costLine: "อิทธิพล 15 · ล้มเหลว: แรงกดดันทุกชาติ +15", onRoll: (roll) => renegotiateTreaties(roll) }) }, "เจรจายกเลิก")) : null);
}

/* ---------- Diversity policy card (provinces tab) ---------- */
function minorityCard() {
  const P = S.player, M = P.minority || { id: "none", cd: -9999 }, d = derived();
  const wait = S.year < M.cd;
  return el("div", { class: "card", style: "margin-top:8px" },
    el("div", { class: "row between" }, el("b", { text: "นโยบายต่อความหลากหลาย" }), tag(`ความหลากหลาย ${pct(d.div)}%`)),
    el("p", { class: "small muted", text: "ยิ่งครองดินแดนกว้าง ผู้คนยิ่งต่างภาษาและศาสนา นโยบายนี้มีผลกับความภักดีของพื้นที่ที่วัฒนธรรมต่างจากเมืองหลวง ความกลมเกลียว และโอกาสแข็งเมือง" }),
    el("div", {}, Object.entries(DATA.MINORITY).map(([k, m]) => el("div", { class: "opt" + (M.id === k ? " cur" : "") },
      el("div", { class: "row between" }, el("span", { class: "t", text: m.name }), M.id === k ? tag("ใช้อยู่", "gold") : el("button", { class: "btn sm ghost", disabled: wait || P.influence < 10, title: wait ? `เปลี่ยนได้อีกครั้ง ${fmtYear(M.cd)}` : "", onclick: () => { setMinorityPolicy(k); renderAll(); } }, wait ? "รอ" : "ใช้ · อิทธิพล 10")),
      el("div", { class: "d", text: m.desc }),
      el("div", { class: "tags" }, m.loyDiverse ? tag(`ภักดีคนต่างวัฒนธรรม ${signed(m.loyDiverse)}`, m.loyDiverse > 0 ? "good" : "warn") : null, m.cohDiv ? tag(`กลมเกลียวเมื่อหลากหลาย +${m.cohDiv}`, "good") : null, m.cohesion ? tag(`กลมเกลียว ${signed(m.cohesion)}`) : null, m.centralT ? tag(`รวมศูนย์ ${signed(m.centralT)}`) : null, m.rebel !== 1 ? tag(`แข็งเมือง ×${m.rebel}`, m.rebel > 1 ? "warn" : "good") : null, m.assimilate ? tag("ผู้คนค่อยๆ กลายเป็นวัฒนธรรมเดียวกับเมืองหลวง") : null)))));
}

/* ---------- Kra canal megaproject card (region pane) ---------- */
function kraCard(rid) {
  if (!KRA_REGIONS.includes(rid) || S.regions[rid].owner !== "P") return null;
  if (S.player.flags.kra) return el("div", { class: "card", style: "margin-top:8px" }, el("b", { text: "คลองข้ามคอคอดกระ" }), el("p", { class: "small", style: "color:var(--jade)", text: "ขุดเสร็จแล้ว เรือแล่นข้ามคาบสมุทรได้" }));
  const free = kraInfo(rid, false), paid = kraInfo(rid, true);
  const go = (k) => rollModal({ eyebrow: "โครงการยักษ์", title: "ขุดคลองข้ามคอคอดกระ", body: `ใช้${k.tool} นานราว ${k.years} ปี โอกาสสำเร็จขึ้นกับการรวมศูนย์และปัญญาของผู้คน ล้มเหลว: ได้ทรัพย์คืน 40%`, p: k.p, costLine: `ทรัพย์ ${k.cost}${k.paid ? " (จ้างแรงงาน)" : " (เกณฑ์แรงงาน: เสถียรภาพ −4/ปี ระหว่างขุด)"}`, onRoll: (roll) => startKra(rid, k.paid, roll) });
  return el("div", { class: "card", style: "margin-top:8px;border-color:var(--gold-dim)" },
    el("div", { class: "row between" }, el("b", { text: "โครงการยักษ์: คลองข้ามคอคอดกระ" }), tag(`โอกาส ${pct(free.p)}%`, free.p >= 0.5 ? "good" : "warn")),
    el("p", { class: "small muted", text: `ตัดคาบสมุทรให้เรือจากอ่าวไทยแล่นสู่อันดามันได้โดยไม่ต้องอ้อมมะละกา (มีคนเสนอตั้งแต่ ค.ศ. 1677 แต่ไม่เคยขุดจริง) ตอนนี้ใช้${free.tool} นานราว ${free.years} ปี ผล: การค้า +25% และการค้าในพื้นที่ +6` }),
    el("div", { class: "row", style: "gap:6px;flex-wrap:wrap;margin-top:6px" },
      el("button", { class: "btn sm", disabled: !free.ok, title: free.why, onclick: () => go(free) }, free.ok ? `เกณฑ์แรงงาน · ทรัพย์ ${free.cost}` : free.why),
      el("button", { class: "btn sm ghost", disabled: !paid.ok, title: paid.why, onclick: () => go(paid) }, paid.ok ? `จ้างแรงงาน · ทรัพย์ ${paid.cost}` : `จ้างแรงงาน: ${paid.why}`)));
}

function canalStats(a, b) {
  const k = canalInfo(a, b, false);
  return [pkStat("ทรัพย์", k.cost, String(k.cost), false), pkStat("ใช้เวลา", k.years, `${k.years} ปี`, false), pkStat("โอกาส", Math.round(k.p * 100), `${pct(k.p)}%`, true), k.shortcut ? pkStat("ย่นทางทะเล", k.shortcut, `${k.shortcut} ช่อง`, true) : null];
}
/* ---------- Canal card (region pane, any owned region) ---------- */
function canalCard(rid) {
  if (S.regions[rid].owner !== "P") return null;
  const targets = canalTargets(rid);
  const mine = canals().filter((c) => c.a === rid || c.b === rid);
  if (!UIDEV.canalTo) UIDEV.canalTo = {};
  let to = UIDEV.canalTo[rid]; if (!targets.includes(to)) to = UIDEV.canalTo[rid] = targets[0];
  const box = el("div", { class: "card", style: "margin-top:8px" }, el("b", { text: "ขุดคลอง" }));
  if (mine.length) box.append(el("div", { class: "small", style: "color:var(--jade);margin-top:4px", text: "คลองที่มี: " + mine.map((c) => canalName(c.a, c.b) + (c.shortcut ? " (ทางลัดทะเล)" : "")).join(", ") }));
  if (!targets.length) { box.append(el("p", { class: "small muted", text: "ไม่มีพื้นที่ติดกันที่ขุดคลองเชื่อมได้ (ต้องเป็นของเรา เมืองบริวาร หรือเพื่อนบ้านที่มีไมตรี 40 ขึ้นไป)" })); return box; }
  const free = canalInfo(rid, to, false), paid = canalInfo(rid, to, true);
  const go = (k) => rollModal({ eyebrow: "ขุดคลอง", title: canalName(rid, to), body: `ใช้${k.tool} นานราว ${k.years} ปี ${k.dig > 1 ? `ภูมิประเทศยาก (×${k.dig}) ` : ""}${k.shortcut ? `เป็นทางลัดเดินเรือ ย่นทางทะเลราว ${k.shortcut} ช่อง การค้าทั้งประเทศ +${Math.round(Math.min(0.25, k.shortcut * 0.015) * 100)}% ` : ""}${k.joint ? "ขุดร่วมกับเพื่อนบ้าน ไมตรี +20 " : ""}`, p: k.p, costLine: `ทรัพย์ ${k.cost}${k.paid ? " (จ้างแรงงาน)" : " (เกณฑ์แรงงาน)"} · ล้มเหลว: ได้ทรัพย์คืน 40%`, onRoll: (roll) => startCanal(rid, to, k.paid, roll) });
  box.append(
    el("p", { class: "small muted", text: "เชื่อมไปพื้นที่ติดกัน ทั้งสองฝั่งได้การค้า +2 ระยะทางถึงเมืองหลวงสั้นลง ที่ราบได้น้ำทำนาเพิ่ม" }),
    pickChips({ label: "ขุดคลองไปที่", value: to, onChange: (v) => { UIDEV.canalTo[rid] = v; renderPane(); },
      items: targets.map((n) => ({ v: n, icon: canalShortcut(rid, n) ? "🚢" : "🛶", t: REG[n].name, sub: [S.regions[n].owner !== "P" ? (S.polities[S.regions[n].owner] || {}).name : "", canalShortcut(rid, n) ? "ทางลัดทะเล" : ""].filter(Boolean).join(" · "), stats: canalStats(rid, n) })) }),
    el("div", { class: "tags", style: "margin-top:6px" }, tag(`${free.years} ปี`), tag(`โอกาส ${pct(free.p)}%`, free.p >= 0.5 ? "good" : "warn"), free.dig > 1 ? tag(`ขุดยาก ×${free.dig}`, "warn") : null, free.shortcut ? tag("ทางลัดทะเล", "gold") : null, free.joint ? tag("ขุดร่วมกับเพื่อนบ้าน", "good") : null),
    el("div", { class: "row", style: "gap:6px;flex-wrap:wrap;margin-top:6px" },
      el("button", { class: "btn sm", disabled: !free.ok, title: free.why, onclick: () => go(free) }, free.ok ? `เกณฑ์แรงงาน · ทรัพย์ ${free.cost}` : free.why),
      el("button", { class: "btn sm ghost", disabled: !paid.ok, title: paid.why, onclick: () => go(paid) }, paid.ok ? `จ้างแรงงาน · ทรัพย์ ${paid.cost}` : `จ้าง: ${paid.why}`)));
  return box;
}


/* ---------- v1.11: merged town managed as a whole (or part by part) ---------- */
function townMode(p) { return p && p.regs.length > 1 && !UIDEV.townDetail[p.id]; }
function townSwitch(p) {
  return el("div", { class: "row", style: "gap:6px;margin:8px 0;flex-wrap:wrap" },
    el("button", { class: "btn sm" + (townMode(p) ? "" : " ghost"), onclick: () => { UIDEV.townDetail[p.id] = false; renderAll(); } }, "จัดการทั้งเมือง"),
    el("button", { class: "btn sm" + (townMode(p) ? " ghost" : ""), onclick: () => { UIDEV.townDetail[p.id] = true; renderAll(); } }, "แยกรายพื้นที่"));
}
function townSection(p, id) {
  const P = S.player, out = [], regs = p.regs.map((x) => S.regions[x]);
  const pop = regs.reduce((a, r) => a + r.pop, 0), loy = regs.reduce((a, r) => a + r.loyalty, 0) / regs.length;
  const A = DATA.ADMIN[p.type];
  out.push(el("div", { class: "card" },
    el("div", { class: "row between" }, el("b", { text: provTitle(p) }), el("div", { class: "tags" }, p.regs.includes(P.capital) ? tag("เมืองหลวง", "gold") : null, tag(`ภักดี ${Math.round(loy)}`, loy < 35 ? "warn" : ""))),
    el("div", { class: "small muted", text: `${A.full} · ประชากร ${fmtPop(pop)} · ${p.regs.length} พื้นที่` }),
    el("div", { class: "tags", style: "margin-top:6px" }, p.regs.map((rid) => el("button", { class: "tag", style: "background:none;cursor:pointer", title: "ดูพื้นที่นี้แยก", onclick: () => { UIDEV.townDetail[p.id] = true; selectRegion(rid); } }, REG[rid].name + (rid === p.seat ? " ★" : "")))),
    el("div", { class: "row", style: "gap:6px;margin-top:8px;flex-wrap:wrap" },
      el("button", { class: "btn sm", disabled: P.influence < rouseTownCost(p.id), onclick: () => { const r = rouseTown(p.id); queueToast(r.msg || r.why); flushToasts(); renderAll(); } }, `ปลุกขวัญทั้งเมือง · อิทธิพล ${rouseTownCost(p.id)}`),
      el("button", { class: "btn sm ghost", onclick: () => { UI.tab = "prov"; renderTabs(); renderPane(); } }, "เปลี่ยนแบบการปกครอง / ชื่อ")),
    provSplitToggle(p), UIDEV.splitOpen && UIDEV.splitOpen[p.id] ? provSplitPanel(p) : null));
  out.push(autoBuildCard(p));
  p.regs.forEach((rid) => { const kc = kraCard(rid); if (kc) out.push(kc); });
  out.push(townCanalCard(p));
  out.push(linkCard(p.regs));
  // work in progress across the town
  const pj = p.regs.flatMap((rid) => (S.regions[rid].projs || []).map((x) => ({ rid, x })));
  if (pj.length) out.push(el("div", { class: "card" }, el("b", { text: `กำลังสร้าง ${pj.length} งาน` }), pj.map(({ rid, x }) => el("div", { class: "row between small", style: "gap:8px;margin-top:4px" }, el("span", { text: `${x.name} · ${REG[rid].name}` }), el("div", { style: "flex:1;max-width:140px" }, bar(clamp((S.year - x.start) / Math.max(1, x.done - x.start), 0, 1) * 100, "jade"))))));
  // buildings for the whole town
  out.push(el("h3", { text: "สิ่งก่อสร้างทั้งเมือง" }));
  const anyCoast = p.regs.some((rid) => MAP.coastal[rid]);
  const rows = Object.entries(DATA.BUILD).filter(([line]) => p.regs.some((rid) => bldFits(line, rid))).map(([line, B]) => {
    const lv = p.regs.filter((rid) => bldFits(line, rid)).map((rid) => bldLevel(S.regions[rid], line));
    const lo = Math.min(...lv), hi = Math.max(...lv);
    const pl = townPlan(p.id, line);
    const nm = pl.items.length ? pl.items[0].c.next.name : null;
    const blocked = !pl.items.length ? (p.regs.map((rid) => canBuild(rid, line)).find((c) => !c.ok && c.why) || {}).why : "";
    return el("div", { class: "row between", style: "padding:6px 0;border-bottom:1px dashed #2c251e;align-items:flex-start" },
      el("div", { style: "min-width:0" }, el("div", {}, el("span", { text: B.name }), el("span", { class: "small muted", text: ` · ระดับ ${lo === hi ? lo : `${lo}–${hi}`}/${B.lv.length}` })),
        el("div", { class: "small muted", text: nm ? `ถัดไป: ${nm} · ${pl.items.length} แห่ง · ทรัพย์รวม ${pl.cost}` : blocked || "ครบแล้ว" })),
      pl.items.length ? el("button", { class: "btn sm", disabled: P.treasury < pl.items[0].c.next.cost, onclick: () => { const r = startTownBuild(p.id, line); queueToast(r.msg || r.why); flushToasts(); renderAll(); } }, "สร้างทั้งเมือง") : el("span"));
  });
  out.push(el("div", { class: "list" }, rows));
  out.push(el("p", { class: "small muted", text: "สร้างทั้งเมือง = ยกระดับทุกพื้นที่ในเมืองที่สร้างได้ เริ่มจากที่ระดับต่ำสุด เท่าที่ทรัพย์พอ · งานเฉพาะจุด (ขุดคลอง ยกเลิกงาน) ให้กด 'แยกรายพื้นที่'" }));
  return out;
}


/* ---------- v1.12: automatic building controls ---------- */
function autoBuildCard(p) {
  const P = S.player;
  const sel = focusChips(p.auto || "", (v) => { setAutoBuild(p.id, v); renderAll(); }, "สร้างอัตโนมัติ");
  return el("div", { class: "card", style: `margin-top:8px;${p.auto ? "border-color:var(--jade)" : ""}` },
    el("div", { class: "row between" }, el("b", { text: "ข้าหลวงสร้างให้" }), autoStatusTag(p)),
    autoStatusLine(p),
    el("div", { class: "small muted", text: `เปิดอัตโนมัติแล้วทุกปีจะเติมช่องก่อสร้างที่ว่างตามแนวทางที่เลือก ใช้ทรัพย์ไม่เกิน 25% ของส่วนที่เกินเงินสำรอง (${Math.round(autoReserve())})` }),
    sel,
    el("div", { class: "row", style: "gap:6px;margin-top:2px" },
      el("button", { class: "btn sm", onclick: () => { const r = buildAllNow(p.id); queueToast(r.msg || r.why); flushToasts(); renderAll(); } }, "สร้างทั้งหมดตอนนี้")),
    autoExtraToggles((k, on) => { setAutoExtra(p.id, k, on); renderAll(); }, !!p.autoCanal, !!p.autoWorks));
}
function autoExtraToggles(set, canal, works) {
  const box = (k, on, label) => el("label", { class: "row small", style: "gap:6px;cursor:pointer" }, el("input", { type: "checkbox", checked: on || null, onchange: (e) => set(k, e.target.checked) }), label);
  return el("div", { style: "display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:8px" },
    box("canal", canal, "ขุดคลองอัตโนมัติ"), box("works", works, "งานป้องกันภัยและวัดหลวงอัตโนมัติ"));
}
/* v1.26: shared pickers (chips instead of dropdowns) */
function adminNeedText(a) {
  const n = a.needs || {}, P = S.player, out = [];
  if (n.central && P.central < n.central) out.push(`ต้องรวมศูนย์ ${n.central}`);
  if (n.wisdom && P.wisdom < n.wisdom) out.push(`ต้องปัญญาผู้คน ${n.wisdom}`);
  if (n.tech && !hasTech(n.tech)) out.push(`ต้องรู้${(DATA.TECHS[n.tech] || {}).name || n.tech}`);
  return out.join(" · ");
}
function adminStats(a) {
  return [pkStat("ภาษี", a.tax, `×${a.tax}`, true), pkStat("รวมศูนย์", a.central, signed(a.central), true), pkStat("ภักดี", a.loy, signed(a.loy), true),
    pkStat("คนต่างวัฒนธรรม", a.loyDiverse, signed(a.loyDiverse), true), pkStat("ภาระ", a.weight, `×${a.weight}`, false), a.trade ? pkStat("การค้า", a.trade, `+${a.trade}`) : null];
}
function adminChips(val, set, label) {
  return pickChips({ label, cls: "sm", value: val, onChange: set, items: Object.entries(DATA.ADMIN).map(([k, a]) => ({ v: k, icon: a.icon || "🏘️", t: a.name, title: a.full, sub: adminNeedText(a) || null, stats: adminStats(a) })) });
}
function focusChips(val, set, label, offText) {
  return pickChips({ label, cls: "sm", value: val, onChange: set,
    items: [{ v: "", icon: "✋", t: offText || "ปิด", sub: "สั่งเอง" }].concat(Object.entries(AUTO_FOCUS).map(([k, F]) => ({ v: k, icon: F.icon || "🏗️", t: F.name,
      sub: Object.keys(F.w).length ? `เน้น ${Object.entries(F.w).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([l]) => (DATA.BUILD[l] || {}).name || l).join(", ")}` : "ทุกอย่างพอๆ กัน" }))) });
}
function provPickChips(provs, label) {
  const P = S.player, pick = (UIDEV.provPick || []).filter((id) => provs.some((p) => p.id === id)); UIDEV.provPick = pick;
  return pickChips({ multi: true, all: true, label, value: pick, onChange: (v) => { UIDEV.provPick = v; renderPane(); },
    items: provs.map((p) => ({ v: p.id, icon: p.regs.includes(P.capital) ? "👑" : (DATA.ADMIN[p.type] || {}).icon || "🏘️", t: p.name,
      sub: `${DATA.ADMIN[p.type].name} · ${p.regs.length} พื้นที่${p.auto && AUTO_FOCUS[p.auto] ? ` · ${AUTO_FOCUS[p.auto].icon || ""}${AUTO_FOCUS[p.auto].name}` : ""}`, stats: provStats(p) })) });
}
function regStats(rids) {
  const rs = rids.map((id) => S.regions[id]), pop = rs.reduce((a, r) => a + r.pop, 0), loy = rs.reduce((a, r) => a + r.loyalty, 0) / Math.max(1, rs.length);
  return [pkStat("คน", pop, fmtPop(pop), true), pkStat("ภักดี", Math.round(loy), String(Math.round(loy)), true)];
}
function provStats(p) { return regStats(p.regs); }
function provPicked(provs) { const pick = UIDEV.provPick || []; return provs.filter((p) => pick.includes(p.id)); }
/* auto-build focus for the picked provinces (none picked = every province) */
function autoBulkPart(provs) {
  const pick = provPicked(provs), target = pick.length ? pick : provs, f = UIDEV.autoAllFocus === undefined ? "balanced" : UIDEV.autoAllFocus;
  const who = pick.length ? `${pick.length} เขตที่เลือก` : "ทุกเขต";
  return [
    focusChips(f, (v) => { UIDEV.autoAllFocus = v; renderPane(); }, "แนวทางสร้างอัตโนมัติ"),
    el("div", { class: "row", style: "gap:6px;flex-wrap:wrap" },
      el("button", { class: "btn sm", onclick: () => { target.forEach((p) => setAutoBuild(p.id, f)); if (!pick.length) S.player.autoDefault = f || null; queueToast(f ? `ตั้งให้${who}สร้างแนว${AUTO_FOCUS[f].name}แล้ว` : `ปิดสร้างอัตโนมัติ${who}แล้ว`); flushToasts(); renderAll(); } }, f ? `ใช้กับ${who}` : `ปิด${who}`),
      el("button", { class: "btn sm ghost", onclick: () => { let n = 0; target.forEach((p) => { const r = autoFill(p.regs, p.auto || f || "balanced", Infinity); n += r.n; }); queueToast(n ? `เริ่มสร้าง ${n} งาน` : "ไม่มีอะไรสร้างได้ หรือทรัพย์ต่ำกว่าเงินสำรอง"); flushToasts(); renderAll(); } }, `สร้างทั้งหมดตอนนี้ (${who})`)),
    autoExtraToggles((k, on) => { target.forEach((p) => setAutoExtra(p.id, k, on)); queueToast(on ? `เปิดให้${who}แล้ว` : `ปิด${who}แล้ว`); flushToasts(); renderAll(); }, target.length && target.every((p) => p.autoCanal), target.length && target.every((p) => p.autoWorks))];
}
function autoAllCard() {
  const provs = provList(), on = provs.filter((p) => p.auto).length;
  return el("div", { class: "card" },
    el("div", { class: "row between" }, el("b", { text: "สร้างอัตโนมัติหลายเขตพร้อมกัน" }), tag(`เปิดอยู่ ${on}/${provs.length} เขต`, on ? "good" : "")),
    el("div", { class: "small muted", text: "ติ๊กเขตที่ต้องการ (หรือ ทั้งหมด) ไม่ติ๊กเลยคือใช้กับทุกเขต แล้วเลือกแนวทาง" }),
    provPickChips(provs, "เขตที่จะตั้งค่า"), ...autoBulkPart(provs));
}
/* provinces tab: pick several provinces, then merge them or set their auto-build in one go */
function provBulkCard(provs) {
  const P = S.player, pick = provPicked(provs);
  let into = UIDEV.mergeInto;
  if (!pick.some((p) => p.id === into)) into = (pick.find((p) => p.regs.includes(P.capital)) || pick.slice().sort((a, b) => b.regs.length - a.regs.length)[0] || {}).id;
  const main = P.provinces[into], others = pick.filter((p) => p.id !== into);
  const spec = main && others.length ? { op: "merge", into, pid: others[0].id, pids: others.map((p) => p.id), regs: others.flatMap((p) => p.regs), type: main.type } : null;
  const err = spec ? provSpecError(spec) : null;
  return el("div", { class: "card" },
    el("div", { class: "row between" }, el("b", { text: "เลือกหลายเขตพร้อมกัน" }), tag(`เลือก ${pick.length}/${provs.length}`, pick.length ? "gold" : "")),
    el("div", { class: "small muted", text: "ติ๊กเขตที่ต้องการ หรือ ทั้งหมด แล้วรวมเป็นเขตเดียว หรือตั้งให้ข้าหลวงสร้างอัตโนมัติ" }),
    provPickChips(provs, "เลือกเขต"),
    el("div", { class: "sec" }, el("b", { class: "small", text: "รวมเป็นเขตเดียว" }),
      pick.length >= 2 ? [el("div", { class: "small muted", text: "เขตหลัก (ชื่อและแบบการปกครองของเขตนี้จะใช้กับทั้งหมด)" }),
        pickChips({ label: "เขตหลัก", cls: "sm", value: into, onChange: (v) => { UIDEV.mergeInto = v; renderPane(); }, items: pick.map((p) => ({ v: p.id, icon: (DATA.ADMIN[p.type] || {}).icon || "🏘️", t: p.name, sub: DATA.ADMIN[p.type].name, stats: provStats(p).concat([pkStat("ภาษี", DATA.ADMIN[p.type].tax, `×${DATA.ADMIN[p.type].tax}`, true)]) })) }),
        el("div", { class: "small", text: err || (provNeedsRoll(spec) ? `รวม ${main.regs.length + spec.regs.length} พื้นที่ · ${provPreviewText({ regs: spec.regs, type: main.type })}` : `รวม ${main.regs.length + spec.regs.length} พื้นที่ · แบบเดียวกัน ไม่ต้องทอย (อิทธิพล 3)`) })]
        : el("div", { class: "small muted", text: "เลือกอย่างน้อย 2 เขต" }),
      el("button", { class: "btn sm", style: "margin-top:6px", disabled: !spec || !!err || null, onclick: () => openProvModal(spec) }, spec ? `รวม ${others.length + 1} เขตเป็น${main.name}` : "รวมเขต")),
    el("div", { class: "sec" }, el("b", { class: "small", text: "ข้าหลวงสร้างอัตโนมัติ" }), ...autoBulkPart(provs)));
}


/* ---------- v1.12: canals for a whole merged town ---------- */
function townCanalCard(p) {
  const pairs = [];
  const seen = new Set();
  p.regs.forEach((a) => canalTargets(a).forEach((b) => { const k = [a, b].sort().join("|"); if (seen.has(k)) return; seen.add(k); pairs.push([a, b]); }));
  const mine = canals().filter((c) => p.regs.includes(c.a) || p.regs.includes(c.b));
  const box = el("div", { class: "card", style: "margin-top:8px" }, el("b", { text: "ขุดคลองทั้งเมือง" }));
  if (mine.length) box.append(el("div", { class: "small", style: "color:var(--jade);margin-top:4px", text: "คลองที่มี: " + mine.map((c) => canalName(c.a, c.b) + (c.shortcut ? " (ทางลัดทะเล)" : "")).join(", ") }));
  if (!pairs.length) { box.append(el("p", { class: "small muted", text: "ไม่มีเส้นที่ขุดคลองได้จากพื้นที่ในเมืองนี้" })); return box; }
  pairs.sort((x, y) => canalShortcut(y[0], y[1]) - canalShortcut(x[0], x[1]) || canalInfo(x[0], x[1], false).cost - canalInfo(y[0], y[1], false).cost);
  if (!UIDEV.townCanal) UIDEV.townCanal = {};
  let key = UIDEV.townCanal[p.id]; if (!pairs.some((x) => x.join(">") === key)) key = UIDEV.townCanal[p.id] = pairs[0].join(">");
  const [a, to] = key.split(">");
  const free = canalInfo(a, to, false), paid = canalInfo(a, to, true);
  const go = (a, to, k) => rollModal({ eyebrow: "ขุดคลอง", title: canalName(a, to), body: `ใช้${k.tool} นานราว ${k.years} ปี ${k.dig > 1 ? `ภูมิประเทศยาก (×${k.dig}) ` : ""}${k.shortcut ? `เป็นทางลัดเดินเรือ ย่นทางทะเลราว ${k.shortcut} ช่อง การค้าทั้งประเทศ +${Math.round(Math.min(0.25, k.shortcut * 0.015) * 100)}% ` : ""}${k.joint ? "ขุดร่วมกับเพื่อนบ้าน ไมตรี +20 " : ""}`, p: k.p, costLine: `ทรัพย์ ${k.cost}${k.paid ? " (จ้างแรงงาน)" : " (เกณฑ์แรงงาน)"} · ล้มเหลว: ได้ทรัพย์คืน 40%`, onRoll: (roll) => startCanal(a, to, k.paid, roll) });
  box.append(
    pickChips({ label: "เส้นคลอง", cls: "wide", value: key, onChange: (v) => { UIDEV.townCanal[p.id] = v; renderPane(); },
      items: pairs.map(([x, y]) => { const k = canalInfo(x, y, false); return { v: x + ">" + y, icon: k.shortcut ? "🚢" : "🛶", t: `${REG[x].name} → ${REG[y].name}`, sub: `${p.regs.includes(y) ? "ในเมือง" : S.regions[y].owner !== "P" ? "ร่วมกับเพื่อนบ้าน" : "ไปเมืองอื่นของเรา"}${k.shortcut ? " · ทางลัดทะเล" : ""}`, stats: canalStats(x, y) }; }) }),
    el("div", { class: "tags", style: "margin-top:6px" }, tag(`โอกาส ${pct(free.p)}%`, free.p >= 0.5 ? "good" : "warn"), free.dig > 1 ? tag(`ขุดยาก ×${free.dig}`, "warn") : null, free.shortcut ? tag("ทางลัดทะเล", "gold") : null),
    el("div", { class: "row", style: "gap:6px;flex-wrap:wrap;margin-top:6px" },
      el("button", { class: "btn sm", disabled: !free.ok, title: free.why, onclick: () => go(a, to, free) }, free.ok ? `เกณฑ์แรงงาน · ทรัพย์ ${free.cost}` : free.why),
      el("button", { class: "btn sm ghost", disabled: !paid.ok, title: paid.why, onclick: () => go(a, to, paid) }, paid.ok ? `จ้างแรงงาน · ทรัพย์ ${paid.cost}` : `จ้าง: ${paid.why}`)));
  return box;
}

/* ---------- v1.13: provinces by culture ---------- */
function cultureCard() {
  const P = S.player, C = UIDEV.cult || (UIDEV.cult = { by: "eth", core: (provOf(P.capital) || {}).type || "monthon", other: "rat" });
  const groups = cultureGroups(C.by);
  const typeSel = (val, set, label) => adminChips(val, (v) => { set(v); renderPane(); }, label);
  const todo = groups.filter((g) => !g.already);
  const box = el("div", { class: "card", style: "margin-top:8px" },
    el("div", { class: "row between" }, el("b", { text: "จัดหัวเมืองตามวัฒนธรรม" }), tag(`${groups.length} กลุ่ม`)),
    el("div", { class: "small muted", text: "รวมพื้นที่ที่ติดกันและเป็นคนกลุ่มเดียวกันเป็นเขตเดียว แยกพื้นที่ต่างวัฒนธรรมออกจากกัน หรือปล่อยให้คนกลุ่มหนึ่งตั้งรัฐบริวารปกครองตนเอง" }),
    el("div", { class: "row", style: "gap:6px;margin:8px 0;flex-wrap:wrap" },
      el("button", { class: "btn sm" + (C.by === "eth" ? "" : " ghost"), onclick: () => { C.by = "eth"; renderPane(); } }, "ตามชาติพันธุ์"),
      el("button", { class: "btn sm" + (C.by === "fam" ? "" : " ghost"), onclick: () => { C.by = "fam"; renderPane(); } }, "ตามตระกูลภาษา")),
    el("div", {},
      el("div", { class: "small", text: "กลุ่มเดียวกับเมืองหลวง" }), typeSel(C.core, (v) => { C.core = v; }, "แบบการปกครองของกลุ่มหลัก"),
      el("div", { class: "small", text: "กลุ่มอื่น" }), typeSel(C.other, (v) => { C.other = v; }, "แบบการปกครองของกลุ่มอื่น")),
    el("button", { class: "btn sm", style: "margin-top:8px", disabled: !todo.length, onclick: () => {
      const r = organiseByCulture(C.by, C.core, C.other);
      queueToast(`จัดเขตตามวัฒนธรรม: ตั้งได้ ${r.made} · ผู้คนไม่ยอมรับ ${r.failed}${r.skipped ? ` · ข้าม ${r.skipped} (อิทธิพลไม่พอหรือเกินขนาด)` : ""}`); flushToasts(); renderAll();
    } }, todo.length ? `จัดทั้งหมด ${todo.length} กลุ่ม (ทอยชะตาทีละกลุ่ม อิทธิพลกลุ่มละ ~8)` : "จัดตามวัฒนธรรมครบแล้ว"));
  groups.forEach((g) => {
    const pv = provOf(g.regs[0]);
    box.append(el("div", { style: "padding:8px 0;border-top:1px dashed #2c251e;margin-top:6px" },
      el("div", { class: "row between" }, el("b", { text: g.name }), el("div", { class: "tags" }, g.core ? tag("กลุ่มหลัก", "gold") : null, g.already ? tag("เป็นเขตเดียวแล้ว", "good") : null)),
      el("div", { class: "small muted", text: `${g.regs.length} พื้นที่ · ประชากร ${fmtPop(g.pop)} · สัดส่วนคนกลุ่มนี้ ${pct(g.share)}% · ${g.regs.map((x) => REG[x].name).join(", ")}` }),
      el("div", { class: "row", style: "gap:6px;margin-top:6px;flex-wrap:wrap" },
        !g.already ? el("button", { class: "btn sm ghost", onclick: () => openProvModal({ op: "create", regs: g.regs.slice(), type: g.core ? C.core : C.other, name: defaultProvName(g.big) }) }, `ตั้งเป็นเขตเดียว (${DATA.ADMIN[g.core ? C.core : C.other].name})`) : null,
        !g.core ? el("button", { class: "btn sm ghost", disabled: P.influence < releaseCultureCost(g), title: "ยกพื้นที่กลุ่มนี้ให้ตั้งรัฐของตัวเอง เป็นเมืองบริวารที่ส่งบรรณาการให้เรา", onclick: () => { const r = releaseCulture(C.by, g.key, g.regs); queueToast(r.msg || r.why); flushToasts(); renderAll(); } }, `ปล่อยเป็นรัฐบริวาร · อิทธิพล ${releaseCultureCost(g)}`) : null,
        el("button", { class: "btn sm ghost", onclick: () => { UI.mapMode = "ethnic"; buildMapModes(); selectRegion(g.big); } }, "ดูบนแผนที่"))));
  });
  return box;
}


/* ---------- v1.15: expressways, high-speed rail, sea bridges ---------- */
function linkCard(regs) {
  const types = Object.keys(LINKS).filter((t) => hasTech(LINKS[t].tech) && (!LINKS[t].tech2 || hasTech(LINKS[t].tech2)));
  const built = links().filter((l) => regs.includes(l.a) || regs.includes(l.b));
  const box = el("div", { class: "card", style: "margin-top:8px" }, el("b", { text: "ทางด่วน รถไฟความเร็วสูง สะพานข้ามทะเล" }));
  if (built.length) box.append(el("div", { class: "small", style: "color:var(--jade);margin-top:4px", text: "มีแล้ว: " + built.map((l) => linkName(l.a, l.b, l.type)).join(", ") }));
  if (!types.length) { box.append(el("p", { class: "small muted", text: `ยังสร้างไม่ได้ ต้องมีวิทยาการ: ${Object.values(LINKS).map((L) => `${L.name} (${DATA.TECHS[L.tech].name})`).join(" · ")}` })); return box; }
  const opts = [];
  types.forEach((t) => regs.forEach((a) => linkTargets(a, t).forEach((b) => { if (!opts.some((o) => o.t === t && ((o.a === a && o.b === b) || (o.a === b && o.b === a)))) opts.push({ t, a, b }); })));
  if (!opts.length) { box.append(el("p", { class: "small muted", text: "ไม่มีเส้นทางใหม่ที่สร้างได้ (ทางด่วนและรถไฟต้องเชื่อมพื้นที่ของเราที่ติดกัน สะพานต้องข้ามทะเลไม่เกิน 3 ช่องไปฝั่งของเรา)" })); return box; }
  if (!UIDEV.linkSel) UIDEV.linkSel = {};
  const key0 = regs.join(","); let cur = UIDEV.linkSel[key0]; if (!opts.some((o) => `${o.t}|${o.a}|${o.b}` === cur)) cur = UIDEV.linkSel[key0] = `${opts[0].t}|${opts[0].a}|${opts[0].b}`;
  const [t, a, b] = cur.split("|"), k = linkInfo(a, b, t);
  box.append(
    el("p", { class: "small muted", text: "ลดระยะทางถึงเมืองหลวง (ความภักดีดีขึ้น) และเพิ่มการค้าทั้งสองปลาย ใช้ช่องก่อสร้างหนึ่งช่อง" }),
    pickChips({ label: "เส้นทาง", cls: "wide", value: cur, onChange: (v) => { UIDEV.linkSel[key0] = v; renderPane(); },
      items: opts.map((o) => ({ v: `${o.t}|${o.a}|${o.b}`, icon: { expressway: "🛣️", hsr: "🚄", bridge: "🌉" }[o.t] || "🛤️", t: `${REG[o.a].name} → ${REG[o.b].name}`, sub: LINKS[o.t].name, stats: (() => { const L = LINKS[o.t], k2 = linkInfo(o.a, o.b, o.t); return [pkStat("ทรัพย์", k2.cost, String(k2.cost), false), pkStat("ใช้เวลา", k2.years, `${k2.years} ปี`, false), pkStat("การค้าต่อปลาย", L.trade, `+${L.trade}`, true), pkStat("ระยะทาง", L.dist, `×${L.dist}`, false)]; })() })) }),
    el("div", { class: "tags", style: "margin-top:6px" }, tag(`${k.years} ปี`), tag(`การค้า +${LINKS[t].trade} ต่อปลาย`), tag(`ระยะทาง ×${LINKS[t].dist}`)),
    el("button", { class: "btn sm", style: "margin-top:6px", disabled: !k.ok, title: k.why, onclick: () => { const r = startLink(a, b, t); queueToast(r.msg || r.why); flushToasts(); renderAll(); } }, k.ok ? `สร้าง · ทรัพย์ ${k.cost}` : k.why));
  return box;
}

/* ---------- v1.19: automation dashboard ---------- */
function autoProjOf(p) { return p.regs.flatMap((rid) => projs(S.regions[rid]).map((pj) => ({ rid, pj }))); }
function paneAuto() {
  const P = S.player, provs = provList(), E = P.eco, gross = E && E.last ? E.last.gross : 2;
  const onB = provs.filter((p) => p.auto).length, onC = provs.filter((p) => p.autoCanal).length, onW = provs.filter((p) => p.autoWorks).length;
  const running = provs.filter((p) => p.auto || p.autoCanal || p.autoWorks);
  const busy = running.reduce((a, p) => a + autoProjOf(p).length, 0);
  const polOn = P.autoPol ? Object.values(P.autoPol.on || {}).filter(Boolean).length : 0;
  const out = [el("h2", { text: "ระบบอัตโนมัติ" })];
  out.push(autoModeCard());
  if (typeof autoEvCard === "function") out.push(autoEvCard());
  // summary
  const cap = Math.max(60, gross * 8), fund = Math.round(P.autoFund || 0);
  const resSel = pickChips({ label: "เงินสำรอง", cls: "sm", value: P.autoResYears || 4, onChange: (v) => { P.autoResYears = v; renderAll(); },
    items: [1, 2, 4, 8].map((y) => { const keep = Math.round(Math.max(15, gross * y)), free = Math.max(0, Math.round(P.treasury - keep));
      return { v: y, icon: "🏺", t: `สำรอง ${y} ปี`, sub: "ของรายได้", stats: [pkStat("กันไว้", keep, String(keep)), pkStat("ข้าหลวงใช้ได้ตอนนี้", free, String(free))] }; }) });
  out.push(el("div", { class: "card", style: running.length ? "border-color:var(--jade)" : "" },
    el("div", { class: "row between" }, el("b", { text: running.length || polOn ? "ระบบอัตโนมัติกำลังทำงาน" : "ยังไม่ได้เปิดระบบอัตโนมัติ" }), tag(running.length || polOn ? `${running.length}/${provs.length} เขต · ${polOn} งานทหาร/ทูต` : "ปิด", running.length || polOn ? "good" : "warn")),
    el("div", { class: "tags", style: "margin-top:6px" }, tag(`สร้างอัตโนมัติ ${onB} เขต`, onB ? "good" : ""), tag(`ขุดคลอง ${onC} เขต`, onC ? "good" : ""), tag(`ป้องกันภัย/วัดหลวง ${onW} เขต`, onW ? "good" : ""), tag(`วิจัยต่อเอง ${S.settings.autoResearch ? "เปิด" : "ปิด"}`, S.settings.autoResearch ? "good" : ""), tag(`กำลังสร้าง ${busy} งาน`, busy ? "gold" : "")),
    el("div", { class: "small", style: "margin-top:6px", text: `ทรัพย์ ${Math.round(P.treasury)} · เงินสำรองที่ข้าหลวงไม่แตะ ${Math.round(autoReserve())} · งบสะสมของข้าหลวง ${fund}/${Math.round(cap)}` }),
    el("div", { class: "small muted", text: "ทุกปีข้าหลวงกันเงิน 25% ของทรัพย์ส่วนที่เกินเงินสำรองไว้เป็นงบ งบที่ยังไม่พอค่างานถัดไปจะสะสมข้ามปี" }),
    resSel,
    el("div", { class: "row", style: "gap:8px;margin-top:6px;flex-wrap:wrap" },
      el("label", { class: "row small", style: "gap:6px;cursor:pointer" }, el("input", { type: "checkbox", checked: S.settings.autoResearch || null, onchange: (e) => { S.settings.autoResearch = e.target.checked; if (e.target.checked && !P.research) nextResearch(); renderAll(); } }), "วิจัยต่อเองอัตโนมัติ"))));
  out.push(...(typeof modList === "function" ? modList("autoTop") : []));
  out.push(el("h3", { text: "สิ่งก่อสร้าง คลอง และงานป้องกันภัย" }));
  out.push(autoAllCard());
  // per province
  out.push(el("h3", { text: "รายเขต" }));
  provs.slice().sort((a, b) => (b.auto || b.autoCanal || b.autoWorks ? 1 : 0) - (a.auto || a.autoCanal || a.autoWorks ? 1 : 0) || b.regs.length - a.regs.length).forEach((p) => {
    const on = !!(p.auto || p.autoCanal || p.autoWorks), st = (P.autoStat || {})[p.id] || {}, jobs = autoProjOf(p);
    const sel = focusChips(p.auto || "", (v) => { setAutoBuild(p.id, v); renderAll(); }, "แนวทาง", "ไม่สร้าง");
    const status = !on ? "ปิดอยู่" : jobs.length ? `กำลังสร้าง ${jobs.length} งาน` : st.wait || "รอรอบถัดไป";
    out.push(el("div", { class: "card", style: on ? "border-color:var(--jade)" : "" },
      el("div", { class: "row between" }, el("button", { class: "btn ghost sm", style: "padding:2px 6px", title: "ดูบนแผนที่", onclick: () => selectRegion(p.seat || p.regs[0]) }, provTitle(p)), tag(status.length > 28 ? (jobs.length ? `กำลังสร้าง ${jobs.length}` : on ? "รอ" : "ปิด") : status, jobs.length ? "good" : on ? "gold" : "")),
      el("div", { class: "small muted", text: `${p.regs.length} พื้นที่` + (st.last ? ` · ล่าสุด ${fmtYear(st.last.y)}: ${st.last.t}` : "") }),
      jobs.length ? el("div", { class: "small", style: "margin-top:4px", text: jobs.slice(0, 4).map(({ rid, pj }) => `${pj.name} (${REG[rid].name.split(/[ (-]/)[0]}, เสร็จ ${pj.done})`).join(" · ") + (jobs.length > 4 ? ` · อีก ${jobs.length - 4} งาน` : "") }) : null,
      on && !jobs.length && st.wait ? el("div", { class: "small", style: "margin-top:4px;color:var(--gold)", text: st.wait }) : null,
      sel,
      el("div", { class: "row", style: "gap:8px;margin-top:2px;flex-wrap:wrap" },
        autoExtraToggles((k, v) => { setAutoExtra(p.id, k, v); renderAll(); }, !!p.autoCanal, !!p.autoWorks))));
  });
  // history
  const H = (P.autoHist || []).slice(-12).reverse();
  out.push(el("h3", { text: "สิ่งที่ข้าหลวงทำล่าสุด" }));
  out.push(H.length ? el("div", { class: "card" }, H.map((h) => el("div", { class: "small", text: `${fmtYear(h.y)} · ${h.t}` }))) : el("p", { class: "small muted", text: "ยังไม่มี เปิดระบบอัตโนมัติที่เขตใดเขตหนึ่งก่อน" }));
  return out;
}

/* v1.26: always vs one round at a time */
function autoModeCard() {
  const once = autoModeOnce();
  return el("div", { class: "card", style: "border-color:var(--gold-dim)" },
    el("b", { text: "โหมดอัตโนมัติ" }),
    pickChips({ label: "โหมดอัตโนมัติ", cls: "wide", value: once ? "once" : "always", onChange: (v) => { S.settings.autoMode = v; log(v === "once" ? "ตั้งระบบอัตโนมัติเป็นทีละรอบ" : "ตั้งระบบอัตโนมัติให้ทำงานตลอด", "info"); renderAll(); },
      items: [{ v: "always", icon: "🔁", t: "ทำงานตลอด", sub: "ทุกปี ข้าหลวงทำงานที่เปิดไว้เอง" }, { v: "once", icon: "☝️", t: "ทีละรอบ", sub: "ทำเฉพาะตอนกดปุ่มด้านล่าง" }] }),
    el("button", { class: "btn", style: "width:100%;margin-top:4px", onclick: () => { const n = autoRunOnce(); queueToast(n ? `ทำให้ 1 รอบ: ${n} งาน` : "รอบนี้ไม่มีอะไรทำได้ (ยังไม่ได้เปิดระบบ เงินไม่พอ หรือช่องเต็ม)"); flushToasts(); renderAll(); } }, "▶ สั่งทำ 1 รอบ"),
    el("div", { class: "small muted", style: "margin-top:4px", text: once ? "ระบบที่เปิดไว้ด้านล่าง (สร้าง คลอง วิจัยต่อเอง ทหาร การทูต) จะหยุดรอ จนกว่าจะกด ทำให้ 1 รอบ แต่ละรอบใช้เงินส่วนที่เกินเงินสำรองได้ทั้งหมด" : "ระบบที่เปิดไว้ทำงานเองทุกปี กด ทำให้ 1 รอบ เพื่อสั่งให้ทำทันทีอีกรอบ (ใช้เงินส่วนที่เกินเงินสำรองได้ทั้งหมด)" }));
}
function autoStatusTag(p) {
  const on = !!(p.auto || p.autoCanal || p.autoWorks), n = autoProjOf(p).length;
  return on ? tag(n ? `⚙ ทำงานอยู่ · สร้าง ${n} งาน` : "⚙ ทำงานอยู่ · รอ", n ? "good" : "gold") : tag("ปิด");
}
function autoStatusLine(p) {
  const on = !!(p.auto || p.autoCanal || p.autoWorks); if (!on) return null;
  const st = (S.player.autoStat || {})[p.id] || {}, jobs = autoProjOf(p);
  const t = jobs.length ? "กำลังสร้าง: " + jobs.slice(0, 3).map(({ rid, pj }) => `${pj.name} (เสร็จ ${pj.done})`).join(" · ") + (jobs.length > 3 ? ` · อีก ${jobs.length - 3}` : "") : st.wait || "รอรอบถัดไป";
  return el("div", { class: "small", style: `margin-top:4px;color:${jobs.length ? "var(--jade)" : "var(--gold)"}`, text: t });
}

/* ---------- v1.22: splitting a province made easy ---------- */
function provSplitToggle(p) {
  if (!UIDEV.splitOpen) UIDEV.splitOpen = {};
  const open = !!UIDEV.splitOpen[p.id];
  return el("button", { class: "btn sm" + (open ? "" : " ghost"), style: "margin-top:8px;width:100%", onclick: () => { UIDEV.splitOpen[p.id] = !open; renderPane(); } },
    open ? "ปิดแผงแยกเขต" : `แยกเขตนี้… (${p.regs.length} พื้นที่${p.parts && p.parts.length > 1 ? ` · รวมมาจาก ${p.parts.length} เขต` : ""})`);
}
function provSplitPanel(p) {
  const P = S.player;
  if (!UIDEV.splitSel) UIDEV.splitSel = {};
  const sel = (UIDEV.splitSel[p.id] = (UIDEV.splitSel[p.id] || []).filter((id) => p.regs.includes(id)));
  const done = (r) => { queueToast(r.msg || r.why); flushToasts(); if (r.ok) { UIDEV.splitSel[p.id] = []; if (!P.provinces[p.id] || P.provinces[p.id].regs.length < 2) UIDEV.splitOpen[p.id] = false; } renderAll(); };
  const low = P.influence < SPLIT_INF, cost = `อิทธิพล ${SPLIT_INF} · ไม่ต้องทอย`;
  const box = el("div", { class: "card", style: "margin-top:8px;border-color:var(--gold-dim)" });
  // 1. undo merges
  const partsV = provPartsView(p);
  if (partsV.length > 1) {
    box.append(el("b", { class: "small", text: "แยกกลับเป็นเขตเดิมก่อนรวม" }),
      partsV[0].legacy ? el("div", { class: "small muted", text: "เขตนี้รวมไว้ก่อนที่เกมจะจำประวัติการรวม จึงแยกกลับได้ทีละเมืองเดิม" }) : null,
      el("div", { style: "display:grid;gap:4px;margin:6px 0 10px" }, partsV.map((part, i) => {
        const left = part.regs.filter((id) => p.regs.includes(id)); if (!left.length) return null;
        return el("div", { class: "row between small", style: "gap:6px" },
          el("span", { text: part.legacy ? `${DATA.ADMIN[part.type] ? DATA.ADMIN[part.type].name : ""}${part.name}${part.seat === p.seat ? " (ที่ตั้งเขต)" : ""}` : `${DATA.ADMIN[part.type] ? DATA.ADMIN[part.type].name : ""}${part.name} · ${left.length} พื้นที่ (รวมเมื่อ ${fmtYear(part.y)})` }),
          el("button", { class: "btn sm ghost", style: "white-space:nowrap;flex:none", disabled: low || left.length >= p.regs.length || (part.legacy && part.seat === p.seat) || null, onclick: () => done(unmergePart(p.id, i)) }, "แยกกลับ"));
      })));
  }
  // 2. pick regions
  box.append(el("b", { class: "small", text: "เลือกพื้นที่ที่จะแยกออก" }),
    el("div", { class: "row", style: "gap:6px;margin:4px 0;flex-wrap:wrap" },
      el("button", { class: "btn sm ghost", onclick: () => { UIDEV.splitSel[p.id] = p.regs.filter((id) => id !== p.seat); renderPane(); } }, "เลือกทั้งหมด (ยกเว้นที่ตั้ง)"),
      el("button", { class: "btn sm ghost", onclick: () => { UIDEV.splitSel[p.id] = []; renderPane(); } }, "ล้าง")),
    el("div", { style: "display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:2px 8px;margin:4px 0" }, p.regs.map((id) => el("label", { class: "row small", style: "gap:6px;cursor:pointer" },
      el("input", { type: "checkbox", checked: sel.includes(id) || null, onchange: (e) => { const a = UIDEV.splitSel[p.id]; if (e.target.checked) { if (!a.includes(id)) a.push(id); } else UIDEV.splitSel[p.id] = a.filter((x) => x !== id); renderPane(); } }),
      `${REG[id].name}${id === p.seat ? " (ที่ตั้ง)" : ""}`))),
    el("div", { class: "row", style: "gap:6px;flex-wrap:wrap;margin-top:6px" },
      el("button", { class: "btn sm", disabled: low || !sel.length || null, title: cost, onclick: () => done(splitRegions(p.id, sel, true)) }, sel.length > 1 ? `แยก ${sel.length} พื้นที่เป็นเขตใหม่ 1 เขต` : "แยกพื้นที่ที่เลือก"),
      sel.length > 1 ? el("button", { class: "btn sm ghost", disabled: low || null, title: cost, onclick: () => done(splitRegions(p.id, sel, false)) }, `แยกเป็นเมืองเดี่ยว ${sel.length} เมือง`) : null));
  // 3. one-click options
  const cg = provCultureSplit(p.id, "eth"), others = cg.filter((x) => !x.core);
  box.append(el("b", { class: "small", style: "display:block;margin-top:10px", text: "แยกทั้งเขตในคลิกเดียว" }),
    el("div", { class: "row", style: "gap:6px;flex-wrap:wrap;margin-top:4px" },
      others.length ? el("button", { class: "btn sm ghost", disabled: low || null, title: others.map((x) => `${x.name}: ${x.regs.map((id) => REG[id].name.split(/[ (-]/)[0]).join(", ")}`).join(" · "), onclick: () => done(splitByCulture(p.id, "eth")) }, `แยกตามชาติพันธุ์ (${others.length + 1} กลุ่ม)`) : null,
      el("button", { class: "btn sm ghost", disabled: low || null, onclick: () => done(dissolveProvince(p.id)) }, `ยุบเขต: แยกทุกพื้นที่เป็นเมืองเดี่ยว (${p.regs.length})`)),
    el("div", { class: "small muted", style: "margin-top:6px", text: `ทุกแบบใช้${cost} · สิ่งก่อสร้าง ภักดี และงานที่กำลังสร้างอยู่กับพื้นที่เดิม ไม่หายไป${low ? " · ตอนนี้อิทธิพลไม่พอ" : ""}` }));
  return box;
}
