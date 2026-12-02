/* ขวัญแผ่นดิน — v1.25 birthplace routes (mod_origin)
 * The player picks where the realm is born. Big historic centres come with a route: a start bonus and a chain of
 * milestones drawn from real history (Lavo–Ayutthaya, Bangkok, Hariphunchai–Lanna, Chiang Thong–Luang Prabang …).
 * Reaching a milestone before its year gives route points (counted in the end score), time points and legitimacy.
 * Small frontier towns have no route bonus but earn extra points for rising from nothing.
 * State: S.player.route = { id, done: {msId: year}, fail: {msId: year}, pts }. Deterministic, no rng needed. */

function org_own(...ids) { return () => ids.every((id) => S.regions[id] && S.regions[id].owner === "P"); }
function org_nreg(n) { return () => playerRegions().length >= n; }
function org_faith(key) { return () => S.player.religion.base === key || S.player.religion.key === key; }
function org_free() { return !S.player.tributeTo; }
function org_capIn(id) { return S.player.capital === id; }

const ORG_ROUTES = [
  { id: "banchiang", region: "sakon", name: "รูทบ้านเชียง", tier: "ต้นตำรับ",
    note: "แหล่งโบราณคดีบ้านเชียง ชุมชนเกษตรและงานสำริดยุคแรกของอุษาคเนย์ (ค่าเริ่มต้นของเกม)",
    bonusText: "เกษตร +4%", mods: { agri: 0.04 },
    ms: [
      { id: "bronze", name: "สำริดบ้านเชียง", desc: "มีวิทยาการสำริด", by: -1200, pts: 40, test: () => hasTech("bronze") },
      { id: "basins", name: "สองแอ่งที่ราบสูง", desc: "ครองแอ่งสกลนครและแอ่งโคราช", by: 300, pts: 40, test: org_own("sakon", "korat") },
      { id: "kotabun", name: "ศรีโคตรบูร", desc: "ครองแอ่งสกลนครและเวียงจันทน์-หนองคาย", by: 900, pts: 50, test: org_own("sakon", "vte") },
      { id: "isan", name: "แผ่นดินอีสานทั้งผืน", desc: "ครองสกลนคร โคราช ลุ่มมูล และจำปาศักดิ์", by: 1500, pts: 70, test: org_own("sakon", "korat", "mun", "champasak") },
    ] },
  { id: "ayutthaya", region: "central", name: "รูทละโว้–อยุธยา", tier: "หัวเมืองใหญ่",
    note: "ทุ่งลพบุรี-เจ้าพระยา: ทวารวดี ละโว้ แล้วกรุงศรีอยุธยา ราชธานีที่ยืนยาว 417 ปี",
    bonusText: "เกษตร +5% การค้า +4%", mods: { agri: 0.05, trade: 0.04 },
    ms: [
      { id: "dvaravati", name: "ทวารวดี", desc: "รับพุทธศาสนา", by: 800, pts: 40, test: org_faith("buddhism") },
      { id: "lavo", name: "ละโว้", desc: "ครองทุ่งลพบุรี แม่กลอง และชายฝั่งชลบุรี", by: 1100, pts: 50, test: org_own("central", "west", "coast") },
      { id: "krungsri", name: "กรุงศรีอยุธยา", desc: "เมืองหลวงอยู่ที่ทุ่งเจ้าพระยา และครองอย่างน้อย 12 พื้นที่", by: 1450, pts: 70, test: () => org_capIn("central") && playerRegions().length >= 12 },
      { id: "port", name: "เมืองท่านานาชาติ", desc: "การค้า 60 ขึ้นไป", by: 1700, pts: 60, test: () => S.player.trade >= 60 },
    ] },
  { id: "bangkok", region: "central", name: "รูทบางกอก–กรุงเทพ", tier: "หัวเมืองใหญ่",
    note: "ปากแม่น้ำเจ้าพระยา: ด่านภาษีบางกอกที่กลายเป็นมหานครเมืองท่าและรักษาเอกราชไว้ได้ในยุคอาณานิคม",
    bonusText: "การค้า +6% ทรัพย์เริ่มต้น +15", mods: { trade: 0.06 }, start: { treasury: 15 },
    ms: [
      { id: "mouth", name: "คุมปากอ่าว", desc: "ครองทุ่งเจ้าพระยา ชายฝั่งชลบุรี และเพชรบุรี", by: 1000, pts: 50, test: org_own("central", "coast", "phet") },
      { id: "ocean", name: "เรือสำเภาเดินสมุทร", desc: "มีวิทยาการเดินเรือมหาสมุทร", by: 1600, pts: 50, test: () => hasTech("oceannav") },
      { id: "railway", name: "รถไฟสายแรก", desc: "มีวิทยาการรถไฟ", by: 1900, pts: 50, test: () => hasTech("railway") },
      { id: "sovereign", name: "รักษาเอกราช", desc: "ไม่เป็นเมืองขึ้นของใครเมื่อถึง ค.ศ. 1910", at: 1910, pts: 80, test: () => org_free() },
      { id: "metro", name: "มหานคร", desc: "ประชากร 20 ล้านคนขึ้นไป", by: 1970, pts: 60, test: (d) => d.pop >= 2e7 },
    ] },
  { id: "lanna", region: "lanna", name: "รูทหริภุญไชย–ล้านนา", tier: "หัวเมืองใหญ่",
    note: "ลุ่มน้ำปิง: หริภุญไชยของชาวมอญ แล้วอาณาจักรล้านนาแห่งเชียงใหม่ ดินแดนแห่งอักษรธรรมและวัดงาม",
    bonusText: "ป้องกัน +10% ความรู้ +3%", mods: { defense: 0.1, know: 0.03 },
    ms: [
      { id: "haripunchai", name: "หริภุญไชย", desc: "รับพุทธศาสนา", by: 800, pts: 40, test: org_faith("buddhism") },
      { id: "lanna", name: "อาณาจักรล้านนา", desc: "ครองลุ่มปิง ลุ่มกก และน่าน-แพร่", by: 1300, pts: 60, test: org_own("lanna", "kok", "nan") },
      { id: "script", name: "อักษรธรรมล้านนา", desc: "มีวิทยาการอักษร", by: 1400, pts: 40, test: () => hasTech("script") },
      { id: "golden", name: "ล้านนายุคทอง", desc: "ครองลุ่มปิง ลุ่มกก น่าน และลุ่มยม", by: 1550, pts: 60, test: org_own("lanna", "kok", "nan", "yom") },
      { id: "unbowed", name: "ไม่ตกเป็นเมืองขึ้น", desc: "ไม่เป็นเมืองขึ้นของใครเมื่อถึง ค.ศ. 1600 (ล้านนาจริงเสียเมืองแก่พม่า ค.ศ. 1558)", at: 1600, pts: 70, test: () => org_free() },
    ] },
  { id: "lanxang", region: "lpb", name: "รูทเชียงทอง–หลวงพระบาง", tier: "หัวเมืองใหญ่",
    note: "เมืองชวาหรือเชียงทอง ริมโขงตอนบน ต่อมาเป็นศูนย์กลางล้านช้าง อาณาจักรล้านช้างสองฝั่งโขง",
    bonusText: "ป้องกัน +8% เสถียรภาพ +2/ปี", mods: { defense: 0.08, stabT: 2 },
    ms: [
      { id: "muangswa", name: "เมืองชวา", desc: "ครองหลวงพระบางและทุ่งไหหิน", by: 1000, pts: 40, test: org_own("lpb", "xieng") },
      { id: "lanxang", name: "ล้านช้าง", desc: "ครองหลวงพระบาง ทุ่งไหหิน และเวียงจันทน์", by: 1360, pts: 60, test: org_own("lpb", "xieng", "vte") },
      { id: "prabang", name: "พระบาง", desc: "รับพุทธศาสนา", by: 1400, pts: 40, test: org_faith("buddhism") },
      { id: "twobanks", name: "ล้านช้างสองฝั่งโขง", desc: "ครองหลวงพระบาง เวียงจันทน์ สกลนคร และจำปาศักดิ์", by: 1600, pts: 70, test: org_own("lpb", "vte", "sakon", "champasak") },
      { id: "unbowed", name: "ไม่แตกเป็นสามอาณาจักร", desc: "ไม่เป็นเมืองขึ้นของใครเมื่อถึง ค.ศ. 1780", at: 1780, pts: 60, test: () => org_free() },
    ] },
  { id: "sukhothai", region: "yom", name: "รูทสุโขทัย", tier: "หัวเมืองใหญ่",
    note: "ลุ่มยม-น่าน: รัฐไทแห่งแรก ๆ ในที่ราบภาคกลางตอนบน ศิลาจารึกลายสือไท และพุทธศาสนาลังกาวงศ์",
    bonusText: "ชอบธรรม +2/ปี ความรู้ +3%", mods: { legitT: 2, know: 0.03 },
    ms: [
      { id: "free", name: "ประกาศอิสรภาพ", desc: "ครองลุ่มยมและไม่เป็นเมืองขึ้นของใคร", by: 1250, pts: 40, test: () => org_own("yom")() && org_free() },
      { id: "faith", name: "ลังกาวงศ์", desc: "รับพุทธศาสนา", by: 1300, pts: 40, test: org_faith("buddhism") },
      { id: "script", name: "ลายสือไท", desc: "มีวิทยาการอักษร", by: 1300, pts: 50, test: () => hasTech("script") },
      { id: "realm", name: "อาณาเขตกว้างไกล", desc: "ครองลุ่มยม ทุ่งเจ้าพระยา และอย่างน้อย 10 พื้นที่", by: 1350, pts: 70, test: () => org_own("yom", "central")() && playerRegions().length >= 10 },
    ] },
  { id: "chiangsaen", region: "kok", name: "รูทโยนก–เชียงแสน", tier: "หัวเมือง",
    note: "ลุ่มน้ำกก-โขงบน: ตำนานโยนกนาคพันธุ์และเมืองเชียงแสน ประตูสู่สิบสองปันนาและล้านช้าง",
    bonusText: "การค้า +3% ป้องกัน +6%", mods: { trade: 0.03, defense: 0.06 },
    ms: [
      { id: "yonok", name: "โยนกนคร", desc: "ครองลุ่มกกและลุ่มปิง", by: 900, pts: 50, test: org_own("kok", "lanna") },
      { id: "sipsong", name: "สิบสองปันนา", desc: "ครองลุ่มกกและสิบสองปันนา", by: 1200, pts: 50, test: org_own("kok", "xsbn") },
      { id: "golden", name: "สามเหลี่ยมทองคำ", desc: "ครองลุ่มกก ลุ่มปิง น่าน และหลวงพระบาง", by: 1400, pts: 70, test: org_own("kok", "lanna", "nan", "lpb") },
    ] },
  { id: "phimai", region: "korat", name: "รูทพิมาย", tier: "หัวเมือง",
    note: "แอ่งโคราช: ปราสาทหินพิมายบนเส้นทางสู่เมืองพระนคร ศูนย์กลางพุทธมหายานและศาสนาพราหมณ์",
    bonusText: "ก่อสร้าง +8%", mods: { build: 0.08 },
    ms: [
      { id: "temple", name: "ปราสาทหิน", desc: "รับศาสนาพราหมณ์หรือพุทธ", by: 1000, pts: 40, test: () => ["brahman", "buddhism"].includes(S.player.religion.base) },
      { id: "road", name: "ทางสู่พระนคร", desc: "ครองแอ่งโคราช ลุ่มมูล และโตนเลสาบ", by: 1200, pts: 60, test: org_own("korat", "mun", "tonle") },
      { id: "realm", name: "ศูนย์กลางแผ่นดิน", desc: "ครองอย่างน้อย 12 พื้นที่", by: 1300, pts: 60, test: org_nreg(12) },
    ] },
  { id: "suphan", region: "west", name: "รูทสุพรรณภูมิ–ทวารวดี", tier: "หัวเมือง",
    note: "ลุ่มแม่กลอง-ท่าจีน: นครปฐมโบราณของทวารวดี แล้วสุพรรณภูมิ คู่แข่งและคู่เขยของอยุธยา",
    bonusText: "เกษตร +3% ความรู้ +3%", mods: { agri: 0.03, know: 0.03 },
    ms: [
      { id: "pathom", name: "นครปฐมโบราณ", desc: "รับพุทธศาสนา", by: 700, pts: 40, test: org_faith("buddhism") },
      { id: "twin", name: "สองลุ่มน้ำ", desc: "ครองแม่กลองและทุ่งเจ้าพระยา", by: 900, pts: 50, test: org_own("west", "central") },
      { id: "west", name: "ด่านตะวันตก", desc: "ครองแม่กลอง ทุ่งเจ้าพระยา เพชรบุรี และตะนาวศรี", by: 1400, pts: 70, test: org_own("west", "central", "phet", "tenas") },
    ] },
  { id: "tambralinga", region: "tambra", name: "รูทตามพรลิงค์", tier: "หัวเมือง",
    note: "นครศรีธรรมราช: เมืองท่าคาบสมุทร ศูนย์กลางพุทธลังกาวงศ์ที่ส่งพระไปทั่วแผ่นดินใหญ่",
    bonusText: "การค้า +6% ติดต่ออินเดียตั้งแต่เริ่ม", mods: { trade: 0.06 }, start: { india: true },
    ms: [
      { id: "isthmus", name: "สองฝั่งคาบสมุทร", desc: "ครองนครศรีฯ-ตรัง และไชยา", by: 600, pts: 50, test: org_own("tambra", "chaiya") },
      { id: "lanka", name: "ลังกาวงศ์", desc: "รับพุทธศาสนา", by: 1000, pts: 40, test: org_faith("buddhism") },
      { id: "straits", name: "คุมคาบสมุทร", desc: "ครองนครศรีฯ ไชยา ปัตตานี และเคดะห์", by: 1250, pts: 70, test: org_own("tambra", "chaiya", "pattani", "kedah") },
      { id: "trade", name: "เมืองท่าทองคำ", desc: "การค้า 60 ขึ้นไป", by: 1300, pts: 50, test: () => S.player.trade >= 60 },
    ] },
  { id: "srivijaya", region: "chaiya", name: "รูทไชยา–ศรีวิชัย", tier: "หัวเมือง",
    note: "อ่าวบ้านดอน: เมืองไชยาที่พบศิลปะศรีวิชัยมากที่สุดในไทย เครือข่ายการค้าทางทะเลข้ามช่องแคบ",
    bonusText: "การค้า +5% ติดต่ออินเดียตั้งแต่เริ่ม", mods: { trade: 0.05 }, start: { india: true },
    ms: [
      { id: "bay", name: "อ่าวบ้านดอน", desc: "ครองไชยาและนครศรีฯ", by: 700, pts: 40, test: org_own("chaiya", "tambra") },
      { id: "straits", name: "ข้ามช่องแคบ", desc: "ครองไชยา เคดะห์ และสุมาตราใต้", by: 900, pts: 80, test: org_own("chaiya", "kedah", "palembang") },
      { id: "trade", name: "เจ้าทะเลใต้", desc: "การค้า 50 ขึ้นไป", by: 1000, pts: 50, test: () => S.player.trade >= 50 },
    ] },
  { id: "langkasuka", region: "pattani", name: "รูทลังกาสุกะ–ปัตตานี", tier: "หัวเมือง",
    note: "ปัตตานี-สงขลา: ลังกาสุกะ รัฐโบราณบนเส้นทางข้ามคาบสมุทร แล้วรัฐปัตตานีเมืองท่าค้าข้าวและพริกไทย",
    bonusText: "การค้า +5%", mods: { trade: 0.05 },
    ms: [
      { id: "isthmus", name: "ลังกาสุกะ", desc: "ครองปัตตานีและเคดะห์", by: 500, pts: 50, test: org_own("pattani", "kedah") },
      { id: "east", name: "ฝั่งตะวันออก", desc: "ครองปัตตานีและกลันตัน-ตรังกานู", by: 1400, pts: 50, test: org_own("pattani", "kelantan") },
      { id: "port", name: "เมืองท่าปัตตานี", desc: "การค้า 60 ขึ้นไป", by: 1600, pts: 60, test: () => S.player.trade >= 60 },
    ] },
];
/* any other town of the land: no bonus, but every step counts more (×1.5) */
const ORG_FRONTIER = { id: "frontier", name: "รูทคนชายขอบ", tier: "ชุมชนเล็ก", note: "เริ่มจากชุมชนเล็กที่ไม่มีใครรู้จัก ไม่มีโบนัส แต่คะแนนจากหลักไมล์ ×1.5", bonusText: "ไม่มีโบนัส · คะแนน ×1.5", mods: null, mult: 1.5,
  ms: [
    { id: "three", name: "รวมสามชุมชน", desc: "ครองอย่างน้อย 3 พื้นที่", by: 0, pts: 40, test: org_nreg(3) },
    { id: "eight", name: "แคว้นใหญ่", desc: "ครองอย่างน้อย 8 พื้นที่", by: 1000, pts: 50, test: org_nreg(8) },
    { id: "kingdom", name: "อาณาจักร", desc: "ครองอย่างน้อย 15 พื้นที่", by: 1500, pts: 60, test: org_nreg(15) },
    { id: "sovereign", name: "ยืนหยัด", desc: "ไม่เป็นเมืองขึ้นของใครเมื่อถึง ค.ศ. 1900", at: 1900, pts: 50, test: () => org_free() },
  ] };
