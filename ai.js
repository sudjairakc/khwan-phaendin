/* ขวัญแผ่นดิน — Claude integration (sample capability). Engine stays the source of truth:
 * Claude proposes text + bounded effects; the engine clamps and applies them. */
"use strict";

const AI = { sample: null, ready: false, state: "loading" };

(async () => {
  try {
    if (window.claude && typeof window.claude.use === "function") {
      AI.sample = await window.claude.use("sample");
    }
  } catch (e) { AI.sample = null; }
  AI.ready = true; AI.state = AI.sample ? "on" : "off";
  if (typeof onAIReady === "function") onAIReady();
})();

function aiErrorText(e) {
  const c = e && e.code;
  if (c === "not_granted" || c === "sampling_disabled" || c === "not_declared" || c === "capability_disabled" || c === "capability_removed") { AI.state = "off"; return "ผู้เล่นยังไม่อนุญาตให้เกมใช้ Claude ฟีเจอร์นี้จึงปิดอยู่"; }
  if (c === "rate_limited") return "เรียก Claude ถี่เกินไป หรือถึงขีดจำกัดการใช้งาน ลองใหม่ภายหลัง";
  if (c === "session_expired") return "ต้องเข้าสู่ระบบ Claude ใหม่";
  if (c === "refused") return "Claude ไม่ตอบคำขอนี้ ลองเปลี่ยนถ้อยคำ";
  if (c === "invalid_json") return "คำตอบอ่านไม่ได้ ลองใหม่อีกครั้ง";
  if (c === "cancelled") return "ยกเลิกแล้ว";
  if (c === "prompt_too_large") return "ข้อมูลยาวเกินไป";
  return "ติดต่อ Claude ไม่สำเร็จ ลองใหม่อีกครั้ง";
}

const MECHANICS = `กติกาของเกม (สรุป):
- ผู้เล่นคือ "ขวัญแผ่นดิน" ชี้นำผู้ปกครองได้แต่สั่งไม่ได้ทั้งหมด (ค่าเชื่อฟัง) ใช้อิทธิพลขวัญ "เข้าฝัน" เพิ่มการเชื่อฟังได้
- ค่าหลัก 0-100: ชอบธรรม เสถียรภาพ รวมศูนย์ ปัญญาของผู้คน กลมเกลียว การค้า ตกใจล้ำยุค
- ปัญญาของผู้คนสูงจะลดโอกาสเกิดเหตุร้าย รัฐประหาร และการแย่งอำนาจ
- การจัดสรรผลผลิต: อาหาร ทหาร การเรียนรู้ พิธีกรรม การสร้าง (รวม 100%)
- ระบบปกครองแต่ละแบบเข้ากับวัฒนธรรมผีไม่เท่ากัน และต้องมีปัญญา รวมศูนย์ หรือเทคโนโลยีถึงเกณฑ์ ความคิดที่โลกยังไม่รู้จักใช้แต้มกาลเวลาและเพิ่มความตกใจล้ำยุค
- รวมเผ่าได้ด้วยของกำนัล พิธีผี การแต่งงาน ชักชวน เรียกบรรณาการ หรือยกทัพ
- ครองพื้นที่เกินความสามารถปกครองแล้วความภักดีจะลด เมืองแข็งเมืองได้
- แต้มกาลเวลาได้จากเควส ใช้แลกของจากอนาคต
- วิทยาการ 15 ด้าน (เกษตร ทางบก ทางน้ำ อากาศ-อวกาศ สื่อสาร สาธารณสุข อุตสาหกรรม พลังงาน การศึกษา การเงิน ทหาร ราชการ วิทยาศาสตร์ ผังเมือง วัฒนธรรม) ไปได้ถึงจรวดและดาวอังคาร ล้ำหน้าโลกได้แต่แพงขึ้นแบบทวีคูณ ตามหลังโลกจะลอกแบบได้ถูกกว่า
- ผู้เล่นแบ่งหัวเมืองเป็นเขตแบบเมือง มณฑล จังหวัด รัฐ หรือเขตปกครองพิเศษ เลือกเมืองหลวงเองได้ และสร้างสิ่งก่อสร้างรายพื้นที่ (ถนน ท่าเรือ ไปรษณีย์ โรงพยาบาล โรงเรียน โรงงาน ฐานจรวด ฯลฯ)
- ระยะทางจากเมืองหลวงลดความภักดี ถนน รถไฟ ไปรษณีย์ โทรเลข ช่วยให้ไกลน้อยลง
- หลัง ค.ศ. 1800 ชาติตะวันตกสะสมแรงกดดัน ครบ 100 จะยื่นคำขาด ผู้เล่นเลือกได้ว่าจะสู้ ทำสนธิสัญญา ยกดินแดน ซ่อนเมือง หรือดึงชาติอื่นมาคาน นโยบายต่อตะวันตกมี เปิดรับ ถ่วงดุล ซ่อนเมือง
- ถ้าผู้เล่นเป็นมหาอำนาจ (กำลังรบ 60% ของมหาอำนาจยุโรป/สหรัฐฯ และครอง 12 พื้นที่ขึ้นไป) ใน ค.ศ. 1914 และ 1941 จะเลือกทำสงครามกับยุโรปหรือสหรัฐฯ ได้
- นโยบายต่อความหลากหลาย: อยู่ร่วมหลายวัฒนธรรม หลอมรวม หรือกดขี่ มีผลต่อความภักดีของคนต่างวัฒนธรรม
- หลัง ค.ศ. 2025 เป็นฉากสมมติ: สงครามโลกครั้งที่ 3 ปี 2030 สังคมสูงวัย AI น้ำทะเลหนุน`;

