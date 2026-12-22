window.DAFTARI_LANG_EN_OVERRIDE = {
  searchPlaceholder: "Search...",
  searchAriaLabel: "Search"
};

(() => {
  const applyEnglishSearchText = () => {
    document.querySelectorAll('input[type="search"], input[placeholder*="Search"], input[placeholder*="/"]').forEach((el) => {
      const current = el.getAttribute('placeholder') || '';
      if (current.includes('/') || current.includes('Search')) {
        el.setAttribute('placeholder', 'Search...');
      }
      el.setAttribute('aria-label', 'Search');
    });
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyEnglishSearchText);
  } else {
    applyEnglishSearchText();
  }
})();
