/* ============ Reels page: vertical snap scroll player ============ */

const RI = {
  heartOutline: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',
  heartFilled: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',
  comment: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>',
  bookmarkOutline: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m19 21-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
  bookmarkFilled: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2"><path d="m19 21-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
  dots: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>',
  note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
  soundOn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
  soundOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>',
  video: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="3" width="20" height="18" rx="3"/><path d="M2 8h20"/><path d="m7 3 3 5"/><path d="m13 3 3 5"/><path d="m10.5 12.5 4 2.5-4 2.5z" fill="currentColor"/></svg>',
}

const reelsState = {
  queue: [],
  loadedIds: new Set(),
  activeItem: null,
  fetching: false,
  exhausted: false,
  commentsPausedVideo: null,
}

function reelsMutedPref() {
  return sessionStorage.getItem("vg_reels_muted") === "1"
}
function setReelsMutedPref(muted) {
  sessionStorage.setItem("vg_reels_muted", muted ? "1" : "0")
}

/* ---------- rendering ---------- */

function reelItemHtml(reel, index) {
  const isOwner = reel.user_id === currentUser.id
  const audioText = `${escapeHtml(reel.audio_title || "Original Audio")} - ${escapeHtml(reel.audio_artist || reel.username)}`
  const commentsOff = reel.comments_enabled === false
  return `
  <section class="reel-item" data-index="${index}" data-reel-id="${reel.id}" data-username="${escapeHtml(reel.username)}" aria-label="Reel by ${escapeHtml(reel.username)}">
    <div class="reel-frame">
      <div class="reel-video-bg" ${reel.cover_url ? `style="background-image:url('${escapeHtml(reel.cover_url)}')"` : ""}></div>
      <video class="reel-video" playsinline loop preload="${index < 2 ? "auto" : "metadata"}" ${reel.cover_url ? `poster="${escapeHtml(reel.cover_url)}"` : ""}></video>
      <div class="reel-loading hidden"><div class="spinner"></div></div>
      <div class="reel-overlay-layer"></div>
      <div class="heart-burst hidden">${RI.heartFilled}</div>
      <div class="reel-tap-sound hidden">${RI.soundOn}<span>Tap for sound</span></div>
      <button class="reel-mute-btn" aria-label="${reelsMutedPref() ? "Unmute" : "Mute"}">${reelsMutedPref() ? RI.soundOff : RI.soundOn}</button>

      <div class="reel-actions">
        <button class="reel-action reel-like ${reel.liked_by_me ? "liked" : ""}" aria-label="${reel.liked_by_me ? "Unlike" : "Like"}">
          ${reel.liked_by_me ? RI.heartFilled : RI.heartOutline}<span class="reel-like-count">${formatPostCount(reel.like_count)}</span>
        </button>
        <button class="reel-action reel-comment" aria-label="Comments" ${commentsOff ? 'disabled title="Comments are turned off"' : ""}>
          ${RI.comment}<span>${commentsOff ? "" : formatPostCount(reel.comment_count)}</span>
        </button>
        <button class="reel-action reel-share" aria-label="Share">${RI.share}</button>
        <button class="reel-action reel-save ${reel.saved_by_me ? "saved" : ""}" aria-label="${reel.saved_by_me ? "Unsave" : "Save"}">
          ${reel.saved_by_me ? RI.bookmarkFilled : RI.bookmarkOutline}
        </button>
        <button class="reel-action reel-more" aria-label="More options">${RI.dots}</button>
        <a class="reel-audio-disc" href="/audio/${reel.audio_id || 0}" aria-label="Go to audio page"
           style="background-image:url('${escapeHtml(reel.cover_url || reel.avatar_url || "")}')"></a>
      </div>

      <div class="reel-meta">
        <div class="reel-meta-user">
          <a href="/profile/${escapeHtml(reel.username)}">${avatarHtml(reel, "sm")}</a>
          <a href="/profile/${escapeHtml(reel.username)}" class="username">${escapeHtml(reel.username)}</a>
          ${!isOwner && !reel.following_author ? '<button class="reel-follow-btn">Follow</button>' : ""}
        </div>
        ${reel.caption ? `<p class="reel-caption">${richCaption(reel.caption)}</p><button class="reel-caption-more">... more</button>` : ""}
        <div class="reel-audio-line">${RI.note}<div class="reel-audio-ticker"><span>${audioText}</span></div></div>
      </div>

      <div class="reel-progress"><div class="reel-progress-fill"></div></div>
    </div>
  </section>`
}

