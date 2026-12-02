/* ขวัญแผ่นดิน — v1.26 national paths (mod_path)
 * The player sets a goal for the realm: faith, science, war, trade & tourism, the iron state, or rule of the people.
 * Each path is a small tree: 1 → (2a → 3a) and (2b → 3b) → 4. The player picks the next step; a step takes some years
 * of work and also needs conditions met (a checklist). Finished steps give lasting bonuses, points (end score) and
 * time points, and unlock the steps below. Switching path keeps finished steps but loses the step in progress.
 * Years of work are kept per step (progs), so moving between open steps loses nothing; when the step in work has its years
 * but not its conditions, work moves on to another open step by itself.
 * State: S.player.npath = { id, node, progs: {nodeId: years}, done: {nodeId: year}, pts, picked: year, switches }. No rng. */

function pth_bld(line) { return playerRegions().reduce((a, r) => a + bldLevel(r, line), 0); }
function pth_share() { return typeof religionShare === "function" ? religionShare() : 0; }
function pth_src(...ids) { return () => ids.includes(S.player.gov.source); }
function pth_lead(dom) { return () => typeof domainStatus === "function" && domainStatus(dom).ahead > 0; }
/* requirement helpers: { t: label, f: test(d), v: current value text (optional) } */
const PR = {
  tech: (id) => ({ t: `วิทยาการ${DATA.TECHS[id] ? DATA.TECHS[id].name : id}`, f: () => hasTech(id) }),
  bld: (line, n) => ({ t: `${DATA.BUILD[line].name} รวม ${n} ระดับ`, f: () => pth_bld(line) >= n, v: () => pth_bld(line) }),
  stat: (k, n, label) => ({ t: `${label} ${n} ขึ้นไป`, f: () => S.player[k] >= n, v: () => Math.round(S.player[k]) }),
  share: (n) => ({ t: `ผู้คนนับถือศาสนาประจำชาติ ${n}%`, f: () => pth_share() * 100 >= n, v: () => `${Math.round(pth_share() * 100)}%` }),
  nreg: (n) => ({ t: `ครอง ${n} พื้นที่`, f: (d) => d.nReg >= n, v: (d) => d.nReg }),
  src: (label, ...ids) => ({ t: `ระบอบ${label}`, f: pth_src(...ids) }),
  lead: (dom, label) => ({ t: `ล้ำหน้าโลกด้าน${label}`, f: pth_lead(dom) }),
  free: () => ({ t: "ไม่เป็นเมืองขึ้นของใคร", f: () => !S.player.tributeTo }),
};

