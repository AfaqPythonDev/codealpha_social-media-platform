/* ============ Full-screen Story Creator ============ */
/* Two screens: 1) media select (web fallback for camera), 2) editor with
   text / draw / sticker / music tools, audience selector, and publish. */

const SC_FONTS = [
  { label: "Classic", css: "600 FSpx -apple-system, 'Segoe UI', sans-serif" },
  { label: "Serif", css: "600 FSpx Georgia, 'Times New Roman', serif" },
  { label: "Mono", css: "600 FSpx 'Courier New', monospace" },
  { label: "Script", css: "400 FSpx 'Pacifico', cursive" },
]
const SC_COLORS = ["#ffffff", "#111111", "#ed4956", "#0095f6", "#fdcb3f", "#2ecc71"]
const SC_PENS = [
  { id: "pen", label: "Pen" },
  { id: "marker", label: "Marker" },
  { id: "neon", label: "Neon" },
  { id: "highlighter", label: "Highlighter" },
  { id: "eraser", label: "Eraser" },
]
const SC_SONGS = [
  { id: "s1", title: "Golden Hour", artist: "JVKE" },
  { id: "s2", title: "Blinding Lights", artist: "The Weeknd" },
  { id: "s3", title: "Levitating", artist: "Dua Lipa" },
  { id: "s4", title: "Heat Waves", artist: "Glass Animals" },
  { id: "s5", title: "As It Was", artist: "Harry Styles" },
  { id: "s6", title: "Flowers", artist: "Miley Cyrus" },
]

