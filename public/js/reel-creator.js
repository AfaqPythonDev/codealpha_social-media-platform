/* ============ Reel creator: record/select -> edit -> details -> publish ============ */
/* Global entry: openReelCreator(prefillAudio?) where prefillAudio = { trackId, title, artist } */

const RC_ICONS = {
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"/></svg>',
  sparkle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 3l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/></svg>',
  speed: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5"/><path d="M9 2h6"/></svg>',
  timer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="13" r="8"/><path d="M12 13V9"/><path d="M10 2h4"/></svg>',
  align: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="4" width="16" height="16" rx="3" stroke-dasharray="4 3"/><circle cx="12" cy="12" r="3"/></svg>',
  flip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 8a9 9 0 0 1 15.5-3L21 7"/><path d="M21 16a9 9 0 0 1-15.5 3L3 17"/><polyline points="21 3 21 7 17 7"/><polyline points="3 21 3 17 7 17"/></svg>',
  gallery: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"/></svg>',
  note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
  text: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="4 7 4 4 20 4 20 7"/><line x1="12" y1="4" x2="12" y2="20"/><line x1="8" y1="20" x2="16" y2="20"/></svg>',
  sticker: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 12V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h6"/><path d="M20 12h-6a2 2 0 0 0-2 2v6z"/></svg>',
  mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1"/><line x1="12" y1="19" x2="12" y2="22"/></svg>',
  camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="44" height="44"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
}

const rcState = {
  open: false,
  screen: 1,
  segments: [], // { url (dataURL/objectURL), blobUrl, duration, speed, trimStart, trimEnd }
  maxDuration: 30,
  recordSpeed: 1,
  timerSecs: 0,
  effect: "",
  audio: null, // { trackId, title, artist } or null => Original Audio
  audioVolumes: { original: 1, music: 1 },
  voiceover: null, // { url (dataURL), originalVolume, voiceVolume }
  overlays: [], // { type:'text'|'sticker', content, visibleFrom, visibleTo, position:{x,y} }
  coverDataUrl: "",
  details: { caption: "", location: "", taggedUsers: "", alsoShareToFeed: true, hideLikeCount: false, commentsOff: false, allowRemix: true },
  stream: null,
  recorder: null,
  facing: "user",
  selectedSeg: -1,
  ghostFrame: "",
}

const RC_EFFECTS = [
  { name: "None", css: "" },
  { name: "Vivid", css: "saturate(1.6) contrast(1.1)" },
  { name: "Mono", css: "grayscale(1)" },
  { name: "Warm", css: "sepia(0.45) saturate(1.3)" },
  { name: "Cool", css: "hue-rotate(25deg) saturate(1.1)" },
  { name: "Fade", css: "contrast(0.85) brightness(1.15) saturate(0.8)" },
]

function rcTotalDuration() {
  return rcState.segments.reduce((s, seg) => s + (seg.trimEnd - seg.trimStart) / (seg.speed || 1), 0)
}

/* ---------- helpers ---------- */

function rcBlobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result)
    r.onerror = reject
    r.readAsDataURL(blob)
  })
}

function rcCaptureFrame(videoUrl, time) {
  return new Promise((resolve) => {
    const v = document.createElement("video")
    v.crossOrigin = "anonymous"
    v.muted = true
    v.playsInline = true
    v.src = videoUrl
    v.addEventListener("error", () => resolve(""))
    v.addEventListener("loadeddata", () => {
      const seekTo = Math.min(time, Math.max(0, (v.duration || 1) - 0.05))
      const capture = () => {
        try {
          const c = document.createElement("canvas")
          c.width = Math.min(v.videoWidth || 360, 540)
          c.height = Math.round(c.width * ((v.videoHeight || 640) / (v.videoWidth || 360)))
          c.getContext("2d").drawImage(v, 0, 0, c.width, c.height)
          resolve(c.toDataURL("image/jpeg", 0.75))
        } catch {
          resolve("")
        }
      }
      if (Math.abs(v.currentTime - seekTo) < 0.05) capture()
      else {
        v.addEventListener("seeked", capture, { once: true })
        v.currentTime = seekTo
      }
    })
  })
}

function rcVideoDuration(url) {
  return new Promise((resolve) => {
    const v = document.createElement("video")
    v.muted = true
    v.src = url
    v.addEventListener("error", () => resolve(0))
    v.addEventListener("loadedmetadata", () => {
      if (isFinite(v.duration) && v.duration > 0) return resolve(v.duration)
      // Some MediaRecorder webm blobs report Infinity; force duration discovery
      v.currentTime = 1e6
      v.addEventListener("durationchange", () => resolve(isFinite(v.duration) ? v.duration : 0), { once: true })
      setTimeout(() => resolve(isFinite(v.duration) ? v.duration : 0), 2500)
    })
  })
}

/* ---------- open / close ---------- */

function openReelCreator(prefillAudio = null) {
  if (rcState.open) return
  Object.assign(rcState, {
    open: true, screen: 1, segments: [], maxDuration: 30, recordSpeed: 1, timerSecs: 0, effect: "",
    audio: prefillAudio || null, audioVolumes: { original: 1, music: 1 }, voiceover: null, overlays: [],
    coverDataUrl: "", selectedSeg: -1, ghostFrame: "", stream: null, recorder: null, facing: "user",
    details: { caption: "", location: "", taggedUsers: "", alsoShareToFeed: true, hideLikeCount: false, commentsOff: false, allowRemix: true },
  })
  const overlay = document.createElement("div")
  overlay.className = "rc-overlay"
  overlay.id = "rc-overlay"
  document.body.appendChild(overlay)
  document.body.style.overflow = "hidden"
  rcRenderScreen1()
}

function closeReelCreator(confirmDiscard = true) {
  if (confirmDiscard && rcState.segments.length > 0 && !window.confirm("Discard this Reel? Your clips will be lost.")) return
  rcStopCamera()
  document.getElementById("rc-overlay")?.remove()
  document.body.style.overflow = ""
  rcState.open = false
}

function rcStopCamera() {
  if (rcState.stream) {
    rcState.stream.getTracks().forEach((t) => t.stop())
    rcState.stream = null
  }
  rcState.recorder = null
}

window.openReelCreator = openReelCreator

/* ================================================================
   SCREEN 1 — Record / select clips
   ================================================================ */

