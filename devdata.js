/* ขวัญแผ่นดิน — development data (v0.2): 15 domains, tech tree to rockets, buildings, provinces.
 * "real" = the year the thing first existed anywhere in the world (or in the region, for ancient local techs).
 * Every cost and modifier is a game assumption, not a measured fact.
 */
"use strict";

DATA.DOMAINS = [
  { id: "agri", name: "เกษตรและอาหาร", short: "เกษตร" },
  { id: "land", name: "คมนาคมทางบก", short: "ทางบก" },
  { id: "sea", name: "การเดินเรือ", short: "ทางน้ำ" },
  { id: "air", name: "อากาศยานและอวกาศ", short: "อากาศ-อวกาศ" },
  { id: "comm", name: "สื่อสาร ไปรษณีย์ ดาวเทียม", short: "สื่อสาร" },
  { id: "health", name: "สาธารณสุข", short: "สาธารณสุข" },
  { id: "industry", name: "อุตสาหกรรมและวัสดุ", short: "อุตสาหกรรม" },
  { id: "energy", name: "พลังงาน", short: "พลังงาน" },
  { id: "edu", name: "การศึกษา", short: "การศึกษา" },
  { id: "econ", name: "การเงินและการค้า", short: "การเงิน" },
  { id: "mil", name: "การทหาร", short: "การทหาร" },
  { id: "admin", name: "ราชการและกฎหมาย", short: "ราชการ" },
  { id: "sci", name: "วิทยาศาสตร์และคอมพิวเตอร์", short: "วิทยาศาสตร์" },
  { id: "urban", name: "ผังเมืองและสาธารณูปโภค", short: "ผังเมือง" },
  { id: "culture", name: "ศิลปวัฒนธรรมและสื่อ", short: "วัฒนธรรม" },
];

/* defTech(id, domain, name, real, cost, req, mods, desc, extra) */
DATA.TECHS = {};
function defTech(id, dom, name, real, cost, req, mods, desc, extra) { DATA.TECHS[id] = Object.assign({ id, dom, name, real, cost, req, mods, desc }, extra || {}); }

/* ---- เกษตรและอาหาร ---- */
defTech("paddy", "agri", "นาลุ่มทดน้ำ (นาดำ)", -1500, 60, [], { agri: 0.3 }, "ทำนาในที่ลุ่มกักน้ำฝน ได้ข้าวมากกว่าข้าวไร่");
defTech("buffalo", "agri", "ควายไถนา", -1000, 55, ["paddy"], { agri: 0.12, mil: 0.03 }, "ควายช่วยไถเตรียมดิน (ช่วงเวลาที่เริ่มใช้ยังไม่ชัด)");
defTech("salt", "agri", "ต้มเกลือสินเธาว์", -500, 55, [], { treasury: 0.12, growth: 0.04 }, "ต้มเกลือจากดินเค็มของที่ราบสูง ใช้ถนอมอาหารและแลกเปลี่ยน");
defTech("granary", "agri", "ยุ้งฉางส่วนกลาง", -800, 70, ["paddy"], { famine: 0.6, centralT: 3 }, "เก็บข้าวไว้ยามแล้ง");
defTech("irrigation", "agri", "เหมืองฝายและทำนบ", -200, 140, ["paddy"], { agri: 0.25, famine: 0.7 }, "ทดน้ำจากลำห้วยเข้านา");
defTech("rice2", "agri", "ข้าวโตเร็วและนาสองฤดู", 1000, 420, ["irrigation"], { agri: 0.3, famine: 0.8 }, "ข้าวพันธุ์จามปาโตเร็ว ปลูกได้ปีละสองครั้ง จีนรับไปราว ค.ศ. 1012");
defTech("newcrops", "agri", "พืชโลกใหม่ (ข้าวโพด มันสำปะหลัง พริก ยางพารา)", 1550, 900, ["rice2", "oceannav"], { agri: 0.25, growth: 0.05, trade: 0.05 }, "พืชจากทวีปอเมริกาที่มากับเรือข้ามมหาสมุทร");
defTech("agrisci", "agri", "ปุ๋ยเคมีและเกษตรวิทยาศาสตร์", 1840, 2200, ["chemistry", "rice2"], { agri: 0.5, popCap: 0.3 }, "ลีบิกอธิบายธาตุอาหารพืช ต่อมากระบวนการฮาเบอร์ผลิตปุ๋ยไนโตรเจน");
defTech("mechfarm", "agri", "รถไถและเครื่องจักรกลเกษตร", 1917, 4000, ["agrisci", "engine_ic"], { agri: 0.4, output: 0.1 }, "แรงงานน้อยลงแต่ได้ผลผลิตมากขึ้น คนย้ายเข้าเมือง");
defTech("greenrev", "agri", "ปฏิวัติเขียว (ข้าวพันธุ์ใหม่)", 1966, 6500, ["mechfarm", "genetics"], { agri: 0.8, popCap: 0.5, famine: 0.4 }, "ข้าว IR8 ของสถาบันวิจัยข้าวนานาชาติ ฟิลิปปินส์ ผลผลิตเพิ่มหลายเท่า");
defTech("precag", "agri", "เกษตรแม่นยำ (ดาวเทียม โดรน เซนเซอร์)", 2010, 11000, ["greenrev", "satcom", "computer"], { agri: 0.5, output: 0.1 }, "ใช้ภาพดาวเทียมและข้อมูลดิน ใส่ปุ๋ยและน้ำเท่าที่จำเป็น");
defTech("vfarm", "agri", "ฟาร์มแนวตั้งและโปรตีนสังเคราะห์", 2035, 18000, ["precag", "genomics"], { agri: 0.8, popCap: 0.6, famine: 0.3 }, "ปลูกอาหารในอาคาร ไม่พึ่งฤดูกาล");

/* ---- คมนาคมทางบก ---- */
defTech("cart", "land", "เกวียนเทียมวัวควาย", -1000, 70, ["buffalo"], { trade: 0.05, distance: 0.92, capacity: 0.5 }, "ขนข้าวและของได้ไกลกว่าคนแบก");
defTech("caravan", "land", "ม้าต่างวัวต่างและกองคาราวาน", -300, 120, ["cart"], { trade: 0.1, distance: 0.92 }, "กองคาราวานเดินข้ามภูเขาเชื่อมยูนนาน ล้านนา และพม่า");
defTech("roads", "land", "ถนนหลวงและที่พักคนเดินทาง", -300, 220, ["caravan", "moat"], { distance: 0.85, capacity: 1, centralT: 3, landReach: 2 }, "ถนนโรมันเริ่ม 312 ปีก่อน ค.ศ. พระนครมีถนนหลวงและธรรมศาลาในพุทธศตวรรษที่ 18");
defTech("railway", "land", "รถไฟไอน้ำ", 1825, 2600, ["steam", "steel"], { distance: 0.7, capacity: 2, trade: 0.15, landReach: 3, output: 0.1 }, "สายสต็อกตัน-ดาร์ลิงตัน อังกฤษ ค.ศ. 1825 สยามเปิดรถไฟสายแรก ค.ศ. 1893");
defTech("automobile", "land", "รถยนต์และถนนลาดยาง", 1886, 3600, ["engine_ic", "roads"], { distance: 0.85, trade: 0.08, output: 0.05 }, "รถยนต์ของเบนซ์ ค.ศ. 1886");
defTech("highway", "land", "ทางหลวงแผ่นดินและมอเตอร์เวย์", 1932, 5500, ["automobile", "concrete"], { distance: 0.8, capacity: 1.5, landReach: 4, trade: 0.1 }, "ออโตบาห์นของเยอรมนี ทางหลวงมิตรภาพสระบุรี-โคราช ค.ศ. 1958");
defTech("hsr", "land", "รถไฟความเร็วสูง", 1964, 8000, ["railway", "grid", "highway"], { distance: 0.75, capacity: 1.5, trade: 0.1 }, "ชินคันเซ็น ญี่ปุ่น ค.ศ. 1964");
defTech("autocar", "land", "รถยนต์ไฟฟ้าไร้คนขับ", 2025, 15000, ["automobile", "ai", "solar"], { distance: 0.85, output: 0.08 }, "รถขับเองด้วยแบตเตอรี่และ AI");
defTech("maglev", "land", "แม่เหล็กลอยตัวและไฮเปอร์ลูป", 2045, 22000, ["hsr", "nanotech"], { distance: 0.6, capacity: 2 }, "ข้ามประเทศได้ในเวลาไม่ถึงชั่วโมง");

