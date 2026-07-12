/* ============ Profile page: header, highlights, tabs, follow system, moderation ============ */

// Supports both /profile/:username and Instagram-style /:username URLs
const profileUsername = decodeURIComponent(
  window.location.pathname.split("/profile/")[1] || window.location.pathname.replace(/^\//, "") || "",
).toLowerCase()

/* ---------- icons ---------- */

const ICON_ATTRS = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'
const GRID_ICON = `<svg ${ICON_ATTRS}><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>`
const REELS_ICON = `<svg ${ICON_ATTRS}><rect x="2" y="3" width="20" height="18" rx="3"/><path d="M2 8h20"/><path d="m7 3 3 5"/><path d="m13 3 3 5"/><path d="m10.5 12.5 4 2.5-4 2.5z" fill="currentColor"/></svg>`
const SAVE_TAB_ICON = `<svg ${ICON_ATTRS}><path d="m19 21-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>`
const TAGGED_ICON = `<svg ${ICON_ATTRS}><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="12" cy="10" r="3"/><path d="M6.5 19c1-2.5 3-4 5.5-4s4.5 1.5 5.5 4"/></svg>`
const ARCHIVE_CLOCK_ICON = `<svg ${ICON_ATTRS} style="width:16px;height:16px"><circle cx="12" cy="12" r="10"/><polyline points="12 7 12 12 15.5 13.5"/></svg>`
const GEAR_ICON = `<svg ${ICON_ATTRS} style="width:16px;height:16px"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`
const LOCK_ICON = `<svg ${ICON_ATTRS} style="width:16px;height:16px;flex:none"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`
const PLAY_BADGE = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>`
const CAROUSEL_BADGE = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 3h11a2 2 0 0 1 2 2v11h-2V5H8V3zM5 7h11a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z"/></svg>`
const EYE_BADGE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>`

/* ---------- state ---------- */

let profileData = null // { profile, posts, highlights, locked }
let activeTab = "posts"

/* ---------- helpers ---------- */

function isVideoUrl(url) {
  return /\.(mp4|webm|mov)(\?|$)/i.test(url || "")
}

// Escape then turn @mentions and #hashtags into links (spec: clickable inline)
function linkifyBio(text) {
  return escapeHtml(text)
    .replace(/@([a-zA-Z0-9_.]{3,30})/g, '<a href="/profile/$1" style="color:var(--primary);font-weight:600">@$1</a>')
    .replace(/#([\p{L}\p{N}_]+)/gu, '<a href="/hashtag/$1" style="color:var(--primary);font-weight:600">#$1</a>')
}

function categoryLabel(accountType) {
  if (accountType === "business") return "Business"
  if (accountType === "creator" || accountType === "professional") return "Digital creator"
  return ""
}

// Keep raw counts on the element so we can update them live without re-parsing "12.4K"
function setStat(id, count) {
  const el = document.getElementById(id)
  if (!el) return
  el.dataset.raw = String(count)
  el.textContent = formatPostCount(Number(count) || 0)
}

function bumpStat(id, delta) {
  const el = document.getElementById(id)
  if (!el) return
  const raw = Math.max(0, (Number(el.dataset.raw) || 0) + delta)
  el.dataset.raw = String(raw)
  el.textContent = formatPostCount(raw)
}

/* ---------- page load ---------- */

async function loadProfile() {
  const container = document.getElementById("profile-container")
  try {
    const data = await api("/api/users/" + encodeURIComponent(profileUsername))
    profileData = data
    const { profile, posts, highlights, locked } = data
    document.title = profile.username + " - VibeGram"
    const isMe = profile.id === currentUser.id
    const category = categoryLabel(profile.account_type)

    let actions
    if (isMe) {
      actions = `
        <button class="btn btn-outline btn-sm" id="edit-profile-btn">Edit profile</button>
        <button class="btn btn-outline btn-sm" id="archive-btn" aria-label="View archive" title="View archive">${ARCHIVE_CLOCK_ICON}</button>
        ${profile.account_type === "professional" ? '<a class="btn btn-outline btn-sm" href="/insights">Insights</a>' : ""}
        <a class="btn btn-outline btn-sm" href="/settings" aria-label="Settings" title="Settings">${GEAR_ICON}</a>`
    } else {
      const fLabel = profile.followed_by_me ? "Following" : profile.requested_by_me ? "Requested" : "Follow"
      // Private + not followed: view-only header — Follow button only, no Message (per spec)
      const canMessage = !profile.is_private || profile.followed_by_me
      actions = `
        <button class="btn ${profile.followed_by_me || profile.requested_by_me ? "btn-outline" : "btn-primary"} btn-sm" id="follow-btn">${fLabel}</button>
        ${canMessage ? '<button class="btn btn-outline btn-sm" id="message-btn">Message</button>' : ""}
        <button class="btn btn-outline btn-sm" id="more-btn" aria-label="More options">···</button>`
    }

    container.innerHTML = `
      <header class="profile-header anim-fade-up">
        <div class="avatar-ring" id="pf-avatar">${avatarHtml(profile, "lg")}</div>
        <div class="profile-info">
          <div class="profile-username-row">
            <h1 class="profile-username">${escapeHtml(profile.username)}</h1>
            ${profile.is_private ? `<span aria-label="Private account" title="Private account" style="color:var(--muted);display:inline-flex">${LOCK_ICON}</span>` : ""}
            ${profile.is_admin ? '<span class="admin-chip">ADMIN</span>' : ""}
            ${actions}
          </div>
          <div class="profile-stats">
            <button class="stat stat-btn" id="posts-stat-btn"><b id="stat-posts"></b> posts</button>
            <button class="stat stat-btn" id="followers-btn"><b id="stat-followers"></b> followers</button>
            <button class="stat stat-btn" id="following-btn"><b id="stat-following"></b> following</button>
          </div>
          ${profile.full_name ? `<div class="profile-fullname">${escapeHtml(profile.full_name)}</div>` : ""}
          ${profile.bio ? `<p class="profile-bio">${linkifyBio(profile.bio)}</p>` : ""}
          ${profile.website ? `<a class="profile-bio" style="color:var(--primary);font-weight:600" href="${escapeHtml(profile.website)}" target="_blank" rel="noopener noreferrer">${escapeHtml(profile.website.replace(/^https?:\/\//, ""))}</a>` : ""}
          ${category ? `<div style="font-size:13px;color:var(--muted);margin-top:2px">${escapeHtml(category)}</div>` : ""}
        </div>
      </header>
      <div id="pf-highlights"></div>
      <div id="pf-tabs"></div>
      <section class="profile-grid anim-fade-up" id="posts-grid"></section>`

    setStat("stat-posts", profile.post_count)
    setStat("stat-followers", profile.follower_count)
    setStat("stat-following", profile.following_count)

    wireAvatarStoryRing(profile)
    document.getElementById("posts-stat-btn").addEventListener("click", () => {
      document.getElementById("posts-grid").scrollIntoView({ behavior: "smooth", block: "start" })
    })
    document.getElementById("followers-btn").addEventListener("click", () => openUserListModal("Followers", profile, isMe))
    document.getElementById("following-btn").addEventListener("click", () => openUserListModal("Following", profile, isMe))

    if (isMe) {
      document.getElementById("edit-profile-btn").addEventListener("click", () => openEditProfileModal(profile))
      document.getElementById("archive-btn").addEventListener("click", () => openArchiveView())
    } else {
      document.getElementById("follow-btn").addEventListener("click", (e) => toggleFollow(e.currentTarget, profile))
      document.getElementById("message-btn")?.addEventListener("click", async () => {
        try {
          const { conversationId } = await api("/api/messages/conversations", {
            method: "POST",
            body: JSON.stringify({ username: profile.username }),
          })
          window.location.href = `/messages?c=${conversationId}`
        } catch (err) {
          toast(err.message, true)
        }
      })
      document.getElementById("more-btn").addEventListener("click", () => openMoreMenu(profile))
    }

    // Private account, not followed: header only — no highlights, no tab bar, no grid (per spec)
    if (locked) {
      document.getElementById("posts-grid").innerHTML = `
        <div class="empty-state" style="grid-column:1/-1">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
          <h3>This Account is Private</h3>
          <p>Follow ${escapeHtml(profile.username)} to see their photos and posts.</p>
        </div>`
      return
    }

    renderHighlights(highlights || [], isMe)
    renderTabs(isMe, posts)
  } catch (err) {
    container.innerHTML = `
      <div class="card empty-state anim-fade-up">
        <h3>${err.status === 404 ? "User not found" : "Could not load profile"}</h3>
        <p>${escapeHtml(err.message)}</p>
        <a href="/" class="btn btn-primary" style="margin-top:16px">Back to feed</a>
      </div>`
  }
}

function wireAvatarStoryRing(profile) {
  const isMe = profile.id === currentUser.id
  api(`/api/stories/user/${encodeURIComponent(profile.username)}`)
    .then(({ stories }) => {
      const wrap = document.getElementById("pf-avatar")
      if (!wrap) return
      const hasStory = stories && stories.length > 0
      if (hasStory) {
        wrap.classList.add("has-story")
        wrap.style.cursor = "pointer"
        wrap.setAttribute("role", "button")
        wrap.setAttribute("aria-label", `View ${profile.username}'s story`)
        wrap.addEventListener("click", (e) => {
          if (e.target.classList.contains("pf-story-add")) return
          openStoryViewer(profile.username)
        })
      }
      // Own profile: "+" badge — no active story? clicking anywhere opens the creator too
      if (isMe) {
        const badge = document.createElement("button")
        badge.className = "pf-story-add"
        badge.setAttribute("aria-label", "Create a story")
        badge.textContent = "+"
        badge.addEventListener("click", (e) => {
          e.stopPropagation()
          openStoryCreator(() => wireAvatarStoryRing(profile))
        })
        wrap.style.position = "relative"
        wrap.appendChild(badge)
        if (!hasStory) {
          wrap.style.cursor = "pointer"
          wrap.addEventListener("click", () => openStoryCreator(() => wireAvatarStoryRing(profile)))
        }
      }
    })
    .catch(() => {})
}

