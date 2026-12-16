const db = require('../db/db');

let groupSchemaEnsured = false;
async function ensureGroupPostsSchema() {
  if (groupSchemaEnsured || !db.isDBConnected()) return;
  try {
    await db.query('ALTER TABLE posts ADD COLUMN IF NOT EXISTS group_id INTEGER REFERENCES groups(id) ON DELETE CASCADE;');
    await db.query('CREATE INDEX IF NOT EXISTS idx_posts_group_id ON posts(group_id);');
    groupSchemaEnsured = true;
  } catch (err) {
    console.warn('[ensureGroupPostsSchema warning]:', err.message);
  }
}

// Fallback groups for offline/demo resilience
const FALLBACK_GROUPS = [
  {
    id: 1,
    name: 'Fortaa Elite Leaders Group',
    description: 'Official masterminds and top-tier direct sellers collaboration hub across India.',
    category: 'Leadership',
    members: '12.4K members',
    sub: 'Elite leaders community',
    icon_url: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?w=120&auto=format&fit=crop&q=80',
    is_member: false,
  },
  {
    id: 2,
    name: 'Success Mindset & Motivation',
    description: 'Daily affirmations, goal setting, sales psychology and mindset mentoring for high achievers.',
    category: 'Motivation',
    members: '8.5K members',
    sub: 'Daily growth insights',
    icon_url: 'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?w=120&auto=format&fit=crop&q=80',
    is_member: false,
  },
  {
    id: 3,
    name: 'Network Marketing Tips & Hacks',
    description: 'High-conversion prospecting techniques, objection handling, closing scripts & team building.',
    category: 'Direct Selling',
    members: '6.2K members',
    sub: 'Prospecting & sales',
    icon_url: 'https://images.unsplash.com/photo-1557804506-669a67965ba0?w=120&auto=format&fit=crop&q=80',
    is_member: false,
  },
  {
    id: 4,
    name: 'Health & Wellness Products Hub',
    description: 'Natural nutrition, wellness trends, organic product catalogs, and real customer success stories.',
    category: 'Wellness',
    members: '9.1K members',
    sub: 'Wellness networkers',
    icon_url: 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=120&auto=format&fit=crop&q=80',
    is_member: false,
  },
  {
    id: 5,
    name: 'Digital Marketing & AI for MLM',
    description: 'Scale your team using automated funnels, social media reels, and AI lead generation tools.',
    category: 'Marketing',
    members: '4.8K members',
    sub: 'Online lead gen',
    icon_url: 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=120&auto=format&fit=crop&q=80',
    is_member: false,
  },
];

/**
 * Get all groups with membership status for current user
 */
async function getAllGroups(req, res) {
  try {
    const userId = parseInt(req.query.userId || req.userId, 10) || 0;

    if (!db.isDBConnected()) {
      return res.status(200).json({ success: true, groups: FALLBACK_GROUPS });
    }

    await ensureGroupPostsSchema();

    const query = `
      SELECT 
        g.*,
        COALESCE(g.category, 'General') as category,
        COALESCE(g.description, 'Connect and collaborate with industry leaders.') as description,
        COALESCE(g.members, '1 member') as members,
        COUNT(DISTINCT gm.id)::int as actual_members_count,
        CASE 
          WHEN user_gm.id IS NOT NULL OR g.created_by = $1 THEN TRUE 
          ELSE FALSE 
        END as is_member,
        CASE 
          WHEN g.created_by = $1 OR user_gm.role = 'admin' THEN TRUE 
          ELSE FALSE 
        END as is_admin
      FROM groups g
      LEFT JOIN group_members gm ON gm.group_id = g.id
      LEFT JOIN group_members user_gm ON user_gm.group_id = g.id AND user_gm.user_id = $1
      GROUP BY g.id, user_gm.id, user_gm.role
      ORDER BY actual_members_count DESC, g.id ASC;
    `;

    const result = await db.query(query, [userId]);

    // If table is completely empty, return fallbacks
    if (result.rows.length === 0) {
      return res.status(200).json({ success: true, groups: FALLBACK_GROUPS });
    }

    return res.status(200).json({
      success: true,
      groups: result.rows,
    });
  } catch (error) {
    console.error('[getAllGroups Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch groups', groups: FALLBACK_GROUPS });
  }
}

/**
 * Join a group
 */
