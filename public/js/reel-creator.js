/* ============================================================
   Reel Creator — full-screen 3-screen flow
   Screen 1: Record / select clips (camera-first, gallery fallback)
   Screen 2: Preview & edit (trim, speed, reorder, text timing, audio)
   Screen 3: Cover, caption & details, then Share
   ============================================================ */

const RC_MAX_CLIPS = 5
const RC_MAX_VIDEO_MB = 20
const RC_MIN_CLIP_SEC = 1
const RC_DURATIONS = [15, 30, 60, 90]
const RC_SPEEDS = [0.3, 0.5, 1, 2, 3]
const RC_EFFECTS = [
  { id: "normal", name: "Normal", css: "" },
  { id: "vivid", name: "Vivid", css: "contrast(1.2) saturate(1.4)" },
  { id: "mono", name: "Mono", css: "grayscale(1) contrast(1.1)" },
  { id: "warm", name: "Warm", css: "sepia(0.25) saturate(1.2)" },
  { id: "cool", name: "Cool", css: "hue-rotate(-15deg) saturate(1.1)" },
  { id: "fade", name: "Fade", css: "contrast(0.85) brightness(1.1)" },
]

const RC_ICONS = {
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"/></svg>',
  sparkle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l1.9 5.8L20 10l-6.1 1.2L12 17l-1.9-5.8L4 10l6.1-1.2z"/></svg>',
  speed: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>',
  timer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="13" r="8"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="9" y1="2" x2="15" y2="2"/></svg>',
  align: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="4" width="16" height="16" rx="2" stroke-dasharray="4 3"/><rect x="8" y="8" width="8" height="8" rx="1"/></svg>',
  flip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 8c2-3 5.5-5 9-5a9 9 0 0 1 9 9"/><path d="M21 16c-2 3-5.5 5-9 5a9 9 0 0 1-9-9"/><polyline points="21 3 21 8 16 8"/><polyline points="3 21 3 16 8 16"/></svg>',
  gallery: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>',
  note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>',
  undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 7 3 13 9 13"/><path d="M3 13a9 9 0 1 0 3-7.7"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
  text: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="4 7 4 4 20 4 20 7"/><line x1="12" y1="4" x2="12" y2="20"/><line x1="8" y1="20" x2="16" y2="20"/></svg>',
  sticker: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 1 1-9-9h1a8 8 0 0 1 8 8z"/><path d="M13 3v6a2 2 0 0 0 2 2h6"/></svg>',
  mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/><line x1="12" y1="19" x2="12" y2="22"/></svg>',
  camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M23 7l-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>',
}

let rcState = null

function rcFreshState() {
  return {
    screen: 1,
    clips: [], // { url (dataURL), duration, trimStart, trimEnd, speed, thumb }
    maxDuration: 30,
    speed: 1,
    timer: 0,
    align: false,
    effect: "normal",
    facing: "user",
    stream: null,
    recorder: null,
    recording: false,
    recordStart: 0,
    lastFrame: null, // ghost frame dataURL for Align
    overlays: [], // { type, content, visibleFrom, visibleTo, position: {x,y} }
    selectedOverlay: -1,
    selectedClip: -1,
    audio: null, // { trackId, title, artist, startTime, originalAudioVolume, musicVolume }
    voiceover: null, // { url (dataURL), volume }
    coverDataUrl: "",
    caption: "",
    location: "",
    taggedUsers: "",
    alsoShareToFeed: true,
    hideLikeCount: false,
    commentsOff: false,
    allowRemix: true,
    sharing: false,
  }
}

function rcTotalDuration() {
  return rcState.clips.reduce((sum, c) => sum + (c.trimEnd - c.trimStart) / (c.speed || 1), 0)
}

/* ---------- helpers ---------- */

function rcFileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(new Error("Could not read file"))
    reader.readAsDataURL(file)
  })
}

function rcBlobToDataUrl(blob) {
  return rcFileToDataUrl(blob)
}

/* Capture a still frame from a video URL at a given time -> dataURL */
function rcCaptureFrame(url, time = 0.1) {
  return new Promise((resolve) => {
    const v = document.createElement("video")
    v.muted = true
    v.playsInline = true
    v.preload = "auto"
    v.src = url
    v.crossOrigin = "anonymous"
    const bail = setTimeout(() => resolve(""), 5000)
    v.addEventListener("error", () => { clearTimeout(bail); resolve("") })
    v.addEventListener("loadeddata", () => {
      const seekTo = Math.min(time, Math.max(0, (v.duration || 1) - 0.05))
      const grab = () => {
        try {
          const canvas = document.createElement("canvas")
          const scale = Math.min(1, 320 / (v.videoWidth || 320))
          canvas.width = Math.round((v.videoWidth || 180) * scale)
          canvas.height = Math.round((v.videoHeight || 320) * scale)
          canvas.getContext("2d").drawImage(v, 0, 0, canvas.width, canvas.height)
          clearTimeout(bail)
          resolve(canvas.toDataURL("image/jpeg", 0.7))
        } catch {
          clearTimeout(bail)
          resolve("")
        }
      }
      if (Math.abs(v.currentTime - seekTo) < 0.05) grab()
      else {
        v.addEventListener("seeked", grab, { once: true })
        v.currentTime = seekTo
      }
    })
  })
}

function rcVideoDuration(url) {
  return new Promise((resolve) => {
    const v = document.createElement("video")
    v.preload = "metadata"
    v.src = url
    const bail = setTimeout(() => resolve(0), 5000)
    v.addEventListener("error", () => { clearTimeout(bail); resolve(0) })
    v.addEventListener("loadedmetadata", () => {
      clearTimeout(bail)
      if (isFinite(v.duration)) resolve(v.duration)
      else {
        // webm from MediaRecorder often reports Infinity: force duration discovery
        v.currentTime = 1e6
        v.addEventListener("durationchange", () => resolve(isFinite(v.duration) ? v.duration : 0), { once: true })
        setTimeout(() => resolve(isFinite(v.duration) ? v.duration : 0), 3000)
      }
    })
  })
}

/* ---------- entry point ---------- */

