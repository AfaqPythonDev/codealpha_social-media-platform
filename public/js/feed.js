/* ============ Feed page ============ */

const HEART_OUTLINE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>'
const HEART_FILLED = '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>'
const COMMENT_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>'
const TRASH_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:18px;height:18px"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>'

function postCardHtml(post) {
  const isOwner = post.user_id === currentUser.id || currentUser.is_admin
  return `
  <article class="card post-card anim-fade-up" data-post-id="${post.id}">
    <div class="post-header">
      <a href="/profile/${escapeHtml(post.username)}" class="avatar-ring">${avatarHtml(post, "sm")}</a>
      <div style="flex:1;min-width:0">
        <a href="/profile/${escapeHtml(post.username)}" class="username">${escapeHtml(post.username)}</a>
        <div class="time">${timeAgo(post.created_at)}</div>
      </div>
      ${isOwner ? `<button class="btn btn-ghost btn-sm delete-post-btn" aria-label="Delete post">${TRASH_ICON}</button>` : ""}
    </div>
    ${post.image_url ? `
    <div class="post-image-wrap">
      <img src="${escapeHtml(post.image_url)}" alt="Post by ${escapeHtml(post.username)}" loading="lazy"
        onerror="this.parentElement.style.display='none'" />
      <div class="heart-burst hidden">${HEART_FILLED}</div>
    </div>` : ""}
    <div class="post-actions">
      <button class="action-btn like-btn ${post.liked_by_me ? "liked" : ""}" aria-label="${post.liked_by_me ? "Unlike" : "Like"}">
        ${post.liked_by_me ? HEART_FILLED : HEART_OUTLINE}
      </button>
      <button class="action-btn comment-toggle-btn" aria-label="Comments">${COMMENT_ICON}</button>
    </div>
    <div class="post-body">
      <div class="like-count">${post.like_count} ${post.like_count === 1 ? "like" : "likes"}</div>
      ${post.caption ? `<p class="post-caption"><a class="username" href="/profile/${escapeHtml(post.username)}">${escapeHtml(post.username)}</a>${escapeHtml(post.caption)}</p>` : ""}
      ${post.comment_count > 0 ? `<button class="view-comments comment-toggle-btn">View all ${post.comment_count} comments</button>` : ""}
    </div>
    <div class="comments-section hidden"></div>
    <form class="comment-form">
      <input type="text" class="comment-input" placeholder="Add a comment..." maxlength="1000" />
      <button type="submit" class="comment-post-btn">Post</button>
    </form>
  </article>`
}

async function loadFeed() {
  const feedEl = document.getElementById("feed")
  try {
    const { posts } = await api("/api/posts")
    if (posts.length === 0) {
      feedEl.innerHTML = `
        <div class="card empty-state anim-fade-up">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>
          <h3>No posts yet</h3>
          <p>Be the first to share a moment! Click the + button above.</p>
        </div>`
      return
    }
    feedEl.innerHTML = posts.map((p, i) => postCardHtml(p)).join("")
    feedEl.querySelectorAll(".post-card").forEach((el, i) => {
      el.style.animationDelay = Math.min(i * 0.08, 0.5) + "s"
      wirePostCard(el)
    })
  } catch (err) {
    feedEl.innerHTML = `<div class="card empty-state"><h3>Could not load feed</h3><p>${escapeHtml(err.message)}</p></div>`
  }
}

