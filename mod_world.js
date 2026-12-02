"use strict";
/* ============================================================
 * mod_world — ดินแดนโพ้นทะเลทั่วโลก (เอเชียใต้ เอเชียกลาง ตะวันออกกลาง รัสเซีย-ไซบีเรีย ยุโรป แอฟริกา อเมริกา โอเชียเนีย)
 * The simulated grid covers East/SE Asia only. This module adds ~60 OVERSEAS TERRITORIES drawn on the world map
 * (lon/lat centre + radius) with a population curve by era and a historical owner timeline. The player can reach
 * them by land (from grid edge regions or an owned neighbouring territory) or by sea (coastal base + era tech +
 * fleet), send envoys, trade, found posts and settlements, conquer (expedition), buy, grant autonomy/independence
 * and govern them. Owned territories pay income, add knowledge, and may revolt / be retaken / decolonise — always
 * through a player event, never silently.
 * Owners that are simulated polities (britain, france, spain, portugal, voc, germany, russia, ussr, usa, japan,
 * the Chinese dynasty) link to S.polities: relations use pol.rel; a war against one that holds grid regions goes
 * through declareWar (warfare.js). Polities with no grid regions are never declared on through cwars (cwTick would
 * end such a war at once), so this module keeps its own war record for them. No polity is ever spawned here.
 * State: S.player.wld = { t: {id: {o, l, st, prev, since, dev, tax, gar, dv, tr, po, se, nr, cd*}}, rel: {}, war: {},
 *        truce: {}, last: {}, stat: {} } — lazy, JSON only. Deterministic (rng only).
 * ============================================================ */

/* ---------- static data ---------- */
const WLD_CONT = {
  sas: "เอเชียใต้", cas: "เอเชียกลาง", mde: "ตะวันออกกลาง", rus: "รัสเซียและไซบีเรีย", eur: "ยุโรป",
  afr: "แอฟริกา", nam: "อเมริกาเหนือ", sam: "อเมริกากลางและใต้", oce: "ออสเตรเลียและโอเชียเนีย",
};
const WLD_CONT_ORDER = ["sas", "cas", "mde", "rus", "eur", "afr", "nam", "sam", "oce"];
const WLD_TER = {
  plain: { n: "ที่ราบ", d: 1 }, plateau: { n: "ที่ราบสูง", d: 1.2 }, mountain: { n: "เทือกเขา", d: 1.6 }, jungle: { n: "ป่าดิบชื้น", d: 1.4 },
  desert: { n: "ทะเลทราย", d: 1.3 }, steppe: { n: "ทุ่งหญ้า", d: 1.05 }, forest: { n: "ป่าสน", d: 1.25 }, tundra: { n: "ทุนดรา", d: 1.5 },
  island: { n: "หมู่เกาะ", d: 1.15 }, highland: { n: "ที่สูง", d: 1.35 },
};
const WLD_RES = {
  gold: { n: "ทองคำ", v: 0.3 }, silver: { n: "แร่เงิน", v: 0.25 }, spice: { n: "เครื่องเทศ", v: 0.25 }, cotton: { n: "ฝ้าย", v: 0.15 },
  silk: { n: "ไหม", v: 0.15 }, tea: { n: "ชา", v: 0.15, from: 1650 }, sugar: { n: "น้ำตาล", v: 0.15 }, coffee: { n: "กาแฟ", v: 0.12, from: 1600 },
  rubber: { n: "ยางพารา", v: 0.25, from: 1840 }, oil: { n: "น้ำมัน", v: 0.45, from: 1900 }, fur: { n: "ขนสัตว์", v: 0.12 }, timber: { n: "ไม้ซุง", v: 0.08 },
  grain: { n: "ธัญพืช", v: 0.1 }, horse: { n: "ม้า", v: 0.06 }, iron: { n: "เหล็ก", v: 0.12 }, coal: { n: "ถ่านหิน", v: 0.15, from: 1780 },
  wool: { n: "ขนแกะ", v: 0.1 }, ivory: { n: "งาช้าง", v: 0.1 }, diamond: { n: "เหมืองเพชร", v: 0.3, from: 1870 }, copper: { n: "ทองแดง", v: 0.15, from: 1880 },
  know: { n: "ปราชญ์และตำรา", v: 0.1 }, trade: { n: "ชุมทางการค้า", v: 0.2 }, fish: { n: "ประมง", v: 0.06 }, rice: { n: "ข้าว", v: 0.1 },
  wine: { n: "ไวน์", v: 0.08 }, cattle: { n: "ปศุสัตว์", v: 0.08 }, pearl: { n: "ไข่มุก", v: 0.08 },
};
/* population multiplier of the 1900 figure, by year */
const WLD_CURVE = {
  eu: [[-3000, 0.06], [0, 0.17], [500, 0.12], [1000, 0.17], [1340, 0.3], [1400, 0.22], [1500, 0.3], [1700, 0.4], [1800, 0.5], [1900, 1], [1950, 1.37], [2000, 1.8], [2025, 1.85], [2100, 1.6]],
  as: [[-3000, 0.1], [0, 0.24], [1000, 0.26], [1500, 0.38], [1700, 0.57], [1800, 0.69], [1900, 1], [1950, 1.25], [2000, 3.4], [2025, 4.6], [2100, 5]],
  af: [[-3000, 0.08], [0, 0.16], [1000, 0.3], [1500, 0.42], [1700, 0.55], [1800, 0.6], [1900, 1], [1950, 2.1], [2000, 7.4], [2025, 13], [2100, 25]],
  am: [[-3000, 0.1], [0, 0.4], [1000, 0.6], [1500, 1], [1600, 0.25], [1700, 0.3], [1800, 0.45], [1850, 0.6], [1900, 1], [1950, 2.4], [2000, 6], [2025, 7.5], [2100, 8]],
  na: [[-3000, 0.01], [0, 0.03], [1000, 0.04], [1500, 0.05], [1600, 0.02], [1700, 0.02], [1750, 0.03], [1800, 0.07], [1850, 0.3], [1900, 1], [1950, 2], [2000, 3.7], [2025, 4.6], [2100, 5.5]],
  oc: [[-3000, 0.15], [1780, 0.2], [1800, 0.15], [1850, 0.4], [1900, 1], [1950, 2], [2000, 4.2], [2025, 5.5], [2100, 7]],
};
/* owners: [Thai name, basePower-like strength (null = from size), colour, flags {nat, pid, home, cond, sea}] */
const WLD_OWN = {};
function wld_O(key, n, bp, col, f) { WLD_OWN[key] = Object.assign({ key, n, bp, col: col || null, home: [] }, f || {}); }
[["nat_am", "ชนพื้นเมืองอเมริกา"], ["nat_au", "ชาวอะบอริจิน"], ["nat_pac", "ชาวเกาะแปซิฟิก"], ["nat_sib", "ชนเผ่าไซบีเรีย"], ["nat_af", "ชนเผ่าแอฟริกา"],
  ["nat_steppe", "ชนเผ่าเร่ร่อนทุ่งหญ้า"], ["nat_eu", "ชนเผ่ายุโรป"], ["nat_arab", "ชนเผ่าอาหรับ"], ["nat_berber", "ชนเผ่าเบอร์เบอร์"], ["nat_cauc", "ชนเผ่าคอเคซัส"]]
  .forEach(([k, n]) => wld_O(k, n, 0, "#9b8b6a", { nat: true }));
[
  ["indic", "อาณาจักรอินเดีย", 12, []], ["maurya", "จักรวรรดิโมริยะ-คุปตะ", 30, ["hindustan", "bengal_w"]], ["delhi", "รัฐสุลต่านเดลี", 25, ["hindustan"]],
  ["mughal", "จักรวรรดิโมกุล", 40, ["hindustan"]], ["chola", "จักรวรรดิโจฬะ", 15, ["tamil"], 1], ["vijay", "จักรวรรดิวิชัยนคร", 14, ["tamil"]],
  ["maratha", "สมาพันธ์มราฐา", 18, ["deccan"]], ["sikh", "จักรวรรดิซิกข์", 12, ["punjab"]], ["lanka", "อาณาจักรลังกา", 5, ["ceylon"]],
  ["persia_a", "จักรวรรดิเปอร์เซีย", 35, ["persia"]], ["hellen", "อาณาจักรเฮลเลนิสติก", 28, ["balkans"], 1], ["kushan", "จักรวรรดิกุษาณะ", 15, ["afghan"]],
  ["caliph", "รัฐเคาะลีฟะฮ์", 38, ["mesopotamia"]], ["ghazni", "จักรวรรดิกาซนาวิด", 14, ["afghan"]], ["seljuk", "จักรวรรดิเซลจุค", 25, ["persia"]],
  ["mongol", "จักรวรรดิมองโกล", 50, ["khalkha"]], ["timurid", "จักรวรรดิติมูริด", 25, ["turkestan"]], ["khanate", "ข่านาเตะเอเชียกลาง", 6, ["turkestan"]],
  ["kazakh_k", "ข่านาเตะคาซัค", 5, ["kazakh"]], ["safavid", "จักรวรรดิซาฟาวิด", 28, ["persia"]], ["iran", "อิหร่าน (เปอร์เซีย)", 20, ["persia"]],
  ["afghan_k", "อัฟกานิสถาน", 7, ["afghan"]], ["elam", "เอลาม", 6, ["persia"]], ["mesop_a", "นครรัฐเมโสโปเตเมีย", 10, ["mesopotamia"]],
  ["egypt_a", "อียิปต์โบราณ", 18, ["egypt"]], ["levant_a", "นครรัฐเลแวนต์", 5, ["levant"], 1], ["hittite", "จักรวรรดิฮิตไทต์", 10, ["anatolia"]],
  ["rome", "จักรวรรดิโรมัน", 45, ["italy"], 1], ["byz", "จักรวรรดิไบแซนไทน์", 30, ["anatolia", "balkans"], 1], ["ottoman", "จักรวรรดิออตโตมัน", 40, ["anatolia"], 1],
  ["turkey", "ตุรกี", 22, ["anatolia"]], ["mamluk", "รัฐสุลต่านมัมลูก", 20, ["egypt"]], ["armenia", "อาร์มีเนีย-จอร์เจีย", 5, ["caucasus"]],
  ["xiongnu", "ซยงหนู", 15, ["khalkha"]], ["gokturk", "เกิกเติร์ก", 15, ["khalkha"]], ["uyghur", "อุยกูร์", 10, ["khalkha"]], ["tibet_e", "จักรวรรดิทิเบต", 10, []],
  ["kievrus", "เคียฟรุส", 10, ["ukraine"]], ["muscov", "ราชรัฐมอสโก", 12, ["muscovy"]], ["volga_b", "บัลแกเรียวอลกา", 4, ["ural"]],
  ["kazan", "ข่านาเตะคาซาน", 6, ["ural"]], ["sibir", "ข่านาเตะซีบีร์", 3, ["siberia_w"]], ["viking", "ชาวนอร์ส (ไวกิ้ง)", 8, ["nordic"], 1],
  ["nordic_k", "อาณาจักรนอร์ดิก (สวีเดน-เดนมาร์ก)", 15, ["nordic"], 1], ["poland_k", "โปแลนด์-ลิทัวเนีย", 18, ["poland"]], ["frank", "จักรวรรดิแฟรงก์", 20, ["france_t"]],
  ["hre", "จักรวรรดิโรมันอันศักดิ์สิทธิ์", 25, ["germany_t"]], ["prussia", "ปรัสเซีย", 30, ["germany_t"]], ["habsburg", "ออสเตรีย (ฮับส์บูร์ก)", 32, ["danube"]],
  ["magyar", "ราชอาณาจักรฮังการี", 10, ["danube"]], ["italy_s", "นครรัฐอิตาลี", 12, ["italy"], 1], ["italy_k", "อิตาลี", 28, ["italy"], 1],
  ["anglo", "อาณาจักรแองโกล-แซกซัน", 6, ["britain_t"]], ["visigoth", "อาณาจักรวิซิกอท", 8, ["iberia"]], ["andalus", "อัล-อันดาลุส", 14, ["iberia"]],
  ["carthage", "คาร์เธจ", 12, ["maghreb"], 1], ["maghreb_k", "รัฐสุลต่านมาเกร็บ", 8, ["maghreb"]], ["ghana_k", "จักรวรรดิกานา", 6, ["sahel_w"]],
  ["mali", "จักรวรรดิมาลี", 12, ["sahel_w"]], ["songhai", "จักรวรรดิซงไห่", 10, ["sahel_w"]], ["hausa", "นครรัฐเฮาซา-โยรูบา", 6, ["nigeria_t"]],
  ["sokoto", "รัฐเคาะลีฟะฮ์โซโกโต", 8, ["nigeria_t"]], ["kush", "อาณาจักรคูช (นูเบีย)", 8, ["sudan"]], ["sennar", "รัฐสุลต่านเซนนาร์", 5, ["sudan"]],
  ["mahdi", "รัฐมะห์ดี", 6, ["sudan"]], ["aksum", "อาณาจักรอักซุม", 8, ["ethiopia_t"], 1], ["ethiopia", "จักรวรรดิเอธิโอเปีย", 10, ["ethiopia_t"]],
  ["swahili_c", "นครรัฐสวาฮีลี", 4, ["swahili"], 1], ["oman", "รัฐสุลต่านโอมาน-แซนซิบาร์", 6, [], 1], ["kongo", "อาณาจักรคองโก", 5, ["congo"]],
  ["zimbabwe", "อาณาจักรซิมบับเว-มูตาปา", 4, ["zambezi"]], ["belgium", "เบลเยียม", 15, ["lowlands"], 1], ["maya", "อารยธรรมมายา-โอลเมก", 5, ["mexico"]],
  ["aztec", "จักรวรรดิแอซเท็ก", 12, ["mexico"]], ["inca", "จักรวรรดิอินคา", 12, ["andes"]], ["hawaii_k", "ราชอาณาจักรฮาวาย", 2, ["hawaii"], 1],
].forEach(([k, n, bp, home, sea]) => wld_O(k, n, bp, null, { home, sea: !!sea }));
/* states the game simulates (S.polities); their colour comes from the polity while it lives */
wld_O("britain", "อังกฤษ", 70, "#c0504d", { pid: "britain", home: ["britain_t"], sea: true });
wld_O("france", "ฝรั่งเศส", 60, "#4f6fb0", { pid: "france", home: ["france_t"], sea: true });
wld_O("spain", "สเปน", 30, "#c9a227", { pid: "spain", home: ["iberia"], sea: true });
wld_O("portugal", "โปรตุเกส", 25, "#3f8f5f", { pid: "portugal", home: ["iberia"], sea: true });
wld_O("voc", "เนเธอร์แลนด์", 45, "#e07b39", { pid: "voc", home: ["lowlands"], sea: true });
wld_O("germany", "เยอรมนี", 45, "#7a7a7a", { pid: "germany", home: ["germany_t"], sea: true });
wld_O("russia", "รัสเซีย", 55, "#7d5ba6", { pid: "russia", home: ["muscovy"] });
wld_O("ussr", "สหภาพโซเวียต", 80, "#b03030", { pid: "ussr", home: ["muscovy"] });
wld_O("usa", "สหรัฐอเมริกา", 60, "#3c78b4", { pid: "usa", home: ["usa_e"], sea: true });
wld_O("japan", "ญี่ปุ่น", 20, "#d0d0d0", { pid: "japan", cond: "japan", sea: true });
wld_O("china_c", "จีน", 40, "#b8453a", { pid: "@china", cond: "china" });
/* modern states (independence); strength from the size of their lands */
[["india_m", "อินเดีย", ["hindustan"]], ["pakistan", "ปากีสถาน", ["punjab"]], ["srilanka", "ศรีลังกา", ["ceylon"]], ["uzbek", "อุซเบกิสถาน", ["turkestan"]],
  ["kazakhstan", "คาซัคสถาน", ["kazakh"]], ["mongolia", "มองโกเลีย", ["khalkha"]], ["tarim_m", "เตอร์กิสถานตะวันออก", ["tarim"]], ["iraq", "อิรัก", ["mesopotamia"]],
  ["saudi", "ซาอุดีอาระเบีย", ["arabia"]], ["syria", "ซีเรีย-เลบานอน", ["levant"]], ["caucasus_m", "รัฐคอเคซัส", ["caucasus"]], ["ukraine_m", "ยูเครน", ["ukraine"]],
  ["poland_m", "โปแลนด์", ["poland"]], ["nordic_m", "รัฐนอร์ดิก", ["nordic"]], ["danube_m", "รัฐลุ่มน้ำดานูบ", ["danube"]], ["balkans_m", "รัฐบอลข่าน", ["balkans"]],
  ["egypt_m", "อียิปต์", ["egypt"]], ["maghreb_m", "รัฐมาเกร็บ", ["maghreb"]], ["westafr", "รัฐแอฟริกาตะวันตก", ["sahel_w"]], ["nigeria_m", "ไนจีเรีย", ["nigeria_t"]],
  ["sudan_m", "ซูดาน", ["sudan"]], ["eastafr", "เคนยา-แทนซาเนีย", ["swahili"]], ["congo_m", "คองโก", ["congo"]], ["zambezi_m", "รัฐแอฟริกากลางตอนใต้", ["zambezi"]],
  ["safrica", "แอฟริกาใต้", ["cape"]], ["canada", "แคนาดา", ["canada_e"]], ["mexico_m", "เม็กซิโก", ["mexico"]], ["caribbean_m", "รัฐแคริบเบียน", ["caribbean"]],
  ["andes_m", "รัฐแอนดีส (เปรู-โคลอมเบีย)", ["andes"]], ["brazil", "บราซิล", ["brazil_t"]], ["argentina", "อาร์เจนตินา-ชิลี", ["plata"]], ["australia", "ออสเตรเลีย", ["aus_s"]],
  ["nz_m", "นิวซีแลนด์", ["nz"]], ["pacific_m", "รัฐหมู่เกาะแปซิฟิก", ["melanesia"]]]
  .forEach(([k, n, home]) => wld_O(k, n, null, null, { home, sea: true }));

