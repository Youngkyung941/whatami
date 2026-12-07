/* whatami 오늘 무료 1조각: 매일 밤 12시에 1개 (로그인 없이, 이 기기 기준)
 *
 * 2026-12-07: 받으려면 AdSense 보상형 광고(베타)를 1개 끝까지 봐야 해요.
 *   REWARDED_SLOT — AdSense → 광고 → 광고 단위 기준 → 보상형 광고에서 만든 광고 단위의 slot 번호(숫자).
 *                   비어 있으면 무료 1조각을 줄 수 없어요. left()가 0이고 adReady()가 false예요.
 *   AdSense 보상형 광고 정책을 지켜요:
 *     - 광고 전에 무엇을 하면(광고 1개 끝까지 보기) 무엇을 받는지(오늘 무료 1조각) 알려요.
 *     - 사용자가 '광고 보기'를 직접 눌러야만 광고를 띄워요. 언제든 닫을 수 있어요.
 *     - 끝까지 본 사람에게는 약속한 1조각을 꼭 줘요.
 *
 * 페이지에서 쓰는 법
 *   WhatamiOrb.left()      오늘 받을 수 있는 무료 1조각 수 (0 또는 1)
 *   WhatamiOrb.adReady()   광고 단위가 연결돼 있는지
 *   WhatamiOrb.claim({ what: '다듬은 답장 전체' })
 *       → Promise: 'viewed'(끝까지 봄, 1조각 사용됨) · 'dismissed' · 'noad' · 'cancel' · 'used' · 'error'
 */
(function(){
  var REWARDED_SLOT = '';

  function todayKey(){
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function storeKey(){ return 'whatami_orb_used_' + todayKey(); }
  function adReady(){ return !!REWARDED_SLOT; }
  function orbLeft(){
    if(!adReady()) return 0;
    try { return localStorage.getItem(storeKey()) ? 0 : 1; } catch(e){ return 0; }
  }
  function useOrb(){
    if(orbLeft() <= 0) return false;
    try { localStorage.setItem(storeKey(), '1'); return true; } catch(e){ return false; }
  }

  /* 보상형 광고 1개 불러오기 — 광고 객체 또는 null(보여줄 광고 없음·시간 초과) */
  function loadAd(timeoutMs){
    return new Promise(function(resolve){
      var done = false;
      var timer = setTimeout(function(){ if(!done){ done = true; resolve(null); } }, timeoutMs || 10000);
      try {
        (window.adsbygoogle = window.adsbygoogle || []).push({ params: {
          google_ad_slot: REWARDED_SLOT,
          google_ad_format: 'rewarded',
          google_ad_loaded_callback: function(ad){
            if(done){ try { if(ad) ad.disposeAd(); } catch(e){} return; }
            done = true; clearTimeout(timer); resolve(ad || null);
          }
        }});
      } catch(e){
        if(!done){ done = true; clearTimeout(timer); resolve(null); }
      }
    });
  }

  var CSS_DONE = false;
  function injectCss(){
    if(CSS_DONE) return;
    CSS_DONE = true;
    var s = document.createElement('style');
    s.textContent =
      '.wo-back{position:fixed;inset:0;z-index:9999;background:rgba(8,10,20,.62);display:flex;align-items:flex-end;justify-content:center;padding:16px}' +
      '.wo-sheet{width:100%;max-width:440px;background:var(--card,#fff);color:var(--ink,#222);border:1px solid var(--line,#e5e5e5);border-radius:20px;padding:20px 18px 16px;box-shadow:0 12px 40px rgba(0,0,0,.35);text-align:center}' +
      '.wo-sheet h4{margin:0 0 8px;font-size:17px;font-weight:900}' +
      '.wo-sheet p{margin:0 0 8px;font-size:14px;line-height:1.7;color:var(--muted,#666);word-break:keep-all}' +
      '.wo-sheet .wo-btns{display:grid;gap:8px;margin-top:14px}' +
      '.wo-sheet button{font:inherit;font-weight:800;font-size:15px;border-radius:14px;padding:13px;cursor:pointer}' +
      '.wo-go{background:var(--accent,#E7B95C);color:#1E1B2E;border:0}' +
      '.wo-go[disabled]{opacity:.55;cursor:default}' +
      '.wo-no{background:transparent;color:var(--muted,#666);border:1px solid var(--line,#ddd)}';
    document.head.appendChild(s);
  }

  /* 광고 보고 오늘 무료 1조각 받기 — 받으면 바로 써요(useOrb) */
  function claim(o){
    o = o || {};
    if(!adReady()) return Promise.resolve('noad');
    if(orbLeft() <= 0) return Promise.resolve('used');
    injectCss();
    return new Promise(function(resolve){
      var ad = null, closed = false;
      var back = document.createElement('div');
      back.className = 'wo-back';
      back.setAttribute('role', 'dialog');
      back.setAttribute('aria-modal', 'true');
      back.setAttribute('aria-label', '광고 보고 무료 1조각 받기');
      back.innerHTML =
        '<div class="wo-sheet">' +
          '<h4>🎬 광고 보고 오늘 무료 1조각 받기</h4>' +
          '<p class="wo-msg">광고 1개(5~30초)를 끝까지 보면 오늘 무료 1조각이 바로 쓰여서 <b class="wo-what"></b> 열려요.</p>' +
          '<p style="font-size:12.5px">중간에 닫으면 받을 수 없어요. 무료 1조각은 하루 한 번, 밤 12시에 다시 생겨요.</p>' +
          '<div class="wo-btns"><button type="button" class="wo-go" disabled>광고 불러오는 중…</button>' +
          '<button type="button" class="wo-no">괜찮아요</button></div>' +
        '</div>';
      var what = o.what || '잠긴 내용';
      var last = what.charCodeAt(what.length - 1);
      back.querySelector('.wo-what').textContent = what + ((last >= 0xAC00 && last <= 0xD7A3 && (last - 0xAC00) % 28) ? '이' : '가');
      var go = back.querySelector('.wo-go'), no = back.querySelector('.wo-no');
      function close(){
        closed = true;
        if(back.parentNode) back.parentNode.removeChild(back);
        document.removeEventListener('keydown', onKey);
      }
      function cancel(){
        if(closed) return;
        close();
        if(ad){ try { ad.disposeAd(); } catch(e){} ad = null; }
        resolve('cancel');
      }
      function onKey(e){ if(e.key === 'Escape') cancel(); }
      no.addEventListener('click', cancel);
      back.addEventListener('click', function(e){ if(e.target === back) cancel(); });
      document.addEventListener('keydown', onKey);
      go.addEventListener('click', function(){
        if(!ad || closed) return;
        var shown = ad;
        ad = null;
        close();
        try {
          shown.show(function(result){
            var st = result && result.status;
            if(st === 'viewed'){ useOrb(); resolve('viewed'); }
            else resolve(st === 'dismissed' ? 'dismissed' : 'error');
          });
        } catch(e){ resolve('error'); }
      });
      document.body.appendChild(back);
      loadAd(10000).then(function(a){
        if(closed){ if(a){ try { a.disposeAd(); } catch(e){} } return; }
        if(!a){
          back.querySelector('.wo-msg').textContent = '지금은 보여줄 광고가 없어요. 잠시 뒤 다시 해주세요.';
          go.style.display = 'none';
          no.textContent = '닫기';
          return;
        }
        ad = a;
        go.disabled = false;
        go.textContent = '광고 보기';
        go.focus();
      });
    });
  }

  window.WhatamiOrb = { todayKey: todayKey, left: orbLeft, use: useOrb, adReady: adReady, claim: claim };
})();
