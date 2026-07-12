/* ============================================================
   Create Post wizard — Instagram-style 3-step upload flow
   Step 1: Select media (drag & drop / file picker, up to 10)
   Step 2: Crop (aspect ratio) + Filter + Adjustments
   Step 3: Caption, location, tag people, alt text, advanced
   ============================================================ */

const CP_MAX_FILES = 10
const CP_MAX_IMAGE_MB = 12
const CP_MAX_VIDEO_MB = 20
const CP_ACCEPTED_IMAGES = ["image/jpeg", "image/png", "image/webp"]
// Android phones commonly produce 3gpp, webm, matroska, or an EMPTY file.type
const CP_ACCEPTED_VIDEOS = [
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "video/3gpp",
  "video/3gpp2",
  "video/x-matroska",
  "video/x-m4v",
]
const CP_IMAGE_EXTS = [".jpg", ".jpeg", ".png", ".webp"]
const CP_VIDEO_EXTS = [".mp4", ".mov", ".webm", ".3gp", ".3g2", ".mkv", ".m4v"]

/* Classify a file as "image" | "video" | null using MIME type,
   falling back to the file extension when the MIME type is empty/generic. */
function cpClassifyFile(file) {
  const type = (file.type || "").toLowerCase()
  if (CP_ACCEPTED_IMAGES.includes(type)) return "image"
  if (CP_ACCEPTED_VIDEOS.includes(type) || type.startsWith("video/")) return "video"
  if (type.startsWith("image/")) return "image"
  // Empty or generic MIME (e.g. application/octet-stream) — check extension
  if (!type || type === "application/octet-stream") {
    const name = (file.name || "").toLowerCase()
    if (CP_IMAGE_EXTS.some((ext) => name.endsWith(ext))) return "image"
    if (CP_VIDEO_EXTS.some((ext) => name.endsWith(ext))) return "video"
  }
  return null
}

const CP_FILTERS = [
  { id: "normal", name: "Normal", css: "" },
  { id: "clarendon", name: "Clarendon", css: "contrast(1.2) saturate(1.35)" },
  { id: "gingham", name: "Gingham", css: "brightness(1.05) hue-rotate(-10deg) sepia(0.12)" },
  { id: "moon", name: "Moon", css: "grayscale(1) contrast(1.1) brightness(1.1)" },
  { id: "lark", name: "Lark", css: "contrast(0.9) brightness(1.1) saturate(1.1)" },
  { id: "juno", name: "Juno", css: "contrast(1.1) saturate(1.4) sepia(0.08)" },
  { id: "slumber", name: "Slumber", css: "brightness(1.05) saturate(0.66) sepia(0.2)" },
  { id: "crema", name: "Crema", css: "contrast(0.95) brightness(1.05) sepia(0.18) saturate(0.9)" },
  { id: "ludwig", name: "Ludwig", css: "contrast(1.05) brightness(1.05) saturate(1.2) sepia(0.05)" },
  { id: "aden", name: "Aden", css: "hue-rotate(-20deg) contrast(0.9) saturate(0.85) brightness(1.2)" },
  { id: "perpetua", name: "Perpetua", css: "contrast(1.1) brightness(1.25) saturate(1.1)" },
]

const CP_ADJUSTMENTS = [
  { id: "brightness", label: "Brightness" },
  { id: "contrast", label: "Contrast" },
  { id: "saturation", label: "Saturation" },
  { id: "warmth", label: "Warmth" },
  { id: "fade", label: "Fade" },
  { id: "highlights", label: "Highlights" },
  { id: "shadows", label: "Shadows" },
  { id: "vignette", label: "Vignette" },
  { id: "sharpen", label: "Sharpen" },
]

const CP_RATIOS = [
  { id: "original", label: "Original" },
  { id: "1:1", label: "Square (1:1)", w: 1, h: 1 },
  { id: "4:5", label: "Portrait (4:5)", w: 4, h: 5 },
  { id: "16:9", label: "Landscape (16:9)", w: 16, h: 9 },
]

const CP_LOCATIONS = [
  "New York, NY", "Los Angeles, CA", "London, UK", "Paris, France", "Tokyo, Japan",
  "Dubai, UAE", "Lisbon, Portugal", "Berlin, Germany", "Sydney, Australia", "Toronto, Canada",
  "Mumbai, India", "Karachi, Pakistan", "Lahore, Pakistan", "Islamabad, Pakistan", "Istanbul, Turkey",
  "Barcelona, Spain", "Rome, Italy", "Amsterdam, Netherlands", "Singapore", "Seoul, South Korea",
]

/* Wizard state — retained across steps and on upload failure */
let cpState = null

function cpFreshState() {
  return {
    step: 1,
    files: [], // { file, kind: 'image'|'video', src (object URL), img (HTMLImageElement, images only) }
    activeIndex: 0,
    ratio: "original",
    filter: "normal",
    adjust: Object.fromEntries(CP_ADJUSTMENTS.map((a) => [a.id, 0])),
    caption: "",
    location: "",
    taggedUsers: [], // { username }
    altText: "",
    hideLikes: false,
    commentsOff: false,
    sharing: false,
  }
}

