/* whatami.kr 만세력 엔진 (saju.js)
 *
 * 생년월일시 → 사주팔자(년·월·일·시주), 오행 분포, 십신, 띠, 음력 날짜.
 * 쓰는 곳: saju.html, reply.html, profile.html, xray.html (window.Saju)
 *
 * 계산 방식
 *  - 절기: 태양 겉보기 황경(Meeus 25장 저정밀식, 오차 약 ±15분)이 315°+30°k 가 되는 순간.
 *    년주는 입춘, 월주는 12절(節)이 들어오는 '시각' 기준이에요 (날짜 근사 아님).
 *  - 일주: 율리우스 적일(JDN) 60갑자 순환. 1900-01-01 = 甲戌일.
 *  - 시주: 서울 경도(127°E) 지방평균시 기준. 자시(23~01시)부터 날이 바뀌어요(자시 일변경).
 *  - 한국 표준시 변천: 1954-03-21~1961-08-09는 UTC+8:30, 그 밖은 UTC+9.
 *    서머타임(1948~51, 1955~60, 1987~88) 기간에 입력한 시계 시각은 1시간 빼서 계산해요.
 *  - 음력: 합삭(Meeus 49장)과 중기로 계산하는 한국 음력(한국 시각 기준, 중기 없는 달이 윤달).
 *    1901~2099년.
 *
 * 풀이(해석)는 재미로 보는 콘텐츠예요. 이 파일은 '계산'만 정확하게 해요.
 */