/* ---------- highlights ---------- */

function renderHighlights(highlights, isMe) {
  const el = document.getElementById("pf-highlights")
  if (highlights.length === 0 && !isMe) {
    el.innerHTML = ""
    return
  }
  const newTile = isMe
    ? `
      <button class="story-bubble" id="hl-new" aria-label="Create a new highlight">
        <span class="story-ring story-ring-empty">
          <span class="avatar avatar-story avatar-fallback" style="font-size:28px;font-weight:300;background:var(--surface);color:var(--muted)">+</span>
        </span>
        <span class="story-name">New</span>
      </button>`
    : ""
  el.innerHTML = `
    <div class="stories-bar anim-fade-up" style="margin-bottom:8px">
      ${newTile}
      ${highlights
        .map(
          (h) => `
        <button class="story-bubble" data-highlight="${h.id}" aria-label="Highlight: ${escapeHtml(h.title)}">
          <span class="story-ring story-ring-empty">
            ${h.cover_url ? `<img src="${escapeHtml(h.cover_url)}" alt="" class="avatar avatar-story" />` : `<span class="avatar avatar-story avatar-fallback">${escapeHtml((h.title[0] || "H").toUpperCase())}</span>`}
          </span>
          <span class="story-name">${escapeHtml(h.title.slice(0, 10))}</span>
        </button>`,
        )
        .join("")}
    </div>`
  el.querySelector("#hl-new")?.addEventListener("click", openNewHighlightFlow)
  el.querySelectorAll("[data-highlight]").forEach((btn) => {
    btn.addEventListener("click", () => openHighlightViewer(Number(btn.dataset.highlight), isMe))
  })
}