function cpHasContent() {
  if (!cpState) return false
  return cpState.files.length > 0 || cpState.caption.trim().length > 0
}

/* ---------- CSS filter string builders ---------- */

function cpAdjustCss(adjust) {
  const parts = []
  if (adjust.brightness) parts.push(`brightness(${1 + adjust.brightness / 200})`)
  if (adjust.contrast) parts.push(`contrast(${1 + adjust.contrast / 200})`)
  if (adjust.saturation) parts.push(`saturate(${1 + adjust.saturation / 100})`)
  if (adjust.warmth > 0) parts.push(`sepia(${adjust.warmth / 250}) saturate(${1 + adjust.warmth / 400})`)
  if (adjust.warmth < 0) parts.push(`hue-rotate(${adjust.warmth / 8}deg)`)
  if (adjust.fade) parts.push(`contrast(${1 - adjust.fade / 400}) brightness(${1 + adjust.fade / 500})`)
  if (adjust.highlights) parts.push(`brightness(${1 + adjust.highlights / 600})`)
  if (adjust.shadows) parts.push(`brightness(${1 + adjust.shadows / 800}) contrast(${1 - adjust.shadows / 800})`)
  if (adjust.sharpen > 0) parts.push(`contrast(${1 + adjust.sharpen / 400})`)
  return parts.join(" ")
}

function cpFullFilterCss() {
  const preset = CP_FILTERS.find((f) => f.id === cpState.filter)?.css || ""
  return [preset, cpAdjustCss(cpState.adjust)].filter(Boolean).join(" ").trim()
}

/* ---------- media processing (canvas export) ---------- */

/* Feed frame limits (media frame spec): "Original" keeps the native ratio but
   is clamped — anything taller than 4:5 or wider than 16:9 gets center-cropped. */
const CP_MIN_RATIO = 4 / 5 // max-tall
const CP_MAX_RATIO = 16 / 9 // max-wide

function cpCropBox(imgW, imgH, ratioId) {
  const r = CP_RATIOS.find((x) => x.id === ratioId)
  let target
  if (!r || !r.w) {
    const native = imgW / imgH
    // Within limits: no crop at all
    if (native >= CP_MIN_RATIO && native <= CP_MAX_RATIO) return { sx: 0, sy: 0, sw: imgW, sh: imgH }
    // Outside limits: center-crop to the nearest allowed ratio
    target = native < CP_MIN_RATIO ? CP_MIN_RATIO : CP_MAX_RATIO
  } else {
    target = r.w / r.h
  }
  const current = imgW / imgH
  let sw = imgW, sh = imgH
  if (current > target) sw = Math.round(imgH * target)
  else sh = Math.round(imgW / target)
  return { sx: Math.round((imgW - sw) / 2), sy: Math.round((imgH - sh) / 2), sw, sh }
}

function cpExportImage(entry) {
  const { img } = entry
  const { sx, sy, sw, sh } = cpCropBox(img.naturalWidth, img.naturalHeight, cpState.ratio)
  const MAX_DIM = 1080
  const scale = Math.min(1, MAX_DIM / Math.max(sw, sh))
  const w = Math.round(sw * scale)
  const h = Math.round(sh * scale)
  const canvas = document.createElement("canvas")
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext("2d")
  const filterStr = cpFullFilterCss()
  if (filterStr && "filter" in ctx) ctx.filter = filterStr
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h)
  ctx.filter = "none"
  // Vignette baked in via radial gradient
  const v = cpState.adjust.vignette
  if (v > 0) {
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.max(w, h) * 0.75)
    g.addColorStop(0, "rgba(0,0,0,0)")
    g.addColorStop(1, `rgba(0,0,0,${Math.min(0.75, v / 120)})`)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
  }
  return canvas.toDataURL("image/jpeg", 0.85)
}

/* ---------- modal shell ---------- */

function openCreateModal() {
  cpState = cpFreshState()
  cpRenderShell()
}

function cpRenderShell() {
  document.getElementById("modal-backdrop")?.remove()
  const backdrop = document.createElement("div")
  backdrop.className = "modal-backdrop"
  backdrop.id = "modal-backdrop"
  backdrop.innerHTML = `
    <div class="modal cp-modal" role="dialog" aria-modal="true" aria-label="Create new post">
      <div class="cp-header">
        <button class="cp-back hidden" aria-label="Back">&#8249;</button>
        <h3 class="cp-title">Create new post</h3>
        <button class="cp-next hidden">Next</button>
        <button class="modal-close cp-close" aria-label="Close">&times;</button>
      </div>
      <div class="cp-progress hidden"><div class="cp-progress-bar"></div></div>
      <div class="cp-body"></div>
    </div>`
  document.body.appendChild(backdrop)

  const tryClose = () => {
    if (cpState.sharing) return
    if (cpHasContent()) cpConfirmDiscard()
    else cpDestroy()
  }
  backdrop.addEventListener("click", (e) => { if (e.target === backdrop) tryClose() })
  backdrop.querySelector(".cp-close").addEventListener("click", tryClose)
  backdrop.querySelector(".cp-back").addEventListener("click", () => {
    if (cpState.step > 1) { cpState.step--; cpRenderStep() }
  })
  cpRenderStep()
}

