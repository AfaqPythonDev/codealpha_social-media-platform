/* ============ Shared comments UI (Post Detail Modal + Reels panel/sheet) ============
 * Requires app.js (api, escapeHtml, timeAgo, avatarHtml, toast, openModal, closeModal,
 * currentUser) and post-card.js (richCaption, openReportModal, openActionSheet, postMediaHtml).
 */

const C_HEART_OUTLINE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>'
const C_HEART_FILLED = '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>'
const C_DOTS = '<svg viewBox="0 0 24 24" fill="currentColor" width="16" height="16"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>'
const C_PIN = '<svg viewBox="0 0 24 24" fill="currentColor" width="12" height="12" aria-hidden="true"><path d="M16 3a1 1 0 0 1 .97.757l1.2 4.807 2.537 2.537a1 1 0 0 1-.457 1.675L15.6 13.9l-.85 5.947a1 1 0 0 1-1.697.556L9.5 16.85l-4.79 4.79-1.35-1.35 4.79-4.79-3.553-3.553a1 1 0 0 1 .556-1.697l5.947-.85 1.124-4.65A1 1 0 0 1 13.2 4z"/></svg>'
const C_SMILE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="22" height="22"><circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>'
const C_EMOJIS = ["\u2764\uFE0F","\uD83D\uDE02","\uD83D\uDE0D","\uD83D\uDD25","\uD83D\uDC4F","\uD83D\uDE2E","\uD83D\uDE22","\uD83E\uDD70","\uD83D\uDE4C","\uD83D\uDC4D","\uD83C\uDF89","\uD83D\uDE0A","\uD83D\uDE33","\uD83D\uDE29","\uD83D\uDCAF","\uD83D\uDE05","\uD83E\uDD23","\uD83D\uDE0E","\uD83D\uDE18","\uD83E\uDD29","\uD83D\uDE4F","\uD83D\uDC80","\u2728","\uD83D\uDC95"]

/* Client-side-only "Hide" (spec: hides from the viewer's own session/view) */
const _hiddenComments = new Set(JSON.parse(localStorage.getItem("vg_hidden_comments") || "[]"))
function hideCommentLocally(id) {
  _hiddenComments.add(Number(id))
  localStorage.setItem("vg_hidden_comments", JSON.stringify([..._hiddenComments]))
}

function commentTime(dateStr) {
  return timeAgo(dateStr).replace(" ago", "").replace("just now", "now")
}

/**
 * Mounts the full comments experience into `container`.
 * opts: { postId, endpointBase, postOwnerId, captionHtml, onCountChange, isReelOwnerControls }
 * Returns { destroy }
 */
