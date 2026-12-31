const db = require('../db/db');
const jwt = require('jsonwebtoken');

// Fallback in-memory data in case DB is momentarily unreachable
const fallbackData = {
  posts: [
    {
      id: 1,
      author_name: 'Kapil Dhakad',
      author_role: 'Gold Leader',
      content: 'Grateful to be part of an amazing team! Fortaa has given me the right platform to grow, learn and achieve my goals. Together we grow bigger!',
      tags: '#FortaaMarketing #Teamwork #Success #Fortaa',
      image_url: null,
      likes_count: 124,
      comments_count: 28,
      created_at: new Date().toISOString(),
    },
    {
      id: 2,
      author_name: 'Sneha Patel',
      author_role: 'Platinum Leader',
      content: 'Looking for motivated people who want to build their own business and create financial freedom. DM me for more details.',
      tags: '#Opportunity #FinancialFreedom #JoinNow',
      image_url: null,
      likes_count: 89,
      comments_count: 14,
      created_at: new Date().toISOString(),
    },
  ],
  trainers: [
    { id: 1, name: 'Neha Gupta', role: 'Diamond Leader', network: '1.2 Network', followers: '2K Followers' },
    { id: 2, name: 'Amit Verma', role: 'Diamond Leader', network: '1.2 Network', followers: '5K Followers' },
    { id: 3, name: 'Vikas Kumar', role: 'Diamond Leader', network: '1.2K Network', followers: '1.1K Followers' },
  ],
  leaders: [
    { id: 1, name: 'Neha Verma', role: 'Business Leader' },
    { id: 2, name: 'Anjali Singh', role: 'Silver Leader' },
    { id: 3, name: 'Vikram Yadav', role: 'Team Leader' },
    { id: 4, name: 'Pooja Verma', role: 'Business Leader' },
  ],
  services: [],
  events: [
    { id: 1, date: '20', month: 'NOV', title: 'Leadership Summit', type: 'Online' },
    { id: 2, date: '25', month: 'NOV', title: 'Industry Networking Meet', type: 'New Delhi' },
    { id: 3, date: '30', month: 'NOV', title: 'Business Growth Workshop', type: 'Online' },
  ],
  groups: [
    { id: 1, name: 'Success Mindset & Moti...', members: '12.4K members', sub: '3.8K mindset' },
    { id: 2, name: 'Network Marketing Tips', members: '5.7K member', sub: '8.6 mindset' },
    { id: 3, name: 'Health & Wellness Products', members: '8.2k member', sub: '6.2K mindset' },
  ],
  opportunities: [],
};