const PTH_PATHS = [
  { id: "faith", icon: "🛕", name: "รัฐศาสนา", tag: "ศรัทธานำแผ่นดิน", focus: "people",
    desc: "ให้ศาสนาเป็นแกนของบ้านเมือง ผู้คนเชื่อเหมือนกัน ผู้ปกครองชอบธรรมเพราะศรัทธา",
    base: { legitT: 1, stabT: 1, know: -0.02 }, baseText: "ชอบธรรม +1/ปี เสถียรภาพ +1/ปี ความรู้ −2%",
    nodes: [
      { id: "f1", tier: 1, icon: "🪔", name: "ศาสนาประจำแผ่นดิน", desc: "ผู้คนกว่าครึ่งนับถือศาสนาเดียวกับราชสำนัก", yrs: 10, pts: 20, req: [PR.share(50)], mods: { legitT: 2 } },
      { id: "f2a", tier: 2, need: ["f1"], icon: "🏯", name: "ศาสนสถานทั่วแผ่นดิน", desc: "สร้างวัด เทวาลัย หรือศาลเจ้าให้ทั่ว", yrs: 20, pts: 30, req: [PR.bld("shrine", 6)], mods: { stabT: 2, coup: 0.9 } },
      { id: "f2b", tier: 2, need: ["f1"], icon: "🚶", name: "เส้นทางจาริกแสวงบุญ", desc: "ผู้แสวงบุญนำการค้าและความกลมเกลียวมาด้วย", yrs: 20, pts: 30, req: [PR.share(70), PR.stat("trade", 20, "การค้า")], mods: { trade: 0.04, cohesionT: 2 } },
      { id: "f3a", tier: 3, need: ["f2a"], icon: "🙏", name: "กษัตริย์ผู้ทรงธรรม", desc: "ผู้ปกครองอ้างอำนาจจากศาสนา", yrs: 30, pts: 40, req: [PR.src("ธรรมราชา สมมติเทพ หรือผู้ทรงเจ้า", "dhamma", "devaraja", "shaman")], mods: { legitT: 4, crisis: 0.85 } },
      { id: "f3b", tier: 3, need: ["f2b"], icon: "📿", name: "ศูนย์กลางศาสนาของภูมิภาค", desc: "นักบวชจากแดนไกลมาศึกษาที่นี่", yrs: 30, pts: 40, req: [PR.bld("shrine", 15), PR.share(80)], mods: { cohesionT: 3, loyalty: 3 } },
      { id: "f4", tier: 4, need: ["f3a", "f3b"], icon: "☸️", name: "อาณาจักรแห่งศรัทธา", desc: "แผ่นดินทั้งผืนเป็นหนึ่งเดียวด้วยความเชื่อ", yrs: 40, pts: 80, req: [PR.share(90), PR.stat("legit", 70, "ชอบธรรม"), PR.nreg(10)], mods: { legitT: 4, stabT: 3, cohesionT: 3 } },
    ] },
  { id: "science", icon: "🔭", name: "ทางวิทยาศาสตร์", tag: "ความรู้นำหน้า", focus: "knowledge",
    desc: "ลงทุนกับตัวอักษร โรงเรียน หอดูดาว และงานวิจัย ให้ความรู้พาบ้านเมืองล้ำหน้าโลก",
    base: { know: 0.05, legitT: -1 }, baseText: "ความรู้ +5% ชอบธรรม −1/ปี",
    nodes: [
      { id: "s1", tier: 1, icon: "✍️", name: "จดบันทึกด้วยตัวอักษร", desc: "มีตัวอักษรไว้บันทึกความรู้", yrs: 10, pts: 20, req: [PR.tech("script")], mods: { know: 0.05 } },
      { id: "s2a", tier: 2, need: ["s1"], icon: "🏫", name: "สำนักเรียนทุกชุมชน", desc: "ลูกชาวบ้านได้เรียนหนังสือ", yrs: 20, pts: 30, req: [PR.tech("univ"), PR.bld("school", 6)], mods: { wisdomT: 2 } },
      { id: "s2b", tier: 2, need: ["s1"], icon: "🌙", name: "หอดูดาวหลวง", desc: "นับปฏิทินและคำนวณดวงดาว", yrs: 20, pts: 30, req: [PR.tech("calendar"), PR.tech("math")], mods: { know: 0.05 } },
      { id: "s3a", tier: 3, need: ["s2a"], icon: "🧪", name: "วิธีการทางวิทยาศาสตร์", desc: "ทดลอง จดผล แล้วเชื่อตามหลักฐาน", yrs: 30, pts: 40, req: [PR.tech("sci_method"), PR.stat("wisdom", 50, "ปัญญาผู้คน")], mods: { know: 0.08 } },
      { id: "s3b", tier: 3, need: ["s2b"], icon: "🏛️", name: "มหาวิทยาลัยวิจัย", desc: "สถาบันที่สร้างความรู้ใหม่ ไม่ใช่แค่สอนของเก่า", yrs: 30, pts: 40, req: [PR.tech("researchuniv"), PR.bld("lab", 10)], mods: { output: 0.04, wisdomT: 2 } },
      { id: "s4", tier: 4, need: ["s3a", "s3b"], icon: "🚀", name: "แผ่นดินแห่งนวัตกรรม", desc: "คิดค้นสิ่งที่โลกยังไม่เคยมี", yrs: 40, pts: 80, req: [PR.tech("computer"), { t: "ล้ำหน้าโลก 3 ด้านขึ้นไป", f: () => domainsLeading() >= 3, v: () => domainsLeading() }], mods: { know: 0.15, output: 0.05 } },
    ] },
  { id: "military", icon: "⚔️", name: "ทางทหาร", tag: "ดาบคุ้มแผ่นดิน", focus: "military",
    desc: "สร้างกองทัพ ป้อมปราการ และอาวุธ ขยายดินแดนด้วยกำลัง",
    base: { mil: 0.08, cohesionT: -1 }, baseText: "กำลังรบ +8% กลมเกลียว −1/ปี",
    nodes: [
      { id: "m1", tier: 1, icon: "🛡️", name: "กองทัพประจำ", desc: "มีอาวุธสำริดและคูเมือง", yrs: 10, pts: 20, req: [PR.tech("bronze"), PR.bld("fort", 3)], mods: { mil: 0.05 } },
      { id: "m2a", tier: 2, need: ["m1"], icon: "🐘", name: "กองช้างศึก", desc: "คล้องช้างป่ามาฝึกเป็นทัพหน้า", yrs: 20, pts: 30, req: [PR.tech("elephant"), PR.nreg(6)], mods: { mil: 0.06 } },
      { id: "m2b", tier: 2, need: ["m1"], icon: "🏰", name: "ป้อมปราการทั่วแดน", desc: "กำแพงและป้อมตามด่านสำคัญ", yrs: 20, pts: 30, req: [PR.bld("fort", 10)], mods: { defense: 0.1 } },
      { id: "m3a", tier: 3, need: ["m2a"], icon: "💥", name: "ปืนใหญ่และปืนไฟ", desc: "อาวุธดินปืนเปลี่ยนสนามรบ", yrs: 30, pts: 40, req: [PR.tech("cannon"), PR.nreg(12)], mods: { mil: 0.08 } },
      { id: "m3b", tier: 3, need: ["m2b"], icon: "🎖️", name: "กองทัพประจำการสมัยใหม่", desc: "ทหารอาชีพ ฝึกและมีเงินเดือน", yrs: 30, pts: 40, req: [PR.tech("rifle"), PR.bld("fort", 18)], mods: { defense: 0.1, mil: 0.05 } },
      { id: "m4", tier: 4, need: ["m3a", "m3b"], icon: "🦅", name: "มหาอำนาจทางทหาร", desc: "ไม่มีใครกล้าแตะแผ่นดินนี้", yrs: 40, pts: 80, req: [PR.lead("mil", "การทหาร"), PR.nreg(20), PR.free()], mods: { mil: 0.15, defense: 0.1 } },
    ] },
  { id: "trade", icon: "🏝️", name: "การค้าและท่องเที่ยว", tag: "เมืองท่าของโลก", focus: "economy",
    desc: "เปิดตลาด ท่าเรือ และเงินตรา แล้วชวนคนทั้งโลกมาเที่ยวชมวัดวาและชายหาด",
    base: { trade: 0.05, defense: -0.04 }, baseText: "การค้า +5% ป้องกัน −4%",
    nodes: [
      { id: "t1", tier: 1, icon: "⚖️", name: "ตลาดนัดและมาตราชั่ง", desc: "ซื้อขายด้วยมาตราเดียวกัน", yrs: 10, pts: 20, req: [PR.tech("measures"), PR.bld("market", 3)], mods: { trade: 0.04 } },
      { id: "t2a", tier: 2, need: ["t1"], icon: "⚓", name: "เมืองท่าค้าขาย", desc: "เรือต่างชาติแวะจอดค้าขาย", yrs: 20, pts: 30, req: [PR.bld("port", 4), PR.stat("trade", 25, "การค้า")], mods: { trade: 0.05 } },
      { id: "t2b", tier: 2, need: ["t1"], icon: "🪙", name: "เงินตราของแผ่นดิน", desc: "ผลิตเหรียญใช้ทั่วแดน", yrs: 20, pts: 30, req: [PR.tech("coin")], mods: { treasury: 0.05 } },
      { id: "t3a", tier: 3, need: ["t2a"], icon: "🏦", name: "ธนาคารและตั๋วแลกเงิน", desc: "พ่อค้าทั่วโลกฝากเงินที่นี่", yrs: 30, pts: 40, req: [PR.tech("banking"), PR.stat("trade", 50, "การค้า")], mods: { treasury: 0.08 } },
      { id: "t3b", tier: 3, need: ["t2b"], icon: "🎭", name: "แหล่งวัฒนธรรมเลื่องชื่อ", desc: "วัดงาม ราชสำนัก และมหรสพที่คนอยากมาดู", yrs: 30, pts: 40, req: [PR.tech("epic"), PR.bld("shrine", 12)], mods: { trade: 0.04, cohesionT: 2 } },
      { id: "t4", tier: 4, need: ["t3a", "t3b"], icon: "✈️", name: "จุดหมายท่องเที่ยวของโลก", desc: "นักท่องเที่ยวหลั่งไหลมาไม่ขาดสาย", yrs: 40, pts: 80, req: [PR.tech("tourism"), PR.stat("trade", 80, "การค้า")], mods: { trade: 0.12, treasury: 0.08 } },
    ] },
  { id: "iron", icon: "👑", name: "รัฐรวมศูนย์-เผด็จการ", tag: "คำสั่งเดียวทั้งแผ่นดิน", focus: "balanced",
    desc: "รวบอำนาจไว้ที่เมืองหลวง ข้าหลวงคุมหัวเมือง ราชการเข้มแข็ง แต่เสียงผู้คนเบาลง",
    base: { centralT: 2, cohesionT: -1 }, baseText: "รวมศูนย์ +2/ปี กลมเกลียว −1/ปี",
    nodes: [
      { id: "i1", tier: 1, icon: "🗡️", name: "ผู้นำเด็ดขาด", desc: "อำนาจรวมอยู่ที่ผู้นำ", yrs: 10, pts: 20, req: [PR.stat("central", 25, "รวมศูนย์")], mods: { centralT: 2 } },
      { id: "i2a", tier: 2, need: ["i1"], icon: "📋", name: "ทะเบียนไพร่พล", desc: "รู้ว่าใครอยู่ที่ไหน เกณฑ์ได้ เก็บภาษีได้", yrs: 20, pts: 30, req: [PR.tech("census"), PR.stat("central", 40, "รวมศูนย์")], mods: { treasury: 0.05 } },
      { id: "i2b", tier: 2, need: ["i1"], icon: "🏯", name: "ข้าหลวงจากเมืองหลวง", desc: "ส่งคนของส่วนกลางไปคุมหัวเมือง", yrs: 20, pts: 30, req: [{ t: "นโยบายหัวเมืองแบบรวมศูนย์ ส่งข้าหลวง", f: () => S.player.gov.provinces === "direct" }], mods: { capacity: 1, loyalty: 2 } },
      { id: "i3a", tier: 3, need: ["i2a"], icon: "🏛️", name: "ขุนนางกินเงินเดือน", desc: "ราชการเป็นอาชีพ ไม่ใช่มรดกตระกูล", yrs: 30, pts: 40, req: [PR.tech("bureaucracy"), PR.stat("central", 60, "รวมศูนย์")], mods: { capacity: 2 } },
      { id: "i3b", tier: 3, need: ["i2b"], icon: "🎌", name: "ระบอบเบ็ดเสร็จ", desc: "ผู้ปกครองเป็นเทพ แม่ทัพ หรือพรรคเดียว", yrs: 30, pts: 40, req: [PR.src("สมมติเทพ ทหารปกครอง หรือรัฐพรรค", "devaraja", "junta", "party")], mods: { centralT: 4, coup: 0.85 } },
      { id: "i4", tier: 4, need: ["i3a", "i3b"], icon: "⛓️", name: "รัฐเหล็ก", desc: "ทุกหัวเมืองฟังคำสั่งเดียว", yrs: 40, pts: 80, req: [PR.stat("central", 85, "รวมศูนย์"), PR.stat("stab", 60, "เสถียรภาพ")], mods: { centralT: 4, capacity: 2, crisis: 0.8 } },
    ] },
  { id: "people", icon: "🗳️", name: "ประชาชนเป็นใหญ่", tag: "เสียงของทุกคน", focus: "people",
    desc: "ให้ผู้คนอ่านออกเขียนได้ มีปากเสียง และได้รับการดูแล จนปกครองตนเองได้",
    base: { cohesionT: 2, centralT: -1 }, baseText: "กลมเกลียว +2/ปี รวมศูนย์ −1/ปี",
    nodes: [
      { id: "p1", tier: 1, icon: "🏘️", name: "สภาหมู่บ้าน", desc: "ผู้คนตัดสินเรื่องของชุมชนร่วมกัน", yrs: 10, pts: 20, req: [PR.stat("cohesion", 40, "กลมเกลียว")], mods: { cohesionT: 2 } },
      { id: "p2a", tier: 2, need: ["p1"], icon: "📖", name: "ชาวบ้านอ่านออกเขียนได้", desc: "โรงเรียนในทุกชุมชน", yrs: 20, pts: 30, req: [PR.bld("school", 8), PR.stat("wisdom", 35, "ปัญญาผู้คน")], mods: { wisdomT: 2 } },
      { id: "p2b", tier: 2, need: ["p1"], icon: "🩺", name: "หมอและยาถึงทุกบ้าน", desc: "สถานพยาบาลของรัฐดูแลชาวบ้าน", yrs: 20, pts: 30, req: [PR.bld("health", 6)], mods: { loyalty: 2, epidemic: 0.9 } },
      { id: "p3a", tier: 3, need: ["p2a"], icon: "🗳️", name: "ประชาธิปไตย", desc: "ผู้คนเลือกผู้ปกครองของตนเอง", yrs: 30, pts: 40, req: [PR.src("ประชาธิปไตยหรือสาธารณรัฐ", "athens", "rome", "liberal")], mods: { cohesionT: 3, legitT: 2 } },
      { id: "p3b", tier: 3, need: ["p2b"], icon: "📰", name: "สื่อเสรี", desc: "ข่าวสารถึงทุกคน ใครก็วิจารณ์ผู้ปกครองได้", yrs: 30, pts: 40, req: [PR.tech("newspaper"), PR.stat("wisdom", 55, "ปัญญาผู้คน")], mods: { know: 0.05, coup: 0.85 } },
      { id: "p4", tier: 4, need: ["p3a", "p3b"], icon: "🤝", name: "รัฐสวัสดิการ", desc: "ทุกคนได้รับการดูแลตั้งแต่เกิดจนตาย", yrs: 40, pts: 80, req: [PR.tech("welfare"), PR.stat("cohesion", 70, "กลมเกลียว"), PR.stat("wisdom", 70, "ปัญญาผู้คน")], mods: { stabT: 3, cohesionT: 3, coup: 0.7 } },
    ] },
];
const PTH_SWITCH_COST = 15; // influence to change the national path once one is chosen

