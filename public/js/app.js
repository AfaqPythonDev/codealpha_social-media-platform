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
    if (data.fieldErrors) err.fieldErrors = data.fieldErrors
    throw err
  }
  return data
}

/**
 * Upload a File/Blob directly from the browser to Vercel Blob storage and
 * return its public URL. Bypasses the 4.5MB serverless request body limit,
 * which is why videos must never be sent as base64 JSON to the API.
 */
async function uploadMediaToBlob(fileOrBlob, prefix = "media", onProgress) {
  // Load the Blob SDK from our own domain (bundled locally) so a slow or
  // blocked third-party CDN can never hang the share flow. Fall back to
  // esm.sh only if the local file is somehow missing.
  let upload
  try {
    ;({ upload } = await import("/js/vendor/vercel-blob-client.js"))
  } catch {
    ;({ upload } = await import("https://esm.sh/@vercel/blob@2.6.1/client"))
  }
  const mime = (fileOrBlob.type || "application/octet-stream").toLowerCase()
  const extMap = {
    "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif",
    "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm",
    "audio/webm": "weba", "audio/mp4": "m4a", "audio/mpeg": "mp3",
  }
  const ext = extMap[mime] || (mime.split("/")[1] || "bin").replace(/[^a-z0-9]/g, "")
  const name = `${prefix}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`
  // The connected Blob store is PRIVATE: uploading with access "public" is
  // rejected by the server, which is what made sharing hang forever.
  const blob = await upload(name, fileOrBlob, {
    access: "private",
    handleUploadUrl: "/api/upload",
    contentType: mime,
    multipart: fileOrBlob.size > 5 * 1024 * 1024,
    onUploadProgress: onProgress ? ({ percentage }) => onProgress(percentage) : undefined,
  })
  // Private blob URLs 403 when used directly in <img>/<video> tags, so we
  // store/serve them through our authenticated media proxy instead.
  return "/api/media?u=" + encodeURIComponent(blob.url)
}

/** Convert a base64 data URL into a Blob (for uploading recorded media). */
async function dataUrlToBlob(dataUrl) {
  const res = await fetch(dataUrl)
  return res.blob()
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

/* ============ Navigation (left sidebar + mobile bars) ============ */

const NAV_ICONS = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>',
  explore: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>',
  reels:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="2" width="20" height="20" rx="5"/><path d="M2 8h20"/><path d="m7.5 2 3 6"/><path d="m14 2 3 6"/><path d="m10.5 12.5 4.5 2.75-4.5 2.75z" fill="currentColor"/></svg>',
  messages: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>',
  notifications: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',
  create: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="4"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>',
  more: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  insights: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',
  admin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
  logout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>',
}

