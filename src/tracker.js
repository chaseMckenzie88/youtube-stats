/**
 * tracker.js — measures watch time from the <video> element itself.
 *
 * Deliberately not derived from YouTube's history or the progress bar: this
 * counts wall-clock seconds during which playback actually advanced, so
 * seeking, buffering, background tabs, ads and 2x speed all behave sensibly.
 */
(() => {
  "use strict";

  const TICK_MS = 1000;
  const FLUSH_EVERY = 10; // ticks
  const MAX_TICK_GAP = 2.5; // s — a throttled timer must not bank the whole gap

  const metaById = new Map();
  let acc = { id: null, seconds: 0 };
  let lastWall = 0;
  let lastMedia = -1;
  let ticks = 0;

  /* ── page inspection ─────────────────────────────────────────────────── */

  function currentVideoId() {
    const path = location.pathname;
    if (path === "/watch") return new URLSearchParams(location.search).get("v");
    const short = path.match(/^\/shorts\/([\w-]+)/);
    return short ? short[1] : null;
  }

  const videoEl = () =>
    document.querySelector("#movie_player video") ||
    document.querySelector("#shorts-player video") ||
    document.querySelector("video.html5-main-video");

  const pick = (selectors) => {
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el) return el;
    }
    return null;
  };

  /** Avatar and channel URL only exist in the DOM — the player response omits them. */
  function domMeta() {
    const out = {};
    const img = pick([
      "ytd-video-owner-renderer #avatar img",
      "#owner #avatar img",
      "ytd-reel-player-overlay-renderer #avatar img",
      "#shorts-inner-container yt-img-shadow img",
    ]);
    if (img && img.src && img.src.startsWith("http")) out.avatar = img.src;

    const link = pick([
      "ytd-video-owner-renderer a.yt-simple-endpoint",
      "#owner ytd-channel-name a",
      "ytd-reel-player-overlay-renderer #channel-name a",
    ]);
    if (link) {
      if (link.href) out.channelUrl = link.href;
      const text = link.textContent.trim();
      if (text) out.channelName = text;
    }
    return out;
  }

  function metaFor(id) {
    const base = metaById.get(id) || { videoId: id };
    const dom = domMeta();
    const v = videoEl();
    return {
      channelId: base.channelId || "",
      channelName: base.channelName || dom.channelName || "",
      channelUrl: base.channelUrl || dom.channelUrl || "",
      avatar: dom.avatar || base.avatar || "",
      category: base.category || "",
      // The element knows the true duration even when the player response didn't.
      duration: (v && isFinite(v.duration) && v.duration) || base.duration || 0,
    };
  }

  /* ── metadata from the MAIN-world bridge ─────────────────────────────── */

  window.addEventListener("message", (e) => {
    if (e.source !== window) return;
    const d = e.data;
    if (!d || d.source !== "__ytstats_meta__" || !d.meta || !d.meta.videoId) return;
    const prev = metaById.get(d.meta.videoId) || {};
    metaById.set(d.meta.videoId, Object.assign(prev, d.meta));
    if (metaById.size > 300) metaById.delete(metaById.keys().next().value);
  });

  /* ── accumulate & report ─────────────────────────────────────────────── */

  function flush() {
    const { id, seconds } = acc;
    if (!id || seconds < 1) return;
    acc = { id: acc.id, seconds: 0 };
    try {
      chrome.runtime.sendMessage(
        { type: "track", videoId: id, seconds, meta: metaFor(id) },
        () => void chrome.runtime.lastError // extension reloaded mid-session
      );
    } catch (_) {
      /* context invalidated — stop reporting, don't break the page */
    }
  }

  function tick() {
    const id = currentVideoId();

    if (id !== acc.id) {
      flush();
      acc = { id, seconds: 0 };
      lastWall = 0;
      lastMedia = -1;
    }
    if (!id) return;

    const v = videoEl();
    if (!v || v.paused || v.ended || v.readyState < 2) {
      lastWall = 0;
      lastMedia = -1;
      return;
    }

    const now = Date.now();
    const media = v.currentTime;
    // Playback genuinely advanced since the last tick? Stalls, buffering and
    // detached players all fail this, which is the point.
    const advanced = lastMedia >= 0 && Math.abs(media - lastMedia) > 0.01;
    if (lastWall && advanced) {
      acc.seconds += Math.min((now - lastWall) / 1000, MAX_TICK_GAP);
    }
    lastWall = now;
    lastMedia = media;

    if (++ticks % FLUSH_EVERY === 0) flush();
  }

  setInterval(tick, TICK_MS);
  document.addEventListener("visibilitychange", () => document.hidden && flush());
  window.addEventListener("pagehide", flush);
  window.addEventListener("yt-navigate-start", flush);
})();