const FX_LIMITS = {
  legit: [-20, 20], stab: [-20, 20], central: [-15, 15], wisdom: [-10, 12], cohesion: [-15, 15], trade: [-15, 15],
  treasury: [-80, 80], influence: [-20, 15], knowledge: [0, 150], popPct: [-12, 10], shock: [0, 30], weariness: [-10, 20], loyalty: [-15, 15],
};
const FAC_KEYS = ["elders", "mediums", "warriors", "farmers", "traders", "clergy", "scholars"];
const LAST_LIMITS = { legitT: [-8, 8], stabT: [-8, 8], centralT: [-8, 8], wisdomT: [-6, 10], cohesionT: [-8, 8], agri: [-0.15, 0.2], mil: [-0.15, 0.2], trade: [-0.15, 0.25], know: [-0.1, 0.3], growth: [-0.1, 0.15] };

function num(v) { const n = Number(v); return Number.isFinite(n) ? n : 0; }
function clampFx(o) {
  const out = {};
  if (!o || typeof o !== "object") return out;
  for (const k in FX_LIMITS) if (o[k] !== undefined) { const v = clamp(num(o[k]), FX_LIMITS[k][0], FX_LIMITS[k][1]); if (v) out[k] = Math.round(v * 10) / 10; }
  const f = o.fac || o.factions;
  if (f && typeof f === "object") { out.fac = {}; FAC_KEYS.forEach((k) => { if (f[k] !== undefined) { const v = clamp(num(f[k]), -20, 20); if (v) out.fac[k] = Math.round(v); } }); if (!Object.keys(out.fac).length) delete out.fac; }
  return out;
}
function clampLasting(l) {
  if (!l || typeof l !== "object" || !l.name) return null;
  const mods = {}; const src = l.mods || {};
  for (const k in LAST_LIMITS) if (src[k] !== undefined) { const v = clamp(num(src[k]), LAST_LIMITS[k][0], LAST_LIMITS[k][1]); if (v) mods[k] = v; }
  return { name: String(l.name).slice(0, 40), mods, desc: String(l.desc || "").slice(0, 160) };
}
/* when the player reads English, Claude writes English (Thai game data still goes in) */
const langTail = () => (typeof I18N !== "undefined" && I18N.lang === "en" ? "\n\nWrite every player-facing text field in English." : "");
const str = (v, n) => (v !== null && typeof v === "object" ? "" : String(v ?? "")).slice(0, n);
/* Claude may answer null, an array or a bare string: treat anything that is not a plain object as empty */
const asObj = (r) => (r && typeof r === "object" && !Array.isArray(r) ? r : {});