/* territories */
const WLD_T = [], WLD_BY = {};
const WLD_CV = { sas: "as", cas: "as", mde: "as", rus: "eu", eur: "eu", afr: "af", nam: "na", sam: "am", oce: "oc" };
function wld_T(id, n, c, lon, lat, r, ter, p, res, z, det, grid, link, own, ind, cv) {
  const t = { id, n, c, lon, lat, r, ter, p, res: res ? res.split(" ") : [], z: z || null, coast: !!z, det: det || 1,
    grid: grid ? grid.split(" ") : [], link: link ? link.split(" ") : [], own: own.split("|").map((s) => { const a = s.trim().split(" "); return [+a[0], a[1]]; }),
    ind, cv: cv || WLD_CV[c] };
  WLD_T.push(t); WLD_BY[id] = t;
}
// South Asia
wld_T("bengal_w", "เบงกอลตะวันตก-พิหาร", "sas", 86.5, 24, 3, "plain", 75000, "rice cotton silk", "m", 1, "bengal manipur", "hindustan deccan", "-3000 indic|-322 maurya|-185 indic|320 maurya|550 indic|1204 delhi|1576 mughal|1757 britain|1947 india_m", "india_m");
wld_T("hindustan", "ที่ราบคงคา (หินดูสถาน)", "sas", 80, 27.5, 3.5, "plain", 60000, "grain cotton know", null, 1, "tibet", "bengal_w punjab deccan", "-3000 indic|-322 maurya|-185 indic|320 maurya|550 indic|1206 delhi|1526 mughal|1803 britain|1947 india_m", "india_m");
wld_T("punjab", "ปัญจาบ-สินธุ", "sas", 71.5, 28.5, 3.5, "plain", 30000, "grain cotton horse", "m", 1, "", "hindustan deccan afghan persia", "-3000 indic|-518 persia_a|-322 maurya|-185 indic|1001 ghazni|1206 delhi|1526 mughal|1799 sikh|1849 britain|1947 pakistan", "pakistan");
wld_T("deccan", "ที่ราบสูงเดคคาน", "sas", 76.5, 18.5, 3.8, "plateau", 55000, "cotton spice", "m", 1, "", "hindustan bengal_w punjab tamil", "-3000 indic|-322 maurya|-185 indic|1310 delhi|1347 indic|1687 mughal|1720 maratha|1818 britain|1947 india_m", "india_m");
wld_T("tamil", "อินเดียใต้ (ทมิฬ-มลาบาร์)", "sas", 77.5, 11, 2.8, "plain", 40000, "spice cotton pearl", "m", 1, "", "deccan ceylon", "-3000 indic|850 chola|1279 indic|1336 vijay|1565 indic|1801 britain|1947 india_m", "india_m");
wld_T("ceylon", "ลังกา", "sas", 80.7, 7.8, 1.5, "island", 3500, "spice tea pearl", "m", 1, "", "tamil", "-3000 lanka|1505 portugal|1658 voc|1796 britain|1948 srilanka", "srilanka");
// Central Asia
wld_T("tarim", "แอ่งทาริม (คาชการ์)", "cas", 81, 39.5, 3.5, "desert", 1500, "silk horse trade", null, 1, "hami tibet", "turkestan kazakh", "-3000 nat_steppe|-60 china_c|150 nat_steppe|640 china_c|790 tibet_e|840 uyghur|1218 mongol|1370 khanate|1759 china_c|1949 china_c", "tarim_m");
wld_T("turkestan", "ทรานซอกเซียนา (ซามาร์คันด์-บูคารา)", "cas", 65.5, 40, 3.8, "desert", 5000, "cotton silk trade know", null, 1, "", "tarim kazakh afghan persia", "-3000 nat_steppe|-550 persia_a|-329 hellen|30 kushan|375 nat_steppe|710 caliph|1220 mongol|1370 timurid|1507 khanate|1868 russia|1922 ussr|1991 uzbek", "uzbek");
wld_T("kazakh", "ทุ่งหญ้าคาซัค", "cas", 68, 48, 5.5, "steppe", 4000, "horse grain", null, 1, "mongol_w hami", "turkestan tarim siberia_w ural", "-3000 nat_steppe|1220 mongol|1465 kazakh_k|1822 russia|1922 ussr|1991 kazakhstan", "kazakhstan");
wld_T("afghan", "อัฟกานิสถาน", "cas", 66, 34, 3.2, "mountain", 5000, "horse trade", null, 1, "", "turkestan punjab persia", "-3000 indic|-550 persia_a|-330 hellen|30 kushan|375 persia_a|650 caliph|977 ghazni|1220 mongol|1370 timurid|1504 mughal|1747 afghan_k", "afghan_k");
// Middle East
wld_T("persia", "ที่ราบสูงอิหร่าน (เปอร์เซีย)", "mde", 54, 32.5, 4.5, "plateau", 9000, "silk oil know", "m", 1, "", "afghan turkestan punjab mesopotamia caucasus", "-3000 elam|-550 persia_a|-330 hellen|-247 persia_a|651 caliph|1037 seljuk|1220 mongol|1370 timurid|1501 safavid|1736 iran", "iran");
wld_T("mesopotamia", "เมโสโปเตเมีย (แบกแดด)", "mde", 44, 33, 2.8, "plain", 2500, "grain oil know", "m", 1, "", "persia levant anatolia arabia", "-3000 mesop_a|-539 persia_a|-330 hellen|-141 persia_a|637 caliph|1258 mongol|1401 timurid|1508 safavid|1534 ottoman|1918 britain|1932 iraq", "iraq");
wld_T("arabia", "คาบสมุทรอาหรับ", "mde", 45, 23, 5.5, "desert", 4000, "oil horse pearl", "m", 1, "", "mesopotamia levant", "-3000 nat_arab|632 caliph|750 nat_arab|1932 saudi", "saudi");
wld_T("levant", "เลแวนต์ (ซีเรีย-ปาเลสไตน์)", "mde", 37, 33.5, 2.3, "plain", 3500, "trade wine know", "o", 1.8, "", "anatolia mesopotamia arabia egypt", "-3000 egypt_a|-1150 levant_a|-732 mesop_a|-539 persia_a|-332 hellen|-64 rome|395 byz|636 caliph|1260 mamluk|1516 ottoman|1920 france|1946 syria", "syria");
wld_T("anatolia", "อานาโตเลีย", "mde", 33, 39, 3.5, "plateau", 11000, "grain horse trade", "o", 1.8, "", "levant mesopotamia caucasus balkans", "-3000 hittite|-547 persia_a|-334 hellen|-133 rome|395 byz|1071 seljuk|1299 ottoman|1923 turkey", "turkey");
wld_T("caucasus", "คอเคซัส", "mde", 44.5, 41.5, 2.3, "mountain", 9000, "oil wine", "o", 2, "", "anatolia persia ukraine ural", "-3000 nat_cauc|-550 persia_a|-66 armenia|651 caliph|1220 mongol|1501 safavid|1801 russia|1922 ussr|1991 caucasus_m", "caucasus_m");
// Russia & North Asia
wld_T("muscovy", "รัสเซียยุโรป (มอสโก)", "rus", 38, 56, 4.5, "forest", 45000, "grain timber fur know", "o", 2, "", "ural ukraine poland nordic", "-3000 nat_eu|882 kievrus|1240 mongol|1480 muscov|1547 russia|1922 ussr|1991 russia", "russia");
wld_T("ukraine", "ยูเครน (ทุ่งหญ้าทะเลดำ)", "rus", 32, 48.5, 3.8, "plain", 25000, "grain coal", "o", 2, "", "muscovy poland caucasus balkans danube", "-3000 nat_steppe|882 kievrus|1240 mongol|1362 poland_k|1793 russia|1922 ussr|1991 ukraine_m", "ukraine_m");
wld_T("ural", "อูราล-วอลกา (คาซาน)", "rus", 52, 55, 4, "forest", 12000, "iron timber fur", null, 1, "", "muscovy siberia_w kazakh caucasus", "-3000 nat_steppe|922 volga_b|1236 mongol|1438 kazan|1552 russia|1922 ussr|1991 russia", "russia");
wld_T("siberia_w", "ไซบีเรียตะวันตก (ออมสค์-โตโบลสค์)", "rus", 74, 57, 5.5, "forest", 3000, "fur grain timber", null, 1, "mongol_w", "ural kazakh siberia_c khalkha", "-3000 nat_sib|1490 sibir|1582 russia|1922 ussr|1991 russia", "russia");
wld_T("siberia_c", "ไซบีเรียกลาง (เยนิเซย์)", "rus", 96, 63, 7, "tundra", 800, "fur gold timber", null, 1, "", "siberia_w transbaikal far_east", "-3000 nat_sib|1620 russia|1922 ussr|1991 russia", "russia");
wld_T("transbaikal", "ไบคาล-ทรานส์ไบคาล (อีร์คุตสค์)", "rus", 110, 53.5, 4, "forest", 1500, "fur gold", null, 1, "mongol_c mongol_e manchu", "khalkha siberia_c far_east", "-3000 nat_sib|-209 xiongnu|93 nat_sib|1206 mongol|1368 nat_sib|1658 russia|1922 ussr|1991 russia", "russia");
wld_T("khalkha", "มองโกเลียนอก (คาลคา)", "rus", 102, 48, 3.5, "steppe", 600, "horse cattle", null, 1, "mongol_w mongol_c mongol_e", "transbaikal siberia_w", "-3000 nat_steppe|-209 xiongnu|93 nat_steppe|552 gokturk|744 uyghur|840 nat_steppe|1206 mongol|1368 nat_steppe|1691 china_c|1911 mongolia", "mongolia");
wld_T("far_east", "ตะวันออกไกล (อามูร์-โอค็อตสค์)", "rus", 135, 55, 6, "tundra", 400, "fur fish gold", "j", 1, "primorye manchu", "transbaikal siberia_c chukotka", "-3000 nat_sib|1639 russia|1922 ussr|1991 russia", "russia");
wld_T("chukotka", "ชูคอตกา-คัมชัตกา", "rus", 163, 63, 5, "tundra", 50, "fur fish", "j", 1, "", "far_east alaska", "-3000 nat_sib|1740 russia|1922 ussr|1991 russia", "russia");
// Europe
wld_T("nordic", "สแกนดิเนเวีย", "eur", 16, 62, 5, "forest", 10000, "timber iron fish", "o", 1.9, "", "muscovy poland germany_t", "-3000 nat_eu|793 viking|1100 nordic_k|1905 nordic_m", "nordic_m");
wld_T("poland", "โปแลนด์-บอลติก", "eur", 21, 53, 3, "plain", 25000, "grain timber", "o", 1.9, "", "muscovy ukraine germany_t danube nordic", "-3000 nat_eu|966 poland_k|1795 russia|1918 poland_m|1939 germany|1945 poland_m", "poland_m");
wld_T("germany_t", "เยอรมนี", "eur", 10.5, 51, 3, "plain", 56000, "iron coal know", "o", 1.9, "", "france_t lowlands poland danube italy nordic", "-3000 nat_eu|800 frank|962 hre|1806 prussia|1871 germany", "germany");
wld_T("france_t", "ฝรั่งเศส", "eur", 2.5, 46.5, 3.2, "plain", 39000, "grain wine know", "o", 1.8, "", "germany_t lowlands iberia italy", "-3000 nat_eu|-50 rome|481 frank|987 france", "france");
wld_T("lowlands", "เนเธอร์แลนด์-เบลเยียม", "eur", 5, 51.5, 1.4, "plain", 12000, "trade know", "o", 1.7, "", "france_t germany_t", "-3000 nat_eu|-50 rome|481 frank|962 hre|1556 spain|1581 voc", "voc");
wld_T("britain_t", "เกาะบริเตนและไอร์แลนด์", "eur", -3, 54, 3.5, "island", 41000, "coal iron know trade", "o", 1.7, "", "", "-3000 nat_eu|43 rome|410 anglo|1066 britain", "britain");
wld_T("iberia", "คาบสมุทรไอบีเรีย", "eur", -4, 40, 3.5, "plateau", 24000, "wine wool silver", "o", 1.7, "", "france_t maghreb", "-3000 nat_eu|-218 rome|418 visigoth|711 andalus|1479 spain", "spain");
wld_T("italy", "อิตาลี", "eur", 12.5, 42.5, 2.6, "plain", 33000, "know trade wine", "o", 1.6, "", "france_t germany_t danube balkans", "-3000 nat_eu|-264 rome|476 italy_s|1861 italy_k", "italy_k");
wld_T("danube", "ลุ่มน้ำดานูบ (ออสเตรีย-ฮังการี)", "eur", 18, 47.5, 3, "plain", 45000, "grain iron", null, 1, "", "germany_t italy poland balkans ukraine", "-3000 nat_eu|-15 rome|476 nat_eu|1000 magyar|1526 habsburg|1918 danube_m", "danube_m");
wld_T("balkans", "บอลข่าน-กรีก", "eur", 22, 42, 3, "mountain", 15000, "grain wine", "o", 1.6, "", "danube anatolia ukraine italy", "-3000 nat_eu|-338 hellen|-146 rome|395 byz|1389 ottoman|1878 balkans_m", "balkans_m");
// Africa
wld_T("egypt", "อียิปต์-ลุ่มน้ำไนล์", "afr", 31, 27, 3.2, "desert", 10000, "grain cotton know", "j", 1.2, "", "levant maghreb sudan", "-3000 egypt_a|-525 persia_a|-332 hellen|-30 rome|395 byz|641 caliph|1250 mamluk|1517 ottoman|1882 britain|1922 egypt_m", "egypt_m");
wld_T("maghreb", "มาเกร็บ (แอฟริกาเหนือ)", "afr", 3, 31, 5.5, "desert", 10000, "grain oil", "o", 1.5, "", "egypt sahel_w iberia", "-3000 nat_berber|-814 carthage|-146 rome|439 nat_berber|533 byz|698 caliph|800 maghreb_k|1516 ottoman|1830 france|1956 maghreb_m", "maghreb_m");
wld_T("sahel_w", "แอฟริกาตะวันตก (มาลี-กินี)", "afr", -5, 13, 5.5, "plain", 25000, "gold ivory", "o", 1.4, "", "maghreb nigeria_t sudan", "-3000 nat_af|300 ghana_k|1235 mali|1464 songhai|1591 nat_af|1880 france|1960 westafr", "westafr");
wld_T("nigeria_t", "ลุ่มน้ำไนเจอร์ (ไนจีเรีย)", "afr", 8, 9, 3.8, "jungle", 16000, "gold oil ivory", "o", 1.4, "", "sahel_w congo sudan", "-3000 nat_af|1000 hausa|1804 sokoto|1885 britain|1960 nigeria_m", "nigeria_m");
wld_T("sudan", "ซูดาน-ลุ่มน้ำไนล์ตอนบน", "afr", 30, 14, 4.5, "desert", 9000, "cotton gold", "j", 1.2, "", "egypt ethiopia_t nigeria_t congo sahel_w", "-3000 kush|350 nat_af|1504 sennar|1821 egypt_m|1885 mahdi|1898 britain|1956 sudan_m", "sudan_m");
wld_T("ethiopia_t", "เอธิโอเปีย (อบิสซิเนีย)", "afr", 39, 9.5, 3.2, "highland", 11000, "coffee gold", "m", 1, "", "sudan swahili", "-3000 nat_af|100 aksum|940 nat_af|1270 ethiopia|1936 italy_k|1941 ethiopia", "ethiopia");
wld_T("swahili", "ชายฝั่งสวาฮีลี (แอฟริกาตะวันออก)", "afr", 38, -4, 3.8, "plain", 12000, "ivory spice gold", "j", 1, "", "ethiopia_t congo zambezi", "-3000 nat_af|900 swahili_c|1505 portugal|1698 oman|1885 germany|1918 britain|1961 eastafr", "eastafr");
wld_T("congo", "ลุ่มน้ำคองโก", "afr", 22, -2, 5.5, "jungle", 20000, "rubber ivory copper", "o", 1.5, "", "nigeria_t sudan swahili zambezi", "-3000 nat_af|1390 kongo|1885 belgium|1960 congo_m", "congo_m");
wld_T("zambezi", "ลุ่มน้ำแซมเบซี-โมซัมบิก", "afr", 31, -16, 4.5, "plateau", 7000, "gold copper ivory", "j", 1.1, "", "congo swahili cape", "-3000 nat_af|1100 zimbabwe|1700 nat_af|1890 britain|1964 zambezi_m", "zambezi_m");
wld_T("cape", "แอฟริกาใต้ (แหลมกู๊ดโฮป)", "afr", 24, -29, 4.5, "plateau", 5000, "gold diamond wine", "j", 1.3, "", "zambezi", "-3000 nat_af|1652 voc|1806 britain|1910 safrica", "safrica");
// North America
wld_T("alaska", "อะแลสกา", "nam", -152, 64, 6, "tundra", 64, "fur gold oil fish", "o", 1, "", "chukotka canada_w", "-3000 nat_am|1784 russia|1867 usa", "usa");
wld_T("canada_w", "แคนาดาตะวันตก (บริติชโคลัมเบีย)", "nam", -118, 56, 7, "forest", 600, "timber fur gold", "o", 1, "", "alaska canada_e usa_w", "-3000 nat_am|1858 britain|1871 canada", "canada");
wld_T("canada_e", "แคนาดาตะวันออก (ควิเบก-ออนแทรีโอ)", "nam", -76, 49, 5.5, "forest", 4700, "fur timber grain", "o", 1.6, "", "canada_w usa_e usa_c", "-3000 nat_am|1608 france|1763 britain|1867 canada", "canada");
wld_T("usa_e", "ชายฝั่งตะวันออก (สิบสามอาณานิคม)", "nam", -78, 38, 3.8, "plain", 47000, "cotton iron know trade", "o", 1.6, "", "canada_e usa_c", "-3000 nat_am|1607 britain|1776 usa", "usa");
wld_T("usa_c", "ที่ราบใหญ่-ลุ่มน้ำมิสซิสซิปปี", "nam", -95, 38, 5.5, "plain", 25000, "grain cotton oil cattle", "o", 1.6, "", "usa_e usa_w mexico canada_e", "-3000 nat_am|1682 france|1763 spain|1803 usa", "usa");
wld_T("usa_w", "อเมริกาตะวันตก (แคลิฟอร์เนีย)", "nam", -117, 39, 5, "desert", 4000, "gold oil timber", "o", 1, "", "usa_c canada_w mexico", "-3000 nat_am|1769 spain|1821 mexico_m|1848 usa", "usa");
wld_T("mexico", "เม็กซิโก-เมโสอเมริกา", "nam", -100, 20, 4.5, "highland", 13600, "silver gold sugar", "o", 1.1, "", "usa_w usa_c andes", "-3000 nat_am|-1200 maya|1428 aztec|1521 spain|1821 mexico_m", "mexico_m", "am");
wld_T("caribbean", "หมู่เกาะแคริบเบียน", "nam", -74, 19, 4.5, "island", 6000, "sugar coffee", "o", 1.5, "", "", "-3000 nat_am|1492 spain|1898 usa|1902 caribbean_m", "caribbean_m", "am");
// Central & South America
wld_T("andes", "แอนดีส (เปรู-โคลอมเบีย)", "sam", -73, -4, 6, "highland", 12000, "silver gold coffee", "o", 1.1, "", "mexico brazil_t plata", "-3000 nat_am|1438 inca|1533 spain|1821 andes_m", "andes_m");
wld_T("brazil_t", "บราซิล", "sam", -48, -12, 7, "jungle", 17000, "sugar rubber gold coffee", "o", 1.4, "", "andes plata", "-3000 nat_am|1500 portugal|1822 brazil", "brazil");
wld_T("plata", "ลาพลาตา (อาร์เจนตินา-ชิลี)", "sam", -64, -35, 6, "plain", 6500, "grain cattle silver", "o", 1.3, "", "andes brazil_t", "-3000 nat_am|1536 spain|1816 argentina", "argentina");
// Australia & Oceania
wld_T("aus_n", "ออสเตรเลียเหนือ (อาร์เนมแลนด์-ควีนส์แลนด์)", "oce", 138, -19, 5.5, "desert", 500, "cattle pearl gold", "m", 1, "", "aus_s aus_w", "-3000 nat_au|1824 britain|1901 australia", "australia");
wld_T("aus_s", "ออสเตรเลียตะวันออกเฉียงใต้ (นิวเซาท์เวลส์-วิกตอเรีย)", "oce", 146, -33, 4.5, "plain", 3000, "wool gold grain", "j", 1, "", "aus_n aus_w", "-3000 nat_au|1788 britain|1901 australia", "australia");
wld_T("aus_w", "ออสเตรเลียตะวันตก", "oce", 121, -26, 6, "desert", 200, "gold iron", "j", 1, "", "aus_n aus_s", "-3000 nat_au|1829 britain|1901 australia", "australia");
wld_T("nz", "นิวซีแลนด์ (อาโอเตอาโรอา)", "oce", 173, -41, 3.5, "island", 800, "wool timber", "j", 1, "", "", "-3000 nat_pac|1840 britain|1907 nz_m", "nz_m");
wld_T("melanesia", "หมู่เกาะเมลานีเซีย (โซโลมอน-ฟิจิ)", "oce", 166, -14, 6, "island", 500, "sugar pearl", "j", 1, "", "", "-3000 nat_pac|1874 britain|1970 pacific_m", "pacific_m");
wld_T("hawaii", "ฮาวายและโพลินีเซีย", "oce", -156, 20, 3, "island", 150, "sugar fish", "o", 1, "", "", "-3000 nat_pac|1795 hawaii_k|1898 usa", "usa");
// symmetric links; size-based strength for modern states
WLD_T.forEach((t) => t.link.forEach((l) => { const o = WLD_BY[l]; if (o && !o.link.includes(t.id)) o.link.push(t.id); }));
for (const k in WLD_OWN) {
  const O = WLD_OWN[k]; if (O.bp !== null) continue;
  const p = WLD_T.filter((t) => t.ind === k).reduce((a, t) => a + t.p, 0);
  O.bp = clamp(Math.round(3 * Math.sqrt(p / 1000)), 2, 60);
}
const WLD_NUKE = { usa: 1945, ussr: 1949, russia: 1949, britain: 1952, france: 1960, china_c: 1964, india_m: 1974, pakistan: 1998 };
const WLD_TAX = [{ n: "ต่ำ", m: 0.7, l: 8 }, { n: "ปกติ", m: 1, l: 0 }, { n: "สูง", m: 1.35, l: -14 }];
const WLD_SEA_TECH = { m: "monsoon", j: "junk", o: "oceannav" };
const WLD_UI = { sel: null, all: false, cont: "all", jump: false };
const WLD_CONT_ICON = { sas: "🛕", cas: "🐎", mde: "🕌", rus: "❄️", eur: "🏰", afr: "🦁", nam: "🦅", sam: "🌎", oce: "🦘" };