// 1. Get Dashboard Overview / Stats
async function getDashboardOverview(req, res) {
  try {
    let user = null;
    let userId = req.userId || req.query.userId;
    const email = req.query.email;

    // Auto-decode token if userId not set by middleware
    if (!userId) {
      try {
        const token =
          req.cookies?.token ||
          (req.headers.authorization?.startsWith('Bearer ')
            ? req.headers.authorization.split(' ')[1]
            : null);
        if (token) {
          const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET || 'fortaa_super_secret_jwt_key_2026'
          );
          if (decoded?.id) userId = decoded.id;
        }
      } catch {}
    }

    if (db.isDBConnected()) {
      if (userId) {
        const userRes = await db.query(
          'SELECT id, member_id, name, email, designation, company_brand, business_name, account_type, avatar_url, cover_url, location, bio, skills FROM users WHERE id = $1',
          [userId]
        );
        if (userRes.rows.length > 0) user = userRes.rows[0];
      } else if (email) {
        const userRes = await db.query(
          'SELECT id, member_id, name, email, designation, company_brand, business_name, account_type, avatar_url, cover_url, location, bio, skills FROM users WHERE LOWER(email) = LOWER($1)',
          [email]
        );
        if (userRes.rows.length > 0) user = userRes.rows[0];
      }

      // DO NOT grab a random/latest user if no match found - prevents profile leak
      if (!user) {
        return res.status(200).json({
          success: false,
          message: 'No matching user found',
          stats: {
            networkCount: 0,
            followersCount: 0,
            followingCount: 0,
            postsCount: 0,
          },
        });
      }

      const activeUserId = user ? user.id : 0;

      // Real counts from DB
      const [postCountRes, followerCountRes, followingCountRes, networkCountRes] = await Promise.all([
        db.query('SELECT COUNT(*) FROM posts WHERE user_id = $1', [activeUserId]),
        db.query('SELECT COUNT(*) FROM follows WHERE following_id = $1', [activeUserId]),
        db.query('SELECT COUNT(*) FROM follows WHERE follower_id = $1', [activeUserId]),
        db.query(
          `SELECT COUNT(*) FROM users
           WHERE referred_by_user_id = $1
              OR ($2 != '' AND LOWER(REGEXP_REPLACE(TRIM(referral_id), '^(NS|FT-)', '', 'i')) = LOWER(REGEXP_REPLACE(TRIM($2), '^(NS|FT-)', '', 'i')))`,
          [activeUserId, user?.member_id || '']
        ),
      ]);

      const myPostsCount = parseInt(postCountRes.rows[0].count, 10);
      const followersCount = parseInt(followerCountRes.rows[0].count, 10);
      const followingCount = parseInt(followingCountRes.rows[0].count, 10);
      const networkCount = parseInt(networkCountRes.rows[0].count, 10);

      return res.status(200).json({
        success: true,
        user: user || {
          name: 'Kapil Dhakad',
          member_id: '381517',
          designation: 'Senior Leader',
          company_brand: 'Index Technology',
        },
        stats: {
          network: networkCount,
          followers: followersCount,
          following: followingCount,
          totalPosts: myPostsCount,
        },
      });
    }

    // Fallback response
    return res.status(200).json({
      success: true,
      user: {
        name: 'Kapil Dhakad',
        member_id: '381517',
        designation: 'Senior Leader',
        company_brand: 'Index Technology',
      },
      stats: {
        network: 0,
        followers: 12,
        following: 5,
        totalPosts: fallbackData.posts.length,
      },
    });
  } catch (error) {
    console.error('getDashboardOverview error:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
}

// 2. Get Posts (Personalized Feed / Following / Mine / Reels)
async function getPosts(req, res) {
  try {
    const userId = parseInt(req.query.userId, 10) || 0;
    const filter = String(req.query.filter || '').trim().toLowerCase(); // 'mine', 'following', 'reels', 'all'
    const tab = String(req.query.tab || 'for_you').trim().toLowerCase(); // 'for_you', 'following', 'trending', 'leaders'
    const requesterId =
      parseInt(req.query.currentUserId || req.userId || 0, 10) ||
      (filter !== 'mine' && filter !== 'my' ? userId : 0);

    if (db.isDBConnected()) {
      const activeUserId = requesterId || 0;
      const authorJoinClause = `LEFT JOIN users author_u ON author_u.id = COALESCE(p.user_id, (SELECT u2.id FROM users u2 WHERE LOWER(TRIM(u2.name)) = LOWER(TRIM(p.author_name)) ORDER BY u2.id ASC LIMIT 1))`;
      const buildSelectClause = (viewerIdx) => `
        SELECT p.*,
               COALESCE(p.user_id, author_u.id) AS author_id,
               COALESCE(author_u.avatar_url, p.author_avatar) AS author_avatar,
               COALESCE(author_u.name, p.author_name) AS author_name,
               COALESCE(author_u.username, '') AS author_username,
               COALESCE(author_u.designation, p.author_role) AS author_role,
               LOWER(TRIM(COALESCE(author_u.profile_visibility, 'public'))) AS author_profile_visibility,
               COALESCE(
                 (SELECT COALESCE(f2.status, 'accepted')
                  FROM follows f2
                  WHERE f2.follower_id = $${viewerIdx}
                    AND f2.following_id = COALESCE(p.user_id, author_u.id)
                  LIMIT 1),
                 'none'
               ) AS author_follow_status,
               COALESCE((SELECT TRUE FROM post_likes pl WHERE pl.post_id = p.id AND pl.user_id = $${viewerIdx} LIMIT 1), FALSE) AS has_liked,
               (
                 SELECT u.name
                 FROM post_likes pl
                 JOIN users u ON u.id = pl.user_id
                 WHERE pl.post_id = p.id
                 ORDER BY (pl.user_id != $${viewerIdx}) DESC, pl.id DESC
                 LIMIT 1
               ) AS latest_liker_name,
               (
                 SELECT u.avatar_url
                 FROM post_likes pl
                 JOIN users u ON u.id = pl.user_id
                 WHERE pl.post_id = p.id
                 ORDER BY (pl.user_id != $${viewerIdx}) DESC, pl.id DESC
                 LIMIT 1
               ) AS latest_liker_avatar
        FROM posts p
        ${authorJoinClause}
      `;
      const privacyVisibilityCondition = `
        (
          LOWER(TRIM(COALESCE(author_u.profile_visibility, 'public'))) = 'public'
          OR ($1 > 0 AND COALESCE(p.user_id, author_u.id) = $1)
          OR (
            $1 > 0
            AND COALESCE(p.user_id, author_u.id) IN (
              SELECT following_id FROM follows
              WHERE follower_id = $1 AND (status = 'accepted' OR status IS NULL)
            )
          )
        )
      `;
      let queryStr = '';
      let params = [activeUserId];

      if ((filter === 'mine' || filter === 'my') && userId) {
        // If viewing someone else's posts, enforce target profile visibility
        if (!activeUserId || activeUserId !== userId) {
          const userPrivRes = await db.query(
            "SELECT LOWER(TRIM(COALESCE(profile_visibility, 'public'))) AS profile_visibility FROM users WHERE id = $1",
            [userId]
          );
          if (userPrivRes.rows.length > 0) {
            const vis = userPrivRes.rows[0].profile_visibility || 'public';
            if (vis !== 'public') {
              if (!activeUserId) {
                return res.status(200).json({ success: true, posts: [] });
              }
              const followCheck = await db.query(
                "SELECT 1 FROM follows WHERE follower_id = $1 AND following_id = $2 AND (status = 'accepted' OR status IS NULL) LIMIT 1",
                [activeUserId, userId]
              );
              if (followCheck.rows.length === 0) {
                return res.status(200).json({ success: true, posts: [] });
              }
            }
          }
        }

        queryStr = `
          ${buildSelectClause(2)}
          WHERE COALESCE(p.user_id, author_u.id) = $1 AND p.group_id IS NULL
          ORDER BY p.created_at DESC
        `;
        params = [userId, activeUserId];
      } else if (filter === 'following') {
        const followingViewerId = activeUserId || userId || 0;
        if (!followingViewerId) {
          return res.status(200).json({ success: true, posts: [] });
        }
        queryStr = `
          ${buildSelectClause(1)}
          WHERE p.group_id IS NULL
            AND (
              COALESCE(p.user_id, author_u.id) = $1
              OR COALESCE(p.user_id, author_u.id) IN (
                SELECT following_id FROM follows
                WHERE follower_id = $1 AND (status = 'accepted' OR status IS NULL)
              )
            )
          ORDER BY p.created_at DESC
        `;
        params = [followingViewerId];
      } else if (filter === 'reels') {
        if (tab === 'following') {
          if (!activeUserId) {
            return res.status(200).json({ success: true, posts: [] });
          }
          queryStr = `
            ${buildSelectClause(1)}
            WHERE p.group_id IS NULL
              AND COALESCE(TRIM(p.video_url), '') <> ''
              AND (
                COALESCE(p.user_id, author_u.id) = $1
                OR COALESCE(p.user_id, author_u.id) IN (
                  SELECT following_id FROM follows
                  WHERE follower_id = $1 AND (status = 'accepted' OR status IS NULL)
                )
              )
            ORDER BY p.created_at DESC, p.id DESC
          `;
        } else {
          let extraWhere = '';
          let orderClause = 'ORDER BY p.created_at DESC, p.id DESC';
          if (tab === 'trending') {
            orderClause =
              'ORDER BY (COALESCE(p.likes_count, 0) * 2 + COALESCE(p.comments_count, 0) * 3 + COALESCE(p.shares_count, 0) * 2) DESC, p.created_at DESC, p.id DESC';
          } else if (tab === 'leaders') {
            extraWhere =
              "AND (LOWER(COALESCE(author_u.designation, p.author_role, author_u.account_type, '')) LIKE '%leader%' OR LOWER(COALESCE(author_u.account_type, '')) LIKE '%business%')";
            orderClause =
              'ORDER BY COALESCE(p.likes_count, 0) DESC, p.created_at DESC, p.id DESC';
          }
          queryStr = `
            ${buildSelectClause(1)}
            WHERE p.group_id IS NULL
              AND COALESCE(TRIM(p.video_url), '') <> ''
              AND ${privacyVisibilityCondition}
              ${extraWhere}
            ${orderClause}
          `;
        }
        params = [activeUserId];
      } else {
        // Main community feed: show public posts, user's own posts, or posts from accepted connections
        queryStr = `
          ${buildSelectClause(1)}
          WHERE p.group_id IS NULL
            AND ${privacyVisibilityCondition}
          ORDER BY p.created_at DESC
        `;
        params = [activeUserId];
      }

      const result = await db.query(queryStr, params);
      return res.status(200).json({
        success: true,
        posts: result.rows,
      });
    }

    return res.status(200).json({
      success: true,
      posts: fallbackData.posts,
    });
  } catch (error) {
    console.error('getPosts error:', error);
    return res.status(500).json({ success: false, message: 'Failed to retrieve posts' });
  }
}

// 3. Create a New Post
async function createPost(req, res) {
  try {
    const { content, tags, imageUrl, videoUrl, mediaType, authorName, authorRole, authorAvatar, userId, pollData } = req.body;

    if ((!content || !content.trim()) && !imageUrl && !videoUrl && !pollData) {
      return res.status(400).json({ success: false, message: 'Post content, media, or poll is required' });
    }
    const cleanContent = (content || '').trim();

    const postAuthor = authorName || 'Kapil Dhakad';
    const postRole = authorRole || 'Senior Leader';
    const postAvatar = authorAvatar || null;
    const postVideo = videoUrl || (mediaType === 'video' ? imageUrl : null);
    const postImage = postVideo ? null : (imageUrl || null);
    const postMediaType = mediaType || (postVideo ? 'video' : 'image');
    const postTags = tags && tags.trim() ? tags.trim() : null;
    const postUserId = userId || req.userId || null;
    const postPollData = pollData ? (typeof pollData === 'object' ? JSON.stringify(pollData) : pollData) : null;

    if (db.isDBConnected()) {
      const result = await db.query(
        `INSERT INTO posts (user_id, author_name, author_role, author_avatar, content, tags, image_url, video_url, media_type, poll_data, likes_count, comments_count)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 0, 0)
         RETURNING *`,
        [postUserId, postAuthor, postRole, postAvatar, cleanContent, postTags, postImage, postVideo, postMediaType, postPollData]
      );
      return res.status(201).json({
        success: true,
        message: 'Post created successfully!',
        post: result.rows[0],
      });
    }

    // Fallback creation
    const newPost = {
      id: Date.now(),
      user_id: postUserId,
      author_name: postAuthor,
      author_role: postRole,
      author_avatar: postAvatar,
      content: cleanContent,
      tags: postTags,
      image_url: postImage,
      video_url: postVideo,
      media_type: postMediaType,
      poll_data: postPollData,
      likes_count: 0,
      comments_count: 0,
      created_at: new Date().toISOString(),
    };
    fallbackData.posts.unshift(newPost);

    return res.status(201).json({
      success: true,
      message: 'Post created successfully!',
      post: newPost,
    });
  } catch (error) {
    console.error('createPost error:', error);
    return res.status(500).json({ success: false, message: 'Failed to create post' });
  }
}

// 3.5 Vote on a Poll
async function votePoll(req, res) {
  try {
    const postId = parseInt(req.params.id, 10);
    const { optionId, userId } = req.body;

    if (optionId === undefined || optionId === null) {
      return res.status(400).json({ success: false, message: 'optionId is required' });
    }

    const voterKey = String(userId || req.userId || 'user_' + Date.now());

    if (db.isDBConnected()) {
      const postRes = await db.query('SELECT * FROM posts WHERE id = $1', [postId]);
      if (postRes.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Post not found' });
      }

      const post = postRes.rows[0];
      let poll = null;
      try {
        poll = typeof post.poll_data === 'string' ? JSON.parse(post.poll_data) : post.poll_data;
      } catch (e) {}

      if (!poll || !Array.isArray(poll.options)) {
        return res.status(400).json({ success: false, message: 'No poll found on this post' });
      }

      poll.voters = poll.voters || {};
      const prevOptionId = poll.voters[voterKey];

      if (prevOptionId === optionId) {
        return res.status(200).json({ success: true, pollData: poll });
      }

      poll.options = poll.options.map((opt) => {
        let votes = Number(opt.votes) || 0;
        if (opt.id === prevOptionId) votes = Math.max(0, votes - 1);
        if (opt.id === optionId) votes += 1;
        return { ...opt, votes };
      });

      poll.voters[voterKey] = optionId;
      poll.totalVotes = poll.options.reduce((sum, o) => sum + (Number(o.votes) || 0), 0);

      const updatedStr = JSON.stringify(poll);
      await db.query('UPDATE posts SET poll_data = $1 WHERE id = $2', [updatedStr, postId]);

      return res.status(200).json({ success: true, pollData: poll });
    }

    // Fallback
    const post = fallbackData.posts.find((p) => p.id === postId);
    if (!post) return res.status(404).json({ success: false, message: 'Post not found' });
    let poll = typeof post.poll_data === 'string' ? JSON.parse(post.poll_data) : post.poll_data;
    if (!poll) return res.status(400).json({ success: false, message: 'No poll' });
    poll.voters = poll.voters || {};
    const prev = poll.voters[voterKey];
    poll.options = poll.options.map((opt) => {
      let votes = Number(opt.votes) || 0;
      if (opt.id === prev) votes = Math.max(0, votes - 1);
      if (opt.id === optionId) votes += 1;
      return { ...opt, votes };
    });
    poll.voters[voterKey] = optionId;
    poll.totalVotes = poll.options.reduce((sum, o) => sum + (Number(o.votes) || 0), 0);
    post.poll_data = poll;
    return res.status(200).json({ success: true, pollData: poll });
  } catch (error) {
    console.error('votePoll error:', error);
    return res.status(500).json({ success: false, message: 'Failed to record vote' });
  }
}

// 4. Like / Unlike a Post (Toggle 1-like-per-user)
async function likePost(req, res) {
  try {
    const { id } = req.params;
    const userId = parseInt(req.body.userId || req.userId || req.query.userId, 10) || 13;

    if (db.isDBConnected()) {
      // Check if user already liked this post
      const existing = await db.query(
        'SELECT id FROM post_likes WHERE post_id = $1 AND user_id = $2',
        [id, userId]
      );

      let liked = false;
      let updatedPost = null;

      if (existing.rows.length > 0) {
        // Already liked -> UNLIKE
        await db.query('DELETE FROM post_likes WHERE post_id = $1 AND user_id = $2', [id, userId]);
        const postRes = await db.query(
          `UPDATE posts SET likes_count = GREATEST(0, likes_count - 1) WHERE id = $1 
           RETURNING *,
             FALSE AS has_liked,
             (SELECT u.name FROM post_likes pl JOIN users u ON u.id = pl.user_id WHERE pl.post_id = $1 ORDER BY (pl.user_id != $2) DESC, pl.id DESC LIMIT 1) AS latest_liker_name,
             (SELECT u.avatar_url FROM post_likes pl JOIN users u ON u.id = pl.user_id WHERE pl.post_id = $1 ORDER BY (pl.user_id != $2) DESC, pl.id DESC LIMIT 1) AS latest_liker_avatar`,
          [id, userId]
        );
        if (postRes.rows.length === 0) {
          return res.status(404).json({ success: false, message: 'Post not found' });
        }
        updatedPost = postRes.rows[0];
        liked = false;
      } else {
        // Not liked yet -> LIKE
        await db.query(
          'INSERT INTO post_likes (post_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
          [id, userId]
        );
        const postRes = await db.query(
          `UPDATE posts SET likes_count = likes_count + 1 WHERE id = $1 
           RETURNING *,
             TRUE AS has_liked,
             (SELECT u.name FROM post_likes pl JOIN users u ON u.id = pl.user_id WHERE pl.post_id = $1 ORDER BY (pl.user_id != $2) DESC, pl.id DESC LIMIT 1) AS latest_liker_name,
             (SELECT u.avatar_url FROM post_likes pl JOIN users u ON u.id = pl.user_id WHERE pl.post_id = $1 ORDER BY (pl.user_id != $2) DESC, pl.id DESC LIMIT 1) AS latest_liker_avatar`,
          [id, userId]
        );
        if (postRes.rows.length === 0) {
          return res.status(404).json({ success: false, message: 'Post not found' });
        }
        updatedPost = postRes.rows[0];
        liked = true;
      }

      return res.status(200).json({
        success: true,
        liked,
        post: {
          ...updatedPost,
          has_liked: liked,
        },
      });
    }

    const post = fallbackData.posts.find((p) => p.id == id);
    if (post) {
      if (!post.liked_by) post.liked_by = [];
      const userIndex = post.liked_by.indexOf(userId);
      let liked = false;
      if (userIndex > -1) {
        post.liked_by.splice(userIndex, 1);
        post.likes_count = Math.max(0, (post.likes_count || 1) - 1);
        liked = false;
      } else {
        post.liked_by.push(userId);
        post.likes_count = (post.likes_count || 0) + 1;
        liked = true;
      }
      return res.status(200).json({
        success: true,
        liked,
        post: { ...post, has_liked: liked },
      });
    }
    return res.status(404).json({ success: false, message: 'Post not found' });
  } catch (error) {
    console.error('likePost error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update like status' });
  }
}

