(function () {
  function boot() {
    const ui = window.AppModules && window.AppModules.ui;
    if (ui && typeof ui.init === 'function') {
      ui.init();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
