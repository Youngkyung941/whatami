# -*- coding: utf-8 -*-
"""도구 페이지에 해몽이 AI(ai.js)를 연결합니다.

  python tools/wire_ai.py            # 모든 페이지
  python tools/wire_ai.py reply      # 한 페이지만

원칙: 템플릿으로 먼저 만들고 → AI가 쓰면 그 문장으로 덮어쓰고 → 실패하면 템플릿 그대로.
각 치환은 '정확히 몇 번 나와야 하는지'를 적어 두고, 다르면 아무것도 쓰지 않고 멈춰요.
줄바꿈(CRLF)은 그대로 유지해요.
"""
import pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent

# 모든 페이지 공통: 옛 TODO 주석 → 지금 구조 설명
TODO_RE = re.compile(r"TODO: 나중에 실제 AI API로 교체할 지점[\s\S]*?\*/")
TODO_NEW = ("진짜 AI(해몽이)는 아래 '해몽이 AI 연결' 칸에서 붙여요(ai.js → Supabase 함수 ai).\n"
            "   이 함수는 AI가 바쁘거나 실패할 때 쓰는 기본 문장이자, AI 결과를 덮어쓸 카드 틀이에요. */")

# 정적 안내 문구: '규칙 기반 초안 / 진짜 AI 아님' → AI 표시 + 대체 문장 안내
RULE_NOTE_OLD = "지금은 <b>규칙 기반으로 만든 초안</b>이에요. 진짜 AI가 당신의 말을 이해해서 써주는 건 아니에요."
RULE_NOTE_NEW = ("해몽이(<b>생성형 AI</b>)가 당신이 적은 상황을 읽고 쓴 초안이에요. "
                 "연결이 바쁠 때는 미리 준비해 둔 문장으로 대신 보여드려요.")

REPLY_AI_BLOCK = r"""/* ================= 해몽이 AI 연결 (ai.js) =================
   템플릿으로 톤 카드를 먼저 만들어 두고, AI가 쓴 문장이 오면 덮어써요.
   AI가 바쁘거나 실패하면(키 없음·한도·오류) 템플릿 그대로 보여줘요. */
var aiFull = null;   // 잠금을 풀 때 AI가 쓴 풀버전 (없으면 템플릿 풀버전)
var aiSeq = 0;       // 늦게 도착한 응답이 새 결과를 덮지 않게
function aiFields(prev){
  var theirMsg = document.getElementById('their-msg').value.trim();
  var myFeeling = document.getElementById('my-feeling').value.trim();
  var f = {'관계': RELATIONS[state.relation], '상황': SITUATIONS[state.situation], '말투': politeNow() ? '존댓말' : '반말'};
  if(theirMsg) f['상대가 보낸 메시지'] = theirMsg;
  if(myFeeling) f['내 마음'] = myFeeling;
  if(state.stance) f['내 태도'] = STANCE_LABEL[state.stance];
  if(window.WhatamiAI){
    var ts = WhatamiAI.sajuOf(document.getElementById('their-birth').value);
    var ms = WhatamiAI.sajuOf(document.getElementById('my-birth').value);
    if(ts) f['상대 사주'] = ts;
    if(ms) f['내 사주'] = ms;
  }
  if(prev) f['방금 초안(이와 다르게)'] = prev;
  return f;
}
/* fresh: 템플릿으로 새로 만든 카드(AI가 실패하면 이걸 보여줘요)
   prevTones: '다시 쓰기'일 때 지금 화면의 카드(AI가 쓰는 동안 그대로 둬요) */
function aiDraftTones(keys, btn, fresh, prevTones, doneMsg){
  if(!window.WhatamiAI || WhatamiAI.isOffline()){
    currentTones = fresh; renderTones(); if(doneMsg) toast(doneMsg); return;
  }
  var seq = ++aiSeq;
  var list = document.getElementById('tone-list');
  if(prevTones){ currentTones = prevTones; renderTones(); } else { list.innerHTML = ''; }
  var stop = WhatamiAI.writing(list, prevTones ? '해몽이가 다른 버전을 쓰는 중이에요…' : null);
  WhatamiAI.busy(btn, true);
  var prevText = prevTones ? prevTones.filter(function(t){ return keys.indexOf(t.key) >= 0; }).map(function(t){ return t.text; }).join('\n---\n') : '';
  WhatamiAI.draft('reply', aiFields(prevText), keys).then(function(res){
    stop(); WhatamiAI.busy(btn, false);
    if(seq !== aiSeq) return;
    currentTones = fresh;
    if(res.ok){ WhatamiAI.mergeDrafts(currentTones, res.data.drafts); }
    renderTones();
    if(doneMsg) toast(doneMsg);
  });
}
function aiUnlock(via, btn){
  if(!window.WhatamiAI){ unlockReport(via === 'confirm'); return; }
  WhatamiAI.busy(btn, true, '해몽이가 풀버전을 쓰는 중…');
  WhatamiAI.unlock({tool:'reply', fields: aiFields(), keys:['warm','calm','witty'], via: via,
    price:{currency:'fragments', amount:1}, reason:'reply_polish'}).then(function(r){
    WhatamiAI.busy(btn, false);
    if(!r.ok){ toast(r.error === 'insufficient' ? '💠 조각이 모자라요. 충전하고 다시 열어주세요' : '지금은 열 수 없어요. 잠시 뒤 다시 해주세요'); return; }
    aiFull = r.data;
    unlockReport(via === 'confirm');
  });
}
function aiPolished(key){
  if(!aiFull || !aiFull.polished) return '';
  var p = aiFull.polished.filter(function(x){ return x.key === key; })[0];
  return p ? p.text : '';
}
function aiChecks(list){ return (aiFull && aiFull.checks && aiFull.checks.length) ? aiFull.checks : list; }
function aiMindHtml(el){
  var m = aiFull.mind, h = '';
  if(el){ h += '<b>' + ELEMENT_EMOJI[el] + ' ' + el + '의 기운</b>'; }
  h += '<div style="margin-top:8px"><b>💭 속마음 풀이</b></div>' + fmtPassage(m.read, []);
  if(m.say){ h += '<div style="margin-top:8px"><b>💡 이럴 때 통하는 말</b></div>' + fmtPassage(m.say, []); }
  if(m.avoid){ h += '<div class="forbidden-box"><div class="forbidden-head"><img src="images/char-haemongi-sweat.png" alt="해몽이 진땀"><b>🚨 절대 금지! 보내면 안 되는 지뢰 멘트</b></div><div class="forbidden-body">' + escapeHtml(m.avoid) + '</div></div>'; }
  if(m.golden){ h += '<div style="margin-top:8px"><b>⏰ 골든타임</b></div>' + fmtPassage(m.golden, []); }
  return h;
}

/* ================= 이벤트 ================= */"""