async function joinGroup(req, res) {
  try {
    const { userId, groupId } = req.body;
    const uid = parseInt(userId || req.userId, 10);
    const gid = parseInt(groupId, 10);

    if (!uid || !gid || isNaN(uid) || isNaN(gid)) {
      return res.status(400).json({ success: false, message: 'Valid userId and groupId required' });
    }

    if (!db.isDBConnected()) {
      return res.status(200).json({ success: true, message: 'Joined group successfully (demo mode)' });
    }

    // Preserve admin role if group creator is joining/rejoining
    const gCheck = await db.query('SELECT created_by FROM groups WHERE id = $1 LIMIT 1', [gid]);
    const assignedRole = gCheck.rows[0]?.created_by && Number(gCheck.rows[0].created_by) === uid ? 'admin' : 'member';

    await db.query(
      `INSERT INTO group_members (group_id, user_id, role)
       VALUES ($1, $2, $3)
       ON CONFLICT (group_id, user_id) DO UPDATE SET role = CASE WHEN group_members.role = 'admin' OR $3 = 'admin' THEN 'admin' ELSE group_members.role END`,
      [gid, uid, assignedRole]
    );

    // Update group members text or count
    try {
      const countRes = await db.query('SELECT COUNT(*)::int as count FROM group_members WHERE group_id = $1', [gid]);
      const currentCount = countRes.rows[0]?.count || 1;
      await db.query('UPDATE groups SET members = $1 WHERE id = $2', [`${currentCount} members`, gid]);
    } catch {}

    return res.status(200).json({
      success: true,
      message: 'Successfully joined group!',
      groupId: gid,
    });
  } catch (error) {
    console.error('[joinGroup Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to join group' });
  }
}

/**
 * Leave a group
 */
async function leaveGroup(req, res) {
  try {
    const { userId, groupId } = req.body;
    const uid = parseInt(userId || req.userId, 10);
    const gid = parseInt(groupId, 10);

    if (!uid || !gid || isNaN(uid) || isNaN(gid)) {
      return res.status(400).json({ success: false, message: 'Valid userId and groupId required' });
    }

    if (!db.isDBConnected()) {
      return res.status(200).json({ success: true, message: 'Left group' });
    }

    await db.query('DELETE FROM group_members WHERE group_id = $1 AND user_id = $2', [gid, uid]);

    try {
      const countRes = await db.query('SELECT COUNT(*)::int as count FROM group_members WHERE group_id = $1', [gid]);
      const currentCount = countRes.rows[0]?.count || 0;
      await db.query('UPDATE groups SET members = $1 WHERE id = $2', [`${currentCount} ${currentCount === 1 ? 'member' : 'members'}`, gid]);
    } catch {}

    return res.status(200).json({
      success: true,
      message: 'Left group successfully',
      groupId: gid,
    });
  } catch (error) {
    console.error('[leaveGroup Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to leave group' });
  }
}

/**
 * Create a new group
 */
async function createGroup(req, res) {
  try {
    const { name, description, category, icon_url, userId } = req.body;
    const cleanName = (name || '').trim();
    const uid = parseInt(userId || req.userId, 10);

    if (!cleanName) {
      return res.status(400).json({ success: false, message: 'Group name is required' });
    }

    if (!db.isDBConnected()) {
      const demoGroup = {
        id: Date.now(),
        name: cleanName,
        description: (description || '').trim(),
        category: category || 'Network Marketing',
        icon_url: icon_url || null,
        created_by: uid || null,
        members: '1 member',
        actual_members_count: 1,
        is_member: true,
        is_admin: true,
      };
      return res.status(201).json({ success: true, group: demoGroup, message: 'Group created!' });
    }

    const insertGroupQuery = `
      INSERT INTO groups (name, description, category, icon_url, created_by, members)
      VALUES ($1, $2, $3, $4, $5, '1 member')
      RETURNING *;
    `;

    const groupRes = await db.query(insertGroupQuery, [
      cleanName,
      (description || '').trim(),
      category || 'Network Marketing',
      icon_url || null,
      uid || null,
    ]);

    const createdGroup = groupRes.rows[0];

    // Auto-add creator as admin member
    if (uid) {
      await db.query(
        `INSERT INTO group_members (group_id, user_id, role)
         VALUES ($1, $2, 'admin')
         ON CONFLICT (group_id, user_id) DO UPDATE SET role = 'admin'`,
        [createdGroup.id, uid]
      );
    }

    return res.status(201).json({
      success: true,
      group: {
        ...createdGroup,
        actual_members_count: 1,
        is_member: true,
        is_admin: true,
      },
      message: 'Group created successfully!',
    });
  } catch (error) {
    console.error('[createGroup Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to create group' });
  }
}