function renderNavbar(user) {
  const nav = document.getElementById("navbar")
  if (!nav) return
  nav.className = "app-nav"
  const path = window.location.pathname
  const active = (p) => (p === "/" ? path === "/" : path.startsWith(p)) ? " active" : ""
  const profileHref = `/profile/${escapeHtml(user.username)}`

  nav.innerHTML = `
    <!-- Desktop / tablet left sidebar -->
    <aside class="side-nav" id="side-nav">
      <a href="/" class="side-logo" aria-label="VibeGram home"><span class="logo">VibeGram</span><span class="side-logo-mini logo">V</span></a>
      <div class="side-items">
        <a href="/" class="side-item${active("/")}" title="Home">${NAV_ICONS.home}<span class="side-label">Home</span></a>
        <button class="side-item" id="nav-search-btn" title="Search">${NAV_ICONS.search}<span class="side-label">Search</span></button>
        <a href="/explore" class="side-item${active("/explore")}" title="Explore">${NAV_ICONS.explore}<span class="side-label">Explore</span></a>
        <a href="/reels" class="side-item${active("/reels")}" title="Reels">${NAV_ICONS.reels}<span class="side-label">Reels</span></a>
        <a href="/messages" class="side-item${active("/messages")}" title="Messages">
          <span class="side-icon-wrap">${NAV_ICONS.messages}<span class="nav-badge hidden" id="msg-badge"></span></span>
          <span class="side-label">Messages</span></a>
        <button class="side-item" id="nav-notifications" title="Notifications">
          <span class="side-icon-wrap">${NAV_ICONS.notifications}<span class="nav-badge hidden" id="notif-badge"></span></span>
          <span class="side-label">Notifications</span></button>
        <button class="side-item" id="nav-create" title="Create">${NAV_ICONS.create}<span class="side-label">Create</span></button>
        <a href="${profileHref}" class="side-item${active(profileHref)}" title="Profile">${avatarHtml(user, "sm")}<span class="side-label">Profile</span></a>
      </div>
      <div class="side-bottom">
        <button class="side-item" id="nav-more" title="More" aria-haspopup="true" aria-expanded="false">${NAV_ICONS.more}<span class="side-label">More</span></button>
        <div class="more-menu hidden" id="more-menu" role="menu">
          <a href="/settings" class="more-item" role="menuitem">${NAV_ICONS.settings} Settings</a>
          <a href="/insights" class="more-item" role="menuitem">${NAV_ICONS.insights} Insights</a>
          ${user.is_admin ? `<a href="/admin" class="more-item" role="menuitem">${NAV_ICONS.admin} Admin panel</a>` : ""}
          <button class="more-item" id="nav-logout" role="menuitem">${NAV_ICONS.logout} Log out</button>
        </div>
      </div>
    </aside>

    <!-- Search slide-out panel (outside side-nav so it also works on mobile, where the sidebar is display:none) -->
    <div class="search-panel hidden" id="search-panel">
      <h3 class="search-panel-title">Search</h3>
      <div class="search-wrap search-wrap-panel">
        <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
        <input type="text" class="search-input" id="nav-search" placeholder="Search" autocomplete="off" />
        <button class="search-clear hidden" id="nav-search-clear" aria-label="Clear search">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <div class="search-tabs hidden" id="search-tabs" role="tablist">
        <button class="search-tab active" data-tab="top" role="tab" aria-selected="true">Top</button>
        <button class="search-tab" data-tab="accounts" role="tab" aria-selected="false">Accounts</button>
        <button class="search-tab" data-tab="tags" role="tab" aria-selected="false">Tags</button>
        <button class="search-tab" data-tab="places" role="tab" aria-selected="false">Places</button>
      </div>
      <div class="search-body" id="search-body"></div>
    </div>

    <!-- Mobile top bar -->
    <header class="mobile-topbar">
      <a href="/" class="logo">VibeGram</a>
      <div class="mobile-topbar-actions">
        <button class="nav-icon-btn" id="m-nav-notifications" aria-label="Notifications">
          <span class="side-icon-wrap">${NAV_ICONS.notifications}<span class="nav-badge hidden" id="m-notif-badge"></span></span>
        </button>
        <a href="/messages" class="nav-icon-btn" aria-label="Messages">
          <span class="side-icon-wrap">${NAV_ICONS.messages}<span class="nav-badge hidden" id="m-msg-badge"></span></span>
        </a>
      </div>
    </header>

    <!-- Mobile bottom tab bar -->
    <nav class="mobile-tabbar" aria-label="Primary">
      <a href="/" class="tab-item${active("/")}" aria-label="Home">${NAV_ICONS.home}</a>
      <button class="tab-item" id="m-nav-search" aria-label="Search">${NAV_ICONS.search}</button>
      <button class="tab-item tab-create" id="m-nav-create" aria-label="Create post">${NAV_ICONS.create}</button>
      <a href="/reels" class="tab-item${active("/reels")}" aria-label="Reels">${NAV_ICONS.reels}</a>
      <a href="/explore" class="tab-item${active("/explore")}" aria-label="Explore">${NAV_ICONS.explore}</a>
      <a href="${profileHref}" class="tab-item${active(profileHref)}" aria-label="My profile">${avatarHtml(user, "sm")}</a>
    </nav>`

  document.getElementById("nav-logout").addEventListener("click", logout)
  document.getElementById("nav-create").addEventListener("click", () => openCreateModal())
  document.getElementById("m-nav-create").addEventListener("click", () => openCreateModal())
  document.getElementById("nav-notifications").addEventListener("click", openNotificationsModal)
  document.getElementById("m-nav-notifications").addEventListener("click", openNotificationsModal)

  /* More menu (opens upward popover) */
  const moreBtn = document.getElementById("nav-more")
  const moreMenu = document.getElementById("more-menu")
  moreBtn.addEventListener("click", (e) => {
    e.stopPropagation()
    const open = moreMenu.classList.toggle("hidden")
    moreBtn.setAttribute("aria-expanded", String(!open))
  })
  document.addEventListener("click", (e) => {
    if (!moreMenu.classList.contains("hidden") && !moreMenu.contains(e.target)) {
      moreMenu.classList.add("hidden")
      moreBtn.setAttribute("aria-expanded", "false")
    }
  })

  /* Search slide-out panel */
  const searchBtn = document.getElementById("nav-search-btn")
  const mSearchBtn = document.getElementById("m-nav-search")
  const searchPanel = document.getElementById("search-panel")
  const closeSearchPanel = () => {
    searchPanel.classList.add("hidden")
    document.getElementById("side-nav").classList.remove("search-open")
    document.body.classList.remove("search-panel-open")
  }
  const toggleSearch = (e) => {
    if (e) e.stopPropagation()
    const wasHidden = searchPanel.classList.contains("hidden")
    searchPanel.classList.toggle("hidden")
    document.getElementById("side-nav").classList.toggle("search-open", wasHidden)
    document.body.classList.toggle("search-panel-open", wasHidden)
    if (wasHidden) {
      setTimeout(() => document.getElementById("nav-search").focus(), 60)
      if (typeof window.refreshSearchPanel === "function") window.refreshSearchPanel()
    }
  }
  searchBtn.addEventListener("click", toggleSearch)
  mSearchBtn.addEventListener("click", toggleSearch)
  document.addEventListener("click", (e) => {
    if (
      !searchPanel.classList.contains("hidden") &&
      !searchPanel.contains(e.target) &&
      !searchBtn.contains(e.target) &&
      !mSearchBtn.contains(e.target)
    ) {
      closeSearchPanel()
    }
  })
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !searchPanel.classList.contains("hidden")) closeSearchPanel()
  })
  window.closeSearchPanel = closeSearchPanel

  setupSearch()
  refreshNotifBadge()
  refreshMsgBadge()
  setInterval(() => {
    refreshNotifBadge()
    refreshMsgBadge()
  }, 30000)
}

