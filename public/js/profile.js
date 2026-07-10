/* ============ Profile page ============ */

const username = decodeURIComponent(window.location.pathname.split("/profile/")[1] || "")

async function loadProfile() {
  const container = document.getElementById("profile-container")
  try {
    const { profile, posts } = await api("/api/users/" + encodeURIComponent(username))
    document.title = profile.username + " - VibeGram"
    const isMe = profile.id === currentUser.id

    container.innerHTML = `
      <header class="profile-header anim-fade-up">
        <div class="avatar-ring">${avatarHtml(profile, "lg")}</div>
        <div class="profile-info">
          <div class="profile-username-row">
            <h1 class="profile-username">${escapeHtml(profile.username)}</h1>
            ${profile.is_admin ? '<span class="admin-chip">ADMIN</span>' : ""}
            ${isMe
              ? '<button class="btn btn-outline btn-sm" id="edit-profile-btn">Edit profile</button>'
              : `<button class="btn ${profile.followed_by_me ? "btn-outline" : "btn-primary"} btn-sm" id="follow-btn">${profile.followed_by_me ? "Following" : "Follow"}</button>`}
          </div>
          <div class="profile-stats">
            <span class="stat"><b id="stat-posts">${profile.post_count}</b> posts</span>
            <button class="stat" id="followers-btn" style="background:none;border:none;font-size:14px;color:inherit;padding:0"><b id="stat-followers">${profile.follower_count}</b> followers</button>
            <button class="stat" id="following-btn" style="background:none;border:none;font-size:14px;color:inherit;padding:0"><b>${profile.following_count}</b> following</button>
          </div>
          ${profile.full_name ? `<div class="profile-fullname">${escapeHtml(profile.full_name)}</div>` : ""}
          ${profile.bio ? `<p class="profile-bio">${escapeHtml(profile.bio)}</p>` : ""}
        </div>
      </header>
      <section class="profile-grid anim-fade-up" id="posts-grid"></section>`

    // Posts grid
    const grid = document.getElementById("posts-grid")
    if (posts.length === 0) {
      grid.innerHTML = `
        <div class="empty-state" style="grid-column:1/-1">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>
          <h3>No posts yet</h3>
          <p>${isMe ? "Share your first moment!" : "This user has not posted yet."}</p>
        </div>`
    } else {
      grid.innerHTML = posts
        .map(
          (p) => `
        <a class="grid-post" href="/" title="View in feed">
          ${p.image_url
            ? `<img src="${escapeHtml(p.image_url)}" alt="Post" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'grid-post-text',textContent:'Image unavailable'}))" />`
            : `<div class="grid-post-text">${escapeHtml(p.caption.slice(0, 120) || "Post")}</div>`}
          <div class="overlay">
            <span><svg viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>${p.like_count}</span>
            <span><svg viewBox="0 0 24 24"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>${p.comment_count}</span>
          </div>
        </a>`
        )
        .join("")
    }

    // Follow button
    document.getElementById("follow-btn")?.addEventListener("click", async (e) => {
      const btn = e.currentTarget
      try {
        const data = await api(`/api/users/${encodeURIComponent(profile.username)}/follow`, { method: "POST" })
        btn.textContent = data.following ? "Following" : "Follow"
        btn.classList.toggle("btn-primary", !data.following)
        btn.classList.toggle("btn-outline", data.following)
        document.getElementById("stat-followers").textContent = data.followerCount
      } catch (err) {
        toast(err.message, true)
      }
    })

    // Edit profile
    document.getElementById("edit-profile-btn")?.addEventListener("click", () => openEditProfileModal(profile))

    // Followers / following modals
    document.getElementById("followers-btn").addEventListener("click", () => openUserListModal("Followers", `/api/users/${encodeURIComponent(profile.username)}/followers`))
    document.getElementById("following-btn").addEventListener("click", () => openUserListModal("Following", `/api/users/${encodeURIComponent(profile.username)}/following`))
  } catch (err) {
    container.innerHTML = `
      <div class="card empty-state anim-fade-up">
        <h3>${err.status === 404 ? "User not found" : "Could not load profile"}</h3>
        <p>${escapeHtml(err.message)}</p>
        <a href="/" class="btn btn-primary" style="margin-top:16px">Back to feed</a>
      </div>`
  }
}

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
      <a href="/profile/${escapeHtml(u.username)}" class="comment-row" style="padding:10px 0">
        ${avatarHtml(u, "md")}
        <div>
          <div class="username">${escapeHtml(u.username)}</div>
          <div style="font-size:13px;color:var(--muted)">${escapeHtml(u.full_name)}</div>
        </div>
      </a>`
      )
      .join("")
  } catch (err) {
    toast(err.message, true)
  }
}

function openEditProfileModal(profile) {
  const modal = openModal(
    "Edit profile",
    `
    <div class="field">
      <label for="ep-name">Full name</label>
      <input class="input" id="ep-name" type="text" maxlength="100" value="${escapeHtml(profile.full_name)}" />
    </div>
    <div class="field">
      <label for="ep-avatar">Avatar image URL</label>
      <input class="input" id="ep-avatar" type="url" placeholder="https://example.com/me.jpg" value="${escapeHtml(profile.avatar_url || "")}" />
    </div>
    <div class="field">
      <label for="ep-bio">Bio (max 300 chars)</label>
      <textarea class="input" id="ep-bio" maxlength="300">${escapeHtml(profile.bio)}</textarea>
    </div>
    <button class="btn btn-primary btn-full" id="ep-save">Save changes</button>`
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