function cpDestroy() {
  cpState?.files.forEach((f) => URL.revokeObjectURL(f.src))
  cpState = null
  document.getElementById("modal-backdrop")?.remove()
}

function cpConfirmDiscard() {
  const modal = document.querySelector(".cp-modal")
  if (modal.querySelector(".cp-discard")) return
  const overlay = document.createElement("div")
  overlay.className = "cp-discard"
  overlay.innerHTML = `
    <div class="cp-discard-box">
      <h4>Discard post?</h4>
      <p>If you leave, your edits won't be saved.</p>
      <button class="cp-discard-yes">Discard</button>
      <button class="cp-discard-no">Cancel</button>
    </div>`
  modal.appendChild(overlay)
  overlay.querySelector(".cp-discard-yes").addEventListener("click", cpDestroy)
  overlay.querySelector(".cp-discard-no").addEventListener("click", () => overlay.remove())
}

function cpHeaderConfig({ title, back, nextLabel, nextEnabled, onNext }) {
  const modal = document.querySelector(".cp-modal")
  modal.querySelector(".cp-title").textContent = title
  const backBtn = modal.querySelector(".cp-back")
  backBtn.classList.toggle("hidden", !back)
  const nextBtn = modal.querySelector(".cp-next")
  if (nextLabel) {
    nextBtn.classList.remove("hidden")
    nextBtn.textContent = nextLabel
    nextBtn.disabled = !nextEnabled
    nextBtn.onclick = nextEnabled ? onNext : null
  } else {
    nextBtn.classList.add("hidden")
    nextBtn.onclick = null
  }
}

function cpRenderStep() {
  const body = document.querySelector(".cp-modal .cp-body")
  if (!body) return
  if (cpState.step === 1) cpRenderStep1(body)
  else if (cpState.step === 2) cpRenderStep2(body)
  else cpRenderStep3(body)
}

/* ============================================================
   Step 1 — Select media
   ============================================================ */

function cpValidateFiles(fileList) {
  const errors = []
  const accepted = []
  const room = CP_MAX_FILES - cpState.files.length
  const files = Array.from(fileList)
  if (files.length > room) {
    errors.push(`You can add up to ${CP_MAX_FILES} files per post. Only the first ${room} will be used.`)
  }
  for (const file of files.slice(0, room)) {
    const kind = cpClassifyFile(file)
    if (!kind) {
      errors.push(`"${file.name}": unsupported format. Use JPG, PNG, WEBP, MP4, MOV, 3GP, WEBM or MKV.`)
      continue
    }
    const isVideo = kind === "video"
    const maxMb = isVideo ? CP_MAX_VIDEO_MB : CP_MAX_IMAGE_MB
    if (file.size > maxMb * 1024 * 1024) {
      errors.push(`"${file.name}" is too large (max ${maxMb}MB for ${isVideo ? "videos" : "photos"}).`)
      continue
    }
    file._cpKind = kind
    accepted.push(file)
  }
  return { errors, accepted }
}

async function cpAddFiles(fileList, errEl) {
  const { errors, accepted } = cpValidateFiles(fileList)
  if (errEl) {
    errEl.textContent = errors.join(" ")
    errEl.classList.toggle("hidden", errors.length === 0)
  }
  for (const file of accepted) {
    const kind = file._cpKind || cpClassifyFile(file) || (file.type.startsWith("video/") ? "video" : "image")
    // Copy the file into memory immediately. On mobile browsers (especially
    // Android Chrome), picker-provided Files are read lazily and the underlying
    // access can expire, which makes blob URLs go dead on later re-renders
    // (e.g. the final "Create new post" step showing an unreadable video).
    let stableBlob = file
    try {
      const buf = await file.arrayBuffer()
      stableBlob = new Blob([buf], { type: file.type })
    } catch {
      if (errEl) {
        errEl.textContent = `Could not read "${file.name}". Please try selecting it again.`
        errEl.classList.remove("hidden")
      }
      continue
    }
    const src = URL.createObjectURL(stableBlob)
    const entry = { file: stableBlob, kind, src, img: null }
    if (kind === "image") {
      entry.img = await new Promise((resolve, reject) => {
        const img = new Image()
        img.onload = () => resolve(img)
        img.onerror = () => reject(new Error("Could not load image"))
        img.src = src
      }).catch(() => null)
      if (!entry.img) {
        URL.revokeObjectURL(src)
        continue
      }
    }
    cpState.files.push(entry)
  }
  return accepted.length > 0
}