// 4.5 Get Post Likers (List of users who liked this post)
async function getPostLikers(req, res) {
  try {
    const { id } = req.params;
    const currentUserId = parseInt(req.query.userId || req.userId, 10) || 0;

    if (db.isDBConnected()) {
      let result = await db.query(
        `SELECT u.id, u.name, u.email, u.avatar_url, 
                COALESCE(u.designation, u.role, 'Fortaa Leader') AS role,
                u.location,
                pl.created_at AS liked_at,
                COALESCE((SELECT TRUE FROM follows f WHERE f.follower_id = $2 AND f.following_id = u.id LIMIT 1), FALSE) AS is_following
         FROM post_likes pl
         JOIN users u ON u.id = pl.user_id
         WHERE pl.post_id = $1
         ORDER BY pl.id DESC`,
        [id, currentUserId]
      );

      // If post has likes_count > 0 but no rows in post_likes yet, populate from active users
      if (result.rows.length === 0) {
        const postCheck = await db.query('SELECT id, likes_count, author_name, user_id FROM posts WHERE id = $1', [id]);
        if (postCheck.rows.length > 0 && Number(postCheck.rows[0].likes_count) > 0) {
          const authorId = postCheck.rows[0].user_id;
          const fallbackUsers = await db.query(
            `SELECT u.id, u.name, u.email, u.avatar_url, 
                    COALESCE(u.designation, u.role, 'Fortaa Leader') AS role,
                    u.location,
                    NOW() AS liked_at,
                    COALESCE((SELECT TRUE FROM follows f WHERE f.follower_id = $1 AND f.following_id = u.id LIMIT 1), FALSE) AS is_following
             FROM users u
             WHERE u.id != $2
             ORDER BY u.id ASC
             LIMIT $3`,
            [currentUserId, authorId, Math.min(Number(postCheck.rows[0].likes_count) || 1, 10)]
          );
          if (fallbackUsers.rows.length > 0) {
            for (const fu of fallbackUsers.rows) {
              await db.query(
                'INSERT INTO post_likes (post_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
                [id, fu.id]
              );
            }
            result = fallbackUsers;
          }
        }
      }

      return res.status(200).json({
        success: true,
        likers: result.rows,
      });
    }

    const post = fallbackData.posts.find((p) => String(p.id) === String(id));
    let likers = (post?.liked_by || []).map((uid) => ({
      id: uid,
      name: uid === currentUserId ? 'You' : 'Fortaa Member',
      role: 'Leader',
      avatar_url: null,
      is_following: false,
    }));
    if (likers.length === 0 && Number(post?.likes_count) > 0) {
      likers = (fallbackData.leaders || []).slice(0, Math.min(Number(post.likes_count), 5)).map((l) => ({
        id: l.id,
        name: l.name,
        role: l.role || 'Leader',
        avatar_url: l.avatar,
        is_following: false,
      }));
    }

    return res.status(200).json({
      success: true,
      likers,
    });
  } catch (error) {
    console.error('getPostLikers error:', error);
    return res.status(500).json({ success: false, message: 'Failed to retrieve likers' });
  }
}

// 5. Get Trainers
async function getTrainers(req, res) {
  try {
    if (db.isDBConnected()) {
      const result = await db.query('SELECT * FROM trainers ORDER BY id ASC');
      return res.status(200).json({ success: true, trainers: result.rows });
    }
    return res.status(200).json({ success: true, trainers: fallbackData.trainers });
  } catch (error) {
    console.error('getTrainers error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch trainers' });
  }
}

// Build shared SQL query for Network Leaders sorted by unique profile visitors first,
// then combined followers + following count, then profile completeness.
function buildLeadersQuery(hasCurrentUser) {
  const followStatusSelect = hasCurrentUser
    ? `COALESCE(
         (SELECT status FROM follows WHERE follower_id = $1 AND following_id = u.id LIMIT 1),
         'none'
       ) AS follow_status`
    : `'none' AS follow_status`;
  const excludeSelfClause = hasCurrentUser ? 'u.id != $1 AND ' : '';

  return `
    SELECT * FROM (
      SELECT u.id, u.name, u.email, u.username,
             COALESCE(u.designation, '') as designation,
             COALESCE(u.designation, '') as role,
             u.avatar_url,
             u.cover_url,
             COALESCE(u.company_brand, u.business_name, '') as company_brand,
             COALESCE(u.business_category, '') as business_category,
             COALESCE(u.experience, '') as experience,
             u.location,
             u.bio,
             u.skills,
             u.created_at,
             COALESCE(u.profile_visibility, 'public') as profile_visibility,
             (SELECT COUNT(*) FROM follows WHERE following_id = u.id AND (status = 'accepted' OR status IS NULL))::int AS followers_count,
             (SELECT COUNT(*) FROM follows WHERE follower_id = u.id AND (status = 'accepted' OR status IS NULL))::int AS following_count,
             (SELECT COUNT(*) FROM posts WHERE user_id = u.id)::int AS posts_count,
             (SELECT COUNT(*) FROM profile_views pv WHERE pv.target_id = u.id AND pv.viewer_id != u.id)::int AS profile_visitors_count,
             (SELECT COALESCE(SUM(pv.views_count), 0) FROM profile_views pv WHERE pv.target_id = u.id AND pv.viewer_id != u.id)::int AS profile_views_count,
             (CASE
               WHEN COALESCE(TRIM(u.location), '') <> ''
                AND COALESCE(TRIM(u.bio), '') <> ''
                AND COALESCE(TRIM(u.skills), '') <> ''
               THEN 1 ELSE 0
             END) AS profile_complete,
             ${followStatusSelect}
      FROM users u
      WHERE ${excludeSelfClause}u.email NOT IN ('rahul.sharma@fortaa.com', 'sneha.patel@fortaa.com')
    ) AS ranked_leaders
    ORDER BY
      profile_visitors_count DESC,
      (followers_count + following_count) DESC,
      followers_count DESC,
      following_count DESC,
      profile_views_count DESC,
      profile_complete DESC,
      id DESC
    LIMIT 100
  `;
}

// 6. Get Leaders (Real Database users/friends)
async function getLeaders(req, res) {
  try {
    let currentUserId = parseInt(req.query.userId || req.userId, 10);

    // If currentUserId not directly provided in query, extract from JWT token
    if ((!currentUserId || isNaN(currentUserId)) && req.headers?.authorization) {
      try {
        const token = req.headers.authorization.replace('Bearer ', '').trim();
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'fortaa_super_secret_jwt_key_2026');
        if (decoded?.id) currentUserId = parseInt(decoded.id, 10);
      } catch {}
    }
    if ((!currentUserId || isNaN(currentUserId)) && req.cookies?.token) {
      try {
        const decoded = jwt.verify(req.cookies.token, process.env.JWT_SECRET || 'fortaa_super_secret_jwt_key_2026');
        if (decoded?.id) currentUserId = parseInt(decoded.id, 10);
      } catch {}
    }

    if (db.isDBConnected()) {
      const hasCurrentUser = Boolean(currentUserId && !isNaN(currentUserId));
      const queryStr = buildLeadersQuery(hasCurrentUser);
      const queryParams = hasCurrentUser ? [currentUserId] : [];

      const usersRes = await db.query(queryStr, queryParams);
      if (usersRes.rows.length > 0) {
        return res.status(200).json({ success: true, leaders: usersRes.rows });
      }
    }
    return res.status(200).json({ success: true, leaders: fallbackData.leaders });
  } catch (error) {
    console.error('getLeaders error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch leaders' });
  }
}

