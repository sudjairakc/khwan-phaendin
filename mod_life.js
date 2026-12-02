/* ขวัญแผ่นดิน — v1.28 local life events (mod_life)
 * Small happenings in one named town of ours: mines, weirs, granaries, crafts, fishing, wild animals, fires,
 * festivals and families. They hang on the new works (mine, weir, granary, craft, fishery) and on the land itself,
 * so what you build and where you live shapes the stories you get. Uses rng() only. */

function lif_regs(test) { return playerRegions().filter((r) => test(r)).map((r) => r.id).sort(); }
function lif_bld(line, n = 1) { return (r) => bldLevel(r, line) >= n; }
function lif_reg(rid) { return S.regions[rid]; }
function lif_loy(rid, v) { const r = lif_reg(rid); if (r) r.loyalty = clamp(r.loyalty + v, 0, 100); return v; }
function lif_pop(rid, pctv) { const r = lif_reg(rid); if (r) r.pop = Math.max(300, r.pop * (1 + pctv / 100)); }
function lif_era() { return S.year < 1500 ? 0 : S.year < 1900 ? 1 : 2; }
function lif_own(p) { return S.regions[p.r] && S.regions[p.r].owner === "P"; }
const lif_gone = [{ label: "เรื่องนี้ผ่านไปแล้ว", hint: "เมืองนี้ไม่ได้อยู่กับเราแล้ว", act: () => "" }];
const lif_txt = (s, rid, v) => `${s}${v ? ` · ภักดีที่${regName(rid)} ${v > 0 ? "+" : ""}${v}` : ""}`;

/* each entry: when it can happen, which towns, and the event itself */
const LIFE = [
  { id: "life_ore", regs: () => lif_regs(lif_bld("mine")), w: 1 },
  { id: "life_cavein", regs: () => lif_regs(lif_bld("mine")), w: 0.8 },
  { id: "life_weir", regs: () => lif_regs(lif_bld("weir")), w: 1 },
  { id: "life_water", regs: () => (playerRegions().length >= 2 ? lif_regs(lif_bld("weir")) : []), w: 0.7 },
  { id: "life_dearth", regs: () => lif_regs((r) => ["plain", "plateau", "jungle", "coast"].includes(REG[r.id].terrain)), w: 0.9 },
  { id: "life_rats", regs: () => lif_regs((r) => ["plain", "plateau", "coast"].includes(REG[r.id].terrain)), w: 0.7 },
  { id: "life_craft", regs: () => lif_regs(lif_bld("craft")), w: 1 },
  { id: "life_fish", regs: () => lif_regs(lif_bld("fishery")), w: 1 },
  { id: "life_elephant", regs: () => (S.year < 1950 ? lif_regs((r) => ["jungle", "mountain", "highland"].includes(REG[r.id].terrain)) : []), w: 0.8 },
  { id: "life_tiger", regs: () => (S.year < 1900 ? lif_regs((r) => ["jungle", "mountain"].includes(REG[r.id].terrain)) : []), w: 0.6 },
  { id: "life_bangfai", regs: () => (S.year > 500 ? lif_regs((r) => REG[r.id].terrain === "plateau") : []), w: 0.8 },
  { id: "life_prodigy", regs: () => lif_regs(() => true), w: 0.8 },
  { id: "life_mill", regs: () => (S.year > 1860 ? lif_regs((r) => bldLevel(r, "farm") >= 2) : []), w: 0.7 },
  { id: "life_pirates", regs: () => lif_regs((r) => MAP.coastal[r.id] && bldLevel(r, "port") >= 1), w: 0.8 },
  { id: "life_fire", regs: () => lif_regs((r) => bldLevel(r, "market") >= 1 || bldLevel(r, "city") >= 1), w: 0.8 },
  { id: "life_wedding", regs: () => (playerRegions().length >= 2 ? lif_regs(() => true) : []), w: 0.6 },
];
function lifTick(dt) {
  if (S.year < -1800 || !playerRegions().length) return;
  if (S.cooldown.life && S.cooldown.life > S.year) return;
  if (!chance(0.05, dt)) return;
  const opts = LIFE.map((L) => ({ L, regs: S.cooldown[L.id] && S.cooldown[L.id] > S.year ? [] : L.regs() })).filter((x) => x.regs.length);
  if (!opts.length) return;
  const tot = opts.reduce((a, x) => a + x.L.w, 0); let k = rng() * tot, o = opts[0];
  for (const x of opts) { k -= x.L.w; if (k <= 0) { o = x; break; } }
  const r = o.regs[Math.floor(rng() * o.regs.length)];
  const others = playerRegions().map((x) => x.id).filter((x) => x !== r).sort();
  const r2 = others.length ? others[Math.floor(rng() * others.length)] : null;
  S.cooldown.life = S.year + 6; S.cooldown[o.L.id] = S.year + 45;
  queueEvent(o.L.id, { r, r2 });
}