// "New" highlight flow: pick from your current stories, then name it
async function openNewHighlightFlow() {
  let stories = []
  try {
    const data = await api(`/api/stories/user/${encodeURIComponent(currentUser.username)}`)
    stories = data.stories || []
  } catch {
    /* fall through to empty state */
  }
  if (stories.length === 0) {
    toast("You have no active stories to add. Create a story first.", true)
    return
  }
  const modal = openModal(
    "New highlight",
    `
    <p style="font-size:13px;color:var(--muted);margin-bottom:10px">Select stories to bundle into a highlight.</p>
    <div id="hl-pick" style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;max-height:280px;overflow-y:auto">
      ${stories
        .map(
          (s) => `
        <button type="button" class="hl-pick-item" data-story="${s.id}" aria-pressed="false"
          style="position:relative;aspect-ratio:9/14;border:2px solid var(--border);border-radius:8px;overflow:hidden;padding:0;cursor:pointer;background:${escapeHtml(s.bg_color || "#111")}">
          ${s.image_url ? `<img src="${escapeHtml(s.image_url)}" alt="" style="width:100%;height:100%;object-fit:cover" />` : `<span style="color:#fff;font-size:11px;padding:4px;display:block">${escapeHtml((s.text_overlay || "Story").slice(0, 30))}</span>`}
          <span class="hl-check" style="position:absolute;top:4px;right:4px;width:18px;height:18px;border-radius:50%;background:var(--surface);border:1.5px solid var(--border)"></span>
        </button>`,
        )
        .join("")}
    </div>
    <input type="text" id="hl-title" maxlength="15" placeholder="Highlight name" class="input"
      style="width:100%;margin-top:12px;padding:10px 12px;border:1px solid var(--border);border-radius:8px;background:var(--surface);color:inherit;font-size:14px" />
    <button class="btn btn-primary btn-full" id="hl-create" style="margin-top:12px" disabled>Create highlight</button>`,
  )
  const selected = new Set()
  const createBtn = modal.querySelector("#hl-create")
  const titleInput = modal.querySelector("#hl-title")
  const syncBtn = () => {
    createBtn.disabled = selected.size === 0 || !titleInput.value.trim()
  }
  modal.querySelectorAll(".hl-pick-item").forEach((item) => {
    item.addEventListener("click", () => {
      const id = Number(item.dataset.story)
      const on = !selected.has(id)
      if (on) selected.add(id)
      else selected.delete(id)
      item.setAttribute("aria-pressed", String(on))
      item.style.borderColor = on ? "var(--primary)" : "var(--border)"
      item.querySelector(".hl-check").style.background = on ? "var(--primary)" : "var(--surface)"
      syncBtn()
    })
  })
  titleInput.addEventListener("input", syncBtn)
  createBtn.addEventListener("click", async () => {
    const title = titleInput.value.trim()
    if (!title || selected.size === 0) return
    createBtn.disabled = true
    createBtn.textContent = "Creating..."
    try {
      const ids = [...selected]
      // First story creates the highlight (its image becomes the cover), the rest append
      const { highlightId } = await api("/api/stories/highlights", {
        method: "POST",
        body: JSON.stringify({ title, storyId: ids[0] }),
      })
      for (const sid of ids.slice(1)) {
        await api("/api/stories/highlights", { method: "POST", body: JSON.stringify({ highlightId, storyId: sid }) })
      }
      closeModal()
      toast("Highlight created")
      loadProfile()
    } catch (err) {
      toast(err.message, true)
      createBtn.disabled = false
      createBtn.textContent = "Create highlight"
    }
  })
}

