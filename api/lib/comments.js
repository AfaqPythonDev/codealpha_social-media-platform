import { sql } from "./db.js"

/*
 * Shared comments logic for Feed posts and Reels (both live in the posts table).
 * Threading is one level deep: replies always attach to a top-level comment.
 */

const COMMENT_FIELDS = `
  c.id, c.content, c.created_at, c.parent_comment_id, c.is_pinned,
  u.id AS user_id, u.username, u.avatar_url,
  (SELECT COUNT(*)::int FROM comment_likes cl WHERE cl.comment_id = c.id) AS like_count,
  EXISTS(SELECT 1 FROM comment_likes cl WHERE cl.comment_id = c.id AND cl.user_id = $1) AS liked_by_me
`

const NOT_BLOCKED = `
  NOT EXISTS (
    SELECT 1 FROM blocks b
    WHERE (b.blocker_id = $1 AND b.blocked_id = u.id) OR (b.blocker_id = u.id AND b.blocked_id = $1)
  )
`

/**
 * Paginated, threaded comment list.
 * Top-level comments: pinned first, then chronological (oldest first, Instagram-style).
 * Replies for the returned page are fetched in one query and nested under parents.
 */
export async function listComments(postId, viewerId, { limit = 20, offset = 0 } = {}) {
  limit = Math.min(Math.max(Number(limit) || 20, 1), 50)
  offset = Math.max(Number(offset) || 0, 0)

  const topLevel = await sql.query(
    `SELECT ${COMMENT_FIELDS}
     FROM comments c JOIN users u ON u.id = c.user_id
     WHERE c.post_id = $2 AND c.parent_comment_id IS NULL AND ${NOT_BLOCKED}
     ORDER BY c.is_pinned DESC, c.created_at ASC
     LIMIT $3 OFFSET $4`,
    [viewerId, postId, limit + 1, offset],
  )
  const hasMore = topLevel.length > limit
  const page = topLevel.slice(0, limit)

  let replies = []
  if (page.length > 0) {
    const parentIds = page.map((c) => c.id)
    replies = await sql.query(
      `SELECT ${COMMENT_FIELDS}
       FROM comments c JOIN users u ON u.id = c.user_id
       WHERE c.parent_comment_id = ANY($2::int[]) AND ${NOT_BLOCKED}
       ORDER BY c.created_at ASC`,
      [viewerId, parentIds],
    )
  }

  const byId = new Map(page.map((c) => [c.id, { ...c, replies: [] }]))
  for (const r of replies) byId.get(r.parent_comment_id)?.replies.push(r)

  const totalRows = await sql`
    SELECT COUNT(*)::int AS c FROM comments WHERE post_id = ${postId}
  `

  return { comments: [...byId.values()], hasMore, total: totalRows[0].c }
}

/**
 * Create a comment or a one-level reply. Returns the created row (with user info)
 * or throws an object with { status, message } for route handlers to relay.
 */
export async function createComment(postId, user, { content, parentCommentId } = {}, entityName = "post") {
  const text = String(content || "").trim()
  if (!text) throw { status: 400, message: "Comment cannot be empty" }
  if (text.length > 1000) throw { status: 400, message: "Comment is too long" }

  const post = await sql`SELECT user_id, comments_enabled FROM posts WHERE id = ${postId}`
  if (post.length === 0) throw { status: 404, message: `${entityName} not found` }
  if (!post[0].comments_enabled) throw { status: 403, message: `Comments are turned off for this ${entityName}` }

  // Resolve the parent: replies to a reply re-attach to the top-level comment
  // so nesting never exceeds one level (matches Instagram behavior).
  let parentId = null
  let parentAuthorId = null
  if (parentCommentId) {
    const parent = await sql`
      SELECT id, user_id, parent_comment_id, post_id FROM comments WHERE id = ${Number(parentCommentId)}
    `
    if (parent.length === 0 || parent[0].post_id !== Number(postId)) {
      throw { status: 404, message: "Comment you are replying to no longer exists" }
    }
    parentId = parent[0].parent_comment_id || parent[0].id
    parentAuthorId = parent[0].user_id
  }

  const rows = await sql`
    INSERT INTO comments (post_id, user_id, content, parent_comment_id)
    VALUES (${postId}, ${user.id}, ${text}, ${parentId})
    RETURNING id, content, created_at, parent_comment_id, is_pinned
  `

  // Notify the post owner (and the replied-to commenter) unless it's themselves
  const notify = async (targetId) => {
    if (!targetId || targetId === user.id) return
    const prefs = await sql`SELECT notif_prefs FROM users WHERE id = ${targetId}`
    if (prefs[0]?.notif_prefs?.comments !== false) {
      await sql`INSERT INTO notifications (user_id, actor_id, type, post_id) VALUES (${targetId}, ${user.id}, 'comment', ${postId})`
    }
  }
  await notify(post[0].user_id)
  if (parentAuthorId && parentAuthorId !== post[0].user_id) await notify(parentAuthorId)

  return {
    ...rows[0],
    user_id: user.id,
    username: user.username,
    avatar_url: user.avatar_url,
    like_count: 0,
    liked_by_me: false,
    replies: [],
  }
}
