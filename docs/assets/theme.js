// Loaded before the page is drawn, so that a chosen theme never flashes.
try {
  const saved = localStorage.getItem("theme");
  if (saved) document.documentElement.dataset.theme = saved;
} catch { /* storage blocked: the theme of the system applies */ }