async function openHighlightViewer(highlightId, isMe) {
  try {
    const { highlights } = await api(`/api/stories/highlights/${encodeURIComponent(profileUsername)}`)
    const h = (highlights || []).find((x) => x.id === highlightId)
    if (!h || !h.items.length) return toast("This highlight is empty", true)
    let idx = 0
    const modal = openModal(
      h.title,
      `
      <div id="hl-slide"></div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:12px">
        <button class="btn btn-outline btn-sm" id="hl-prev">Prev</button>
        <span id="hl-count" style="font-size:13px;color:var(--muted)"></span>
        <button class="btn btn-outline btn-sm" id="hl-next">Next</button>
      </div>
      ${isMe ? '<button class="btn btn-outline btn-full" id="hl-delete" style="margin-top:12px;color:var(--danger)">Delete highlight</button>' : ""}`,
    )
    const render = () => {
      const item = h.items[idx]
      modal.querySelector("#hl-slide").innerHTML = `
        <div class="story-slide" style="background:${escapeHtml(item.bg_color || "#111")};border-radius:12px;min-height:320px;display:flex;align-items:center;justify-content:center;overflow:hidden">
          ${item.image_url ? `<img src="${escapeHtml(item.image_url)}" alt="Highlight" style="max-width:100%;max-height:420px;object-fit:contain" />` : ""}
          ${item.text_overlay ? `<p style="color:#fff;font-size:20px;font-weight:700;padding:24px;text-align:center">${escapeHtml(item.text_overlay)}</p>` : ""}
        </div>`
      modal.querySelector("#hl-count").textContent = `${idx + 1} / ${h.items.length}`
    }
    modal.querySelector("#hl-prev").addEventListener("click", () => { idx = (idx - 1 + h.items.length) % h.items.length; render() })
    modal.querySelector("#hl-next").addEventListener("click", () => { idx = (idx + 1) % h.items.length; render() })
    modal.querySelector("#hl-delete")?.addEventListener("click", async () => {
      if (!confirm("Delete this highlight?")) return
      try {
        await api(`/api/stories/highlights/${highlightId}`, { method: "DELETE" })
        closeModal()
        toast("Highlight deleted")
        loadProfile()
      } catch (err) {
        toast(err.message, true)
      }
    })
    render()
  } catch (err) {
    toast(err.message, true)
  }
}

