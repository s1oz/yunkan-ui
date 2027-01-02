import {
  api, ApiError, asList, camId, camName, isOnline,
  fmtTime, fmtDay, eventTitle, eventSnap, eventSnapUrl, fmtBytes, eventList,
  parseExtra, normEvent, eventIsUnread,
} from "./api.js";
import { installMock } from "./mock.js";
import {
  SLOGAN, PRODUCT, CATALOG, PRESETS, GROUPS, COVER_LABEL, OFFICIAL_AREAS, SWITCHABLE_FEATURES,
  loadAddons, saveAddons, applyPreset, isOn, enabledNav,
  moduleById, countEnabled, FIRST_KEY,
} from "./modules.js";
import {
  players, stopPlayer, stopAllPlayers, playMedia, attachHls, attachMpegts, attachWhep, catchUpLive,
  applyMediaVolume, setMediaVolumeGetter, mediaVolume,
} from "./media.js";
import { createEventIngress } from "./event-ingress.mjs";
import { createReplaySegmentTools } from "./replay-segments.mjs";

installMock(api);

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));

const I = {
  mark: `<svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 9c2.4-4.2 5.3-6.2 6-6.2S12.6 4.8 15 9c-2.4 4.2-5.3 6.2-6 6.2S5.4 13.2 3 9z"/><circle cx="9" cy="9" r="2.3"/></svg>`,
  cam: `<svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="2" y="4" width="9" height="8" rx="1.5"/><path d="m11 7 3-1.5v5L11 9"/></svg>`,
  bolt: `<svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M8 2 4 9h3.5L6.2 14 12 7H8.4L10 2z"/></svg>`,
  clock: `<svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="8" cy="8" r="6"/><path d="M8 5v3l2 1.5"/></svg>`,
  user: `<svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="8" cy="6" r="2.2"/><path d="M3.5 13c.6-2.4 2.2-3.5 4.5-3.5s3.9 1.1 4.5 3.5"/></svg>`,
  chip: `<svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="4" y="4" width="8" height="8" rx="1.5"/><path d="M8 2v2M8 12v2M2 8h2M12 8h2"/></svg>`,
  plug: `<svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M6 2v4M10 2v4M4.5 6h7v3a3.5 3.5 0 0 1-7 0z"/></svg>`,
  gear: `<svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="8" cy="8" r="2"/><path d="M8 3v1.5M8 11.5V13M3 8h1.5M11.5 8H13"/></svg>`,
  grid: `<svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="3" width="4" height="4" rx=".8"/><rect x="9" y="3" width="4" height="4" rx=".8"/><rect x="3" y="9" width="4" height="4" rx=".8"/><rect x="9" y="9" width="4" height="4" rx=".8"/></svg>`,
  home: `<svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 7.5 8 3l5 4.5V13a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/></svg>`,
  x: `<svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m3 3 8 8M11 3 3 11"/></svg>`,
  play: `<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M5 2.7a.8.8 0 0 0-1.2.7v9.2a.8.8 0 0 0 1.2.7l7.5-4.6a.8.8 0 0 0 0-1.4z"/></svg>`,
  disk: `<svg width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.7"><ellipse cx="6.5" cy="4" rx="4.2" ry="1.6"/><path d="M2.3 4v5.2c0 .9 1.9 1.6 4.2 1.6s4.2-.7 4.2-1.6V4"/><path d="M2.3 6.6c0 .9 1.9 1.6 4.2 1.6s4.2-.7 4.2-1.6"/></svg>`,
  alert: `<svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M8 3.2 2.6 13h10.8L8 3.2z"/><path d="M8 7v3.2M8 12.2v.2"/></svg>`,
  ext: `<svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M8 3h5v5M13 3 7 9"/><path d="M11 8.5V12H3V4h3.5"/></svg>`,
  sun: `<svg width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="7.5" cy="7.5" r="3"/><path d="M7.5 1.5v1.5M7.5 12v1.5M1.5 7.5H3M12 7.5h1.5M3.2 3.2l1.1 1.1M10.7 10.7l1.1 1.1M3.2 11.8l1.1-1.1M10.7 4.3l1.1-1.1"/></svg>`,
  moon: `<svg width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M13 9.2A5.2 5.2 0 0 1 6.8 2 5.4 5.4 0 1 0 13 9.2z"/></svg>`,
  panel: `<svg width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="2" y="3" width="11" height="10" rx="1.5"/><path d="M9.5 3v10"/></svg>`,
  lock: `<svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="7" width="8" height="6" rx="1"/><path d="M5 7V5.2a2 2 0 0 1 4 0V7"/></svg>`,
  unlock: `<svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="7" width="8" height="6" rx="1"/><path d="M5 7V5.2a2 2 0 0 1 3.7-.9"/></svg>`,
  vol: `<svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M2.5 6.2h2.2L8 3.8v8.4L4.7 9.8H2.5z"/><path d="M10 5.5a2.4 2.4 0 0 1 0 5"/></svg>`,
};
const ICONS = { cam: I.cam, bolt: I.bolt, clock: I.clock, user: I.user, chip: I.chip, plug: I.plug, gear: I.gear, grid: I.grid, home: I.home };

const NAV_KEY = "yunkan.navOn";
const LAYOUT_KEY = "yunkan.mosaicLayout";
const THEME_KEY = "yunkan.theme";
const LIVE_KEY = "yunkan.livePrefs";
const ORIG_KEY = "yunkan.origUi";
const RAIL_KEY = "yunkan.railOn";
const LOCK_KEY = "yunkan.layoutLock";
const REPLAY_RAIL_LIMIT = 60;

const S = {
  route: "home",
  me: null,
  license: null,
  cameras: [],
  unread: 0,
  selected: null,
  q: "",
  identityTab: "people",
  trainTab: "jobs",
  integTab: "gb28181",
  sysTab: "overview",
  evType: "",
  evCam: "",
  event: null,
  events: [],
  recent: [],
  replayCam: "",
  replayAt: 0,
  replaySpeed: 1,
  replayPlaying: false,
  replayLive: false,
  replaySegs: [],
  replayTails: [],
  replayEventId: null,
  replayAllEvents: [],
  playGen: 0,
  grants: {},
  _snapTimer: 0,
  modal: null,
  addons: loadAddons(),
  expandMod: null,
  pack: {},
  navOn: localStorage.getItem(NAV_KEY) !== "0",
  theme: localStorage.getItem(THEME_KEY) || "night",
  mosaicLayout: null,
  liveAudioId: null,
  railOn: localStorage.getItem(RAIL_KEY) !== "0",
  layoutLock: localStorage.getItem(LOCK_KEY) === "1",
  replayEvAll: false,
  tlStart: 0,
  tlEnd: 0,
  eventPop: null,
  eventTrack: null,
  showBoxes: true,
  showTrack: true,
  livePrefs: {},
  alerts: [],
  logs: [],
  tripwires: null,
  eventExtra: {},
};

const zoomMap = new Map();
let mosaicObs = null;
let replayTimer = 0;
let replayMedia = null;
let clockTimer = 0;

const blobs = new Set();
function blobUrl(b) { const u = URL.createObjectURL(b); blobs.add(u); return u; }
function wipeBlobs() {
  const keep = new Set();
  $$("img").forEach((img) => {
    if (img.isConnected && img.src && img.src.startsWith("blob:")) keep.add(img.src);
  });
  for (const u of [...blobs]) {
    if (keep.has(u)) continue;
    URL.revokeObjectURL(u);
    blobs.delete(u);
  }
}

function mosaicAlive() {
  return !!$("#home-keep .mtile");
}
function stopPagePlayers() {
  resetReplayMedia();
  for (const key of [...players.keys()]) {
    if (mosaicAlive() && (key.startsWith("tile-") || key.startsWith("aac-"))) continue;
    stopPlayer(key);
  }
}
function discardMosaic() {
  document.body.classList.remove("yk-home", "tile-fs");
  const keep = $("#home-keep");
  if (keep) keep.innerHTML = "";
  S._mosaicKey = "";
  for (const key of [...players.keys()]) {
    if (key.startsWith("tile-") || key.startsWith("aac-")) stopPlayer(key);
  }
}
function stopTilePlayers(id) {
  stopPlayer("tile-" + id);
  stopPlayer("aac-" + id);
}

function toast(msg, kind = "") {
  const t = document.createElement("div");
  t.className = `toast ${kind}`;
  t.textContent = msg;
  $("#toasts").append(t);
  setTimeout(() => t.remove(), 3200);
}