async function openReelCreator(prefill = {}) {
  rcState = rcFreshState()
  if (prefill.audioId) {
    rcState.audio = {
      trackId: Number(prefill.audioId),
      title: prefill.audioTitle || "Audio",
      artist: prefill.audioArtist || "",
      startTime: 0,
      originalAudioVolume: 1,
      musicVolume: 1,
    }
  }
  document.getElementById("rc-overlay")?.remove()
  const overlay = document.createElement("div")
  overlay.className = "rc-overlay"
  overlay.id = "rc-overlay"
  document.body.appendChild(overlay)
  document.body.style.overflow = "hidden"
  rcRender()
}

function rcDestroy() {
  rcStopCamera()
  rcState = null
  document.getElementById("rc-overlay")?.remove()
  document.body.style.overflow = ""
}

function rcTryClose() {
  if (!rcState || rcState.sharing) return
  if (rcState.clips.length === 0) return rcDestroy()
  const overlay = document.getElementById("rc-overlay")
  if (overlay.querySelector(".cp-discard")) return
  const box = document.createElement("div")
  box.className = "cp-discard"
  box.innerHTML = `
    <div class="cp-discard-box">
      <h4>Discard Reel?</h4>
      <p>If you leave, your clips and edits won't be saved.</p>
      <button class="cp-discard-confirm">Discard</button>
      <button class="cp-discard-cancel">Keep editing</button>
    </div>`
  overlay.appendChild(box)
  box.querySelector(".cp-discard-confirm").addEventListener("click", rcDestroy)
  box.querySelector(".cp-discard-cancel").addEventListener("click", () => box.remove())
}

function rcRender() {
  rcStopCamera()
  const overlay = document.getElementById("rc-overlay")
  if (!overlay || !rcState) return
  if (rcState.screen === 1) rcRenderRecord(overlay)
  else if (rcState.screen === 2) rcRenderEdit(overlay)
  else rcRenderDetails(overlay)
}

/* ============================================================
   Screen 1 — Record / Select Clips
   ============================================================ */

