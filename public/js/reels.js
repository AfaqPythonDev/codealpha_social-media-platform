/* ============ Reels page (scroll-snap vertical video player) ============ */

const REEL_ICONS = {
  heartOutline: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',
  heartFilled: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',
  comment: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>',
  bookmarkOutline: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m19 21-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
  bookmarkFilled: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2"><path d="m19 21-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
  dots: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>',
  note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
  muted: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>',
  unmuted: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><polygon points="6 3 20 12 6 21 6 3"/></svg>',
}

function formatReelCount(n) {
  if (n >= 1000000) return (n / 1000000).toFixed(1).replace(/\.0$/, "") + "M"
  if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, "") + "K"
  return String(n)
}

/* ---------- state ---------- */
const loadedIds = new Set()
let activeSlide = null
let fetchingMore = false
let queueExhausted = false
/* Mute preference persists across reels within the session (default unmuted:
   navigating here from a feed click is a deliberate "watch" action) */
let reelsMuted = sessionStorage.getItem("reelsMuted") === "1"

function setReelsMuted(m) {
  reelsMuted = m
  sessionStorage.setItem("reelsMuted", m ? "1" : "0")
}

/* ---------- slide rendering ---------- */

function reelSlideHtml(reel) {
  const isOwner = reel.user_id === currentUser.id
  const likeHidden = reel.hide_likes && !isOwner
  const caption = reel.caption || ""
  const needsMore = caption.length > 90
  return `
  <section class="reel-slide" data-reel-id="${reel.id}" data-username="${escapeHtml(reel.username)}" data-owner="${isOwner}" data-comments-enabled="${reel.comments_enabled !== false}">
    <div class="reel-frame">
      <video class="reel-video" src="${escapeHtml(reel.image_url)}" loop playsinline preload="metadata"></video>
      <div class="reel-spinner"><div class="spinner"></div></div>
      <div class="reel-paused-badge hidden">${REEL_ICONS.play}</div>
      <div class="reel-progress"><div class="reel-progress-fill"></div></div>
      <button class="reel-mute-btn" aria-label="Toggle sound">${reelsMuted ? REEL_ICONS.muted : REEL_ICONS.unmuted}</button>
      <div class="reel-heart-burst hidden">${REEL_ICONS.heartFilled}</div>

      <div class="reel-side">
        <div class="reel-side-item">
          <button class="reel-icon-btn reel-like ${reel.liked_by_me ? "liked" : ""}" aria-label="${reel.liked_by_me ? "Unlike" : "Like"}">${reel.liked_by_me ? REEL_ICONS.heartFilled : REEL_ICONS.heartOutline}</button>
          <span class="reel-count reel-like-count">${likeHidden ? "" : formatReelCount(reel.like_count)}</span>
        </div>
        <div class="reel-side-item">
          <button class="reel-icon-btn reel-comment" aria-label="Comments" ${reel.comments_enabled === false ? 'disabled title="Comments are turned off"' : ""}>${REEL_ICONS.comment}</button>
          <span class="reel-count reel-comment-count">${reel.comments_enabled === false ? "" : formatReelCount(reel.comment_count)}</span>
        </div>
        <div class="reel-side-item">
          <button class="reel-icon-btn reel-share" aria-label="Share">${REEL_ICONS.share}</button>
        </div>
        <div class="reel-side-item">
          <button class="reel-icon-btn reel-save ${reel.saved_by_me ? "saved" : ""}" aria-label="${reel.saved_by_me ? "Unsave" : "Save"}">${reel.saved_by_me ? REEL_ICONS.bookmarkFilled : REEL_ICONS.bookmarkOutline}</button>
        </div>
        <div class="reel-side-item">
          <button class="reel-icon-btn reel-more" aria-label="More options">${REEL_ICONS.dots}</button>
        </div>
        <button class="reel-audio-disc" aria-label="Audio">
          ${reel.avatar_url ? `<img src="${escapeHtml(reel.avatar_url)}" alt="" />` : `<span>${escapeHtml((reel.username || "?").charAt(0).toUpperCase())}</span>`}
        </button>
      </div>

      <div class="reel-meta">
        <div class="reel-user-row">
          <a href="/profile/${escapeHtml(reel.username)}" class="reel-user">${avatarHtml(reel, "sm")}<span>${escapeHtml(reel.username)}</span></a>
          ${!isOwner && !reel.followed_by_me ? '<button class="reel-follow-btn">Follow</button>' : ""}
        </div>
        ${caption ? `
        <div class="reel-caption ${needsMore ? "clamped" : ""}">
          <span class="reel-caption-text">${richCaption(caption)}</span>
          ${needsMore ? '<button class="reel-caption-more">... more</button>' : ""}
        </div>` : ""}
        <div class="reel-audio-line">
          <span class="reel-audio-icon">${REEL_ICONS.note}</span>
          <span class="reel-audio-ticker"><span class="reel-audio-ticker-inner">Original audio &mdash; ${escapeHtml(reel.username)}</span></span>
        </div>
      </div>
    </div>
  </section>`
}

