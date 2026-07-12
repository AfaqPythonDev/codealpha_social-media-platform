/* ============ Shared post card (feed, explore, hashtag, profile) ============ */

const HEART_OUTLINE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>'
const HEART_FILLED = '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>'
const COMMENT_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>'
const SHARE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>'
const BOOKMARK_OUTLINE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m19 21-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>'
const BOOKMARK_FILLED = '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2"><path d="m19 21-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>'
const DOTS_ICON = '<svg viewBox="0 0 24 24" fill="currentColor" style="width:20px;height:20px"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>'
const PIN_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:12px;height:12px"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>'

/* Render caption with clickable #hashtags and @mentions */
function richCaption(text) {
  return escapeHtml(text)
    .replace(/#([\p{L}\p{N}_]{1,79})/gu, '<a class="hashtag-link" href="/hashtag/$1">#$1</a>')
    .replace(/@([a-zA-Z0-9_.]{3,30})/g, '<a class="username" href="/profile/$1">@$1</a>')
}

/* Feed display frame (media frame spec): the card frame matches the ratio
   chosen at upload. 'original'/legacy posts measure the media's natural size
   and clamp between 4:5 (max-tall) and 16:9 (max-wide). Media always renders
   with object-fit: cover — center-cropped, never stretched or letterboxed. */
const POST_RATIO_CLASS = { "1:1": "ar-1-1", "4:5": "ar-4-5", "16:9": "ar-16-9" }

/* Media block: single image/video or multi-image carousel */
function postMediaHtml(post) {
  const media = post.images?.length ? post.images : post.image_url ? [post.image_url] : []
  if (media.length === 0) return ""
  const ratioClass = POST_RATIO_CLASS[post.aspect_ratio] || "ar-auto"
  const alt = post.alt_text || `Post by ${post.username}`
  const isVideo = (url) => url.startsWith("data:video") || /\.(mp4|webm|mov)(\?|$)/i.test(url)
  const slide = (url, i) =>
    isVideo(url)
      ? `<video src="${escapeHtml(url)}" muted loop playsinline preload="metadata" class="carousel-slide post-video ${post.is_reel ? "reel-click-target" : ""} ${i === 0 ? "active" : ""}" data-slide="${i}"></video>`
      : `<img src="${escapeHtml(url)}" alt="${escapeHtml(alt)}" loading="lazy" class="carousel-slide ${i === 0 ? "active" : ""}" data-slide="${i}" onerror="this.closest('.post-image-wrap').style.display='none'" />`
  const hasVideo = media.some(isVideo)
  return `
    <div class="post-image-wrap ${ratioClass} ${media.length > 1 ? "is-carousel" : ""}">
      ${media.map(slide).join("")}
      ${hasVideo ? `<button class="post-sound-btn" aria-label="Toggle sound"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg></button>` : ""}
      ${post.is_reel ? `<a href="/reels/${post.id}" class="feed-reel-badge" aria-label="Watch as reel"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><rect x="2" y="2" width="20" height="20" rx="5"/><path d="M2 8h20"/><path d="m7.5 2 3 6"/><path d="m14 2 3 6"/><path d="m10.5 12.5 4.5 2.75-4.5 2.75z" fill="currentColor"/></svg> Reel</a>` : ""}
      ${media.length > 1 ? `
        <button class="carousel-arrow prev hidden" aria-label="Previous">&#8249;</button>
        <button class="carousel-arrow next" aria-label="Next">&#8250;</button>
        <span class="carousel-count">1/${media.length}</span>
        <div class="carousel-dots">${media.map((_, i) => `<span class="${i === 0 ? "active" : ""}"></span>`).join("")}</div>` : ""}
      <div class="heart-burst hidden">${HEART_FILLED}</div>
    </div>`
}

function postCardHtml(post) {
  const isOwner = post.user_id === currentUser.id
  return `
  <article class="card post-card anim-fade-up" data-post-id="${post.id}" data-username="${escapeHtml(post.username)}" data-owner="${isOwner}" data-reel="${post.is_reel ? "1" : ""}">
    <div class="post-header">
      <a href="/profile/${escapeHtml(post.username)}" class="avatar-ring">${avatarHtml(post, "sm")}</a>
      <div style="flex:1;min-width:0">
        <a href="/profile/${escapeHtml(post.username)}" class="username">${escapeHtml(post.username)}</a>
        ${post.location ? `<div class="post-location">${PIN_ICON} ${escapeHtml(post.location)}</div>` : ""}
        <div class="time">${timeAgo(post.created_at)}${post.updated_at ? " &middot; edited" : ""}</div>
      </div>
      <button class="btn btn-ghost btn-sm post-menu-btn" aria-label="Post options">${DOTS_ICON}</button>
    </div>
    ${postMediaHtml(post)}
    <div class="post-actions">
      <button class="action-btn like-btn ${post.liked_by_me ? "liked" : ""}" aria-label="${post.liked_by_me ? "Unlike" : "Like"}">
        ${post.liked_by_me ? HEART_FILLED : HEART_OUTLINE}
      </button>
      <button class="action-btn comment-toggle-btn" aria-label="Comments" ${post.comments_enabled === false ? "disabled" : ""}>${COMMENT_ICON}</button>
      <button class="action-btn share-btn" aria-label="Share post">${SHARE_ICON}</button>
      <button class="action-btn save-btn ${post.saved_by_me ? "saved" : ""}" aria-label="${post.saved_by_me ? "Unsave" : "Save"}" style="margin-left:auto">
        ${post.saved_by_me ? BOOKMARK_FILLED : BOOKMARK_OUTLINE}
      </button>
    </div>
    <div class="post-body">
      <div class="like-count" data-hidden="${post.hide_likes && post.user_id !== currentUser.id ? "1" : ""}">${post.hide_likes && post.user_id !== currentUser.id ? "Likes hidden by author" : `${post.like_count} ${post.like_count === 1 ? "like" : "likes"}`}</div>
      ${post.caption ? `<p class="post-caption"><a class="username" href="/profile/${escapeHtml(post.username)}">${escapeHtml(post.username)}</a>${richCaption(post.caption)}</p>` : ""}
      ${post.tagged_users?.length ? `<div class="tagged-row">with ${post.tagged_users.map((u) => `<a class="username" href="/profile/${escapeHtml(u)}">@${escapeHtml(u)}</a>`).join(" ")}</div>` : ""}
      ${post.comments_enabled === false ? '<div class="comments-off-note">Comments are turned off</div>' : post.comment_count > 0 ? `<button class="view-comments comment-toggle-btn">View all ${post.comment_count} comments</button>` : ""}
    </div>
    <div class="comments-section hidden"></div>
    ${post.comments_enabled !== false ? `
    <form class="comment-form">
      <input type="text" class="comment-input" placeholder="Add a comment..." maxlength="1000" />
      <button type="submit" class="comment-post-btn">Post</button>
    </form>` : ""}
  </article>`
}

function wirePostCard(el, { onRemoved } = {}) {
  const postId = el.dataset.postId
  const username = el.dataset.username
  const isOwner = el.dataset.owner === "true"
  const likeBtn = el.querySelector(".like-btn")
  const likeCount = el.querySelector(".like-count")

  // Record view for insights
  api(`/api/posts/${postId}/view`, { method: "POST" }).catch(() => {})

  // 'Original'/legacy posts: size the frame from the first media's natural
  // ratio, clamped to the feed limits (4:5 max-tall, 16:9 max-wide). The
  // frame ratio is set once from slide 0 so carousel slides share one frame.
  const autoWrap = el.querySelector(".post-image-wrap.ar-auto")
  if (autoWrap) {
    const clampRatio = (w, h) => {
      if (!w || !h) return
      const r = Math.min(16 / 9, Math.max(4 / 5, w / h))
      autoWrap.style.aspectRatio = `${r}`
    }
    const first = autoWrap.querySelector('.carousel-slide[data-slide="0"], img, video')
    if (first) {
      if (first.tagName === "VIDEO") {
        if (first.videoWidth) clampRatio(first.videoWidth, first.videoHeight)
        else first.addEventListener("loadedmetadata", () => clampRatio(first.videoWidth, first.videoHeight), { once: true })
      } else {
        if (first.complete && first.naturalWidth) clampRatio(first.naturalWidth, first.naturalHeight)
        else first.addEventListener("load", () => clampRatio(first.naturalWidth, first.naturalHeight), { once: true })
      }
    }
  }

  // Smooth video playback: autoplay when visible, pause off-screen, click toggles sound
  const videos = el.querySelectorAll(".post-video")
  if (videos.length) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const vid = entry.target
          if (entry.isIntersecting && vid.classList.contains("active")) {
            vid.play().catch(() => {})
          } else {
            vid.pause()
          }
        })
      },
      { threshold: 0.5 }
    )
    const isReel = el.dataset.reel === "1"
    videos.forEach((vid) => {
      observer.observe(vid)
      vid.addEventListener("click", (e) => {
        e.stopPropagation()
        if (isReel) {
          // Clicking a Reel's video navigates to the dedicated Reels page.
          // The feed's muted/preview state is left as-is so back-navigation restores it.
          window.location.href = `/reels/${postId}`
          return
        }
        vid.muted = !vid.muted
      })
    })
    // Speaker button toggles sound without leaving the feed
    const soundBtn = el.querySelector(".post-sound-btn")
    if (soundBtn) {
      const soundOn = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>'
      const soundOff = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>'
      soundBtn.addEventListener("click", (e) => {
        e.stopPropagation()
        const muted = !videos[0].muted
        videos.forEach((v) => (v.muted = muted))
        soundBtn.innerHTML = muted ? soundOff : soundOn
        soundBtn.setAttribute("aria-label", muted ? "Unmute" : "Mute")
      })
    }
  }

  // Carousel navigation
  const carousel = el.querySelector(".post-image-wrap.is-carousel")
  if (carousel) {
    const slides = carousel.querySelectorAll(".carousel-slide")
    const dots = carousel.querySelectorAll(".carousel-dots span")
    const prevBtn = carousel.querySelector(".carousel-arrow.prev")
    const nextBtn = carousel.querySelector(".carousel-arrow.next")
    const countEl = carousel.querySelector(".carousel-count")
    let idx = 0
    function goTo(i) {
      idx = Math.max(0, Math.min(slides.length - 1, i))
      slides.forEach((s, si) => {
        s.classList.toggle("active", si === idx)
        if (s.tagName === "VIDEO") si === idx ? s.play().catch(() => {}) : s.pause()
      })
      dots.forEach((d, di) => d.classList.toggle("active", di === idx))
      prevBtn.classList.toggle("hidden", idx === 0)
      nextBtn.classList.toggle("hidden", idx === slides.length - 1)
      countEl.textContent = `${idx + 1}/${slides.length}`
    }
    prevBtn.addEventListener("click", (e) => { e.stopPropagation(); goTo(idx - 1) })
    nextBtn.addEventListener("click", (e) => { e.stopPropagation(); goTo(idx + 1) })
  }

  async function toggleLike(forceLike = false) {
    const isLiked = likeBtn.classList.contains("liked")
    if (forceLike && isLiked) return
    try {
      const data = await api(`/api/posts/${postId}/like`, { method: "POST" })
      likeBtn.classList.toggle("liked", data.liked)
      likeBtn.innerHTML = data.liked ? HEART_FILLED : HEART_OUTLINE
      likeBtn.setAttribute("aria-label", data.liked ? "Unlike" : "Like")
      if (likeCount.dataset.hidden !== "1") {
        likeCount.textContent = `${data.likeCount} ${data.likeCount === 1 ? "like" : "likes"}`
      }
    } catch (err) {
      toast(err.message, true)
    }
  }
  likeBtn.addEventListener("click", () => toggleLike())

  // Save / bookmark
  const saveBtn = el.querySelector(".save-btn")
  saveBtn.addEventListener("click", async () => {
    try {
      const data = await api(`/api/posts/${postId}/save`, { method: "POST" })
      saveBtn.classList.toggle("saved", data.saved)
      saveBtn.innerHTML = data.saved ? BOOKMARK_FILLED : BOOKMARK_OUTLINE
      toast(data.saved ? "Saved to collection" : "Removed from saved")
    } catch (err) {
      toast(err.message, true)
    }
  })

  // Share
  el.querySelector(".share-btn").addEventListener("click", () => openShareModal(postId))

  // Double-tap image to like
  const imageWrap = el.querySelector(".post-image-wrap")
  if (imageWrap) {
    imageWrap.addEventListener("dblclick", () => {
      const burst = imageWrap.querySelector(".heart-burst")
      burst.classList.remove("hidden")
      const svg = burst.querySelector("svg")
      svg.style.animation = "none"
      void svg.offsetWidth
      svg.style.animation = ""
      setTimeout(() => burst.classList.add("hidden"), 800)
      toggleLike(true)
    })
  }

  // Options menu
  el.querySelector(".post-menu-btn").addEventListener("click", () => {
    const items = []
    if (isOwner || currentUser.is_admin) {
      items.push({ label: "Edit post", action: () => openEditPostModal(postId, el) })
      items.push({ label: "Archive / Unarchive", action: async () => {
        try {
          const data = await api(`/api/posts/${postId}/archive`, { method: "PUT" })
          toast(data.archived ? "Post archived" : "Post unarchived")
          el.remove()
          onRemoved?.()
        } catch (err) { toast(err.message, true) }
      }})
      items.push({ label: "View insights", action: () => openPostInsightsModal(postId) })
      items.push({ label: "Delete post", danger: true, action: async () => {
        if (!confirm("Delete this post?")) return
        try {
          await api(`/api/posts/${postId}`, { method: "DELETE" })
          el.remove()
          toast("Post deleted")
          onRemoved?.()
        } catch (err) { toast(err.message, true) }
      }})
    } else {
      items.push({ label: "Report post", danger: true, action: () => openReportModal("post", postId) })
      items.push({ label: `View profile`, action: () => (window.location.href = `/profile/${username}`) })
    }
    items.push({ label: "Copy link", action: async () => {
      try {
        await navigator.clipboard.writeText(`${window.location.origin}/?post=${postId}`)
        toast("Link copied")
      } catch { toast("Could not copy link", true) }
    }})
    openActionSheet(items)
  })

  // Comments
  const commentsSection = el.querySelector(".comments-section")

  async function loadComments() {
    commentsSection.innerHTML = '<div class="spinner" style="margin:16px auto"></div>'
    commentsSection.classList.remove("hidden")
    try {
      const { comments } = await api(`/api/posts/${postId}/comments`)
      renderComments(comments)
    } catch (err) {
      toast(err.message, true)
    }
  }

  function renderComments(comments) {
    if (comments.length === 0) {
      commentsSection.innerHTML = '<p style="color:var(--muted);font-size:13px;padding:8px 0">No comments yet. Be the first!</p>'
      return
    }
    commentsSection.innerHTML = comments
      .map(
        (c) => `
      <div class="comment-row" data-comment-id="${c.id}">
        ${avatarHtml(c, "sm")}
        <div style="flex:1;min-width:0">
          <a class="username" href="/profile/${escapeHtml(c.username)}">${escapeHtml(c.username)}</a>
          <span>${richCaption(c.content)}</span>
          <div class="time">${timeAgo(c.created_at)}</div>
        </div>
        ${c.user_id === currentUser.id || isOwner || currentUser.is_admin
          ? '<button class="comment-delete" aria-label="Delete comment">Delete</button>'
          : `<button class="comment-report" data-comment-id="${c.id}" aria-label="Report comment">Report</button>`}
      </div>`
      )
      .join("")
    commentsSection.querySelectorAll(".comment-delete").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const row = btn.closest(".comment-row")
        try {
          await api(`/api/posts/comments/${row.dataset.commentId}`, { method: "DELETE" })
          row.remove()
          toast("Comment deleted")
        } catch (err) {
          toast(err.message, true)
        }
      })
    })
    commentsSection.querySelectorAll(".comment-report").forEach((btn) => {
      btn.addEventListener("click", () => openReportModal("comment", btn.dataset.commentId))
    })
  }

  el.querySelectorAll(".comment-toggle-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.disabled) return
      if (commentsSection.classList.contains("hidden")) loadComments()
      else commentsSection.classList.add("hidden")
    })
  })

  // Comment form
  const form = el.querySelector(".comment-form")
  if (form) {
    const input = form.querySelector(".comment-input")
    const postBtn = form.querySelector(".comment-post-btn")
    input.addEventListener("input", () => {
      postBtn.classList.toggle("active", input.value.trim().length > 0)
    })
    form.addEventListener("submit", async (e) => {
      e.preventDefault()
      const content = input.value.trim()
      if (!content) return
      try {
        await api(`/api/posts/${postId}/comments`, { method: "POST", body: JSON.stringify({ content }) })
        input.value = ""
        postBtn.classList.remove("active")
        loadComments()
      } catch (err) {
        toast(err.message, true)
      }
    })
  }
}

