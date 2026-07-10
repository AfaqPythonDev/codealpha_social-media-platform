/* ============ Settings page ============ */

const content = () => document.getElementById("settings-content")

function userRow(u, actionsHtml = "") {
  return `
    <div class="suggestion-row" data-username="${escapeHtml(u.username)}">
      <a href="/profile/${escapeHtml(u.username)}">${avatarHtml(u, "sm")}</a>
      <div class="info">
        <a class="username truncate" href="/profile/${escapeHtml(u.username)}">${escapeHtml(u.username)}</a>
        <span class="meta truncate">${escapeHtml(u.full_name || "")}</span>
      </div>
      ${actionsHtml}
    </div>`
}

/* ---------- tabs ---------- */

const tabs = {
  async profile() {
    content().innerHTML = `
      <h2 class="settings-title">Edit profile</h2>
      <form id="profile-form" class="settings-form">
        <div class="field"><label for="s-username">Username</label>
          <input class="input" id="s-username" value="${escapeHtml(currentUser.username)}" maxlength="30" /></div>
        <div class="field"><label for="s-name">Full name</label>
          <input class="input" id="s-name" value="${escapeHtml(currentUser.full_name || "")}" maxlength="100" /></div>
        <div class="field"><label for="s-bio">Bio</label>
          <textarea class="input" id="s-bio" rows="3" maxlength="300">${escapeHtml(currentUser.bio || "")}</textarea></div>
        <div class="field"><label for="s-website">Website</label>
          <input class="input" id="s-website" value="${escapeHtml(currentUser.website || "")}" placeholder="https://example.com" maxlength="255" /></div>
        <div class="field"><label for="s-avatar">Avatar URL</label>
          <input class="input" id="s-avatar" value="${escapeHtml(currentUser.avatar_url || "")}" placeholder="https://..." /></div>
        <button type="submit" class="btn btn-primary">Save changes</button>
      </form>`
    document.getElementById("profile-form").addEventListener("submit", async (e) => {
      e.preventDefault()
      try {
        const { user } = await api("/api/users/me", {
          method: "PUT",
          body: JSON.stringify({
            username: document.getElementById("s-username").value.trim(),
            fullName: document.getElementById("s-name").value.trim(),
            bio: document.getElementById("s-bio").value.trim(),
            website: document.getElementById("s-website").value.trim(),
            avatarUrl: document.getElementById("s-avatar").value.trim(),
          }),
        })
        currentUser = user
        renderNavbar(user)
        toast("Profile updated")
      } catch (err) {
        toast(err.message, true)
      }
    })
  },

  async security() {
    content().innerHTML = `
      <h2 class="settings-title">Password &amp; security</h2>
      <form id="pw-form" class="settings-form">
        <div class="field"><label for="pw-current">Current password</label>
          <input class="input" type="password" id="pw-current" autocomplete="current-password" required /></div>
        <div class="field"><label for="pw-new">New password</label>
          <input class="input" type="password" id="pw-new" autocomplete="new-password" minlength="6" required /></div>
        <div class="field"><label for="pw-confirm">Confirm new password</label>
          <input class="input" type="password" id="pw-confirm" autocomplete="new-password" required /></div>
        <button type="submit" class="btn btn-primary">Change password</button>
      </form>`
    document.getElementById("pw-form").addEventListener("submit", async (e) => {
      e.preventDefault()
      const np = document.getElementById("pw-new").value
      if (np !== document.getElementById("pw-confirm").value) return toast("Passwords do not match", true)
      try {
        await api("/api/users/me/password", {
          method: "PUT",
          body: JSON.stringify({ currentPassword: document.getElementById("pw-current").value, newPassword: np }),
        })
        toast("Password changed")
        e.target.reset()
      } catch (err) {
        toast(err.message, true)
      }
    })
  },

  async privacy() {
    content().innerHTML = `
      <h2 class="settings-title">Privacy</h2>
      <label class="toggle-row">
        <div><strong>Private account</strong><p class="toggle-desc">Only approved followers can see your posts. New followers must send a request.</p></div>
        <input type="checkbox" id="priv-toggle" class="toggle" ${currentUser.is_private ? "checked" : ""} />
      </label>
      <h3 class="settings-subtitle">Account type</h3>
      <div class="radio-group" id="acct-type">
        ${["personal", "creator", "business"]
          .map(
            (t) => `
          <label class="radio-row">
            <input type="radio" name="acct" value="${t}" ${(currentUser.account_type || "personal") === t ? "checked" : ""} />
            <span style="text-transform:capitalize">${t}</span>
          </label>`
          )
          .join("")}
      </div>
      <p class="toggle-desc">Creator and business accounts unlock the <a href="/insights">Insights dashboard</a>.</p>`
    document.getElementById("priv-toggle").addEventListener("change", async (e) => {
      try {
        const { isPrivate } = await api("/api/users/me/privacy", { method: "PUT", body: JSON.stringify({ isPrivate: e.target.checked }) })
        currentUser.is_private = isPrivate
        toast(isPrivate ? "Account is now private" : "Account is now public")
      } catch (err) {
        e.target.checked = !e.target.checked
        toast(err.message, true)
      }
    })
    document.querySelectorAll('#acct-type input[name="acct"]').forEach((r) =>
      r.addEventListener("change", async () => {
        try {
          const { accountType } = await api("/api/users/me/account-type", { method: "PUT", body: JSON.stringify({ accountType: r.value }) })
          currentUser.account_type = accountType
          toast(`Switched to ${accountType} account`)
        } catch (err) {
          toast(err.message, true)
        }
      })
    )
  },

  async notifications() {
    const prefs = currentUser.notif_prefs || {}
    const rows = [
      ["likes", "Likes", "When someone likes your post"],
      ["comments", "Comments", "When someone comments on your post"],
      ["follows", "Follows", "New followers and follow requests"],
      ["messages", "Messages", "New direct messages"],
    ]
    content().innerHTML = `
      <h2 class="settings-title">Notifications</h2>
      ${rows
        .map(
          ([key, label, desc]) => `
        <label class="toggle-row">
          <div><strong>${label}</strong><p class="toggle-desc">${desc}</p></div>
          <input type="checkbox" class="toggle notif-pref" data-key="${key}" ${prefs[key] !== false ? "checked" : ""} />
        </label>`
        )
        .join("")}`
    document.querySelectorAll(".notif-pref").forEach((cb) =>
      cb.addEventListener("change", async () => {
        const body = {}
        document.querySelectorAll(".notif-pref").forEach((c) => (body[c.dataset.key] = c.checked))
        try {
          const { prefs } = await api("/api/users/me/notification-prefs", { method: "PUT", body: JSON.stringify(body) })
          currentUser.notif_prefs = prefs
          toast("Preferences saved")
        } catch (err) {
          toast(err.message, true)
        }
      })
    )
  },

  async requests() {
    content().innerHTML = `<h2 class="settings-title">Follow requests</h2><div id="req-list"><div class="spinner"></div></div>`
    const { requests } = await api("/api/users/me/follow-requests")
    const list = document.getElementById("req-list")
    if (requests.length === 0) {
      list.innerHTML = '<p class="toggle-desc">No pending follow requests.</p>'
      return
    }
    list.innerHTML = requests
      .map((r) =>
        userRow(r, `
        <div style="display:flex;gap:6px">
          <button class="btn btn-primary btn-sm req-accept" data-id="${r.id}">Accept</button>
          <button class="btn btn-ghost btn-sm req-decline" data-id="${r.id}">Decline</button>
        </div>`)
      )
      .join("")
    list.querySelectorAll(".req-accept, .req-decline").forEach((btn) =>
      btn.addEventListener("click", async () => {
        const action = btn.classList.contains("req-accept") ? "accept" : "decline"
        try {
          await api(`/api/users/me/follow-requests/${btn.dataset.id}/${action}`, { method: "POST" })
          btn.closest(".suggestion-row").remove()
          toast(action === "accept" ? "Request accepted" : "Request declined")
          if (!list.querySelector(".suggestion-row")) list.innerHTML = '<p class="toggle-desc">No pending follow requests.</p>'
        } catch (err) {
          toast(err.message, true)
        }
      })
    )
  },

  async "close-friends"() {
    content().innerHTML = `
      <h2 class="settings-title">Close friends</h2>
      <p class="toggle-desc">Close friends can see stories you share with your close friends list only. Add people from their profile.</p>
      <div id="cf-list"><div class="spinner"></div></div>`
    const { users } = await api("/api/users/me/close-friends")
    const list = document.getElementById("cf-list")
    if (users.length === 0) {
      list.innerHTML = '<p class="toggle-desc">Your close friends list is empty.</p>'
      return
    }
    list.innerHTML = users.map((u) => userRow(u, `<button class="btn btn-ghost btn-sm cf-remove">Remove</button>`)).join("")
    list.querySelectorAll(".cf-remove").forEach((btn) =>
      btn.addEventListener("click", async () => {
        const row = btn.closest(".suggestion-row")
        try {
          await api(`/api/users/${row.dataset.username}/close-friend`, { method: "POST" })
          row.remove()
          toast("Removed from close friends")
        } catch (err) {
          toast(err.message, true)
        }
      })
    )
  },

  async blocked() {
    content().innerHTML = `
      <h2 class="settings-title">Blocked accounts</h2>
      <div id="blocked-list"><div class="spinner"></div></div>
      <h2 class="settings-title" style="margin-top:28px">Muted accounts</h2>
      <div id="muted-list"><div class="spinner"></div></div>`
    const [{ users: blocked }, { users: muted }] = await Promise.all([api("/api/users/me/blocked"), api("/api/users/me/muted")])
    const bl = document.getElementById("blocked-list")
    const ml = document.getElementById("muted-list")
    bl.innerHTML = blocked.length
      ? blocked.map((u) => userRow(u, `<button class="btn btn-ghost btn-sm unblock-btn">Unblock</button>`)).join("")
      : '<p class="toggle-desc">You have not blocked anyone.</p>'
    ml.innerHTML = muted.length
      ? muted.map((u) => userRow(u, `<button class="btn btn-ghost btn-sm unmute-btn">Unmute</button>`)).join("")
      : '<p class="toggle-desc">You have not muted anyone.</p>'
    bl.querySelectorAll(".unblock-btn").forEach((btn) =>
      btn.addEventListener("click", async () => {
        const row = btn.closest(".suggestion-row")
        try {
          await api(`/api/users/${row.dataset.username}/block`, { method: "POST" })
          row.remove()
          toast("Unblocked")
        } catch (err) { toast(err.message, true) }
      })
    )
    ml.querySelectorAll(".unmute-btn").forEach((btn) =>
      btn.addEventListener("click", async () => {
        const row = btn.closest(".suggestion-row")
        try {
          await api(`/api/users/${row.dataset.username}/mute`, { method: "POST" })
          row.remove()
          toast("Unmuted")
        } catch (err) { toast(err.message, true) }
      })
    )
  },

  async content() {
    content().innerHTML = `
      <h2 class="settings-title">Saved posts</h2>
      <div class="feed-main" id="saved-feed"><div class="spinner"></div></div>
      <h2 class="settings-title" style="margin-top:28px">Archived posts</h2>
      <div class="feed-main" id="archived-feed"><div class="spinner"></div></div>`
    const [{ posts: saved }, { posts: archived }] = await Promise.all([api("/api/posts/saved"), api("/api/posts/archived")])
    const sf = document.getElementById("saved-feed")
    const af = document.getElementById("archived-feed")
    if (saved.length === 0) sf.innerHTML = '<p class="toggle-desc">No saved posts. Tap the bookmark on any post to save it.</p>'
    else {
      sf.innerHTML = saved.map((p) => postCardHtml(p)).join("")
      sf.querySelectorAll(".post-card").forEach((el) => { el.style.animationDelay = "0s"; wirePostCard(el) })
    }
    if (archived.length === 0) af.innerHTML = '<p class="toggle-desc">No archived posts. Archive posts from their options menu.</p>'
    else {
      af.innerHTML = archived.map((p) => postCardHtml(p)).join("")
      af.querySelectorAll(".post-card").forEach((el) => { el.style.animationDelay = "0s"; wirePostCard(el, { onRemoved: () => {} }) })
    }
  },

  async account() {
    content().innerHTML = `
      <h2 class="settings-title">Your data</h2>
      <p class="toggle-desc">Download a copy of everything you've shared on VibeGram as a JSON file.</p>
      <a class="btn btn-secondary" href="/api/users/me/export" download>Download my data</a>

      <h2 class="settings-title" style="margin-top:32px">Deactivate account</h2>
      <p class="toggle-desc">Temporarily hide your profile and posts. Log back in anytime to reactivate.</p>
      <button class="btn btn-ghost danger-text" id="deactivate-btn">Deactivate account</button>

      <h2 class="settings-title" style="margin-top:32px">Delete account</h2>
      <p class="toggle-desc">Permanently delete your account, posts, comments, and messages. This cannot be undone.</p>
      <button class="btn btn-danger" id="delete-btn">Delete account permanently</button>`

    const confirmWithPassword = (title, permanent) => {
      const modal = openModal(
        title,
        `
        <p style="font-size:14px;color:var(--muted);margin-bottom:14px">${
          permanent ? "This permanently erases your account and all content. This action cannot be undone." : "Your profile will be hidden until you log in again."
        }</p>
        <div class="field"><label for="confirm-pw">Enter your password to confirm</label>
          <input type="password" class="input" id="confirm-pw" autocomplete="current-password" /></div>
        <button class="btn ${permanent ? "btn-danger" : "btn-primary"} btn-full" id="confirm-go">${permanent ? "Delete forever" : "Deactivate"}</button>`
      )
      modal.querySelector("#confirm-go").addEventListener("click", async () => {
        const password = modal.querySelector("#confirm-pw").value
        if (!password) return toast("Password is required", true)
        try {
          await api("/api/users/me", { method: "DELETE", body: JSON.stringify({ password, permanent }) })
          window.location.href = "/login"
        } catch (err) {
          toast(err.message, true)
        }
      })
    }
    document.getElementById("deactivate-btn").addEventListener("click", () => confirmWithPassword("Deactivate account", false))
    document.getElementById("delete-btn").addEventListener("click", () => confirmWithPassword("Delete account", true))
  },
}

/* ---------- init ---------- */

;(async () => {
  const user = await requireSession()
  if (!user) return
  renderNavbar(user)

  const nav = document.getElementById("settings-nav")
  const showTab = async (name) => {
    nav.querySelectorAll(".settings-tab").forEach((t) => t.classList.toggle("active", t.dataset.tab === name))
    content().innerHTML = '<div class="spinner"></div>'
    try {
      await tabs[name]()
    } catch (err) {
      content().innerHTML = `<p class="toggle-desc">${escapeHtml(err.message)}</p>`
    }
  }
  nav.querySelectorAll(".settings-tab").forEach((t) => t.addEventListener("click", () => showTab(t.dataset.tab)))

  const hash = window.location.hash.replace("#", "")
  showTab(tabs[hash] ? hash : "profile")
})()
