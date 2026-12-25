// Runs before the page is drawn, so it never flashes the wrong look.
(() => {
  let look = new URLSearchParams(location.search).get("look");
  try { look ? localStorage.setItem("look", look) : (look = localStorage.getItem("look")); } catch { /* Storage is off, so start in night. */ }
  document.documentElement.dataset.look = look === "day" ? "day" : "night";
})();
