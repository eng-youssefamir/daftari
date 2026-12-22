(function () {
  var d = document.documentElement, l = 'en';
  try { l = localStorage.getItem('ya-lang') || ''; } catch (e) { /* ignore */ }
  if (l !== 'ar' && l !== 'en') l = /^ar/i.test(navigator.language || '') ? 'ar' : 'en';
  function set(x) { d.setAttribute('data-l', x); d.lang = x; d.dir = x === 'ar' ? 'rtl' : 'ltr'; }
  set(l);
  document.addEventListener('click', function (e) {
    if (!e.target.closest('.lang')) return;
    l = l === 'ar' ? 'en' : 'ar'; set(l);
    try { localStorage.setItem('ya-lang', l); } catch (x) { /* ignore */ }
  });
})();
