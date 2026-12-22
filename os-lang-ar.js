window.DAFTARI_LANG_AR_OVERRIDE = {
  searchPlaceholder: "بحث...",
  searchAriaLabel: "بحث"
};

(() => {
  const applyArabicSearchText = () => {
    document.querySelectorAll('input[type="search"], input[placeholder*="بحث"], input[placeholder*="/"]').forEach((el) => {
      const current = el.getAttribute('placeholder') || '';
      if (current.includes('/') || current.includes('بحث')) {
        el.setAttribute('placeholder', 'بحث...');
      }
      el.setAttribute('aria-label', 'بحث');
    });
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyArabicSearchText);
  } else {
    applyArabicSearchText();
  }
})();