function pth() {
  const P = S.player;
  if (!P.npath) P.npath = { id: null, node: null, progs: {}, done: {}, pts: 0, picked: null, switches: 0 };
  if (!P.npath.progs) P.npath.progs = {};
  return P.npath;
}
function pthPath(id) { return PTH_PATHS.find((p) => p.id === id) || null; }
function pthNode(pid, nid) { const p = pthPath(pid); return p ? p.nodes.find((n) => n.id === nid) || null : null; }
function pthReqOk(n, d) { return n.req.every((r) => r.f(d)); }
function pthOpen(path, n) { const N = pth(); return !N.done[n.id] && (!n.need || n.need.some((x) => N.done[x])); }
function pthNextOpen(path) { return path.nodes.find((n) => pthOpen(path, n)) || null; }

function pthSetPath(id, free) {
  const P = S.player, N = pth(), path = pthPath(id);
  if (!path || N.id === id) return false;
  if (N.id && !free) { if (P.influence < PTH_SWITCH_COST) return false; P.influence -= PTH_SWITCH_COST; N.switches++; }
  P.lasting = P.lasting.filter((l) => !l.pathBase);
  P.lasting.push({ name: `เส้นทาง: ${path.name}`, mods: path.base, desc: path.desc, until: null, pathBase: true });
  const first = N.id === null;
  N.id = id; N.picked = S.year; N.progs = {}; // work in progress is lost on a switch; finished steps stay
  const nx = pthNextOpen(path); N.node = nx ? nx.id : null;
  log(first ? `${S.nation} ตั้งเป้าเดินบนเส้นทาง "${path.name}"` : `${S.nation} เปลี่ยนเส้นทางชาติเป็น "${path.name}"`, "gov");
  return true;
}
function pthSetNode(nid) {
  const N = pth(), path = pthPath(N.id), n = path && path.nodes.find((x) => x.id === nid);
  if (!n || !pthOpen(path, n) || N.node === nid) return false;
  N.node = nid; return true;
}
function pthProg(n) { const N = pth(); return N.progs[n.id] || 0; }
function pthTick(dt, d) {
  const N = S.player.npath; if (!N || !N.id) return;
  const path = pthPath(N.id); if (!path) return;
  if (!N.progs) N.progs = {};
  const open = path.nodes.filter((n) => pthOpen(path, n));
  if (!open.length) { N.node = null; return; }
  let n = open.find((x) => x.id === N.node) || open[0];
  // the step in work has its years but not its conditions: put the years into another open step meanwhile
  if (pthProg(n) >= n.yrs && !pthReqOk(n, d)) { const alt = open.find((x) => pthProg(x) < x.yrs); if (alt) n = alt; }
  N.node = n.id;
  N.progs[n.id] = Math.min(n.yrs, pthProg(n) + dt);
  for (const x of open) if (pthProg(x) >= x.yrs && pthReqOk(x, d)) { pthComplete(path, x); break; }
}
function pthComplete(path, n) {
  const P = S.player, N = pth();
  N.done[n.id] = S.year; N.pts += n.pts; delete N.progs[n.id];
  P.lasting.push({ name: n.name, mods: n.mods, desc: `${path.name}: ${n.desc}`, until: null, pathNode: true });
  const tp = Math.max(1, Math.round(n.pts / 20));
  P.tp += tp; P.legit = clamp(P.legit + 2, 0, 100);
  log(`${path.name}: สำเร็จขั้น "${n.name}" ได้คะแนน +${n.pts} แต้มกาลเวลา +${tp}`, "quest");
  if (typeof queueToast === "function") queueToast(`${n.icon} ${n.name} (+${n.pts} คะแนน)`);
  if (n.tier === 4) addDivergence(`${S.nation} เดินถึงปลายเส้นทาง "${path.name}"`);
  if (N.node === n.id) { const nx = pthNextOpen(path); N.node = nx ? nx.id : null; }
}
function pthPts() { const N = S && S.player && S.player.npath; return N ? N.pts || 0 : 0; }
function pthName() { const N = S && S.player && S.player.npath; const p = N && pthPath(N.id); return p ? p.name : ""; }