/* ---------- state ---------- */
function wld() {
  const P = S.player;
  if (!P.wld || typeof P.wld !== "object") P.wld = { t: {}, rel: {}, war: {}, truce: {}, last: null, stat: {} };
  const W = P.wld;
  ["t", "rel", "war", "truce", "stat"].forEach((k) => { if (!W[k] || typeof W[k] !== "object") W[k] = {}; });
  for (const t of WLD_T) if (!W.t[t.id]) { const e = wld_tlEntry(t, S.year, null, W) || t.own[0]; W.t[t.id] = { o: e[0], ty: e[1] }; }
  return W;
}
function wld_st(id) { return wld().t[id]; }
function wld_inc0() { return Math.max(5, typeof avgIncome === "function" && S.player.eco ? avgIncome() : 5); }
function wld_curve(tab, y) { return eraCurve(tab, y); }
function wld_pop(t, y) { return t.p * 1000 * wld_curve(WLD_CURVE[t.cv] || WLD_CURVE.as, y === undefined ? S.year : y); }
function wld_gc(lo1, la1, lo2, la2) {
  const r = Math.PI / 180, a = Math.sin((la2 - la1) * r / 2) ** 2 + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin((lo2 - lo1) * r / 2) ** 2;
  return (2 * Math.asin(Math.min(1, Math.sqrt(a)))) / r;
}
function wld_regLL(rid) {
  const g = REG[rid];
  if (g && Number.isFinite(g.lon) && Number.isFinite(g.lat)) return [g.lon, g.lat];
  const c = MAP.center[rid]; return c ? [DATA.MAP.lonLeft + c[1] + 0.5, DATA.MAP.latTop - c[0] - 0.5] : [120, 10];
}

/* ---------- owners ---------- */
let wld_cpCache = { tick: -1, s: null, id: null };
function wld_chinaPid() {
  if (wld_cpCache.s === S && wld_cpCache.tick === S.tick) return wld_cpCache.id;
  let best = null, bn = 0;
  for (const id in S.polities) { const p = S.polities[id]; if (!p.alive || p.tag !== "china" || p.tributeTo === "P") continue; const n = polityRegions(id).length; if (n > bn) { bn = n; best = id; } }
  wld_cpCache = { tick: S.tick, s: S, id: best };
  return best;
}
function wld_pid(key) {
  const O = WLD_OWN[key]; if (!O || !O.pid) return null;
  if (O.pid === "@china") return wld_chinaPid();
  const p = S.polities[O.pid]; return p && p.alive ? O.pid : null;
}
function wld_ownerExists(key, W) {
  const O = WLD_OWN[key]; if (!O) return false;
  if (O.cond === "china" && !wld_chinaPid()) return false;
  if (O.cond === "japan" && !(S.polities.japan && S.polities.japan.alive && polityRegions("japan").length)) return false;
  if (O.home.length && W && O.home.every((h) => W.t[h] && W.t[h].o === "P")) return false; // homeland taken by us
  return true;
}
/* the timeline owner at year y: the latest entry whose owner still exists (entries at or before `since` are history
 * that this world has left behind); returns [key, entryYear] or null */
function wld_tlEntry(t, y, since, W) {
  let cur = null;
  for (const [fy, k] of t.own) {
    if (fy > y) break;
    if (since !== null && fy <= since) continue;
    if (!wld_ownerExists(k, W)) continue;
    if (W && W.t[t.id] && (W.t[t.id].se || 0) >= 0.25 && !WLD_OWN[k].nat) continue; // our settlers hold the land
    cur = [k, fy];
  }
  return cur;
}
function wld_tlOwner(t, y, since, W) { const e = wld_tlEntry(t, y, since, W); return e ? e[0] : null; }
function wld_oname(key) {
  if (key === "P") return S.nation;
  const O = WLD_OWN[key]; if (!O) return "รัฐท้องถิ่น";
  if (O.pid === "@china") { const id = wld_chinaPid(); return id ? S.polities[id].name : O.n; }
  if (O.pid === "japan" && S.polities.japan) return S.polities.japan.name.replace(/\s*\(.*\)$/, "");
  return O.n;
}
function wld_ocol(key) {
  if (key === "P") return "#d6ab52";
  const O = WLD_OWN[key]; if (!O) return "#888";
  const pid = wld_pid(key); if (pid && S.polities[pid].color) return S.polities[pid].color;
  if (O.col) return O.col;
  let h = 0; for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 360;
  return `hsl(${h} 30% 58%)`;
}
function wld_isNat(key) { return !!(WLD_OWN[key] && WLD_OWN[key].nat); }
function wld_isHome(key, tid) { const O = WLD_OWN[key]; return !!(O && O.home.includes(tid)); }
function wld_homeless(key, W) { const O = WLD_OWN[key]; return !!(O && O.home.length && O.home.every((h) => W.t[h] && W.t[h].o === "P")); }
function wld_eraBoost(y) { return (1 + Math.max(0, y - 1500) / 200) * (1 + Math.max(0, y - 1800) / 30) * popEra(y); }
function wld_ownerPow(key) {
  if (key === "P") return armyPower();
  const O = WLD_OWN[key]; if (!O || O.nat) return 0;
  let p = O.bp * wld_eraBoost(S.year);
  const pid = wld_pid(key); if (pid) p = Math.max(p, polityPower(pid));
  if (wld_homeless(key, wld())) p *= 0.3;
  return p;
}
function wld_rel(t) {
  const W = wld(), s = W.t[t.id], key = s.o;
  if (key === "P") return 100;
  if (wld_isNat(key)) return s.nr || 0;
  const pid = wld_pid(key); if (pid) return S.polities[pid].rel || 0;
  return W.rel[key] || 0;
}
function wld_addRel(t, v) {
  const W = wld(), s = W.t[t.id], key = s.o;
  if (key === "P") return;
  if (wld_isNat(key)) { s.nr = clamp((s.nr || 0) + v, -100, 100); return; }
  const pid = wld_pid(key); if (pid) { S.polities[pid].rel = clamp((S.polities[pid].rel || 0) + v, -100, 100); return; }
  W.rel[key] = clamp((W.rel[key] || 0) + v, -100, 100);
}
function wld_gwFoes() { const g = S.player.gwar; return g && Array.isArray(g.enemies) && !(g.until < S.year) ? g.enemies : []; }
function wld_atWar(key) {
  if (!key || key === "P" || wld_isNat(key)) return false;
  if (wld().war[key]) return true;
  const pid = wld_pid(key);
  return !!(pid && ((typeof atWarWith === "function" && atWarWith(pid)) || wld_gwFoes().includes(pid)));
}
function wld_isVassalOwner(key) { const pid = wld_pid(key); return !!(pid && S.polities[pid].tributeTo === "P"); }
function wld_isOverlord(key) { const pid = wld_pid(key); return !!(pid && S.player.tributeTo === pid); }

/* ---------- reach ---------- */
function wld_seaRange() { return hasTech("oceannav") ? 999 : hasTech("junk") ? 70 : hasTech("monsoon") ? 35 : hasTech("canoe") ? 8 : 0; }
function wld_bases() {
  const W = wld(), out = [];
  playerRegions().forEach((r) => { if (MAP.coastal[r.id]) { const [lo, la] = wld_regLL(r.id); out.push([lo, la, 0]); } });
  for (const t of WLD_T) { const s = W.t[t.id]; if (t.coast && (s.o === "P" || s.po)) out.push([t.lon, t.lat, t.r]); }
  return out;
}
function wld_landVia(t, W) {
  if (t.grid.some((g) => S.regions[g] && S.regions[g].owner === "P")) return "grid";
  const l = t.link.find((x) => W.t[x] && W.t[x].o === "P"); return l || null;
}
function wld_reach(id, bases) {
  const t = WLD_BY[id], W = wld();
  const land = wld_landVia(t, W);
  const presence = t.link.some((x) => W.t[x] && (W.t[x].po || (W.t[x].se || 0) > 0.05)) || !!W.t[id].po || (W.t[id].se || 0) > 0;
  let sea = false, dist = 0, ships = 0, why = "";
  if (t.coast) {
    const need = WLD_SEA_TECH[t.z], B = bases || wld_bases(), range = wld_seaRange();
    let d = 1e9; for (const b of B) d = Math.min(d, Math.max(0, wld_gc(b[0], b[1], t.lon, t.lat) - t.r - b[2]));
    const det = hasTech("steelship") ? 1 + (t.det - 1) * 0.5 : t.det;
    dist = Math.round(d * det); ships = 2 + Math.floor(dist / 25);
    if (!B.length) why = "ต้องมีเมืองท่าก่อน";
    else if (!hasTech(need)) why = `ทางทะเลต้องมี${DATA.TECHS[need] ? DATA.TECHS[need].name : need}`;
    else if (dist > range) why = `ไกลเกินระยะเรือ (${dist}°/${range}°)`;
    else sea = true;
  } else if (!land) why = "ไม่ติดทะเล ต้องเข้าทางบกจากดินแดนที่ติดกัน";
  if (!land && !sea && !why) why = "ยังไปไม่ถึง";
  return { land, sea, dist, ships, presence, contact: !!land || sea || presence, why };
}
function wld_navyOf(key) { const O = WLD_OWN[key]; if (!O || O.nat) return 0; return wld_ownerPow(key) * 0.01 * (O.sea ? 1 : 0.15); }
function wld_force(id, R) {
  R = R || wld_reach(id); const s = wld_st(id), F = fleet(), army = armyPower(), fs = fleetStrength();
  const landF = R.land ? army * 0.6 * (R.land === "grid" ? 0.85 : 0.7) : 0;
  let seaF = 0;
  if (R.sea && F.n >= R.ships) {
    const cover = clamp(fs / (fs + wld_navyOf(s.o) + 0.01), 0.25, 1);
    seaF = Math.min(army * 0.5, fs * 40) * (0.35 + 0.08 * F.tier) * cover * Math.max(0.5, 1 - R.dist / 300);
  }
  const by = landF >= seaF ? (landF > 0 ? "land" : null) : "sea";
  return { F: Math.max(landF, seaF), by, landF, seaF };
}

/* ---------- strength ---------- */
function wld_local(t, key) {
  const O = WLD_OWN[key] || {}, foreign = !O.nat && !O.home.includes(t.id) && t.ind !== key;
  return (wld_pop(t) / 1000) * 0.012 * aiMil({ milMult: 1 }) * (O.nat ? 0.35 : foreign ? 0.4 : 1);
}
function wld_def(id) {
  const t = WLD_BY[id], s = wld_st(id), key = s.o;
  if (key === "P") return wld_gdef(id);
  const O = WLD_OWN[key] || { home: [], bp: 0 };
  const home = wld_isHome(key, id), own = O.nat ? 0 : wld_ownerPow(key) * (home ? 3 + O.bp / 15 : 0.3);
  const nuke = home && WLD_NUKE[key] && S.year >= WLD_NUKE[key] ? (hasTech("nuke") ? 4 : 8) : 1; // nuclear deterrence guards a homeland
  return (wld_local(t, key) + own) * WLD_TER[t.ter].d * nuke;
}
function wld_gdef(id) {
  const t = WLD_BY[id], s = wld_st(id), W = wld(), army = armyPower();
  const rf = wld_landVia(t, W) ? 0.9 : fleetStrength() > 0 ? 0.6 : 0.35;
  return army * 0.12 * rf + (wld_pop(t) / 1000) * 0.012 * aiMil({ milMult: 1 }) * ((s.l || 0) / 100) * 0.5 + (s.gar ? army * 0.1 * rf : 0);
}
function wld_atk(id, key) {
  const t = WLD_BY[id], s = wld_st(id);
  if (wld_isNat(key) || !WLD_OWN[key]) return (wld_pop(t) / 1000) * 0.012 * aiMil({ milMult: 1 }) * 0.35 * (1 - (s.l || 0) / 100) * 1.5;
  return wld_ownerPow(key) * (wld_isHome(key, id) ? 1 : 0.3) + wld_local(t, key) * (1 - (s.l || 0) / 100);
}
function wld_rebels(id) { const t = WLD_BY[id], s = wld_st(id); return (wld_pop(t) / 1000) * 0.012 * aiMil({ milMult: 1 }) * (1 - (s.l || 0) / 100) * (S.year >= 1945 ? 1.6 : 1); }
function wld_odds(att, def) { return clamp(battleOdds(att, def), 0.02, 0.92); }

/* ---------- value ---------- */
function wld_resMult(t) { return 1 + t.res.reduce((a, k) => a + (WLD_RES[k] && !(WLD_RES[k].from > S.year) ? WLD_RES[k].v : 0), 0); }
function wld_val(id, loy, d) {
  const t = WLD_BY[id], s = wld_st(id), homePop = Math.max(2e6, (d || derived()).pop);
  const l = loy === undefined ? s.l || 0 : loy;
  return wld_inc0() * 0.22 * Math.sqrt(wld_pop(t) / homePop) * wld_resMult(t) * (0.3 + 0.7 * l / 100)
    * (s.st === "auto" ? 0.45 : 1) * WLD_TAX[s.tax === undefined ? 1 : s.tax].m * (1 + 0.2 * (s.dev || 0));
}
function wld_tradeVal(id) { const t = WLD_BY[id], s = wld_st(id); return wld_inc0() * 0.012 * Math.min(3, Math.sqrt(wld_pop(t) / 5e6)) * (s.po ? 1.6 : 1) * (wld_rel(t) >= 30 ? 1.2 : 1); }
function wld_owned() { const W = wld(); return WLD_T.filter((t) => W.t[t.id].o === "P"); }
function wld_load() { const W = wld(); return wld_owned().reduce((a, t) => a + (W.t[t.id].st === "auto" ? 0.4 : 1 + Math.min(2, wld_pop(t) / 8e7)), 0); }
function wld_cap() { return 2 + bestShipTier() + Math.floor(S.player.central / 25) + (hasTech("railway") ? 1 : 0) + (hasTech("airplane") ? 1 : 0) + (hasTech("jet") ? 1 : 0); }
function wld_nat(y) { return y < 1750 ? 0 : y < 1850 ? 5 : y < 1914 ? 10 : y < 1945 ? 16 : 24 + Math.min(20, (y - 1945) / 3); }
function wld_loyTarget(id, over) {
  const s = wld_st(id), P = S.player;
  return 50 + (s.gar ? 12 : 0) + (s.dev || 0) * 5 + (s.st === "auto" ? 15 : 0) + WLD_TAX[s.tax === undefined ? 1 : s.tax].l - wld_nat(S.year) - over * 4
    + (P.legit - 50) / 6 + Math.min(10, (S.year - (s.since || S.year)) / 10);
}

/* ---------- taking and losing ---------- */
function wld_gain(id, loy, how) {
  const t = WLD_BY[id], s = wld_st(id), prev = s.o;
  Object.assign(s, { o: "P", l: loy, st: "col", prev, since: S.year, dev: s.dev || 0, tax: 1, gar: 0, dv: S.year });
  delete s.tr; delete s.po; delete s.se;
  const W = wld(); W.stat.gained = (W.stat.gained || 0) + 1;
  addDivergenceOnce("wld_first", `${S.nation} ได้ดินแดนโพ้นทะเลแห่งแรก: ${t.n}`);
  addDivergenceOnce("wld_c_" + t.c, `${S.nation} ขยายอำนาจถึง${WLD_CONT[t.c]} (${t.n})`);
  if (wld_isHome(prev, id) && !WLD_OWN[prev].nat) addDivergenceOnce("wld_home_" + prev, `${S.nation} ยึด${t.n} แผ่นดินแม่ของ${wld_oname(prev)}`);
  return how;
}
function wld_lose(id, to, text, kind) {
  const s = wld_st(id), W = wld();
  const key = to && WLD_OWN[to] ? to : WLD_BY[id].ind;
  Object.assign(s, { o: key, dv: S.year, ty: S.year, cdA: S.year + 10, cdR: S.year + 10 });
  ["l", "st", "prev", "since", "dev", "tax", "gar", "tr", "po", "se"].forEach((k) => delete s[k]);
  W.stat.lost = (W.stat.lost || 0) + 1;
  if (text) log(text, kind || "bad");
}
function wld_free(id, quiet) {
  const t = WLD_BY[id], W = wld(), P = S.player;
  wld_lose(id, t.ind, quiet ? "" : `${S.nation} มอบเอกราชแก่${t.n} ตั้งเป็นรัฐ${wld_oname(t.ind)}`, "good");
  W.rel[t.ind] = clamp((W.rel[t.ind] || 0) + 40, -100, 100);
  P.legit = clamp(P.legit + (S.year >= 1945 ? 4 : 1), 0, 100);
  W.stat.freed = (W.stat.freed || 0) + 1;
  if (S.year >= 1945) addDivergenceOnce("wld_decol", `${S.nation} มอบเอกราชแก่ดินแดนโพ้นทะเลอย่างสันติ`);
}