/* ---------- Free decree ---------- */
async function aiDecree(text, onText) {
  const prompt = `You are the referee of "ขวัญแผ่นดิน", a historically grounded alternate-history strategy game about the lands of present-day Thailand, starting in the Ban Chiang era. The player is the spirit of the land who nudges rulers.
The player proposes a free-form decree. Judge how feasible it is for THIS society at THIS date: technology, literacy (ปัญญาของผู้คน), centralization, animist ผี culture with bilateral kinship and village autonomy, neighbours, and real archaeology/history of the region. Nothing is forbidden, but ideas far ahead of their time or alien to the culture should get low feasibility, high anachronism, and messy side effects. Be concrete and fair; small sensible reforms can be very feasible.

${MECHANICS}

Current state:
${stateSummary()}

Player decree: """${str(text, 800)}"""

Reply with ONLY one JSON object, all text in ${typeof i18nLangNoteForClaude === "function" ? i18nLangNoteForClaude() : "Thai"}:
{"title": short name of the decree,
 "feasibility": integer 0-100,
 "reasoning": 2-4 sentences explaining why, citing the era/culture/evidence and naming uncertainty when evidence is thin,
 "anachronism": integer 0-100 (0 = normal for the era),
 "cost": {"influence": 0-25, "treasury": 0-60},
 "success": {effects}, "failure": {effects},
 "lasting": null OR {"name": name of the new institution/custom, "desc": one sentence, "mods": {per-year modifiers}},
 "chronicle": one line in old Thai chronicle style describing what happened if it succeeds}
effects keys (all optional, numbers): legit -20..20, stab -20..20, central -15..15, wisdom -10..12, cohesion -15..15, trade -15..15, treasury -80..80, influence -20..15, knowledge 0..150, popPct -12..10, shock 0..30, loyalty -15..15, fac {elders,mediums,warriors,farmers,traders,clergy,scholars: -20..20}
lasting.mods keys (optional): legitT, stabT, centralT, cohesionT -8..8; wisdomT -6..10; agri, mil -0.15..0.2; trade -0.15..0.25; know -0.1..0.3; growth -0.1..0.15. Use lasting only when the decree creates something durable.`;
  const r = asObj(await AI.sample.json(prompt + langTail(), { modelTier: "default", cache: false, onText }));
  if (!Number.isFinite(Number(r.feasibility)) || r.feasibility === null || r.feasibility === "") throw { code: "invalid_json" };
  return {
    title: str(r.title, 60) || "ข้อเสนอ",
    feasibility: clamp(Math.round(num(r.feasibility)), 2, 97) / 100,
    reasoning: str(r.reasoning, 700),
    anachronism: clamp(Math.round(num(r.anachronism)), 0, 100),
    cost: { influence: clamp(Math.round(num(r.cost && r.cost.influence)), 0, 25), treasury: clamp(Math.round(num(r.cost && r.cost.treasury)), 0, 60) },
    success: clampFx(r.success), failure: clampFx(r.failure),
    lasting: clampLasting(r.lasting),
    chronicle: str(r.chronicle, 200),
  };
}
function applyDecree(dec, roll) {
  const P = S.player;
  if (P.influence < dec.cost.influence || P.treasury < dec.cost.treasury) return { outcome: "fail", text: "ตอนนี้อิทธิพลหรือทรัพย์ไม่พอแล้ว ข้อเสนอยังไม่ถูกใช้" };
  P.influence = Math.max(0, P.influence - dec.cost.influence);
  P.treasury = Math.max(0, P.treasury - dec.cost.treasury);
  const ok = roll < dec.feasibility;
  const partial = !ok && roll < dec.feasibility + 0.12;
  let text;
  if (ok) {
    applyFx({ ...dec.success, shock: (dec.success.shock || 0) + dec.anachronism / 5 });
    if (dec.lasting && P.lasting.length < 10) P.lasting.push(dec.lasting);
    log(dec.chronicle || `${S.nation} ประกาศ${dec.title}`, "claude");
    if (dec.anachronism >= 50) addDivergence(`${dec.title}: ความคิดที่ล้ำยุคถูกนำมาใช้`);
    text = fxText(dec.success) + (dec.lasting ? ` · ตั้ง${dec.lasting.name}` : "");
  } else if (partial) {
    const half = {}; for (const k in dec.success) if (typeof dec.success[k] === "number") half[k] = dec.success[k] / 2;
    applyFx({ ...half, stab: (half.stab || 0) - 5 });
    log(`${dec.title} ได้ผลเพียงบางส่วน`, "claude");
    text = "ได้ผลครึ่งเดียว " + fxText(half);
  } else {
    applyFx(dec.failure);
    log(`${dec.title} ล้มเหลว`, "bad");
    text = fxText(dec.failure);
  }
  return { outcome: ok ? "success" : partial ? "partial" : "fail", text };
}