/**
 * Get groups joined & created by a user
 */
async function getUserGroups(req, res) {
  try {
    const userId = parseInt(req.params.userId || req.userId, 10);
    if (!userId || isNaN(userId)) {
      return res.status(400).json({ success: false, message: 'Valid userId required' });
    }

    if (!db.isDBConnected()) {
      return res.status(200).json({ success: true, groups: [], joinedGroups: [], createdGroups: [] });
    }

    // 1. Created Groups (created_by = userId)
    const createdQuery = `
      SELECT 
        g.*,
        COALESCE(g.category, 'General') as category,
        COALESCE(g.description, 'Team collaboration group') as description,
        COALESCE(g.members, '1 member') as members,
        'admin' as member_role,
        TRUE as is_member,
        COALESCE((SELECT COUNT(*)::int FROM group_members WHERE group_id = g.id), 1) as actual_members_count
      FROM groups g
      WHERE g.created_by = $1
      ORDER BY g.id DESC;
    `;
    const createdResult = await db.query(createdQuery, [userId]);

    // 2. Joined Groups (in group_members but NOT created_by)
    const joinedQuery = `
      SELECT 
        g.*,
        COALESCE(g.category, 'General') as category,
        COALESCE(g.description, 'Team collaboration group') as description,
        COALESCE(g.members, '1 member') as members,
        COALESCE(gm.role, 'member') as member_role,
        gm.joined_at,
        TRUE as is_member,
        COALESCE((SELECT COUNT(*)::int FROM group_members WHERE group_id = g.id), 1) as actual_members_count
      FROM groups g
      JOIN group_members gm ON gm.group_id = g.id
      WHERE gm.user_id = $1 AND (g.created_by IS NULL OR g.created_by != $1)
      ORDER BY gm.joined_at DESC;
    `;
    const joinedResult = await db.query(joinedQuery, [userId]);

    return res.status(200).json({
      success: true,
      createdGroups: createdResult.rows,
      joinedGroups: joinedResult.rows,
      groups: [...createdResult.rows, ...joinedResult.rows],
    });
  } catch (error) {
    console.error('[getUserGroups Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch user groups' });
  }
}

/**
 * Get members of a specific group
 */
async function getGroupMembers(req, res) {
  try {
    const groupId = parseInt(req.params.groupId, 10);
    if (!groupId || isNaN(groupId)) {
      return res.status(400).json({ success: false, message: 'Valid groupId required' });
    }

    if (!db.isDBConnected()) {
      return res.status(200).json({
        success: true,
        members: [
          {
            user_id: 1,
            name: 'Demo Admin',
            role: 'admin',
            level_title: 'Crown Ambassador',
            avatar_url: null,
            email: 'admin@fortaa.com',
            joined_at: new Date().toISOString(),
          },
        ],
        total: 1,
      });
    }

    const query = `
      SELECT 
        gm.id as member_record_id,
        gm.group_id,
        CASE WHEN g.created_by = u.id THEN 'admin' ELSE COALESCE(gm.role, 'member') END as role,
        (g.created_by = u.id) as is_creator,
        gm.joined_at,
        u.id as user_id,
        COALESCE(u.name, 'Fortaa Member') as name,
        u.avatar_url,
        u.email,
        COALESCE(u.designation, u.business_name, 'Direct Seller') as level_title,
        COALESCE(u.company_brand, 'Fortaa') as company_brand
      FROM group_members gm
      JOIN groups g ON g.id = gm.group_id
      JOIN users u ON u.id = gm.user_id
      WHERE gm.group_id = $1
      ORDER BY 
        CASE WHEN g.created_by = u.id THEN 0 WHEN gm.role = 'admin' THEN 1 ELSE 2 END,
        gm.joined_at ASC;
    `;

    const result = await db.query(query, [groupId]);

    // Also get group details
    const groupRes = await db.query(
      `SELECT id, name, description, category, icon_url, members, created_at, created_by 
       FROM groups WHERE id = $1`,
      [groupId]
    );

    return res.status(200).json({
      success: true,
      group: groupRes.rows[0] || null,
      members: result.rows,
      total: result.rows.length,
    });
  } catch (error) {
    console.error('[getGroupMembers Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch group members' });
  }
}

