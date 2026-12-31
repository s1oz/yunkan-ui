/** Shared HLS player, volume, and element fullscreen helpers. */

export const players = new Map();

let volumeOf = () => 1;
export function setMediaVolumeGetter(fn) {
  volumeOf = typeof fn === "function" ? fn : () => 1;
}
export function mediaVolume() {
  const v = Number(volumeOf());
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1;
}

export function stopPlayer(key) {
  const p = players.get(key);
  if (!p) return;
  players.delete(key);
  p.cleanup?.();
  try { p.hls?.destroy(); } catch {}
  try { p.video.pause(); p.video.removeAttribute("src"); p.video.load(); } catch {}
}

export function stopAllPlayers() {
  for (const key of [...players.keys()]) stopPlayer(key);
}

export function playMedia(el, wantSound, isCurrent = () => true) {
  if (!el || !isCurrent()) return;
  el.volume = mediaVolume();
  el.muted = !wantSound;
  const p = el.play();
  if (!p || !wantSound) {
    if (p && p.catch) p.catch(() => {});
    return;
  }
  p.catch(() => {
    if (!isCurrent()) return;
    el.muted = true;
    el.play().catch(() => {});
    if (el._ykUnmute) return;
    const unmute = () => {
      el._ykUnmute = null;
      if (!isCurrent()) return;
      if (el.closest?.("#home-keep") && !document.body.classList.contains("yk-home")) return;
      el.muted = false;
      el.volume = mediaVolume();
      el.play().catch(() => {
        if (!isCurrent()) return;
        el.muted = true;
        el.play().catch(() => {});
      });
    };
    el._ykUnmute = unmute;
    window.addEventListener("pointerdown", unmute, { once: true });
  });
}

export function applyMediaVolume(root = document) {
  const v = mediaVolume();
  root.querySelectorAll?.("video, audio")?.forEach((el) => { el.volume = v; });
  root.querySelectorAll?.("[data-act=vol]")?.forEach((el) => {
    const n = String(Math.round(v * 100));
    if (el.value !== n) el.value = n;
    const lab = el.closest?.(".vol-ctl");
    if (lab) lab.title = `音量 ${n}%`;
  });
}