function setBadges(ids, count) {
  for (const id of ids) {
    const badge = document.getElementById(id)
    if (!badge) continue
    if (count > 0) {
      badge.textContent = count > 9 ? "9+" : count
      badge.classList.remove("hidden")
    } else {
      badge.classList.add("hidden")
    }
  }
}

async function refreshMsgBadge() {
  try {
    const { count } = await api("/api/messages/unread-count")
    setBadges(["msg-badge", "m-msg-badge"], count)
  } catch {}
}

async function refreshNotifBadge() {
  try {
    const { count } = await api("/api/users/notifications/unread-count")
    setBadges(["notif-badge", "m-notif-badge"], count)
  } catch {}
}

/* ============ Search panel (recent history + live tabbed results) ============ */

const SEARCH_ICONS = {
  hash: '<span class="search-symbol-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="4" y1="9" x2="20" y2="9"/><line x1="4" y1="15" x2="20" y2="15"/><line x1="10" y1="3" x2="8" y2="21"/><line x1="16" y1="3" x2="14" y2="21"/></svg></span>',
  pin: '<span class="search-symbol-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg></span>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
}

function formatPostCount(n) {
  if (n >= 1000000) return (n / 1000000).toFixed(1).replace(/\.0$/, "") + "M"
  if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, "") + "K"
  return String(n)
}