/* ---------- UI ---------- */
function pthNodeCard(path, n, d) {
  const N = pth(), done = N.done[n.id], active = N.id === path.id && N.node === n.id, open = N.id === path.id && pthOpen(path, n);
  const locked = !done && !open;
  const st = done ? "done" : active ? "active" : open ? "open" : "locked";
  const reqs = n.req.map((r) => { const ok = r.f(d); return el("li", { class: ok ? "ok" : "" }, `${ok ? "✓" : "○"} ${T(r.t)}${r.v && !ok ? ` (${r.v(d)})` : ""}`); });
  const yrs = pthProg(n), prog = done ? 1 : Math.min(1, yrs / n.yrs);
  return el("button", { class: `pnode ${st}`, disabled: locked || done || active || null, "aria-pressed": String(active),
    title: locked ? "ปลดล็อกเมื่อทำขั้นก่อนหน้าสำเร็จ" : done ? `สำเร็จ ${fmtYear(done)}` : active ? "กำลังทำอยู่" : "เลือกทำขั้นนี้",
    onclick: () => { if (pthSetNode(n.id)) renderAll(); } },
    el("span", { class: "ic", "aria-hidden": "true" }, locked ? "🔒" : n.icon),
    el("span", { class: "tx" },
      el("b", { text: n.name }), el("small", { text: n.desc }),
      el("ul", { class: "req" }, reqs),
      el("span", { class: "small muted", text: `${modsText(n.mods)} · ${n.pts} คะแนน · ${n.yrs} ปี` }),
      active || done || yrs > 0 ? el("span", { class: "pbar" }, el("span", { style: `width:${Math.round(prog * 100)}%` })) : null,
      !done && (active || yrs > 0) ? el("small", { class: "muted", text: yrs >= n.yrs ? "ครบเวลาแล้ว รอเงื่อนไขให้ครบ" : `ทำไปแล้ว ${Math.floor(yrs)}/${n.yrs} ปี` }) : null));
}
function pthTree(path, d) {
  const tiers = [1, 2, 3, 4].map((t) => path.nodes.filter((n) => n.tier === t));
  const out = [];
  tiers.forEach((row, i) => {
    if (i) out.push(el("div", { class: "parrow", "aria-hidden": "true" }, row.length > 1 || tiers[i - 1].length > 1 ? "↓ ↓" : "↓"));
    out.push(el("div", { class: "prow" + (row.length > 1 ? " two" : "") }, row.map((n) => pthNodeCard(path, n, d))));
  });
  return el("div", { class: "ptree" }, out);
}
function pthPathCards(cur, onPick, opts) {
  opts = opts || {};
  return el("div", { class: "paths", role: "radiogroup", "aria-label": "เส้นทางชาติ" },
    (opts.none ? [{ id: "", icon: "🧭", name: "ยังไม่เลือก", tag: "ค่อยตั้งเป้าระหว่างเล่น", baseText: "" }] : []).concat(PTH_PATHS).map((p) => {
      const N = S && S.player && S.player.npath, nDone = N && p.id ? p.nodes.filter((n) => N.done[n.id]).length : 0;
      return el("button", { class: "pathc" + (cur === p.id ? " on" : ""), role: "radio", "aria-checked": String(cur === p.id), onclick: () => onPick(p.id) },
        el("span", { class: "ic", "aria-hidden": "true" }, p.icon),
        el("b", { text: p.name }), el("small", { class: "muted", text: p.tag }),
        p.baseText ? el("small", { text: p.baseText }) : null,
        nDone && !opts.none ? el("small", { class: "gold", text: `สำเร็จ ${nDone}/${p.nodes.length}` }) : null);
    }));
}
function pthPane() {
  const P = S.player, N = pth(), d = derived(), path = pthPath(N.id);
  const out = [el("h2", { text: "เป้าหมายชาติ" }),
    el("p", { class: "small muted", text: "เลือกเส้นทางที่อยากให้บ้านเมืองเป็น แต่ละเส้นทางมี 6 ขั้น เริ่มจากบนลงล่าง ทำขั้นบนสำเร็จแล้วขั้นล่างจึงเปิด แต่ละขั้นต้องใช้เวลาและทำเงื่อนไขให้ครบ สำเร็จแล้วได้โบนัสถาวร คะแนน และแต้มกาลเวลา" })];
  out.push(pthPathCards(N.id, (id) => {
    if (id === N.id) return;
    if (N.id && P.influence < PTH_SWITCH_COST) { queueToast(`เปลี่ยนเส้นทางต้องใช้อิทธิพล ${PTH_SWITCH_COST}`); flushToasts(); return; }
    pthSetPath(id); renderAll();
  }));
  if (N.id) out.push(el("p", { class: "small muted", text: `เปลี่ยนเส้นทางได้ตลอด (อิทธิพล ${PTH_SWITCH_COST}) ขั้นที่สำเร็จแล้วยังได้ผลอยู่ แต่ขั้นที่ทำค้างจะเริ่มใหม่` }));
  if (!path) return out;
  const nDone = path.nodes.filter((n) => N.done[n.id]).length;
  out.push(el("div", { class: "card", style: "margin-top:8px" },
    el("div", { class: "row between" }, el("b", { text: `${path.icon} ${path.name}` }), el("div", { class: "tags" }, tag(`${nDone}/${path.nodes.length} ขั้น`), tag(`${N.pts} คะแนน`, "gold"))),
    el("div", { class: "small muted", text: `${path.desc} · โบนัสระหว่างเดินเส้นทางนี้: ${path.baseText}` }),
    typeof setAutoBuild === "function" && typeof AUTO_FOCUS !== "undefined" ? el("button", { class: "btn ghost sm", style: "margin-top:6px",
      onclick: () => { provList().forEach((p) => setAutoBuild(p.id, path.focus)); P.autoDefault = path.focus; queueToast(`ตั้งข้าหลวงทุกเขตให้สร้างแนว${AUTO_FOCUS[path.focus].name}แล้ว`); flushToasts(); renderAll(); } },
      `ให้ข้าหลวงทุกเขตสร้างตามเส้นทางนี้ (${AUTO_FOCUS[path.focus].name})`) : null));
  out.push(pthTree(path, d));
  return out;
}
function pthOverviewCard() {
  const N = S.player.npath, path = N && pthPath(N.id);
  const go = () => { UI.tab = "path"; renderTabs(); renderPane(); };
  if (!path) return el("button", { class: "card", style: "display:block;width:100%;text-align:left;cursor:pointer;color:inherit;margin-top:8px", onclick: go },
    el("b", { text: "🧭 ยังไม่ได้ตั้งเป้าหมายชาติ" }), el("div", { class: "small muted", text: "เลือกว่าจะเป็นรัฐศาสนา วิทยาศาสตร์ ทหาร การค้าและท่องเที่ยว รวมศูนย์ หรือประชาชนเป็นใหญ่" }));
  const n = N.node && path.nodes.find((x) => x.id === N.node);
  return el("button", { class: "card", style: "display:block;width:100%;text-align:left;cursor:pointer;color:inherit;margin-top:8px", onclick: go },
    el("div", { class: "row between" }, el("b", { text: `${path.icon} ${path.name}` }), tag(`${N.pts} คะแนน`, "gold")),
    el("div", { class: "small", text: n ? `กำลังทำ: ${n.icon} ${n.name} · ${Math.floor(pthProg(n))}/${n.yrs} ปี${pthProg(n) >= n.yrs ? " (รอเงื่อนไข)" : ""}` : "เดินครบทุกขั้นแล้ว" }));
}

