/* whatami 행운 구슬: 매일 밤 12시 무료 1개 (로그인 없이, 이 기기 기준) */
(function(){
  function todayKey(){
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function storeKey(){ return 'whatami_orb_used_' + todayKey(); }
  function orbLeft(){
    try { return localStorage.getItem(storeKey()) ? 0 : 1; } catch(e){ return 0; }
  }
  function useOrb(){
    if(orbLeft() <= 0) return false;
    try { localStorage.setItem(storeKey(), '1'); return true; } catch(e){ return false; }
  }
  window.WhatamiOrb = { todayKey: todayKey, left: orbLeft, use: useOrb };
})();