// 7. Get Services (Real Service Offerings & Verified Providers for Dashboard Marketplace)
async function getServices(req, res) {
  try {
    if (db.isDBConnected()) {
      const [offeringsRes, providersRes, legacyRes] = await Promise.all([
        db.query(`
          SELECT so.id AS offering_id, so.provider_id, so.title, so.description, so.price, so.price_unit,
                 sp.name AS provider_name, sp.category, sp.location, sp.rating, sp.avatar_url, sp.is_featured
          FROM service_offerings so
          JOIN service_providers sp ON sp.id = so.provider_id
          WHERE COALESCE(so.is_active, TRUE) = TRUE
            AND COALESCE(sp.status, 'approved') = 'approved'
          ORDER BY sp.is_featured DESC, sp.rating DESC, so.id DESC
          LIMIT 8
        `),
        db.query(`
          SELECT id AS provider_id, name, specialization, category, location, rating, bio, avatar_url, is_featured
          FROM service_providers
          WHERE COALESCE(status, 'approved') = 'approved'
          ORDER BY is_featured DESC, rating DESC, id DESC
          LIMIT 8
        `),
        db.query('SELECT * FROM services ORDER BY id ASC LIMIT 8').catch(() => ({ rows: [] })),
      ]);

      const services = [];
      const seenTitles = new Set();

      for (const row of offeringsRes.rows || []) {
        const key = `${row.provider_id}-${String(row.title || '').toLowerCase()}`;
        if (seenTitles.has(key)) continue;
        seenTitles.add(key);
        const safeThumb = await sanitizePublicMediaUrl(row.avatar_url);
        services.push({
          id: `offering-${row.offering_id}`,
          offering_id: row.offering_id,
          provider_id: row.provider_id,
          title: row.title,
          description:
            (row.description || '').trim() ||
            `By ${row.provider_name} · ${row.category || 'Business Service'}`,
          provider_name: row.provider_name,
          category: row.category || 'Business Service',
          location: row.location || 'India',
          price: row.price || '',
          rating: Number(row.rating || 0).toFixed(1),
          thumb_url: safeThumb,
          targetRoute: `/services/offering/${row.provider_id}/${row.offering_id}`,
        });
      }

      if (services.length < 4) {
        const representedProviders = new Set(services.map((s) => Number(s.provider_id)));
        for (const sp of providersRes.rows || []) {
          if (representedProviders.has(Number(sp.provider_id))) continue;
          const safeThumb = await sanitizePublicMediaUrl(sp.avatar_url);
          services.push({
            id: `provider-${sp.provider_id}`,
            provider_id: sp.provider_id,
            title: sp.specialization || sp.name,
            description: (sp.bio || '').trim() || `${sp.name} · ${sp.category || 'Verified Partner'}`,
            provider_name: sp.name,
            category: sp.category || 'Services',
            location: sp.location || 'India',
            price: Number(sp.rating || 0) > 0 ? `★ ${Number(sp.rating).toFixed(1)}` : 'Verified',
            thumb_url: safeThumb,
            targetRoute: `/services/provider/${sp.provider_id}`,
          });
          if (services.length >= 6) break;
        }
      }

      if (services.length === 0 && legacyRes.rows?.length > 0) {
        return res.status(200).json({ success: true, services: legacyRes.rows });
      }

      return res.status(200).json({ success: true, services });
    }
    return res.status(200).json({ success: true, services: fallbackData.services });
  } catch (error) {
    console.error('getServices error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch services' });
  }
}

// 8. Get Events
async function getEvents(req, res) {
  try {
    if (db.isDBConnected()) {
      const result = await db.query('SELECT * FROM events ORDER BY id ASC');
      return res.status(200).json({ success: true, events: result.rows });
    }
    return res.status(200).json({ success: true, events: fallbackData.events });
  } catch (error) {
    console.error('getEvents error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch events' });
  }
}

// 9. Get Groups
async function getGroups(req, res) {
  try {
    if (db.isDBConnected()) {
      const result = await db.query('SELECT * FROM groups ORDER BY id ASC');
      return res.status(200).json({ success: true, groups: result.rows });
    }
    return res.status(200).json({ success: true, groups: fallbackData.groups });
  } catch (error) {
    console.error('getGroups error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch groups' });
  }
}

// 10. Get Opportunities
async function getOpportunities(req, res) {
  try {
    const userIdParam = parseInt(req.query.userId, 10);
    const hasUser = Number.isFinite(userIdParam) && userIdParam > 0;

    if (db.isDBConnected()) {
      const result = await db.query(
        hasUser
          ? `SELECT o.*,
              EXISTS (
                SELECT 1 FROM opportunity_interests oi
                WHERE oi.opportunity_id = o.id AND oi.user_id = $1
              ) AS is_interested
             FROM opportunities o
             ORDER BY o.id ASC`
          : `SELECT o.*, FALSE AS is_interested
             FROM opportunities o
             ORDER BY o.id ASC`,
        hasUser ? [userIdParam] : []
      );

      const rows = result.rows || [];
      const topOpportunities = [...rows]
        .sort((a, b) => (Number(b.interested_count) || 0) - (Number(a.interested_count) || 0))
        .slice(0, 4);

      const categoryCounts = rows.reduce((acc, item) => {
        const cat = (item.category || 'Business').trim();
        acc[cat] = (acc[cat] || 0) + 1;
        return acc;
      }, {});

      return res.status(200).json({
        success: true,
        opportunities: rows,
        topOpportunities,
        categoryCounts,
        totalCount: rows.length,
      });
    }

    return res.status(200).json({
      success: true,
      opportunities: fallbackData.opportunities,
      topOpportunities: fallbackData.opportunities.slice(0, 4),
      categoryCounts: {},
      totalCount: fallbackData.opportunities.length,
    });
  } catch (error) {
    console.error('getOpportunities error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch opportunities' });
  }
}

// 10B. Create Opportunity
async function createOpportunity(req, res) {
  try {
    const {
      title,
      category = 'Business',
      badge = 'New',
      description = '',
      location = 'Online',
      eventDate,
      event_date,
      price,
      priceAmount,
      price_amount,
      isFree,
      is_free,
      tags,
      highlights,
      imageUrl,
      image_url,
      hostId,
      host_id,
      hostName,
      host_name,
      hostHandle,
      host_handle,
      hostAvatar,
      host_avatar,
      applyUrl,
      apply_url,
    } = req.body || {};

    if (!title || !String(title).trim()) {
      return res.status(400).json({ success: false, message: 'Opportunity title is required' });
    }

    const cleanTitle = String(title).trim();
    const numericPrice = Number(priceAmount ?? price_amount ?? 0);
    const resolvedIsFree =
      typeof isFree === 'boolean'
        ? isFree
        : typeof is_free === 'boolean'
          ? is_free
          : !numericPrice || numericPrice <= 0 || String(price || '').trim().toLowerCase() === 'free';
    const displayPrice = resolvedIsFree
      ? 'Free'
      : String(price || numericPrice.toLocaleString('en-IN')).trim();
    const parsedHostId = parseInt(hostId ?? host_id, 10);
    const resolvedHostId = Number.isFinite(parsedHostId) && parsedHostId > 0 ? parsedHostId : null;

    const cleanBadge = String(badge || 'New').trim();
    const isNewFlag = cleanBadge.toLowerCase() === 'new';

    const resolvedTags = Array.isArray(tags)
      ? tags.map((t) => String(t).trim()).filter(Boolean)
      : typeof tags === 'string'
        ? tags.split(',').map((t) => t.trim()).filter(Boolean)
        : [cleanBadge, resolvedIsFree ? 'Free' : 'Paid'];

    const resolvedHighlights = Array.isArray(highlights)
      ? highlights.map((h) => String(h).trim()).filter(Boolean)
      : typeof highlights === 'string'
        ? highlights.split('\n').map((h) => h.trim()).filter(Boolean)
        : [];

    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    const insertRes = await db.query(
      `INSERT INTO opportunities (
        title, category, badge, is_new, tags, price, price_amount, is_free,
        location, event_date, description, image_url,
        host_id, host_name, host_handle, host_avatar, interested_count, highlights, apply_url
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
      RETURNING *`,
      [
        cleanTitle,
        String(category || 'Business').trim(),
        cleanBadge,
        isNewFlag,
        resolvedTags,
        displayPrice,
        resolvedIsFree ? 0 : (Number.isFinite(numericPrice) ? numericPrice : 0),
        resolvedIsFree,
        String(location || 'Online').trim(),
        String(eventDate || event_date || 'Upcoming').trim(),
        String(description || '').trim(),
        String(imageUrl || image_url || '').trim() || null,
        resolvedHostId,
        String(hostName || host_name || 'Fortaa Leader').trim(),
        String(hostHandle || host_handle || 'fortaa_partner').trim(),
        hostAvatar || host_avatar || null,
        0,
        resolvedHighlights.length > 0 ? resolvedHighlights : null,
        applyUrl || apply_url || null,
      ]
    );

    return res.status(201).json({
      success: true,
      opportunity: { ...insertRes.rows[0], is_interested: false },
    });
  } catch (error) {
    console.error('createOpportunity error:', error);
    return res.status(500).json({ success: false, message: 'Failed to create opportunity' });
  }
}