function unavailableSlideHtml() {
  return `
  <section class="reel-slide reel-unavailable">
    <div class="reel-frame">
      <div class="reel-unavailable-box">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
        <h3>This Reel is no longer available</h3>
        <p>It may have been deleted or made private. Keep scrolling to watch more.</p>
      </div>
    </div>
  </section>`
}

/* ---------- playback control ---------- */

const playObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      const slide = entry.target
      const video = slide.querySelector(".reel-video")
      if (!video) return
      if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
        activeSlide = slide
        video.muted = reelsMuted
        video.play().catch(() => {
          /* Autoplay with sound can be blocked before any user gesture — retry muted */
          video.muted = true
          video.play().catch(() => {})
        })
        preloadNeighbors(slide)
        maybeFetchMore(slide)
      } else {
        video.pause()
        video.muted = true
        slide.querySelector(".reel-paused-badge")?.classList.add("hidden")
      }
    })
  },
  { threshold: [0, 0.6] },
)

/* Preload the next 1-2 videos so playback starts instantly on scroll */
function preloadNeighbors(slide) {
  let next = slide.nextElementSibling
  for (let i = 0; i < 2 && next; i++) {
    const v = next.querySelector(".reel-video")
    if (v && v.preload !== "auto") v.preload = "auto"
    next = next.nextElementSibling
  }
}

/* ---------- wiring each slide ---------- */