MODS.push({
  id: "path",
  newGame(opts) { pth(); if (opts && opts.path && pthPath(opts.path)) pthSetPath(opts.path, true); },
  load() { if (S && S.player) pth(); },
  tick(dt, d) { pthTick(dt, d); },
  pane(tab) { return tab === "path" ? pthPane() : tab === "overview" ? [pthOverviewCard()] : []; },
  fuzz(r) {
    const N = pth();
    if (!N.id && r() < 0.02) pthSetPath(PTH_PATHS[Math.floor(r() * PTH_PATHS.length)].id);
    else if (N.id && r() < 0.01) { const path = pthPath(N.id), open = path.nodes.filter((n) => pthOpen(path, n)); if (open.length) pthSetNode(open[Math.floor(r() * open.length)].id); }
    else if (N.id && r() < 0.002) pthSetPath(PTH_PATHS[Math.floor(r() * PTH_PATHS.length)].id);
  },
});

GUIDE_MOD.push({ id: "national_path", title: "เป้าหมายชาติ (เส้นทาง)", body: [
  "แท็บเป้าหมาย: เลือกเส้นทางของบ้านเมือง 6 แบบ คือ รัฐศาสนา วิทยาศาสตร์ ทหาร การค้าและท่องเที่ยว รวมศูนย์-เผด็จการ และประชาชนเป็นใหญ่ เลือกได้ตั้งแต่หน้าเริ่มเกมหรือระหว่างเล่น",
  "ระหว่างเดินเส้นทางได้โบนัสประจำเส้นทาง (มีข้อเสียเล็กน้อย) แต่ละเส้นทางมี 6 ขั้น: ขั้นแรก แยกสองสาย แล้วมาบรรจบที่ขั้นสุดท้าย ทำสายไหนก็ได้",
  "แต่ละขั้นใช้เวลา 10–40 ปี และต้องทำเงื่อนไขให้ครบ (วิทยาการ สิ่งก่อสร้าง ระบอบ หรือค่าสถานะ) สำเร็จแล้วได้โบนัสถาวร คะแนน แต้มกาลเวลา และชอบธรรม +2",
  "เปลี่ยนเส้นทางได้ตลอด ใช้อิทธิพล 15 ขั้นที่สำเร็จแล้วยังได้ผล ขั้นที่ทำค้างจะเริ่มใหม่ คะแนนเส้นทางรวมอยู่ในคะแนนตอนจบเกม"] });