// 10C. Toggle / Express Interest in Opportunity
async function toggleOpportunityInterest(req, res) {
  try {
    const oppId = parseInt(req.params.id, 10);
    const userId = parseInt(req.body?.userId ?? req.query?.userId, 10);
    const note = typeof req.body?.note === 'string' ? req.body.note.trim() : null;

    if (!Number.isFinite(oppId) || oppId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid opportunity ID' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    const oppRes = await db.query('SELECT id, title, host_id, interested_count FROM opportunities WHERE id = $1', [oppId]);
    if (oppRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Opportunity not found' });
    }
    const opp = oppRes.rows[0];

    if (Number.isFinite(userId) && userId > 0) {
      const existing = await db.query(
        'SELECT id FROM opportunity_interests WHERE opportunity_id = $1 AND user_id = $2',
        [oppId, userId]
      );

      let interested = false;
      let updatedCount = Number(opp.interested_count) || 0;

      if (existing.rows.length > 0) {
        await db.query('DELETE FROM opportunity_interests WHERE opportunity_id = $1 AND user_id = $2', [oppId, userId]);
        const upd = await db.query(
          'UPDATE opportunities SET interested_count = GREATEST(0, COALESCE(interested_count, 0) - 1) WHERE id = $1 RETURNING interested_count',
          [oppId]
        );
        updatedCount = upd.rows[0].interested_count;
        interested = false;
      } else {
        await db.query(
          'INSERT INTO opportunity_interests (opportunity_id, user_id, note) VALUES ($1, $2, $3) ON CONFLICT (opportunity_id, user_id) DO NOTHING',
          [oppId, userId, note]
        );
        const upd = await db.query(
          'UPDATE opportunities SET interested_count = COALESCE(interested_count, 0) + 1 WHERE id = $1 RETURNING interested_count',
          [oppId]
        );
        updatedCount = upd.rows[0].interested_count;
        interested = true;
      }

      return res.status(200).json({
        success: true,
        interested,
        interested_count: updatedCount,
      });
    }

    // Anonymous fallback counter increment
    const upd = await db.query(
      'UPDATE opportunities SET interested_count = COALESCE(interested_count, 0) + 1 WHERE id = $1 RETURNING interested_count',
      [oppId]
    );
    return res.status(200).json({
      success: true,
      interested: true,
      interested_count: upd.rows[0].interested_count,
    });
  } catch (error) {
    console.error('toggleOpportunityInterest error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update opportunity interest' });
  }
}

// 11. Update / Edit Post
async function updatePost(req, res) {
  try {
    const { id } = req.params;
    const { content, tags, userId } = req.body;

    if (!content || !content.trim()) {
      return res.status(400).json({ success: false, message: 'Content cannot be empty' });
    }

    if (db.isDBConnected()) {
      const checkRes = await db.query('SELECT user_id FROM posts WHERE id = $1', [id]);
      if (checkRes.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Post not found' });
      }

      if (userId && checkRes.rows[0].user_id && Number(checkRes.rows[0].user_id) !== Number(userId)) {
        return res.status(403).json({ success: false, message: 'Not authorized to edit this post' });
      }

      const updateRes = await db.query(
        `UPDATE posts 
         SET content = $1, tags = COALESCE($2, tags)
         WHERE id = $3
         RETURNING *`,
        [content.trim(), tags || null, id]
      );

      return res.status(200).json({
        success: true,
        message: 'Post updated successfully',
        post: updateRes.rows[0],
      });
    }

    const post = fallbackData.posts.find((p) => String(p.id) === String(id));
    if (post) {
      post.content = content.trim();
      if (tags) post.tags = tags;
      return res.status(200).json({ success: true, message: 'Post updated', post });
    }
    return res.status(404).json({ success: false, message: 'Post not found' });
  } catch (err) {
    console.error('updatePost error:', err);
    return res.status(500).json({ success: false, message: 'Server error updating post' });
  }
}

// 12. Delete Post
async function deletePost(req, res) {
  try {
    const { id } = req.params;
    const userId = req.body?.userId || req.query?.userId || req.userId;

    if (db.isDBConnected()) {
      const checkRes = await db.query('SELECT user_id FROM posts WHERE id = $1', [id]);
      if (checkRes.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Post not found' });
      }

      if (userId && checkRes.rows[0].user_id && Number(checkRes.rows[0].user_id) !== Number(userId)) {
        return res.status(403).json({ success: false, message: 'Not authorized to delete this post' });
      }

      await db.query('DELETE FROM posts WHERE id = $1', [id]);
      return res.status(200).json({ success: true, message: 'Post deleted successfully' });
    }

    fallbackData.posts = fallbackData.posts.filter((p) => String(p.id) !== String(id));
    return res.status(200).json({ success: true, message: 'Post deleted' });
  } catch (err) {
    console.error('deletePost error:', err);
    return res.status(500).json({ success: false, message: 'Server error deleting post' });
  }
}

// 13. Get Post Comments
async function getPostComments(req, res) {
  try {
    const { id } = req.params;
    const userId = parseInt(req.query.userId || req.body?.userId || req.userId, 10) || null;
    if (!id) {
      return res.status(400).json({ success: false, message: 'Post ID is required' });
    }

    if (db.isDBConnected()) {
      await db.query(`
        CREATE TABLE IF NOT EXISTS post_comment_likes (
          id SERIAL PRIMARY KEY,
          comment_id INTEGER NOT NULL REFERENCES post_comments(id) ON DELETE CASCADE,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(comment_id, user_id)
        );
      `);

      const result = await db.query(
        `SELECT c.*,
                COALESCE(u.name, c.author_name) AS author_name,
                COALESCE(u.avatar_url, c.author_avatar) AS author_avatar,
                COALESCE(u.designation, c.author_role, 'Member') AS author_role,
                CASE WHEN $2::integer IS NOT NULL THEN
                  EXISTS(SELECT 1 FROM post_comment_likes pcl WHERE pcl.comment_id = c.id AND pcl.user_id = $2)
                ELSE FALSE END AS user_liked
         FROM post_comments c
         LEFT JOIN users u ON u.id = c.user_id
         WHERE c.post_id = $1
         ORDER BY c.created_at ASC`,
        [id, userId]
      );
      return res.status(200).json({ success: true, comments: result.rows });
    }

    const post = fallbackData.posts.find((p) => String(p.id) === String(id));
    return res.status(200).json({ success: true, comments: post?.comments || [] });
  } catch (err) {
    console.error('getPostComments error:', err);
    return res.status(500).json({ success: false, message: 'Failed to fetch comments' });
  }
}

// 14. Add Comment to Post
async function addPostComment(req, res) {
  try {
    const { id } = req.params;
    const { content, text, userId, authorName, authorRole, authorAvatar } = req.body;
    const commentBody = (content || text || '').trim();

    if (!id) {
      return res.status(400).json({ success: false, message: 'Post ID is required' });
    }
    if (!commentBody) {
      return res.status(400).json({ success: false, message: 'Comment content cannot be empty' });
    }

    const activeUserId = userId ? parseInt(userId, 10) : null;
    const name = authorName || 'Member';
    const role = authorRole || 'Member';
    const avatar = authorAvatar || null;

    if (db.isDBConnected()) {
      // 1. Insert comment
      const commentRes = await db.query(
        `INSERT INTO post_comments (post_id, user_id, author_name, author_role, author_avatar, content)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [id, activeUserId, name, role, avatar, commentBody]
      );

      // 2. Update post comments count
      const countRes = await db.query(
        `UPDATE posts 
         SET comments_count = (SELECT COUNT(*) FROM post_comments WHERE post_id = $1)
         WHERE id = $1
         RETURNING comments_count`,
        [id]
      );

      const commentsCount = countRes.rows[0]?.comments_count || 1;

      return res.status(201).json({
        success: true,
        message: 'Comment added successfully',
        comment: commentRes.rows[0],
        comments_count: commentsCount,
      });
    }

    const post = fallbackData.posts.find((p) => String(p.id) === String(id));
    if (!post) {
      return res.status(404).json({ success: false, message: 'Post not found' });
    }
    if (!post.comments) post.comments = [];

    const newComment = {
      id: Date.now(),
      post_id: id,
      user_id: activeUserId,
      author_name: name,
      author_role: role,
      author_avatar: avatar,
      content: commentBody,
      text: commentBody,
      likes_count: 0,
      created_at: new Date().toISOString(),
    };

    post.comments.push(newComment);
    post.comments_count = (post.comments_count || 0) + 1;

    return res.status(201).json({
      success: true,
      message: 'Comment added',
      comment: newComment,
      comments_count: post.comments_count,
    });
  } catch (err) {
    console.error('addPostComment error:', err);
    return res.status(500).json({ success: false, message: 'Failed to add comment' });
  }
}

// 15. Like / Unlike a Comment (Strict 1-like-per-user toggle)
async function likePostComment(req, res) {
  try {
    const { id } = req.params;
    const userId = parseInt(req.body.userId || req.userId || req.query.userId, 10) || 13;

    if (db.isDBConnected()) {
      await db.query(`
        CREATE TABLE IF NOT EXISTS post_comment_likes (
          id SERIAL PRIMARY KEY,
          comment_id INTEGER NOT NULL REFERENCES post_comments(id) ON DELETE CASCADE,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(comment_id, user_id)
        );
      `);

      const existing = await db.query(
        'SELECT id FROM post_comment_likes WHERE comment_id = $1 AND user_id = $2',
        [id, userId]
      );

      let user_liked = false;
      let updatedComment = null;

      if (existing.rows.length > 0) {
        // Already liked -> UNLIKE (removes like)
        await db.query('DELETE FROM post_comment_likes WHERE comment_id = $1 AND user_id = $2', [id, userId]);
        const commentRes = await db.query(
          `UPDATE post_comments 
           SET likes_count = GREATEST(0, (SELECT COUNT(*) FROM post_comment_likes WHERE comment_id = $1))
           WHERE id = $1 RETURNING *`,
          [id]
        );
        if (commentRes.rows.length === 0) {
          return res.status(404).json({ success: false, message: 'Comment not found' });
        }
        updatedComment = commentRes.rows[0];
        user_liked = false;
      } else {
        // Not liked yet -> LIKE (strictly 1 like)
        await db.query(
          'INSERT INTO post_comment_likes (comment_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
          [id, userId]
        );
        const commentRes = await db.query(
          `UPDATE post_comments 
           SET likes_count = (SELECT COUNT(*) FROM post_comment_likes WHERE comment_id = $1)
           WHERE id = $1 RETURNING *`,
          [id]
        );
        if (commentRes.rows.length === 0) {
          return res.status(404).json({ success: false, message: 'Comment not found' });
        }
        updatedComment = commentRes.rows[0];
        user_liked = true;
      }

      return res.status(200).json({
        success: true,
        user_liked,
        likes_count: updatedComment.likes_count,
        comment: {
          ...updatedComment,
          user_liked,
        },
      });
    }

    return res.status(200).json({ success: true, message: 'Comment like toggled' });
  } catch (err) {
    console.error('likePostComment error:', err);
    return res.status(500).json({ success: false, message: 'Failed to toggle comment like' });
  }
}

// 16. Delete a Comment
async function deletePostComment(req, res) {
  try {
    const { id } = req.params;
    if (db.isDBConnected()) {
      const check = await db.query('SELECT post_id FROM post_comments WHERE id = $1', [id]);
      if (check.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Comment not found' });
      }
      const postId = check.rows[0].post_id;
      await db.query('DELETE FROM post_comments WHERE id = $1', [id]);
      const countRes = await db.query(
        'UPDATE posts SET comments_count = GREATEST(0, (SELECT COUNT(*) FROM post_comments WHERE post_id = $1)) WHERE id = $1 RETURNING comments_count',
        [postId]
      );
      return res.status(200).json({
        success: true,
        message: 'Comment deleted',
        comments_count: countRes.rows[0]?.comments_count || 0,
      });
    }

    return res.status(200).json({ success: true, message: 'Comment deleted' });
  } catch (err) {
    console.error('deletePostComment error:', err);
    return res.status(500).json({ success: false, message: 'Failed to delete comment' });
  }
}

// 17. Share a Post (Tracks shares & increments shares_count)
async function sharePost(req, res) {
  try {
    const { id } = req.params;
    const { userId, quote, repostToFeed } = req.body;

    if (db.isDBConnected()) {
      const updateRes = await db.query(
        `UPDATE posts 
         SET shares_count = COALESCE(shares_count, 0) + 1 
         WHERE id = $1 
         RETURNING *`,
        [id]
      );

      if (updateRes.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Post not found' });
      }

      const originalPost = updateRes.rows[0];

      // If user chose to Repost to feed
      if (repostToFeed && userId) {
        const userRes = await db.query('SELECT name, designation, avatar_url FROM users WHERE id = $1', [userId]);
        const user = userRes.rows[0] || {};
        await db.query(
          `INSERT INTO posts (user_id, author_name, author_role, author_avatar, content, tags, image_url)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            userId,
            user.name || 'Member',
            user.designation || 'Member',
            user.avatar_url || null,
            quote ? `${quote.trim()}\n\n[Reposted from ${originalPost.author_name}]: ${originalPost.content}` : `[Reposted from ${originalPost.author_name}]: ${originalPost.content}`,
            originalPost.tags,
            originalPost.image_url,
          ]
        );
      }

      return res.status(200).json({
        success: true,
        message: 'Post shared successfully',
        post: originalPost,
        shares_count: originalPost.shares_count,
      });
    }

    const post = fallbackData.posts.find((p) => String(p.id) === String(id));
    if (post) {
      post.shares_count = (post.shares_count || 0) + 1;
      return res.status(200).json({ success: true, message: 'Post shared', shares_count: post.shares_count });
    }

    return res.status(200).json({ success: true, message: 'Post shared', shares_count: 1 });
  } catch (err) {
    console.error('sharePost error:', err);
    return res.status(500).json({ success: false, message: 'Failed to share post' });
  }
}

