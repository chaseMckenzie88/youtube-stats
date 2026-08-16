/**
 * view.js — renders the stats UI. Shared by the in-page panel and the popup.
 *
 * Colour policy (validated, not eyeballed):
 *   Category slices use categorical slots 1–5 in fixed order, and slices are
 *   drawn in slot order so the pairs that ever touch are the *adjacent* pairs
 *   the palette was validated against (worst adjacent CVD dE 8.4 dark / 9.1
 *   light; normal-vision 19.3 / 19.6). No 5-colour set can clear the all-pairs
 *   gate, so ordering is what keeps this readable, not luck.
 *   A category's slot comes from YouTube's own category ordering — never from
 *   its rank — so "Gaming" doesn't change colour the week Music overtakes it.
 */
(() => {
  "use strict";

  /** YouTube's canonical category ordering. Position here decides the colour slot. */
  const CANON = [
    "Film & Animation",
    "Autos & Vehicles",
    "Music",
    "Pets & Animals",
    "Sports",
    "Travel & Events",
    "Gaming",
    "People & Blogs",
    "Comedy",
    "Entertainment",
    "News & Politics",
    "Howto & Style",
    "Education",
    "Science & Technology",
    "Nonprofits & Activism",
  ];
  const SLOTS = 5;
  const canonIndex = (name) => {
    const i = CANON.indexOf(name);
    return i === -1 ? 99 : i;
  };

  /* ── formatting ──────────────────────────────────────────────────────── */

  const nf = new Intl.NumberFormat();
  const esc = (s) =>
    String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function hoursMinutes(sec) {
    let h = Math.floor(sec / 3600);
    let m = Math.round((sec % 3600) / 60);
    if (m === 60) { h += 1; m = 0; }
    return { h, m };
  }
  function duration(sec) {
    const { h, m } = hoursMinutes(sec);
    if (h && m) return `${nf.format(h)}h ${m}m`;
    if (h) return `${nf.format(h)}h`;
    return `${m}m`;
  }
  /** Big number with the unit set smaller — reads as one figure, not a sentence. */
  function durationRich(sec) {
    const { h, m } = hoursMinutes(sec);
    const unit = (u) => `<span class="ytst-unit">${u}</span>`;
    if (h && m) return `${nf.format(h)}${unit("h")} ${m}${unit("m")}`;
    if (h) return `${nf.format(h)}${unit("h")}`;
    return `${m}${unit("m")}`;
  }
  const pct = (part, whole) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
  const shortDate = (ts) => new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  const weekday = (key) => {
    const [y, m, d] = key.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "narrow" });
  };
  const dayLabel = (key) => {
    const [y, m, d] = key.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  };

  /* ── category slices ─────────────────────────────────────────────────── */

  function buildSlices(categories) {
    const total = categories.reduce((s, c) => s + c.seconds, 0);
    const top = categories.slice(0, SLOTS);
    const rest = categories.slice(SLOTS);

    // Slot by canonical position, so a slice's colour is a property of the
    // category rather than of this week's leaderboard.
    const byCanon = top.slice().sort((a, b) => canonIndex(a.name) - canonIndex(b.name) || a.name.localeCompare(b.name));
    const slot = new Map(byCanon.map((c, i) => [c.name, i + 1]));

    const decorate = (c) => ({ ...c, slot: slot.get(c.name), share: pct(c.seconds, total) });
    const other = rest.length
      ? { name: "Other", seconds: rest.reduce((s, c) => s + c.seconds, 0), videos: rest.reduce((s, c) => s + c.videos, 0), slot: 0, count: rest.length }
      : null;
    if (other) other.share = pct(other.seconds, total);

    return {
      total,
      // draw order: slot order around the ring, Other last
      ring: byCanon.map(decorate).concat(other ? [other] : []),
      // legend order: biggest first, which is how people read it
      legend: top.map(decorate).concat(other ? [other] : []),
    };
  }

  /* ── pieces ──────────────────────────────────────────────────────────── */

  const R = 66;
  const CIRC = 2 * Math.PI * R;
  const GAP = 3; // px of arc kept blank between slices — the separation is a gap, never a border

  function donut(slices) {
    if (!slices.total) return "";
    let offset = 0;
    const single = slices.ring.length === 1;
    const arcs = slices.ring
      .map((s, i) => {
        const frac = s.seconds / slices.total;
        const len = single ? CIRC : Math.max(1.5, frac * CIRC - GAP);
        const dash = `${len.toFixed(2)} ${(CIRC - len).toFixed(2)}`;
        const dashOffset = single ? 0 : -(offset + GAP / 2);
        offset += frac * CIRC;
        return (
          `<circle class="ytst-arc" data-i="${i}" r="${R}" cx="90" cy="90" fill="none"` +
          ` stroke="var(--ytst-s${s.slot})" stroke-width="22" stroke-dasharray="${dash}"` +
          ` stroke-dashoffset="${dashOffset.toFixed(2)}"><title>${esc(s.name)} — ${duration(s.seconds)}, ${s.share}%</title></circle>`
        );
      })
      .join("");

    const lead = slices.legend[0];
    return (
      `<div class="ytst-donut-wrap">` +
      `<svg class="ytst-donut" viewBox="0 0 180 180" role="img" aria-label="Watch time by category: ` +
      esc(slices.legend.map((s) => `${s.name} ${s.share}%`).join(", ")) +
      `">${arcs}</svg>` +
      `<div class="ytst-donut-center"><strong>${lead.share}%</strong><span>${esc(lead.name)}</span></div>` +
      `<div class="ytst-tip" hidden></div>` +
      `</div>`
    );
  }

  function legend(slices) {
    return (
      `<ul class="ytst-legend">` +
      slices.legend
        .map((s, i) => {
          const ring = slices.ring.indexOf(s);
          const note = s.slot === 0 ? ` <span class="ytst-legend-sub">(${s.count})</span>` : "";
          return (
            `<li class="ytst-legend-row" data-i="${ring}" tabindex="0">` +
            `<span class="ytst-swatch" style="background:var(--ytst-s${s.slot})"></span>` +
            `<span class="ytst-legend-name">${esc(s.name)}${note}</span>` +
            `<span class="ytst-legend-val">${s.share}%</span>` +
            `<span class="ytst-legend-time">${duration(s.seconds)}</span>` +
            `</li>`
          );
        })
        .join("") +
      `</ul>`
    );
  }

  function categoryTable(categories, total) {
    return (
      `<div class="ytst-table-wrap"><table class="ytst-table">` +
      `<thead><tr><th>Category</th><th>Time</th><th>Share</th><th>Videos</th></tr></thead><tbody>` +
      categories
        .map(
          (c) =>
            `<tr><td>${esc(c.name)}</td><td>${duration(c.seconds)}</td><td>${pct(c.seconds, total)}%</td><td>${nf.format(c.videos)}</td></tr>`
        )
        .join("") +
      `</tbody></table></div>`
    );
  }

  function week(daily) {
    const max = Math.max(...daily.map((d) => d.seconds), 1);
    const todayKey = daily[daily.length - 1].date;
    const bars = daily
      .map((d) => {
        const h = d.seconds > 0 ? Math.max(3, Math.round((d.seconds / max) * 56)) : 0;
        const today = d.date === todayKey ? " ytst-bar-today" : "";
        return (
          `<div class="ytst-bar-col${today}" title="${esc(dayLabel(d.date))} — ${duration(d.seconds)}">` +
          `<div class="ytst-bar-track"><div class="ytst-bar" style="height:${h}px"></div></div>` +
          `<span class="ytst-bar-label">${esc(weekday(d.date))}</span></div>`
        );
      })
      .join("");
    const todaySeconds = daily[daily.length - 1].seconds;
    return (
      `<section class="ytst-card">` +
      `<div class="ytst-card-head"><h3>Last 7 days</h3><span class="ytst-card-note">Today · ${duration(todaySeconds)}</span></div>` +
      `<div class="ytst-bars">${bars}</div>` +
      `</section>`
    );
  }

  function creators(channels) {
    if (!channels.length) {
      return `<p class="ytst-empty-note">No creators tracked yet.</p>`;
    }
    const max = channels[0].seconds || 1;
    return (
      `<ol class="ytst-creators">` +
      channels
        .map((c, i) => {
          const name = c.name || "Unknown channel";
          const avatar = c.avatar
            ? `<img class="ytst-avatar" src="${esc(c.avatar)}" alt="" loading="lazy">`
            : `<span class="ytst-avatar ytst-avatar-fallback">${esc(name.slice(0, 1).toUpperCase())}</span>`;
          const inner =
            `<span class="ytst-rank">${i + 1}</span>${avatar}` +
            `<span class="ytst-creator-body">` +
            `<span class="ytst-creator-name">${esc(name)}</span>` +
            `<span class="ytst-creator-meta">${duration(c.seconds)} watched · ${nf.format(c.videos)} video${c.videos === 1 ? "" : "s"}</span>` +
            `<span class="ytst-creator-track"><span class="ytst-creator-bar" style="width:${Math.max(2, Math.round((c.seconds / max) * 100))}%"></span></span>` +
            `</span>`;
          return c.url
            ? `<li class="ytst-creator"><a class="ytst-creator-link" href="${esc(c.url)}">${inner}</a></li>`
            : `<li class="ytst-creator"><span class="ytst-creator-link">${inner}</span></li>`;
        })
        .join("") +
      `</ol>`
    );
  }

  /* ── assembly ────────────────────────────────────────────────────────── */

  function markup(data) {
    if (!data.totalVideos && data.totalSeconds < 60) {
      return (
        `<div class="ytst-empty">` +
        `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M8 3h8a1 1 0 0 1 0 2v2.2a4 4 0 0 1-1.2 2.9L13 12l1.8 1.9A4 4 0 0 1 16 16.8V19a1 1 0 0 1 0 2H8a1 1 0 0 1 0-2v-2.2a4 4 0 0 1 1.2-2.9L11 12 9.2 10.1A4 4 0 0 1 8 7.2V5a1 1 0 0 1 0-2z"/></svg>` +
        `<h3>No watch time yet</h3>` +
        `<p>Play a video and your stats will start filling in — videos, hours, categories and your top creators.</p>` +
        `</div>`
      );
    }

    const slices = buildSlices(data.categories);
    return (
      `<div class="ytst-grid">` +
      `<div class="ytst-col">` +
      `<div class="ytst-tiles">` +
      `<section class="ytst-tile"><span class="ytst-tile-value">${nf.format(data.totalVideos)}</span><span class="ytst-tile-label">Videos watched</span></section>` +
      `<section class="ytst-tile"><span class="ytst-tile-value">${durationRich(data.totalSeconds)}</span><span class="ytst-tile-label">Time watched</span></section>` +
      `</div>` +
      week(data.daily) +
      `<section class="ytst-card ytst-cats">` +
      `<div class="ytst-card-head"><h3>Categories watched</h3>` +
      (data.categories.length ? `<button class="ytst-link-btn" data-action="toggle-table" aria-pressed="false">Table</button>` : "") +
      `</div>` +
      // Under three slices a donut is just two numbers drawn as a circle — the
      // legend already says it better, so the chart doesn't appear until it earns its place.
      (slices.total
        ? (slices.ring.length >= 3
            ? `<div class="ytst-cat-body">${donut(slices)}${legend(slices)}</div>`
            : `<div class="ytst-cat-body ytst-cat-body-list">${legend(slices)}</div>`) +
          categoryTable(data.categories, slices.total)
        : `<p class="ytst-empty-note">Categories appear once you've watched a full video.</p>`) +
      `</section>` +
      `</div>` +
      `<div class="ytst-col">` +
      `<section class="ytst-card ytst-card-grow">` +
      `<div class="ytst-card-head"><h3>Most-watched creators</h3></div>` +
      creators(data.channels) +
      `</section>` +
      `</div>` +
      `</div>`
    );
  }

  /** Hover/focus parity: the same highlight and the same tooltip from either. */
  function wire(root) {
    const wrap = root.querySelector(".ytst-donut-wrap");
    const cats = root.querySelector(".ytst-cats");

    if (wrap) {
      const svg = wrap.querySelector(".ytst-donut");
      const tip = wrap.querySelector(".ytst-tip");
      const arcs = [...wrap.querySelectorAll(".ytst-arc")];
      const rows = [...root.querySelectorAll(".ytst-legend-row")];

      const clear = () => {
        svg.classList.remove("ytst-dim");
        arcs.forEach((a) => a.classList.remove("ytst-arc-on"));
        rows.forEach((r) => r.classList.remove("ytst-legend-on"));
        tip.hidden = true;
      };
      const show = (i) => {
        const arc = arcs[i];
        const row = rows.find((r) => +r.dataset.i === i);
        if (!arc || !row) return;
        svg.classList.add("ytst-dim");
        arcs.forEach((a) => a.classList.toggle("ytst-arc-on", a === arc));
        rows.forEach((r) => r.classList.toggle("ytst-legend-on", r === row));
        tip.textContent = arc.querySelector("title").textContent;
        tip.hidden = false;
      };

      arcs.forEach((arc, i) => {
        arc.addEventListener("mouseenter", () => show(i));
        arc.addEventListener("mouseleave", clear);
      });
      rows.forEach((row) => {
        const i = +row.dataset.i;
        row.addEventListener("mouseenter", () => show(i));
        row.addEventListener("mouseleave", clear);
        row.addEventListener("focus", () => show(i));
        row.addEventListener("blur", clear);
      });
    }

    const toggle = root.querySelector('[data-action="toggle-table"]');
    if (toggle && cats) {
      toggle.addEventListener("click", () => {
        const on = cats.classList.toggle("ytst-show-table");
        toggle.setAttribute("aria-pressed", String(on));
        toggle.textContent = on ? "Chart" : "Table";
      });
    }
  }

  /* ── shared actions (panel + popup) ──────────────────────────────────── */

  const send = (msg) =>
    new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(msg, (res) => {
          void chrome.runtime.lastError; // extension reloaded mid-session
          resolve(res);
        });
      } catch (_) {
        resolve(null);
      }
    });

  async function exportData() {
    const data = await send({ type: "export" });
    if (!data) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `youtube-stats-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /** Two-step inline confirm — a native confirm() would freeze the page behind it. */
  function confirmReset(btn, onDone) {
    if (btn.dataset.armed) return;
    btn.dataset.armed = "1";
    const original = btn.textContent;
    btn.textContent = "Click again to erase everything";
    const disarm = setTimeout(() => {
      delete btn.dataset.armed;
      btn.textContent = original;
    }, 4000);
    btn.addEventListener(
      "click",
      async () => {
        clearTimeout(disarm);
        delete btn.dataset.armed;
        btn.textContent = original;
        await send({ type: "reset" });
        if (onDone) onDone();
      },
      { once: true }
    );
  }

  window.YTStatsView = {
    render(root, data) {
      root.innerHTML = markup(data);
      wire(root);
    },
    duration,
    shortDate,
    send,
    exportData,
    confirmReset,
  };
})();
