/** YunKan-UI — optional add-on catalog. */

export const SLOGAN = "云瞰每一帧";
export const PRODUCT = "YunKan-UI";
export const STORE_KEY = "yunkan.addons";
export const PRESET_KEY = "yunkan.preset";
export const FIRST_KEY = "yunkan.firstRun";

export const GROUPS = {
  core: { name: "核心", hint: "监控日常必用" },
  intel: { name: "智能", hint: "识别、规则与模型" },
  extra: { name: "扩展", hint: "协议与平台接入" },
};

// Stable routes in the official YunKan 1.0.3 frontend; no credentials are forwarded.
export const OFFICIAL_AREAS = {
  settings: ["完整系统设置", "/settings"],
  system: ["运行环境、证书与升级", "/system"],
  cameras: ["摄像机与协议接入", "/cameras"],
  detection: ["检测、跟踪与推理设置", "/settings/detection"],
  recording: ["录像计划与保留策略", "/settings/recording"],
  storage: ["存储卷与目录", "/settings/storage"],
  files: ["文件与录像管理", "/files"],
  cloud: ["云盘与同步", "/settings/cloud"],
  cloud115: ["115 云盘", "/settings/cloud/cloud115"],
  logs: ["完整日志", "/logs"],
  users: ["用户与权限", "/settings/users"],
  profile: ["账号、会话与安全", "/settings/profile"],
  notifications: ["通知渠道", "/settings/notifications"],
  automations: ["自动化规则", "/automations"],
  database: ["数据库管理", "/settings/database"],
  license: ["授权管理", "/settings/license"],
  training: ["模型训练", "/training"],
};

export const CATALOG = [
  {
    id: "live",
    name: "画面墙",
    icon: "cam",
    group: "core",
    defaultOn: true,
    apis: 33,
    blurb: "工作台多路主码流直播、静音、云台、对讲与补光。",
    features: [
      { id: "hls", name: "HLS 主码流直播", defaultOn: true, cover: "ready" },
      { id: "mute", name: "静音记忆", defaultOn: true, cover: "ready" },
      { id: "birdseye", name: "鸟瞰拼接", defaultOn: false, cover: "api" },
      { id: "ptz", name: "云台与预置位", defaultOn: true, cover: "partial" },
      { id: "talkback", name: "语音对讲 / TTS", defaultOn: false, cover: "partial" },
      { id: "light", name: "补光灯", defaultOn: true, cover: "ready" },
      { id: "discover", name: "局域网发现", defaultOn: true, cover: "partial" },
    ],
  },
  {
    id: "events",
    name: "事件中心",
    icon: "bolt",
    group: "core",
    defaultOn: true,
    apis: 19,
    blurb: "实时检测事件、带框快照、运动轨迹、独立事件视频与连续回放定位。",
    features: [
      { id: "sse", name: "实时推送", defaultOn: true, cover: "ready" },
      { id: "boxes", name: "检测框 annotate", defaultOn: true, cover: "ready" },
      { id: "tracks", name: "运动轨迹", defaultOn: true, cover: "ready" },
      { id: "feedback", name: "正误反馈", defaultOn: true, cover: "ready" },
      { id: "export", name: "快照导出", defaultOn: true, cover: "partial" },
      { id: "event-video", name: "独立事件视频（工作台 / 回放 / 事件中心）", defaultOn: true, cover: "ready" },
    ],
  },
  {
    id: "replay",
    name: "录像回放",
    icon: "clock",
    group: "core",
    defaultOn: true,
    apis: 24,
    blurb: "跨天时间轴、写入中录像、右栏历史事件分页、页内实时主码流与导出。",
    features: [
      { id: "timeline", name: "跨天时间轴", defaultOn: true, cover: "ready" },
      { id: "recording-tail", name: "写入中的录像回放", defaultOn: true, cover: "ready" },
      { id: "event-history", name: "侧栏事件分页（全部 / 单路）", defaultOn: true, cover: "ready" },
      { id: "live", name: "页内实时主码流 / 实时切换相机", defaultOn: true, cover: "ready" },
      { id: "export", name: "录像导出", defaultOn: true, cover: "partial" },
      { id: "timelapse", name: "延时摄影", defaultOn: false, cover: "api" },
      { id: "gbplay", name: "国标回放", defaultOn: false, cover: "api" },
    ],
  },
  {
    id: "identities",
    name: "对象档案",
    icon: "user",
    group: "intel",
    defaultOn: false,
    apis: 60,
    blurb: "人物库、人脸样本、访客时间线，以及宠物档案。",
    features: [
      { id: "people", name: "人物 / 人脸", defaultOn: true, cover: "partial" },
      { id: "visits", name: "访客记录", defaultOn: true, cover: "partial" },
      { id: "pets", name: "宠物档案", defaultOn: true, cover: "partial" },
      { id: "petzones", name: "宠物区域与摘要", defaultOn: false, cover: "api" },
    ],
  },
  {
    id: "training",
    name: "模型工坊",
    icon: "chip",
    group: "intel",
    defaultOn: false,
    apis: 27,
    blurb: "样本标注、本地/云端训练、推理引擎与 VLM 导入。",
    features: [
      { id: "label", name: "标注与训练任务", defaultOn: true, cover: "partial" },
      { id: "tensorrt", name: "推理引擎（OpenVINO / TensorRT / CUDA）", defaultOn: true, cover: "partial" },
      { id: "vlm", name: "VLM 视觉模型", defaultOn: false, cover: "api" },
    ],
  },
  {
    id: "integrations",
    name: "协议接入",
    icon: "plug",
    group: "extra",
    defaultOn: false,
    apis: 16,
    blurb: "国标 GB28181 平台接入与回放，HomeKit 相机共享。",
    features: [
      { id: "gb28181", name: "GB28181 国标", defaultOn: true, cover: "partial" },
      { id: "homekit", name: "HomeKit", defaultOn: false, cover: "api" },
    ],
  },
  {
    id: "system",
    name: "系统管理",
    icon: "gear",
    group: "core",
    defaultOn: true,
    apis: 87,
    blurb: "本地查看相机、录像健康、版本、存储及日志。高级管理使用对应的官方设置。",
    features: [
      { id: "cameras", name: "相机管理 / 检测开关", defaultOn: true, cover: "ready" },
      { id: "users", name: "用户列表 / 新建用户", defaultOn: true, cover: "partial", official: "users" },
      { id: "storage", name: "存储空间与录像健康", defaultOn: true, cover: "partial", official: "storage" },
      { id: "logs", name: "服务日志 / 自检", defaultOn: true, cover: "partial", official: "logs" },
      { id: "upgrade", name: "版本与升级状态", defaultOn: true, cover: "partial", official: "system" },
      { id: "license", name: "许可状态", defaultOn: true, cover: "partial", official: "license" },
      ...["recording", "files", "cloud", "cloud115", "detection", "system", "notifications", "automations", "profile", "database"].map((id) => ({
        id: `official-${id}`, name: OFFICIAL_AREAS[id][0], cover: "official", official: id,
      })),
    ],
  },
];