function cpRenderStep1(body) {
  cpHeaderConfig({
    title: "Create new post",
    back: false,
    nextLabel: "Next",
    nextEnabled: cpState.files.length > 0,
    onNext: () => { cpState.step = 2; cpRenderStep() },
  })
  body.innerHTML = `
    <div class="cp-dropzone" tabindex="0">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" class="cp-drop-icon">
        <rect x="3" y="3" width="14" height="14" rx="2"/><circle cx="8" cy="8" r="1.6"/>
        <path d="m3 14 4-4 5 5"/><path d="M21 8v11a2 2 0 0 1-2 2H8"/>
      </svg>
      <p class="cp-drop-text">Drag photos and videos here</p>
      <button class="btn btn-primary cp-pick">Select from computer</button>
      <input type="file" class="cp-file-input hidden" accept="image/*,video/*,.jpg,.jpeg,.png,.webp,.mp4,.mov,.3gp,.3g2,.webm,.mkv,.m4v" multiple />
      <p class="cp-error hidden" role="alert"></p>
      ${cpState.files.length ? `<p class="cp-selected-note">${cpState.files.length} file(s) selected</p>` : ""}
    </div>`

  const zone = body.querySelector(".cp-dropzone")
  const input = body.querySelector(".cp-file-input")
  const errEl = body.querySelector(".cp-error")

  body.querySelector(".cp-pick").addEventListener("click", () => input.click())
  input.addEventListener("change", async () => {
    if (input.files.length && (await cpAddFiles(input.files, errEl))) {
      cpState.step = 2
      cpRenderStep()
    }
  })
  ;["dragenter", "dragover"].forEach((ev) =>
    zone.addEventListener(ev, (e) => { e.preventDefault(); zone.classList.add("drag-over") })
  )
  ;["dragleave", "drop"].forEach((ev) =>
    zone.addEventListener(ev, (e) => { e.preventDefault(); zone.classList.remove("drag-over") })
  )
  zone.addEventListener("drop", async (e) => {
    if (e.dataTransfer?.files?.length && (await cpAddFiles(e.dataTransfer.files, errEl))) {
      cpState.step = 2
      cpRenderStep()
    }
  })
}

/* ============================================================
   Step 2 — Crop, Filter, Adjustments
   ============================================================ */

function cpRatioClass() {
  return { original: "", "1:1": "cp-ar-square", "4:5": "cp-ar-portrait", "16:9": "cp-ar-landscape" }[cpState.ratio] || ""
}