/* ============ Action sheet (dropdown menu as modal) ============ */
function openActionSheet(items) {
  const modal = openModal("Options", '<div class="action-sheet"></div>')
  const sheet = modal.querySelector(".action-sheet")
  items.forEach((item) => {
    const btn = document.createElement("button")
    btn.className = "action-sheet-btn" + (item.danger ? " danger" : "")
    btn.textContent = item.label
    btn.addEventListener("click", () => {
      closeModal()
      item.action()
    })
    sheet.appendChild(btn)
  })
}

/* ============ Share modal ============ */
function openShareModal(postId) {
  const modal = openModal(
    "Share post",
    `
    <div class="field">
      <label for="share-user">Send to (username)</label>
      <input type="text" class="input" id="share-user" placeholder="Type a username..." autocomplete="off" />
      <div id="share-suggestions" class="share-suggestions"></div>
    </div>
    <button class="btn btn-primary btn-full" id="share-submit">Send</button>`
  )
  const input = modal.querySelector("#share-user")
  const sugEl = modal.querySelector("#share-suggestions")
  let timer
  input.addEventListener("input", () => {
    clearTimeout(timer)
    const q = input.value.trim()
    if (!q) { sugEl.innerHTML = ""; return }
    timer = setTimeout(async () => {
      try {
        const { users } = await api("/api/users/search?q=" + encodeURIComponent(q))
        sugEl.innerHTML = users.slice(0, 5).map((u) => `<button class="share-sug" data-u="${escapeHtml(u.username)}">${avatarHtml(u, "sm")} <span>${escapeHtml(u.username)}</span></button>`).join("")
        sugEl.querySelectorAll(".share-sug").forEach((b) => b.addEventListener("click", () => { input.value = b.dataset.u; sugEl.innerHTML = "" }))
      } catch {}
    }, 250)
  })
  modal.querySelector("#share-submit").addEventListener("click", async () => {
    const username = input.value.trim().replace(/^@/, "")
    if (!username) return toast("Enter a username", true)
    try {
      await api("/api/messages/share", { method: "POST", body: JSON.stringify({ username, postId }) })
      closeModal()
      toast("Post shared via DM")
    } catch (err) {
      toast(err.message, true)
    }
  })
}