async function rcRenderScreen1() {
  rcState.screen = 1
  const overlay = document.getElementById("rc-overlay")
  const audioLabel = rcState.audio ? `${escapeHtml(rcState.audio.title)}${rcState.audio.artist ? " - " + escapeHtml(rcState.audio.artist) : ""}` : "Add audio"
  overlay.innerHTML = `
  <div class="rc-screen">
    <div class="rc-topbar">
      <button class="rc-icon-btn" id="rc-close" aria-label="Close">${RC_ICONS.close}</button>
      <button class="rc-icon-btn" id="rc-flip" aria-label="Flip camera">${RC_ICONS.flip}</button>
    </div>

    <div class="rc-stage" id="rc-stage">
      <video id="rc-cam" autoplay muted playsinline class="mirrored"></video>
      <div class="rc-no-camera hidden" id="rc-no-camera">
        ${RC_ICONS.camera}
        <p>Camera unavailable.<br/>Select a video from your computer instead.</p>
        <button class="btn btn-primary btn-sm" id="rc-no-camera-pick">Select video from computer</button>
      </div>
      <div class="rc-countdown hidden" id="rc-countdown"></div>
    </div>

    <div class="rc-tools">
      <button class="rc-tool" id="rc-tool-effects" aria-label="Effects">${RC_ICONS.sparkle}<span>Effects</span></button>
      <button class="rc-tool" id="rc-tool-speed" aria-label="Speed">${RC_ICONS.speed}<span>Speed</span></button>
      <button class="rc-tool" id="rc-tool-timer" aria-label="Timer">${RC_ICONS.timer}<span>Timer</span></button>
      <button class="rc-tool" id="rc-tool-align" aria-label="Align">${RC_ICONS.align}<span>Align</span></button>
    </div>

    <div class="rc-picker hidden" id="rc-picker"></div>

    <div class="rc-bottom">
      <div class="rc-audio-row">
        <button class="rc-audio-pill" id="rc-audio-btn">${RC_ICONS.note}<span class="rc-audio-label">${audioLabel}</span>${rcState.audio ? '<span class="change">Change</span>' : ""}</button>
      </div>
      <div class="rc-duration-row" id="rc-durations">
        ${[15, 30, 60, 90].map((d) => `<button class="rc-duration-chip ${rcState.maxDuration === d ? "active" : ""}" data-dur="${d}">${d}s</button>`).join("")}
      </div>
      <div class="rc-timeline" id="rc-timeline"></div>
      <div class="rc-record-row">
        <div class="rc-side-slot">
          <button class="rc-gallery-btn" id="rc-gallery" aria-label="Select video from device">${RC_ICONS.gallery}</button>
        </div>
        <button class="rc-record-btn" id="rc-record" aria-label="Hold to record"></button>
        <div class="rc-side-slot" id="rc-right-slot"></div>
      </div>
    </div>
    <input type="file" accept="video/*" multiple id="rc-file-input" class="hidden" style="display:none" />
  </div>`

  document.getElementById("rc-close").addEventListener("click", () => closeReelCreator())
  document.getElementById("rc-flip").addEventListener("click", rcFlipCamera)
  document.getElementById("rc-gallery").addEventListener("click", () => document.getElementById("rc-file-input").click())
  document.getElementById("rc-no-camera-pick")?.addEventListener("click", () => document.getElementById("rc-file-input").click())
  document.getElementById("rc-file-input").addEventListener("change", rcImportFiles)
  document.getElementById("rc-audio-btn").addEventListener("click", () => rcOpenAudioSheet())
  document.getElementById("rc-durations").addEventListener("click", (e) => {
    const chip = e.target.closest("[data-dur]")
    if (!chip) return
    rcState.maxDuration = Number(chip.dataset.dur)
    document.querySelectorAll(".rc-duration-chip").forEach((c) => c.classList.toggle("active", c === chip))
  })

  rcWirePickers()
  rcWireRecordButton()
  rcRenderTimeline()
  rcRenderRightSlot()
  await rcStartCamera()
}

async function rcStartCamera() {
  const cam = document.getElementById("rc-cam")
  const noCam = document.getElementById("rc-no-camera")
  try {
    rcStopCamera()
    rcState.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: rcState.facing, width: { ideal: 720 }, height: { ideal: 1280 } },
      audio: true,
    })
    cam.srcObject = rcState.stream
    cam.classList.toggle("mirrored", rcState.facing === "user")
    cam.classList.remove("hidden")
    noCam.classList.add("hidden")
  } catch {
    cam.classList.add("hidden")
    noCam.classList.remove("hidden")
  }
}

function rcFlipCamera() {
  rcState.facing = rcState.facing === "user" ? "environment" : "user"
  rcStartCamera()
}

/* ----- pickers: effects / speed / timer / align ----- */