/* a milestone counts only from its era (no "Ayutthaya port" in 600 BCE) */
const ORG_FROM = { banchiang: { basins: -500, kotabun: 500, isan: 1000 }, ayutthaya: { lavo: 600, krungsri: 1300, port: 1350 }, bangkok: { mouth: 500 },
  lanna: { lanna: 1100, golden: 1350 }, lanxang: { muangswa: 600, lanxang: 1250, twobanks: 1400 }, sukhothai: { free: 1150, realm: 1200 },
  chiangsaen: { yonok: 500, sipsong: 1000, golden: 1200 }, phimai: { road: 900, realm: 1000 }, suphan: { twin: 600, west: 1200 },
  tambralinga: { isthmus: 200, straits: 1000, trade: 1000 }, srivijaya: { bay: 500, straits: 650, trade: 650 }, langkasuka: { isthmus: 100, east: 1200, port: 1450 } };
ORG_ROUTES.forEach((rt) => rt.ms.forEach((m) => { const f = (ORG_FROM[rt.id] || {})[m.id]; if (f !== undefined) m.from = f; }));
const ORG_BIRTH = [...new Set([...ORG_ROUTES.map((r) => r.region), ...DATA.THAI_LAND])]; // every town the player may be born in

function orgRoute(id) { return ORG_ROUTES.find((r) => r.id === id) || (id === "frontier" ? ORG_FRONTIER : null); }
function orgRoutesAt(region) { const l = ORG_ROUTES.filter((r) => r.region === region); return l.length ? l : [ORG_FRONTIER]; }
function orgMult(rt) { return rt.mult || 1; }
function orgMsPts(rt, m) { return Math.round(m.pts * orgMult(rt)); }