function parseHash() {
  const h = (location.hash || "#/home").replace(/^#/, "");
  const [path, qs] = h.split("?");
  const parts = path.split("/").filter(Boolean);
  const query = Object.fromEntries(new URLSearchParams(qs || ""));
  return { parts, query };
}
function go(to) { location.hash = to.startsWith("#") ? to : `#${to}`; }
function hashPath() { return (location.hash || "#/home").replace(/^#/, ""); }
function goSystemTab(tab) {
  S.sysTab = tab || "overview";
  const next = `/system?tab=${encodeURIComponent(S.sysTab)}`;
  if (hashPath() === next) return render();
  go(next);
}
function feat(mod, id) { return isOn(S.addons, mod, id); }
function persistAddons() { saveAddons(S.addons); }

function origSettingsUrl(area = "settings") {
  const path = OFFICIAL_AREAS[area]?.[1] || OFFICIAL_AREAS.settings[1];
  const saved = localStorage.getItem(ORIG_KEY);
  if (saved) {
    try {
      const configured = new URL(saved, location.href);
      if (["http:", "https:"].includes(configured.protocol)) {
        if (area === "settings") return configured.href;
        const prefix = configured.pathname.replace(/\/settings(?:\/.*)?$/, "").replace(/\/$/, "");
        return new URL(prefix + path, configured.origin).href;
      }
    } catch {}
  }
  // Official YunKan web admin defaults to :23406 on the same host (not a fixed IP).
  return `${location.protocol}//${location.hostname}:23406${path}`;
}

function themeIsDay() {
  let t = S.theme || "night";
  if (t === "system") t = matchMedia("(prefers-color-scheme: light)").matches ? "day" : "night";
  if (t === "blue") t = "night";
  return t === "day";
}
function applyTheme() {
  document.documentElement.dataset.theme = themeIsDay() ? "day" : "night";
}

const LIVE_TRANSPORTS = { webrtc: "WebRTC", mpegts: "MPEG-TS", hls: "HLS" };
const LIVE_TRANSPORT_ORDER = Object.keys(LIVE_TRANSPORTS);

function loadLivePrefs() {
  try { S.livePrefs = JSON.parse(localStorage.getItem(LIVE_KEY) || "{}") || {}; }
  catch { S.livePrefs = {}; }
  if (!S.livePrefs.cams) S.livePrefs.cams = {};
  if (typeof S.livePrefs.muted !== "boolean") S.livePrefs.muted = true;
  if (!LIVE_TRANSPORT_ORDER.includes(S.livePrefs.transport)) S.livePrefs.transport = "webrtc";
  const vol = Number(S.livePrefs.volume);
  S.livePrefs.volume = Number.isFinite(vol) ? Math.max(0, Math.min(1, vol)) : 1;
  if (Object.prototype.hasOwnProperty.call(S.livePrefs, "audioId")) {
    S.liveAudioId = S.livePrefs.audioId || null;
  }
}
function liveVolume() {
  const v = Number(S.livePrefs && S.livePrefs.volume);
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1;
}
function setLiveVolume(v) {
  const n = Math.max(0, Math.min(1, Number(v)));
  S.livePrefs.volume = Number.isFinite(n) ? n : 1;
  localStorage.setItem(LIVE_KEY, JSON.stringify(S.livePrefs));
  applyMediaVolume();
}
function volHtml(extraClass = "") {
  const n = Math.round(liveVolume() * 100);
  return `<label class="vol-ctl ${extraClass}" title="音量 ${n}%">${I.vol}<input type="range" min="0" max="100" step="1" value="${n}" data-act="vol" aria-label="音量" /></label>`;
}
function defaultAudioCamId() {
  const cams = S.cameras || [];
  const hit = cams.find((c) => isOnline(c) && camId(c)) || cams.find((c) => camId(c));
  return hit ? camId(hit) : null;
}
function ensureDefaultLiveAudio() {
  if (Object.prototype.hasOwnProperty.call(S.livePrefs, "audioId")) {
    S.liveAudioId = S.livePrefs.audioId || null;
    return;
  }
  const id = defaultAudioCamId();
  S.liveAudioId = id;
  S.livePrefs.audioId = id;
  if (id) S.livePrefs.cams[id] = { ...livePref(id), muted: false };
  localStorage.setItem(LIVE_KEY, JSON.stringify(S.livePrefs));
}
function livePref(id) {
  const g = S.livePrefs || {};
  const p = (g.cams && g.cams[id]) || {};
  return {
    muted: typeof p.muted === "boolean" ? p.muted : (typeof g.muted === "boolean" ? g.muted : true),
  };
}
function setLivePref(id, patch) {
  if (!S.livePrefs.cams) S.livePrefs.cams = {};
  if (id) S.livePrefs.cams[id] = { ...livePref(id), ...patch };
  else Object.assign(S.livePrefs, patch);
  if (typeof patch.muted === "boolean" && !id) S.livePrefs.muted = patch.muted;
  localStorage.setItem(LIVE_KEY, JSON.stringify(S.livePrefs));
}

try { S.mosaicLayout = JSON.parse(localStorage.getItem(LAYOUT_KEY) || "null"); } catch { S.mosaicLayout = null; }
loadLivePrefs();
setMediaVolumeGetter(liveVolume);
applyTheme();
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (S.theme === "system") applyTheme(); });

function toMs(v) {
  if (v == null || v === "") return 0;
  if (typeof v === "number") {
    if (v > 1e12) return v;
    if (v > 1e9) return v * 1000;
    return v;
  }
  const n = Date.parse(v);
  return Number.isNaN(n) ? 0 : n;
}
function pad2(n) { return String(n).padStart(2, "0"); }
function fmtStamp(ms) {
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return "—";
  return `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}
function fmtClockMs(ms) {
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return "--:--:--";
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

async function loadMe() {
  const account = S._accountGen;
  const me = await api.get("/api/me").catch(() => api.get("/api/auth/me"));
  if (S._accountGen === account) S.me = me;
}
async function loadCameras() {
  const account = S._accountGen;
  const cameras = asList(await api.get("/api/cameras"), ["cameras"]);
  if (S._accountGen !== account) return;
  S.cameras = cameras;
  if (!S.selected && S.cameras[0]) S.selected = camId(S.cameras[0]);
}
async function loadUnread(force = false) {
  const account = S._accountGen;
  if (!force && S._unreadAt && Date.now() - S._unreadAt < 8000) return S.unread;
  try {
    const d = await api.get("/api/events/unread-count");
    if (S._accountGen !== account) return;
    S.unread = Number(d?.count ?? d?.unread ?? d ?? 0);
  } catch { if (S._accountGen !== account) return; S.unread = 0; }
  S._unreadAt = Date.now();
  return S.unread;
}
async function loadAlerts() {
  const account = S._accountGen;
  try {
    const sc = S.pack.selfCheck || await api.get("/api/system/self-check");
    if (S._accountGen !== account) return;
    S.pack.selfCheck = sc;
    S.alerts = asList(sc, ["findings", "issues", "alerts"]);
    if (!S.alerts.length && Array.isArray(sc?.findings)) S.alerts = sc.findings;
  } catch { if (S._accountGen === account) S.alerts = []; }
}

async function loadShellPack(force = false) {
  const account = S._accountGen;
  if (!force && S._packAt && Date.now() - S._packAt < 15000) return;
  const [metrics, space, status, selfCheck] = await Promise.all([
    api.get("/api/system/metrics").catch(() => S.pack.metrics),
    api.get("/api/storage/space").catch(() => S.pack.space),
    api.get("/api/system/status").catch(() => S.pack.status),
    api.get("/api/system/self-check").catch(() => S.pack.selfCheck),
  ]);
  if (S._accountGen !== account) return;
  S.pack = { ...S.pack, metrics, space, status, selfCheck };
  S._packAt = Date.now();
  S.alerts = asList(selfCheck, ["findings", "issues", "alerts"]);
  if (!S.alerts.length && Array.isArray(selfCheck?.findings)) S.alerts = selfCheck.findings;
}

const FINDING_WHY = {
  ep_init_failed: "加速引擎初始化失败",
  device_missing: "没有可用的加速设备",
  no_igpu: "未检测到核显",
  gpu_not_available: "加速设备不可用",
};
function findingText(f) {
  if (f == null) return "";
  if (typeof f === "string") return f;
  if (f.message) return f.message;
  const id = f.id || f.code || "";
  const why = FINDING_WHY[f.reason] || f.reason || "加速未生效";
  if (id === "inference_cpu_fallback") {
    return `AI 推理配置为 ${f.configured || "加速后端"}，实际跑在 ${f.effective || "CPU"} 上（${why}）。不是宕机：检测还在工作，只是没用上加速设备，CPU 会更忙。`;
  }
  if (id === "decode_fallback") {
    return `视频解码回退到软件解码（${why}）。画面仍能看，CPU 占用会升高。`;
  }
  return id || JSON.stringify(f);
}
function findingHtml(list) {
  const findings = list || [];
  if (!findings.length) return "";
  return `<div class="sheet findings" style="margin-bottom:10px"><h3 style="margin-top:0">自检</h3>
    ${findings.map((f) => `<p class="finding ${esc(f.severity || f.level || "warn")}">${esc(findingText(f))}</p>`).join("")}</div>`;
}

async function loadTripwires() {
  const account = S._accountGen;
  if (Array.isArray(S.tripwires)) return S.tripwires;
  try { const list = asList(await api.get("/api/tripwires"), ["tripwires"]); if (S._accountGen !== account) return []; S.tripwires = list; }
  catch { if (S._accountGen === account) S.tripwires = []; }
  return S.tripwires;
}

function mergeEventExtras(list, full) {
  if (!list?.length || !full?.length) return list;
  const byId = {};
  for (const e of full) byId[String(e.id)] = e;
  for (const e of list) {
    const f = byId[String(e.id)];
    if (!f) continue;
    const extra = { ...parseExtra(e), ...parseExtra(f) };
    e.extra = extra;
    if (typeof f.unread === "boolean") e.unread = f.unread;
    else if (f && typeof f === "object") e.unread = eventIsUnread({ ...e, ...f });
    if (!e.direction_label) e.direction_label = f.direction_label || extra.direction_label || "";
    if (!e.direction) e.direction = f.direction || extra.direction;
    if (!e.event_subtype) e.event_subtype = f.event_subtype || extra.event_subtype || "";
    if (!e.summary && f.summary) e.summary = f.summary;
    if (!e.summary_zh && f.summary_zh) e.summary_zh = f.summary_zh;
  }
  return list;
}

function extraLooksEmpty(e) {
  const x = parseExtra(e);
  return !x.direction_label && !x.direction && !x.tripwire_name && !x.tripwire_id
    && !x.tripwire_line && !(Array.isArray(x.detections) && x.detections.length);
}

async function hydrateEventExtras(list) {
  const account = S._accountGen;
  if (!list?.length) return list;
  const missing = list.filter((e) => extraLooksEmpty(e) && !S.eventExtra[e.id]).slice(0, 16);
  if (missing.length) {
    await Promise.all(missing.map(async (e) => {
      try {
        const d = await api.get(`/api/events/${encodeURIComponent(e.id)}`);
        if (S._accountGen !== account) return;
        if (d) S.eventExtra[e.id] = parseExtra(d);
      } catch {}
    }));
  }
  if (S._accountGen !== account) return;
  for (const e of list) {
    const cached = S.eventExtra[e.id];
    if (cached && typeof cached === "object") e.extra = { ...parseExtra(e), ...cached };
  }
  return list;
}

async function loadRecentEvents(force = false) {
  const account = S._accountGen;
  if (!force && S.recent.length && Date.now() - (S._recentAt || 0) < 10000) return S.recent;
  let list = [];
  try { list = eventList(await api.get("/api/events/recent", { limit: 80 })); } catch {}
  if (!list.length) {
    try { list = eventList(await api.get("/api/events", { limit: 80 })); } catch {}
  } else if (list.some(extraLooksEmpty)) {
    try { mergeEventExtras(list, eventList(await api.get("/api/events", { limit: 80 }))); } catch {}
  }
  if (S._accountGen !== account) return;
  await loadTripwires();
  if (list.some(extraLooksEmpty)) await hydrateEventExtras(list);
  if (S._accountGen !== account) return;
  const incoming = list.sort((a, b) => toMs(b.event_time) - toMs(a.event_time));
  const seen = new Set(incoming.map((e) => String(e.id)));
  const pending = (S.recent || []).filter((e) => e && e.id != null && !seen.has(String(e.id)) && S._liveSeen?.has(String(e.id)));
  S.recent = [...pending, ...incoming].sort((a, b) => toMs(b.event_time) - toMs(a.event_time)).slice(0, 80);
  S._recentAt = Date.now();
  return S.recent;
}

const LIVE_IGNORE = new Set(["hello", "ping", "keepalive", "heartbeat", "ready", "connected"]);

function takeSseFrames(buffer) {
  const parts = String(buffer || "").split(/\r?\n\r?\n/);
  const rest = parts.pop() ?? "";
  const frames = [];
  for (const block of parts) {
    if (!block.trim()) continue;
    let name = "message";
    const data = [];
    for (const line of block.split(/\r?\n/)) {
      if (!line || line.startsWith(":")) continue;
      if (line.startsWith("event:")) name = line.slice(6).trim();
      else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
    }
    frames.push({ name, data: data.join("\n") });
  }
  return { frames, rest };
}

function liveNorm(raw) {
  if (!raw || typeof raw !== "object") return null;
  const hasRead = ["unread", "is_unread", "is_read", "read", "has_read", "read_at"].some((k) => k in raw);
  const ev = normEvent(raw);
  if (!ev || ev.id == null || ev.id === "") return null;
  if (!hasRead) ev.unread = true;
  if (!ev.camera_name && ev.camera_id) {
    const cam = S.cameras.find((c) => camId(c) === String(ev.camera_id));
    if (cam) ev.camera_name = camName(cam);
  }
  return ev;
}

function eventsFromStreamPayload(payload, name) {
  if (LIVE_IGNORE.has(String(name || "").toLowerCase())) return [];
  if (payload == null) return [];
  if (typeof payload === "string") {
    try { payload = JSON.parse(payload); } catch { return []; }
  }
  if (Array.isArray(payload)) return payload.flatMap((p) => eventsFromStreamPayload(p, name));
  if (typeof payload !== "object") return [];
  const kind = String(payload.type || payload.kind || "").toLowerCase();
  if (LIVE_IGNORE.has(kind)) return [];
  if (Array.isArray(payload.events)) return payload.events.flatMap((p) => eventsFromStreamPayload(p, name));
  const nested = [payload.event, payload.payload, payload.data, payload.item]
    .find((v) => v && typeof v === "object" && !Array.isArray(v));
  const src = nested && (nested.id != null || nested.event_id != null || nested.camera_id != null || nested.type || nested.event_type)
    ? { ...payload, ...nested }
    : payload;
  if (src.id == null && src.event_id == null) return [];
  const ev = liveNorm(src);
  return ev ? [ev] : [];
}

function knownEvent(id) {
  const s = String(id);
  if (S._liveSeen?.has(s)) return true;
  return [...(S.recent || []), ...(S.events || []), ...(S.replayAllEvents || [])].some((e) => e && String(e.id) === s);
}

function eventTypeKey(ev) {
  const raw = String(ev?.type || ev?.event_type || ev?.label || ev?.extra?.detections?.[0]?.label || "").toLowerCase();
  if (raw === "car" || raw === "truck" || raw === "bus" || raw === "vehicle") return "vehicle";
  if (raw === "cat" || raw === "dog" || raw === "pet" || raw === "bird") return "pet";
  if (raw === "human" || raw === "people" || raw === "person") return "person";
  return raw;
}

function eventMatchesFilters(ev) {
  if (S.evCam && String(ev.camera_id) !== String(S.evCam)) return false;
  if (S.evType && eventTypeKey(ev) !== S.evType) return false;
  if (S.q) {
    const blob = `${ev.summary || ""} ${ev.summary_zh || ""} ${ev.camera_name || ""} ${eventTitle(ev)}`.toLowerCase();
    if (!blob.includes(String(S.q).toLowerCase())) return false;
  }
  return true;
}

function unreadChipHtml(u, n) {
  const count = n > 99 ? "99+" : String(n || "");
  return `<button class="unread-chip" data-act="open-unread" data-id="${esc(u.id)}" title="${esc([u.camera_name || "事件", fmtTime(u.event_time)].filter(Boolean).join(" · "))}">
          <span class="unread-thumb">
            ${eventSnap(u) ? `<img data-src="${esc(eventSnapUrl(u, { w: 160 }))}" alt="" />` : ""}
            ${n ? `<span class="count">${count}</span>` : ""}
          </span>
          <span class="unread-meta"><b>${esc(u.camera_name || "事件")}</b><i>${esc(fmtTime(u.event_time))}</i></span>
        </button>`;
}

let liveStop = null;
let livePullTimer = 0;

function stopLiveEvents() {
  if (livePullTimer) { clearTimeout(livePullTimer); livePullTimer = 0; }
  if (liveStop) liveStop();
  liveStop = null;
  S._liveEvents = false;
}

function schedulePull() {
  if (livePullTimer || !api.token || api.demo) return;
  livePullTimer = setTimeout(() => {
    livePullTimer = 0;
    pullNewEvents().catch(() => {});
  }, 400);
}

async function enrichLiveEvent(ev) {
  if (!ev?.id) return ev;
  if (ev.summary || ev.summary_zh || ev.snapshot_url || ev.title) return ev;
  try {
    const d = await api.get(`/api/events/${encodeURIComponent(ev.id)}`);
    if (d && typeof d === "object") return liveNorm({ ...ev, ...d, id: ev.id, unread: ev.unread }) || ev;
  } catch {}
  return ev;
}

const tileEventTimers = new WeakMap();

function highlightEventCamera(cameraId) {
  const tile = $$("#home-keep .mtile").find((el) => el.dataset.id === String(cameraId ?? ""));
  if (!tile) return;
  clearTimeout(tileEventTimers.get(tile));
  tile.classList.add("has-new-event");
  tileEventTimers.set(tile, setTimeout(() => {
    tile.classList.remove("has-new-event");
    tileEventTimers.delete(tile);
  }, 3200));
}

function paintLiveEvent(ev) {
  if (ev.unread) S.unread = (Number(S.unread) || 0) + 1;
  const route = S.route === "live" ? "home" : S.route;
  if (route === "home" && $("#home-keep .rail-list")) {
    refreshHomeRail();
    const rail = $("#home-keep .rail-list");
    if (rail) hydrate(rail);
  }
  if (route === "events" && eventMatchesFilters(ev)) {
    S.events.unshift(ev);
    if (S.events.length > 80) S.events.length = 80;
    const list = $(".ev-stage .rail-list");
    if (list) {
      list.querySelector(":scope > .empty")?.remove();
      list.insertAdjacentHTML("afterbegin", eventCard(ev, { act: "select-ev", compactVideo: true }));
      const card = list.firstElementChild;
      if (card) hydrate(card);
    }
    if (!S.event) {
      S.event = ev;
      const view = $("#ev-view");
      if (view) {
        view.innerHTML = eventStageHtml(ev);
        hydrate(view).then(() => bindEventOverlay());
      }
    }
  }
  for (const [key, page] of Object.entries(S._replayRailPages || {})) {
    if ((!key || String(ev.camera_id) === key) && page.rows && !page.rows.some((row) => String(row.id) === String(ev.id))) {
      page.rows = [ev, ...page.rows];
      if (page.total != null) page.total++;
    }
  }
  if (route === "replay") {
    const when = toMs(ev.event_time);
    if (!S._hasRecordingTail || (when >= S.tlStart && when <= S.tlEnd)) {
      S.replayAllEvents = [ev, ...(S.replayAllEvents || []).filter((e) => String(e.id) !== String(ev.id))];
      if ($("#tl")) refreshTimelineDom();
    }
    refreshReplayRail();
  }
  syncUnreadUi();
  const when = toMs(ev.event_time);
  if (!when || when > Date.now() - 2 * 60 * 1000) {
    const who = ev.camera_name || ev.camera_id || "摄像机";
    toast(`${who} · ${eventTitle(ev)}`);
    if (route === "home" && ev.unread) highlightEventCamera(ev.camera_id);
  }
}

const acceptLiveEvent = createEventIngress({
  state: S, normalize: liveNorm, known: knownEvent, enrich: enrichLiveEvent, paint: paintLiveEvent,
});

async function pullNewEvents() {
  if (!api.token || api.demo) return;
  let list = [];
  try { list = eventList(await api.get("/api/events/recent", { limit: 30 })); }
  catch {
    try { list = eventList(await api.get("/api/events", { limit: 30 })); } catch { return; }
  }
  list.sort((a, b) => toMs(a.event_time) - toMs(b.event_time));
  for (const ev of list) {
    if (!knownEvent(ev.id)) await acceptLiveEvent(ev);
  }
}

async function onSseFrame(frame) {
  const name = String(frame?.name || "message").toLowerCase();
  if (!frame?.data || LIVE_IGNORE.has(name)) return;
  let payload = frame.data;
  try { payload = JSON.parse(frame.data); }
  catch { schedulePull(); return; }
  const list = eventsFromStreamPayload(payload, name);
  if (!list.length) {
    const kind = String(payload?.type || payload?.kind || "").toLowerCase();
    if (!LIVE_IGNORE.has(kind)) schedulePull();
    return;
  }
  for (const ev of list) await acceptLiveEvent(ev);
}

async function consumeEventStream(signal) {
  let ticket = "";
  try {
    const t = await api.post("/api/auth/sse-ticket", {});
    ticket = typeof t === "string" ? t : (t?.ticket || t?.token || t?.sse_ticket || "");
  } catch (e) {
    if (e.status === 401) throw e;
  }
  if (!ticket) {
    const err = new Error("no sse ticket");
    err.status = 503;
    throw err;
  }
  const r = await fetch(`/api/events/stream?ticket=${encodeURIComponent(ticket)}`, {
    headers: { Accept: "text/event-stream", Authorization: api.token ? `Bearer ${api.token}` : "" },
    signal,
  });
  if (signal.aborted) return;
  if (!r.ok || !r.body) {
    const err = new Error(`sse ${r.status}`);
    err.status = r.status;
    throw err;
  }
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  while (!signal.aborted) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const taken = takeSseFrames(buf);
    buf = taken.rest;
    for (const frame of taken.frames) await onSseFrame(frame);
  }
}

function ensureLiveEvents() {
  if (api.demo || !api.token || !feat("events", "sse")) {
    stopLiveEvents();
    return;
  }
  if (S._liveEvents) return;
  S._liveEvents = true;
  let stopped = false;
  let ctrl = null;
  let timer = 0;
  const halt = () => {
    stopped = true;
    S._liveEvents = false;
    if (timer) { clearTimeout(timer); timer = 0; }
    try { ctrl?.abort(); } catch {}
  };
  liveStop = halt;
  const run = async () => {
    if (stopped) return;
    ctrl = new AbortController();
    let failed = false;
    let auth = false;
    try {
      await consumeEventStream(ctrl.signal);
    } catch (e) {
      if (stopped || e?.name === "AbortError") return;
      failed = true;
      auth = e?.status === 401;
    }
    if (stopped) return;
    if (auth) { halt(); return; }
    try { await pullNewEvents(); } catch {}
    if (stopped) return;
    timer = setTimeout(run, failed ? 4000 : 800);
  };
  run();
}

function spacePct() {
  const sp = S.pack.space || {};
  if (sp.used_pct != null && Number(sp.used_pct) <= 100) return Math.round(Number(sp.used_pct));
  const used = Number(sp.used_bytes ?? sp.used ?? 0);
  const free = Number(sp.free_bytes ?? sp.free ?? 0);
  let total = Number(sp.total_bytes ?? sp.total ?? 0);
  if (!total) total = used + free;
  return total > 0 ? Math.round((used / total) * 100) : null;
}

function numish(v) {
  if (typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 1e6) return v;
  if (typeof v === "string" && v.trim() && Number.isFinite(Number(v))) {
    const n = Number(v);
    if (n >= 0 && n < 1e6) return n;
  }
  if (v && typeof v === "object") {
    for (const k of ["avg", "p50", "mean", "ms", "value", "last", "p95", "ema"]) {
      const n = numish(v[k]);
      if (n != null) return n;
    }
  }
  return null;
}

function findMetric(obj, re, depth = 0) {
  if (!obj || typeof obj !== "object" || depth > 6) return null;
  const entries = Array.isArray(obj) ? obj.map((v, i) => [String(i), v]) : Object.entries(obj);
  for (const [k, v] of entries) {
    if (re.test(k)) {
      const n = numish(v);
      if (n != null) return n;
    }
  }
  for (const [, v] of entries) {
    if (v && typeof v === "object") {
      const n = findMetric(v, re, depth + 1);
      if (n != null) return n;
    }
  }
  return null;
}

function fmtMs(n) {
  if (n == null || !Number.isFinite(Number(n))) return "—";
  const x = Number(n);
  return x >= 100 ? String(Math.round(x)) : (Math.round(x * 10) / 10).toFixed(1);
}

function inferMs() {
  const bag = [S.pack.metrics, S.pack.status, S.pack.selfCheck];
  for (const o of bag) {
    const n = findMetric(o, /infer|detect_lat|det_lat|inference/i);
    if (n != null) return n;
  }
  return null;
}
function decodeMs() {
  const bag = [S.pack.metrics, S.pack.status, S.pack.selfCheck];
  for (const o of bag) {
    const n = findMetric(o, /decode|dec_lat|ffmpeg_ms|hwaccel/i);
    if (n != null) return n;
  }
  return null;
}
function metricLabel(n) {
  return n == null ? "—" : `${fmtMs(n)} ms`;
}

async function fillAuthImg(img) {
  const src = img.dataset.src;
  if (!src) return;
  if (img.dataset.hydrated === src && (img.currentSrc || img.src)) return;
  if (img._fillP) return img._fillP;
  const tile = img.closest(".mtile");
  if (tile && isTilePlaying(tile)) return;
  img._fillP = (async () => {
    try {
      const r = await api.blob(src);
      if (!r?.blob || !img.isConnected) return;
      const prev = img.dataset.blobUrl;
      const next = blobUrl(r.blob);
      img.src = next;
      img.dataset.blobUrl = next;
      img.dataset.hydrated = src;
      if (prev && prev.startsWith("blob:") && prev !== next) {
        URL.revokeObjectURL(prev);
        blobs.delete(prev);
      }
      if (img.closest(".ev-frame, .zview, .evpop")) {
        try { await img.decode(); } catch {}
      }
    } catch { img.style.opacity = ".4"; }
    finally { img._fillP = null; }
  })();
  return img._fillP;
}

const railLazy = new WeakMap();

function pumpRailImages(root) {
  if (!root) return;
  const box = root.getBoundingClientRect();
  if (box.height < 2) return;
  const margin = 180;
  for (const img of root.querySelectorAll("img[data-src]")) {
    if (!img.dataset.src) continue;
    if (img.dataset.hydrated === img.dataset.src && (img.currentSrc || img.src)) continue;
    const r = img.getBoundingClientRect();
    if (r.bottom < box.top - margin || r.top > box.bottom + margin) continue;
    fillAuthImg(img);
  }
}

function ensureRailLazy(root) {
  if (!root || railLazy.has(root)) return;
  const io = new IntersectionObserver((entries) => {
    for (const en of entries) {
      if (!en.isIntersecting) continue;
      io.unobserve(en.target);
      en.target._lazyOn = false;
      if (en.target.isConnected) fillAuthImg(en.target);
    }
  }, { root, rootMargin: "180px 0px", threshold: 0.01 });
  railLazy.set(root, io);
  let ticking = false;
  root.addEventListener("scroll", () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      pumpRailImages(root);
    });
  }, { passive: true });
}

function observeLazyImg(img) {
  if (!img) return;
  if (img.dataset.hydrated === img.dataset.src && (img.currentSrc || img.src)) return;
  if (img.closest("#home-keep") && !document.body.classList.contains("yk-home")) return;
  const root = img.closest(".rail-list");
  if (!root) { fillAuthImg(img); return; }
  ensureRailLazy(root);
  if (img._lazyOn) return;
  img._lazyOn = true;
  railLazy.get(root).observe(img);
}

async function hydrate(rootEl) {
  const imgs = $$("img[data-src]", rootEl);
  const eager = [];
  const lists = new Set();
  for (const img of imgs) {
    const list = img.closest(".rail-list");
    if (list) {
      lists.add(list);
      observeLazyImg(img);
    } else eager.push(img);
  }
  for (const list of lists) pumpRailImages(list);
  await Promise.all(eager.map(fillAuthImg));
}

function bindClock() {
  const el = $("#yk-clock");
  if (!el) return;
  const tick = () => {
    const n = new Date();
    el.textContent = `${pad2(n.getHours())}:${pad2(n.getMinutes())}:${pad2(n.getSeconds())}`;
  };
  tick();
  if (clockTimer) clearInterval(clockTimer);
  clockTimer = setInterval(tick, 1000);
}

function streamHls(grant, streamObj) {
  if (!grant || !streamObj) return "";
  if (streamObj.hls_url) return streamObj.hls_url;
  if (streamObj.url && String(streamObj.url).includes(".m3u8")) return streamObj.url;
  const app = streamObj.app || grant.app || "live";
  const stream = streamObj.stream;
  const token = streamObj.token || grant.token || "";
  if (!stream) return streamObj.url || "";
  const path = `/${encodeURIComponent(app)}/${encodeURIComponent(stream)}/hls.m3u8`;
  return token ? `${path}?token=${encodeURIComponent(token)}` : path;
}

function mainStreamHls(grant, stream, explicit) {
  if (!stream || (stream.app && stream.app !== "live")) return "";
  const url = streamHls(grant, stream);
  if (!url) return "";
  try {
    const parsed = new URL(url, location.origin);
    const path = decodeURIComponent(parsed.pathname).toLowerCase().split("/");
    if (!/^https?:$/.test(parsed.protocol) || path.includes("detect")) return "";
    // Flat legacy grants must identify the main application, not just an arbitrary URL.
    return explicit || stream.app === "live" || path.includes("live") ? url : "";
  } catch { return ""; }
}

function hlsFromGrant(grant) {
  return mainStreamHls(grant, grant?.live || grant, !!grant?.live);
}
function grantLiveStream(grant) { return grant?.live || grant || {}; }
function mpegtsFromGrant(grant) {
  const stream = grantLiveStream(grant);
  if (stream.mpegts_url || stream.ts_url) return stream.mpegts_url || stream.ts_url;
  const app = stream.app || grant?.app || "live";
  const name = stream.stream || grant?.stream;
  if (!name) return "";
  const base = String(stream.server_base || grant?.server_base || "").replace(/\/$/, "");
  const token = stream.token || grant?.token || "";
  return `${base}/${encodeURIComponent(app)}/${encodeURIComponent(name)}.live.ts${token ? `?token=${encodeURIComponent(token)}` : ""}`;
}
function whepFromGrant(grant) {
  const stream = grantLiveStream(grant);
  if (stream.webrtc_url || stream.whep_url) return stream.webrtc_url || stream.whep_url;
  const app = stream.app || grant?.app || "live";
  const name = stream.stream || grant?.stream;
  if (!name) return "";
  const base = String(stream.server_base || grant?.server_base || location.origin).replace(/\/$/, "");
  const url = new URL(`${base}/index/api/whep`, location.href);
  url.searchParams.set("app", app); url.searchParams.set("stream", name); url.searchParams.set("type", "play");
  const token = stream.token || grant?.token || "";
  if (token) url.searchParams.set("token", token);
  return url.href;
}

function aacHlsFromGrant(grant) {
  return mainStreamHls(grant, grant?.aac_variant, true);
}

function grantFresh(g) {
  if (!g || typeof g !== "object") return false;
  const exp = g.expires_at || g.live?.expires_at || g.aac_variant?.expires_at;
  if (!exp) return true;
  const t = typeof exp === "number" ? (exp > 1e12 ? exp : exp * 1000) : Date.parse(exp);
  if (!Number.isFinite(t)) return true;
  return Date.now() < t - 120000;
}

async function ensureGrant(id, force = false) {
  const account = S._accountGen;
  const cur = S.grants && S.grants[id];
  if (!force && grantFresh(cur)) return cur;
  S._grantWait = S._grantWait || {};
  if (!force && S._grantWait[id]) return S._grantWait[id];
  const p = api.post(`/api/cameras/${encodeURIComponent(id)}/live-grant`, {}).then((g) => {
    S.grants = S.grants || {};
    if (S._accountGen !== account) return;
    S.grants[id] = g;
    delete S._grantWait[id];
    return g;
  }).catch((err) => {
    if (S._accountGen === account && S._grantWait[id] === p) delete S._grantWait[id];
    throw err;
  });
  S._grantWait[id] = p;
  return p;
}

function prefetchGrants() {
  for (const c of S.cameras || []) {
    const id = camId(c);
    if (!id) continue;
    if (S.grants && grantFresh(S.grants[id])) continue;
    ensureGrant(id).catch(() => {});
  }
}

function gateView(kind, extra = {}) {
  const titles = { login: "登录", setup: "创建管理员", db: "配置数据库", license: "激活许可" };
  return `
  <div class="gate">
    <div class="gate-inner">
      <div class="gate-brand">
        <div class="gate-mark">${I.mark}</div>
        <h1>${PRODUCT}</h1>
        <p class="slogan">${SLOGAN}</p>
      </div>
      <form class="gate-card" data-act="gate-submit" data-kind="${kind}">
        <h2>${esc(titles[kind])}</h2>
        <p class="sub">重构后的工作台，不再沿用旧管理后台。</p>
        ${kind === "login" ? `
          <label class="field"><span>用户名</span><input name="username" autocomplete="username" autofocus required /></label>
          <label class="field"><span>密码</span><input name="password" type="password" autocomplete="current-password" required /></label>
          <button class="btn primary full" type="submit" data-act="do-login">进入工作台</button>
          <button class="btn ink full" type="button" data-act="demo" style="margin-top:8px">预览完整界面</button>
          <p class="hint">真实环境用原账号。预览不连接后端。</p>
        ` : ""}
        ${kind === "setup" ? `
          <label class="field"><span>管理员用户名</span><input name="username" required autofocus /></label>
          <label class="field"><span>显示名</span><input name="display_name" /></label>
          <label class="field"><span>密码</span><input name="password" type="password" required /></label>
          <button class="btn primary full" type="submit">创建并进入</button>
        ` : ""}
        ${kind === "db" ? `
          <p class="hint" style="margin-top:0">未配置数据库，将使用内置 SQLite。</p>
          <button class="btn primary full" type="submit">继续</button>
        ` : ""}
        ${kind === "license" ? `
          <p class="hint" style="margin-top:0">本机指纹<br><span class="mono">${esc(extra.fp || "…")}</span></p>
          <label class="field"><span>License Key</span><input name="license_key" required autofocus /></label>
          <button class="btn primary full" type="submit">激活</button>
        ` : ""}
        <p class="err" data-err hidden></p>
      </form>
    </div>
  </div>`;
}

function latestUnread() {
  const list = S.recent.length ? S.recent : S.events;
  return list.find((e) => e.unread) || list[0] || null;
}

function camDayStats() {
  const today = fmtDay();
  const map = {};
  for (const c of S.cameras) map[camId(c)] = { unread: 0, total: 0 };
  const seen = new Set();
  for (const e of [...S.events, ...S.recent]) {
    if (!e || seen.has(String(e.id))) continue;
    seen.add(String(e.id));
    if (fmtDay(e.event_time) !== today) continue;
    const id = String(e.camera_id || "");
    if (!map[id]) map[id] = { unread: 0, total: 0 };
    map[id].total++;
    if (e.unread) map[id].unread++;
  }
  return map;
}

function currentUnreadCount() {
  const apiN = Math.max(0, Number(S.unread) || 0);
  const ids = new Set();
  for (const e of [...(S.events || []), ...(S.recent || [])]) {
    if (e && e.unread && e.id != null) ids.add(String(e.id));
  }
  return Math.max(apiN, ids.size);
}

function unreadActionsHtml() {
  const n = currentUnreadCount();
  if (!n) return "";
  return `<span class="pill accent unread-pill">${n > 99 ? "99+" : n} 未读</span>
    <button type="button" class="btn sm" data-act="read-all">全部已读</button>`;
}

function eventsReadBarHtml() {
  const n = currentUnreadCount();
  return `<div class="toolbar ev-readbar">
    <span class="pill ${n ? "accent" : ""} ev-read-count">${n ? `${n > 99 ? "99+" : n} 未读` : "没有未读"}</span>
    <div class="grow"></div>
    <button type="button" class="btn sm ${n ? "primary" : ""}" data-act="read-all" ${n ? "" : "disabled"}>全部已读</button>
  </div>`;
}

function syncUnreadUi() {
  const n = currentUnreadCount();
  S.unread = n;
  const nav = document.querySelector('.cats a[href="#/events"]');
  if (nav) {
    let b = nav.querySelector(".badge");
    if (n) {
      if (!b) { b = document.createElement("span"); b.className = "badge"; nav.appendChild(b); }
      b.textContent = n > 99 ? "99+" : String(n);
    } else b?.remove();
  }
  const chip = document.querySelector(".unread-chip .count");
  if (n) {
    if (chip) chip.textContent = n > 99 ? "99+" : String(n);
  } else chip?.remove();
  $$(".unread-pill").forEach((el) => {
    if (n) el.textContent = `${n > 99 ? "99+" : n} 未读`;
    else el.remove();
  });
  const barCount = $(".ev-read-count");
  if (barCount) {
    barCount.textContent = n ? `${n > 99 ? "99+" : n} 未读` : "没有未读";
    barCount.classList.toggle("accent", !!n);
  }
  $$("[data-act=read-all]").forEach((el) => {
    if (el.closest(".ev-readbar")) {
      el.disabled = !n;
      el.classList.toggle("primary", !!n);
    } else if (!n) el.remove();
  });
  const stats = camDayStats();
  $$(".bar-cam").forEach((btn) => {
    const st = stats[btn.dataset.id] || { unread: 0, total: 0 };
    const em = $("em", btn);
    if (!em) return;
    em.textContent = st.unread;
    em.classList.toggle("zero", !st.unread);
  });
  syncUnreadChip();
}

function syncUnreadChip() {
  const n = currentUnreadCount();
  const u = latestUnread();
  const cur = document.querySelector(".bar .unread-chip");
  if (!n || !u) { cur?.remove(); return; }
  if (!cur) {
    const who = document.querySelector(".bar .who");
    if (!who) return;
    who.insertAdjacentHTML("beforebegin", unreadChipHtml(u, n));
    const chip = document.querySelector(".bar .unread-chip");
    if (chip) hydrate(chip);
    return;
  }
  cur.dataset.id = String(u.id);
  cur.title = [u.camera_name || "事件", fmtTime(u.event_time)].filter(Boolean).join(" · ");
  const count = cur.querySelector(".count");
  if (count) count.textContent = n > 99 ? "99+" : String(n);
  const b = cur.querySelector(".unread-meta b");
  const i = cur.querySelector(".unread-meta i");
  if (b) b.textContent = u.camera_name || "事件";
  if (i) i.textContent = fmtTime(u.event_time);
  const src = eventSnap(u) ? eventSnapUrl(u, { w: 160 }) : "";
  const img = cur.querySelector("img");
  if (src && img && img.dataset.hydrated !== src) {
    img.dataset.src = src;
    hydrate(cur);
  }
}

function markEventReadLocal(id) {
  if (id == null || id === "") return;
  let changed = false;
  const touch = (e) => {
    if (!e || String(e.id) !== String(id) || !e.unread) return;
    e.unread = false;
    changed = true;
  };
  S.recent.forEach(touch);
  S.events.forEach(touch);
  S.replayAllEvents.forEach(touch);
  S._replayDatedEvents?.forEach(touch);
  for (const page of Object.values(S._replayRailPages || {})) page.rows?.forEach(touch);
  if (S.event) touch(S.event);
  if (S.eventPop) touch(S.eventPop);
  if (changed && S.unread > 0) S.unread -= 1;
  $$(".ev").forEach((el) => {
    if (String(el.dataset.id) !== String(id)) return;
    el.classList.remove("unread");
    el.querySelector(".ev-unread")?.remove();
  });
  syncUnreadUi();
}

async function markEventRead(id) {
  if (id == null || id === "") return;
  api.post(`/api/events/${encodeURIComponent(id)}/read`, {}).catch(() => {});
  markEventReadLocal(id);
}

async function markAllEventsRead() {
  await api.post("/api/events/read-all", {});
  for (const e of [...S.recent, ...S.events, ...(S.replayAllEvents || [])]) if (e) e.unread = false;
  for (const page of Object.values(S._replayRailPages || {})) page.rows?.forEach((ev) => { ev.unread = false; });
  if (S.event) S.event.unread = false;
  if (S.eventPop) S.eventPop.unread = false;
  S.unread = 0;
  S._unreadAt = Date.now();
  $$(".ev.unread").forEach((el) => {
    el.classList.remove("unread");
    el.querySelector(".ev-unread")?.remove();
  });
  syncUnreadUi();
  toast("已全部已读", "ok");
}

function chrome(inner, wide = false) {
  const nav = enabledNav(S.addons).filter((m) => m.id !== "live" && m.id !== "rules");
  const initial = (S.me?.display_name || S.me?.username || "?").slice(0, 1).toUpperCase();
  const route = S.route === "live" ? "home" : S.route;
  const tabs = [
    ["home", I.home, "工作台"],
    ...nav.map((m) => [m.id, ICONS[m.icon] || I.grid, m.name]),
    ["addons", I.grid, "加载项"],
  ];
  const u = latestUnread();
  const stats = camDayStats();
  const disk = spacePct();
  return `
  <div class="ws ${S.navOn ? "nav-on" : ""}">
    <header class="bar">
      <div class="brand" title="${esc(SLOGAN)}">
        <div class="mark">${I.mark}</div>
        <b>YunKan</b>
      </div>
      <button class="btn sm ghost" data-act="toggle-nav" title="折叠分类">${S.navOn ? "收起" : "分类"}</button>
      <nav class="cats">
        ${tabs.map(([id, svg, label]) => `
          <a href="#/${id}" class="${route === id ? "on" : ""}">${svg} ${esc(label)}
            ${id === "events" && S.unread ? `<span class="badge">${S.unread > 99 ? "99+" : S.unread}</span>` : ""}
          </a>`).join("")}
      </nav>
      <div class="bar-cams">
        ${S.cameras.map((c) => {
          const id = camId(c);
          const st = stats[id] || { unread: 0, total: 0 };
          return `<button class="bar-cam" data-act="cam-events" data-id="${esc(id)}" title="打开该相机事件">
            <i class="dot ${isOnline(c) ? "on" : "off"}"></i><b>${esc(camName(c))}</b> <em class="${st.unread ? "" : "zero"}">${st.unread}</em>/${st.total}
          </button>`;
        }).join("")}
      </div>
      <span class="clock" id="yk-clock">--:--:--</span>
      <span class="bar-metrics" title="存储 / 推理 / 解码">
        <span class="stat">${I.disk} <b>${disk == null ? "—" : disk + "%"}</b></span>
        <span class="stat">推理 <b>${esc(metricLabel(inferMs()))}</b></span>
        <span class="stat">解码 <b>${esc(metricLabel(decodeMs()))}</b></span>
      </span>
      ${S.alerts.length ? `<button class="alert-btn" data-act="open-alerts" title="${esc(findingText(S.alerts[0]) || "自检警告")}">${I.alert}</button>` : ""}
      ${u ? unreadChipHtml(u, S.unread) : ""}
      <div class="who">
        ${volHtml()}
        <button class="btn icon ghost" data-act="orig-settings" title="跳转原生系统设置" aria-label="跳转原生系统设置">${I.gear}</button>
        <button class="btn icon ghost" data-act="toggle-theme" title="${themeIsDay() ? "切换到黑夜模式" : "切换到白天模式"}">${themeIsDay() ? I.moon : I.sun}</button>
        ${api.demo ? `<span class="pill accent">预览</span>` : ""}
        <div class="ava">${esc(initial)}</div>
        <button class="btn sm ghost" data-act="logout">退出</button>
      </div>
    </header>
    <main class="stage ${wide ? "fill" : ""}">${inner}</main>
  </div>`;
}

function locked(id) {
  const m = moduleById(id);
  return chrome(`
    <p class="page-kicker">${SLOGAN}</p>
    <div class="empty">
      <h3>${esc(m?.name || "加载项")} 尚未启用</h3>
      <p>这是可选能力，启用后才会出现在顶栏并请求对应接口。</p>
      <div class="flex" style="justify-content:center;margin-top:12px">
        <button class="btn primary" data-act="enable-mod" data-id="${id}">加载此能力</button>
        <a class="btn" href="#/addons">打开加载项</a>
      </div>
    </div>`);
}

function camAspect(c) {
  const w = Number(c.width || c.res_w || c.video_width || c.stream_width);
  const h = Number(c.height || c.res_h || c.video_height || c.stream_height);
  if (w > 0 && h > 0) return w / h;
  return 16 / 9;
}

function layoutValid(layout) {
  if (!layout || typeof layout !== "object") return false;
  const vals = Object.values(layout);
  if (!vals.length) return false;
  return vals.some((L) => Number(L?.w) > 0.02 && Number(L?.h) > 0.02);
}

function packMosaic(cams, W, H, gap = 2) {
  const n = cams.length;
  if (!n) return [];
  const boxW = Math.max(W, 8);
  const boxH = Math.max(H, 8);
  let best = null;
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const groups = [];
    for (let r = 0; r < rows; r++) groups.push(cams.slice(r * cols, (r + 1) * cols));
    const lastN = groups[groups.length - 1].length;
    const lonely = n > 2 && lastN === 1 ? 0.85 : 0;
    const empty = cols * rows - n;
    const aspects = groups.map((row) => row.reduce((s, c) => s + camAspect(c), 0) / row.length);
    const varh = aspects.reduce((s, a) => s + Math.abs(a - aspects[0]), 0);
    const score = lonely + empty * 0.15 + varh * 0.2 + Math.abs(cols - Math.ceil(Math.sqrt(n))) * 0.05;
    if (!best || score < best.score) best = { score, groups };
  }
  const rows = best.groups.length;
  const rowH = (boxH - gap * Math.max(rows - 1, 0)) / rows;
  const tiles = [];
  best.groups.forEach((row, ri) => {
    const y = ri * (rowH + gap);
    const sumAr = row.reduce((s, c) => s + camAspect(c), 0);
    const inner = boxW - gap * Math.max(row.length - 1, 0);
    let x = 0;
    row.forEach((c, i) => {
      const w = i === row.length - 1 ? boxW - x : (camAspect(c) / sumAr) * inner;
      tiles.push({ id: camId(c), cam: c, x, y, w, h: rowH });
      x += w + gap;
    });
  });
  return tiles;
}

function applyZoom(tile, st) {
  const media = $(".media", tile);
  if (!media) return;
  media.style.transform = `translate(${st.x}px, ${st.y}px) scale(${st.s})`;
}

function viewZoom(el, st) {
  if (!el || !st) return;
  el.style.transformOrigin = "center center";
  el.style.transform = (st.s === 1 && !st.x && !st.y) ? "" : `translate(${st.x}px, ${st.y}px) scale(${st.s})`;
  el.classList.toggle("is-zoomed", st.s > 1.01);
}

function wheelViewZoom(el, key, e, max = 6) {
  const st = zoomMap.get(key) || { s: 1, x: 0, y: 0 };
  const r = el.getBoundingClientRect();
  const px = (e.clientX - r.left) / Math.max(1, r.width);
  const py = (e.clientY - r.top) / Math.max(1, r.height);
  const next = Math.min(max, Math.max(1, e.deltaY < 0 ? st.s * 1.12 : st.s / 1.12));
  if (next === 1) { st.s = 1; st.x = 0; st.y = 0; }
  else {
    st.x = (st.x - (px - 0.5) * r.width) * (next / st.s) + (px - 0.5) * r.width;
    st.y = (st.y - (py - 0.5) * r.height) * (next / st.s) + (py - 0.5) * r.height;
    st.s = next;
  }
  zoomMap.set(key, st);
  viewZoom(el, st);
  return st;
}

function panViewPointer(el, key, e) {
  const st = zoomMap.get(key) || { s: 1, x: 0, y: 0 };
  delete el.dataset.panned;
  if (st.s <= 1.01) return false;
  e.preventDefault();
  const x0 = st.x, y0 = st.y, ox = e.clientX, oy = e.clientY;
  const prev = el.style.cursor;
  el.style.cursor = "grabbing";
  const move = (ev) => {
    if (Math.hypot(ev.clientX - ox, ev.clientY - oy) > 5) el.dataset.panned = "1";
    st.x = x0 + (ev.clientX - ox);
    st.y = y0 + (ev.clientY - oy);
    viewZoom(el, st);
  };
  const up = () => {
    el.style.cursor = prev;
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  return true;
}

function persistMosaic() {
  if (S.layoutLock) return;
  if ($(".mtile.is-fs")) return;
  const box = $("#mosaic");
  if (!box) return;
  const W = box.clientWidth, H = box.clientHeight;
  if (W < 16 || H < 16) return;
  const layout = {};
  let ok = false;
  $$(".mtile", box).forEach((el) => {
    const w = el.offsetWidth / W, h = el.offsetHeight / H;
    if (w > 0.02 && h > 0.02) ok = true;
    layout[el.dataset.id] = { x: el.offsetLeft / W, y: el.offsetTop / H, w, h };
  });
  if (!ok) return;
  S.mosaicLayout = layout;
  localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout));
}

function layoutMosaic() {
  const box = $("#mosaic");
  if (!box) return;
  const W = box.clientWidth;
  const H = box.clientHeight;
  if (W < 8 || H < 8) return;
  let tiles;
  if (layoutValid(S.mosaicLayout)) {
    tiles = S.cameras.map((c) => {
      const id = camId(c);
      const L = S.mosaicLayout[id];
      if (!L || !(L.w > 0) || !(L.h > 0)) return null;
      return { id, cam: c, x: L.x * W, y: L.y * H, w: L.w * W, h: L.h * H };
    }).filter(Boolean);
    if (tiles.length < S.cameras.length) tiles = packMosaic(S.cameras, W, H, 2);
  } else tiles = packMosaic(S.cameras, W, H, 2);
  const byId = new Map(tiles.map((t) => [String(t.id), t]));
  $$(".mtile", box).forEach((el) => {
    if (el.classList.contains("is-fs")) return;
    const t = byId.get(String(el.dataset.id));
    if (!t) return;
    el.style.left = ((t.x / W) * 100) + "%";
    el.style.top = ((t.y / H) * 100) + "%";
    el.style.width = ((t.w / W) * 100) + "%";
    el.style.height = ((t.h / H) * 100) + "%";
    const st = zoomMap.get(el.dataset.id);
    if (st) applyZoom(el, st);
  });
  if (!layoutValid(S.mosaicLayout)) persistMosaic();
}

function bindMosaic(opts = {}) {
  const box = $("#mosaic");
  if (!box) return;
  if (mosaicObs) mosaicObs.disconnect();
  mosaicObs = new ResizeObserver(() => {
    if (!layoutValid(S.mosaicLayout)) layoutMosaic();
  });
  mosaicObs.observe(box);
  if (!layoutValid(S.mosaicLayout)) layoutMosaic();
  startSnapRefresh();
  if (opts.keepLive) {
    startLiveWatch();
    return;
  }
  prefetchGrants();
  startMosaicLive();
  startLiveWatch();
}

const snapshotRequests = new Map();
function cancelSnapshots() {
  for (const req of snapshotRequests.values()) { clearTimeout(req.timer); req.controller.abort(); }
  snapshotRequests.clear();
  S._snapBlobs = {};
}
function startSnapRefresh() {
  if (S._snapTimer) return;
  const last = S._snapBlobs || (S._snapBlobs = {});
  const tick = () => {
    if (document.hidden || !document.body.classList.contains("yk-home") || document.body.classList.contains("tile-fs")) return;
    $$(".mtile").filter((tile) => !isTilePlaying(tile)).forEach((tile) => {
      const img = $("img", tile), id = tile.dataset.id;
      if (!img || !id || snapshotRequests.has(id)) return;
      const account = S._accountGen;
      const req = { controller: new AbortController(), timer: 0 };
      snapshotRequests.set(id, req);
      req.timer = setTimeout(() => req.controller.abort(), 10000);
      api.blob("/api/cameras/" + encodeURIComponent(id) + "/snapshot", undefined, { signal: req.controller.signal, timeoutMs: 10000 }).then((r) => {
        if (snapshotRequests.get(id) !== req || req.controller.signal.aborted || account !== S._accountGen || !r?.blob || !img.isConnected || !document.body.classList.contains("yk-home")) return;
        const prev = last[id];
        img.src = blobUrl(r.blob);
        last[id] = img.src;
        if (prev && prev.startsWith("blob:")) { URL.revokeObjectURL(prev); blobs.delete(prev); }
      }).catch(() => {}).finally(() => {
        clearTimeout(req.timer);
        if (snapshotRequests.get(id) === req) snapshotRequests.delete(id);
      });
    });
  };
  S._snapTimer = setInterval(tick, 4000);
}

function tileVideo(tile) {
  return $("video.live-video", tile) || $("video:not(.live-aac)", tile);
}
function tileAac(tile) {
  return $("video.live-aac", tile) || $("audio.live-aac", tile);
}
function isTilePlaying(tile) {
  const video = tileVideo(tile);
  return !!(video && !video.hidden && video.videoWidth > 0 && video.readyState >= 2);
}

function showTileSnap(tile) {
  const video = tileVideo(tile);
  const img = $("img", tile);
  if (video) {
    video.hidden = true;
    video.classList.remove("is-live");
    try { video.pause(); } catch {}
  }
  if (img) img.style.opacity = "1";
}

function revealTileVideo(tile) {
  const video = tileVideo(tile);
  const img = $("img", tile);
  if (video) {
    video.hidden = false;
    video.classList.add("is-live");
  }
  if (img) img.style.opacity = "0";
}

function mosaicSoundAllowed() {
  return document.body.classList.contains("yk-home") && !$("#event-video-dialog[open]");
}
function parkMosaicAudio() {
  $$("#home-keep video, #home-keep audio").forEach((el) => {
    el.muted = true;
    try { el.pause(); } catch {}
  });
}
function applyTileSound(id, tile, wantSound) {
  const video = tileVideo(tile);
  const aac = tileAac(tile);
  const grant = S.grants && S.grants[id];
  wantSound = !!(wantSound && mosaicSoundAllowed());
  const aacUrl = wantSound ? aacHlsFromGrant(grant) : "";
  const useSidecar = !!(wantSound && aacUrl && (tile.dataset.activeTransport || S.livePrefs.transport) === "hls");
  if (video) {
    video.volume = mediaVolume();
    video.muted = useSidecar ? true : !wantSound;
    if (wantSound && !useSidecar) playMedia(video, true);
    else if (!wantSound) video.muted = true;
  }
  if (useSidecar && aac) {
    const cur = players.get("aac-" + id);
    if (!cur || cur.url !== aacUrl) {
      aac.removeAttribute("hidden");
      attachHls(aac, aacUrl, "aac-" + id, false, {
        needVideo: false,
        onPlay: () => {},
        onFail: () => {
          stopPlayer("aac-" + id);
          if (video) playMedia(video, true);
        },
      });
    } else playMedia(aac, true);
  } else {
    stopPlayer("aac-" + id);
    if (aac) {
      aac.muted = true;
      try { aac.pause(); } catch {}
    }
  }
}

function tileWantsSound(id) {
  return !!(S.liveAudioId && String(S.liveAudioId) === String(id));
}

function setLiveAudio(id) {
  S.liveAudioId = id || null;
  S.livePrefs.audioId = S.liveAudioId;
  const tiles = $$(".mtile");
  tiles.forEach((tile) => {
    const tid = tile.dataset.id;
    const on = tileWantsSound(tid);
    setLivePref(tid, { muted: !on });
    tile.classList.toggle("has-sound", on);
    const muteBtn = $("[data-act=tile-mute]", tile);
    if (muteBtn) muteBtn.textContent = on ? "有声" : "已静音";
    applyTileSound(tid, tile, on);
  });
  if (!tiles.length) localStorage.setItem(LIVE_KEY, JSON.stringify(S.livePrefs));
}

async function startMosaicLive() {
  if (!feat("live", "hls") && S.livePrefs.transport === "hls") return;
  const tiles = $$(".mtile");
  if (!tiles.length) return;
  await Promise.all(tiles.map((tile) => applyTileLive(tile.dataset.id, tile)));
}

function startLiveWatch() {
  if (S._liveWatch) return;
  S._liveWatch = setInterval(() => {
    if (document.hidden || !document.body.classList.contains("yk-home") || !$("#mosaic")) return;
    $$(".mtile").forEach((tile) => {
      const id = tile.dataset.id;
      const p = players.get("tile-" + id);
      if (!p) return;
      catchUpLive(p);
    });
  }, 8000);
}

let mosaicRecovering = false;
async function recoverMosaicLive(forceRestart = false) {
  if (!$("#mosaic") || mosaicRecovering) return;
  if (!document.body.classList.contains("yk-home")) return;
  mosaicRecovering = true;
  try {
    const hiddenFor = S._hiddenAt ? Date.now() - S._hiddenAt : 0;
    S._hiddenAt = 0;
    const restart = forceRestart || hiddenFor > 5000;
    for (const tile of $$(".mtile")) {
      const id = tile.dataset.id;
      if (!id) continue;
      const p = players.get("tile-" + id);
      if (!restart && p && p.video && p.video.videoWidth > 0) {
        catchUpLive(p);
        applyTileSound(id, tile, tileWantsSound(id));
        continue;
      }
      await applyTileLive(id, tile);
    }
  } finally {
    mosaicRecovering = false;
  }
}

async function focusTileAudio(id, tile) {
  if (!id || !tile) return;
  const already = tileWantsSound(id) && isTilePlaying(tile);
  setLiveAudio(id);
  if (!isTilePlaying(tile)) await applyTileLive(id, tile);
  applyTileSound(id, tile, true);
  if (already) return;
  const cam = S.cameras.find((c) => camId(c) === id);
  toast(`${camName(cam || { id })} 有声`, "ok");
}

function updateTileTransport(tile, status, playing) {
  const button = $("[data-act=cycle-live-transport]", tile);
  if (!button) return;
  const preferred = S.livePrefs.transport;
  const label = LIVE_TRANSPORTS[preferred];
  const next = LIVE_TRANSPORTS[LIVE_TRANSPORT_ORDER[(LIVE_TRANSPORT_ORDER.indexOf(preferred) + 1) % LIVE_TRANSPORT_ORDER.length]];
  const active = playing === "snapshot" ? "快照" : LIVE_TRANSPORTS[playing];
  button.textContent = active && playing !== preferred ? `${label} → ${active}` : label;
  button.title = `全局直播首选 ${label} · 点击切换到 ${next}${status ? ` · 本路：${status}` : ""}`;
  button.setAttribute("aria-label", button.title);
}

async function applyTileLive(id, tile, force = false, transport = S.livePrefs.transport) {
  const video = tileVideo(tile);
  const muteBtn = $("[data-act=tile-mute]", tile);
  if (muteBtn) muteBtn.textContent = tileWantsSound(id) ? "有声" : "已静音";
  if (!video) return false;
  const gen = tile._ykTransportGen = (tile._ykTransportGen || 0) + 1;
  const key = "tile-" + id;
  if (force) { stopPlayer(key); stopPlayer("aac-" + id); updateTileTransport(tile, "连接中"); }
  if (transport !== "hls") {
    try {
      const grant = await ensureGrant(id);
      if (!tile.isConnected || tile._ykTransportGen !== gen) return false;
      const cur = players.get(key);
      if (!force && cur && cur.source === transport && isTilePlaying(tile)) return true;
      stopPlayer(key);
      const cam = S.cameras.find((c) => camId(c) === id) || {};
      const caps = cam.stream_flags || cam;
      const allowed = transport === "webrtc" ? caps.webrtc_enabled !== false && typeof window.RTCPeerConnection === "function" : caps.mpegts_enabled !== false && !!window.mpegts?.getFeatureList?.().mseLivePlayback;
      const url = transport === "webrtc" ? whepFromGrant(grant) : mpegtsFromGrant(grant);
      const next = transport === "webrtc" ? "mpegts" : "hls";
      const fail = () => { if (tile.isConnected && tile._ykTransportGen === gen) applyTileLive(id, tile, true, next); };
      if (!allowed || !url) { fail(); return false; }
      tile.dataset.activeTransport = transport;
      updateTileTransport(tile, `${LIVE_TRANSPORTS[transport]} 连接中`);
      const onPlay = () => {
        if (!tile.isConnected || tile._ykTransportGen !== gen) return;
        updateTileTransport(tile, LIVE_TRANSPORTS[transport], transport);
        revealTileVideo(tile); applyTileSound(id, tile, tileWantsSound(id));
      };
      video.muted = true; video.volume = mediaVolume();
      const headers = api.token ? { Authorization: `Bearer ${api.token}` } : {};
      const attached = transport === "webrtc"
        ? attachWhep(video, url, key, true, { headers, onPlay, onFail: fail })
        : attachMpegts(video, url, key, true, { onPlay, onFail: fail });
      if (!attached) fail();
      return attached;
    } catch {
      if (tile.isConnected && tile._ykTransportGen === gen) applyTileLive(id, tile, true, transport === "webrtc" ? "mpegts" : "hls");
      return false;
    }
  }
  if (!feat("live", "hls")) { showTileSnap(tile); updateTileTransport(tile, "HLS 未启用，显示快照", "snapshot"); return false; }
  const unavailable = () => {
    if (!tile.isConnected || tile._ykTransportGen !== gen) return;
    showTileSnap(tile);
    stopPlayer("aac-" + id);
    updateTileTransport(tile, "主码流不可用，显示快照", "snapshot");
  };
  try {
    const grant = await ensureGrant(id);
    if (!tile.isConnected || tile._ykTransportGen !== gen) return false;
    const url = hlsFromGrant(grant);
    const cur = players.get("tile-" + id);
    if (cur && cur.url === url && isTilePlaying(tile)) {
      applyTileSound(id, tile, tileWantsSound(id));
      return true;
    }
    if (!url) { unavailable(); return false; }
    tile.dataset.activeTransport = "hls";
    updateTileTransport(tile, "HLS 连接中");
    video.muted = true;
    video.volume = mediaVolume();
    const attached = attachHls(video, url, "tile-" + id, true, {
      source: "hls",
      onPlay: () => {
        if (!tile.isConnected || tile._ykTransportGen !== gen) return;
        updateTileTransport(tile, "HLS", "hls");
        revealTileVideo(tile);
        applyTileSound(id, tile, tileWantsSound(id));
      },
      onFail: unavailable,
    });
    if (!attached) unavailable();
    return attached;
  } catch {
    if (tile.isConnected) unavailable();
    return false;
  }
}

function defaultZoomHint() {
  return S.layoutLock ? "点击切声 · 滚轮放大 · 双击全屏" : "点击切声 · 拖动 · 滚轮放大 · 双击全屏";
}
function zoomHintText(tile) {
  if (tile && tile.classList.contains("is-fs")) return "双击退出全屏";
  const id = tile && tile.dataset.id;
  const st = id ? zoomMap.get(id) : null;
  if (st && st.s > 1.01) return `${st.s.toFixed(1)}x`;
  return tile?.classList.contains("ptz-enabled") ? "按住画面转动 · 松开停止" : defaultZoomHint();
}
function refreshZoomHints() {
  $$(".mtile .zoom-hint").forEach((h) => {
    h.textContent = zoomHintText(h.closest(".mtile"));
  });
}
function pageFsTile() {
  return $(".mtile.is-fs");
}
function toggleTileFullscreen(tile) {
  if (!tile) return;
  const protect = tile.closest(".protect") || $(".protect");
  const closing = tile.classList.contains("is-fs");
  $$(".mtile.is-fs").forEach((el) => el.classList.remove("is-fs"));
  protect?.classList.remove("tile-fs");
  document.body.classList.remove("tile-fs");
  if (!closing) {
    tile.classList.add("is-fs");
    protect?.classList.add("tile-fs");
    document.body.classList.add("tile-fs");
  }
  refreshZoomHints();
  if (closing) requestAnimationFrame(() => layoutMosaic());
}

function tileLayoutStyle(id) {
  const L = layoutValid(S.mosaicLayout) ? S.mosaicLayout[id] : null;
  if (!L) return "";
  return `left:${(L.x * 100).toFixed(3)}%;top:${(L.y * 100).toFixed(3)}%;width:${(L.w * 100).toFixed(3)}%;height:${(L.h * 100).toFixed(3)}%`;
}

const TYPE_ZH = {
  person: "人员", vehicle: "车辆", car: "车辆", pet: "宠物", cat: "猫", dog: "狗",
  bird: "鸟", face: "人脸", motion: "移动", fall: "跌倒", gesture: "手势",
  zone_transition: "区域进出", cry: "哭声",
};

function eventKind(ev) {
  const raw = ev.type || ev.event_type || ev.label || ev.extra?.detections?.[0]?.label || ev.extra?.label || "";
  return TYPE_ZH[String(raw).toLowerCase()] || raw || "检测";
}
function eventScore(ev) {
  const s = ev.confidence ?? ev.score ?? ev.extra?.detections?.[0]?.score ?? ev.extra?.score ?? ev.extra?.confidence;
  const n = Number(s);
  if (!Number.isFinite(n) || n <= 0) return "";
  const pct = n <= 1 ? n * 100 : n;
  return `${Math.round(pct)}%`;
}
function eventAgo(ev) {
  const t = toMs(ev.event_time);
  if (!t) return "";
  const sec = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (sec < 60) return `${sec}秒前`;
  const min = Math.round(sec / 60);
  if (min < 60) return `${min}分钟前`;
  const hr = Math.round(min / 60);
  if (hr < 48) return `${hr}小时前`;
  return `${Math.round(hr / 24)}天前`;
}

const DIR_ZH = {
  in: "进入", out: "离开", enter: "进入", leave: "离开", exit: "离开",
  inbound: "进入", outbound: "离开", incoming: "进入", outgoing: "离开",
  home: "回家", away: "离家", arrive: "回家", depart: "离家",
  coming: "回家", going: "离家", coming_home: "回家", leaving_home: "离家",
  go_home: "回家", leave_home: "离家", arrive_home: "回家",
  forward: "正向", reverse: "反向",
  left_to_right: "从左到右", right_to_left: "从右到左",
  l2r: "从左到右", r2l: "从右到左",
  entry: "进入",
};
function isForwardDir(raw) {
  const s = String(raw == null ? "" : raw).toLowerCase();
  return s === "forward" || s === "in" || s === "enter" || s === "entry" || s === "1" || s === "true" || s === "home";
}
function isReverseDir(raw) {
  const s = String(raw == null ? "" : raw).toLowerCase();
  return s === "reverse" || s === "out" || s === "leave" || s === "exit" || s === "-1" || s === "false" || s === "away";
}
function tripwireForEvent(ev, x) {
  const list = S.tripwires || [];
  if (!list.length) return null;
  const id = x.tripwire_id ?? x.tripwire ?? ev.tripwire_id;
  const name = x.tripwire_name || x.line_name || "";
  const cam = String(ev.camera_id || "");
  return list.find((t) => (id != null && String(t.id) === String(id))
    || (name && t.name === name && (!cam || String(t.camera_id || "") === cam))
    || (name && t.name === name)) || null;
}
function eventDir(ev) {
  const x = parseExtra(ev);
  const labeled = [
    x.direction_label, ev.direction_label, x.home_away_label, x.crossing_label,
    x.label, x.dir_label, x.forward_label && isForwardDir(x.direction) ? x.forward_label : "",
    x.reverse_label && isReverseDir(x.direction) ? x.reverse_label : "",
  ].find((v) => v && String(v).trim());
  if (labeled && /[\u4e00-\u9fff]/.test(String(labeled))) return String(labeled).trim();
  if (labeled && DIR_ZH[String(labeled).toLowerCase()]) return DIR_ZH[String(labeled).toLowerCase()];
  const tw = tripwireForEvent(ev, x);
  if (tw) {
    if (isForwardDir(x.direction || ev.direction)) return tw.forward_label || labeled || "";
    if (isReverseDir(x.direction || ev.direction)) return tw.reverse_label || labeled || "";
    if (tw.forward_label || tw.reverse_label) {
      const d = String(x.direction || ev.direction || "").toLowerCase();
      if (d === String(tw.forward_label || "").toLowerCase()) return tw.forward_label;
      if (d === String(tw.reverse_label || "").toLowerCase()) return tw.reverse_label;
    }
  }
  const raw = String(
    x.direction || ev.direction || x.crossing || x.home_away || x.presence
    || x.trip_direction || x.side || ev.event_subtype || x.event_subtype || ""
  ).trim();
  if (raw) {
    if (/[\u4e00-\u9fff]/.test(raw)) return raw;
    const key = raw.toLowerCase();
    if (DIR_ZH[key]) return DIR_ZH[key];
    if (key.includes("home") && !key.includes("leave")) return "回家";
    if (key.includes("away") || key.includes("leave") || key.includes("depart")) return "离家";
  }
  const sum = String(ev.summary || ev.summary_zh || ev.title || "");
  const m = sum.match(/回家|离家|进门|出门|进入|离开/);
  if (m) return m[0];
  return (tw && (tw.forward_label || tw.reverse_label)) || x.tripwire_name || "";
}

function eventCard(ev, opts = {}) {
  const camera = S.cameras.find((c) => camId(c) === String(ev.camera_id));
  const cam = ev.camera_name && ev.camera_name !== String(ev.camera_id) ? ev.camera_name : camera ? camName(camera) : (ev.camera_id || "");
  const snap = eventSnap(ev);
  const score = eventScore(ev);
  const dir = eventDir(ev);
  const kind = eventKind(ev);
  const ago = eventAgo(ev);
  const when = fmtTime(ev.event_time);
  const act = opts.act || "open-ev";
  const extra = opts.extra || "";
  const attrs = opts.attrs || "";
  const l1 = dir ? `${cam} (${dir})` : cam;
  const l2 = [kind, score].filter(Boolean).join(" ");
  const l3 = [ago, when].filter((v) => v && v !== "—").join("  ");
  const play = opts.compactVideo ? eventVideoButton(ev, "icon") : "";
  return `
    <div class="ev ${ev.unread ? "unread" : ""} ${extra}${play ? " ev-compact-video" : ""}" data-act="${esc(act)}" data-id="${esc(ev.id)}" ${attrs}>
      ${snap ? `<img data-src="${esc(eventSnapUrl(ev, { annotate: true, w: 320 }))}" alt="" />` : `<div class="ev-ph"></div>`}
      <div class="ev-meta">
        <b class="ev-l1" title="${esc(l1)}"><span class="ev-name">${esc(l1)}</span>${ev.unread ? `<span class="pill accent ev-unread">未读</span>` : ""}</b>
        <i class="ev-l2">${esc(l2)}</i>
        <i class="ev-l3">${esc(l3)}</i>
      </div>
      ${play}
    </div>`;
}

function eventVideoButton(ev, style = "chip") {
  if (ev?.id == null || !feat("events", "event-video")) return "";
  const attrs = `type="button" data-act="event-video" data-id="${esc(ev.id)}"`;
  if (style === "icon") return `<button class="btn icon ev-play" ${attrs} aria-label="播放事件视频" title="播放事件视频">${I.play}</button>`;
  return `<button class="${style === "primary" ? "btn sm primary" : "chip"}" ${attrs}>事件视频</button>`;
}

function bindPtz() {
  let preview, motion;
  const stopping = new Map();
  const send = (url, json) => api.request(url, { method: "POST", json, timeoutMs: 4000 });
  const surface = (target) => target?.closest?.(".mtile.ptz-enabled .media");
  function clearPreview() {
    preview?.removeAttribute("data-direction");
    preview = null;
  }
  function point(e, media) {
    clearPreview();
    const tile = media.closest(".mtile");
    const rect = tile.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    if (x < 0 || y < 0 || x >= rect.width || y >= rect.height) return;
    const dx = x / rect.width - 0.5, dy = y / rect.height - 0.5;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 0.07) return;
    const direction = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : (dy < 0 ? "up" : "down");
    preview = $(".ptz-arrow", tile);
    preview.style.left = `${Math.max(16, Math.min(x, rect.width - 16))}px`;
    preview.style.top = `${Math.max(16, Math.min(y, rect.height - 16))}px`;
    preview.dataset.direction = direction;
    return direction;
  }
  function stop() {
    if (!motion) return;
    const job = motion;
    motion = null;
    clearTimeout(job.timer);
    const sendStop = () => send(`${job.url}/stop`, {}).catch(() => toast("云台停止失败，请检查摄像头连接", "bad"));
    const pending = job.pending;
    const immediate = sendStop();
    // A late move can overtake the first stop; don't start another move on that camera until both settle.
    stopping.set(job.url, Promise.all([immediate, pending ? job.move.then(sendStop) : null])
      .finally(() => stopping.delete(job.url)));
  }
  root.addEventListener("click", (e) => {
    const toggle = e.target.closest("[data-ptz-toggle]");
    if (!toggle) return;
    dismiss();
    const tile = toggle.closest(".mtile");
    const enabled = tile.classList.toggle("ptz-enabled");
    if (enabled && !$(".ptz-arrow", tile)) {
      tile.insertAdjacentHTML("beforeend", `<svg class="ptz-arrow" aria-hidden="true" viewBox="0 0 24 24"><path d="M4 12h15m-6-6 6 6-6 6"/></svg>`);
    }
    toggle.setAttribute("aria-pressed", String(enabled));
    toggle.title = enabled ? "画面云台已开启，点击关闭以拖动布局" : "开启画面云台";
    refreshZoomHints();
  });
  root.addEventListener("pointermove", (e) => {
    if (motion) return;
    const media = surface(e.target);
    if (media && e.pointerType !== "touch") point(e, media);
    else clearPreview();
  });
  root.addEventListener("pointerout", (e) => {
    if (!motion && surface(e.target) !== surface(e.relatedTarget)) clearPreview();
  });
  root.addEventListener("pointerdown", (e) => {
    const media = surface(e.target);
    if (!media || e.button !== 0 || !e.isPrimary) return;
    e.preventDefault();
    if (motion) return;
    const direction = point(e, media);
    if (!direction) return;
    const url = `/api/cameras/${encodeURIComponent(media.closest(".mtile").dataset.id)}/ptz`;
    if (stopping.has(url)) return;
    media.setPointerCapture(e.pointerId);
    const job = motion = { url, pointerId: e.pointerId, pending: true };
    job.move = send(url, { direction, speed: 1 }).catch(() => {
      toast("云台控制失败，请检查设备或权限", "bad");
      if (motion === job) stop();
    }).finally(() => { job.pending = false; });
    job.timer = setTimeout(dismiss, 5000);
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    window.addEventListener(type, (e) => {
      if (motion?.pointerId === e.pointerId) dismiss();
    }, true);
  }
  function dismiss() { stop(); clearPreview(); }
  for (const type of ["blur", "pagehide", "hashchange", "resize"]) window.addEventListener(type, dismiss);
  document.addEventListener("visibilitychange", () => { if (document.hidden) dismiss(); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && motion) { e.preventDefault(); dismiss(); }
  }, true);
}

function homeMosaicHtml(recent) {
  const list = [...(recent || [])].sort((a, b) => toMs(b.event_time) - toMs(a.event_time));
  return `
    <div class="protect ${S.railOn ? "" : "rail-off"} ${S.layoutLock ? "layout-lock" : ""}">
      <div class="mosaic" id="mosaic">
        ${S.cameras.map((c) => {
        const id = camId(c);
        const sounding = tileWantsSound(id);
        const ptz = c.has_ptz === true && feat("live", "ptz");
        return `<div class="mtile ${sounding ? "has-sound" : ""}" data-id="${esc(id)}" tabindex="0" style="${tileLayoutStyle(id)}">
          <div class="media">
            <img data-src="/api/cameras/${esc(id)}/snapshot" alt="" />
            <video class="live-video" playsinline muted autoplay hidden></video>
            <video class="live-aac" playsinline muted autoplay></video>
          </div>
          <div class="tile-tools">
            ${ptz ? `<button type="button" data-ptz-toggle aria-pressed="false" title="开启画面云台">云台</button>` : ""}
            <button type="button" data-act="cycle-live-transport">${LIVE_TRANSPORTS[S.livePrefs.transport]}</button>
            <button data-act="tile-mute" data-id="${esc(id)}">${sounding ? "有声" : "已静音"}</button>
            ${volHtml("tile-vol")}
          </div>
          <div class="zoom-hint">${defaultZoomHint()}</div>
          <div class="cap"><i class="dot ${isOnline(c) ? "on" : "off"}"></i>${esc(camName(c))}
            ${c.detection_enabled ? `<span class="pill accent">AI</span>` : ""}
            <span class="snd-flag pill ready">有声</span></div>
          <i class="rz" data-act="tile-rz"></i>
        </div>`;
      }).join("") || `<div class="empty" style="margin:24px">还没有摄像机</div>`}</div>
      <button class="rail-tab" data-act="toggle-rail" title="${S.railOn ? "折叠事件栏" : "展开事件栏"}">${I.panel} 事件</button>
      <aside class="rail">
        <div class="rail-h">事件 <span class="pill">${list.length}</span>
          <div class="grow"></div>
          ${unreadActionsHtml()}
          <button class="btn sm ghost" data-act="toggle-lock" title="${S.layoutLock ? "解锁布局" : "锁定布局，禁止拖动拉伸"}">${S.layoutLock ? I.lock : I.unlock} ${S.layoutLock ? "已锁定" : "锁定布局"}</button>
          <button class="btn sm ghost" data-act="reset-layout">重置布局</button>
          <button class="btn icon ghost" data-act="toggle-rail" title="折叠事件栏">${I.panel}</button>
        </div>
        <div class="rail-list">${list.map((ev) => eventCard(ev, { compactVideo: true })).join("") || `<div class="empty">暂无事件</div>`}</div>
      </aside>
    </div>`;
}

function refreshHomeRail() {
  const list = [...(S.recent || [])].sort((a, b) => toMs(b.event_time) - toMs(a.event_time));
  const rail = $("#home-keep .rail-list");
  if (rail) rail.innerHTML = list.map((ev) => eventCard(ev, { compactVideo: true })).join("") || `<div class="empty">暂无事件</div>`;
  const pill = $("#home-keep .rail-h .pill");
  if (pill) pill.textContent = String(list.length);
}

function mosaicCamKey() {
  return JSON.stringify([feat("live", "ptz"), S.cameras.map((c) => [camId(c), c.has_ptz, camName(c)])]);
}

function eventStageHtml(ev) {
  if (!ev) return `<div class="empty" style="margin:24px">选择右侧事件</div>`;
  const src = S.showBoxes ? eventSnapUrl(ev, { annotate: true }) : eventSnapUrl(ev);
  return `
    <div class="ev-frame" id="ev-frame" data-z="ev" data-act="read-event-frame" data-id="${esc(ev.id)}">
      ${src ? `<img id="ev-img" data-src="${esc(src)}" alt="" />` : ""}
      <canvas class="track-cv" id="ev-cv"></canvas>
    </div>
    <div class="ev-tools">
      <span class="pill accent">${esc(eventTitle(ev))}</span>
      <span class="tiny" style="color:#fff">${esc([ev.camera_name || "", eventDir(ev) ? `(${eventDir(ev)})` : "", eventKind(ev), eventScore(ev), eventAgo(ev), fmtTime(ev.event_time)].filter(Boolean).join("  "))}</span>
      <button class="chip ${S.showBoxes ? "on" : ""}" data-act="toggle-boxes">检测框</button>
      <button class="chip ${S.showTrack ? "on" : ""}" data-act="toggle-track">运动轨迹</button>
      ${eventVideoButton(ev, "primary")}
      ${isOn(S.addons, "replay") ? `<button class="btn sm primary" data-act="jump-replay" data-cam="${esc(ev.camera_id || "")}" data-ts="${esc(ev.event_time || "")}" data-eid="${esc(ev.id)}">跳转回放</button>` : ""}
      <span class="tiny" style="color:#fff">滚轮缩放 · 拖动平移</span>
    </div>`;
}

function eventsPage() {
  const types = [["", "全部"], ["person", "人物"], ["vehicle", "车辆"], ["pet", "宠物"], ["face", "人脸"], ["motion", "移动"], ["zone_transition", "区域进出"], ["cry", "哭声"]];
  const ev = S.event || S.events[0];
  return chrome(`
    <div class="ev-stage">
      <div class="ev-view" id="ev-view">${eventStageHtml(ev)}</div>
      <aside class="rail">
        <div class="rail-h">
          <input class="search" data-act="ev-q" placeholder="搜索" value="${esc(S.q)}" style="width:140px;flex:1" />
        </div>
        ${eventsReadBarHtml()}
        <div class="toolbar cam-filter" style="padding:6px 8px;margin:0">
          <button class="chip ${!S.evCam ? "on" : ""}" data-act="cam-events" data-id="">全部</button>
          ${S.cameras.map((c) => {
            const id = camId(c);
            return `<button class="chip ${S.evCam === id ? "on" : ""}" data-act="cam-events" data-id="${esc(id)}">${esc(camName(c))}</button>`;
          }).join("")}
        </div>
        <div class="toolbar" style="padding:6px 8px;margin:0">${types.map(([t, l]) =>
          `<button class="chip ${S.evType === t ? "on" : ""}" data-act="ev-type" data-v="${t}">${l}</button>`).join("")}</div>
        <div class="rail-list">${S.events.map((e) => {
          const sel = S.event && String(S.event.id) === String(e.id) ? "sel" : "";
          return eventCard(e, { act: "select-ev", extra: sel, compactVideo: true });
        }).join("") || `<div class="empty">暂无事件</div>`}</div>
      </aside>
    </div>`, true);
}

function isBirdLabel(ev, tr) {
  const t = String(ev?.type || ev?.event_type || ev?.label || tr?.label || ev?.extra?.detections?.[0]?.label || "").toLowerCase();
  return t === "bird";
}

function trackPoints(tr, ev) {
  const raw = tr?.points || tr?.path || tr?.polyline || tr?.samples || tr?.track || [];
  const fw = Number(tr?.frame_w || tr?.width || ev?.extra?.frame_w || 0);
  const fh = Number(tr?.frame_h || tr?.height || ev?.extra?.frame_h || 0);
  const bird = isBirdLabel(ev, tr);
  return raw.map((p) => {
    let x, y;
    if (Array.isArray(p) && p.length >= 5 && Number.isFinite(+p[1]) && Number.isFinite(+p[4])) {
      x = (+p[1] + +p[3]) / 2;
      y = bird ? (+p[2] + +p[4]) / 2 : +p[4];
    } else if (Array.isArray(p) && p.length >= 3) { x = +p[1]; y = +p[2]; }
    else if (Array.isArray(p)) { x = +p[0]; y = +p[1]; }
    else if (p && p.x1 != null && p.x2 != null) {
      x = (+p.x1 + +p.x2) / 2;
      y = bird ? (+p.y1 + +p.y2) / 2 : +p.y2;
    } else {
      x = +(p.x ?? p.cx ?? p.nx ?? 0);
      y = +(p.y ?? p.cy ?? p.ny ?? p.y2 ?? 0);
    }
    if (fw > 1 && fh > 1 && (x > 1.2 || y > 1.2)) {
      x /= fw;
      y /= fh;
    }
    return { x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) };
  }).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
}

function parseBbox(b) {
  if (!b) return null;
  let x, y, w, h;
  if (Array.isArray(b) && b.length >= 4) {
    x = +b[0]; y = +b[1];
    if (b[2] > 1 && b[2] > b[0]) { w = +b[2] - x; h = +b[3] - y; }
    else { w = +b[2]; h = +b[3]; }
  } else if (typeof b === "object") {
    x = +(b.x ?? b.left ?? 0); y = +(b.y ?? b.top ?? 0);
    w = +(b.w ?? b.width ?? 0); h = +(b.h ?? b.height ?? 0);
  } else return null;
  return { x, y, w, h };
}

function fitMediaBox(W, H, iw, ih) {
  if (!W || !H || !iw || !ih) return null;
  const scale = Math.min(W / iw, H / ih);
  let dw = Math.max(1, Math.round(iw * scale));
  let dh = Math.max(1, Math.round(dw * ih / iw));
  if (dh > H) {
    dh = H;
    dw = Math.max(1, Math.round(dh * iw / ih));
  }
  if (dw > W) {
    dw = W;
    dh = Math.max(1, Math.round(dw * ih / iw));
  }
  return { ox: Math.round((W - dw) / 2), oy: Math.round((H - dh) / 2), dw, dh, iw, ih };
}

function eventFrameSize(ev, img) {
  const iw = (img && img.naturalWidth) || Number(ev?.extra?.frame_w || ev?.frame_w || S.eventTrack?.frame_w || 0);
  const ih = (img && img.naturalHeight) || Number(ev?.extra?.frame_h || ev?.frame_h || S.eventTrack?.frame_h || 0);
  if (iw > 0 && ih > 0) return { iw, ih };
  return { iw: 16, ih: 9 };
}

function layoutEventImage(wrap, img, ev) {
  if (!img || !wrap) return null;
  const W = wrap.clientWidth, H = wrap.clientHeight;
  if (!W || !H) return null;
  const { iw, ih } = eventFrameSize(ev, img);
  const box = fitMediaBox(W, H, iw, ih);
  if (!box) return null;
  img.style.left = box.ox + "px";
  img.style.top = box.oy + "px";
  img.style.width = box.dw + "px";
  img.style.height = box.dh + "px";
  img.style.maxWidth = "none";
  img.style.maxHeight = "none";
  img.classList.add("is-fit");
  return box;
}

function containRect(img, wrap, ev) {
  return layoutEventImage(wrap, img, ev);
}

function paintOverlay(wrap, img, cv, ev, track) {
  if (!wrap || !cv) return;
  const ctx = cv.getContext("2d");
  cv.width = wrap.clientWidth;
  cv.height = wrap.clientHeight;
  ctx.clearRect(0, 0, cv.width, cv.height);
  if (!img) return;
  const box = containRect(img, wrap, ev);
  if (!box) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.ox, box.oy, box.dw, box.dh);
  ctx.clip();
  const fw = Number(track?.frame_w || ev?.extra?.frame_w || 0);
  const fh = Number(track?.frame_h || ev?.extra?.frame_h || 0);
  const nx = (v) => (v > 1.2 ? v / (fw > 1 ? fw : box.iw || 1) : v);
  const ny = (v) => (v > 1.2 ? v / (fh > 1 ? fh : box.ih || 1) : v);
  if (S.showTrack && track) {
    const pts = trackPoints(track, ev).map((p) => ({
      x: box.ox + p.x * box.dw,
      y: box.oy + p.y * box.dh,
    }));
    if (pts.length > 1) {
      ctx.strokeStyle = "#ffb020";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
      ctx.fillStyle = "#ffb020";
      pts.forEach((p) => { ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, Math.PI * 2); ctx.fill(); });
    }
  }
  const src = img.dataset?.src || img.src || "";
  if (S.showBoxes && !src.includes("annotate=1")) {
    const dets = ev?.extra?.detections || ev?.detections || track?.detections || [];
    for (const d of dets) {
      const b = parseBbox(d.bbox || d.box || d);
      if (!b || !b.w) continue;
      const x = box.ox + nx(b.x) * box.dw;
      const y = box.oy + ny(b.y) * box.dh;
      const w = nx(b.w) * box.dw;
      const h = ny(b.h) * box.dh;
      ctx.strokeStyle = "#3ee0a0";
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);
      const label = d.label || d.class_name || d.type || "";
      if (label) {
        ctx.font = "12px sans-serif";
        const tw = ctx.measureText(label).width + 8;
        ctx.fillStyle = "rgba(0,0,0,.65)";
        ctx.fillRect(x, Math.max(0, y - 16), tw, 16);
        ctx.fillStyle = "#3ee0a0";
        ctx.fillText(label, x + 4, Math.max(12, y - 4));
      }
    }
  }
  ctx.restore();
}

async function loadEventTrack(ev) {
  const account = S._accountGen, renderGen = S._renderGen;
  const trackGen = S._trackGen = (S._trackGen || 0) + 1;
  const current = () => S._accountGen === account && S._renderGen === renderGen && S._trackGen === trackGen;
  S.eventTrack = null;
  if (!ev?.id || !feat("events", "tracks")) return;
  try {
    const d = await api.get(`/api/events/${ev.id}/track`);
    if (!current()) return;
    S.eventTrack = d?.points ? d : (d?.track || d);
  } catch { if (current()) S.eventTrack = null; }
}

function bindEventOverlay(rootEl = document) {
  const wrap = $("#ev-frame", rootEl) || $(".zview", rootEl);
  if (!wrap) return;
  const img = $("img", wrap);
  const cv = $("canvas", wrap);
  const ev = S.eventPop || S.event;
  const draw = () => paintOverlay(wrap, img, cv, ev, S.eventTrack);
  if (img) {
    layoutEventImage(wrap, img, ev);
    if (img.complete && img.naturalWidth) draw();
    img.addEventListener("load", draw);
  }
  if (wrap._ro) wrap._ro.disconnect();
  wrap._ro = new ResizeObserver(() => draw());
  wrap._ro.observe(wrap);
  requestAnimationFrame(draw);
}

const replaySegmentTools = createReplaySegmentTools({asList, toMs, now: () => Date.now()});
const parseSegs = replaySegmentTools.parseSegs;
function parseReplayTails(data) {
  const rows = [
    ...(Array.isArray(data?.tails) ? data.tails : []),
    ...(data?.tail && typeof data.tail === "object" ? [data.tail] : []),
  ];
  const seen = new Set();
  return rows.map((tail) => ({
    start: toMs(tail.start_ms || tail.start_time || tail.start),
    end: toMs(tail.edge_ms || tail.end_ms || tail.end_time || tail.end),
    url: tail.playlist || tail.playlist_url || tail.url || "",
    playable: tail.playable !== false && !!(tail.playlist || tail.playlist_url || tail.url),
    raw: tail,
  })).filter((tail) => {
    if (!tail.playable || !tail.start || tail.end <= tail.start || !tail.url) return false;
    const key = `${tail.url}|${tail.start}|${tail.end}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
function segsMaxEnd(segs = S.replaySegs) { return replaySegmentTools.segsMaxEnd(segs); }
function segAt(t, segs = S.replaySegs) { return replaySegmentTools.segAt(t, segs); }

function seekVideo(video, sec) {
  let v = Math.max(0, Number(sec) || 0);
  const dur = Number(video.duration);
  if (Number.isFinite(dur) && dur > 0.4) v = Math.min(v, Math.max(0, dur - 0.2));
  try { video.currentTime = v; } catch {}
}

function eachDay(a, b) {
  const out = [];
  const s = new Date(`${fmtDay(a)}T00:00:00`);
  const e = new Date(`${fmtDay(b)}T00:00:00`);
  for (; s <= e; s.setDate(s.getDate() + 1)) out.push(fmtDay(s));
  return out;
}

function ensureTlWindow() {
  if (S.tlStart && S.tlEnd && S.tlEnd > S.tlStart) return;
  const end = Date.now();
  S.tlEnd = end;
  S.tlStart = end - 24 * 3600 * 1000;
}

function setTlSpan(ms, center) {
  const c = center || (S.tlStart + S.tlEnd) / 2;
  const span = Math.max(60 * 1000, Math.min(7 * 86400000, ms));
  S.tlStart = c - span / 2;
  S.tlEnd = S.tlStart + span;
}

function filterReplayEvents() {
  const evs = S.replayAllEvents || [];
  S.replayEvents = evs.filter((e) => {
    const t = toMs(e.event_time);
    const camOk = !S.replayCam || String(e.camera_id) === String(S.replayCam);
    return camOk && t >= S.tlStart && t <= S.tlEnd;
  });
}

function panTlTo(ms, mode = "center") {
  const span = Math.max(S.tlEnd - S.tlStart || 0, 3600000);
  if (mode === "end") {
    S.tlEnd = ms;
    S.tlStart = ms - span;
  } else {
    S.tlStart = ms - span * 0.35;
    S.tlEnd = S.tlStart + span;
  }
}

async function loadReplayData({ force = false } = {}) {
  ensureTlWindow();
  if (!S.replayCam && S.cameras[0]) S.replayCam = camId(S.cameras[0]);
  const cam = S.replayCam, account = S._accountGen;
  const dataGen = S._replayDataGen = (S._replayDataGen || 0) + 1;
  const current = () => S._accountGen === account && S.replayCam === cam && S._replayDataGen === dataGen;
  const startDate = fmtDay(S.tlStart);
  const endDate = fmtDay(S.tlEnd);
  const segKey = `${S.replayCam}|${startDate}|${endDate}`;
  const cached = S._segCache && S._segCache.key === segKey ? S._segCache : null;
  // 最近窗口的录像正在写入，封口后会随时多出新分段，缓存必须短命。
  const cachedMax = cached ? segsMaxEnd(cached.segs) : 0;
  // Continuous recordings may now stay open for about 30 minutes. Keep the
  // active tail fresh until that segment has had time to seal.
  const nearEdge = !cachedMax || Date.now() - cachedMax < 35 * 60 * 1000;
  const ttl = nearEdge ? 10 * 1000 : 60 * 1000;
  let timelineEvents = cached?.events || [];
  if (cached && !force && Date.now() - (cached.at || 0) < ttl) {
    S.replaySegs = cached.segs;
    S.replayTails = cached.tails || [];
  } else {
    let data = null;
    let failed = false;
    try {
      // The current API exposes one calendar day per request.
      const days = eachDay(S.tlStart, S.tlEnd);
      const results = await Promise.all(days.map(async (date) => {
        try {
          return {date, entry: await api.get(`/api/cameras/${encodeURIComponent(cam)}/timeline`, { date })};
        } catch (error) { return {date, error}; }
      }));
      if (!current()) return;
      const daysByDate = Object.fromEntries(results.flatMap(({date, entry}) => {
        const value = entry ?? cached?.days?.[date];
        return value ? [[date, value]] : [];
      }));
      const entries = Object.values(daysByDate);
      if (entries.some((entry) => "tails" in entry || "recording_session" in entry)) S._hasRecordingTail = true;
      const failedDays = results.filter((item) => item.error).map((item) => item.date);
      failed = failedDays.length > 0;
      const pick = (entry, keys) => {
        const arrays = keys.map((key) => entry?.[key]).filter(Array.isArray);
        if (Array.isArray(entry)) arrays.push(entry);
        const seen = new Set();
        return arrays.flat().filter((item) => {
          const key = item && typeof item === "object" ? (item.id ?? item.recording_id ?? item.key) : item;
          if (key == null) return true;
          if (seen.has(String(key))) return false;
          seen.add(String(key));
          return true;
        });
      };
      const recordings = pick({ recordings: entries.flatMap((entry) => pick(entry, ["recordings", "segments"])) }, ["recordings"]);
      const tails = entries.flatMap((entry) => [
        ...pick(entry, ["tails"]),
        ...(entry?.tail && typeof entry.tail === "object" ? [entry.tail] : []),
      ]);
      data = {
        recordings,
        // Keep the normalized alias for older local helpers/backends.
        segments: recordings,
        events: pick({ events: entries.flatMap((entry) => pick(entry, ["events"])) }, ["events"]),
        tails,
        days: daysByDate,
      };
    } catch { failed = true; data = {segments: [], tails: []}; }
    if (!current()) return;
    const next = parseSegs(data);
    const tails = parseReplayTails(data);
    timelineEvents = data.events || [];
    if (next.length || tails.length || !cached || !failed) {
      S.replaySegs = next;
      S.replayTails = tails;
      S._segCache = { key: segKey, segs: next, tails, events: timelineEvents, days: data.days, at: failed ? 0 : Date.now() };
    } else {
      // 空响应/瞬时失败时保留旧列表，避免回放区被清空。
      S.replaySegs = cached.segs;
      S.replayTails = cached.tails || [];
      timelineEvents = cached.events || [];
    }
  }
  if (S._hasRecordingTail) {
    const key = `${startDate}|${endDate}`;
    if (S._replayEventKey !== key || Date.now() - (S._replayEvAt || 0) > 20000) {
      let events;
      try { events = eventList(await api.get("/api/events", { limit: 120, date_from: startDate, date_to: endDate })); } catch {}
      if (!current()) return;
      if (events) {
        S._replayDatedEvents = events;
        S._replayEventKey = key;
        S._replayEvAt = Date.now();
      }
    }
    // Timeline events are complete for the selected camera even if the global list is capped.
    const dated = S._replayEventKey === key ? S._replayDatedEvents : S.recent;
    const events = new Map(eventList(timelineEvents).map((ev) => [String(ev.id), ev]));
    for (const ev of [...(dated || []), ...(S.recent || [])]) {
      const id = String(ev.id);
      events.set(id, { ...ev, ...events.get(id), extra: { ...parseExtra(ev), ...parseExtra(events.get(id)) } });
    }
    S.replayAllEvents = [...events.values()].filter((ev) => {
      const t = toMs(ev.event_time);
      return t >= S.tlStart && t <= S.tlEnd;
    });
    if (current() && !S.tripwires) void loadTripwires();
  } else if (!S.replayAllEvents.length || Date.now() - (S._replayEvAt || 0) > 20000) {
    let evs = [];
    try { evs = eventList(await api.get("/api/events", { limit: 120 })); } catch {}
    if (!evs.length) evs = S.recent.slice();
    await loadTripwires();
    if (evs.some(extraLooksEmpty)) await hydrateEventExtras(evs);
    if (!current()) return;
    S.replayAllEvents = evs;
    S._replayEvAt = Date.now();
  }
  if (current()) filterReplayEvents();
}

function tlPct(ms) {
  const span = Math.max(1, S.tlEnd - S.tlStart);
  return ((ms - S.tlStart) / span) * 100;
}

function timelineInner() {
  const span = Math.max(1, S.tlEnd - S.tlStart);
  const hours = span > 3 * 86400000 ? 12 : span > 86400000 ? 6 : span > 6 * 3600000 ? 1 : span > 3600000 ? 0.25 : 1 / 12;
  const step = hours * 3600000;
  const ticks = [];
  const first = Math.ceil(S.tlStart / step) * step;
  for (let t = first; t <= S.tlEnd; t += step) ticks.push(t);
  const days = eachDay(S.tlStart, S.tlEnd);
  const now = Date.now();
  return `
    ${days.map((d) => {
      const t = new Date(`${d}T00:00:00`).getTime();
      const p = tlPct(t);
      if (p < 0 || p > 100) return "";
      return `<div class="tl-day" style="left:${p}%">${d.slice(5)}</div>`;
    }).join("")}
    ${ticks.map((t) => {
      const p = tlPct(t);
      if (p < 0 || p > 100) return "";
      return `<div class="tl-tick" style="left:${p}%"><span>${fmtClockMs(t)}</span></div>`;
    }).join("")}
    <div class="tl-progress" id="tl-progress" style="width:${Math.max(0, Math.min(100, tlPct(S.replayAt || now)))}%" aria-hidden="true"></div>
    ${(S.replaySegs || []).map((s) => {
      const left = tlPct(s.start);
      const right = tlPct(s.end);
      if (right < 0 || left > 100) return "";
      const l = Math.max(0, left);
      const w = Math.min(100, right) - l;
      return `<div class="tl-seg" style="left:${l}%;width:${Math.max(0.15, w)}%"></div>`;
    }).join("")}
    ${(() => {
      const m = segsMaxEnd();
      const tails = S.replayTails || [];
      if (tails.length) return tails.map((tail) => {
        const l = Math.max(0, tlPct(tail.start));
        const r = Math.min(100, tlPct(tail.end));
        return r <= l ? "" : `<div class="tl-seg tl-live" style="left:${l}%;width:${Math.max(0.15, r - l)}%" title="正在写入的录像（点击可回放）"></div>`;
      }).join("");
      if (S._hasRecordingTail) return "";
      if (!m || now <= m || now - m > 35 * 60 * 1000) return "";
      const l = Math.max(0, tlPct(m));
      const r = Math.min(100, tlPct(now));
      if (r <= l) return "";
      return `<div class="tl-seg tl-live" style="left:${l}%;width:${Math.max(0.15, r - l)}%" title="最近录像（分段尚未封口，暂无可播放 tail）"></div>`;
    })()}
    ${(S.replayEvents || []).map((e) => {
      const p = tlPct(toMs(e.event_time));
      if (p < 0 || p > 100) return "";
      const ms = toMs(e.event_time);
      const title = `${eventTitle(e)}  ${fmtTime(e.event_time)} · 点击定位`;
      const on = String(e.id) === String(S.replayEventId) ? " on" : "";
      return `<button type="button" class="tl-ev${on}" data-act="tl-jump" data-ms="${ms}" data-eid="${esc(e.id || "")}" data-cam="${esc(e.camera_id || "")}" title="${esc(title)}" aria-label="${esc(title)}" style="left:${p}%"></button>`;
    }).join("")}
    ${now >= S.tlStart && now <= S.tlEnd ? `<div class="tl-now" style="left:${tlPct(now)}%"></div>` : ""}
    <div class="tl-head" id="tl-head" style="left:${tlPct(S.replayAt || now)}%"></div>`;
}

function replayRailKey() {
  return S.replayEvAll ? "" : String(S.replayCam || "");
}

async function loadReplayRail({more = false} = {}) {
  if (!S._replayRailPages) S._replayRailPages = Object.create(null);
  const pages = S._replayRailPages, camera = replayRailKey();
  const page = pages[camera] ||= {};
  if (page.pending) return page.pending;
  if (more && page.rows && page.offset >= page.total) return;
  if (!more && page.rows && (page.offset > REPLAY_RAIL_LIMIT || Date.now() - page.at < 20000)) return;
  const offset = more && page.rows ? page.offset : 0;
  const current = () => S._replayRailPages === pages;
  const refresh = () => { if (current() && S.route === "replay" && replayRailKey() === camera) refreshReplayRail(); };
  page.failed = false;
  page.pending = (async () => {
    try {
      const data = await api.get("/api/events", { limit: REPLAY_RAIL_LIMIT, offset, camera: camera || undefined });
      if (!current()) return;
      const rows = eventList(data);
      const previous = offset ? page.rows || [] : (page.rows || []).filter((ev) => rows.length && toMs(ev.event_time) > toMs(rows[0].event_time));
      page.rows = [...new Map([...previous, ...rows].map((ev) => [String(ev.id), ev])).values()];
      page.offset = offset + rows.length;
      page.total = rows.length && Number.isFinite(data?.total) ? data.total : page.offset;
      page.at = Date.now();
    } catch { if (current()) page.failed = true; }
  })();
  refresh();
  try { await page.pending; }
  finally { page.pending = null; refresh(); }
}

function replayRailEvents() {
  const camera = replayRailKey();
  const page = S._replayRailPages?.[camera];
  const fallback = (S.recent || []).filter((ev) => !camera || String(ev.camera_id) === camera);
  return (page?.rows || fallback).slice().sort((a, b) => toMs(b.event_time) - toMs(a.event_time));
}

function replayRailHtml() {
  const railEvs = replayRailEvents();
  const page = S._replayRailPages?.[replayRailKey()];
  const canLoad = page?.failed || (page?.rows && page.offset < page.total);
  return `
      <div class="rail-h">事件 <span class="pill">${railEvs.length}${page?.total > railEvs.length ? ` / ${page.total}` : ""}</span></div>
      <div class="toolbar cam-filter" style="padding:6px 8px;margin:0">
        <button class="chip ${S.replayEvAll ? "on" : ""}" data-act="rp-ev-cam" data-id="">全部</button>
        ${S.cameras.map((c) => {
          const id = camId(c);
          return `<button class="chip ${!S.replayEvAll && S.replayCam === id ? "on" : ""}" data-act="rp-ev-cam" data-id="${esc(id)}">${esc(camName(c))}</button>`;
        }).join("")}
      </div>
      <div class="rail-list">${railEvs.map((e) => eventCard(e, {
        act: "tl-jump",
        compactVideo: true,
        extra: String(e.id) === String(S.replayEventId) ? "sel" : "",
        attrs: `data-ms="${toMs(e.event_time)}" data-cam="${esc(e.camera_id || "")}" data-eid="${esc(e.id)}"`,
      })).join("") || (!page?.pending && !canLoad ? `<div class="empty">暂无事件</div>` : "")}
      ${page?.pending ? `<div class="rail-more muted" role="status">正在加载事件…</div>` : canLoad ? `<div class="rail-more"><button type="button" class="btn sm" data-act="rp-events-more">${page.failed ? "重试加载事件" : "加载更多事件"}</button></div>` : ""}</div>`;
}

function replayPage() {
  ensureTlWindow();
  const t = S.replayAt || Date.now();
  const speeds = [0.5, 1, 2, 4, 8];
  const spans = [[3600000, "1小时"], [6 * 3600000, "6小时"], [86400000, "24小时"], [3 * 86400000, "3天"]];
  return chrome(`
    <div class="replay-shell">
    <div class="toolbar" style="padding:8px 12px;margin:0;background:var(--bg2);border-bottom:1px solid var(--line)">
      <button class="btn sm ${S.replayLive ? "primary" : ""}" data-act="go-live">${S.replayLive ? "实时中" : "实时"}</button>
      <span class="pill" data-rp-stream ${S.replayLive ? "" : "hidden"}>主码流</span>
      <div class="cam-pills">${S.cameras.map((c) => {
        const id = camId(c);
        return `<button class="rp-cam ${S.replayCam === id ? "on" : ""}" data-act="rp-cam" data-id="${esc(id)}">${esc(camName(c))}</button>`;
      }).join("")}</div>
      <input type="date" data-act="rp-date" value="${esc(fmtDay(t))}" style="background:var(--bg);border:1px solid var(--line);border-radius:6px;padding:5px 8px" />
      <span class="mono" id="rp-clock">${fmtStamp(t)}</span>
      <button class="btn sm" data-act="rp-toggle">${S.replayPlaying ? "暂停" : "播放"}</button>
      <div class="speeds">${speeds.map((sp) =>
        `<button class="chip ${S.replaySpeed === sp ? "on" : ""}" data-act="rp-speed" data-v="${sp}">${sp}x</button>`).join("")}</div>
      <div class="grow"></div>
      ${spans.map(([ms, l]) => `<button class="chip" data-act="tl-span" data-ms="${ms}">${l}</button>`).join("")}
      ${feat("replay", "export") ? `<button class="btn sm" data-act="export-rec">导出</button>` : ""}
    </div>
    <div class="player-wrap">
      ${S.replayLive ? `<span class="live-badge" id="live-badge">LIVE</span>` : ""}
      <div class="player-stage" id="rp-stage">
        <img class="poster" id="rp-poster" data-src="/api/cameras/${esc(S.replayCam)}/snapshot" alt="" />
        <video id="rp-video" playsinline hidden></video>
        <video id="rp-aac" class="live-aac" playsinline muted autoplay></video>
      </div>
    </div>
    <aside class="jump-rail">${replayRailHtml()}</aside>
    <div class="tl-box">
      <div class="tl-legend">
        <div class="tl-keys">
          <span><i class="lg-seg"></i>录像分段</span>
          <span><i class="lg-ev"></i>检测事件</span>
          <span><i class="lg-head"></i>播放位置</span>
          <span><i class="lg-now"></i>当前时间</span>
          <span class="muted">滚轮缩放 · 拖动平移 · 点击红点定位事件</span>
        </div>
        <div class="tl-skip speeds">
          <button type="button" class="chip" data-act="tl-skip" data-ms="-30000" title="回退 30 秒">-30秒</button>
          <button type="button" class="chip" data-act="tl-skip" data-ms="-15000" title="回退 15 秒">-15秒</button>
          <button type="button" class="chip" data-act="tl-skip" data-ms="-5000" title="回退 5 秒">-5秒</button>
          <button type="button" class="chip" data-act="tl-skip" data-ms="5000" title="快进 5 秒">+5秒</button>
          <button type="button" class="chip" data-act="tl-skip" data-ms="15000" title="快进 15 秒">+15秒</button>
          <button type="button" class="chip" data-act="tl-skip" data-ms="30000" title="快进 30 秒">+30秒</button>
        </div>
        <span class="mono" id="tl-hover"></span>
      </div>
      <div class="tl" data-act="tl-seek" id="tl">${timelineInner()}</div>
      <div class="tl-times"><span>${fmtStamp(S.tlStart)}</span><span>${fmtStamp((S.tlStart + S.tlEnd) / 2)}</span><span>${fmtStamp(S.tlEnd)}</span></div>
    </div>
    </div>`, true);
}

function refreshTimelineHead() {
  const at = S.replayAt || Date.now();
  const head = $("#tl-head");
  if (head) head.style.left = tlPct(at) + "%";
  const progress = $("#tl-progress");
  if (progress) progress.style.width = Math.max(0, Math.min(100, tlPct(at))) + "%";
  const clock = $("#rp-clock");
  if (clock) clock.textContent = fmtStamp(at);
  const nowEl = $("#tl .tl-now");
  if (nowEl) nowEl.style.left = tlPct(Date.now()) + "%";
}

function refreshTimelineDom() {
  filterReplayEvents();
  const tl = $("#tl");
  if (!tl) return;
  tl.innerHTML = timelineInner();
  const times = $$(".tl-times span");
  if (times.length >= 3) {
    times[0].textContent = fmtStamp(S.tlStart);
    times[1].textContent = fmtStamp((S.tlStart + S.tlEnd) / 2);
    times[2].textContent = fmtStamp(S.tlEnd);
  }
  refreshTimelineHead();
  refreshReplayRail();
}

function refreshReplayRail() {
  const rail = $(".jump-rail");
  const camera = replayRailKey();
  const page = S._replayRailPages?.[camera];
  const rows = page?.rows || S.recent;
  const key = `${camera}|${S.replayEventId}|${Boolean(page?.pending)}|${Boolean(page?.failed)}|${page?.offset}|${page?.total}`;
  if (!rail || (rail._rows === rows && rail._key === key)) return;
  const scroll = $(".rail-list", rail)?.scrollTop || 0;
  const sameCamera = rail._camera === camera;
  rail._camera = camera;
  rail._rows = rows;
  rail._key = key;
  rail.innerHTML = replayRailHtml();
  if (sameCamera) $(".rail-list", rail).scrollTop = scroll;
  void hydrate(rail);
}

function idsPage(people, pets, visits) {
  const tabs = [
    feat("identities", "people") && ["people", "人物"],
    feat("identities", "pets") && ["pets", "宠物"],
    feat("identities", "visits") && ["visits", "访客"],
  ].filter(Boolean);
  if (tabs.length && !tabs.some((t) => t[0] === S.identityTab)) S.identityTab = tabs[0][0];
  let body = "";
  if (S.identityTab === "people") {
    body = `<div class="people">${people.map((p) => `
      <button class="person" data-act="open-person" data-id="${p.id}">
        ${p.cover ? `<img class="ava-lg" data-src="${esc(p.cover)}" />` : `<div class="ava-lg ph">${esc((p.name || "?").slice(0, 1))}</div>`}
        <b>${esc(p.name || "未命名")}</b>
        <i class="tiny muted">${esc(fmtTime(p.last_seen))} · ${p.sample_count ?? 0} 样本</i>
      </button>`).join("") || `<div class="empty">还没有人物</div>`}</div>`;
  } else if (S.identityTab === "pets") {
    body = `<div class="people">${pets.map((p) => `
      <button class="person" data-act="open-pet" data-id="${p.id}">
        ${p.cover ? `<img class="ava-lg" data-src="${esc(p.cover)}" />` : `<div class="ava-lg ph">${esc((p.name || "?").slice(0, 1))}</div>`}
        <b>${esc(p.name || "未命名")}</b>
        <i class="tiny muted">${esc(p.species || "")}</i>
      </button>`).join("") || `<div class="empty">还没有宠物</div>`}</div>`;
  } else {
    body = `<div class="sheet" style="padding:0"><table class="table">
      <thead><tr><th>时间</th><th>对象</th><th>相机</th></tr></thead>
      <tbody>${visits.map((v) => `<tr>
        <td>${esc(fmtTime(v.start_time))}</td><td>${esc(v.person_name || "访客")}</td>
        <td>${esc(v.camera_name || "")}</td></tr>`).join("")}</tbody></table></div>`;
  }
  return chrome(`
    <p class="page-kicker">对象</p>
    <div class="toolbar">
      <h1 class="page-title" style="margin:0;font-size:28px">认得的人与动物</h1>
      <div class="grow"></div>
      ${tabs.map(([k, l]) => `<button class="chip ${S.identityTab === k ? "on" : ""}" data-act="id-tab" data-v="${k}">${l}</button>`).join("")}
      <button class="btn sm primary" data-act="enroll">录入</button>
    </div>${body}`);
}

function trainingPage(pack) {
  const tabs = [
    feat("training", "label") && ["jobs", "训练"],
    feat("training", "tensorrt") && ["trt", "推理引擎"],
    feat("training", "vlm") && ["vlm", "VLM"],
  ].filter(Boolean);
  if (tabs.length && !tabs.some((t) => t[0] === S.trainTab)) S.trainTab = tabs[0][0];
  let body = "";
  if (S.trainTab === "jobs") {
    const jobs = asList(pack.jobs);
    const stats = pack.stats || {};
    body = `<div class="grid-3" style="margin-bottom:14px">
      <div class="metric"><b>${stats.labeled ?? 128}</b><span>已标注</span></div>
      <div class="metric"><b>${stats.pending ?? 17}</b><span>待标注</span></div>
      <div class="metric"><b>${jobs.length}</b><span>任务</span></div>
    </div>${jobs.map((j) => `<div class="sheet" style="margin-bottom:10px">
      <div class="flex"><b>${esc(j.name)}</b><span class="pill">${esc(j.status)}</span></div>
      <div class="progress" style="margin-top:8px"><i style="width:${Math.round((j.progress || 0) * 100)}%"></i></div>
    </div>`).join("")}`;
  } else if (S.trainTab === "trt") {
    body = asList(pack.models, ["models"]).map((m) => `
      <div class="sheet flex" style="margin-bottom:8px"><div class="grow"><b>${esc(m.name)}</b>
        <div class="tiny muted">${esc(m.backend || "—")} · ${esc(m.engine)}</div></div>
        <button class="btn sm" data-act="convert" data-name="${esc(m.name)}">转换</button></div>`).join("");
  } else {
    body = (pack.vlm?.models || []).map((m) => `
      <div class="sheet flex" style="margin-bottom:8px"><div class="grow"><b>${esc(m.name)}</b>
        <div class="tiny muted">${m.installed ? "已安装" : "未安装"}</div></div></div>`).join("");
  }
  return chrome(`
    <p class="page-kicker">模型</p>
    <div class="toolbar">
      <h1 class="page-title" style="margin:0;font-size:28px">让识别更准</h1>
      <div class="grow"></div>
      ${tabs.map(([k, l]) => `<button class="chip ${S.trainTab === k ? "on" : ""}" data-act="train-tab" data-v="${k}">${l}</button>`).join("")}
    </div>${body}`);
}

function integPage(pack) {
  const tabs = [
    feat("integrations", "gb28181") && ["gb28181", "GB28181"],
    feat("integrations", "homekit") && ["homekit", "HomeKit"],
  ].filter(Boolean);
  if (tabs.length && !tabs.some((t) => t[0] === S.integTab)) S.integTab = tabs[0][0];
  let body = "";
  if (S.integTab === "gb28181") {
    const cfg = pack.gbCfg || {};
    body = `<div class="grid-2" style="margin-bottom:12px">
      <div class="sheet"><div class="tiny muted">SIP ID</div><div class="mono">${esc(cfg.sip_id || "—")}</div></div>
      <div class="sheet"><button class="btn sm" data-act="gb-refresh">刷新目录</button></div>
    </div>${asList(pack.gb, ["devices"]).map((d) => `
      <div class="sheet flex" style="margin-bottom:8px"><i class="dot ${d.online ? "on" : "off"}"></i>
        <div class="grow"><b>${esc(d.name)}</b><div class="tiny muted">${esc(d.id)}</div></div>
        <button class="btn sm">导入</button></div>`).join("")}`;
  } else {
    body = asList(pack.hk, ["cameras"]).map((c) => `
      <div class="sheet flex" style="margin-bottom:8px"><div class="grow"><b>${esc(c.name)}</b></div>
        <button class="switch ${c.enabled ? "on" : ""}" data-act="hk-toggle" data-id="${c.id}"><i></i></button></div>`).join("");
  }
  return chrome(`
    <p class="page-kicker">接入</p>
    <div class="toolbar">
      <h1 class="page-title" style="margin:0;font-size:28px">接到其他世界</h1>
      <div class="grow"></div>
      ${tabs.map(([k, l]) => `<button class="chip ${S.integTab === k ? "on" : ""}" data-act="integ-tab" data-v="${k}">${l}</button>`).join("")}
    </div>${body}`);
}

function officialButton(area, label = OFFICIAL_AREAS[area]?.[0]) {
  return OFFICIAL_AREAS[area] ? `<button type="button" class="btn sm" data-act="orig-settings" data-area="${esc(area)}" title="在新标签打开官方配置">${I.ext} ${esc(label)}</button>` : "";
}

function systemNotice(pack, key, empty) {
  const status = pack.errors?.[key];
  const text = status === 401 || status === 403 ? "当前账号无权限查看此信息" : status ? "暂时无法读取，刷新页面后可重试" : empty;
  return `<p class="muted">${esc(text)}</p>`;
}

function systemVersionCard(pack) {
  const ver = pack.version;
  const latest = ver?.latest?.backend;
  const state = ver?.upgrade_state?.status;
  const phase = {idle: "空闲", running: "进行中", downloading: "下载中", success: "已完成", failed: "失败"}[state] || state;
  return `<div class="sheet system-card"><h3>版本与升级</h3>
    ${ver ? `<dl><div><dt>服务端</dt><dd>${esc(ver.current?.backend || ver.version || "—")}</dd></div>
      <div><dt>官方 Web</dt><dd>${esc(ver.current?.web || "—")}</dd></div>
      <div><dt>最新发布</dt><dd>${esc(latest?.latest_version || (typeof ver.latest === "string" ? ver.latest : "—"))}</dd></div>
      <div><dt>部署</dt><dd>${esc(ver.deployment || "—")}</dd></div>
      ${phase ? `<div><dt>升级状态</dt><dd>${esc(phase)}</dd></div>` : ""}</dl>
      ${latest?.update_available === true ? `<span class="pill partial">有更新可用</span>` : ""}` : systemNotice(pack, "version", "暂无版本信息")}
    <div class="toolbar">${officialButton("system", "打开官方系统页")}</div></div>`;
}

function recordingHealthCard(pack) {
  const rows = asList(pack.recordings, ["cameras"]);
  const captions = {healthy: "正常", unhealthy: "异常", disabled: "已停用", unknown: "未知"};
  return `<div class="sheet system-card"><h3>录像健康</h3>
    ${rows.length ? `<dl>${rows.map((row) => {
      const camera = S.cameras.find((c) => camId(c) === String(row.camera_id));
      const last = row.last_recording_at ? fmtTime(row.last_recording_at) : "暂无写入时间";
      const tone = row.status === "healthy" ? "ready" : row.status === "unhealthy" ? "partial" : "api";
      return `<div><dt>${esc(camera ? camName(camera) : row.camera_id || "相机")}</dt><dd><span class="pill ${tone}">${esc(captions[row.status] || row.status || "未知")}</span> <span class="tiny muted">${esc(last)}</span></dd></div>`;
    }).join("")}</dl>` : systemNotice(pack, "recordings", "暂无录像健康数据")}
    <div class="toolbar">${officialButton("recording")}</div></div>`;
}

function runtimeSummary(pack) {
  const { status, metrics, detection, selfCheck } = pack;
  const label = (...values) => values.find((v) => typeof v === "string" && v.trim() && !/^(portable|unknown|—|-)$/i.test(v.trim()))?.trim() || "未上报";
  const number = (value) => {
    if (typeof value !== "number" && !(typeof value === "string" && value.trim())) return null;
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };
  const processes = Object.values(metrics?.processes || {});
  function usage(key, unit) {
    const total = number(metrics?.[key]);
    if (total != null) return `${Number(total.toFixed(1))}${unit}`;
    const samples = processes.map((row) => number(row?.[key])).filter((n) => n != null);
    return samples.length ? `${Number(samples.reduce((sum, n) => sum + n, 0).toFixed(1))}${unit}（已上报进程合计）` : "未上报";
  }
  return {
    inference: label(detection?.analyzer?.backend, status?.inference, selfCheck?.inference_ep),
    decode: label(status?.decode, detection?.hwaccel_decode, status?.hwaccel_decode),
    cpu: usage("cpu_pct", "%"),
    memory: usage("rss_mb", " MB"),
  };
}

function systemPage(pack) {
  const tabs = [
    ["overview", "总览"],
    feat("system", "cameras") && ["cameras", "相机"],
    feat("system", "users") && ["users", "用户"],
    feat("system", "storage") && ["storage", "存储"],
    feat("system", "logs") && ["logs", "日志"],
    feat("system", "upgrade") && ["upgrade", "版本与升级"],
    feat("system", "license") && ["license", "许可"],
    ["official", "官方配置"],
  ].filter(Boolean);
  if (tabs.length && !tabs.some((t) => t[0] === S.sysTab)) S.sysTab = tabs[0][0];
  const admin = ["admin", "owner"].includes(S.me?.role);
  let body = "";
  if (S.sysTab === "overview") {
    const runtime = runtimeSummary(pack);
    body = `${findingHtml(S.alerts)}<div class="grid-2">
      <div class="sheet"><h3 style="margin-top:0">运行时</h3>
        <p>推理 ${esc(runtime.inference)} · 解码 ${esc(runtime.decode)}<br>
        CPU ${esc(runtime.cpu)} · 内存 ${esc(runtime.memory)}</p>
        ${pack.detection?.total != null ? `<p>检测运行 ${esc(pack.detection.running ?? "—")} / ${esc(pack.detection.total)} 路</p>` : ""}</div>
      <div class="sheet"><h3 style="margin-top:0">服务</h3>
        ${asList(pack.services, ["services"]).map((s) =>
          `<div class="flex" style="margin:6px 0"><i class="dot ${s.running === true || ["running", "up"].includes(s.status) ? "on" : "off"}"></i>${esc(s.name)}<div class="grow"></div>
            ${admin ? `<button class="btn sm" data-act="restart" data-name="${esc(s.name)}">重启</button>` : ""}</div>`).join("") || systemNotice(pack, "services", "暂无服务状态")}</div>
    </div><div class="grid-2 system-section">${systemVersionCard(pack)}${recordingHealthCard(pack)}</div>`;
  } else if (S.sysTab === "cameras") {
    body = `<div class="toolbar">${admin ? `<button class="btn sm primary" data-act="add-cam">添加</button>
      <button class="btn sm" data-act="det-pause">全部暂停检测</button>
      <button class="btn sm" data-act="det-resume">全部恢复</button>` : ""}${officialButton("cameras", "官方相机管理")}${officialButton("detection", "检测设置")}</div>
      <div class="sheet" style="padding:0"><table class="table"><thead><tr><th>名称</th><th>厂商</th><th>分辨率</th><th>检测</th><th></th></tr></thead>
      <tbody>${S.cameras.map((c) => `<tr><td>${esc(camName(c))}</td><td>${esc(c.vendor || "")}</td>
        <td class="mono">${esc(c.stream_width ?? c.width ?? "?")}×${esc(c.stream_height ?? c.height ?? "?")}</td>
        <td>${admin ? `<button class="switch ${c.detection_enabled ? "on" : ""}" data-act="toggle-det" data-id="${esc(camId(c))}" aria-label="切换检测"><i></i></button>` : (c.detection_enabled ? "开启" : "关闭")}</td>
        <td>${admin ? `<button class="btn sm" data-act="edit-cam" data-id="${esc(camId(c))}">编辑</button>
            <button class="btn sm danger" data-act="del-cam" data-id="${esc(camId(c))}">删除</button>` : ""}</td></tr>`).join("")}</tbody></table></div>`;
  } else if (S.sysTab === "users") {
    body = `<div class="toolbar">${admin && !pack.errors?.users ? `<button class="btn sm primary" data-act="add-user">新建用户</button>` : ""}${officialButton("users")}${officialButton("profile")}</div>
      ${pack.errors?.users ? `<div class="sheet">${systemNotice(pack, "users", "暂无用户")}</div>` : `<div class="sheet" style="padding:0"><table class="table"><thead><tr><th>用户</th><th>角色</th><th>状态</th></tr></thead>
      <tbody>${asList(pack.users).map((u) => `<tr><td>${esc(u.display_name || u.username)}</td><td>${esc(u.role)}</td><td>${u.is_active === true ? "启用" : u.is_active === false ? "停用" : "—"}</td></tr>`).join("")}</tbody></table></div>`}`;
  } else if (S.sysTab === "storage") {
    const sp = pack.storage?.storage || pack.storage || pack.space || {};
    const bytes = (n) => n === 0 ? "0 B" : fmtBytes(n);
    const space = [["已用", sp.used_bytes ?? sp.used], ["剩余", sp.free_bytes ?? sp.free ?? sp.available], ["总计", sp.total_bytes ?? sp.total]];
    body = `<div class="grid-2"><div class="sheet system-card"><h3>存储用量</h3>
      ${space.some(([, value]) => value != null) ? `<dl>${space.map(([label, value]) => `<div><dt>${label}</dt><dd>${bytes(value)}</dd></div>`).join("")}</dl>` : systemNotice(pack, "storage", "暂无存储用量")}
      <div class="toolbar">${officialButton("storage")}${officialButton("recording")}${officialButton("files")}</div></div>${recordingHealthCard(pack)}</div>`;
  } else if (S.sysTab === "logs") {
    const lines = S.logs || [];
    body = `${findingHtml(S.alerts)}
      ${pack.errors?.logs ? `<div class="sheet">${systemNotice(pack, "logs", "暂无日志")}</div>` : `<div class="log-box">${esc((lines.length ? lines : ["暂无日志"]).join("\n"))}</div>`}
      <div class="flex" style="margin-top:10px">
        ${officialButton("logs")}
      </div>`;
  } else if (S.sysTab === "upgrade") {
    body = systemVersionCard(pack);
  } else if (S.sysTab === "license") {
    const L = S.license || pack.license || {};
    body = `<div class="sheet"><p>状态 ${esc(L.status || "—")} · ${esc(L.tier || "")}<br>到期 ${esc(L.expires_at || "永久")}</p>
      <div class="toolbar"><button class="btn sm" data-act="lic-refresh">刷新</button>${officialButton("license")}</div></div>`;
  } else {
    body = `<div class="sheet system-card"><h3>在原生系统中配置</h3>
      <p class="muted">以下入口在新标签页打开官方 YunKan，沿用该页面原有的登录与权限。此界面不会提交这些配置。</p>
      <div class="toolbar">${Object.keys(OFFICIAL_AREAS).map((id) => officialButton(id)).join("")}</div></div>`;
  }
  return chrome(`
    <p class="page-kicker">系统</p>
    <div class="toolbar">
      <h1 class="page-title" style="margin:0;font-size:28px">系统</h1>
      <div class="grow"></div>
      ${tabs.map(([k, l]) => `<button class="chip ${S.sysTab === k ? "on" : ""}" data-act="sys-tab" data-v="${k}">${l}</button>`).join("")}
      <button class="btn sm" data-act="orig-settings" title="跳转原生系统设置">${I.gear} 系统设置</button>
    </div>${body}`);
}

function addonsPage() {
  return chrome(`
    <p class="page-kicker">加载项</p>
    <h1 class="page-title">用多少，开多少</h1>
    <p class="page-lead">本地开关只控制这套界面，不会修改服务端配置。标记「官方配置」的功能请通过对应入口使用。</p>
    <div class="cover-legend">
      ${Object.entries(COVER_LABEL).map(([key, label]) => `<span class="pill ${key}">${esc(label)}</span>`).join("")}
    </div>
    <div class="toolbar">${PRESETS.map((p) =>
      `<button class="chip" data-act="preset" data-id="${p.id}">${esc(p.name)}</button>`).join("")}
      <span class="tiny muted">已加载 ${countEnabled(S.addons)} / ${CATALOG.length}</span>
    </div>
    <div class="mod-grid${S.expandMod ? " expanded" : ""}">${CATALOG.map((m) => {
      const st = S.addons[m.id];
      const on = !!st?.on;
      const open = S.expandMod === m.id;
      return `<article class="mod ${on ? "on" : ""}">
        <div class="flex">
          <div class="grow"><h3>${esc(m.name)}</h3><p class="tiny muted">${esc(m.blurb)}</p></div>
          <button class="switch ${on ? "on" : ""}" data-act="toggle-mod" data-id="${m.id}"><i></i></button>
        </div>
        <div class="flex"><span class="pill">${GROUPS[m.group].name}</span><span class="pill">${m.features.length} 项能力</span>
          <button class="btn sm ghost" data-act="expand-mod" data-id="${m.id}">${open ? "收起" : "功能"}</button></div>
        ${open ? m.features.map((f) => `<div class="feat"><span class="grow">${esc(f.name)}</span>
          <span class="pill ${f.cover || "api"}">${esc(COVER_LABEL[f.cover] || COVER_LABEL.api)}</span>
          ${f.official ? officialButton(f.official, "打开") : ""}
          ${SWITCHABLE_FEATURES[m.id]?.includes(f.id) ? `<button class="switch ${st.features[f.id] ? "on" : ""}" data-act="toggle-feat" data-mod="${m.id}" data-id="${f.id}" aria-label="${esc(f.name)}" aria-pressed="${!!st.features[f.id]}" ${on ? "" : "disabled"}><i></i></button>` : ""}
        </div>`).join("") : ""}
      </article>`;
    }).join("")}</div>`);
}

function modalHtml(kind, ctx = {}) {
  if (kind === "add-cam" || kind === "edit-cam") {
    const c = ctx.cam || {};
    return `<div class="modal-bg" data-act="close-modal"><form class="modal" data-act="save-cam" data-id="${esc(camId(c))}">
      <h3>${c.id ? "编辑摄像机" : "添加摄像机"}</h3>
      <label class="field"><span>名称</span><input name="name" value="${esc(c.name || "")}" required /></label>
      <label class="field"><span>主码流 RTSP</span><input name="rtsp_main" value="${esc(c.rtsp_main || "")}" /></label>
      <label class="field"><span>子码流 RTSP</span><input name="rtsp_sub" value="${esc(c.rtsp_sub || "")}" /></label>
      <div class="flex" style="justify-content:flex-end"><button type="button" class="btn" data-act="close-modal">取消</button>
        <button class="btn primary" type="submit">保存</button></div>
    </form></div>`;
  }
  if (kind === "enroll") {
    return `<div class="modal-bg" data-act="close-modal"><form class="modal" data-act="do-enroll">
      <h3>录入</h3>
      <label class="field"><span>照片（宠物请使用裁好的照片）</span><input name="image" type="file" accept="image/*" required /></label>
      ${S.identityTab === "pets" ? '<label class="field"><span>物种</span><select name="species"><option value="cat">猫</option><option value="dog">狗</option><option value="bird">鸟</option></select></label>' : ""}
      <label class="field"><span>名称</span><input name="name" required /></label>
      <div class="flex" style="justify-content:flex-end"><button type="button" class="btn" data-act="close-modal">取消</button>
        <button class="btn primary" type="submit">保存</button></div>
    </form></div>`;
  }
  if (kind === "add-user") {
    return `<div class="modal-bg" data-act="close-modal"><form class="modal" data-act="save-user">
      <h3>新建用户</h3>
      <label class="field"><span>用户名</span><input name="username" required /></label>
      <label class="field"><span>密码</span><input name="password" type="password" required /></label>
      <div class="flex" style="justify-content:flex-end"><button type="button" class="btn" data-act="close-modal">取消</button>
        <button class="btn primary" type="submit">创建</button></div>
    </form></div>`;
  }
  return "";
}

async function jumpReplay(ev) {
  if (!ev) return;
  const cam = ev.camera_id || ev.camera || "";
  const ts = toMs(ev.event_time || ev.ts || 0);
  if (cam) S.replayCam = String(cam);
  if (ts) {
    S.replayAt = ts;
    S.tlStart = ts - 30 * 60 * 1000;
    S.tlEnd = ts + 30 * 60 * 1000;
    // An event jump may revisit a window after a transient empty response.
    S._segCache = null;
  }
  S.replayEventId = ev.id || ev.event_id || null;
  S.replayLive = false;
  S.replayPlaying = true;
  S.replayEvAll = false;
  go("/replay");
}

function eventPopHtml(ev) {
  if (!ev) return "";
  const src = S.showBoxes ? eventSnapUrl(ev, { annotate: true }) : eventSnapUrl(ev);
  return `<div class="evpop" id="evpop">
    <div class="evpop-card" id="evpop-card">
      <div class="evpop-h">
        <b>${esc(eventTitle(ev))}</b>
        <div class="grow"></div>
        <span class="tiny muted">${esc([ev.camera_name || "", eventDir(ev), fmtTime(ev.event_time)].filter(Boolean).join(" · "))}</span>
        <button class="btn icon ghost" data-act="close-pop" type="button">${I.x}</button>
      </div>
      <div class="evpop-b"><div class="zview" data-z="evpop" id="ev-frame" data-act="close-pop">
        ${src ? `<img data-src="${esc(src)}" alt="" />` : ""}
        <canvas class="track-cv"></canvas>
      </div></div>
      <div class="evpop-f">
        <button class="chip ${S.showBoxes ? "on" : ""}" data-act="toggle-boxes">检测框</button>
        <button class="chip ${S.showTrack ? "on" : ""}" data-act="toggle-track">运动轨迹</button>
        ${eventVideoButton(ev)}
        ${isOn(S.addons, "replay") ? `<button class="btn sm primary" data-act="jump-replay" data-cam="${esc(ev.camera_id || "")}" data-ts="${esc(ev.event_time || "")}" data-eid="${esc(ev.id)}">跳转回放</button>` : ""}
        ${feat("events", "feedback") ? `
          <button class="btn sm" data-act="fb" data-id="${ev.id}" data-v="correct">正确</button>
          <button class="btn sm" data-act="fb" data-id="${ev.id}" data-v="false">误报</button>` : ""}
        <button class="btn sm danger" data-act="del-ev" data-id="${ev.id}">删除</button>
        <span class="tiny muted">点击图片关闭 · 滚轮缩放 · 拖动平移</span>
      </div>
    </div>
  </div>`;
}

function closeEventPop() {
  S._eventPopGen = (S._eventPopGen || 0) + 1;
  $("#evpop")?.remove();
  S.eventPop = null;
}

async function showEventPop(id) {
  if (!id) return;
  const account = S._accountGen, renderGen = S._renderGen;
  const gen = S._eventPopGen = (S._eventPopGen || 0) + 1;
  const current = () => S._accountGen === account && S._renderGen === renderGen && S._eventPopGen === gen;
  let ev = [...S.recent, ...S.events, ...S.replayAllEvents].find((x) => String(x.id) === String(id));
  try {
    const d = await api.get(`/api/events/${encodeURIComponent(id)}`);
    if (d) {
      const n = normEvent(d);
      ev = { ...(ev || {}), ...n, extra: { ...parseExtra(ev), ...parseExtra(n) } };
      if (!current()) return;
      S.eventExtra[n.id] = parseExtra(ev);
    }
  } catch {}
  if (!current()) return;
  if (!ev) { toast("事件详情暂不可用", "bad"); return; }
  await markEventRead(id);
  if (!current()) return;
  ev.unread = false;
  S.eventPop = ev;
  await loadEventTrack(ev);
  if (!current()) return;
  zoomMap.delete("evpop");
  $("#evpop")?.remove();
  root.insertAdjacentHTML("beforeend", eventPopHtml(ev));
  bindEventOverlay($("#evpop"));
  await hydrate($("#evpop"));
  bindEventOverlay($("#evpop"));
}

function closeEventVideo(resume = true) {
  const dialog = $("#event-video-dialog");
  if (!dialog) return;
  dialog.close();
  dialog.remove();
  dialog.stopClip();
  if (resume) dialog.resumeBackground();
}

async function showEventVideo(id) {
  if (!id) return;
  void markEventRead(id);
  closeEventVideo();
  const railRows = S._replayRailPages?.[replayRailKey()]?.rows || [];
  const ev = [...S.recent, ...S.events, ...S.replayAllEvents, ...railRows].find((row) => String(row.id) === String(id));
  root.insertAdjacentHTML("beforeend", `<dialog class="event-video-dialog" id="event-video-dialog" aria-labelledby="event-video-title">
    <div class="evpop-h"><b id="event-video-title">事件视频${ev ? ` · ${esc(eventKind(ev))}` : ""}</b><div class="grow"></div>
      <button class="btn icon ghost" type="button" data-act="close-event-video" aria-label="关闭事件视频" autofocus>${I.x}</button></div>
    <video controls playsinline hidden></video><p class="muted empty" role="status">正在加载事件视频…</p>
  </dialog>`);
  const dialog = $("#event-video-dialog");
  const video = $("video", dialog), status = $("[role=status]", dialog);
  const controller = new AbortController();
  const current = () => dialog.isConnected && !controller.signal.aborted;
  let clipStart = 0, clipEnd = null, fallback = false, clip, startup;
  const background = [$("#rp-video"), $("#rp-aac")].filter((el) => el && !el.paused);
  const homeAudio = S.liveAudioId && $$("#home-keep .mtile").find((tile) => tile.dataset.id === S.liveAudioId);
  dialog.stopClip = () => {
    clearTimeout(startup);
    controller.abort();
    video.pause();
    video.removeAttribute("src");
    video.load();
  };
  dialog.resumeBackground = () => {
    for (const el of background) if (el.isConnected && S.replayPlaying) el.play().catch(() => {});
    if (homeAudio?.isConnected) applyTileSound(homeAudio.dataset.id, homeAudio, tileWantsSound(homeAudio.dataset.id));
  };
  dialog.addEventListener("cancel", (e) => { e.preventDefault(); closeEventVideo(); });
  dialog.addEventListener("click", (e) => { if (e.target === dialog) closeEventVideo(); });
  dialog.showModal();
  for (const el of background) el.pause();
  if (homeAudio) applyTileSound(homeAudio.dataset.id, homeAudio, false);
  const showError = (message) => {
    clearTimeout(startup);
    video.hidden = true; video.pause(); video.removeAttribute("src"); video.load();
    status.hidden = false; status.textContent = message;
  };
  const load = (url) => {
    clearTimeout(startup);
    startup = setTimeout(() => { if (current()) showError("事件视频加载超时，请关闭后重试"); }, 10000);
    video.src = url;
  };
  const fromRecording = () => {
    if (fallback || !clip?.recording_id || !Number.isFinite(clip.seek_ms) || !(clip.end_ms > clip.seek_ms)) return false;
    fallback = true;
    clipStart = clip.seek_ms / 1000;
    clipEnd = clip.end_ms / 1000;
    load(`/api/recordings/${encodeURIComponent(clip.recording_id)}/download#t=${clipStart},${clipEnd}`);
    return true;
  };
  video.addEventListener("loadedmetadata", () => {
    if (!current()) return;
    if (fallback) video.currentTime = clipStart;
  });
  video.addEventListener("loadeddata", () => {
    if (!current()) return;
    clearTimeout(startup);
    video.hidden = false; status.hidden = true;
    playMedia(video, true, current);
  });
  video.addEventListener("seeking", () => {
    if (fallback && video.currentTime < clipStart) video.currentTime = clipStart;
  });
  video.addEventListener("timeupdate", () => {
    if (clipEnd != null && video.currentTime >= clipEnd) {
      video.pause();
      if (video.currentTime > clipEnd) video.currentTime = clipEnd;
    }
  });
  video.addEventListener("error", () => {
    if (!current() || !video.getAttribute("src")) return;
    if (!fromRecording()) showError("事件视频无法播放，仍可尝试跳转录像回放");
  });
  try {
    clip = await api.request(`/api/events/${encodeURIComponent(id)}/clip`, { signal: controller.signal, timeoutMs: 8000 });
    if (!current()) return;
    if (clip?.pending) showError("事件视频正在生成，请稍后重试");
    else if (clip?.clip_available) load(`/api/events/${encodeURIComponent(id)}/clip/video`);
    else if (!fromRecording()) showError("该事件暂无可播放的视频");
  } catch (ex) {
    if (current()) showError(ex.status === 404 ? "该事件暂无可播放的视频" : "事件视频信息加载失败，请重试");
  }
}

function msFromTimelineEvent(e, tl) {
  const r = tl.getBoundingClientRect();
  const p = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
  return S.tlStart + p * (S.tlEnd - S.tlStart);
}

function setReplayLiveUi(on) {
  S.replayLive = !!on;
  const btn = $("[data-act=go-live]");
  if (btn) {
    btn.classList.toggle("primary", S.replayLive);
    btn.textContent = S.replayLive ? "实时中" : "实时";
  }
  const stream = $("[data-rp-stream]");
  if (stream) { stream.hidden = !S.replayLive; stream.textContent = "主码流"; }
  const wrap = $(".player-wrap");
  if (!wrap) return;
  const badge = $(".live-badge", wrap);
  if (S.replayLive && !badge) wrap.insertAdjacentHTML("afterbegin", `<span class="live-badge">LIVE</span>`);
  if (!S.replayLive) badge?.remove();
}

function applySpeed(video) {
  const rate = Number(S.replaySpeed) || 1;
  S.replaySpeed = rate;
  if (video) video.playbackRate = rate;
  const p = players.get("replay");
  if (p?.video && p.video !== video) p.video.playbackRate = rate;
  $$(".speeds .chip").forEach((n) => n.classList.toggle("on", Number(n.dataset.v) === rate));
}

async function jumpTlEvent(el) {
  if (!el) return;
  const ms = Number(el.dataset.ms);
  if (!Number.isFinite(ms)) return;
  const cam = el.dataset.cam || "";
  const camChanged = !!(cam && String(cam) !== String(S.replayCam));
  if (cam) S.replayCam = cam;
  const outside = ms < S.tlStart || ms > S.tlEnd;
  if (outside) panTlTo(ms, "center");
  await seekReplay(ms, { eventId: el.dataset.eid || null, force: camChanged || outside });
}

async function skipReplay(deltaMs) {
  const delta = Number(deltaMs) || 0;
  let t = (S.replayAt || Date.now()) + delta;
  if (t > Date.now()) t = Date.now();
  const span = Math.max(1, S.tlEnd - S.tlStart);
  const outside = t < S.tlStart || t > S.tlEnd;
  if (outside) {
    S.tlStart = t - span * 0.5;
    S.tlEnd = S.tlStart + span;
  }
  await seekReplay(t, { keepEvent: true, force: outside });
}

async function seekReplay(ms, opts = {}) {
  const seek = S._replaySeek = (S._replaySeek || 0) + 1;
  const render = S._renderGen;
  const current = () => seek === S._replaySeek && render === S._renderGen;
  resetReplayMedia();
  // Refresh once for blank spots, a new camera, or an explicit timeline click.
  const hasRecording = !!segAt(ms)?.seg?.id;
  const hasTail = (S.replayTails || []).some((tail) => tail.playable && ms >= tail.start && ms <= tail.end);
  if (opts.force || (!opts.live && !hasRecording && !hasTail)) await loadReplayData({ force: true });
  if (!current()) return;
  S.replayAt = ms;
  S.replayPlaying = true;
  const toggle = $("[data-act=rp-toggle]");
  if (toggle) toggle.textContent = "暂停";
  if (opts.live) setReplayLiveUi(true);
  else {
    setReplayLiveUi(false);
    if (!opts.keepEvent) S.replayEventId = opts.eventId || null;
  }
  refreshTimelineDom();
  await playReplaySource();
  if (current()) tickReplay();
}

async function seekTimelinePoint(ms) {
  await seekReplay(ms, { force: true });
}

function stopReplayAac() {
  stopPlayer("replay-aac");
  const aac = $("#rp-aac");
  if (aac) {
    aac.muted = true;
    try { aac.pause(); } catch {}
  }
}

function unmuteReplay(video) {
  if (!video) return;
  video.volume = mediaVolume();
  video.muted = false;
}

function markReplayMainUnavailable() {
  const stream = $("[data-rp-stream]");
  if (stream) stream.textContent = "主码流不可用";
}

async function playReplayLive(video, poster, cam, valid) {
  const grant = await ensureGrant(cam);
  if (!valid()) return true;
  // Replay always uses the main stream, independent of the live-tile preference.
  const url = hlsFromGrant(grant);
  const aacUrl = aacHlsFromGrant(grant);
  if (!url) return false;
  video.volume = mediaVolume();
  const attached = attachHls(video, url, "replay", !!aacUrl, {
    source: "main",
    shouldPlay: () => S.replayPlaying,
    onPlay: () => { if (!valid()) return; video.hidden = false; if (poster) poster.hidden = true; },
    onFail: () => { if (!valid()) return; stopReplayAac(); video.hidden = true; showPoster(poster, cam); markReplayMainUnavailable(); replayStopped(); toast("主码流不可用", "bad"); },
  });
  if (!attached) return false;
  if (aacUrl) {
    const aac = $("#rp-aac") || video;
    if (aac !== video) {
      attachHls(aac, aacUrl, "replay-aac", false, {
        shouldPlay: () => S.replayPlaying,
        needVideo: false,
        onFail: () => {
          if (!valid()) return;
          stopReplayAac();
          playMedia(video, true);
        },
      });
    } else playMedia(video, true);
  } else {
    stopReplayAac();
    playMedia(video, true);
  }
  return true;
}

function showPoster(poster, cam) {
  if (!poster) return;
  poster.hidden = false;
  const src = `/api/cameras/${encodeURIComponent(cam)}/snapshot?t=${Date.now()}`;
  poster.dataset.src = src;
  fillAuthImg(poster).catch(() => {});
}

function resetReplayMedia() {
  ++S.playGen;
  if (replayTimer) cancelAnimationFrame(replayTimer);
  replayTimer = 0;
  if (S._liveSnap) { clearInterval(S._liveSnap); S._liveSnap = 0; }
  replayMedia?.cleanup();
  replayMedia = null;
}

function replayStopped() {
  S.replayPlaying = false;
  const toggle = $("[data-act=rp-toggle]");
  if (toggle) toggle.textContent = "播放";
  refreshTimelineHead();
}

function bindReplayMedia(video, gen, { seg = null, base = S.replayAt, offset = 0, mediaBase = null, endSec = null, recover = null, deferReady = false } = {}) {
  replayMedia?.cleanup();
  const cam = S.replayCam, eventId = S.replayEventId;
  let disposed = false, lastTime = video.currentTime, lastProgress = Date.now(), started = Date.now();
  const ctx = {
    video, seg, base, ready: false, advancing: false, refreshed: false, terminal: false,
    valid: () => !disposed && S.playGen === gen && S.replayCam === cam && !S.replayLive &&
      S.replayEventId === eventId && $("#rp-video") === video,
    detach: () => {
      clearInterval(watchdog);
      video.removeEventListener("loadedmetadata", onMeta);
      video.removeEventListener("ended", onEnded);
      video.removeEventListener("error", onError);
      video.removeEventListener("timeupdate", onTime);
    },
    cleanup: () => { disposed = true; ctx.detach(); },
  };
  const finish = () => {
    if (!ctx.valid() || ctx.advancing || ctx.terminal) return;
    if (ctx.ready) S.replayAt = ctx.base + video.currentTime * 1000;
    if (seg) void advanceReplaySegment(ctx);
    else { ctx.terminal = true; video.pause(); replayStopped(); }
  };
  const onMeta = () => {
    if (!ctx.valid()) return;
    seekVideo(video, offset);
    ctx.base = seg ? seg.start : mediaBase != null ? mediaBase : base - video.currentTime * 1000;
    ctx.ready = !deferReady;
    lastTime = video.currentTime; lastProgress = Date.now();
    applySpeed(video);
    if (S.replayPlaying) video.play().catch(() => {});
    else video.pause();
  };
  const onEnded = () => { if (video.ended) finish(); };
  const onError = () => {
    if (!ctx.valid() || ctx.terminal || ctx.advancing) return;
    ctx.terminal = true;
    if (recover) void recover(ctx.ready ? video.currentTime : offset, ctx);
    else { video.pause(); replayStopped(); if (typeof toast === "function") toast("录像播放失败，请重新选择时间", "bad"); }
  };
  const onTime = () => {
    if (ctx.valid() && endSec != null && ctx.ready && video.currentTime >= endSec) {
      video.currentTime = endSec; finish();
    }
  };
  const watchdog = setInterval(() => {
    if (!ctx.valid() || ctx.terminal || ctx.advancing) return;
    const now = Date.now();
    if (!S.replayPlaying || video.seeking || (typeof document !== "undefined" && document.hidden) || $("#event-video-dialog[open]")) {
      started = lastProgress = now; lastTime = video.currentTime; return;
    }
    onTime();
    if (Math.abs(video.currentTime - lastTime) > 0.03) { lastTime = video.currentTime; lastProgress = now; }
    const nearEnd = ctx.ready && Number.isFinite(video.duration) && video.duration > 0 && video.currentTime >= video.duration - 0.5;
    if (nearEnd && now - lastProgress >= 2000) finish();
    else if ((!ctx.ready && now - started >= 10000) || (ctx.ready && now - lastProgress >= 12000)) onError();
  }, 1000);
  video.addEventListener("loadedmetadata", onMeta, { once: true });
  video.addEventListener("ended", onEnded);
  video.addEventListener("error", onError);
  video.addEventListener("timeupdate", onTime);
  replayMedia = ctx;
  return { ctx, onMeta };
}

function replayDeadline(promise, ms) {
  let timer;
  return Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("录像请求超时")), ms); })]).finally(() => clearTimeout(timer));
}
async function advanceReplaySegment(ctx) {
  if (!ctx.valid() || ctx.advancing || ctx.terminal) return;
  ctx.advancing = true;
  const nextSegment = () => (S.replaySegs || [])
    .filter((s) => s.id && String(s.id) !== String(ctx.seg.id) &&
      s.start > ctx.seg.start && s.end > ctx.seg.end && s.end <= Date.now() + 2000)
    .sort((a, b) => a.start - b.start || a.end - b.end)[0];
  const nextTail = () => (S.replayTails || []).filter((t) => t.playable && t.end > ctx.seg.end && t.start >= ctx.seg.end - 1500)
    .sort((a, b) => a.start - b.start)[0];
  try {
    let next = nextSegment();
    let tail = next ? null : nextTail();
    if (!next && !tail && !ctx.refreshed) {
      ctx.refreshed = true;
      S.tlEnd = Math.max(S.tlEnd, ctx.seg.end + 86400000);
      await replayDeadline(loadReplayData({ force: true }), 12000);
      if (!ctx.valid()) return;
      next = nextSegment();
      tail = next ? null : nextTail();
    }
    if (!ctx.valid()) return;
    if (!next && !tail) { ctx.terminal = true; replayStopped(); return; }
    S.replayAt = next ? next.start : Math.max(ctx.seg.end, tail.start);
    // Identity selection avoids SEG_EDGE_MS selecting the ended segment again.
    resetReplayMedia();
    if (next) await playRecording(ctx.video, $("#rp-poster"), next.id, 0, next);
    else {
      stopPlayer("replay");
      playReplayTail(ctx.video, $("#rp-poster"), tail, (S.replayAt - tail.start) / 1000);
    }
    refreshTimelineDom();
    if (S.replayPlaying) tickReplay();
  } catch {
    if (ctx.valid()) { ++S._replayDataGen; ctx.terminal = true; replayStopped(); if (typeof toast === "function") toast("后续录像加载失败，请重试", "bad"); }
  } finally {
    ctx.advancing = false;
  }
}

