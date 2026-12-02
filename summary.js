/* ขวัญแผ่นดิน — end the game on demand, an end-of-game summary, a shareable image card.
 * Loaded after ui.js. Works on GitHub Pages (plain download + Web Share) and inside claude.ai (downloads capability). */
"use strict";

/* ---------- numbers for the summary ---------- */
function sumData() {
  const P = S.player, d = derived(), H = S.history || [];
  const peakReg = Math.max(d.nReg, ...H.map((h) => h.regions || 0));
  const peakPop = Math.max(d.pop, ...H.map((h) => h.pop || 0));
  const start = H.length ? H[0].y : S.year;
  const D = typeof dyn === "function" ? dyn() : null;
  const rulers = D ? (D.past || []).length + 1 : 1;
  const overseas = typeof wld_owned === "function" ? wld_owned().length : 0;
  const space = typeof spcTier === "function" && typeof SPC_TIERS !== "undefined" ? SPC_TIERS[spcTier()] : "";
  const twists = S.chaos && Array.isArray(S.chaos.tw) ? S.chaos.tw.filter((t) => t.done).length : 0;
  const wars = S.log.filter((l) => /ทำสัญญาสันติภาพ|ชนะสงคราม|จบลง/.test(l.t) && l.k !== "world").length;
  const vassals = Object.values(S.polities).filter((p) => p.alive && p.tributeTo === "P").length;
  const civ = typeof civProgress === "function" ? civProgress() : Math.round(P.techs.length / Object.keys(DATA.TECHS).length * 100);
  const score = Math.round(peakReg * 40 + d.nReg * 60 + Math.log10(Math.max(10, d.pop)) * 120 + civ * 12 + (P.quests || []).length * 30
    + S.divergences.length * 8 + overseas * 60 + vassals * 25 + (P.solar || 0) * 4 + (S.gameOver ? -300 : 0) + (typeof orgPts === "function" ? orgPts() : 0) + (typeof pthPts === "function" ? pthPts() : 0));
  return { P, d, start, end: S.year, years: S.year - start, peakReg, peakPop, regions: d.nReg, pop: d.pop, civ, techs: P.techs.length,
    techTotal: Object.keys(DATA.TECHS).length, rulers, overseas, space, twists, wars, vassals, quests: (P.quests || []).length,
    divs: S.divergences.length, religion: P.religion ? P.religion.name : "", gov: typeof govOpt === "function" && P.gov ? govOpt("source", P.gov.source).name : "",
    seed: S.seed, lost: !!S.gameOver, score, route: typeof orgName === "function" ? orgName() : "", path: typeof pthName === "function" ? pthName() : "", title: sumTitle(d, peakReg, overseas, civ, vassals) };
}
/* an epithet the realm earned */
function sumTitle(d, peakReg, overseas, civ, vassals) {
  const P = S.player;
  if (S.gameOver) return "แผ่นดินที่ล่มสลาย";
  if ((P.solar || 0) >= 100) return "อารยธรรมแห่งดวงดาว";
  if (overseas >= 10) return "จักรวรรดิที่ดวงอาทิตย์ไม่เคยตก";
  if (d.nReg >= 60) return "จักรวรรดิแห่งเอเชีย";
  if (d.nReg >= 30) return "มหาอำนาจแห่งอุษาคเนย์";
  if (civ >= 100) return "ดินแดนแห่งปัญญา";
  if (vassals >= 6) return "ราชาเหนือราชา";
  if (P.tributeTo) return "รัฐบริวารผู้อดทน";
  if (d.nReg <= 2 && S.year >= 1900) return "รัฐเล็กที่ไม่เคยล้ม";
  if (peakReg >= 20 && d.nReg < peakReg / 2) return "อาณาจักรที่เคยยิ่งใหญ่";
  if (P.wisdom >= 85) return "บ้านเมืองแห่งผู้รู้";
  return "แผ่นดินที่ยืนหยัด";
}
function sumHighlights(n) {
  const out = [];
  const tw = S.chaos && Array.isArray(S.chaos.tw) ? S.chaos.tw.filter((t) => t.done) : [];
  S.divergences.slice().reverse().forEach((x) => { if (out.length < n && !/^—/.test(x.t)) out.push(`${fmtYear(x.y)} · ${x.t}`); });
  if (out.length < n && tw.length) out.push(`โลกนี้ต่างจากประวัติศาสตร์จริง ${tw.length} เรื่อง`);
  return out.reverse().slice(-n);
}
function sumShareText(D) {
  return `ขวัญแผ่นดิน · ${D.title}\n${S.nation} ${fmtYear(D.start)} – ${fmtYear(D.end)}\n`
    + `ดินแดน ${D.regions} (สูงสุด ${D.peakReg}) · ประชากร ${fmtPop(D.pop)} · วิทยาการ ${D.civ}%${D.overseas ? ` · โพ้นทะเล ${D.overseas}` : ""}\n`
    + `${D.route ? `${D.route} · ` : ""}${D.path ? `${D.path} · ` : ""}คะแนน ${D.score.toLocaleString("th-TH")} · seed ${D.seed}\n#ขวัญแผ่นดิน #ประวัติศาสตร์ทางเลือก`;
}

