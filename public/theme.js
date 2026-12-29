// A file of its own because the live site doesn't allow scripts written inside the page.
try {
  document.documentElement.dataset.theme = localStorage.getItem("theme") ?? "system";
} catch {}