async function playRecording(video, poster, recId, seekSec, seg = null, bounds = {}) {
  const gen = S.playGen, cam = S.replayCam, eventId = S.replayEventId;
  const valid = () => S.playGen === gen && S.replayCam === cam && S.replayEventId === eventId && !S.replayLive && $("#rp-video") === video;
  const local = "/api/recordings/" + encodeURIComponent(recId) + "/download";
  let triedUrl = false;
  const fail = () => {
    if (!valid()) return;
    video.pause(); replayStopped();
    showPoster(poster, cam);
    if (typeof toast === "function") toast("录像加载失败，已停止；请选择时间重试", "bad");
  };
  const fallback = async (offset, old) => {
    if (!valid()) return;
    if (triedUrl) { fail(); return; }
    triedUrl = true;
    let timer;
    try {
      const info = await Promise.race([
        api.get("/api/recordings/" + encodeURIComponent(recId) + "/url"),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("录像地址超时")), 8000); }),
      ]);
      if (!valid() || replayMedia !== old) return;
      const url = info?.url || info?.hls_url;
      if (!url || url === local) { fail(); return; }
      install(url, offset);
    } catch { if (valid() && replayMedia === old) fail(); }
    finally { clearTimeout(timer); }
  };
  const install = (url, offset) => {
    if (!valid()) return;
    const same = video.getAttribute("src") === url;
    replayMedia?.cleanup();
    if (!same) stopPlayer("replay");
    const hls = String(url).includes(".m3u8");
    const { ctx, onMeta } = bindReplayMedia(video, gen, { seg, offset, ...bounds, deferReady: hls, recover: fallback });
    video.hidden = false;
    if (poster) poster.hidden = true;
    unmuteReplay(video); applySpeed(video);
    if (hls) {
      attachHls(video, url, "replay", false, { startAt: offset, shouldPlay: () => S.replayPlaying,
        onPlay: () => { if (!ctx.valid()) return; ctx.ready = true; applySpeed(video); if (!S.replayPlaying) video.pause(); },
        onFail: () => ctx.valid() && fallback(ctx.ready ? video.currentTime : offset, ctx) });
    } else {
      if (same && video.readyState >= 1) { video.removeEventListener("loadedmetadata", onMeta); onMeta(); }
      else { video.src = url; video.load(); }
      players.set("replay", { hls: null, video, url });
    }
  };
  install(local, seekSec);
  return true;
}