/* apply the chosen route at the start of a game (newGame hook) */
function orgStart(opts) {
  const P = S.player, cap = P.capital;
  const rt = orgRoute(opts.route) && (opts.route === "frontier" || orgRoute(opts.route).region === cap) ? orgRoute(opts.route) : orgRoutesAt(cap)[0];
  P.route = { id: rt.id, done: {}, fail: {}, pts: 0 };
  if (rt.mods) P.lasting.push({ name: rt.name, mods: rt.mods, desc: `โบนัสเมืองเกิด: ${rt.note}`, until: null, route: true });
  if (rt.start && rt.start.treasury) P.treasury += rt.start.treasury;
  if (rt.start && rt.start.india) P.contacts.india = true;
}
function orgTick(d) {
  const P = S.player, R = P.route; if (!R) return;
  const rt = orgRoute(R.id); if (!rt) return;
  for (const m of rt.ms) {
    if (R.done[m.id] || R.fail[m.id]) continue;
    if (m.at) { // judged on one year
      if (S.year < m.at) continue;
      if (m.test(d)) orgComplete(rt, m); else { R.fail[m.id] = S.year; log(`พลาดหลักไมล์ "${m.name}" ของ${rt.name}`, "info"); }
      continue;
    }
    if (m.from !== undefined && S.year < m.from) continue;
    if (m.test(d)) { orgComplete(rt, m); continue; }
    if (S.year > m.by) { R.fail[m.id] = S.year; log(`พลาดหลักไมล์ "${m.name}" ของ${rt.name}`, "info"); }
  }
}
function orgComplete(rt, m) {
  const P = S.player, R = P.route, pts = orgMsPts(rt, m);
  R.done[m.id] = S.year; R.pts += pts;
  const tp = Math.max(1, Math.round(pts / 20));
  P.tp += tp; P.legit = clamp(P.legit + 3, 0, 100);
  log(`${rt.name}: สำเร็จหลักไมล์ "${m.name}" ได้คะแนน +${pts} แต้มกาลเวลา +${tp}`, "quest");
  if (typeof queueToast === "function") queueToast(`หลักไมล์: ${m.name} (+${pts} คะแนน)`);
  if (rt.id !== "frontier" && Object.keys(R.done).length === rt.ms.length) addDivergence(`${S.nation} เดินตาม${rt.name}ครบทุกหลักไมล์`);
}
function orgPts() { const R = S && S.player && S.player.route; return R ? R.pts || 0 : 0; }
function orgName() { const R = S && S.player && S.player.route; const rt = R && orgRoute(R.id); return rt ? rt.name : ""; }