/* ---------- tabs + grid ---------- */

function renderTabs(isMe, posts) {
  const tabsEl = document.getElementById("pf-tabs")
  // Icon-only tabs. Saved is only ever visible on your own profile (per spec).
  const tabs = [
    { key: "posts", icon: GRID_ICON, label: "Posts" },
    { key: "reels", icon: REELS_ICON, label: "Reels" },
    ...(isMe ? [{ key: "saved", icon: SAVE_TAB_ICON, label: "Saved" }] : []),
    { key: "tagged", icon: TAGGED_ICON, label: "Tagged" },
  ]
  tabsEl.innerHTML = `
    <div class="profile-tabs" role="tablist">
      ${tabs
        .map(
          (t) => `
        <button class="profile-tab${t.key === "posts" ? " active" : ""}" data-tab="${t.key}" role="tab"
          aria-selected="${String(t.key === "posts")}" aria-label="${t.label}" title="${t.label}">${t.icon}</button>`,
        )
        .join("")}
    </div>`
  tabsEl.querySelectorAll(".profile-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      tabsEl.querySelectorAll(".profile-tab").forEach((t) => {
        t.classList.toggle("active", t === tab)
        t.setAttribute("aria-selected", String(t === tab))
      })
      loadTab(tab.dataset.tab)
    })
  })
  activeTab = "posts"
  renderGrid(posts, { title: "No Posts Yet", msg: isMe ? "Share your first moment!" : "" })
}

async function loadTab(tab) {
  activeTab = tab
  const grid = document.getElementById("posts-grid")
  grid.innerHTML = '<div class="spinner" style="grid-column:1/-1"></div>'
  try {
    if (tab === "posts") {
      const data = await api("/api/users/" + encodeURIComponent(profileUsername))
      profileData = data
      renderGrid(data.posts, { title: "No Posts Yet", msg: "" })
    } else if (tab === "reels") {
      const { posts } = await api(`/api/users/${encodeURIComponent(profileUsername)}/reels`)
      renderGrid(posts, { title: "No Reels Yet", msg: "" }, { reels: true })
    } else if (tab === "saved") {
      const { posts } = await api("/api/posts/saved")
      renderGrid(posts, { title: "No Saved Posts", msg: "Tap the bookmark icon on any post to save it." })
    } else {
      const { posts } = await api(`/api/users/${encodeURIComponent(profileUsername)}/tagged`)
      renderGrid(posts, { title: "No Photos", msg: "Photos in which this user is tagged will appear here." })
    }
  } catch (err) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1"><p>${escapeHtml(err.message)}</p></div>`
  }
}

function tileMediaHtml(p) {
  const video = p.is_video || isVideoUrl(p.image_url)
  if (video && p.image_url) {
    return `<video src="${escapeHtml(p.image_url)}" muted playsinline preload="metadata" style="width:100%;height:100%;object-fit:cover"></video>`
  }
  if (p.image_url) {
    return `<img src="${escapeHtml(p.image_url)}" alt="Post" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'grid-post-text',textContent:'Media unavailable'}))" />`
  }
  return `<div class="grid-post-text">${escapeHtml((p.caption || "Post").slice(0, 120))}</div>`
}

function tileBadgeHtml(p) {
  const video = p.is_video || isVideoUrl(p.image_url)
  const carousel = (p.image_count || (p.images ? p.images.length : 0)) > 1
  if (video) return `<span class="tile-badge" aria-hidden="true">${PLAY_BADGE}</span>`
  if (carousel) return `<span class="tile-badge" aria-hidden="true">${CAROUSEL_BADGE}</span>`
  return ""
}