/* ---------- Free-form building (anything the player wants to build in one region) ---------- */
const BUILD_LOCAL_LIMITS = { popCap: [0, 0.6], growth: [-0.05, 0.1], loyalty: [-12, 12], defense: [0, 0.6], trade: [0, 8] };
const BUILD_MOD_LIMITS = Object.assign({}, LAST_LIMITS, { output: [-0.1, 0.2] });
function clampBy(src, limits) {
  const out = {}; if (!src || typeof src !== "object") return out;
  for (const k in limits) if (src[k] !== undefined) { const v = clamp(num(src[k]), limits[k][0], limits[k][1]); if (v) out[k] = Math.round(v * 100) / 100; }
  return out;
}
function regionBrief(rid) {
  const r = S.regions[rid], st = REG[rid], p = provOf(rid);
  const blds = Object.entries(r.bld || {}).filter(([, v]) => v > 0).map(([k, v]) => DATA.BUILD[k].lv[v - 1][0]).join(", ") || "ยังไม่มี";
  const eth = Object.entries(r.eth).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([e, v]) => `${DATA.ETH[e].name} ${pct(v)}%`).join(", ");
  return `พื้นที่: ${st.name} (${DATA.TERRAIN[st.terrain].name}${MAP.coastal[rid] ? ", ติดทะเล" : ""}; ละติจูด ${st.lat}) ทรัพยากร: ${st.res.map((x) => DATA.RES[x]).join(", ") || "-"}
ประชากร ${fmtPop(r.pop)} คน; ชาติพันธุ์ ${eth}; ภักดี ${Math.round(r.loyalty)}; เขตปกครอง: ${p ? provTitle(p) : "-"}${rid === S.player.capital ? " (เมืองหลวง)" : ""}
สิ่งก่อสร้างที่มี: ${blds}; งานพิเศษ: ${(r.custom || []).map((c) => c.name).join(", ") || "ไม่มี"}`;
}
async function aiBuild(rid, text, onText) {
  const prompt = `You are the referee of "ขวัญแผ่นดิน", a historically grounded alternate-history strategy game about the lands of present-day Thailand.
The player wants to build something specific in one region. Judge it like an engineer-historian: can THIS society at THIS date, with these technologies, money and people, build it here? Big or anachronistic works get low feasibility, long build times, high cost and shock; sensible works fit for the era can be very feasible. Ground the reasoning in real history, geography and materials of the place.

${MECHANICS}

Current state:
${stateSummary()}

${regionBrief(rid)}

Player wants to build: """${str(text, 600)}"""

Reply with ONLY one JSON object, all text in ${typeof i18nLangNoteForClaude === "function" ? i18nLangNoteForClaude() : "Thai"}:
{"name": short name of the work (up to 8 words),
 "feasibility": integer 0-100,
 "reasoning": 2-4 sentences,
 "anachronism": integer 0-100,
 "cost": {"treasury": 0-3000 (current treasury is ${Math.round(S.player.treasury)}; scale to the size of the work), "influence": 0-20},
 "years": 1-80,
 "local": {"popCap" 0..0.6, "growth" -0.05..0.1, "loyalty" -12..12, "defense" 0..0.6, "trade" 0..8} (effects on this region; all optional),
 "mods": {national per-year modifiers, optional: legitT, stabT, centralT, cohesionT -8..8; wisdomT -6..10; agri, mil -0.15..0.2; trade -0.15..0.25; know -0.1..0.3; growth -0.1..0.15; output -0.1..0.2},
 "chronicle": one line in old Thai chronicle style for when it is finished}
Keep effects proportional: a village well is tiny, a great canal or launch site is large.`;
  const r = asObj(await AI.sample.json(prompt + langTail(), { modelTier: "default", cache: false, onText }));
  if (!Number.isFinite(Number(r.feasibility)) || r.feasibility === null || r.feasibility === "") throw { code: "invalid_json" };
  return {
    name: str(r.name, 60) || "สิ่งก่อสร้างใหม่",
    feasibility: clamp(Math.round(num(r.feasibility)), 2, 97) / 100,
    reasoning: str(r.reasoning, 700),
    anachronism: clamp(Math.round(num(r.anachronism)), 0, 100),
    cost: { treasury: clamp(Math.round(num(r.cost && r.cost.treasury)), 0, 3000), influence: clamp(Math.round(num(r.cost && r.cost.influence)), 0, 20) },
    years: clamp(Math.round(num(r.years)) || 5, 1, 80),
    local: clampBy(r.local, BUILD_LOCAL_LIMITS),
    mods: clampBy(r.mods, BUILD_MOD_LIMITS),
    chronicle: str(r.chronicle, 200),
  };
}
function applyBuildPlan(rid, plan, roll) {
  const P = S.player, r = S.regions[rid];
  if (r.owner !== "P" || !freeSlot(rid)) return { outcome: "fail", text: "พื้นที่นี้สร้างไม่ได้ตอนนี้" };
  if (customCount(r) >= 3) return { outcome: "fail", text: "พื้นที่นี้สร้างพิเศษครบ 3 อย่างแล้ว" };
  if (P.treasury < plan.cost.treasury || P.influence < plan.cost.influence) return { outcome: "fail", text: "ตอนนี้ทรัพย์หรืออิทธิพลไม่พอแล้ว" };
  P.treasury = Math.max(0, P.treasury - plan.cost.treasury);
  P.influence = Math.max(0, P.influence - plan.cost.influence);
  const ok = roll < plan.feasibility, partial = !ok && roll < plan.feasibility + 0.12;
  if (!ok && !partial) { P.stab = clamp(P.stab - 3, 0, 100); log(`การสร้าง${plan.name}ที่${REG[rid].name}ล้มเหลว ทรัพย์ที่ลงไปสูญเปล่า`, "bad"); return { outcome: "fail", text: "เสียทรัพย์ไปเปล่าๆ" }; }
  const half = (o) => { const h = {}; for (const k in o) h[k] = o[k] / 2; return h; };
  const work = { name: plan.name, desc: plan.reasoning, local: partial ? half(plan.local) : plan.local, mods: partial ? half(plan.mods) : plan.mods, chronicle: plan.chronicle };
  const years = Math.round(plan.years * (partial ? 1.5 : 1));
  projs(r).push({ custom: work, name: plan.name, start: S.year, done: S.year + years, cost: plan.cost.treasury });
  P.shock = clamp(P.shock + plan.anachronism / 6, 0, 100);
  if (plan.anachronism >= 50) addDivergence(`เริ่มสร้าง${plan.name}ที่${REG[rid].name} ซึ่งล้ำยุคมาก`);
  log(`เริ่มสร้าง${plan.name}ที่${REG[rid].name} (${years} ปี)`, "claude");
  return { outcome: ok ? "success" : "partial", text: `เริ่มสร้าง เสร็จราว ${fmtYear(S.year + years)}${partial ? " (ช้ากว่าและได้ผลครึ่งเดียว)" : ""}` };
}