function playReplayTail(video, poster, tail, offset) {
  const gen = S.playGen;
  const {ctx} = bindReplayMedia(video, gen, {base: S.replayAt, offset, mediaBase: tail.start, deferReady: true});
  video.hidden = false;
  if (poster) poster.hidden = true;
  unmuteReplay(video); applySpeed(video);
  const onFail = () => {
    if (!ctx.valid()) return;
    ctx.terminal = true; video.pause(); replayStopped(); showPoster(poster, S.replayCam); video.hidden = true;
    toast("正在写入的录像加载失败，请重新点击时间轴重试", "bad");
  };
  const attached = attachHls(video, tail.url, "replay", false, {
    startAt: offset,
    shouldPlay: () => S.replayPlaying,
    onPlay: () => { if (!ctx.valid()) return; ctx.ready = true; applySpeed(video); if (!S.replayPlaying) video.pause(); },
    onFail,
  });
  if (attached === false) onFail();
  return attached;
}

async function playReplaySource(retry = true) {
  const video = $("#rp-video");
  const poster = $("#rp-poster");
  if (!video) return;
  resetReplayMedia();
  const gen = S.playGen;
  const cam = S.replayCam;
  const eventId = S.replayEventId;
  const live = S.replayLive;
  const valid = () => S.playGen === gen && S.replayCam === cam &&
    S.replayEventId === eventId && S.replayLive === live && $("#rp-video") === video;
  unmuteReplay(video);
  if (S.replayLive) {
    try {
      if (await playReplayLive(video, poster, cam, valid)) return;
    } catch {}
    if (!valid()) return;
    stopReplayAac();
    showPoster(poster, cam);
    video.hidden = true;
    markReplayMainUnavailable();
    if (S.replayPlaying) { replayStopped(); toast("主码流不可用", "bad"); }
    if (S._liveSnap) clearInterval(S._liveSnap);
    S._liveSnap = setInterval(() => showPoster(poster, cam), 700);
    return;
  }
  stopReplayAac();
  if (S._liveSnap) { clearInterval(S._liveSnap); S._liveSnap = 0; }
  const prev = players.get("replay");
  if (prev?.hls) stopPlayer("replay");

  const t = Math.min(S.replayAt || Date.now(), Date.now());
  // Event selection highlights the timeline; it never selects a finite clip.
  const hit = segAt(t);
  if (hit?.seg?.id) {
    await playRecording(video, poster, hit.seg.id, hit.offset, hit.seg);
    return;
  }
  const tail = (S.replayTails || []).find((item) => item.playable && t >= item.start && t <= item.end);
  if (tail) {
    playReplayTail(video, poster, tail, Math.max(0, (t - tail.start) / 1000));
    return;
  }
  if (S._hasRecordingTail) {
    stopPlayer("replay");
    showPoster(poster, cam);
    video.hidden = true;
    if (S.replayPlaying) { replayStopped(); toast("该时刻暂无可播放录像", "bad"); }
    return;
  }

  try {
    const lr = await api.get(`/api/cameras/${encodeURIComponent(cam)}/live-replay`, { ts: Math.round(t) });
    if (!valid()) return;
    if (lr?.mode === "hls_live") {
      // Unsealed replay also uses the main stream; live view may be set to sub.
      const url = hlsFromGrant(lr);
      if (url) {
        const behind = Math.max(0, Number(lr.seconds_behind_live) || Math.round((Date.now() - t) / 1000));
        const { ctx } = bindReplayMedia(video, gen);
        ctx.detach();
        const anchor = () => {
          if (!valid()) return;
          ctx.base = t - video.currentTime * 1000;
          ctx.ready = true;
          applySpeed(video);
          if (!S.replayPlaying) video.pause();
        };
        video.addEventListener("playing", anchor, { once: true });
        const cleanup = ctx.cleanup;
        ctx.cleanup = () => { cleanup(); video.removeEventListener("playing", anchor); };
        attachHls(video, url, "replay", false, {
          shouldPlay: () => S.replayPlaying,
          secondsBehind: behind,
          onFail: () => {
            if (!valid()) return;
            showPoster(poster, cam);
            video.hidden = true;
          },
        });
        video.hidden = false;
        if (poster) poster.hidden = true;
        return;
      }
    }
    // 分段刚封口、时间轴缓存还没刷新时，强刷一次再试。
    if (retry && lr?.mode === "recording" && Date.now() - t < 35 * 60 * 1000) {
      await loadReplayData({ force: true });
      if (!valid()) return;
      if (typeof refreshTimelineDom === "function") refreshTimelineDom();
      await playReplaySource(false);
      return;
    }
  } catch {}
  // Older backends may not expose a usable live-replay source for an event
  // that has not yet appeared in the sealed timeline. Fall back to the event's
  // bounded recording coordinates when available; never replace a matched
  // timeline segment with this finite clip.
  if (S.replayEventId) {
    try {
      const clip = await replayDeadline(api.get(`/api/events/${encodeURIComponent(S.replayEventId)}/clip`), 8000);
      if (!valid()) return;
      if (clip?.recording_id) {
        const actual = S.replaySegs.find((segment) => String(segment.id) === String(clip.recording_id));
        const mediaBase = actual?.start ?? (clip.event_start_ms != null ? t - Number(clip.event_start_ms) : t - Number(clip.seek_ms || 0));
        await playRecording(video, poster, clip.recording_id, Number(clip.seek_ms || 0) / 1000, null, {
          mediaBase, endSec: clip.end_ms != null ? Number(clip.end_ms) / 1000 : null,
        });
        return;
      }
      if (clip?.clip_available) {
        const {ctx, onMeta} = bindReplayMedia(video, gen);
        video.src = `/api/events/${encodeURIComponent(S.replayEventId)}/clip/video?t=${gen}`;
        video.hidden = false;
        if (poster) poster.hidden = true;
        unmuteReplay(video); applySpeed(video);
        players.set("replay", {hls: null, video, url: video.src, cleanup: ctx.cleanup});
        if (S.replayPlaying) video.play().catch(() => {});
        video.addEventListener("loadedmetadata", onMeta, {once: true});
        return;
      }
    } catch {}
  }
  if (!valid()) return;
  stopPlayer("replay");
  showPoster(poster, cam);
  video.hidden = true;
}