function unavailableItemHtml() {
  return `
  <section class="reel-item" data-unavailable="1">
    <div class="reel-frame">
      <div class="reel-unavailable">
        ${RI.video}
        <h3>This Reel is no longer available</h3>
        <p>It may have been deleted. Keep scrolling to watch more.</p>
      </div>
    </div>
  </section>`
}

/* ---------- multi-clip playback engine ---------- */

function setupReelPlayback(item, reel) {
  const video = item.querySelector(".reel-video")
  const progressFill = item.querySelector(".reel-progress-fill")
  const overlayLayer = item.querySelector(".reel-overlay-layer")
  const loading = item.querySelector(".reel-loading")

  const clips =
    Array.isArray(reel.clips) && reel.clips.length > 0
      ? reel.clips
      : [{ url: reel.image_url, trimStart: 0, trimEnd: 0, speed: 1 }]

  const allOverlays = Array.isArray(reel.overlays) ? reel.overlays : []
  const overlays = allOverlays.filter((o) => o.type === "text" || o.type === "sticker")

  // Voiceover: separate audio layer that stays in sync with the video's play state
  const vo = allOverlays.find((o) => o.type === "voiceover" && o.data?.url)
  if (vo) {
    const voAudio = new Audio(vo.data.url)
    voAudio.preload = "auto"
    item._voiceover = voAudio
    video.volume = Math.max(0, Math.min(Number(vo.data.originalVolume ?? 0.4), 1))
    voAudio.volume = Math.max(0, Math.min(Number(vo.data.voiceVolume ?? 1), 1))
    video.addEventListener("play", () => {
      voAudio.muted = video.muted
      voAudio.play().catch(() => {})
    })
    video.addEventListener("pause", () => voAudio.pause())
    video.addEventListener("volumechange", () => (voAudio.muted = video.muted))
    // restart voiceover when the reel loops back to the first clip
    voAudio.loop = clips.length === 1
    video.addEventListener("ended", () => {
      if (item._engine && item._engine.clipIndex >= clips.length - 1) voAudio.currentTime = 0
    })
  }
  overlayLayer.innerHTML = overlays
    .map((o, i) => {
      const x = Number(o.position?.x) || 50
      const y = Number(o.position?.y) || 40
      return `<div class="reel-text-overlay hidden" data-ov="${i}" style="left:${Math.min(95, Math.max(5, x))}%;top:${Math.min(95, Math.max(5, y))}%">${escapeHtml(o.content)}</div>`
    })
    .join("")
  const overlayEls = overlayLayer.querySelectorAll(".reel-text-overlay")

  const engine = {
    clipIndex: 0,
    clipDurations: clips.map((c) => (c.trimEnd > c.trimStart ? c.trimEnd - c.trimStart : 0)),
    effective(i) {
      return (this.clipDurations[i] || 0) / (clips[i].speed || 1)
    },
    totalEffective() {
      return this.clipDurations.reduce((sum, _, i) => sum + this.effective(i), 0)
    },
    loadClip(i, autoplay) {
      this.clipIndex = i
      const clip = clips[i]
      video.src = clip.url
      video.playbackRate = Math.max(0.3, Math.min(clip.speed || 1, 3))
      // loop only when there's a single clip; multi-clip loops via 'ended' handler
      video.loop = clips.length === 1 && !(clip.trimEnd > clip.trimStart)
      const onMeta = () => {
        if (!(clip.trimEnd > clip.trimStart)) this.clipDurations[i] = video.duration || 0
        if (clip.trimStart > 0) video.currentTime = clip.trimStart
      }
      video.addEventListener("loadedmetadata", onMeta, { once: true })
      if (autoplay) playReelVideo(item)
    },
    next() {
      const nextIndex = (this.clipIndex + 1) % clips.length
      if (clips.length === 1) {
        // trimmed single clip: seek back to start
        video.currentTime = clips[0].trimStart || 0
        video.play().catch(() => {})
      } else {
        this.loadClip(nextIndex, true)
      }
    },
  }
  item._engine = engine
  item._reel = reel

  video.addEventListener("waiting", () => loading.classList.remove("hidden"))
  video.addEventListener("playing", () => loading.classList.add("hidden"))
  video.addEventListener("ended", () => engine.next())

  // Fit mode: preserve the clip's ORIGINAL aspect ratio. Only true ~9:16
  // clips fill the frame (cover); everything else (landscape, square,
  // 4:5, etc.) is letterboxed (contain) over a blurred backdrop so it is
  // never crop-zoomed into a different frame.
  video.addEventListener("loadedmetadata", () => {
    const w = video.videoWidth
    const h = video.videoHeight
    if (!w || !h) return
    const frame = item.querySelector(".reel-frame")
    frame.classList.toggle("fit-contain", Math.abs(w / h - 9 / 16) > 0.04) // 9:16 = 0.5625
  })
  // Fill the letterbox backdrop from the first decoded frame when there's no cover image
  video.addEventListener(
    "loadeddata",
    () => {
      const bg = item.querySelector(".reel-video-bg")
      if (!bg || bg.style.backgroundImage) return
      try {
        const canvas = document.createElement("canvas")
        canvas.width = 64
        canvas.height = Math.max(1, Math.round((64 * video.videoHeight) / (video.videoWidth || 1)))
        canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height)
        bg.style.backgroundImage = `url('${canvas.toDataURL("image/jpeg", 0.6)}')`
      } catch {
        /* cross-origin frame: keep the plain dark backdrop */
      }
    },
    { once: true },
  )

  video.addEventListener("timeupdate", () => {
    const clip = clips[engine.clipIndex]
    const start = clip.trimStart || 0
    // enforce trim end
    if (clip.trimEnd > start && video.currentTime >= clip.trimEnd) {
      engine.next()
      return
    }
    // progress across all clips
    let elapsed = 0
    for (let i = 0; i < engine.clipIndex; i++) elapsed += engine.effective(i)
    elapsed += Math.max(0, video.currentTime - start) / (clip.speed || 1)
    const total = engine.totalEffective()
    if (total > 0) progressFill.style.width = Math.min(100, (elapsed / total) * 100) + "%"
    // timed overlays
    overlays.forEach((o, i) => {
      const visible = elapsed >= (o.visibleFrom || 0) && (o.visibleTo <= 0 || elapsed <= o.visibleTo)
      overlayEls[i]?.classList.toggle("hidden", !visible)
    })
  })

  engine.loadClip(0, false)
}