function renderGrid(posts, empty, opts = {}) {
  const grid = document.getElementById("posts-grid")
  if (!posts || posts.length === 0) {
    grid.innerHTML = `
      <div class="empty-state" style="grid-column:1/-1">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>
        <h3>${escapeHtml(empty.title || "Nothing here yet")}</h3>
        ${empty.msg ? `<p>${escapeHtml(empty.msg)}</p>` : ""}
      </div>`
    return
  }
  grid.innerHTML = posts
    .map(
      (p) => `
    <button class="grid-post" data-post="${p.id}" aria-label="Open post" style="border:none;padding:0;cursor:pointer;background:var(--surface-2)">
      ${tileMediaHtml(p)}
      ${tileBadgeHtml(p)}
      ${opts.reels ? `<span class="tile-views" aria-label="${p.view_count || 0} views">${EYE_BADGE}${formatPostCount(p.view_count || 0)}</span>` : ""}
      <div class="overlay">
        <span><svg viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>${formatPostCount(p.like_count || 0)}</span>
        <span><svg viewBox="0 0 24 24"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>${formatPostCount(p.comment_count || 0)}</span>
      </div>
    </button>`,
    )
    .join("")
  grid.querySelectorAll("[data-post]").forEach((tile) => {
    tile.addEventListener("click", () => {
      if (opts.reels) {
        window.location.href = `/reels/${tile.dataset.post}`
      } else {
        openPostModal(Number(tile.dataset.post))
      }
    })
  })
}

/* ---------- archive (own profile, accessed from header clock icon) ---------- */

async function openArchiveView() {
  const grid = document.getElementById("posts-grid")
  const tabsEl = document.getElementById("pf-tabs")
  tabsEl.querySelectorAll(".profile-tab").forEach((t) => {
    t.classList.remove("active")
    t.setAttribute("aria-selected", "false")
  })
  grid.innerHTML = '<div class="spinner" style="grid-column:1/-1"></div>'
  try {
    const { posts } = await api("/api/posts/archived")
    if (!posts || posts.length === 0) {
      grid.innerHTML = `
        <div class="empty-state" style="grid-column:1/-1">
          ${ARCHIVE_CLOCK_ICON.replace('style="width:16px;height:16px"', "")}
          <h3>Archive is empty</h3>
          <p>Archived posts are hidden from everyone but you.</p>
          <button class="btn btn-outline" id="archive-back" style="margin-top:12px">Back to posts</button>
        </div>`
      grid.querySelector("#archive-back").addEventListener("click", () => loadTab("posts"))
      return
    }
    grid.innerHTML =
      `
      <div style="grid-column:1/-1;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 0">
        <span style="font-weight:700;font-size:14px;display:inline-flex;align-items:center;gap:6px">${ARCHIVE_CLOCK_ICON} Archive</span>
        <button class="btn btn-outline btn-sm" id="archive-back">Back to posts</button>
      </div>` +
      posts
        .map(
          (p) => `
      <div class="grid-post" data-post="${p.id}" role="button" tabindex="0" aria-label="Open archived post" style="cursor:pointer;background:var(--surface-2)">
        ${tileMediaHtml(p)}
        ${tileBadgeHtml(p)}
        <button class="unarchive-btn" data-unarchive="${p.id}" aria-label="Unarchive post">Unarchive</button>
      </div>`,
        )
        .join("")
    grid.querySelector("#archive-back").addEventListener("click", () => loadTab("posts"))
    grid.querySelectorAll("[data-post]").forEach((tile) => {
      const open = () => openPostModal(Number(tile.dataset.post))
      tile.addEventListener("click", (e) => {
        if (e.target.closest("[data-unarchive]")) return
        open()
      })
      tile.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault()
          open()
        }
      })
    })
    grid.querySelectorAll("[data-unarchive]").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation()
        btn.disabled = true
        try {
          await api(`/api/posts/${btn.dataset.unarchive}/archive`, { method: "PUT" })
          toast("Post unarchived")
          bumpStat("stat-posts", 1)
          btn.closest(".grid-post").remove()
          if (!grid.querySelector("[data-unarchive]")) openArchiveView()
        } catch (err) {
          toast(err.message, true)
          btn.disabled = false
        }
      })
    })
  } catch (err) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1"><p>${escapeHtml(err.message)}</p></div>`
  }
}

async function openPostModal(postId) {
  try {
    const { post } = await api(`/api/posts/${postId}`)
    const modal = openModal("Post", `<div id="pf-post-wrap">${postCardHtml(post)}</div>`)
    const card = modal.querySelector(".post-card")
    if (card)
      wirePostCard(card, {
        onRemoved: () => {
          closeModal()
          loadProfile()
        },
      })
  } catch (err) {
    toast(err.message, true)
  }
}

/* ---------- follow / moderation ---------- */