function rcRenderRecord(overlay) {
  const usedSec = rcTotalDuration()
  overlay.innerHTML = `
  <div class="rc-screen" role="dialog" aria-modal="true" aria-label="Create a Reel">
    <div class="rc-topbar">
      <button class="rc-icon-btn rc-close" aria-label="Close">${RC_ICONS.close}</button>
      <span style="font-weight:700;font-size:15px">New Reel</span>
      <span style="width:38px"></span>
    </div>

    <div class="rc-stage">
      <video id="rc-cam" autoplay muted playsinline class="${rcState.facing === "user" ? "mirrored" : ""}"></video>
      <img class="rc-ghost-frame hidden" id="rc-ghost" alt="" />
      <div class="rc-no-camera hidden" id="rc-no-cam">
        ${RC_ICONS.camera}
        <p>Camera unavailable</p>
        <button class="btn btn-primary btn-sm" id="rc-pick-fallback">Select video from computer</button>
      </div>
      <div class="rc-countdown hidden" id="rc-countdown"></div>

      <div class="rc-tools">
        <button class="rc-tool" data-tool="effects" aria-label="Effects">${RC_ICONS.sparkle}<span>Effects</span></button>
        <button class="rc-tool" data-tool="speed" aria-label="Speed">${RC_ICONS.speed}<span>${rcState.speed}x</span></button>
        <button class="rc-tool ${rcState.timer ? "active" : ""}" data-tool="timer" aria-label="Timer">${RC_ICONS.timer}<span>${rcState.timer ? rcState.timer + "s" : "Timer"}</span></button>
        <button class="rc-tool ${rcState.align ? "active" : ""}" data-tool="align" aria-label="Align">${RC_ICONS.align}<span>Align</span></button>
        <button class="rc-tool" data-tool="flip" aria-label="Flip camera">${RC_ICONS.flip}<span>Flip</span></button>
      </div>
      <div class="rc-picker hidden" id="rc-picker"></div>
    </div>

    <div class="rc-bottom">
      <div class="rc-audio-row">
        <button class="rc-audio-pill" id="rc-audio-btn">
          ${RC_ICONS.note}
          <span>${rcState.audio ? escapeHtml(rcState.audio.title) : "Add audio"}</span>
          <span class="change">${rcState.audio ? "Change" : ""}</span>
        </button>
      </div>
      <div class="rc-duration-row">
        ${RC_DURATIONS.map((d) => `<button class="rc-duration-chip ${rcState.maxDuration === d ? "active" : ""}" data-dur="${d}">${d}s</button>`).join("")}
      </div>
      <div class="rc-timeline" id="rc-timeline">
        ${rcState.clips.map((c) => `<div class="rc-timeline-seg" style="width:${(((c.trimEnd - c.trimStart) / (c.speed || 1)) / rcState.maxDuration) * 100}%"></div>`).join("")}
      </div>
      <div class="rc-record-row">
        <button class="rc-gallery-btn" id="rc-gallery" aria-label="Import from gallery">${RC_ICONS.gallery}</button>
        <button class="rc-record-btn" id="rc-record" aria-label="Hold to record"></button>
        <div class="rc-side-slot">
          ${rcState.clips.length > 0 ? `<button class="rc-undo-btn" id="rc-undo" aria-label="Remove last clip">${RC_ICONS.undo}</button><button class="rc-done-btn" id="rc-done" aria-label="Done">${RC_ICONS.check}</button>` : ""}
        </div>
      </div>
      <div style="text-align:center;font-size:12px;color:rgba(255,255,255,0.6)">${usedSec.toFixed(1)}s / ${rcState.maxDuration}s &middot; ${rcState.clips.length}/${RC_MAX_CLIPS} clips</div>
    </div>
    <input type="file" id="rc-file" accept="video/mp4,video/webm,video/quicktime" multiple hidden />
  </div>`

  overlay.querySelector(".rc-close").addEventListener("click", rcTryClose)

  // Duration chips
  overlay.querySelectorAll(".rc-duration-chip").forEach((chip) =>
    chip.addEventListener("click", () => {
      rcState.maxDuration = Number(chip.dataset.dur)
      rcRender()
    }),
  )

  // Tools
  const picker = overlay.querySelector("#rc-picker")
  const showPicker = (html) => {
    picker.innerHTML = html
    picker.classList.remove("hidden")
  }
  overlay.querySelectorAll(".rc-tool").forEach((tool) =>
    tool.addEventListener("click", async () => {
      const t = tool.dataset.tool
      if (t === "speed") {
        showPicker(RC_SPEEDS.map((s) => `<button class="rc-picker-chip ${rcState.speed === s ? "active" : ""}" data-speed="${s}">${s}x</button>`).join(""))
        picker.querySelectorAll("[data-speed]").forEach((b) =>
          b.addEventListener("click", () => { rcState.speed = Number(b.dataset.speed); rcRender() }),
        )
      } else if (t === "timer") {
        showPicker([0, 3, 10].map((s) => `<button class="rc-picker-chip ${rcState.timer === s ? "active" : ""}" data-timer="${s}">${s === 0 ? "Off" : s + "s"}</button>`).join(""))
        picker.querySelectorAll("[data-timer]").forEach((b) =>
          b.addEventListener("click", () => { rcState.timer = Number(b.dataset.timer); rcRender() }),
        )
      } else if (t === "effects") {
        showPicker(RC_EFFECTS.map((f) => `<button class="rc-picker-chip ${rcState.effect === f.id ? "active" : ""}" data-effect="${f.id}">${f.name}</button>`).join(""))
        picker.querySelectorAll("[data-effect]").forEach((b) =>
          b.addEventListener("click", () => {
            rcState.effect = b.dataset.effect
            const cam = document.getElementById("rc-cam")
            if (cam) cam.style.filter = RC_EFFECTS.find((f) => f.id === rcState.effect)?.css || ""
            picker.classList.add("hidden")
            rcRender()
          }),
        )
      } else if (t === "align") {
        rcState.align = !rcState.align
        rcUpdateGhost()
        tool.classList.toggle("active", rcState.align)
      } else if (t === "flip") {
        rcState.facing = rcState.facing === "user" ? "environment" : "user"
        await rcStartCamera()
      }
    }),
  )
  overlay.querySelector(".rc-stage").addEventListener("click", (e) => {
    if (e.target.closest(".rc-tools") || e.target.closest(".rc-picker")) return
    picker.classList.add("hidden")
  })

  // Gallery import
  const fileInput = overlay.querySelector("#rc-file")
  overlay.querySelector("#rc-gallery").addEventListener("click", () => fileInput.click())
  fileInput.addEventListener("change", async () => {
    const files = [...fileInput.files]
    fileInput.value = ""
    for (const file of files) {
      if (rcState.clips.length >= RC_MAX_CLIPS) { toast(`Maximum ${RC_MAX_CLIPS} clips`, true); break }
      if (file.size > RC_MAX_VIDEO_MB * 1024 * 1024) { toast(`"${file.name}" is over ${RC_MAX_VIDEO_MB}MB`, true); continue }
      try {
        const url = await rcFileToDataUrl(file)
        const duration = await rcVideoDuration(url)
        if (duration < RC_MIN_CLIP_SEC) { toast("Clip is shorter than 1 second", true); continue }
        const remaining = rcState.maxDuration - rcTotalDuration()
        if (remaining <= 0.2) { toast("Max Reel length reached", true); break }
        const thumb = await rcCaptureFrame(url)
        rcState.clips.push({ url, duration, trimStart: 0, trimEnd: Math.min(duration, remaining), speed: rcState.speed, thumb })
        rcState.lastFrame = await rcCaptureFrame(url, Math.max(0.1, duration - 0.15))
      } catch {
        toast("Could not read video file", true)
      }
    }
    rcRender()
  })

  // Undo last clip
  overlay.querySelector("#rc-undo")?.addEventListener("click", () => {
    rcState.clips.pop()
    rcRender()
  })

  // Done -> Screen 2
  overlay.querySelector("#rc-done")?.addEventListener("click", () => {
    rcState.screen = 2
    rcRender()
  })

  // Record button (press-and-hold)
  const recordBtn = overlay.querySelector("#rc-record")
  recordBtn.addEventListener("pointerdown", (e) => { e.preventDefault(); rcBeginRecord() })
  recordBtn.addEventListener("pointerup", () => rcEndRecord())
  recordBtn.addEventListener("pointerleave", () => rcEndRecord())

  // Audio picker
  overlay.querySelector("#rc-audio-btn").addEventListener("click", () => rcOpenAudioSheet())

  // Fallback file picker for no-camera environments
  overlay.querySelector("#rc-pick-fallback").addEventListener("click", () => fileInput.click())

  rcStartCamera()
}

function rcUpdateGhost() {
  const ghost = document.getElementById("rc-ghost")
  if (!ghost) return
  if (rcState.align && rcState.lastFrame) {
    ghost.src = rcState.lastFrame
    ghost.classList.remove("hidden")
  } else {
    ghost.classList.add("hidden")
  }
}

async function rcStartCamera() {
  rcStopCamera()
  const cam = document.getElementById("rc-cam")
  const noCam = document.getElementById("rc-no-cam")
  if (!cam) return
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: rcState.facing, aspectRatio: 9 / 16 },
      audio: true,
    })
    rcState.stream = stream
    cam.srcObject = stream
    cam.classList.toggle("mirrored", rcState.facing === "user")
    cam.style.filter = RC_EFFECTS.find((f) => f.id === rcState.effect)?.css || ""
    noCam?.classList.add("hidden")
    rcUpdateGhost()
  } catch {
    noCam?.classList.remove("hidden")
  }
}

function rcStopCamera() {
  if (rcState?.recorder && rcState.recording) {
    try { rcState.recorder.stop() } catch {}
    rcState.recording = false
  }
  rcState?.stream?.getTracks().forEach((t) => t.stop())
  if (rcState) rcState.stream = null
}