/* ---------- actions ---------- */
function wld_actions(id) {
  const t = WLD_BY[id], W = wld(), s = W.t[id], P = S.player, out = [], key = s.o, Y = S.year;
  if (!t) return out;
  const inc = wld_inc0(), noHome = !playerRegions().length;
  if (key === "P") {
    WLD_TAX.forEach((x, i) => { if ((s.tax === undefined ? 1 : s.tax) !== i) out.push({ id: "wld_tax" + i, label: `ภาษี${x.n}`, cost: "—", ok: !noHome, hint: `รายได้ ×${x.m} · ภักดี ${x.l >= 0 ? "+" : ""}${x.l}` }); });
    const ic = Math.round(Math.max(40, inc * 0.8 * ((s.dev || 0) + 1)));
    if ((s.dev || 0) < 3) out.push({ id: "wld_invest", label: "ลงทุนพัฒนา (ท่าเรือ ถนน โรงเรียน)", cost: `ทรัพย์ ${ic}`, ok: !noHome && P.treasury >= ic, hint: P.treasury < ic ? "ทรัพย์ไม่พอ" : `ระดับ ${(s.dev || 0) + 1}/3 · รายได้ +20% ภักดี +5` });
    out.push({ id: "wld_gar", label: s.gar ? "ถอนกองทหารรักษาการณ์" : "ตั้งกองทหารรักษาการณ์", cost: s.gar ? "—" : `ทรัพย์ ${Math.round(inc * 0.02)}/ปี`, ok: !noHome, hint: s.gar ? "ประหยัดเงิน แต่ภักดีลดลง" : "ภักดี +12 ป้องกันการลุกฮือและการยึดคืน" });
    if (s.st !== "auto") out.push({ id: "wld_auto", label: "ให้ปกครองตนเอง", cost: "อิทธิพล 6", ok: P.influence >= 6, hint: P.influence < 6 ? "อิทธิพลไม่พอ" : "ภักดี +20 รายได้เหลือ 45% ภาระปกครองเบาลง" });
    out.push({ id: "wld_free", label: "มอบเอกราช", cost: "—", ok: true, hint: `เป็นรัฐ${wld_oname(t.ind)} ไมตรี +40 ชอบธรรม +${Y >= 1945 ? 4 : 1}` });
    return out;
  }
  const R = wld_reach(id), nat = wld_isNat(key), war = wld_atWar(key), rel = Math.round(wld_rel(t));
  const vas = wld_isVassalOwner(key), lord = wld_isOverlord(key);
  const why0 = noHome ? "ไม่มีแผ่นดินเหลือ" : !R.contact ? R.why || "ยังไปไม่ถึง" : "";
  // envoy
  const ec = Math.round(Math.max(10, inc * 0.1));
  const ew = why0 || (war ? "กำลังรบกันอยู่" : rel >= 80 ? "ไมตรีสูงสุดแล้ว" : s.cdE > Y ? `เพิ่งส่งทูตไป (อีก ${s.cdE - Y} ปี)` : P.influence < 4 ? "อิทธิพลไม่พอ" : P.treasury < ec ? "ทรัพย์ไม่พอ" : "");
  out.push({ id: "wld_envoy", label: "ส่งทูตเจริญไมตรี", cost: `อิทธิพล 4 ทรัพย์ ${ec}`, ok: !ew, hint: ew || `ไมตรี ${rel} → ${Math.min(100, rel + (nat ? 15 : 12))}` });
  // trade
  if (!s.tr) {
    const tc = Math.round(Math.max(15, inc * 0.2)), need = nat ? -20 : 0;
    const tw = why0 || (war ? "กำลังรบกันอยู่" : rel < need ? `ไมตรีต้องถึง ${need}` : P.influence < 3 ? "อิทธิพลไม่พอ" : P.treasury < tc ? "ทรัพย์ไม่พอ" : "");
    out.push({ id: "wld_trade", label: "เปิดการค้า", cost: `อิทธิพล 3 ทรัพย์ ${tc}`, ok: !tw, hint: tw || `รายได้การค้าราว ${Math.round(wld_tradeVal(id) * 10) / 10}/ปี` });
  }
  // trading post
  if (s.tr && !s.po && Y >= 1000) {
    const pc = Math.round(Math.max(40, inc * 1.2));
    const pw = why0 || (war ? "กำลังรบกันอยู่" : !R.land && R.sea && fleet().n < 2 ? "ต้องมีเรือรบอย่างน้อย 2 ลำ" : P.treasury < pc ? "ทรัพย์ไม่พอ" : "");
    out.push({ id: "wld_post", label: "ตั้งสถานีการค้า", cost: `ทรัพย์ ${pc}`, ok: !pw, hint: pw || "การค้า ×1.6 · เป็นท่าจอดเรือให้ไปต่อได้ไกลขึ้น" });
  }
  // settlement on native land
  if (nat && !(s.se > 0)) {
    const sc = Math.round(Math.max(60, inc * 1.5));
    const sw = why0 || (Y < 1400 ? "ยังไม่ถึงยุคตั้งนิคมโพ้นทะเล (ค.ศ. 1400)" : !R.land && !R.sea ? "ต้องไปถึงทางบกหรือทางเรือ" : !R.land && fleet().n < R.ships ? `ต้องมีเรือรบ ${R.ships} ลำ` : P.influence < 5 ? "อิทธิพลไม่พอ" : P.treasury < sc ? "ทรัพย์ไม่พอ" : "");
    out.push({ id: "wld_settle", label: "ตั้งนิคม", cost: `อิทธิพล 5 ทรัพย์ ${sc}`, ok: !sw, hint: sw || "ผู้อพยพของเราค่อย ๆ เพิ่มขึ้น ได้รายได้ตามสัดส่วน ชาวพื้นเมืองไม่พอใจ" });
  }
  if (nat && s.se >= 0.2) {
    const k = wld_force(id, R), at = wld_settlerPow(id) + k.F * 0.5, df = wld_def(id) * (1 - s.se), p = wld_odds(at, df);
    const aw = noHome ? "ไม่มีแผ่นดินเหลือ" : P.influence < 6 ? "อิทธิพลไม่พอ" : "";
    out.push({ id: "wld_annex", label: "ผนวกนิคมเป็นดินแดน", cost: "อิทธิพล 6", ok: !aw, hint: aw || `ผู้อพยพ ${pct(s.se)}% · แพ้: นิคมหดลง ไมตรีพื้นเมือง −20`, odds: p });
  }
  // war
  if (!nat && !war) {
    const pid = wld_pid(key), viaCw = !!(pid && polityRegions(pid).length);
    const ww = why0 || (lord ? "เราเป็นเมืองขึ้นของเขา" : vas ? "เขาเป็นเมืองขึ้นของเรา" : W.truce[key] > Y ? `ยังอยู่ในสัญญาสงบศึก (ถึง ค.ศ. ${W.truce[key]})` : P.influence < 5 ? "อิทธิพลไม่พอ"
      : viaCw && typeof cw === "function" && cw().length >= 3 ? "รบอยู่หลายศึกแล้ว" : "");
    out.push({ id: "wld_war", label: `ประกาศสงครามกับ${wld_oname(key)}`, cost: "อิทธิพล 5", ok: !ww, hint: ww || (viaCw ? "เป็นสงครามเต็มรูปแบบ รวมเมืองของเขาในเอเชียด้วย" : "สงครามชิงดินแดนโพ้นทะเล") });
  }
  // conquest
  if (nat || war) {
    const k = wld_force(id, R), df = wld_def(id), p = k.F > 0 ? wld_odds(k.F, df) : 0;
    const cost = Math.round(Math.max(40, inc * (0.5 + (k.by === "sea" ? R.dist / 60 : 0.3))));
    const cwh = why0 || (lord ? "เราเป็นเมืองขึ้นของเขา" : vas ? "เขาเป็นเมืองขึ้นของเรา" : !k.by ? (R.sea && fleet().n < R.ships ? `ต้องมีเรือรบ ${R.ships} ลำ (มี ${fleet().n})` : R.why || "ทัพไปไม่ถึง")
      : P.treasury < cost ? "ทรัพย์ไม่พอ" : P.influence < 6 ? "อิทธิพลไม่พอ" : "");
    out.push({ id: "wld_conquer", label: k.by === "sea" ? "ส่งกองเรือยกพลขึ้นบก" : "ส่งทัพยึดครอง", cost: `ทรัพย์ ${cost} อิทธิพล 6`, ok: !cwh,
      hint: cwh || `ทัพที่ส่งได้ ${Math.round(k.F)} · ป้องกัน ${Math.round(df)}${k.by === "sea" ? " · แพ้: เสียเรือ" : ""}`, odds: p, cost_n: cost, by: k.by });
  }
  // purchase
  if (!nat && !war && !wld_isHome(key, id) && Y >= 1600) {
    const price = wld_price(id), p = wld_buyOdds(id);
    const bw = why0 || (lord ? "เราเป็นเมืองขึ้นของเขา" : s.cdB > Y ? `เพิ่งเจรจาไป (อีก ${s.cdB - Y} ปี)` : rel < 10 ? "ไมตรีต้องถึง 10" : P.influence < 8 ? "อิทธิพลไม่พอ" : P.treasury < price ? "ทรัพย์ไม่พอ" : "");
    out.push({ id: "wld_buy", label: "เสนอซื้อดินแดน", cost: `ทรัพย์ ${price} อิทธิพล 8`, ok: !bw, hint: bw || "จ่ายเมื่อเขาตกลงเท่านั้น", odds: p });
  }
  // peace (our own war record)
  const rec = W.war[key];
  if (rec && !rec.cw) {
    const pw = rec.cdP > Y ? `เพิ่งเจรจาไป (อีก ${rec.cdP - Y} ปี)` : "";
    out.push({ id: "wld_peace", label: `ขอสงบศึกกับ${wld_oname(key)}`, cost: "—", ok: !pw, hint: pw || "ต่างฝ่ายถือครองที่ยึดได้ สงบศึก 10 ปี", odds: wld_peaceOdds(key) });
  }
  return out;
}
function wld_settlerPow(id) { const t = WLD_BY[id], s = wld_st(id); return (wld_pop(t) / 1000) * (s.se || 0) * 0.012 * aiMil({ milMult: 1 }) + armyPower() * 0.05; }
function wld_price(id) { return Math.round(Math.max(wld_inc0() * 3, wld_val(id, 50) * 25)); }
function wld_buyOdds(id) {
  const t = WLD_BY[id], s = wld_st(id), op = wld_ownerPow(s.o), ap = armyPower();
  return clamp(0.12 + wld_rel(t) / 150 + (ap / (ap + op + 0.01)) * 0.3 + (op < ap * 0.3 ? 0.15 : 0) - (wld_pid(s.o) && polityRegions(wld_pid(s.o)).length ? 0.05 : 0), 0.05, 0.85);
}
function wld_peaceOdds(key) { const W = wld(), rec = W.war[key]; if (!rec) return 0; return clamp(0.45 + (rec.won || 0) * 0.08 - (rec.lostT || 0) * 0.05 + (S.year - rec.y) * 0.02, 0.1, 0.9); }
function wld_act(id, act) {
  const t = WLD_BY[id], W = wld(), s = W.t[id], P = S.player;
  if (!t) return { ok: false, why: "ไม่มีดินแดนนี้" };
  const a = wld_actions(id).find((x) => x.id === act);
  if (!a) return { ok: false, why: "ทำไม่ได้แล้ว" };
  if (!a.ok) return { ok: false, why: a.hint };
  const inc = wld_inc0(), Y = S.year, key = s.o, name = t.n;
  if (act.startsWith("wld_tax")) { s.tax = +act.slice(7); return { ok: true, msg: `${name}: ภาษี${WLD_TAX[s.tax].n}` }; }
  if (act === "wld_invest") { P.treasury -= Math.round(Math.max(40, inc * 0.8 * ((s.dev || 0) + 1))); s.dev = (s.dev || 0) + 1; s.l = clamp((s.l || 0) + 5, 0, 100); return { ok: true, msg: `พัฒนา${name} ระดับ ${s.dev}` }; }
  if (act === "wld_gar") { s.gar = s.gar ? 0 : 1; return { ok: true, msg: s.gar ? `ตั้งกองทหารรักษาการณ์ที่${name}` : `ถอนทหารจาก${name}` }; }
  if (act === "wld_auto") { P.influence -= 6; s.st = "auto"; s.l = clamp((s.l || 0) + 20, 0, 100); log(`${S.nation} ให้${name}ปกครองตนเอง`, "info"); return { ok: true, msg: `${name} ปกครองตนเองแล้ว` }; }
  if (act === "wld_free") { wld_free(id); return { ok: true, msg: `${name} เป็นเอกราชแล้ว` }; }
  if (act === "wld_envoy") { P.influence -= 4; P.treasury -= Math.round(Math.max(10, inc * 0.1)); wld_addRel(t, wld_isNat(key) ? 15 : 12); s.cdE = Y + 3; return { ok: true, msg: `ทูตถึง${wld_oname(key)} ที่${name} ไมตรีเพิ่มขึ้น` }; }
  if (act === "wld_trade") { P.influence -= 3; P.treasury -= Math.round(Math.max(15, inc * 0.2)); s.tr = Y; log(`${S.nation} เปิดการค้ากับ${wld_oname(key)}ที่${name}`, "good"); addDivergenceOnce("wld_trade_" + t.c, `${S.nation} ค้าขายถึง${WLD_CONT[t.c]}`); return { ok: true, msg: `เปิดการค้ากับ${name}แล้ว` }; }
  if (act === "wld_post") { P.treasury -= Math.round(Math.max(40, inc * 1.2)); s.po = Y; if (!wld_isNat(key)) wld_addRel(t, -3); log(`${S.nation} ตั้งสถานีการค้าที่${name}`, "good"); return { ok: true, msg: `ตั้งสถานีการค้าที่${name}แล้ว` }; }
  if (act === "wld_settle") { P.influence -= 5; P.treasury -= Math.round(Math.max(60, inc * 1.5)); s.se = 0.03; wld_addRel(t, -10); log(`ผู้อพยพจาก${S.nation}ตั้งนิคมที่${name}`, "good"); addDivergenceOnce("wld_settle", `${S.nation} ตั้งนิคมโพ้นทะเลแห่งแรกที่${name}`); return { ok: true, msg: `ตั้งนิคมที่${name}แล้ว` }; }
  if (act === "wld_annex") {
    P.influence -= 6;
    if (rng() < a.odds) { wld_gain(id, Math.round(50 + s.se * 40), "annex"); const msg = `${S.nation} ผนวก${name} นิคมกลายเป็นดินแดนของเรา (โอกาส ${pct(a.odds)}%)`; log(msg, "good"); return { ok: true, msg }; }
    s.se = s.se * 0.7; wld_addRel(t, -20); const msg = `ชาวพื้นเมืองที่${name}ต่อต้าน การผนวกล้มเหลว (โอกาส ${pct(a.odds)}%)`; log(msg, "bad"); return { ok: false, msg };
  }
  if (act === "wld_war") return wld_declare(key, id);
  if (act === "wld_conquer") {
    P.treasury -= a.cost_n; P.influence = Math.max(0, P.influence - 6);
    const pid = wld_pid(key), w = pid && typeof warWith === "function" ? warWith(pid) : null, rec = W.war[key], oname = wld_oname(key);
    if (rng() < a.odds) {
      wld_gain(id, wld_isNat(key) ? 20 : 25, "conquest");
      P.weariness = clamp(P.weariness + 5, 0, 100); wld_addRelKey(key, -25);
      if (w) w.battle = clamp(w.battle + 10, -60, 60); if (rec) rec.won = (rec.won || 0) + 1;
      const msg = `ทัพ${S.nation}ยึด${name}จาก${oname}ได้ (โอกาส ${pct(a.odds)}%)`; log(msg, "good"); return { ok: true, msg };
    }
    let lostShips = 0; if (a.by === "sea") { const F = fleet(); lostShips = Math.min(F.n, Math.max(1, Math.round(F.n * 0.25))); F.n -= lostShips; }
    P.weariness = clamp(P.weariness + 8, 0, 100); P.legit = clamp(P.legit - 3, 0, 100);
    if (w) w.battle = clamp(w.battle - 6, -60, 60); if (rec) rec.lostT = (rec.lostT || 0) + 1;
    const msg = `ทัพ${S.nation}แพ้ที่${name}${lostShips ? ` เสียเรือ ${lostShips} ลำ` : ""} (โอกาส ${pct(a.odds)}%)`; log(msg, "bad"); return { ok: false, msg };
  }
  if (act === "wld_buy") {
    P.influence -= 8; const oname = wld_oname(key);
    if (rng() < a.odds) {
      const price = wld_price(id); P.treasury -= price; wld_addRel(t, 5); wld_gain(id, 45, "purchase");
      const msg = `${S.nation} ซื้อ${name}จาก${oname} ราคา ${price}`; log(msg, "good"); addDivergenceOnce("wld_buy", msg); return { ok: true, msg };
    }
    s.cdB = Y + 10; wld_addRel(t, -3); return { ok: false, msg: `${oname} ไม่ยอมขาย${name}` };
  }
  if (act === "wld_peace") {
    const rec = W.war[key];
    if (rng() < a.odds) { wld_endWar(key, `${S.nation} สงบศึกกับ${wld_oname(key)}`); return { ok: true, msg: `สงบศึกกับ${wld_oname(key)}แล้ว` }; }
    if (rec) rec.cdP = Y + 3; return { ok: false, msg: `${wld_oname(key)} ไม่ยอมสงบศึก` };
  }
  return { ok: false, why: "ทำไม่ได้" };
}
function wld_addRelKey(key, v) {
  if (wld_isNat(key) || key === "P") return; const pid = wld_pid(key), W = wld();
  if (pid) S.polities[pid].rel = clamp((S.polities[pid].rel || 0) + v, -100, 100); else W.rel[key] = clamp((W.rel[key] || 0) + v, -100, 100);
}
function wld_declare(key, tid) {
  const W = wld(), P = S.player, pid = wld_pid(key), name = wld_oname(key);
  if (pid && polityRegions(pid).length && typeof declareWar === "function") {
    const w = declareWar(pid, "P"); if (!w) return { ok: false, why: "ประกาศสงครามไม่ได้" };
    W.war[key] = { y: S.year, cw: true };
  } else {
    if (pid && typeof dipNoWar === "function" && P.dip && dipNoWar(pid) && typeof dipBetray === "function") dipBetray(pid);
    if (pid && typeof setTreaty === "function" && P.dip) { setTreaty(pid, "trade", false); setTreaty(pid, "ally", false); setTreaty(pid, "nap", 0); }
    W.war[key] = { y: S.year };
    wld_addRelKey(key, -40);
    log(`${S.nation} ประกาศสงครามกับ${name} เพื่อชิงดินแดนโพ้นทะเล`, "war");
  }
  P.influence -= 5;
  WLD_T.forEach((t) => { const s = W.t[t.id]; if (s.o === key && s.tr) { delete s.tr; } });
  return { ok: true, msg: `ประกาศสงครามกับ${name}แล้ว` };
}
function wld_endWar(key, text) {
  const W = wld(); if (!W.war[key]) return;
  delete W.war[key]; W.truce[key] = S.year + 10;
  S.queue = S.queue.filter((e) => !(e.def === "wld_peace" && e.params && e.params.k === key));
  if (text) log(text, "info");
}

/* ---------- tick ---------- */
function wld_tick(dt, d) {
  const W = wld(), P = S.player, Y = S.year;
  // 1) history moves on outside our lands
  for (const t of WLD_T) {
    const s = W.t[t.id]; if (s.o === "P") continue;
    const e = wld_tlEntry(t, Y, s.dv === undefined ? null : s.dv, W), k = e && e[0];
    if (k && k !== s.o && !(e[1] < (s.ty === undefined ? -1e9 : s.ty))) { // history never runs backwards (a fallen owner's lands stay with it)
      const old = s.o; s.o = k; s.ty = e[1];
      if (s.tr && wld_atWar(k)) delete s.tr;
      if (s.tr || s.po || s.se || t.link.some((x) => W.t[x].o === "P")) log(`${t.n}: ${wld_oname(k)} เข้าปกครองแทน${wld_oname(old)}`, "world");
    }
  }
  // 2) wars
  for (const key of Object.keys(W.war)) {
    const rec = W.war[key], pid = wld_pid(key);
    if (rec.cw && !(pid && typeof atWarWith === "function" && atWarWith(pid))) { delete W.war[key]; W.truce[key] = Y + 10; continue; }
    const holds = WLD_T.some((t) => W.t[t.id].o === key);
    if (!rec.cw && !holds && !pid) { wld_endWar(key, `สงครามกับ${wld_oname(key)}จบลง เพราะเขาไม่เหลือดินแดนโพ้นทะเล`); continue; }
    if (!rec.cw && Y - rec.y >= 30) { wld_endWar(key, `สงครามโพ้นทะเลกับ${wld_oname(key)}ยืดเยื้อ 30 ปี ทั้งสองฝ่ายหมดแรงจึงสงบศึก`); continue; }
    if (!rec.cw && Y - rec.y >= 6 && !(rec.cdP > Y) && chance(0.1, dt) && !S.queue.some((e) => e.def === "wld_peace" && e.params.k === key)) { rec.cdP = Y + 5; queueEvent("wld_peace", { k: key }); }
  }
  for (const k in W.truce) if (W.truce[k] <= Y) delete W.truce[k];
  for (const k in W.rel) { W.rel[k] *= Math.exp(-0.02 * dt); if (Math.abs(W.rel[k]) < 0.5) delete W.rel[k]; }
  if (!playerRegions().length) { W.last = { inc: 0, trade: 0, upkeep: 0, set: 0, y: Y }; return; }
  // 3) our territories
  const owned = wld_owned(), over = Math.max(0, wld_load() - wld_cap());
  let raw = 0, upkeep = 0, nKnow = 0;
  const inc0 = wld_inc0();
  for (const t of owned) {
    const s = W.t[t.id];
    s.l = clamp((s.l || 0) + (wld_loyTarget(t.id, over) - (s.l || 0)) * (1 - Math.exp(-0.06 * dt)), 0, 100);
    raw += wld_val(t.id, s.l, d);
    if (s.gar) upkeep += inc0 * 0.02;
    if (t.res.includes("know") && s.l >= 40) nKnow++;
    if (S.queue.some((e) => e.def.startsWith("wld_") && e.params && e.params.t === t.id)) continue;
    // revolt
    if (s.l < 28 && !(s.cdR > Y) && chance(0.04 + (28 - s.l) / 250, dt)) { s.cdR = Y + 6; queueEvent("wld_revolt", { t: t.id }); continue; }
    // decolonisation
    if (Y >= 1945 && s.st !== "auto" && !(s.cdD > Y) && chance(0.03, dt)) { s.cdD = Y + 15; queueEvent("wld_decol", { t: t.id }); continue; }
    // old owners or enemies come back
    if (!(s.cdA > Y)) {
      const by = wld_attacker(t, s);
      if (by) {
        const atk = wld_atk(t.id, by), gd = wld_gdef(t.id);
        const p = wld_atWar(by) ? 0.08 : wld_isNat(by) ? 0.012 * (1 - s.l / 100) : 0.01;
        if (atk > gd * 0.4 && chance(p, dt)) { s.cdA = Y + 8; queueEvent("wld_retake", { t: t.id, by }); }
      }
    }
  }
  const terr = raw / (1 + raw / (1.5 * inc0));
  if (over > 0) P.stab = clamp(P.stab - 0.3 * over * dt, 0, 100);
  // 4) trade, posts, settlements
  let trade = 0, set = 0, nTr = 0;
  for (const t of WLD_T) {
    const s = W.t[t.id]; if (s.o === "P") continue;
    if (s.tr) {
      if (wld_atWar(s.o) || wld_rel(t) < -40) { delete s.tr; log(`การค้ากับ${t.n}หยุดชะงัก (ไมตรีเสื่อมหรือเกิดสงคราม)`, "bad"); }
      else { trade += wld_tradeVal(t.id); nTr++; if (t.res.includes("know")) nKnow += 0.25; }
    }
    if (s.se > 0) {
      s.se = Math.min(0.6, s.se + dt * 0.012 * (1 - s.se) * (hasTech("oceannav") ? 1 : 0.7));
      if (wld_isNat(s.o)) s.nr = clamp((s.nr || 0) - 0.3 * dt, -100, 100);
      set += wld_val(t.id, 70, d) * s.se;
      if (wld_isNat(s.o) && (s.nr || 0) < 0 && s.se > 0.05 && !(s.cdS > Y) && chance(0.03, dt) && !S.queue.some((e) => e.def === "wld_raid" && e.params.t === t.id)) { s.cdS = Y + 8; queueEvent("wld_raid", { t: t.id }); }
    } else if (s.nr) s.nr *= Math.exp(-0.02 * dt);
  }
  trade = trade / (1 + trade / (0.25 * inc0));
  if (nTr && P.trade < 40 + 4 * Math.min(10, nTr)) P.trade = clamp(P.trade + 0.02 * Math.min(10, nTr) * dt, 0, 100);
  if (nKnow > 0 && typeof applyKnowledge === "function") applyKnowledge(knowledgePerYear(d) * 0.03 * nKnow * dt);
  const net = terr + trade + set - upkeep;
  if (Number.isFinite(net)) P.treasury = Math.max(0, P.treasury + net * dt);
  W.last = { inc: terr, trade, set, upkeep, y: Y };
}
function wld_attacker(t, s) {
  const W = wld();
  const foe = t.link.map((x) => W.t[x].o).find((k) => k !== "P" && wld_atWar(k));
  if (foe) return foe;
  const prev = s.prev;
  if (!prev || prev === "P" || !WLD_OWN[prev]) return null;
  if (wld_atWar(prev)) return prev;
  if (wld_isNat(prev)) return s.l < 45 ? prev : null;
  if (!wld_ownerExists(prev, W)) return null;
  const rel = wld_pid(prev) ? S.polities[wld_pid(prev)].rel : W.rel[prev] || 0;
  return rel < -40 ? prev : null;
}