function createCommentsUI(container, opts) {
  const { postId, endpointBase, postOwnerId, captionHtml = "", onCountChange = () => {} } = opts
  const isPostOwner = postOwnerId === currentUser.id
  const expandedReplies = new Set()
  let offset = 0
  let comments = []
  let hasMore = false
  let total = 0
  let replyTo = null // { id, username }
  let submitting = false
  let destroyed = false

  container.classList.add("cmt-root")
  container.innerHTML = `
    ${captionHtml ? `<div class="cmt-caption">${captionHtml}</div>` : ""}
    <div class="cmt-list" role="list" aria-label="Comments"><div class="spinner" style="margin:24px auto"></div></div>
    <form class="cmt-form">
      <div class="cmt-reply-chip hidden">
        <span></span><button type="button" class="cmt-reply-cancel" aria-label="Cancel reply">&times;</button>
      </div>
      <div class="cmt-input-row">
        <button type="button" class="cmt-emoji-btn" aria-label="Emoji picker">${C_SMILE}</button>
        <div class="cmt-input-wrap">
          <input type="text" class="cmt-input" placeholder="Add a comment..." maxlength="1000" autocomplete="off" aria-label="Add a comment" />
          <div class="cmt-mention-pop hidden" role="listbox"></div>
          <div class="cmt-emoji-pop hidden">${C_EMOJIS.map((e) => `<button type="button" class="cmt-emoji" aria-label="Insert emoji">${e}</button>`).join("")}</div>
        </div>
        <button type="submit" class="cmt-post-btn" disabled>Post</button>
      </div>
    </form>`

  const listEl = container.querySelector(".cmt-list")
  const form = container.querySelector(".cmt-form")
  const input = container.querySelector(".cmt-input")
  const postBtn = container.querySelector(".cmt-post-btn")
  const replyChip = container.querySelector(".cmt-reply-chip")
  const emojiPop = container.querySelector(".cmt-emoji-pop")
  const mentionPop = container.querySelector(".cmt-mention-pop")

  /* ---------- rendering ---------- */

  function rowHtml(c, isReply = false) {
    const mine = c.user_id === currentUser.id
    return `
    <div class="cmt-row ${isReply ? "cmt-reply" : ""}" data-id="${c.id}" data-user="${escapeHtml(c.username)}" role="listitem">
      <a href="/profile/${escapeHtml(c.username)}" class="cmt-avatar">${avatarHtml(c, "sm")}</a>
      <div class="cmt-main">
        <p class="cmt-text">
          <a class="username" href="/profile/${escapeHtml(c.username)}">${escapeHtml(c.username)}</a>
          ${c.is_pinned ? `<span class="cmt-pin-badge" title="Pinned">${C_PIN}</span>` : ""}
          <span>${richCaption(c.content)}</span>
        </p>
        <div class="cmt-meta">
          <span>${commentTime(c.created_at)}</span>
          <button type="button" class="cmt-reply-btn">Reply</button>
          <span class="cmt-like-count ${c.like_count > 0 ? "" : "hidden"}">${c.like_count} ${c.like_count === 1 ? "like" : "likes"}</span>
          <button type="button" class="cmt-menu-btn" aria-label="Comment options">${C_DOTS}</button>
        </div>
        ${!isReply && c.replies?.length ? repliesHtml(c) : ""}
      </div>
      <button type="button" class="cmt-like-btn ${c.liked_by_me ? "liked" : ""}" aria-label="${c.liked_by_me ? "Unlike" : "Like"} comment">
        ${c.liked_by_me ? C_HEART_FILLED : C_HEART_OUTLINE}
      </button>
    </div>`
  }

  function repliesHtml(c) {
    const visible = c.replies.filter((r) => !_hiddenComments.has(r.id))
    if (visible.length === 0) return ""
    const expanded = expandedReplies.has(c.id) || visible.length <= 2
    return `
      <div class="cmt-replies">
        ${visible.length > 2 ? `<button type="button" class="cmt-view-replies" data-parent="${c.id}"><span class="cmt-line"></span>${expanded ? "Hide replies" : `View replies (${visible.length})`}</button>` : ""}
        <div class="cmt-replies-list ${expanded ? "" : "hidden"}">${visible.map((r) => rowHtml(r, true)).join("")}</div>
      </div>`
  }

  function render() {
    const visible = comments.filter((c) => !_hiddenComments.has(c.id))
    if (visible.length === 0) {
      listEl.innerHTML = `
        <div class="cmt-empty">
          <h3>No comments yet.</h3>
          <p>Start the conversation.</p>
        </div>`
    } else {
      listEl.innerHTML =
        visible.map((c) => rowHtml(c)).join("") +
        (hasMore ? '<button type="button" class="cmt-more">View more comments</button>' : "")
    }
    wireRows()
  }

  /* ---------- data ---------- */

  async function load(reset = true) {
    if (reset) offset = 0
    try {
      const data = await api(`${endpointBase}/comments?limit=20&offset=${offset}`)
      comments = reset ? data.comments : [...comments, ...data.comments]
      hasMore = data.hasMore
      total = data.total
      onCountChange(total)
      render()
    } catch (err) {
      listEl.innerHTML = `<div class="cmt-empty"><p>${escapeHtml(err.message)}</p></div>`
    }
  }

  /* Silent refresh keeps scroll position & expansion state ("real-time" feel) */
  async function refresh() {
    if (destroyed || document.visibilityState !== "visible") return
    try {
      const data = await api(`${endpointBase}/comments?limit=${Math.max(comments.length, 20)}&offset=0`)
      comments = data.comments
      hasMore = data.hasMore
      if (data.total !== total) {
        total = data.total
        onCountChange(total)
      }
      const atBottom = listEl.scrollHeight - listEl.scrollTop - listEl.clientHeight < 40
      render()
      if (atBottom) listEl.scrollTop = listEl.scrollHeight
    } catch {}
  }
  const pollTimer = setInterval(refresh, 12000)

  /* ---------- row wiring ---------- */

  function findComment(id) {
    for (const c of comments) {
      if (c.id === id) return c
      const r = (c.replies || []).find((r) => r.id === id)
      if (r) return r
    }
    return null
  }

  function wireRows() {
    listEl.querySelector(".cmt-more")?.addEventListener("click", () => {
      offset += 20
      load(false)
    })

    listEl.querySelectorAll(".cmt-view-replies").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pid = Number(btn.dataset.parent)
        expandedReplies.has(pid) ? expandedReplies.delete(pid) : expandedReplies.add(pid)
        render()
      })
    })

    listEl.querySelectorAll(".cmt-row").forEach((row) => {
      const id = Number(row.dataset.id)
      const username = row.dataset.user
      const c = findComment(id)
      if (!c) return

      // Like toggle — instant UI update
      const likeBtn = row.querySelector(".cmt-like-btn")
      likeBtn.addEventListener("click", async () => {
        try {
          const data = await api(`/api/comments/${id}/like`, { method: "POST" })
          c.liked_by_me = data.liked
          c.like_count = data.likeCount
          likeBtn.classList.toggle("liked", data.liked)
          likeBtn.innerHTML = data.liked ? C_HEART_FILLED : C_HEART_OUTLINE
          likeBtn.setAttribute("aria-label", data.liked ? "Unlike comment" : "Like comment")
          const countEl = row.querySelector(".cmt-like-count")
          countEl.textContent = `${data.likeCount} ${data.likeCount === 1 ? "like" : "likes"}`
          countEl.classList.toggle("hidden", data.likeCount === 0)
        } catch (err) {
          toast(err.message, true)
        }
      })

      // Reply — pre-fills "@username " and tags the reply under the parent
      row.querySelector(".cmt-reply-btn").addEventListener("click", () => {
        replyTo = { id, username }
        replyChip.classList.remove("hidden")
        replyChip.querySelector("span").textContent = `Replying to @${username}`
        input.value = `@${username} `
        postBtn.disabled = false
        input.focus()
      })

      // "···" menu — options depend on ownership
      row.querySelector(".cmt-menu-btn").addEventListener("click", () => {
        const mine = c.user_id === currentUser.id
        const items = []
        if (isPostOwner && !c.parent_comment_id) {
          items.push({
            label: c.is_pinned ? "Unpin comment" : "Pin comment",
            action: async () => {
              try {
                const data = await api(`/api/comments/${id}/pin`, { method: "PUT" })
                c.is_pinned = data.pinned
                toast(data.pinned ? "Comment pinned" : "Comment unpinned")
                load()
              } catch (err) { toast(err.message, true) }
            },
          })
        }
        if (mine || isPostOwner || currentUser.is_admin) {
          items.push({
            label: "Delete", danger: true,
            action: async () => {
              try {
                const data = await api(`/api/comments/${id}`, { method: "DELETE" })
                total = data.commentCount
                onCountChange(total)
                toast("Comment deleted")
                load()
              } catch (err) { toast(err.message, true) }
            },
          })
        }
        if (isPostOwner) {
          items.push({
            label: "Turn off commenting", danger: true,
            action: async () => {
              try {
                await api(`/api/posts/${postId}`, { method: "PUT", body: JSON.stringify({ commentsEnabled: false }) })
                toast("Commenting turned off for this post")
                form.classList.add("hidden")
              } catch (err) { toast(err.message, true) }
            },
          })
        }
        if (!mine) {
          items.push({ label: "Report", danger: true, action: () => openReportModal("comment", id) })
          items.push({
            label: "Hide",
            action: () => {
              hideCommentLocally(id)
              render()
              toast("Comment hidden from your view")
            },
          })
        }
        openActionSheet(items)
      })
    })
  }

  /* ---------- input bar ---------- */

  function clearReplyState() {
    replyTo = null
    replyChip.classList.add("hidden")
  }
  container.querySelector(".cmt-reply-cancel").addEventListener("click", () => {
    clearReplyState()
    input.value = ""
    postBtn.disabled = true
    input.focus()
  })

  input.addEventListener("input", () => {
    postBtn.disabled = input.value.trim().length === 0 || submitting
    // If the user wiped the "@username" prefix, drop the reply target
    if (replyTo && !input.value.startsWith(`@${replyTo.username}`)) clearReplyState()
    handleMentionSuggest()
  })

  // CJK IME safety: don't submit while composing
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.nativeEvent?.isComposing || e.isComposing || e.keyCode === 229)) e.preventDefault()
  })

  form.addEventListener("submit", async (e) => {
    e.preventDefault()
    const content = input.value.trim()
    if (!content || submitting) return
    submitting = true
    postBtn.disabled = true // double-submit guard
    try {
      await api(`${endpointBase}/comments`, {
        method: "POST",
        body: JSON.stringify({ content, parentCommentId: replyTo?.id || null }),
      })
      if (replyTo) expandedReplies.add(replyTo.id)
      input.value = ""
      clearReplyState()
      total += 1
      onCountChange(total)
      await load()
      if (!replyTo) listEl.scrollTop = listEl.scrollHeight
    } catch (err) {
      toast(err.message, true)
      postBtn.disabled = input.value.trim().length === 0
    } finally {
      submitting = false
    }
  })

  // Emoji picker popover
  container.querySelector(".cmt-emoji-btn").addEventListener("click", (e) => {
    e.stopPropagation()
    emojiPop.classList.toggle("hidden")
    mentionPop.classList.add("hidden")
  })
  emojiPop.querySelectorAll(".cmt-emoji").forEach((btn) => {
    btn.addEventListener("click", () => {
      input.value += btn.textContent
      postBtn.disabled = false
      input.focus()
    })
  })
  const onDocClick = (e) => {
    if (!emojiPop.contains(e.target)) emojiPop.classList.add("hidden")
    if (!mentionPop.contains(e.target) && e.target !== input) mentionPop.classList.add("hidden")
  }
  document.addEventListener("click", onDocClick)

  // "@" username auto-suggest
  let mentionTimer
  function handleMentionSuggest() {
    clearTimeout(mentionTimer)
    const caret = input.selectionStart ?? input.value.length
    const upToCaret = input.value.slice(0, caret)
    const match = upToCaret.match(/@([a-zA-Z0-9_.]{1,30})$/)
    if (!match) {
      mentionPop.classList.add("hidden")
      return
    }
    mentionTimer = setTimeout(async () => {
      try {
        const { users } = await api("/api/users/search?q=" + encodeURIComponent(match[1]))
        if (users.length === 0) return mentionPop.classList.add("hidden")
        mentionPop.innerHTML = users.slice(0, 5).map((u) =>
          `<button type="button" class="cmt-mention" role="option" data-u="${escapeHtml(u.username)}">${avatarHtml(u, "sm")}<span>${escapeHtml(u.username)}</span></button>`
        ).join("")
        mentionPop.classList.remove("hidden")
        mentionPop.querySelectorAll(".cmt-mention").forEach((b) => {
          b.addEventListener("click", () => {
            input.value = upToCaret.replace(/@[a-zA-Z0-9_.]{1,30}$/, `@${b.dataset.u} `) + input.value.slice(caret)
            mentionPop.classList.add("hidden")
            postBtn.disabled = input.value.trim().length === 0
            input.focus()
          })
        })
      } catch {}
    }, 200)
  }

  load()

  return {
    destroy() {
      destroyed = true
      clearInterval(pollTimer)
      document.removeEventListener("click", onDocClick)
    },
  }
}