function rcWirePickers() {
  const picker = document.getElementById("rc-picker")
  const tools = { effects: document.getElementById("rc-tool-effects"), speed: document.getElementById("rc-tool-speed"), timer: document.getElementById("rc-tool-timer"), align: document.getElementById("rc-tool-align") }
  let openPicker = ""

  const close = () => {
    picker.classList.add("hidden")
    picker.innerHTML = ""
    openPicker = ""
    Object.values(tools).forEach((t) => t.classList.remove("active"))
  }

  const open = (kind) => {
    if (openPicker === kind) return close()
    close()
    openPicker = kind
    tools[kind]?.classList.add("active")
    picker.classList.remove("hidden")
    if (kind === "speed") {
      picker.innerHTML = [0.3, 0.5, 1, 2, 3].map((s) => `<button class="rc-picker-chip ${rcState.recordSpeed === s ? "active" : ""}" data-speed="${s}">${s}x</button>`).join("")
      picker.querySelectorAll("[data-speed]").forEach((c) =>
        c.addEventListener("click", () => {
          rcState.recordSpeed = Number(c.dataset.speed)
          picker.querySelectorAll(".rc-picker-chip").forEach((x) => x.classList.toggle("active", x === c))
        }),
      )
    } else if (kind === "timer") {
      picker.innerHTML = [0, 3, 10].map((s) => `<button class="rc-picker-chip ${rcState.timerSecs === s ? "active" : ""}" data-timer="${s}">${s === 0 ? "Off" : s + "s"}</button>`).join("")
      picker.querySelectorAll("[data-timer]").forEach((c) =>
        c.addEventListener("click", () => {
          rcState.timerSecs = Number(c.dataset.timer)
          picker.querySelectorAll(".rc-picker-chip").forEach((x) => x.classList.toggle("active", x === c))
        }),
      )
    } else if (kind === "effects") {
      picker.innerHTML = RC_EFFECTS.map((f) => `<button class="rc-effect-chip ${rcState.effect === f.css ? "active" : ""}" data-fx="${escapeHtml(f.css)}" style="filter:${f.css}"><span>${f.name}</span></button>`).join("")
      picker.querySelectorAll("[data-fx]").forEach((c) =>
        c.addEventListener("click", () => {
          rcState.effect = c.dataset.fx
          document.getElementById("rc-cam").style.filter = rcState.effect
          picker.querySelectorAll(".rc-effect-chip").forEach((x) => x.classList.toggle("active", x === c))
        }),
      )
    }
  }

  tools.effects.addEventListener("click", () => open("effects"))
  tools.speed.addEventListener("click", () => open("speed"))
  tools.timer.addEventListener("click", () => open("timer"))
  tools.align.addEventListener("click", async () => {
    // Toggle ghost overlay of the last recorded clip's final frame
    const stage = document.getElementById("rc-stage")
    const existing = stage.querySelector(".rc-ghost-frame")
    if (existing) {
      existing.remove()
      tools.align.classList.remove("active")
      return
    }
    const last = rcState.segments[rcState.segments.length - 1]
    if (!last) return toast("Record a clip first to align against it", true)
    const frame = rcState.ghostFrame || (await rcCaptureFrame(last.url, Math.max(0, last.duration - 0.1)))
    if (!frame) return toast("Could not read the last frame", true)
    rcState.ghostFrame = frame
    const img = document.createElement("img")
    img.className = "rc-ghost-frame"
    img.alt = ""
    img.src = frame
    stage.appendChild(img)
    tools.align.classList.add("active")
  })
}

/* ----- recording ----- */