function wireReelSlide(slide) {
  const reelId = slide.dataset.reelId
  const username = slide.dataset.username
  const isOwner = slide.dataset.owner === "true"
  const video = slide.querySelector(".reel-video")
  if (!video) return
  const spinner = slide.querySelector(".reel-spinner")
  const pausedBadge = slide.querySelector(".reel-paused-badge")
  const progressFill = slide.querySelector(".reel-progress-fill")
  const muteBtn = slide.querySelector(".reel-mute-btn")

  playObserver.observe(slide)
  api(`/api/posts/${reelId}/view`, { method: "POST" }).catch(() => {})

  /* loading spinner instead of blank black frame on slow networks */
  video.addEventListener("waiting", () => spinner.classList.remove("hidden"))
  video.addEventListener("playing", () => spinner.classList.add("hidden"))
  video.addEventListener("canplay", () => spinner.classList.add("hidden"))

  /* progress bar */
  video.addEventListener("timeupdate", () => {
    if (video.duration > 0) progressFill.style.width = (video.currentTime / video.duration) * 100 + "%"
  })

  /* tap video toggles play/pause; double-tap likes */
  let tapTimer = null
  video.addEventListener("click", () => {
    clearTimeout(tapTimer)
    tapTimer = setTimeout(() => {
      if (video.paused) {
        video.play().catch(() => {})
        pausedBadge.classList.add("hidden")
      } else {
        video.pause()
        pausedBadge.classList.remove("hidden")
      }
    }, 250)
  })
  video.addEventListener("dblclick", () => {
    clearTimeout(tapTimer)
    const burst = slide.querySelector(".reel-heart-burst")
    burst.classList.remove("hidden")
    const svg = burst.querySelector("svg")
    svg.style.animation = "none"
    void svg.offsetWidth
    svg.style.animation = ""
    setTimeout(() => burst.classList.add("hidden"), 800)
    toggleReelLike(slide, true)
  })

  /* mute toggle — preference carries to subsequent reels */
  muteBtn.addEventListener("click", (e) => {
    e.stopPropagation()
    setReelsMuted(!reelsMuted)
    video.muted = reelsMuted
    if (!reelsMuted && video.paused) video.play().catch(() => {})
    document.querySelectorAll(".reel-mute-btn").forEach((b) => {
      b.innerHTML = reelsMuted ? REEL_ICONS.muted : REEL_ICONS.unmuted
    })
  })

  /* like */
  slide.querySelector(".reel-like").addEventListener("click", () => toggleReelLike(slide))

  /* comments */
  const commentBtn = slide.querySelector(".reel-comment")
  if (!commentBtn.disabled) commentBtn.addEventListener("click", () => openReelComments(slide))

  /* share — reuse the standard share modal */
  slide.querySelector(".reel-share").addEventListener("click", () => openShareModal(reelId))

  /* save */
  slide.querySelector(".reel-save").addEventListener("click", async (e) => {
    const btn = e.currentTarget
    try {
      const data = await api(`/api/posts/${reelId}/save`, { method: "POST" })
      btn.classList.toggle("saved", data.saved)
      btn.innerHTML = data.saved ? REEL_ICONS.bookmarkFilled : REEL_ICONS.bookmarkOutline
      toast(data.saved ? "Saved to collection" : "Removed from saved")
    } catch (err) {
      toast(err.message, true)
    }
  })

  /* more menu */
  slide.querySelector(".reel-more").addEventListener("click", () => {
    const items = []
    if (isOwner || currentUser.is_admin) {
      items.push({ label: "Delete Reel", danger: true, action: async () => {
        if (!confirm("Delete this Reel?")) return
        try {
          await api(`/api/posts/${reelId}`, { method: "DELETE" })
          toast("Reel deleted")
          slide.remove()
        } catch (err) { toast(err.message, true) }
      }})
    } else {
      items.push({ label: "Report", danger: true, action: () => openReportModal("post", reelId) })
      items.push({ label: "Not interested", action: () => { toast("We'll show you fewer Reels like this"); slide.remove() } })
      items.push({ label: "Why am I seeing this", action: () => toast("This Reel is popular among people on VibeGram") })
    }
    items.push({ label: "Go to profile", action: () => (window.location.href = `/profile/${username}`) })
    items.push({ label: "Copy link", action: async () => {
      try {
        await navigator.clipboard.writeText(`${window.location.origin}/reels/${reelId}`)
        toast("Link copied")
      } catch { toast("Could not copy link", true) }
    }})
    openActionSheet(items)
  })

  /* audio disc → this creator's other reels */
  slide.querySelector(".reel-audio-disc").addEventListener("click", () => {
    window.location.href = `/profile/${username}`
  })

  /* follow */
  const followBtn = slide.querySelector(".reel-follow-btn")
  if (followBtn) {
    followBtn.addEventListener("click", async () => {
      try {
        const data = await api(`/api/users/${username}/follow`, { method: "POST" })
        if (data.requested) followBtn.textContent = "Requested"
        else if (data.following) followBtn.remove()
      } catch (err) {
        toast(err.message, true)
      }
    })
  }

  /* caption expand */
  const moreBtn = slide.querySelector(".reel-caption-more")
  if (moreBtn) {
    moreBtn.addEventListener("click", () => {
      slide.querySelector(".reel-caption").classList.remove("clamped")
      moreBtn.remove()
    })
  }

  /* marquee only if the audio line overflows */
  const ticker = slide.querySelector(".reel-audio-ticker")
  const inner = slide.querySelector(".reel-audio-ticker-inner")
  requestAnimationFrame(() => {
    if (inner.scrollWidth > ticker.clientWidth) ticker.classList.add("scrolling")
  })
}