/* ---- การเดินเรือ ---- */
defTech("canoe", "sea", "เรือขุดและเรือเสริมกราบ", -2000, 45, [], { trade: 0.1, seaRange: 4 }, "เดินทางตามลำน้ำและชายฝั่ง เปิดการติดต่อทางทะเลระยะใกล้");
defTech("monsoon", "sea", "เดินเรือตามลมมรสุม", -100, 120, ["canoe"], { trade: 0.25, seaRange: 12 }, "รู้จังหวะลมมรสุม แล่นเรือไปอินเดียและจีนได้", { unlock: "china" });
defTech("junk", "sea", "เรือสำเภาและเข็มทิศ", 1100, 600, ["monsoon", "iron"], { trade: 0.2, seaRange: 20 }, "เรือสำเภาแบ่งห้องกันน้ำ และเข็มทิศแม่เหล็กของจีนสมัยซ่ง");
defTech("oceannav", "sea", "เดินเรือข้ามมหาสมุทร", 1490, 1100, ["junk", "math"], { trade: 0.25, seaRange: 99 }, "เรือกำปั่น แผนที่ และการหาละติจูดจากดาว ทำให้ไปถึงยุโรปและอเมริกาได้", { unlock: "west" });
defTech("steamship", "sea", "เรือกลไฟ", 1807, 2400, ["steam", "oceannav"], { trade: 0.2, distance: 0.9 }, "เรือของฟุลตัน ค.ศ. 1807 ไม่ต้องรอลมมรสุม");
defTech("steelship", "sea", "เรือเหล็กและคลองขุดข้ามคอคอด", 1869, 3200, ["steamship", "steel"], { trade: 0.2, mil: 0.15 }, "คลองสุเอซเปิด ค.ศ. 1869 คอคอดกระถูกเสนอให้ขุดหลายครั้งแต่ไม่เคยเกิดขึ้น");
defTech("container", "sea", "เรือคอนเทนเนอร์และท่าเรือน้ำลึก", 1956, 6500, ["steelship", "engine_ic"], { trade: 0.35, output: 0.05 }, "ตู้คอนเทนเนอร์มาตรฐานทำให้ค่าขนส่งทางทะเลลดลงมาก");
defTech("smartport", "sea", "ท่าเรืออัตโนมัติและเรือไร้คนขับ", 2025, 14000, ["container", "ai"], { trade: 0.25 }, "ยกตู้และนำร่องด้วย AI");

/* ---- อากาศยานและอวกาศ ---- */
defTech("kite", "air", "ว่าว", -400, 80, ["weaving"], { legitT: 2 }, "จีนใช้ว่าวส่งสัญญาณทางทหาร ไทยเล่นว่าวจุฬา-ปักเป้าในหน้าลม");
defTech("bangfai", "air", "บั้งไฟ (จรวดดินปืน)", 1200, 500, ["gunpowder", "kite"], { legitT: 4, cohesionT: 3, mil: 0.03 }, "ประเพณีจุดบั้งไฟขอฝนของอีสานและลาว คือจรวดดินปืนแบบหนึ่ง ต่อยอดเป็นจรวดจริงได้");
defTech("balloon", "air", "บอลลูนลมร้อน", 1783, 1800, ["chemistry", "kite"], { know: 0.05, mil: 0.03 }, "พี่น้องมงกอลฟีเย ฝรั่งเศส ค.ศ. 1783");
defTech("airplane", "air", "เครื่องบิน", 1903, 4200, ["engine_ic", "physics"], { distance: 0.85, mil: 0.2, airReach: 1, trade: 0.05 }, "พี่น้องไรต์ ค.ศ. 1903 ไปถึงได้ทุกเมืองทางอากาศ");
defTech("jet", "air", "เครื่องยนต์ไอพ่นและสายการบิน", 1939, 6000, ["airplane", "steel"], { trade: 0.15, distance: 0.85, mil: 0.25 }, "เดินทางข้ามทวีปได้ในวันเดียว");
defTech("rocket", "air", "จรวดเชื้อเพลิงเหลว", 1926, 5200, ["bangfai", "chemistry", "physics"], { mil: 0.1, legitT: 3 }, "ก็อดดาร์ดยิงจรวดเชื้อเพลิงเหลวลูกแรก ค.ศ. 1926");
defTech("orbit", "air", "ดาวเทียมดวงแรก", 1957, 8000, ["rocket", "broadcast"], { legitT: 6, know: 0.15 }, "สปุตนิก 1 ของสหภาพโซเวียต ค.ศ. 1957");
defTech("crewed", "air", "ส่งคนไปดวงจันทร์", 1969, 12000, ["orbit", "computer"], { legitT: 8, know: 0.2, wisdomT: 4 }, "อะพอลโล 11 ค.ศ. 1969");
defTech("reusable", "air", "จรวดใช้ซ้ำและท่าอวกาศเชิงพาณิชย์", 2015, 16000, ["crewed", "automation"], { trade: 0.1, know: 0.1 }, "จรวดลงจอดกลับมาใช้ใหม่ ค่าส่งของขึ้นวงโคจรถูกลงมาก");
defTech("mars", "air", "อาณานิคมบนดาวอังคาร", 2060, 30000, ["reusable", "fusion"], { legitT: 10, know: 0.3, wisdomT: 5 }, "เมืองถาวรนอกโลกแห่งแรก (ยังไม่เกิดขึ้นจริง)");

/* ---- สื่อสาร ไปรษณีย์ ดาวเทียม ---- */
defTech("relay", "comm", "ม้าเร็วและด่านส่งสาร", -500, 160, ["cart"], { distance: 0.9, centralT: 4, capacity: 0.5 }, "ถนนหลวงของเปอร์เซียมีสถานีเปลี่ยนม้า ส่งสารได้วันละหลายร้อยกิโลเมตร");
defTech("paper", "comm", "กระดาษและสมุดข่อย", 105, 300, ["script"], { know: 0.25, wisdomT: 4 }, "ไช่หลุนปรับปรุงการทำกระดาษ ค.ศ. 105 ไทยใช้สมุดข่อยและใบลาน");
defTech("printing", "comm", "การพิมพ์", 1040, 900, ["paper"], { know: 0.35, wisdomT: 12 }, "ปี้เซิงทำตัวพิมพ์เรียงได้ ราว ค.ศ. 1040 กูเทนแบร์กราว ค.ศ. 1450");
defTech("postal", "comm", "ไปรษณีย์และแสตมป์", 1840, 2000, ["printing", "roads"], { distance: 0.85, capacity: 1, centralT: 4, wisdomT: 3 }, "แสตมป์เพนนีแบล็ก ค.ศ. 1840 สยามตั้งกรมไปรษณีย์ ค.ศ. 1883");
defTech("telegraph", "comm", "โทรเลข", 1837, 2400, ["electricity"], { distance: 0.75, capacity: 1.5, centralT: 5, coup: 0.9 }, "ข่าวจากหัวเมืองถึงเมืองหลวงในไม่กี่นาที");
defTech("telephone", "comm", "โทรศัพท์", 1876, 3200, ["telegraph"], { distance: 0.9, capacity: 1, trade: 0.08 }, "เบลล์ ค.ศ. 1876");
defTech("broadcast", "comm", "วิทยุและโทรทัศน์", 1920, 4500, ["telephone"], { cohesionT: 5, wisdomT: 5, legitT: 3 }, "กระจายเสียงถึงทุกบ้าน ใช้ได้ทั้งให้ความรู้และโฆษณาชวนเชื่อ");
defTech("satcom", "comm", "ดาวเทียมสื่อสาร", 1962, 8500, ["orbit", "broadcast"], { distance: 0.85, cohesionT: 3, trade: 0.08 }, "เทลสตาร์ ค.ศ. 1962 ไทยมีดาวเทียมไทยคม ค.ศ. 1993");
defTech("internet", "comm", "อินเทอร์เน็ตและใยแก้วนำแสง", 1983, 9500, ["computer", "telephone"], { know: 0.5, trade: 0.15, wisdomT: 8, capacity: 1.5 }, "TCP/IP ค.ศ. 1983");
defTech("leo", "comm", "อินเทอร์เน็ตดาวเทียมวงโคจรต่ำ", 2019, 14000, ["internet", "satcom", "reusable"], { wisdomT: 5, distance: 0.85, know: 0.2 }, "ดาวเทียมนับพันดวง ทุกหมู่บ้านบนดอยต่ออินเทอร์เน็ตได้");
defTech("quantumnet", "comm", "เครือข่ายควอนตัม", 2045, 22000, ["leo", "quantum", "ai"], { know: 0.3, coup: 0.8 }, "สื่อสารที่ดักฟังไม่ได้");

