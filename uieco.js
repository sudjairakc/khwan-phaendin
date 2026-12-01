"use strict";
/* ============================================================
 * แท็บเศรษฐกิจ (v1.2)
 * ============================================================ */
const f1 = (v) => (Math.abs(v) >= 100 ? Math.round(v).toLocaleString("en-US") : (Math.round(v * 10) / 10).toString());

function taxNote(t) {
  const p = t - TAX_BASE;
  if (p >= 25) return "หนักมาก: ชาวนาไม่พอใจ เมืองไกลแข็งข้อ เสถียรภาพลดชัด";
  if (p > 8) return "หนัก: รายได้มากขึ้น แต่ชาวนาและผู้อาวุโสไม่พอใจ ความภักดีหัวเมืองค่อยๆ ลด";
  if (p >= -5) return "ตามธรรมเนียม";
  return "เบา: ผู้คนพอใจ บ้านเมืองสงบขึ้น แต่คลังได้น้อย";
}

function paneEco() {
  const P = S.player, E = eco(), B = E.last;
  const out = [el("h2", { text: "เศรษฐกิจและการคลัง" })];
  // --- budget ---
  if (B) {
    const row = (k, v, cls) => el("div", { class: "row between", style: "padding:2px 0" }, el("span", { class: "small", text: k }), el("span", { class: "num small " + (cls || ""), text: (v > 0 ? "+" : "") + f1(v) }));
    out.push(el("div", { class: "card" },
      el("div", { class: "row between" }, el("b", { text: "งบประมาณต่อปี" }), el("b", { class: "num", style: `color:var(${B.net >= 0 ? "--jade" : "--vermilion"})`, text: (B.net >= 0 ? "+" : "") + f1(B.net) })),
      el("div", { class: "small muted", style: "margin:4px 0 2px" , text: "รายรับ" }),
      row(`ภาษีจากผลผลิต (อัตรา ${E.tax}%)`, B.tax), row("ด่านและภาษีการค้า", B.trade), row("ส่งออกสินค้า", B.goods), B.tribute ? row("บรรณาการจากเมืองขึ้น", B.tribute) : null,
      el("div", { class: "small muted", style: "margin:6px 0 2px", text: "รายจ่าย" }),
      B.tributeOut ? row("ส่งบรรณาการ", -B.tributeOut) : null, row("ค่าบำรุงสิ่งก่อสร้าง", -B.upkeep), B.interest ? row("ดอกเบี้ย", -B.interest) : null, row("ของเสื่อมและรั่วไหล (0.6% ของคลัง)", -B.decay)));
  }
  // --- tax ---
  const lab = el("b", { class: "num", text: `${E.tax}%` }), note = el("div", { class: "small muted", text: taxNote(E.tax) });
  const rng = el("input", { type: "range", min: TAX_MIN, max: TAX_MAX, step: 1, value: E.tax, style: "width:100%", "aria-label": "อัตราภาษี",
    oninput: (e) => { lab.textContent = `${e.target.value}%`; note.textContent = T(taxNote(+e.target.value)); },
    onchange: (e) => { setTax(+e.target.value); renderAll(); } });
  out.push(el("h3", { text: "อัตราภาษี" }), el("div", { class: "card" }, el("div", { class: "row between" }, el("span", { text: "เก็บจากผลผลิต" }), lab), rng, note,
    el("div", { class: "small muted", text: `ตัวคูณรายได้ ×${(Math.round(taxMult() * 100) / 100)} · ธรรมเนียม 20% · เสถียรภาพ ${signed(ecoStabT(), 1)}` })));
  // --- trade policy ---
  out.push(el("h3", { text: "นโยบายการค้า" }));
  out.push(el("div", { class: "list" }, Object.entries(TRADE_POLICY).map(([id, T]) => {
    const on = E.policy === id, lock = T.req && T.req.central && P.central < T.req.central;
    return el("div", { class: "card", style: on ? "border-color:var(--gold)" : "" },
      el("div", { class: "row between" }, el("b", { text: T.name }), on ? tag("ใช้อยู่", "gold") : el("button", { class: "btn sm", disabled: lock, title: lock ? `ต้องรวมศูนย์ ≥ ${T.req.central}` : "", onclick: () => { const r = setTradePolicy(id); if (!r.ok) queueToast(r.why); flushToasts(); renderAll(); } }, lock ? "รวมศูนย์ไม่พอ" : "เปลี่ยน")),
      el("div", { class: "small muted", text: T.desc }));
  })));
  // --- goods ---
  const goods = ecoGoods(), gk = Object.keys(goods);
  out.push(el("h3", { text: "สินค้าส่งออก" }));
  out.push(gk.length ? el("div", { class: "tags" }, gk.map((g) => {
    const buyers = Object.keys(PARTNERS).filter((id) => partnerOpen(id) && PARTNERS[id].buys.includes(g)).map((id) => PARTNERS[id].name);
    const sh = priceShock(g);
    return el("span", { class: "tag" + (buyers.length ? " good" : ""), title: buyers.length ? "ผู้ซื้อ: " + buyers.join(", ") : "ยังไม่มีคู่ค้าที่ต้องการ" }, `${GOODS[g].name} ×${goods[g]}${sh !== 1 ? (sh > 1 ? " ↑" : " ↓") : ""}`);
  })) : el("p", { class: "small muted", text: "ยังไม่มีสินค้าที่ขายต่างแดนได้ ขยายไปยังพื้นที่ที่มีทรัพยากร หรือพัฒนาเกษตร อุตสาหกรรม การท่องเที่ยว" }));
  out.push(el("p", { class: "small muted", text: "เส้นทอง = มีคู่ค้าต้องการ · ราคาโลกขึ้นลงตามเหตุการณ์ · คู่ค้าแต่ละรายเพิ่มรายได้ได้สูงสุดราว 15% ของภาษีผลผลิตฐาน" }));
  // --- partners ---
  out.push(el("h3", { text: "คู่ค้า" }));
  out.push(el("div", { class: "list" }, Object.entries(PARTNERS).map(([id, T]) => {
    const known = partnerKnown(id), open = partnerOpen(id), inc = partnerIncome(id);
    const wants = T.buys.filter((g) => goods[g]).map((g) => GOODS[g].name);
    return el("div", { class: "row between", style: "padding:6px 0;border-bottom:1px dashed #2c251e;align-items:flex-start" },
      el("div", { style: "min-width:0" }, el("div", {}, el("span", { text: T.name }), el("span", { class: "small muted", text: known ? (open ? ` · ${f1(inc)}/ปี` : " · ปิดการค้า") : S.year < T.from ? ` · ติดต่อได้ราว ${fmtYear(T.from)}` : " · ยังไม่ได้ติดต่อ" })),
        el("div", { class: "small muted", text: wants.length ? "ซื้อของเรา: " + wants.join(", ") : "ต้องการ: " + T.buys.slice(0, 5).map((g) => GOODS[g].name).join(", ") })),
      known ? el("button", { class: "btn ghost sm", onclick: () => { togglePartner(id); renderAll(); } }, open ? "ปิดการค้า" : "เปิดการค้า") : el("span"));
  })));
  // --- spending ---
  const gi = grantInfo(), mi = meritInfo();
  out.push(el("h3", { text: "ใช้ทรัพย์และอิทธิพล" }), el("div", { class: "list" },
    el("div", { class: "row between", style: "padding:5px 0;border-bottom:1px dashed #2c251e" }, el("div", {}, el("div", { text: "ทุนวิจัย" }), el("div", { class: "small muted", text: `ใช้ 25% ของคลัง (${f1(gi.spend)}) ได้ความรู้ ${f1(gi.k)} ทุก 10 ปี` })), el("button", { class: "btn ghost sm", disabled: !gi.ok, title: gi.why, onclick: () => { const r = researchGrant(); queueToast(r.msg || r.why); flushToasts(); renderAll(); } }, gi.ok ? "ให้ทุน" : gi.why)),
    el("div", { class: "row between", style: "padding:5px 0;border-bottom:1px dashed #2c251e" }, el("div", {}, el("div", { text: "งานบุญใหญ่" }), el("div", { class: "small muted", text: `ใช้ 20% ของคลัง (${f1(mi.spend)}) ชอบธรรม เสถียรภาพ กลมเกลียว และความภักดีเพิ่ม ทุก 15 ปี` })), el("button", { class: "btn ghost sm", disabled: !mi.ok, title: mi.why, onclick: () => { const r = greatMerit(); queueToast(r.msg || r.why); flushToasts(); renderAll(); } }, mi.ok ? "จัดงาน" : mi.why)),
    el("div", { class: "row between", style: "padding:5px 0;border-bottom:1px dashed #2c251e" }, el("div", {}, el("div", { text: "สะสมบุญข้ามกาลเวลา" }), el("div", { class: "small muted", text: "อิทธิพลขวัญ 50 → แต้มกาลเวลา 1 (ใช้ในร้านอนาคต)" })), el("button", { class: "btn ghost sm", disabled: P.influence < 60, onclick: () => { const r = storeMerit(); queueToast(r.msg || r.why); flushToasts(); renderAll(); } }, "แลก"))));
  // --- loans ---
  out.push(el("h3", { text: "หนี้และเงินกู้" }));
  if (E.arrears > 0) out.push(el("div", { class: "card small", style: "border-color:var(--vermilion)", text: `ค้างชำระดอกเบี้ย ${f1(E.arrears)} ปี ถ้าถึง 3 ปีเจ้าหนี้จะทวง` }));
  if (E.loans.length) out.push(el("div", { class: "list" }, E.loans.map((l, i) => el("div", { class: "row between", style: "padding:5px 0;border-bottom:1px dashed #2c251e" },
    el("span", { class: "small", text: `${LENDERS[l.lender].name} · ${f1(l.amount)} · ดอกเบี้ย ${Math.round(l.rate * 100)}% (${f1(l.amount * l.rate)}/ปี) · กู้ ${fmtYear(l.y)}` }),
    el("button", { class: "btn ghost sm", disabled: P.treasury < 1, onclick: () => { const r = repayLoan(i); queueToast(r.msg || r.why); flushToasts(); renderAll(); } }, P.treasury >= l.amount ? "ใช้คืนทั้งหมด" : "ใช้คืนเท่าที่มี")))));
  else out.push(el("p", { class: "small muted", text: "ไม่มีหนี้" }));
  const lenders = Object.keys(LENDERS).map(lenderInfo).filter(Boolean);
  out.push(el("div", { class: "list", style: "margin-top:6px" }, lenders.map((k) => el("div", { style: "padding:6px 0;border-bottom:1px dashed #2c251e" },
    el("div", {}, el("span", { text: k.name }), el("span", { class: "small muted", text: ` · ดอกเบี้ย ${Math.round(k.rate * 100)}%/ปี · กู้ได้อีก ${f1(k.room)}` })),
    k.L.colonial ? el("div", { class: "small", style: "color:var(--gold)", text: "ถ้าเบี้ยวหนี้ ชาติตะวันตกจะใช้เป็นข้ออ้างกดดัน" }) : k.L.austerity ? el("div", { class: "small muted", text: "ดอกเบี้ยต่ำ แต่ถ้าผิดนัดจะถูกบังคับรัดเข็มขัด" }) : null,
    el("div", { class: "row", style: "gap:6px;margin-top:4px;flex-wrap:wrap" }, k.ok ? [0.25, 0.5, 1].map((f) => { const a = Math.max(1, Math.round(k.room * f)); return el("button", { class: "btn ghost sm", onclick: () => { const r = takeLoan(k.id, a); queueToast(r.msg || r.why); flushToasts(); renderAll(); } }, `กู้ ${f1(a)}`); }) : el("span", { class: "small muted", text: k.why }))))));
  // --- world ---
  const shocks = activeShocks();
  out.push(el("h3", { text: "โลกนอกแผนที่" }));
  const PO = Object.keys(POSTS).map((id) => [id, postInfo(id)]).filter(([, k]) => k);
  if (PO.length) out.push(el("div", { class: "card" }, el("b", { text: "สถานีการค้าโพ้นทะเล" }),
    el("div", { class: "small muted", text: "ส่งกองเรือไปตั้งสถานีการค้า เปิดตลาดของคู่ค้านั้นกว้างขึ้น (แอฟริกาและอเมริกาส่งทองและเงินเข้าคลังโดยตรง)" }),
    PO.map(([id, k]) => el("div", { class: "row between", style: "padding:5px 0;border-bottom:1px dashed #2c251e" },
      el("span", { class: "small", text: `${k.T.name}${posts()[id] ? ` · ตั้งเมื่อ ${fmtYear(posts()[id])}` : ""}` }),
      posts()[id] ? tag("มีแล้ว", "good") : el("button", { class: "btn sm ghost", disabled: !k.ok, title: k.why, onclick: () => { const r = foundPost(id); queueToast(r.msg || r.why); flushToasts(); renderAll(); } }, k.ok ? `ตั้ง · ทรัพย์ ${k.cost}` : k.why)))));
  if (shocks.length) out.push(el("div", { class: "card small", style: "border-color:var(--gold-dim)" }, el("b", { text: "ตลาดโลกตอนนี้: " }), shocks.map((s) => s.name).join(" · ")));
  out.push(el("div", { class: "list" }, WORLD.map((w) => {
    const pid = PARTNERS[w.id] ? w.id : null;
    return el("div", { style: "padding:6px 0;border-bottom:1px dashed #2c251e" },
      el("div", {}, el("b", { text: w.name }), pid ? el("span", { class: "small muted", text: partnerKnown(pid) ? (partnerOpen(pid) ? " · ค้าขายกันอยู่" : " · ปิดการค้า") : " · ยังไม่ได้ติดต่อ" }) : null),
      el("div", { class: "small", text: worldEra(w) }));
  })));
  // --- history ---
  if (E.hist.length > 1) {
    const h = E.hist.slice(-8);
    out.push(el("h3", { text: "ย้อนหลัง" }), el("div", { class: "small muted" }, h.map((x) => el("div", { text: `${fmtYear(x.y)} · รายรับ ${f1(x.g)} · สุทธิ ${f1(x.n)} · ส่งออก ${f1(x.goods)}${x.debt ? ` · หนี้ ${f1(x.debt)}` : ""}` }))));
  }
  return out;
}