(function (root) {
  'use strict';

  var STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
  var STEMS_KO = ['갑', '을', '병', '정', '무', '기', '경', '신', '임', '계'];
  var BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
  var BRANCHES_KO = ['자', '축', '인', '묘', '진', '사', '오', '미', '신', '유', '술', '해'];
  var ZODIAC = ['쥐', '소', '호랑이', '토끼', '용', '뱀', '말', '양', '원숭이', '닭', '개', '돼지'];
  var STEM_EL = ['목', '목', '화', '화', '토', '토', '금', '금', '수', '수'];
  var BRANCH_EL = ['수', '토', '목', '목', '토', '화', '화', '토', '금', '금', '토', '수'];
  /* 지지 정기(본기): 子癸 丑己 寅甲 卯乙 辰戊 巳丙 午丁 未己 申庚 酉辛 戌戊 亥壬 */
  var BRANCH_MAIN_STEM = [9, 5, 0, 1, 4, 2, 3, 5, 6, 7, 4, 8];
  var ELEMENTS = ['목', '화', '토', '금', '수'];
  var GEN = { 목: '화', 화: '토', 토: '금', 금: '수', 수: '목' };   /* 상생 */
  var CTRL = { 목: '토', 토: '수', 수: '화', 화: '금', 금: '목' };  /* 상극 */
  /* 12절(節): 월지가 바뀌는 절기. 황경 → 월지 */
  var JIE = [
    { lon: 285, name: '소한', branch: 1 }, { lon: 315, name: '입춘', branch: 2 },
    { lon: 345, name: '경칩', branch: 3 }, { lon: 15, name: '청명', branch: 4 },
    { lon: 45, name: '입하', branch: 5 }, { lon: 75, name: '망종', branch: 6 },
    { lon: 105, name: '소서', branch: 7 }, { lon: 135, name: '입추', branch: 8 },
    { lon: 165, name: '백로', branch: 9 }, { lon: 195, name: '한로', branch: 10 },
    { lon: 225, name: '입동', branch: 11 }, { lon: 255, name: '대설', branch: 0 }
  ];
  var SEOUL_LON = 126.98;
  var DEG = Math.PI / 180;

  function mod(a, n) { return ((a % n) + n) % n; }
  function norm360(x) { return mod(x, 360); }

  /* ---------- 날짜 ↔ 율리우스일 ---------- */
  function jdn(y, m, d) {
    var a = Math.floor((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3;
    return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
  }
  /* JDN(정수) → 양력 {y,m,d} */
  function jdnToDate(n) {
    var a = n + 32044, b = Math.floor((4 * a + 3) / 146097), c = a - Math.floor(146097 * b / 4);
    var d = Math.floor((4 * c + 3) / 1461), e = c - Math.floor(1461 * d / 4), m = Math.floor((5 * e + 2) / 153);
    return { y: 100 * b + d - 4800 + Math.floor(m / 10), m: m + 3 - 12 * Math.floor(m / 10), d: e - Math.floor((153 * m + 2) / 5) + 1 };
  }
  /* 율리우스일(실수, UT) → 그 순간 offsetHours 시간대 시계의 {y,m,d,h,mi} */
  function jdToParts(jd, offsetHours) {
    var t = jd + 0.5 + (offsetHours || 0) / 24;
    var totalMin = Math.round(t * 1440);
    var day = Math.floor(totalMin / 1440), mins = totalMin - day * 1440;
    var dt = jdnToDate(day);
    return { y: dt.y, m: dt.m, d: dt.d, h: Math.floor(mins / 60), mi: mins % 60 };
  }
  /* 시계 시각(해당 시간대) → 율리우스일(UT) */
  function partsToJd(y, m, d, h, mi, offsetHours) {
    return jdn(y, m, d) - 0.5 + ((h || 0) + (mi || 0) / 60 - (offsetHours || 0)) / 24;
  }

  /* ---------- 한국 표준시 / 서머타임 ---------- */
  var DST = [ /* [시작, 끝) 양력 yyyymmdd, 시계 +1시간 */
    [19480601, 19480913], [19490403, 19490911], [19500401, 19500910], [19510506, 19510909],
    [19550505, 19550909], [19560520, 19560930], [19570505, 19570922], [19580504, 19580921],
    [19590503, 19590920], [19600501, 19600918], [19870510, 19871011], [19880508, 19881009]
  ];
  function ymdNum(y, m, d) { return y * 10000 + m * 100 + d; }
  function stdOffset(y, m, d) {
    var n = ymdNum(y, m, d);
    return (n >= 19540321 && n < 19610810) ? 8.5 : 9;
  }
  function clockOffset(y, m, d) {
    var n = ymdNum(y, m, d), off = stdOffset(y, m, d);
    for (var i = 0; i < DST.length; i++) if (n >= DST[i][0] && n < DST[i][1]) return { off: off + 1, dst: true };
    return { off: off, dst: false };
  }

  /* ---------- 태양 황경 (Meeus 25장) ---------- */
  function sunLongitude(jd) {
    var T = (jd - 2451545.0) / 36525;
    var L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T;
    var M = 357.52911 + 35999.05029 * T - 0.0001537 * T * T;
    var C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(M * DEG) +
      (0.019993 - 0.000101 * T) * Math.sin(2 * M * DEG) + 0.000289 * Math.sin(3 * M * DEG);
    var omega = 125.04 - 1934.136 * T;
    return norm360(L0 + C - 0.00569 - 0.00478 * Math.sin(omega * DEG));
  }
  /* 황경이 target°가 되는 순간(UT 율리우스일). guess 근처에서 찾아요. */
  function solarTermJd(target, guess) {
    var jd = guess;
    for (var i = 0; i < 10; i++) {
      var diff = norm360(target - sunLongitude(jd) + 180) - 180;
      jd += diff * 365.2422 / 360;
      if (Math.abs(diff) < 1e-7) break;
    }
    return jd;
  }
  /* y년(양력) 안에 있는 황경 lon° 절기의 순간. 소한(285)·입춘(315)·경칩(345)은 1~3월 */
  function termOfYear(y, lon) {
    var guess = partsToJd(y, 3, 21, 0, 0, 0) + norm360(lon) * 365.2422 / 360;
    if (lon >= 285) guess -= 365.2422;
    return solarTermJd(lon, guess);
  }

  /* ---------- 합삭 (Meeus 49장, 행성 보정항 생략: 오차 1분 안팎) ---------- */
  function newMoonJd(k) {
    var T = k / 1236.85, T2 = T * T, T3 = T2 * T, T4 = T3 * T;
    var jde = 2451550.09766 + 29.530588861 * k + 0.00015437 * T2 - 0.000000150 * T3 + 0.00000000073 * T4;
    var E = 1 - 0.002516 * T - 0.0000074 * T2;
    var M = (2.5534 + 29.10535670 * k - 0.0000014 * T2 - 0.00000011 * T3) * DEG;
    var Mp = (201.5643 + 385.81693528 * k + 0.0107582 * T2 + 0.00001238 * T3 - 0.000000058 * T4) * DEG;
    var F = (160.7108 + 390.67050284 * k - 0.0016118 * T2 - 0.00000227 * T3 + 0.000000011 * T4) * DEG;
    var Om = (124.7746 - 1.56375588 * k + 0.0020672 * T2 + 0.00000215 * T3) * DEG;
    var s = Math.sin;
    jde += -0.40720 * s(Mp) + 0.17241 * E * s(M) + 0.01608 * s(2 * Mp) + 0.01039 * s(2 * F) +
      0.00739 * E * s(Mp - M) - 0.00514 * E * s(Mp + M) + 0.00208 * E * E * s(2 * M) -
      0.00111 * s(Mp - 2 * F) - 0.00057 * s(Mp + 2 * F) + 0.00056 * E * s(2 * Mp + M) -
      0.00042 * s(3 * Mp) + 0.00042 * E * s(M + 2 * F) + 0.00038 * E * s(M - 2 * F) -
      0.00024 * E * s(2 * Mp - M) - 0.00017 * s(Om) - 0.00007 * s(Mp + 2 * M) +
      0.00004 * s(2 * Mp - 2 * F) + 0.00004 * s(3 * M) + 0.00003 * s(Mp + M - 2 * F) +
      0.00003 * s(2 * Mp + 2 * F) - 0.00003 * s(Mp + M + 2 * F) + 0.00003 * s(Mp - M + 2 * F) -
      0.00002 * s(Mp - M - 2 * F) - 0.00002 * s(3 * Mp + M) + 0.00002 * s(4 * Mp);
    return jde - 69 / 86400; /* TT → UT (ΔT 근사) */
  }
  /* 그 순간이 한국 시계로 며칠인지 → JDN */
  function kstDayNumber(jd) {
    var p = jdToParts(jd, 9);
    var off = stdOffset(p.y, p.m, p.d);
    if (off !== 9) p = jdToParts(jd, off);
    return jdn(p.y, p.m, p.d);
  }
  function kNear(jd) { return Math.round((jd - 2451550.09766) / 29.530588861); }

  /* 동지(270°)가 든 달 = 11월. 그 해 동지 달부터 다음 동지 달 직전까지 달 목록 */
  var lunarCache = {};
  function lunarMonthsFrom(winterYear) {
    if (lunarCache[winterYear]) return lunarCache[winterYear];
    var ws1 = kstDayNumber(termOfYear(winterYear, 270));
    var ws2 = kstDayNumber(termOfYear(winterYear + 1, 270));
    var k = kNear(termOfYear(winterYear, 270));
    while (kstDayNumber(newMoonJd(k)) > ws1) k--;
    while (kstDayNumber(newMoonJd(k + 1)) <= ws1) k++;
    var starts = [];
    for (var i = 0; i < 15; i++) starts.push(kstDayNumber(newMoonJd(k + i)));
    var n = 0; /* 동지 달 ~ 다음 동지 달 직전 달 수 (12 또는 13) */
    while (starts[n + 1] <= ws2) n++;
    var months = [], leapUsed = (n !== 13), num = 11;
    for (var j = 0; j < n; j++) {
      var isLeap = false;
      if (!leapUsed && j > 0 && !hasZhongqi(starts[j], starts[j + 1])) { isLeap = true; leapUsed = true; }
      if (j > 0 && !isLeap) num = num % 12 + 1;
      months.push({ start: starts[j], end: starts[j + 1], month: num, leap: isLeap });
    }
    lunarCache[winterYear] = months;
    return months;
  }
  /* [startDay, endDay) 안에 중기(황경 30°의 배수) 순간이 있는지 (한국 날짜 기준) */
  function hasZhongqi(startDay, endDay) {
    var jdStart = startDay - 0.5 - 9 / 24;
    var l1 = sunLongitude(jdStart);
    var target = norm360(Math.ceil(l1 / 30) * 30);
    var t = solarTermJd(target, jdStart + norm360(target - l1) * 365.2422 / 360);
    var dn = kstDayNumber(t);
    return dn >= startDay && dn < endDay;
  }
  function lunarYearOf(winterYear, mo, idx) {
    return (mo.month >= 11 && idx < 3) ? winterYear : winterYear + 1;
  }
  /* 양력 → 음력 */
  function solarToLunar(y, m, d) {
    var day = jdn(y, m, d);
    for (var wy = y - 1; wy <= y; wy++) {
      var list = lunarMonthsFrom(wy);
      for (var i = 0; i < list.length; i++) {
        var mo = list[i];
        if (day >= mo.start && day < mo.end) {
          return { y: lunarYearOf(wy, mo, i), m: mo.month, d: day - mo.start + 1, leap: mo.leap, days: mo.end - mo.start };
        }
      }
    }
    return null;
  }
  /* 음력 → 양력. leap=true 면 윤달. 없는 날짜면 null */
  function lunarToSolar(ly, lm, ld, leap) {
    for (var wy = ly - 1; wy <= ly; wy++) {
      var list = lunarMonthsFrom(wy);
      for (var i = 0; i < list.length; i++) {
        var mo = list[i];
        if (lunarYearOf(wy, mo, i) === ly && mo.month === lm && !!mo.leap === !!leap) {
          if (ld < 1 || ld > mo.end - mo.start) return null;
          return jdnToDate(mo.start + ld - 1);
        }
      }
    }
    return null;
  }

  /* ---------- 사주팔자 ---------- */
  function pillar(stem, branch) {
    return {
      stem: stem, branch: branch,
      hanja: STEMS[stem] + BRANCHES[branch], ko: STEMS_KO[stem] + BRANCHES_KO[branch],
      stemEl: STEM_EL[stem], branchEl: BRANCH_EL[branch]
    };
  }
  function mother(el) { for (var k in GEN) if (GEN[k] === el) return k; return ''; }

  /* opts: {y,m,d, h?, mi?, calendar:'solar'|'lunar', leap?} */
  function compute(opts) {
    var y = +opts.y, m = +opts.m, d = +opts.d;
    var solar = { y: y, m: m, d: d };
    if (opts.calendar === 'lunar') {
      solar = lunarToSolar(y, m, d, !!opts.leap);
      if (!solar) return { error: opts.leap ? '그 해에는 그 달 윤달이 없어요' : '없는 음력 날짜예요 (그 달은 29일까지일 수 있어요)' };
    }
    var check = new Date(solar.y, solar.m - 1, solar.d);
    if (check.getFullYear() !== solar.y || check.getMonth() !== solar.m - 1 || check.getDate() !== solar.d) {
      return { error: '날짜를 다시 확인해 주세요' };
    }
    if (solar.y < 1901 || solar.y > 2099) return { error: '1901년~2099년 사이만 계산할 수 있어요' };
    var hasTime = opts.h !== null && opts.h !== undefined && opts.h !== '' && !isNaN(+opts.h);
    var h = hasTime ? +opts.h : 12, mi = hasTime ? (+opts.mi || 0) : 0;
    var co = clockOffset(solar.y, solar.m, solar.d);
    var birthJd = partsToJd(solar.y, solar.m, solar.d, h, mi, co.off);

    /* 년주: 입춘 '순간' 기준 */
    var ipchun = termOfYear(solar.y, 315);
    var sajuYear = birthJd >= ipchun ? solar.y : solar.y - 1;
    var yp = pillar(mod(sajuYear - 4, 10), mod(sajuYear - 4, 12));

    /* 월주: 태어난 순간 직전에 들어온 '절' */
    var best = null;
    for (var yy = solar.y - 1; yy <= solar.y; yy++) {
      for (var i = 0; i < JIE.length; i++) {
        var tj = termOfYear(yy, JIE[i].lon);
        if (tj <= birthJd && (!best || tj > best.jd)) best = { jd: tj, jie: JIE[i] };
      }
    }
    var mBranch = best.jie.branch;
    var mp = pillar(mod([2, 4, 6, 8, 0][yp.stem % 5] + mod(mBranch - 2, 12), 10), mBranch);

    /* 일주·시주: 서울 지방평균시, 자시(23시)부터 다음 날 */
    var lmt = jdToParts(birthJd, SEOUL_LON / 15);
    var dayNum = jdn(lmt.y, lmt.m, lmt.d);
    var lmtHour = lmt.h + lmt.mi / 60;
    if (!hasTime) dayNum = jdn(solar.y, solar.m, solar.d); /* 시간 모르면 그날 일진 */
    else if (lmtHour >= 23) dayNum += 1;
    var dp = pillar(mod(dayNum + 9, 10), mod(dayNum + 1, 12));
    var hp = null;
    if (hasTime) {
      var hb = Math.floor(mod(lmtHour + 1, 24) / 2);
      hp = pillar(mod([0, 2, 4, 6, 8][dp.stem % 5] + hb, 10), hb);
    }

    /* 오행 분포 (천간 + 지지, 시주 모르면 6글자) */
    var count = { 목: 0, 화: 0, 토: 0, 금: 0, 수: 0 };
    [yp, mp, dp, hp].forEach(function (p) { if (p) { count[p.stemEl]++; count[p.branchEl]++; } });
    var total = hasTime ? 8 : 6;
    var dm = dp.stem, dmEl = STEM_EL[dm];
    /* 신강/신약 간이 판정: 나를 돕는 기운(비겁+인성) 비율 + 월지 득령 */
    var support = count[dmEl] + count[mother(dmEl)];
    var monthHelp = (BRANCH_EL[mBranch] === dmEl || BRANCH_EL[mBranch] === mother(dmEl)) ? 1 : 0;
    var score = (support + monthHelp) / (total + 1);
    var strength = score >= 0.55 ? '신강' : score <= 0.35 ? '신약' : '중화';
    var maxN = Math.max.apply(null, ELEMENTS.map(function (e) { return count[e]; }));

    return {
      input: { calendar: opts.calendar === 'lunar' ? 'lunar' : 'solar', y: y, m: m, d: d, leap: !!opts.leap, hasTime: hasTime, h: hasTime ? h : null, mi: hasTime ? mi : null },
      solar: solar,
      lunar: solarToLunar(solar.y, solar.m, solar.d),
      dst: co.dst,
      pillars: { year: yp, month: mp, day: dp, hour: hp },
      dayMaster: { stem: dm, hanja: STEMS[dm], ko: STEMS_KO[dm], element: dmEl, yang: dm % 2 === 0 },
      zodiac: ZODIAC[yp.branch],
      elements: count,
      strength: strength,
      strong: ELEMENTS.filter(function (e) { return count[e] === maxN; }),
      missing: ELEMENTS.filter(function (e) { return count[e] === 0; }),
      monthTerm: best.jie.name,
      /* 시간을 모르는데 절입일(±1일)에 태어났으면 년·월주가 바뀔 수 있어요 */
      nearTermBoundary: !hasTime && (Math.abs(birthJd - best.jd) < 1 || Math.abs(birthJd - ipchun) < 1)
    };
  }

  /* 십신: 일간(dm) 기준으로 다른 천간(stem)이 무엇인지 */
  var TEN = {
    same: ['비견', '겁재'], output: ['식신', '상관'], wealth: ['편재', '정재'],
    officer: ['편관', '정관'], resource: ['편인', '정인']
  };
  function tenGod(dm, stem) {
    var a = STEM_EL[dm], b = STEM_EL[stem], samePol = (dm % 2) === (stem % 2);
    var g = a === b ? 'same' : GEN[a] === b ? 'output' : CTRL[a] === b ? 'wealth' : CTRL[b] === a ? 'officer' : 'resource';
    return { group: g, name: TEN[g][samePol ? 0 : 1] };
  }
  function tenGodOfBranch(dm, branch) { return tenGod(dm, BRANCH_MAIN_STEM[branch]); }

  /* 오늘(한국 날짜)의 일진 */
  function todayPillar(date) {
    var now = date || new Date();
    var p = jdToParts(now.getTime() / 86400000 + 2440587.5, 9);
    var n = jdn(p.y, p.m, p.d);
    var pl = pillar(mod(n + 9, 10), mod(n + 1, 12));
    pl.date = { y: p.y, m: p.m, d: p.d };
    return pl;
  }
  /* 두 오행 관계: same | gen(a가 b를 생) | genBy | ctrl(a가 b를 극) | ctrlBy */
  function relation(a, b) {
    if (a === b) return 'same';
    if (GEN[a] === b) return 'gen';
    if (GEN[b] === a) return 'genBy';
    if (CTRL[a] === b) return 'ctrl';
    return 'ctrlBy';
  }
  /* "1995-03-14" 같은 문자열 → 일간 오행 (reply.html 호환) */
  function elementFromBirth(str) {
    var s = String(str || '').replace(/[^0-9]/g, '');
    if (s.length !== 8) return '';
    var r = compute({ y: +s.slice(0, 4), m: +s.slice(4, 6), d: +s.slice(6, 8) });
    return r.error ? '' : r.dayMaster.element;
  }
  /* AI·공유용 한 줄 요약 */
  function summary(r) {
    if (!r || r.error) return '';
    var P = r.pillars;
    return '년 ' + P.year.ko + '(' + P.year.hanja + ') 월 ' + P.month.ko + '(' + P.month.hanja + ') 일 ' + P.day.ko + '(' + P.day.hanja + ')' +
      (P.hour ? ' 시 ' + P.hour.ko + '(' + P.hour.hanja + ')' : ' 시 모름') +
      ' / 일간 ' + r.dayMaster.ko + '(' + r.dayMaster.element + ') ' + r.strength +
      ' / 오행 목' + r.elements.목 + ' 화' + r.elements.화 + ' 토' + r.elements.토 + ' 금' + r.elements.금 + ' 수' + r.elements.수;
  }

  root.Saju = {
    compute: compute, solarToLunar: solarToLunar, lunarToSolar: lunarToSolar,
    tenGod: tenGod, tenGodOfBranch: tenGodOfBranch, todayPillar: todayPillar,
    relation: relation, elementFromBirth: elementFromBirth, summary: summary,
    termOfYear: termOfYear, jdToParts: jdToParts,
    STEMS: STEMS, STEMS_KO: STEMS_KO, BRANCHES: BRANCHES, BRANCHES_KO: BRANCHES_KO,
    STEM_EL: STEM_EL, BRANCH_EL: BRANCH_EL, ELEMENTS: ELEMENTS, GEN: GEN, CTRL: CTRL, ZODIAC: ZODIAC
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Saju;
})(typeof window !== 'undefined' ? window : globalThis);