/* ---------- events ---------- */
function wld_suppressCost() { return Math.round(Math.max(30, wld_inc0() * 0.5)); }
EV.wld_revolt = {
  title: (p) => `${WLD_BY[p.t] ? WLD_BY[p.t].n : "ดินแดนโพ้นทะเล"} ลุกฮือ`,
  body: (p) => {
    const t = WLD_BY[p.t], s = t && wld_st(p.t);
    if (!s || s.o !== "P") return "ความไม่สงบคลี่คลายไปก่อนที่ข่าวจะมาถึง";
    return `ชาว${t.n}ไม่พอใจการปกครองของ${S.nation} (ภักดี ${Math.round(s.l)}) กองกำลังท้องถิ่นยึดเมืองท่าและประกาศตั้งรัฐ${wld_oname(t.ind)}${S.year >= 1945 ? " ยุคนี้โลกเห็นใจฝ่ายเรียกร้องเอกราช" : ""}`;
  },
  choices: (p) => {
    const t = WLD_BY[p.t], s = t && wld_st(p.t);
    if (!s || s.o !== "P") return [{ label: "รับทราบ", hint: "", act: () => "" }];
    const c = wld_suppressCost(), odds = wld_odds(wld_gdef(p.t) * 1.4, wld_rebels(p.t)), out = [];
    out.push({ label: "ส่งทัพปราบ", hint: `ทรัพย์ ${c} · โอกาส ${pct(odds)}% · แพ้: เสียดินแดน`, disabled: S.player.treasury < c || null, act: () => {
      const s2 = wld_st(p.t); if (!s2 || s2.o !== "P") return "เหตุการณ์จบไปแล้ว";
      const P = S.player; P.treasury = Math.max(0, P.treasury - c); P.weariness = clamp(P.weariness + 3, 0, 100);
      if (rng() < odds) { s2.l = 45; s2.cdR = S.year + 10; log(`ทัพ${S.nation}ปราบกบฏที่${t.n}ได้`, "war"); return `ปราบกบฏได้ ภักดีกลับมาที่ 45`; }
      wld_lose(p.t, t.ind, `${t.n} ประกาศเอกราชจาก${S.nation} เป็นรัฐ${wld_oname(t.ind)}`, "bad"); return `ปราบไม่สำเร็จ ${t.n} เป็นเอกราช`;
    } });
    if (s.st !== "auto") out.push({ label: "ให้ปกครองตนเอง", hint: "ภักดีเป็น 55 รายได้เหลือ 45%", act: () => { const s2 = wld_st(p.t); if (!s2 || s2.o !== "P") return "เหตุการณ์จบไปแล้ว"; s2.st = "auto"; s2.l = Math.max(s2.l, 55); s2.cdR = S.year + 10; return `${t.n} ปกครองตนเอง`; } });
    out.push({ label: "ปล่อยให้เป็นเอกราช", hint: `ไมตรีกับรัฐใหม่ +40`, act: () => { const s2 = wld_st(p.t); if (!s2 || s2.o !== "P") return "เหตุการณ์จบไปแล้ว"; wld_free(p.t); return `${t.n} เป็นเอกราช`; } });
    return out;
  },
};
EV.wld_retake = {
  title: (p) => `${wld_oname(p.by)} บุก${WLD_BY[p.t] ? WLD_BY[p.t].n : "ดินแดนโพ้นทะเล"}`,
  body: (p) => {
    const t = WLD_BY[p.t], s = t && wld_st(p.t);
    if (!s || s.o !== "P") return "ดินแดนนี้ไม่ได้อยู่ในมือเราแล้ว";
    return wld_atWar(p.by) ? `ทัพของ${wld_oname(p.by)}ข้ามแดนเข้ามาใน${t.n} ระหว่างสงคราม หมายจะยึดคืน` : wld_isNat(p.by)
      ? `ชาวพื้นเมืองที่${t.n}รวมตัวกันจับอาวุธ หมายขับไล่${S.nation}ออกจากแผ่นดินของพวกเขา`
      : `${wld_oname(p.by)} ไม่เคยยอมรับการเสีย${t.n} บัดนี้ส่งทัพมาทวงคืน`;
  },
  choices: (p) => {
    const t = WLD_BY[p.t], s = t && wld_st(p.t);
    if (!s || s.o !== "P") return [{ label: "รับทราบ", hint: "", act: () => "" }];
    const atk = wld_atk(p.t, p.by), odds = wld_odds(wld_gdef(p.t), atk), pay = Math.round(Math.max(20, wld_inc0() * 0.8)), out = [];
    out.push({ label: "ต้านทัพ", hint: `โอกาส ${pct(odds)}% · แพ้: เสีย${t.n}`, act: () => {
      const s2 = wld_st(p.t); if (!s2 || s2.o !== "P") return "เหตุการณ์จบไปแล้ว";
      S.player.weariness = clamp(S.player.weariness + 3, 0, 100);
      if (rng() < odds) { s2.l = clamp(s2.l + 5, 0, 100); log(`ทัพ${S.nation}ต้าน${wld_oname(p.by)}ที่${t.n}ไว้ได้`, "war"); return "รักษาดินแดนไว้ได้"; }
      wld_lose(p.t, p.by, `${t.n} ตกเป็นของ${wld_oname(p.by)}`, "bad"); return `เสีย${t.n}`;
    } });
    out.push({ label: "จ่ายค่าไถ่ให้ถอยทัพ", hint: `ทรัพย์ ${pay}`, disabled: S.player.treasury < pay || null, act: () => {
      const s2 = wld_st(p.t); if (!s2 || s2.o !== "P") return "เหตุการณ์จบไปแล้ว";
      S.player.treasury = Math.max(0, S.player.treasury - pay); if (wld_isNat(p.by)) s2.l = clamp(s2.l + 10, 0, 100); else wld_addRelKey(p.by, 10); return "ข้าศึกรับเงินแล้วถอยทัพ";
    } });
    out.push({ label: `ยก${t.n}ให้`, hint: "เลี่ยงการนองเลือด", act: () => { const s2 = wld_st(p.t); if (!s2 || s2.o !== "P") return "เหตุการณ์จบไปแล้ว"; wld_lose(p.t, p.by, `${S.nation} ยก${t.n}ให้${wld_oname(p.by)}`, "bad"); return `ยก${t.n}ให้แล้ว`; } });
    return out;
  },
};
EV.wld_decol = {
  title: (p) => `กระแสเอกราชที่${WLD_BY[p.t] ? WLD_BY[p.t].n : "ดินแดนโพ้นทะเล"}`,
  body: (p) => {
    const t = WLD_BY[p.t], s = t && wld_st(p.t);
    if (!s || s.o !== "P") return "ดินแดนนี้ไม่ได้อยู่ในมือเราแล้ว";
    return `ผู้นำท้องถิ่นที่${t.n}เรียกร้องเอกราช สหประชาชาติและมหาอำนาจกดดันให้${S.nation}ถอนตัว (ในประวัติศาสตร์จริง อาณานิคมทั่วโลกได้เอกราชระหว่าง ค.ศ. 1945–1975)`;
  },
  choices: (p) => {
    const t = WLD_BY[p.t], s = t && wld_st(p.t);
    if (!s || s.o !== "P") return [{ label: "รับทราบ", hint: "", act: () => "" }];
    return [
      { label: "มอบเอกราช", hint: "ชอบธรรม +4 ไมตรีกับรัฐใหม่ +40", act: () => { const s2 = wld_st(p.t); if (!s2 || s2.o !== "P") return "เหตุการณ์จบไปแล้ว"; wld_free(p.t); return `${t.n} เป็นเอกราช`; } },
      { label: "ให้ปกครองตนเอง", hint: "ภักดี +20 รายได้เหลือ 45%", disabled: s.st === "auto" || null, act: () => { const s2 = wld_st(p.t); if (!s2 || s2.o !== "P") return "เหตุการณ์จบไปแล้ว"; s2.st = "auto"; s2.l = clamp(s2.l + 20, 0, 100); return `${t.n} ปกครองตนเอง`; } },
      { label: "ยืนยันปกครองต่อ", hint: "ภักดี −15 เสถียรภาพ −3", act: () => { const s2 = wld_st(p.t); if (!s2 || s2.o !== "P") return "เหตุการณ์จบไปแล้ว"; s2.l = clamp(s2.l - 15, 0, 100); S.player.stab = clamp(S.player.stab - 3, 0, 100); return "ยังปกครองต่อ"; } },
    ];
  },
};
EV.wld_peace = {
  title: (p) => `${wld_oname(p.k)} ขอสงบศึก`,
  body: (p) => wld().war[p.k] ? `สงครามโพ้นทะเลกับ${wld_oname(p.k)}ดำเนินมา ${S.year - wld().war[p.k].y} ปี ทูตของเขามาเสนอสงบศึก ต่างฝ่ายถือครองดินแดนที่ยึดได้` : "สงครามจบไปแล้ว",
  choices: (p) => {
    if (!wld().war[p.k]) return [{ label: "รับทราบ", hint: "", act: () => "" }];
    return [
      { label: "รับสงบศึก", hint: "สงบศึก 10 ปี", act: () => { if (!wld().war[p.k]) return "สงครามจบไปแล้ว"; wld_endWar(p.k, `${S.nation} สงบศึกกับ${wld_oname(p.k)}`); return "สงบศึกแล้ว"; } },
      { label: "รบต่อ", hint: "ยังยกทัพไปยึดดินแดนของเขาได้", act: () => "รบต่อ" },
    ];
  },
};
EV.wld_raid = {
  title: (p) => `ชาวพื้นเมืองโจมตีนิคมที่${WLD_BY[p.t] ? WLD_BY[p.t].n : "โพ้นทะเล"}`,
  body: (p) => {
    const t = WLD_BY[p.t], s = t && wld_st(p.t);
    if (!s || !(s.se > 0)) return "นิคมนี้ไม่มีแล้ว";
    return `ชาวพื้นเมืองไม่พอใจที่ผู้อพยพจาก${S.nation}รุกที่ดินทำกิน (ผู้อพยพ ${pct(s.se)}% ของประชากร) จึงบุกเผาหมู่บ้านชายแดน`;
  },
  choices: (p) => {
    const t = WLD_BY[p.t], s = t && wld_st(p.t);
    if (!s || !(s.se > 0)) return [{ label: "รับทราบ", hint: "", act: () => "" }];
    const odds = wld_odds(wld_settlerPow(p.t) * 1.5, wld_atk(p.t, s.o) * 0.6 + 0.01), gift = Math.round(Math.max(15, wld_inc0() * 0.3));
    return [
      { label: "ป้องกันนิคม", hint: `โอกาส ${pct(odds)}% · แพ้: ผู้อพยพหนีกลับ`, act: () => { const s2 = wld_st(p.t); if (!(s2.se > 0)) return "นิคมไม่มีแล้ว"; if (rng() < odds) { s2.nr = clamp((s2.nr || 0) - 5, -100, 100); return "ขับไล่ผู้บุกรุกได้"; } s2.se *= 0.6; log(`นิคมของ${S.nation}ที่${t.n}ถูกเผา ผู้อพยพหนีกลับ`, "bad"); return "นิคมเสียหายหนัก"; } },
      { label: "มอบของกำนัลขอสงบ", hint: `ทรัพย์ ${gift} · ไมตรี +20`, disabled: S.player.treasury < gift || null, act: () => { const s2 = wld_st(p.t); if (!(s2.se > 0)) return "นิคมไม่มีแล้ว"; S.player.treasury = Math.max(0, S.player.treasury - gift); s2.nr = clamp((s2.nr || 0) + 20, -100, 100); return "ชาวพื้นเมืองยอมสงบ"; } },
      { label: "ถอนนิคม", hint: "ผู้อพยพกลับบ้าน", act: () => { const s2 = wld_st(p.t); s2.se = 0; delete s2.se; s2.nr = clamp((s2.nr || 0) + 10, -100, 100); return "ถอนนิคมแล้ว"; } },
    ];
  },
};

/* ---------- map ---------- */
function wld_tr(s) { return typeof T === "function" ? T(s) : s; }
function wld_draw(c, ox, oy, cs, view) {
  if (!S || !S.player || view === "sea") return;
  const W = wld(), lt = DATA.MAP.latTop, ll = DATA.MAP.lonLeft, sel = WLD_UI.sel;
  const cw0 = c.canvas ? c.canvas.width : 1e5, ch0 = c.canvas ? c.canvas.height : 1e5;
  c.save();
  for (const t of WLD_T) {
    const s = W.t[t.id], X = ox + (t.lon - ll) * cs, Yp = oy + (lt - t.lat) * cs, R = Math.max(3, t.r * cs * 0.9);
    if (X + R < 0 || Yp + R < 0 || X - R > cw0 || Yp - R > ch0) continue;
    const mine = s.o === "P", isSel = sel === t.id;
    if (view !== "world" && !mine && !isSel && !s.po && !s.tr && !(s.se > 0)) continue;
    c.beginPath(); c.arc(X, Yp, R, 0, Math.PI * 2);
    if (mine) { c.globalAlpha = s.st === "auto" ? 0.28 : 0.42; c.fillStyle = "#d6ab52"; c.fill(); c.globalAlpha = 1; c.strokeStyle = "#d6ab52"; c.lineWidth = 1.5; c.setLineDash([]); c.stroke(); }
    else {
      const oc = wld_atWar(s.o) ? "#e0624a" : wld_ocol(s.o); c.globalAlpha = 0.16; c.fillStyle = oc; c.fill(); c.globalAlpha = 0.85; c.strokeStyle = oc; c.lineWidth = 1.4; c.setLineDash([4, 3]); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
      if (s.po || s.tr) { c.fillStyle = s.po ? "#7fd0c8" : "rgba(127,208,200,.6)"; c.fillRect(X - 2.5, Yp - 2.5, 5, 5); }
      if (s.se > 0) { c.beginPath(); c.arc(X, Yp, Math.max(3, R * Math.sqrt(s.se)), 0, Math.PI * 2); c.globalAlpha = 0.35; c.fillStyle = "#d6ab52"; c.fill(); c.globalAlpha = 1; }
    }
    if (isSel) { c.beginPath(); c.arc(X, Yp, R + 2, 0, Math.PI * 2); c.strokeStyle = "#ffffff"; c.lineWidth = 2; c.stroke(); }
    if (mine || isSel) {
      const nm = wld_tr(t.n.replace(/\s*\(.*\)$/, ""));
      c.font = "600 11px IBM Plex Sans Thai, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.lineWidth = 3; c.strokeStyle = "rgba(10,8,6,.9)";
      c.strokeText(nm, X, Yp + R + 8); c.fillStyle = mine ? "#f3d27e" : "#ffffff"; c.fillText(nm, X, Yp + R + 8);
    }
  }
  c.restore();
}
function wld_hit(lon, lat, degPerPx, tolPx) {
  if (!S || !S.player || !Number.isFinite(lon) || !Number.isFinite(lat)) return null;
  const tol = (tolPx === undefined ? 10 : tolPx) * (degPerPx || 0.5);
  let best = null, bs = 1e9;
  for (const t of WLD_T) { const d = Math.hypot(lon - t.lon, lat - t.lat), lim = t.r * 0.9 + tol; if (d <= lim && d / lim < bs) { bs = d / lim; best = t.id; } }
  return best;
}
function wld_status(id) {
  const s = wld_st(id);
  if (s.o === "P") return s.st === "auto" ? ["ปกครองตนเอง", "gold"] : ["ของเรา", "gold"];
  if (wld_atWar(s.o)) return ["ทำศึกกับเรา", "warn"];
  if (s.se > 0) return [`นิคม ${pct(s.se)}%`, "good"];
  if (s.po) return ["สถานีการค้า", "good"];
  if (s.tr) return ["ค้าขาย", "good"];
  return null;
}
function wld_tipLines(lon, lat, degPerPx) {
  if (!S || !S.player || (typeof UI !== "undefined" && UI.view === "sea")) return [];
  const id = wld_hit(lon, lat, degPerPx, 6); if (!id) return [];
  const t = WLD_BY[id], s = wld_st(id), st = wld_status(id);
  const out = [t.n, s.o === "P" ? `${S.nation} · ภักดี ${Math.round(s.l || 0)}` : `${wld_oname(s.o)} · ไมตรี ${Math.round(wld_rel(t))}`, `ประชากร ${fmtPop(wld_pop(t))}`];
  if (st) out.push(st[0]);
  return out;
}