/**
 * Get a single group details with membership & counts (supports preview before joining)
 */
async function getGroupById(req, res) {
  try {
    const groupId = parseInt(req.params.groupId, 10);
    const userId = parseInt(req.query.userId || req.userId, 10) || 0;

    if (!groupId || isNaN(groupId)) {
      return res.status(400).json({ success: false, message: 'Valid groupId required' });
    }

    if (!db.isDBConnected()) {
      const fb = FALLBACK_GROUPS.find((g) => Number(g.id) === groupId) || FALLBACK_GROUPS[0];
      return res.status(200).json({ success: true, group: fb });
    }

    await ensureGroupPostsSchema();

    const query = `
      SELECT 
        g.*,
        COALESCE(g.category, 'General') as category,
        COALESCE(g.description, 'Connect and collaborate with industry leaders.') as description,
        COALESCE(g.members, '1 member') as members,
        COUNT(DISTINCT gm.id)::int as actual_members_count,
        u.name as creator_name,
        u.avatar_url as creator_avatar,
        CASE WHEN user_gm.id IS NOT NULL OR g.created_by = $2 THEN TRUE ELSE FALSE END as is_member,
        CASE WHEN g.created_by = $2 OR user_gm.role = 'admin' THEN TRUE ELSE FALSE END as is_admin
      FROM groups g
      LEFT JOIN group_members gm ON gm.group_id = g.id
      LEFT JOIN group_members user_gm ON user_gm.group_id = g.id AND user_gm.user_id = $2
      LEFT JOIN users u ON u.id = g.created_by
      WHERE g.id = $1
      GROUP BY g.id, user_gm.id, user_gm.role, u.name, u.avatar_url
      LIMIT 1;
    `;
    const result = await db.query(query, [groupId, userId]);
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Group not found' });
    }

    return res.status(200).json({ success: true, group: result.rows[0] });
  } catch (error) {
    console.error('[getGroupById Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to load group details' });
  }
}

/**
 * Get all posts inside a group (visible to preview before joining, or after joining)
 */
async function getGroupPosts(req, res) {
  try {
    const groupId = parseInt(req.params.groupId, 10);
    const activeUserId = parseInt(req.query.userId || req.query.currentUserId || req.userId, 10) || 0;

    if (!groupId || isNaN(groupId)) {
      return res.status(400).json({ success: false, message: 'Valid groupId required' });
    }

    if (!db.isDBConnected()) {
      return res.status(200).json({ success: true, posts: [] });
    }

    await ensureGroupPostsSchema();

    const query = `
      SELECT p.*,
             COALESCE(author_u.avatar_url, p.author_avatar) AS author_avatar,
             COALESCE(author_u.name, p.author_name) AS author_name,
             COALESCE(author_u.designation, p.author_role) AS author_role,
             COALESCE((SELECT TRUE FROM post_likes pl WHERE pl.post_id = p.id AND pl.user_id = $2 LIMIT 1), FALSE) AS has_liked
      FROM posts p
      LEFT JOIN users author_u ON author_u.id = p.user_id
      WHERE p.group_id = $1
      ORDER BY p.created_at DESC
      LIMIT 60;
    `;
    const result = await db.query(query, [groupId, activeUserId]);
    return res.status(200).json({ success: true, posts: result.rows });
  } catch (error) {
    console.error('[getGroupPosts Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch group posts' });
  }
}

/**
 * Create a new post inside a group (requires membership)
 */
