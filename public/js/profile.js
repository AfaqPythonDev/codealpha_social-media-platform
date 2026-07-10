/* ============ Profile page: header, highlights, tabs, follow system, moderation ============ */

const profileUsername = decodeURIComponent(window.location.pathname.split("/profile/")[1] || "").toLowerCase()

const GRID_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:14px;height:14px"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>'
const SAVE_TAB_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:14px;height:14px"><path d="m19 21-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>'
const ARCHIVE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:14px;height:14px"><rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><line x1="10" y1="12" x2="14" y2="12"/></svg>'

async function loadProfile() {
  const container = document.getElementById("profile-container")
  try {
    const { profile, posts, highlights, locked } = await api("/api/users/" + encodeURIComponent(profileUsername))
    document.title = profile.username + " - VibeGram"
    const isMe = profile.id === currentUser.id

    let actions
    if (isMe) {
      actions = `
        <button class="btn btn-outline btn-sm" id="edit-profile-btn">Edit profile</button>
        ${profile.account_type === "professional" ? '<a class="btn btn-outline btn-sm" href="/insights">Insights</a>' : ""}
        <a class="btn btn-outline btn-sm" href="/settings" aria-label="Settings">Settings</a>`
    } else {
      const fLabel = profile.followed_by_me ? "Following" : profile.requested_by_me ? "Requested" : "Follow"
      actions = `
        <button class="btn ${profile.followed_by_me || profile.requested_by_me ? "btn-outline" : "btn-primary"} btn-sm" id="follow-btn">${fLabel}</button>
        <button class="btn btn-outline btn-sm" id="message-btn">Message</button>
        <button class="btn btn-outline btn-sm" id="more-btn" aria-label="More options">···</button>`
    }

    container.innerHTML = `
      <header class="profile-header anim-fade-up">
        <div class="avatar-ring" id="pf-avatar">${avatarHtml(profile, "lg")}</div>
        <div class="profile-info">
          <div class="profile-username-row">
            <h1 class="profile-username">${escapeHtml(profile.username)}</h1>
            ${profile.is_admin ? '<span class="admin-chip">ADMIN</span>' : ""}
            ${profile.is_private ? '<span class="admin-chip" style="background:var(--surface-2);color:var(--muted)">PRIVATE</span>' : ""}
            ${actions}
          </div>
          <div class="profile-stats">
            <span class="stat"><b id="stat-posts">${profile.post_count}</b> posts</span>
            <button class="stat" id="followers-btn" style="background:none;border:none;font-size:14px;color:inherit;padding:0;cursor:pointer"><b id="stat-followers">${profile.follower_count}</b> followers</button>
            <button class="stat" id="following-btn" style="background:none;border:none;font-size:14px;color:inherit;padding:0;cursor:pointer"><b>${profile.following_count}</b> following</button>
          </div>
          ${profile.full_name ? `<div class="profile-fullname">${escapeHtml(profile.full_name)}</div>` : ""}
          ${profile.bio ? `<p class="profile-bio">${escapeHtml(profile.bio)}</p>` : ""}
          ${profile.website ? `<a class="profile-bio" style="color:var(--primary);font-weight:600" href="${escapeHtml(profile.website)}" target="_blank" rel="noopener noreferrer">${escapeHtml(profile.website.replace(/^https?:\/\//, ""))}</a>` : ""}
        </div>
      </header>
      <div id="pf-highlights"></div>
      <div id="pf-tabs"></div>
      <section class="profile-grid anim-fade-up" id="posts-grid"></section>`

    wireAvatarStoryRing(profile)
    document.getElementById("followers-btn").addEventListener("click", () => openUserListModal("Followers", `/api/users/${encodeURIComponent(profile.username)}/followers`))
    document.getElementById("following-btn").addEventListener("click", () => openUserListModal("Following", `/api/users/${encodeURIComponent(profile.username)}/following`))

    if (isMe) {
      document.getElementById("edit-profile-btn").addEventListener("click", () => openEditProfileModal(profile))
    } else {
      document.getElementById("follow-btn").addEventListener("click", (e) => toggleFollow(e.currentTarget, profile))
      document.getElementById("message-btn").addEventListener("click", async () => {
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

    if (locked) {
      document.getElementById("posts-grid").innerHTML = `
        <div class="empty-state" style="grid-column:1/-1">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
          <h3>This account is private</h3>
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
  api(`/api/stories/user/${encodeURIComponent(profile.username)}`)
    .then(({ stories }) => {
      if (!stories || stories.length === 0) return
      const wrap = document.getElementById("pf-avatar")
      if (!wrap) return
      wrap.classList.add("has-story")
      wrap.style.cursor = "pointer"
      wrap.setAttribute("role", "button")
      wrap.setAttribute("aria-label", `View ${profile.username}'s story`)
      wrap.addEventListener("click", () => openStoryViewer(profile.username))
    })
    .catch(() => {})
}

/* ---------- highlights ---------- */

function renderHighlights(highlights, isMe) {
  const el = document.getElementById("pf-highlights")
  if (highlights.length === 0) return
  el.innerHTML = `
    <div class="stories-bar anim-fade-up" style="margin-bottom:8px">
      ${highlights
        .map(
          (h) => `
        <button class="story-bubble" data-highlight="${h.id}" aria-label="Highlight: ${escapeHtml(h.title)}">
          <span class="story-ring story-ring-empty">
            ${h.cover_url ? `<img src="${escapeHtml(h.cover_url)}" alt="" class="avatar avatar-story" />` : `<span class="avatar avatar-story avatar-fallback">${escapeHtml((h.title[0] || "H").toUpperCase())}</span>`}
          </span>
          <span class="story-name">${escapeHtml(h.title)}</span>
        </button>`,
        )
        .join("")}
    </div>`
  el.querySelectorAll("[data-highlight]").forEach((btn) => {
    btn.addEventListener("click", () => openHighlightViewer(Number(btn.dataset.highlight), isMe))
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
  if (!isMe) {
    tabsEl.innerHTML = ""
    renderGrid(posts, "This user has not posted yet.")
    return
  }
  tabsEl.innerHTML = `
    <div class="profile-tabs" role="tablist">
      <button class="profile-tab active" data-tab="posts" role="tab" aria-selected="true">${GRID_ICON} POSTS</button>
      <button class="profile-tab" data-tab="saved" role="tab" aria-selected="false">${SAVE_TAB_ICON} SAVED</button>
      <button class="profile-tab" data-tab="archived" role="tab" aria-selected="false">${ARCHIVE_ICON} ARCHIVED</button>
    </div>`
  tabsEl.querySelectorAll(".profile-tab").forEach((tab) => {
    tab.addEventListener("click", async () => {
      tabsEl.querySelectorAll(".profile-tab").forEach((t) => {
        t.classList.toggle("active", t === tab)
        t.setAttribute("aria-selected", String(t === tab))
      })
      const grid = document.getElementById("posts-grid")
      grid.innerHTML = '<div class="spinner" style="grid-column:1/-1"></div>'
      try {
        if (tab.dataset.tab === "posts") {
          const data = await api("/api/users/" + encodeURIComponent(profileUsername))
          renderGrid(data.posts, "Share your first moment!")
        } else if (tab.dataset.tab === "saved") {
          const { posts: saved } = await api("/api/posts/saved")
          renderGrid(saved, "No saved posts yet. Tap the bookmark icon on any post to save it.")
        } else {
          const { posts: archived } = await api("/api/posts/archived")
          renderGrid(archived, "No archived posts. Archived posts are hidden from everyone but you.")
        }
      } catch (err) {
        grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1"><p>${escapeHtml(err.message)}</p></div>`
      }
    })
  })
  renderGrid(posts, "Share your first moment!")
}

function renderGrid(posts, emptyMsg) {
  const grid = document.getElementById("posts-grid")
  if (!posts || posts.length === 0) {
    grid.innerHTML = `
      <div class="empty-state" style="grid-column:1/-1">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>
        <h3>Nothing here yet</h3>
        <p>${escapeHtml(emptyMsg)}</p>
      </div>`
    return
  }
  grid.innerHTML = posts
    .map(
      (p) => `
    <button class="grid-post" data-post="${p.id}" aria-label="Open post" style="border:none;padding:0;cursor:pointer;background:var(--surface-2)">
      ${p.image_url
        ? `<img src="${escapeHtml(p.image_url)}" alt="Post" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'grid-post-text',textContent:'Image unavailable'}))" />`
        : `<div class="grid-post-text">${escapeHtml((p.caption || "Post").slice(0, 120))}</div>`}
      <div class="overlay">
        <span><svg viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>${p.like_count}</span>
        <span><svg viewBox="0 0 24 24"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>${p.comment_count}</span>
      </div>
    </button>`,
    )
    .join("")
  grid.querySelectorAll("[data-post]").forEach((tile) => {
    tile.addEventListener("click", () => openPostModal(Number(tile.dataset.post)))
  })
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
  btn.disabled = true
  try {
    const { following, requested, followerCount } = await api(`/api/users/${encodeURIComponent(profile.username)}/follow`, { method: "POST" })
    profile.followed_by_me = following
    profile.requested_by_me = requested
    btn.textContent = following ? "Following" : requested ? "Requested" : "Follow"
    btn.classList.toggle("btn-primary", !following && !requested)
    btn.classList.toggle("btn-outline", following || requested)
    document.getElementById("stat-followers").textContent = followerCount
    if (requested) toast("Follow request sent")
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
      <button class="btn btn-outline btn-full" id="opt-mute">${profile.muted_by_me ? "Unmute" : "Mute"} @${escapeHtml(profile.username)}</button>
      <button class="btn btn-outline btn-full" id="opt-cf">${profile.close_friend ? "Remove from" : "Add to"} close friends</button>
      <button class="btn btn-outline btn-full" id="opt-report">Report user</button>
      <button class="btn btn-outline btn-full" id="opt-block" style="color:var(--danger)">${profile.blocked_by_me ? "Unblock" : "Block"} @${escapeHtml(profile.username)}</button>
    </div>`,
  )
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

/* ---------- followers / following ---------- */

async function openUserListModal(title, url) {
  const modal = openModal(title, '<div class="spinner"></div>')
  try {
    const { users } = await api(url)
    const body = modal.querySelector(".modal-body")
    if (users.length === 0) {
      body.innerHTML = `<div class="empty-state"><h3>Nothing here yet</h3></div>`
      return
    }
    body.innerHTML = users
      .map(
        (u) => `
      <div class="comment-row" style="padding:10px 0;display:flex;align-items:center;gap:12px">
        <a href="/profile/${escapeHtml(u.username)}" style="display:flex;align-items:center;gap:12px;flex:1;min-width:0">
          ${avatarHtml(u, "md")}
          <div style="min-width:0">
            <div class="username">${escapeHtml(u.username)}</div>
            <div style="font-size:13px;color:var(--muted)" class="truncate">${escapeHtml(u.full_name || "")}</div>
          </div>
        </a>
        ${
          u.id !== currentUser.id
            ? `<button class="btn ${u.followed_by_me ? "btn-outline" : "btn-primary"} btn-sm" data-follow="${escapeHtml(u.username)}">${u.followed_by_me ? "Following" : "Follow"}</button>`
            : ""
        }
      </div>`,
      )
      .join("")
    body.querySelectorAll("[data-follow]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        btn.disabled = true
        try {
          const { following, requested } = await api(`/api/users/${encodeURIComponent(btn.dataset.follow)}/follow`, { method: "POST" })
          btn.textContent = following ? "Following" : requested ? "Requested" : "Follow"
          btn.classList.toggle("btn-primary", !following && !requested)
          btn.classList.toggle("btn-outline", following || requested)
        } catch (err) {
          toast(err.message, true)
        } finally {
          btn.disabled = false
        }
      })
    })
  } catch (err) {
    toast(err.message, true)
  }
}

