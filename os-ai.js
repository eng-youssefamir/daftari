(() => {
  const ICONS = {
    pen: '<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    target: '<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/></svg>',
    check: '<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
    spark: '<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z"/></svg>'
  };

  function cleanSearchInputs() {
    document.querySelectorAll('input[type="search"], input[placeholder*="بحث"], input[placeholder*="/"]').forEach((el) => {
      const cleaned = (el.getAttribute('placeholder') || '')
        .replace(/\(\s*\/\s*\)/g, '')
        .replace(/\s*\/\s*/g, ' ')
        .trim();
      el.setAttribute('placeholder', cleaned || 'بحث...');
      el.setAttribute('aria-label', 'بحث');
    });
  }

  function attachSectionIcons() {
    const map = [
      { text: 'الدفتر', icon: ICONS.pen },
      { text: 'تركيز اليوم', icon: ICONS.target },
      { text: 'مهام اليوم', icon: ICONS.check },
      { text: 'المساعد', icon: ICONS.spark }
    ];

    document.querySelectorAll('h1, h2, h3, .nav-item, .card-title, a, button').forEach((node) => {
      if (node.dataset.aiIconApplied) return;
      const label = (node.textContent || '').trim();
      const match = map.find((m) => label.includes(m.text));
      if (match) {
        const wrap = document.createElement('span');
        wrap.className = 'ai-icon-wrap';
        wrap.innerHTML = match.icon;
        node.prepend(wrap);
        node.dataset.aiIconApplied = '1';
      }
    });
  }

  function init() {
    document.body.classList.add('theme-ai');
    cleanSearchInputs();
    attachSectionIcons();

    const observer = new MutationObserver(() => {
      cleanSearchInputs();
      attachSectionIcons();
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
