/**
 * bridge.js — runs in the page's MAIN world.
 *
 * The only thing that lives here is metadata extraction. A video's category
 * exists solely inside YouTube's player response object, which the isolated
 * content-script world cannot see, so we read it here and hand it over the
 * window.postMessage wall. Nothing in this file touches storage.
 */
(() => {
  "use strict";

  const CHANNEL = "__ytstats_meta__";
  const sent = new Set();

  function publish(playerResponse) {
    const details = playerResponse && playerResponse.videoDetails;
    if (!details || !details.videoId) return;

    const micro =
      (playerResponse.microformat && playerResponse.microformat.playerMicroformatRenderer) || {};
    const meta = {
      videoId: details.videoId,
      title: details.title || "",
      channelName: details.author || micro.ownerChannelName || "",
      channelId: details.channelId || "",
      channelUrl: micro.ownerProfileUrl || "",
      category: micro.category || "",
      duration: Number(details.lengthSeconds) || 0,
    };

    // Player responses are re-emitted constantly (quality changes, ads, retries).
    // Only the first one per video carries new information.
    const stamp = meta.videoId + "|" + meta.category + "|" + meta.channelId;
    if (sent.has(stamp)) return;
    sent.add(stamp);
    if (sent.size > 400) sent.delete(sent.values().next().value);

    window.postMessage({ source: CHANNEL, meta }, location.origin);
  }

  // 1. The response baked into the initial HTML document.
  const initial = () => {
    if (window.ytInitialPlayerResponse) publish(window.ytInitialPlayerResponse);
  };
  initial();
  document.addEventListener("DOMContentLoaded", initial);

  // 2. Soft navigations hand the new page data to this event.
  window.addEventListener("yt-page-data-updated", (e) => {
    const d = e && e.detail;
    if (d && d.pageData && d.pageData.playerResponse) publish(d.pageData.playerResponse);
  });
  window.addEventListener("yt-navigate-finish", (e) => {
    const r = e && e.detail && e.detail.response;
    if (r && r.playerResponse) publish(r.playerResponse);
  });

  // 3. The reliable one: every playback ultimately resolves through /player.
  //    Covers autoplay, Shorts, and any navigation path the events miss.
  const origFetch = window.fetch;
  if (typeof origFetch === "function") {
    window.fetch = function (...args) {
      const result = origFetch.apply(this, args);
      try {
        const req = args[0];
        const url = typeof req === "string" ? req : req && req.url;
        if (url && url.includes("/youtubei/v1/player")) {
          result
            .then((res) => res.clone().json())
            .then(publish)
            .catch(() => {});
        }
      } catch (_) {
        /* never let instrumentation break YouTube's own request */
      }
      return result;
    };
  }
})();