export function attachHls(video, url, key, muted = true, extra = {}) {
  stopPlayer(key);
  if (!url || !video) return false;
  const shouldPlay = typeof extra.shouldPlay === "function" ? extra.shouldPlay : () => true;
  video.muted = muted;
  video.autoplay = false;
  video.removeAttribute("autoplay");
  video.playsInline = true;
  video.setAttribute("playsinline", "");
  video.volume = mediaVolume();
  const behind = Number(extra.secondsBehind || 0);
  const hasStart = Number.isFinite(extra.startAt);
  const startAt = hasStart ? Math.max(0, extra.startAt) : null;
  const live = !(behind > 0 || hasStart);
  const needVideo = extra.needVideo !== false;
  const rec = { hls: null, video, url, live, source: extra.source || "" };
  const timers = new Set();
  const removers = [];
  let disposed = false;
  const active = () => !disposed && players.get(key) === rec;
  const later = (fn, ms) => {
    if (!active()) return;
    const id = setTimeout(() => { timers.delete(id); if (active()) fn(); }, ms);
    timers.add(id);
  };
  const listen = (name, fn) => {
    const guarded = () => { if (active()) fn(); };
    video.addEventListener(name, guarded);
    removers.push(() => video.removeEventListener(name, guarded));
  };
  rec.cleanup = () => {
    disposed = true;
    for (const id of timers) clearTimeout(id);
    timers.clear();
    for (const remove of removers.splice(0)) remove();
    if (video._ykUnmute) {
      window.removeEventListener("pointerdown", video._ykUnmute);
      video._ykUnmute = null;
    }
  };
  players.set(key, rec);
  let shown = false;
  let failed = false;
  let positioned = live;
  let target = null;
  let pendingSeek = false;
  let started = false;
  const fail = () => {
    if (!active() || failed) return;
    failed = true;
    rec.cleanup();
    try { rec.hls?.destroy(); } catch {}
    extra.onFail?.();
  };
  const position = () => {
    if (positioned) return true;
    if (video.readyState < 1 || !video.seekable?.length) return false;
    if (pendingSeek) {
      if (video.seeking || Math.abs(video.currentTime - target) > 0.25) return false;
      positioned = true;
      return true;
    }
    const ranges = video.seekable;
    const end = ranges.end(ranges.length - 1);
    target = behind > 0 ? end - behind : startAt;
    // Clamp to the nearest playable range, including discontinuities.
    let nearest = null;
    for (let i = 0; i < ranges.length; i++) {
      const point = Math.max(ranges.start(i), Math.min(target, Math.max(ranges.start(i), ranges.end(i) - 0.05)));
      if (nearest === null || Math.abs(point - target) < Math.abs(nearest - target)) nearest = point;
    }
    target = nearest;
    try { video.currentTime = target; pendingSeek = true; } catch { return false; }
    if (!video.seeking && Math.abs(video.currentTime - target) <= 0.25) positioned = true;
    return positioned;
  };
  const check = () => {
    if (!active()) return;
    const ready = position();
    if (!shouldPlay()) { video.pause(); started = false; }
    else if (ready && !started) { started = true; playMedia(video, !muted, () => active() && shouldPlay()); }
    if (shown || !ready || video.seeking || video.readyState < 2 || (needVideo && !video.videoWidth)) return;
    if (shouldPlay() && video.paused) return;
    shown = true;
    if (needVideo) video.hidden = false;
    extra.onPlay?.();
  };
  for (const event of ["loadedmetadata", "durationchange", "progress", "canplay", "loadeddata", "seeked", "playing"]) listen(event, check);
  listen("error", fail);
  const deadline = () => {
    check();
    if (!shown && shouldPlay()) fail();
  };
  if (window.Hls && window.Hls.isSupported()) {
    const hls = new window.Hls({
      enableWorker: true,
      lowLatencyMode: live,
      // Match the native UI's low-latency live HLS defaults. Explicit live sync
      // and buffer overrides can pin playback behind the current live edge.
      ...(!live ? {
        startPosition: behind > 0 ? -behind : (hasStart ? startAt : -1),
        liveSyncDuration: Math.max(1, behind),
        maxLiveSyncPlaybackRate: 1,
        maxBufferLength: 30,
        maxMaxBufferLength: 60,
        backBufferLength: 30,
        maxBufferSize: 30000000,
      } : {}),
    });
    rec.hls = hls;
    const on = (event, fn) => {
      const guarded = (...args) => { if (active()) fn(...args); };
      hls.on(event, guarded);
      removers.push(() => hls.off(event, guarded));
    };
    on(window.Hls.Events.MANIFEST_PARSED, check);
    on(window.Hls.Events.LEVEL_LOADED, check);
    let recovered = false;
    on(window.Hls.Events.ERROR, (_, data) => {
      if (!data?.fatal) return;
      if (!recovered && data.type === window.Hls.ErrorTypes?.MEDIA_ERROR) {
        recovered = true;
        try { hls.recoverMediaError(); return; } catch {}
      }
      fail();
    });
    hls.attachMedia(video);
    hls.loadSource(url);
  } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
    video.src = url;
  } else {
    stopPlayer(key);
    return false;
  }
  // Bounded startup polling complements metadata/seekable events.
  let polls = 0;
  const startupPoll = () => { check(); if (!shown && ++polls < 40) later(startupPoll, 200); };
  later(startupPoll, 200);
  later(deadline, needVideo ? 8000 : 6000);
  return true;
}

export function attachMpegts(video, url, key, muted = true, extra = {}) {
  stopPlayer(key);
  const lib = window.mpegts;
  if (!video || !url || !lib?.isSupported?.()) return false;
  video.muted = muted;
  video.autoplay = false;
  video.playsInline = true;
  video.setAttribute("playsinline", "");
  video.volume = mediaVolume();
  const player = lib.createPlayer({ type: "mpegts", isLive: true, url }, {
    enableWorker: true, liveBufferLatencyChasing: true,
    liveBufferLatencyMaxLatency: 1.5, liveBufferLatencyMinRemain: 0.3,
  });
  const rec = { hls: null, mpegts: player, video, url, live: true, source: "mpegts" };
  players.set(key, rec);
  let shown = false;
  const active = () => players.get(key) === rec;
  const fail = () => { if (!active()) return; stopPlayer(key); extra.onFail?.(); };
  const check = () => {
    if (!active() || shown || video.readyState < 2 || !video.videoWidth) return;
    shown = true; extra.onPlay?.();
  };
  video.addEventListener("playing", check);
  video.addEventListener("loadeddata", check);
  rec.cleanup = () => {
    video.removeEventListener("playing", check);
    video.removeEventListener("loadeddata", check);
    try { player.pause(); } catch {}
    try { player.unload(); player.detachMediaElement(); player.destroy(); } catch {}
  };
  player.on(lib.Events.ERROR, fail);
  try { player.attachMediaElement(video); player.load(); Promise.resolve(player.play()).catch(fail); }
  catch { fail(); return false; }
  return true;
}

