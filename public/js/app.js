/* ============ Shared helpers ============ */

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    ...options,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(data.error || "Request failed")
    err.status = res.status
    throw err
  }
  return data
}

function toast(message, isError = false) {
  let wrap = document.querySelector(".toast-wrap")
  if (!wrap) {
    wrap = document.createElement("div")
    wrap.className = "toast-wrap"
    document.body.appendChild(wrap)
  }
  const el = document.createElement("div")
  el.className = "toast" + (isError ? " error" : "")
  el.textContent = message
  wrap.appendChild(el)
  setTimeout(() => {
    el.style.transition = "opacity 0.3s ease"
    el.style.opacity = "0"
    setTimeout(() => el.remove(), 300)
  }, 2600)
}

function escapeHtml(str) {
  const div = document.createElement("div")
  div.textContent = str ?? ""
  return div.innerHTML
}

function timeAgo(dateStr) {
  const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000)
  if (seconds < 60) return "just now"
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return minutes + "m ago"
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return hours + "h ago"
  const days = Math.floor(hours / 24)
  if (days < 7) return days + "d ago"
  const weeks = Math.floor(days / 7)
  if (weeks < 5) return weeks + "w ago"
  return new Date(dateStr).toLocaleDateString()
}

function avatarHtml(user, size = "md") {
  const initial = (user.username || "?").charAt(0).toUpperCase()
  const inner = user.avatar_url
    ? '<img src="' + escapeHtml(user.avatar_url) + '" alt="' + escapeHtml(user.username) + '" />'
    : initial
  return '<div class="avatar avatar-' + size + '">' + inner + "</div>"
}

/* Current session (cached) */
let currentUser = null

async function requireSession() {
  try {
    const data = await api("/api/auth/me")
    currentUser = data.user
    return currentUser
  } catch {
    window.location.href = "/login"
    return null
  }
}

async function logout() {
  await api("/api/auth/logout", { method: "POST" })
  window.location.href = "/login"
}

/* ============ Navbar ============ */
function renderNavbar(user) {
  const nav = document.getElementById("navbar")
  if (!nav) return
  nav.innerHTML = `
    <div class="navbar-inner">
      <a href="/" class="logo">VibeGram</a>
      <div class="search-wrap">
        <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
        <input type="text" class="search-input" id="nav-search" placeholder="Search" autocomplete="off" />
        <div class="search-results hidden" id="search-results"></div>
      </div>
      <div class="nav-actions">
        <a href="/" class="nav-icon-btn" aria-label="Home" title="Home">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
        </a>
        <a href="/explore" class="nav-icon-btn" aria-label="Explore" title="Explore">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>
        </a>
        <a href="/messages" class="nav-icon-btn" aria-label="Messages" title="Messages" style="position:relative">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
          <span class="nav-badge hidden" id="msg-badge"></span>
        </a>
        <button class="nav-icon-btn" id="nav-create" aria-label="Create post" title="Create post">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="4"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>
        </button>
        <button class="nav-icon-btn" id="nav-notifications" aria-label="Notifications" title="Notifications" style="position:relative">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
          <span class="nav-badge hidden" id="notif-badge"></span>
        </button>
        ${user.is_admin ? `
        <a href="/admin" class="nav-icon-btn" aria-label="Admin panel" title="Admin panel">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
        </a>` : ""}
        <a href="/profile/${escapeHtml(user.username)}" class="nav-icon-btn" aria-label="My profile" title="My profile">
          ${avatarHtml(user, "sm")}
        </a>
        <a href="/settings" class="nav-icon-btn" aria-label="Settings" title="Settings">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
        </a>
        <button class="nav-icon-btn" id="nav-logout" aria-label="Log out" title="Log out">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
        </button>
      </div>
    </div>`

  document.getElementById("nav-logout").addEventListener("click", logout)
  document.getElementById("nav-create").addEventListener("click", () => openCreateModal())
  document.getElementById("nav-notifications").addEventListener("click", openNotificationsModal)
  setupSearch()
  refreshNotifBadge()
  refreshMsgBadge()
  setInterval(() => {
    refreshNotifBadge()
    refreshMsgBadge()
  }, 30000)
}

async function refreshMsgBadge() {
  try {
    const { count } = await api("/api/messages/unread-count")
    const badge = document.getElementById("msg-badge")
    if (!badge) return
    if (count > 0) {
      badge.textContent = count > 9 ? "9+" : count
      badge.classList.remove("hidden")
    } else {
      badge.classList.add("hidden")
    }
  } catch {}
}

async function refreshNotifBadge() {
  try {
    const { count } = await api("/api/users/notifications/unread-count")
    const badge = document.getElementById("notif-badge")
    if (!badge) return
    if (count > 0) {
      badge.textContent = count > 9 ? "9+" : count
      badge.classList.remove("hidden")
    } else {
      badge.classList.add("hidden")
    }
  } catch {}
}