async function rcBeginRecord() {
  if (!rcState.stream || rcState.recording) return
  if (rcState.clips.length >= RC_MAX_CLIPS) return toast(`Maximum ${RC_MAX_CLIPS} clips`, true)
  const remaining = rcState.maxDuration - rcTotalDuration()
  if (remaining <= 0.2) return toast("Max Reel length reached", true)

  // Countdown timer (hands-free)
  if (rcState.timer > 0) {
    const cd = document.getElementById("rc-countdown")
    for (let i = rcState.timer; i > 0; i--) {
      cd.textContent = i
      cd.classList.remove("hidden")
      await new Promise((r) => setTimeout(r, 1000))
      if (!rcState) return
    }
    cd.classList.add("hidden")
  }

  const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9") ? "video/webm;codecs=vp9" : "video/webm"
  const chunks = []
  const recorder = new MediaRecorder(rcState.stream, { mimeType: mime, videoBitsPerSecond: 2_000_000 })
  recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data) }
  recorder.onstop = async () => {
    const elapsed = (Date.now() - rcState.recordStart) / 1000
    document.querySelector(".rc-timeline-seg.recording")?.remove()
    if (elapsed < RC_MIN_CLIP_SEC) {
      toast("Clip is shorter than 1 second", true)
      rcRender()
      return
    }
    const blob = new Blob(chunks, { type: "video/webm" })
    if (blob.size > RC_MAX_VIDEO_MB * 1024 * 1024) {
      toast("Recording is too large", true)
      rcRender()
      return
    }
    const url = await rcBlobToDataUrl(blob)
    const duration = Math.min(elapsed, rcState.maxDuration - rcTotalDuration())
    const thumb = await rcCaptureFrame(url)
    rcState.clips.push({ url, duration: elapsed, trimStart: 0, trimEnd: duration, speed: rcState.speed, thumb })
    rcState.lastFrame = await rcCaptureFrame(url, Math.max(0.1, elapsed - 0.15))
    rcRender()
  }
  rcState.recorder = recorder
  rcState.recording = true
  rcState.recordStart = Date.now()
  recorder.start()

  document.getElementById("rc-record")?.classList.add("recording")
  const timeline = document.getElementById("rc-timeline")
  const seg = document.createElement("div")
  seg.className = "rc-timeline-seg recording"
  seg.style.width = "0%"
  timeline?.appendChild(seg)

  // Grow the live segment; auto-stop at the max duration limit
  const tick = () => {
    if (!rcState?.recording) return
    const elapsed = (Date.now() - rcState.recordStart) / 1000
    seg.style.width = `${Math.min(100, ((elapsed / (rcState.speed || 1)) / rcState.maxDuration) * 100)}%`
    if (rcTotalDuration() + elapsed >= rcState.maxDuration) rcEndRecord()
    else requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}

function rcEndRecord() {
  if (!rcState?.recording) return
  rcState.recording = false
  document.getElementById("rc-record")?.classList.remove("recording")
  try { rcState.recorder.stop() } catch {}
}

/* ============================================================
   Audio sheet (shared by Screen 1 & 2)
   ============================================================ */