async function toggleReelLike(slide, forceLike = false) {
  const btn = slide.querySelector(".reel-like")
  const countEl = slide.querySelector(".reel-like-count")
  if (forceLike && btn.classList.contains("liked")) return
  try {
    const data = await api(`/api/posts/${slide.dataset.reelId}/like`, { method: "POST" })
    btn.classList.toggle("liked", data.liked)
    btn.innerHTML = data.liked ? REEL_ICONS.heartFilled : REEL_ICONS.heartOutline
    btn.setAttribute("aria-label", data.liked ? "Unlike" : "Like")
    if (countEl.textContent !== "") countEl.textContent = formatReelCount(data.likeCount)
  } catch (err) {
    toast(err.message, true)
  }
}

/* ---------- comments panel ---------- */

let commentsSlide = null

function openReelComments(slide) {
  commentsSlide = slide
  document.getElementById("reel-comments").classList.remove("hidden")
  document.getElementById("reel-comments-backdrop").classList.remove("hidden")
  document.body.classList.add("reel-comments-open")
  loadReelComments()
}

function closeReelComments() {
  document.getElementById("reel-comments").classList.add("hidden")
  document.getElementById("reel-comments-backdrop").classList.add("hidden")
  document.body.classList.remove("reel-comments-open")
  /* focus returns to the reel, which keeps playing behind the panel */
  const video = commentsSlide?.querySelector(".reel-video")
  if (video && video.paused && activeSlide === commentsSlide) video.play().catch(() => {})
  commentsSlide = null
}

async function loadReelComments() {
  const list = document.getElementById("reel-comments-list")
  list.innerHTML = '<div class="spinner" style="margin:24px auto"></div>'
  try {
    const { comments } = await api(`/api/posts/${commentsSlide.dataset.reelId}/comments`)
    if (comments.length === 0) {
      list.innerHTML = '<div class="reel-comments-empty">No comments yet.<br />Start the conversation.</div>'
      return
    }
    list.innerHTML = comments
      .map(
        (c) => `
      <div class="reel-comment-row" data-comment-id="${c.id}">
        ${avatarHtml(c, "sm")}
        <div class="reel-comment-body">
          <div><a class="username" href="/profile/${escapeHtml(c.username)}">${escapeHtml(c.username)}</a> <span class="reel-comment-time">${timeAgo(c.created_at)}</span></div>
          <div class="reel-comment-text">${richCaption(c.content)}</div>
        </div>
        ${c.user_id === currentUser.id || commentsSlide.dataset.owner === "true" || currentUser.is_admin
          ? '<button class="reel-comment-delete" aria-label="Delete comment"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:14px;height:14px"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>'
          : ""}
      </div>`,
      )
      .join("")
    list.querySelectorAll(".reel-comment-delete").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const row = btn.closest(".reel-comment-row")
        try {
          await api(`/api/posts/comments/${row.dataset.commentId}`, { method: "DELETE" })
          row.remove()
          bumpCommentCount(-1)
        } catch (err) {
          toast(err.message, true)
        }
      })
    })
  } catch (err) {
    list.innerHTML = `<div class="reel-comments-empty">${escapeHtml(err.message)}</div>`
  }
}

function bumpCommentCount(delta) {
  const countEl = commentsSlide?.querySelector(".reel-comment-count")
  if (!countEl || countEl.textContent === "") return
  const current = Number(countEl.dataset.raw || countEl.textContent) || 0
  const next = Math.max(0, current + delta)
  countEl.dataset.raw = String(next)
  countEl.textContent = formatReelCount(next)
}

