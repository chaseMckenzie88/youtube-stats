/** popup.js — the toolbar view. Same renderer as the in-page panel, one column. */
(() => {
  "use strict";

  const view = window.YTStatsView;
  const root = document.getElementById("root");
  const content = document.getElementById("content");

  // No YouTube page here to inherit html[dark] from, so follow the OS.
  const dark = matchMedia("(prefers-color-scheme: dark)");
  const applyTheme = () => root.setAttribute("data-theme", dark.matches ? "dark" : "light");
  applyTheme();
  dark.addEventListener("change", applyTheme);

  async function paint() {
    const data = await view.send({ type: "stats" });
    if (!data) return;
    view.render(content, data);
    document.getElementById("since").textContent = `Tracking since ${view.shortDate(data.startedAt)}`;
  }

  document.getElementById("export").addEventListener("click", view.exportData);
  document.getElementById("reset").addEventListener("click", (e) => view.confirmReset(e.currentTarget, paint));

  paint();
})();