/* The active reel's icon reflects the video's REAL state (autoplay with sound
   may have been silently blocked by the browser); other reels show the
   session preference they'll play with when scrolled to. */
function updateReelMuteIcons() {
  const activeVideo = reelsState.activeItem?.querySelector(".reel-video")
  document.querySelectorAll(".reel-item").forEach((it) => {
    const btn = it.querySelector(".reel-mute-btn")
    if (!btn) return
    const muted = it === reelsState.activeItem && activeVideo ? activeVideo.muted : reelsMutedPref()
    btn.innerHTML = muted ? RI.soundOff : RI.soundOn
    btn.setAttribute("aria-label", muted ? "Unmute" : "Mute")
  })
}

function playReelVideo(item) {
  const video = item.querySelector(".reel-video")
  const tapSound = item.querySelector(".reel-tap-sound")
  if (!video) return
  video.muted = reelsMutedPref()
  const attempt = video.play()
  if (attempt) {
    attempt
      .then(() => {
        item.classList.add("playing")
        tapSound.classList.add("hidden")
        updateReelMuteIcons()
      })
      .catch(() => {
        // Browser blocked autoplay with sound - fall back to muted playback
        // and make sure the icon shows "muted", not a false "unmuted" state
        if (!video.muted) {
          video.muted = true
          video
            .play()
            .then(() => {
              item.classList.add("playing")
              tapSound.classList.remove("hidden")
              updateReelMuteIcons()
            })
            .catch(() => {})
        }
      })
  }
}