/* ---- สาธารณสุข ---- */
defTech("medicine", "health", "หมอยาสมุนไพร", -1000, 60, [], { growth: 0.12, epidemic: 0.75, lifespan: 2 }, "รวบรวมความรู้เรื่องสมุนไพรและการดูแลคนป่วย");
defTech("sanitation", "health", "บ่อน้ำสะอาดและท่อระบายน้ำ", -600, 180, ["medicine"], { growth: 0.08, epidemic: 0.8 }, "เมืองโมเฮนโจดาโรมีท่อระบายน้ำตั้งแต่ราว 2,500 ปีก่อน ค.ศ. โรมสร้างท่อใหญ่ราว 600 ปีก่อน ค.ศ.");
defTech("arogaya", "health", "อโรคยศาลา (โรงพยาบาลรัฐ)", -250, 320, ["medicine", "script"], { growth: 0.06, epidemic: 0.85, legitT: 2, lifespan: 2 }, "พระเจ้าอโศกตั้งสถานพยาบาล ชัยวรมันที่ 7 สร้างอโรคยศาลา 102 แห่ง");
defTech("variolation", "health", "ปลูกฝีแบบจีน-อินเดีย", 1550, 1000, ["arogaya"], { epidemic: 0.7, growth: 0.05 }, "ใช้สะเก็ดฝีจากผู้ป่วยอาการน้อย ป้องกันไข้ทรพิษ");
defTech("vaccine", "health", "วัคซีนของเจนเนอร์", 1796, 2000, ["variolation", "sci_method"], { epidemic: 0.6, growth: 0.1, lifespan: 2 }, "ใช้หนองฝีวัว ปลอดภัยกว่าการปลูกฝีแบบเดิม");
defTech("germ", "health", "ทฤษฎีเชื้อโรคและการแพทย์แผนใหม่", 1860, 2800, ["vaccine", "optics"], { growth: 0.15, epidemic: 0.6, lifespan: 5 }, "ปาสเตอร์และค็อค พิสูจน์ว่าจุลชีพทำให้เกิดโรค");
defTech("antibiotic", "health", "ยาปฏิชีวนะ", 1928, 4800, ["germ", "chemistry"], { growth: 0.15, epidemic: 0.6, lifespan: 6 }, "เฟลมมิงค้นพบเพนิซิลลิน ค.ศ. 1928");
defTech("uhc", "health", "หลักประกันสุขภาพถ้วนหน้า", 1948, 6000, ["antibiotic", "welfare"], { growth: 0.1, stabT: 5, legitT: 3, lifespan: 4 }, "NHS อังกฤษ ค.ศ. 1948 ไทยเริ่มโครงการ 30 บาท ค.ศ. 2002");
defTech("genomics", "health", "จีโนมิกส์และวัคซีน mRNA", 2003, 11000, ["genetics", "computer", "antibiotic"], { epidemic: 0.5, lifespan: 6 }, "ถอดรหัสจีโนมมนุษย์สำเร็จ ค.ศ. 2003");
defTech("longevity", "health", "นาโนเวชศาสตร์และการยืดอายุ", 2045, 22000, ["genomics", "nanotech", "ai"], { lifespan: 15, growth: 0.05 }, "ซ่อมเซลล์ด้วยเครื่องจักรขนาดนาโน (ยังไม่เกิดขึ้นจริง)");

/* ---- อุตสาหกรรมและวัสดุ ---- */
defTech("weaving", "industry", "ทอผ้าฝ้ายและไหม", -1000, 50, [], { trade: 0.08, legitT: 2 }, "พบเศษผ้าติดอยู่บนสำริดที่บ้านเชียง");
defTech("bronze", "industry", "หล่อสำริด", -1000, 120, [], { mil: 0.2, legitT: 4 }, "หลอมทองแดงกับดีบุก ทำขวาน หอก และเครื่องประดับ ถ้ามีแหล่งแร่ใกล้ตัวจะเร็วขึ้น");
defTech("iron", "industry", "ถลุงเหล็ก", -500, 180, ["bronze"], { mil: 0.35, agri: 0.15 }, "จอบเหล็กและอาวุธเหล็กเปลี่ยนทั้งเกษตรและสงคราม");
defTech("glass", "industry", "แก้วและลูกปัดแก้ว", -300, 90, ["beads"], { trade: 0.12 }, "ผลิตลูกปัดแก้วเองแทนการนำเข้า");
defTech("blast", "industry", "เตาถลุงสูงและเหล็กหล่อ", -200, 260, ["iron"], { mil: 0.15, agri: 0.08, output: 0.05 }, "เตาอุณหภูมิสูงแบบจีนสมัยฮั่น หล่อเหล็กเป็นเครื่องมือได้ทีละมาก");
defTech("steam", "industry", "เครื่องจักรไอน้ำ", 1712, 2000, ["blast", "physics", "coal"], { output: 0.25 }, "นิวโคเมน ค.ศ. 1712 วัตต์ปรับปรุง ค.ศ. 1769");
defTech("factory", "industry", "ระบบโรงงาน (สิ่งทอเครื่องจักร)", 1771, 2300, ["steam", "weaving"], { output: 0.25, trade: 0.1 }, "โรงปั่นด้ายของอาร์กไรต์ ค.ศ. 1771");
defTech("steel", "industry", "เหล็กกล้า (เบสเซเมอร์)", 1856, 2800, ["steam", "blast"], { output: 0.15, mil: 0.2 }, "ผลิตเหล็กกล้าราคาถูกได้ทีละมาก");
defTech("chemind", "industry", "อุตสาหกรรมเคมีและพลาสติก", 1907, 4000, ["chemistry", "steel"], { output: 0.15 }, "เบกะไลต์ พลาสติกสังเคราะห์ชนิดแรก ค.ศ. 1907");
defTech("assembly", "industry", "สายพานการผลิตจำนวนมาก", 1913, 4500, ["factory", "steel", "electricity"], { output: 0.35 }, "สายพานของฟอร์ด ค.ศ. 1913");
defTech("semicon", "industry", "เซมิคอนดักเตอร์และไมโครชิป", 1958, 7500, ["assembly", "quantum"], { output: 0.2, know: 0.2 }, "ทรานซิสเตอร์ ค.ศ. 1947 วงจรรวม ค.ศ. 1958");
defTech("automation", "industry", "หุ่นยนต์และโรงงานอัตโนมัติ", 1980, 10000, ["semicon", "computer"], { output: 0.4 }, "หุ่นยนต์อุตสาหกรรมแพร่หลาย");
defTech("nanotech", "industry", "นาโนเทคและการพิมพ์สามมิติ", 2010, 15000, ["automation", "chemind"], { output: 0.3 }, "สร้างวัสดุระดับโมเลกุล");