function orgPane(tab) {
  if (tab !== "overview") return [];
  const R = S.player.route, rt = R && orgRoute(R.id); if (!rt) return [];
  const rows = rt.ms.map((m) => {
    const ok = R.done[m.id], bad = R.fail[m.id];
    const when = m.at ? `วัดผลปี ค.ศ. ${m.at}` : m.from !== undefined ? `ช่วง ${fmtYear(m.from)} ถึง ${fmtYear(m.by)}` : `ภายใน ${fmtYear(m.by)}`;
    return el("div", { class: "row between", style: "padding:3px 0;border-bottom:1px dashed #2c251e;gap:8px" },
      el("div", {}, el("b", { text: `${ok ? "✓ " : bad ? "✗ " : ""}${m.name}` }), el("div", { class: "small muted", text: `${m.desc} · ${when}` })),
      tag(ok ? `+${orgMsPts(rt, m)}` : bad ? "พลาด" : `${orgMsPts(rt, m)} คะแนน`, ok ? "good" : bad ? "warn" : ""));
  });
  return [el("div", { class: "card" },
    el("div", { class: "row between" }, el("b", { text: rt.name }), tag(`${R.pts} คะแนน`, "gold")),
    el("div", { class: "small muted", text: `${rt.note} · ${rt.bonusText}` }),
    el("div", { style: "margin-top:6px" }, rows))];
}