function rcWireRecordButton() {
  const btn = document.getElementById("rc-record")
  let pressed = false
  let countdownTimer = null

  const start = async () => {
    if (!rcState.stream) return toast("No camera. Use the gallery button to import a video.", true)
    if (rcState.recorder) return
    if (rcTotalDuration() >= rcState.maxDuration) return toast(`Max length is ${rcState.maxDuration}s`, true)

    const begin = () => {
      if (!pressed) return
      const chunks = []
      let rec
      try {
        rec = new MediaRecorder(rcState.stream, { mimeType: MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus") ? "video/webm;codecs=vp8,opus" : "" })
      } catch {
        return toast("Recording is not supported in this browser", true)
      }
      rcState.recorder = rec
      const startedAt = Date.now()
      btn.classList.add("recording")
      const seg = document.createElement("div")
      seg.className = "rc-timeline-seg recording"
      document.getElementById("rc-timeline").appendChild(seg)

      const tick = setInterval(() => {
        const elapsed = (Date.now() - startedAt) / 1000
        seg.style.width = `${Math.min(100, (elapsed / rcState.maxDuration) * 100)}%`
        // auto-stop at the max duration limit
        if (rcTotalDuration() + elapsed / rcState.recordSpeed >= rcState.maxDuration) stop()
      }, 100)

      rec.addEventListener("dataavailable", (e) => e.data.size && chunks.push(e.data))
      rec.addEventListener("stop", async () => {
        clearInterval(tick)
        btn.classList.remove("recording")
        rcState.recorder = null
        const recordedSecs = (Date.now() - startedAt) / 1000
        if (recordedSecs < 1) {
          seg.remove()
          toast("Clips must be at least 1 second", true)
          return
        }
        const blob = new Blob(chunks, { type: chunks[0]?.type || "video/webm" })
        const dataUrl = await rcBlobToDataUrl(blob)
        const duration = (await rcVideoDuration(dataUrl)) || recordedSecs
        rcState.segments.push({ url: dataUrl, duration, speed: rcState.recordSpeed, trimStart: 0, trimEnd: duration })
        rcState.ghostFrame = ""
        rcRenderTimeline()
        rcRenderRightSlot()
      })
      rec.start()
    }

    if (rcState.timerSecs > 0) {
      const cd = document.getElementById("rc-countdown")
      let n = rcState.timerSecs
      cd.textContent = n
      cd.classList.remove("hidden")
      countdownTimer = setInterval(() => {
        n -= 1
        if (n <= 0) {
          clearInterval(countdownTimer)
          countdownTimer = null
          cd.classList.add("hidden")
          begin()
        } else cd.textContent = n
      }, 1000)
    } else begin()
  }

  const stop = () => {
    pressed = false
    if (countdownTimer) {
      clearInterval(countdownTimer)
      countdownTimer = null
      document.getElementById("rc-countdown").classList.add("hidden")
    }
    if (rcState.recorder && rcState.recorder.state !== "inactive") rcState.recorder.stop()
  }

  btn.addEventListener("pointerdown", (e) => {
    e.preventDefault()
    pressed = true
    btn.setPointerCapture?.(e.pointerId)
    start()
  })
  btn.addEventListener("pointerup", stop)
  btn.addEventListener("pointercancel", stop)
}

async function rcImportFiles(e) {
  const files = [...(e.target.files || [])].slice(0, 5 - rcState.segments.length)
  e.target.value = ""
  if (files.length === 0) return
  for (const file of files) {
    // Android often reports an empty or generic MIME type for camera videos;
    // fall back to checking the file extension in that case.
    const type = (file.type || "").toLowerCase()
    const looksLikeVideoExt = /\.(mp4|mov|3gp|3g2|webm|mkv|m4v|avi|ts)$/i.test(file.name || "")
    if (!type.startsWith("video/") && !((!type || type === "application/octet-stream") && looksLikeVideoExt)) {
      toast(`${file.name} is not a video`, true)
      continue
    }
    if (file.size > 20 * 1024 * 1024) {
      toast(`${file.name} is too large (max 20MB)`, true)
      continue
    }
    const dataUrl = await rcBlobToDataUrl(file)
    const duration = await rcVideoDuration(dataUrl)
    if (duration < 1) {
      toast("Clips must be at least 1 second", true)
      continue
    }
    const trimEnd = Math.min(duration, rcState.maxDuration)
    rcState.segments.push({ url: dataUrl, duration, speed: 1, trimStart: 0, trimEnd })
  }
  rcRenderTimeline()
  rcRenderRightSlot()
}

function rcRenderTimeline() {
  const tl = document.getElementById("rc-timeline")
  if (!tl) return
  tl.innerHTML = rcState.segments
    .map((seg) => `<div class="rc-timeline-seg" style="width:${Math.min(100, (((seg.trimEnd - seg.trimStart) / (seg.speed || 1)) / rcState.maxDuration) * 100)}%"></div>`)
    .join("")
}

function rcRenderRightSlot() {
  const slot = document.getElementById("rc-right-slot")
  if (!slot) return
  if (rcState.segments.length === 0) {
    slot.innerHTML = ""
    return
  }
  slot.innerHTML = `
    <button class="rc-done-btn" id="rc-done" aria-label="Continue to edit">${RC_ICONS.check}</button>
    <button class="rc-undo-btn" id="rc-undo" aria-label="Delete last clip">${RC_ICONS.trash}</button>`
  slot.querySelector("#rc-undo").addEventListener("click", () => {
    rcState.segments.pop()
    rcState.ghostFrame = ""
    rcRenderTimeline()
    rcRenderRightSlot()
  })
  slot.querySelector("#rc-done").addEventListener("click", () => {
    rcStopCamera()
    rcRenderScreen2()
  })
}

/* ================================================================
   Shared multi-segment preview engine (screens 2 & 3)
   ================================================================ */

function rcAttachPreviewEngine(video, overlayLayer) {
  let segIndex = 0
  let stopped = false

  const effective = (i) => (rcState.segments[i].trimEnd - rcState.segments[i].trimStart) / (rcState.segments[i].speed || 1)

  const loadSeg = (i) => {
    segIndex = i
    const seg = rcState.segments[i]
    video.src = seg.url
    video.playbackRate = seg.speed || 1
    video.style.filter = rcState.effect || ""
    video.addEventListener("loadedmetadata", () => { if (seg.trimStart > 0) video.currentTime = seg.trimStart }, { once: true })
    video.play().catch(() => {})
  }

  video.addEventListener("ended", () => { if (!stopped) loadSeg((segIndex + 1) % rcState.segments.length) })
  video.addEventListener("timeupdate", () => {
    if (stopped || rcState.segments.length === 0) return
    const seg = rcState.segments[segIndex]
    if (!seg) return
    if (video.currentTime >= seg.trimEnd - 0.02) {
      if (rcState.segments.length === 1) {
        video.currentTime = seg.trimStart
        video.play().catch(() => {})
      } else loadSeg((segIndex + 1) % rcState.segments.length)
      return
    }
    if (overlayLayer) {
      let elapsed = 0
      for (let i = 0; i < segIndex; i++) elapsed += effective(i)
      elapsed += Math.max(0, video.currentTime - seg.trimStart) / (seg.speed || 1)
      overlayLayer.querySelectorAll("[data-ov]").forEach((el) => {
        const o = rcState.overlays[Number(el.dataset.ov)]
        if (!o) return
        const visible = elapsed >= o.visibleFrom && (o.visibleTo <= 0 || elapsed <= o.visibleTo)
        el.style.opacity = visible ? "1" : "0.25"
      })
    }
  })

  if (rcState.segments.length > 0) loadSeg(0)
  return { restart: () => loadSeg(0), stop: () => { stopped = true; video.pause() }, current: () => segIndex }
}

/* ================================================================
   SCREEN 2 — Preview & edit
   ================================================================ */

function rcRenderScreen2() {
  rcState.screen = 2
  rcState.selectedSeg = -1
  const overlay = document.getElementById("rc-overlay")
  overlay.innerHTML = `
  <div class="rc-screen">
    <div class="rc-topbar">
      <button class="rc-icon-btn" id="rc-back" aria-label="Back to camera">${RC_ICONS.back}</button>
      <button class="rc-next-btn" id="rc-next">Next</button>
    </div>

    <div class="rc-stage" id="rc-stage">
      <video id="rc-preview" muted playsinline autoplay></video>
      <div id="rc-ov-layer" style="position:absolute;inset:0;z-index:7"></div>
    </div>

    <div class="rc-edit-tools">
      <button class="rc-tool" id="rc-t-text">${RC_ICONS.text}<span>Text</span></button>
      <button class="rc-tool" id="rc-t-sticker">${RC_ICONS.sticker}<span>Stickers</span></button>
      <button class="rc-tool" id="rc-t-voice">${RC_ICONS.mic}<span>Voiceover</span></button>
      <button class="rc-tool" id="rc-t-audio">${RC_ICONS.note}<span>Audio</span></button>
    </div>

    <div class="rc-edit-bottom">
      <div class="rc-seg-actions hidden" id="rc-seg-actions"></div>
      <div class="rc-range-row hidden" id="rc-trim-rows"></div>
      <div class="rc-filmstrip" id="rc-filmstrip"></div>
    </div>
  </div>`

  document.getElementById("rc-back").addEventListener("click", () => rcRenderScreen1())
  document.getElementById("rc-next").addEventListener("click", () => {
    if (rcState.segments.length === 0) return toast("Add at least one clip", true)
    rcRenderScreen3()
  })

  const video = document.getElementById("rc-preview")
  const ovLayer = document.getElementById("rc-ov-layer")
  video.muted = false
  video.volume = rcState.audioVolumes.original
  rcAttachPreviewEngine(video, ovLayer)
  rcRenderOverlayEls(ovLayer)
  rcRenderFilmstrip()

  document.getElementById("rc-t-text").addEventListener("click", () => rcAddTextOverlay(ovLayer))
  document.getElementById("rc-t-sticker").addEventListener("click", () => rcAddStickerOverlay(ovLayer))
  document.getElementById("rc-t-voice").addEventListener("click", () => rcRecordVoiceover())
  document.getElementById("rc-t-audio").addEventListener("click", () => rcOpenAudioSheet())
}

/* ----- filmstrip: select / trim / speed / reorder / delete / add ----- */

async function rcRenderFilmstrip() {
  const strip = document.getElementById("rc-filmstrip")
  if (!strip) return
  strip.innerHTML =
    rcState.segments
      .map((seg, i) => `<button class="rc-film-seg ${rcState.selectedSeg === i ? "selected" : ""}" data-seg="${i}"><span class="dur">${((seg.trimEnd - seg.trimStart) / (seg.speed || 1)).toFixed(1)}s</span></button>`)
      .join("") + `<button class="rc-film-add" id="rc-film-add" aria-label="Add more clips">+</button>`

  strip.querySelectorAll("[data-seg]").forEach((el) =>
    el.addEventListener("click", () => {
      rcState.selectedSeg = rcState.selectedSeg === Number(el.dataset.seg) ? -1 : Number(el.dataset.seg)
      rcRenderFilmstrip()
      rcRenderSegEditor()
    }),
  )
  strip.querySelector("#rc-film-add").addEventListener("click", () => rcRenderScreen1())

  // thumbnails (async, after initial paint)
  rcState.segments.forEach(async (seg, i) => {
    if (!seg.thumb) seg.thumb = await rcCaptureFrame(seg.url, seg.trimStart + 0.1)
    const el = strip.querySelector(`[data-seg="${i}"]`)
    if (el && seg.thumb) el.style.backgroundImage = `url(${seg.thumb})`
  })
  rcRenderSegEditor()
}

function rcRenderSegEditor() {
  const actions = document.getElementById("rc-seg-actions")
  const trims = document.getElementById("rc-trim-rows")
  if (!actions || !trims) return
  const i = rcState.selectedSeg
  if (i < 0 || !rcState.segments[i]) {
    actions.classList.add("hidden")
    trims.classList.add("hidden")
    actions.innerHTML = ""
    trims.innerHTML = ""
    return
  }
  const seg = rcState.segments[i]
  actions.classList.remove("hidden")
  trims.classList.remove("hidden")
  actions.innerHTML = `
    <button class="rc-picker-chip" id="rc-seg-left" ${i === 0 ? "disabled" : ""}>&#8249; Move</button>
    <button class="rc-picker-chip" id="rc-seg-right" ${i === rcState.segments.length - 1 ? "disabled" : ""}>Move &#8250;</button>
    ${[0.3, 0.5, 1, 2, 3].map((s) => `<button class="rc-picker-chip ${seg.speed === s ? "active" : ""}" data-sspeed="${s}">${s}x</button>`).join("")}
    <button class="rc-picker-chip" id="rc-seg-del" style="color:#ff8a8a">${RC_ICONS.trash} Delete</button>`
  trims.innerHTML = `
    <span>Trim</span>
    <input type="range" id="rc-trim-start" min="0" max="${seg.duration.toFixed(2)}" step="0.1" value="${seg.trimStart}" aria-label="Trim start" />
    <input type="range" id="rc-trim-end" min="0" max="${seg.duration.toFixed(2)}" step="0.1" value="${seg.trimEnd}" aria-label="Trim end" />
    <span id="rc-trim-label">${(seg.trimEnd - seg.trimStart).toFixed(1)}s</span>`

  const label = trims.querySelector("#rc-trim-label")
  trims.querySelector("#rc-trim-start").addEventListener("input", (e) => {
    seg.trimStart = Math.min(Number(e.target.value), seg.trimEnd - 1)
    e.target.value = seg.trimStart
    seg.thumb = ""
    label.textContent = (seg.trimEnd - seg.trimStart).toFixed(1) + "s"
  })
  trims.querySelector("#rc-trim-end").addEventListener("input", (e) => {
    seg.trimEnd = Math.max(Number(e.target.value), seg.trimStart + 1)
    e.target.value = seg.trimEnd
    label.textContent = (seg.trimEnd - seg.trimStart).toFixed(1) + "s"
  })
  trims.querySelector("#rc-trim-end").addEventListener("change", rcRenderFilmstrip)
  trims.querySelector("#rc-trim-start").addEventListener("change", rcRenderFilmstrip)

  actions.querySelectorAll("[data-sspeed]").forEach((c) =>
    c.addEventListener("click", () => {
      seg.speed = Number(c.dataset.sspeed)
      rcRenderFilmstrip()
    }),
  )
  actions.querySelector("#rc-seg-left").addEventListener("click", () => {
    ;[rcState.segments[i - 1], rcState.segments[i]] = [rcState.segments[i], rcState.segments[i - 1]]
    rcState.selectedSeg = i - 1
    rcRenderFilmstrip()
  })
  actions.querySelector("#rc-seg-right").addEventListener("click", () => {
    ;[rcState.segments[i + 1], rcState.segments[i]] = [rcState.segments[i], rcState.segments[i + 1]]
    rcState.selectedSeg = i + 1
    rcRenderFilmstrip()
  })
  actions.querySelector("#rc-seg-del").addEventListener("click", () => {
    rcState.segments.splice(i, 1)
    rcState.selectedSeg = -1
    if (rcState.segments.length === 0) return rcRenderScreen1()
    rcRenderFilmstrip()
  })
}

/* ----- text & sticker overlays with timing ----- */

function rcRenderOverlayEls(layer) {
  layer.innerHTML = rcState.overlays
    .map((o, i) => `<div class="rc-ov-text" data-ov="${i}" style="left:${o.position.x}%;top:${o.position.y}%">${escapeHtml(o.content)}</div>`)
    .join("")
  layer.querySelectorAll(".rc-ov-text").forEach((el) => rcWireOverlayEl(el, layer))
}

function rcWireOverlayEl(el, layer) {
  const o = rcState.overlays[Number(el.dataset.ov)]
  // drag to reposition
  let dragging = false
  el.addEventListener("pointerdown", (e) => {
    dragging = true
    el.setPointerCapture(e.pointerId)
  })
  el.addEventListener("pointermove", (e) => {
    if (!dragging) return
    const r = layer.getBoundingClientRect()
    o.position.x = Math.min(95, Math.max(5, ((e.clientX - r.left) / r.width) * 100))
    o.position.y = Math.min(95, Math.max(5, ((e.clientY - r.top) / r.height) * 100))
    el.style.left = o.position.x + "%"
    el.style.top = o.position.y + "%"
  })
  el.addEventListener("pointerup", () => (dragging = false))
  // click to edit timing / content / delete
  el.addEventListener("dblclick", () => rcEditOverlayTiming(Number(el.dataset.ov), layer))
}

function rcAddTextOverlay(layer) {
  const content = window.prompt("Text overlay:")
  if (!content?.trim()) return
  rcState.overlays.push({ type: "text", content: content.trim().slice(0, 100), visibleFrom: 0, visibleTo: 0, position: { x: 50, y: 40 } })
  rcRenderOverlayEls(layer)
  rcEditOverlayTiming(rcState.overlays.length - 1, layer)
}

function rcAddStickerOverlay(layer) {
  const kinds = ["#Hashtag", "@Mention", "📍 Location", "Poll"]
  openActionSheet(
    kinds.map((k) => ({
      label: k,
      action: () => {
        const content = window.prompt(`${k} sticker text:`)
        if (!content?.trim()) return
        rcState.overlays.push({ type: "sticker", content: content.trim().slice(0, 100), visibleFrom: 0, visibleTo: 0, position: { x: 50, y: 60 } })
        rcRenderOverlayEls(layer)
      },
    })),
  )
}

function rcEditOverlayTiming(index, layer) {
  const o = rcState.overlays[index]
  if (!o) return
  const total = rcTotalDuration()
  const sheet = document.createElement("div")
  sheet.className = "rc-audio-sheet"
  sheet.innerHTML = `
    <strong>Set timing &mdash; "${escapeHtml(o.content.slice(0, 30))}"</strong>
    <div class="rc-range-row"><span>From</span><input type="range" id="rc-ov-from" min="0" max="${total.toFixed(1)}" step="0.1" value="${Math.min(o.visibleFrom, total)}" /><span id="rc-ov-from-l">${o.visibleFrom.toFixed(1)}s</span></div>
    <div class="rc-range-row"><span>To</span><input type="range" id="rc-ov-to" min="0" max="${total.toFixed(1)}" step="0.1" value="${o.visibleTo > 0 ? Math.min(o.visibleTo, total) : total}" /><span id="rc-ov-to-l">${(o.visibleTo > 0 ? o.visibleTo : total).toFixed(1)}s</span></div>
    <div style="display:flex;gap:8px">
      <button class="btn btn-secondary btn-sm" id="rc-ov-del" style="color:#ff8a8a">Delete</button>
      <button class="btn btn-primary btn-sm" id="rc-ov-done" style="flex:1">Done</button>
    </div>`
  document.querySelector(".rc-screen").appendChild(sheet)
  sheet.querySelector("#rc-ov-from").addEventListener("input", (e) => {
    o.visibleFrom = Math.max(0, Math.min(Number(e.target.value), total)) // clamp to reel duration
    sheet.querySelector("#rc-ov-from-l").textContent = o.visibleFrom.toFixed(1) + "s"
  })
  sheet.querySelector("#rc-ov-to").addEventListener("input", (e) => {
    o.visibleTo = Math.max(o.visibleFrom, Math.min(Number(e.target.value), total))
    sheet.querySelector("#rc-ov-to-l").textContent = o.visibleTo.toFixed(1) + "s"
  })
  sheet.querySelector("#rc-ov-done").addEventListener("click", () => sheet.remove())
  sheet.querySelector("#rc-ov-del").addEventListener("click", () => {
    rcState.overlays.splice(index, 1)
    rcRenderOverlayEls(layer)
    sheet.remove()
  })
}

/* ----- voiceover ----- */

async function rcRecordVoiceover() {
  if (rcState.voiceover) {
    return openActionSheet([
      { label: "Re-record voiceover", action: () => { rcState.voiceover = null; rcRecordVoiceover() } },
      { label: "Adjust volume balance", action: () => rcVoiceoverMixer() },
      { label: "Remove voiceover", danger: true, action: () => { rcState.voiceover = null; toast("Voiceover removed") } },
    ])
  }
  let stream
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  } catch {
    return toast("Microphone unavailable", true)
  }
  const rec = new MediaRecorder(stream)
  const chunks = []
  rec.addEventListener("dataavailable", (e) => e.data.size && chunks.push(e.data))

  const sheet = document.createElement("div")
  sheet.className = "rc-audio-sheet"
  sheet.innerHTML = `
    <strong>Recording voiceover&hellip;</strong>
    <p style="color:var(--reels-muted);font-size:13px">Speak now. It will play over your Reel. Max ${Math.ceil(rcTotalDuration())}s.</p>
    <button class="btn btn-primary" id="rc-vo-stop">Stop recording</button>`
  document.querySelector(".rc-screen").appendChild(sheet)

  const maxMs = Math.max(1000, rcTotalDuration() * 1000)
  const autoStop = setTimeout(() => rec.state !== "inactive" && rec.stop(), maxMs)

  rec.addEventListener("stop", async () => {
    clearTimeout(autoStop)
    stream.getTracks().forEach((t) => t.stop())
    sheet.remove()
    if (chunks.length === 0) return
    const url = await rcBlobToDataUrl(new Blob(chunks, { type: chunks[0].type || "audio/webm" }))
    rcState.voiceover = { url, originalVolume: 0.4, voiceVolume: 1 }
    toast("Voiceover added")
    rcVoiceoverMixer()
  })
  sheet.querySelector("#rc-vo-stop").addEventListener("click", () => rec.stop())
  rec.start()
}

function rcVoiceoverMixer() {
  const vo = rcState.voiceover
  if (!vo) return
  const sheet = document.createElement("div")
  sheet.className = "rc-audio-sheet"
  sheet.innerHTML = `
    <strong>Volume balance</strong>
    <div class="rc-range-row"><span>Original audio</span><input type="range" id="rc-mix-orig" min="0" max="1" step="0.05" value="${vo.originalVolume}" /></div>
    <div class="rc-range-row"><span>Voiceover</span><input type="range" id="rc-mix-voice" min="0" max="1" step="0.05" value="${vo.voiceVolume}" /></div>
    <button class="btn btn-primary btn-sm" id="rc-mix-done">Done</button>`
  document.querySelector(".rc-screen").appendChild(sheet)
  sheet.querySelector("#rc-mix-orig").addEventListener("input", (e) => (vo.originalVolume = Number(e.target.value)))
  sheet.querySelector("#rc-mix-voice").addEventListener("input", (e) => (vo.voiceVolume = Number(e.target.value)))
  sheet.querySelector("#rc-mix-done").addEventListener("click", () => sheet.remove())
}

/* ----- audio picker sheet (screens 1 & 2, and audio page prefill) ----- */

async function rcOpenAudioSheet() {
  const host = document.querySelector(".rc-screen")
  if (!host || host.querySelector(".rc-audio-sheet")) return
  const sheet = document.createElement("div")
  sheet.className = "rc-audio-sheet"
  sheet.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between">
      <strong>Add audio</strong>
      <button class="rc-icon-btn" id="rc-audio-close" style="width:32px;height:32px">${RC_ICONS.close}</button>
    </div>
    <input type="text" class="rc-input" id="rc-audio-search" placeholder="Search audio..." aria-label="Search audio" />
    <div class="rc-range-row"><span>Clip sound</span><input type="range" id="rc-vol-orig" min="0" max="1" step="0.05" value="${rcState.audioVolumes.original}" /></div>
    <div class="rc-range-row"><span>Music</span><input type="range" id="rc-vol-music" min="0" max="1" step="0.05" value="${rcState.audioVolumes.music}" /></div>
    <div class="rc-audio-list" id="rc-audio-list"><div class="spinner" style="margin:16px auto"></div></div>`
  host.appendChild(sheet)
  sheet.querySelector("#rc-audio-close").addEventListener("click", () => sheet.remove())
  sheet.querySelector("#rc-vol-orig").addEventListener("input", (e) => (rcState.audioVolumes.original = Number(e.target.value)))
  sheet.querySelector("#rc-vol-music").addEventListener("input", (e) => (rcState.audioVolumes.music = Number(e.target.value)))

  const list = sheet.querySelector("#rc-audio-list")
  const render = async (q = "") => {
    try {
      const { tracks } = await api(`/api/audio${q ? `?q=${encodeURIComponent(q)}` : ""}`)
      list.innerHTML =
        `<button class="rc-audio-item" data-track="0"><span class="icon">${RC_ICONS.mic}</span><span><div>Original Audio</div><div class="sub">Your clip's own sound</div></span></button>` +
        tracks
          .map((t) => `<button class="rc-audio-item" data-track="${t.id}" data-title="${escapeHtml(t.title)}" data-artist="${escapeHtml(t.artist_name)}"><span class="icon">${RC_ICONS.note}</span><span><div>${escapeHtml(t.title)}</div><div class="sub">${escapeHtml(t.artist_name)} &middot; ${t.reel_count} reels</div></span></button>`)
          .join("")
      list.querySelectorAll(".rc-audio-item").forEach((el) =>
        el.addEventListener("click", () => {
          const id = Number(el.dataset.track)
          rcState.audio = id > 0 ? { trackId: id, title: el.dataset.title, artist: el.dataset.artist } : null
          const label = document.querySelector(".rc-audio-label")
          if (label) label.textContent = rcState.audio ? `${rcState.audio.title} - ${rcState.audio.artist}` : "Add audio"
          toast(rcState.audio ? `Audio: ${rcState.audio.title}` : "Using original audio")
          sheet.remove()
        }),
      )
    } catch (err) {
      list.innerHTML = `<div class="sub" style="padding:12px">${escapeHtml(err.message)}</div>`
    }
  }
  let debounce
  sheet.querySelector("#rc-audio-search").addEventListener("input", (e) => {
    clearTimeout(debounce)
    debounce = setTimeout(() => render(e.target.value.trim()), 300)
  })
  render()
}