function openStoryCreator(onPublished) {
  /* ---------- state ---------- */
  let mediaImg = null // HTMLImageElement of the selected photo
  let elements = [] // text + sticker layers
  let strokes = [] // drawing strokes
  let music = null // attached song
  let audience = "public"
  let selectedId = null
  let elId = 0

  const root = document.createElement("div")
  root.className = "sc-root"
  root.setAttribute("role", "dialog")
  root.setAttribute("aria-modal", "true")
  root.setAttribute("aria-label", "Create story")
  document.body.appendChild(root)
  document.body.style.overflow = "hidden"

  function destroy() {
    root.remove()
    document.body.style.overflow = ""
    document.removeEventListener("keydown", onKey)
  }
  function hasEdits() {
    return elements.length > 0 || strokes.length > 0 || music !== null
  }
  function tryClose() {
    if (mediaImg && hasEdits()) {
      if (!confirm("Discard your story? Your edits will be lost.")) return
    }
    destroy()
  }
  function onKey(e) {
    if (e.key === "Escape") {
      const sheet = root.querySelector(".sc-sheet, .sc-popup")
      if (sheet) sheet.remove()
      else tryClose()
    }
  }
  document.addEventListener("keydown", onKey)

  /* ---------- Screen 1: media select ---------- */
  function renderSelect() {
    root.innerHTML = `
      <div class="sc-screen sc-select">
        <button class="sc-x" aria-label="Close">&times;</button>
        <div class="sc-select-body" id="sc-drop">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" class="sc-select-icon"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.5-3.5a2 2 0 0 0-2.83 0L6 20"/></svg>
          <h2>Create a story</h2>
          <p>Share a photo that disappears after 24 hours</p>
          <button class="btn btn-primary" id="sc-pick">Select from computer</button>
          <input type="file" id="sc-file" accept="image/*" class="hidden" />
        </div>
      </div>`
    root.querySelector(".sc-x").addEventListener("click", tryClose)
    const fileInput = root.querySelector("#sc-file")
    root.querySelector("#sc-pick").addEventListener("click", () => fileInput.click())
    fileInput.addEventListener("change", () => {
      const f = fileInput.files[0]
      if (f) loadFile(f)
    })
    const drop = root.querySelector("#sc-drop")
    drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("dragging") })
    drop.addEventListener("dragleave", () => drop.classList.remove("dragging"))
    drop.addEventListener("drop", (e) => {
      e.preventDefault()
      drop.classList.remove("dragging")
      const f = e.dataTransfer.files[0]
      if (f && f.type.startsWith("image/")) loadFile(f)
    })
  }

  function loadFile(file) {
    if (file.size > 12 * 1024 * 1024) return toast("Image is too large (max 12MB)", true)
    const reader = new FileReader()
    const img = new Image()
    img.onload = () => { mediaImg = img; renderEditor() }
    reader.onload = () => { img.src = reader.result }
    reader.onerror = () => toast("Could not read the file", true)
    reader.readAsDataURL(file)
  }

  /* ---------- Screen 2: editor ---------- */
  function renderEditor() {
    elements = []
    strokes = []
    music = null
    root.innerHTML = `
      <div class="sc-screen sc-editor">
        <div class="sc-stage-wrap">
          <div class="sc-stage" id="sc-stage">
            <canvas class="sc-media" id="sc-media"></canvas>
            <canvas class="sc-draw" id="sc-draw"></canvas>
            <div class="sc-layers" id="sc-layers"></div>
            <div class="sc-trash hidden" id="sc-trash" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
            </div>
            <div class="sc-music-pill hidden" id="sc-music-pill"></div>
          </div>
          <div class="sc-topbar">
            <button class="sc-tool" id="sc-back" aria-label="Back" title="Back">&#8249;</button>
            <div class="sc-topbar-right">
              <button class="sc-tool" id="sc-sticker-btn" aria-label="Add sticker" title="Sticker">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>
              </button>
              <button class="sc-tool sc-tool-text" id="sc-text-btn" aria-label="Add text" title="Text">Aa</button>
              <button class="sc-tool" id="sc-draw-btn" aria-label="Draw" title="Draw">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/></svg>
              </button>
              <button class="sc-tool" id="sc-music-btn" aria-label="Add music" title="Music">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
              </button>
            </div>
          </div>
          <div class="sc-subbar hidden" id="sc-subbar"></div>
          <div class="sc-bottombar">
            <div class="sc-audience">
              <button class="sc-aud-chip active" data-aud="public">Your story</button>
              <button class="sc-aud-chip sc-aud-cf" data-aud="closeFriends">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                Close Friends</button>
            </div>
            <button class="btn btn-primary" id="sc-send">Send to</button>
          </div>
        </div>
      </div>`

    const stage = root.querySelector("#sc-stage")
    const mediaCanvas = root.querySelector("#sc-media")
    const drawCanvas = root.querySelector("#sc-draw")
    const layers = root.querySelector("#sc-layers")

    /* size the 9:16 stage and draw the full photo (contain) over a blurred backdrop */
    function sizeStage() {
      const H = Math.min(window.innerHeight - 40, 780)
      const W = Math.round((H * 9) / 16)
      stage.style.width = W + "px"
      stage.style.height = H + "px"
      for (const c of [mediaCanvas, drawCanvas]) {
        c.width = W
        c.height = H
      }
      const ctx = mediaCanvas.getContext("2d")
      ctx.fillStyle = "#111"
      ctx.fillRect(0, 0, W, H)
      /* blurred cover-scaled backdrop fills the empty bars */
      const cover = Math.max(W / mediaImg.width, H / mediaImg.height)
      const bw = mediaImg.width * cover
      const bh = mediaImg.height * cover
      ctx.save()
      ctx.filter = "blur(24px) brightness(0.6)"
      ctx.drawImage(mediaImg, (W - bw) / 2, (H - bh) / 2, bw, bh)
      ctx.restore()
      /* full image on top, contain-fit so nothing is cropped */
      const s = Math.min(W / mediaImg.width, H / mediaImg.height)
      const dw = mediaImg.width * s
      const dh = mediaImg.height * s
      ctx.drawImage(mediaImg, (W - dw) / 2, (H - dh) / 2, dw, dh)
      redrawStrokes()
    }
    sizeStage()
    window.addEventListener("resize", sizeStage)

    root.querySelector("#sc-back").addEventListener("click", () => {
      if (hasEdits() && !confirm("Go back? Your edits will be lost.")) return
      mediaImg = null
      renderSelect()
    })

    /* ---------- element layer helpers ---------- */
    function addElement(el) {
      el.id = ++elId
      el.x = el.x ?? 0.5
      el.y = el.y ?? 0.4
      el.scale = el.scale ?? 1
      el.rotation = el.rotation ?? 0
      elements.push(el)
      renderElements()
      selectEl(el.id)
    }

    function renderElements() {
      layers.innerHTML = ""
      for (const el of elements) {
        const node = document.createElement("div")
        node.className = "sc-el" + (el.id === selectedId ? " selected" : "")
        node.dataset.id = el.id
        node.style.left = el.x * 100 + "%"
        node.style.top = el.y * 100 + "%"
        node.style.transform = `translate(-50%,-50%) scale(${el.scale}) rotate(${el.rotation}deg)`
        node.innerHTML = scElementHtml(el) + '<span class="sc-handle" aria-hidden="true"></span>'
        layers.appendChild(node)
      }
      attachElementEvents()
    }

    function scElementHtml(el) {
      if (el.type === "text") {
        const font = SC_FONTS[el.font].css.replace("FS", "28")
        const bg = el.highlight ? `background:${el.color};color:${el.color === "#ffffff" || el.color === "#fdcb3f" ? "#111" : "#fff"};padding:6px 14px;border-radius:8px;` : `color:${el.color};text-shadow:0 1px 4px rgba(0,0,0,.45);`
        return `<div class="sc-el-text" style="font:${font};${bg}text-align:${el.align}">${escapeHtml(el.text).replace(/\n/g, "<br>")}</div>`
      }
      if (el.type === "pill") {
        return `<div class="sc-el-pill">${escapeHtml(el.text)}</div>`
      }
      if (el.type === "emoji") {
        return `<div class="sc-el-emoji">${el.emoji}</div>`
      }
      if (el.type === "poll") {
        return `<div class="sc-el-card">
          <div class="q">${escapeHtml(el.question)}</div>
          <div class="opts"><span>${escapeHtml(el.options[0])}</span><span>${escapeHtml(el.options[1])}</span></div>
        </div>`
      }
      if (el.type === "question") {
        return `<div class="sc-el-card">
          <div class="q">${escapeHtml(el.prompt)}</div>
          <div class="ans">Type something...</div>
        </div>`
      }
      if (el.type === "countdown") {
        return `<div class="sc-el-card sc-el-count">
          <div class="q">${escapeHtml(el.name)}</div>
          <div class="cd">${escapeHtml(el.dateLabel)}</div>
        </div>`
      }
      return ""
    }

    function selectEl(id) {
      selectedId = id
      renderElements()
    }

    /* drag / resize / rotate / drag-to-delete */
    function attachElementEvents() {
      const trash = root.querySelector("#sc-trash")
      layers.querySelectorAll(".sc-el").forEach((node) => {
        const el = elements.find((e) => e.id === Number(node.dataset.id))
        const handle = node.querySelector(".sc-handle")

        node.addEventListener("pointerdown", (e) => {
          if (e.target === handle) return
          e.preventDefault()
          selectEl(el.id)
          const fresh = layers.querySelector(`[data-id="${el.id}"]`)
          const rect = stage.getBoundingClientRect()
          const startX = e.clientX
          const startY = e.clientY
          const origX = el.x
          const origY = el.y
          let overTrash = false
          trash.classList.remove("hidden")
          const move = (ev) => {
            el.x = origX + (ev.clientX - startX) / rect.width
            el.y = origY + (ev.clientY - startY) / rect.height
            fresh.style.left = el.x * 100 + "%"
            fresh.style.top = el.y * 100 + "%"
            const tr = trash.getBoundingClientRect()
            overTrash = ev.clientX > tr.left - 20 && ev.clientX < tr.right + 20 && ev.clientY > tr.top - 20
            trash.classList.toggle("armed", overTrash)
            fresh.style.opacity = overTrash ? "0.4" : "1"
          }
          const up = () => {
            document.removeEventListener("pointermove", move)
            document.removeEventListener("pointerup", up)
            trash.classList.add("hidden")
            trash.classList.remove("armed")
            if (overTrash) {
              elements = elements.filter((x) => x.id !== el.id)
              selectedId = null
              renderElements()
            }
          }
          document.addEventListener("pointermove", move)
          document.addEventListener("pointerup", up)
        })

        /* corner handle: distance = scale, angle = rotation */
        handle.addEventListener("pointerdown", (e) => {
          e.preventDefault()
          e.stopPropagation()
          const rect = stage.getBoundingClientRect()
          const cx = rect.left + el.x * rect.width
          const cy = rect.top + el.y * rect.height
          const startDist = Math.hypot(e.clientX - cx, e.clientY - cy)
          const startAngle = (Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI
          const origScale = el.scale
          const origRot = el.rotation
          const fresh = layers.querySelector(`[data-id="${el.id}"]`)
          const move = (ev) => {
            const d = Math.hypot(ev.clientX - cx, ev.clientY - cy)
            const a = (Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180) / Math.PI
            el.scale = Math.max(0.4, Math.min(3.5, origScale * (d / startDist)))
            el.rotation = origRot + (a - startAngle)
            fresh.style.transform = `translate(-50%,-50%) scale(${el.scale}) rotate(${el.rotation}deg)`
          }
          const up = () => {
            document.removeEventListener("pointermove", move)
            document.removeEventListener("pointerup", up)
          }
          document.addEventListener("pointermove", move)
          document.addEventListener("pointerup", up)
        })

        /* double-click a text layer to edit it again */
        if (el.type === "text") {
          node.addEventListener("dblclick", () => openTextTool(el))
        }
      })
      /* click empty canvas: deselect */
      layers.addEventListener("pointerdown", (e) => {
        if (e.target === layers) selectEl(null)
      })
    }

    /* ---------- Text tool ---------- */
    root.querySelector("#sc-text-btn").addEventListener("click", () => openTextTool(null))

    function openTextTool(existing) {
      const state = existing || { type: "text", text: "", font: 0, color: "#ffffff", align: "center", highlight: false }
      const subbar = root.querySelector("#sc-subbar")
      subbar.classList.remove("hidden")
      subbar.innerHTML = `
        <div class="sc-text-toolbar">
          <button class="sc-tool sc-tool-text" id="tt-font" title="Font">${SC_FONTS[state.font].label}</button>
          <div class="sc-swatches">${SC_COLORS.map((c) => `<button class="sc-swatch${c === state.color ? " on" : ""}" data-c="${c}" style="background:${c}" aria-label="Text color ${c}"></button>`).join("")}</div>
          <button class="sc-tool" id="tt-align" title="Alignment">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="3" y1="6" x2="21" y2="6"/><line x1="6" y1="12" x2="18" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
          </button>
          <button class="sc-tool sc-tool-text${state.highlight ? " on" : ""}" id="tt-bg" title="Background">A</button>
          <button class="btn btn-primary btn-sm" id="tt-done">Done</button>
        </div>
        <textarea class="sc-text-input" id="tt-input" rows="2" placeholder="Type something...">${escapeHtml(state.text)}</textarea>`
      const input = subbar.querySelector("#tt-input")
      const applyPreviewStyle = () => {
        input.style.font = SC_FONTS[state.font].css.replace("FS", "26")
        input.style.textAlign = state.align
        if (state.highlight) {
          input.style.background = state.color
          input.style.color = state.color === "#ffffff" || state.color === "#fdcb3f" ? "#111" : "#fff"
        } else {
          input.style.background = "rgba(0,0,0,0.35)"
          input.style.color = state.color
        }
      }
      applyPreviewStyle()
      setTimeout(() => input.focus(), 50)

      subbar.querySelector("#tt-font").addEventListener("click", (e) => {
        state.font = (state.font + 1) % SC_FONTS.length
        e.target.textContent = SC_FONTS[state.font].label
        applyPreviewStyle()
      })
      subbar.querySelectorAll(".sc-swatch").forEach((sw) =>
        sw.addEventListener("click", () => {
          state.color = sw.dataset.c
          subbar.querySelectorAll(".sc-swatch").forEach((s) => s.classList.toggle("on", s === sw))
          applyPreviewStyle()
        })
      )
      subbar.querySelector("#tt-align").addEventListener("click", () => {
        state.align = state.align === "center" ? "left" : state.align === "left" ? "right" : "center"
        applyPreviewStyle()
      })
      subbar.querySelector("#tt-bg").addEventListener("click", (e) => {
        state.highlight = !state.highlight
        e.target.classList.toggle("on", state.highlight)
        applyPreviewStyle()
      })
      subbar.querySelector("#tt-done").addEventListener("click", () => {
        state.text = input.value.trim()
        subbar.classList.add("hidden")
        subbar.innerHTML = ""
        if (!state.text) {
          if (existing) {
            elements = elements.filter((x) => x.id !== existing.id)
            renderElements()
          }
          return
        }
        if (existing) renderElements()
        else addElement(state)
      })
    }

    /* ---------- Draw tool ---------- */
    let drawMode = false
    let pen = { style: "pen", color: "#ffffff", size: 6 }

    function redrawStrokes() {
      const dctx = drawCanvas.getContext("2d")
      const W = drawCanvas.width
      const H = drawCanvas.height
      dctx.clearRect(0, 0, W, H)
      for (const s of strokes) scPaintStroke(dctx, s, W, H)
    }

    root.querySelector("#sc-draw-btn").addEventListener("click", () => {
      drawMode = !drawMode
      drawCanvas.classList.toggle("drawing", drawMode)
      const subbar = root.querySelector("#sc-subbar")
      if (!drawMode) {
        subbar.classList.add("hidden")
        subbar.innerHTML = ""
        return
      }
      subbar.classList.remove("hidden")
      subbar.innerHTML = `
        <div class="sc-draw-toolbar">
          <div class="sc-pens">${SC_PENS.map((p) => `<button class="sc-pen-btn${p.id === pen.style ? " on" : ""}" data-p="${p.id}">${p.label}</button>`).join("")}</div>
          <div class="sc-draw-row">
            <div class="sc-swatches">${SC_COLORS.map((c) => `<button class="sc-swatch${c === pen.color ? " on" : ""}" data-c="${c}" style="background:${c}" aria-label="Pen color ${c}"></button>`).join("")}</div>
            <input type="range" id="pen-size" min="2" max="26" value="${pen.size}" aria-label="Brush size" />
            <button class="sc-tool" id="pen-undo" title="Undo" aria-label="Undo">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/></svg>
            </button>
            <button class="btn btn-primary btn-sm" id="pen-done">Done</button>
          </div>
        </div>`
      subbar.querySelectorAll(".sc-pen-btn").forEach((b) =>
        b.addEventListener("click", () => {
          pen.style = b.dataset.p
          subbar.querySelectorAll(".sc-pen-btn").forEach((x) => x.classList.toggle("on", x === b))
        })
      )
      subbar.querySelectorAll(".sc-swatch").forEach((sw) =>
        sw.addEventListener("click", () => {
          pen.color = sw.dataset.c
          subbar.querySelectorAll(".sc-swatch").forEach((s) => s.classList.toggle("on", s === sw))
        })
      )
      subbar.querySelector("#pen-size").addEventListener("input", (e) => { pen.size = Number(e.target.value) })
      subbar.querySelector("#pen-undo").addEventListener("click", () => {
        strokes.pop()
        redrawStrokes()
      })
      subbar.querySelector("#pen-done").addEventListener("click", () => root.querySelector("#sc-draw-btn").click())
    })

    let activeStroke = null
    drawCanvas.addEventListener("pointerdown", (e) => {
      if (!drawMode) return
      e.preventDefault()
      const r = drawCanvas.getBoundingClientRect()
      activeStroke = { style: pen.style, color: pen.color, size: pen.size, points: [{ x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }] }
      drawCanvas.setPointerCapture(e.pointerId)
    })
    drawCanvas.addEventListener("pointermove", (e) => {
      if (!activeStroke) return
      const r = drawCanvas.getBoundingClientRect()
      activeStroke.points.push({ x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height })
      redrawStrokes()
      scPaintStroke(drawCanvas.getContext("2d"), activeStroke, drawCanvas.width, drawCanvas.height)
    })
    const endStroke = () => {
      if (activeStroke && activeStroke.points.length > 1) strokes.push(activeStroke)
      activeStroke = null
      redrawStrokes()
    }
    drawCanvas.addEventListener("pointerup", endStroke)
    drawCanvas.addEventListener("pointercancel", endStroke)

    /* ---------- Sticker picker ---------- */
    root.querySelector("#sc-sticker-btn").addEventListener("click", openStickerSheet)

    function openStickerSheet() {
      const sheet = document.createElement("div")
      sheet.className = "sc-sheet"
      sheet.innerHTML = `
        <div class="sc-sheet-inner">
          <div class="sc-sheet-grab"></div>
          <div class="sc-sticker-grid">
            <button class="sc-stk" data-k="location">LOCATION</button>
            <button class="sc-stk" data-k="mention">@MENTION</button>
            <button class="sc-stk" data-k="hashtag">#HASHTAG</button>
            <button class="sc-stk sc-stk-poll" data-k="poll">POLL</button>
            <button class="sc-stk" data-k="question">QUESTIONS</button>
            <button class="sc-stk" data-k="countdown">COUNTDOWN</button>
            <button class="sc-stk" data-k="time">TIME</button>
            <button class="sc-stk sc-stk-soon" data-k="quiz">QUIZ</button>
            <button class="sc-stk sc-stk-soon" data-k="gif">GIF</button>
          </div>
          <div class="sc-emoji-row">
            ${["😂", "😍", "🔥", "❤️", "🎉", "😎", "🥹", "👏", "💯", "🌟", "🙌", "😮"].map((e) => `<button class="sc-emoji-btn" data-e="${e}">${e}</button>`).join("")}
          </div>
        </div>`
      root.appendChild(sheet)
      sheet.addEventListener("click", (e) => { if (e.target === sheet) sheet.remove() })

      sheet.querySelectorAll(".sc-emoji-btn").forEach((b) =>
        b.addEventListener("click", () => {
          addElement({ type: "emoji", emoji: b.dataset.e })
          sheet.remove()
        })
      )
      sheet.querySelectorAll(".sc-stk").forEach((b) =>
        b.addEventListener("click", () => {
          const k = b.dataset.k
          sheet.remove()
          if (k === "quiz" || k === "gif") return toast("Coming soon")
          if (k === "time") {
            const now = new Date()
            return addElement({ type: "pill", text: now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) })
          }
          if (k === "location") return openConfigPopup("Add location", [{ id: "v", label: "Location", ph: "e.g. New York" }], (vals) => addElement({ type: "pill", text: "📍 " + vals.v }))
          if (k === "mention") return openConfigPopup("Mention someone", [{ id: "v", label: "Username", ph: "username" }], (vals) => addElement({ type: "pill", text: "@" + vals.v.replace(/^@/, "") }))
          if (k === "hashtag") return openConfigPopup("Add hashtag", [{ id: "v", label: "Hashtag", ph: "topic" }], (vals) => addElement({ type: "pill", text: "#" + vals.v.replace(/^#/, "") }))
          if (k === "poll")
            return openConfigPopup(
              "Create a poll",
              [
                { id: "q", label: "Question", ph: "Ask a question..." },
                { id: "o1", label: "Option 1", ph: "Yes", val: "Yes" },
                { id: "o2", label: "Option 2", ph: "No", val: "No" },
              ],
              (vals) => addElement({ type: "poll", question: vals.q, options: [vals.o1, vals.o2] })
            )
          if (k === "question") return openConfigPopup("Questions", [{ id: "v", label: "Prompt", ph: "Ask me a question", val: "Ask me a question" }], (vals) => addElement({ type: "question", prompt: vals.v }))
          if (k === "countdown")
            return openConfigPopup(
              "Countdown",
              [
                { id: "n", label: "Event name", ph: "e.g. Launch day" },
                { id: "d", label: "Date", ph: "", inputType: "datetime-local" },
              ],
              (vals) => {
                const label = vals.d ? new Date(vals.d).toLocaleDateString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : ""
                addElement({ type: "countdown", name: vals.n, date: vals.d, dateLabel: label })
              }
            )
        })
      )
    }

    /* small config popup for interactive stickers; Done disabled until all fields filled */
    function openConfigPopup(title, fields, onDone) {
      const pop = document.createElement("div")
      pop.className = "sc-popup"
      pop.innerHTML = `
        <div class="sc-popup-inner">
          <h3>${escapeHtml(title)}</h3>
          ${fields.map((f) => `<div class="field"><label for="cfg-${f.id}">${escapeHtml(f.label)}</label><input class="input" id="cfg-${f.id}" type="${f.inputType || "text"}" placeholder="${escapeHtml(f.ph)}" value="${escapeHtml(f.val || "")}" maxlength="80" /></div>`).join("")}
          <div class="sc-popup-actions">
            <button class="btn btn-secondary" id="cfg-cancel">Cancel</button>
            <button class="btn btn-primary" id="cfg-done" disabled>Done</button>
          </div>
        </div>`
      root.appendChild(pop)
      const doneBtn = pop.querySelector("#cfg-done")
      const check = () => {
        doneBtn.disabled = fields.some((f) => f.inputType !== "datetime-local" && !pop.querySelector(`#cfg-${f.id}`).value.trim())
      }
      fields.forEach((f) => pop.querySelector(`#cfg-${f.id}`).addEventListener("input", check))
      check()
      setTimeout(() => pop.querySelector(".input").focus(), 50)
      pop.querySelector("#cfg-cancel").addEventListener("click", () => pop.remove())
      pop.addEventListener("click", (e) => { if (e.target === pop) pop.remove() })
      doneBtn.addEventListener("click", () => {
        const vals = {}
        fields.forEach((f) => { vals[f.id] = pop.querySelector(`#cfg-${f.id}`).value.trim() })
        pop.remove()
        onDone(vals)
      })
    }

    /* ---------- Music tool ---------- */
    root.querySelector("#sc-music-btn").addEventListener("click", () => {
      const sheet = document.createElement("div")
      sheet.className = "sc-sheet"
      sheet.innerHTML = `
        <div class="sc-sheet-inner">
          <div class="sc-sheet-grab"></div>
          <input class="input sc-music-search" id="sc-song-q" placeholder="Search for a song" />
          <div class="sc-song-list" id="sc-song-list"></div>
        </div>`
      root.appendChild(sheet)
      sheet.addEventListener("click", (e) => { if (e.target === sheet) sheet.remove() })
      const list = sheet.querySelector("#sc-song-list")
      const renderSongs = (q = "") => {
        const hits = SC_SONGS.filter((s) => (s.title + " " + s.artist).toLowerCase().includes(q.toLowerCase()))
        list.innerHTML = hits.length
          ? hits.map((s) => `
            <button class="sc-song" data-id="${s.id}">
              <span class="sc-song-thumb"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg></span>
              <span class="sc-song-meta"><strong>${escapeHtml(s.title)}</strong><span>${escapeHtml(s.artist)}</span></span>
            </button>`).join("")
          : '<p class="sc-song-empty">No songs found</p>'
        list.querySelectorAll(".sc-song").forEach((b) =>
          b.addEventListener("click", () => {
            const s = SC_SONGS.find((x) => x.id === b.dataset.id)
            music = { trackId: s.id, title: s.title, artist: s.artist, startTime: 0, duration: 15 }
            const pill = root.querySelector("#sc-music-pill")
            pill.classList.remove("hidden")
            pill.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="13" height="13"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg> ${escapeHtml(s.title)} &middot; ${escapeHtml(s.artist)} <button class="sc-music-x" aria-label="Remove music">&times;</button>`
            pill.querySelector(".sc-music-x").addEventListener("click", () => {
              music = null
              pill.classList.add("hidden")
            })
            sheet.remove()
          })
        )
      }
      renderSongs()
      sheet.querySelector("#sc-song-q").addEventListener("input", (e) => renderSongs(e.target.value))
      setTimeout(() => sheet.querySelector("#sc-song-q").focus(), 50)
    })

    /* ---------- Audience selector ---------- */
    root.querySelectorAll(".sc-aud-chip").forEach((chip) =>
      chip.addEventListener("click", () => {
        audience = chip.dataset.aud
        root.querySelectorAll(".sc-aud-chip").forEach((c) => c.classList.toggle("active", c === chip))
      })
    )

    /* ---------- Publish ---------- */
    root.querySelector("#sc-send").addEventListener("click", async () => {
      const btn = root.querySelector("#sc-send")
      btn.disabled = true
      btn.innerHTML = '<span class="spinner spinner-sm"></span>'
      selectedId = null
      renderElements()
      try {
        const dataUrl = await flatten()
        const overlays = [
          ...elements.map((el) => {
            const { id, ...rest } = el
            return { position: { x: el.x, y: el.y }, ...rest }
          }),
          ...(music ? [{ type: "music", ...music }] : []),
          ...(strokes.length ? [{ type: "drawing", strokeCount: strokes.length }] : []),
        ]
        await api("/api/stories", {
          method: "POST",
          body: JSON.stringify({ mediaUrl: dataUrl, mediaType: "image", overlays, audience }),
        })
        destroy()
        toast("Your story has been shared")
        if (typeof onPublished === "function") onPublished()
      } catch (err) {
        btn.disabled = false
        btn.textContent = "Send to"
        toast(err.message || "Failed to share story", true)
      }
    })

    /* flatten stage (photo + drawings + element layers) into one 540x960 JPEG */
    async function flatten() {
      const W = 540
      const H = 960
      const out = document.createElement("canvas")
      out.width = W
      out.height = H
      const ctx = out.getContext("2d")
      ctx.drawImage(mediaCanvas, 0, 0, W, H)
      ctx.drawImage(drawCanvas, 0, 0, W, H)
      /* redraw HTML layers scaled to the export canvas */
      const stageRect = stage.getBoundingClientRect()
      const k = W / stageRect.width
      for (const el of elements) {
        const node = layers.querySelector(`[data-id="${el.id}"] > div`)
        if (!node) continue
        const r = node.getBoundingClientRect()
        const cx = (r.left + r.width / 2 - stageRect.left) * k
        const cy = (r.top + r.height / 2 - stageRect.top) * k
        ctx.save()
        ctx.translate(cx, cy)
        ctx.rotate((el.rotation * Math.PI) / 180)
        scPaintElement(ctx, el, r.width * k, r.height * k)
        ctx.restore()
      }
      if (music) {
        ctx.save()
        const label = `${music.title} · ${music.artist}`
        ctx.font = "600 18px -apple-system, sans-serif"
        const tw = ctx.measureText(label).width + 40
        scRoundRect(ctx, (W - tw) / 2, H - 70, tw, 36, 18)
        ctx.fillStyle = "rgba(0,0,0,0.55)"
        ctx.fill()
        ctx.fillStyle = "#fff"
        ctx.textAlign = "center"
        ctx.textBaseline = "middle"
        ctx.fillText("♪ " + label, W / 2, H - 52)
        ctx.restore()
      }
      return out.toDataURL("image/jpeg", 0.82)
    }
  }

  renderSelect()
}

/* ---- painting helpers (shared by live draw + export) ---- */
function scPaintStroke(ctx, s, W, H) {
  if (s.points.length < 2) return
  ctx.save()
  ctx.lineCap = "round"
  ctx.lineJoin = "round"
  ctx.lineWidth = s.size * (W / 440)
  ctx.strokeStyle = s.color
  ctx.globalAlpha = 1
  ctx.shadowBlur = 0
  ctx.globalCompositeOperation = "source-over"
  if (s.style === "eraser") ctx.globalCompositeOperation = "destination-out"
  if (s.style === "marker") { ctx.lineWidth *= 1.8; ctx.globalAlpha = 0.85 }
  if (s.style === "highlighter") { ctx.lineWidth *= 3; ctx.globalAlpha = 0.4 }
  if (s.style === "neon") { ctx.shadowBlur = 12; ctx.shadowColor = s.color; ctx.strokeStyle = "#ffffff"; ctx.lineWidth *= 0.9 }
  ctx.beginPath()
  ctx.moveTo(s.points[0].x * W, s.points[0].y * H)
  for (let i = 1; i < s.points.length; i++) ctx.lineTo(s.points[i].x * W, s.points[i].y * H)
  if (s.style === "neon") { ctx.stroke() }
  ctx.stroke()
  ctx.restore()
}

function scRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/* draw a single element (centered at origin) onto the export canvas */
function scPaintElement(ctx, el, w, h) {
  const dark = el.color === "#ffffff" || el.color === "#fdcb3f"
  if (el.type === "text") {
    const fs = 28 * el.scale * (540 / 440)
    ctx.font = SC_FONTS[el.font].css.replace("FS", String(fs))
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    const lines = el.text.split("\n")
    const lh = fs * 1.25
    if (el.highlight) {
      const maxW = Math.max(...lines.map((l) => ctx.measureText(l).width))
      scRoundRect(ctx, -maxW / 2 - 14, (-lines.length * lh) / 2 - 6, maxW + 28, lines.length * lh + 12, 10)
      ctx.fillStyle = el.color
      ctx.fill()
      ctx.fillStyle = dark ? "#111" : "#fff"
    } else {
      ctx.shadowColor = "rgba(0,0,0,0.45)"
      ctx.shadowBlur = 4
      ctx.fillStyle = el.color
    }
    lines.forEach((l, i) => ctx.fillText(l, 0, (i - (lines.length - 1) / 2) * lh))
  } else if (el.type === "emoji") {
    ctx.font = `${48 * el.scale * (540 / 440)}px sans-serif`
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    ctx.fillText(el.emoji, 0, 0)
  } else if (el.type === "pill") {
    const fs = 16 * el.scale * (540 / 440)
    ctx.font = `700 ${fs}px -apple-system, sans-serif`
    const tw = ctx.measureText(el.text).width
    scRoundRect(ctx, -tw / 2 - 14, -fs, tw + 28, fs * 2, fs)
    ctx.fillStyle = "rgba(255,255,255,0.95)"
    ctx.fill()
    ctx.fillStyle = "#111"
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    ctx.fillText(el.text, 0, 0)
  } else {
    /* card stickers: poll / question / countdown */
    ctx.fillStyle = "rgba(255,255,255,0.97)"
    scRoundRect(ctx, -w / 2, -h / 2, w, h, 14)
    ctx.fill()
    ctx.fillStyle = "#111"
    ctx.textAlign = "center"
    const fs = 15 * el.scale * (540 / 440)
    ctx.font = `700 ${fs}px -apple-system, sans-serif`
    if (el.type === "poll") {
      ctx.fillText(el.question, 0, -h / 2 + fs * 1.6)
      ctx.strokeStyle = "#dbdbdb"
      const bw = w * 0.42
      ;[-1, 1].forEach((side, i) => {
        const bx = side < 0 ? -w / 2 + w * 0.05 : w / 2 - w * 0.05 - bw
        scRoundRect(ctx, bx, 0, bw, h * 0.32, 8)
        ctx.stroke()
        ctx.fillText(el.options[i], bx + bw / 2, h * 0.32 / 2 + fs * 0.35)
      })
    } else if (el.type === "question") {
      ctx.fillText(el.prompt, 0, -fs * 0.5)
      ctx.fillStyle = "#8e8e8e"
      ctx.font = `400 ${fs * 0.85}px -apple-system, sans-serif`
      ctx.fillText("Type something...", 0, fs * 1.2)
    } else if (el.type === "countdown") {
      ctx.fillText(el.name, 0, -fs * 0.4)
      ctx.font = `800 ${fs * 1.2}px -apple-system, sans-serif`
      ctx.fillText(el.dateLabel || "", 0, fs * 1.3)
    }
  }
}