async function toggleFollow(btn, profile) {
  // Unfollow requires confirmation (per spec: "Following" changes to unfollow confirm on click)
  if (profile.followed_by_me && !confirm(`Unfollow @${profile.username}?`)) return
  btn.disabled = true
  try {
    const { following, requested, followerCount } = await api(`/api/users/${encodeURIComponent(profile.username)}/follow`, { method: "POST" })
    const wasFollowing = profile.followed_by_me
    profile.followed_by_me = following
    profile.requested_by_me = requested
    btn.textContent = following ? "Following" : requested ? "Requested" : "Follow"
    btn.classList.toggle("btn-primary", !following && !requested)
    btn.classList.toggle("btn-outline", following || requested)
    setStat("stat-followers", followerCount)
    if (requested) toast("Follow request sent")
    // Gaining/losing access to a private profile changes what we can render — reload
    if (profile.is_private && wasFollowing !== following) loadProfile()
  } catch (err) {
    toast(err.message, true)
  } finally {
    btn.disabled = false
  }
}

function openMoreMenu(profile) {
  const modal = openModal(
    "Options",
    `
    <div style="display:flex;flex-direction:column;gap:4px">
      <button class="btn btn-outline btn-full" id="opt-share">Share profile (copy link)</button>
      <button class="btn btn-outline btn-full" id="opt-mute">${profile.muted_by_me ? "Unmute" : "Mute"} @${escapeHtml(profile.username)}</button>
      <button class="btn btn-outline btn-full" id="opt-cf">${profile.close_friend ? "Remove from" : "Add to"} close friends</button>
      <button class="btn btn-outline btn-full" id="opt-report">Report user</button>
      <button class="btn btn-outline btn-full" id="opt-block" style="color:var(--danger)">${profile.blocked_by_me ? "Unblock" : "Block"} @${escapeHtml(profile.username)}</button>
    </div>`,
  )
  modal.querySelector("#opt-share").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/profile/${profile.username}`)
      closeModal()
      toast("Profile link copied")
    } catch {
      toast("Could not copy link", true)
    }
  })
  modal.querySelector("#opt-mute").addEventListener("click", async () => {
    try {
      const { muted } = await api(`/api/users/${encodeURIComponent(profile.username)}/mute`, { method: "POST" })
      profile.muted_by_me = muted
      closeModal()
      toast(muted ? `Muted @${profile.username} — their posts won't appear in your feed` : `Unmuted @${profile.username}`)
    } catch (err) {
      toast(err.message, true)
    }
  })
  modal.querySelector("#opt-cf").addEventListener("click", async () => {
    try {
      const { closeFriend } = await api(`/api/users/${encodeURIComponent(profile.username)}/close-friend`, { method: "POST" })
      profile.close_friend = closeFriend
      closeModal()
      toast(closeFriend ? "Added to close friends" : "Removed from close friends")
    } catch (err) {
      toast(err.message, true)
    }
  })
  modal.querySelector("#opt-report").addEventListener("click", () => {
    closeModal()
    openReportModal("user", profile.id)
  })
  modal.querySelector("#opt-block").addEventListener("click", async () => {
    const verb = profile.blocked_by_me ? "Unblock" : "Block"
    if (!confirm(`${verb} @${profile.username}?${profile.blocked_by_me ? "" : " They won't be able to see your profile, posts, or message you."}`)) return
    try {
      const { blocked } = await api(`/api/users/${encodeURIComponent(profile.username)}/block`, { method: "POST" })
      closeModal()
      toast(blocked ? `Blocked @${profile.username}` : `Unblocked @${profile.username}`)
      loadProfile()
    } catch (err) {
      toast(err.message, true)
    }
  })
}

/* ---------- followers / following modal ---------- */