# ---------- 메시지 도구 6종 (noreply·birthday·comfort·decline·everyday·reconnect) 공용 ----------
MSG_AI_BLOCK = r"""/* ================= 해몽이 AI 연결 (ai.js) =================
   템플릿으로 카드를 먼저 만들어 두고, AI가 쓴 문장이 오면 덮어써요.
   AI가 바쁘거나 실패하면(키 없음·한도·오류) 템플릿 그대로 보여줘요.
   메모는 '비공개 메모'로 보내요 — AI는 상황 이해에만 쓰고 문장에 옮기지 않아요. */
var AI_TOOL = '__TOOL__';
var aiFull = null;   // 잠금을 풀 때 AI가 쓴 풀버전 (없으면 템플릿 풀버전)
var aiSeq = 0;       // 늦게 도착한 응답이 새 결과를 덮지 않게
function aiFields(prev){
  var memo = document.getElementById('memo').value.trim();
  var f = __FIELDS__;
  if(memo) f['비공개 메모'] = memo;
  if(prev) f['방금 초안(이와 다르게)'] = prev;
  return f;
}
function aiDraftTones(keys, btn, fresh, prevTones, doneMsg){
  if(!window.WhatamiAI || WhatamiAI.isOffline()){
    currentTones = fresh; renderTones(); if(doneMsg) toast(doneMsg); return;
  }
  var seq = ++aiSeq;
  var list = document.getElementById('tone-list');
  if(prevTones){ currentTones = prevTones; renderTones(); } else { list.innerHTML = ''; }
  var stop = WhatamiAI.writing(list, prevTones ? '해몽이가 다른 버전을 쓰는 중이에요…' : null);
  WhatamiAI.busy(btn, true);
  var prevText = prevTones ? prevTones.filter(function(t){ return keys.indexOf(t.key) >= 0; }).map(function(t){ return t.text; }).join('\n---\n') : '';
  WhatamiAI.draft(AI_TOOL, aiFields(prevText), keys).then(function(res){
    stop(); WhatamiAI.busy(btn, false);
    if(seq !== aiSeq) return;
    currentTones = fresh;
    if(res.ok){ WhatamiAI.mergeDrafts(currentTones, res.data.drafts); }
    renderTones();
    if(doneMsg) toast(doneMsg);
  });
}
function aiUnlock(via, btn){
  if(!window.WhatamiAI){ unlockReport(via === 'confirm'); return; }
  WhatamiAI.busy(btn, true, '해몽이가 풀버전을 쓰는 중…');
  WhatamiAI.unlock({tool: AI_TOOL, fields: aiFields(), keys: __FULLKEYS__, via: via,
    price:{currency:'__CUR__', amount:1}, reason: AI_TOOL + '_polish'}).then(function(r){
    WhatamiAI.busy(btn, false);
    if(!r.ok){ toast(r.error === 'insufficient' ? '잔액이 모자라요. 충전하고 다시 열어주세요' : '지금은 열 수 없어요. 잠시 뒤 다시 해주세요'); return; }
    aiFull = r.data;
    unlockReport(via === 'confirm');
  });
}
function aiPolished(key){
  if(!aiFull || !aiFull.polished) return '';
  var p = aiFull.polished.filter(function(x){ return x.key === key; })[0];
  return p ? p.text : '';
}
function aiChecks(list){ return (aiFull && aiFull.checks && aiFull.checks.length) ? aiFull.checks : list; }

/* ================= 이벤트 ================= */"""