async function createGroupPost(req, res) {
  try {
    const groupId = parseInt(req.params.groupId, 10);
    const { userId, content, tags, imageUrl, videoUrl, mediaType, authorName, authorRole, authorAvatar } = req.body;
    const uid = parseInt(userId || req.userId, 10);

    if (!groupId || isNaN(groupId)) {
      return res.status(400).json({ success: false, message: 'Valid groupId required' });
    }
    if (!uid || isNaN(uid)) {
      return res.status(400).json({ success: false, message: 'Valid userId required' });
    }
    if ((!content || !content.trim()) && !imageUrl && !videoUrl) {
      return res.status(400).json({ success: false, message: 'Post text or media is required' });
    }

    if (!db.isDBConnected()) {
      return res.status(201).json({
        success: true,
        post: {
          id: Date.now(),
          group_id: groupId,
          user_id: uid,
          author_name: authorName || 'Member',
          author_role: authorRole || 'Member',
          author_avatar: authorAvatar || null,
          content: (content || '').trim(),
          image_url: imageUrl || null,
          likes_count: 0,
          comments_count: 0,
          created_at: new Date().toISOString(),
        },
      });
    }

    await ensureGroupPostsSchema();

    // Verify user is a member (or creator) of the group
    const memberCheck = await db.query(
      `SELECT 1 FROM group_members WHERE group_id = $1 AND user_id = $2
       UNION
       SELECT 1 FROM groups WHERE id = $1 AND created_by = $2
       LIMIT 1;`,
      [groupId, uid]
    );
    if (memberCheck.rows.length === 0) {
      return res.status(403).json({
        success: false,
        message: 'Please join this group before creating a post.',
      });
    }

    let resolvedName = authorName;
    let resolvedRole = authorRole;
    let resolvedAvatar = authorAvatar;
    if (!resolvedName || !resolvedAvatar) {
      const uRes = await db.query('SELECT name, designation, avatar_url FROM users WHERE id = $1', [uid]);
      if (uRes.rows[0]) {
        resolvedName = resolvedName || uRes.rows[0].name;
        resolvedRole = resolvedRole || uRes.rows[0].designation || 'Member';
        resolvedAvatar = resolvedAvatar || uRes.rows[0].avatar_url;
      }
    }

    const postVideo = videoUrl || (mediaType === 'video' ? imageUrl : null);
    const postImage = postVideo ? null : (imageUrl || null);
    const postMediaType = mediaType || (postVideo ? 'video' : 'image');

    const insertRes = await db.query(
      `INSERT INTO posts (user_id, group_id, author_name, author_role, author_avatar, content, tags, image_url, video_url, media_type, likes_count, comments_count)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 0, 0)
       RETURNING *;`,
      [
        uid,
        groupId,
        resolvedName || 'Fortaa Member',
        resolvedRole || 'Member',
        resolvedAvatar || null,
        (content || '').trim(),
        tags && tags.trim() ? tags.trim() : null,
        postImage,
        postVideo,
        postMediaType,
      ]
    );

    return res.status(201).json({
      success: true,
      message: 'Posted to group!',
      post: insertRes.rows[0],
    });
  } catch (error) {
    console.error('[createGroupPost Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to create group post' });
  }
}

/**
 * Share a group invite card directly with selected users via in-app chat
 */
async function shareGroupToUsers(req, res) {
  try {
    const groupId = parseInt(req.params.groupId, 10);
    const { senderId, recipientIds = [], note = '' } = req.body;
    const uid = parseInt(senderId || req.userId, 10);

    if (!groupId || isNaN(groupId) || !uid || isNaN(uid)) {
      return res.status(400).json({ success: false, message: 'Valid groupId and senderId required' });
    }
    const cleanRecipients = Array.isArray(recipientIds)
      ? [...new Set(recipientIds.map((r) => parseInt(r, 10)).filter((r) => r && !isNaN(r) && r !== uid))]
      : [];

    if (cleanRecipients.length === 0) {
      return res.status(400).json({ success: false, message: 'Select at least one user to share with.' });
    }

    if (!db.isDBConnected()) {
      return res.status(200).json({ success: true, sentCount: cleanRecipients.length });
    }

    const groupRes = await db.query(
      `SELECT g.id, g.name, g.category, g.description, g.icon_url,
              COUNT(gm.id)::int as actual_members_count
       FROM groups g
       LEFT JOIN group_members gm ON gm.group_id = g.id
       WHERE g.id = $1
       GROUP BY g.id
       LIMIT 1;`,
      [groupId]
    );
    if (groupRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Group not found' });
    }

    const grp = groupRes.rows[0];
    const inviteText = note.trim()
      ? `${note.trim()} — Check out "${grp.name}" group on Fortaa!`
      : `🤝 Invited you to view & join the group "${grp.name}" on Fortaa!`;

    const attachment = {
      type: 'group_invite',
      groupId: grp.id,
      groupName: grp.name,
      category: grp.category || 'Community',
      membersCount: grp.actual_members_count || 1,
      description: grp.description || 'Connect and collaborate with Fortaa leaders.',
      iconUrl: grp.icon_url || null,
      url: `/groups?groupId=${grp.id}`,
    };

    const payloadToSave = JSON.stringify({ text: inviteText, attachment });
    const { getIO } = require('../socket/chat.socket');
    const io = getIO();

    let sentCount = 0;
    for (const rid of cleanRecipients) {
      const insertRes = await db.query(
        `INSERT INTO messages (sender_id, receiver_id, text, is_read)
         VALUES ($1, $2, $3, FALSE)
         RETURNING id, sender_id, receiver_id, text, is_read, created_at;`,
        [uid, rid, payloadToSave]
      );
      const saved = insertRes.rows[0];
      sentCount += 1;

      if (io && saved) {
        const finalMsg = {
          ...saved,
          text: inviteText,
          attachment,
          status: 'sent',
        };
        io.to(`room_${rid}`).emit('new_message', finalMsg);
        io.to(`room_${uid}`).emit('message_sent', finalMsg);
      }
    }

    return res.status(200).json({
      success: true,
      message: `Group shared with ${sentCount} ${sentCount === 1 ? 'user' : 'users'}!`,
      sentCount,
    });
  } catch (error) {
    console.error('[shareGroupToUsers Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to share group' });
  }
}