/* ---------- Fate event ---------- */
async function aiFateEvent(onText) {
  const prompt = `You write events for "ขวัญแผ่นดิน", a historically grounded alternate-history game about the lands of present-day Thailand.
Create ONE event that could plausibly happen to this polity right now. Prefer something rooted in real regional history or archaeology at this date (trade goods, migrations, neighbours, beliefs, technology, climate), adapted to how this alternate timeline has diverged. Make it specific to the current state below, not generic. Give 2 or 3 choices with real trade-offs; none should be strictly best.

${MECHANICS}

Current state:
${stateSummary()}

Reply with ONLY one JSON object, all text in ${typeof i18nLangNoteForClaude === "function" ? i18nLangNoteForClaude() : "Thai"}:
{"title": up to 8 words, "body": 40-90 words; if it rests on real history, end with a short note in brackets about the evidence,
 "choices": [{"label": up to 10 words, "effects": {...}, "chronicle": one line in chronicle style}, ...]}
effects keys (optional numbers): legit -20..20, stab -20..20, central -15..15, wisdom -10..12, cohesion -15..15, trade -15..15, treasury -80..80, influence -20..15, knowledge 0..150, popPct -12..10, shock 0..30, loyalty -15..15, fac {elders,mediums,warriors,farmers,traders,clergy,scholars: -20..20}.
Keep effects modest (most numbers within ±8).`;
  const r = asObj(await AI.sample.json(prompt + langTail(), { modelTier: "default", cache: false, onText }));
  const choices = Array.isArray(r.choices) ? r.choices.filter((c) => c && typeof c === "object" && !Array.isArray(c)).slice(0, 3).map((c) => ({ label: str(c.label, 80) || "เลือก", effects: clampFx(c.effects), chronicle: str(c.chronicle, 200) })) : [];
  if (!choices.length) throw { code: "invalid_json" };
  return { title: str(r.title, 80) || "เหตุการณ์", body: str(r.body, 900), choices };
}