MSG_PAGES = {
    # 페이지: (도구, 입력 칸 JS, 풀버전 톤 키, 값 단위, '규칙 기반' 안내 문구 개수)
    "noreply": ("noreply",
                "{'상황': SITUATIONS[state.situation] + ' (' + SITUATION_SUB[state.situation] + ')', '고른 톤': TONES[state.tone].title}",
                "['calm','witty','honest']", "clouds", 1),
    "birthday": ("birthday",
                 "{'관계': RELATIONS[state.relation], '고른 톤': TONES[state.tone].title}",
                 "['warm','witty','calm']", "clouds", 1),
    "comfort": ("comfort",
                "{'상황': SITUATIONS[state.situation], '고른 톤': state.tonePref ? TONES[state.tonePref].title : '고르지 않음'}",
                "['warm','calm','quiet']", "clouds", 1),
    "decline": ("decline",
                "{'거절할 일': SITUATIONS[state.situation], '고른 톤': TONES[state.tone].title}",
                "['polite','calm','warm']", "clouds", 1),
    "everyday": ("everyday",
                 "{'카톡 종류': CATEGORIES[state.category], '고른 톤': TONES[state.tone].title}",
                 "['warm','calm','witty']", "fragments", 1),
    "reconnect": ("reconnect",
                  "{'다시 연락할 사람': SITUATIONS[state.situation], '고른 느낌': TONES[state.tone].title}",
                  "['glad','calm','witty']", "clouds", 1),
}


# comfort는 톤 머리줄이 여러 줄이라 따로
BADGE_COMFORT = ("    if(t.preferred){ html += '<span class=\"tone-tag\">💛 선택한 톤</span>'; }\n    html += '</div>';",
                 "    if(t.preferred){ html += '<span class=\"tone-tag\">💛 선택한 톤</span>'; }\n"
                 "    if(t.ai && window.WhatamiAI){ html += WhatamiAI.badge(); }\n    html += '</div>';", 1)


def msg_edits(tool, fields, fullkeys, cur, rule_notes):
    block = (MSG_AI_BLOCK.replace("__TOOL__", tool).replace("__FIELDS__", fields)
             .replace("__FULLKEYS__", fullkeys).replace("__CUR__", cur))
    return [
        (re.compile(r"\n<script>\n(?=/\* =+ )"), "\n<script src=\"ai.js\"></script>\n<script>\n", 1),
        (TODO_RE, TODO_NEW, 1),
        (RULE_NOTE_OLD, RULE_NOTE_NEW, rule_notes),
        ("  renderTones();\n  document.getElementById('result-section').classList.remove('hidden');",
         "  aiDraftTones(currentTones.map(function(t){ return t.key; }), document.getElementById('btn-generate'), currentTones);\n"
         "  document.getElementById('result-section').classList.remove('hidden');", 1),
        BADGE_COMFORT if tool == "comfort" else
        (re.compile(r"(<span class=\"tone-tag\">[^\n]*?</span>)(</div>';)"),
         r"\1' + (t.ai && window.WhatamiAI ? WhatamiAI.badge() : '') + '\2", 1),
        (re.compile(r"  currentTones = ([^\n]+);\n  renderTones\(\);\n  toast\(([^\n]+)\);"),
         r"  var fresh = \1;\n  aiDraftTones(fresh.map(function(t){ return t.key; }), this, fresh, currentTones, \2);", 1),
        (re.compile(r"    currentTones = ([^\n]+);\n    renderTones\(\);\n  \}\n\}\);"),
         r"    var prev = currentTones;\n    var freshAll = \1;\n"
         r"    var fresh = prev.map(function(x){ return x.key === key2 ? (freshAll.filter(function(y){ return y.key === key2; })[0] || x) : x; });"
         "\n" r"    aiDraftTones([key2], null, fresh, prev);" "\n  }\n});", 1),
        (re.compile(r"POLISHED\[(state\.\w+)\]\[key\]"), r"(aiPolished(key) || POLISHED[\1][key])", 2),
        ("' — 풀버전</h4>';", "' — 풀버전' + (aiPolished(key) && window.WhatamiAI ? WhatamiAI.badge() : '') + '</h4>';", 1),
        ("  notes.push('보내기 전에 한 번 더 소리 내어 읽어보고, 당신의 말투에 맞게 고쳐 쓰는 게 좋아요.');\n",
         "  if(aiFull && aiFull.tip){ notes.unshift(escapeHtml(aiFull.tip)); }\n"
         "  notes.push('보내기 전에 한 번 더 소리 내어 읽어보고, 당신의 말투에 맞게 고쳐 쓰는 게 좋아요.');\n", 1),
        (re.compile(r"  CHECKS\[(state\.\w+)\]\.forEach\(function\(c, i\)\{"), r"  aiChecks(CHECKS[\1]).forEach(function(c, i){", 1),
        ("function resetPaid(){\n  state.paid = false;\n", "function resetPaid(){\n  state.paid = false;\n  aiFull = null;\n", 1),
        ("document.getElementById('btn-pay-confirm').addEventListener('click', function(){ unlockReport(true); });",
         "document.getElementById('btn-pay-confirm').addEventListener('click', function(){ aiUnlock('confirm', this); });", 1),
        ("/* ================= 이벤트 ================= */", block, 1),
    ]