MODS.push({
  id: "origin",
  newGame(opts) { orgStart(opts || {}); },
  tick(dt, d) { orgTick(d); },
  pane(tab) { return orgPane(tab); },
  fuzz(r) { /* routes advance by themselves; nothing random to do */ },
});

GUIDE_MOD.push({ id: "origin_routes", title: "เมืองเกิดและรูท", body: [
  "ตอนเริ่มเกมเลือกเมืองเกิดได้ทุกพื้นที่ในแผ่นดินไทย และหลวงพระบาง",
  "หัวเมืองสำคัญมีรูทตามประวัติศาสตร์: ได้โบนัสถาวรและหลักไมล์ ทำสำเร็จก่อนปีที่กำหนดได้คะแนน แต้มกาลเวลา (คะแนน ÷ 20) และชอบธรรม +3",
  "หลักไมล์นับเฉพาะช่วงปีที่กำหนด (ตามยุคจริง) เลยกำหนดถือว่าพลาด ทำย้อนหลังไม่ได้ หลักไมล์แบบ 'วัดผลปี' ดูสถานะในปีนั้นปีเดียว",
  "ชุมชนเล็กอื่นใช้รูทคนชายขอบ ไม่มีโบนัสแต่คะแนนหลักไมล์ ×1.5",
  "คะแนนรูทรวมอยู่ในคะแนนตอนจบเกม"] });