function setupSearch() {
  const input = document.getElementById("nav-search")
  const results = document.getElementById("search-results")
  if (!input || !results) return
  let timer
  input.addEventListener("input", () => {
    clearTimeout(timer)
    const q = input.value.trim()
    if (!q) {
      results.classList.add("hidden")
      return
    }
    timer = setTimeout(async () => {
      try {
        const { users } = await api("/api/users/search?q=" + encodeURIComponent(q))
        if (users.length === 0) {
          results.innerHTML = '<div class="search-result-item" style="color:var(--muted)">No users found</div>'
        } else {
          results.innerHTML = users
            .map(
              (u) => `
            <a href="/profile/${escapeHtml(u.username)}" class="search-result-item">
              ${avatarHtml(u, "sm")}
              <div>
                <div style="font-weight:600;font-size:14px">${escapeHtml(u.username)}</div>
                <div style="font-size:12px;color:var(--muted)">${escapeHtml(u.full_name)}</div>
              </div>
            </a>`
            )
            .join("")
        }
        results.classList.remove("hidden")
      } catch {}
    }, 300)
  })
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".search-wrap")) results.classList.add("hidden")
  })
}

/* ============ Modals ============ */
function openModal(title, bodyHtml) {
  closeModal()
  const backdrop = document.createElement("div")
  backdrop.className = "modal-backdrop"
  backdrop.id = "modal-backdrop"
  backdrop.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
      <div class="modal-header">
        <h3>${escapeHtml(title)}</h3>
        <button class="modal-close" aria-label="Close">&times;</button>
      </div>
      <div class="modal-body">${bodyHtml}</div>
    </div>`
  document.body.appendChild(backdrop)
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) closeModal()
  })
  backdrop.querySelector(".modal-close").addEventListener("click", closeModal)
  return backdrop
}

function closeModal() {
  document.getElementById("modal-backdrop")?.remove()
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeModal()
})

/* Create post modal */
function openCreateModal() {
  const modal = openModal(
    "Create new post",
    `
    <div class="field">
      <label for="cp-image">Image URL (optional)</label>
      <input type="url" class="input" id="cp-image" placeholder="https://example.com/photo.jpg" />
      <div class="image-preview" id="cp-preview"><img alt="Preview" /></div>
    </div>
    <div class="field">
      <label for="cp-caption">Caption</label>
      <textarea class="input" id="cp-caption" placeholder="Write a caption... Use #hashtags and @mentions" maxlength="2200"></textarea>
    </div>
    <div class="field">
      <label for="cp-location">Location (optional)</label>
      <input type="text" class="input" id="cp-location" placeholder="Add location" maxlength="120" />
    </div>
    <div class="field">
      <label for="cp-tags">Tag people (optional, comma-separated usernames)</label>
      <input type="text" class="input" id="cp-tags" placeholder="e.g. alice, bob" />
    </div>
    <label class="check-row"><input type="checkbox" id="cp-comments" checked /> Allow comments</label>
    <button class="btn btn-primary btn-full" id="cp-submit">Share</button>`
  )

  const imageInput = modal.querySelector("#cp-image")
  const preview = modal.querySelector("#cp-preview")
  imageInput.addEventListener("input", () => {
    const url = imageInput.value.trim()
    if (url) {
      preview.querySelector("img").src = url
      preview.classList.add("show")
    } else {
      preview.classList.remove("show")
    }
  })

  modal.querySelector("#cp-submit").addEventListener("click", async () => {
    const btn = modal.querySelector("#cp-submit")
    btn.disabled = true
    btn.textContent = "Sharing..."
    try {
      await api("/api/posts", {
        method: "POST",
        body: JSON.stringify({
          caption: modal.querySelector("#cp-caption").value,
          imageUrl: imageInput.value,
          location: modal.querySelector("#cp-location").value,
          taggedUsers: modal.querySelector("#cp-tags").value.split(",").map((s) => s.trim()).filter(Boolean),
          commentsEnabled: modal.querySelector("#cp-comments").checked,
        }),
      })
      closeModal()
      toast("Post shared!")
      if (typeof loadFeed === "function") loadFeed()
      else window.location.reload()
    } catch (err) {
      toast(err.message, true)
      btn.disabled = false
      btn.textContent = "Share"
    }
  })
}

/* Notifications modal */
async function openNotificationsModal() {
  const modal = openModal("Notifications", '<div class="spinner"></div>')
  try {
    const { notifications } = await api("/api/users/notifications")
    refreshNotifBadge()
    const body = modal.querySelector(".modal-body")
    if (notifications.length === 0) {
      body.innerHTML = '<div class="empty-state"><h3>No notifications yet</h3><p>Likes, comments and follows will show up here.</p></div>'
      return
    }
    const label = {
      like: "liked your post",
      comment: "commented on your post",
      follow: "started following you",
      follow_request: "requested to follow you",
      follow_accept: "accepted your follow request",
      tag: "tagged you in a post",
      message: "sent you a message",
    }
    body.innerHTML = notifications
      .map(
        (n) => `
      <a href="/profile/${escapeHtml(n.actor_username)}" class="comment-row" style="padding:10px 0">
        ${avatarHtml({ username: n.actor_username, avatar_url: n.actor_avatar }, "sm")}
        <div style="flex:1">
          <span class="username">${escapeHtml(n.actor_username)}</span>
          <span>${label[n.type] || n.type}</span>
          <div class="time">${timeAgo(n.created_at)}</div>
        </div>
      </a>`
      )
      .join("")
  } catch (err) {
    toast(err.message, true)
  }
}
