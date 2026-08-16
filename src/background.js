/**
 * background.js — the only writer of the stats store.
 *
 * Every YouTube tab reports watch-time deltas here rather than editing storage
 * itself, so two tabs playing at once can't clobber each other's read-modify-write.
 */

const KEY = "ytstats.v1";
const MAX_VIDEOS = 5000; // ~1 year of heavy use; oldest records are evicted first
const MAX_DAYS = 400;

const empty = () => ({
  version: 1,
  startedAt: Date.now(),
  totalSeconds: 0,
  totalVideos: 0,
  channels: {}, // channelId -> { name, avatar, url, seconds, videos }
  categories: {}, // category name -> { seconds, videos }
  daily: {}, // YYYY-MM-DD -> seconds
  videos: {}, // videoId -> { s: seconds, c: counted flag }
  order: [], // videoId insertion order, for eviction
});

const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

async function load() {
  const stored = await chrome.storage.local.get(KEY);
  return Object.assign(empty(), stored[KEY]);
}

const save = (data) => chrome.storage.local.set({ [KEY]: data });

// Serialize every mutation: awaits interleave, and a lost update here is a lost hour.
let queue = Promise.resolve();
const serial = (fn) => {
  const run = queue.then(fn, fn);
  queue = run.catch(() => {});
  return run;
};

/**
 * A video counts as "watched" once you've spent real time on it — 30s, or half
 * of it for anything shorter. Without this, every mis-click and every Short you
 * flicked past would inflate the count.
 */
function watchThreshold(duration) {
  if (!duration || duration <= 0) return 30;
  return Math.min(30, Math.max(4, duration * 0.5));
}

function applyTrack(data, { videoId, seconds, meta }) {
  if (!videoId || !(seconds > 0)) return;
  meta = meta || {};

  let rec = data.videos[videoId];
  if (!rec) {
    rec = data.videos[videoId] = { s: 0, c: 0 };
    data.order.push(videoId);
  }
  rec.s += seconds;
  data.totalSeconds += seconds;

  const day = dayKey();
  data.daily[day] = (data.daily[day] || 0) + seconds;

  const channelId = meta.channelId || (meta.channelName ? "name:" + meta.channelName : "");
  let channel = null;
  if (channelId) {
    channel = data.channels[channelId] || (data.channels[channelId] = { name: "", avatar: "", url: "", seconds: 0, videos: 0 });
    channel.seconds += seconds;
    if (meta.channelName) channel.name = meta.channelName;
    if (meta.avatar) channel.avatar = meta.avatar;
    if (meta.channelUrl) channel.url = meta.channelUrl;
  }

  const catName = meta.category || "Uncategorized";
  const category = data.categories[catName] || (data.categories[catName] = { seconds: 0, videos: 0 });
  category.seconds += seconds;

  if (!rec.c && rec.s >= watchThreshold(meta.duration)) {
    rec.c = 1;
    data.totalVideos += 1;
    if (channel) channel.videos += 1;
    category.videos += 1;
  }

  while (data.order.length > MAX_VIDEOS) delete data.videos[data.order.shift()];
  const days = Object.keys(data.daily).sort();
  while (days.length > MAX_DAYS) delete data.daily[days.shift()];
}

async function updateBadge(data) {
  const today = data.daily[dayKey()] || 0;
  const text = today < 60 ? "" : today < 3600 ? `${Math.round(today / 60)}m` : `${(today / 3600).toFixed(1)}h`;
  try {
    await chrome.action.setBadgeText({ text });
    await chrome.action.setBadgeBackgroundColor({ color: "#cc0000" });
  } catch (_) {}
}

/** The shape the UI renders. Sorting and slicing happen here, once. */
function summarize(data) {
  const channels = Object.entries(data.channels)
    .map(([id, c]) => ({ id, ...c }))
    // 5s floor drops mis-clicks without hiding a Short that legitimately counted.
    .filter((c) => c.seconds >= 5)
    .sort((a, b) => b.seconds - a.seconds);

  const categories = Object.entries(data.categories)
    .map(([name, c]) => ({ name, ...c }))
    .filter((c) => c.seconds >= 5)
    .sort((a, b) => b.seconds - a.seconds);

  const daily = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    daily.push({ date: dayKey(d), seconds: data.daily[dayKey(d)] || 0 });
  }

  return {
    totalSeconds: data.totalSeconds,
    totalVideos: data.totalVideos,
    startedAt: data.startedAt,
    channels: channels.slice(0, 5),
    categories,
    daily,
  };
}

chrome.runtime.onMessage.addListener((msg, _sender, respond) => {
  if (!msg || !msg.type) return;

  if (msg.type === "track") {
    serial(async () => {
      const data = await load();
      applyTrack(data, msg);
      await save(data);
      await updateBadge(data);
      respond({ ok: true });
    });
    return true;
  }

  if (msg.type === "stats") {
    serial(async () => respond(summarize(await load())));
    return true;
  }

  if (msg.type === "export") {
    serial(async () => respond(await load()));
    return true;
  }

  if (msg.type === "reset") {
    serial(async () => {
      await save(empty());
      await chrome.action.setBadgeText({ text: "" });
      respond({ ok: true });
    });
    return true;
  }
});