/* ---------- UI ---------- */
function wld_ui(fn) { return () => { const r = fn(); if (r) { queueToast(r.msg || r.why || ""); flushToasts(); } renderAll(); }; }
function wld_select(id, toggle) {
  WLD_UI.sel = toggle && WLD_UI.sel === id ? null : id; WLD_UI.jump = !!WLD_UI.sel;
  const t = WLD_BY[id]; if (WLD_UI.sel && t && WLD_UI.cont !== "all" && WLD_UI.cont !== t.c) WLD_UI.cont = t.c;
  if (typeof UI !== "undefined") UI.tab = "world"; if (typeof renderTabs === "function") renderTabs(); renderAll();
}
function wld_summary() {
  const W = wld(), own = wld_owned(), pop = own.reduce((a, t) => a + wld_pop(t), 0), L = W.last || {};
  return { n: own.length, pop, inc: L.inc || 0, trade: L.trade || 0, set: L.set || 0, upkeep: L.upkeep || 0,
    nTr: WLD_T.filter((t) => W.t[t.id].tr).length, nPo: WLD_T.filter((t) => W.t[t.id].po).length, nSe: WLD_T.filter((t) => W.t[t.id].se > 0).length };
}
function wld_hintNext() {
  if (!playerRegions().some((r) => MAP.coastal[r.id])) return "ยังไม่มีเมืองท่า ต้องออกสู่โลกทางบกจากหัวเมืองชายแดน (ทิเบต ฮามี อัลไต มองโกเลีย แมนจูเรีย เบงกอล มณีปุระ ยะไข่)";
  if (!hasTech("monsoon")) return "ทางทะเล: ต้องรู้จักการเดินเรือตามลมมรสุมก่อน จึงข้ามมหาสมุทรอินเดียได้";
  if (!hasTech("junk")) return "เรือสำเภาและเข็มทิศจะพาไปถึงทะเลแดง แอฟริกาตะวันออก ออสเตรเลีย และไซบีเรียตะวันออก";
  if (!hasTech("oceannav")) return "การเดินเรือข้ามมหาสมุทรจะเปิดทางสู่ยุโรป แอฟริกาตะวันตก และทวีปอเมริกา";
  return "";
}
function wld_paneWorld() {
  const W = wld(), P = S.player, sm = wld_summary(), out = [];
  const load = wld_load(), cap = wld_cap(), hint = wld_hintNext();
  out.push(el("div", { class: "card" },
    el("div", { class: "row between" }, el("b", { text: "จักรวรรดิโพ้นทะเล" }), tag(`${sm.n} ดินแดน`, sm.n ? "gold" : "")),
    el("div", { class: "small", text: `ประชากรโพ้นทะเล ${fmtPop(sm.pop)} · รายได้ดินแดน ${Math.round(sm.inc)}/ปี · การค้า ${Math.round(sm.trade)}/ปี · นิคม ${Math.round(sm.set)}/ปี` }),
    el("div", { class: "small muted", text: `ภาระปกครอง ${load.toFixed(1)}/${cap} · สถานีการค้า ${sm.nPo} · คู่ค้า ${sm.nTr} · นิคม ${sm.nSe}${sm.upkeep ? ` · ค่ากองทหาร ${Math.round(sm.upkeep)}/ปี` : ""}` }),
    load > cap ? el("div", { class: "small", style: "color:var(--vermilion)", text: "ดินแดนเกินกำลังปกครอง: เสถียรภาพลดลงและภักดีในดินแดนโพ้นทะเลตกลงทุกปี" }) : null,
    Object.keys(W.war).length ? el("div", { class: "small", text: `ศึกโพ้นทะเล: ${Object.keys(W.war).map(wld_oname).join(", ")}` }) : null,
    hint ? el("div", { class: "small muted", text: hint }) : null,
    el("div", { class: "small muted", text: "แตะดินแดนในรายชื่อด้านล่าง หรือบนแผนที่ 🌍 โลก" })));
  out.push(wld_listCard());
  return out;
}
function wld_card(id) {
  const t = WLD_BY[id], s = wld_st(id), mine = s.o === "P";
  const R = mine ? null : wld_reach(id);
  const res = t.res.filter((k) => WLD_RES[k] && !(WLD_RES[k].from > S.year)).map((k) => WLD_RES[k].n).join(", ");
  const rows = [
    el("div", { class: "small muted", text: `${WLD_CONT[t.c]} · ${WLD_TER[t.ter].n} · ประชากร ${fmtPop(wld_pop(t))}${res ? ` · ${res}` : ""}` }),
    mine ? el("div", { class: "small", text: `ของ${S.nation} ตั้งแต่ ${fmtYear(s.since)} · ภักดี ${Math.round(s.l)} · ภาษี${WLD_TAX[s.tax === undefined ? 1 : s.tax].n} · พัฒนา ${s.dev || 0}/3${s.gar ? " · มีกองทหาร" : ""} · รายได้ ${Math.round(wld_val(id) * 10) / 10}/ปี` })
      : el("div", { class: "small", text: `เจ้าของ: ${wld_oname(s.o)}${wld_isNat(s.o) ? "" : ` · กำลัง ${Math.round(wld_def(id))}`} · ไมตรี ${Math.round(wld_rel(t))}${wld_atWar(s.o) ? " · กำลังรบกับเรา" : ""}` }),
    R ? el("div", { class: "small muted", text: R.land ? `ทางบก: ${R.land === "grid" ? "จากหัวเมืองชายแดนของเรา" : `ผ่าน${WLD_BY[R.land].n}`}${R.sea ? ` · ทางเรือ ${R.dist}° ใช้เรือ ${R.ships} ลำ` : ""}` : R.sea ? `ทางเรือ ${R.dist}° ใช้เรือรบ ${R.ships} ลำ` : R.presence ? "ติดต่อผ่านสถานีการค้าหรือนิคมใกล้เคียง" : `ยังไปไม่ถึง: ${R.why}` }) : null,
  ];
  const acts = wld_actions(id).map((a) => el("button", { class: "wact", disabled: !a.ok || null, title: a.hint || "", onclick: wld_ui(() => wld_act(id, a.id)) },
    el("span", { class: "wl" }, el("b", { text: a.label }), el("small", { text: `${a.cost && a.cost !== "—" ? a.cost + " · " : ""}${a.hint || ""}` })),
    a.odds !== undefined ? tag(`${pct(a.odds)}%`, a.odds >= 0.6 ? "good" : a.odds < 0.3 ? "warn" : "") : null));
  return el("div", { class: "wdet" }, ...rows, acts.length ? el("div", { class: "wacts" }, ...acts) : null);
}
function wld_row(t, s, R) {
  const st = wld_status(t.id), on = WLD_UI.sel === t.id;
  const sub = s.o === "P" ? `ภักดี ${Math.round(s.l)}` : wld_oname(s.o);
  const btn = el("button", { class: "wrow" + (on ? " on" : ""), "aria-expanded": on ? "true" : "false", onclick: () => wld_select(t.id, true) },
    el("span", { class: "wl" }, el("b", { text: t.n }), el("small", { text: sub })),
    st ? tag(st[0], st[1]) : R && !R.contact ? tag("ไกล", "") : tag(R && R.land ? "ทางบก" : "ทางเรือ", ""),
    el("span", { class: "wchev", "aria-hidden": "true" }, on ? "▾" : "▸"));
  if (!on) return btn;
  const box = el("div", { class: "wsel" }, btn, wld_card(t.id));
  if (WLD_UI.jump) { WLD_UI.jump = false; setTimeout(() => { if (box.isConnected) box.scrollIntoView({ block: "start" }); }, 0); }
  return box;
}
function wld_listCard() {
  const W = wld(), B = wld_bases(), all = WLD_UI.all, sel = WLD_UI.sel && WLD_BY[WLD_UI.sel] ? WLD_UI.sel : null, by = {};
  for (const c of WLD_CONT_ORDER) {
    by[c] = WLD_T.filter((t) => t.c === c).map((t) => ({ t, s: W.t[t.id], R: W.t[t.id].o === "P" ? null : wld_reach(t.id, B) }))
      .filter((x) => all || x.t.id === sel || x.s.o === "P" || (x.R && x.R.contact) || x.s.tr || x.s.po || x.s.se > 0);
  }
  const conts = WLD_CONT_ORDER.filter((c) => by[c].length);
  if (WLD_UI.cont !== "all" && !conts.includes(WLD_UI.cont)) WLD_UI.cont = "all";
  const total = conts.reduce((a, c) => a + by[c].length, 0), rows = [];
  for (const c of conts) {
    if (WLD_UI.cont !== "all" && WLD_UI.cont !== c) continue;
    rows.push(el("div", { class: "whead" }, `${WLD_CONT_ICON[c] || ""} ${WLD_CONT[c]}`));
    by[c].forEach(({ t, s, R }) => rows.push(wld_row(t, s, R)));
  }
  const chips = conts.length > 1 ? pickChips({ label: "ทวีป", cls: "sm wcont", value: WLD_UI.cont, onChange: (v) => { WLD_UI.cont = v; renderPane(); },
    items: [{ v: "all", icon: "🌐", t: "ทุกทวีป", sub: `${total}` }].concat(conts.map((c) => ({ v: c, icon: WLD_CONT_ICON[c], t: WLD_CONT[c], sub: `${by[c].length}` }))) }) : null;
  return el("div", { class: "card" },
    el("div", { class: "row between" }, el("b", { text: "ดินแดนทั่วโลก" }),
      el("button", { class: "btn ghost sm", onclick: () => { WLD_UI.all = !WLD_UI.all; renderAll(); } }, all ? "เฉพาะที่ไปถึง" : "แสดงทั้งหมด")),
    chips, rows.length ? null : el("div", { class: "small muted", text: "ยังไม่มีดินแดนใดที่เราไปถึง" }), el("div", { class: "wlist" }, ...rows));
}
function wld_paneOverview() {
  const sm = wld_summary(); if (!sm.n && !sm.nSe && !sm.nTr) return [];
  return [el("button", { class: "card", style: "display:block;width:100%;text-align:left;cursor:pointer;color:inherit", onclick: () => { if (typeof UI !== "undefined") UI.tab = "world"; if (typeof renderTabs === "function") renderTabs(); renderAll(); } },
    el("div", { class: "small", text: `โพ้นทะเล: ${sm.n} ดินแดน · ประชากร ${fmtPop(sm.pop)} · รายได้ ${Math.round(sm.inc + sm.trade + sm.set)}/ปี` }))];
}

/* ---------- registration ---------- */
MODS.push({
  id: "world",
  tick(dt, d) { wld_tick(dt, d); },
  pane(tab) { if (!S || !S.player) return []; if (tab === "world") return wld_paneWorld(); if (tab === "overview") return wld_paneOverview(); return []; },
  drawWorld(c, ox, oy, cs, view) { wld_draw(c, ox, oy, cs, view); },
  worldClick(lon, lat, px) { if (typeof UI !== "undefined" && UI.view === "sea") return; const id = wld_hit(lon, lat, px, 16); if (id) wld_select(id); },
  worldTip(lon, lat, px) { return wld_tipLines(lon, lat, px); },
  load() { if (S.player.wld) wld(); },
  fuzz(r) {
    const P = S.player; if (!playerRegions().length) return;
    const W = wld(), k = r();
    P.treasury = Math.max(P.treasury, wld_inc0() * 40 + 2000); P.influence = Math.max(P.influence, 40);
    if (k < 0.15 && typeof buildShips === "function" && fleet().n < 12) { buildShips(3); return; }
    if (k < 0.25) { const own = wld_owned(); if (own.length) { const t = own[Math.floor(r() * own.length)]; W.t[t.id].l = Math.max(0, (W.t[t.id].l || 0) - 30); } return; }
    // prefer territories we can reach
    const B = wld_bases(), cand = WLD_T.filter((t) => W.t[t.id].o === "P" || wld_reach(t.id, B).contact);
    const pool = cand.length && r() < 0.85 ? cand : WLD_T;
    const t = pool[Math.floor(r() * pool.length)], acts = wld_actions(t.id).filter((a) => a.ok);
    if (!acts.length) return;
    const pref = acts.filter((a) => /conquer|war|settle|annex|trade|buy|free|auto/.test(a.id)), list = pref.length && r() < 0.7 ? pref : acts;
    wld_act(t.id, list[Math.floor(r() * list.length)].id);
  },
});

/* ---------- manual ---------- */
GUIDE_MOD.push({ id: "wld_overseas", title: "ดินแดนโพ้นทะเลและทวีปอื่น", body: [
  "แผนที่จำลองครอบคลุมเอเชียตะวันออกและอุษาคเนย์ นอกนั้นแบ่งเป็นดินแดนโพ้นทะเลราว 60 แห่ง (เอเชียใต้ เอเชียกลาง ตะวันออกกลาง รัสเซีย-ไซบีเรีย ยุโรป แอฟริกา อเมริกา โอเชียเนีย) แต่ละแห่งมีเจ้าของตามประวัติศาสตร์ในแต่ละยุค ประชากรเติบโตตามเส้นโค้งของทวีปนั้น",
  "ไปถึงทางบก: ต้องมีหัวเมืองชายแดนที่ติดกัน (เช่น เบงกอล มณีปุระ ยะไข่ → อินเดีย · ทิเบต ฮามี อัลไต → เอเชียกลาง · มองโกเลีย แมนจูเรีย ปรีมอรี → ไซบีเรีย) หรือมีดินแดนโพ้นทะเลที่ติดกันอยู่แล้ว (ชูคอตกา → อะแลสกา)",
  "ไปถึงทางทะเล: ต้องมีเมืองท่า สถานีการค้า หรือดินแดนติดทะเลของเรา · ระยะเรือ: เรือขุด 8° มรสุม 35° สำเภา 70° เดินเรือข้ามมหาสมุทร ไม่จำกัด · มหาสมุทรอินเดียต้องรู้มรสุม ทะเลแดง แอฟริกาตะวันออก ออสเตรเลียใต้ ไซบีเรียตะวันออกต้องมีสำเภา ยุโรป เมดิเตอร์เรเนียน แอฟริกาตะวันตก อเมริกา ต้องเดินเรือข้ามมหาสมุทร (ระยะทางคูณเส้นทางอ้อม เรือเหล็กผ่านคลองขุดช่วยลดครึ่งหนึ่ง) · จำนวนเรือรบที่ต้องใช้ = 2 + ระยะ/25",
  "การทูตและการค้า: ส่งทูต ไมตรี +12 (ชาวพื้นเมือง +15) · เปิดการค้าเมื่อไมตรี ≥ 0 (ชาวพื้นเมือง ≥ −20): รายได้ = รายได้รวม × 1.2% × min(3, √(ประชากร/5 ล้าน)) × 1.6 ถ้ามีสถานีการค้า · สถานีการค้าเป็นท่าจอดเรือให้ไปต่อได้ไกลขึ้น",
  "นิคม (ค.ศ. 1400 ขึ้นไป บนดินแดนชาวพื้นเมือง): ผู้อพยพโต 1.2%/ปี × (1 − สัดส่วน) จนถึง 60% · เมื่อถึง 20% ผนวกเป็นดินแดนได้ · ถึง 25% มหาอำนาจอื่นจะเข้ามายึดไม่ได้ · ชาวพื้นเมืองอาจโจมตีนิคมเมื่อไมตรีติดลบ",
] });
GUIDE_MOD.push({ id: "wld_formulas", title: "ดินแดนโพ้นทะเล: สงคราม รายได้ การลุกฮือ", body: [
  "ยึดดินแดนของรัฐต้องประกาศสงครามก่อน (รัฐที่มีเมืองในแผนที่ใช้ระบบสงครามปกติ) ชาวพื้นเมืองยกทัพไปได้เลย · โอกาสชนะ = กำลังส่ง^1.6 ÷ (กำลังส่ง^1.6 + ป้องกัน^1.6) จำกัด 2–92%",
  "กำลังส่งทางบก = กำลังทัพ × 0.6 × (0.85 จากหัวเมืองชายแดน / 0.7 ผ่านดินแดนโพ้นทะเล) · ทางเรือ = min(กำลังทัพ × 0.5, กำลังกองเรือ × 40) × (0.35 + 0.08 × รุ่นเรือ) × การคุ้มกัน × max(0.5, 1 − ระยะ/300)",
  "ป้องกัน = (ประชากร/1000 × 0.012 × ยุคทหาร × [พื้นเมือง 0.35 · ใต้อาณานิคม 0.4 · รัฐของตน 1] + กำลังเจ้าของ × [แผ่นดินแม่ 3 + ฐาน/15 · อาณานิคม 0.3]) × ภูมิประเทศ · กำลังเจ้าของโตตามยุคแบบมหาอำนาจยุโรป ถ้าเสียแผ่นดินแม่เหลือ 30% · แผ่นดินแม่ของรัฐที่มีอาวุธนิวเคลียร์ ×4 (×8 ถ้าเรายังไม่มี)",
  "รายได้ดินแดน = รายได้รวม × 0.22 × √(ประชากรดินแดน ÷ ประชากรเรา) × (1 + ทรัพยากร) × (0.3 + 0.7 × ภักดี) × ภาษี × (1 + 0.2 × ระดับพัฒนา) · ปกครองตนเอง × 0.45 · รวมทุกดินแดนลดหลั่นไม่เกิน 1.5 เท่าของรายได้ในประเทศ",
  "ภักดีเป้าหมาย = 50 + กองทหาร 12 + พัฒนา × 5 + ปกครองตนเอง 15 + ภาษี (ต่ำ +8 สูง −14) − ชาตินิยม (0 ก่อน 1750 → 24+ หลัง 1945) − ส่วนเกินภาระ × 4 + (ชอบธรรม − 50)/6 · ภักดีต่ำกว่า 28 เสี่ยงลุกฮือ · หลัง 1945 มีกระแสเรียกร้องเอกราช · เจ้าของเดิมหรือข้าศึกที่ติดกันอาจยกทัพมายึดคืน ทุกครั้งเราเลือกได้ว่าจะสู้ จ่าย หรือยอม",
  "ภาระปกครองโพ้นทะเล = ดินแดนละ 1 (+สูงสุด 2 ตามประชากร) ปกครองตนเอง 0.4 · กำลังปกครอง = 2 + รุ่นเรือ + ศูนย์กลางอำนาจ/25 + รถไฟ + เครื่องบิน + เครื่องบินไอพ่น · เกินแล้วเสถียรภาพลด",
] });