/* ---- พลังงาน ---- */
defTech("watermill", "energy", "หลุกและกังหันน้ำ", -250, 200, ["irrigation"], { agri: 0.06, output: 0.05 }, "หลุกวิดน้ำเข้านาของล้านนา กังหันน้ำกรีก-จีน");
defTech("coal", "energy", "ถ่านหิน", 1000, 600, ["blast"], { output: 0.08 }, "จีนสมัยซ่งใช้ถ่านหินถลุงเหล็กจำนวนมาก");
defTech("electricity", "energy", "ไฟฟ้า", 1831, 2400, ["physics", "chemistry"], { know: 0.1, output: 0.05 }, "ฟาราเดย์ค้นพบการเหนี่ยวนำแม่เหล็กไฟฟ้า ค.ศ. 1831");
defTech("engine_ic", "energy", "น้ำมันและเครื่องยนต์สันดาปภายใน", 1876, 3200, ["steam", "chemistry"], { output: 0.2 }, "เครื่องยนต์ของอ็อทโท ค.ศ. 1876");
defTech("grid", "energy", "โครงข่ายไฟฟ้าและเขื่อนพลังน้ำ", 1882, 3400, ["electricity", "steel"], { output: 0.3, wisdomT: 3 }, "โรงไฟฟ้าของเอดิสัน ค.ศ. 1882 ทุกบ้านมีไฟฟ้าใช้");
defTech("nuclear", "energy", "พลังงานนิวเคลียร์", 1951, 7000, ["grid", "quantum"], { output: 0.25 }, "เตาปฏิกรณ์ผลิตไฟฟ้าเครื่องแรก ค.ศ. 1951");
defTech("solar", "energy", "พลังงานแสงอาทิตย์และแบตเตอรี่", 1990, 9000, ["semicon", "grid"], { output: 0.25 }, "เซลล์แสงอาทิตย์ ค.ศ. 1954 ราคาถูกพอใช้ทั่วไปหลัง ค.ศ. 2010");
defTech("fusion", "energy", "พลังงานฟิวชัน", 2045, 24000, ["nuclear", "ai", "nanotech"], { output: 0.6 }, "ไฟฟ้าแทบไม่จำกัด (ยังไม่เกิดขึ้นจริง)");

/* ---- การศึกษา ---- */
defTech("script", "edu", "ตัวอักษร", 400, 220, [], { wisdomT: 15, know: 0.5, capacity: 1 }, "รับอักษรปัลลวะจากอินเดีย หรือประดิษฐ์อักษรของตนเอง");
defTech("school", "edu", "สำนักเรียนชุมชน", 600, 200, ["script"], { wisdomT: 16, know: 0.2 }, "สอนอ่านเขียนให้ลูกหลานชาวบ้าน (ในประวัติศาสตร์จริงมากับวัด)");
defTech("univ", "edu", "มหาวิทยาลัยแบบนาลันทา", 427, 420, ["school"], { know: 0.3, wisdomT: 6 }, "นาลันทาในอินเดีย ตั้งราว ค.ศ. 427 มีนักศึกษาจากทั่วเอเชีย");
defTech("massedu", "edu", "การศึกษาภาคบังคับ", 1763, 2000, ["printing", "univ"], { wisdomT: 20, know: 0.2 }, "ปรัสเซียบังคับเด็กเรียน ค.ศ. 1763 สยามออก พ.ร.บ.ประถมศึกษา ค.ศ. 1921");
defTech("researchuniv", "edu", "มหาวิทยาลัยวิจัย", 1810, 2400, ["massedu", "sci_method"], { know: 0.5, wisdomT: 5 }, "มหาวิทยาลัยฮุมโบลท์ เบอร์ลิน ค.ศ. 1810");
defTech("elearn", "edu", "การเรียนออนไลน์เปิดกว้าง", 1995, 9000, ["internet", "researchuniv"], { wisdomT: 10, know: 0.2 }, "ใครก็เรียนได้ทุกที่");
defTech("aitutor", "edu", "ครู AI ส่วนตัวทุกคน", 2025, 15000, ["ai", "elearn"], { wisdomT: 15, know: 0.3 }, "เด็กทุกคนมีครูส่วนตัวที่ปรับตามความถนัด");

/* ---- การเงินและการค้า ---- */
defTech("measures", "econ", "มาตราชั่งตวงวัดและตลาดนัด", -600, 110, ["salt"], { trade: 0.08, treasury: 0.05 }, "ตกลงหน่วยวัดร่วมกัน ค้าขายต่างถิ่นได้ง่ายขึ้น");
defTech("beads", "econ", "การค้าลูกปัดทางไกล", -400, 80, ["canoe"], { trade: 0.2 }, "ค้าลูกปัดคาร์เนเลียนและแก้วกับอินเดีย", { unlock: "india" });
defTech("coin", "econ", "เหรียญกษาปณ์", 300, 140, ["beads"], { trade: 0.25, treasury: 0.15 }, "เหรียญเงินแบบฟูนาน-ทวารวดี ทำให้ค้าขายง่ายขึ้น");
defTech("papermoney", "econ", "ธนบัตร", 1024, 700, ["coin", "paper"], { treasury: 0.15, trade: 0.1 }, "เจียวจื่อของจีนสมัยซ่ง ค.ศ. 1024");
defTech("banking", "econ", "ธนาคารและตั๋วแลกเงิน", 1150, 800, ["coin", "math"], { treasury: 0.15, trade: 0.1 }, "ธนาคารของพ่อค้าอิตาลีและโรงจำนำของจีน");
defTech("jointstock", "econ", "บริษัทมหาชนและตลาดหุ้น", 1602, 1500, ["banking", "printing", "oceannav"], { trade: 0.2, output: 0.05 }, "บริษัทอินเดียตะวันออกของดัตช์ (VOC) ค.ศ. 1602");
defTech("centralbank", "econ", "ธนาคารกลาง", 1694, 1800, ["jointstock"], { treasury: 0.15, stabT: 3 }, "ธนาคารแห่งอังกฤษ ค.ศ. 1694 ธนาคารแห่งประเทศไทย ค.ศ. 1942");
defTech("digitalmoney", "econ", "เงินดิจิทัลและจ่ายผ่านมือถือ", 2016, 12000, ["internet", "centralbank"], { trade: 0.2, treasury: 0.1 }, "พร้อมเพย์ของไทย ค.ศ. 2016");

/* ---- การทหาร ---- */
defTech("crossbow", "mil", "หน้าไม้", -400, 150, ["bronze"], { mil: 0.12, defense: 0.1 }, "หน้าไม้ไกสำริดของจีนสมัยรณรัฐ ชาวเขาในภูมิภาคใช้หน้าไม้มาช้านาน");
defTech("elephant", "mil", "คล้องช้างและช้างศึก", 100, 130, ["iron"], { mil: 0.25 }, "จับและฝึกช้างใช้ในการรบ");
defTech("gunpowder", "mil", "ดินปืน", 850, 650, ["salt", "alchemy"], { mil: 0.2 }, "นักเล่นแร่จีนค้นพบราว ค.ศ. 850 ต้องใช้ดินประสิว");
defTech("cannon", "mil", "ปืนใหญ่และปืนไฟ", 1350, 1000, ["gunpowder", "blast"], { mil: 0.4, defense: 0.2 }, "ปืนใหญ่เปลี่ยนการตีเมือง กำแพงเก่าต้านไม่ได้");
defTech("rifle", "mil", "ปืนเล็กยาวและกองทัพประจำการ", 1850, 2600, ["cannon", "factory"], { mil: 0.8 }, "ทหารอาชีพมีเครื่องแบบและฝึกตามตำรา");
defTech("tank", "mil", "ปืนกล รถถัง และเครื่องบินรบ", 1916, 4500, ["rifle", "engine_ic"], { mil: 1.2, defense: 0.3 }, "สงครามโลกครั้งที่หนึ่ง");
defTech("nuke", "mil", "อาวุธนิวเคลียร์", 1945, 8000, ["nuclear", "rocket"], { defense: 2, mil: 0.5 }, "ป้องปรามไม่ให้ใครกล้าบุก แต่เพื่อนบ้านหวาดระแวง");
defTech("drone", "mil", "โดรนและสงครามไซเบอร์", 2005, 12000, ["computer", "airplane", "semicon"], { mil: 1.5, defense: 0.5 }, "ราคาถูก แม่นยำ ใช้ได้ทั้งรุกและรับ");
defTech("shield", "mil", "โล่ป้องกันขีปนาวุธจากอวกาศ", 2035, 18000, ["drone", "orbit", "ai"], { defense: 1.5 }, "สกัดขีปนาวุธก่อนถึงเป้า (ยังไม่เกิดขึ้นจริง)");