/* ---------- the image card (1080 × 1350, fits feeds) ---------- */
function sumWrap(c, text, maxW) {
  const words = String(text).split(/(\s+)/), lines = []; let cur = "";
  const pushWord = (w) => {
    if (c.measureText(cur + w).width <= maxW) { cur += w; return; }
    if (cur.trim()) lines.push(cur.trim());
    cur = "";
    // Thai has no spaces between words: break long runs by characters
    let chunk = ""; for (const ch of w) { if (c.measureText(chunk + ch).width > maxW) { lines.push(chunk); chunk = ""; } chunk += ch; } cur = chunk;
  };
  words.forEach(pushWord); if (cur.trim()) lines.push(cur.trim());
  return lines;
}
function sumMapSnapshot() {
  // redraw the live map at a view that shows the whole realm, copy it, then restore the player's view
  const cv = $("#map"); if (!cv) return null;
  const keep = { view: UI.view, z: NAV.z, tx: NAV.tx, ty: NAV.ty, sel: UI.selected, hover: UI.hover };
  const far = playerRegions().some((r) => REG[r.id].lat > 29 || REG[r.id].lon > 131);
  UI.view = typeof wld_owned === "function" && wld_owned().length ? "world" : far ? "asia" : "sea";
  NAV.z = 1; NAV.tx = 0; NAV.ty = 0; UI.selected = null; UI.hover = null;
  let snap = null;
  let focus = null;
  try {
    drawMap(); snap = document.createElement("canvas"); snap.width = cv.width; snap.height = cv.height; snap.getContext("2d").drawImage(cv, 0, 0);
    // where our land sits on that drawing (canvas pixels), so the card can centre on it
    const g = UI.geom, k = cv.width / Math.max(1, cv.clientWidth); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    playerRegions().forEach((r) => (MAP.regionCells[r.id] || []).forEach(([rr, cc]) => { const x = g.ox + cc * g.cs, y = g.oy + rr * g.cs; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + g.cs); y1 = Math.max(y1, y + g.cs); }));
    if (x1 > x0) focus = { x: (x0 + x1) / 2 * k, y: (y0 + y1) / 2 * k, w: (x1 - x0) * k, h: (y1 - y0) * k };
  } catch (e) { snap = null; }
  if (snap) snap.focus = focus;
  Object.assign(UI, { view: keep.view, selected: keep.sel, hover: keep.hover }); Object.assign(NAV, { z: keep.z, tx: keep.tx, ty: keep.ty });
  drawMap();
  return snap;
}
function sumSpark(c, x, y, w, h, vals, color) {
  if (vals.length < 2) return;
  const mx = Math.max(...vals), mn = Math.min(...vals), sp = mx - mn || 1;
  c.beginPath(); vals.forEach((v, i) => { const px = x + (i / (vals.length - 1)) * w, py = y + h - ((v - mn) / sp) * h; if (i) c.lineTo(px, py); else c.moveTo(px, py); });
  c.strokeStyle = color; c.lineWidth = 3; c.stroke();
}
async function sumRenderCard(D, epilogue) {
  try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (e) { /* fonts optional */ }
  const W = 1080, Hh = 1350, cv = document.createElement("canvas"); cv.width = W; cv.height = Hh;
  const c = cv.getContext("2d"), gold = "#d6ab52", paper = "#f3e7cf", muted = "#b9ab90", head = "Taviraj, 'Noto Serif Thai', serif", body = "'IBM Plex Sans Thai', 'Noto Sans Thai', sans-serif";
  const g = c.createLinearGradient(0, 0, 0, Hh); g.addColorStop(0, "#1d1712"); g.addColorStop(1, "#0f0c0a"); c.fillStyle = g; c.fillRect(0, 0, W, Hh);
  c.strokeStyle = "rgba(214,171,82,.55)"; c.lineWidth = 3; c.strokeRect(28, 28, W - 56, Hh - 56); c.lineWidth = 1; c.strokeRect(40, 40, W - 80, Hh - 80);
  c.textAlign = "center"; c.textBaseline = "alphabetic";
  c.fillStyle = gold; c.font = `600 34px ${head}`; c.fillText(T("ขวัญแผ่นดิน"), W / 2, 104);
  c.fillStyle = muted; c.font = `24px ${body}`; c.fillText(T(D.lost ? "บันทึกแผ่นดินที่ล่มสลาย" : "บันทึกเมื่อสิ้นสุดการเดินทาง"), W / 2, 142);
  c.fillStyle = paper; c.font = `600 64px ${head}`; c.fillText(S.nation.slice(0, 24), W / 2, 224);
  c.fillStyle = gold; c.font = `600 38px ${head}`; c.fillText(`“${T(D.title)}”`, W / 2, 282);
  c.fillStyle = muted; c.font = `26px ${body}`; c.fillText(`${T(fmtYear(D.start))} – ${T(fmtYear(D.end))} · ${D.years.toLocaleString("th-TH")} ${T("ปี")}`, W / 2, 326);
  // map
  const snap = sumMapSnapshot(), mx = 70, my = 356, mw = W - 140, mh = 430;
  c.fillStyle = "#0f1924"; c.fillRect(mx, my, mw, mh);
  if (snap) {
    // crop around our land: zoom so the realm fills about 60% of the frame, never past the drawing
    const f = snap.focus, base = Math.max(mw / snap.width, mh / snap.height);
    const want = f ? Math.min(mw * 0.45 / Math.max(f.w, 1), mh * 0.45 / Math.max(f.h, 1)) : base;
    const sc = Math.max(base, Math.min(want, base * 1.6)), sw = mw / sc, sh = mh / sc;
    const cx = f ? f.x : snap.width / 2, cy = f ? f.y : snap.height / 2;
    const sx = Math.min(Math.max(0, cx - sw / 2), Math.max(0, snap.width - sw)), sy = Math.min(Math.max(0, cy - sh / 2), Math.max(0, snap.height - sh));
    c.save(); c.beginPath(); c.rect(mx, my, mw, mh); c.clip();
    c.drawImage(snap, sx, sy, sw, sh, mx, my, mw, mh); c.restore();
  }
  c.strokeStyle = "rgba(214,171,82,.6)"; c.lineWidth = 2; c.strokeRect(mx, my, mw, mh);
  // stats
  const stats = [["ดินแดน", `${D.regions}`, `สูงสุด ${D.peakReg}`], ["ประชากร", fmtPop(D.pop), `สูงสุด ${fmtPop(D.peakPop)}`], ["วิทยาการ", `${D.civ}%`, `${D.techs}/${D.techTotal}`],
    ["คะแนน", D.score.toLocaleString("th-TH"), `seed ${D.seed}`], ["ผู้นำ", `${D.rulers}`, "รุ่น"], ["จุดแยกประวัติศาสตร์", `${D.divs}`, D.twists ? `โลกแปลก ${D.twists}` : ""],
    D.overseas ? ["โพ้นทะเล", `${D.overseas}`, "ดินแดน"] : ["เมืองขึ้น", `${D.vassals}`, "รัฐ"], ["เควส", `${D.quests}`, "สำเร็จ"]];
  const gx = 70, gy = 812, cw = (W - 140) / 4, chh = 118;
  stats.forEach(([k, v, sub], i) => {
    const x = gx + (i % 4) * cw, y = gy + Math.floor(i / 4) * (chh + 12);
    c.fillStyle = "rgba(214,171,82,.08)"; c.fillRect(x + 6, y, cw - 12, chh); c.strokeStyle = "rgba(214,171,82,.35)"; c.lineWidth = 1; c.strokeRect(x + 6, y, cw - 12, chh);
    c.fillStyle = muted; c.font = `22px ${body}`; c.fillText(T(k), x + cw / 2, y + 34);
    c.fillStyle = paper; c.font = `600 40px ${body}`; c.fillText(String(v), x + cw / 2, y + 80);
    c.fillStyle = muted; c.font = `19px ${body}`; c.fillText(T(sub), x + cw / 2, y + 106);
  });
  // growth line
  const Hs = S.history || [];
  if (Hs.length > 3) { c.fillStyle = muted; c.font = `20px ${body}`; c.textAlign = "left"; c.fillText(T("ดินแดนตลอดเส้นทาง"), 76, 1092); sumSpark(c, 76, 1102, W - 152, 46, Hs.map((h) => h.regions || 0), gold); c.textAlign = "center"; }
  // highlights or the epilogue
  c.textAlign = "left"; c.fillStyle = paper; c.font = `22px ${body}`;
  const lines = epilogue ? sumWrap(c, T(epilogue), W - 152).slice(0, 4) : sumHighlights(3).flatMap((t) => sumWrap(c, "• " + T(t), W - 152).slice(0, 1));
  lines.forEach((t, i) => c.fillText(t, 76, 1186 + i * 32));
  c.textAlign = "center"; c.fillStyle = muted; c.font = `20px ${body}`;
  c.fillText(T("เกมจำลองประวัติศาสตร์ทางเลือก · ผู้ปกครองทุกคนเป็นคนสมมติ"), W / 2, Hh - 64);
  return cv;
}
function sumBlob(cv) { return new Promise((res) => { try { cv.toBlob((b) => res(b), "image/png"); } catch (e) { res(null); } }); }
function sumFileName() { return `khwan-${String(S.nation).replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 30)}-${S.year}.png`; }
async function sumSaveImage(cv) {
  const blob = await sumBlob(cv); if (!blob) { queueToast("สร้างภาพไม่ได้"); flushToasts(); return; }
  const name = sumFileName();
  if (UI.dl) { try { await UI.dl.save({ filename: name, data: blob }); queueToast(`บันทึก ${name} แล้ว`); flushToasts(); return; } catch (e) { if (e && e.code === "declined") return; } }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  queueToast(`บันทึก ${name} แล้ว`); flushToasts();
}
async function sumShareNative(cv, text) {
  const blob = await sumBlob(cv); if (!blob) return false;
  const file = new File([blob], sumFileName(), { type: "image/png" });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text, title: "ขวัญแผ่นดิน" }); return true; }
    if (navigator.share) { await navigator.share({ text, title: "ขวัญแผ่นดิน", url: sumGameUrl() || undefined }); return true; }
  } catch (e) { if (e && e.name === "AbortError") return true; }
  return false;
}
function sumGameUrl() { return /^https?:/.test(location.href) && !/localhost|127\.0\.0\.1|claude\.ai|claudeusercontent/.test(location.host) ? location.origin + location.pathname : ""; }
function sumOpen(url) { try { const w = window.open(url, "_blank", "noopener"); if (w) return true; } catch (e) { /* blocked */ } return false; }
const SUM_SNS = [
  ["X", (t, u) => `https://twitter.com/intent/tweet?text=${encodeURIComponent(t)}${u ? `&url=${encodeURIComponent(u)}` : ""}`],
  ["Facebook", (t, u) => u ? `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(u)}&quote=${encodeURIComponent(t)}` : ""],
  ["LINE", (t, u) => `https://social-plugins.line.me/lineit/share?text=${encodeURIComponent(t + (u ? "\n" + u : ""))}${u ? `&url=${encodeURIComponent(u)}` : ""}`],
  ["Threads", (t, u) => `https://www.threads.net/intent/post?text=${encodeURIComponent(t + (u ? "\n" + u : ""))}`],
];