async function rcOpenAudioSheet() {
  const screen = document.querySelector(".rc-screen")
  screen.querySelector(".rc-audio-sheet")?.remove()
  const sheet = document.createElement("div")
  sheet.className = "rc-audio-sheet"
  sheet.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between">
      <strong>Audio</strong>
      <button class="rc-icon-btn rc-sheet-close" aria-label="Close audio picker">${RC_ICONS.close}</button>
    </div>
    <input type="search" class="rc-input" id="rc-audio-search" placeholder="Search audio..." aria-label="Search audio" />
    <div class="rc-audio-list" id="rc-audio-list"><div class="spinner" style="margin:16px auto"></div></div>
    ${rcState.audio ? `
    <div class="rc-range-row"><span>Original audio</span><input type="range" id="rc-vol-orig" min="0" max="100" value="${Math.round((rcState.audio.originalAudioVolume ?? 1) * 100)}" aria-label="Original audio volume" /></div>
    <div class="rc-range-row"><span>Music</span><input type="range" id="rc-vol-music" min="0" max="100" value="${Math.round((rcState.audio.musicVolume ?? 1) * 100)}" aria-label="Music volume" /></div>
    <div class="rc-range-row"><span>Start at</span><input type="range" id="rc-audio-start" min="0" max="60" step="1" value="${rcState.audio.startTime || 0}" aria-label="Song start position" /><span id="rc-audio-start-label">${rcState.audio.startTime || 0}s</span></div>
    ` : ""}
  `
  screen.appendChild(sheet)
  sheet.querySelector(".rc-sheet-close").addEventListener("click", () => sheet.remove())

  const volOrig = sheet.querySelector("#rc-vol-orig")
  const volMusic = sheet.querySelector("#rc-vol-music")
  const startInput = sheet.querySelector("#rc-audio-start")
  volOrig?.addEventListener("input", () => { rcState.audio.originalAudioVolume = Number(volOrig.value) / 100 })
  volMusic?.addEventListener("input", () => { rcState.audio.musicVolume = Number(volMusic.value) / 100 })
  startInput?.addEventListener("input", () => {
    rcState.audio.startTime = Number(startInput.value)
    sheet.querySelector("#rc-audio-start-label").textContent = `${startInput.value}s`
  })

  const list = sheet.querySelector("#rc-audio-list")
  const renderTracks = (tracks) => {
    list.innerHTML = `
      <button class="rc-audio-item" data-track="0">
        <span class="icon">${RC_ICONS.mic}</span>
        <span style="flex:1"><span style="display:block;font-weight:600">Original Audio</span><span class="sub">Your clip's own sound</span></span>
        ${!rcState.audio ? '<span class="sub">Selected</span>' : ""}
      </button>
      ${tracks.map((t) => `
      <button class="rc-audio-item" data-track="${t.id}" data-title="${escapeHtml(t.title)}" data-artist="${escapeHtml(t.artist_name || "")}">
        <span class="icon">${RC_ICONS.note}</span>
        <span style="flex:1"><span style="display:block;font-weight:600">${escapeHtml(t.title)}</span><span class="sub">${escapeHtml(t.artist_name || "Unknown")} &middot; ${t.reel_count} ${t.reel_count === 1 ? "reel" : "reels"}</span></span>
        ${rcState.audio?.trackId === t.id ? '<span class="sub">Selected</span>' : ""}
      </button>`).join("")}`
    list.querySelectorAll(".rc-audio-item").forEach((btn) =>
      btn.addEventListener("click", () => {
        const id = Number(btn.dataset.track)
        if (id === 0) {
          rcState.audio = null
        } else {
          // Spec edge case: adding music over clips recorded with ambient sound
          const keepOriginal = rcState.clips.length === 0 || confirm("Keep your clips' original sound under the music? Press Cancel to mute it.")
          rcState.audio = {
            trackId: id,
            title: btn.dataset.title,
            artist: btn.dataset.artist,
            startTime: 0,
            originalAudioVolume: keepOriginal ? 0.6 : 0,
            musicVolume: 1,
          }
        }
        sheet.remove()
        rcRender()
      }),
    )
  }

  const load = async (q = "") => {
    try {
      const { tracks } = await api(`/api/audio${q ? `?q=${encodeURIComponent(q)}` : ""}`)
      renderTracks(tracks)
    } catch (err) {
      list.innerHTML = `<div class="rc-error">${escapeHtml(err.message)}</div>`
    }
  }
  let searchTimer
  sheet.querySelector("#rc-audio-search").addEventListener("input", (e) => {
    clearTimeout(searchTimer)
    searchTimer = setTimeout(() => load(e.target.value.trim()), 300)
  })
  load()
}

/* ============================================================
   Screen 2 — Preview & Edit
   ============================================================ */

function rcRenderEdit(overlay) {
  const total = rcTotalDuration()
  overlay.innerHTML = `
  <div class="rc-screen" role="dialog" aria-modal="true" aria-label="Edit Reel">
    <div class="rc-topbar">
      <button class="rc-icon-btn rc-back" aria-label="Back">${RC_ICONS.back}</button>
      <span style="font-weight:700;font-size:15px">Edit</span>
      <button class="rc-next-btn" id="rc-next">Next</button>
    </div>

    <div class="rc-stage" id="rc-edit-stage">
      <video id="rc-preview" playsinline muted autoplay style="filter:${RC_EFFECTS.find((f) => f.id === rcState.effect)?.css || "none"}"></video>
      ${rcState.overlays.map((o, i) => `
        <div class="rc-ov-text ${rcState.selectedOverlay === i ? "selected" : ""}" data-ov="${i}" style="left:${o.position.x}%;top:${o.position.y}%">${escapeHtml(o.content)}</div>`).join("")}
    </div>

    <div class="rc-edit-tools">
      <button class="rc-tool" id="rc-add-text" aria-label="Add text">${RC_ICONS.text}<span>Text</span></button>
      <button class="rc-tool" id="rc-add-sticker" aria-label="Add sticker">${RC_ICONS.sticker}<span>Sticker</span></button>
      <button class="rc-tool ${rcState.voiceover ? "active" : ""}" id="rc-voiceover" aria-label="Voiceover">${RC_ICONS.mic}<span>Voiceover</span></button>
      <button class="rc-tool" id="rc-edit-audio" aria-label="Audio">${RC_ICONS.note}<span>Audio</span></button>
    </div>

    <div class="rc-edit-bottom">
      ${rcState.selectedOverlay >= 0 ? rcOverlayControlsHtml() : rcState.selectedClip >= 0 ? rcClipControlsHtml() : ""}
      <div class="rc-filmstrip" id="rc-filmstrip">
        ${rcState.clips.map((c, i) => `
          <button class="rc-film-seg ${rcState.selectedClip === i ? "selected" : ""}" data-clip="${i}" style="background-image:url('${c.thumb || ""}');background-size:cover" aria-label="Clip ${i + 1}">
            <span class="dur">${((c.trimEnd - c.trimStart) / (c.speed || 1)).toFixed(1)}s</span>
          </button>`).join("")}
        <button class="rc-film-add" id="rc-film-add" aria-label="Add more clips">+</button>
      </div>
      <div style="text-align:center;font-size:12px;color:rgba(255,255,255,0.6)">${total.toFixed(1)}s total</div>
    </div>
  </div>`

  overlay.querySelector(".rc-back").addEventListener("click", () => { rcState.screen = 1; rcState.selectedClip = -1; rcState.selectedOverlay = -1; rcRender() })
  overlay.querySelector("#rc-next").addEventListener("click", () => { rcState.screen = 3; rcState.selectedClip = -1; rcState.selectedOverlay = -1; rcRender() })
  overlay.querySelector("#rc-film-add").addEventListener("click", () => { rcState.screen = 1; rcRender() })

  // Clip selection
  overlay.querySelectorAll(".rc-film-seg").forEach((seg) =>
    seg.addEventListener("click", () => {
      rcState.selectedClip = Number(seg.dataset.clip)
      rcState.selectedOverlay = -1
      rcRender()
    }),
  )
  rcWireClipControls(overlay)
  rcWireOverlayControls(overlay)

  // Text overlay
  overlay.querySelector("#rc-add-text").addEventListener("click", () => {
    const content = prompt("Enter text:")
    if (!content?.trim()) return
    rcState.overlays.push({ type: "text", content: content.trim().slice(0, 200), visibleFrom: 0, visibleTo: 0, position: { x: 50, y: 40 } })
    rcState.selectedOverlay = rcState.overlays.length - 1
    rcState.selectedClip = -1
    rcRender()
  })

  // Sticker overlay (hashtag / mention / location as timed text stickers)
  overlay.querySelector("#rc-add-sticker").addEventListener("click", () => {
    const kind = prompt("Sticker type: hashtag, mention, or location")?.trim().toLowerCase()
    if (!["hashtag", "mention", "location"].includes(kind)) return
    const value = prompt(kind === "hashtag" ? "Hashtag (without #):" : kind === "mention" ? "Username (without @):" : "Location name:")?.trim()
    if (!value) return
    const content = kind === "hashtag" ? `#${value}` : kind === "mention" ? `@${value}` : `\u{1F4CD} ${value}`
    rcState.overlays.push({ type: "sticker", content: content.slice(0, 200), visibleFrom: 0, visibleTo: 0, position: { x: 50, y: 60 }, data: { stickerType: kind } })
    rcState.selectedOverlay = rcState.overlays.length - 1
    rcState.selectedClip = -1
    rcRender()
  })

  // Voiceover
  overlay.querySelector("#rc-voiceover").addEventListener("click", () => rcRecordVoiceover())

  // Audio
  overlay.querySelector("#rc-edit-audio").addEventListener("click", () => rcOpenAudioSheet())

  // Overlay select + drag on stage
  overlay.querySelectorAll(".rc-ov-text").forEach((el) => {
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault()
      const i = Number(el.dataset.ov)
      if (rcState.selectedOverlay !== i) {
        rcState.selectedOverlay = i
        rcState.selectedClip = -1
        rcRender()
        return
      }
      const stage = document.getElementById("rc-edit-stage")
      const move = (ev) => {
        const rect = stage.getBoundingClientRect()
        const x = Math.min(95, Math.max(5, ((ev.clientX - rect.left) / rect.width) * 100))
        const y = Math.min(95, Math.max(5, ((ev.clientY - rect.top) / rect.height) * 100))
        rcState.overlays[i].position = { x: Math.round(x), y: Math.round(y) }
        el.style.left = x + "%"
        el.style.top = y + "%"
      }
      const up = () => {
        window.removeEventListener("pointermove", move)
        window.removeEventListener("pointerup", up)
      }
      window.addEventListener("pointermove", move)
      window.addEventListener("pointerup", up)
    })
  })

  rcStartPreview(overlay.querySelector("#rc-preview"))
}