function pauseReelVideo(item) {
  const video = item.querySelector(".reel-video")
  if (video) {
    video.pause()
    video.muted = true
  }
  item.classList.remove("playing")
}

/* ---------- per-item wiring ---------- */

function wireReelItem(item) {
  const reel = item._reel
  const video = item.querySelector(".reel-video")
  const tapSound = item.querySelector(".reel-tap-sound")

  // Speaker icon (top-right): global toggle for the entire Reels session -
  // the new state carries over to every subsequent reel scrolled to
  const muteBtn = item.querySelector(".reel-mute-btn")
  muteBtn.addEventListener("click", (e) => {
    e.stopPropagation()
    const muted = !video.muted
    setReelsMutedPref(muted)
    video.muted = muted
    if (!muted) {
      tapSound.classList.add("hidden")
      if (video.paused && item === reelsState.activeItem) video.play().catch(() => {})
    }
    updateReelMuteIcons()
  })
  // Keep the icon's tap zone distinct from double-tap-to-like on the frame
  muteBtn.addEventListener("dblclick", (e) => e.stopPropagation())

  // Tap on the reel itself: unlock sound if the browser blocked it,
  // otherwise toggle play/pause (never affects the mute preference)
  video.addEventListener("click", () => {
    if (!tapSound.classList.contains("hidden") || (video.muted && !reelsMutedPref())) {
      video.muted = false
      tapSound.classList.add("hidden")
      video.play().catch(() => {})
      updateReelMuteIcons()
      return
    }
    if (video.paused) {
      video.play().catch(() => {})
      item.classList.add("playing")
    } else {
      video.pause()
      item.classList.remove("playing")
    }
  })

  // Double-tap to like with burst
  const frame = item.querySelector(".reel-frame")
  frame.addEventListener("dblclick", () => {
    const burst = item.querySelector(".heart-burst")
    burst.classList.remove("hidden")
    const svg = burst.querySelector("svg")
    svg.style.animation = "none"
    void svg.offsetWidth
    svg.style.animation = ""
    setTimeout(() => burst.classList.add("hidden"), 800)
    if (!item.querySelector(".reel-like").classList.contains("liked")) toggleReelLike(item)
  })

  // Like
  item.querySelector(".reel-like").addEventListener("click", () => toggleReelLike(item))

  // Comments
  const commentBtn = item.querySelector(".reel-comment")
  if (!commentBtn.disabled) commentBtn.addEventListener("click", () => openReelComments(item))

  // Share (reuses the app-wide share modal)
  item.querySelector(".reel-share").addEventListener("click", () => openShareModal(reel.id))

  // Save
  item.querySelector(".reel-save").addEventListener("click", async () => {
    const btn = item.querySelector(".reel-save")
    try {
      const data = await api(`/api/reels/${reel.id}/save`, { method: "POST" })
      btn.classList.toggle("saved", data.saved)
      btn.innerHTML = data.saved ? RI.bookmarkFilled : RI.bookmarkOutline
      toast(data.saved ? "Saved" : "Removed from saved")
    } catch (err) {
      toast(err.message, true)
    }
  })

  // More menu
  item.querySelector(".reel-more").addEventListener("click", () => {
    openActionSheet([
      { label: "Report", danger: true, action: () => openReportModal("post", reel.id) },
      { label: "Not interested", action: () => { toast("We'll show you fewer Reels like this"); scrollToNextReel(item) } },
      { label: "Why am I seeing this", action: () => toast("This Reel is popular among accounts similar to yours") },
      { label: "Go to Audio Page", action: () => { window.location.href = `/audio/${reel.audio_id || 0}` } },
    ])
  })

  // Follow
  const followBtn = item.querySelector(".reel-follow-btn")
  if (followBtn) {
    followBtn.addEventListener("click", async () => {
      try {
        const data = await api(`/api/users/${reel.username}/follow`, { method: "POST" })
        if (data.requested) followBtn.textContent = "Requested"
        else if (data.following) followBtn.remove()
      } catch (err) {
        toast(err.message, true)
      }
    })
  }

  // Caption expand
  const moreBtn = item.querySelector(".reel-caption-more")
  if (moreBtn) {
    const caption = item.querySelector(".reel-caption")
    if (caption.scrollHeight <= caption.clientHeight + 2) moreBtn.remove()
    else
      moreBtn.addEventListener("click", () => {
        caption.classList.add("expanded")
        moreBtn.remove()
      })
  }

  // Audio ticker: marquee only when text overflows
  const ticker = item.querySelector(".reel-audio-ticker")
  const span = ticker.querySelector("span")
  requestAnimationFrame(() => {
    if (span.scrollWidth > ticker.clientWidth) {
      span.innerHTML += span.innerHTML // duplicate for seamless loop
      ticker.classList.add("marquee")
    }
  })
}

