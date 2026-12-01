"use strict";
/* ============================================================
 * เสียง (v1.1): สังเคราะห์ด้วย WebAudio ไม่ต้องโหลดไฟล์
 * ไม่แตะ S หรือ rng() เลย จึงไม่กระทบความ deterministic ของเกม
 * ============================================================ */
const SND = { ctx: null, muted: false, last: {} };
try { SND.muted = localStorage.getItem("khwan_mute") === "1"; } catch (e) { /* storage blocked */ }

function sndCtx() {
  if (SND.ctx) return SND.ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try { SND.ctx = new AC(); } catch (e) { return null; }
  return SND.ctx;
}
/* one note: freq Hz, start offset s, length s, wave, peak gain, optional pitch slide target */
function sndNote(c, f, at, len, type, peak, slide) {
  const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + len);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(c.destination);
  o.start(t); o.stop(t + len + 0.05);
}
const SFX = {
  event: (c) => { sndNote(c, 110, 0, 0.35, "sine", 0.35, 55); sndNote(c, 98, 0.18, 0.3, "sine", 0.22, 50); },
  good:  (c) => { [523, 659, 784].forEach((f, i) => sndNote(c, f, i * 0.09, 0.4, "triangle", 0.12)); },
  mid:   (c) => { sndNote(c, 523, 0, 0.3, "triangle", 0.12); sndNote(c, 587, 0.1, 0.35, "triangle", 0.1); },
  bad:   (c) => { [392, 330, 262].forEach((f, i) => sndNote(c, f, i * 0.12, 0.45, "sawtooth", 0.05)); },
  tech:  (c) => { sndNote(c, 1047, 0, 0.5, "sine", 0.08); sndNote(c, 1568, 0.07, 0.6, "sine", 0.05); },
  gong:  (c) => { sndNote(c, 98, 0, 2.6, "sine", 0.3); sndNote(c, 147, 0, 2.2, "sine", 0.12); sndNote(c, 233, 0.02, 1.6, "sine", 0.06); },
  dice:  (c) => { for (let i = 0; i < 5; i++) sndNote(c, 700 + i * 90, i * 0.06, 0.05, "square", 0.025); },
};
function sfx(kind) {
  if (SND.muted || !SFX[kind]) return;
  const now = performance.now();
  if (now - (SND.last[kind] || 0) < 400) return; // a burst of discoveries plays once
  SND.last[kind] = now;
  const c = sndCtx(); if (!c) return;
  if (c.state === "suspended") c.resume().catch(() => {});
  try { SFX[kind](c); } catch (e) { /* audio is optional */ }
}
function setMuted(m) {
  SND.muted = m;
  try { localStorage.setItem("khwan_mute", m ? "1" : "0"); } catch (e) { /* ignore */ }
  const b = document.getElementById("sndBtn");
  if (b) { b.title = m ? "เปิดเสียง" : "ปิดเสียง"; b.setAttribute("aria-label", b.title); b.querySelector(".x").style.display = m ? "" : "none"; }
}
(function mountSoundButton() {
  const sp = document.querySelector(".speed"); if (!sp || document.getElementById("sndBtn")) return;
  const b = document.createElement("button");
  b.id = "sndBtn";
  b.innerHTML = '<svg viewBox="0 0 14 14"><path d="M2 5h2.5L8 2v10L4.5 9H2z"/><path class="x" d="M9.5 4.5l4 5M13.5 4.5l-4 5" stroke="currentColor" stroke-width="1.4" fill="none"/></svg>';
  b.addEventListener("click", () => { setMuted(!SND.muted); if (!SND.muted) sfx("tech"); });
  sp.append(b);
  setMuted(SND.muted);
})();
