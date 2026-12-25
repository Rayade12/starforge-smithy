// 전체화면 버튼 (게임 모음 공통). 페이지에 <button data-full> 을 두면 그 버튼이 전체화면 버튼이 됩니다.
// - class="full-corner" 를 붙이면 페이지 오른쪽 위 구석에 놓입니다.
// - 전체화면을 못 쓰는 브라우저(iPhone 등)에서는 버튼이 사라집니다.
(function () {
  'use strict';
  var root = document.documentElement, btns = document.querySelectorAll('[data-full]');
  if (!document.fullscreenEnabled || !root.requestFullscreen) {
    btns.forEach(function (b) { b.remove(); });
    return;
  }
  var css = document.createElement('style');
  css.textContent = '[data-full] svg{display:block;width:1.15em;height:1.15em;fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}' +
    '.full-corner{position:absolute;top:10px;right:12px;z-index:40;width:40px;height:40px;padding:0;display:flex;align-items:center;justify-content:center;' +
    'font-size:19px;border-radius:12px;border:1px solid currentColor;background:transparent;color:inherit;opacity:.8;cursor:pointer}.full-corner:hover{opacity:1}';
  document.head.appendChild(css);
  var OUT = 'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5', IN = 'M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5';
  function show() {
    var on = !!document.fullscreenElement;
    btns.forEach(function (b) {
      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + (on ? IN : OUT) + '"/></svg>';
      b.title = on ? '전체화면 끄기' : '전체화면';
      b.setAttribute('aria-label', b.title); b.setAttribute('aria-pressed', String(on));
    });
  }
  btns.forEach(function (b) {
    b.addEventListener('click', function () {
      (document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen({ navigationUI: 'hide' })).catch(function () { /* 브라우저가 막음 */ });
    });
  });
  document.addEventListener('fullscreenchange', show);
  show();
})();