function rcClipControlsHtml() {
  const i = rcState.selectedClip
  const c = rcState.clips[i]
  if (!c) return ""
  return `
  <div class="rc-seg-actions" id="rc-clip-controls">
    <button class="rc-picker-chip" id="rc-clip-left" ${i === 0 ? "disabled" : ""} aria-label="Move clip earlier">&#8249; Move</button>
    <button class="rc-picker-chip" id="rc-clip-right" ${i === rcState.clips.length - 1 ? "disabled" : ""} aria-label="Move clip later">Move &#8250;</button>
    ${RC_SPEEDS.map((s) => `<button class="rc-picker-chip ${c.speed === s ? "active" : ""}" data-clipspeed="${s}">${s}x</button>`).join("")}
    <button class="rc-picker-chip" id="rc-clip-delete" aria-label="Delete clip">${RC_ICONS.trash} Delete</button>
  </div>
  <div class="rc-range-row"><span>Start</span><input type="range" id="rc-trim-start" min="0" max="${c.duration.toFixed(1)}" step="0.1" value="${c.trimStart}" aria-label="Trim start" /><span>${c.trimStart.toFixed(1)}s</span></div>
  <div class="rc-range-row"><span>End</span><input type="range" id="rc-trim-end" min="0" max="${c.duration.toFixed(1)}" step="0.1" value="${c.trimEnd}" aria-label="Trim end" /><span>${c.trimEnd.toFixed(1)}s</span></div>`
}

function rcWireClipControls(overlay) {
  const i = rcState.selectedClip
  const c = rcState.clips[i]
  if (!c || !overlay.querySelector("#rc-clip-controls")) return
  overlay.querySelector("#rc-clip-left")?.addEventListener("click", () => {
    ;[rcState.clips[i - 1], rcState.clips[i]] = [rcState.clips[i], rcState.clips[i - 1]]
    rcState.selectedClip = i - 1
    rcRender()
  })
  overlay.querySelector("#rc-clip-right")?.addEventListener("click", () => {
    ;[rcState.clips[i + 1], rcState.clips[i]] = [rcState.clips[i], rcState.clips[i + 1]]
    rcState.selectedClip = i + 1
    rcRender()
  })
  overlay.querySelectorAll("[data-clipspeed]").forEach((b) =>
    b.addEventListener("click", () => { c.speed = Number(b.dataset.clipspeed); rcRender() }),
  )
  overlay.querySelector("#rc-clip-delete").addEventListener("click", () => {
    rcState.clips.splice(i, 1)
    rcState.selectedClip = -1
    if (rcState.clips.length === 0) rcState.screen = 1
    rcRender()
  })
  const startInput = overlay.querySelector("#rc-trim-start")
  const endInput = overlay.querySelector("#rc-trim-end")
  startInput.addEventListener("change", () => {
    c.trimStart = Math.min(Number(startInput.value), c.trimEnd - 0.5)
    rcRender()
  })
  endInput.addEventListener("change", () => {
    c.trimEnd = Math.max(Number(endInput.value), c.trimStart + 0.5)
    rcRender()
  })
}

function rcOverlayControlsHtml() {
  const o = rcState.overlays[rcState.selectedOverlay]
  if (!o) return ""
  const total = Math.max(1, rcTotalDuration())
  const to = o.visibleTo > 0 ? o.visibleTo : total
  return `
  <div class="rc-seg-actions" id="rc-ov-controls">
    <span style="font-size:13px;color:rgba(255,255,255,0.75)">"${escapeHtml(o.content.slice(0, 24))}" timing</span>
    <button class="rc-picker-chip" id="rc-ov-delete" aria-label="Delete overlay">${RC_ICONS.trash} Delete</button>
  </div>
  <div class="rc-range-row"><span>Show at</span><input type="range" id="rc-ov-from" min="0" max="${total.toFixed(1)}" step="0.1" value="${Math.min(o.visibleFrom, total)}" aria-label="Overlay visible from" /><span>${Math.min(o.visibleFrom, total).toFixed(1)}s</span></div>
  <div class="rc-range-row"><span>Hide at</span><input type="range" id="rc-ov-to" min="0" max="${total.toFixed(1)}" step="0.1" value="${Math.min(to, total)}" aria-label="Overlay visible to" /><span>${Math.min(to, total).toFixed(1)}s</span></div>`
}

function rcWireOverlayControls(overlay) {
  const o = rcState.overlays[rcState.selectedOverlay]
  if (!o || !overlay.querySelector("#rc-ov-controls")) return
  const total = Math.max(1, rcTotalDuration())
  overlay.querySelector("#rc-ov-delete").addEventListener("click", () => {
    rcState.overlays.splice(rcState.selectedOverlay, 1)
    rcState.selectedOverlay = -1
    rcRender()
  })
  const fromInput = overlay.querySelector("#rc-ov-from")
  const toInput = overlay.querySelector("#rc-ov-to")
  fromInput.addEventListener("change", () => {
    // Clamp timing to the actual Reel duration
    o.visibleFrom = Math.min(Number(fromInput.value), total)
    if (o.visibleTo > 0 && o.visibleTo < o.visibleFrom) o.visibleTo = o.visibleFrom + 0.5
    rcRender()
  })
  toInput.addEventListener("change", () => {
    o.visibleTo = Math.max(Number(toInput.value), o.visibleFrom + 0.2)
    rcRender()
  })
}