/* ---- ราชการและกฎหมาย ---- */
defTech("census", "admin", "ทะเบียนครัวเรือนและสำมะโนครัว", 2, 200, ["script"], { centralT: 5, treasury: 0.1, capacity: 0.5 }, "ฮั่นนับคนได้ 57 ล้านคน ค.ศ. 2");
defTech("law", "admin", "กฎหมายลายลักษณ์อักษร", 500, 180, ["script"], { stabT: 6, centralT: 8, coup: 0.8, capacity: 1 }, "จารึกกฎเกณฑ์ไว้ให้ทุกคนรู้");
defTech("bureaucracy", "admin", "กรมกองและขุนนางกินเงินเดือน", -221, 280, ["census"], { capacity: 1.5, centralT: 6, coup: 0.9 }, "ฉินแบ่งเป็นจวิ้นและเซี่ยน มีขุนนางกินเงินเดือนจากส่วนกลาง");
defTech("exam", "admin", "สอบคัดเลือกข้าราชการ", 605, 500, ["bureaucracy", "school"], { capacity: 1, coup: 0.75, centralT: 6 }, "แบบราชวงศ์สุย คัดคนตามความรู้แทนสายเลือด");
defTech("cadastre", "admin", "โฉนดที่ดินและแผนที่รังวัด", 1810, 1800, ["printing", "exam", "math"], { treasury: 0.15, centralT: 4 }, "ทะเบียนที่ดินแบบนโปเลียน สยามออกโฉนดฉบับแรก ค.ศ. 1901");
defTech("statistics", "admin", "สถิติแห่งชาติและงบประมาณแผ่นดิน", 1800, 2000, ["cadastre", "sci_method"], { treasury: 0.1, capacity: 1, stabT: 2 }, "รู้ว่าประเทศมีอะไร ใช้เงินไปกับอะไร");
defTech("welfare", "admin", "รัฐสวัสดิการและประกันสังคม", 1883, 3200, ["statistics"], { stabT: 6, coup: 0.85, cohesionT: 4 }, "ประกันสังคมของบิสมาร์ก ค.ศ. 1883");
defTech("egov", "admin", "รัฐบาลดิจิทัล", 2000, 9500, ["internet", "statistics"], { capacity: 3, centralT: 5, coup: 0.85 }, "ติดต่อราชการผ่านโทรศัพท์ เอสโตเนียทำได้ก่อนใคร");

/* ---- วิทยาศาสตร์และคอมพิวเตอร์ ---- */
defTech("calendar", "sci", "ปฏิทินจันทรคติและดาราศาสตร์", 300, 120, ["paddy"], { agri: 0.05, legitT: 4, know: 0.1 }, "นับเดือนตามดวงจันทร์ กำหนดฤดูทำนาและพิธี");
defTech("alchemy", "sci", "รสายนเวท (เคมีโบราณ)", 400, 320, ["glass", "medicine"], { know: 0.05, epidemic: 0.95 }, "เล่นแร่แปรธาตุในจีน อินเดีย และอาหรับ เป็นรากของเคมีและดินปืน");
defTech("math", "sci", "คณิตศาสตร์และเลขศูนย์", 500, 380, ["calendar", "script"], { know: 0.2 }, "ระบบเลขฐานสิบที่มีศูนย์ของอินเดีย");
defTech("optics", "sci", "เลนส์และกล้องส่องทางไกล", 1608, 1100, ["glass", "math"], { know: 0.1 }, "กล้องส่องทางไกลในฮอลแลนด์ ค.ศ. 1608");
defTech("sci_method", "sci", "วิธีการทางวิทยาศาสตร์", 1620, 1300, ["math", "printing"], { know: 0.6, wisdomT: 6 }, "ตั้งสมมติฐาน ทดลอง และจดบันทึก (เบคอน ค.ศ. 1620)");
defTech("physics", "sci", "ฟิสิกส์ของนิวตัน", 1687, 1500, ["sci_method", "optics"], { know: 0.2 }, "กฎการเคลื่อนที่และแรงโน้มถ่วง ค.ศ. 1687");
defTech("chemistry", "sci", "เคมีสมัยใหม่", 1789, 1700, ["sci_method", "alchemy"], { know: 0.15, agri: 0.05 }, "ลาวัวซิเยร์ ค.ศ. 1789");
defTech("quantum", "sci", "ฟิสิกส์ควอนตัมและปรมาณู", 1925, 4500, ["physics", "electricity"], { know: 0.3 }, "เข้าใจอะตอม นำไปสู่ชิปและพลังงานนิวเคลียร์");
defTech("computer", "sci", "คอมพิวเตอร์", 1945, 6000, ["physics", "electricity", "math"], { know: 0.6, capacity: 1 }, "ENIAC ค.ศ. 1945");
defTech("genetics", "sci", "พันธุศาสตร์และ DNA", 1953, 6000, ["chemistry", "germ"], { know: 0.2 }, "โครงสร้าง DNA ค.ศ. 1953");
defTech("ai", "sci", "ปัญญาประดิษฐ์", 2020, 14000, ["computer", "semicon", "internet"], { know: 1.2, output: 0.2 }, "โมเดลภาษาขนาดใหญ่");
defTech("agi", "sci", "ปัญญาประดิษฐ์ทั่วไป", 2050, 26000, ["ai", "quantum"], { know: 2, output: 0.3 }, "AI ที่คิดได้ทุกเรื่องเท่ามนุษย์หรือเกินกว่า (ยังไม่เกิดขึ้นจริง)");

/* ---- ผังเมืองและสาธารณูปโภค ---- */
defTech("moat", "urban", "เมืองคูน้ำคันดิน", -300, 120, ["iron"], { defense: 0.4, centralT: 6, agri: 0.05 }, "ขุดคูล้อมเมือง ใช้เก็บน้ำและป้องกันศัตรู พบมากในอีสานและภาคกลาง");
defTech("cityplan", "urban", "ผังเมืองตาราง", -500, 200, ["moat"], { popCap: 0.15, epidemic: 0.9, centralT: 2 }, "ผังเมืองของฮิปโปดามัส และเมืองหลวงแบบตารางของจีน");
defTech("brick", "urban", "อิฐและศิลาแลง", 300, 150, ["moat"], { legitT: 5, centralT: 5, defense: 0.15 }, "สร้างศาสนสถานและกำแพงเมืองที่คงทน");
defTech("aqueduct", "urban", "ระบบส่งน้ำและบาราย", -312, 300, ["cityplan"], { popCap: 0.2, growth: 0.05, famine: 0.85 }, "ท่อส่งน้ำโรมัน 312 ปีก่อน ค.ศ. บารายของพระนครเก็บน้ำเลี้ยงเมืองนับแสน");
defTech("concrete", "urban", "คอนกรีตเสริมเหล็กและประปา", 1867, 3000, ["steel", "aqueduct"], { popCap: 0.4, epidemic: 0.85 }, "การประปากรุงเทพฯ ค.ศ. 1914");
defTech("metro", "urban", "รถไฟฟ้าในเมืองและตึกระฟ้า", 1890, 4200, ["concrete", "electricity", "railway"], { popCap: 0.6, trade: 0.1 }, "รถไฟใต้ดินไฟฟ้าลอนดอน ค.ศ. 1890");
defTech("smartcity", "urban", "เมืองอัจฉริยะ", 2015, 13000, ["metro", "internet"], { popCap: 0.5, output: 0.1 }, "จราจร ไฟฟ้า น้ำ คุมด้วยข้อมูล");
defTech("floatcity", "urban", "เมืองลอยน้ำและกำแพงกันทะเล", 2040, 20000, ["smartcity", "nanotech"], { popCap: 0.6, famine: 0.8 }, "รับมือน้ำทะเลหนุนที่จะท่วมที่ราบลุ่มภาคกลาง");