/* ================================================================
   SCREEN 3 — Cover, caption & details
   ================================================================ */

async function rcRenderScreen3() {
  rcState.screen = 3
  const overlay = document.getElementById("rc-overlay")
  const d = rcState.details
  overlay.innerHTML = `
  <div class="rc-screen">
    <div class="rc-topbar" style="background:var(--reels-surface);position:relative;padding-bottom:12px">
      <button class="rc-icon-btn" id="rc-back3" aria-label="Back to edit">${RC_ICONS.back}</button>
      <strong>New Reel</strong>
      <button class="rc-next-btn" id="rc-share">Share</button>
    </div>
    <div class="rc-details">
      <div class="rc-details-cols">
        <div class="rc-details-preview">
          <video id="rc-final-preview" muted playsinline autoplay loop></video>
          <button class="rc-cover-btn" id="rc-cover-btn">Select cover</button>
          <button class="rc-cover-btn" id="rc-cover-upload">Upload cover</button>
          <input type="file" accept="image/*" id="rc-cover-file" style="display:none" />
        </div>
        <div class="rc-field">
          <label for="rc-caption">Caption</label>
          <textarea class="rc-input" id="rc-caption" rows="5" maxlength="2200" placeholder="Write a caption... #hashtags and @mentions work">${escapeHtml(d.caption)}</textarea>
          <label for="rc-location">Add location</label>
          <input type="text" class="rc-input" id="rc-location" maxlength="120" placeholder="Add location" value="${escapeHtml(d.location)}" />
          <label for="rc-tags">Tag people</label>
          <input type="text" class="rc-input" id="rc-tags" placeholder="@username, @username" value="${escapeHtml(d.taggedUsers)}" />
        </div>
      </div>
      <div class="rc-cover-strip hidden" id="rc-cover-strip"></div>
      <div class="rc-toggle-row"><span>Also share to Feed</span><input type="checkbox" id="rc-feed" ${d.alsoShareToFeed ? "checked" : ""} /></div>
      <details class="rc-advanced">
        <summary>Advanced settings</summary>
        <div class="rc-toggle-row"><span>Hide like and view counts</span><input type="checkbox" id="rc-hidelikes" ${d.hideLikeCount ? "checked" : ""} /></div>
        <div class="rc-toggle-row"><span>Turn off commenting</span><input type="checkbox" id="rc-nocomments" ${d.commentsOff ? "checked" : ""} /></div>
        <div class="rc-toggle-row"><span>Allow remixing</span><input type="checkbox" id="rc-remix" ${d.allowRemix ? "checked" : ""} /></div>
      </details>
      <div class="rc-upload-progress hidden" id="rc-progress"><div></div></div>
      <div class="rc-error hidden" id="rc-error"></div>
      <button class="rc-share-btn" id="rc-share2">Share</button>
    </div>
  </div>`

  document.getElementById("rc-back3").addEventListener("click", () => rcRenderScreen2())

  const video = document.getElementById("rc-final-preview")
  rcAttachPreviewEngine(video, null)

  // cover frame picker
  document.getElementById("rc-cover-btn").addEventListener("click", async () => {
    const strip = document.getElementById("rc-cover-strip")
    strip.classList.toggle("hidden")
    if (strip.dataset.built) return
    strip.dataset.built = "1"
    strip.innerHTML = '<div class="spinner" style="margin:8px auto"></div>'
    const seg = rcState.segments[0]
    const span = seg.trimEnd - seg.trimStart
    const frames = await Promise.all([0.1, 0.25, 0.4, 0.55, 0.7, 0.85].map((f) => rcCaptureFrame(seg.url, seg.trimStart + span * f)))
    strip.innerHTML = frames.filter(Boolean).map((f, i) => `<button class="rc-cover-frame ${i === 0 && !rcState.coverDataUrl ? "selected" : ""}" data-frame="${i}"><img src="${f}" alt="Cover frame ${i + 1}" /></button>`).join("")
    strip.querySelectorAll(".rc-cover-frame").forEach((el) =>
      el.addEventListener("click", () => {
        strip.querySelectorAll(".rc-cover-frame").forEach((x) => x.classList.toggle("selected", x === el))
        rcState.coverDataUrl = el.querySelector("img").src
      }),
    )
    if (!rcState.coverDataUrl && frames[0]) rcState.coverDataUrl = frames[0]
  })
  document.getElementById("rc-cover-upload").addEventListener("click", () => document.getElementById("rc-cover-file").click())
  document.getElementById("rc-cover-file").addEventListener("change", async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    rcState.coverDataUrl = await rcBlobToDataUrl(file)
    toast("Custom cover selected")
  })

  const syncDetails = () => {
    d.caption = document.getElementById("rc-caption").value
    d.location = document.getElementById("rc-location").value
    d.taggedUsers = document.getElementById("rc-tags").value
    d.alsoShareToFeed = document.getElementById("rc-feed").checked
    d.hideLikeCount = document.getElementById("rc-hidelikes").checked
    d.commentsOff = document.getElementById("rc-nocomments").checked
    d.allowRemix = document.getElementById("rc-remix").checked
  }
  const share = () => { syncDetails(); rcPublish() }
  document.getElementById("rc-share").addEventListener("click", share)
  document.getElementById("rc-share2").addEventListener("click", share)
}