async function rcRecordVoiceover() {
  if (rcState.voiceover) {
    if (confirm("Remove existing voiceover?")) {
      rcState.voiceover = null
      rcRender()
    }
    return
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    const chunks = []
    const recorder = new MediaRecorder(stream)
    recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data) }
    toast("Recording voiceover... click Voiceover again to stop")
    const btn = document.getElementById("rc-voiceover")
    btn.classList.add("active")
    const maxLen = Math.min(rcTotalDuration() * 1000, 60_000)
    const stop = () => {
      try { recorder.stop() } catch {}
      stream.getTracks().forEach((t) => t.stop())
      btn.removeEventListener("click", stop)
    }
    recorder.onstop = async () => {
      const blob = new Blob(chunks, { type: "audio/webm" })
      const url = await rcBlobToDataUrl(blob)
      rcState.voiceover = { url, volume: 1 }
      toast("Voiceover added")
      rcRender()
    }
    recorder.start()
    // Second click on the button (or hitting the reel's length) stops recording
    setTimeout(() => btn.addEventListener("click", stop, { once: true }), 100)
    setTimeout(stop, maxLen)
  } catch {
    toast("Microphone unavailable", true)
  }
}

/* Sequential trimmed/sped-up preview loop; also drives overlay timing */
function rcStartPreview(video) {
  if (!video || rcState.clips.length === 0) return
  let idx = 0
  const loadClip = (i) => {
    idx = i
    const c = rcState.clips[i]
    video.src = c.url
    video.playbackRate = Math.max(0.3, Math.min(c.speed || 1, 3))
    video.addEventListener("loadedmetadata", () => { if (c.trimStart > 0) video.currentTime = c.trimStart }, { once: true })
    video.play().catch(() => {})
  }
  video.addEventListener("ended", () => loadClip((idx + 1) % rcState.clips.length))
  video.addEventListener("timeupdate", () => {
    const c = rcState.clips[idx]
    if (!c) return
    if (c.trimEnd > c.trimStart && video.currentTime >= c.trimEnd) {
      loadClip((idx + 1) % rcState.clips.length)
      return
    }
    // Timed overlay visibility in preview
    let elapsed = 0
    for (let i = 0; i < idx; i++) elapsed += (rcState.clips[i].trimEnd - rcState.clips[i].trimStart) / (rcState.clips[i].speed || 1)
    elapsed += Math.max(0, video.currentTime - c.trimStart) / (c.speed || 1)
    document.querySelectorAll(".rc-ov-text").forEach((el) => {
      const o = rcState.overlays[Number(el.dataset.ov)]
      if (!o) return
      const visible = elapsed >= (o.visibleFrom || 0) && (!(o.visibleTo > 0) || elapsed <= o.visibleTo)
      el.style.opacity = visible ? "1" : "0.15"
    })
  })
  loadClip(0)
}

/* ============================================================
   Screen 3 — Cover, Caption & Details
   ============================================================ */

function rcRenderDetails(overlay) {
  overlay.innerHTML = `
  <div class="rc-screen" role="dialog" aria-modal="true" aria-label="Share Reel">
    <div class="rc-topbar">
      <button class="rc-icon-btn rc-back" aria-label="Back">${RC_ICONS.back}</button>
      <span style="font-weight:700;font-size:15px">New Reel</span>
      <span style="width:38px"></span>
    </div>
    <div class="rc-details">
      <div class="rc-details-cols">
        <div class="rc-details-preview">
          <video id="rc-final-preview" playsinline muted autoplay loop ${rcState.coverDataUrl ? `poster="${rcState.coverDataUrl}"` : ""}></video>
          <button class="rc-cover-btn" id="rc-cover-btn">Select cover</button>
        </div>
        <div style="flex:1;display:flex;flex-direction:column;gap:12px;min-width:0">
          <div class="rc-field">
            <label for="rc-caption">Caption</label>
            <textarea class="rc-input" id="rc-caption" rows="4" maxlength="2200" placeholder="Write a caption... #hashtags and @mentions work">${escapeHtml(rcState.caption)}</textarea>
          </div>
          <div class="rc-field">
            <label for="rc-location">Add location</label>
            <input class="rc-input" id="rc-location" maxlength="120" placeholder="e.g. Lahore, Pakistan" value="${escapeHtml(rcState.location)}" />
          </div>
          <div class="rc-field">
            <label for="rc-tags">Tag people</label>
            <input class="rc-input" id="rc-tags" placeholder="@username, @username" value="${escapeHtml(rcState.taggedUsers)}" />
          </div>
        </div>
      </div>
      <div class="rc-cover-strip hidden" id="rc-cover-strip"></div>
      <label class="rc-toggle-row"><span>Also share to Feed</span><input type="checkbox" id="rc-feed" ${rcState.alsoShareToFeed ? "checked" : ""} /></label>
      <details class="rc-advanced">
        <summary>Advanced settings</summary>
        <label class="rc-toggle-row"><span>Hide like and view counts</span><input type="checkbox" id="rc-hidelikes" ${rcState.hideLikeCount ? "checked" : ""} /></label>
        <label class="rc-toggle-row"><span>Turn off commenting</span><input type="checkbox" id="rc-commentsoff" ${rcState.commentsOff ? "checked" : ""} /></label>
        <label class="rc-toggle-row"><span>Allow remixing</span><input type="checkbox" id="rc-remix" ${rcState.allowRemix ? "checked" : ""} /></label>
      </details>
      <div class="rc-upload-progress hidden" id="rc-progress"><div></div></div>
      <div class="rc-error hidden" id="rc-share-error"></div>
      <button class="rc-share-btn" id="rc-share">Share</button>
    </div>
    <input type="file" id="rc-cover-file" accept="image/jpeg,image/png,image/webp" hidden />
  </div>`

  overlay.querySelector(".rc-back").addEventListener("click", () => { rcSyncDetailsForm(); rcState.screen = 2; rcRender() })

  rcStartPreview(overlay.querySelector("#rc-final-preview"))

  // Cover frame picker
  overlay.querySelector("#rc-cover-btn").addEventListener("click", async () => {
    const strip = overlay.querySelector("#rc-cover-strip")
    if (!strip.classList.contains("hidden")) return strip.classList.add("hidden")
    strip.classList.remove("hidden")
    strip.innerHTML = '<div class="spinner" style="margin:8px auto"></div>'
    const c = rcState.clips[0]
    const span = c.trimEnd - c.trimStart
    const times = [0, 0.25, 0.5, 0.75, 0.95].map((f) => c.trimStart + span * f)
    const frames = await Promise.all(times.map((t) => rcCaptureFrame(c.url, t)))
    strip.innerHTML = frames
      .filter(Boolean)
      .map((f, i) => `<button class="rc-cover-frame ${rcState.coverDataUrl === f ? "selected" : ""}" data-frame="${i}" aria-label="Cover frame ${i + 1}"><img src="${f}" alt="" /></button>`)
      .join("") + '<button class="rc-cover-frame" id="rc-cover-upload" aria-label="Upload custom cover" style="display:flex;align-items:center;justify-content:center;color:#fff;font-size:11px">Upload</button>'
    strip.querySelectorAll("[data-frame]").forEach((btn) =>
      btn.addEventListener("click", () => {
        rcState.coverDataUrl = btn.querySelector("img").src
        strip.querySelectorAll(".rc-cover-frame").forEach((b) => b.classList.remove("selected"))
        btn.classList.add("selected")
        overlay.querySelector("#rc-final-preview").poster = rcState.coverDataUrl
      }),
    )
    strip.querySelector("#rc-cover-upload").addEventListener("click", () => overlay.querySelector("#rc-cover-file").click())
  })
  overlay.querySelector("#rc-cover-file").addEventListener("change", async (e) => {
    const file = e.target.files[0]
    if (!file) return
    rcState.coverDataUrl = await rcFileToDataUrl(file)
    overlay.querySelector("#rc-final-preview").poster = rcState.coverDataUrl
    toast("Custom cover set")
  })

  overlay.querySelector("#rc-share").addEventListener("click", () => rcShare(overlay))
}

