/**
 * panel.js — the YouTube-side chrome: a masthead button and the stats dialog.
 *
 * Everything here is built to pass for a native YouTube surface: same masthead
 * button metrics, same dialog radius/scrim, same Roboto stack, same easing.
 */
(() => {
  "use strict";

  const ICON_HOURGLASS =
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
    '<path fill="currentColor" d="M6 2h12a1 1 0 0 1 0 2h-.35l-4.4 8 4.4 8H18a1 1 0 0 1 0 2H6a1 1 0 0 1 0-2h.35l4.4-8-4.4-8H6a1 1 0 0 1 0-2z"/></svg>';

  const LOGO =
    '<svg class="ytst-logo" viewBox="0 0 28.57 20" aria-hidden="true" focusable="false">' +
    '<path fill="#f03" d="M27.97 3.12A3.6 3.6 0 0 0 25.45.6C23.22 0 14.28 0 14.28 0S5.35 0 3.12.6A3.6 3.6 0 0 0 .59 3.12C0 5.35 0 10 0 10s0 4.65.59 6.88a3.6 3.6 0 0 0 2.53 2.52C5.35 20 14.28 20 14.28 20s8.94 0 11.17-.6a3.6 3.6 0 0 0 2.52-2.52C28.57 14.65 28.57 10 28.57 10s0-4.65-.6-6.88z"/>' +
    '<path fill="#fff" d="M11.43 14.29 18.85 10l-7.42-4.29z"/></svg>';

  let scrim = null;
  let button = null;
  let refreshTimer = null;

  const { send } = window.YTStatsView;

  /* ── masthead button ─────────────────────────────────────────────────── */

  function buildButton() {
    const btn = document.createElement("button");
    btn.className = "ytst-btn";
    btn.type = "button";
    btn.title = "YouTube Stats";
    btn.setAttribute("aria-label", "YouTube Stats");
    btn.innerHTML = `${ICON_HOURGLASS}<span class="ytst-btn-text"></span>`;
    btn.addEventListener("click", open);
    return btn;
  }

  function mountButton() {
    if (button && button.isConnected) return;
    const host =
      document.querySelector("ytd-masthead #end #buttons") ||
      document.querySelector("ytd-masthead #end") ||
      document.querySelector("#masthead #end");
    if (!host) return;
    button = button || buildButton();
    host.insertBefore(button, host.firstChild);
    refreshButton();
  }

  async function refreshButton() {
    if (!button) return;
    const data = await send({ type: "stats" });
    if (!data) return;
    const label = button.querySelector(".ytst-btn-text");
    const hours = data.totalSeconds / 3600;
    label.textContent = hours >= 1 ? `${Math.round(hours)}h` : `${Math.round(data.totalSeconds / 60)}m`;
  }

  /* ── dialog ──────────────────────────────────────────────────────────── */

  function buildDialog() {
    scrim = document.createElement("div");
    scrim.className = "ytst-scrim";
    scrim.innerHTML =
      `<div class="ytst-panel ytst-root" role="dialog" aria-modal="true" aria-label="YouTube Stats">` +
      `<header class="ytst-panel-head">` +
      `<div class="ytst-title">${LOGO}<span>Stats</span></div>` +
      `<button class="ytst-icon-btn" data-action="close" aria-label="Close">` +
      `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m12.7 12 5.6 5.6-.7.7-5.6-5.6-5.6 5.6-.7-.7 5.6-5.6-5.6-5.6.7-.7 5.6 5.6 5.6-5.6.7.7z"/></svg>` +
      `</button></header>` +
      `<div class="ytst-content"></div>` +
      `<footer class="ytst-panel-foot">` +
      `<span class="ytst-since"></span>` +
      `<span class="ytst-foot-actions">` +
      `<button class="ytst-link-btn" data-action="export">Export data</button>` +
      `<button class="ytst-link-btn ytst-danger" data-action="reset">Reset stats</button>` +
      `</span></footer></div>`;

    scrim.addEventListener("click", (e) => {
      if (e.target === scrim) close();
    });
    scrim.querySelector('[data-action="close"]').addEventListener("click", close);
    scrim.querySelector('[data-action="export"]').addEventListener("click", window.YTStatsView.exportData);
    scrim.querySelector('[data-action="reset"]').addEventListener("click", (e) =>
      window.YTStatsView.confirmReset(e.currentTarget, () => {
        paint();
        refreshButton();
      })
    );
    document.body.appendChild(scrim);
    return scrim;
  }

  async function paint() {
    const data = await send({ type: "stats" });
    if (!data || !scrim) return;
    window.YTStatsView.render(scrim.querySelector(".ytst-content"), data);
    scrim.querySelector(".ytst-since").textContent = `Tracking since ${window.YTStatsView.shortDate(data.startedAt)}`;
  }

  async function open() {
    if (!scrim) buildDialog();
    await paint();
    scrim.classList.add("ytst-open");
    document.addEventListener("keydown", onKey);
    scrim.querySelector('[data-action="close"]').focus();
  }

  function close() {
    if (!scrim) return;
    scrim.classList.remove("ytst-open");
    document.removeEventListener("keydown", onKey);
    refreshButton();
  }

  const onKey = (e) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
    }
  };

  const isOpen = () => scrim && scrim.classList.contains("ytst-open");

  /* ── lifecycle ───────────────────────────────────────────────────────── */

  mountButton();
  // YouTube rebuilds the masthead on some navigations. A subtree MutationObserver
  // would fire thousands of times a minute here; an isConnected check every 2s costs
  // nothing and re-mounts just as reliably.
  setInterval(mountButton, 2000);
  window.addEventListener("yt-navigate-finish", () => setTimeout(mountButton, 0));

  chrome.storage.onChanged.addListener(() => {
    if (!isOpen()) {
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(refreshButton, 1500);
      return;
    }
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(paint, 2500); // debounce: watch time streams in
  });
})();