/**
 * Record & broadcast a WhatsApp-style group activity message (e.g. admin promoted/removed member)
 */
async function emitGroupSystemEvent(groupId, actorUserId, eventText) {
  try {
    if (!db.isDBConnected() || !groupId || !actorUserId || !eventText) return;
    const attachment = { type: 'group_event', eventText };
    const payload = JSON.stringify({ text: eventText, attachment });
    const insertRes = await db.query(
      `INSERT INTO messages (sender_id, group_id, text, is_read)
       VALUES ($1, $2, $3, TRUE)
       RETURNING id, sender_id, group_id, text, created_at;`,
      [Number(actorUserId), Number(groupId), payload]
    );
    const saved = insertRes.rows[0];
    const { getIO } = require('../socket/chat.socket');
    const io = getIO();
    if (io && saved) {
      io.to(`group_${groupId}`).emit('new_message', {
        ...saved,
        receiver_id: `group_${groupId}`,
        group_id: Number(groupId),
        text: eventText,
        attachment,
        status: 'sent',
      });
    }
  } catch (err) {
    console.warn('[emitGroupSystemEvent warning]:', err.message);
  }
}

/**
 * Helper to check if actorUserId is an admin (creator or role='admin') of groupId
 */
async function checkGroupAdmin(groupId, actorUserId) {
  const gRes = await db.query('SELECT id, created_by FROM groups WHERE id = $1 LIMIT 1', [groupId]);
  if (gRes.rows.length === 0) return { exists: false, isAdmin: false, createdBy: null };
  const createdBy = gRes.rows[0].created_by;
  if (createdBy && Number(createdBy) === Number(actorUserId)) {
    return { exists: true, isAdmin: true, createdBy };
  }
  const mRes = await db.query(
    `SELECT role FROM group_members WHERE group_id = $1 AND user_id = $2 LIMIT 1`,
    [groupId, actorUserId]
  );
  return {
    exists: true,
    isAdmin: mRes.rows[0]?.role === 'admin',
    createdBy,
  };
}

/**
 * Add one or more members directly to a group — Admin only (WhatsApp style)
 */