function tickReplay() {
  if (replayTimer) cancelAnimationFrame(replayTimer);
  const step = () => {
    if (!S.replayPlaying) return;
    if (S.replayLive) S.replayAt = Date.now();
    else if (replayMedia?.valid() && replayMedia.ready && !replayMedia.advancing &&
      !replayMedia.video.paused && !replayMedia.video.seeking && replayMedia.video.readyState >= 2) {
      S.replayAt = replayMedia.base + replayMedia.video.currentTime * 1000;
    }
    if (S.replayAt > S.tlEnd) {
      const span = S.tlEnd - S.tlStart;
      S.tlStart = S.replayAt - span * 0.8;
      S.tlEnd = S.tlStart + span;
      refreshTimelineDom();
    } else {
      refreshTimelineHead();
    }
    replayTimer = requestAnimationFrame(step);
  };
  replayTimer = requestAnimationFrame(step);
}

const root = $("#root");
const frame = () => $("#frame") || root;

function enterDemo() {
  api.setDemo(true);
  api.setToken("demo-token");
  clearAccountState();
}
function enterApp() {
  localStorage.setItem(FIRST_KEY, "1");
  persistAddons();
  clearAccountState();
}
function formData(el) { return Object.fromEntries(new FormData(el).entries()); }
function showGateError(form, message) {
  const err = form && $("[data-err]", form);
  if (!err) { toast(message, "bad"); return; }
  err.hidden = false;
  err.textContent = message;
}
async function submitGate(form) {
  if (!form) return;
  const kind = form.dataset.kind;
  const d = formData(form);
  const btn = $("button[type=submit]", form);
  try {
    if (btn) { btn.disabled = true; btn.textContent = "正在进入…"; }
    if (kind === "login") {
      const username = (d.username || "").trim();
      const password = d.password || "";
      if (!username || !password) throw new Error("请输入用户名和密码");
      await api.login(username, password);
    } else if (kind === "setup") await api.setupAdmin(d);
    else if (kind === "db") await api.post("/api/setup/database", { type: "sqlite" });
    else if (kind === "license") await api.post("/api/license/activate", { license_key: d.license_key });
    enterApp();
    go("/home");
    await render();
  } catch (ex) {
    showGateError(form, ex.message || "登录失败");
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = kind === "login" ? "进入工作台" : "继续"; }
  }
}