function setupSearch() {
  const input = document.getElementById("nav-search")
  const body = document.getElementById("search-body")
  const tabsEl = document.getElementById("search-tabs")
  const clearBtn = document.getElementById("nav-search-clear")
  if (!input || !body || !tabsEl) return

  let timer
  let activeTab = "top"
  let lastQuery = ""
  let requestSeq = 0

  const accountRowHtml = (u, opts = {}) => `
    <button class="search-row" data-type="account" data-id="${u.id}" data-username="${escapeHtml(u.username)}"${opts.historyId ? ` data-history-id="${opts.historyId}"` : ""}>
      ${avatarHtml(u, "sm")}
      <div class="search-row-text">
        <div class="search-row-title">${escapeHtml(u.username)}${u.follows_you ? '<span class="follows-you-tag">Follows you</span>' : ""}</div>
        <div class="search-row-sub">${escapeHtml(u.full_name || "")}</div>
      </div>
      ${opts.removable ? `<span class="search-row-remove" role="button" aria-label="Remove from recent">${SEARCH_ICONS.x}</span>` : ""}
    </button>`

  const tagRowHtml = (t, opts = {}) => `
    <button class="search-row" data-type="hashtag" data-tag="${escapeHtml(t.tag)}"${opts.historyId ? ` data-history-id="${opts.historyId}"` : ""}>
      ${SEARCH_ICONS.hash}
      <div class="search-row-text">
        <div class="search-row-title">#${escapeHtml(t.tag)}</div>
        <div class="search-row-sub">${t.post_count !== undefined ? formatPostCount(t.post_count) + (t.post_count === 1 ? " post" : " posts") : "Hashtag"}</div>
      </div>
      ${opts.removable ? `<span class="search-row-remove" role="button" aria-label="Remove from recent">${SEARCH_ICONS.x}</span>` : ""}
    </button>`

  const placeRowHtml = (p, opts = {}) => `
    <button class="search-row" data-type="place" data-place="${escapeHtml(p.name)}"${opts.historyId ? ` data-history-id="${opts.historyId}"` : ""}>
      ${SEARCH_ICONS.pin}
      <div class="search-row-text">
        <div class="search-row-title">${escapeHtml(p.name)}</div>
        <div class="search-row-sub">${p.post_count !== undefined ? formatPostCount(p.post_count) + (p.post_count === 1 ? " post" : " posts") : "Place"}</div>
      </div>
      ${opts.removable ? `<span class="search-row-remove" role="button" aria-label="Remove from recent">${SEARCH_ICONS.x}</span>` : ""}
    </button>`

  /* ----- recent history (shown when input is empty) ----- */
  async function loadRecent() {
    tabsEl.classList.add("hidden")
    body.innerHTML = '<div class="spinner"></div>'
    try {
      const { items } = await api("/api/search-history")
      if (items.length > 0) {
        body.innerHTML = `
          <div class="search-section-head"><span>Recent</span><button class="search-link-btn" id="search-clear-all">Clear all</button></div>
          ${items
            .map((it) => {
              if (it.query_type === "account")
                return accountRowHtml(
                  { id: it.target_id, username: it.username, full_name: it.full_name, avatar_url: it.avatar_url },
                  { removable: true, historyId: it.id },
                )
              if (it.query_type === "hashtag") return tagRowHtml({ tag: it.target_text }, { removable: true, historyId: it.id })
              return placeRowHtml({ name: it.target_text }, { removable: true, historyId: it.id })
            })
            .join("")}`
        document.getElementById("search-clear-all").addEventListener("click", async (e) => {
          e.stopPropagation()
          try {
            await api("/api/search-history", { method: "DELETE" })
            loadRecent()
          } catch {}
        })
        return
      }
      // No history — fall back to suggested accounts
      const { users } = await api("/api/users/suggestions").catch(() => ({ users: [] }))
      if (users && users.length > 0) {
        body.innerHTML =
          '<div class="search-section-head"><span>Suggested</span></div>' + users.map((u) => accountRowHtml(u)).join("")
      } else {
        body.innerHTML = '<div class="search-empty">No recent searches</div>'
      }
    } catch {
      body.innerHTML = '<div class="search-empty">No recent searches</div>'
    }
  }

  /* ----- live results (shown while typing) ----- */
  async function runSearch() {
    const q = lastQuery
    if (!q) return
    const seq = ++requestSeq
    tabsEl.classList.remove("hidden")
    try {
      const data = await api(`/api/search?q=${encodeURIComponent(q)}&type=${activeTab}`)
      if (seq !== requestSeq || input.value.trim() !== q) return // stale response
      const users = data.users || []
      const hashtags = data.hashtags || []
      const places = data.places || []
      if (users.length === 0 && hashtags.length === 0 && places.length === 0) {
        body.innerHTML = `<div class="search-empty">No results found for &ldquo;${escapeHtml(q)}&rdquo;</div>`
        return
      }
      body.innerHTML =
        users.map((u) => accountRowHtml(u)).join("") +
        hashtags.map((t) => tagRowHtml(t)).join("") +
        places.map((p) => placeRowHtml(p)).join("")
    } catch {
      if (seq === requestSeq) body.innerHTML = '<div class="search-empty">Search failed. Try again.</div>'
    }
  }

  /* ----- events ----- */
  input.addEventListener("input", () => {
    clearTimeout(timer)
    const q = input.value.trim()
    clearBtn.classList.toggle("hidden", q.length === 0)
    if (!q) {
      lastQuery = ""
      requestSeq++
      loadRecent()
      return
    }
    lastQuery = q
    timer = setTimeout(runSearch, 250)
  })

  clearBtn.addEventListener("click", (e) => {
    e.stopPropagation()
    input.value = ""
    clearBtn.classList.add("hidden")
    lastQuery = ""
    requestSeq++
    loadRecent()
    input.focus()
  })

  tabsEl.addEventListener("click", (e) => {
    const tab = e.target.closest(".search-tab")
    if (!tab) return
    e.stopPropagation()
    activeTab = tab.dataset.tab
    tabsEl.querySelectorAll(".search-tab").forEach((t) => {
      t.classList.toggle("active", t === tab)
      t.setAttribute("aria-selected", String(t === tab))
    })
    runSearch()
  })

  // Result clicks: record history, close panel, navigate
  body.addEventListener("click", async (e) => {
    const removeBtn = e.target.closest(".search-row-remove")
    if (removeBtn) {
      // Remove a single recent item without closing the panel
      e.stopPropagation()
      e.preventDefault()
      const row = removeBtn.closest(".search-row")
      const historyId = row?.dataset.historyId
      if (historyId) {
        row.remove()
        try {
          await api(`/api/search-history/${historyId}`, { method: "DELETE" })
        } catch {}
        if (!body.querySelector(".search-row")) loadRecent()
      }
      return
    }
    const row = e.target.closest(".search-row")
    if (!row) return
    e.stopPropagation()
    const type = row.dataset.type
    let payload
    let href
    if (type === "account") {
      payload = { queryType: "account", targetId: Number(row.dataset.id) }
      href = `/profile/${encodeURIComponent(row.dataset.username)}`
    } else if (type === "hashtag") {
      payload = { queryType: "hashtag", targetText: row.dataset.tag }
      href = `/hashtag/${encodeURIComponent(row.dataset.tag)}`
    } else {
      payload = { queryType: "place", targetText: row.dataset.place }
      href = `/location/${encodeURIComponent(row.dataset.place)}`
    }
    try {
      await api("/api/search-history", { method: "POST", body: JSON.stringify(payload) })
    } catch {}
    if (typeof window.closeSearchPanel === "function") window.closeSearchPanel()
    window.location.href = href
  })

  // Refresh recent list every time the panel is opened
  window.refreshSearchPanel = () => {
    if (!input.value.trim()) loadRecent()
  }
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
  if (e.key !== "Escape") return
  // Create-post wizard handles its own discard confirmation
  if (document.querySelector(".cp-modal")) {
    if (typeof cpHasContent === "function" && cpHasContent()) {
      if (typeof cpConfirmDiscard === "function") cpConfirmDiscard()
    } else if (typeof cpDestroy === "function") cpDestroy()
    return
  }
  closeModal()
})

/* Create post modal — implemented in create-post.js (multi-step wizard) */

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