Object.assign(EV, {
  life_ore: {
    title: (p) => `ขุดพบสายแร่ใหม่ที่${regName(p.r)}`,
    body: (p) => { const o = bldOres(p.r).map((x) => BLD_ORE[x]); return `คนงานเหมืองที่${regName(p.r)}เจอสาย${o.length ? o[0] : "แร่"}เส้นใหญ่ใต้ภูเขา ชาวบ้านลือกันว่าผีเจ้าที่ประทานให้ หัวหน้าเหมืองถามว่าจะเอาอย่างไร`; },
    choices: (p) => !lif_own(p) ? lif_gone : [
      { label: "เร่งขุดเข้าคลังหลวง", hint: "ทรัพย์ +18 · คนงานเหนื่อย ภักดีในเมืองนี้ −5", act: () => { S.player.treasury += 18; return lif_txt("ได้แร่เข้าคลัง ทรัพย์ +18", p.r, lif_loy(p.r, -5)); } },
      { label: "แบ่งกำไรให้ชาวบ้าน", hint: "ทรัพย์ +7 · ภักดีในเมืองนี้ +6", act: () => { S.player.treasury += 7; return lif_txt("ชาวบ้านได้ส่วนแบ่ง ทรัพย์ +7", p.r, lif_loy(p.r, 6)); } },
      { label: "ทำพิธีขอบคุณผีเจ้าที่", hint: "ทรัพย์ +10 · ชอบธรรม +2", act: () => { S.player.treasury += 10; return fx({ legit: 2 }) + " · ทรัพย์ +10"; } },
    ],
  },
  life_cavein: {
    title: (p) => `เหมืองถล่มที่${regName(p.r)}`,
    body: (p) => `อุโมงค์เหมืองที่${regName(p.r)}ถล่มลงหลังฝนตกหนัก คนงานติดอยู่ข้างใน ญาติพี่น้องมารอหน้าปากเหมือง`,
    choices: (p) => !lif_own(p) ? lif_gone : [
      { label: "ระดมคนขุดช่วยและดูแลครอบครัว", hint: "ทรัพย์ −10 · ภักดีในเมืองนี้ +4", disabled: S.player.treasury < 10, act: () => { S.player.treasury -= 10; return lif_txt("ช่วยคนงานออกมาได้หลายคน", p.r, lif_loy(p.r, 4)); } },
      { label: "สั่งขุดแร่ต่อ ไม่ให้งานหยุด", hint: "ภักดีในเมืองนี้ −8 เสถียรภาพ −2", act: () => fx({ stab: -2 }) + " · " + lif_txt("งานเดินต่อ แต่คนโกรธ", p.r, lif_loy(p.r, -8)) },
      { label: "ปิดเหมืองทำพิธีขอขมา", hint: "การค้า −2 · ชอบธรรม +1", act: () => fx({ trade: -2, legit: 1 }) },
    ],
  },
  life_weir: {
    title: (p) => `น้ำหลากพัดฝายที่${regName(p.r)}พัง`,
    body: (p) => `ฝนต้นฤดูมาแรงกว่าทุกปี น้ำป่าพัดฝายของ${regName(p.r)}ขาด ถ้าไม่ซ่อมก่อนดำนา ข้าวปีนี้จะไม่พอกิน`,
    choices: (p) => !lif_own(p) ? lif_gone : [
      { label: "เกณฑ์ชาวบ้านลงแขกซ่อม", hint: "ไม่เสียทรัพย์ · ภักดีในเมืองนี้ −3", act: () => lif_txt("ซ่อมฝายเสร็จทันดำนา", p.r, lif_loy(p.r, -3)) },
      { label: "จ้างนายช่างฝายมาซ่อมให้แข็งกว่าเดิม", hint: "ทรัพย์ −12 · ภักดีในเมืองนี้ +2", disabled: S.player.treasury < 12, act: () => { S.player.treasury -= 12; return lif_txt("ได้ฝายใหม่ที่แข็งกว่าเดิม", p.r, lif_loy(p.r, 2)); } },
      { label: "ปล่อยไว้ก่อน", hint: "ฝายลดลง 1 ระดับ · คนในเมืองนี้ −3%", act: () => { const r = lif_reg(p.r); if (r.bld && r.bld.weir) r.bld.weir--; lif_pop(p.r, -3); return `ฝายที่${regName(p.r)}พัง ข้าวไม่พอ`; } },
    ],
  },
  life_water: {
    title: (p) => `ต้นน้ำกับปลายน้ำแย่งน้ำกันที่${regName(p.r)}`,
    body: (p) => `ปีนี้ฝนน้อย หมู่บ้านต้นน้ำที่${regName(p.r)}กั้นลำเหมืองไว้ใช้เอง ชาวบ้านปลายน้ำจาก${regName(p.r2 || p.r)}ถือพร้าถือไม้มาขอส่วนแบ่ง`,
    choices: (p) => !lif_own(p) ? lif_gone : [
      { label: "ให้แก่ฝายตัดสินตามจารีตเหมืองฝาย", hint: "อิทธิพล −3 · กลมเกลียว +3", disabled: S.player.influence < 3, act: () => { S.player.influence -= 3; return fx({ cohesion: 3 }); } },
      { label: "ให้ต้นน้ำได้ก่อน", hint: `ภักดีที่${regName(p.r)} +4 ที่${regName(p.r2 || p.r)} −6`, act: () => { lif_loy(p.r, 4); if (p.r2) lif_loy(p.r2, -6); return "ต้นน้ำพอใจ ปลายน้ำไม่พอใจ"; } },
      { label: "ขุดสระเพิ่มให้ทั้งสองฝั่ง", hint: "ทรัพย์ −15 · ภักดีทั้งสองเมือง +3", disabled: S.player.treasury < 15, act: () => { S.player.treasury -= 15; lif_loy(p.r, 3); if (p.r2) lif_loy(p.r2, 3); return "มีน้ำพอทั้งสองฝั่ง"; } },
    ],
  },
  life_dearth: {
    title: (p) => `ข้าวยากหมากแพงที่${regName(p.r)}`,
    body: (p) => `ฝนทิ้งช่วง ข้าวในนาที่${regName(p.r)}ลีบ ราคาข้าวขึ้นจนชาวบ้านต้องขุดหัวกลอยกิน`,
    choices: (p) => {
      if (!lif_own(p)) return lif_gone;
      const gran = playerRegions().some(lif_bld("granary"));
      return [
        { label: "เปิดยุ้งฉางแจกข้าว", hint: gran ? "ต้องมียุ้งฉาง · เสถียรภาพ +2 ภักดีในเมืองนี้ +5" : "ยังไม่มียุ้งฉางที่ไหนเลย", disabled: !gran, act: () => fx({ stab: 2 }) + " · " + lif_txt("แจกข้าวทั่วถึง", p.r, lif_loy(p.r, 5)) },
        { label: "ซื้อข้าวจากเมืองอื่นมาขายราคาถูก", hint: "ทรัพย์ −12 · ภักดีในเมืองนี้ +2", disabled: S.player.treasury < 12, act: () => { S.player.treasury -= 12; return lif_txt("ราคาข้าวลดลง", p.r, lif_loy(p.r, 2)); } },
        { label: "ปล่อยตามบุญตามกรรม", hint: "คนในเมืองนี้ −4% ภักดี −8", act: () => { lif_pop(p.r, -4); return lif_txt("ผู้คนอพยพหนีความอดอยาก", p.r, lif_loy(p.r, -8)); } },
      ];
    },
  },
  life_rats: {
    title: (p) => `หนูนาและเพลี้ยลงนาที่${regName(p.r)}`,
    body: (p) => `ฝูงหนูนาและเพลี้ยกระโดดกัดกินต้นข้าวที่${regName(p.r)}เป็นทุ่ง ๆ ชาวนาร้องขอความช่วยเหลือ`,
    choices: (p) => !lif_own(p) ? lif_gone : [
      { label: "ตั้งรางวัลหางหนูแลกข้าว", hint: "ทรัพย์ −5", disabled: S.player.treasury < 5, act: () => { S.player.treasury -= 5; return "หนูลดลงมาก นาส่วนใหญ่รอด"; } },
      { label: "ให้หมอผีทำพิธีไล่หนู", hint: "อิทธิพล −3 · ชอบธรรม +2", disabled: S.player.influence < 3, act: () => { S.player.influence -= 3; return fx({ legit: 2 }); } },
      { label: "ให้ชาวนาจัดการกันเอง", hint: "คนในเมืองนี้ −2%", act: () => { lif_pop(p.r, -2); return "ข้าวเสียหายไปบางส่วน"; } },
    ],
  },
  life_craft: {
    title: (p) => `ช่างฝีมือเลิศแห่ง${regName(p.r)}`,
    body: (p) => `${["ช่างปั้นหม้อ", "ช่างทอผ้าไหม", "นักออกแบบหนุ่มสาว"][lif_era()]}ที่${regName(p.r)}ทำงานงามจนพ่อค้าต่างเมืองมาขอซื้อ ราชสำนักก็อยากได้ไว้ประดับ`,
    choices: (p) => !lif_own(p) ? lif_gone : [
      { label: "เชิญเข้าเป็นช่างหลวง", hint: "ชอบธรรม +2 กลมเกลียว +2", act: () => fx({ legit: 2, cohesion: 2 }) },
      { label: "ส่งงานไปขายต่างแดน", hint: "ทรัพย์ +12 การค้า +1", act: () => { S.player.treasury += 12; return fx({ trade: 1 }) + " · ทรัพย์ +12"; } },
      { label: "ตั้งสำนักให้สอนลูกหลาน", hint: "ปัญญา +2 · ภักดีในเมืองนี้ +3", act: () => fx({ wisdom: 2 }) + " · " + lif_txt("", p.r, lif_loy(p.r, 3)) },
    ],
  },
  life_fish: {
    title: (p) => `ปลาชุมเต็มอ่าวที่${regName(p.r)}`,
    body: (p) => `ปีนี้ปลาทูและปลากะตักเข้าฝั่งที่${regName(p.r)}มากผิดปกติ เรือทุกลำกลับมาเต็มลำ`,
    choices: (p) => !lif_own(p) ? lif_gone : [
      { label: "หมักน้ำปลาและปลาเค็มส่งขาย", hint: "ทรัพย์ +10", act: () => { S.player.treasury += 10; return "ทรัพย์ +10"; } },
      { label: "แจกจ่ายให้เมืองที่ขาดอาหาร", hint: "เสถียรภาพ +2 · ภักดีในเมืองนี้ +3", act: () => fx({ stab: 2 }) + " · " + lif_txt("", p.r, lif_loy(p.r, 3)) },
    ],
  },
  life_elephant: {
    title: (p) => `ช้างป่าบุกไร่ที่${regName(p.r)}`,
    body: (p) => `โขลงช้างป่าออกจากป่าใหญ่มากินอ้อยและข้าวในไร่ของชาวบ้าน${regName(p.r)} เหยียบกระท่อมพังไปหลายหลัง`,
    choices: (p) => !lif_own(p) ? lif_gone : [
      { label: "ส่งหมอช้างคล้องมาฝึก", hint: hasTech("elephant") ? "ทรัพย์ +6 · ได้ช้างศึก (กำลังรบ +5% 30 ปี)" : "ต้องรู้วิธีคล้องช้าง (วิทยาการช้างศึก)", disabled: !hasTech("elephant"),
        act: () => { S.player.treasury += 6; S.player.lasting.push({ name: "ช้างศึกจากป่า", mods: { mil: 0.05 }, desc: `คล้องได้ที่${regName(p.r)}`, until: S.year + 30 }); return "ได้ช้างเข้ากองทัพ"; } },
      { label: "ตีเกราะเคาะไม้จุดไฟไล่", hint: "ภักดีในเมืองนี้ −2", act: () => lif_txt("ช้างกลับเข้าป่า แต่ไร่เสียหาย", p.r, lif_loy(p.r, -2)) },
      { label: "ทำพิธีขอเจ้าป่า", hint: "อิทธิพล −3 · ชอบธรรม +1 ภักดีในเมืองนี้ +2", disabled: S.player.influence < 3, act: () => { S.player.influence -= 3; return fx({ legit: 1 }) + " · " + lif_txt("", p.r, lif_loy(p.r, 2)); } },
    ],
  },
  life_tiger: {
    title: (p) => `เสือกินคนที่${regName(p.r)}`,
    body: (p) => `เสือโคร่งตัวใหญ่คาบคนหาของป่าที่${regName(p.r)}ไปแล้วสามคน ไม่มีใครกล้าเข้าป่า`,
    choices: (p) => !lif_own(p) ? lif_gone : [
      { label: "ตั้งรางวัลให้พรานล่าเสือ", hint: "ทรัพย์ −5 · ชอบธรรม +2", disabled: S.player.treasury < 5, act: () => { S.player.treasury -= 5; return fx({ legit: 2 }) + " · พรานล่าเสือได้"; } },
      { label: "ให้ชาวบ้านรวมกันอยู่ในรั้วเมือง", hint: "ภักดีในเมืองนี้ −2", act: () => lif_txt("ปลอดภัยขึ้น แต่หาของป่าไม่ได้", p.r, lif_loy(p.r, -2)) },
    ],
  },
  life_bangfai: {
    title: (p) => `งานบุญบั้งไฟขอฝนที่${regName(p.r)}`,
    body: (p) => `เดือนหกชาวบ้าน${regName(p.r)}ตั้งบั้งไฟเรียงราย จะจุดขึ้นฟ้าบอกพญาแถนให้ส่งฝนลงมา เขาเชิญคนจากเมืองหลวงไปร่วมงาน`,
    choices: (p) => !lif_own(p) ? lif_gone : [
      { label: "ส่งคนไปร่วมงานพร้อมของรางวัล", hint: "ทรัพย์ −6 · กลมเกลียว +3 ชอบธรรม +2", disabled: S.player.treasury < 6, act: () => { S.player.treasury -= 6; return fx({ cohesion: 3, legit: 2 }); } },
      { label: "อวยพรจากที่ไกล", hint: "ภักดีในเมืองนี้ +1", act: () => lif_txt("ชาวบ้านจุดบั้งไฟกันเอง", p.r, lif_loy(p.r, 1)) },
      { label: "ห้ามเพราะเปลืองดินปืน", hint: "กลมเกลียว −3", act: () => fx({ cohesion: -3 }) },
    ],
  },
  life_prodigy: {
    title: (p) => `เด็กฉลาดแห่ง${regName(p.r)}`,
    body: (p) => `ลูกชาวนาคนหนึ่งที่${regName(p.r)}${["จำตำรายาได้ทั้งเล่มตั้งแต่ยังเล็ก", "อ่านคัมภีร์ออกเองโดยไม่มีใครสอน", "สอบได้ที่หนึ่งของแผ่นดิน"][lif_era()]} ผู้ใหญ่บ้านถามว่าจะส่งไปเรียนต่อที่ไหน`,
    choices: (p) => !lif_own(p) ? lif_gone : [
      { label: "ส่งเข้าเมืองหลวงด้วยทุนหลวง", hint: "ทรัพย์ −5 · ปัญญา +2 ความรู้เพิ่ม", disabled: S.player.treasury < 5, act: () => { S.player.treasury -= 5; return fx({ wisdom: 2, knowledge: 20 }); } },
      { label: "ให้บวชเรียนที่วัด", hint: "ปัญญา +1 ชอบธรรม +1", act: () => fx({ wisdom: 1, legit: 1 }) },
      { label: "ให้ช่วยพ่อแม่ทำนา", hint: "ไม่มีผล", act: () => "" },
    ],
  },
  life_mill: {
    title: (p) => `พ่อค้าต่างถิ่นขอตั้งโรงสีที่${regName(p.r)}`,
    body: (p) => `พ่อค้าต่างถิ่นขอเช่าที่ริมน้ำที่${regName(p.r)}ตั้งโรงสีไฟ จะรับซื้อข้าวเปลือกทั้งเมือง ชาวนาบางส่วนกลัวถูกกดราคา`,
    choices: (p) => !lif_own(p) ? lif_gone : [
      { label: "อนุญาต", hint: "การค้า +2 ทรัพย์ +6 · ภักดีในเมืองนี้ −2", act: () => { S.player.treasury += 6; return fx({ trade: 2 }) + " · " + lif_txt("", p.r, lif_loy(p.r, -2)); } },
      { label: "ให้สหกรณ์ชาวนาตั้งโรงสีเอง", hint: "ทรัพย์ −10 · ภักดีในเมืองนี้ +4 กลมเกลียว +1", disabled: S.player.treasury < 10, act: () => { S.player.treasury -= 10; return fx({ cohesion: 1 }) + " · " + lif_txt("", p.r, lif_loy(p.r, 4)); } },
      { label: "ไม่อนุญาต", hint: "ไม่มีผล", act: () => "" },
    ],
  },
  life_pirates: {
    title: (p) => `โจรสลัดปล้นเรือสินค้านอก${regName(p.r)}`,
    body: (p) => `เรือโจรสลัดดักปล้นเรือสินค้าที่ออกจากท่า${regName(p.r)} พ่อค้าไม่กล้าออกเรือ`,
    choices: (p) => {
      if (!lif_own(p)) return lif_gone;
      const odds = clamp(0.35 + armyPower() / 60 + bldLevel(lif_reg(p.r), "port") * 0.05, 0.2, 0.9);
      return [
        { label: "ส่งเรือรบออกปราบ", hint: `โอกาส ${pct(odds)}% · สำเร็จ: การค้า +2 · พลาด: เหนื่อยล้า +3`, act: () => rng() < odds ? fx({ trade: 2, legit: 1 }) + " · ปราบโจรสลัดได้" : fx({ weariness: 3 }) + " · โจรหนีไปได้" },
        { label: "จ่ายค่าผ่านทางให้หัวหน้าโจร", hint: "ทรัพย์ −8", disabled: S.player.treasury < 8, act: () => { S.player.treasury -= 8; return "โจรปล่อยเรือผ่าน"; } },
        { label: "ปิดท่าสักพัก", hint: "การค้า −3", act: () => fx({ trade: -3 }) },
      ];
    },
  },
  life_fire: {
    title: (p) => `ไฟไหม้ตลาดกลาง${regName(p.r)}`,
    body: (p) => `ไฟจากเตาหุงข้าวลามไปทั่วห้องแถวไม้ในตลาด${regName(p.r)} ร้านค้าวอดไปครึ่งตลาด`,
    choices: (p) => !lif_own(p) ? lif_gone : [
      { label: "ช่วยสร้างตลาดใหม่", hint: "ทรัพย์ −12 · ภักดีในเมืองนี้ +4", disabled: S.player.treasury < 12, act: () => { S.player.treasury -= 12; return lif_txt("ตลาดกลับมาคึกคัก", p.r, lif_loy(p.r, 4)); } },
      { label: "ให้พ่อค้าออกเงินกันเอง", hint: "การค้า −1 · ภักดีในเมืองนี้ −4", act: () => fx({ trade: -1 }) + " · " + lif_txt("", p.r, lif_loy(p.r, -4)) },
      { label: "ออกกฎสร้างด้วยอิฐเว้นแนวกันไฟ", hint: "อิทธิพล −4 · รวมศูนย์ +2 ปัญญา +1", disabled: S.player.influence < 4, act: () => { S.player.influence -= 4; return fx({ central: 2, wisdom: 1 }); } },
    ],
  },
  life_wedding: {
    title: (p) => `ตระกูลใหญ่แห่ง${regName(p.r)}ขอดองกับ${regName(p.r2 || p.r)}`,
    body: (p) => `ผู้นำตระกูลใหญ่ของ${regName(p.r)}จะแต่งลูกสาวกับลูกชายเจ้าเมือง${regName(p.r2 || p.r)} ทั้งสองฝ่ายขอให้ราชสำนักเป็นเกียรติในงาน`,
    choices: (p) => !lif_own(p) ? lif_gone : [
      { label: "ส่งของขวัญและไปร่วมงาน", hint: "ทรัพย์ −6 · ภักดีทั้งสองเมือง +4 กลมเกลียว +2", disabled: S.player.treasury < 6, act: () => { S.player.treasury -= 6; lif_loy(p.r, 4); if (p.r2) lif_loy(p.r2, 4); return fx({ cohesion: 2 }); } },
      { label: "อวยพรอย่างเดียว", hint: "ภักดีทั้งสองเมือง +1", act: () => { lif_loy(p.r, 1); if (p.r2) lif_loy(p.r2, 1); return "งานผ่านไปด้วยดี"; } },
    ],
  },
});

