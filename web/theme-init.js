// Applies the reader's saved theme before first paint, so a dark choice doesn't flash light.
// Classic (non-module) script on purpose: it must run before the page renders. The OS colour
// scheme is never consulted; dark is only ever a choice made with the header toggle.
(function () {
  try {
    if (JSON.parse(localStorage.getItem("gloss.theme.v1")) === "dark") {
      document.documentElement.dataset.theme = "dark";
      var meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute("content", "#121212");
    }
  } catch (e) {
    // Storage blocked: stay light.
  }
})();