EDITS = {
    "reply.html": [
        ('<script src="orb.js"></script>', '<script src="orb.js"></script>\n<script src="ai.js"></script>', 1),
        (TODO_RE, TODO_NEW, 1),
        ("  renderChemi();\n  renderTones();\n  renderPaywallPreview();",
         "  renderChemi();\n  aiDraftTones(['warm','calm','witty'], document.getElementById('btn-generate'), currentTones);\n  renderPaywallPreview();", 1),
        ("<span class=\"tone-tag\">무료 초안</span></div>';",
         "<span class=\"tone-tag\">무료 초안</span>' + (t.ai && window.WhatamiAI ? WhatamiAI.badge() : '') + '</div>';", 1),
        ("  currentTones = generateReplies(state.situation, state.relation, theirMsg, myFeeling);\n  renderTones();\n  toast('다른 버전으로 다시 써봤어요');",
         "  var fresh = generateReplies(state.situation, state.relation, theirMsg, myFeeling);\n  aiDraftTones(['warm','calm','witty'], this, fresh, currentTones, '다른 버전으로 다시 써봤어요');", 1),
        ("    currentTones = generateReplies(state.situation, state.relation, theirMsg, myFeeling);\n    renderTones();\n  }\n});",
         "    var prev = currentTones;\n    var freshAll = generateReplies(state.situation, state.relation, theirMsg, myFeeling);\n"
         "    var fresh = prev.map(function(x){ return x.key === key2 ? (freshAll.filter(function(y){ return y.key === key2; })[0] || x) : x; });\n"
         "    aiDraftTones([key2], null, fresh, prev);\n  }\n});", 1),
        ("function polishedText(key){\n", "function polishedText(key){\n  var aiP = aiPolished(key);\n  if(aiP) return aiP;\n", 1),
        ("' — 다듬은 답장</h4>';", "' — 다듬은 답장' + (aiPolished(key) && window.WhatamiAI ? WhatamiAI.badge() : '') + '</h4>';", 1),
        ("  notes.push('보내기 전에 한 번 더 소리 내어 읽어보고, 당신의 말투에 맞게 고쳐 쓰는 게 좋아요.');\n",
         "  if(aiFull && aiFull.tip){ notes.unshift(escapeHtml(aiFull.tip)); }\n  notes.push('보내기 전에 한 번 더 소리 내어 읽어보고, 당신의 말투에 맞게 고쳐 쓰는 게 좋아요.');\n", 1),
        ("  if(el){\n    var m = MIND[el];", "  if(aiFull && aiFull.mind && aiFull.mind.read){\n    mindHtml += aiMindHtml(el);\n  } else if(el){\n    var m = MIND[el];", 1),
        ("  CHECKS[state.situation].forEach(function(c, i){", "  aiChecks(CHECKS[state.situation]).forEach(function(c, i){", 1),
        ("function resetPaid(){\n  state.paid = false;\n", "function resetPaid(){\n  state.paid = false;\n  aiFull = null;\n", 1),
        ("    window.WhatamiOrb.use();\n    unlockReport(false);\n    refreshOrbButton();\n    return;",
         "    window.WhatamiOrb.use();\n    refreshOrbButton();\n    aiUnlock('orb', this);\n    return;", 1),
        ("document.getElementById('btn-pay-confirm').addEventListener('click', function(){ unlockReport(true); });",
         "document.getElementById('btn-pay-confirm').addEventListener('click', function(){ aiUnlock('confirm', this); });", 1),
        ("/* ================= 이벤트 ================= */", REPLY_AI_BLOCK, 1),
    ],
}


def apply(name, edits):
    p = ROOT / name
    raw = p.read_bytes().decode("utf-8")
    crlf = "\r\n" in raw
    s = raw.replace("\r\n", "\n")
    bad = []
    for old, new, want in edits:
        if isinstance(old, re.Pattern):
            got = len(old.findall(s))
            if got != want:
                bad.append(f"{name}: /{old.pattern[:40]}/ 기대 {want}회, 실제 {got}회")
                continue
            s = old.sub(lambda m: m.expand(new) if "\\" in new else new, s)
        else:
            got = s.count(old)
            if got != want:
                bad.append(f"{name}: '{old[:50]}' 기대 {want}회, 실제 {got}회")
                continue
            s = s.replace(old, new)
    return bad, (s.replace("\n", "\r\n") if crlf else s), p


for _page, _cfg in MSG_PAGES.items():
    EDITS[_page + ".html"] = msg_edits(*_cfg)


