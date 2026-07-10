/* ============ Admin panel ============ */

const container = document.getElementById("admin-container")
let activeTab = "users"

async function initAdmin() {
  const user = await requireSession()
  if (!user) return
  if (!user.is_admin) {
    container.innerHTML = `
      <div class="card empty-state anim-fade-up">
        <h3>Access denied</h3>
        <p>You need admin privileges to view this page.</p>
        <a href="/" class="btn btn-primary" style="margin-top:16px">Back to feed</a>
      </div>`
    renderNavbar(user)
    return
  }
  renderNavbar(user)
  renderLayout()
  loadStats()
  loadTab("users")
}

function renderLayout() {
  container.innerHTML = `
    <h1 style="font-size:26px;font-weight:800;margin-bottom:6px" class="anim-fade-up">Admin Panel</h1>
    <p style="color:var(--muted);font-size:14px;margin-bottom:28px" class="anim-fade-up">Full control over users, posts and comments.</p>
    <div class="admin-stats-grid" id="stats-grid"></div>
    <div class="admin-tabs anim-fade-up">
      <button class="admin-tab active" data-tab="users">Users</button>
      <button class="admin-tab" data-tab="posts">Posts</button>
      <button class="admin-tab" data-tab="comments">Comments</button>
      <button class="admin-tab" data-tab="reports">Reports <span id="reports-badge" class="badge badge-banned hidden" style="margin-left:4px"></span></button>
    </div>
    <div class="card table-scroll anim-fade-up" id="tab-content" style="padding:8px">
      <div class="spinner"></div>
    </div>`

  container.querySelectorAll(".admin-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      container.querySelectorAll(".admin-tab").forEach((b) => b.classList.remove("active"))
      btn.classList.add("active")
      loadTab(btn.dataset.tab)
    })
  })
}

const STAT_ICONS = {
  users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  posts: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>',
  comments: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>',
  likes: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',
  banned: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>',
  stories: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="4"/></svg>',
  messages: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16v12H5.17L4 17.17V4z"/></svg>',
  reports: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
}

async function loadStats() {
  try {
    const stats = await api("/api/admin/stats")
    const items = [
      { key: "users", label: "Total users", value: stats.users },
      { key: "posts", label: "Total posts", value: stats.posts },
      { key: "comments", label: "Total comments", value: stats.comments },
      { key: "likes", label: "Total likes", value: stats.likes },
      { key: "banned", label: "Banned users", value: stats.banned },
      { key: "stories", label: "Active stories", value: stats.stories },
      { key: "messages", label: "Messages sent", value: stats.messages },
      { key: "reports", label: "Pending reports", value: stats.pendingReports },
    ]
    const badge = document.getElementById("reports-badge")
    if (badge) {
      badge.textContent = stats.pendingReports
      badge.classList.toggle("hidden", stats.pendingReports === 0)
    }
    document.getElementById("stats-grid").innerHTML = items
      .map(
        (s, i) => `
      <div class="card stat-card anim-fade-up" style="animation-delay:${i * 0.07}s">
        <div class="icon-wrap">${STAT_ICONS[s.key]}</div>
        <div class="value">${s.value}</div>
        <div class="label">${s.label}</div>
      </div>`
      )
      .join("")
  } catch (err) {
    toast(err.message, true)
  }
}

async function loadTab(tab) {
  activeTab = tab
  const content = document.getElementById("tab-content")
  content.innerHTML = '<div class="spinner"></div>'
  try {
    if (tab === "users") await renderUsers(content)
    else if (tab === "posts") await renderPosts(content)
    else if (tab === "reports") await renderReports(content)
    else await renderComments(content)
  } catch (err) {
    content.innerHTML = `<div class="empty-state"><h3>Failed to load</h3><p>${escapeHtml(err.message)}</p></div>`
  }
}