/* ---------- end the game ---------- */
function endGameConfirm() {
  if (!S) return;
  setSpeed(0);
  openModal(el("div", { class: "modal", style: "width:min(460px,100%)" },
    el("div", { class: "eyebrow", text: fmtYear(S.year) }),
    el("h2", { text: "จบเกมตอนนี้?" }),
    el("p", { class: "small", text: "เวลาจะหยุด แล้วเกมจะสรุปการเดินทางของแผ่นดินนี้ให้ บันทึกเป็นภาพและแชร์ได้ เซฟยังอยู่ กลับมาเล่นต่อได้ถ้าเปลี่ยนใจ" }),
    el("div", { class: "row", style: "justify-content:flex-end;gap:8px;margin-top:12px" },
      el("button", { class: "btn ghost", onclick: closeModal }, "เล่นต่อ"),
      el("button", { class: "btn", onclick: () => { S.endedBy = S.year; S.ended = true; S.sandbox = false; autosave(); closeModal(); openSummary(); } }, "จบเกมและดูสรุป"))), "endgame");
}
function resumeAfterEnd() { S.ended = false; S.endedBy = null; closeModal(); autosave(); renderAll(); setSpeed(1); }

/* ---------- the summary screen ---------- */
async function openSummary() {
  const D = sumData(), text = sumShareText(D), gameUrl = sumGameUrl();
  const imgBox = el("div", { style: "text-align:center;margin:8px 0;min-height:120px", text: "กำลังวาดภาพสรุป…" });
  let card = null, epi = UI.sumEpilogue || "";
  const draw = async () => { card = await sumRenderCard(D, epi); const img = new Image(); img.alt = "ภาพสรุปเกม"; img.src = card.toDataURL("image/png"); img.style.cssText = "width:min(100%,360px);border-radius:8px;border:1px solid var(--gold-dim)"; imgBox.replaceChildren(img); };
  const stat = (k, v) => el("div", {}, el("div", { class: "small muted", text: k }), el("b", { text: v }));
  const aiBtn = typeof aiOn === "function" && aiOn() ? el("button", { class: "btn ghost sm", onclick: async (e) => {
    const b = e.currentTarget; b.disabled = true; b.textContent = "Claude กำลังเขียน…";
    try { const r = await AI.sample(`เขียนบทส่งท้ายสั้นๆ 3 ประโยค ภาษาไทย น้ำเสียงพงศาวดาร ไม่มีหัวข้อ ไม่ใช้ markdown สำหรับเกมประวัติศาสตร์ทางเลือก ผู้ปกครองทุกคนเป็นคนสมมติ:\n${stateSummary()}\nจุดแยกจากประวัติศาสตร์: ${S.divergences.slice(-8).map((x) => x.t).join(" / ")}` + (typeof langTail === "function" ? langTail() : ""), { modelTier: "default", cache: false });
      epi = UI.sumEpilogue = String(r.text || "").replace(/[#*_`>]/g, "").slice(0, 400); await draw(); b.textContent = "เขียนใหม่"; }
    catch (err) { b.textContent = "เขียนไม่สำเร็จ"; }
    b.disabled = false; } }, "ให้ Claude เขียนบทส่งท้าย") : null;
  const snsBtns = SUM_SNS.map(([n, f]) => { const url = f(text, gameUrl); return url ? el("button", { class: "btn ghost sm", onclick: () => { if (!sumOpen(url)) { navigator.clipboard?.writeText(text); queueToast("เปิดหน้าแชร์ไม่ได้ คัดลอกข้อความให้แล้ว"); flushToasts(); } } }, n) : null; }).filter(Boolean);
  const box = el("div", { class: "modal", style: "width:min(760px,100%)" },
    el("div", { class: "eyebrow", text: `${D.lost ? "สิ้นแผ่นดิน" : "สรุปการเดินทาง"} · ${fmtYear(D.start)} – ${fmtYear(D.end)}` }),
    el("h2", { text: `${S.nation} · “${D.title}”` }),
    el("div", { class: "grid2", style: "grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px;margin:8px 0" },
      stat("ดินแดน", `${D.regions} (สูงสุด ${D.peakReg})`), stat("ประชากร", fmtPop(D.pop)), stat("วิทยาการ", `${D.civ}% (${D.techs}/${D.techTotal})`),
      stat("ผู้นำ", `${D.rulers} รุ่น`), stat("เมืองขึ้น", `${D.vassals}`), stat("โพ้นทะเล", `${D.overseas}`), stat("ศาสนา", D.religion || "—"),
      stat("จุดแยกประวัติศาสตร์", `${D.divs}`), stat("คะแนน", D.score.toLocaleString("th-TH"))),
    D.space ? el("p", { class: "small muted", text: `ระดับอารยธรรม: ${D.space}` }) : null,
    el("div", { class: "small", style: "margin:6px 0" }, sumHighlights(5).map((t) => el("div", { text: "• " + t }))),
    imgBox,
    el("div", { class: "row", style: "gap:8px;flex-wrap:wrap;justify-content:center" },
      el("button", { class: "btn", onclick: () => card && sumSaveImage(card) }, "บันทึกภาพ"),
      el("button", { class: "btn", onclick: async () => { if (!card) return; if (!(await sumShareNative(card, text))) { navigator.clipboard?.writeText(text); queueToast("อุปกรณ์นี้แชร์ภาพตรงไม่ได้ บันทึกภาพแล้วแนบเอง ข้อความถูกคัดลอกให้แล้ว"); flushToasts(); } } }, "แชร์ภาพ"),
      el("button", { class: "btn ghost", onclick: () => { navigator.clipboard?.writeText(text).then(() => { queueToast("คัดลอกข้อความแล้ว"); flushToasts(); }).catch(() => {}); } }, "คัดลอกข้อความ"),
      aiBtn),
    el("div", { class: "row", style: "gap:6px;flex-wrap:wrap;justify-content:center;margin-top:8px" }, el("span", { class: "small muted", text: "แชร์ไปที่:" }), snsBtns),
    el("p", { class: "small muted", style: "text-align:center;margin-top:6px", text: "X, Facebook, LINE, Threads แนบภาพผ่านลิงก์ไม่ได้ ให้กด “บันทึกภาพ” แล้วแนบเอง หรือใช้ “แชร์ภาพ” บนมือถือ" }),
    el("div", { class: "row", style: "justify-content:space-between;gap:8px;margin-top:12px;flex-wrap:wrap" },
      el("div", { class: "row", style: "gap:8px" }, el("button", { class: "btn ghost", onclick: () => { closeModal(); openReport(); } }, "รายงานละเอียด"),
        S.endedBy ? el("button", { class: "btn ghost", onclick: resumeAfterEnd }, "เปลี่ยนใจ เล่นต่อ") : null),
      el("div", { class: "row", style: "gap:8px" }, el("button", { class: "btn ghost", onclick: () => { closeModal(); if (typeof showStart === "function") showStart(); else location.reload(); } }, "เริ่มเกมใหม่"),
        el("button", { class: "btn", onclick: closeModal }, "ปิด"))));
  openModal(box, "summary");
  await draw();
}

/* ---------- hooks: a button in the top bar, and a choice on every ending ---------- */
function sumInstallButton() {
  const top = document.querySelector(".top"); if (!top || document.getElementById("endBtn")) return;
  const b = el("button", { id: "endBtn", class: "btn ghost sm", title: "จบเกมและดูสรุป", style: "margin-left:auto;white-space:nowrap", onclick: () => { if (!S) return; if (S.ended) openSummary(); else endGameConfirm(); } }, "🏁 จบเกม");
  top.append(b);
}
if (typeof EV !== "undefined") {
  ["final_end", "gameover"].forEach((id) => {
    const d = EV[id]; if (!d) return; const orig = d.choices;
    d.choices = (p) => [{ label: "ดูสรุปและแชร์", hint: "ภาพสรุปการเดินทาง บันทึกและแชร์ได้", act: () => { setTimeout(() => openSummary(), 50); return ""; } }, ...orig(p)];
  });
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", sumInstallButton); else sumInstallButton();