# ---------- 편지 2종 (letter·reunion-letter): 무료 초안이 한 통 ----------
LETTER_AI_BLOCK = r"""/* ================= 해몽이 AI 연결 (ai.js) =================
   템플릿 편지를 먼저 만들어 두고, AI가 쓴 편지가 오면 덮어써요.
   AI가 바쁘거나 실패하면(키 없음·한도·오류) 템플릿 편지 그대로 보여줘요.
   이름·추억(전하고 싶은 말)은 편지에 넣으라고 적은 것이라 그대로 보내요. */
var AI_TOOL = '__TOOL__';
var aiFull = null;   // 잠금을 풀 때 AI가 쓴 풀버전 (없으면 템플릿 풀버전)
var aiSeq = 0;       // 늦게 도착한 응답이 새 결과를 덮지 않게
function aiFields(prev){
__FIELDS__
  if(prev) f['방금 초안(이와 다르게)'] = prev;
  return f;
}
/* fresh: 템플릿으로 새로 만든 편지(AI가 실패하면 이걸 보여줘요)
   prev: '다른 버전'일 때 지금 화면의 편지(AI가 쓰는 동안 그대로 둬요) */
function aiDraftLetter(btn, fresh, prev, doneMsg){
  if(!window.WhatamiAI || WhatamiAI.isOffline()){
    currentLetter = fresh; renderFree(); if(doneMsg) toast(doneMsg); return;
  }
  var seq = ++aiSeq;
  var wrap = document.getElementById('letter-wrap');
  if(prev){ currentLetter = prev; renderFree(); } else { wrap.innerHTML = ''; }
  var stop = WhatamiAI.writing(wrap, prev ? '해몽이가 다른 버전을 쓰는 중이에요…' : '해몽이가 편지를 쓰는 중이에요… 15초쯤 걸려요');
  WhatamiAI.busy(btn, true);
  WhatamiAI.draft(AI_TOOL, aiFields(prev ? prev.text : ''), [fresh.key]).then(function(res){
    stop(); WhatamiAI.busy(btn, false);
    if(seq !== aiSeq) return;
    currentLetter = fresh;
    if(res.ok){ WhatamiAI.mergeDrafts([currentLetter], res.data.drafts); }
    renderFree();
    if(doneMsg) toast(doneMsg);
  });
}
function aiUnlock(via, btn){
  if(!window.WhatamiAI){ unlockReport(via === 'confirm'); return; }
  WhatamiAI.busy(btn, true, '해몽이가 풀버전을 쓰는 중…');
  WhatamiAI.unlock({tool: AI_TOOL, fields: aiFields(), keys: __FULLKEYS__, via: via,
    price:{currency:'clouds', amount:1}, reason: AI_TOOL + '_polish'}).then(function(r){
    WhatamiAI.busy(btn, false);
    if(!r.ok){ toast(r.error === 'insufficient' ? '☁️ 복구름이 모자라요. 충전하고 다시 열어주세요' : '지금은 열 수 없어요. 잠시 뒤 다시 해주세요'); return; }
    aiFull = r.data;
    unlockReport(via === 'confirm');
  });
}
function aiPolished(key){
  if(!aiFull || !aiFull.polished) return '';
  var p = aiFull.polished.filter(function(x){ return x.key === key; })[0];
  return p ? p.text : '';
}
function aiChecks(list){ return (aiFull && aiFull.checks && aiFull.checks.length) ? aiFull.checks : list; }

/* ================= 이벤트 ================= */"""

LETTER_PAGES = {
    # 페이지: (도구, 편지 만드는 함수 호출, aiFields 몸통, 풀버전 톤 키)
    "letter": ("letter", "generateLetter(state.mode, state.tone, state.name, state.memory)",
               "  var f = {'편지 종류': MODES[state.mode], '고른 분위기': TONES[state.tone].title};\n"
               "  if(state.name) f['받는 사람 이름'] = state.name;\n"
               "  if(state.memory) f['함께한 추억'] = state.memory;\n"
               "  if(state.mode === 'apology' && state.fightCause) f['싸움 원인'] = FIGHT_CAUSES[state.fightCause];\n"
               "  if(state.mode === 'apology' && state.fightTiming) f['싸운 지'] = FIGHT_TIMINGS[state.fightTiming];",
               "['warm','calm','flutter']"),
    "reunion-letter": ("reunion-letter",
                       "generateReunionLetter(state.reason, state.timing, state.tone, state.name, state.message)",
                       "  var f = {'헤어진 이유': REASONS[state.reason], '헤어진 지': TIMINGS[state.timing], '고른 분위기': TONES[state.tone].title};\n"
                       "  if(state.name) f['받는 사람 이름'] = state.name;\n"
                       "  if(state.message) f['꼭 전하고 싶은 말'] = state.message;",
                       "['sincere','calm','earnest']"),
}


def letter_edits(tool, gen, fields, fullkeys):
    block = (LETTER_AI_BLOCK.replace("__TOOL__", tool).replace("__FIELDS__", fields)
             .replace("__FULLKEYS__", fullkeys))
    return [
        (re.compile(r"\n<script>\n(?=/\* =+ )"), "\n<script src=\"ai.js\"></script>\n<script>\n", 1),
        (TODO_RE, TODO_NEW, 1),
        (RULE_NOTE_OLD, RULE_NOTE_NEW, 1),
        ("  renderFree();\n  document.getElementById('result-section').classList.remove('hidden');",
         "  aiDraftLetter(document.getElementById('btn-generate'), currentLetter);\n"
         "  document.getElementById('result-section').classList.remove('hidden');", 1),
        ("  currentLetter = " + gen + ";\n  renderFree();\n  toast('다른 버전으로 다시 써봤어요');",
         "  var fresh = " + gen + ";\n  aiDraftLetter(this, fresh, currentLetter, '다른 버전으로 다시 써봤어요');", 1),
        ("    currentLetter = " + gen + ";\n    renderFree();\n  }",
         "    var fresh = " + gen + ";\n    aiDraftLetter(null, fresh, currentLetter);\n  }", 1),
        ("<span class=\"tone-tag\">무료 초안</span></div>';",
         "<span class=\"tone-tag\">무료 초안</span>' + (t.ai && window.WhatamiAI ? WhatamiAI.badge() : '') + '</div>';", 1),
        (re.compile(r"buildPolishedText\((state\.[^)]*key[^)]*)\)"), r"(aiPolished(key) || buildPolishedText(\1))", 2),
        ("' — 풀버전</h4>';", "' — 풀버전' + (aiPolished(key) && window.WhatamiAI ? WhatamiAI.badge() : '') + '</h4>';", 1),
        ("  notes.push('보내기 전에 한 번 더 소리 내어 읽어보고, 당신의 말투에 맞게 고쳐 쓰는 게 좋아요.');\n",
         "  if(aiFull && aiFull.tip){ notes.unshift(escapeHtml(aiFull.tip)); }\n"
         "  notes.push('보내기 전에 한 번 더 소리 내어 읽어보고, 당신의 말투에 맞게 고쳐 쓰는 게 좋아요.');\n", 1),
        ("  checks.forEach(function(c, i){", "  checks = aiChecks(checks);\n  checks.forEach(function(c, i){", 1),
        ("function resetPaid(){\n  state.paid = false;\n", "function resetPaid(){\n  state.paid = false;\n  aiFull = null;\n", 1),
        ("document.getElementById('btn-pay-confirm').addEventListener('click', function(){ unlockReport(true); });",
         "document.getElementById('btn-pay-confirm').addEventListener('click', function(){ aiUnlock('confirm', this); });", 1),
        ("/* ================= 이벤트 ================= */", block, 1),
    ]