/* ---- ศิลปวัฒนธรรมและสื่อ ---- */
defTech("drum", "culture", "กลองมโหระทึก", -600, 90, ["bronze"], { legitT: 7, cohesionT: 4 }, "กลองสำริดใช้ในพิธีขอฝนและพิธีศพ เป็นเครื่องแสดงฐานะ");
defTech("epic", "culture", "วรรณคดี นาฏศิลป์ และราชสำนัก", 600, 400, ["script"], { legitT: 4, cohesionT: 4 }, "รามเกียรติ์ ระบำ และพิธีราชสำนักที่รับจากอินเดีย");
defTech("folk", "culture", "หมอลำ ลิเก และมหรสพชาวบ้าน", 1600, 900, ["epic"], { cohesionT: 5, cohesionDiverse: 6 }, "ศิลปะของชาวบ้านที่เล่าเรื่องจากหลายชาติพันธุ์");
defTech("newspaper", "culture", "หนังสือพิมพ์", 1605, 1200, ["printing"], { wisdomT: 5, coup: 0.9 }, "ผู้คนรู้ข่าวและวิจารณ์ผู้ปกครองได้ สยามมีหนังสือพิมพ์ ค.ศ. 1844");
defTech("cinema", "culture", "ภาพยนตร์และดนตรีบันทึกเสียง", 1895, 3500, ["electricity"], { cohesionT: 4, trade: 0.05 }, "พี่น้องลูมิแยร์ ค.ศ. 1895");
defTech("tourism", "culture", "อุตสาหกรรมท่องเที่ยว", 1950, 5000, ["jet", "cinema"], { trade: 0.25 }, "นักท่องเที่ยวมาเป็นล้าน รายได้มหาศาลแต่ต้องดูแลเมือง");
defTech("softpower", "culture", "ซอฟต์พาวเวอร์และสตรีมมิ่ง", 2005, 11000, ["internet", "cinema"], { trade: 0.15, cohesionT: 4, cohesionDiverse: 8 }, "ละคร เพลง อาหาร และเกมไปทั่วโลก");

/* ---------- Buildings: one line per domain, one level at a time per region ---------- *
 * lv: [name, tech]; local = per level, this region only; nat = per level, national, weighted by this region's population share.
 * local keys: popCap, growth, dist (multiplier per level), loy, def, trade (points added to the trade target)
 */