/* ---------- English ---------- */
Object.assign(I18N_MOD, {
  "แตะดินแดนในรายชื่อด้านล่าง หรือบนแผนที่ 🌍 โลก": "Tap a land in the list below or on the 🌍 world map", "ทวีป": "Continent", "ทุกทวีป": "All continents",
  "เอเชียใต้": "South Asia", "เอเชียกลาง": "Central Asia", "ตะวันออกกลาง": "Middle East", "รัสเซียและไซบีเรีย": "Russia and Siberia", "ยุโรป": "Europe",
  "แอฟริกา": "Africa", "อเมริกาเหนือ": "North America", "อเมริกากลางและใต้": "Central and South America", "ออสเตรเลียและโอเชียเนีย": "Australia and Oceania",
  "ที่ราบ": "plains", "ที่ราบสูง": "plateau", "เทือกเขา": "mountains", "ป่าดิบชื้น": "rainforest", "ทะเลทราย": "desert", "ทุ่งหญ้า": "steppe", "ป่าสน": "taiga",
  "ทุนดรา": "tundra", "หมู่เกาะ": "islands", "ที่สูง": "highlands", "เอธิโอเปีย": "Ethiopia",
  "ทองคำ": "gold", "แร่เงิน": "silver", "เครื่องเทศ": "spices", "ฝ้าย": "cotton", "ไหม": "silk", "ชา": "tea", "น้ำตาล": "sugar", "กาแฟ": "coffee", "ยางพารา": "rubber",
  "น้ำมัน": "oil", "ขนสัตว์": "furs", "ไม้ซุง": "timber", "ธัญพืช": "grain", "ม้า": "horses", "เหล็ก": "iron", "ถ่านหิน": "coal", "ขนแกะ": "wool", "งาช้าง": "ivory",
  "เหมืองเพชร": "diamonds", "ทองแดง": "copper", "ปราชญ์และตำรา": "scholars and books", "ชุมทางการค้า": "trade hub", "ประมง": "fisheries", "ข้าว": "rice", "ไวน์": "wine",
  "ปศุสัตว์": "livestock", "ไข่มุก": "pearls",
  // owners
  "ชนพื้นเมืองอเมริกา": "Native American peoples", "ชาวอะบอริจิน": "Aboriginal peoples", "ชาวเกาะแปซิฟิก": "Pacific Islanders", "ชนเผ่าไซบีเรีย": "Siberian peoples",
  "ชนเผ่าแอฟริกา": "African peoples", "ชนเผ่าเร่ร่อนทุ่งหญ้า": "steppe nomads", "ชนเผ่ายุโรป": "European tribes", "ชนเผ่าอาหรับ": "Arab tribes",
  "ชนเผ่าเบอร์เบอร์": "Berber tribes", "ชนเผ่าคอเคซัส": "Caucasian peoples",
  "อาณาจักรอินเดีย": "Indian kingdoms", "จักรวรรดิโมริยะ-คุปตะ": "Maurya–Gupta Empire", "รัฐสุลต่านเดลี": "Delhi Sultanate", "จักรวรรดิโมกุล": "Mughal Empire",
  "จักรวรรดิโจฬะ": "Chola Empire", "จักรวรรดิวิชัยนคร": "Vijayanagara Empire", "สมาพันธ์มราฐา": "Maratha Confederacy", "จักรวรรดิซิกข์": "Sikh Empire",
  "อาณาจักรลังกา": "Kingdom of Lanka", "จักรวรรดิเปอร์เซีย": "Persian Empire", "อาณาจักรเฮลเลนิสติก": "Hellenistic kingdoms", "จักรวรรดิกุษาณะ": "Kushan Empire",
  "รัฐเคาะลีฟะฮ์": "the Caliphate", "จักรวรรดิกาซนาวิด": "Ghaznavid Empire", "จักรวรรดิเซลจุค": "Seljuk Empire", "จักรวรรดิมองโกล": "Mongol Empire",
  "จักรวรรดิติมูริด": "Timurid Empire", "ข่านาเตะเอเชียกลาง": "Central Asian khanates", "ข่านาเตะคาซัค": "Kazakh Khanate", "จักรวรรดิซาฟาวิด": "Safavid Empire",
  "อิหร่าน (เปอร์เซีย)": "Iran (Persia)", "อัฟกานิสถาน": "Afghanistan", "เอลาม": "Elam", "นครรัฐเมโสโปเตเมีย": "Mesopotamian kingdoms", "อียิปต์โบราณ": "Ancient Egypt",
  "นครรัฐเลแวนต์": "Levantine city-states", "จักรวรรดิฮิตไทต์": "Hittite Empire", "จักรวรรดิโรมัน": "Roman Empire", "จักรวรรดิไบแซนไทน์": "Byzantine Empire",
  "จักรวรรดิออตโตมัน": "Ottoman Empire", "ตุรกี": "Turkey", "รัฐสุลต่านมัมลูก": "Mamluk Sultanate", "อาร์มีเนีย-จอร์เจีย": "Armenia–Georgia", "ซยงหนู": "Xiongnu",
  "เกิกเติร์ก": "Göktürks", "อุยกูร์": "Uyghur Khaganate", "จักรวรรดิทิเบต": "Tibetan Empire", "เคียฟรุส": "Kievan Rus'", "ราชรัฐมอสโก": "Grand Duchy of Moscow",
  "บัลแกเรียวอลกา": "Volga Bulgaria", "ข่านาเตะคาซาน": "Khanate of Kazan", "ข่านาเตะซีบีร์": "Khanate of Sibir", "ชาวนอร์ส (ไวกิ้ง)": "the Norse (Vikings)",
  "อาณาจักรนอร์ดิก (สวีเดน-เดนมาร์ก)": "Nordic kingdoms (Sweden–Denmark)", "โปแลนด์-ลิทัวเนีย": "Poland–Lithuania", "จักรวรรดิแฟรงก์": "Frankish Empire",
  "จักรวรรดิโรมันอันศักดิ์สิทธิ์": "Holy Roman Empire", "ปรัสเซีย": "Prussia", "ออสเตรีย (ฮับส์บูร์ก)": "Austria (Habsburg)", "ราชอาณาจักรฮังการี": "Kingdom of Hungary",
  "นครรัฐอิตาลี": "Italian city-states", "อิตาลี": "Italy", "อาณาจักรแองโกล-แซกซัน": "Anglo-Saxon kingdoms", "อาณาจักรวิซิกอท": "Visigothic Kingdom",
  "อัล-อันดาลุส": "al-Andalus", "คาร์เธจ": "Carthage", "รัฐสุลต่านมาเกร็บ": "Maghreb sultanates", "จักรวรรดิกานา": "Ghana Empire", "จักรวรรดิมาลี": "Mali Empire",
  "จักรวรรดิซงไห่": "Songhai Empire", "นครรัฐเฮาซา-โยรูบา": "Hausa–Yoruba states", "รัฐเคาะลีฟะฮ์โซโกโต": "Sokoto Caliphate", "อาณาจักรคูช (นูเบีย)": "Kingdom of Kush (Nubia)",
  "รัฐสุลต่านเซนนาร์": "Sultanate of Sennar", "รัฐมะห์ดี": "Mahdist State", "อาณาจักรอักซุม": "Kingdom of Aksum", "จักรวรรดิเอธิโอเปีย": "Ethiopian Empire",
  "นครรัฐสวาฮีลี": "Swahili city-states", "รัฐสุลต่านโอมาน-แซนซิบาร์": "Oman–Zanzibar", "อาณาจักรคองโก": "Kingdom of Kongo", "อาณาจักรซิมบับเว-มูตาปา": "Zimbabwe–Mutapa",
  "เบลเยียม": "Belgium", "อารยธรรมมายา-โอลเมก": "Maya–Olmec civilisation", "จักรวรรดิแอซเท็ก": "Aztec Empire", "จักรวรรดิอินคา": "Inca Empire", "ราชอาณาจักรฮาวาย": "Kingdom of Hawaii",
  "อังกฤษ": "Britain", "ฝรั่งเศส": "France", "สเปน": "Spain", "โปรตุเกส": "Portugal", "เนเธอร์แลนด์": "the Netherlands", "เยอรมนี": "Germany", "รัสเซีย": "Russia",
  "สหภาพโซเวียต": "the Soviet Union", "สหรัฐอเมริกา": "the United States", "ญี่ปุ่น": "Japan", "จีน": "China", "รัฐท้องถิ่น": "a local state",
  "อินเดีย": "India", "ปากีสถาน": "Pakistan", "ศรีลังกา": "Sri Lanka", "อุซเบกิสถาน": "Uzbekistan", "คาซัคสถาน": "Kazakhstan", "มองโกเลีย": "Mongolia",
  "เตอร์กิสถานตะวันออก": "East Turkestan", "อิรัก": "Iraq", "ซาอุดีอาระเบีย": "Saudi Arabia", "ซีเรีย-เลบานอน": "Syria–Lebanon", "รัฐคอเคซัส": "Caucasus republics",
  "ยูเครน": "Ukraine", "โปแลนด์": "Poland", "รัฐนอร์ดิก": "Nordic states", "รัฐลุ่มน้ำดานูบ": "Danubian states", "รัฐบอลข่าน": "Balkan states", "อียิปต์": "Egypt",
  "รัฐมาเกร็บ": "Maghreb states", "รัฐแอฟริกาตะวันตก": "West African states", "ไนจีเรีย": "Nigeria", "ซูดาน": "Sudan", "เคนยา-แทนซาเนีย": "Kenya–Tanzania", "คองโก": "Congo",
  "รัฐแอฟริกากลางตอนใต้": "south-central African states", "แอฟริกาใต้": "South Africa", "แคนาดา": "Canada", "เม็กซิโก": "Mexico", "รัฐแคริบเบียน": "Caribbean states",
  "รัฐแอนดีส (เปรู-โคลอมเบีย)": "Andean states (Peru–Colombia)", "บราซิล": "Brazil", "อาร์เจนตินา-ชิลี": "Argentina–Chile", "ออสเตรเลีย": "Australia", "นิวซีแลนด์": "New Zealand",
  "รัฐหมู่เกาะแปซิฟิก": "Pacific island states",
  // territories
  "เบงกอลตะวันตก-พิหาร": "West Bengal–Bihar", "ที่ราบคงคา (หินดูสถาน)": "Ganges Plain (Hindustan)", "ปัญจาบ-สินธุ": "Punjab–Sindh", "ที่ราบสูงเดคคาน": "Deccan Plateau",
  "อินเดียใต้ (ทมิฬ-มลาบาร์)": "South India (Tamil–Malabar)", "ลังกา": "Lanka", "แอ่งทาริม (คาชการ์)": "Tarim Basin (Kashgar)",
  "ทรานซอกเซียนา (ซามาร์คันด์-บูคารา)": "Transoxiana (Samarkand–Bukhara)", "ทุ่งหญ้าคาซัค": "Kazakh Steppe",
  "ที่ราบสูงอิหร่าน (เปอร์เซีย)": "Iranian Plateau (Persia)", "เมโสโปเตเมีย (แบกแดด)": "Mesopotamia (Baghdad)", "คาบสมุทรอาหรับ": "Arabian Peninsula",
  "เลแวนต์ (ซีเรีย-ปาเลสไตน์)": "Levant (Syria–Palestine)", "อานาโตเลีย": "Anatolia", "คอเคซัส": "Caucasus", "รัสเซียยุโรป (มอสโก)": "European Russia (Moscow)",
  "ยูเครน (ทุ่งหญ้าทะเลดำ)": "Ukraine (Black Sea steppe)", "อูราล-วอลกา (คาซาน)": "Urals–Volga (Kazan)", "ไซบีเรียตะวันตก (ออมสค์-โตโบลสค์)": "Western Siberia (Omsk–Tobolsk)",
  "ไซบีเรียกลาง (เยนิเซย์)": "Central Siberia (Yenisei)", "ไบคาล-ทรานส์ไบคาล (อีร์คุตสค์)": "Baikal–Transbaikalia (Irkutsk)", "มองโกเลียนอก (คาลคา)": "Outer Mongolia (Khalkha)",
  "ตะวันออกไกล (อามูร์-โอค็อตสค์)": "Far East (Amur–Okhotsk)", "ชูคอตกา-คัมชัตกา": "Chukotka–Kamchatka", "สแกนดิเนเวีย": "Scandinavia", "โปแลนด์-บอลติก": "Poland–Baltic",
  "เนเธอร์แลนด์-เบลเยียม": "the Low Countries", "เกาะบริเตนและไอร์แลนด์": "Britain and Ireland", "คาบสมุทรไอบีเรีย": "Iberian Peninsula",
  "ลุ่มน้ำดานูบ (ออสเตรีย-ฮังการี)": "Danube basin (Austria–Hungary)", "บอลข่าน-กรีก": "Balkans–Greece", "อียิปต์-ลุ่มน้ำไนล์": "Egypt–Nile valley",
  "มาเกร็บ (แอฟริกาเหนือ)": "Maghreb (North Africa)", "แอฟริกาตะวันตก (มาลี-กินี)": "West Africa (Mali–Guinea)", "ลุ่มน้ำไนเจอร์ (ไนจีเรีย)": "Niger basin (Nigeria)",
  "ซูดาน-ลุ่มน้ำไนล์ตอนบน": "Sudan–Upper Nile", "เอธิโอเปีย (อบิสซิเนีย)": "Ethiopia (Abyssinia)", "ชายฝั่งสวาฮีลี (แอฟริกาตะวันออก)": "Swahili Coast (East Africa)",
  "ลุ่มน้ำคองโก": "Congo basin", "ลุ่มน้ำแซมเบซี-โมซัมบิก": "Zambezi–Mozambique", "แอฟริกาใต้ (แหลมกู๊ดโฮป)": "South Africa (Cape of Good Hope)", "อะแลสกา": "Alaska",
  "แคนาดาตะวันตก (บริติชโคลัมเบีย)": "Western Canada (British Columbia)", "แคนาดาตะวันออก (ควิเบก-ออนแทรีโอ)": "Eastern Canada (Quebec–Ontario)",
  "ชายฝั่งตะวันออก (สิบสามอาณานิคม)": "East Coast (Thirteen Colonies)", "ที่ราบใหญ่-ลุ่มน้ำมิสซิสซิปปี": "Great Plains–Mississippi", "อเมริกาตะวันตก (แคลิฟอร์เนีย)": "American West (California)",
  "เม็กซิโก-เมโสอเมริกา": "Mexico–Mesoamerica", "หมู่เกาะแคริบเบียน": "Caribbean islands", "แอนดีส (เปรู-โคลอมเบีย)": "Andes (Peru–Colombia)",
  "ลาพลาตา (อาร์เจนตินา-ชิลี)": "La Plata (Argentina–Chile)", "ออสเตรเลียเหนือ (อาร์เนมแลนด์-ควีนส์แลนด์)": "Northern Australia (Arnhem Land–Queensland)",
  "ออสเตรเลียตะวันออกเฉียงใต้ (นิวเซาท์เวลส์-วิกตอเรีย)": "South-eastern Australia (New South Wales–Victoria)", "ออสเตรเลียตะวันตก": "Western Australia",
  "นิวซีแลนด์ (อาโอเตอาโรอา)": "New Zealand (Aotearoa)", "หมู่เกาะเมลานีเซีย (โซโลมอน-ฟิจิ)": "Melanesia (Solomons–Fiji)", "ฮาวายและโพลินีเซีย": "Hawaii and Polynesia",
  // short names on the map
  "ที่ราบคงคา": "Ganges Plain", "อินเดียใต้": "South India", "แอ่งทาริม": "Tarim Basin", "ทรานซอกเซียนา": "Transoxiana", "ที่ราบสูงอิหร่าน": "Iranian Plateau",
  "เมโสโปเตเมีย": "Mesopotamia", "เลแวนต์": "Levant", "รัสเซียยุโรป": "European Russia", "อูราล-วอลกา": "Urals–Volga", "ไซบีเรียตะวันตก": "Western Siberia",
  "ไซบีเรียกลาง": "Central Siberia", "ไบคาล-ทรานส์ไบคาล": "Baikal–Transbaikalia", "มองโกเลียนอก": "Outer Mongolia", "ตะวันออกไกล": "Far East", "ลุ่มน้ำดานูบ": "Danube basin",
  "มาเกร็บ": "Maghreb", "แอฟริกาตะวันตก": "West Africa", "ลุ่มน้ำไนเจอร์": "Niger basin", "ชายฝั่งสวาฮีลี": "Swahili Coast", "แคนาดาตะวันตก": "Western Canada",
  "แคนาดาตะวันออก": "Eastern Canada", "ชายฝั่งตะวันออก": "East Coast", "อเมริกาตะวันตก": "American West", "แอนดีส": "Andes", "ลาพลาตา": "La Plata",
  "ออสเตรเลียเหนือ": "Northern Australia", "ออสเตรเลียตะวันออกเฉียงใต้": "South-eastern Australia", "หมู่เกาะเมลานีเซีย": "Melanesia",
  // tax
  "ต่ำ": "low", "ปกติ": "normal", "สูง": "high", "ปกครองตนเอง": "Self-ruled",
  // reach / actions
  "ต้องมีเมืองท่าก่อน": "Needs a port first", "ทางทะเลต้องมี${…}": "By sea it needs {1}", "ไกลเกินระยะเรือ (${…}°/${…}°)": "Beyond our ships' range ({1}°/{2}°)",
  "ไม่ติดทะเล ต้องเข้าทางบกจากดินแดนที่ติดกัน": "Landlocked: must be entered over land from a neighbouring land", "ยังไปไม่ถึง": "Out of reach",
  "ภาษี${…}": "{1} taxes", "รายได้ ×${…} · ภักดี ${…}${…}": "Income ×{1} · loyalty {2}{3}", "ลงทุนพัฒนา (ท่าเรือ ถนน โรงเรียน)": "Invest (ports, roads, schools)",
  "ทรัพย์ ${…}": "Treasury {1}", "ทรัพย์ไม่พอ": "Not enough treasury", "ระดับ ${…}/3 · รายได้ +20% ภักดี +5": "Level {1}/3 · income +20%, loyalty +5",
  "ถอนกองทหารรักษาการณ์": "Withdraw the garrison", "ตั้งกองทหารรักษาการณ์": "Station a garrison", "ทรัพย์ ${…}/ปี": "Treasury {1}/yr",
  "ประหยัดเงิน แต่ภักดีลดลง": "Saves money, but loyalty falls", "ภักดี +12 ป้องกันการลุกฮือและการยึดคืน": "Loyalty +12; guards against revolts and reconquest",
  "ให้ปกครองตนเอง": "Grant self-rule", "อิทธิพล 6": "Influence 6", "อิทธิพลไม่พอ": "Not enough influence",
  "ภักดี +20 รายได้เหลือ 45% ภาระปกครองเบาลง": "Loyalty +20, income down to 45%, lighter burden", "มอบเอกราช": "Grant independence",
  "เป็นรัฐ${…} ไมตรี +40 ชอบธรรม +${…}": "Becomes {1}; relations +40, legitimacy +{2}", "ไม่มีแผ่นดินเหลือ": "No land left",
  "กำลังรบกันอยู่": "At war", "ไมตรีสูงสุดแล้ว": "Relations already at their peak", "เพิ่งส่งทูตไป (อีก ${…} ปี)": "An envoy just went ({1} more years)",
  "ส่งทูตเจริญไมตรี": "Send a goodwill envoy", "อิทธิพล 4 ทรัพย์ ${…}": "Influence 4, treasury {1}", "ไมตรี ${…} → ${…}": "Relations {1} → {2}",
  "ไมตรีต้องถึง ${…}": "Relations must reach {1}", "เปิดการค้า": "Open trade", "อิทธิพล 3 ทรัพย์ ${…}": "Influence 3, treasury {1}",
  "รายได้การค้าราว ${…}/ปี": "Trade income about {1}/yr", "ต้องมีเรือรบอย่างน้อย 2 ลำ": "Needs at least 2 warships", "ตั้งสถานีการค้า": "Found a trading post",
  "การค้า ×1.6 · เป็นท่าจอดเรือให้ไปต่อได้ไกลขึ้น": "Trade ×1.6 · a harbour for our ships to sail further",
  "ยังไม่ถึงยุคตั้งนิคมโพ้นทะเล (ค.ศ. 1400)": "Too early for overseas settlements (1400 CE)", "ต้องไปถึงทางบกหรือทางเรือ": "Must be reachable by land or sea",
  "ต้องมีเรือรบ ${…} ลำ": "Needs {1} warships", "ตั้งนิคม": "Found a settlement", "อิทธิพล 5 ทรัพย์ ${…}": "Influence 5, treasury {1}",
  "ผู้อพยพของเราค่อย ๆ เพิ่มขึ้น ได้รายได้ตามสัดส่วน ชาวพื้นเมืองไม่พอใจ": "Our settlers slowly grow and pay in proportion; the natives resent it",
  "ผนวกนิคมเป็นดินแดน": "Annex the settlement as our land", "ผู้อพยพ ${…}% · แพ้: นิคมหดลง ไมตรีพื้นเมือง −20": "Settlers {1}% · failure: the settlement shrinks, native relations −20",
  "เราเป็นเมืองขึ้นของเขา": "We are their tributary", "เขาเป็นเมืองขึ้นของเรา": "They are our tributary", "ยังอยู่ในสัญญาสงบศึก (ถึง ค.ศ. ${…})": "Still under truce (until {1} CE)",
  "รบอยู่หลายศึกแล้ว": "Already fighting several wars", "ประกาศสงครามกับ${…}": "Declare war on {1}", "อิทธิพล 5": "Influence 5",
  "เป็นสงครามเต็มรูปแบบ รวมเมืองของเขาในเอเชียด้วย": "A full war, including their towns in Asia", "สงครามชิงดินแดนโพ้นทะเล": "A war for overseas lands",
  "ต้องมีเรือรบ ${…} ลำ (มี ${…})": "Needs {1} warships (have {2})", "ทัพไปไม่ถึง": "Our army cannot reach it",
  "ส่งกองเรือยกพลขึ้นบก": "Send a fleet to land troops", "ส่งทัพยึดครอง": "Send an army to occupy", "ทรัพย์ ${…} อิทธิพล 6": "Treasury {1}, influence 6",
  "ทัพที่ส่งได้ ${…} · ป้องกัน ${…}${…}": "Force we can send {1} · defence {2}{3}", " · แพ้: เสียเรือ": " · failure: ships lost",
  "เพิ่งเจรจาไป (อีก ${…} ปี)": "Talks just failed ({1} more years)", "ไมตรีต้องถึง 10": "Relations must reach 10", "เสนอซื้อดินแดน": "Offer to buy the land",
  "ทรัพย์ ${…} อิทธิพล 8": "Treasury {1}, influence 8", "จ่ายเมื่อเขาตกลงเท่านั้น": "Paid only if they agree", "ขอสงบศึกกับ${…}": "Ask {1} for a truce",
  "ต่างฝ่ายถือครองที่ยึดได้ สงบศึก 10 ปี": "Each side keeps what it holds; 10-year truce", "ไม่มีดินแดนนี้": "No such land", "ทำไม่ได้แล้ว": "No longer possible", "ทำไม่ได้": "Not possible",
  "${…}: ภาษี${…}": "{1}: {2} taxes", "พัฒนา${…} ระดับ ${…}": "Developed {1} to level {2}", "ตั้งกองทหารรักษาการณ์ที่${…}": "Garrison stationed in {1}", "ถอนทหารจาก${…}": "Troops withdrawn from {1}",
  "${…} ให้${…}ปกครองตนเอง": "{1} grants self-rule to {2}", "${…} ปกครองตนเองแล้ว": "{1} now rules itself", "${…} เป็นเอกราชแล้ว": "{1} is now independent",
  "ทูตถึง${…} ที่${…} ไมตรีเพิ่มขึ้น": "Our envoy reached {1} in {2}; relations improve", "${…} เปิดการค้ากับ${…}ที่${…}": "{1} opens trade with {2} in {3}",
  "${…} ค้าขายถึง${…}": "{1} trades as far as {2}", "เปิดการค้ากับ${…}แล้ว": "Trade opened with {1}", "${…} ตั้งสถานีการค้าที่${…}": "{1} founds a trading post in {2}",
  "ตั้งสถานีการค้าที่${…}แล้ว": "Trading post founded in {1}", "ผู้อพยพจาก${…}ตั้งนิคมที่${…}": "Settlers from {1} found a settlement in {2}",
  "${…} ตั้งนิคมโพ้นทะเลแห่งแรกที่${…}": "{1} founds its first overseas settlement in {2}", "ตั้งนิคมที่${…}แล้ว": "Settlement founded in {1}",
  "${…} ผนวก${…} นิคมกลายเป็นดินแดนของเรา (โอกาส ${…}%)": "{1} annexes {2}; the settlement becomes our land ({3}% chance)",
  "ชาวพื้นเมืองที่${…}ต่อต้าน การผนวกล้มเหลว (โอกาส ${…}%)": "The natives of {1} resist; annexation fails ({2}% chance)",
  "ทัพ${…}ยึด${…}จาก${…}ได้ (โอกาส ${…}%)": "{1}'s army takes {2} from {3} ({4}% chance)", " เสียเรือ ${…} ลำ": ", losing {1} ships",
  "ทัพ${…}แพ้ที่${…}${…} (โอกาส ${…}%)": "{1}'s army is beaten in {2}{3} ({4}% chance)", "${…} ซื้อ${…}จาก${…} ราคา ${…}": "{1} buys {2} from {3} for {4}",
  "${…} ไม่ยอมขาย${…}": "{1} will not sell {2}", "${…} สงบศึกกับ${…}": "{1} makes a truce with {2}", "สงบศึกกับ${…}แล้ว": "Truce made with {1}", "${…} ไม่ยอมสงบศึก": "{1} refuses a truce",
  "ประกาศสงครามไม่ได้": "Cannot declare war", "${…} ประกาศสงครามกับ${…} เพื่อชิงดินแดนโพ้นทะเล": "{1} declares war on {2} over overseas lands", "ประกาศสงครามกับ${…}แล้ว": "War declared on {1}",
  "${…} ได้ดินแดนโพ้นทะเลแห่งแรก: ${…}": "{1} gains its first overseas land: {2}", "${…} ขยายอำนาจถึง${…} (${…})": "{1} extends its power to {2} ({3})",
  "${…} ยึด${…} แผ่นดินแม่ของ${…}": "{1} takes {2}, the homeland of {3}", "${…} มอบเอกราชแก่${…} ตั้งเป็นรัฐ${…}": "{1} grants independence to {2}, which becomes {3}",
  "${…} มอบเอกราชแก่ดินแดนโพ้นทะเลอย่างสันติ": "{1} peacefully frees its overseas lands",
  "${…}: ${…} เข้าปกครองแทน${…}": "{1}: {2} takes over from {3}",
  "สงครามกับ${…}จบลง เพราะเขาไม่เหลือดินแดนโพ้นทะเล": "The war with {1} ends: they hold no overseas land any more",
  "สงครามโพ้นทะเลกับ${…}ยืดเยื้อ 30 ปี ทั้งสองฝ่ายหมดแรงจึงสงบศึก": "The overseas war with {1} drags on for 30 years; both sides are exhausted and make a truce",
  "การค้ากับ${…}หยุดชะงัก (ไมตรีเสื่อมหรือเกิดสงคราม)": "Trade with {1} breaks off (relations soured or war)",
  // events
  "ดินแดนโพ้นทะเล": "an overseas land", "${…} ลุกฮือ": "{1} rises in revolt", "ความไม่สงบคลี่คลายไปก่อนที่ข่าวจะมาถึง": "The unrest died down before the news arrived",
  "ชาว${…}ไม่พอใจการปกครองของ${…} (ภักดี ${…}) กองกำลังท้องถิ่นยึดเมืองท่าและประกาศตั้งรัฐ${…}${…}": "The people of {1} resent {2}'s rule (loyalty {3}); local forces seize the ports and proclaim {4}{5}",
  " ยุคนี้โลกเห็นใจฝ่ายเรียกร้องเอกราช": " — in this age the world sympathises with independence movements", "รับทราบ": "Noted",
  "ส่งทัพปราบ": "Send troops to crush it", "ทรัพย์ ${…} · โอกาส ${…}% · แพ้: เสียดินแดน": "Treasury {1} · {2}% chance · failure: the land is lost", "เหตุการณ์จบไปแล้ว": "That is over now",
  "ทัพ${…}ปราบกบฏที่${…}ได้": "{1}'s army crushes the revolt in {2}", "ปราบกบฏได้ ภักดีกลับมาที่ 45": "Revolt crushed; loyalty back to 45",
  "${…} ประกาศเอกราชจาก${…} เป็นรัฐ${…}": "{1} declares independence from {2} as {3}", "ปราบไม่สำเร็จ ${…} เป็นเอกราช": "The revolt wins; {1} is independent",
  "ภักดีเป็น 55 รายได้เหลือ 45%": "Loyalty to 55, income down to 45%", "${…} ปกครองตนเอง": "{1} rules itself", "ปล่อยให้เป็นเอกราช": "Let it go free", "ไมตรีกับรัฐใหม่ +40": "Relations with the new state +40",
  "${…} เป็นเอกราช": "{1} is independent", "${…} บุก${…}": "{1} invades {2}", "ดินแดนนี้ไม่ได้อยู่ในมือเราแล้ว": "This land is no longer ours",
  "ทัพของ${…}ข้ามแดนเข้ามาใน${…} ระหว่างสงคราม หมายจะยึดคืน": "{1}'s army crosses into {2} during the war, meaning to take it",
  "ชาวพื้นเมืองที่${…}รวมตัวกันจับอาวุธ หมายขับไล่${…}ออกจากแผ่นดินของพวกเขา": "The natives of {1} take up arms to drive {2} from their land",
  "${…} ไม่เคยยอมรับการเสีย${…} บัดนี้ส่งทัพมาทวงคืน": "{1} never accepted the loss of {2} and now sends an army to reclaim it",
  "ต้านทัพ": "Hold the line", "โอกาส ${…}% · แพ้: เสีย${…}": "{1}% chance · failure: {2} is lost", "ทัพ${…}ต้าน${…}ที่${…}ไว้ได้": "{1}'s army holds off {2} in {3}",
  "รักษาดินแดนไว้ได้": "The land is held", "${…} ตกเป็นของ${…}": "{1} falls to {2}", "เสีย${…}": "{1} lost", "จ่ายค่าไถ่ให้ถอยทัพ": "Pay them to withdraw",
  "ข้าศึกรับเงินแล้วถอยทัพ": "The enemy takes the money and withdraws", "ยก${…}ให้": "Cede {1}", "เลี่ยงการนองเลือด": "Avoid bloodshed",
  "${…} ยก${…}ให้${…}": "{1} cedes {2} to {3}", "ยก${…}ให้แล้ว": "{1} ceded", "กระแสเอกราชที่${…}": "Independence movement in {1}",
  "ผู้นำท้องถิ่นที่${…}เรียกร้องเอกราช สหประชาชาติและมหาอำนาจกดดันให้${…}ถอนตัว (ในประวัติศาสตร์จริง อาณานิคมทั่วโลกได้เอกราชระหว่าง ค.ศ. 1945–1975)": "Local leaders in {1} demand independence; the United Nations and the great powers press {2} to withdraw (in real history, colonies worldwide won independence between 1945 and 1975)",
  "ชอบธรรม +4 ไมตรีกับรัฐใหม่ +40": "Legitimacy +4, relations with the new state +40", "ภักดี +20 รายได้เหลือ 45%": "Loyalty +20, income down to 45%",
  "ยืนยันปกครองต่อ": "Keep ruling it", "ภักดี −15 เสถียรภาพ −3": "Loyalty −15, stability −3", "ยังปกครองต่อ": "We keep ruling it",
  "${…} ขอสงบศึก": "{1} asks for a truce", "สงครามโพ้นทะเลกับ${…}ดำเนินมา ${…} ปี ทูตของเขามาเสนอสงบศึก ต่างฝ่ายถือครองดินแดนที่ยึดได้": "The overseas war with {1} has lasted {2} years; their envoys propose a truce, each side keeping what it holds",
  "สงครามจบไปแล้ว": "The war is already over", "รับสงบศึก": "Accept the truce", "สงบศึก 10 ปี": "10-year truce", "สงบศึกแล้ว": "Truce made", "รบต่อ": "Fight on",
  "ยังยกทัพไปยึดดินแดนของเขาได้": "We can still send armies against their lands", "ชาวพื้นเมืองโจมตีนิคมที่${…}": "Natives attack the settlement in {1}", "โพ้นทะเล": "overseas",
  "นิคมนี้ไม่มีแล้ว": "This settlement no longer exists",
  "ชาวพื้นเมืองไม่พอใจที่ผู้อพยพจาก${…}รุกที่ดินทำกิน (ผู้อพยพ ${…}% ของประชากร) จึงบุกเผาหมู่บ้านชายแดน": "The natives, angry that settlers from {1} take their land (settlers {2}% of the people), burn the frontier villages",
  "ป้องกันนิคม": "Defend the settlement", "โอกาส ${…}% · แพ้: ผู้อพยพหนีกลับ": "{1}% chance · failure: settlers flee home", "นิคมไม่มีแล้ว": "The settlement is gone",
  "ขับไล่ผู้บุกรุกได้": "The raiders are driven off", "นิคมของ${…}ที่${…}ถูกเผา ผู้อพยพหนีกลับ": "{1}'s settlement in {2} is burnt; settlers flee home", "นิคมเสียหายหนัก": "The settlement is badly hit",
  "มอบของกำนัลขอสงบ": "Send gifts for peace", "ทรัพย์ ${…} · ไมตรี +20": "Treasury {1} · relations +20", "ชาวพื้นเมืองยอมสงบ": "The natives make peace",
  "ถอนนิคม": "Withdraw the settlement", "ผู้อพยพกลับบ้าน": "The settlers go home", "ถอนนิคมแล้ว": "Settlement withdrawn",
  // map / UI
  "${…} · ภักดี ${…}": "{1} · loyalty {2}", "${…} · ไมตรี ${…}": "{1} · relations {2}", "ประชากร ${…}": "Population {1}", "ของเรา": "Ours", "ทำศึกกับเรา": "At war with us",
  "นิคม ${…}%": "Settlement {1}%", "สถานีการค้า": "Trading post", "ค้าขาย": "Trading",
  "ยังไม่มีเมืองท่า ต้องออกสู่โลกทางบกจากหัวเมืองชายแดน (ทิเบต ฮามี อัลไต มองโกเลีย แมนจูเรีย เบงกอล มณีปุระ ยะไข่)": "No port yet: reach the world over land from frontier provinces (Tibet, Hami, Altai, Mongolia, Manchuria, Bengal, Manipur, Arakan)",
  "ทางทะเล: ต้องรู้จักการเดินเรือตามลมมรสุมก่อน จึงข้ามมหาสมุทรอินเดียได้": "By sea: monsoon sailing is needed to cross the Indian Ocean",
  "เรือสำเภาและเข็มทิศจะพาไปถึงทะเลแดง แอฟริกาตะวันออก ออสเตรเลีย และไซบีเรียตะวันออก": "Junks and the compass will reach the Red Sea, East Africa, Australia and eastern Siberia",
  "การเดินเรือข้ามมหาสมุทรจะเปิดทางสู่ยุโรป แอฟริกาตะวันตก และทวีปอเมริกา": "Ocean navigation opens the way to Europe, West Africa and the Americas",
  "จักรวรรดิโพ้นทะเล": "Overseas empire", "${…} ดินแดน": "{1} lands",
  "ประชากรโพ้นทะเล ${…} · รายได้ดินแดน ${…}/ปี · การค้า ${…}/ปี · นิคม ${…}/ปี": "Overseas population {1} · land income {2}/yr · trade {3}/yr · settlements {4}/yr",
  "ภาระปกครอง ${…}/${…} · สถานีการค้า ${…} · คู่ค้า ${…} · นิคม ${…}${…}": "Governing burden {1}/{2} · trading posts {3} · partners {4} · settlements {5}{6}",
  " · ค่ากองทหาร ${…}/ปี": " · garrisons {1}/yr",
  "ดินแดนเกินกำลังปกครอง: เสถียรภาพลดลงและภักดีในดินแดนโพ้นทะเลตกลงทุกปี": "More land than we can govern: stability and overseas loyalty fall every year",
  "ศึกโพ้นทะเล: ${…}": "Overseas wars: {1}", "คลิกดินแดนบนแผนที่โลก (มุมมอง 🌍 โลก) หรือเลือกจากรายชื่อด้านล่าง": "Click a land on the world map (🌍 World view) or pick one from the list below",
  "${…} · ${…} · ประชากร ${…}${…}": "{1} · {2} · population {3}{4}",
  "ของ${…} ตั้งแต่ ${…} · ภักดี ${…} · ภาษี${…} · พัฒนา ${…}/3${…} · รายได้ ${…}/ปี": "Held by {1} since {2} · loyalty {3} · {4} taxes · development {5}/3{6} · income {7}/yr",
  " · มีกองทหาร": " · garrisoned", "เจ้าของ: ${…}${…} · ไมตรี ${…}${…}": "Owner: {1}{2} · relations {3}{4}", " · กำลัง ${…}": " · strength {1}", " · กำลังรบกับเรา": " · at war with us",
  "ทางบก: ${…}${…}": "By land: {1}{2}", "จากหัวเมืองชายแดนของเรา": "from our frontier provinces", "ผ่าน${…}": "through {1}", " · ทางเรือ ${…}° ใช้เรือ ${…} ลำ": " · by sea {1}°, {2} ships",
  "ทางเรือ ${…}° ใช้เรือรบ ${…} ลำ": "By sea {1}°, {2} warships", "ติดต่อผ่านสถานีการค้าหรือนิคมใกล้เคียง": "In contact through a nearby trading post or settlement",
  "ยังไปไม่ถึง: ${…}": "Out of reach: {1}", "ปิด": "Close", "ดินแดนทั่วโลก": "Lands of the world", "เฉพาะที่ไปถึง": "Reachable only", "แสดงทั้งหมด": "Show all",
  "ยังไม่มีดินแดนใดที่เราไปถึง": "No land within reach yet", "ภักดี ${…}": "Loyalty {1}", "ไกล": "Far", "ทางบก": "Overland", "ทางเรือ": "By sea",
  "โพ้นทะเล: ${…} ดินแดน · ประชากร ${…} · รายได้ ${…}/ปี": "Overseas: {1} lands · population {2} · income {3}/yr",
  // guide
  "ดินแดนโพ้นทะเลและทวีปอื่น": "Overseas lands and other continents", "ดินแดนโพ้นทะเล: สงคราม รายได้ การลุกฮือ": "Overseas lands: war, income, revolt",
  "แผนที่จำลองครอบคลุมเอเชียตะวันออกและอุษาคเนย์ นอกนั้นแบ่งเป็นดินแดนโพ้นทะเลราว 60 แห่ง (เอเชียใต้ เอเชียกลาง ตะวันออกกลาง รัสเซีย-ไซบีเรีย ยุโรป แอฟริกา อเมริกา โอเชียเนีย) แต่ละแห่งมีเจ้าของตามประวัติศาสตร์ในแต่ละยุค ประชากรเติบโตตามเส้นโค้งของทวีปนั้น":
    "The simulated map covers East and Southeast Asia; the rest of the world is split into about 60 overseas lands (South Asia, Central Asia, the Middle East, Russia–Siberia, Europe, Africa, the Americas, Oceania). Each has its historical owner in each era, and its population grows along its continent's curve.",
  "ไปถึงทางบก: ต้องมีหัวเมืองชายแดนที่ติดกัน (เช่น เบงกอล มณีปุระ ยะไข่ → อินเดีย · ทิเบต ฮามี อัลไต → เอเชียกลาง · มองโกเลีย แมนจูเรีย ปรีมอรี → ไซบีเรีย) หรือมีดินแดนโพ้นทะเลที่ติดกันอยู่แล้ว (ชูคอตกา → อะแลสกา)":
    "Overland: hold a bordering frontier province (Bengal, Manipur, Arakan → India · Tibet, Hami, Altai → Central Asia · Mongolia, Manchuria, Primorye → Siberia) or an adjacent overseas land (Chukotka → Alaska).",
  "ไปถึงทางทะเล: ต้องมีเมืองท่า สถานีการค้า หรือดินแดนติดทะเลของเรา · ระยะเรือ: เรือขุด 8° มรสุม 35° สำเภา 70° เดินเรือข้ามมหาสมุทร ไม่จำกัด · มหาสมุทรอินเดียต้องรู้มรสุม ทะเลแดง แอฟริกาตะวันออก ออสเตรเลียใต้ ไซบีเรียตะวันออกต้องมีสำเภา ยุโรป เมดิเตอร์เรเนียน แอฟริกาตะวันตก อเมริกา ต้องเดินเรือข้ามมหาสมุทร (ระยะทางคูณเส้นทางอ้อม เรือเหล็กผ่านคลองขุดช่วยลดครึ่งหนึ่ง) · จำนวนเรือรบที่ต้องใช้ = 2 + ระยะ/25":
    "By sea: needs a port, trading post or coastal land of ours · ship range: canoes 8°, monsoon 35°, junks 70°, ocean navigation unlimited · the Indian Ocean needs monsoon sailing; the Red Sea, East Africa, southern Australia and eastern Siberia need junks; Europe, the Mediterranean, West Africa and the Americas need ocean navigation (distance × detour; steel ships through the canals halve the detour) · warships needed = 2 + distance/25.",
  "การทูตและการค้า: ส่งทูต ไมตรี +12 (ชาวพื้นเมือง +15) · เปิดการค้าเมื่อไมตรี ≥ 0 (ชาวพื้นเมือง ≥ −20): รายได้ = รายได้รวม × 1.2% × min(3, √(ประชากร/5 ล้าน)) × 1.6 ถ้ามีสถานีการค้า · สถานีการค้าเป็นท่าจอดเรือให้ไปต่อได้ไกลขึ้น":
    "Diplomacy and trade: an envoy gives relations +12 (natives +15) · open trade at relations ≥ 0 (natives ≥ −20): income = gross income × 1.2% × min(3, √(population / 5 million)) × 1.6 with a trading post · a trading post is a harbour from which our ships reach further.",
  "นิคม (ค.ศ. 1400 ขึ้นไป บนดินแดนชาวพื้นเมือง): ผู้อพยพโต 1.2%/ปี × (1 − สัดส่วน) จนถึง 60% · เมื่อถึง 20% ผนวกเป็นดินแดนได้ · ถึง 25% มหาอำนาจอื่นจะเข้ามายึดไม่ได้ · ชาวพื้นเมืองอาจโจมตีนิคมเมื่อไมตรีติดลบ":
    "Settlements (from 1400 CE, on native land): settlers grow 1.2%/yr × (1 − share) up to 60% · at 20% the land can be annexed · at 25% other powers can no longer take it · natives may raid while relations are negative.",
  "ยึดดินแดนของรัฐต้องประกาศสงครามก่อน (รัฐที่มีเมืองในแผนที่ใช้ระบบสงครามปกติ) ชาวพื้นเมืองยกทัพไปได้เลย · โอกาสชนะ = กำลังส่ง^1.6 ÷ (กำลังส่ง^1.6 + ป้องกัน^1.6) จำกัด 2–92%":
    "Taking a state's land needs a declared war (states with towns on the map use the normal war system); natives can be attacked at once · win chance = force^1.6 ÷ (force^1.6 + defence^1.6), limited to 2–92%.",
  "กำลังส่งทางบก = กำลังทัพ × 0.6 × (0.85 จากหัวเมืองชายแดน / 0.7 ผ่านดินแดนโพ้นทะเล) · ทางเรือ = min(กำลังทัพ × 0.5, กำลังกองเรือ × 40) × (0.35 + 0.08 × รุ่นเรือ) × การคุ้มกัน × max(0.5, 1 − ระยะ/300)":
    "Overland force = army × 0.6 × (0.85 from a frontier province / 0.7 through an overseas land) · by sea = min(army × 0.5, fleet strength × 40) × (0.35 + 0.08 × ship tier) × escort × max(0.5, 1 − distance/300).",
  "ป้องกัน = (ประชากร/1000 × 0.012 × ยุคทหาร × [พื้นเมือง 0.35 · ใต้อาณานิคม 0.4 · รัฐของตน 1] + กำลังเจ้าของ × [แผ่นดินแม่ 3 + ฐาน/15 · อาณานิคม 0.3]) × ภูมิประเทศ · กำลังเจ้าของโตตามยุคแบบมหาอำนาจยุโรป ถ้าเสียแผ่นดินแม่เหลือ 30% · แผ่นดินแม่ของรัฐที่มีอาวุธนิวเคลียร์ ×4 (×8 ถ้าเรายังไม่มี)":
    "Defence = (population/1000 × 0.012 × era military × [natives 0.35 · colonised 0.4 · own state 1] + owner strength × [homeland 3 + base/15 · colony 0.3]) × terrain · owner strength grows by era like the European powers; 30% if its homeland is lost · the homeland of a nuclear-armed state ×4 (×8 if we have no nuclear weapons).",
  "รายได้ดินแดน = รายได้รวม × 0.22 × √(ประชากรดินแดน ÷ ประชากรเรา) × (1 + ทรัพยากร) × (0.3 + 0.7 × ภักดี) × ภาษี × (1 + 0.2 × ระดับพัฒนา) · ปกครองตนเอง × 0.45 · รวมทุกดินแดนลดหลั่นไม่เกิน 1.5 เท่าของรายได้ในประเทศ":
    "Land income = gross income × 0.22 × √(land population ÷ our population) × (1 + resources) × (0.3 + 0.7 × loyalty) × tax × (1 + 0.2 × development) · self-rule × 0.45 · the total tapers off below 1.5× home income.",
  "ภักดีเป้าหมาย = 50 + กองทหาร 12 + พัฒนา × 5 + ปกครองตนเอง 15 + ภาษี (ต่ำ +8 สูง −14) − ชาตินิยม (0 ก่อน 1750 → 24+ หลัง 1945) − ส่วนเกินภาระ × 4 + (ชอบธรรม − 50)/6 · ภักดีต่ำกว่า 28 เสี่ยงลุกฮือ · หลัง 1945 มีกระแสเรียกร้องเอกราช · เจ้าของเดิมหรือข้าศึกที่ติดกันอาจยกทัพมายึดคืน ทุกครั้งเราเลือกได้ว่าจะสู้ จ่าย หรือยอม":
    "Target loyalty = 50 + garrison 12 + development × 5 + self-rule 15 + tax (low +8, high −14) − nationalism (0 before 1750 → 24+ after 1945) − excess burden × 4 + (legitimacy − 50)/6 · below 28 a revolt may break out · after 1945 independence movements appear · former owners or neighbouring enemies may try to retake a land; each time we choose to fight, pay or yield.",
  "ภาระปกครองโพ้นทะเล = ดินแดนละ 1 (+สูงสุด 2 ตามประชากร) ปกครองตนเอง 0.4 · กำลังปกครอง = 2 + รุ่นเรือ + ศูนย์กลางอำนาจ/25 + รถไฟ + เครื่องบิน + เครื่องบินไอพ่น · เกินแล้วเสถียรภาพลด":
    "Overseas burden = 1 per land (+ up to 2 by population), self-ruled 0.4 · capacity = 2 + ship tier + centralisation/25 + railways + aircraft + jets · above it, stability falls.",
});