export const PRESETS = [
  {
    id: "home",
    name: "家庭",
    desc: "画面 + 事件 + 回放 + 人物宠物",
    modules: ["live", "events", "replay", "identities", "system"],
  },
  {
    id: "studio",
    name: "工作室",
    desc: "监控与录像，少打扰",
    modules: ["live", "events", "replay", "system"],
  },
  {
    id: "full",
    name: "全功能",
    desc: "加载全部能力",
    modules: CATALOG.map((m) => m.id),
  },
  {
    id: "minimal",
    name: "精简",
    desc: "只要画面和事件",
    modules: ["live", "events"],
  },
];

function defaultState() {
  const mods = {};
  for (const m of CATALOG) {
    const feats = {};
    for (const f of m.features) feats[f.id] = !!f.defaultOn;
    mods[m.id] = { on: !!m.defaultOn, features: feats };
  }
  return mods;
}

export function loadAddons() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
    if (!raw || typeof raw !== "object") return defaultState();
    const base = defaultState();
    for (const m of CATALOG) {
      if (raw[m.id]) {
        base[m.id].on = !!raw[m.id].on;
        const feats = raw[m.id].features || {};
        for (const f of m.features) {
          if (f.id in feats) base[m.id].features[f.id] = !!feats[f.id];
        }
      }
    }
    return base;
  } catch {
    return defaultState();
  }
}

export function saveAddons(state) {
  localStorage.setItem(STORE_KEY, JSON.stringify(state));
}

export function applyPreset(id) {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) return loadAddons();
  const state = defaultState();
  const set = new Set(p.modules);
  for (const m of CATALOG) {
    state[m.id].on = set.has(m.id);
    if (id === "full") {
      for (const f of m.features) state[m.id].features[f.id] = true;
    }
  }
  saveAddons(state);
  localStorage.setItem(PRESET_KEY, id);
  return state;
}

export function isOn(state, mod, feat) {
  const m = state[mod];
  if (!m || !m.on) return false;
  if (!feat) return true;
  return !!m.features[feat];
}

export function enabledNav(state) {
  return CATALOG.filter((m) => state[m.id]?.on);
}

export function moduleById(id) {
  return CATALOG.find((m) => m.id === id);
}

export function countEnabled(state) {
  return CATALOG.filter((m) => state[m.id]?.on).length;
}

export const COVER_LABEL = {
  ready: "本地可用",
  partial: "部分本地",
  api: "仅接口",
  official: "官方配置",
};

// Only draw switches that control a code path in the local UI.
export const SWITCHABLE_FEATURES = {
  live: ["hls", "ptz"], events: ["sse", "tracks", "feedback", "event-video"], replay: ["export"],
  identities: ["people", "visits", "pets"], training: ["label", "tensorrt", "vlm"],
  integrations: ["gb28181", "homekit"], system: ["cameras", "users", "storage", "logs", "upgrade", "license"],
};