/* ============ Report modal ============ */
function openReportModal(targetType, targetId) {
  const modal = openModal(
    "Report " + targetType,
    `
    <div class="field">
      <label for="report-reason">Why are you reporting this ${targetType}?</label>
      <textarea class="input" id="report-reason" placeholder="Tell us what's wrong..." maxlength="500"></textarea>
    </div>
    <button class="btn btn-primary btn-full" id="report-submit">Submit report</button>`
  )
  modal.querySelector("#report-submit").addEventListener("click", async () => {
    const reason = modal.querySelector("#report-reason").value.trim()
    if (!reason) return toast("Please provide a reason", true)
    try {
      await api("/api/reports", { method: "POST", body: JSON.stringify({ targetType, targetId, reason }) })
      closeModal()
      toast("Report submitted. Our team will review it.")
    } catch (err) {
      toast(err.message, true)
    }
  })
}

/* ============ Edit post modal ============ */
async function openEditPostModal(postId, cardEl) {
  const caption = cardEl.querySelector(".post-caption")?.textContent?.replace(cardEl.dataset.username, "") || ""
  const modal = openModal(
    "Edit post",
    `
    <div class="field">
      <label for="ep-caption">Caption</label>
      <textarea class="input" id="ep-caption" maxlength="2200">${escapeHtml(caption)}</textarea>
    </div>
    <div class="field">
      <label for="ep-location">Location</label>
      <input type="text" class="input" id="ep-location" placeholder="Add location" maxlength="120" value="${escapeHtml(cardEl.querySelector(".post-location")?.textContent?.trim() || "")}" />
    </div>
    <label class="check-row"><input type="checkbox" id="ep-comments" checked /> Allow comments</label>
    <button class="btn btn-primary btn-full" id="ep-submit">Save changes</button>`
  )
  modal.querySelector("#ep-submit").addEventListener("click", async () => {
    try {
      await api(`/api/posts/${postId}`, {
        method: "PUT",
        body: JSON.stringify({
          caption: modal.querySelector("#ep-caption").value,
          location: modal.querySelector("#ep-location").value,
          commentsEnabled: modal.querySelector("#ep-comments").checked,
        }),
      })
      closeModal()
      toast("Post updated")
      window.location.reload()
    } catch (err) {
      toast(err.message, true)
    }
  })
}

/* ============ Post insights modal ============ */
async function openPostInsightsModal(postId) {
  const modal = openModal("Post insights", '<div class="spinner"></div>')
  try {
    const { post } = await api(`/api/insights/post/${postId}`)
    modal.querySelector(".modal-body").innerHTML = `
      <div class="insight-grid">
        <div class="insight-stat"><div class="num">${post.view_count}</div><div class="lbl">Views</div></div>
        <div class="insight-stat"><div class="num">${post.like_count}</div><div class="lbl">Likes</div></div>
        <div class="insight-stat"><div class="num">${post.comment_count}</div><div class="lbl">Comments</div></div>
        <div class="insight-stat"><div class="num">${post.save_count}</div><div class="lbl">Saves</div></div>
      </div>`
  } catch (err) {
    toast(err.message, true)
  }
}