async function addGroupMembers(req, res) {
  try {
    const groupId = parseInt(req.params.groupId, 10);
    const actorUserId = parseInt(req.body?.actorUserId || req.userId, 10);
    const rawMemberIds = Array.isArray(req.body?.memberIds) ? req.body.memberIds : [];
    const memberIds = [...new Set(rawMemberIds.map((id) => parseInt(id, 10)).filter((id) => id && !isNaN(id)))];

    if (!groupId || !actorUserId || memberIds.length === 0) {
      return res.status(400).json({ success: false, message: 'groupId, actorUserId, and memberIds are required' });
    }

    if (!db.isDBConnected()) {
      return res.status(200).json({ success: true, addedCount: memberIds.length, message: 'Members added' });
    }

    const perm = await checkGroupAdmin(groupId, actorUserId);
    if (!perm.exists) return res.status(404).json({ success: false, message: 'Group not found' });
    if (!perm.isAdmin) {
      return res.status(403).json({ success: false, message: 'Only group admins can add members.' });
    }

    let addedCount = 0;
    const addedNames = [];
    for (const uid of memberIds) {
      const ins = await db.query(
        `INSERT INTO group_members (group_id, user_id, role)
         VALUES ($1, $2, 'member')
         ON CONFLICT (group_id, user_id) DO NOTHING
         RETURNING user_id;`,
        [groupId, uid]
      );
      if (ins.rows.length > 0) {
        addedCount += 1;
        const uRes = await db.query('SELECT name FROM users WHERE id = $1 LIMIT 1', [uid]);
        if (uRes.rows[0]?.name) addedNames.push(uRes.rows[0].name);
      }
    }

    try {
      const countRes = await db.query('SELECT COUNT(*)::int as count FROM group_members WHERE group_id = $1', [groupId]);
      const currentCount = countRes.rows[0]?.count || 1;
      await db.query('UPDATE groups SET members = $1 WHERE id = $2', [`${currentCount} members`, groupId]);
    } catch {}

    if (addedCount > 0) {
      const actorRes = await db.query('SELECT name FROM users WHERE id = $1 LIMIT 1', [actorUserId]);
      const actorName = actorRes.rows[0]?.name || 'Admin';
      const label = addedNames.length > 0 ? addedNames.join(', ') : `${addedCount} user(s)`;
      await emitGroupSystemEvent(groupId, actorUserId, `${actorName} added ${label}`);
    }

    return res.status(200).json({
      success: true,
      addedCount,
      message: addedCount > 0 ? `Added ${addedCount} member(s) to group!` : 'Selected users are already members.',
    });
  } catch (error) {
    console.error('[addGroupMembers Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to add members' });
  }
}

/**
 * Edit group name, description, or category — Admin only
 */
async function updateGroupDetails(req, res) {
  try {
    const groupId = parseInt(req.params.groupId, 10);
    const actorUserId = parseInt(req.body?.actorUserId || req.userId, 10);
    const { name, description, category } = req.body;

    if (!groupId || !actorUserId) {
      return res.status(400).json({ success: false, message: 'groupId and actorUserId required' });
    }

    if (!db.isDBConnected()) {
      return res.status(200).json({ success: true, message: 'Group updated' });
    }

    const perm = await checkGroupAdmin(groupId, actorUserId);
    if (!perm.exists) return res.status(404).json({ success: false, message: 'Group not found' });
    if (!perm.isAdmin) {
      return res.status(403).json({ success: false, message: 'Only group admins can edit group info.' });
    }

    const upd = await db.query(
      `UPDATE groups
       SET name = COALESCE(NULLIF(TRIM($1), ''), name),
           description = COALESCE($2, description),
           category = COALESCE(NULLIF(TRIM($3), ''), category)
       WHERE id = $4
       RETURNING *;`,
      [name || null, description !== undefined ? String(description).trim() : null, category || null, groupId]
    );

    const actorRes = await db.query('SELECT name FROM users WHERE id = $1 LIMIT 1', [actorUserId]);
    const actorName = actorRes.rows[0]?.name || 'Admin';
    await emitGroupSystemEvent(groupId, actorUserId, `${actorName} updated group info`);

    return res.status(200).json({
      success: true,
      group: upd.rows[0],
      message: 'Group details updated!',
    });
  } catch (error) {
    console.error('[updateGroupDetails Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to update group' });
  }
}

/**
 * Promote/Demote a group member (Make Admin / Dismiss Admin) — Admin only
 */