function openUserListModal(title, profile, isOwnProfile) {
  const kind = title.toLowerCase() // "followers" | "following"
  const modal = openModal(title, '<div class="spinner"></div>')
  api(`/api/users/${encodeURIComponent(profile.username)}/${kind}`)
    .then(({ users }) => {
      const body = modal.querySelector(".modal-body")
      body.innerHTML = `
        <input type="search" id="ul-search" placeholder="Search" aria-label="Search ${kind}"
          style="width:100%;margin-bottom:10px;padding:9px 12px;border:1px solid var(--border);border-radius:8px;background:var(--surface-2);color:inherit;font-size:14px" />
        <div id="ul-list" style="max-height:340px;overflow-y:auto"></div>`
      const list = body.querySelector("#ul-list")

      const renderRows = (rows) => {
        if (rows.length === 0) {
          list.innerHTML = `<div class="empty-state"><h3>Nothing here yet</h3></div>`
          return
        }
        list.innerHTML = rows
          .map((u) => {
            let action = ""
            if (u.id !== currentUser.id) {
              if (isOwnProfile && kind === "followers") {
                // Own followers list: Remove that follower (per spec)
                action = `<button class="btn btn-outline btn-sm" data-remove="${escapeHtml(u.username)}">Remove</button>`
              } else {
                // Everywhere else: button reflects MY relationship with the listed user
                action = `<button class="btn ${u.followed_by_me ? "btn-outline" : "btn-primary"} btn-sm" data-follow="${escapeHtml(u.username)}" data-following="${u.followed_by_me ? "1" : "0"}">${u.followed_by_me ? "Following" : "Follow"}</button>`
              }
            }
            return `
          <div class="comment-row" data-row="${escapeHtml(u.username)}" data-name="${escapeHtml((u.username + " " + (u.full_name || "")).toLowerCase())}" style="padding:10px 0;display:flex;align-items:center;gap:12px">
            <a href="/profile/${escapeHtml(u.username)}" style="display:flex;align-items:center;gap:12px;flex:1;min-width:0">
              ${avatarHtml(u, "md")}
              <div style="min-width:0">
                <div class="username">${escapeHtml(u.username)}</div>
                <div style="font-size:13px;color:var(--muted)" class="truncate">${escapeHtml(u.full_name || "")}</div>
              </div>
            </a>
            ${action}
          </div>`
          })
          .join("")
        wireRowActions()
      }

      const wireRowActions = () => {
        // Remove a follower (own Followers modal) — confirms, then updates the stat live
        list.querySelectorAll("[data-remove]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            const uname = btn.dataset.remove
            if (!confirm(`Remove @${uname} from your followers? They won't be notified.`)) return
            btn.disabled = true
            try {
              const { followerCount } = await api(`/api/users/me/followers/${encodeURIComponent(uname)}`, { method: "DELETE" })
              list.querySelector(`[data-row="${CSS.escape(uname)}"]`)?.remove()
              setStat("stat-followers", followerCount)
              toast(`Removed @${uname}`)
              if (!list.querySelector("[data-row]")) renderRows([])
            } catch (err) {
              toast(err.message, true)
              btn.disabled = false
            }
          })
        })
        // Follow / unfollow a listed user
        list.querySelectorAll("[data-follow]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            const uname = btn.dataset.follow
            const isFollowing = btn.dataset.following === "1"
            if (isFollowing && !confirm(`Unfollow @${uname}?`)) return
            btn.disabled = true
            try {
              const { following, requested } = await api(`/api/users/${encodeURIComponent(uname)}/follow`, { method: "POST" })
              btn.textContent = following ? "Following" : requested ? "Requested" : "Follow"
              btn.dataset.following = following ? "1" : "0"
              btn.classList.toggle("btn-primary", !following && !requested)
              btn.classList.toggle("btn-outline", following || requested)
              // Keep the profile stats behind the modal in sync (per spec)
              if (isOwnProfile && kind === "following" && isFollowing && !following) bumpStat("stat-following", -1)
              if (isOwnProfile && kind === "following" && !isFollowing && following) bumpStat("stat-following", 1)
            } catch (err) {
              toast(err.message, true)
            } finally {
              btn.disabled = false
            }
          })
        })
      }

      renderRows(users)

      // Client-side search filter as the user types
      body.querySelector("#ul-search").addEventListener("input", (e) => {
        const q = e.target.value.trim().toLowerCase()
        list.querySelectorAll("[data-row]").forEach((row) => {
          row.style.display = !q || row.dataset.name.includes(q) ? "" : "none"
        })
      })
    })
    .catch((err) => {
      const body = modal.querySelector(".modal-body")
      body.innerHTML = `<div class="empty-state"><p>${escapeHtml(err.message)}</p></div>`
    })
}

/* ---------- edit profile ----------
   The full edit-profile form lives on the Settings page (/settings#profile). */

function openEditProfileModal() {
  window.location.href = "/settings#profile"
}

/* Init */
;(async () => {
  const user = await requireSession()
  if (!user) return
  renderNavbar(user)
  loadProfile()
})()