export function attachWhep(video, url, key, muted = true, extra = {}) {
  stopPlayer(key);
  if (!video || !url || typeof window.RTCPeerConnection !== "function" || typeof window.fetch !== "function") return false;
  video.muted = muted;
  video.autoplay = false;
  video.playsInline = true;
  video.setAttribute("playsinline", "");
  video.volume = mediaVolume();
  const pc = new window.RTCPeerConnection(extra.rtcConfig || {});
  const controller = new AbortController();
  const rec = { hls: null, pc, video, url, live: true, source: "webrtc" };
  players.set(key, rec);
  let disposed = false, sessionUrl = "", shown = false;
  const active = () => !disposed && players.get(key) === rec;
  const check = () => {
    if (!active() || shown || video.readyState < 2 || !video.videoWidth) return;
    shown = true; extra.onPlay?.();
  };
  video.addEventListener("playing", check);
  video.addEventListener("loadeddata", check);
  pc.ontrack = (event) => {
    if (!active()) return;
    if (event.streams?.[0]) video.srcObject = event.streams[0];
    else { const stream = video.srcObject || new window.MediaStream(); stream.addTrack(event.track); video.srcObject = stream; }
    video.play().catch(() => {});
  };
  pc.onconnectionstatechange = () => { if (active() && pc.connectionState === "failed") fail(); };
  rec.cleanup = () => {
    if (disposed) return;
    disposed = true; controller.abort();
    video.removeEventListener("playing", check); video.removeEventListener("loadeddata", check);
    pc.ontrack = null; pc.onconnectionstatechange = null;
    try { pc.close(); } catch {}
    video.srcObject = null;
    if (sessionUrl) window.fetch(sessionUrl, { method: "DELETE", headers: extra.headers || {} }).catch(() => {});
  };
  function fail() { if (!active()) return; rec.cleanup(); extra.onFail?.(); }
  try {
    pc.addTransceiver("video", { direction: "recvonly" });
    pc.addTransceiver("audio", { direction: "recvonly" });
  } catch { fail(); return false; }
  (async () => {
    try {
      const offer = await pc.createOffer();
      if (!active()) return;
      await pc.setLocalDescription(offer);
      if (pc.iceGatheringState !== "complete") await new Promise((resolve) => {
        const finish = () => { clearTimeout(timer); pc.removeEventListener("icegatheringstatechange", done); resolve(); };
        const done = () => { if (pc.iceGatheringState === "complete") finish(); };
        const timer = setTimeout(finish, 1500);
        pc.addEventListener("icegatheringstatechange", done); done();
      });
      if (!active()) return;
      const headers = { Accept: "application/sdp", "Content-Type": "application/sdp", ...(extra.headers || {}) };
      const response = await window.fetch(url, { method: "POST", headers, body: pc.localDescription.sdp, signal: controller.signal });
      if (!response.ok) throw new Error(`WHEP ${response.status}`);
      const location = response.headers.get("Location");
      if (location) sessionUrl = new URL(location, url).href;
      const sdp = await response.text();
      if (!active()) return;
      await pc.setRemoteDescription({ type: "answer", sdp });
    } catch { fail(); }
  })();
  return true;
}

export function catchUpLive(p) {
  if (!p || !p.live || !p.video || p.source === "webrtc") return false;
  const video = p.video;
  try {
    if (video.paused) video.play().catch(() => {});
    let target = null;
    if (p.hls && p.hls.liveSyncPosition != null && Number.isFinite(p.hls.liveSyncPosition)) {
      target = p.hls.liveSyncPosition;
    } else if (video.buffered && video.buffered.length) {
      target = video.buffered.end(video.buffered.length - 1) - 1.2;
    }
    if (target != null && Number.isFinite(target) && target - video.currentTime > 2.5) {
      video.currentTime = Math.max(0, target);
      return true;
    }
  } catch {}
  return false;
}