async function renderUsers(content) {
  const { users } = await api("/api/admin/users")
  content.innerHTML = `
    <table class="admin-table">
      <thead><tr><th>User</th><th>Email</th><th>Posts</th><th>Status</th><th>Joined</th><th>Actions</th></tr></thead>
      <tbody>
        ${users
          .map(
            (u) => `
        <tr data-id="${u.id}">
          <td>
            <a href="/profile/${escapeHtml(u.username)}" style="display:flex;align-items:center;gap:10px">
              ${avatarHtml(u, "sm")}
              <div>
                <div style="font-weight:600">${escapeHtml(u.username)}</div>
                <div style="font-size:12px;color:var(--muted)">${escapeHtml(u.full_name)}</div>
              </div>
            </a>
          </td>
          <td style="color:var(--muted)">${escapeHtml(u.email)}</td>
          <td>${u.post_count}</td>
          <td>
            ${u.is_admin ? '<span class="badge badge-admin">Admin</span>' : u.is_banned ? '<span class="badge badge-banned">Banned</span>' : '<span class="badge badge-active">Active</span>'}
          </td>
          <td style="color:var(--muted);font-size:13px">${new Date(u.created_at).toLocaleDateString()}</td>
          <td>
            ${u.is_admin ? "" : `
            <div style="display:flex;gap:6px">
              <button class="btn btn-outline btn-sm ban-btn">${u.is_banned ? "Unban" : "Ban"}</button>
              <button class="btn btn-danger btn-sm delete-user-btn">Delete</button>
            </div>`}
          </td>
        </tr>`
          )
          .join("")}
      </tbody>
    </table>`

  content.querySelectorAll(".ban-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.closest("tr").dataset.id
      try {
        const data = await api(`/api/admin/users/${id}/ban`, { method: "POST" })
        toast(data.banned ? "User banned" : "User unbanned")
        loadTab("users")
        loadStats()
      } catch (err) {
        toast(err.message, true)
      }
    })
  })
  content.querySelectorAll(".delete-user-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("Permanently delete this user and all their content?")) return
      const id = btn.closest("tr").dataset.id
      try {
        await api(`/api/admin/users/${id}`, { method: "DELETE" })
        toast("User deleted")
        loadTab("users")
        loadStats()
      } catch (err) {
        toast(err.message, true)
      }
    })
  })
}

async function renderPosts(content) {
  const { posts } = await api("/api/admin/posts")
  if (posts.length === 0) {
    content.innerHTML = '<div class="empty-state"><h3>No posts</h3></div>'
    return
  }
  content.innerHTML = `
    <table class="admin-table">
      <thead><tr><th>Post</th><th>Author</th><th>Likes</th><th>Comments</th><th>Date</th><th></th></tr></thead>
      <tbody>
        ${posts
          .map(
            (p) => `
        <tr data-id="${p.id}">
          <td style="max-width:280px">
            <div style="display:flex;align-items:center;gap:10px">
              ${p.image_url ? `<img src="${escapeHtml(p.image_url)}" alt="" style="width:40px;height:40px;object-fit:cover;border-radius:8px" onerror="this.style.display='none'" />` : ""}
              <span class="truncate" style="max-width:220px;display:inline-block">${escapeHtml(p.caption || "(no caption)")}</span>
            </div>
          </td>
          <td><a href="/profile/${escapeHtml(p.username)}" style="font-weight:600">${escapeHtml(p.username)}</a></td>
          <td>${p.like_count}</td>
          <td>${p.comment_count}</td>
          <td style="color:var(--muted);font-size:13px">${new Date(p.created_at).toLocaleDateString()}</td>
          <td><button class="btn btn-danger btn-sm delete-post-btn">Delete</button></td>
        </tr>`
          )
          .join("")}
      </tbody>
    </table>`

  content.querySelectorAll(".delete-post-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("Delete this post?")) return
      const id = btn.closest("tr").dataset.id
      try {
        await api(`/api/admin/posts/${id}`, { method: "DELETE" })
        toast("Post deleted")
        loadTab("posts")
        loadStats()
      } catch (err) {
        toast(err.message, true)
      }
    })
  })
}