function clearAccountState() {
  S._accountGen = (S._accountGen || 0) + 1;
  S._renderGen = (S._renderGen || 0) + 1;
  resetReplayMedia();
  cancelSnapshots();
  stopLiveEvents();
  closeEventPop();
  syncModal(null);
  Object.assign(S, { me: null, license: null, cameras: [], selected: null, q: "", evCam: "", evType: "",
    event: null, events: [], recent: [], eventPop: null, eventTrack: null, eventExtra: {}, tripwires: null,
    replayCam: "", replayAt: 0, replayEventId: null, replaySegs: [], replayTails: [], replayAllEvents: [], replayEvents: [],
    replayPlaying: false, replayLive: false, grants: {}, pack: {}, alerts: [], logs: [], unread: 0,
    _grantWait: {}, _snapBlobs: {}, exportJob: null, _segCache: null, _hasRecordingTail: false, _replayDatedEvents: [], _replayEventKey: "",
    _replayEvAt: 0, _packAt: 0, _recentAt: 0, _unreadAt: 0, _liveSeen: new Set(), tlStart: 0, tlEnd: 0 });
  S._replayRailPages = Object.create(null);
  S._replayDataGen = (S._replayDataGen || 0) + 1;
  zoomMap.clear();
}
function syncModal(modal = S.modal) {
  S.modal = modal;
  $$(".modal-bg", root).forEach((el) => el.remove());
  if (modal) root.insertAdjacentHTML("beforeend", modalHtml(modal.kind, modal.ctx));
}
function renderCurrent(gen, route) { return S._renderGen === gen && S.route === route; }
async function render() {
  closeEventVideo(false);
  const gen = S._renderGen = (S._renderGen || 0) + 1;
  const current = () => S._renderGen === gen;
  const parsed = parseHash();
  const prevRoute = S.route;
  S.route = parsed.parts[0] || "home";
  if (prevRoute !== S.route) closeEventPop();
  const enteringHome = S.route === "home" || S.route === "live";
  const stayHome = enteringHome && (prevRoute === "home" || prevRoute === "live") && mosaicAlive();
  if (!enteringHome) {
    cancelSnapshots();
    document.body.classList.remove("yk-home", "tile-fs");
    $("#home-keep .protect")?.classList.remove("tile-fs");
    $$("#home-keep .mtile.is-fs").forEach((el) => el.classList.remove("is-fs"));
    parkMosaicAudio();
  }
  if (!stayHome) {
    stopPagePlayers();
    if (S._snapTimer) { clearInterval(S._snapTimer); S._snapTimer = 0; }
    if (S._liveWatch) { clearInterval(S._liveWatch); S._liveWatch = 0; }
  }
  if (S.route !== "replay" && replayTimer) {
    cancelAnimationFrame(replayTimer);
    replayTimer = 0;
  }
  if (parsed.query.cam) S.evCam = parsed.query.cam;
  if (S.route === "system" && parsed.query.tab) S.sysTab = parsed.query.tab;
  if (S.route === "system" && ["acme", "cloud115"].includes(S.sysTab)) S.sysTab = "official";
  if (!api.token && !api.demo) {
    stopLiveEvents();
    discardMosaic();
    stopAllPlayers();
    clearAccountState();
    await renderGate();
    return;
  }
  try {
    await Promise.all([
      S.me ? null : loadMe(),
      S.cameras.length ? null : loadCameras(),
      loadUnread(),
      loadShellPack(),
      loadRecentEvents().catch(() => {}),
    ].filter(Boolean));
  } catch (e) {
    if (e.status === 401) {
      if (!current()) return;
      clearAccountState();
      api.setToken(""); api.setDemo(false);
      discardMosaic();
      stopAllPlayers();
      toast("登录已失效，请重新登录", "bad");
      await renderGate();
      return;
    }
    toast(e.message || "加载失败", "bad");
  }

  if (!current()) return;
  if (S.route === "home" || S.route === "live") await renderHome();
  else if (S.route === "addons") frame().innerHTML = addonsPage();
  else if (S.route === "events") {
    if (!isOn(S.addons, "events")) frame().innerHTML = locked("events");
    else await renderEvents();
  }
  else if (S.route === "replay") {
    if (!isOn(S.addons, "replay")) frame().innerHTML = locked("replay");
    else await renderReplay();
  }
  else if (S.route === "identities") {
    if (!isOn(S.addons, "identities")) frame().innerHTML = locked("identities");
    else await renderIds();
  }
  else if (S.route === "training") {
    if (!isOn(S.addons, "training")) frame().innerHTML = locked("training");
    else await renderTraining();
  }
  else if (S.route === "integrations") {
    if (!isOn(S.addons, "integrations")) frame().innerHTML = locked("integrations");
    else await renderInteg();
  }
  else if (S.route === "system") {
    if (!isOn(S.addons, "system")) frame().innerHTML = locked("system");
    else await renderSystem();
  } else await renderHome();

  if (!current()) return;
  syncModal();
  await hydrate(root);
  if (!current()) return;
  bindClock();
  applyMediaVolume();
  wipeBlobs();
  ensureLiveEvents();
}

