const S = require(process.argv[2] || require("path").join(__dirname, "..", "..", "saju.js"));
let fail = 0;
const eq = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) fail++; console.log((ok ? 'ok  ' : 'FAIL') + ' ' + name + ' → ' + JSON.stringify(got) + (ok ? '' : '  (want ' + JSON.stringify(want) + ')')); };
const fmt = p => `${p.y}-${String(p.m).padStart(2,'0')}-${String(p.d).padStart(2,'0')} ${String(p.h).padStart(2,'0')}:${String(p.mi).padStart(2,'0')}`;
// 1) 절기 시각 (KST)
[[2024,315,'2024-02-04 17:27'],[2025,315,'2025-02-03 23:10'],[2026,315,'2026-02-04 05:02'],[2024,270,'2024-12-21 18:21']].forEach(([y,l,w]) => {
  const got = fmt(S.jdToParts(S.termOfYear(y,l), 9)); const dm = Math.abs((new Date(got.replace(' ','T')) - new Date(w.replace(' ','T')))/60000);
  console.log((dm <= 20 ? 'ok  ' : 'FAIL') + ` 절기 ${y} ${l}° → ${got} (기준 ${w}, 차이 ${dm}분)`); if (dm > 20) fail++;
});
// 2) 설날·추석 (음력→양력)
const seol = {1997:'1997-02-08',2015:'2015-02-19',2016:'2016-02-08',2017:'2017-01-28',2018:'2018-02-16',2019:'2019-02-05',2020:'2020-01-25',2021:'2021-02-12',2022:'2022-02-01',2023:'2023-01-22',2024:'2024-02-10',2025:'2025-01-29',2026:'2026-02-17',2027:'2027-02-07'};
const d2 = o => o ? `${o.y}-${String(o.m).padStart(2,'0')}-${String(o.d).padStart(2,'0')}` : null;
for (const y in seol) eq('설날 ' + y, d2(S.lunarToSolar(+y,1,1,false)), seol[y]);
const chu = {2021:'2021-09-21',2022:'2022-09-10',2023:'2023-09-29',2024:'2024-09-17',2025:'2025-10-06',2026:'2026-09-25'};
for (const y in chu) eq('추석 ' + y, d2(S.lunarToSolar(+y,8,15,false)), chu[y]);
// 3) 윤달
const leaps = {1984:10,1987:6,1990:5,1993:3,1995:8,1998:5,2001:4,2004:2,2006:7,2009:5,2012:3,2014:9,2017:5,2020:4,2023:2,2025:6,2028:5};
for (const y in leaps) { let found = []; for (let m=1;m<=12;m++) if (S.lunarToSolar(+y,m,1,true)) found.push(m); eq('윤달 ' + y, found, [leaps[y]]); }
// 4) 양력→음력 왕복
let rt = 0; for (let n=0;n<4000;n++){ const dt=new Date(Date.UTC(1950,0,1)+n*86400000*9.7|0); const y=dt.getUTCFullYear(),m=dt.getUTCMonth()+1,d=dt.getUTCDate(); const l=S.solarToLunar(y,m,d); const b=S.lunarToSolar(l.y,l.m,l.d,l.leap); if(d2(b)!==d2({y,m,d})) rt++; } eq('양↔음 왕복 4000건 불일치', rt, 0);
// 5) 사주 기둥
const pk = r => [r.pillars.year.hanja, r.pillars.month.hanja, r.pillars.day.hanja, r.pillars.hour ? r.pillars.hour.hanja : null];
eq('1994-11-09 10:30', pk(S.compute({y:1994,m:11,d:9,h:10,mi:30})), ['甲戌','乙亥','己亥','己巳']);
eq('2000-01-01', pk(S.compute({y:2000,m:1,d:1})), ['己卯','丙子','戊午',null]);
eq('1900기준 2026-12-05 일진', S.todayPillar(new Date('2026-12-05T03:00:00Z')).hanja, S.compute({y:2026,m:12,d:5}).pillars.day.hanja);
// 입춘 직전/직후 (2024-02-04 17:27 KST)
eq('2024-02-04 17:00 년주', S.compute({y:2024,m:2,d:4,h:17,mi:0}).pillars.year.hanja, '癸卯');
eq('2024-02-04 18:00 년주', S.compute({y:2024,m:2,d:4,h:18,mi:0}).pillars.year.hanja, '甲辰');
eq('2024-02-04 18:00 월주', S.compute({y:2024,m:2,d:4,h:18,mi:0}).pillars.month.hanja, '丙寅');
// 자시 일변경: 23:40 KST → LMT 23:08 → 다음 날 일주
const a = S.compute({y:2024,m:3,d:10,h:23,mi:40}), b = S.compute({y:2024,m:3,d:11,h:1,mi:0});
eq('23:40 생은 다음 날 일주', a.pillars.day.hanja, b.pillars.day.hanja);
eq('23:40 생 시주 지지 子', a.pillars.hour.hanja.slice(1), '子');
// 서머타임 1988-07-01 12:00(서머타임 시계) = 표준 11:00 → LMT 10:28 → 巳시
eq('1988 서머타임 시주 지지', S.compute({y:1988,m:7,d:1,h:12,mi:0}).pillars.hour.hanja.slice(1), '巳');
// 음력 입력
eq('음력 1990-05-10 → 양력', d2(S.compute({y:1990,m:5,d:10,calendar:'lunar'}).solar), d2(S.lunarToSolar(1990,5,10,false)));
eq('없는 윤달 에러', !!S.compute({y:2024,m:3,d:1,calendar:'lunar',leap:true}).error, true);
const r = S.compute({y:1995,m:3,d:14,h:8,mi:0}); console.log('예시', S.summary(r), r.zodiac + '띠', r.lunar);
console.log(fail ? `\n${fail} FAIL` : '\nALL OK');