function cpRenderStep2(body) {
  const active = cpState.files[cpState.activeIndex] || cpState.files[0]
  if (!active) { cpState.step = 1; cpRenderStep(); return }
  cpState.activeIndex = cpState.files.indexOf(active)
  const isVideo = active.kind === "video"
  const hasImages = cpState.files.some((f) => f.kind === "image")

  cpHeaderConfig({
    title: "Edit",
    back: true,
    nextLabel: "Next",
    nextEnabled: true,
    onNext: () => { cpState.step = 3; cpRenderStep() },
  })

  body.innerHTML = `
    <div class="cp-edit-layout">
      <div class="cp-preview-col">
        <div class="cp-preview-frame ${cpRatioClass()}">
          ${isVideo
            ? `<video src="${active.src}" controls muted playsinline></video>`
            : `<img src="${active.src}" alt="Preview" />`}
          <div class="cp-vignette"></div>
          <button class="cp-ratio-btn" aria-label="Change aspect ratio" title="Aspect ratio">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px;height:16px"><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M16 3h3a2 2 0 0 1 2 2v3"/><path d="M8 21H5a2 2 0 0 1-2-2v-3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg>
          </button>
          <div class="cp-ratio-menu hidden">
            ${CP_RATIOS.map((r) => `<button data-ratio="${r.id}" class="${cpState.ratio === r.id ? "active" : ""}">${r.label}</button>`).join("")}
          </div>
        </div>
        <div class="cp-thumbs">
          ${cpState.files.map((f, i) => `
            <div class="cp-thumb ${i === cpState.activeIndex ? "active" : ""}" data-i="${i}" draggable="true">
              ${f.kind === "video" ? `<video src="${f.src}" muted></video>` : `<img src="${f.src}" alt="" />`}
              <button class="cp-thumb-x" data-i="${i}" aria-label="Remove">&times;</button>
            </div>`).join("")}
          ${cpState.files.length < CP_MAX_FILES ? '<button class="cp-thumb-add" aria-label="Add more">+</button>' : ""}
          <input type="file" class="cp-file-input hidden" accept="image/*,video/*,.jpg,.jpeg,.png,.webp,.mp4,.mov,.3gp,.3g2,.webm,.mkv,.m4v" multiple />
        </div>
      </div>
      <div class="cp-tools-col">
        <div class="cp-tabs">
          ${!isVideo ? '<button class="cp-tab active" data-tab="filter">Filters</button>' : ""}
          <button class="cp-tab ${isVideo ? "active" : ""}" data-tab="adjust">Adjustments</button>
        </div>
        <div class="cp-tab-panel"></div>
      </div>
    </div>`

  const frame = body.querySelector(".cp-preview-frame")
  const mediaEl = frame.querySelector("img, video")
  const vignetteEl = frame.querySelector(".cp-vignette")

  function applyPreview() {
    mediaEl.style.filter = cpFullFilterCss()
    const v = cpState.adjust.vignette
    vignetteEl.style.boxShadow = v > 0 ? `inset 0 0 ${40 + v}px rgba(0,0,0,${Math.min(0.75, v / 120)})` : "none"
  }
  applyPreview()

  // Aspect ratio menu
  const ratioBtn = frame.querySelector(".cp-ratio-btn")
  const ratioMenu = frame.querySelector(".cp-ratio-menu")
  ratioBtn.addEventListener("click", () => ratioMenu.classList.toggle("hidden"))
  ratioMenu.querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => {
      cpState.ratio = b.dataset.ratio
      cpRenderStep()
    })
  )

  // Thumbnails: select, remove, drag-reorder, add more
  body.querySelectorAll(".cp-thumb").forEach((t) => {
    t.addEventListener("click", (e) => {
      if (e.target.closest(".cp-thumb-x")) return
      cpState.activeIndex = Number(t.dataset.i)
      cpRenderStep()
    })
    t.addEventListener("dragstart", (e) => e.dataTransfer.setData("text/plain", t.dataset.i))
    t.addEventListener("dragover", (e) => e.preventDefault())
    t.addEventListener("drop", (e) => {
      e.preventDefault()
      const from = Number(e.dataTransfer.getData("text/plain"))
      const to = Number(t.dataset.i)
      if (Number.isNaN(from) || from === to) return
      const [moved] = cpState.files.splice(from, 1)
      cpState.files.splice(to, 0, moved)
      cpState.activeIndex = to
      cpRenderStep()
    })
  })
  body.querySelectorAll(".cp-thumb-x").forEach((x) =>
    x.addEventListener("click", () => {
      const i = Number(x.dataset.i)
      URL.revokeObjectURL(cpState.files[i].src)
      cpState.files.splice(i, 1)
      if (cpState.activeIndex >= cpState.files.length) cpState.activeIndex = Math.max(0, cpState.files.length - 1)
      if (cpState.files.length === 0) cpState.step = 1
      cpRenderStep()
    })
  )
  const addBtn = body.querySelector(".cp-thumb-add")
  const addInput = body.querySelector(".cp-thumbs .cp-file-input")
  if (addBtn) {
    addBtn.addEventListener("click", () => addInput.click())
    addInput.addEventListener("change", async () => {
      await cpAddFiles(addInput.files, null)
      cpRenderStep()
    })
  }

  // Tabs
  const panel = body.querySelector(".cp-tab-panel")
  function renderTab(tab) {
    body.querySelectorAll(".cp-tab").forEach((t) => t.classList.toggle("active", t.dataset.tab === tab))
    if (tab === "filter" && !isVideo) {
      panel.innerHTML = `
        <div class="cp-filters">
          ${CP_FILTERS.map((f) => `
            <button class="cp-filter ${cpState.filter === f.id ? "active" : ""}" data-f="${f.id}">
              <img src="${active.src}" alt="${f.name}" style="filter:${f.css}" />
              <span>${f.name}</span>
            </button>`).join("")}
        </div>`
      panel.querySelectorAll(".cp-filter").forEach((b) =>
        b.addEventListener("click", () => {
          cpState.filter = b.dataset.f
          panel.querySelectorAll(".cp-filter").forEach((x) => x.classList.toggle("active", x === b))
          applyPreview()
        })
      )
    } else {
      panel.innerHTML = `
        <div class="cp-sliders">
          ${CP_ADJUSTMENTS.map((a) => `
            <div class="cp-slider-row">
              <div class="cp-slider-head">
                <label for="cp-adj-${a.id}">${a.label}</label>
                <button class="cp-reset ${cpState.adjust[a.id] === 0 ? "hidden" : ""}" data-a="${a.id}" aria-label="Reset ${a.label}">Reset</button>
              </div>
              <div class="cp-slider-track">
                <input type="range" id="cp-adj-${a.id}" data-a="${a.id}" min="-100" max="100" value="${cpState.adjust[a.id]}" ${a.id === "vignette" || a.id === "sharpen" ? 'min="0"' : ""} />
                <span class="cp-slider-val">${cpState.adjust[a.id]}</span>
              </div>
            </div>`).join("")}
        </div>`
      panel.querySelectorAll('input[type="range"]').forEach((s) => {
        s.addEventListener("input", () => {
          cpState.adjust[s.dataset.a] = Number(s.value)
          s.parentElement.querySelector(".cp-slider-val").textContent = s.value
          s.closest(".cp-slider-row").querySelector(".cp-reset").classList.toggle("hidden", Number(s.value) === 0)
          applyPreview()
        })
      })
      panel.querySelectorAll(".cp-reset").forEach((r) =>
        r.addEventListener("click", () => {
          cpState.adjust[r.dataset.a] = 0
          const slider = panel.querySelector(`input[data-a="${r.dataset.a}"]`)
          slider.value = 0
          slider.parentElement.querySelector(".cp-slider-val").textContent = "0"
          r.classList.add("hidden")
          applyPreview()
        })
      )
    }
  }
  body.querySelectorAll(".cp-tab").forEach((t) => t.addEventListener("click", () => renderTab(t.dataset.tab)))
  renderTab(!isVideo && hasImages ? "filter" : "adjust")
}