/* ---------- edit profile ---------- */

function openEditProfileModal(profile) {
  const modal = openModal(
    "Edit profile",
    `
    <div class="field">
      <label for="ep-name">Full name</label>
      <input class="input" id="ep-name" type="text" maxlength="100" value="${escapeHtml(profile.full_name || "")}" />
    </div>
    <div class="field">
      <label for="ep-avatar">Avatar image URL</label>
      <input class="input" id="ep-avatar" type="url" placeholder="https://example.com/me.jpg" value="${escapeHtml(profile.avatar_url || "")}" />
    </div>
    <div class="field">
      <label for="ep-website">Website</label>
      <input class="input" id="ep-website" type="url" placeholder="https://example.com" value="${escapeHtml(profile.website || "")}" />
    </div>
    <div class="field">
      <label for="ep-bio">Bio (max 300 chars)</label>
      <textarea class="input" id="ep-bio" maxlength="300">${escapeHtml(profile.bio || "")}</textarea>
    </div>
    <button class="btn btn-primary btn-full" id="ep-save">Save changes</button>`,
  )

  modal.querySelector("#ep-save").addEventListener("click", async () => {
    const btn = modal.querySelector("#ep-save")
    btn.disabled = true
    btn.textContent = "Saving..."
    try {
      await api("/api/users/me", {
        method: "PUT",
        body: JSON.stringify({
          fullName: modal.querySelector("#ep-name").value.trim(),
          avatarUrl: modal.querySelector("#ep-avatar").value.trim(),
          website: modal.querySelector("#ep-website").value.trim(),
          bio: modal.querySelector("#ep-bio").value,
        }),
      })
      closeModal()
      toast("Profile updated!")
      loadProfile()
    } catch (err) {
      toast(err.message, true)
      btn.disabled = false
      btn.textContent = "Save changes"
    }
  })
}

/* Init */
;(async () => {
  const user = await requireSession()
  if (!user) return
  renderNavbar(user)
  loadProfile()
})()