/* ---------- queue loading ---------- */

function appendReels(reels) {
  const scroller = document.getElementById("reels-scroller")
  for (const reel of reels) {
    if (loadedIds.has(reel.id)) continue
    loadedIds.add(reel.id)
    scroller.insertAdjacentHTML("beforeend", reelSlideHtml(reel))
    wireReelSlide(scroller.lastElementChild)
  }
}

async function fetchMoreReels(afterId = null) {
  if (fetchingMore || queueExhausted) return
  fetchingMore = true
  try {
    const params = new URLSearchParams()
    if (afterId) params.set("after", String(afterId))
    if (loadedIds.size > 0) params.set("exclude", [...loadedIds].join(","))
    const { reels } = await api(`/api/reels/feed?${params}`)
    if (reels.length === 0) queueExhausted = true
    appendReels(reels)
  } catch {
    /* transient network failure — allow retry on next scroll */
  } finally {
    fetchingMore = false
  }
}

/* fetch more when the user is within 3 slides of the end */
function maybeFetchMore(slide) {
  let remaining = 0
  let next = slide.nextElementSibling
  while (next && remaining < 3) {
    remaining++
    next = next.nextElementSibling
  }
  if (remaining < 3) fetchMoreReels()
}

/* ---------- init ---------- */

;(async () => {
  const user = await requireSession()
  if (!user) return
  renderNavbar(user)

  document.getElementById("reels-back").addEventListener("click", () => {
    if (history.length > 1) history.back()
    else window.location.href = "/"
  })

  document.getElementById("reel-comments-close").addEventListener("click", closeReelComments)
  document.getElementById("reel-comments-backdrop").addEventListener("click", closeReelComments)
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !document.getElementById("reel-comments").classList.contains("hidden")) closeReelComments()
  })

  const form = document.getElementById("reel-comment-form")
  form.addEventListener("submit", async (e) => {
    e.preventDefault()
    const input = document.getElementById("reel-comment-input")
    const content = input.value.trim()
    if (!content || !commentsSlide) return
    try {
      await api(`/api/posts/${commentsSlide.dataset.reelId}/comments`, {
        method: "POST",
        body: JSON.stringify({ content }),
      })
      input.value = ""
      bumpCommentCount(1)
      loadReelComments()
    } catch (err) {
      toast(err.message, true)
    }
  })

  /* arrow-key navigation between reels (desktop nicety) */
  document.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return
    if (document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return
    e.preventDefault()
    const target = e.key === "ArrowDown" ? activeSlide?.nextElementSibling : activeSlide?.previousElementSibling
    target?.scrollIntoView({ behavior: "smooth" })
  })

  const scroller = document.getElementById("reels-scroller")
  const match = window.location.pathname.match(/^\/reels\/(\d+)/)
  const entryId = match ? Number(match[1]) : null

  scroller.innerHTML = ""

  if (entryId) {
    try {
      const { reel } = await api(`/api/reels/${entryId}`)
      appendReels([reel])
    } catch {
      /* deleted since the feed loaded — show unavailable state, keep the queue alive */
      scroller.insertAdjacentHTML("beforeend", unavailableSlideHtml())
      loadedIds.add(entryId)
    }
  }

  await fetchMoreReels(entryId)

  if (scroller.children.length === 0) {
    scroller.innerHTML = `
      <div class="reels-empty">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="2" width="20" height="20" rx="4"/><path d="m2 7.5h20M7 2l3 5.5M14 2l3 5.5"/><polygon points="10 11 15.5 14.25 10 17.5 10 11" fill="currentColor" stroke="none"/></svg>
        <h3>No Reels yet</h3>
        <p>Videos posted on VibeGram will show up here.</p>
      </div>`
  }
})()