/* ============================================================
   Step 3 — Caption & details
   ============================================================ */

function cpRenderStep3(body) {
  const active = cpState.files[0]
  const hasImage = cpState.files.some((f) => f.kind === "image")

  cpHeaderConfig({
    title: "Create new post",
    back: true,
    nextLabel: "Share",
    nextEnabled: !cpState.sharing,
    onNext: cpShare,
  })

  body.innerHTML = `
    <div class="cp-final-layout">
      <div class="cp-final-preview ${cpRatioClass()}">
        ${active
          ? active.kind === "video"
            ? `<video src="${active.src}" controls muted playsinline style="filter:${cpFullFilterCss()}"></video>`
            : `<img src="${active.src}" alt="Final preview" style="filter:${cpFullFilterCss()}" />`
          : '<div class="cp-no-media">Text-only post</div>'}
        <div class="cp-vignette" style="${cpState.adjust.vignette > 0 ? `box-shadow:inset 0 0 ${40 + cpState.adjust.vignette}px rgba(0,0,0,${Math.min(0.75, cpState.adjust.vignette / 120)})` : ""}"></div>
        ${cpState.files.length > 1 ? `<span class="cp-carousel-badge">1/${cpState.files.length}</span>` : ""}
        <div class="cp-tag-layer hidden"></div>
      </div>
      <div class="cp-form-col">
        <p class="cp-share-error hidden" role="alert"></p>
        <div class="cp-author">${avatarHtml(currentUser, "sm")} <strong>${escapeHtml(currentUser.username)}</strong></div>
        <div class="cp-caption-wrap">
          <textarea class="cp-caption" placeholder="Write a caption..." maxlength="2200">${escapeHtml(cpState.caption)}</textarea>
          <div class="cp-caption-foot">
            <button class="cp-emoji-btn" aria-label="Insert emoji" title="Emoji">&#9786;</button>
            <span class="cp-char-count">${cpState.caption.length}/2,200</span>
          </div>
          <div class="cp-suggest hidden"></div>
          <div class="cp-emoji-panel hidden"></div>
        </div>
        <div class="cp-field-row">
          <input type="text" class="cp-location-input input" placeholder="Add location" value="${escapeHtml(cpState.location)}" ${cpState.location ? "disabled" : ""} autocomplete="off" />
          <div class="cp-loc-suggest hidden"></div>
        </div>
        ${cpState.location ? `<div class="cp-chips"><span class="cp-chip">${escapeHtml(cpState.location)} <button class="cp-chip-x" data-x="loc" aria-label="Remove location">&times;</button></span></div>` : ""}
        <div class="cp-field-row">
          <input type="text" class="cp-tagpeople-input input" placeholder="Tag people" ${hasImage ? "" : "disabled title='Tagging is available for photos'"} readonly />
        </div>
        ${cpState.taggedUsers.length ? `<div class="cp-chips">${cpState.taggedUsers.map((t, i) => `<span class="cp-chip">@${escapeHtml(t.username)} <button class="cp-chip-x" data-x="${i}" aria-label="Remove tag">&times;</button></span>`).join("")}</div>` : ""}
        <button class="cp-section-toggle" data-s="access">Accessibility <span>&#8250;</span></button>
        <div class="cp-section hidden" data-panel="access">
          <input type="text" class="cp-alt-input input" placeholder="Write alt text..." maxlength="500" value="${escapeHtml(cpState.altText)}" />
          <p class="cp-hint">Alt text describes your photos for people with visual impairments.</p>
        </div>
        <button class="cp-section-toggle" data-s="advanced">Advanced settings <span>&#8250;</span></button>
        <div class="cp-section hidden" data-panel="advanced">
          <label class="toggle-row" style="border:none;padding:8px 0">
            <span>Hide like and view counts on this post</span>
            <input type="checkbox" class="toggle cp-hide-likes" ${cpState.hideLikes ? "checked" : ""} />
          </label>
          <label class="toggle-row" style="border:none;padding:8px 0">
            <span>Turn off commenting</span>
            <input type="checkbox" class="toggle cp-comments-off" ${cpState.commentsOff ? "checked" : ""} />
          </label>
        </div>
      </div>
    </div>`

  const caption = body.querySelector(".cp-caption")
  const charCount = body.querySelector(".cp-char-count")
  const suggest = body.querySelector(".cp-suggest")

  /* Caption: char count + #hashtag / @mention autosuggest */
  let suggestTimer
  caption.addEventListener("input", () => {
    cpState.caption = caption.value
    charCount.textContent = `${caption.value.length}/2,200`
    clearTimeout(suggestTimer)
    const upToCursor = caption.value.slice(0, caption.selectionStart)
    const match = upToCursor.match(/([#@])([\p{L}\p{N}_.]{1,30})$/u)
    if (!match) { suggest.classList.add("hidden"); return }
    suggestTimer = setTimeout(async () => {
      const [, sigil, q] = match
      try {
        let items = []
        if (sigil === "@") {
          const { users } = await api("/api/users/search?q=" + encodeURIComponent(q))
          items = users.slice(0, 5).map((u) => ({ label: "@" + u.username, insert: u.username }))
        } else {
          const { tags } = await api("/api/posts/hashtags/suggest?q=" + encodeURIComponent(q)).catch(() => ({ tags: [] }))
          items = (tags || []).slice(0, 5).map((t) => ({ label: "#" + t.tag + ` (${t.count})`, insert: t.tag }))
          if (items.length === 0) items = [{ label: "#" + q, insert: q }]
        }
        if (items.length === 0) { suggest.classList.add("hidden"); return }
        suggest.innerHTML = items.map((it, i) => `<button data-i="${i}">${escapeHtml(it.label)}</button>`).join("")
        suggest.classList.remove("hidden")
        suggest.querySelectorAll("button").forEach((b) =>
          b.addEventListener("click", () => {
            const it = items[Number(b.dataset.i)]
            const pos = caption.selectionStart
            const before = caption.value.slice(0, pos).replace(/([#@])([\p{L}\p{N}_.]{1,30})$/u, `$1${it.insert} `)
            caption.value = before + caption.value.slice(pos)
            cpState.caption = caption.value
            charCount.textContent = `${caption.value.length}/2,200`
            suggest.classList.add("hidden")
            caption.focus()
          })
        )
      } catch { suggest.classList.add("hidden") }
    }, 250)
  })

  /* Emoji picker */
  const emojiBtn = body.querySelector(".cp-emoji-btn")
  const emojiPanel = body.querySelector(".cp-emoji-panel")
  const EMOJIS = ["😀","😂","😍","🥰","😎","🤩","😢","😡","👍","🙌","👏","🔥","❤️","💯","✨","🎉","🌸","📸","🌅","🍕"]
  emojiBtn.addEventListener("click", () => {
    if (emojiPanel.classList.contains("hidden")) {
      emojiPanel.innerHTML = EMOJIS.map((e) => `<button type="button">${e}</button>`).join("")
      emojiPanel.classList.remove("hidden")
      emojiPanel.querySelectorAll("button").forEach((b) =>
        b.addEventListener("click", () => {
          caption.value += b.textContent
          cpState.caption = caption.value
          charCount.textContent = `${caption.value.length}/2,200`
          caption.focus()
        })
      )
    } else emojiPanel.classList.add("hidden")
  })

  /* Location autosuggest + chip */
  const locInput = body.querySelector(".cp-location-input")
  const locSuggest = body.querySelector(".cp-loc-suggest")
  if (!cpState.location) {
    locInput.addEventListener("input", () => {
      const q = locInput.value.trim().toLowerCase()
      if (!q) { locSuggest.classList.add("hidden"); return }
      const matches = CP_LOCATIONS.filter((l) => l.toLowerCase().includes(q)).slice(0, 5)
      const list = matches.length ? matches : [locInput.value.trim()]
      locSuggest.innerHTML = list.map((l) => `<button>${escapeHtml(l)}</button>`).join("")
      locSuggest.classList.remove("hidden")
      locSuggest.querySelectorAll("button").forEach((b) =>
        b.addEventListener("click", () => {
          cpState.location = b.textContent
          cpRenderStep()
        })
      )
    })
  }

  /* Chips removal (location + tagged users) */
  body.querySelectorAll(".cp-chip-x").forEach((x) =>
    x.addEventListener("click", () => {
      if (x.dataset.x === "loc") cpState.location = ""
      else cpState.taggedUsers.splice(Number(x.dataset.x), 1)
      cpRenderStep()
    })
  )

  /* Tag people: tap-on-photo overlay */
  const tagInput = body.querySelector(".cp-tagpeople-input")
  const tagLayer = body.querySelector(".cp-tag-layer")
  const previewEl = body.querySelector(".cp-final-preview")
  if (hasImage && tagLayer) {
    tagInput.addEventListener("click", () => {
      tagLayer.classList.toggle("hidden")
      tagLayer.innerHTML = tagLayer.classList.contains("hidden") ? "" : '<div class="cp-tag-hint">Tap the photo to tag someone</div>'
    })
    previewEl.addEventListener("click", (e) => {
      if (tagLayer.classList.contains("hidden")) return
      if (e.target.closest(".cp-tag-search") || e.target.closest(".cp-tag-pin")) return
      const rect = previewEl.getBoundingClientRect()
      const x = ((e.clientX - rect.left) / rect.width) * 100
      const y = ((e.clientY - rect.top) / rect.height) * 100
      tagLayer.querySelector(".cp-tag-search")?.remove()
      const box = document.createElement("div")
      box.className = "cp-tag-search"
      box.style.left = Math.min(70, Math.max(2, x)) + "%"
      box.style.top = Math.min(85, Math.max(2, y)) + "%"
      box.innerHTML = '<input type="text" placeholder="Search user..." autocomplete="off" /><div class="cp-tag-results"></div>'
      tagLayer.appendChild(box)
      const inp = box.querySelector("input")
      const resEl = box.querySelector(".cp-tag-results")
      inp.focus()
      let t
      inp.addEventListener("input", () => {
        clearTimeout(t)
        const q = inp.value.trim()
        if (!q) { resEl.innerHTML = ""; return }
        t = setTimeout(async () => {
          try {
            const { users } = await api("/api/users/search?q=" + encodeURIComponent(q))
            resEl.innerHTML = users.slice(0, 4).map((u) => `<button data-u="${escapeHtml(u.username)}">${escapeHtml(u.username)}</button>`).join("")
            resEl.querySelectorAll("button").forEach((b) =>
              b.addEventListener("click", () => {
                if (!cpState.taggedUsers.some((tu) => tu.username === b.dataset.u)) {
                  cpState.taggedUsers.push({ username: b.dataset.u, x, y })
                }
                cpRenderStep()
              })
            )
          } catch {}
        }, 250)
      })
    })
    // Render existing pins
    cpState.taggedUsers.forEach((t) => {
      if (t.x === undefined) return
      const pin = document.createElement("div")
      pin.className = "cp-tag-pin"
      pin.style.left = t.x + "%"
      pin.style.top = t.y + "%"
      pin.textContent = "@" + t.username
      tagLayer.appendChild(pin)
    })
  }

  /* Collapsible sections */
  body.querySelectorAll(".cp-section-toggle").forEach((btn) =>
    btn.addEventListener("click", () => {
      const panel = body.querySelector(`[data-panel="${btn.dataset.s}"]`)
      panel.classList.toggle("hidden")
      btn.querySelector("span").style.transform = panel.classList.contains("hidden") ? "" : "rotate(90deg)"
    })
  )

  /* Persist form state */
  body.querySelector(".cp-alt-input").addEventListener("input", (e) => { cpState.altText = e.target.value })
  body.querySelector(".cp-hide-likes").addEventListener("change", (e) => { cpState.hideLikes = e.target.checked })
  body.querySelector(".cp-comments-off").addEventListener("change", (e) => { cpState.commentsOff = e.target.checked })
}

/* ---------- Share (final submit) ---------- */

async function cpShare() {
  if (cpState.sharing) return
  cpState.sharing = true
  const modal = document.querySelector(".cp-modal")
  const nextBtn = modal.querySelector(".cp-next")
  const errEl = modal.querySelector(".cp-share-error")
  const progress = modal.querySelector(".cp-progress")
  const bar = modal.querySelector(".cp-progress-bar")
  nextBtn.disabled = true
  nextBtn.textContent = "Sharing..."
  errEl?.classList.add("hidden")
  progress.classList.remove("hidden")
  bar.style.width = "15%"

  try {
    // Process each media file (crop + filter baked in for images)
    const images = []
    const perFile = 55 / cpState.files.length
    for (let i = 0; i < cpState.files.length; i++) {
      const entry = cpState.files[i]
      const base = 15 + i * perFile
      if (entry.kind === "image") {
        images.push(cpExportImage(entry))
      } else {
        // Videos are too large for a JSON body (4.5MB serverless limit):
        // upload straight to Blob storage and send only the URL.
        // Report real byte-level progress so the bar doesn't look frozen
        // during long uploads on slow connections.
        // Tag video uploads so the server saves them as Reels.
        const videoUrl = await uploadMediaToBlob(entry.file, "posts", (percentage) => {
          bar.style.width = Math.round(base + (percentage / 100) * perFile) + "%"
        })
        images.push({ dataUrl: videoUrl, kind: "video" })
      }
      bar.style.width = Math.round(base + perFile) + "%"
    }

    bar.style.width = "75%"
    await api("/api/posts", {
      method: "POST",
      body: JSON.stringify({
        caption: cpState.caption,
        images,
        aspectRatio: cpState.ratio,
        location: cpState.location,
        taggedUsers: cpState.taggedUsers.map((t) => t.username),
        commentsEnabled: !cpState.commentsOff,
        hideLikes: cpState.hideLikes,
        altText: cpState.altText,
      }),
    })
    bar.style.width = "100%"
    const sharedVideo = cpState.files.some((f) => f.kind === "video")
    cpDestroy()
    toast(sharedVideo ? "Reel shared!" : "Post shared!")
    if (typeof loadFeed === "function") loadFeed()
  } catch (err) {
    // Retain all entered data — just show the error and re-enable Share
    cpState.sharing = false
    progress.classList.add("hidden")
    bar.style.width = "0%"
    nextBtn.disabled = false
    nextBtn.textContent = "Share"
    if (errEl) {
      errEl.textContent = err.message === "Request failed" ? "Failed to upload. Please try again." : err.message
      errEl.classList.remove("hidden")
    }
  }
}
