/* whatami.kr · 테스트 공통 「내 명식으로 본 ○○」 (2026-12-06)
   - 질문형 테스트 결과 아래에 붙는 만세력 풀이예요. 질문 결과는 그대로 두고, 생년월일을 넣으면
     saju.js(Saju.compute)로 년·월·일·시주를 계산해서 그 근거로 테스트 주제에 맞는 풀이를 보여줘요.
   - 근거: 일간 기준 십신(지지는 본기), 오행 분포, 일지(배우자 자리), 올해 세운·이번 달 월운·오늘 일진,
     두 사람이면 일지 육합·충·원진·삼합(반합)과 천간합.
   - 생년월일은 이 화면에서 계산만 하고 저장하거나 주소에 넣지 않아요.
   - 쓰는 법: <div data-ms-topic="reunion"></div> 를 두고 saju.js 다음에 이 파일을 불러요. */
(function(){
  'use strict';
  var S = window.Saju;
  if(!S) return;

  /* ---------- 기본 표 ---------- */
  var ELS = ['목','화','토','금','수'];
  var EL_HANJA = {목:'木', 화:'火', 토:'土', 금:'金', 수:'水'};
  var GROUPS = ['same','output','wealth','officer','resource'];
  var GROUP_KO = {same:'비겁', output:'식상', wealth:'재성', officer:'관성', resource:'인성'};
  var GROUP_FULL = {same:'비견·겁재', output:'식신·상관', wealth:'편재·정재', officer:'편관·정관', resource:'편인·정인'};
  var GROUP_DESC = {
    same:'나와 같은 오행 — 내 기준·자존심·친구',
    output:'내가 생하는 오행 — 말·표현·재주·실행',
    wealth:'내가 극하는 오행 — 현실 감각·돈·결과물',
    officer:'나를 극하는 오행 — 규칙·책임·평판',
    resource:'나를 생하는 오행 — 생각·공부·보살핌'
  };
  var WONJIN = [[0,7],[1,6],[2,9],[3,8],[4,11],[5,10]];
  var SAMHAP = [[8,0,4,'수'],[11,3,7,'목'],[2,6,10,'화'],[5,9,1,'금']];
  var STEM_HAP_EL = ['토','금','수','목','화']; /* 甲己 乙庚 丙辛 丁壬 戊癸 */

  /* 일간 10개: 타고난 결 */
  var STEM_TRAIT = [
    '큰 나무예요. 한번 정한 방향으로 곧게 자라려는 사람이라, 시작이 빠르고 자존심이 세요. 꺾이는 건 싫어하지만 기댈 사람에게는 그늘이 돼 줘요.',
    '꽃과 덩굴이에요. 부드럽게 휘어도 끝내 자리를 찾아가는 사람이에요. 분위기를 읽고 맞추는 데 빠르고, 혼자보다 함께일 때 더 잘 자라요.',
    '한낮의 태양이에요. 숨기는 게 서툴고 감정이 얼굴에 다 나와요. 사람을 환하게 만드는 힘이 있는 대신, 식을 때도 빨라요.',
    '촛불이에요. 겉은 조용한데 속은 뜨거워요. 가까운 사람 몇 명을 오래 따뜻하게 지키고, 섬세한 만큼 상처도 오래 기억해요.',
    '큰 산이에요. 잘 안 움직이고, 그래서 믿음직해요. 결정이 느린 대신 한번 정하면 흔들리지 않아요.',
    '기름진 논밭이에요. 받아들이고 키워 내는 사람이에요. 남을 챙기다 내 몫을 놓치기 쉬워서, 가끔은 내 밭부터 돌봐야 해요.',
    '바위와 쇠예요. 말이 짧고 판단이 빨라요. 아닌 건 아니라고 끊어 내는 힘이 있어서, 의리 있고 결단력 있다는 말을 들어요.',
    '반짝이는 보석이에요. 깔끔하고 기준이 높아요. 예민한 만큼 감각이 좋고, 대충 하는 걸 못 견뎌요.',
    '큰 바다예요. 생각이 넓고 깊어서 웬만한 일은 품고 가요. 자유로운 만큼 매이는 걸 싫어해요.',
    '봄비와 이슬이에요. 조용히 스며들어 사람을 적셔요. 눈치가 빠르고 상상력이 풍부한데, 속마음은 잘 안 보여요.'
  ];
  /* 십신 그룹이 많을 때 / 없을 때 */
  var GROUP_MANY = {
    same:'내 기준이 단단해요. 남 말에 쉽게 안 흔들리는 대신, 고집으로 보일 때가 있어요.',
    output:'생각이 말과 행동으로 바로 나와요. 표현력이 좋고, 가만히 있으면 답답해해요.',
    wealth:'현실 감각이 좋아요. 손에 잡히는 결과를 좋아하고, 계산이 빨라요.',
    officer:'책임감이 강하고 선을 잘 지켜요. 대신 남의 평가에 쉽게 긴장해요.',
    resource:'생각이 깊고 배우는 걸 좋아해요. 시작 전에 충분히 이해해야 움직여요.'
  };
  var GROUP_NONE = {
    same:'비겁이 없어서 내 기준보다 상대 기준에 맞추기 쉬워요. 혼자 버티기보다 내 편을 곁에 두는 게 힘이 돼요.',
    output:'식상이 없어서 마음을 말로 꺼내는 데 시간이 걸려요. 속으로 정리가 끝나야 입이 열려요.',
    wealth:'재성이 없어서 돈·결과보다 의미를 먼저 봐요. 숫자 관리는 일부러 습관으로 만들어야 해요.',
    officer:'관성이 없어서 틀에 매이는 걸 답답해해요. 자유로운 대신 마감은 남이 정해 줄 때 잘 지켜요.',
    resource:'인성이 없어서 배우기보다 부딪히며 익혀요. 안정감도 남한테 받기보다 스스로 만들려고 해요.'
  };
  /* 오행이 많을 때 / 없을 때 */
  var EL_MANY = {
    목:'목(木)이 많아 시작하는 힘과 고집이 같이 세요.',
    화:'화(火)가 많아 열정적이고 표현이 커요. 대신 빨리 달아오르고 빨리 지쳐요.',
    토:'토(土)가 많아 묵직하고 신중해요. 변화보다 안정을 고르는 편이에요.',
    금:'금(金)이 많아 판단이 빠르고 맺고 끊는 게 분명해요.',
    수:'수(水)가 많아 생각이 많고 감수성이 깊어요.'
  };
  var EL_NONE = {
    목:'목(木)이 없어서 새로 시작하는 일에 발동이 늦게 걸려요.',
    화:'화(火)가 없어서 감정을 겉으로 크게 드러내지 않아요.',
    토:'토(土)가 없어서 한자리에 오래 머무는 게 답답할 수 있어요.',
    금:'금(金)이 없어서 거절하고 끊어 내는 게 어려워요.',
    수:'수(水)가 없어서 생각보다 몸이 먼저 움직여요.'
  };
  /* 일지(배우자 자리) 십신 → 연애 방식 */
  var DAY_LOVE = {
    비견:'연인을 친구처럼 대등하게 대해요. 기대기보다 나란히 걷고 싶어 해요.',
    겁재:'좋아하면 지기 싫은 마음도 같이 커져요. 밀당보다 직진이고, 질투가 빨리 와요.',
    식신:'챙겨 주고 먹이면서 마음을 표현해요. 편하고 다정한 연애를 좋아해요.',
    상관:'마음이 말로 바로 나와요. 서운한 것도 바로 말해서 상대가 놀랄 때가 있어요.',
    편재:'연애에서도 재미와 새로운 경험을 찾아요. 사람한테 넓게 열려 있어요.',
    정재:'연애를 차곡차곡 쌓는 편이에요. 약속·기념일·생활 리듬을 중요하게 봐요.',
    편관:'강한 사람에게 끌리고, 연애가 시작되면 긴장감도 같이 와요.',
    정관:'연애에도 예의와 선이 중요해요. 믿을 만한 사람인지 오래 지켜보고 마음을 열어요.',
    편인:'마음을 쉽게 다 보여주지 않아요. 혼자 생각할 시간이 있어야 다시 다가가요.',
    정인:'보살핌을 주고받는 연애를 원해요. 따뜻하게 받아줄 때 마음이 열려요.'
  };
  /* 일지 십신 → 결혼을 보는 눈 */
  var DAY_MARRY = {
    비견:'결혼해도 각자의 생활이 있는 대등한 관계를 원해요. 결혼을 서두르기보다 본인 페이스를 지켜요.',
    겁재:'결정은 빠른데 주도권을 쥐고 싶어 해요. 확신이 오면 밀어붙이는 쪽이에요.',
    식신:'같이 먹고 쉬는 편안한 생활을 그려요. 집이 편해야 결혼을 생각해요.',
    상관:'틀에 맞춘 결혼보다 자기 방식의 결혼을 원해요. 형식보다 대화가 통하는지가 먼저예요.',
    편재:'자유롭고 넓게 사는 걸 좋아해서 한 사람에게 정착하는 데 시간이 걸려요.',
    정재:'생활과 책임을 먼저 생각해요. 준비가 됐다고 느낄 때 결혼 이야기를 꺼내요.',
    편관:'책임감이 무겁게 들어와요. 결혼을 쉽게 말하지 않지만, 말하면 진지해요.',
    정관:'결혼을 반듯한 약속으로 봐요. 가족·평판까지 생각하고, 순서를 지키려 해요.',
    편인:'결혼에 대해 생각이 많아요. 확신이 서기 전까지는 말을 아껴요.',
    정인:'안정과 보살핌이 있는 가정을 원해요. 마음이 편한 사람에게 정착해요.'
  };
  /* 세운·월운 천간 십신 → 그 해·그 달의 흐름 */
  var TEN_FLOW = {
    비견:'내 힘이 세지는 흐름이에요. 혼자 밀고 나가기 좋고, 비슷한 사람이 곁에 모여요.',
    겁재:'경쟁이 붙는 흐름이에요. 내 몫을 지키는 감각이 필요해요.',
    식신:'하고 싶은 걸 하게 되는 흐름이에요. 표현하고 즐기는 일이 늘어요.',
    상관:'말과 재주가 튀는 흐름이에요. 새로 시도하기엔 좋고, 윗사람과 부딪히기도 쉬워요.',
    편재:'판이 커지는 흐름이에요. 사람과 기회가 넓게 들어와요.',
    정재:'차곡차곡 쌓는 흐름이에요. 꾸준히 한 만큼 남아요.',
    편관:'책임과 압박이 오는 흐름이에요. 버틴 만큼 자리가 생겨요.',
    정관:'자리와 평판이 정리되는 흐름이에요. 공식적인 일이 잘 풀려요.',
    편인:'생각이 깊어지는 흐름이에요. 새 공부나 방향 전환을 고민하게 돼요.',
    정인:'도움을 받는 흐름이에요. 배우고 자격을 챙기기 좋아요.'
  };
  /* 오늘 일진 천간 십신 → 오늘 한 줄 */
  var TEN_TODAY = {
    비견:'나랑 결이 같은 사람이 눈에 들어오는 날. 혼자 끙끙대던 일은 친구한테 털어놓으면 풀려요.',
    겁재:'괜히 승부욕이 올라오는 날. 돈 나갈 일과 말다툼은 한 박자 늦춰요.',
    식신:'말과 손끝이 잘 풀리는 날. 맛있는 거 먹고, 하고 싶던 말은 부드럽게 꺼내 봐요.',
    상관:'아이디어는 반짝이는데 말이 날카로워지기 쉬운 날. 보내기 전에 한 번만 다시 읽어요.',
    편재:'발이 넓어지는 날. 뜻밖의 제안이나 연락이 오면 가볍게 받아 봐요.',
    정재:'차곡차곡 쌓이는 날. 미뤄 둔 정리를 하면 마음까지 가벼워져요.',
    편관:'책임이 몰리는 날. 다 잘하려 하지 말고 꼭 해야 할 한 가지만 끝내요.',
    정관:'약속과 예의가 빛나는 날. 단정하게 건넨 한마디가 좋은 인상으로 남아요.',
    편인:'생각이 깊어지는 날. 혼자 있을 때 좋은 답이 나와요. 결론은 내일 내려도 돼요.',
    정인:'도움을 받는 날. 부탁하기 미안했던 일, 오늘은 편하게 물어봐요.'
  };

  /* ---------- 글자·조사 도우미 ---------- */
  function esc(s){ return String(s).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
  function hasBatchim(w){
    var c = String(w).charCodeAt(String(w).length - 1);
    if(c < 0xAC00 || c > 0xD7A3) return false;
    return (c - 0xAC00) % 28 !== 0;
  }
  function josa(w, a, b){ return w + (hasBatchim(w) ? a : b); }
  function stemLabel(s){ return S.STEMS[s] + '(' + S.STEMS_KO[s] + ')'; }
  function branchLabel(b){ return S.BRANCHES[b] + '(' + S.BRANCHES_KO[b] + ')'; }
  function pairOf(x, y){ var a = Math.min(x, y), b = Math.max(x, y); return S.BRANCHES[a] + S.BRANCHES[b]; }

  function branchRel(x, y){
    if(x === y) return {k:'same'};
    if((x + y) % 12 === 1) return {k:'hap'};
    if(Math.abs(x - y) === 6) return {k:'chung'};
    for(var i = 0; i < WONJIN.length; i++){
      var w = WONJIN[i];
      if((w[0] === x && w[1] === y) || (w[0] === y && w[1] === x)) return {k:'wonjin'};
    }
    for(var j = 0; j < SAMHAP.length; j++){
      var g = SAMHAP[j];
      if(g.indexOf(x) >= 0 && g.indexOf(y) >= 0) return {k:'banhap', el:g[3], name:S.BRANCHES[g[0]] + S.BRANCHES[g[1]] + S.BRANCHES[g[2]]};
    }
    return {k:'none'};
  }
  function relName(rel, x, y){
    var p = x === y ? S.BRANCHES[x] + S.BRANCHES[y] : pairOf(x, y);
    if(rel.k === 'same') return p + ' 같은 글자';
    if(rel.k === 'hap') return p + ' 육합';
    if(rel.k === 'chung') return p + ' 충';
    if(rel.k === 'wonjin') return p + ' 원진';
    if(rel.k === 'banhap') return p + ' 반합(' + rel.name + ' ' + rel.el + '국)';
    return p + ' 합·충 없음';
  }

  /* ---------- 계산 ---------- */
  function features(r){
    var P = r.pillars, dm = r.dayMaster.stem;
    var pos = [['년간', P.year.stem, 's'], ['년지', P.year.branch, 'b'], ['월간', P.month.stem, 's'], ['월지', P.month.branch, 'b'], ['일지', P.day.branch, 'b']];
    if(P.hour){ pos.push(['시간', P.hour.stem, 's']); pos.push(['시지', P.hour.branch, 'b']); }
    var cnt = {}, where = {};
    GROUPS.forEach(function(g){ cnt[g] = 0; where[g] = []; });
    pos.forEach(function(p){
      var tg = p[2] === 's' ? S.tenGod(dm, p[1]) : S.tenGodOfBranch(dm, p[1]);
      cnt[tg.group]++;
      where[tg.group].push(p[0] + ' ' + (p[2] === 's' ? S.STEMS[p[1]] : S.BRANCHES[p[1]]) + '(' + tg.name + ')');
    });
    return {
      r: r, dm: dm, dmEl: r.dayMaster.element, dayBranch: P.day.branch,
      dayTG: S.tenGodOfBranch(dm, P.day.branch), cnt: cnt, where: where, n: pos.length
    };
  }
  /* 지금(한국 시간) 세운·월운·일진 */
  function nowPillars(){
    var td = S.todayPillar(new Date());
    var c = S.compute({y: td.date.y, m: td.date.m, d: td.date.d, h: 12, mi: 0, calendar: 'solar'});
    return {year: c.pillars.year, month: c.pillars.month, day: td, date: td.date};
  }
  function flowOf(f, p){
    return {p: p, stemTG: S.tenGod(f.dm, p.stem), branchTG: S.tenGodOfBranch(f.dm, p.branch), rel: branchRel(p.branch, f.dayBranch)};
  }

  /* ---------- 문장 조각 ---------- */
  function countLine(f, g){
    var n = f.cnt[g];
    return GROUP_KO[g] + '(' + GROUP_FULL[g] + ') ' + n + '개' + (n ? ' — ' + f.where[g].join(', ') : '');
  }
  function bucket(n){ return n === 0 ? 0 : n <= 2 ? 1 : 2; }
  function loveGroup(gender){ return gender === 'm' ? 'wealth' : 'officer'; }
  function brJ(b, a1, a2){ var ko = S.BRANCHES_KO[b]; return S.BRANCHES[b] + '(' + ko + ')' + (hasBatchim(ko) ? a1 : a2); }
  /* 흐름(세운 등) 지지 fb 와 일지 db 의 관계를 한 문장으로. when: '올해', place: '내 연애 자리' */
  function relDayLine(rel, fb, db, when, place){
    var head = when + ' 들어오는 ' + brJ(fb, '은', '는') + ' ' + place + ' ' + brJ(db, '과', '와') + ' ';
    return head + {
      hap:'육합이에요. 사람이 붙고, 관계가 한 걸음 가까워지기 쉬운 때예요.',
      chung:'충이에요. 이사·이직·관계 정리처럼 자리가 바뀌는 일이 생기기 쉬워요.',
      wonjin:'원진이에요. 별거 아닌 말에 서운함이 쌓이기 쉬우니 말투를 아껴요.',
      banhap:'반합(' + rel.el + '국)이에요. 같은 쪽으로 기운이 모여서 마음 맞는 사람을 만나기 쉬워요.',
      same:'같은 글자예요. 익숙한 패턴이 반복되기 쉬워요.',
      none:'합도 충도 없어요. 큰 출렁임 없이 지금 흐름이 이어져요.'
    }[rel.k];
  }
  function subj(w){ return w === '나' ? '내가' : josa(w, '이', '가'); }
  function pairLines(a, b, la, lb){
    /* a, b: features. la, lb: '나', '그 사람' */
    var out = [];
    var rel = S.relation(a.dmEl, b.dmEl);
    var A = la, B = lb;
    var el = '일간 ' + stemLabel(a.dm) + ' ' + a.dmEl + ' · ' + stemLabel(b.dm) + ' ' + b.dmEl;
    var t;
    if(rel === 'same') t = '두 사람 일간이 같은 ' + a.dmEl + ' 기운이에요. 생각하는 방식이 비슷해서 말이 잘 통하는데, 둘 다 물러서지 않을 때가 있어요.';
    else if(rel === 'gen') t = subj(A) + ' ' + josa(B, '을', '를') + ' 생해 주는 관계(' + a.dmEl + '생' + b.dmEl + ')예요. ' + subj(A) + ' 챙기고 맞춰 주는 쪽이 되기 쉬워요.';
    else if(rel === 'genBy') t = subj(B) + ' ' + josa(A, '을', '를') + ' 생해 주는 관계(' + b.dmEl + '생' + a.dmEl + ')예요. ' + subj(B) + ' 챙겨 주는 쪽이 되기 쉬워요.';
    else if(rel === 'ctrl') t = subj(A) + ' ' + josa(B, '을', '를') + ' 극하는 관계(' + a.dmEl + '극' + b.dmEl + ')예요. ' + subj(A) + ' 이끌거나 정리하는 쪽이 되고, ' + josa(B, '은', '는') + ' 가끔 눌린다고 느낄 수 있어요.';
    else t = subj(B) + ' ' + josa(A, '을', '를') + ' 극하는 관계(' + b.dmEl + '극' + a.dmEl + ')예요. ' + subj(B) + ' 주도하는 쪽이 되기 쉬워요.';
    var hap = Math.abs(a.dm - b.dm) === 5;
    if(hap) t += ' 게다가 ' + S.STEMS[Math.min(a.dm, b.dm)] + S.STEMS[Math.max(a.dm, b.dm)] + ' 천간합(' + STEM_HAP_EL[Math.min(a.dm, b.dm)] + ')이라 서로 끌리는 힘이 있어요.';
    out.push({t: t, basis: el + (hap ? ' · 천간합' : '')});
    var br = branchRel(a.dayBranch, b.dayBranch);
    var bt = {
      same:'일지가 같은 글자라 생활 리듬과 바라는 게 닮았어요. 편한 만큼 서로의 단점도 잘 보여요.',
      hap:'일지가 육합이에요. 배우자 자리끼리 묶이는 관계라 떨어져 있어도 다시 끌어당기는 힘이 있어요.',
      chung:'일지가 충이에요. 처음엔 확 끌리는데, 가까워지면 생활 방식이 부딪혀요. 거리를 조절해야 오래가요.',
      wonjin:'일지가 원진이에요. 미운 정이 드는 관계예요. 서운함을 그날그날 풀지 않으면 쌓여요.',
      banhap:'일지가 반합이에요. 둘이 같은 쪽을 보고 움직일 때 힘이 나요.',
      none:'일지끼리 합도 충도 없어요. 큰 끌림도 큰 충돌도 없어서, 관계는 두 사람이 만들기 나름이에요.'
    }[br.k];
    out.push({t: bt, basis: '일지 ' + relName(br, a.dayBranch, b.dayBranch)});
    return out;
  }

  /* ---------- 공통 섹션 ---------- */
  function flowSection(f, now, title, groupLine){
    var y = flowOf(f, now.year), m = flowOf(f, now.month);
    var p = '올해 ' + now.year.ko + '년(' + now.year.hanja + ', 입춘 기준)은 나에게 ' + josa(y.stemTG.name, '이', '가') + ' 들어오는 해예요. ' + TEN_FLOW[y.stemTG.name];
    if(groupLine && groupLine[y.stemTG.group]) p += ' ' + groupLine[y.stemTG.group];
    p += ' 이번 달 ' + m.p.ko + '월(' + m.p.hanja + ')은 ' + m.stemTG.name + '의 달이에요.';
    return {h: title || '올해와 이번 달 흐름', p: p, basis: '세운 ' + now.year.hanja + ' 천간 ' + S.STEMS[now.year.stem] + ' = ' + y.stemTG.name + ' · 월운 ' + now.month.hanja + ' 천간 ' + S.STEMS[now.month.stem] + ' = ' + m.stemTG.name};
  }
  function traitSection(f){
    return {h: '타고난 결 — 일간 ' + stemLabel(f.dm), p: STEM_TRAIT[f.dm], basis: '일간 ' + stemLabel(f.dm) + ' ' + f.dmEl + (f.r.dayMaster.yang ? ' · 양' : ' · 음')};
  }
  function groupSection(f, title){
    var max = 0;
    GROUPS.forEach(function(g){ if(f.cnt[g] > max) max = f.cnt[g]; });
    var many = GROUPS.filter(function(g){ return f.cnt[g] === max && max >= 2; });
    var none = GROUPS.filter(function(g){ return f.cnt[g] === 0; });
    var p = [];
    many.forEach(function(g){ p.push(GROUP_KO[g] + ' ' + f.cnt[g] + '개: ' + GROUP_MANY[g]); });
    none.forEach(function(g){ p.push(GROUP_NONE[g]); });
    if(!p.length) p.push('다섯 기운이 고르게 한두 개씩 있어요. 한쪽으로 치우치지 않아서 상황에 맞춰 쓰는 힘이 좋아요.');
    return {h: title || '많은 기운, 없는 기운', p: p.join(' '), basis: GROUPS.map(function(g){ return GROUP_KO[g] + ' ' + f.cnt[g]; }).join(' · ') + ' (' + f.n + '글자 중)'};
  }
  function elementSection(f){
    var e = f.r.elements, p = [];
    var max = Math.max.apply(null, ELS.map(function(k){ return e[k]; }));
    ELS.forEach(function(k){ if(e[k] === max && max >= 3) p.push(EL_MANY[k]); });
    ELS.forEach(function(k){ if(e[k] === 0) p.push(EL_NONE[k]); });
    if(!p.length) p.push('오행이 한쪽으로 크게 몰리지 않았어요. 기분이 오르내려도 금방 제자리로 돌아오는 편이에요.');
    return {h: '오행 분포로 본 성격', p: p.join(' '), basis: ELS.map(function(k){ return k + e[k]; }).join(' · ')};
  }
  function dayLoveSection(f, who){
    var nm = f.dayTG.name;
    return {h: (who || '내') + ' 연애 자리 — 일지 ' + branchLabel(f.dayBranch), p: DAY_LOVE[nm], basis: '일지(배우자 자리) ' + S.BRANCHES[f.dayBranch] + ' = 일간 ' + S.STEMS[f.dm] + ' 기준 ' + nm};
  }
  function loveSection(f, gender, who){
    var g = loveGroup(gender), n = f.cnt[g];
    var role = gender === 'm' ? '남자에게 재성(편재·정재)은 여자·연애 상대' : '여자에게 관성(편관·정관)은 남자·연애 상대';
    var t = [
      '연애 상대를 뜻하는 기운이 명식에 드러나 있지 않아요. 인연이 없다는 뜻이 아니라, 누가 와 주길 기다리기보다 먼저 움직여야 시작되는 타입이에요.',
      '연애 기운이 적당히 자리 잡고 있어요. 억지로 찾지 않아도 생활 속에서 자연스럽게 사람이 들어와요.',
      '연애 기운이 많은 명식이에요. 사람이 잘 붙는 대신, 한 사람을 고르는 데 오래 걸리거나 마음이 여러 갈래로 흔들려요.'
    ][bucket(n)];
    return {h: (who ? who + ' ' : '') + '연애 기운', p: t, basis: role + ' · ' + countLine(f, g)};
  }
  function lovePeriodSection(f, now, gender, who){
    var g = loveGroup(gender), y = flowOf(f, now.year), m = flowOf(f, now.month);
    var parts = [];
    var yIn = y.stemTG.group === g || y.branchTG.group === g, mIn = m.stemTG.group === g || m.branchTG.group === g;
    if(yIn) parts.push('올해 ' + now.year.hanja + '년에 연애 상대를 뜻하는 ' + GROUP_KO[g] + ' 기운이 들어와요. 새로운 사람을 만나거나, 있던 관계가 진지해지기 쉬운 해예요.');
    else parts.push('올해 ' + now.year.hanja + '년에는 ' + GROUP_KO[g] + ' 기운이 직접 들어오지 않아요. 연애보다 다른 일이 먼저 바쁜 해라, 인연은 생활 반경 안에서 찾는 게 빨라요.');
    parts.push(mIn ? '이번 달 ' + now.month.hanja + '월에는 ' + GROUP_KO[g] + ' 기운이 들어와서 연락이나 만남이 생기기 쉬워요.' : '이번 달 ' + now.month.hanja + '월은 연애 기운보다 ' + m.stemTG.name + ' 기운이 앞서요.');
    parts.push(relDayLine(y.rel, now.year.branch, f.dayBranch, '올해', (who || '내') + ' 연애 자리'));
    return {h: '올해·이번 달 연애 흐름', p: parts.join(' '),
      basis: '세운 ' + now.year.hanja + ' = ' + y.stemTG.name + '·' + y.branchTG.name + ' · 월운 ' + now.month.hanja + ' = ' + m.stemTG.name + '·' + m.branchTG.name + ' · 세운 지지와 일지 ' + relName(y.rel, now.year.branch, f.dayBranch)};
  }
  function pairSection(a, b, la, lb, title){
    var ls = pairLines(a, b, la, lb);
    return {h: title || '두 사람 명식', p: ls.map(function(x){ return x.t; }).join(' '), basis: ls.map(function(x){ return x.basis; }).join(' · ')};
  }
  function groupBucketSection(f, g, title, lines){
    return {h: title, p: lines[bucket(f.cnt[g])], basis: countLine(f, g)};
  }

  /* ---------- 테스트별 풀이 ---------- */
  /* ctx: {me, them, gender, now} → [{h, p, basis}] */
  var TOPICS = {
    mbti: {
      title: '명식으로 본 내 성향', subject: 'me',
      intro: 'MBTI는 내 답으로 본 결과고, 이건 태어난 날의 간지로 본 결과예요. 둘이 다르게 나오면 타고난 결과 지금의 내가 다른 거라 이상한 게 아니에요.',
      build: function(c){ return [traitSection(c.me), groupSection(c.me), flowSection(c.me, c.now)]; }
    },
    blood: {
      title: '혈액형 말고, 명식으로 본 내 성격', subject: 'me',
      intro: '혈액형은 사주와 상관없는 기준이라, 여기서는 태어난 날의 간지로 성격을 따로 봐요.',
      build: function(c){ return [traitSection(c.me), elementSection(c.me), groupSection(c.me)]; }
    },
    attachment: {
      title: '명식으로 본 내 연애 애착', subject: 'me',
      intro: '연애에서 기대는 방식은 일지(배우자 자리)와 나를 채우는 기운(인성), 내 기준(비겁)으로 봐요.',
      build: function(c){
        var f = c.me, r = f.cnt.resource, s = f.cnt.same, y = flowOf(f, c.now.year);
        var t = [
          '인성이 없어서 안정감을 남한테 받기보다 스스로 만들려고 해요. 연락이 뜸해지면 불안을 혼자 삼키는 쪽이라, 괜찮은 척이 길어지기 전에 한 번은 말로 꺼내야 해요.',
          '인성이 적당히 있어서 기댈 땐 기대고 혼자 설 땐 혼자 서요. 상대가 바빠도 크게 흔들리지 않는 편이에요.',
          '인성이 많아서 보살핌 받는 데 익숙해요. 표현과 연락이 줄면 남보다 빨리 허전해져요. 원하는 걸 구체적으로 말해 주는 게 서로 편해요.'
        ][bucket(r)];
        t += ' ' + [
          '비겁이 없어서 내 기준보다 상대에 맞추기 쉬워요. 맞추다 지치기 전에 내 선을 먼저 정해 두세요.',
          '비겁이 적당해서 맞춰 주면서도 내 생활은 지켜요.',
          '비겁이 많아서 내 공간이 꼭 필요해요. 너무 붙어 있으면 숨이 막혀서 거리를 두는데, 상대는 그걸 식었다고 오해할 수 있어요.'
        ][bucket(s)];
        return [
          dayLoveSection(f),
          {h: '안정감은 어디서 채우나', p: t, basis: countLine(f, 'resource') + ' · ' + countLine(f, 'same')},
          {h: '올해 연애 자리에 들어오는 기운', p: relDayLine(y.rel, c.now.year.branch, f.dayBranch, '올해', '내 연애 자리') + ' 올해 천간은 ' + josa(y.stemTG.name, '이라', '라') + ' ' + TEN_FLOW[y.stemTG.name], basis: '세운 ' + c.now.year.hanja + ' = ' + y.stemTG.name + ' · 세운 지지와 일지 ' + relName(y.rel, c.now.year.branch, f.dayBranch)}
        ];
      }
    },
    crush: {
      title: '명식으로 본 내 짝사랑', subject: 'me', gender: true, partner: 'optional',
      intro: '내 연애 기운과 올해 흐름을 보고, 그 사람 생년월일을 알면 두 사람 일지 관계까지 봐요.',
      build: function(c){
        var out = [loveSection(c.me, c.gender), dayLoveSection(c.me), lovePeriodSection(c.me, c.now, c.gender)];
        if(c.them) out.push(pairSection(c.me, c.them, '나', '그 사람', '나와 그 사람'));
        return out;
      }
    },
    dating: {
      title: '그 사람 명식으로 본 연애 생각', subject: 'them', partner: 'optional',
      intro: '그 사람 생년월일로 연애 기운(남자에게는 재성)과 연애 자리(일지), 올해 흐름을 봐요. 내 생년월일까지 넣으면 두 사람 관계도 봐요.',
      build: function(c){
        var out = [loveSection(c.them, 'm', '그 사람'), dayLoveSection(c.them, '그 사람'), lovePeriodSection(c.them, c.now, 'm', '그 사람')];
        if(c.me) out.push(pairSection(c.me, c.them, '나', '그 사람', '나와 그 사람'));
        return out;
      }
    },
    marriage: {
      title: '그 사람 명식으로 본 결혼 생각', subject: 'them', partner: 'optional',
      intro: '결혼은 일지(배우자 자리)와 남자에게 아내 자리인 재성, 올해 세운이 배우자 자리를 건드리는지로 봐요.',
      build: function(c){
        var f = c.them, y = flowOf(f, c.now.year);
        var out = [{h: '그 사람 배우자 자리 — 일지 ' + branchLabel(f.dayBranch), p: DAY_MARRY[f.dayTG.name], basis: '일지 ' + S.BRANCHES[f.dayBranch] + ' = 일간 ' + S.STEMS[f.dm] + ' 기준 ' + f.dayTG.name}];
        var hasJ = f.where.wealth.some(function(x){ return x.indexOf('정재') >= 0; });
        var t = ['재성이 명식에 없어요. 결혼을 해야 할 숙제로 보기보다 때가 되면 하는 일로 봐요. 먼저 꺼내기보다 상대가 판을 깔아 줄 때 움직여요.',
                 '재성이 자리 잡고 있어요. 생활을 같이 꾸릴 사람을 현실적으로 따져 보는 편이에요.',
                 '재성이 많아요. 이성 인연이 많은 대신 한 사람으로 정하는 데 시간이 걸려요.'][bucket(f.cnt.wealth)];
        if(hasJ) t += ' 정재가 있어서 한번 책임지기로 하면 생활을 꾸리는 데 성실해요.';
        out.push({h: '아내 자리(재성)', p: t, basis: '남자에게 재성 = 아내·연인 · ' + countLine(f, 'wealth')});
        var yl = relDayLine(y.rel, c.now.year.branch, f.dayBranch, '올해', '그 사람 배우자 자리');
        if(y.stemTG.group === 'wealth' || y.branchTG.group === 'wealth') yl += ' 올해는 재성도 들어와서 이성·결혼 이야기가 늘기 쉬운 해예요.';
        out.push({h: '올해 결혼 흐름', p: yl, basis: '세운 ' + c.now.year.hanja + ' = ' + y.stemTG.name + '·' + y.branchTG.name + ' · 세운 지지와 일지 ' + relName(y.rel, c.now.year.branch, f.dayBranch)});
        if(c.me) out.push(pairSection(c.me, c.them, '나', '그 사람', '나와 그 사람'));
        return out;
      }
    },
    reunion: {
      title: '명식으로 본 재회 흐름', subject: 'me', gender: true, partner: 'optional',
      intro: '그 사람 생년월일을 알면 두 사람 일지가 서로 끌어당기는지(합) 밀어내는지(충)부터 봐요. 올해·이번 달 흐름이 내 연애 자리를 건드리는지도 같이 봐요.',
      build: function(c){
        var out = [];
        if(c.them) out.push(pairSection(c.me, c.them, '나', '그 사람', '두 사람이 끌리고 부딪히는 자리'));
        out.push(dayLoveSection(c.me));
        out.push(lovePeriodSection(c.me, c.now, c.gender));
        if(c.them){
          var ty = flowOf(c.them, c.now.year);
          out.push({h: '올해 그 사람 쪽 흐름', p: relDayLine(ty.rel, c.now.year.branch, c.them.dayBranch, '올해', '그 사람 연애 자리'), basis: '세운 지지 ' + S.BRANCHES[c.now.year.branch] + ' · 그 사람 일지 ' + S.BRANCHES[c.them.dayBranch] + ' → ' + relName(ty.rel, c.now.year.branch, c.them.dayBranch)});
        }
        return out;
      }
    },
    gaslighting: {
      title: '명식으로 본 내가 흔들리는 지점', subject: 'me',
      intro: '남의 말에 휘둘리는지는 내 기준(비겁), 평가·압박을 받는 자리(관성), 남의 설명을 받아들이는 힘(인성)으로 봐요.',
      build: function(c){
        var f = c.me;
        var a = groupBucketSection(f, 'same', '내 기준의 힘', [
          '비겁이 없어서 내 기준이 약하게 잡혀 있어요. "네가 예민한 거야" 같은 말에 내 느낌을 먼저 의심하기 쉬워요.',
          '비겁이 적당해서 내 느낌을 믿는 힘이 있어요. 다만 지칠 때는 상대 말이 맞나 싶어 흔들려요.',
          '비겁이 많아서 쉽게 안 넘어가요. 대신 한번 믿은 사람에게는 이상한 신호가 와도 오래 버티는 편이에요.']);
        var o = f.cnt.officer, r = f.cnt.resource, t = [];
        if(o >= 3) t.push('관성이 ' + o + '개라 평가와 비난에 민감해요. 혼날까 봐 먼저 맞추는 습관이 있어요.');
        else if(o === 0) t.push('관성이 없어서 압박에는 반발하는 편이에요. 대신 다정한 말로 감싸는 통제는 잘 못 알아챌 수 있어요.');
        else t.push('관성이 ' + o + '개라 선을 지키는 감각은 있어요.');
        if(r >= 3) t.push('인성이 ' + r + '개라 그럴듯한 설명을 들으면 "그럴 수도 있지" 하고 받아들여요. 설명이 길어질수록 한 번 더 의심해 보세요.');
        else if(r === 0) t.push('인성이 없어서 남의 설명보다 내 경험을 믿어요.');
        var keep = f.cnt.output ? '식상이 있으니 이상하다 싶은 건 그날 말로 꺼내 보세요. 말로 꺼내는 순간 정리돼요.' : '식상이 없어서 말로 따지는 건 힘들어요. 대신 있었던 일을 날짜별로 적어 두세요. 적어 둔 기록이 내 기준이 돼요.';
        return [a, {h: '흔들리는 지점', p: t.join(' '), basis: countLine(f, 'officer') + ' · ' + countLine(f, 'resource')}, {h: '나를 지키는 방법', p: keep, basis: countLine(f, 'output')}];
      }
    },
    kkondae: {
      title: '명식으로 본 내 꼰대 성분', subject: 'me',
      intro: '꼰대 성분은 규칙을 지키려는 기운(관성), 가르치려는 기운(인성), 바로 지적하는 기운(상관), 고집(비겁)으로 봐요.',
      build: function(c){
        var f = c.me, sg = f.where.output.filter(function(x){ return x.indexOf('상관') >= 0; }).length;
        return [
          groupBucketSection(f, 'officer', '규칙과 선', [
            '관성이 없어서 규칙보다 상황을 봐요. 원칙 꼰대와는 거리가 멀어요.',
            '관성이 적당해서 지킬 건 지키되 남에게 강요하진 않아요.',
            '관성이 많아서 "원래 이렇게 하는 거야"가 입에 붙기 쉬워요. 순서와 예의를 중요하게 봐요.']),
          groupBucketSection(f, 'resource', '가르치고 싶은 마음', [
            '인성이 없어서 가르치기보다 해 보라고 맡기는 편이에요.',
            '인성이 적당해서 물어보면 잘 알려 줘요. 안 물어보면 말을 아껴요.',
            '인성이 많아서 아는 게 많고, 알려 주고 싶어져요. 조언이 길어지면 듣는 쪽은 잔소리로 들어요.']),
          {h: '바로 지적하는 말', p: sg ? '상관이 ' + sg + '개 있어요. 틀린 걸 보면 바로 말이 나와요. 맞는 말이어도 타이밍이 빠르면 꼰대 소리를 들어요.' : '상관이 없어서 틀린 걸 봐도 바로 지적하진 않아요. 쌓아 뒀다 한 번에 말하지만 않으면 돼요.', basis: '상관 ' + sg + '개 · ' + countLine(f, 'output')},
          groupBucketSection(f, 'same', '고집', [
            '비겁이 없어서 남의 의견에 잘 맞춰요.',
            '비겁이 적당해서 내 생각은 있지만 바꿀 줄도 알아요.',
            '비겁이 많아서 내 방식이 맞다는 확신이 세요. 꼰대 소리를 듣는다면 대부분 여기서 나와요.'])
        ];
      }
    },
    dream: {
      title: '명식으로 본 꿈 이루는 힘', subject: 'me',
      intro: '꿈은 실행하는 기운(식상), 자리와 성취(관성), 공부(인성)가 어떻게 있는지와 올해 흐름으로 봐요.',
      build: function(c){
        var f = c.me;
        return [
          groupBucketSection(f, 'output', '실행하는 힘', [
            '식상이 없어서 생각은 많은데 실행이 늦어요. 마감을 남이 정해 주면 훨씬 잘 움직여요.',
            '식상이 적당해서 하고 싶은 걸 행동으로 옮기는 힘이 있어요.',
            '식상이 많아서 하고 싶은 게 많고 바로 시작해요. 벌여 놓은 걸 끝까지 가져가는 게 숙제예요.']),
          groupBucketSection(f, 'officer', '자리와 성취', [
            '관성이 없어서 조직 안의 자리보다 내 이름으로 하는 일이 맞아요.',
            '관성이 적당해서 정해진 길을 차근차근 밟아 올라가는 힘이 있어요.',
            '관성이 많아서 책임과 기대를 많이 받아요. 남이 바라는 꿈과 내 꿈을 구분하는 게 먼저예요.']),
          groupBucketSection(f, 'resource', '공부하는 힘', [
            '인성이 없어서 책보다 현장에서 배워요. 해 보면서 익히는 길이 빨라요.',
            '인성이 적당해서 필요한 만큼 배우고 바로 써먹어요.',
            '인성이 많아서 준비가 길어지기 쉬워요. 완벽하게 알기 전에 한 번 해 보는 게 좋아요.']),
          flowSection(f, c.now, '올해 꿈 흐름', {output:'꿈을 밖으로 꺼내 보이기 좋은 해예요.', officer:'자격·합격·자리처럼 공식적인 결과가 나기 쉬운 해예요.', resource:'배우고 준비하는 해예요. 결과보다 실력을 쌓는 데 쓰세요.', wealth:'꿈이 돈이나 결과물로 이어지기 쉬운 해예요.', same:'혼자 밀고 나가는 힘이 센 해예요.'})
        ];
      }
    },
    salary: {
      title: '명식으로 본 돈 버는 힘', subject: 'me',
      intro: '돈은 내가 다루는 기운(재성), 돈을 만드는 재주(식상), 같이 나눠 갖는 기운(비겁)으로 봐요. 재미로 보는 거라 실제 연봉과는 상관없어요.',
      build: function(c){
        var f = c.me, w = f.cnt.wealth, o = f.cnt.output, s = f.cnt.same;
        var out = [groupBucketSection(f, 'wealth', '돈을 다루는 감각', [
          '재성이 없어서 돈 자체보다 하고 싶은 일을 따라가요. 돈은 일부러 관리해야 모여요.',
          '재성이 적당해서 쓸 곳과 모을 곳을 구분할 줄 알아요.',
          '재성이 많아서 돈 냄새를 잘 맡아요. 기회가 많은 만큼 벌이는 일도 많아요.'])];
        var t = o && w ? '식상과 재성이 둘 다 있어요. 재주가 돈으로 이어지는 구조(식상생재)라, 잘하는 걸 팔 수 있는 형태로 만들면 벌이가 늘어요.'
          : o ? '식상은 있는데 재성이 없어요. 재주는 좋은데 돈으로 바꾸는 데 서툴러요. 값 매기는 연습이 필요해요.'
          : w ? '재성은 있는데 식상이 없어요. 내 재주보다 자리·관리로 버는 쪽이 맞아요.'
          : '식상도 재성도 없어요. 돈보다 다른 가치가 앞서는 명식이라, 월급처럼 정해진 수입이 마음 편해요.';
        out.push({h: '재주가 돈이 되는 길', p: t, basis: countLine(f, 'output') + ' · ' + countLine(f, 'wealth')});
        if(s >= 3) out.push({h: '나가는 돈', p: '비겁이 ' + s + '개라 경쟁하고 나눠 쓰는 기운이 세요. 버는 만큼 사람한테 나가기 쉬우니 모으는 통장은 따로 두세요.', basis: countLine(f, 'same')});
        out.push(flowSection(f, c.now, '올해 돈 흐름', {wealth:'돈 기운이 직접 들어오는 해예요.', output:'재주로 돈을 만드는 해예요. 부업·작업물이 돈이 되기 쉬워요.', same:'나가는 돈이 늘기 쉬운 해예요.', officer:'자리가 올라가면서 수입이 따라오는 해예요.', resource:'당장 돈보다 실력과 자격을 쌓는 해예요.'}));
        return out;
      }
    },
    university: {
      title: '명식으로 본 공부 체질', subject: 'me',
      intro: '공부는 배우는 힘(인성), 시험·합격처럼 정해진 틀에 맞추는 힘(관성), 실기·면접처럼 보여 주는 힘(식상)으로 봐요.',
      build: function(c){
        var f = c.me;
        return [
          groupBucketSection(f, 'resource', '배우는 힘', [
            '인성이 없어서 오래 앉아 외우기보다 직접 해 보며 익혀요. 문제를 많이 풀어 보는 공부가 맞아요.',
            '인성이 적당해서 이해하고 넘어가는 힘이 있어요.',
            '인성이 많아서 이해력이 좋고 공부 자체를 즐겨요. 대신 정리만 하다 시간이 가기 쉬워요.']),
          groupBucketSection(f, 'officer', '시험에 맞추는 힘', [
            '관성이 없어서 정해진 틀이 답답해요. 시험보다 포트폴리오·실기 전형이 더 맞을 수 있어요.',
            '관성이 적당해서 계획표대로 따라가는 힘이 있어요.',
            '관성이 많아서 규칙과 마감을 잘 지켜요. 긴장을 많이 하니 실전 연습이 중요해요.']),
          groupBucketSection(f, 'output', '보여 주는 힘', [
            '식상이 없어서 말로 보여 주는 건 약해요. 면접은 예상 답을 미리 써 두세요.',
            '식상이 적당해서 아는 걸 말로 정리하는 힘이 있어요.',
            '식상이 많아서 표현력이 좋아요. 면접·실기·발표가 강점이에요.']),
          flowSection(f, c.now, '올해 공부 흐름', {resource:'배움이 잘 들어오는 해예요.', officer:'시험·합격 같은 결과가 정리되는 해예요.', output:'보여 주는 전형에서 힘을 쓰기 좋은 해예요.', wealth:'공부보다 바깥일에 마음이 가기 쉬운 해예요. 시간표를 지키는 게 관건이에요.', same:'친구·경쟁자 영향을 많이 받는 해예요.'})
        ];
      }
    },
    tarot: {
      title: '오늘 일진으로 본 내 하루', subject: 'me',
      intro: '타로 카드와 별개로, 오늘 날짜의 일진(간지)이 내 일간에게 어떤 날인지 계산해요.',
      build: function(c){
        var f = c.me, d = c.now.day, tg = S.tenGod(f.dm, d.stem), rel = branchRel(d.branch, f.dayBranch);
        var dl = {hap:'오늘 일지가 내 일지와 육합이라 사람 일이 부드럽게 풀려요.', chung:'오늘 일지가 내 일지와 충이라 약속이 바뀌거나 마음이 출렁이기 쉬워요. 큰 결정은 내일로 미뤄요.', wonjin:'오늘 일지가 내 일지와 원진이라 가까운 사람 말에 서운해지기 쉬워요.', banhap:'오늘 일지가 내 일지와 반합이라 마음 맞는 사람과 일이 잘 맞아떨어져요.', same:'오늘 일지가 내 일지와 같은 글자라 평소 패턴이 그대로 나와요.', none:'오늘 일지와 내 일지는 합도 충도 없어요. 평소 페이스대로 가면 돼요.'}[rel.k];
        return [
          {h: '오늘은 나에게 ' + tg.name + '의 날', p: TEN_TODAY[tg.name], basis: '오늘 ' + c.now.date.m + '월 ' + c.now.date.d + '일 ' + d.hanja + '(' + d.ko + ')일 · 천간 ' + S.STEMS[d.stem] + ' = 일간 ' + S.STEMS[f.dm] + ' 기준 ' + tg.name},
          {h: '오늘 사람 운', p: dl, basis: '오늘 일지 ' + S.BRANCHES[d.branch] + ' · 내 일지 ' + S.BRANCHES[f.dayBranch] + ' → ' + relName(rel, d.branch, f.dayBranch)},
          flowSection(f, c.now, '이번 달·올해 흐름')
        ];
      }
    }
  };

  /* ---------- 화면 ---------- */
  var CSS = '' +
    '.msx{background:var(--p-bg,#efe4cb);color:var(--p-ink,#2a2116);border-radius:6px;padding:22px 18px;margin:18px 0;text-align:left}' +
    '.msx .msx-kicker{font-size:12px;letter-spacing:.18em;color:var(--p-label,#7d6438);font-weight:700;margin:0 0 6px}' +
    '.msx h2{font-family:var(--serif,serif);font-size:21px;line-height:1.4;margin:0 0 8px;color:var(--p-ink-hi,#1d1a14)}' +
    '.msx .msx-intro{font-size:14px;line-height:1.7;color:var(--p-muted,#5a4a2e);margin:0 0 14px}' +
    '.msx .msx-field{margin:10px 0 0}' +
    '.msx .msx-field>span{display:block;font-size:13px;font-weight:700;color:var(--p-label,#7d6438);margin-bottom:5px}' +
    '.msx .msx-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}' +
    '.msx input[type=text],.msx input[type=time]{flex:1 1 150px;min-width:0;font-size:16px;padding:11px 12px;border:1px solid var(--p-line,#b9a988);border-radius:4px;background:var(--p-bg2,#f6eedb);color:var(--p-ink-hi,#1d1a14)}' +
    '.msx label.msx-ck{font-size:14px;display:inline-flex;gap:5px;align-items:center;white-space:nowrap;color:var(--p-ink,#2a2116)}' +
    '.msx .msx-chips{display:flex;gap:8px}' +
    '.msx .msx-chips button{flex:1;padding:10px;border:1px solid var(--p-line,#b9a988);border-radius:4px;background:transparent;color:var(--p-ink,#2a2116);font-size:14px;cursor:pointer}' +
    '.msx .msx-chips button.sel{background:#1b1e2b;color:var(--n-gold-hi,#e2b866);border-color:#1b1e2b;font-weight:800}' +
    '.msx .msx-go{display:block;width:100%;margin-top:14px;padding:14px;border:0;border-radius:4px;background:#1b1e2b;color:var(--n-gold-hi,#e2b866);font-size:16px;font-weight:800;cursor:pointer}' +
    '.msx .msx-err{color:var(--n-seal,#b8322a);font-size:13.5px;margin:8px 0 0}' +
    '.msx .msx-fine{font-size:12.5px;line-height:1.6;color:var(--p-muted,#5a4a2e);margin:10px 0 0}' +
    '.msx .msx-out h3{font-family:var(--serif,serif);font-size:16px;line-height:1.5;margin:18px 0 6px;color:var(--p-ink-hi,#1d1a14)}' +
    '.msx .msx-out p{font-size:14.5px;line-height:1.75;margin:0 0 6px;color:var(--p-ink,#2a2116)}' +
    '.msx .msx-out p.msx-basis{font-size:12.5px;line-height:1.6;color:var(--p-muted,#5a4a2e);border-left:2px solid var(--n-seal,#b8322a);padding-left:8px;margin:2px 0 6px}' +
    '.msx .msx-pillars{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;text-align:center}' +
    '.msx .msx-p{border:1px solid var(--p-line,#b9a988);border-radius:4px;padding:7px 2px 6px}' +
    '.msx .msx-p small{display:block;font-size:11px;color:var(--p-label,#7d6438)}' +
    '.msx .msx-p b{display:block;font-family:var(--serif,serif);font-size:21px;line-height:1.3;letter-spacing:.04em;color:var(--p-ink-hi,#1d1a14)}' +
    '.msx .msx-p span{display:block;font-size:11px;line-height:1.45;color:var(--p-muted,#5a4a2e)}' +
    '.msx .msx-p.day{border:2px solid var(--n-seal,#b8322a)}' +
    '.msx .msx-p.none b{font-size:14px;line-height:2.1;font-family:inherit;color:var(--p-muted,#5a4a2e)}' +
    '.msx .msx-el{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px;margin-top:6px;text-align:center}' +
    '.msx .msx-el span{border:1px dashed var(--p-line,#b9a988);border-radius:4px;padding:3px 0;font-size:12.5px;color:var(--p-ink,#2a2116)}' +
    '.msx .msx-el span.zero{opacity:.55}' +
    '.msx .msx-tg{list-style:none;padding:0;margin:8px 0 0;font-size:13px;line-height:1.6;color:var(--p-ink,#2a2116)}' +
    '.msx .msx-tg li{padding:5px 0;border-top:1px dashed var(--p-line,#b9a988)}' +
    '.msx .msx-tg li:first-child{border-top:0}' +
    '.msx .msx-tg b{color:var(--p-ink-hi,#1d1a14)}' +
    '.msx .msx-note{font-size:12.5px;line-height:1.6;color:var(--p-muted,#5a4a2e);margin:8px 0 0}' +
    '.msx .msx-hidden{display:none !important}';

  function birthField(id, label, timeHint){
    return '<div class="msx-field"><span>' + label + '</span><div class="msx-row">' +
      '<input type="text" id="' + id + '-birth" inputmode="numeric" maxlength="10" placeholder="예) 1996-07-22" autocomplete="off" aria-label="' + label + '" />' +
      '<label class="msx-ck"><input type="checkbox" id="' + id + '-lunar" /> 음력</label>' +
      '<label class="msx-ck msx-hidden" id="' + id + '-leapw"><input type="checkbox" id="' + id + '-leap" /> 윤달</label></div>' +
      '<div class="msx-row" style="margin-top:6px"><input type="time" id="' + id + '-time" aria-label="' + label + ' 태어난 시간" /><span style="font-size:12.5px;color:var(--p-muted,#5a4a2e)">' + (timeHint || '태어난 시간(선택)') + '</span></div>' +
      '</div>';
  }
  function fmtBirth(el){
    var d = el.value.replace(/[^0-9]/g, '').slice(0, 8), out = d;
    if(d.length > 4) out = d.slice(0, 4) + '-' + d.slice(4);
    if(d.length > 6) out = d.slice(0, 4) + '-' + d.slice(4, 6) + '-' + d.slice(6);
    el.value = out;
  }
  function readBirth(root, id, required, who){
    var v = (root.querySelector('#' + id + '-birth').value || '').replace(/[^0-9]/g, '');
    if(!v) return required ? {error: who + ' 생년월일을 넣어 주세요.'} : null;
    if(v.length !== 8) return {error: who + ' 생년월일은 8자리로 넣어 주세요. 예) 1996-07-22'};
    var y = +v.slice(0, 4), m = +v.slice(4, 6), d = +v.slice(6, 8);
    if(y < 1902 || y > 2099) return {error: who + ' 생년은 1902년부터 2099년까지 계산할 수 있어요.'};
    var lunar = root.querySelector('#' + id + '-lunar').checked, leap = lunar && root.querySelector('#' + id + '-leap').checked;
    var t = root.querySelector('#' + id + '-time'), h = null, mi = 0;
    if(t && t.value){ var tp = t.value.split(':'); h = +tp[0]; mi = +tp[1]; }
    var r = S.compute({y: y, m: m, d: d, h: h, mi: mi, calendar: lunar ? 'lunar' : 'solar', leap: leap});
    if(r.error) return {error: who + ' 생년월일: ' + r.error};
    return r;
  }
  function chartHtml(label, f){
    var r = f.r, P = r.pillars, dm = f.dm;
    function cell(name, p, isDay){
      if(!p) return '<div class="msx-p none"><small>' + name + '</small><b>시간 모름</b></div>';
      var st = isDay ? '일간' : S.tenGod(dm, p.stem).name;
      return '<div class="msx-p' + (isDay ? ' day' : '') + '"><small>' + name + '</small><b>' + p.hanja + '</b><span>' + p.ko + '</span><span>' + st + ' · ' + S.tenGodOfBranch(dm, p.branch).name + '</span></div>';
    }
    var e = r.elements, notes = [];
    if(r.input.calendar === 'lunar') notes.push('음력 ' + r.input.y + '.' + r.input.m + '.' + r.input.d + (r.input.leap ? '(윤달)' : '') + ' → 양력 ' + r.solar.y + '.' + r.solar.m + '.' + r.solar.d + '로 바꿔 계산했어요.');
    if(r.nearTermBoundary) notes.push('절기가 바뀌는 날 근처에 태어나서, 태어난 시간을 넣어야 년·월주가 정확해요.');
    if(r.dst) notes.push('서머타임 기간이라 1시간을 빼고 계산했어요.');
    if(!P.hour) notes.push('시간을 모르면 시주 없이 6글자로 봐요.');
    return '<h3>' + esc(label) + ' 명식 <small style="font-family:inherit;font-size:12px;font-weight:600;color:var(--p-muted,#5a4a2e)">· 일간 ' + stemLabel(dm) + ' ' + f.dmEl + '</small></h3>' +
      '<div class="msx-pillars">' + cell('시주', P.hour, false) + cell('일주', P.day, true) + cell('월주', P.month, false) + cell('년주', P.year, false) + '</div>' +
      '<div class="msx-el">' + ELS.map(function(k){ return '<span class="' + (e[k] ? '' : 'zero') + '">' + k + EL_HANJA[k] + ' ' + e[k] + '</span>'; }).join('') + '</div>' +
      '<ul class="msx-tg">' + GROUPS.map(function(g){ return '<li><b>' + GROUP_KO[g] + ' ' + f.cnt[g] + '</b> · ' + GROUP_DESC[g] + (f.cnt[g] ? '<br>' + f.where[g].join(', ') : '') + '</li>'; }).join('') + '</ul>' +
      (notes.length ? '<p class="msx-note">' + notes.join(' ') + '</p>' : '');
  }

  function mount(el){
    var key = el.getAttribute('data-ms-topic'), T = TOPICS[key];
    if(!T || el.getAttribute('data-ms-ready')) return;
    el.setAttribute('data-ms-ready', '1');
    var id = 'msx-' + key;
    var mainIsThem = T.subject === 'them';
    var html = '<section class="paper msx" id="' + id + '">' +
      '<p class="msx-kicker">만세력 풀이 · 무료</p>' +
      '<h2>' + esc(T.title) + '</h2>' +
      '<p class="msx-intro">' + esc(T.intro) + '</p>' +
      (T.gender ? '<div class="msx-field"><span>나는</span><div class="msx-chips" id="' + id + '-g"><button type="button" class="sel" data-g="f">여자</button><button type="button" data-g="m">남자</button></div></div>' : '') +
      birthField(id + '-a', mainIsThem ? '그 사람 생년월일' : '내 생년월일', '태어난 시간(선택) · 밤 11시 넘어 태어났다면 꼭') +
      (T.partner ? birthField(id + '-b', mainIsThem ? '내 생년월일 (선택)' : '그 사람 생년월일 (선택)') : '') +
      '<p class="msx-err msx-hidden" id="' + id + '-err"></p>' +
      '<button type="button" class="msx-go" id="' + id + '-go">명식으로 보기</button>' +
      '<p class="msx-fine">만세력(입춘·절기 기준)으로 년·월·일·시주를 계산해요. 생년월일은 이 화면에서 계산만 하고 저장하지 않아요. 재미로 보는 사주예요.</p>' +
      '<div class="msx-out msx-hidden" id="' + id + '-out"></div>' +
      '</section>';
    el.innerHTML = html;
    var root = el.querySelector('.msx');
    var gender = 'f';
    if(T.gender){
      root.querySelectorAll('#' + id + '-g button').forEach(function(b){
        b.addEventListener('click', function(){
          gender = b.getAttribute('data-g');
          root.querySelectorAll('#' + id + '-g button').forEach(function(x){ x.classList.toggle('sel', x === b); });
        });
      });
    }
    ['-a', '-b'].forEach(function(s){
      var inp = root.querySelector('#' + id + s + '-birth');
      if(!inp) return;
      inp.addEventListener('input', function(){ fmtBirth(inp); });
      inp.addEventListener('keydown', function(e){ if(e.key === 'Enter') go(); });
      var lc = root.querySelector('#' + id + s + '-lunar');
      lc.addEventListener('change', function(){
        root.querySelector('#' + id + s + '-leapw').classList.toggle('msx-hidden', !lc.checked);
        if(!lc.checked) root.querySelector('#' + id + s + '-leap').checked = false;
      });
    });
    function showErr(t){
      var e = root.querySelector('#' + id + '-err');
      e.textContent = t || '';
      e.classList.toggle('msx-hidden', !t);
    }
    function go(){
      showErr('');
      var a = readBirth(root, id + '-a', true, mainIsThem ? '그 사람' : '내');
      if(a && a.error){ showErr(a.error); return; }
      var b = T.partner ? readBirth(root, id + '-b', false, mainIsThem ? '내' : '그 사람') : null;
      if(b && b.error){ showErr(b.error); return; }
      var fa = features(a), fb = b ? features(b) : null;
      var ctx = {now: nowPillars(), gender: gender, me: mainIsThem ? fb : fa, them: mainIsThem ? fa : fb};
      var secs = T.build(ctx);
      var out = root.querySelector('#' + id + '-out');
      var charts = mainIsThem ? chartHtml('그 사람', fa) + (fb ? chartHtml('내', fb) : '') : chartHtml('내', fa) + (fb ? chartHtml('그 사람', fb) : '');
      out.innerHTML = charts + secs.map(function(s){
        return '<h3>' + esc(s.h) + '</h3><p class="msx-basis">근거 · ' + esc(s.basis) + '</p><p>' + esc(s.p) + '</p>';
      }).join('') + '<p class="msx-note">지지는 본기(대표 천간) 기준으로 십신을 셌어요. 재미로 보는 풀이라 결정은 내 마음이 먼저예요.</p>';
      out.classList.remove('msx-hidden');
      root.querySelector('#' + id + '-go').textContent = '다시 계산하기';
      if(window.gtag){ try{ gtag('event', 'myeongsik_view', {topic: key, partner: !!fb}); }catch(e){} }
      out.scrollIntoView({behavior: 'smooth', block: 'start'});
    }
    root.querySelector('#' + id + '-go').addEventListener('click', go);
  }

  function init(){
    if(!document.getElementById('msx-style')){
      var st = document.createElement('style');
      st.id = 'msx-style';
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    document.querySelectorAll('[data-ms-topic]').forEach(mount);
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.WaMyeongsik = {topics: TOPICS, features: features, branchRel: branchRel, nowPillars: nowPillars, mount: mount};
})();