async function renderComments(content) {
  const { comments } = await api("/api/admin/comments")
  if (comments.length === 0) {
    content.innerHTML = '<div class="empty-state"><h3>No comments</h3></div>'
    return
  }
  content.innerHTML = `
    <table class="admin-table">
      <thead><tr><th>Comment</th><th>Author</th><th>Post ID</th><th>Date</th><th></th></tr></thead>
      <tbody>
        ${comments
          .map(
            (c) => `
        <tr data-id="${c.id}">
          <td style="max-width:320px"><span class="truncate" style="max-width:300px;display:inline-block">${escapeHtml(c.content)}</span></td>
          <td><a href="/profile/${escapeHtml(c.username)}" style="font-weight:600">${escapeHtml(c.username)}</a></td>
          <td style="color:var(--muted)">#${c.post_id}</td>
          <td style="color:var(--muted);font-size:13px">${new Date(c.created_at).toLocaleDateString()}</td>
          <td><button class="btn btn-danger btn-sm delete-comment-btn">Delete</button></td>
        </tr>`
          )
          .join("")}
      </tbody>
    </table>`

  content.querySelectorAll(".delete-comment-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("Delete this comment?")) return
      const id = btn.closest("tr").dataset.id
      try {
        await api(`/api/admin/comments/${id}`, { method: "DELETE" })
        toast("Comment deleted")
        loadTab("comments")
        loadStats()
      } catch (err) {
        toast(err.message, true)
      }
    })
  })
}

async function renderReports(content) {
  const { reports } = await api("/api/admin/reports")
  if (reports.length === 0) {
    content.innerHTML = '<div class="empty-state"><h3>No reports</h3><p>The community is behaving. Nothing to review.</p></div>'
    return
  }
  content.innerHTML = `
    <table class="admin-table">
      <thead><tr><th>Type</th><th>Content</th><th>Owner</th><th>Reason</th><th>Reporter</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody>
        ${reports
          .map(
            (r) => `
        <tr data-id="${r.id}">
          <td style="text-transform:capitalize;font-weight:600">${escapeHtml(r.target_type)}</td>
          <td style="max-width:220px"><span class="truncate" style="max-width:200px;display:inline-block">${escapeHtml(r.target_preview || "(deleted)")}</span></td>
          <td>${r.target_owner ? `<a href="/profile/${escapeHtml(r.target_owner)}" style="font-weight:600">${escapeHtml(r.target_owner)}</a>` : '<span style="color:var(--muted)">—</span>'}</td>
          <td style="max-width:200px"><span class="truncate" style="max-width:180px;display:inline-block" title="${escapeHtml(r.reason)}">${escapeHtml(r.reason)}</span></td>
          <td style="color:var(--muted)">${escapeHtml(r.reporter_username)}</td>
          <td>${
            r.status === "pending"
              ? '<span class="badge badge-banned">Pending</span>'
              : r.status === "actioned"
                ? '<span class="badge badge-active">Actioned</span>'
                : '<span class="badge">Dismissed</span>'
          }</td>
          <td>
            ${
              r.status === "pending"
                ? `<div style="display:flex;gap:6px;flex-wrap:wrap">
              <button class="btn btn-outline btn-sm report-dismiss">Dismiss</button>
              ${r.target_type !== "user" ? '<button class="btn btn-danger btn-sm report-remove">Remove content</button>' : ""}
              <button class="btn btn-danger btn-sm report-ban">Ban user</button>
            </div>`
                : ""
            }
          </td>
        </tr>`,
          )
          .join("")}
      </tbody>
    </table>`

  const resolve = async (id, action, confirmMsg) => {
    if (confirmMsg && !confirm(confirmMsg)) return
    try {
      await api(`/api/admin/reports/${id}/resolve`, { method: "POST", body: JSON.stringify({ action }) })
      toast("Report resolved")
      loadTab("reports")
      loadStats()
    } catch (err) {
      toast(err.message, true)
    }
  }
  content.querySelectorAll(".report-dismiss").forEach((btn) => {
    btn.addEventListener("click", () => resolve(btn.closest("tr").dataset.id, "dismiss"))
  })
  content.querySelectorAll(".report-remove").forEach((btn) => {
    btn.addEventListener("click", () => resolve(btn.closest("tr").dataset.id, "remove", "Permanently delete the reported content?"))
  })
  content.querySelectorAll(".report-ban").forEach((btn) => {
    btn.addEventListener("click", () => resolve(btn.closest("tr").dataset.id, "ban", "Ban the user who created this content?"))
  })
}

initAdmin()