async function updateGroupMemberRole(req, res) {
  try {
    const groupId = parseInt(req.params.groupId, 10);
    const targetUserId = parseInt(req.params.targetUserId, 10);
    const actorUserId = parseInt(req.body?.actorUserId || req.userId, 10);
    const nextRole = String(req.body?.role || '').trim().toLowerCase() === 'admin' ? 'admin' : 'member';

    if (!groupId || !targetUserId || !actorUserId) {
      return res.status(400).json({ success: false, message: 'groupId, targetUserId, and actorUserId are required' });
    }

    if (!db.isDBConnected()) {
      return res.status(200).json({ success: true, role: nextRole, message: `Updated role to ${nextRole}` });
    }

    const perm = await checkGroupAdmin(groupId, actorUserId);
    if (!perm.exists) {
      return res.status(404).json({ success: false, message: 'Group not found' });
    }
    if (!perm.isAdmin) {
      return res.status(403).json({ success: false, message: 'Only group admins can change member roles.' });
    }
    if (perm.createdBy && Number(perm.createdBy) === targetUserId && nextRole !== 'admin') {
      return res.status(400).json({ success: false, message: 'Group creator cannot be removed from admin role.' });
    }

    const upd = await db.query(
      `UPDATE group_members SET role = $1 WHERE group_id = $2 AND user_id = $3 RETURNING *`,
      [nextRole, groupId, targetUserId]
    );
    if (upd.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'User is not a member of this group' });
    }

    const [actorRes, targetRes] = await Promise.all([
      db.query('SELECT name FROM users WHERE id = $1 LIMIT 1', [actorUserId]),
      db.query('SELECT name FROM users WHERE id = $1 LIMIT 1', [targetUserId]),
    ]);
    const actorName = actorRes.rows[0]?.name || 'Admin';
    const targetName = targetRes.rows[0]?.name || 'a member';
    await emitGroupSystemEvent(
      groupId,
      actorUserId,
      nextRole === 'admin' ? `${actorName} made ${targetName} an admin` : `${actorName} dismissed ${targetName} as admin`
    );

    return res.status(200).json({
      success: true,
      role: nextRole,
      message: nextRole === 'admin' ? 'Member is now a Group Admin!' : 'Removed admin role.',
    });
  } catch (error) {
    console.error('[updateGroupMemberRole Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to update member role' });
  }
}

/**
 * Remove a member from a group — Admin only
 */
async function removeGroupMember(req, res) {
  try {
    const groupId = parseInt(req.params.groupId, 10);
    const targetUserId = parseInt(req.params.targetUserId, 10);
    const actorUserId = parseInt(req.body?.actorUserId || req.query.actorUserId || req.userId, 10);

    if (!groupId || !targetUserId || !actorUserId) {
      return res.status(400).json({ success: false, message: 'groupId, targetUserId, and actorUserId are required' });
    }

    if (!db.isDBConnected()) {
      return res.status(200).json({ success: true, message: 'Member removed from group' });
    }

    const perm = await checkGroupAdmin(groupId, actorUserId);
    if (!perm.exists) {
      return res.status(404).json({ success: false, message: 'Group not found' });
    }
    if (!perm.isAdmin) {
      return res.status(403).json({ success: false, message: 'Only group admins can remove members.' });
    }
    if (perm.createdBy && Number(perm.createdBy) === targetUserId) {
      return res.status(400).json({ success: false, message: 'Group creator cannot be removed.' });
    }
    if (actorUserId === targetUserId) {
      return res.status(400).json({ success: false, message: 'Use Leave Group to remove yourself.' });
    }

    const targetRes = await db.query('SELECT name FROM users WHERE id = $1 LIMIT 1', [targetUserId]);
    const targetName = targetRes.rows[0]?.name || 'a member';

    await db.query('DELETE FROM group_members WHERE group_id = $1 AND user_id = $2', [groupId, targetUserId]);

    try {
      const countRes = await db.query('SELECT COUNT(*)::int as count FROM group_members WHERE group_id = $1', [groupId]);
      const currentCount = countRes.rows[0]?.count || 1;
      await db.query('UPDATE groups SET members = $1 WHERE id = $2', [`${currentCount} members`, groupId]);
    } catch {}

    const actorRes = await db.query('SELECT name FROM users WHERE id = $1 LIMIT 1', [actorUserId]);
    const actorName = actorRes.rows[0]?.name || 'Admin';
    await emitGroupSystemEvent(groupId, actorUserId, `${actorName} removed ${targetName}`);

    return res.status(200).json({
      success: true,
      message: 'Member removed from group.',
    });
  } catch (error) {
    console.error('[removeGroupMember Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to remove member' });
  }
}

module.exports = {
  getAllGroups,
  getGroupById,
  joinGroup,
  leaveGroup,
  createGroup,
  getUserGroups,
  getGroupMembers,
  addGroupMembers,
  updateGroupDetails,
  updateGroupMemberRole,
  removeGroupMember,
  getGroupPosts,
  createGroupPost,
  shareGroupToUsers,
};