async function toggleReelLike(item) {
  const reel = item._reel
  const btn = item.querySelector(".reel-like")
  const count = item.querySelector(".reel-like-count")
  try {
    const data = await api(`/api/reels/${reel.id}/like`, { method: "POST" })
    btn.classList.toggle("liked", data.liked)
    btn.innerHTML = (data.liked ? RI.heartFilled : RI.heartOutline) + `<span class="reel-like-count">${formatPostCount(data.likeCount)}</span>`
    btn.setAttribute("aria-label", data.liked ? "Unlike" : "Like")
  } catch (err) {
    toast(err.message, true)
  }
}

function scrollToNextReel(item) {
  const next = item.nextElementSibling
  if (next) next.scrollIntoView({ behavior: "smooth" })
}

/* ---------- comments panel ---------- */

async function openReelComments(item) {
  const reel = item._reel
  const panel = document.getElementById("reels-comments")
  panel.classList.remove("hidden")
  panel.innerHTML = `
    <div class="reels-comments-header">
      <span>Comments</span>
      <button class="reels-comments-close" aria-label="Close comments">&times;</button>
    </div>
    <div class="reels-comments-body"></div>`

  let ui = null
  const close = () => {
    ui?.destroy()
    panel.classList.add("hidden")
    panel.innerHTML = ""
    // Video kept playing behind the panel; just return focus to the reel
    item.querySelector(".reel-video")?.focus?.()
  }
  panel.querySelector(".reels-comments-close").addEventListener("click", close)
  panel._close = close

  // Full shared comments experience: replies, likes, pin, emoji, @mentions
  ui = createCommentsUI(panel.querySelector(".reels-comments-body"), {
    postId: reel.id,
    endpointBase: `/api/reels/${reel.id}`,
    postOwnerId: reel.user_id,
    onCountChange: (count) => {
      reel.comment_count = count
      const countSpan = item.querySelector(".reel-comment span")
      if (countSpan) countSpan.textContent = formatPostCount(count)
    },
  })
  setTimeout(() => panel.querySelector(".cmt-input")?.focus(), 80)
}

/* ---------- queue management ---------- */

function appendReels(reels) {
  const scroller = document.getElementById("reels-scroller")
  for (const reel of reels) {
    if (reelsState.loadedIds.has(reel.id)) continue
    reelsState.loadedIds.add(reel.id)
    const index = reelsState.queue.length
    reelsState.queue.push(reel)
    const wrap = document.createElement("div")
    wrap.innerHTML = reelItemHtml(reel, index)
    const item = wrap.firstElementChild
    scroller.appendChild(item)
    setupReelPlayback(item, reel)
    wireReelItem(item)
    reelsObserver.observe(item)
  }
}