/* ---------- Advisor chat ---------- */
async function aiAdvisor(turns, onText, signal) {
  const rules = `คุณคือ "สภาที่ปรึกษาของขวัญแผ่นดิน" ในเกมประวัติศาสตร์ทางเลือกของดินแดนไทย ตอบเป็นภาษาไทย กระชับ (ไม่เกิน 180 คำ) ให้คำแนะนำที่ทำได้จริงตามกติกาเกม และอธิบายประวัติศาสตร์/โบราณคดีจริงของยุคนั้นเมื่อเกี่ยวข้อง บอกตรงๆ เมื่อหลักฐานไม่ชัด อย่าแต่งข้อมูลประวัติศาสตร์

${MECHANICS}

สถานะปัจจุบัน:
${stateSummary()}`;
  const input = [{ role: "user", content: rules + langTail() }, ...turns.slice(-8)];
  const r = await AI.sample(input, { modelTier: "default", cache: false, onText, signal });
  return r.text;
}

/* ---------- Chronicle ---------- */
async function aiChronicle(onText, signal) {
  const lines = S.log.slice(-45).map((l) => `${fmtYear(l.y)}: ${l.t}`).join("\n");
  const prompt = `เรียบเรียงบันทึกเหตุการณ์ต่อไปนี้ของ "${S.nation}" ให้เป็นพงศาวดารสำนวนโบราณ (แบบพงศาวดารไทย) 2-4 ย่อหน้า ใช้ศักราชตามบันทึก ห้ามเพิ่มเหตุการณ์ที่ไม่มีในบันทึก ผู้ปกครองทุกคนเป็นตัวละครสมมติ

บันทึก:
${lines}`;
  const r = await AI.sample(prompt + langTail(), { modelTier: "default", cache: false, onText, signal });
  return r.text;
}