if (typeof I18N_MOD !== "undefined") Object.assign(I18N_MOD, {
  // requirement labels
  "วิทยาการ${…}": "Tech: {1}", "${…} รวม ${…} ระดับ": "{1}: {2} levels in total", "${…} ${…} ขึ้นไป": "{1} {2} or more",
  "ผู้คนนับถือศาสนาประจำชาติ ${…}%": "{1}% follow the state religion", "ครอง ${…} พื้นที่": "Hold {1} regions", "ระบอบ${…}": "Regime: {1}",
  "ล้ำหน้าโลกด้าน${…}": "Ahead of the world in {1}", "ไม่เป็นเมืองขึ้นของใคร": "Not anyone's tributary", "ล้ำหน้าโลก 3 ด้านขึ้นไป": "Ahead of the world in 3+ fields",
  "การทหาร": "military", "นโยบายหัวเมืองแบบรวมศูนย์ ส่งข้าหลวง": "Provincial policy: centralised, governors sent out",
  "ธรรมราชา สมมติเทพ หรือผู้ทรงเจ้า": "Dhammaraja, god-king or shaman rule", "สมมติเทพ ทหารปกครอง หรือรัฐพรรค": "god-king, junta or party state", "ประชาธิปไตยหรือสาธารณรัฐ": "democracy or republic",
  // paths
  "รัฐศาสนา": "Faith State", "ศรัทธานำแผ่นดิน": "Faith leads the land", "ให้ศาสนาเป็นแกนของบ้านเมือง ผู้คนเชื่อเหมือนกัน ผู้ปกครองชอบธรรมเพราะศรัทธา": "Make religion the backbone of the realm: one belief for all, rulers legitimate through faith",
  "ชอบธรรม +1/ปี เสถียรภาพ +1/ปี ความรู้ −2%": "Legitimacy +1/yr Stability +1/yr Knowledge −2%",
  "ศาสนาประจำแผ่นดิน": "State religion", "ผู้คนกว่าครึ่งนับถือศาสนาเดียวกับราชสำนัก": "Over half the people share the court's faith",
  "ศาสนสถานทั่วแผ่นดิน": "Shrines across the land", "สร้างวัด เทวาลัย หรือศาลเจ้าให้ทั่ว": "Build temples, shrines and spirit houses everywhere",
  "เส้นทางจาริกแสวงบุญ": "Pilgrim roads", "ผู้แสวงบุญนำการค้าและความกลมเกลียวมาด้วย": "Pilgrims bring trade and unity with them",
  "กษัตริย์ผู้ทรงธรรม": "Righteous king", "ผู้ปกครองอ้างอำนาจจากศาสนา": "The ruler's power rests on religion",
  "ศูนย์กลางศาสนาของภูมิภาค": "Religious centre of the region", "นักบวชจากแดนไกลมาศึกษาที่นี่": "Clergy from far lands come here to study",
  "อาณาจักรแห่งศรัทธา": "Kingdom of faith", "แผ่นดินทั้งผืนเป็นหนึ่งเดียวด้วยความเชื่อ": "The whole land is one in belief",
  "ทางวิทยาศาสตร์": "Path of Science", "ความรู้นำหน้า": "Knowledge first", "ลงทุนกับตัวอักษร โรงเรียน หอดูดาว และงานวิจัย ให้ความรู้พาบ้านเมืองล้ำหน้าโลก": "Invest in writing, schools, observatories and research so knowledge carries the realm ahead of the world",
  "ความรู้ +5% ชอบธรรม −1/ปี": "Knowledge +5% Legitimacy −1/yr",
  "จดบันทึกด้วยตัวอักษร": "Written records", "มีตัวอักษรไว้บันทึกความรู้": "A script to record knowledge",
  "สำนักเรียนทุกชุมชน": "A school in every community", "ลูกชาวบ้านได้เรียนหนังสือ": "Village children learn to read",
  "หอดูดาวหลวง": "Royal observatory", "นับปฏิทินและคำนวณดวงดาว": "Keep the calendar and compute the stars",
  "ทดลอง จดผล แล้วเชื่อตามหลักฐาน": "Experiment, record, believe the evidence",
  "สถาบันที่สร้างความรู้ใหม่ ไม่ใช่แค่สอนของเก่า": "Institutions that make new knowledge, not just teach the old",
  "แผ่นดินแห่งนวัตกรรม": "Land of innovation", "คิดค้นสิ่งที่โลกยังไม่เคยมี": "Invent what the world has never had",
  "ทางทหาร": "Path of the Sword", "ดาบคุ้มแผ่นดิน": "The sword guards the land", "สร้างกองทัพ ป้อมปราการ และอาวุธ ขยายดินแดนด้วยกำลัง": "Build armies, forts and weapons, and grow by force",
  "กำลังรบ +8% กลมเกลียว −1/ปี": "Military +8% Cohesion −1/yr",
  "กองทัพประจำ": "Standing army", "มีอาวุธสำริดและคูเมือง": "Bronze weapons and moats",
  "กองช้างศึก": "War elephants", "คล้องช้างป่ามาฝึกเป็นทัพหน้า": "Wild elephants trained as the vanguard",
  "ป้อมปราการทั่วแดน": "Forts across the realm", "กำแพงและป้อมตามด่านสำคัญ": "Walls and forts at key passes",
  "อาวุธดินปืนเปลี่ยนสนามรบ": "Gunpowder changes the battlefield",
  "กองทัพประจำการสมัยใหม่": "Modern regular army", "ทหารอาชีพ ฝึกและมีเงินเดือน": "Professional, trained, salaried soldiers",
  "มหาอำนาจทางทหาร": "Military great power", "ไม่มีใครกล้าแตะแผ่นดินนี้": "No one dares touch this land",
  "การค้าและท่องเที่ยว": "Trade & Tourism", "เมืองท่าของโลก": "Port of the world", "เปิดตลาด ท่าเรือ และเงินตรา แล้วชวนคนทั้งโลกมาเที่ยวชมวัดวาและชายหาด": "Open markets, ports and money, then invite the world to see the temples and beaches",
  "การค้า +5% ป้องกัน −4%": "Trade +5% Defence −4%",
  "ตลาดนัดและมาตราชั่ง": "Markets and measures", "ซื้อขายด้วยมาตราเดียวกัน": "Trade with common weights and measures",
  "เมืองท่าค้าขาย": "Trading port", "เรือต่างชาติแวะจอดค้าขาย": "Foreign ships call to trade",
  "เงินตราของแผ่นดิน": "Coin of the realm", "ผลิตเหรียญใช้ทั่วแดน": "Mint coins used across the realm",
  "พ่อค้าทั่วโลกฝากเงินที่นี่": "Merchants of the world bank here",
  "แหล่งวัฒนธรรมเลื่องชื่อ": "Famous cultural sites", "วัดงาม ราชสำนัก และมหรสพที่คนอยากมาดู": "Beautiful temples, court arts and shows people come to see",
  "จุดหมายท่องเที่ยวของโลก": "World tourist destination", "นักท่องเที่ยวหลั่งไหลมาไม่ขาดสาย": "Tourists pour in without end",
  "รัฐรวมศูนย์-เผด็จการ": "Iron State (autocracy)", "คำสั่งเดียวทั้งแผ่นดิน": "One command for the whole land", "รวบอำนาจไว้ที่เมืองหลวง ข้าหลวงคุมหัวเมือง ราชการเข้มแข็ง แต่เสียงผู้คนเบาลง": "Gather power in the capital, governors over the provinces, a strong bureaucracy, but quieter voices of the people",
  "รวมศูนย์ +2/ปี กลมเกลียว −1/ปี": "Centralisation +2/yr Cohesion −1/yr",
  "ผู้นำเด็ดขาด": "Decisive leader", "อำนาจรวมอยู่ที่ผู้นำ": "Power gathers in the leader",
  "ทะเบียนไพร่พล": "Census of subjects", "รู้ว่าใครอยู่ที่ไหน เกณฑ์ได้ เก็บภาษีได้": "Know who lives where; levy and tax them",
  "ข้าหลวงจากเมืองหลวง": "Governors from the capital", "ส่งคนของส่วนกลางไปคุมหัวเมือง": "Send the centre's men to run the provinces",
  "ขุนนางกินเงินเดือน": "Salaried officials", "ราชการเป็นอาชีพ ไม่ใช่มรดกตระกูล": "Office is a career, not a family inheritance",
  "ระบอบเบ็ดเสร็จ": "Total rule", "ผู้ปกครองเป็นเทพ แม่ทัพ หรือพรรคเดียว": "The ruler is a god, a general or a single party",
  "รัฐเหล็ก": "Iron state", "ทุกหัวเมืองฟังคำสั่งเดียว": "Every province obeys one command",
  "ประชาชนเป็นใหญ่": "Rule of the People", "เสียงของทุกคน": "Everyone's voice", "ให้ผู้คนอ่านออกเขียนได้ มีปากเสียง และได้รับการดูแล จนปกครองตนเองได้": "Let people read and write, have a say and be cared for, until they govern themselves",
  "กลมเกลียว +2/ปี รวมศูนย์ −1/ปี": "Cohesion +2/yr Centralisation −1/yr",
  "สภาหมู่บ้าน": "Village councils", "ผู้คนตัดสินเรื่องของชุมชนร่วมกัน": "People decide community matters together",
  "ชาวบ้านอ่านออกเขียนได้": "A literate people", "โรงเรียนในทุกชุมชน": "Schools in every community",
  "หมอและยาถึงทุกบ้าน": "Doctors and medicine for every home", "สถานพยาบาลของรัฐดูแลชาวบ้าน": "State clinics care for villagers",
  "ประชาธิปไตย": "Democracy", "ผู้คนเลือกผู้ปกครองของตนเอง": "People choose their own rulers",
  "สื่อเสรี": "Free press", "ข่าวสารถึงทุกคน ใครก็วิจารณ์ผู้ปกครองได้": "News reaches everyone; anyone may criticise the rulers",
  "รัฐสวัสดิการ": "Welfare state", "ทุกคนได้รับการดูแลตั้งแต่เกิดจนตาย": "Everyone is cared for from birth to death",
  // log, toast, pane
  "เส้นทาง: ${…}": "Path: {1}", "${…} ตั้งเป้าเดินบนเส้นทาง \"${…}\"": "{1} sets out on the path \"{2}\"", "${…} เปลี่ยนเส้นทางชาติเป็น \"${…}\"": "{1} changes its national path to \"{2}\"",
  "${…}: สำเร็จขั้น \"${…}\" ได้คะแนน +${…} แต้มกาลเวลา +${…}": "{1}: step \"{2}\" done, +{3} points, +{4} time points",
  "${…} ${…} (+${…} คะแนน)": "{1} {2} (+{3} points)", "${…} เดินถึงปลายเส้นทาง \"${…}\"": "{1} reached the end of the path \"{2}\"",
  "ปลดล็อกเมื่อทำขั้นก่อนหน้าสำเร็จ": "Unlocks when the step above is done", "สำเร็จ ${…}": "Done {1}", "กำลังทำอยู่": "In progress", "เลือกทำขั้นนี้": "Work on this step",
  "${…} · ${…} คะแนน · ${…} ปี": "{1} · {2} points · {3} years", "ครบเวลาแล้ว รอเงื่อนไขให้ครบ": "Time served; waiting for the conditions",
  "ทำไปแล้ว ${…}/${…} ปี": "{1}/{2} years done", "เส้นทางชาติ": "National path", "ยังไม่เลือก": "Not yet", "ค่อยตั้งเป้าระหว่างเล่น": "Set a goal later in the game",
  "สำเร็จ ${…}/${…}": "Done {1}/{2}", "เป้าหมายชาติ": "National goal", "เป้าหมาย": "Goals",
  "เลือกเส้นทางที่อยากให้บ้านเมืองเป็น แต่ละเส้นทางมี 6 ขั้น เริ่มจากบนลงล่าง ทำขั้นบนสำเร็จแล้วขั้นล่างจึงเปิด แต่ละขั้นต้องใช้เวลาและทำเงื่อนไขให้ครบ สำเร็จแล้วได้โบนัสถาวร คะแนน และแต้มกาลเวลา": "Choose what you want the realm to become. Each path has 6 steps from top to bottom; a step opens once the one above is done. Each step takes time and needs its conditions met, and gives a lasting bonus, points and time points",
  "เปลี่ยนเส้นทางต้องใช้อิทธิพล ${…}": "Changing path costs {1} influence",
  "เปลี่ยนเส้นทางได้ตลอด (อิทธิพล ${…}) ขั้นที่สำเร็จแล้วยังได้ผลอยู่ แต่ขั้นที่ทำค้างจะเริ่มใหม่": "You can change path any time ({1} influence). Finished steps keep working; unfinished work starts over",
  "${…}/${…} ขั้น": "{1}/{2} steps", "${…} · โบนัสระหว่างเดินเส้นทางนี้: ${…}": "{1} · Bonus while on this path: {2}",
  "ตั้งข้าหลวงทุกเขตให้สร้างแนว${…}แล้ว": "Every province's governor now builds for {1}", "ให้ข้าหลวงทุกเขตสร้างตามเส้นทางนี้ (${…})": "Have every governor build for this path ({1})",
  "🧭 ยังไม่ได้ตั้งเป้าหมายชาติ": "🧭 No national goal yet", "เลือกว่าจะเป็นรัฐศาสนา วิทยาศาสตร์ ทหาร การค้าและท่องเที่ยว รวมศูนย์ หรือประชาชนเป็นใหญ่": "Choose faith, science, the sword, trade & tourism, the iron state or rule of the people",
  " (รอเงื่อนไข)": " (waiting for conditions)", "กำลังทำ: ${…} ${…} · ${…}/${…} ปี${…}": "Working on: {1} {2} · {3}/{4} years{5}", "เดินครบทุกขั้นแล้ว": "Every step done",
  "เป้าหมายชาติ (เส้นทาง)": "National goals (paths)",
  "แท็บเป้าหมาย: เลือกเส้นทางของบ้านเมือง 6 แบบ คือ รัฐศาสนา วิทยาศาสตร์ ทหาร การค้าและท่องเที่ยว รวมศูนย์-เผด็จการ และประชาชนเป็นใหญ่ เลือกได้ตั้งแต่หน้าเริ่มเกมหรือระหว่างเล่น": "Goals tab: pick one of 6 paths for the realm (faith state, science, the sword, trade & tourism, iron state, rule of the people) on the start screen or during play",
  "ระหว่างเดินเส้นทางได้โบนัสประจำเส้นทาง (มีข้อเสียเล็กน้อย) แต่ละเส้นทางมี 6 ขั้น: ขั้นแรก แยกสองสาย แล้วมาบรรจบที่ขั้นสุดท้าย ทำสายไหนก็ได้": "While on a path you get its bonus (with a small drawback). Each path has 6 steps: one, then two branches, which meet at the last step; either branch will do",
  "แต่ละขั้นใช้เวลา 10–40 ปี และต้องทำเงื่อนไขให้ครบ (วิทยาการ สิ่งก่อสร้าง ระบอบ หรือค่าสถานะ) สำเร็จแล้วได้โบนัสถาวร คะแนน แต้มกาลเวลา และชอบธรรม +2": "Each step takes 10–40 years and needs its conditions (techs, buildings, regime or stats). When done it gives a lasting bonus, points, time points and legitimacy +2",
  "เปลี่ยนเส้นทางได้ตลอด ใช้อิทธิพล 15 ขั้นที่สำเร็จแล้วยังได้ผล ขั้นที่ทำค้างจะเริ่มใหม่ คะแนนเส้นทางรวมอยู่ในคะแนนตอนจบเกม": "You can change path any time for 15 influence; finished steps keep working, unfinished work starts over. Path points count in the final score",
  // pickers and bulk province tools (ui.js, uidev.js, others)
  "ทั้งหมด": "All", "เลือก ${…}/${…}": "{1}/{2} picked", "วิกฤตสืบทอด": "Succession crisis", "ภักดี": "Loyalty", "เมืองเกิด": "Birthplace",
  "เป้าหมายชาติ (เลือกทีหลังหรือเปลี่ยนได้ที่แท็บเป้าหมาย)": "National goal (pick later or change it in the Goals tab)",
  "เปลี่ยนเป็น${…}": "Change to {1}", "พื้นที่ของเขตใหม่": "Regions of the new province", "แบบการปกครองของเขตใหม่": "Type of the new province", "รวมเขตแล้ว": "Provinces merged",
  "สั่งเอง": "manual", "${…} · ${…} พื้นที่${…}": "{1} · {2} regions{3}", "${…} เขตที่เลือก": "{1} picked provinces", "ทุกเขต": "every province",
  "แนวทางสร้างอัตโนมัติ": "Auto-build focus", "ตั้งให้${…}สร้างแนว${…}แล้ว": "Set {1} to build for {2}", "ปิดสร้างอัตโนมัติ${…}แล้ว": "Auto-build off for {1}",
  "ใช้กับ${…}": "Apply to {1}", "ปิด${…}": "Turn off {1}", "เริ่มสร้าง ${…} งาน": "Started {1} works", "สร้างทั้งหมดตอนนี้ (${…})": "Build everything now ({1})",
  "เปิดให้${…}แล้ว": "Turned on for {1}", "ปิด${…}แล้ว": "Turned off for {1}", "สร้างอัตโนมัติหลายเขตพร้อมกัน": "Auto-build for several provinces",
  "ติ๊กเขตที่ต้องการ (หรือ ทั้งหมด) ไม่ติ๊กเลยคือใช้กับทุกเขต แล้วเลือกแนวทาง": "Tick the provinces you want (or All); ticking none means every province. Then pick a focus",
  "เขตที่จะตั้งค่า": "Provinces to set", "จัดการหลายเขตพร้อมกัน": "Manage several provinces at once",
  "ติ๊กเขตที่ต้องการ หรือ ทั้งหมด แล้วรวมเป็นเขตเดียว หรือตั้งให้ข้าหลวงสร้างอัตโนมัติ": "Tick the provinces you want, or All, then merge them into one or set their governors to auto-build",
  "เลือกเขต": "Pick provinces", "รวมเป็นเขตเดียว": "Merge into one province", "เขตหลัก (ชื่อและแบบการปกครองของเขตนี้จะใช้กับทั้งหมด)": "Main province (its name and type apply to all)", "เขตหลัก": "Main province",
  "รวม ${…} พื้นที่ · ${…}": "{1} regions in total · {2}", "รวม ${…} พื้นที่ · แบบเดียวกัน ไม่ต้องทอย (อิทธิพล 3)": "{1} regions in total · same type, no roll (influence 3)",
  "เลือกอย่างน้อย 2 เขต": "Pick at least 2 provinces", "รวม ${…} เขตเป็น${…}": "Merge {1} provinces into {2}", "รวมเขต": "Merge", "ข้าหลวงสร้างอัตโนมัติ": "Governor auto-build",
  "ในเมือง": "inside the town", "ร่วมกับเพื่อนบ้าน": "with a neighbour", "สำรอง ${…} ปี": "Keep {1} yrs", "ของรายได้": "of income", "ไม่สร้าง": "None",
  "${…} · ~${…}%/ปี": "{1} · ~{2}%/yr", "เลิกหลักคำสอน (เลือกได้ไม่เกิน 2)": "Drop doctrines (up to 2)", "หลักคำสอนที่จะเลิก": "Doctrines to drop",
  "รับหลักคำสอนใหม่ (เลือกได้ไม่เกิน 2)": "Take new doctrines (up to 2)", "หลักคำสอนที่จะรับ": "Doctrines to take",
  // automation: always or one round at a time
  "โหมดอัตโนมัติ": "Automation mode", "ทำงานตลอด": "Always on", "ทุกปี ข้าหลวงทำงานที่เปิดไว้เอง": "every year the governors run what is switched on",
  "ทีละรอบ": "One round at a time", "ทำเฉพาะตอนกดปุ่มด้านล่าง": "only when you press the button below", "▶ ทำให้ 1 รอบตอนนี้": "▶ Run one round now",
  "ตั้งระบบอัตโนมัติเป็นทีละรอบ": "Automation set to one round at a time", "ตั้งระบบอัตโนมัติให้ทำงานตลอด": "Automation set to always on",
  "ทำให้ 1 รอบ: ${…} งาน": "One round: {1} jobs", "รอบนี้ไม่มีอะไรทำได้ (ยังไม่ได้เปิดระบบ เงินไม่พอ หรือช่องเต็ม)": "Nothing to do this round (nothing switched on, not enough money, or slots full)",
  "ระบบที่เปิดไว้ด้านล่าง (สร้าง คลอง วิจัยต่อเอง ทหาร การทูต) จะหยุดรอ จนกว่าจะกด ทำให้ 1 รอบ แต่ละรอบใช้เงินส่วนที่เกินเงินสำรองได้ทั้งหมด": "The systems switched on below (building, canals, auto research, military, diplomacy) wait until you press Run one round; each round may spend everything above the reserve",
  "ระบบที่เปิดไว้ทำงานเองทุกปี กด ทำให้ 1 รอบ เพื่อสั่งให้ทำทันทีอีกรอบ (ใช้เงินส่วนที่เกินเงินสำรองได้ทั้งหมด)": "The systems switched on run by themselves every year. Press Run one round to do an extra round right now (may spend everything above the reserve)",
  "ขวัญจะเลือก \"${…}\"": "Khwan will pick \"{1}\"",
  // v1.27 menu, header and overview
  "อิทธิพล": "Influence", "อิทธิพลขวัญ: ใช้เข้าฝันผู้ปกครอง สยบรัฐประหาร และปฏิรูป": "Spirit influence: visit the ruler in dreams, stop coups, carry reforms",
  "แต้มเวลา": "Time pts", "แต้มกาลเวลา: ได้จากเควสและเป้าหมาย ใช้แลกของจากอนาคต": "Time points: earned from quests and goals, spent on gifts from the future",
  "ดูเศรษฐกิจ": "See the economy", "${…}${…}/ปี": "{1}{2}/yr", "คน": "People", "สถิติและตั้งค่า": "Stats & settings",
  "บ้านเรา": "Home", "แผ่นดิน": "Land", "ปกครอง": "Rule", "ต่างแดน": "Abroad", "หมวดเมนู": "Menu groups", "หน้าในหมวด": "Pages in this group",
  "ℹ️ อ่านคำอธิบาย": "ℹ️ Read more", "คนยอมรับผู้นำ": "People accept the ruler", "บ้านเมืองสงบ ไม่วุ่นวาย": "The realm is calm, not in turmoil",
  "เมืองหลวงสั่งหัวเมืองได้": "The capital's orders reach the provinces", "คนรู้หนังสือ คิดเป็น": "People can read and think", "คนไม่แตกแยกกัน": "People hold together",
  "ค้าขายคล่อง เงินหมุน": "Trade flows, money moves", "ของใหม่มาเร็วเกิน คนรับไม่ทัน": "New things came too fast for people", "รบนานจนคนเบื่อสงคราม": "Long wars have worn people out",
  "เทียบกับ 20 ปีก่อน": "Compared with 20 years ago", "พื้นที่ที่ครอง / ปกครองไหว": "Regions held / regions you can govern",
  "ระบอบและศาสนาเข้ากับความเชื่อเดิมของคนแค่ไหน": "How well regime and religion fit the people's old beliefs", "หลากหลาย": "Diversity",
  "🌾 อาหาร": "🌾 Food", "คนเพิ่ม": "more people", "⚔️ ทหาร": "⚔️ Army", "ทัพแข็ง นักรบพอใจ": "stronger army, happy warriors", "📖 เรียนรู้": "📖 Learning",
  "ความรู้ คนฉลาดขึ้น": "knowledge, wiser people", "🪔 พิธีกรรม": "🪔 Ritual", "ผู้นำชอบธรรม ได้อิทธิพล": "legitimacy and influence", "🔨 สร้าง": "🔨 Building",
  "แสดงคำอธิบายยาวทุกจุด (ไม่ต้องกดเปิด)": "Show every long explanation (no need to open them)", "เลือกหลายเขตพร้อมกัน": "Pick several provinces", "▶ สั่งทำ 1 รอบ": "▶ Run one round",
 "🎲 ให้ขวัญเลือกครั้งนี้": "🎲 Let Khwan pick this time", "หรือให้ขวัญเลือกทุกครั้ง:": "or let Khwan pick every time:",
});