if (typeof I18N_MOD !== "undefined") Object.assign(I18N_MOD, {
  "ศักราช ${…} ${…} ตั้งขึ้นที่${…} ${…}เลือก${…}เป็นผู้นำ": "Year {1}: {2} founded in {3}; the {4} chose {5} as leader",
  "รูทบ้านเชียง": "Ban Chiang route", "รูทละโว้–อยุธยา": "Lavo–Ayutthaya route", "รูทบางกอก–กรุงเทพ": "Bangkok route",
  "รูทหริภุญไชย–ล้านนา": "Hariphunchai–Lanna route", "รูทเชียงทอง–หลวงพระบาง": "Chiang Thong–Luang Prabang route", "รูทสุโขทัย": "Sukhothai route",
  "รูทโยนก–เชียงแสน": "Yonok–Chiang Saen route", "รูทพิมาย": "Phimai route", "รูทสุพรรณภูมิ–ทวารวดี": "Suphannaphum–Dvaravati route",
  "รูทตามพรลิงค์": "Tambralinga route", "รูทไชยา–ศรีวิชัย": "Chaiya–Srivijaya route", "รูทลังกาสุกะ–ปัตตานี": "Langkasuka–Pattani route", "รูทคนชายขอบ": "Frontier route",
  "ต้นตำรับ": "original", "หัวเมืองใหญ่": "great centre", "หัวเมือง": "centre", "ชุมชนเล็ก": "small community",
  "${…}: สำเร็จหลักไมล์ \"${…}\" ได้คะแนน +${…} แต้มกาลเวลา +${…}": "{1}: milestone \"{2}\" reached, +{3} points, +{4} time points",
  "หลักไมล์: ${…} (+${…} คะแนน)": "Milestone: {1} (+{2} points)",
  "พลาดหลักไมล์ \"${…}\" ของ${…}": "Missed milestone \"{1}\" of the {2}",
  "${…} เดินตาม${…}ครบทุกหลักไมล์": "{1} completed every milestone of the {2}",
  "วัดผลปี ค.ศ. ${…}": "judged in AD {1}", "ภายใน ${…}": "by {1}", "ช่วง ${…} ถึง ${…}": "between {1} and {2}", "พลาด": "missed", "${…} คะแนน": "{1} points",
  "โบนัสเมืองเกิด: ${…}": "Birthplace bonus: {1}", "เมืองเกิดและรูท": "Birthplace and routes",
  // start screen
  "2,000 ปีก่อน ค.ศ. · ${…}": "2,000 BCE · {1}", "🎲 สุ่ม": "🎲 Random",
  "เมืองเกิด (หัวเมืองสำคัญมีรูทตามประวัติศาสตร์ ได้โบนัสและหลักไมล์ทำคะแนน)": "Birthplace (major centres have a historical route with a bonus and scoring milestones)",
  "${…} · หลักไมล์ ${…} ข้อ รวม ${…} คะแนน": "{1} · {2} milestones worth {3} points", "${…} · ${…} · ประชากร ${…}": "{1} · {2} · population {3}",
  "เกษตร +4%": "Farming +4%", "เกษตร +5% การค้า +4%": "Farming +5% Trade +4%", "การค้า +6% ทรัพย์เริ่มต้น +15": "Trade +6%, starting treasury +15",
  "ป้องกัน +10% ความรู้ +3%": "Defence +10% Knowledge +3%", "ป้องกัน +8% เสถียรภาพ +2/ปี": "Defence +8% Stability +2/yr", "ชอบธรรม +2/ปี ความรู้ +3%": "Legitimacy +2/yr Knowledge +3%",
  "การค้า +3% ป้องกัน +6%": "Trade +3% Defence +6%", "ก่อสร้าง +8%": "Building +8%", "เกษตร +3% ความรู้ +3%": "Farming +3% Knowledge +3%",
  "การค้า +6% ติดต่ออินเดียตั้งแต่เริ่ม": "Trade +6%, contact with India from the start", "การค้า +5% ติดต่ออินเดียตั้งแต่เริ่ม": "Trade +5%, contact with India from the start", "การค้า +5%": "Trade +5%",
  "ไม่มีโบนัส · คะแนน ×1.5": "No bonus · points ×1.5",
  // event auto-decide
  "ถามฉันทุกครั้ง": "Ask me every time", "รอ ${…} วินาทีแล้วเลือกให้": "Wait {1} seconds, then choose", "เลือกให้ทันที ไม่หยุดเกม": "Choose at once, never pause",
  "ตั้งการตัดสินใจเหตุการณ์: ${…}": "Event decisions set to: {1}", "ขวัญเลือกเอง · ${…}: ${…}${…}": "The Khwan chose · {1}: {2}{3}",
  "การตัดสินใจเหตุการณ์": "Event decisions", "ตัดสินใจเหตุการณ์": "Event decisions", "ให้ขวัญเลือกเอง:": "Let the Khwan choose:",
  "เปิดไว้ถ้าอยากปล่อยเกมเดินเอง: ขวัญจะเลือกศึกที่โอกาสชนะ 55% ขึ้นไป ไม่อย่างนั้นเลือกทางที่ปลอดภัยกว่า ทุกการเลือกบันทึกในพงศาวดาร เหตุการณ์จบเกมจะยังถามเสมอ": "Turn on to let the game run by itself: the Khwan fights when the odds are 55% or better, otherwise takes the safer option. Every choice goes into the chronicle. End-of-game events still ask you.",
  "ขวัญจะเลือก \"${…}\" ใน ${…} วินาที": "The Khwan will choose \"{1}\" in {2} s", "รอก่อน": "Wait", "หยุดนับแล้ว เลือกเองได้เลย": "Countdown stopped, choose yourself",
  // rename
  "✎ เปลี่ยนชื่อ": "✎ Rename", "เปลี่ยนชื่อบ้านเมืองได้ทุกเมื่อ": "Rename the realm any time", "แตะเพื่อเปลี่ยนชื่อบ้านเมือง": "Tap to rename the realm",
  "${…} เปลี่ยนชื่อเป็น ${…}": "{1} renamed itself {2}", "เปลี่ยนชื่อเป็น ${…}": "Renamed to {1}", "เปลี่ยนชื่อบ้านเมือง · ${…}": "Rename the realm · {1}",
  "ชื่อใหม่ (เปลี่ยนได้ทุกเมื่อ ไม่มีค่าใช้จ่าย ชื่อเดิมบันทึกในพงศาวดาร)": "New name (free, any time; old names stay in the chronicle)", "ชื่อเดิม: ${…}": "Former names: {1}", "ยกเลิก": "Cancel", "บันทึก": "Save",
  "เริ่มจากชุมชนเล็กๆ ในเมืองเกิดที่คุณเลือก": "Start from a small community in the birthplace you choose",
});
if (typeof I18N_MOD !== "undefined") Object.assign(I18N_MOD, {
  "แหล่งโบราณคดีบ้านเชียง ชุมชนเกษตรและงานสำริดยุคแรกของอุษาคเนย์ (ค่าเริ่มต้นของเกม)": "Ban Chiang archaeological site, an early farming and bronze-working community of Southeast Asia (the game's default)",
  "สำริดบ้านเชียง": "Ban Chiang bronze", "มีวิทยาการสำริด": "Know bronze", "สองแอ่งที่ราบสูง": "Two plateau basins", "ครองแอ่งสกลนครและแอ่งโคราช": "Hold the Sakon Nakhon and Khorat basins",
  "ศรีโคตรบูร": "Si Khottabun", "ครองแอ่งสกลนครและเวียงจันทน์-หนองคาย": "Hold the Sakon Nakhon basin and Vientiane–Nong Khai",
  "แผ่นดินอีสานทั้งผืน": "All of Isan", "ครองสกลนคร โคราช ลุ่มมูล และจำปาศักดิ์": "Hold Sakon Nakhon, Khorat, the Mun valley and Champasak",
  "ทุ่งลพบุรี-เจ้าพระยา: ทวารวดี ละโว้ แล้วกรุงศรีอยุธยา ราชธานีที่ยืนยาว 417 ปี": "Lopburi–Chao Phraya plain: Dvaravati, Lavo, then Ayutthaya, a capital that lasted 417 years",
  "ทวารวดี": "Dvaravati", "รับพุทธศาสนา": "Adopt Buddhism", "ละโว้": "Lavo", "ครองทุ่งลพบุรี แม่กลอง และชายฝั่งชลบุรี": "Hold the Lopburi plain, Mae Klong and the Chonburi coast",
  "กรุงศรีอยุธยา": "Ayutthaya", "เมืองหลวงอยู่ที่ทุ่งเจ้าพระยา และครองอย่างน้อย 12 พื้นที่": "Capital on the Chao Phraya plain and at least 12 regions",
  "เมืองท่านานาชาติ": "International port", "การค้า 60 ขึ้นไป": "Trade 60 or more",
  "ปากแม่น้ำเจ้าพระยา: ด่านภาษีบางกอกที่กลายเป็นมหานครเมืองท่าและรักษาเอกราชไว้ได้ในยุคอาณานิคม": "Mouth of the Chao Phraya: the Bangkok customs post that became a port metropolis and kept its independence through the colonial age",
  "คุมปากอ่าว": "Hold the river mouth", "ครองทุ่งเจ้าพระยา ชายฝั่งชลบุรี และเพชรบุรี": "Hold the Chao Phraya plain, the Chonburi coast and Phetchaburi",
  "เรือสำเภาเดินสมุทร": "Ocean-going junks", "มีวิทยาการเดินเรือมหาสมุทร": "Know ocean navigation", "รถไฟสายแรก": "First railway", "มีวิทยาการรถไฟ": "Know railways",
  "รักษาเอกราช": "Stay independent", "ไม่เป็นเมืองขึ้นของใครเมื่อถึง ค.ศ. 1910": "Tributary to no one in AD 1910", "มหานคร": "Metropolis", "ประชากร 20 ล้านคนขึ้นไป": "Population 20 million or more",
  "ลุ่มน้ำปิง: หริภุญไชยของชาวมอญ แล้วอาณาจักรล้านนาแห่งเชียงใหม่ ดินแดนแห่งอักษรธรรมและวัดงาม": "Ping valley: Mon Hariphunchai, then the Lanna kingdom of Chiang Mai, land of the Dhamma script and fine temples",
  "หริภุญไชย": "Hariphunchai", "อาณาจักรล้านนา": "Kingdom of Lanna", "ครองลุ่มปิง ลุ่มกก และน่าน-แพร่": "Hold the Ping and Kok valleys and Nan–Phrae",
  "อักษรธรรมล้านนา": "Lanna Dhamma script", "มีวิทยาการอักษร": "Know writing", "ล้านนายุคทอง": "Lanna's golden age", "ครองลุ่มปิง ลุ่มกก น่าน และลุ่มยม": "Hold the Ping, Kok, Nan and Yom valleys",
  "ไม่ตกเป็นเมืองขึ้น": "Never a vassal", "ไม่เป็นเมืองขึ้นของใครเมื่อถึง ค.ศ. 1600 (ล้านนาจริงเสียเมืองแก่พม่า ค.ศ. 1558)": "Tributary to no one in AD 1600 (the real Lanna fell to Burma in 1558)",
  "เมืองชวาหรือเชียงทอง ริมโขงตอนบน ต่อมาเป็นศูนย์กลางล้านช้าง อาณาจักรล้านช้างสองฝั่งโขง": "Muang Sua or Chiang Thong on the upper Mekong, later the heart of Lan Xang, the kingdom on both banks of the Mekong",
  "เมืองชวา": "Muang Sua", "ครองหลวงพระบางและทุ่งไหหิน": "Hold Luang Prabang and the Plain of Jars", "ล้านช้าง": "Lan Xang", "ครองหลวงพระบาง ทุ่งไหหิน และเวียงจันทน์": "Hold Luang Prabang, the Plain of Jars and Vientiane",
  "พระบาง": "The Phra Bang", "ล้านช้างสองฝั่งโขง": "Lan Xang on both banks", "ครองหลวงพระบาง เวียงจันทน์ สกลนคร และจำปาศักดิ์": "Hold Luang Prabang, Vientiane, Sakon Nakhon and Champasak",
  "ไม่แตกเป็นสามอาณาจักร": "Never split in three", "ไม่เป็นเมืองขึ้นของใครเมื่อถึง ค.ศ. 1780": "Tributary to no one in AD 1780",
  "ลุ่มยม-น่าน: รัฐไทแห่งแรก ๆ ในที่ราบภาคกลางตอนบน ศิลาจารึกลายสือไท และพุทธศาสนาลังกาวงศ์": "Yom–Nan valley: one of the first Tai states of the upper central plain, the Thai-script inscription and Lankan Buddhism",
  "ประกาศอิสรภาพ": "Declare independence", "ครองลุ่มยมและไม่เป็นเมืองขึ้นของใคร": "Hold the Yom valley and be tributary to no one", "ลังกาวงศ์": "Lankavamsa", "ลายสือไท": "Thai script",
  "อาณาเขตกว้างไกล": "Wide realm", "ครองลุ่มยม ทุ่งเจ้าพระยา และอย่างน้อย 10 พื้นที่": "Hold the Yom valley, the Chao Phraya plain and at least 10 regions",
  "ลุ่มน้ำกก-โขงบน: ตำนานโยนกนาคพันธุ์และเมืองเชียงแสน ประตูสู่สิบสองปันนาและล้านช้าง": "Kok and upper Mekong: the Yonok legend and Chiang Saen, gateway to Sipsong Panna and Lan Xang",
  "โยนกนคร": "Yonok Nakhon", "ครองลุ่มกกและลุ่มปิง": "Hold the Kok and Ping valleys", "สิบสองปันนา": "Sipsong Panna", "ครองลุ่มกกและสิบสองปันนา": "Hold the Kok valley and Sipsong Panna",
  "สามเหลี่ยมทองคำ": "Golden Triangle", "ครองลุ่มกก ลุ่มปิง น่าน และหลวงพระบาง": "Hold the Kok and Ping valleys, Nan and Luang Prabang",
  "แอ่งโคราช: ปราสาทหินพิมายบนเส้นทางสู่เมืองพระนคร ศูนย์กลางพุทธมหายานและศาสนาพราหมณ์": "Khorat basin: the stone temple of Phimai on the road to Angkor, a centre of Mahayana Buddhism and Brahmanism",
  "ปราสาทหิน": "Stone temple", "รับศาสนาพราหมณ์หรือพุทธ": "Adopt Brahmanism or Buddhism", "ทางสู่พระนคร": "Road to Angkor", "ครองแอ่งโคราช ลุ่มมูล และโตนเลสาบ": "Hold the Khorat basin, the Mun valley and Tonle Sap",
  "ศูนย์กลางแผ่นดิน": "Heart of the land", "ครองอย่างน้อย 12 พื้นที่": "Hold at least 12 regions",
  "ลุ่มแม่กลอง-ท่าจีน: นครปฐมโบราณของทวารวดี แล้วสุพรรณภูมิ คู่แข่งและคู่เขยของอยุธยา": "Mae Klong–Tha Chin: ancient Nakhon Pathom of Dvaravati, then Suphannaphum, Ayutthaya's rival and in-law",
  "นครปฐมโบราณ": "Ancient Nakhon Pathom", "สองลุ่มน้ำ": "Two river valleys", "ครองแม่กลองและทุ่งเจ้าพระยา": "Hold Mae Klong and the Chao Phraya plain",
  "ด่านตะวันตก": "Western march", "ครองแม่กลอง ทุ่งเจ้าพระยา เพชรบุรี และตะนาวศรี": "Hold Mae Klong, the Chao Phraya plain, Phetchaburi and Tenasserim",
  "นครศรีธรรมราช: เมืองท่าคาบสมุทร ศูนย์กลางพุทธลังกาวงศ์ที่ส่งพระไปทั่วแผ่นดินใหญ่": "Nakhon Si Thammarat: a peninsular port and centre of Lankan Buddhism that sent monks across the mainland",
  "สองฝั่งคาบสมุทร": "Both coasts of the peninsula", "ครองนครศรีฯ-ตรัง และไชยา": "Hold Nakhon Si Thammarat–Trang and Chaiya",
  "คุมคาบสมุทร": "Master of the peninsula", "ครองนครศรีฯ ไชยา ปัตตานี และเคดะห์": "Hold Nakhon Si Thammarat, Chaiya, Pattani and Kedah", "เมืองท่าทองคำ": "Golden port",
  "อ่าวบ้านดอน: เมืองไชยาที่พบศิลปะศรีวิชัยมากที่สุดในไทย เครือข่ายการค้าทางทะเลข้ามช่องแคบ": "Bandon Bay: Chaiya, richest in Srivijaya art in Thailand, a sea-trade network across the straits",
  "อ่าวบ้านดอน": "Bandon Bay", "ครองไชยาและนครศรีฯ": "Hold Chaiya and Nakhon Si Thammarat", "ข้ามช่องแคบ": "Across the straits", "ครองไชยา เคดะห์ และสุมาตราใต้": "Hold Chaiya, Kedah and southern Sumatra",
  "เจ้าทะเลใต้": "Lord of the southern seas", "การค้า 50 ขึ้นไป": "Trade 50 or more",
  "ปัตตานี-สงขลา: ลังกาสุกะ รัฐโบราณบนเส้นทางข้ามคาบสมุทร แล้วรัฐปัตตานีเมืองท่าค้าข้าวและพริกไทย": "Pattani–Songkhla: Langkasuka, an ancient state on the trans-peninsular route, then Pattani, a rice and pepper port",
  "ลังกาสุกะ": "Langkasuka", "ครองปัตตานีและเคดะห์": "Hold Pattani and Kedah", "ฝั่งตะวันออก": "East coast", "ครองปัตตานีและกลันตัน-ตรังกานู": "Hold Pattani and Kelantan–Terengganu", "เมืองท่าปัตตานี": "Port of Pattani",
  "เริ่มจากชุมชนเล็กที่ไม่มีใครรู้จัก ไม่มีโบนัส แต่คะแนนจากหลักไมล์ ×1.5": "Start as an unknown small community: no bonus, but milestone points ×1.5",
  "รวมสามชุมชน": "Unite three communities", "ครองอย่างน้อย 3 พื้นที่": "Hold at least 3 regions", "แคว้นใหญ่": "Great domain", "ครองอย่างน้อย 8 พื้นที่": "Hold at least 8 regions",
  "อาณาจักร": "Kingdom", "ครองอย่างน้อย 15 พื้นที่": "Hold at least 15 regions", "ยืนหยัด": "Stand firm", "ไม่เป็นเมืองขึ้นของใครเมื่อถึง ค.ศ. 1900": "Tributary to no one in AD 1900",
});