async function renderGate() {
  const renderGen = S._renderGen, renderRoute = S.route;
  const current = () => renderCurrent(renderGen, renderRoute);
  let kind = "login";
  let extra = {};
  if (!api.demo) {
    try {
      const setup = await api.get("/api/setup/status");
      const authSetup = await api.get("/api/auth/setup-status");
      if (setup?.phase === "database_unconfigured") kind = "db";
      else if (setup?.phase === "admin_missing" || authSetup?.needs_setup) kind = "setup";
      else {
        const lic = await api.get("/api/license/status");
        const st = String(lic?.status || "").toLowerCase();
        if (st && !["valid", "ok", "licensed", "active"].includes(st) && lic?.is_pro !== true) {
          kind = "license";
          extra.fp = (await api.get("/api/license/fingerprint").catch(() => ({}))).machine_id_hash || "";
        }
      }
    } catch {}
  }
  if (!current()) return;
  discardMosaic();
  frame().innerHTML = gateView(kind, extra);
}

async function renderHome() {
  ensureDefaultLiveAudio();
  document.body.classList.add("yk-home");
  frame().innerHTML = chrome("", true);
  const keep = $("#home-keep");
  const key = mosaicCamKey();
  const reuse = keep && keep.querySelector(".mtile") && S._mosaicKey === key;
  if (reuse) {
    const p = $(".protect", keep);
    p?.classList.toggle("rail-off", !S.railOn);
    p?.classList.toggle("layout-lock", S.layoutLock);
    p?.classList.remove("tile-fs");
    document.body.classList.remove("tile-fs");
    $$(".mtile.is-fs", p || keep).forEach((el) => el.classList.remove("is-fs"));
    refreshZoomHints();
    refreshHomeRail();
    bindMosaic({ keepLive: true });
    recoverMosaicLive(false);
    return;
  }
  if (keep) keep.innerHTML = homeMosaicHtml(S.recent);
  S._mosaicKey = key;
  bindMosaic();
}
async function renderEvents() {
  const gen = S._renderGen, route = S.route;
  const current = () => renderCurrent(gen, route);
  const { evCam, evType, q } = S;
  let list;
  try { list = eventList(await api.get("/api/events", { limit: 80, type: evType || undefined, camera: evCam || undefined, q: q || undefined })); }
  catch { list = S.recent.filter((e) => (!evCam || String(e.camera_id) === String(evCam)) &&
    (!evType || (e.event_type || e.type) === evType) && (!q || JSON.stringify(e).toLowerCase().includes(q.toLowerCase()))); }
  if (!current()) return;
  await loadTripwires();
  if (list.some(extraLooksEmpty)) await hydrateEventExtras(list);
  if (!current()) return;
  S.events = list;
  S.event = list.find((e) => String(e.id) === String(S.event?.id)) || list[0] || null;
  S.eventTrack = null;
  if (S.event) await loadEventTrack(S.event);
  if (!current()) return;
  frame().innerHTML = eventsPage();
  bindEventOverlay();
  const view = $("#ev-view");
  if (view) await hydrate(view);
  if (!current()) return;
  bindEventOverlay();
  const rail = $(".ev-stage .rail");
  if (rail) hydrate(rail);
  const evFrame = $("#ev-frame"), st = zoomMap.get("ev");
  if (evFrame && st) viewZoom(evFrame, st);
}
async function renderReplay() {
  const renderGen = S._renderGen, renderRoute = S.route;
  const current = () => renderCurrent(renderGen, renderRoute);
  if (!S.replayCam && S.cameras[0]) S.replayCam = camId(S.cameras[0]);
  if (!S.replayAt) S.replayAt = Date.now();
  ensureTlWindow();
  void loadReplayRail();
  await loadReplayData();
  if (!current()) return;
  frame().innerHTML = replayPage();
  await hydrate(root);
  if (!current()) return;
  await playReplaySource();
  if (S.replayPlaying) tickReplay();
  const stage = $("#rp-stage");
  const st = zoomMap.get("replay");
  if (stage && st) viewZoom(stage, st);
}