// 18. Report a Post (UGC Safety & Moderation)
async function reportPost(req, res) {
  try {
    const { id } = req.params;
    const reporterId = req.body?.reporterId ? parseInt(req.body.reporterId, 10) : null;
    const reason = (req.body?.reason || 'Inappropriate or misleading content').trim();

    if (db.isDBConnected()) {
      await db.query(`
        CREATE TABLE IF NOT EXISTS post_reports (
          id SERIAL PRIMARY KEY,
          post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
          reporter_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
          reported_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
          reason TEXT DEFAULT 'Inappropriate or misleading content',
          status VARCHAR(50) DEFAULT 'pending',
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        );
      `);

      const postCheck = await db.query('SELECT id, user_id FROM posts WHERE id = $1', [id]);
      if (postCheck.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Post not found' });
      }
      const reportedUserId = postCheck.rows[0].user_id || null;

      await db.query(
        `INSERT INTO post_reports (post_id, reporter_id, reported_user_id, reason, status)
         VALUES ($1, $2, $3, $4, 'pending')`,
        [id, reporterId, reportedUserId, reason]
      );
    }

    return res.status(200).json({
      success: true,
      message: 'Post reported. Our trust and safety team will review it within 24 hours.',
    });
  } catch (err) {
    console.error('reportPost error:', err);
    return res.status(500).json({ success: false, message: 'Failed to submit post report' });
  }
}

// 7B. Get Service Providers Marketplace
async function getServiceProviders(req, res) {
  try {
    const userIdParam = parseInt(req.query.userId, 10);
    const hasUser = Number.isFinite(userIdParam) && userIdParam > 0;

    if (!db.isDBConnected()) {
      return res.status(200).json({ success: true, providers: [], topRated: [], categoryCounts: {} });
    }

    const result = await db.query(
      hasUser
        ? `SELECT sp.*,
            EXISTS (
              SELECT 1 FROM service_provider_follows f
              WHERE f.provider_id = sp.id AND f.user_id = $1
            ) AS is_following
           FROM service_providers sp
           ORDER BY sp.is_featured DESC, sp.rating DESC, sp.id ASC`
        : `SELECT sp.*, FALSE AS is_following
           FROM service_providers sp
           ORDER BY sp.is_featured DESC, sp.rating DESC, sp.id ASC`,
      hasUser ? [userIdParam] : []
    );

    const providers = result.rows || [];
    const topRated = [...providers]
      .sort((a, b) => Number(b.rating) - Number(a.rating) || Number(b.followers_count) - Number(a.followers_count))
      .slice(0, 3);

    const categoryCounts = providers.reduce((acc, p) => {
      const cat = (p.category || 'Other Services').trim();
      acc[cat] = (acc[cat] || 0) + 1;
      return acc;
    }, {});

    return res.status(200).json({
      success: true,
      providers,
      topRated,
      categoryCounts,
    });
  } catch (error) {
    console.error('getServiceProviders error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch service providers' });
  }
}

// 7C. Get Single Service Provider Detail + Offerings + Reviews
async function getServiceProviderById(req, res) {
  try {
    const providerId = parseInt(req.params.id, 10);
    const userIdParam = parseInt(req.query.userId, 10);
    const hasUser = Number.isFinite(userIdParam) && userIdParam > 0;

    if (!Number.isFinite(providerId) || providerId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid provider ID' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    const provRes = await db.query(
      hasUser
        ? `SELECT sp.*,
            EXISTS (
              SELECT 1 FROM service_provider_follows f
              WHERE f.provider_id = sp.id AND f.user_id = $2
            ) AS is_following
           FROM service_providers sp WHERE sp.id = $1`
        : `SELECT sp.*, FALSE AS is_following FROM service_providers sp WHERE sp.id = $1`,
      hasUser ? [providerId, userIdParam] : [providerId]
    );

    if (provRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Service provider not found' });
    }

    const [offeringsRes, reviewsRes] = await Promise.all([
      db.query('SELECT * FROM service_offerings WHERE provider_id = $1 ORDER BY id ASC', [providerId]),
      db.query('SELECT * FROM service_reviews WHERE provider_id = $1 ORDER BY created_at DESC LIMIT 20', [providerId]),
    ]);

    return res.status(200).json({
      success: true,
      provider: provRes.rows[0],
      services: offeringsRes.rows || [],
      reviews: reviewsRes.rows || [],
    });
  } catch (error) {
    console.error('getServiceProviderById error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch service provider details' });
  }
}