/* ============ Post Detail Modal (two-column: media left, comments right) ============ */
async function openPostDetailModal(postId) {
  closeModal()
  const backdrop = document.createElement("div")
  backdrop.className = "modal-backdrop"
  backdrop.id = "modal-backdrop"
  backdrop.innerHTML = `<div class="post-detail-modal"><div class="spinner" style="margin:auto"></div></div>`
  document.body.appendChild(backdrop)

  let ui = null
  const close = () => {
    ui?.destroy()
    closeModal()
  }
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) close()
  })

  let post
  try {
    ({ post } = await api(`/api/posts/${postId}`))
  } catch (err) {
    close()
    return toast(err.message, true)
  }

  const wrap = backdrop.querySelector(".post-detail-modal")
  const captionHtml = post.caption
    ? `<a href="/profile/${escapeHtml(post.username)}" class="cmt-avatar">${avatarHtml(post, "sm")}</a>
       <div class="cmt-main"><p class="cmt-text"><a class="username" href="/profile/${escapeHtml(post.username)}">${escapeHtml(post.username)}</a> <span>${richCaption(post.caption)}</span></p>
       <div class="cmt-meta"><span>${commentTime(post.created_at)}</span></div></div>`
    : ""
  wrap.innerHTML = `
    <button class="pdm-close" aria-label="Close">&times;</button>
    <div class="pdm-media">${postMediaHtml(post)}</div>
    <div class="pdm-side">
      <div class="pdm-header">
        <a href="/profile/${escapeHtml(post.username)}" class="avatar-ring">${avatarHtml(post, "sm")}</a>
        <a href="/profile/${escapeHtml(post.username)}" class="username">${escapeHtml(post.username)}</a>
        ${post.location ? `<span class="pdm-loc">${escapeHtml(post.location)}</span>` : ""}
      </div>
      <div class="pdm-comments"></div>
    </div>`
  wrap.querySelector(".pdm-close").addEventListener("click", close)

  const commentsHost = wrap.querySelector(".pdm-comments")
  if (post.comments_enabled === false) {
    commentsHost.innerHTML = `
      ${captionHtml ? `<div class="cmt-caption cmt-root-static">${captionHtml}</div>` : ""}
      <div class="cmt-empty"><h3>Comments are turned off</h3></div>`
  } else {
    ui = createCommentsUI(commentsHost, {
      postId: post.id,
      endpointBase: `/api/posts/${post.id}`,
      postOwnerId: post.user_id,
      captionHtml,
      onCountChange: (count) => {
        // Sync the count back to any feed card on the page
        const card = document.querySelector(`.post-card[data-post-id="${post.id}"]`)
        const link = card?.querySelector(".view-comments")
        if (link) link.textContent = `View all ${count} comments`
      },
    })
  }
}