for _page, _cfg in LETTER_PAGES.items():
    EDITS[_page + ".html"] = letter_edits(*_cfg)


# ---------- 자기소개서: 무료는 지원동기 한 항목, 풀버전은 세 항목 × 톤 두 가지를 한 번에 ----------
SELFINTRO_AI_BLOCK = r"""/* ================= 해몽이 AI 연결 (ai.js) =================
   초안이 있으면 AI가 다듬고, 비어 있으면 빈칸 템플릿을 그대로 보여줘요.
   AI가 바쁘거나 실패하면(키 없음·한도·오류) 템플릿 다듬기 그대로 보여줘요. */
var aiFull = null;   // 잠금을 풀 때 AI가 쓴 세 항목 완성본 (없으면 템플릿)
var aiSeq = 0;
function aiFields(section, prev){
  var f = {'항목': SECTIONS[section].title};
  if(state.company) f['지원 회사'] = state.company;
  if(state.role) f['지원 직무'] = state.role;
  f['내 초안'] = state.drafts[section];
  if(prev) f['방금 다듬은 글(이와 다르게)'] = prev;
  return f;
}
function aiFullFields(){
  var f = {};
  if(state.company) f['지원 회사'] = state.company;
  if(state.role) f['지원 직무'] = state.role;
  SECTION_ORDER.forEach(function(k){ f[SECTIONS[k].title + '(' + k + ') 초안'] = state.drafts[k].trim() || '(비어 있음)'; });
  return f;
}
function aiDraftIntro(btn, fresh, prev, doneMsg){
  if(!window.WhatamiAI || WhatamiAI.isOffline() || fresh.scaffold){
    currentFree = fresh; renderFree(); if(doneMsg) toast(doneMsg); return;
  }
  var seq = ++aiSeq;
  var wrap = document.getElementById('free-wrap');
  if(prev){ currentFree = prev; renderFree(); } else { wrap.innerHTML = ''; }
  var stop = WhatamiAI.writing(wrap, prev ? '해몽이가 다른 버전으로 다듬는 중이에요…' : '해몽이가 초안을 읽고 다듬는 중이에요… 15초쯤 걸려요');
  WhatamiAI.busy(btn, true);
  WhatamiAI.draft('selfintro', aiFields(fresh.section, prev && !prev.scaffold ? prev.text : ''), [fresh.tone]).then(function(res){
    stop(); WhatamiAI.busy(btn, false);
    if(seq !== aiSeq) return;
    currentFree = fresh;
    if(res.ok && res.data.text){ currentFree.text = res.data.text; currentFree.point = res.data.point; currentFree.ai = true; }
    renderFree();
    if(doneMsg) toast(doneMsg);
  });
}
function paidTones(){
  var tones = [state.tone];
  TONE_ORDER.forEach(function(t){ if(t !== state.tone){ tones.push(t); } });
  return tones.slice(0, 2);
}
function aiUnlock(via, btn){
  if(!window.WhatamiAI){ unlockReport(via === 'confirm'); return; }
  WhatamiAI.busy(btn, true, '해몽이가 세 항목을 다듬는 중… 1분쯤 걸려요');
  WhatamiAI.unlock({tool:'selfintro', fields: aiFullFields(), keys: paidTones(), via: via,
    price:{currency:'clouds', amount:1}, reason:'selfintro_full'}).then(function(r){
    WhatamiAI.busy(btn, false);
    if(!r.ok){ toast(r.error === 'insufficient' ? '☁️ 복구름이 모자라요. 충전하고 다시 열어주세요' : '지금은 열 수 없어요. 잠시 뒤 다시 해주세요'); return; }
    aiFull = r.data;
    unlockReport(via === 'confirm');
  });
}
function aiSection(secKey){
  if(!aiFull || !aiFull.sections) return null;
  return aiFull.sections.filter(function(s){ return s.section === secKey; })[0] || null;
}
/* 풀버전 한 칸: AI가 쓴 글이 있으면 그것, 없으면 템플릿 */
function aiIntroRes(secKey, toneKey){
  var s = aiSection(secKey);
  var p = s && s.polished.filter(function(x){ return x.key === toneKey; })[0];
  if(p){ return {section:secKey, tone:toneKey, text:p.text, scaffold:false, ai:true}; }
  return buildPolishedText(secKey, toneKey);
}
/* 합격 체크: 초안에서 찾은 규칙 체크(흔한 표현·짧음 등) + AI 체크 */
function aiSecChecks(secKey){
  var rule = buildChecks(secKey);
  var s = aiSection(secKey);
  if(!s || !s.checks || !s.checks.length) return rule;
  var keep = rule.filter(function(c){ return c.indexOf('무난해요') === -1; });
  return keep.concat(s.checks.map(escapeHtml)).slice(0, 3);
}

/* ================= 이벤트 ================= */"""