function rcSyncDetailsForm() {
  const g = (id) => document.getElementById(id)
  if (!g("rc-caption")) return
  rcState.caption = g("rc-caption").value
  rcState.location = g("rc-location").value
  rcState.taggedUsers = g("rc-tags").value
  rcState.alsoShareToFeed = g("rc-feed").checked
  rcState.hideLikeCount = g("rc-hidelikes").checked
  rcState.commentsOff = g("rc-commentsoff").checked
  rcState.allowRemix = g("rc-remix").checked
}

async function rcShare(overlay) {
  rcSyncDetailsForm()
  if (rcState.clips.length === 0) return toast("Add at least one clip", true)
  if (rcState.sharing) return
  rcState.sharing = true

  const shareBtn = overlay.querySelector("#rc-share")
  const progress = overlay.querySelector("#rc-progress")
  const errorEl = overlay.querySelector("#rc-share-error")
  shareBtn.disabled = true
  shareBtn.textContent = "Sharing..."
  progress.classList.remove("hidden")
  errorEl.classList.add("hidden")

  // Default cover to the first frame when none was chosen
  if (!rcState.coverDataUrl) rcState.coverDataUrl = rcState.clips[0].thumb || (await rcCaptureFrame(rcState.clips[0].url, rcState.clips[0].trimStart + 0.1))

  const overlays = rcState.overlays.map((o) => ({
    type: o.type,
    content: o.content,
    data: o.data || {},
    visibleFrom: o.visibleFrom,
    visibleTo: o.visibleTo,
    position: o.position,
  }))
  if (rcState.voiceover) {
    overlays.push({ type: "voiceover", content: "", data: rcState.voiceover, visibleFrom: 0, visibleTo: 0, position: {} })
  }

  const payload = JSON.stringify({
    clips: rcState.clips.map((c) => ({ url: c.url, trimStart: c.trimStart, trimEnd: c.trimEnd, speed: c.speed })),
    coverImageUrl: rcState.coverDataUrl,
    caption: rcState.caption,
    location: rcState.location,
    taggedUsers: rcState.taggedUsers.split(",").map((s) => s.trim()).filter(Boolean),
    overlays,
    audio: rcState.audio,
    alsoShareToFeed: rcState.alsoShareToFeed,
    hideLikeCount: rcState.hideLikeCount,
    commentsOff: rcState.commentsOff,
    allowRemix: rcState.allowRemix,
  })

  // XHR for real upload progress (video payloads are large)
  const xhr = new XMLHttpRequest()
  xhr.open("POST", "/api/reels")
  xhr.setRequestHeader("Content-Type", "application/json")
  xhr.upload.addEventListener("progress", (e) => {
    if (e.lengthComputable) progress.firstElementChild.style.width = `${Math.round((e.loaded / e.total) * 100)}%`
  })
  xhr.addEventListener("load", () => {
    rcState.sharing = false
    if (xhr.status >= 200 && xhr.status < 300) {
      let id = null
      try { id = JSON.parse(xhr.responseText).id } catch {}
      toast("Your Reel has been shared!")
      rcDestroy()
      window.location.href = id ? `/reels/${id}` : "/reels"
    } else {
      let msg = "Failed to publish Reel"
      try { msg = JSON.parse(xhr.responseText).error || msg } catch {}
      errorEl.textContent = msg
      errorEl.classList.remove("hidden")
      progress.classList.add("hidden")
      shareBtn.disabled = false
      shareBtn.textContent = "Share"
    }
  })
  xhr.addEventListener("error", () => {
    rcState.sharing = false
    errorEl.textContent = "Network error. Your edits are kept - try Share again."
    errorEl.classList.remove("hidden")
    progress.classList.add("hidden")
    shareBtn.disabled = false
    shareBtn.textContent = "Share"
  })
  xhr.send(payload)
}