async function switchReplayCamera(id, filter = false) {
  if (!id) return;
  const changed = id !== S.replayCam;
  if (filter) S.replayEvAll = false;
  if (!changed) { refreshReplayRail(); await loadReplayRail(); return; }
  S.replayCam = id;
  S.replayEventId = null;
  if (S.replayLive) {
    S.replayAt = Date.now();
    S.replayPlaying = true;
    if (S.replayAt < S.tlStart || S.replayAt > S.tlEnd) panTlTo(S.replayAt, "end");
  }
  zoomMap.delete("replay");
  await render();
}
async function renderIds() {
  const renderGen = S._renderGen, renderRoute = S.route;
  const current = () => renderCurrent(renderGen, renderRoute);
  let people = [], pets = [], visits = [];
  try { people = asList(await api.get("/api/people", { status: "all" })); } catch {}
  try { pets = asList(await api.get("/api/pets")); } catch {}
  try { visits = asList(await api.get("/api/visits", { limit: 40 })); } catch {}
  if (!current()) return;
  frame().innerHTML = idsPage(people, pets, visits);
  await hydrate(root);
}
async function renderTraining() {
  const renderGen = S._renderGen, renderRoute = S.route;
  const current = () => renderCurrent(renderGen, renderRoute);
  const pack = {};
  try { pack.jobs = await api.get("/api/training/jobs"); } catch {}
  try { pack.stats = await api.get("/api/training/annotations/stats"); } catch {}
  try { pack.models = await api.get("/api/tensorrt/models"); } catch {}
  try { pack.vlm = await api.get("/api/system/vlm/models"); } catch {}
  if (!current()) return;
  frame().innerHTML = trainingPage(pack);
}
async function renderInteg() {
  const renderGen = S._renderGen, renderRoute = S.route;
  const current = () => renderCurrent(renderGen, renderRoute);
  const pack = {};
  try { pack.gb = await api.get("/api/gb28181/devices"); } catch {}
  try { pack.gbCfg = await api.get("/api/gb28181/config"); } catch {}
  try { pack.hk = await api.get("/api/homekit/cameras"); } catch {}
  if (!current()) return;
  frame().innerHTML = integPage(pack);
}
async function renderSystem() {
  const gen = S._renderGen, route = S.route, tab = S.sysTab;
  const current = () => renderCurrent(gen, route) && S.sysTab === tab;
  const pack = { status: S.pack.status, metrics: S.pack.metrics, selfCheck: S.pack.selfCheck, space: S.pack.space, errors: {} };
  const requests = tab === "overview" ? [["services", "/api/system/services"], ["version", "/api/system/version"], ["recordings", "/api/recordings/health"], ["detection", "/api/detection/status"]] :
    tab === "users" ? [["users", "/api/users"]] : tab === "license" ? [["license", "/api/license/status"]] :
    tab === "upgrade" ? [["version", "/api/system/version"]] :
    tab === "storage" ? [["storage", "/api/system/storage"], ["recordings", "/api/recordings/health"]] :
    tab === "logs" ? [["logs", "/api/logs/api"]] : [];
  await Promise.all(requests.map(async ([key, url]) => {
    try { pack[key] = await api.get(url); }
    catch (error) { pack[key] = null; pack.errors[key] = error.status || "network"; }
  }));
  if (!current()) return;
  if (tab === "license") S.license = pack.license;
  if (tab === "logs") S.logs = asList(pack.logs, ["lines", "logs", "items"]).map((x) => typeof x === "string" ? x : x.line || x.message || JSON.stringify(x));
  S.pack = { ...S.pack, ...pack };
  frame().innerHTML = systemPage(pack);
}

root.addEventListener("submit", async (e) => {
  const form = e.target.closest("form[data-act]");
  if (!form) return;
  e.preventDefault();
  const act = form.dataset.act;
  try {
    if (act === "gate-submit") { await submitGate(form); return; }
    if (act === "save-cam") {
      const d = formData(form);
      const payload = { name: d.name, rtsp_main: d.rtsp_main || null, rtsp_sub: d.rtsp_sub || null };
      if (!form.dataset.id) Object.assign(payload, { source_type: "rtsp", enabled: true });
      if (form.dataset.id) await api.put(`/api/cameras/${form.dataset.id}`, payload);
      else await api.post("/api/cameras", payload);
      S.modal = null; S.cameras = []; toast("已保存", "ok"); await loadCameras(); await render();
    }
    if (act === "save-user") { await api.post("/api/users", formData(form)); S.modal = null; toast("已创建", "ok"); await render(); }
    if (act === "do-enroll") {
      const data = new FormData(form);
      const pet = S.identityTab === "pets";
      if (!pet) data.delete("species");
      await api.request(pet ? "/api/pets" : "/api/people", { method: "POST", body: data });
      syncModal(null); toast("已录入", "ok"); await render();
    }
  } catch (ex) { toast(ex.message, "bad"); }
});

root.addEventListener("click", async (e) => {
  const pop = e.target.closest?.("#evpop");
  if (pop && !e.target.closest(".evpop-h, .evpop-f, button, a, input, .chip, .zview")) {
    const st = zoomMap.get("evpop") || { s: 1 };
    if (st.s <= 1.01) {
      closeEventPop();
      return;
    }
  }
  const el = e.target.closest("[data-act]");
  if (!el || el.tagName === "FORM") return;
  const act = el.dataset.act;
  if (act === "vol") return;
  try {
    if (act === "do-login") { e.preventDefault(); e.stopPropagation(); await submitGate(el.closest("form")); return; }
    if (act === "demo") { enterDemo(); enterApp(); go("/home"); await render(); return; }
    if (act === "logout") {
      stopLiveEvents();
      discardMosaic();
      stopAllPlayers();
      clearAccountState(); api.logout(); go("/home"); await render(); return;
    }
    if (act === "toggle-nav") {
      S.navOn = !S.navOn;
      localStorage.setItem(NAV_KEY, S.navOn ? "1" : "0");
      await render();
      return;
    }
    if (act === "orig-settings") {
      window.open(origSettingsUrl(el.dataset.area), "_blank", "noopener");
      return;
    }
    if (act === "toggle-theme") {
      S.theme = themeIsDay() ? "night" : "day";
      localStorage.setItem(THEME_KEY, S.theme);
      applyTheme();
      el.title = themeIsDay() ? "切换到黑夜模式" : "切换到白天模式";
      el.innerHTML = themeIsDay() ? I.moon : I.sun;
      return;
    }
    if (act === "toggle-lock") {
      S.layoutLock = !S.layoutLock;
      localStorage.setItem(LOCK_KEY, S.layoutLock ? "1" : "0");
      const p = $(".protect");
      p?.classList.toggle("layout-lock", S.layoutLock);
      el.innerHTML = `${S.layoutLock ? I.lock : I.unlock} ${S.layoutLock ? "已锁定" : "锁定布局"}`;
      el.title = S.layoutLock ? "解锁布局" : "锁定布局，禁止拖动拉伸";
      refreshZoomHints();
      toast(S.layoutLock ? "布局已锁定" : "布局已解锁", "ok");
      return;
    }
    if (act === "toggle-rail") {
      S.railOn = !S.railOn;
      localStorage.setItem(RAIL_KEY, S.railOn ? "1" : "0");
      const p = $(".protect");
      if (p) {
        p.classList.toggle("rail-off", !S.railOn);
        const tab = $(".rail-tab", p);
        if (tab) tab.title = S.railOn ? "折叠事件栏" : "展开事件栏";
        requestAnimationFrame(() => layoutMosaic());
      } else await render();
      return;
    }
    if (act === "open-alerts") {
      await goSystemTab("logs");
      return;
    }
    if (act === "cam-events") {
      S.evCam = el.dataset.id || "";
      S.event = null;
      go(S.evCam ? `/events?cam=${encodeURIComponent(S.evCam)}` : "/events");
      return;
    }
    if (act === "open-unread") { await showEventPop(el.dataset.id); return; }
    if (act === "read-event-frame") { await markEventRead(el.dataset.id); return; }
    if (act === "close-pop") {
      if (el.dataset.panned) { delete el.dataset.panned; return; }
      closeEventPop();
      return;
    }
    if (act === "event-video") { await showEventVideo(el.dataset.id); return; }
    if (act === "close-event-video") { closeEventVideo(); return; }
    if (act === "cycle-live-transport") {
      const i = LIVE_TRANSPORT_ORDER.indexOf(S.livePrefs.transport);
      S.livePrefs.transport = LIVE_TRANSPORT_ORDER[(i + 1) % LIVE_TRANSPORT_ORDER.length];
      localStorage.setItem(LIVE_KEY, JSON.stringify(S.livePrefs));
      $$("#mosaic .mtile").forEach((tile) => { void applyTileLive(tile.dataset.id, tile, true); });
      return;
    }
    if (act === "reset-layout") {
      S.mosaicLayout = null;
      localStorage.removeItem(LAYOUT_KEY);
      layoutMosaic();
      toast("已恢复自动布局", "ok");
      return;
    }
    if (act === "select-ev") {
      zoomMap.delete("ev");
      S.event = S.events.find((x) => String(x.id) === String(el.dataset.id)) || S.event;
      await markEventRead(el.dataset.id);
      if (S.event) await loadEventTrack(S.event);
      const view = $("#ev-view");
      if (view) {
        view.innerHTML = eventStageHtml(S.event);
        bindEventOverlay();
        await hydrate(view);
        bindEventOverlay();
      }
      $$(".ev.sel").forEach((n) => n.classList.remove("sel"));
      el.classList.add("sel");
      return;
    }
    if (act === "toggle-boxes") {
      S.showBoxes = !S.showBoxes;
      if (S.eventPop) { await showEventPop(S.eventPop.id); return; }
      await renderEvents();
      return;
    }
    if (act === "toggle-track") {
      S.showTrack = !S.showTrack;
      bindEventOverlay($("#evpop") || document);
      el.classList.toggle("on", S.showTrack);
      return;
    }
    if (act === "jump-replay") {
      closeEventPop();
      await jumpReplay({ camera_id: el.dataset.cam, event_time: el.dataset.ts, id: el.dataset.eid });
      return;
    }
    if (act === "rp-cam") {
      await switchReplayCamera(el.dataset.id);
      return;
    }
    if (act === "rp-ev-cam") {
      const id = el.dataset.id || "";
      if (!id) {
        S.replayEvAll = true;
        refreshReplayRail();
        await loadReplayRail();
        return;
      }
      await switchReplayCamera(id, true);
      return;
    }
    if (act === "rp-events-more") {
      await loadReplayRail({ more: true });
      return;
    }
    if (act === "go-live") {
      S.replayEventId = null;
      const now = Date.now();
      if (now < S.tlStart || now > S.tlEnd) panTlTo(now, "end");
      await seekReplay(now, { live: true });
      return;
    }
    if (act === "rp-toggle") {
      if (replayMedia?.terminal && replayMedia.valid()) { replayStopped(); return; }
      S.replayPlaying = !S.replayPlaying;
      el.textContent = S.replayPlaying ? "暂停" : "播放";
      const video = $("#rp-video");
      const aac = $("#rp-aac");
      if (S.replayPlaying) {
        if (video?.ended && replayMedia?.seg && replayMedia.valid()) {
          await advanceReplaySegment(replayMedia);
        } else if (players.has("replay") && video) playMedia(video, !players.get("replay-aac"));
        else await playReplaySource();
        if (aac && players.get("replay-aac")) playMedia(aac, true);
        tickReplay();
      } else {
        video?.pause();
        aac?.pause();
      }
      return;
    }
    if (act === "rp-speed") {
      S.replaySpeed = parseFloat(el.dataset.v) || 1;
      applySpeed($("#rp-video"));
      return;
    }
    if (act === "tl-jump") {
      e.preventDefault();
      e.stopPropagation();
      await jumpTlEvent(el);
      return;
    }
    if (act === "tl-skip") {
      e.preventDefault();
      await skipReplay(Number(el.dataset.ms) || 0);
      return;
    }
    if (act === "tl-span") {
      setTlSpan(Number(el.dataset.ms), S.replayAt || Date.now());
      refreshTimelineDom();
      await loadReplayData();
      refreshTimelineDom();
      return;
    }
    if (act === "tl-seek") { return; }
    if (act === "tile-mute") {
      e.preventDefault();
      e.stopPropagation();
      const id = el.dataset.id;
      const tile = el.closest(".mtile");
      if (tileWantsSound(id)) {
        setLiveAudio(null);
        toast("已静音", "ok");
        return;
      }
      await focusTileAudio(id, tile);
      return;
    }
    if (act === "toggle-mod") { S.addons[el.dataset.id].on = !S.addons[el.dataset.id].on; persistAddons(); await render(); return; }
    if (act === "toggle-feat") { S.addons[el.dataset.mod].features[el.dataset.id] = !S.addons[el.dataset.mod].features[el.dataset.id]; persistAddons(); await render(); return; }
    if (act === "expand-mod") { S.expandMod = S.expandMod === el.dataset.id ? null : el.dataset.id; await render(); return; }
    if (act === "enable-mod") { S.addons[el.dataset.id].on = true; persistAddons(); go("/" + el.dataset.id); await render(); return; }
    if (act === "preset") { S.addons = applyPreset(el.dataset.id); toast("已套用预设", "ok"); await render(); return; }
    if (act === "add-cam") { S.modal = { kind: "add-cam", ctx: {} }; await render(); return; }
    if (act === "edit-cam") {
      const cam = S.cameras.find((c) => camId(c) === el.dataset.id) || {};
      S.modal = { kind: "edit-cam", ctx: { cam } }; await render(); return;
    }
    if (act === "close-modal") { if (el.classList.contains("modal-bg") && e.target !== el) return; syncModal(null); await render(); return; }
    if (act === "toggle-det") { await api.post(`/api/detection/toggle/${el.dataset.id}`, {}); S.cameras = []; await loadCameras(); await render(); return; }
    if (act === "light") { await api.post(`/api/cameras/${el.dataset.id}/light`, { state: el.dataset.state }); toast("补光已切换", "ok"); }
    if (act === "talk-start") { await api.post(`/api/cameras/${el.dataset.id}/talkback/start`, {}).catch(() => {}); toast("对讲开始", "ok"); }
    if (act === "talk-stop") { await api.post(`/api/cameras/${el.dataset.id}/talkback/stop`, {}).catch(() => {}); toast("对讲停止", "ok"); }
    if (act === "discover") toast("正在扫描局域网…", "ok");
    if (act === "open-events") { S.evCam = el.dataset.id; go("/events?cam=" + encodeURIComponent(el.dataset.id)); }
    if (act === "ev-type") { S.evType = el.dataset.v; await render(); }
    if (act === "read-all") {
      e.preventDefault();
      if (el.disabled) return;
      await markAllEventsRead();
      return;
    }
    if (act === "open-ev") { await showEventPop(el.dataset.id); return; }
    if (act === "fb") { await api.post(`/api/events/${el.dataset.id}/feedback`, { verdict: el.dataset.v }); toast("已记录", "ok"); }
    if (act === "del-ev") {
      await api.del(`/api/events/${el.dataset.id}`);
      S.event = null; closeEventPop();
      toast("已删除", "ok"); await render(); return;
    }
    if (act === "del-cam") {
      if (!confirm("删除这台摄像机？")) return;
      await api.del(`/api/cameras/${el.dataset.id}`); S.cameras = []; toast("已删除", "ok"); await render();
    }
    if (act === "open-replay") { S.replayCam = el.dataset.id; S.replayAt = Date.now(); go("/replay"); return; }
    if (act === "id-tab") { S.identityTab = el.dataset.v; await render(); }
    if (act === "train-tab") { S.trainTab = el.dataset.v; await render(); }
    if (act === "integ-tab") { S.integTab = el.dataset.v; await render(); }
    if (act === "sys-tab") { await goSystemTab(el.dataset.v); return; }
    if (act === "enroll") { S.modal = { kind: "enroll", ctx: {} }; await render(); }
    if (act === "add-user") { S.modal = { kind: "add-user", ctx: {} }; await render(); }
    if (act === "det-pause") { await api.post("/api/detection/pause-all", {}); toast("已暂停", "ok"); await render(); }
    if (act === "det-resume") { await api.post("/api/detection/resume-all", {}); toast("已恢复", "ok"); await render(); }
    if (act === "lic-refresh") { await api.post("/api/license/refresh", {}).catch(() => {}); toast("已刷新", "ok"); await render(); }
    if (act === "gb-refresh") { await api.post(`/api/gb28181/refresh`, {}); toast("已刷新目录", "ok"); await render(); }
    if (act === "hk-toggle") { await api.post(`/api/homekit/cameras/${encodeURIComponent(el.dataset.id)}/toggle`, {}); toast("已切换 HomeKit", "ok"); await render(); }
    if (act === "restart") { await api.post(`/api/system/services/${encodeURIComponent(el.dataset.name)}/restart`, {}); toast("已请求重启", "ok"); await render(); }
    if (act === "convert") { await api.post(`/api/tensorrt/convert/${encodeURIComponent(el.dataset.name)}`, {}); toast("已排队", "ok"); await render(); }
    if (act === "export-rec") {
      const seg = segAt(S.replayAt)?.seg;
      const start_ms = seg ? Math.max(seg.start, S.tlStart) : S.tlStart;
      const end_ms = seg ? Math.min(seg.end, S.tlEnd) : Math.min(S.tlEnd, Date.now());
      S.exportJob = await api.post("/api/recordings/export", { camera_id: S.replayCam, start_ms: Math.round(start_ms), end_ms: Math.round(end_ms) });
      toast("已创建导出", "ok");
    }
    if (act === "open-person" || act === "open-pet") toast("详情已打开（预览）", "");
  } catch (ex) { toast(ex.message, "bad"); }
});

root.addEventListener("pointerdown", (e) => {
  if (e.target.closest(".tl-ev, .tl-skip, [data-act=tl-skip], [data-act=tl-jump]")) return;
  const tl = e.target.closest("#tl");
  if (tl) {
    e.preventDefault();
    const startX = e.clientX;
    const a0 = S.tlStart, b0 = S.tlEnd;
    let moved = 0;
    let dragRaf = 0;
    const move = (ev) => {
      moved += Math.abs(ev.clientX - startX);
      const r = tl.getBoundingClientRect();
      const dx = (ev.clientX - startX) / r.width * (b0 - a0);
      S.tlStart = a0 - dx;
      S.tlEnd = b0 - dx;
      if (dragRaf) return;
      dragRaf = requestAnimationFrame(() => {
        dragRaf = 0;
        refreshTimelineDom();
      });
    };
    const up = async (ev) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      if (moved < 12) {
        const hit = document.elementFromPoint(ev.clientX, ev.clientY);
        const dot = hit && hit.closest && hit.closest(".tl-ev");
        if (dot) {
          await jumpTlEvent(dot);
          return;
        }
        await seekTimelinePoint(msFromTimelineEvent(ev, tl));
        return;
      }
      await loadReplayData().then(refreshTimelineDom);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return;
  }
  if (e.target.closest(".tile-tools, .vol-ctl, [data-act=vol], [data-act=tile-mute], [data-act=reset-layout], [data-act=toggle-rail], [data-act=toggle-lock], .ev-tools, .evpop-h, .evpop-f")) return;
  const pw = e.target.closest(".player-wrap");
  if (pw) {
    const stage = $("#rp-stage", pw) || pw;
    if (panViewPointer(stage, "replay", e)) return;
  }
  const zv = e.target.closest(".zview, .ev-frame");
  if (zv) {
    const key = zv.dataset.z || "ev";
    if (panViewPointer(zv, key, e)) return;
  }
  const tile = e.target.closest(".mtile");
  if (!tile) return;
  const box = $("#mosaic");
  if (!box) return;
  if (tile.classList.contains("ptz-enabled") && e.target.closest(".media")) return;
  const id = tile.dataset.id;
  const st = zoomMap.get(id) || { s: 1, x: 0, y: 0 };
  const br = box.getBoundingClientRect();
  if (e.target.closest("[data-act=tile-rz]")) {
    if (S.layoutLock) return;
    e.preventDefault();
    e.stopPropagation();
    const x0 = tile.offsetLeft, y0 = tile.offsetTop;
    const move = (ev) => {
      let w = ev.clientX - br.left - x0;
      let h = ev.clientY - br.top - y0;
      w = Math.max(80, Math.min(box.clientWidth - x0, w));
      h = Math.max(64, Math.min(box.clientHeight - y0, h));
      tile.style.width = w + "px";
      tile.style.height = h + "px";
    };
    const up = () => {
      persistMosaic();
      layoutMosaic();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return;
  }
  if (st.s > 1 && e.target.closest(".media")) {
    e.preventDefault();
    tile.style.cursor = "grabbing";
    const ox = e.clientX, oy = e.clientY, x0 = st.x, y0 = st.y;
    const move = (ev) => { st.x = x0 + (ev.clientX - ox); st.y = y0 + (ev.clientY - oy); applyZoom(tile, st); };
    const up = () => {
      tile.style.cursor = "";
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return;
  }
  if (S.layoutLock || tile.classList.contains("is-fs")) {
    focusTileAudio(id, tile);
    return;
  }
  const ox = e.clientX - br.left - tile.offsetLeft;
  const oy = e.clientY - br.top - tile.offsetTop;
  const sx = e.clientX, sy = e.clientY;
  let dragging = false;
  const move = (ev) => {
    const dist = Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy);
    if (!dragging && dist < 8) return;
    dragging = true;
    e.preventDefault();
    tile.style.zIndex = 5;
    let x = ev.clientX - br.left - ox;
    let y = ev.clientY - br.top - oy;
    x = Math.max(0, Math.min(box.clientWidth - tile.offsetWidth, x));
    y = Math.max(0, Math.min(box.clientHeight - tile.offsetHeight, y));
    tile.style.left = x + "px";
    tile.style.top = y + "px";
  };
  const up = () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    if (!dragging) {
      focusTileAudio(id, tile);
      return;
    }
    tile.style.zIndex = "";
    persistMosaic();
    layoutMosaic();
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
});

root.addEventListener("pointermove", (e) => {
  const tl = e.target.closest?.("#tl");
  const label = $("#tl-hover");
  if (!label) return;
  if (!tl) { if (!e.buttons) label.textContent = ""; return; }
  label.textContent = fmtStamp(msFromTimelineEvent(e, tl));
});

root.addEventListener("wheel", (e) => {
  const tl = e.target.closest("#tl");
  if (tl) {
    e.preventDefault();
    const r = tl.getBoundingClientRect();
    const p = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    const span = Math.max(1000, S.tlEnd - S.tlStart);
    const center = S.tlStart + p * span;
    const next = e.deltaY < 0 ? span / 1.22 : span * 1.22;
    const ns = Math.max(60 * 1000, Math.min(7 * 86400000, next));
    S.tlStart = center - ns * p;
    S.tlEnd = S.tlStart + ns;
    if (!root._tlZoomRaf) {
      root._tlZoomRaf = requestAnimationFrame(() => {
        root._tlZoomRaf = 0;
        refreshTimelineDom();
      });
    }
    clearTimeout(root._tlZoom);
    root._tlZoom = setTimeout(() => { loadReplayData().then(refreshTimelineDom); }, 180);
    return;
  }
  const pw = e.target.closest(".player-wrap");
  if (pw) {
    e.preventDefault();
    const stage = $("#rp-stage", pw) || pw;
    wheelViewZoom(stage, "replay", e, 4);
    return;
  }
  const zv = e.target.closest(".zview, .ev-frame");
  if (zv) {
    e.preventDefault();
    wheelViewZoom(zv, zv.dataset.z || "ev", e, 8);
    return;
  }
  const tile = e.target.closest(".mtile");
  if (!tile) return;
  e.preventDefault();
  const id = tile.dataset.id;
  const st = zoomMap.get(id) || { s: 1, x: 0, y: 0 };
  const next = e.deltaY < 0 ? st.s * 1.12 : st.s / 1.12;
  st.s = Math.min(6, Math.max(1, next));
  if (st.s === 1) { st.x = 0; st.y = 0; }
  zoomMap.set(id, st);
  applyZoom(tile, st);
  const hint = $(".zoom-hint", tile);
  if (hint) hint.textContent = zoomHintText(tile);
}, { passive: false });

root.addEventListener("input", (e) => {
  const el = e.target.closest("[data-act=vol]");
  if (!el) return;
  setLiveVolume(Number(el.value) / 100);
});

root.addEventListener("change", async (e) => {
  const el = e.target.closest("[data-act]");
  if (!el) return;
  if (el.dataset.act === "vol") { setLiveVolume(Number(el.value) / 100); return; }
  if (el.dataset.act === "ev-cam") { S.evCam = el.value; await render(); }
  if (el.dataset.act === "rp-date") {
    const day = el.value;
    S.tlStart = new Date(`${day}T00:00:00`).getTime();
    S.tlEnd = S.tlStart + 86400000;
    S.replayAt = S.tlStart + 12 * 3600000;
    S.replayLive = false;
    await render();
  }
  if (el.dataset.act === "theme") {
    S.theme = el.value === "day" ? "day" : "night";
    localStorage.setItem(THEME_KEY, S.theme);
    applyTheme();
  }
});
root.addEventListener("keydown", (e) => {
  const q = e.target.closest("[data-act=ev-q]");
  if (q && e.key === "Enter") { S.q = q.value.trim(); render(); }
});

root.addEventListener("dblclick", (e) => {
  if (e.target.closest(".tile-tools, .vol-ctl, [data-act=vol], [data-act=tile-rz], .rz, .rail, .rail-tab, .ev")) return;
  const tile = e.target.closest(".mtile");
  if (!tile) return;
  e.preventDefault();
  toggleTileFullscreen(tile);
});

document.addEventListener("keydown", (e) => {
  if (e.defaultPrevented || (e.key !== "Escape" && e.key !== "Esc")) return;
  if ($("#event-video-dialog[open]")) return;
  const fsTile = pageFsTile();
  if (fsTile) {
    e.preventDefault();
    toggleTileFullscreen(fsTile);
    return;
  }
  if ($("#evpop")) {
    e.preventDefault();
    closeEventPop();
  }
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    S._hiddenAt = Date.now();
    return;
  }
  recoverMosaicLive();
  pullNewEvents().catch(() => {});
});
window.addEventListener("focus", () => {
  if (!document.hidden) recoverMosaicLive();
});
window.addEventListener("pageshow", () => recoverMosaicLive());

bindPtz();
if (new URLSearchParams(location.search).has("demo")) enterDemo();
window.addEventListener("hashchange", () => render());
render().catch((e) => {
  frame().innerHTML = `<div class="gate"><div class="gate-card"><p class="err">${esc(e.message)}</p></div></div>`;
});