# ---------- 사주로 쓰는 소개글 (profile) ----------
PROFILE_AI_BLOCK = r"""/* ================= 해몽이 AI 연결 (ai.js) =================
   템플릿 소개글을 먼저 만들어 두고, AI가 쓴 소개글이 오면 덮어써요.
   AI가 바쁘거나 실패하면(키 없음·한도·오류) 템플릿 소개글 그대로 보여줘요. */
var aiFull = null;
var aiSeq = 0;
function profileCard(text){
  return {key:state.tone, title:TONES[state.tone].title, emoji:TONES[state.tone].emoji, why:WHY[state.tone], text:text};
}
function aiFields(prev){
  var a = state.answers;
  var birth = '' + state.birth.y + pad2(state.birth.m) + pad2(state.birth.d);
  var f = {};
  var saju = window.WhatamiAI ? WhatamiAI.sajuOf(birth) : '';
  if(saju) f['사주'] = saju;
  f['오행 성향'] = state.element + ' — ' + ELEMENTS[state.element].nick;
  if(state.mbti) f['MBTI'] = state.mbti;
  f['성격'] = optionLabel('personality', a.personality);
  f['주말'] = optionLabel('weekend', a.weekend);
  f['취미'] = optionLabel('hobby', a.hobby);
  f['연애 스타일'] = optionLabel('love', a.love);
  f['만나고 싶은 사람'] = optionLabel('ideal', a.ideal);
  f['직업·라이프스타일'] = optionLabel('job', a.job);
  if(prev) f['방금 초안(이와 다르게)'] = prev;
  return f;
}
function aiDraftProfile(btn, fresh, prev, doneMsg){
  if(!window.WhatamiAI || WhatamiAI.isOffline()){
    currentProfile = fresh; renderFree(); if(doneMsg) toast(doneMsg); return;
  }
  var seq = ++aiSeq;
  var wrap = document.getElementById('profile-wrap');
  if(prev){ currentProfile = prev; renderFree(); } else { wrap.innerHTML = ''; }
  var stop = WhatamiAI.writing(wrap, prev ? '해몽이가 다른 버전을 쓰는 중이에요…' : null);
  WhatamiAI.busy(btn, true);
  WhatamiAI.draft('profile', aiFields(prev ? prev.text : ''), [fresh.key]).then(function(res){
    stop(); WhatamiAI.busy(btn, false);
    if(seq !== aiSeq) return;
    currentProfile = fresh;
    if(res.ok){ WhatamiAI.mergeDrafts([currentProfile], res.data.drafts); }
    renderFree();
    if(doneMsg) toast(doneMsg);
  });
}
function aiUnlock(via, btn){
  if(!window.WhatamiAI){ unlockReport(via === 'confirm'); return; }
  WhatamiAI.busy(btn, true, '해몽이가 풀버전을 쓰는 중…');
  WhatamiAI.unlock({tool:'profile', fields: aiFields(), keys:['serious','warm','witty'], via: via,
    price:{currency:'fragments', amount:1}, reason:'profile_polish'}).then(function(r){
    WhatamiAI.busy(btn, false);
    if(!r.ok){ toast(r.error === 'insufficient' ? '💠 조각이 모자라요. 충전하고 다시 열어주세요' : '지금은 열 수 없어요. 잠시 뒤 다시 해주세요'); return; }
    aiFull = r.data;
    unlockReport(via === 'confirm');
  });
}
function aiPolished(key){
  if(!aiFull || !aiFull.polished) return '';
  var p = aiFull.polished.filter(function(x){ return x.key === key; })[0];
  return p ? p.text : '';
}
function aiChecks(list){ return (aiFull && aiFull.checks && aiFull.checks.length) ? aiFull.checks : list; }

/* ================= 이벤트 ================= */"""

EDITS["profile.html"] = [
    ('<script src="saju.js"></script>', '<script src="saju.js"></script>\n<script src="ai.js"></script>', 1),
    (RULE_NOTE_OLD, RULE_NOTE_NEW, 1),
    ("  renderFree();\n  document.getElementById('result-section').classList.remove('hidden');",
     "  aiDraftProfile(document.getElementById('btn-generate'), currentProfile);\n"
     "  document.getElementById('result-section').classList.remove('hidden');", 1),
    ("  currentProfile.text = composeIntro(state.tone, state.variantIdx);\n  renderFree();\n  toast('다른 버전으로 다시 써봤어요');",
     "  var fresh = profileCard(composeIntro(state.tone, state.variantIdx));\n"
     "  aiDraftProfile(this, fresh, currentProfile, '다른 버전으로 다시 써봤어요');", 1),
    ("    currentProfile.text = composeIntro(state.tone, state.variantIdx);\n    renderFree();\n  }",
     "    var fresh = profileCard(composeIntro(state.tone, state.variantIdx));\n"
     "    aiDraftProfile(null, fresh, currentProfile);\n  }", 1),
    ("<span class=\"tone-tag\">무료 초안</span></div>';",
     "<span class=\"tone-tag\">무료 초안</span>' + (t.ai && window.WhatamiAI ? WhatamiAI.badge() : '') + '</div>';", 1),
    ("composePolished(key)", "(aiPolished(key) || composePolished(key))", 2),
    ("' — 풀버전</h4>';", "' — 풀버전' + (aiPolished(key) && window.WhatamiAI ? WhatamiAI.badge() : '') + '</h4>';", 1),
    ("  notes.push('쓰기 전에 한 번 더 소리 내어 읽어보고, 당신의 말투에 맞게 고쳐 쓰는 게 좋아요.');\n",
     "  if(aiFull && aiFull.tip){ notes.unshift(escapeHtml(aiFull.tip)); }\n"
     "  notes.push('쓰기 전에 한 번 더 소리 내어 읽어보고, 당신의 말투에 맞게 고쳐 쓰는 게 좋아요.');\n", 1),
    ("  CHECKS.forEach(function(c, i){", "  aiChecks(CHECKS).forEach(function(c, i){", 1),
    ("function resetPaid(){\n  state.paid = false;\n", "function resetPaid(){\n  state.paid = false;\n  aiFull = null;\n", 1),
    ("document.getElementById('btn-pay-confirm').addEventListener('click', function(){ unlockReport(true); });",
     "document.getElementById('btn-pay-confirm').addEventListener('click', function(){ aiUnlock('confirm', this); });", 1),
    ("/* ================= 이벤트 ================= */", PROFILE_AI_BLOCK, 1),
]