DATA.BUILD = {
  farm:    { dom: "agri", name: "นาและชลประทาน", lv: [["นาทดน้ำและคันนา", "paddy"], ["นาดำทดน้ำเข้าแปลง", "irrigation"], ["นาสองฤดูและคลองส่งน้ำ", "rice2"], ["สถานีเกษตรและปุ๋ย", "agrisci"], ["ฟาร์มเครื่องจักรและเขื่อน", "mechfarm"], ["ชลประทานเต็มพื้นที่", "greenrev"], ["ฟาร์มแม่นยำ-ฟาร์มแนวตั้ง", "precag"]], local: { popCap: 0.22 }, nat: { famine: 0.95 } },
  road:    { dom: "land", name: "ถนนและราง", lv: [["ทางเกวียน", "cart"], ["ถนนหลวงและสะพาน", "roads"], ["ทางรถไฟ", "railway"], ["ถนนลาดยาง", "automobile"], ["ทางหลวงสี่เลน", "highway"], ["รถไฟความเร็วสูง", "hsr"], ["ไฮเปอร์ลูป", "maglev"]], local: { dist: 0.9, loy: 1.5, trade: 0.6 } },
  port:    { dom: "sea", name: "ท่าเรือ", coastal: true, lv: [["ท่าเรือชายฝั่ง", "canoe"], ["ท่าเรือมรสุม", "monsoon"], ["อู่ต่อสำเภา", "junk"], ["ท่าเรือข้ามสมุทร", "oceannav"], ["ท่าเรือกลไฟ", "steamship"], ["ท่าเรือน้ำลึก", "container"], ["ท่าเรืออัจฉริยะ", "smartport"]], local: { trade: 2.5, popCap: 0.05 } },
  air:     { dom: "air", name: "ลานบินและสนามบิน", lv: [["ลานจุดบั้งไฟ", "bangfai"], ["สนามบิน", "airplane"], ["ท่าอากาศยานนานาชาติ", "jet"]], local: { trade: 1.5, dist: 0.92, loy: 1 } },
  space:   { dom: "air", name: "ฐานอวกาศ", lv: [["ฐานทดสอบจรวด", "rocket"], ["ฐานปล่อยดาวเทียม", "orbit"], ["ศูนย์อวกาศ", "crewed"], ["ท่าอวกาศจรวดใช้ซ้ำ", "reusable"], ["ศูนย์บัญชาการอาณานิคมดาวอังคาร", "mars"]], local: {}, space: true },
  post:    { dom: "comm", name: "ไปรษณีย์และสื่อสาร", lv: [["ด่านม้าเร็วส่งสาร", "relay"], ["ที่ทำการไปรษณีย์", "postal"], ["สถานีโทรเลข", "telegraph"], ["ชุมสายโทรศัพท์", "telephone"], ["สถานีวิทยุ-โทรทัศน์", "broadcast"], ["สถานีดาวเทียมภาคพื้นดิน", "satcom"], ["โครงข่ายไฟเบอร์", "internet"], ["อินเทอร์เน็ตดาวเทียมทุกหมู่บ้าน", "leo"]], local: { dist: 0.9, loy: 1.5 }, nat: { wisdomT: 1 } },
  health:  { dom: "health", name: "สถานพยาบาล", lv: [["หมอยาประจำชุมชน", "medicine"], ["บ่อน้ำสะอาดและท่อระบาย", "sanitation"], ["อโรคยศาลา", "arogaya"], ["โรงปลูกฝี", "variolation"], ["โรงพยาบาลแผนใหม่", "germ"], ["โรงพยาบาลศูนย์", "antibiotic"], ["ศูนย์การแพทย์จีโนม", "genomics"]], local: { growth: 0.06 }, nat: { epidemic: 0.92, lifespan: 0.6 } },
  school:  { dom: "edu", name: "โรงเรียน", lv: [["สำนักครูประจำหมู่บ้าน", "script"], ["วัด-โรงเรียน", "school"], ["วิทยาลัย", "univ"], ["โรงเรียนประจำตำบล", "massedu"], ["มหาวิทยาลัยวิจัย", "researchuniv"], ["ศูนย์เรียนรู้ออนไลน์", "elearn"], ["ครู AI", "aitutor"]], local: {}, nat: { wisdomT: 2.5, know: 0.05 } },
  industry:{ dom: "industry", name: "โรงงาน", lv: [["เตาหลอมสำริด", "bronze"], ["เตาถลุงเหล็ก", "iron"], ["เตาถลุงสูง", "blast"], ["โรงงานไอน้ำ", "factory"], ["นิคมอุตสาหกรรม", "assembly"], ["โรงงานชิป", "semicon"], ["โรงงานอัตโนมัติ", "automation"], ["โรงงานนาโน", "nanotech"]], local: { growth: -0.01 }, nat: { output: 0.06, mil: 0.03 } },
  power:   { dom: "energy", name: "แหล่งพลังงาน", lv: [["หลุกและกังหันน้ำ", "watermill"], ["เหมืองถ่านหิน", "coal"], ["โรงไฟฟ้า", "grid"], ["โรงไฟฟ้านิวเคลียร์", "nuclear"], ["ฟาร์มโซลาร์และแบตเตอรี่", "solar"], ["โรงไฟฟ้าฟิวชัน", "fusion"]], local: {}, nat: { output: 0.06 } },
  market:  { dom: "econ", name: "ตลาดและการเงิน", lv: [["ตลาดนัด", "measures"], ["ท่าค้าลูกปัด", "beads"], ["โรงกษาปณ์", "coin"], ["ธนาคาร", "banking"], ["ตลาดหลักทรัพย์", "jointstock"], ["ศูนย์การเงินดิจิทัล", "digitalmoney"]], local: { trade: 1.5 }, nat: { treasury: 0.04 } },
  fort:    { dom: "mil", name: "ป้อมและค่ายทหาร", lv: [["คูเมืองคันดิน", "moat"], ["กำแพงอิฐศิลาแลง", "brick"], ["ป้อมปืนใหญ่", "cannon"], ["ค่ายทหารประจำการ", "rifle"], ["ฐานทัพยานเกราะ", "tank"], ["ฐานโดรนป้องกันภัย", "drone"], ["โล่ป้องกันขีปนาวุธ", "shield"]], local: { def: 0.25, loy: 1 } },
  hall:    { dom: "admin", name: "ที่ว่าการ", lv: [["หอกลางเมือง", "law"], ["ที่ว่าการเมือง", "bureaucracy"], ["ศาลากลางและสำนักงานที่ดิน", "cadastre"], ["ศูนย์สวัสดิการ", "welfare"], ["ศูนย์ราชการดิจิทัล", "egov"]], local: { loy: 2, dist: 0.95 }, nat: { centralT: 3 } },
  lab:     { dom: "sci", name: "หอดูดาวและศูนย์วิจัย", lv: [["หอดูดาว", "calendar"], ["หอสมุดใบลาน", "paper"], ["สมาคมวิทยาศาสตร์", "sci_method"], ["ห้องปฏิบัติการเคมี", "chemistry"], ["ศูนย์วิจัยฟิสิกส์", "quantum"], ["ซูเปอร์คอมพิวเตอร์", "computer"], ["ศูนย์วิจัย AI", "ai"]], local: {}, nat: { know: 0.12 } },
  city:    { dom: "urban", name: "ผังเมือง", lv: [["ผังเมืองตาราง", "cityplan"], ["บารายและระบบส่งน้ำ", "aqueduct"], ["ตึกคอนกรีตและประปา", "concrete"], ["รถไฟฟ้าและตึกสูง", "metro"], ["เมืองอัจฉริยะ", "smartcity"], ["เมืองลอยน้ำ-กำแพงทะเล", "floatcity"]], local: { popCap: 0.3, growth: 0.03, trade: 0.8 } },
  shrine:  { dom: "culture", name: "ศาสนสถานและแหล่งวัฒนธรรม", lv: [["หอผีเมือง", null], ["ศาสนสถานอิฐ", "brick"], ["มหาเจดีย์-ปราสาทหิน", "epic"], ["โรงมหรสพ", "folk"], ["หอศิลป์และโรงภาพยนตร์", "cinema"], ["แลนด์มาร์กระดับโลก", "tourism"]], local: { loy: 2 }, nat: { legitT: 1.5, cohesionT: 1 } },
};
/* v1.28: smaller, place-bound works. where(rid) says which regions can take them (ore in the ground, rivers, sea) */
const BLD_ORE = { salt: "เกลือ", iron: "เหล็ก", copper: "ทองแดง", tin: "ดีบุก", gold: "ทอง", gem: "พลอย", jade: "หยก" };
function bldOres(rid) { const g = REG[rid]; return g ? (g.res || []).filter((x) => BLD_ORE[x]) : []; }
Object.assign(DATA.BUILD, {
  mine:    { dom: "industry", name: "เหมืองแร่", where: (rid) => bldOres(rid).length > 0 || ["mountain", "highland"].includes(REG[rid].terrain), whereText: "ต้องมีแร่ในพื้นที่ หรือเป็นเขตภูเขา",
             lv: [["บ่อแร่และเหมืองหาบ", "bronze"], ["เหมืองอุโมงค์", "iron"], ["เหมืองฉีดและเหมืองหลวง", "blast"], ["เหมืองเครื่องจักรไอน้ำ", "steam"], ["เรือขุดและเหมืองไฟฟ้า", "electricity"], ["เหมืองอัตโนมัติ", "automation"]],
             local: { trade: 1.2, growth: -0.01, loy: -0.5 }, nat: { treasury: 0.05, output: 0.02, mil: 0.01 } },
  weir:    { dom: "agri", name: "ฝายและอ่างเก็บน้ำ", where: (rid) => !["island", "desert", "steppe"].includes(REG[rid].terrain), whereText: "ต้องมีลำน้ำ (ไม่ใช่เกาะ ทะเลทราย หรือทุ่งหญ้า)",
             lv: [["ฝายไม้ไผ่ของชาวบ้าน", "paddy"], ["ฝายหินและลำเหมือง", "irrigation"], ["ทำนบและสระเก็บน้ำ", "brick"], ["อ่างเก็บน้ำ", "concrete"], ["เขื่อนอเนกประสงค์", "grid"]],
             local: { popCap: 0.12, growth: 0.02 }, nat: { famine: 0.93 } },
  granary: { dom: "agri", name: "ยุ้งฉาง", lv: [["ยุ้งข้าวกลางหมู่บ้าน", "granary"], ["ฉางหลวงประจำเมือง", "bureaucracy"], ["คลังสำรองอาหาร", "statistics"], ["ไซโลและห้องเย็น", "electricity"]],
             local: { loy: 1 }, nat: { famine: 0.9, stabT: 0.5 } },
  craft:   { dom: "econ", name: "หัตถกรรม", lv: [["หม้อดินและกี่ทอผ้า", "weaving"], ["เตาเผาและโรงลูกปัด", "glass"], ["ช่างหลวงและเครื่องถ้วย", "epic"], ["โรงทอไหมและผ้าพิมพ์", "factory"], ["โอทอปและงานออกแบบ", "softpower"]],
             local: { trade: 1, loy: 0.5 }, nat: { treasury: 0.02, cohesionT: 0.5 } },
  fishery: { dom: "sea", name: "ประมงและนาเกลือ", coastal: true, lv: [["โป๊ะและเรือประมง", "canoe"], ["นาเกลือทะเล", "salt"], ["ท่าปลาและน้ำปลา", "junk"], ["เรือประมงยนต์และห้องเย็น", "engine_ic"], ["ฟาร์มทะเล", "genetics"]],
             local: { popCap: 0.08, trade: 0.8 } },
});
DATA.BUILD_COST = [10, 20, 40, 80, 160, 320, 640, 1100];
DATA.BUILD_YEARS = [3, 5, 6, 8, 8, 6, 5, 4];