/* ---------- Custom religion ---------- */
async function aiReligion(doctrines, syncretic, hint) {
  const prompt = `ตั้งชื่อและบรรยายศาสนาใหม่ในเกมประวัติศาสตร์ทางเลือกของดินแดนไทย ปี ${fmtYear(S.year)} ศาสนานี้เกิดในสังคมที่นับถือผีบรรพชนและผีฟ้า
หลักคำสอน: ${doctrines.map((d) => DATA.DOCTRINES[d].name).join(", ")}${syncretic ? " (ผสานกับความเชื่อเรื่องผี)" : ""}
${hint ? "ความคิดของผู้เล่น: " + str(hint, 300) : ""}
ตอบเป็น JSON เดียว ภาษาไทย: {"name": ชื่อศาสนา 2-5 คำ ฟังดูเป็นของท้องถิ่น, "creed": คำสอนหัวใจหนึ่งประโยค, "summary": 40-70 คำ อธิบายพิธีกรรม นักบวช และผลต่อสังคม}`;
  const r = asObj(await AI.sample.json(prompt + langTail(), { modelTier: "quick", cache: false }));
  return { name: str(r.name, 40), creed: str(r.creed, 160), summary: str(r.summary, 500) };
}

/* ---------- Forecast to 2100 ---------- */
function forecastPeriods() {
  const all = [[1200, "ยุคทวารวดี-พระนคร ถึง ค.ศ. 1200"], [1767, "ยุคสุโขทัย-อยุธยา และการมาถึงของคนไท ถึง ค.ศ. 1767"], [1914, "ยุคอาณานิคม ถึง ค.ศ. 1914"], [1991, "สงครามโลก-สงครามเย็น ถึง ค.ศ. 1991"], [2100, "ค.ศ. 1991-2100"]];
  return all.filter(([end]) => end > S.year).map(([, t], i) => `(${i + 1}) ${t}`).join(" ");
}
async function aiForecast(onText, signal) {
  const hist = S.history.filter((_, i, a) => i % Math.max(1, Math.floor(a.length / 12)) === 0).map((h) => `${fmtYear(h.y)}: ประชากร ${fmtPop(h.pop)}, พื้นที่ ${h.regions}, ปัญญา ${h.wisdom}, การปกครอง ${govOpt("source", h.gov).name}, ศาสนา ${h.religion}`).join("\n");
  const div = S.divergences.map((d) => `${fmtYear(d.y)}: ${d.t}`).join("\n") || "ไม่มี";
  const prompt = `คุณคือนักประวัติศาสตร์ที่เขียนประวัติศาสตร์ทางเลือกอย่างรอบคอบ ตอบเป็นภาษาไทย
นี่คือดินแดนไทยในไทม์ไลน์ทางเลือก ณ ${fmtYear(S.year)}:
${stateSummary()}

ความเปลี่ยนแปลงตลอดทาง:
${hist}

จุดที่แยกจากประวัติศาสตร์จริง:
${div}

จงคาดการณ์ต่อไปถึงปี ค.ศ. 2100 เป็นช่วงๆ ดังนี้: ${forecastPeriods()}
แต่ละช่วง 2-3 ประโยค อธิบายว่าเหตุใดจึงต่างจากประวัติศาสตร์จริง แล้วสรุป "ประเทศนี้ในปี 2100": ประชากร พรมแดน ภาษา ศาสนา ระบอบ เศรษฐกิจ วัฒนธรรม และเทียบกับประเทศไทยจริงทีละข้อ
ปิดท้ายด้วยข้อจำกัดของการคาดการณ์นี้ 1-2 ประโยค ใช้หัวข้อสั้นๆ ไม่ใช้ตาราง ความยาวไม่เกิน 450 คำ`;
  const r = await AI.sample(prompt + langTail(), { modelTier: "complex", cache: false, onText, signal });
  return r.text;
}