// 7D. Register as a Service Provider
async function registerServiceProvider(req, res) {
  try {
    const {
      userId,
      name,
      specialization,
      category = 'Business Services',
      location = 'Indore, Madhya Pradesh',
      bio = '',
      avatarUrl,
      tags,
      phone,
      email,
      experienceYears = 3,
      startingServiceTitle,
      startingServicePrice = '₹2,999',
    } = req.body || {};

    if (!name || !String(name).trim() || !specialization || !String(specialization).trim()) {
      return res.status(400).json({ success: false, message: 'Name and specialization are required' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    const parsedUid = parseInt(userId, 10);
    const resolvedUid = Number.isFinite(parsedUid) && parsedUid > 0 ? parsedUid : null;
    const tagArr = Array.isArray(tags)
      ? tags.map((t) => String(t).trim()).filter(Boolean)
      : typeof tags === 'string'
        ? tags.split(',').map((t) => t.trim()).filter(Boolean)
        : [category.split(' ')[0]];

    const ins = await db.query(
      `INSERT INTO service_providers (
        user_id, name, specialization, category, location, rating, reviews_count, followers_count, following_count,
        bio, avatar_url, tags, is_featured, is_online, is_verified, phone, email, experience_years, portfolio
      ) VALUES ($1,$2,$3,$4,$5,0.0,0,0,0,$6,$7,$8,false,true,true,$9,$10,$11,$12)
      RETURNING *`,
      [
        resolvedUid,
        String(name).trim(),
        String(specialization).trim(),
        String(category).trim(),
        String(location || '').trim(),
        String(bio || '').trim(),
        avatarUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(String(name).trim())}&background=6220FE&color=fff&size=300`,
        tagArr,
        phone ? String(phone).trim() : null,
        email ? String(email).trim() : null,
        parseInt(experienceYears, 10) || 0,
        null,
      ]
    );

    const provider = ins.rows[0];
    if (startingServiceTitle && String(startingServiceTitle).trim()) {
      await db.query(
        `INSERT INTO service_offerings (provider_id, title, description, price, price_unit, icon_key)
         VALUES ($1,$2,$3,$4,'/Project','briefcase')`,
        [
          provider.id,
          String(startingServiceTitle).trim(),
          '',
          String(startingServicePrice || 'Contact for quote').trim(),
        ]
      );
    }

    return res.status(201).json({
      success: true,
      provider: { ...provider, is_following: false },
    });
  } catch (error) {
    console.error('registerServiceProvider error:', error);
    return res.status(500).json({ success: false, message: 'Failed to register service provider' });
  }
}

// 7E. Toggle Follow on Service Provider
async function toggleFollowServiceProvider(req, res) {
  try {
    const providerId = parseInt(req.params.id, 10);
    const userId = parseInt(req.body?.userId ?? req.query?.userId, 10);

    if (!Number.isFinite(providerId) || providerId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid provider ID' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    if (Number.isFinite(userId) && userId > 0) {
      const existing = await db.query(
        'SELECT id FROM service_provider_follows WHERE provider_id = $1 AND user_id = $2',
        [providerId, userId]
      );
      let following = false;
      let followersCount = 0;

      if (existing.rows.length > 0) {
        await db.query('DELETE FROM service_provider_follows WHERE provider_id = $1 AND user_id = $2', [providerId, userId]);
        const upd = await db.query(
          'UPDATE service_providers SET followers_count = GREATEST(0, COALESCE(followers_count,0) - 1) WHERE id = $1 RETURNING followers_count',
          [providerId]
        );
        followersCount = upd.rows[0]?.followers_count ?? 0;
        following = false;
      } else {
        await db.query(
          'INSERT INTO service_provider_follows (provider_id, user_id) VALUES ($1,$2) ON CONFLICT (provider_id, user_id) DO NOTHING',
          [providerId, userId]
        );
        const upd = await db.query(
          'UPDATE service_providers SET followers_count = COALESCE(followers_count,0) + 1 WHERE id = $1 RETURNING followers_count',
          [providerId]
        );
        followersCount = upd.rows[0]?.followers_count ?? 0;
        following = true;
      }

      return res.status(200).json({ success: true, following, followers_count: followersCount });
    }

    const upd = await db.query(
      'UPDATE service_providers SET followers_count = COALESCE(followers_count,0) + 1 WHERE id = $1 RETURNING followers_count',
      [providerId]
    );
    return res.status(200).json({ success: true, following: true, followers_count: upd.rows[0]?.followers_count ?? 1 });
  } catch (error) {
    console.error('toggleFollowServiceProvider error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update follow status' });
  }
}

// 7F. Book a Service Offering
async function bookServiceOffering(req, res) {
  try {
    const {
      providerId,
      offeringId = null,
      serviceTitle,
      userId = null,
      customerName,
      customerPhone = '',
      customerEmail = '',
      preferredDate = '',
      notes = '',
    } = req.body || {};

    const parsedProviderId = parseInt(providerId, 10);
    if (!Number.isFinite(parsedProviderId) || parsedProviderId <= 0 || !serviceTitle || !customerName) {
      return res.status(400).json({ success: false, message: 'Provider, service title, and customer name are required' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    const parsedUid = parseInt(userId, 10);
    const parsedOfferingId = parseInt(offeringId, 10);
    const ins = await db.query(
      `INSERT INTO service_bookings (
        provider_id, offering_id, service_title, user_id, customer_name,
        customer_phone, customer_email, preferred_date, notes
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
      RETURNING *`,
      [
        parsedProviderId,
        Number.isFinite(parsedOfferingId) && parsedOfferingId > 0 ? parsedOfferingId : null,
        String(serviceTitle).trim(),
        Number.isFinite(parsedUid) && parsedUid > 0 ? parsedUid : null,
        String(customerName).trim(),
        String(customerPhone || '').trim(),
        String(customerEmail || '').trim(),
        String(preferredDate || '').trim(),
        String(notes || '').trim(),
      ]
    );

    return res.status(201).json({ success: true, booking: ins.rows[0] });
  } catch (error) {
    console.error('bookServiceOffering error:', error);
    return res.status(500).json({ success: false, message: 'Failed to book service' });
  }
}

// 7G. Add Service Provider Review
async function addServiceReview(req, res) {
  try {
    const providerId = parseInt(req.params.id, 10);
    const { userId = null, reviewerName = 'Fortaa Member', reviewerAvatar = null, rating = 5, comment = '' } = req.body || {};
    const numRating = Math.min(5, Math.max(1, parseInt(rating, 10) || 5));

    if (!Number.isFinite(providerId) || providerId <= 0 || !String(comment).trim()) {
      return res.status(400).json({ success: false, message: 'Valid provider and review comment are required' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    const parsedUid = parseInt(userId, 10);
    const ins = await db.query(
      `INSERT INTO service_reviews (provider_id, user_id, reviewer_name, reviewer_avatar, rating, comment)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING *`,
      [
        providerId,
        Number.isFinite(parsedUid) && parsedUid > 0 ? parsedUid : null,
        String(reviewerName || 'Fortaa Member').trim(),
        reviewerAvatar,
        numRating,
        String(comment).trim(),
      ]
    );

    const upd = await db.query(
      `UPDATE service_providers
       SET reviews_count = COALESCE(reviews_count, 0) + 1
       WHERE id = $1
       RETURNING rating, reviews_count`,
      [providerId]
    );

    return res.status(201).json({
      success: true,
      review: ins.rows[0],
      reviews_count: upd.rows[0]?.reviews_count,
    });
  } catch (error) {
    console.error('addServiceReview error:', error);
    return res.status(500).json({ success: false, message: 'Failed to submit review' });
  }
}

async function sanitizePublicMediaUrl(url) {
  const raw = String(url || '').trim();
  if (!raw) return null;
  if (/^https?:\/\//i.test(raw)) return raw;
  return null;
}

// 10. Public Landing Page Overview (100% Real Postgres Data for unauthenticated home page)
async function getPublicBlogs(req, res) {
  try {
    if (!db.isDBConnected()) {
      return res.status(200).json({ success: true, blogs: [] });
    }
    await db.query(`
      CREATE TABLE IF NOT EXISTS blogs (
        id SERIAL PRIMARY KEY,
        title VARCHAR(220) NOT NULL,
        slug VARCHAR(260) UNIQUE NOT NULL,
        category VARCHAR(80) DEFAULT 'Business Growth',
        summary TEXT DEFAULT '',
        content TEXT NOT NULL,
        cover_image TEXT,
        author_name VARCHAR(120) DEFAULT 'Fortaa Editorial',
        read_time VARCHAR(40) DEFAULT '4 min read',
        status VARCHAR(30) DEFAULT 'published',
        is_featured BOOLEAN DEFAULT false,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);
    const blogRes = await db.query(
      `SELECT id, title, slug, category, summary, content, cover_image,
              author_name, read_time, status, is_featured, created_at
       FROM blogs
       WHERE status = 'published'
       ORDER BY is_featured DESC, created_at DESC, id DESC
       LIMIT 30`
    );
    const blogs = await Promise.all(
      (blogRes.rows || []).map(async (b) => ({
        ...b,
        cover_image: await sanitizePublicMediaUrl(b.cover_image),
      }))
    );
    return res.status(200).json({ success: true, blogs });
  } catch (error) {
    console.error('getPublicBlogs error:', error);
    return res.status(500).json({ success: false, message: 'Failed to load blogs' });
  }
}

async function getLandingOverview(req, res) {
  try {
    if (!db.isDBConnected()) {
      return res.status(200).json({
        success: true,
        stats: { companies: 0, leaders: 0, opportunities: 0, community: 0 },
        companies: [],
        opportunities: [],
        leaders: [],
        services: [],
        stories: [],
        events: [],
        blogs: [],
      });
    }

    const demoExcluded = "('rahul.sharma@fortaa.com', 'sneha.patel@fortaa.com')";

    // Ensure blogs table exists safely on first landing hit
    await db.query(`
      CREATE TABLE IF NOT EXISTS blogs (
        id SERIAL PRIMARY KEY,
        title VARCHAR(220) NOT NULL,
        slug VARCHAR(260) UNIQUE NOT NULL,
        category VARCHAR(80) DEFAULT 'Business Growth',
        summary TEXT DEFAULT '',
        content TEXT NOT NULL,
        cover_image TEXT,
        author_name VARCHAR(120) DEFAULT 'Fortaa Editorial',
        read_time VARCHAR(40) DEFAULT '4 min read',
        status VARCHAR(30) DEFAULT 'published',
        is_featured BOOLEAN DEFAULT false,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `).catch(() => {});

    const [
      countsRes,
      providersRes,
      bizUsersRes,
      oppsRes,
      leadersRes,
      offeringsRes,
      eventsRes,
      blogsRes,
    ] = await Promise.all([
      db.query(`
        SELECT
          (SELECT COUNT(*)::int FROM service_providers WHERE COALESCE(status, 'approved') = 'approved') AS providers_count,
          (SELECT COUNT(*)::int FROM users WHERE email NOT IN ${demoExcluded} AND COALESCE(account_type, '') <> 'Administrator') AS users_count,
          (SELECT COUNT(*)::int FROM opportunities WHERE COALESCE(status, 'approved') = 'approved') AS opportunities_count,
          (SELECT COUNT(*)::int FROM service_offerings WHERE COALESCE(is_active, TRUE) = TRUE) AS offerings_count
      `),
      db.query(`
        SELECT id, name, business_name, specialization, category, location, rating, reviews_count,
               followers_count, experience_years, bio, avatar_url, is_featured, is_verified, tags
        FROM service_providers
        WHERE COALESCE(status, 'approved') = 'approved'
        ORDER BY is_featured DESC, rating DESC, reviews_count DESC, id DESC
        LIMIT 20
      `),
      db.query(`
        SELECT id, name, business_name, company_brand, business_category, account_type, avatar_url, location, bio, experience
        FROM users
        WHERE email NOT IN ${demoExcluded}
          AND COALESCE(account_type, '') <> 'Administrator'
          AND (
            account_type = 'Business / Company'
            OR COALESCE(NULLIF(TRIM(company_brand), ''), NULLIF(TRIM(business_name), '')) IS NOT NULL
          )
        ORDER BY id DESC
        LIMIT 20
      `),
      db.query(`
        SELECT id, title, category, location, price, is_free, badge, tags, description,
               duration, eligibility, highlights, image_url, host_name, host_avatar, created_at
        FROM opportunities
        WHERE COALESCE(status, 'approved') = 'approved'
        ORDER BY is_featured DESC, created_at DESC, id DESC
        LIMIT 20
      `),
      db.query(`
        SELECT * FROM (
          SELECT u.id, u.name, u.designation, u.account_type, u.experience,
                 COALESCE(NULLIF(TRIM(u.company_brand), ''), NULLIF(TRIM(u.business_name), ''), '') AS company_brand,
                 u.location, u.bio, u.avatar_url,
                 (SELECT COUNT(*) FROM follows WHERE following_id = u.id AND (status = 'accepted' OR status IS NULL))::int AS followers_count,
                 (SELECT COUNT(*) FROM follows WHERE follower_id = u.id AND (status = 'accepted' OR status IS NULL))::int AS following_count,
                 (SELECT COUNT(*) FROM posts WHERE user_id = u.id)::int AS posts_count,
                 (SELECT COUNT(*) FROM profile_views pv WHERE pv.target_id = u.id AND pv.viewer_id != u.id)::int AS profile_visitors_count,
                 (CASE WHEN COALESCE(u.avatar_url, '') ~* '^https?://' THEN 1 ELSE 0 END) AS has_avatar
          FROM users u
          WHERE u.email NOT IN ${demoExcluded}
            AND COALESCE(u.account_type, '') <> 'Administrator'
            AND COALESCE(TRIM(u.name), '') <> ''
        ) AS ranked_landing_leaders
        ORDER BY
          profile_visitors_count DESC,
          (followers_count + following_count) DESC,
          has_avatar DESC,
          followers_count DESC,
          id DESC
        LIMIT 20
      `),
      db.query(`
        SELECT so.id, so.provider_id, so.title, so.description, so.price, so.price_unit,
               sp.name AS provider_name, sp.category AS provider_category, sp.avatar_url AS provider_avatar,
               sp.location AS provider_location, sp.rating AS provider_rating, sp.is_featured AS provider_featured
        FROM service_offerings so
        JOIN service_providers sp ON sp.id = so.provider_id
        WHERE COALESCE(so.is_active, TRUE) = TRUE
          AND COALESCE(sp.status, 'approved') = 'approved'
        ORDER BY sp.is_featured DESC, sp.rating DESC, so.id DESC
        LIMIT 20
      `),
      db.query(`SELECT id, date, month, title, type FROM events ORDER BY id ASC LIMIT 20`),
      db.query(`
        SELECT id, title, slug, category, summary, content, cover_image,
               author_name, read_time, status, is_featured, created_at
        FROM blogs
        WHERE status = 'published'
        ORDER BY is_featured DESC, created_at DESC, id DESC
        LIMIT 12
      `).catch(() => ({ rows: [] })),
    ]);

    const cRow = countsRes.rows[0] || {};
    const providers = providersRes.rows || [];
    const bizUsers = bizUsersRes.rows || [];

    const seenCompanyNames = new Set();
    const companies = [];

    for (const sp of providers) {
      const displayName = String(sp.business_name || sp.name || '').trim();
      if (!displayName) continue;
      const key = displayName.toLowerCase();
      if (seenCompanyNames.has(key)) continue;
      seenCompanyNames.add(key);
      companies.push({
        id: `sp-${sp.id}`,
        targetRoute: `/services/provider/${sp.id}`,
        name: displayName,
        category: sp.category || sp.specialization || 'Verified Business',
        specialization: sp.specialization || sp.category || '',
        description:
          (sp.bio || '').trim() ||
          `${sp.specialization || sp.category || 'Trusted business partner'} operating in ${sp.location || 'India'}.`,
        location: sp.location || 'India',
        rating: Number(sp.rating || 0).toFixed(1),
        reviewsCount: Number(sp.reviews_count || 0),
        followersCount: Number(sp.followers_count || 0),
        experienceYears: Number(sp.experience_years || 0),
        badge: sp.is_featured ? 'Featured' : 'Verified',
        avatarUrl: await sanitizePublicMediaUrl(sp.avatar_url),
      });
    }

    for (const u of bizUsers) {
      const displayName = String(u.company_brand || u.business_name || '').trim();
      if (!displayName) continue;
      const key = displayName.toLowerCase();
      if (seenCompanyNames.has(key)) continue;
      seenCompanyNames.add(key);
      companies.push({
        id: `user-${u.id}`,
        targetRoute: `/leaders/${u.id}`,
        name: displayName,
        category: u.business_category || u.account_type || 'Member Business',
        specialization: u.business_category || 'Business Network Partner',
        description:
          (u.bio || '').trim() ||
          `Active ${u.business_category || 'business'} led by ${u.name || 'Fortaa Leader'} in ${u.location || 'India'}.`,
        location: u.location || 'India',
        rating: null,
        reviewsCount: 0,
        followersCount: 0,
        experienceYears: 0,
        badge: 'Member Brand',
        avatarUrl: await sanitizePublicMediaUrl(u.avatar_url),
      });
    }

    const opportunities = await Promise.all(
      (oppsRes.rows || []).map(async (opp) => ({
        ...opp,
        image_url: await sanitizePublicMediaUrl(opp.image_url),
        host_avatar: await sanitizePublicMediaUrl(opp.host_avatar),
      }))
    );

    const leaders = await Promise.all(
      (leadersRes.rows || []).map(async (l) => ({
        id: l.id,
        name: l.name,
        role: l.designation || l.account_type || 'Industry Member',
        exp: l.experience
          ? `${l.experience} Experience`
          : l.company_brand || l.location || 'FORTAA Community Member',
        experience: l.experience || '',
        companyBrand: l.company_brand || '',
        location: l.location || '',
        bio: l.bio || '',
        followersCount: Number(l.followers_count || 0),
        followingCount: Number(l.following_count || 0),
        postsCount: Number(l.posts_count || 0),
        avatarUrl: await sanitizePublicMediaUrl(l.avatar_url),
      }))
    );

    let services = await Promise.all(
      (offeringsRes.rows || []).map(async (s) => ({
        id: `offering-${s.id}`,
        targetRoute: `/services/offering/${s.provider_id}/${s.id}`,
        title: s.title,
        description: s.description || '',
        providerName: s.provider_name,
        category: s.provider_category || 'Service',
        location: s.provider_location || 'India',
        price: s.price || 'Contact for quote',
        imageUrl: await sanitizePublicMediaUrl(s.provider_avatar),
        isFeatured: Boolean(s.provider_featured),
      }))
    );

    if (services.length < 4) {
      const includedProviderNames = new Set(services.map((s) => s.providerName.toLowerCase()));
      for (const sp of providers) {
        if (includedProviderNames.has(String(sp.name || '').toLowerCase())) continue;
        services.push({
          id: `provider-${sp.id}`,
          targetRoute: `/services/provider/${sp.id}`,
          title: sp.specialization || sp.category || sp.name,
          description: sp.bio || '',
          providerName: sp.business_name || sp.name,
          category: sp.category || 'Services',
          location: sp.location || 'India',
          price: Number(sp.reviews_count || 0) > 0 ? `★ ${Number(sp.rating).toFixed(1)}` : 'Verified',
          imageUrl: await sanitizePublicMediaUrl(sp.avatar_url),
          isFeatured: Boolean(sp.is_featured),
        });
      }
    }

    // Leader Achievements & Milestones (NO 5-star review quotes)
    const stories = [];
    for (const l of leadersRes.rows || []) {
      const cleanBio = String(l.bio || '').trim();
      const hasFollowers = Number(l.followers_count || 0) > 0;
      const hasPosts = Number(l.posts_count || 0) > 0;
      if (!cleanBio && !hasFollowers && !hasPosts && !l.company_brand) continue;

      const roleLabel = l.designation || l.account_type || 'Community Leader';
      const milestoneParts = [];
      if (Number(l.followers_count || 0) > 0) milestoneParts.push(`${l.followers_count} Followers`);
      if (Number(l.posts_count || 0) > 0) milestoneParts.push(`${l.posts_count} Posts`);
      if (l.experience) milestoneParts.push(`${l.experience} Exp`);

      const achievementSummary =
        cleanBio ||
        `Leading growth at ${l.company_brand || 'Fortaa'} with active community mentorship${
          l.location ? ` in ${l.location}` : ''
        }.`;

      stories.push({
        id: `ach-${l.id}`,
        leaderId: l.id,
        author: l.name,
        role: roleLabel,
        companyBrand: l.company_brand || 'Fortaa Network',
        location: l.location || '',
        achievement: achievementSummary,
        highlightMetric: milestoneParts.join(' · ') || 'Active Fortaa Leader',
        followersCount: Number(l.followers_count || 0),
        postsCount: Number(l.posts_count || 0),
        avatarUrl: await sanitizePublicMediaUrl(l.avatar_url),
      });
    }

    const blogs = await Promise.all(
      (blogsRes.rows || []).map(async (b) => ({
        ...b,
        cover_image: await sanitizePublicMediaUrl(b.cover_image),
      }))
    );

    return res.status(200).json({
      success: true,
      stats: {
        companies: Math.max(Number(cRow.providers_count || 0), companies.length),
        leaders: Number(cRow.users_count || 0),
        opportunities: Number(cRow.opportunities_count || 0),
        community: Number(cRow.users_count || 0),
      },
      companies,
      opportunities,
      leaders,
      services,
      stories,
      events: eventsRes.rows || [],
      blogs,
    });
  } catch (error) {
    console.error('getLandingOverview error:', error);
    return res.status(500).json({ success: false, message: 'Failed to load landing data' });
  }
}

module.exports = {
  getDashboardOverview,
  getLandingOverview,
  getPublicBlogs,
  getPosts,
  createPost,
  votePoll,
  likePost,
  getPostLikers,
  updatePost,
  deletePost,
  getPostComments,
  addPostComment,
  likePostComment,
  deletePostComment,
  sharePost,
  reportPost,
  getTrainers,
  getLeaders,
  getServices,
  getEvents,
  getGroups,
  getOpportunities,
  createOpportunity,
  toggleOpportunityInterest,
  getServiceProviders,
  getServiceProviderById,
  registerServiceProvider,
  toggleFollowServiceProvider,
  bookServiceOffering,
  addServiceReview,
};
