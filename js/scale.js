/* Масштабирование Zero-блоков: холст 1200 px (десктоп) или 360 px (мобильный)
   растягивается на ширину окна, как в оригинале (upscale = window). */
(function () {
  var root = document.documentElement;
  function apply() {
    var w = root.clientWidth || window.innerWidth;
    var s = w / (w >= 1200 ? 1200 : 360);
    root.style.setProperty('--zs', s);
    root.style.setProperty('--vh-h', (window.innerHeight / s) + 'px');
  }
  apply();
  window.addEventListener('resize', apply);
  window.addEventListener('orientationchange', apply);
  document.addEventListener('DOMContentLoaded', apply);
})();