/* v1.30: stat labels shown inside picker options */
Object.assign(I18N_MOD, {
  "ป้องกันเมือง": "Town defence", "อิทธิพลฟื้น": "Influence regen", "ภัยร้าย": "Disasters", "ศัตรูบุก": "Invasions", "แนะนำ": "Recommended",
  "⚓ ริมทะเล": "⚓ Coastal", "ทางเลือก": "Routes", "${…} รูท": "{1} routes", "ไกลเมืองอื่นเฉลี่ย": "Avg distance to towns", "${…} ช่อง": "{1} cells",
  "ใช้เวลา": "Time", "โอกาส": "Chance", "ย่นทางทะเล": "Sea shortcut", "ต้องรวมศูนย์ ${…}": "Needs centralisation {1}", "ต้องปัญญาผู้คน ${…}": "Needs wisdom {1}",
  "ต้องรู้${…}": "Needs {1}", "ภาษี": "Tax", "คนต่างวัฒนธรรม": "Other cultures", "ภาระ": "Burden", "เน้น ${…}": "Favours {1}", "ทุกอย่างพอๆ กัน": "Everything evenly",
  "ไปเมืองอื่นของเรา": "To another of our towns", "การค้าต่อปลาย": "Trade per end", "กันไว้": "Kept back", "ข้าหลวงใช้ได้ตอนนี้": "Governors can spend now",
  "ตีได้": "Siege", "~${…}%/ปี": "~{1}%/yr", "ป้อม": "Forts", "ใช้ได้ตอนนี้": "Usable now", "ใกล้ความเชื่อผี": "Close to spirit faith",
  "ความสามารถ": "Ability", "อาจได้นิสัย": "May gain trait", "คน": "People", "ทรัพย์": "Treasury", "ภักดี": "Loyalty", "รวมศูนย์": "Centralisation", "การค้า": "Trade", "ระยะทาง": "Distance", "ไม่มี": "None",
});