GEN_INTRO = "polishIntro('motive', state.tone, state.drafts.motive, state.company, state.role)"
EDITS["selfintro.html"] = [
    (re.compile(r"\n<script>\n(?=/\* =+ )"), "\n<script src=\"ai.js\"></script>\n<script>\n", 1),
    (TODO_RE, TODO_NEW, 1),
    ("지금은 <b>규칙 기반으로 만든 다듬기</b>예요. 진짜 AI가 당신의 얘기를 이해해서 써주는 건 아니에요.",
     "해몽이(<b>생성형 AI</b>)가 당신이 쓴 초안을 읽고 다듬은 글이에요. 연결이 바쁠 때는 미리 준비해 둔 틀로 대신 보여드려요.", 1),
    ("  renderFree();\n  document.getElementById('result-section').classList.remove('hidden');",
     "  aiDraftIntro(document.getElementById('btn-generate'), currentFree);\n"
     "  document.getElementById('result-section').classList.remove('hidden');", 1),
    ("  currentFree = " + GEN_INTRO + ";\n  renderFree();\n  toast('다른 버전으로 다시 다듬었어요');",
     "  var fresh = " + GEN_INTRO + ";\n  aiDraftIntro(this, fresh, currentFree, '다른 버전으로 다시 다듬었어요');", 1),
    ("    currentFree = " + GEN_INTRO + ";\n    renderFree();\n  }",
     "    var fresh = " + GEN_INTRO + ";\n    aiDraftIntro(null, fresh, currentFree);\n  }", 1),
    ("<span class=\"tone-tag\">무료 맛보기</span></div>';",
     "<span class=\"tone-tag\">무료 맛보기</span>' + (res.ai && window.WhatamiAI ? WhatamiAI.badge() : '') + '</div>';", 1),
    ("  html += sectionBodyHtml(res);\n  html += '<div class=\"draft-actions no-print\"><button class=\"btn-copy-sm\" data-copy=\"free\">",
     "  html += sectionBodyHtml(res);\n"
     "  if(res.point){ html += '<p class=\"tone-why\">💡 ' + escapeHtml(res.point) + '</p>'; }\n"
     "  html += '<div class=\"draft-actions no-print\"><button class=\"btn-copy-sm\" data-copy=\"free\">", 1),
    ("escapeHtml(POINTS[secKey])", "escapeHtml((aiSection(secKey) && aiSection(secKey).point) || POINTS[secKey])", 1),
    ("      var res = buildPolishedText(secKey, toneKey);", "      var res = aiIntroRes(secKey, toneKey);", 1),
    ("' — 풀버전</h4><span class=\"tone-tag\">전체 완성본</span></div>';",
     "' — 풀버전</h4><span class=\"tone-tag\">전체 완성본</span>' + (res.ai && window.WhatamiAI ? WhatamiAI.badge() : '') + '</div>';", 1),
    ("    buildChecks(secKey).forEach(function(c, i){", "    aiSecChecks(secKey).forEach(function(c, i){", 1),
    ("    var res = buildPolishedText(parts[0], parts[1]);", "    var res = aiIntroRes(parts[0], parts[1]);", 1),
    ("function resetPaid(){\n  state.paid = false;\n", "function resetPaid(){\n  state.paid = false;\n  aiFull = null;\n", 1),
    ("document.getElementById('btn-pay-confirm').addEventListener('click', function(){ unlockReport(true); });",
     "document.getElementById('btn-pay-confirm').addEventListener('click', function(){ aiUnlock('confirm', this); });", 1),
    ("/* ================= 이벤트 ================= */", SELFINTRO_AI_BLOCK, 1),
]


def main():
    only = sys.argv[1:]
    pages = {k: v for k, v in EDITS.items() if not only or k.replace(".html", "") in only}
    bad, out = [], []
    for name, edits in pages.items():
        b, s, p = apply(name, edits)
        bad += b
        out.append((p, s))
    if bad:
        print("\n".join(bad))
        sys.exit(1)
    for p, s in out:
        p.write_bytes(s.encode("utf-8"))
    print("ok", ", ".join(pages))


if __name__ == "__main__":
    main()