/* ---------- Provinces: how each group of regions is governed ---------- */
DATA.ADMIN = {
  muang:    { name: "เมือง", full: "เมือง (เจ้าเมืองท้องถิ่นปกครองกันเอง)", origin: -3000, weight: 1, tax: 0.85, central: 0, loy: 2, loyDiverse: 6, dist: 1,
              desc: "แบบดั้งเดิม คนท้องถิ่นพอใจ แต่ส่วนกลางเก็บภาษีได้น้อยและสั่งการได้ช้า" },
  monthon:  { name: "มณฑล", full: "มณฑล (ข้าหลวงคุมหลายเมือง)", origin: -221, weight: 0.7, tax: 1.0, central: 1.0, loy: 1, loyDiverse: -5, dist: "seat", needs: { central: 20, tech: "census" },
              desc: "รวมหลายเมืองไว้ใต้ข้าหลวงคนเดียว เมืองที่ตั้งมณฑลทำหน้าที่เหมือนเมืองหลวงย่อย เหมาะกับดินแดนไกล (ฉินตั้งจวิ้น 221 ปีก่อน ค.ศ. สยามตั้งมณฑลเทศาภิบาล ค.ศ. 1892)" },
  changwat: { name: "จังหวัด", full: "จังหวัด (ผู้ว่าราชการจากส่วนกลาง)", origin: 1790, weight: 0.75, tax: 1.15, central: 1.4, loy: -1, loyDiverse: -14, dist: 0.75, needs: { central: 30, tech: "bureaucracy" },
              desc: "ส่วนกลางแต่งตั้งผู้ว่าฯ เก็บภาษีได้ดี รวมศูนย์สูง แต่คนต่างวัฒนธรรมจะไม่พอใจ (ฝรั่งเศสตั้งเดปาร์ตม็อง ค.ศ. 1790 สยามใช้คำว่าจังหวัด ค.ศ. 1916)" },
  rat:      { name: "รัฐ", full: "รัฐ (มีสภาและกฎหมายของตนเอง)", origin: 1787, weight: 0.5, tax: 0.75, central: -0.8, loy: 5, loyDiverse: 16, dist: 0.7, needs: { wisdom: 30, tech: "law" },
              desc: "ปกครองตนเองภายใต้รัฐธรรมนูญกลาง เหมาะกับดินแดนที่ภาษาและศาสนาต่างจากเมืองหลวง ภาระการปกครองน้อย แต่ส่วนกลางคุมได้น้อย (สหรัฐอเมริกา ค.ศ. 1787)" },
  special:  { name: "เขตปกครองพิเศษ", full: "เขตปกครองพิเศษ / มหานคร", origin: -500, weight: 0.8, tax: 1.2, central: 0.5, loy: 3, loyDiverse: 4, dist: 0.8, trade: 4, popCap: 0.15, maxRegs: 1,
              desc: "เมืองท่าหรือมหานครที่มีกฎของตัวเอง ค้าขายเก่ง ได้ภาษีสูง ตั้งได้ทีละ 1 พื้นที่ (นครรัฐการค้า ฮ่องกง กรุงเทพมหานคร)" },
};
Object.entries({ muang: "🏘️", monthon: "🏯", changwat: "🏛️", rat: "📜", special: "🌆" }).forEach(([k, ic]) => { if (DATA.ADMIN[k]) DATA.ADMIN[k].icon = ic; }); // v1.26 picker icons
/* How well each province type sits with the national provincial policy (gov.provinces) — added to the dice odds */
DATA.ADMIN_FIT = {
  confed:  { muang: 0.15, monthon: -0.05, changwat: -0.2, rat: 0.1, special: 0 },
  mandala: { muang: 0.05, monthon: 0.15, changwat: -0.1, rat: -0.05, special: 0.05 },
  direct:  { muang: -0.05, monthon: 0.1, changwat: 0.15, rat: -0.15, special: 0.05 },
  federal: { muang: 0.05, monthon: 0, changwat: -0.1, rat: 0.2, special: 0.05 },
};

/* ---------- Eras (game speed per period) ---------- */
DATA.ERAS = [
  { from: -99999, to: -1000, name: "ยุคหินใหม่ตอนปลาย", step: 5 },
  { from: -1000, to: -500, name: "ยุคสำริด", step: 4 },
  { from: -500, to: 1, name: "ยุคเหล็ก", step: 3 },
  { from: 1, to: 550, name: "ยุครัฐแรกเริ่ม (ฟูนาน)", step: 2 },
  { from: 550, to: 1000, name: "ยุคทวารวดี-เจนละ", step: 2 },
  { from: 1000, to: 1500, name: "ยุคอาณาจักรใหญ่", step: 2 },
  { from: 1500, to: 1800, name: "ยุคการค้าทางทะเล", step: 1 },
  { from: 1800, to: 1945, name: "ยุคอุตสาหกรรมและอาณานิคม", step: 1 },
  { from: 1945, to: 2030, name: "ยุคสมัยใหม่", step: 1 },
  { from: 2030, to: 99999, name: "ยุคอนาคต", step: 1 },
];
DATA.END_FINAL = 2100;

/* ---------- Future shop: items that are real techs now grant the tech itself ---------- */
(function patchFuture() {
  const grant = { f_paper: "paper", f_zero: "math", f_blast: "blast", f_compass: "junk", f_print: "printing", f_sci: "sci_method", f_vaccine: "vaccine", f_census: "census", f_exam: "exam" };
  DATA.FUTURE.forEach((f) => { if (grant[f.id]) { f.grantTech = grant[f.id]; delete f.mods; delete f.needs; f.desc = f.desc.replace(/ต้องมีตัวอักษรก่อน/, "").trim() + " · ได้วิทยาการนี้ทันที"; } });
  const add = [
    ["f_steam", "เครื่องจักรไอน้ำของวัตต์", 1769, 10, 20, "steam", "แบบเครื่องจักรไอน้ำที่ใช้งานได้จริง"],
    ["f_electric", "บันทึกการทดลองไฟฟ้าของฟาราเดย์", 1831, 10, 18, "electricity", "การเหนี่ยวนำแม่เหล็กไฟฟ้า จุดเริ่มของมอเตอร์และเครื่องกำเนิดไฟฟ้า"],
    ["f_rail", "แบบรถจักรไอน้ำ", 1825, 12, 20, "railway", "รถจักรและรางเหล็ก"],
    ["f_germ", "ตำราเชื้อโรคของปาสเตอร์", 1860, 9, 15, "germ", "ล้างมือ ต้มเครื่องมือ แยกคนป่วย"],
    ["f_penicillin", "เพนิซิลลิน", 1928, 10, 12, "antibiotic", "เชื้อราที่ฆ่าแบคทีเรีย"],
    ["f_haber", "กระบวนการฮาเบอร์ (ปุ๋ยไนโตรเจน)", 1909, 10, 14, "agrisci", "ดึงไนโตรเจนจากอากาศมาทำปุ๋ย"],
    ["f_rocket", "สมุดบันทึกจรวดของก็อดดาร์ด", 1926, 14, 25, "rocket", "จรวดเชื้อเพลิงเหลว ต่อยอดจากบั้งไฟได้ทันที"],
    ["f_transistor", "ทรานซิสเตอร์", 1947, 16, 25, "semicon", "สวิตช์ไฟฟ้าขนาดจิ๋ว รากของคอมพิวเตอร์ทุกเครื่อง"],
  ];
  add.forEach(([id, name, real, tp, shock, tech, desc]) => DATA.FUTURE.push({ id, cat: "พิมพ์เขียวจากตะวันตก", name, real, tp, shock, desc: desc + " · ได้วิทยาการนี้ทันที", grantTech: tech }));
})();

/* ---------- Quests about development ---------- */
DATA.QUESTS.push(
  { id: "q_doms", name: "ครบทุกด้าน", desc: "มีวิทยาการอย่างน้อย 1 อย่างในทุก 15 ด้าน", tp: 3 },
  { id: "q_provinces", name: "จัดระเบียบหัวเมือง", desc: "มีเขตปกครองแบบมณฑล จังหวัด รัฐ หรือเขตพิเศษ 3 เขตขึ้นไป", tp: 3 },
  { id: "q_build30", name: "บ้านเมืองเจริญ", desc: "สิ่งก่อสร้างรวมทุกพื้นที่ถึง 30 ระดับ", tp: 4 },
  { id: "q_printEarly", name: "การพิมพ์ก่อนปี้เซิง", desc: "มีการพิมพ์ก่อน ค.ศ. 1040", tp: 5 },
  { id: "q_steamEarly", name: "ไอน้ำก่อนอังกฤษ", desc: "มีเครื่องจักรไอน้ำก่อน ค.ศ. 1700", tp: 6 },
  { id: "q_railEarly", name: "รถไฟก่อนโลก", desc: "มีรถไฟก่อน ค.ศ. 1825", tp: 6 },
  { id: "q_orbitEarly", name: "ดาวเทียมก่อนสปุตนิก", desc: "ส่งดาวเทียมขึ้นวงโคจรก่อน ค.ศ. 1957", tp: 8 },
  { id: "q_moonEarly", name: "เหยียบดวงจันทร์ก่อนอะพอลโล", desc: "ส่งคนไปดวงจันทร์ก่อน ค.ศ. 1969", tp: 8 },
  { id: "q_mars", name: "ขวัญบนดาวอังคาร", desc: "ตั้งอาณานิคมบนดาวอังคาร", tp: 10 },
  { id: "q_uhc", name: "รักษาฟรีทุกคน", desc: "มีหลักประกันสุขภาพถ้วนหน้าก่อน ค.ศ. 2002", tp: 5 },
  { id: "q_lead5", name: "นำหน้าโลก", desc: "ล้ำหน้าโลกพร้อมกัน 5 ด้าน", tp: 8 },
);