function wirePostCard(el) {
  const postId = el.dataset.postId
  const likeBtn = el.querySelector(".like-btn")
  const likeCount = el.querySelector(".like-count")

  async function toggleLike(forceLike = false) {
    const isLiked = likeBtn.classList.contains("liked")
    if (forceLike && isLiked) return
    try {
      const data = await api(`/api/posts/${postId}/like`, { method: "POST" })
      likeBtn.classList.toggle("liked", data.liked)
      likeBtn.innerHTML = data.liked ? HEART_FILLED : HEART_OUTLINE
      likeBtn.setAttribute("aria-label", data.liked ? "Unlike" : "Like")
      likeCount.textContent = `${data.likeCount} ${data.likeCount === 1 ? "like" : "likes"}`
    } catch (err) {
      toast(err.message, true)
    }
  }

  likeBtn.addEventListener("click", () => toggleLike())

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

  // Comments
  const commentsSection = el.querySelector(".comments-section")
  let commentsLoaded = false

  async function loadComments() {
    commentsSection.innerHTML = '<div class="spinner" style="margin:16px auto"></div>'
    commentsSection.classList.remove("hidden")
    try {
      const { comments } = await api(`/api/posts/${postId}/comments`)
      renderComments(comments)
      commentsLoaded = true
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
          <span>${escapeHtml(c.content)}</span>
          <div class="time">${timeAgo(c.created_at)}</div>
        </div>
        ${c.user_id === currentUser.id || currentUser.is_admin ? '<button class="comment-delete" aria-label="Delete comment">Delete</button>' : ""}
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
  }

  el.querySelectorAll(".comment-toggle-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (commentsSection.classList.contains("hidden")) loadComments()
      else commentsSection.classList.add("hidden")
    })
  })

  // Comment form
  const form = el.querySelector(".comment-form")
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
      await api(`/api/posts/${postId}/comments`, {
        method: "POST",
        body: JSON.stringify({ content }),
      })
      input.value = ""
      postBtn.classList.remove("active")
      loadComments()
    } catch (err) {
      toast(err.message, true)
    }
  })

  // Delete post
  el.querySelector(".delete-post-btn")?.addEventListener("click", async () => {
    if (!confirm("Delete this post?")) return
    try {
      await api(`/api/posts/${postId}`, { method: "DELETE" })
      el.style.transition = "opacity 0.3s ease, transform 0.3s ease"
      el.style.opacity = "0"
      el.style.transform = "scale(0.96)"
      setTimeout(() => el.remove(), 300)
      toast("Post deleted")
    } catch (err) {
      toast(err.message, true)
    }
  })
}

/* Sidebar with suggestions */
async function loadSidebar() {
  const sidebar = document.getElementById("sidebar")
  if (!sidebar) return
  sidebar.innerHTML = `
    <div class="sidebar-user">
      <a href="/profile/${escapeHtml(currentUser.username)}" class="avatar-ring">${avatarHtml(currentUser, "md")}</a>
      <div style="min-width:0">
        <a href="/profile/${escapeHtml(currentUser.username)}" style="font-weight:700;font-size:14px;display:block">${escapeHtml(currentUser.username)}</a>
        <div style="font-size:13px;color:var(--muted)" class="truncate">${escapeHtml(currentUser.full_name)}</div>
      </div>
    </div>
    <div class="sidebar-heading">Suggested for you</div>
    <div id="suggestions"><div class="spinner" style="margin:20px auto"></div></div>`

  try {
    const { users } = await api("/api/users/suggestions")
    const el = document.getElementById("suggestions")
    if (users.length === 0) {
      el.innerHTML = '<p style="font-size:13px;color:var(--muted)">No suggestions right now.</p>'
      return
    }
    el.innerHTML = users
      .map(
        (u) => `
      <div class="suggestion-row" data-username="${escapeHtml(u.username)}">
        <a href="/profile/${escapeHtml(u.username)}">${avatarHtml(u, "sm")}</a>
        <div class="info">
          <a class="username truncate" href="/profile/${escapeHtml(u.username)}">${escapeHtml(u.username)}</a>
          <span class="meta">${u.follower_count} ${u.follower_count === 1 ? "follower" : "followers"}</span>
        </div>
        <button class="follow-link">Follow</button>
      </div>`
      )
      .join("")
    el.querySelectorAll(".suggestion-row").forEach((row) => {
      const btn = row.querySelector(".follow-link")
      btn.addEventListener("click", async () => {
        try {
          const data = await api(`/api/users/${row.dataset.username}/follow`, { method: "POST" })
          btn.textContent = data.following ? "Following" : "Follow"
          btn.classList.toggle("following", data.following)
        } catch (err) {
          toast(err.message, true)
        }
      })
    })
  } catch {}
}

/* Init */
;(async () => {
  const user = await requireSession()
  if (!user) return
  renderNavbar(user)
  loadFeed()
  loadSidebar()
})()