async function fetchMoreReels() {
  if (reelsState.fetching || reelsState.exhausted) return
  reelsState.fetching = true
  try {
    const exclude = [...reelsState.loadedIds].join(",")
    const { reels } = await api(`/api/reels/feed?exclude=${encodeURIComponent(exclude)}`)
    if (reels.length === 0) reelsState.exhausted = true
    appendReels(reels)
  } catch (err) {
    console.error("[v0] Failed to fetch more reels:", err.message)
  } finally {
    reelsState.fetching = false
  }
}

/* ---------- active-item observer ---------- */

let reelsObserver

function setupObserver() {
  const scroller = document.getElementById("reels-scroller")
  reelsObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        const item = entry.target
        if (item.dataset.unavailable) return
        if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
          if (reelsState.activeItem && reelsState.activeItem !== item) pauseReelVideo(reelsState.activeItem)
          reelsState.activeItem = item
          playReelVideo(item)
          api(`/api/reels/${item.dataset.reelId}/view`, { method: "POST" }).catch(() => {})
          // Preload next 1-2 reels for instant playback
          let next = item.nextElementSibling
          for (let i = 0; i < 2 && next; i++) {
            const v = next.querySelector(".reel-video")
            if (v && v.preload !== "auto") {
              v.preload = "auto"
              v.load()
            }
            next = next.nextElementSibling
          }
          // Infinite scroll: top up the queue near the end
          const index = Number(item.dataset.index)
          if (index >= reelsState.queue.length - 2) fetchMoreReels()
        } else if (!entry.isIntersecting && item === reelsState.activeItem) {
          pauseReelVideo(item)
        }
      })
    },
    { root: scroller, threshold: [0, 0.6] },
  )
}

/* ---------- init ---------- */

;(async () => {
  const user = await requireSession()
  if (!user) return
  renderNavbar(user)

  // Highlight the Reels item in the nav (renderNavbar matches /reels via startsWith)
  setupObserver()

  document.getElementById("reels-back").addEventListener("click", () => {
    if (document.referrer && new URL(document.referrer).origin === window.location.origin) history.back()
    else window.location.href = "/"
  })

  // Tab/app switching: pause while hidden, resume in the SAME mute state the
  // video was in before backgrounding (don't reset to the default)
  document.addEventListener("visibilitychange", () => {
    const item = reelsState.activeItem
    const v = item?.querySelector(".reel-video")
    if (!v) return
    if (document.hidden) v.pause()
    else if (item.classList.contains("playing")) v.play().catch(() => {})
  })

  document.addEventListener("keydown", (e) => {
    const panel = document.getElementById("reels-comments")
    if (e.key === "Escape" && !panel.classList.contains("hidden")) {
      panel._close?.()
      return
    }
    if (document.activeElement?.tagName === "INPUT" || document.activeElement?.tagName === "TEXTAREA") return
    if (e.key === "ArrowDown" && reelsState.activeItem) {
      e.preventDefault()
      reelsState.activeItem.nextElementSibling?.scrollIntoView({ behavior: "smooth" })
    } else if (e.key === "ArrowUp" && reelsState.activeItem) {
      e.preventDefault()
      reelsState.activeItem.previousElementSibling?.scrollIntoView({ behavior: "smooth" })
    }
  })

  const scroller = document.getElementById("reels-scroller")
  const match = window.location.pathname.match(/^\/reels\/(\d+)/)
  const startId = match ? Number(match[1]) : null

  scroller.innerHTML = ""

  if (startId) {
    try {
      const { reel } = await api(`/api/reels/${startId}`)
      appendReels([reel])
    } catch (err) {
      // Deleted reel: show the unavailable state, then continue the queue
      if (err.status === 404) {
        const wrap = document.createElement("div")
        wrap.innerHTML = unavailableItemHtml()
        scroller.appendChild(wrap.firstElementChild)
      } else {
        toast(err.message, true)
      }
    }
  }

  await fetchMoreReels()

  if (reelsState.queue.length === 0 && !scroller.querySelector(".reel-item")) {
    scroller.innerHTML = `
      <section class="reel-item"><div class="reel-frame"><div class="reel-unavailable">
        ${RI.video}
        <h3>No Reels yet</h3>
        <p>Check back soon for new Reels.</p>
      </div></div></section>`
  }
})()