MODS.push({
  id: "life",
  tick(dt) { lifTick(dt); },
  fuzz(r) { if (r() < 0.05) { S.cooldown.life = 0; } },
});

GUIDE_MOD.push({ id: "life_events", title: "เรื่องเล่าในท้องถิ่น", body: [
  "เมืองของเรามีเรื่องเกิดขึ้นเองเป็นระยะ: เหมืองเจอแร่หรือถล่ม ฝายพัง แย่งน้ำ ข้าวยาก หนูลงนา ช้างป่า เสือ งานบุญบั้งไฟ ไฟไหม้ตลาด โจรสลัด เด็กฉลาด และงานแต่งระหว่างตระกูล",
  "เรื่องที่เกิดขึ้นกับสิ่งที่เราสร้างและภูมิประเทศของเมือง เช่น มีเหมืองจึงมีข่าวแร่ มียุ้งฉางจึงเปิดแจกข้าวได้ มีท่าเรือจึงเจอโจรสลัด",
  "สิ่งก่อสร้างใหม่: เหมืองแร่ (ต้องมีแร่หรือเป็นภูเขา) ฝายและอ่างเก็บน้ำ ยุ้งฉาง หัตถกรรม และประมงกับนาเกลือ (ติดทะเล)"] });

if (typeof I18N_MOD !== "undefined") Object.assign(I18N_MOD, {
  "เรื่องนี้ผ่านไปแล้ว": "This has passed", "เมืองนี้ไม่ได้อยู่กับเราแล้ว": "This town is no longer ours", "${…}${…}": "{1}{2}", " · ภักดีที่${…} ${…}${…}": " · Loyalty at {1} {2}{3}",
  "ขุดพบสายแร่ใหม่ที่${…}": "A new ore vein at {1}", "คนงานเหมืองที่${…}เจอสาย${…}เส้นใหญ่ใต้ภูเขา ชาวบ้านลือกันว่าผีเจ้าที่ประทานให้ หัวหน้าเหมืองถามว่าจะเอาอย่างไร": "Miners at {1} struck a rich vein of {2} under the hill. People say the local spirit gave it; the mine boss asks what to do",
  "แร่": "ore", "เร่งขุดเข้าคลังหลวง": "Dig hard for the royal treasury", "ทรัพย์ +18 · คนงานเหนื่อย ภักดีในเมืองนี้ −5": "Treasury +18 · Worn-out miners, loyalty here −5", "ได้แร่เข้าคลัง ทรัพย์ +18": "Ore to the treasury, +18",
  "แบ่งกำไรให้ชาวบ้าน": "Share the profit with villagers", "ทรัพย์ +7 · ภักดีในเมืองนี้ +6": "Treasury +7 · Loyalty here +6", "ชาวบ้านได้ส่วนแบ่ง ทรัพย์ +7": "Villagers got a share, treasury +7",
  "ทำพิธีขอบคุณผีเจ้าที่": "Thank the local spirit", "ทรัพย์ +10 · ชอบธรรม +2": "Treasury +10 · Legitimacy +2",
  "เหมืองถล่มที่${…}": "Mine collapse at {1}", "อุโมงค์เหมืองที่${…}ถล่มลงหลังฝนตกหนัก คนงานติดอยู่ข้างใน ญาติพี่น้องมารอหน้าปากเหมือง": "A tunnel at {1} caved in after heavy rain. Miners are trapped; families wait at the entrance",
  "ระดมคนขุดช่วยและดูแลครอบครัว": "Dig them out and care for the families", "ทรัพย์ −10 · ภักดีในเมืองนี้ +4": "Treasury −10 · Loyalty here +4", "ช่วยคนงานออกมาได้หลายคน": "Many miners were saved",
  "สั่งขุดแร่ต่อ ไม่ให้งานหยุด": "Keep mining, no stopping", "ภักดีในเมืองนี้ −8 เสถียรภาพ −2": "Loyalty here −8 Stability −2", "งานเดินต่อ แต่คนโกรธ": "Work goes on, people are angry",
  "ปิดเหมืองทำพิธีขอขมา": "Close the mine for an atonement rite", "การค้า −2 · ชอบธรรม +1": "Trade −2 · Legitimacy +1",
  "น้ำหลากพัดฝายที่${…}พัง": "Flood breaks the weir at {1}", "ฝนต้นฤดูมาแรงกว่าทุกปี น้ำป่าพัดฝายของ${…}ขาด ถ้าไม่ซ่อมก่อนดำนา ข้าวปีนี้จะไม่พอกิน": "Early rains came hard and broke the weir at {1}. Unless it is mended before planting, there will not be enough rice",
  "เกณฑ์ชาวบ้านลงแขกซ่อม": "Call villagers to mend it together", "ไม่เสียทรัพย์ · ภักดีในเมืองนี้ −3": "No cost · Loyalty here −3", "ซ่อมฝายเสร็จทันดำนา": "The weir is mended in time",
  "จ้างนายช่างฝายมาซ่อมให้แข็งกว่าเดิม": "Hire a weir master to build it stronger", "ทรัพย์ −12 · ภักดีในเมืองนี้ +2": "Treasury −12 · Loyalty here +2", "ได้ฝายใหม่ที่แข็งกว่าเดิม": "A stronger new weir",
  "ปล่อยไว้ก่อน": "Leave it for now", "ฝายลดลง 1 ระดับ · คนในเมืองนี้ −3%": "Weir down one level · People here −3%", "ฝายที่${…}พัง ข้าวไม่พอ": "The weir at {1} is broken; not enough rice",
  "ต้นน้ำกับปลายน้ำแย่งน้ำกันที่${…}": "Upstream and downstream fight over water at {1}", "ปีนี้ฝนน้อย หมู่บ้านต้นน้ำที่${…}กั้นลำเหมืองไว้ใช้เอง ชาวบ้านปลายน้ำจาก${…}ถือพร้าถือไม้มาขอส่วนแบ่ง": "Little rain this year. Upstream villages at {1} dammed the channel for themselves; people from {2} downstream came with machetes and sticks for their share",
  "ให้แก่ฝายตัดสินตามจารีตเหมืองฝาย": "Let the weir elders judge by custom", "อิทธิพล −3 · กลมเกลียว +3": "Influence −3 · Cohesion +3",
  "ให้ต้นน้ำได้ก่อน": "Upstream first", "ภักดีที่${…} +4 ที่${…} −6": "Loyalty at {1} +4, at {2} −6", "ต้นน้ำพอใจ ปลายน้ำไม่พอใจ": "Upstream happy, downstream not",
  "ขุดสระเพิ่มให้ทั้งสองฝั่ง": "Dig new ponds for both", "ทรัพย์ −15 · ภักดีทั้งสองเมือง +3": "Treasury −15 · Loyalty in both towns +3", "มีน้ำพอทั้งสองฝั่ง": "Enough water for both",
  "ข้าวยากหมากแพงที่${…}": "Hunger at {1}", "ฝนทิ้งช่วง ข้าวในนาที่${…}ลีบ ราคาข้าวขึ้นจนชาวบ้านต้องขุดหัวกลอยกิน": "The rains stopped; the rice at {1} is thin and so dear that people dig wild yams to eat",
  "เปิดยุ้งฉางแจกข้าว": "Open the granaries", "ต้องมียุ้งฉาง · เสถียรภาพ +2 ภักดีในเมืองนี้ +5": "Needs a granary · Stability +2 Loyalty here +5", "ยังไม่มียุ้งฉางที่ไหนเลย": "No granary anywhere yet", "แจกข้าวทั่วถึง": "Rice for everyone",
  "ซื้อข้าวจากเมืองอื่นมาขายราคาถูก": "Buy rice elsewhere and sell it cheap", "ราคาข้าวลดลง": "Rice prices fall",
  "ปล่อยตามบุญตามกรรม": "Leave it to fate", "คนในเมืองนี้ −4% ภักดี −8": "People here −4% Loyalty −8", "ผู้คนอพยพหนีความอดอยาก": "People flee the hunger",
  "หนูนาและเพลี้ยลงนาที่${…}": "Rats and planthoppers in the fields of {1}", "ฝูงหนูนาและเพลี้ยกระโดดกัดกินต้นข้าวที่${…}เป็นทุ่ง ๆ ชาวนาร้องขอความช่วยเหลือ": "Rats and planthoppers strip whole fields at {1}; farmers ask for help",
  "ตั้งรางวัลหางหนูแลกข้าว": "Pay rice for rat tails", "ทรัพย์ −5": "Treasury −5", "หนูลดลงมาก นาส่วนใหญ่รอด": "Far fewer rats; most fields saved",
  "ให้หมอผีทำพิธีไล่หนู": "Have the shaman drive the rats away", "อิทธิพล −3 · ชอบธรรม +2": "Influence −3 · Legitimacy +2", "ให้ชาวนาจัดการกันเอง": "Let farmers handle it", "คนในเมืองนี้ −2%": "People here −2%", "ข้าวเสียหายไปบางส่วน": "Some rice was lost",
  "ช่างฝีมือเลิศแห่ง${…}": "The master craftsman of {1}", "${…}ที่${…}ทำงานงามจนพ่อค้าต่างเมืองมาขอซื้อ ราชสำนักก็อยากได้ไว้ประดับ": "A {1} at {2} makes work so fine that foreign merchants come to buy, and the court wants it too",
  "ช่างปั้นหม้อ": "potter", "ช่างทอผ้าไหม": "silk weaver", "นักออกแบบหนุ่มสาว": "young designer",
  "เชิญเข้าเป็นช่างหลวง": "Make them a royal artisan", "ชอบธรรม +2 กลมเกลียว +2": "Legitimacy +2 Cohesion +2", "ส่งงานไปขายต่างแดน": "Sell the work abroad", "ทรัพย์ +12 การค้า +1": "Treasury +12 Trade +1", "ทรัพย์ +12": "Treasury +12",
  "ตั้งสำนักให้สอนลูกหลาน": "Open a school to teach the young", "ปัญญา +2 · ภักดีในเมืองนี้ +3": "Wisdom +2 · Loyalty here +3",
  "ปลาชุมเต็มอ่าวที่${…}": "The bay at {1} is full of fish", "ปีนี้ปลาทูและปลากะตักเข้าฝั่งที่${…}มากผิดปกติ เรือทุกลำกลับมาเต็มลำ": "Mackerel and anchovy crowd the shore at {1}; every boat comes back full",
  "หมักน้ำปลาและปลาเค็มส่งขาย": "Make fish sauce and salt fish to sell", "ทรัพย์ +10": "Treasury +10", "แจกจ่ายให้เมืองที่ขาดอาหาร": "Send it to hungry towns", "เสถียรภาพ +2 · ภักดีในเมืองนี้ +3": "Stability +2 · Loyalty here +3",
  "ช้างป่าบุกไร่ที่${…}": "Wild elephants raid the fields of {1}", "โขลงช้างป่าออกจากป่าใหญ่มากินอ้อยและข้าวในไร่ของชาวบ้าน${…} เหยียบกระท่อมพังไปหลายหลัง": "A herd of wild elephants left the deep forest to eat cane and rice at {1}, trampling several huts",
  "ส่งหมอช้างคล้องมาฝึก": "Send elephant masters to catch and train them", "ทรัพย์ +6 · ได้ช้างศึก (กำลังรบ +5% 30 ปี)": "Treasury +6 · War elephants (military +5% for 30 years)", "ต้องรู้วิธีคล้องช้าง (วิทยาการช้างศึก)": "Needs elephant catching (War Elephants tech)",
  "ได้ช้างเข้ากองทัพ": "Elephants join the army", "ช้างศึกจากป่า": "War elephants from the forest", "คล้องได้ที่${…}": "Caught at {1}",
  "ตีเกราะเคาะไม้จุดไฟไล่": "Beat drums and light fires to drive them off", "ภักดีในเมืองนี้ −2": "Loyalty here −2", "ช้างกลับเข้าป่า แต่ไร่เสียหาย": "The elephants went back, but fields are ruined",
  "ทำพิธีขอเจ้าป่า": "Pray to the forest lord", "อิทธิพล −3 · ชอบธรรม +1 ภักดีในเมืองนี้ +2": "Influence −3 · Legitimacy +1 Loyalty here +2",
  "เสือกินคนที่${…}": "A man-eating tiger at {1}", "เสือโคร่งตัวใหญ่คาบคนหาของป่าที่${…}ไปแล้วสามคน ไม่มีใครกล้าเข้าป่า": "A huge tiger has taken three forest gatherers at {1}; no one dares enter the forest",
  "ตั้งรางวัลให้พรานล่าเสือ": "Offer a reward to hunters", "ทรัพย์ −5 · ชอบธรรม +2": "Treasury −5 · Legitimacy +2", "พรานล่าเสือได้": "The hunters got the tiger",
  "ให้ชาวบ้านรวมกันอยู่ในรั้วเมือง": "Keep people inside the town fence", "ปลอดภัยขึ้น แต่หาของป่าไม่ได้": "Safer, but no forest food",
  "งานบุญบั้งไฟขอฝนที่${…}": "Rocket festival for rain at {1}", "เดือนหกชาวบ้าน${…}ตั้งบั้งไฟเรียงราย จะจุดขึ้นฟ้าบอกพญาแถนให้ส่งฝนลงมา เขาเชิญคนจากเมืองหลวงไปร่วมงาน": "In the sixth month the people of {1} line up rockets to fire at the sky so Phaya Thaen sends rain, and invite the capital to join",
  "ส่งคนไปร่วมงานพร้อมของรางวัล": "Send people with prizes", "ทรัพย์ −6 · กลมเกลียว +3 ชอบธรรม +2": "Treasury −6 · Cohesion +3 Legitimacy +2", "อวยพรจากที่ไกล": "Bless it from afar", "ภักดีในเมืองนี้ +1": "Loyalty here +1",
  "ชาวบ้านจุดบั้งไฟกันเอง": "The villagers fire the rockets themselves", "ห้ามเพราะเปลืองดินปืน": "Ban it as a waste of powder", "กลมเกลียว −3": "Cohesion −3",
  "เด็กฉลาดแห่ง${…}": "The clever child of {1}", "ลูกชาวนาคนหนึ่งที่${…}${…} ผู้ใหญ่บ้านถามว่าจะส่งไปเรียนต่อที่ไหน": "A farmer's child at {1} {2}. The village head asks where to send them to study",
  "จำตำรายาได้ทั้งเล่มตั้งแต่ยังเล็ก": "knew a whole book of remedies by heart while still small", "อ่านคัมภีร์ออกเองโดยไม่มีใครสอน": "learned to read the scriptures with no teacher", "สอบได้ที่หนึ่งของแผ่นดิน": "came first in the national exams",
  "ส่งเข้าเมืองหลวงด้วยทุนหลวง": "Send them to the capital on a royal grant", "ทรัพย์ −5 · ปัญญา +2 ความรู้เพิ่ม": "Treasury −5 · Wisdom +2, more knowledge", "ให้บวชเรียนที่วัด": "Let them study at the temple", "ปัญญา +1 ชอบธรรม +1": "Wisdom +1 Legitimacy +1",
  "ให้ช่วยพ่อแม่ทำนา": "Keep them on the farm", "ไม่มีผล": "No effect",
  "พ่อค้าต่างถิ่นขอตั้งโรงสีที่${…}": "Outside merchants want a rice mill at {1}", "พ่อค้าต่างถิ่นขอเช่าที่ริมน้ำที่${…}ตั้งโรงสีไฟ จะรับซื้อข้าวเปลือกทั้งเมือง ชาวนาบางส่วนกลัวถูกกดราคา": "Outside merchants want riverside land at {1} for a steam mill to buy the whole town's paddy; some farmers fear low prices",
  "อนุญาต": "Allow it", "การค้า +2 ทรัพย์ +6 · ภักดีในเมืองนี้ −2": "Trade +2 Treasury +6 · Loyalty here −2", "ให้สหกรณ์ชาวนาตั้งโรงสีเอง": "Let a farmers' co-op build its own mill", "ทรัพย์ −10 · ภักดีในเมืองนี้ +4 กลมเกลียว +1": "Treasury −10 · Loyalty here +4 Cohesion +1", "ไม่อนุญาต": "Refuse",
  "โจรสลัดปล้นเรือสินค้านอก${…}": "Pirates prey on ships off {1}", "เรือโจรสลัดดักปล้นเรือสินค้าที่ออกจากท่า${…} พ่อค้าไม่กล้าออกเรือ": "Pirate boats lie in wait for merchant ships leaving {1}; traders dare not sail",
  "ส่งเรือรบออกปราบ": "Send warships after them", "โอกาส ${…}% · สำเร็จ: การค้า +2 · พลาด: เหนื่อยล้า +3": "{1}% chance · Success: trade +2 · Fail: war weariness +3", "ปราบโจรสลัดได้": "Pirates crushed", "โจรหนีไปได้": "The pirates escaped",
  "จ่ายค่าผ่านทางให้หัวหน้าโจร": "Pay the pirate chief for passage", "ทรัพย์ −8": "Treasury −8", "โจรปล่อยเรือผ่าน": "The pirates let ships pass", "ปิดท่าสักพัก": "Close the port for a while", "การค้า −3": "Trade −3",
  "ไฟไหม้ตลาดกลาง${…}": "Fire in the market of {1}", "ไฟจากเตาหุงข้าวลามไปทั่วห้องแถวไม้ในตลาด${…} ร้านค้าวอดไปครึ่งตลาด": "A cooking fire spread through the wooden shophouses of the {1} market; half the shops burned",
  "ช่วยสร้างตลาดใหม่": "Help rebuild the market", "ตลาดกลับมาคึกคัก": "The market is busy again", "ให้พ่อค้าออกเงินกันเอง": "Let the merchants pay for it", "การค้า −1 · ภักดีในเมืองนี้ −4": "Trade −1 · Loyalty here −4",
  "ออกกฎสร้างด้วยอิฐเว้นแนวกันไฟ": "Order brick buildings and firebreaks", "อิทธิพล −4 · รวมศูนย์ +2 ปัญญา +1": "Influence −4 · Centralisation +2 Wisdom +1",
  "ตระกูลใหญ่แห่ง${…}ขอดองกับ${…}": "A great family of {1} seeks a marriage with {2}", "ผู้นำตระกูลใหญ่ของ${…}จะแต่งลูกสาวกับลูกชายเจ้าเมือง${…} ทั้งสองฝ่ายขอให้ราชสำนักเป็นเกียรติในงาน": "The head of a great family of {1} will marry his daughter to the son of the lord of {2}; both ask the court to honour the wedding",
  "ส่งของขวัญและไปร่วมงาน": "Send gifts and attend", "ทรัพย์ −6 · ภักดีทั้งสองเมือง +4 กลมเกลียว +2": "Treasury −6 · Loyalty in both towns +4 Cohesion +2", "อวยพรอย่างเดียว": "Just send blessings", "ภักดีทั้งสองเมือง +1": "Loyalty in both towns +1", "งานผ่านไปด้วยดี": "The wedding went well",
  "เรื่องเล่าในท้องถิ่น": "Local stories",
  // new buildings (devdata.js)
  "เหมืองแร่": "Mine", "ต้องมีแร่ในพื้นที่ หรือเป็นเขตภูเขา": "Needs ore in the ground or mountains", "บ่อแร่และเหมืองหาบ": "Ore pits", "เหมืองอุโมงค์": "Tunnel mine", "เหมืองฉีดและเหมืองหลวง": "Hydraulic and royal mines",
  "เหมืองเครื่องจักรไอน้ำ": "Steam-powered mine", "เรือขุดและเหมืองไฟฟ้า": "Dredges and electric mines", "เหมืองอัตโนมัติ": "Automated mine", "บ่อ${…}": "{1} pits",
  "เกลือ": "salt", "เหล็ก": "iron", "ทองแดง": "copper", "ดีบุก": "tin", "ทอง": "gold", "พลอย": "gems", "หยก": "jade",
  "ฝายและอ่างเก็บน้ำ": "Weirs and reservoirs", "ต้องมีลำน้ำ (ไม่ใช่เกาะ ทะเลทราย หรือทุ่งหญ้า)": "Needs a river (not an island, desert or steppe)", "ฝายไม้ไผ่ของชาวบ้าน": "Village bamboo weir",
  "ฝายหินและลำเหมือง": "Stone weir and channels", "ทำนบและสระเก็บน้ำ": "Embankments and ponds", "อ่างเก็บน้ำ": "Reservoir", "เขื่อนอเนกประสงค์": "Multipurpose dam",
  "ยุ้งฉาง": "Granaries", "ยุ้งข้าวกลางหมู่บ้าน": "Village granary", "ฉางหลวงประจำเมือง": "Royal town granary", "คลังสำรองอาหาร": "Food reserve", "ไซโลและห้องเย็น": "Silos and cold stores",
  "หัตถกรรม": "Crafts", "หม้อดินและกี่ทอผ้า": "Pottery and looms", "เตาเผาและโรงลูกปัด": "Kilns and bead works", "ช่างหลวงและเครื่องถ้วย": "Royal artisans and ceramics", "โรงทอไหมและผ้าพิมพ์": "Silk and print mills", "โอทอปและงานออกแบบ": "Local products and design",
  "ประมงและนาเกลือ": "Fishing and salt pans", "โป๊ะและเรือประมง": "Fish traps and boats", "นาเกลือทะเล": "Sea salt pans", "ท่าปลาและน้ำปลา": "Fish piers and fish sauce", "เรือประมงยนต์และห้องเย็น": "Motor trawlers and cold stores", "ฟาร์มทะเล": "Sea farms",
  "นาดำทดน้ำเข้าแปลง": "Transplanted, irrigated paddies", "พื้นที่นี้สร้างไม่ได้": "Cannot be built here",
  "ใครครองที่ไหน": "who holds where", "เขตปกครองของเรา": "our provinces", "คนกลุ่มไหนอยู่ที่ไหน": "which peoples live where", "ศาสนาที่คนนับถือมากสุด": "the main religion",
  "ภูเขา ที่ราบ ป่า ทะเล": "mountains, plains, forest, sea", "เมืองเราภักดีแค่ไหน · เพื่อนบ้านรักเราแค่ไหน": "how loyal our towns are · how friendly neighbours are",
  "สีแผนที่": "Map colours", "ระบายสีแผนที่ตาม": "Colour the map by", "เลือกว่าจะระบายสีแผนที่ตามอะไร": "Choose what the map colours show", "ชั้น": "Layers", "ชั้นที่แสดงบนแผนที่": "Layers shown on the map",
  "และ": " and ", " · แพ้ ${…}เสียคนและข้าว": " · Lost; {1} loses people and rice", "ทรัพย์ −12 · ภักดีในเมืองนี้ +4": "Treasury −12 · Loyalty here +4",
  "เมืองของเรามีเรื่องเกิดขึ้นเองเป็นระยะ: เหมืองเจอแร่หรือถล่ม ฝายพัง แย่งน้ำ ข้าวยาก หนูลงนา ช้างป่า เสือ งานบุญบั้งไฟ ไฟไหม้ตลาด โจรสลัด เด็กฉลาด และงานแต่งระหว่างตระกูล": "Things happen in our towns from time to time: ore finds and cave-ins, broken weirs, water quarrels, hunger, rats, wild elephants, tigers, rocket festivals, market fires, pirates, clever children and weddings between families",
  "เรื่องที่เกิดขึ้นกับสิ่งที่เราสร้างและภูมิประเทศของเมือง เช่น มีเหมืองจึงมีข่าวแร่ มียุ้งฉางจึงเปิดแจกข้าวได้ มีท่าเรือจึงเจอโจรสลัด": "They depend on what you build and the land: mines bring ore news, granaries let you hand out rice, ports attract pirates",
  "สิ่งก่อสร้างใหม่: เหมืองแร่ (ต้องมีแร่หรือเป็นภูเขา) ฝายและอ่างเก็บน้ำ ยุ้งฉาง หัตถกรรม และประมงกับนาเกลือ (ติดทะเล)": "New works: mines (need ore or mountains), weirs and reservoirs, granaries, crafts, and fishing and salt pans (coast)",
});