/* ----- publish with upload progress ----- */

async function rcPublish() {
  const d = rcState.details
  const errEl = document.getElementById("rc-error")
  const progWrap = document.getElementById("rc-progress")
  const progBar = progWrap.querySelector("div")
  const btns = [document.getElementById("rc-share"), document.getElementById("rc-share2")]
  errEl.classList.add("hidden")
  btns.forEach((b) => (b.disabled = true))
  progWrap.classList.remove("hidden")

  // default cover: first frame
  if (!rcState.coverDataUrl) {
    const seg = rcState.segments[0]
    rcState.coverDataUrl = await rcCaptureFrame(seg.url, seg.trimStart + 0.1)
  }

  // Upload video clips directly to Blob storage first (base64 video in a
  // JSON body exceeds the 4.5MB serverless request limit and fails on Vercel).
  let clipUrls
  let voiceoverUrl = rcState.voiceover?.url || ""
  try {
    clipUrls = await Promise.all(
      rcState.segments.map(async (s) => {
        if (!s.url.startsWith("data:")) return s.url // already uploaded
        const blob = await dataUrlToBlob(s.url)
        const url = await uploadMediaToBlob(blob, "reels")
        s.url = url // cache so a retry doesn't re-upload
        return url
      }),
    )
    progBar.style.width = "60%"
    if (voiceoverUrl.startsWith("data:")) {
      const vBlob = await dataUrlToBlob(voiceoverUrl)
      voiceoverUrl = await uploadMediaToBlob(vBlob, "reels/voiceovers")
      rcState.voiceover.url = voiceoverUrl
    }
  } catch (err) {
    errEl.textContent = "Could not upload your video. Please check your connection and try again."
    errEl.classList.remove("hidden")
    progWrap.classList.add("hidden")
    btns.forEach((b) => (b.disabled = false))
    return
  }

  const total = rcTotalDuration()
  const overlays = rcState.overlays.map((o) => ({
    type: o.type,
    content: o.content,
    visibleFrom: Math.max(0, Math.min(o.visibleFrom, total)),
    visibleTo: o.visibleTo > 0 ? Math.max(o.visibleFrom, Math.min(o.visibleTo, total)) : 0,
    position: o.position,
  }))
  if (rcState.voiceover) {
    overlays.push({
      type: "voiceover",
      content: "",
      visibleFrom: 0,
      visibleTo: 0,
      position: {},
      data: { url: voiceoverUrl, originalVolume: rcState.voiceover.originalVolume, voiceVolume: rcState.voiceover.voiceVolume },
    })
  }

  const payload = {
    clips: rcState.segments.map((s, i) => ({ url: clipUrls[i], trimStart: s.trimStart, trimEnd: s.trimEnd, speed: s.speed })),
    coverImageUrl: rcState.coverDataUrl,
    caption: d.caption,
    location: d.location,
    taggedUsers: d.taggedUsers.split(",").map((s) => s.trim()).filter(Boolean),
    overlays,
    audio: rcState.audio
      ? { trackId: rcState.audio.trackId, originalAudioVolume: rcState.audioVolumes.original, musicVolume: rcState.audioVolumes.music }
      : { originalAudioVolume: rcState.audioVolumes.original },
    alsoShareToFeed: d.alsoShareToFeed,
    hideLikeCount: d.hideLikeCount,
    commentsOff: d.commentsOff,
    allowRemix: d.allowRemix,
  }

  // XHR for real upload progress (video payloads are large)
  const xhr = new XMLHttpRequest()
  xhr.open("POST", "/api/reels")
  xhr.setRequestHeader("Content-Type", "application/json")
  xhr.upload.addEventListener("progress", (e) => {
    if (e.lengthComputable) progBar.style.width = Math.round((e.loaded / e.total) * 100) + "%"
  })
  xhr.addEventListener("load", () => {
    try {
      const data = JSON.parse(xhr.responseText || "{}")
      if (xhr.status >= 200 && xhr.status < 300 && data.ok) {
        progBar.style.width = "100%"
        toast("Your Reel has been shared!")
        rcStopCamera()
        document.getElementById("rc-overlay")?.remove()
        document.body.style.overflow = ""
        rcState.open = false
        window.location.href = `/reels/${data.id}`
      } else {
        throw new Error(data.error || "Failed to publish Reel")
      }
    } catch (err) {
      errEl.textContent = err.message
      errEl.classList.remove("hidden")
      progWrap.classList.add("hidden")
      btns.forEach((b) => (b.disabled = false))
    }
  })
  xhr.addEventListener("error", () => {
    errEl.textContent = "Network error. Your edits are kept - try Share again."
    errEl.classList.remove("hidden")
    progWrap.classList.add("hidden")
    btns.forEach((b) => (b.disabled = false))
  })
  xhr.send(JSON.stringify(payload))
}
