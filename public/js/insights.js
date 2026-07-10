/* ============ Insights dashboard ============ */

function statCard(label, value) {
  return `
    <div class="stat-card anim-fade-up">
      <span class="stat-value">${Number(value).toLocaleString()}</span>
      <span class="stat-label">${label}</span>
    </div>`
}

function barChart(rows, valueKey, label) {
  if (!rows || rows.length === 0) {
    return `<p class="toggle-desc">No ${label.toLowerCase()} activity in the last 30 days.</p>`
  }
  const max = Math.max(...rows.map((r) => r[valueKey]), 1)
  return `
    <div class="bar-chart" role="img" aria-label="${label} over the last 30 days">
      ${rows
        .map((r) => {
          const day = new Date(r.day)
          const dateLabel = day.toLocaleDateString(undefined, { month: "short", day: "numeric" })
          return `<div class="bar-col" title="${dateLabel}: ${r[valueKey]}">
            <div class="bar" style="height:${Math.max((r[valueKey] / max) * 100, 4)}%"></div>
            <span class="bar-label">${dateLabel}</span>
          </div>`
        })
        .join("")}
    </div>`
}

;(async () => {
  const user = await requireSession()
  if (!user) return
  renderNavbar(user)

  const root = document.getElementById("insights-root")

  if ((user.account_type || "personal") === "personal") {
    root.innerHTML = `
      <div class="card empty-state anim-fade-up">
        <h3>Insights are for creator &amp; business accounts</h3>
        <p>Switch your account type in settings to unlock analytics for your posts and followers.</p>
        <a href="/settings#privacy" class="btn btn-primary" style="margin-top:14px">Go to settings</a>
      </div>`
    return
  }

  try {
    const data = await api("/api/insights/me")
    const t = data.totals
    root.innerHTML = `
      <div class="stats-grid">
        ${statCard("Posts", t.posts)}
        ${statCard("Followers", t.followers)}
        ${statCard("Following", t.following)}
        ${statCard("Total likes", t.total_likes)}
        ${statCard("Comments", t.total_comments)}
        ${statCard("Post views", t.total_views)}
        ${statCard("Saves", t.total_saves)}
      </div>

      <div class="card insights-card anim-fade-up">
        <h2 class="settings-title">Follower growth (30 days)</h2>
        ${barChart(data.followerGrowth, "new_followers", "New followers")}
      </div>

      <div class="card insights-card anim-fade-up">
        <h2 class="settings-title">Like activity (30 days)</h2>
        ${barChart(data.likeActivity, "likes", "Likes")}
      </div>

      <div class="card insights-card anim-fade-up">
        <h2 class="settings-title">Top posts</h2>
        ${
          data.topPosts.length === 0
            ? '<p class="toggle-desc">No posts yet.</p>'
            : `<div class="top-posts">${data.topPosts
                .map(
                  (p) => `
              <div class="top-post-row">
                ${p.image_url ? `<img src="${escapeHtml(p.image_url)}" alt="Post thumbnail" class="top-post-thumb" loading="lazy" />` : '<div class="top-post-thumb text-thumb">Aa</div>'}
                <div class="top-post-info">
                  <span class="truncate">${escapeHtml((p.caption || "No caption").slice(0, 60))}</span>
                  <span class="meta">${timeAgo(p.created_at)}</span>
                </div>
                <div class="top-post-stats">
                  <span>${p.like_count} likes</span>
                  <span>${p.comment_count} comments</span>
                  <span>${p.view_count} views</span>
                  <span>${p.save_count} saves</span>
                </div>
              </div>`
                )
                .join("")}</div>`
        }
      </div>`
  } catch (err) {
    root.innerHTML = `<div class="card empty-state"><h3>Could not load insights</h3><p>${escapeHtml(err.message)}</p></div>`
  }
})()
