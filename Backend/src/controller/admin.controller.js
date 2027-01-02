const db = require('../db/db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { getModerationSettings, updateModerationSettings } = require('../utils/moderationSettings');

// ─── Admin Dedicated Login API (OWASP Generic Error on Failure) ───
async function adminLogin(req, res) {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    const cleanEmail = String(email).trim().toLowerCase();

    if (!db.isDBConnected()) {
      // Fallback check against environment variables if DB is momentarily disconnected
      const envEmail = (process.env.ADMIN_EMAIL || 'admin@fortaa.com').toLowerCase();
      const envPassword = process.env.ADMIN_PASSWORD || 'Admin@Fortaa2026!';
      if (cleanEmail === envEmail && password === envPassword) {
        const token = jwt.sign(
          { id: 1, email: envEmail, role: 'admin' },
          process.env.JWT_SECRET || 'fortaa_super_secret_jwt_key_2026',
          { expiresIn: '30d' }
        );
        res.cookie('admin_token', token, {
          httpOnly: true,
          sameSite: 'lax',
          maxAge: 30 * 24 * 60 * 60 * 1000,
        });
        return res.status(200).json({
          success: true,
          message: 'Admin logged in successfully',
          token,
          user: {
            id: 1,
            name: 'Fortaa Admin',
            email: envEmail,
            role: 'admin',
            designation: 'Super Admin',
          },
        });
      }
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    const userRes = await db.query('SELECT * FROM users WHERE LOWER(email) = $1', [cleanEmail]);
    if (userRes.rows.length === 0) {
      // Option 2 Generic error: doesn't reveal whether user exists
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    const user = userRes.rows[0];

    // Check role: must be admin
    if (user.role !== 'admin') {
      // Option 2 Generic error: non-admin users get identical invalid message
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    // Verify password with bcrypt
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    // Issue JWT token with admin role
    const token = jwt.sign(
      { id: user.id, email: user.email, role: 'admin', memberId: user.member_id },
      process.env.JWT_SECRET || 'fortaa_super_secret_jwt_key_2026',
      { expiresIn: '30d' }
    );

    res.cookie('admin_token', token, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });

    return res.status(200).json({
      success: true,
      message: 'Admin logged in successfully',
      token,
      user: {
        id: user.id,
        name: user.name || 'Fortaa Admin',
        email: user.email,
        role: 'admin',
        designation: user.designation || 'Super Admin',
      },
    });
  } catch (error) {
    console.error('adminLogin error:', error);
    return res.status(500).json({ success: false, message: 'Server error, please try again' });
  }
}

async function safeInt(sql, params = []) {
  try {
    const res = await db.query(sql, params);
    return parseInt(res.rows[0]?.cnt ?? res.rows[0]?.count ?? 0, 10) || 0;
  } catch {
    return 0;
  }
}

async function safeRows(sql, params = []) {
  try {
    const res = await db.query(sql, params);
    return res.rows || [];
  } catch {
    return [];
  }
}

function calcGrowthPct(curr, prev) {
  if (prev > 0) return Math.round(((curr - prev) / prev) * 1000) / 10;
  return curr > 0 ? 100 : 0;
}

// ─── Admin Dashboard Stats (Real data from DB across all modules) ───
async function getAdminDashboardStats(req, res) {
  try {
    if (!db.isDBConnected()) {
      return res.status(200).json({
        success: true,
        stats: {
          totalUsers: 0,
          totalCompanies: 0,
          totalProducts: 0,
          totalEvents: 0,
          totalPosts: 0,
          totalGroups: 0,
          totalStories: 0,
          activeStories: 0,
          totalServiceProviders: 0,
          totalServiceOfferings: 0,
          totalServiceReviews: 0,
          totalOpportunities: 0,
          activeCampaigns: 0,
          totalAdEvents: 0,
          totalCommissions: 0,
          pendingPayouts: 0,
          unreadSupportCount: 0,
        },
      });
    }

    const [
      totalUsers,
      totalPosts,
      totalStories,
      activeStories,
      totalEvents,
      totalGroups,
      totalServicesLegacy,
      totalServiceProviders,
      totalServiceOfferings,
      totalServiceReviews,
      totalOpportunities,
      totalTrainers,
      totalMessages,
      totalFollows,
      activeCampaigns,
      totalAdEvents,
      totalCommissions,
      pendingPayouts,
      unreadSupportCount,
      newUsers30d,
      prevUsers30d,
      newCompanies30d,
      prevCompanies30d,
      newProducts30d,
      prevProducts30d,
      newEvents30d,
      prevEvents30d,
      newPosts30d,
    ] = await Promise.all([
      safeInt('SELECT COUNT(*)::int AS cnt FROM users'),
      safeInt('SELECT COUNT(*)::int AS cnt FROM posts'),
      safeInt('SELECT COUNT(*)::int AS cnt FROM stories'),
      safeInt('SELECT COUNT(*)::int AS cnt FROM stories WHERE expires_at > NOW()'),
      safeInt('SELECT COUNT(*)::int AS cnt FROM events'),
      safeInt('SELECT COUNT(*)::int AS cnt FROM groups'),
      safeInt('SELECT COUNT(*)::int AS cnt FROM services'),
      safeInt('SELECT COUNT(*)::int AS cnt FROM service_providers'),
      safeInt('SELECT COUNT(*)::int AS cnt FROM service_offerings'),
      safeInt('SELECT COUNT(*)::int AS cnt FROM service_reviews'),
      safeInt('SELECT COUNT(*)::int AS cnt FROM opportunities'),
      safeInt('SELECT COUNT(*)::int AS cnt FROM trainers'),
      safeInt('SELECT COUNT(*)::int AS cnt FROM messages'),
      safeInt('SELECT COUNT(*)::int AS cnt FROM follows'),
      safeInt('SELECT COUNT(*)::int AS cnt FROM sponsored_campaigns WHERE is_active = true'),
      safeInt('SELECT COUNT(*)::int AS cnt FROM ad_events'),
      safeInt('SELECT COUNT(*)::int AS cnt FROM referral_commissions'),
      safeInt("SELECT COUNT(*)::int AS cnt FROM payout_requests WHERE status = 'pending'"),
      safeInt('SELECT COUNT(*)::int AS cnt FROM support_queries WHERE is_read = false'),
      safeInt("SELECT COUNT(*)::int AS cnt FROM users WHERE created_at >= NOW() - INTERVAL '30 days'"),
      safeInt("SELECT COUNT(*)::int AS cnt FROM users WHERE created_at >= NOW() - INTERVAL '60 days' AND created_at < NOW() - INTERVAL '30 days'"),
      safeInt("SELECT COUNT(*)::int AS cnt FROM (SELECT created_at FROM groups UNION ALL SELECT created_at FROM service_providers) c WHERE created_at >= NOW() - INTERVAL '30 days'"),
      safeInt("SELECT COUNT(*)::int AS cnt FROM (SELECT created_at FROM groups UNION ALL SELECT created_at FROM service_providers) c WHERE created_at >= NOW() - INTERVAL '60 days' AND created_at < NOW() - INTERVAL '30 days'"),
      safeInt("SELECT COUNT(*)::int AS cnt FROM (SELECT created_at FROM opportunities UNION ALL SELECT created_at FROM service_offerings) p WHERE created_at >= NOW() - INTERVAL '30 days'"),
      safeInt("SELECT COUNT(*)::int AS cnt FROM (SELECT created_at FROM opportunities UNION ALL SELECT created_at FROM service_offerings) p WHERE created_at >= NOW() - INTERVAL '60 days' AND created_at < NOW() - INTERVAL '30 days'"),
      safeInt("SELECT COUNT(*)::int AS cnt FROM events WHERE created_at >= NOW() - INTERVAL '30 days'"),
      safeInt("SELECT COUNT(*)::int AS cnt FROM events WHERE created_at >= NOW() - INTERVAL '60 days' AND created_at < NOW() - INTERVAL '30 days'"),
      safeInt("SELECT COUNT(*)::int AS cnt FROM posts WHERE created_at >= NOW() - INTERVAL '30 days'"),
    ]);

    const totalCompanies = totalGroups + totalServiceProviders;
    const totalProducts = totalOpportunities + totalServiceOfferings + totalServicesLegacy;

    return res.status(200).json({
      success: true,
      stats: {
        totalUsers,
        totalCompanies,
        totalProducts,
        totalEvents,
        totalPosts,
        totalStories,
        activeStories,
        totalGroups,
        totalServices: totalServiceOfferings + totalServicesLegacy,
        totalServiceProviders,
        totalServiceOfferings,
        totalServiceReviews,
        totalOpportunities,
        totalTrainers,
        totalMessages,
        totalFollows,
        activeCampaigns,
        totalAdEvents,
        totalCommissions,
        pendingPayouts,
        unreadSupportCount,
        newUsersThisMonth: newUsers30d,
        newPostsThisMonth: newPosts30d,
        newCompaniesThisMonth: newCompanies30d,
        newProductsThisMonth: newProducts30d,
        newEventsThisMonth: newEvents30d,
        usersGrowthPct: calcGrowthPct(newUsers30d, prevUsers30d),
        companiesGrowthPct: calcGrowthPct(newCompanies30d, prevCompanies30d),
        productsGrowthPct: calcGrowthPct(newProducts30d, prevProducts30d),
        eventsGrowthPct: calcGrowthPct(newEvents30d, prevEvents30d),
      },
    });
  } catch (error) {
    console.error('getAdminDashboardStats error:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
}

// ─── Recent Activities (Real across all DB tables) ───
async function getAdminRecentActivities(req, res) {
  try {
    if (!db.isDBConnected()) {
      return res.status(200).json({ success: true, activities: [] });
    }

    const [
      newUsers,
      newPosts,
      newStories,
      newProviders,
      newReviews,
      newOpps,
      newGroups,
      newSupports,
      newCommissions,
    ] = await Promise.all([
      safeRows('SELECT id, name, designation, created_at FROM users ORDER BY created_at DESC LIMIT 4'),
      safeRows('SELECT id, author_name, content, media_type, created_at FROM posts ORDER BY created_at DESC LIMIT 4'),
      safeRows('SELECT s.id, COALESCE(u.name, s.author_name, \'Member\') AS author_name, s.media_type, s.created_at FROM stories s LEFT JOIN users u ON u.id = s.user_id ORDER BY s.created_at DESC LIMIT 3'),
      safeRows('SELECT id, name, category, created_at FROM service_providers ORDER BY created_at DESC LIMIT 3'),
      safeRows('SELECT sr.id, sr.reviewer_name, sr.rating, sp.name AS provider_name, sr.created_at FROM service_reviews sr JOIN service_providers sp ON sp.id = sr.provider_id ORDER BY sr.created_at DESC LIMIT 3'),
      safeRows('SELECT id, title, category, created_at FROM opportunities ORDER BY created_at DESC LIMIT 3'),
      safeRows('SELECT id, name, created_at FROM groups ORDER BY created_at DESC LIMIT 3'),
      safeRows('SELECT id, name, subject, created_at FROM support_queries ORDER BY created_at DESC LIMIT 3'),
      safeRows('SELECT id, level, amount, created_at FROM referral_commissions ORDER BY created_at DESC LIMIT 3'),
    ]);

    const activities = [];
    for (const u of newUsers) {
      activities.push({
        icon: 'user',
        title: 'New user registered',
        desc: `${u.name} (${u.designation || 'Member'})`,
        time: u.created_at,
        color: '#8B5CF6',
        type: 'user',
      });
    }
    for (const p of newPosts) {
      activities.push({
        icon: 'post',
        title: `New ${p.media_type === 'video' ? 'video ' : ''}post created`,
        desc: `${p.author_name || 'Member'}: ${(p.content || 'Shared media').substring(0, 42)}`,
        time: p.created_at,
        color: '#3B82F6',
        type: 'post',
      });
    }
    for (const st of newStories) {
      activities.push({
        icon: 'story',
        title: `New ${st.media_type || ''} story published`,
        desc: `${st.author_name} posted a 24h story`,
        time: st.created_at,
        color: '#EC4899',
        type: 'story',
      });
    }
    for (const sp of newProviders) {
      activities.push({
        icon: 'comp',
        title: 'Service provider registered',
        desc: `${sp.name} (${sp.category || 'Services'})`,
        time: sp.created_at,
        color: '#10B981',
        type: 'service',
      });
    }
    for (const rv of newReviews) {
      activities.push({
        icon: 'review',
        title: `${rv.rating}★ service review posted`,
        desc: `${rv.reviewer_name} reviewed ${rv.provider_name}`,
        time: rv.created_at,
        color: '#F59E0B',
        type: 'review',
      });
    }
    for (const op of newOpps) {
      activities.push({
        icon: 'prod',
        title: 'Opportunity listed',
        desc: `${op.title} (${op.category || 'Business'})`,
        time: op.created_at,
        color: '#6366F1',
        type: 'opportunity',
      });
    }
    for (const g of newGroups) {
      activities.push({
        icon: 'comp',
        title: 'Community group added',
        desc: g.name,
        time: g.created_at,
        color: '#EC4899',
        type: 'company',
      });
    }
    for (const sq of newSupports) {
      activities.push({
        icon: 'support',
        title: 'Support query received',
        desc: `${sq.name || 'User'}: ${sq.subject || 'Help request'}`,
        time: sq.created_at,
        color: '#EF4444',
        type: 'support',
      });
    }
    for (const rc of newCommissions) {
      activities.push({
        icon: 'commission',
        title: `Level ${rc.level} referral bonus`,
        desc: `₹${Number(rc.amount || 0).toFixed(2)} credited`,
        time: rc.created_at,
        color: '#059669',
        type: 'referral',
      });
    }

    activities.sort((a, b) => new Date(b.time) - new Date(a.time));
    const topActivities = activities.slice(0, 10);

    const now = new Date();
    for (const act of topActivities) {
      const diff = Math.max(0, Math.floor((now - new Date(act.time)) / 1000));
      if (diff < 60) act.timeAgo = `${diff}s ago`;
      else if (diff < 3600) act.timeAgo = `${Math.floor(diff / 60)}m ago`;
      else if (diff < 86400) act.timeAgo = `${Math.floor(diff / 3600)}h ago`;
      else act.timeAgo = `${Math.floor(diff / 86400)}d ago`;
    }

    return res.status(200).json({ success: true, activities: topActivities });
  } catch (error) {
    console.error('getAdminRecentActivities error:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
}

// ─── Latest Users (for the leads table) ───
async function getAdminLatestUsers(req, res) {
  try {
    if (!db.isDBConnected()) {
      return res.status(200).json({ success: true, users: [] });
    }

    const result = await db.query(
      `SELECT id, name, email, mobile_number, avatar_url, 
              COALESCE(designation, 'Member') as designation,
              created_at
       FROM users
       ORDER BY created_at DESC
       LIMIT 10`
    );

    return res.status(200).json({ success: true, users: result.rows });
  } catch (error) {
    console.error('getAdminLatestUsers error:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
}

// ─── Top Categories (Aggregated from users, service_providers & opportunities) ───
async function getAdminTopCategories(req, res) {
  try {
    if (!db.isDBConnected()) {
      return res.status(200).json({ success: true, categories: [] });
    }

    const rows = await safeRows(
      `SELECT LOWER(TRIM(cat)) AS cat_key, MIN(TRIM(cat)) AS name, COUNT(*)::int AS count
       FROM (
         SELECT business_category AS cat FROM users WHERE business_category IS NOT NULL AND TRIM(business_category) != ''
         UNION ALL
         SELECT category AS cat FROM service_providers WHERE category IS NOT NULL AND TRIM(category) != ''
         UNION ALL
         SELECT category AS cat FROM opportunities WHERE category IS NOT NULL AND TRIM(category) != ''
       ) all_cats
       GROUP BY LOWER(TRIM(cat))
       ORDER BY count DESC, name ASC
       LIMIT 6`
    );

    const categories = rows.map((r, i) => ({
      id: i + 1,
      name: r.name,
      count: parseInt(r.count, 10) || 0,
      status: 'Active',
    }));

    return res.status(200).json({ success: true, categories });
  } catch (error) {
    console.error('getAdminTopCategories error:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
}

// ─── Latest Companies / Service Providers & Groups ───
async function getAdminLatestCompanies(req, res) {
  try {
    if (!db.isDBConnected()) {
      return res.status(200).json({ success: true, companies: [] });
    }

    const rows = await safeRows(
      `SELECT * FROM (
         SELECT sp.id,
                COALESCE(NULLIF(TRIM(sp.business_name), ''), sp.name) AS name,
                COALESCE(NULLIF(TRIM(sp.category), ''), sp.specialization, 'Services') AS category,
                sp.avatar_url AS icon_url,
                COALESCE(sp.status, 'approved') AS status,
                'Provider' AS kind,
                sp.created_at
         FROM service_providers sp
         UNION ALL
         SELECT g.id,
                g.name,
                COALESCE(NULLIF(TRIM(g.category), ''), 'Community') AS category,
                g.icon_url,
                'active' AS status,
                'Group' AS kind,
                g.created_at
         FROM groups g
       ) combined
       ORDER BY created_at DESC NULLS LAST
       LIMIT 8`
    );

    return res.status(200).json({ success: true, companies: rows });
  } catch (error) {
    console.error('getAdminLatestCompanies error:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
}

// ─── Recent Events ───
async function getAdminRecentEvents(req, res) {
  try {
    if (!db.isDBConnected()) {
      return res.status(200).json({ success: true, events: [] });
    }

    const rows = await safeRows(
      `SELECT id, date, month, title, type, created_at
       FROM events
       ORDER BY created_at DESC
       LIMIT 6`
    );

    return res.status(200).json({ success: true, events: rows });
  } catch (error) {
    console.error('getAdminRecentEvents error:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
}

// ─── Platform Statistics (Real Aggregated Views, Clicks, Active Users, Media & Campaigns) ───
async function getAdminPlatformStats(req, res) {
  try {
    if (!db.isDBConnected()) {
      return res.status(200).json({
        success: true,
        platformStats: {
          totalPageViews: 0,
          totalClicks: 0,
          conversionRate: '0%',
          activeUsers: 0,
          websiteVisitors: 0,
          activeCampaigns: 0,
          totalMediaUploads: 0,
        },
      });
    }

    const [
      profileViewsSum,
      oppViewsSum,
      providerVisitsSum,
      storiesViewsCount,
      adImpressions,
      adClicks,
      postLikes,
      postComments,
      commentLikes,
      storyLikes,
      storyPollVotes,
      oppApplications,
      providerFollows,
      activeCampaigns,
      mediaPostsCount,
      mediaStoriesCount,
      activeUsers,
      uniqueVisitors,
    ] = await Promise.all([
      safeInt('SELECT COALESCE(SUM(views_count), 0)::int AS cnt FROM profile_views'),
      safeInt('SELECT COALESCE(SUM(views_count), 0)::int AS cnt FROM opportunities'),
      safeInt('SELECT COALESCE(SUM(visits_count), 0)::int AS cnt FROM service_providers'),
      safeInt('SELECT COUNT(*)::int AS cnt FROM story_views'),
      safeInt("SELECT COUNT(*)::int AS cnt FROM ad_events WHERE event_type = 'impression'"),
      safeInt("SELECT COUNT(*)::int AS cnt FROM ad_events WHERE event_type = 'click'"),
      safeInt('SELECT COUNT(*)::int AS cnt FROM post_likes'),
      safeInt('SELECT COUNT(*)::int AS cnt FROM post_comments'),
      safeInt('SELECT COUNT(*)::int AS cnt FROM post_comment_likes'),
      safeInt('SELECT COUNT(*)::int AS cnt FROM story_likes'),
      safeInt('SELECT COUNT(*)::int AS cnt FROM story_poll_votes'),
      safeInt('SELECT COUNT(*)::int AS cnt FROM opportunity_applications'),
      safeInt('SELECT COUNT(*)::int AS cnt FROM service_provider_follows'),
      safeInt('SELECT COUNT(*)::int AS cnt FROM sponsored_campaigns WHERE is_active = true'),
      safeInt("SELECT COUNT(*)::int AS cnt FROM posts WHERE COALESCE(image_url, '') != '' OR COALESCE(video_url, '') != ''"),
      safeInt("SELECT COUNT(*)::int AS cnt FROM stories WHERE COALESCE(media_url, '') != ''"),
      safeInt(
        `SELECT COUNT(DISTINCT user_id)::int AS cnt FROM (
           SELECT user_id FROM posts WHERE created_at >= NOW() - INTERVAL '30 days' AND user_id IS NOT NULL
           UNION
           SELECT user_id FROM stories WHERE created_at >= NOW() - INTERVAL '30 days' AND user_id IS NOT NULL
           UNION
           SELECT user_id FROM post_likes WHERE created_at >= NOW() - INTERVAL '30 days'
           UNION
           SELECT user_id FROM post_comments WHERE created_at >= NOW() - INTERVAL '30 days' AND user_id IS NOT NULL
           UNION
           SELECT sender_id AS user_id FROM messages WHERE created_at >= NOW() - INTERVAL '30 days' AND sender_id IS NOT NULL
           UNION
           SELECT user_id FROM service_reviews WHERE created_at >= NOW() - INTERVAL '30 days' AND user_id IS NOT NULL
         ) active_users`
      ),
      safeInt('SELECT COUNT(DISTINCT viewer_id)::int AS cnt FROM profile_views'),
    ]);

    const totalPageViews =
      profileViewsSum + oppViewsSum + providerVisitsSum + storiesViewsCount + adImpressions;
    const totalClicks =
      postLikes +
      postComments +
      commentLikes +
      storyLikes +
      storyPollVotes +
      adClicks +
      oppApplications +
      providerFollows;
    const conversionRate =
      totalPageViews > 0
        ? ((totalClicks / totalPageViews) * 100).toFixed(1)
        : '0.0';

    return res.status(200).json({
      success: true,
      platformStats: {
        totalPageViews,
        totalClicks,
        conversionRate: `${conversionRate}%`,
        activeUsers,
        websiteVisitors: uniqueVisitors + providerVisitsSum + oppViewsSum,
        activeCampaigns,
        totalMediaUploads: mediaPostsCount + mediaStoriesCount,
        totalAdEvents: adImpressions + adClicks,
      },
    });
  } catch (error) {
    console.error('getAdminPlatformStats error:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
}

// ─── Real Time-Series Charts, User Distribution & Latest Posts ───
async function getAdminOverviewCharts(req, res) {
  try {
    const rawRange = String(req.query.range || '7d').toLowerCase();
    const days =
      rawRange === '30d' || rawRange.includes('30')
        ? 30
        : rawRange === '3m' || rawRange.includes('month')
          ? 90
          : 7;
    const bucketSize = days === 90 ? 15 : days === 30 ? 5 : 1;
    const bucketCount = Math.ceil(days / bucketSize);

    if (!db.isDBConnected()) {
      return res.status(200).json({
        success: true,
        range: rawRange,
        trafficSeries: [],
        registrationSeries: [],
        userDistribution: [],
        latestPosts: [],
      });
    }

    const [
      baselineUsers,
      userDates,
      postDates,
      storyDates,
      adEventDates,
      likeDates,
      commentDates,
      messageDates,
      distRows,
      latestPostRows,
    ] = await Promise.all([
      safeInt(`SELECT COUNT(*)::int AS cnt FROM users WHERE created_at < NOW() - ($1 || ' days')::INTERVAL`, [days]),
      safeRows(`SELECT created_at FROM users WHERE created_at >= NOW() - ($1 || ' days')::INTERVAL`, [days]),
      safeRows(`SELECT created_at FROM posts WHERE created_at >= NOW() - ($1 || ' days')::INTERVAL`, [days]),
      safeRows(`SELECT created_at FROM stories WHERE created_at >= NOW() - ($1 || ' days')::INTERVAL`, [days]),
      safeRows(`SELECT created_at FROM ad_events WHERE created_at >= NOW() - ($1 || ' days')::INTERVAL`, [days]),
      safeRows(`SELECT created_at FROM post_likes WHERE created_at >= NOW() - ($1 || ' days')::INTERVAL`, [days]),
      safeRows(`SELECT created_at FROM post_comments WHERE created_at >= NOW() - ($1 || ' days')::INTERVAL`, [days]),
      safeRows(`SELECT created_at FROM messages WHERE created_at >= NOW() - ($1 || ' days')::INTERVAL`, [days]),
      safeRows(
        `SELECT COALESCE(NULLIF(TRIM(u.account_type), ''), NULLIF(TRIM(u.designation), ''), 'Member') AS category,
                COUNT(*)::int AS count
         FROM users u
         GROUP BY 1
         ORDER BY count DESC`
      ),
      safeRows(
        `SELECT id, author_name, content, media_type, likes_count, comments_count, created_at
         FROM posts
         ORDER BY created_at DESC
         LIMIT 6`
      ),
    ]);

    const now = new Date();
    now.setHours(23, 59, 59, 999);
    const buckets = [];
    for (let i = bucketCount - 1; i >= 0; i--) {
      const end = new Date(now);
      end.setDate(now.getDate() - i * bucketSize);
      const start = new Date(end);
      start.setDate(end.getDate() - (bucketSize - 1));
      start.setHours(0, 0, 0, 0);

      const label = end.toLocaleDateString('en-US', { month: 'short', day: '2-digit' });
      buckets.push({
        label,
        startMs: start.getTime(),
        endMs: end.getTime(),
        registrations: 0,
        activity: 0,
      });
    }

    const addToBucket = (rows, field) => {
      for (const r of rows) {
        if (!r.created_at) continue;
        const ts = new Date(r.created_at).getTime();
        const b = buckets.find((x) => ts >= x.startMs && ts <= x.endMs);
        if (b) b[field] += 1;
      }
    };

    addToBucket(userDates, 'registrations');
    addToBucket(userDates, 'activity');
    addToBucket(postDates, 'activity');
    addToBucket(storyDates, 'activity');
    addToBucket(adEventDates, 'activity');
    addToBucket(likeDates, 'activity');
    addToBucket(commentDates, 'activity');
    addToBucket(messageDates, 'activity');

    let runningUsers = baselineUsers;
    const registrationSeries = buckets.map((b) => {
      runningUsers += b.registrations;
      return {
        label: b.label,
        value: runningUsers,
        newCount: b.registrations,
      };
    });

    const totalDistUsers = distRows.reduce((acc, r) => acc + (parseInt(r.count, 10) || 0), 0);
    const distColors = ['#954FF0', '#3D8AFB', '#5ACD9C', '#FBB840', '#EC4899', '#64748B'];
    const userDistribution = distRows.map((r, idx) => {
      const count = parseInt(r.count, 10) || 0;
      return {
        label: r.category,
        count,
        pct: totalDistUsers > 0 ? Math.round((count / totalDistUsers) * 100) : 0,
        color: distColors[idx % distColors.length],
      };
    });

    const latestPosts = latestPostRows.map((p) => ({
      id: p.id,
      title: (p.content || '').trim().slice(0, 42) || (p.media_type === 'video' ? 'Video Post' : 'Community Post'),
      category: p.media_type === 'video' ? 'Video' : p.media_type === 'poll' ? 'Poll' : p.media_type === 'image' ? 'Photo' : 'Update',
      author: p.author_name || 'Member',
      likesCount: parseInt(p.likes_count || 0, 10),
      commentsCount: parseInt(p.comments_count || 0, 10),
      publishedOn: p.created_at
        ? new Date(p.created_at).toLocaleString('en-GB', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
          })
        : 'Recently',
      status: 'Published',
    }));

    return res.status(200).json({
      success: true,
      range: rawRange,
      trafficSeries: buckets.map((b) => ({ label: b.label, value: b.activity })),
      registrationSeries,
      userDistribution,
      totalDistUsers,
      latestPosts,
    });
  } catch (error) {
    console.error('getAdminOverviewCharts error:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
}

// ─── Admin User Management (Edit / Suspend / Activate / Delete) ───
async function updateAdminUser(req, res) {
  try {
    const userId = parseInt(req.params.id, 10);
    if (!Number.isFinite(userId) || userId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid user ID' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    await ensureLeaderAdminColumns();
    const existingRes = await db.query('SELECT * FROM users WHERE id = $1', [userId]);
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    const row = existingRes.rows[0];
    const b = req.body || {};

    const nextRole =
      b.status === 'Suspended'
        ? 'suspended'
        : b.status === 'Approved'
          ? (row.role === 'suspended' ? 'user' : row.role || 'user')
          : row.role || 'user';
    const nextLeaderStatus =
      b.status === 'Suspended'
        ? 'suspended'
        : b.status === 'Approved'
          ? 'approved'
          : row.leader_status || 'approved';

    const upd = await db.query(
      `UPDATE users
       SET name = $1,
           mobile_number = $2,
           account_type = $3,
           designation = $4,
           location = $5,
           company_brand = $6,
           role = $7,
           leader_status = $8
       WHERE id = $9
       RETURNING id, member_id, name, email, mobile_number, account_type, designation, location, company_brand, role, leader_status, created_at`,
      [
        b.name !== undefined && String(b.name).trim() ? String(b.name).trim() : row.name,
        b.phone !== undefined ? (String(b.phone).trim() === '-' ? null : String(b.phone).trim()) : row.mobile_number,
        b.accountType !== undefined ? String(b.accountType).trim() : row.account_type,
        b.designation !== undefined ? String(b.designation).trim() : row.designation,
        b.location !== undefined ? String(b.location).trim() : row.location,
        b.companyBrand !== undefined ? String(b.companyBrand).trim() : row.company_brand,
        nextRole,
        nextLeaderStatus,
        userId,
      ]
    );

    return res.status(200).json({ success: true, user: upd.rows[0] });
  } catch (error) {
    console.error('updateAdminUser error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update user' });
  }
}

async function deleteAdminUser(req, res) {
  try {
    const userId = parseInt(req.params.id, 10);
    if (!Number.isFinite(userId) || userId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid user ID' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    const check = await db.query('SELECT id, role FROM users WHERE id = $1', [userId]);
    if (check.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    if (check.rows[0].role === 'admin') {
      return res.status(403).json({ success: false, message: 'Cannot delete an administrator account' });
    }

    await db.query('DELETE FROM users WHERE id = $1', [userId]);
    return res.status(200).json({ success: true, deletedId: userId });
  } catch (error) {
    console.error('deleteAdminUser error:', error);
    return res.status(500).json({ success: false, message: 'Failed to delete user (user may have linked records; try suspending instead)' });
  }
}

let leaderSchemaReadyPromise = null;

async function ensureLeaderAdminColumns() {
  if (!db.isDBConnected()) return;
  if (!leaderSchemaReadyPromise) {
    leaderSchemaReadyPromise = Promise.all([
      db.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS leader_rank VARCHAR(60)'),
      db.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS leader_verified BOOLEAN DEFAULT FALSE'),
      db.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS leader_featured BOOLEAN DEFAULT FALSE'),
      db.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS leader_featured_slot INT'),
      db.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS leader_status VARCHAR(30) DEFAULT 'approved'"),
    ]).catch((err) => {
      leaderSchemaReadyPromise = null;
      throw err;
    });
  }
  return leaderSchemaReadyPromise;
}

function inferLeaderLevel(rank, designation) {
  const src = String(rank || designation || '').trim();
  const lower = src.toLowerCase();
  if (lower.includes('diamond')) return 'Diamond';
  if (lower.includes('platinum')) return 'Platinum';
  if (lower.includes('gold')) return 'Gold';
  if (lower.includes('silver')) return 'Silver';
  if (lower.includes('bronze')) return 'Bronze';
  if (lower.includes('top')) return 'Top Leader';
  return src || 'Leader';
}

// ─── Admin Leader Management (Real DB Users, Follows, Referrals & Moderation) ───
async function getAdminLeaders(req, res) {
  try {
    if (!db.isDBConnected()) {
      return res.status(200).json({
        success: true,
        leaders: [],
        stats: { totalLeaders: 0, topLeaders: 0, verifiedCount: 0, pendingApproval: 0 },
        levelCounts: { all: 0, top: 0, Diamond: 0, Platinum: 0, Gold: 0, Silver: 0, Bronze: 0 },
        pendingRequests: [],
        featuredSlots: [],
      });
    }

    await ensureLeaderAdminColumns();

    const rows = await safeRows(
      `SELECT u.id, u.member_id, u.name, u.email, u.mobile_number, u.whatsapp_number,
              u.account_type, u.designation, u.company_brand, u.business_name, u.business_category,
              u.location, u.bio, u.experience, u.avatar_url, u.email_verified, u.mobile_verified,
              u.role, u.created_at, u.leader_rank,
              COALESCE(u.leader_verified, FALSE) AS leader_verified,
              COALESCE(u.leader_featured, FALSE) AS leader_featured,
              u.leader_featured_slot,
              COALESCE(u.leader_status, 'approved') AS leader_status,
              (SELECT COUNT(*)::int FROM follows f WHERE f.following_id = u.id AND (f.status = 'accepted' OR f.status IS NULL)) AS followers_count,
              (SELECT COUNT(*)::int FROM follows f WHERE f.follower_id = u.id AND (f.status = 'accepted' OR f.status IS NULL)) AS following_count,
              (SELECT COUNT(*)::int FROM users r WHERE r.referred_by_user_id = u.id) AS referrals_count,
              (SELECT COUNT(*)::int FROM posts p WHERE p.user_id = u.id) AS posts_count,
              (SELECT COALESCE(SUM(pv.views_count), 0)::int FROM profile_views pv WHERE pv.target_id = u.id) AS views_count
       FROM users u
       WHERE COALESCE(u.role, 'user') <> 'admin'
       ORDER BY COALESCE(u.leader_featured, FALSE) DESC,
                u.leader_featured_slot ASC NULLS LAST,
                followers_count DESC,
                u.created_at DESC`
    );

    const leaders = rows.map((u) => {
      const level = inferLeaderLevel(u.leader_rank, u.designation);
      const isVerified = Boolean(u.leader_verified || u.email_verified || u.mobile_verified);
      const isFeatured = Boolean(u.leader_featured);
      const followersCount = parseInt(u.followers_count || 0, 10);
      const followingCount = parseInt(u.following_count || 0, 10);
      const referralsCount = parseInt(u.referrals_count || 0, 10);
      const networkCount = followingCount + referralsCount;
      const viewsCount = parseInt(u.views_count || 0, 10);
      const isTop = isFeatured || ['Diamond', 'Platinum', 'Top Leader'].includes(level) || followersCount >= 5;

      return {
        id: u.id,
        memberId: u.member_id || `FRT-${u.id}`,
        name: u.name || 'Fortaa Leader',
        email: u.email,
        phone: u.mobile_number || u.whatsapp_number || '-',
        avatarUrl: u.avatar_url || null,
        accountType: u.account_type || 'Leader',
        designation: u.designation || level,
        leaderRank: u.leader_rank || '',
        level,
        isTop,
        companyBrand: u.company_brand || u.business_name || '',
        businessCategory: u.business_category || '',
        location: u.location || 'India',
        bio: u.bio || '',
        experience: u.experience || '',
        followersCount,
        followingCount,
        referralsCount,
        networkCount,
        postsCount: parseInt(u.posts_count || 0, 10),
        viewsCount,
        isVerified,
        isFeatured,
        featuredSlot: u.leader_featured_slot ? parseInt(u.leader_featured_slot, 10) : null,
        status: u.leader_status || 'approved',
        createdAt: u.created_at,
      };
    });

    const levelCounts = {
      all: leaders.length,
      top: leaders.filter((l) => l.isTop).length,
      Diamond: leaders.filter((l) => l.level === 'Diamond').length,
      Platinum: leaders.filter((l) => l.level === 'Platinum').length,
      Gold: leaders.filter((l) => l.level === 'Gold').length,
      Silver: leaders.filter((l) => l.level === 'Silver').length,
      Bronze: leaders.filter((l) => l.level === 'Bronze').length,
    };

    const stats = {
      totalLeaders: leaders.length,
      topLeaders: levelCounts.top,
      verifiedCount: leaders.filter((l) => l.isVerified).length,
      pendingApproval: leaders.filter((l) => l.status === 'pending' || !l.isVerified).length,
      featuredCount: leaders.filter((l) => l.isFeatured).length,
    };

    const pendingRequests = leaders
      .filter((l) => l.status === 'pending' || !l.isVerified)
      .slice(0, 6)
      .map((l) => ({
        id: l.id,
        name: l.name,
        email: l.email,
        avatarUrl: l.avatarUrl,
        requestType: l.status === 'pending' ? 'Leader Approval' : 'Verification',
        submittedOn: l.createdAt,
        level: l.level,
      }));

    const featuredExplicit = leaders
      .filter((l) => l.isFeatured)
      .sort((a, b) => (a.featuredSlot || 999) - (b.featuredSlot || 999));
    const featuredSlots = (featuredExplicit.length >= 3
      ? featuredExplicit
      : [...featuredExplicit, ...leaders.filter((l) => !l.isFeatured)]
    ).slice(0, 3);

    return res.status(200).json({
      success: true,
      leaders,
      stats,
      levelCounts,
      pendingRequests,
      featuredSlots,
    });
  } catch (error) {
    console.error('getAdminLeaders error:', error);
    return res.status(500).json({ success: false, message: 'Failed to load leaders' });
  }
}

async function createAdminLeader(req, res) {
  try {
    const {
      name,
      email,
      password,
      phone,
      designation,
      leaderRank = 'Gold',
      location = 'India',
      companyBrand = '',
      businessCategory = '',
      bio = '',
      isVerified = true,
      isFeatured = false,
      featuredSlot = null,
    } = req.body || {};

    if (!name || !String(name).trim() || !email || !String(email).trim()) {
      return res.status(400).json({ success: false, message: 'Leader name and email are required' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    await ensureLeaderAdminColumns();
    const cleanEmail = String(email).trim().toLowerCase();
    const dup = await db.query('SELECT id FROM users WHERE LOWER(email) = $1', [cleanEmail]);
    if (dup.rows.length > 0) {
      return res.status(409).json({ success: false, message: 'A user with this email already exists' });
    }

    const hashedPassword = await bcrypt.hash(String(password || 'FortaaLeader@2026'), 10);
    const memberId = `FRT-${Date.now().toString().slice(-6)}`;
    const finalDesignation = String(designation || `${leaderRank} Leader`).trim();

    const ins = await db.query(
      `INSERT INTO users (
         member_id, account_type, name, email, password, mobile_number,
         designation, company_brand, business_category, location, bio,
         email_verified, leader_rank, leader_verified, leader_featured, leader_featured_slot, leader_status, role
       )
       VALUES ($1, 'Team Leader', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $11, $13, $14, 'approved', 'user')
       RETURNING id, member_id, name, email, designation, location, leader_rank, leader_verified, leader_featured, leader_status, created_at`,
      [
        memberId,
        String(name).trim(),
        cleanEmail,
        hashedPassword,
        phone ? String(phone).trim() : null,
        finalDesignation,
        companyBrand ? String(companyBrand).trim() : null,
        businessCategory ? String(businessCategory).trim() : null,
        String(location || 'India').trim(),
        bio ? String(bio).trim() : null,
        Boolean(isVerified),
        String(leaderRank || 'Gold').trim(),
        Boolean(isFeatured),
        featuredSlot ? parseInt(featuredSlot, 10) : null,
      ]
    );

    return res.status(201).json({ success: true, leader: ins.rows[0] });
  } catch (error) {
    console.error('createAdminLeader error:', error);
    return res.status(500).json({ success: false, message: 'Failed to create leader' });
  }
}

async function updateAdminLeader(req, res) {
  try {
    const leaderId = parseInt(req.params.id, 10);
    if (!Number.isFinite(leaderId) || leaderId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid leader ID' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    await ensureLeaderAdminColumns();
    const existingRes = await db.query('SELECT * FROM users WHERE id = $1', [leaderId]);
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Leader not found' });
    }
    const row = existingRes.rows[0];
    const body = req.body || {};
    const validStatuses = ['approved', 'pending', 'suspended'];
    if (body.status && !validStatuses.includes(body.status)) {
      return res.status(400).json({ success: false, message: 'Invalid leader status' });
    }

    const nextVerified =
      typeof body.isVerified === 'boolean'
        ? body.isVerified
        : typeof body.leader_verified === 'boolean'
          ? body.leader_verified
          : Boolean(row.leader_verified || row.email_verified);
    const nextFeatured =
      typeof body.isFeatured === 'boolean'
        ? body.isFeatured
        : typeof body.leader_featured === 'boolean'
          ? body.leader_featured
          : Boolean(row.leader_featured);

    const upd = await db.query(
      `UPDATE users
       SET leader_rank = $1,
           designation = $2,
           location = $3,
           company_brand = $4,
           bio = $5,
           leader_verified = $6,
           email_verified = CASE WHEN $6 = TRUE THEN TRUE ELSE email_verified END,
           leader_featured = $7,
           leader_featured_slot = $8,
           leader_status = $9
       WHERE id = $10
       RETURNING id, name, email, designation, location, leader_rank, leader_verified, leader_featured, leader_featured_slot, leader_status`,
      [
        body.leaderRank !== undefined ? String(body.leaderRank).trim() : row.leader_rank,
        body.designation !== undefined ? String(body.designation).trim() : row.designation,
        body.location !== undefined ? String(body.location).trim() : row.location,
        body.companyBrand !== undefined ? String(body.companyBrand).trim() : row.company_brand,
        body.bio !== undefined ? String(body.bio).trim() : row.bio,
        nextVerified,
        nextFeatured,
        body.featuredSlot !== undefined ? (body.featuredSlot ? parseInt(body.featuredSlot, 10) : null) : row.leader_featured_slot,
        body.status || row.leader_status || 'approved',
        leaderId,
      ]
    );

    return res.status(200).json({ success: true, leader: upd.rows[0] });
  } catch (error) {
    console.error('updateAdminLeader error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update leader' });
  }
}

// ─── Admin Opportunities & Services Moderation ───
async function getAdminOpportunities(req, res) {
  try {
    if (!db.isDBConnected()) {
      return res.status(200).json({
        success: true,
        opportunities: [],
        stats: { total: 0, active: 0, pending: 0, closed: 0, rejected: 0, totalApplications: 0, newThisMonth: 0 },
        categoryDistribution: [],
        recentActivity: [],
      });
    }
    const rows = await safeRows(
      `SELECT o.*,
              COALESCE(o.host_avatar, u.avatar_url) AS resolved_host_avatar,
              COALESCE(o.host_name, u.name, 'Fortaa Leader') AS resolved_host_name,
              (SELECT COUNT(*)::int FROM opportunity_applications oa WHERE oa.opportunity_id = o.id) AS applications_count
       FROM opportunities o
       LEFT JOIN users u ON u.id = o.host_id
       ORDER BY o.created_at DESC, o.id DESC
       LIMIT 200`
    );

    const opportunities = rows.map((r) => ({
      ...r,
      host_avatar: r.resolved_host_avatar || r.host_avatar || null,
      host_name: r.resolved_host_name || r.host_name || 'Fortaa Leader',
      status: (r.status || 'approved').toLowerCase(),
      applications_count: parseInt(r.applications_count || 0, 10),
      interested_count: parseInt(r.interested_count || 0, 10),
      views_count: parseInt(r.views_count || 0, 10),
    }));

    const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const stats = {
      total: opportunities.length,
      active: opportunities.filter((o) => o.status === 'approved').length,
      pending: opportunities.filter((o) => o.status === 'pending').length,
      rejected: opportunities.filter((o) => o.status === 'rejected').length,
      closed: opportunities.filter((o) => o.status === 'closed').length,
      totalApplications: opportunities.reduce((s, o) => s + o.applications_count, 0),
      newThisMonth: opportunities.filter((o) => o.created_at && new Date(o.created_at).getTime() >= thirtyDaysAgo).length,
    };

    const catMap = new Map();
    for (const o of opportunities) {
      const cat = (o.category || 'Business').trim();
      catMap.set(cat, (catMap.get(cat) || 0) + 1);
    }
    const palette = ['#6326AE', '#3B82F6', '#10B981', '#F59E0B', '#EC4899', '#8B5CF6'];
    const categoryDistribution = Array.from(catMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name, count], idx) => ({
        name,
        count,
        pct: opportunities.length > 0 ? Math.round((count / opportunities.length) * 100) : 0,
        color: palette[idx % palette.length],
      }));

    const recentApps = await safeRows(
      `SELECT oa.id, oa.applicant_name, oa.status, oa.created_at, o.title AS opp_title
       FROM opportunity_applications oa
       JOIN opportunities o ON o.id = oa.opportunity_id
       ORDER BY oa.created_at DESC
       LIMIT 5`
    );

    const activityItems = [];
    for (const o of opportunities.slice(0, 6)) {
      activityItems.push({
        type: o.status === 'pending' ? 'pending' : o.status === 'rejected' ? 'rejected' : 'approved',
        title:
          o.status === 'pending'
            ? 'Opportunity Pending Review'
            : o.status === 'closed'
              ? 'Opportunity Closed'
              : o.status === 'rejected'
                ? 'Opportunity Rejected'
                : 'Opportunity Active',
        desc: o.title,
        actor: o.host_name,
        avatar: o.host_avatar,
        time: o.updated_at || o.created_at,
      });
    }
    for (const app of recentApps) {
      activityItems.push({
        type: 'application',
        title: 'New Application',
        desc: `${app.applicant_name || 'Candidate'} applied to ${app.opp_title}`,
        actor: app.applicant_name,
        avatar: null,
        time: app.created_at,
      });
    }
    activityItems.sort((a, b) => new Date(b.time) - new Date(a.time));

    return res.status(200).json({
      success: true,
      opportunities,
      stats,
      categoryDistribution,
      recentActivity: activityItems.slice(0, 6),
    });
  } catch (error) {
    console.error('getAdminOpportunities error:', error);
    return res.status(500).json({ success: false, message: 'Failed to load opportunities' });
  }
}

async function createAdminOpportunity(req, res) {
  try {
    const {
      title,
      category = 'Business',
      badge = 'New',
      description = '',
      location = 'Online',
      startDate = '',
      eventDate = 'Upcoming',
      priceAmount = 0,
      isFree = true,
      minInvestment = '',
      imageUrl = '',
      hostName = 'Fortaa Admin',
      status = 'approved',
      isFeatured = false,
    } = req.body || {};

    if (!title || !String(title).trim()) {
      return res.status(400).json({ success: false, message: 'Opportunity title is required' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    const numericPrice = isFree ? 0 : Number(priceAmount) || 0;
    const displayPrice = isFree ? 'Free' : `₹${numericPrice.toLocaleString('en-IN')}`;
    const validStatuses = ['approved', 'pending', 'rejected', 'closed'];
    const finalStatus = validStatuses.includes(status) ? status : 'approved';

    const ins = await db.query(
      `INSERT INTO opportunities (
         title, category, badge, is_new, price, price_amount, is_free, location,
         event_date, start_date, min_investment, description, image_url,
         host_name, host_handle, status, is_featured
       )
       VALUES ($1, $2, $3, TRUE, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'fortaa_admin', $14, $15)
       RETURNING *`,
      [
        String(title).trim().slice(0, 195),
        String(category || 'Business').trim().slice(0, 75),
        String(badge || 'New').trim().slice(0, 35),
        displayPrice,
        numericPrice,
        Boolean(isFree),
        String(location || 'Online').trim().slice(0, 115),
        String(eventDate || startDate || 'Upcoming').trim().slice(0, 75),
        startDate ? String(startDate).trim().slice(0, 75) : null,
        minInvestment ? String(minInvestment).trim().slice(0, 95) : null,
        String(description || '').trim(),
        imageUrl ? String(imageUrl).trim() : null,
        String(hostName || 'Fortaa Admin').trim().slice(0, 145),
        finalStatus,
        Boolean(isFeatured),
      ]
    );

    return res.status(201).json({ success: true, opportunity: ins.rows[0] });
  } catch (error) {
    console.error('createAdminOpportunity error:', error);
    return res.status(500).json({ success: false, message: 'Failed to create opportunity' });
  }
}

async function updateAdminOpportunity(req, res) {
  try {
    const oppId = parseInt(req.params.id, 10);
    if (!Number.isFinite(oppId) || oppId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid opportunity ID' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }
    const existing = await db.query('SELECT * FROM opportunities WHERE id = $1', [oppId]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Opportunity not found' });
    }
    const row = existing.rows[0];
    const b = req.body || {};
    const validStatuses = ['approved', 'pending', 'rejected', 'closed'];
    const nextStatus = b.status && validStatuses.includes(b.status) ? b.status : row.status || 'approved';
    const nextIsFree = typeof b.isFree === 'boolean' ? b.isFree : Boolean(row.is_free);
    const nextPriceAmt = b.priceAmount !== undefined ? (nextIsFree ? 0 : Number(b.priceAmount) || 0) : Number(row.price_amount || 0);
    const nextPrice = nextIsFree ? 'Free' : `₹${nextPriceAmt.toLocaleString('en-IN')}`;

    const upd = await db.query(
      `UPDATE opportunities
       SET title = $1,
           category = $2,
           badge = $3,
           description = $4,
           location = $5,
           start_date = $6,
           event_date = $7,
           is_free = $8,
           price_amount = $9,
           price = $10,
           status = $11,
           is_featured = $12,
           image_url = $13,
           min_investment = $14,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $15
       RETURNING *`,
      [
        b.title ? String(b.title).trim().slice(0, 195) : row.title,
        b.category ? String(b.category).trim().slice(0, 75) : row.category,
        b.badge !== undefined ? String(b.badge).trim().slice(0, 35) : row.badge,
        b.description !== undefined ? String(b.description).trim() : row.description,
        b.location !== undefined ? String(b.location).trim().slice(0, 115) : row.location,
        b.startDate !== undefined ? (String(b.startDate).trim() || null) : row.start_date,
        b.eventDate !== undefined ? String(b.eventDate).trim() : row.event_date,
        nextIsFree,
        nextPriceAmt,
        nextPrice,
        nextStatus,
        typeof b.isFeatured === 'boolean' ? b.isFeatured : Boolean(row.is_featured),
        b.imageUrl !== undefined ? (String(b.imageUrl).trim() || null) : row.image_url,
        b.minInvestment !== undefined ? (String(b.minInvestment).trim().slice(0, 95) || null) : row.min_investment,
        oppId,
      ]
    );

    return res.status(200).json({ success: true, opportunity: upd.rows[0] });
  } catch (error) {
    console.error('updateAdminOpportunity error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update opportunity' });
  }
}

async function deleteAdminOpportunity(req, res) {
  try {
    const oppId = parseInt(req.params.id, 10);
    if (!Number.isFinite(oppId) || oppId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid opportunity ID' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }
    const del = await db.query('DELETE FROM opportunities WHERE id = $1 RETURNING id', [oppId]);
    if (del.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Opportunity not found' });
    }
    return res.status(200).json({ success: true, deletedId: oppId });
  } catch (error) {
    console.error('deleteAdminOpportunity error:', error);
    return res.status(500).json({ success: false, message: 'Failed to delete opportunity' });
  }
}

async function updateAdminOpportunityStatus(req, res) {
  try {
    const oppId = parseInt(req.params.id, 10);
    const { status, isFeatured, badge } = req.body || {};
    const validStatuses = ['approved', 'pending', 'rejected', 'closed'];
    if (!Number.isFinite(oppId) || oppId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid opportunity ID' });
    }
    if (status && !validStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    const existing = await db.query('SELECT * FROM opportunities WHERE id = $1', [oppId]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Opportunity not found' });
    }
    const row = existing.rows[0];
    const upd = await db.query(
      `UPDATE opportunities
       SET status = $1,
           is_featured = $2,
           badge = $3,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $4
       RETURNING *`,
      [
        status || row.status || 'approved',
        typeof isFeatured === 'boolean' ? isFeatured : Boolean(row.is_featured),
        badge ? String(badge).trim() : row.badge,
        oppId,
      ]
    );
    return res.status(200).json({ success: true, opportunity: upd.rows[0] });
  } catch (error) {
    console.error('updateAdminOpportunityStatus error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update opportunity moderation' });
  }
}

async function getAdminServiceProviders(req, res) {
  try {
    if (!db.isDBConnected()) {
      return res.status(200).json({
        success: true,
        providers: [],
        recentBookings: [],
        recentReviews: [],
        stats: {
          total: 0,
          approved: 0,
          pending: 0,
          suspended: 0,
          verified: 0,
          featured: 0,
          totalOfferings: 0,
          totalBookings: 0,
          totalReviews: 0,
        },
      });
    }
    const [providersRes, bookingsRes, reviewsRes] = await Promise.all([
      db.query(
        `SELECT sp.*,
                (SELECT COUNT(*)::int FROM service_offerings so WHERE so.provider_id = sp.id) AS offerings_count,
                (SELECT COUNT(*)::int FROM service_bookings sb WHERE sb.provider_id = sp.id) AS bookings_count,
                (SELECT COUNT(*)::int FROM service_reviews sr WHERE sr.provider_id = sp.id) AS actual_reviews_count,
                (SELECT COUNT(*)::int FROM service_portfolio_items spi WHERE spi.provider_id = sp.id) AS portfolio_count
         FROM service_providers sp
         ORDER BY sp.is_featured DESC, sp.created_at DESC
         LIMIT 200`
      ),
      db.query(
        `SELECT sb.*, COALESCE(NULLIF(TRIM(sp.business_name), ''), sp.name) AS provider_name
         FROM service_bookings sb
         JOIN service_providers sp ON sp.id = sb.provider_id
         ORDER BY sb.created_at DESC
         LIMIT 50`
      ),
      db.query(
        `SELECT sr.*, COALESCE(NULLIF(TRIM(sp.business_name), ''), sp.name) AS provider_name
         FROM service_reviews sr
         JOIN service_providers sp ON sp.id = sr.provider_id
         ORDER BY sr.created_at DESC
         LIMIT 40`
      ),
    ]);

    const providers = (providersRes.rows || []).map((p) => ({
      ...p,
      reviews_count: Number(p.actual_reviews_count ?? p.reviews_count ?? 0),
    }));
    const stats = providers.reduce(
      (acc, p) => {
        const st = (p.status || 'approved').toLowerCase();
        acc.total += 1;
        if (st === 'approved') acc.approved += 1;
        else if (st === 'pending') acc.pending += 1;
        else if (st === 'suspended') acc.suspended += 1;
        if (p.is_verified) acc.verified += 1;
        if (p.is_featured) acc.featured += 1;
        acc.totalOfferings += Number(p.offerings_count || 0);
        acc.totalBookings += Number(p.bookings_count || 0);
        acc.totalReviews += Number(p.reviews_count || 0);
        return acc;
      },
      {
        total: 0,
        approved: 0,
        pending: 0,
        suspended: 0,
        verified: 0,
        featured: 0,
        totalOfferings: 0,
        totalBookings: 0,
        totalReviews: 0,
      }
    );

    return res.status(200).json({
      success: true,
      providers,
      recentBookings: bookingsRes.rows || [],
      recentReviews: reviewsRes.rows || [],
      stats,
    });
  } catch (error) {
    console.error('getAdminServiceProviders error:', error);
    return res.status(500).json({ success: false, message: 'Failed to load service providers' });
  }
}

async function getAdminServiceProviderDetail(req, res) {
  try {
    const providerId = parseInt(req.params.id, 10);
    if (!Number.isFinite(providerId) || providerId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid provider ID' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    const provRes = await db.query('SELECT * FROM service_providers WHERE id = $1', [providerId]);
    if (provRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Service provider not found' });
    }

    const [offeringsRes, reviewsRes, portfolioRes, bookingsRes] = await Promise.all([
      db.query('SELECT * FROM service_offerings WHERE provider_id = $1 ORDER BY created_at DESC', [providerId]),
      db.query('SELECT * FROM service_reviews WHERE provider_id = $1 ORDER BY created_at DESC', [providerId]),
      db.query('SELECT * FROM service_portfolio_items WHERE provider_id = $1 ORDER BY created_at DESC', [providerId]),
      db.query('SELECT * FROM service_bookings WHERE provider_id = $1 ORDER BY created_at DESC LIMIT 30', [providerId]),
    ]);

    return res.status(200).json({
      success: true,
      provider: provRes.rows[0],
      offerings: offeringsRes.rows || [],
      reviews: reviewsRes.rows || [],
      portfolio: portfolioRes.rows || [],
      bookings: bookingsRes.rows || [],
    });
  } catch (error) {
    console.error('getAdminServiceProviderDetail error:', error);
    return res.status(500).json({ success: false, message: 'Failed to load provider details' });
  }
}

async function updateAdminServiceProvider(req, res) {
  try {
    const providerId = parseInt(req.params.id, 10);
    if (!Number.isFinite(providerId) || providerId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid provider ID' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    const existing = await db.query('SELECT * FROM service_providers WHERE id = $1', [providerId]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Service provider not found' });
    }
    const row = existing.rows[0];
    const b = req.body || {};
    const validStatuses = ['approved', 'pending', 'suspended'];
    const nextStatus = b.status && validStatuses.includes(b.status) ? b.status : row.status || 'approved';
    const nextName = b.businessName
      ? String(b.businessName).trim().slice(0, 175)
      : b.name
        ? String(b.name).trim().slice(0, 175)
        : row.business_name || row.name;

    const upd = await db.query(
      `UPDATE service_providers
       SET name = $1,
           business_name = $2,
           category = $3,
           specialization = $4,
           location = $5,
           city = $6,
           district = $7,
           country = $8,
           working_since = $9,
           phone = $10,
           email = $11,
           website_url = $12,
           bio = $13,
           status = $14,
           is_featured = $15,
           is_verified = $16,
           phone_verified = $17,
           email_verified = $18,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $19
       RETURNING *`,
      [
        nextName,
        nextName,
        b.category !== undefined ? String(b.category).trim().slice(0, 115) : row.category,
        b.specialization !== undefined ? String(b.specialization).trim().slice(0, 175) : row.specialization,
        b.location !== undefined ? String(b.location).trim().slice(0, 175) : row.location,
        b.city !== undefined ? (String(b.city).trim().slice(0, 95) || null) : row.city,
        b.district !== undefined ? (String(b.district).trim().slice(0, 95) || null) : row.district,
        b.country !== undefined ? (String(b.country).trim().slice(0, 95) || null) : row.country,
        b.workingSince !== undefined ? (String(b.workingSince).trim().slice(0, 35) || null) : row.working_since,
        b.phone !== undefined ? (String(b.phone).trim().slice(0, 35) || null) : row.phone,
        b.email !== undefined ? (String(b.email).trim().slice(0, 195) || null) : row.email,
        b.websiteUrl !== undefined ? (String(b.websiteUrl).trim() || null) : row.website_url,
        b.bio !== undefined ? String(b.bio).trim() : row.bio,
        nextStatus,
        typeof b.isFeatured === 'boolean' ? b.isFeatured : Boolean(row.is_featured),
        typeof b.isVerified === 'boolean' ? b.isVerified : Boolean(row.is_verified),
        typeof b.phoneVerified === 'boolean' ? b.phoneVerified : Boolean(row.phone_verified),
        typeof b.emailVerified === 'boolean' ? b.emailVerified : Boolean(row.email_verified),
        providerId,
      ]
    );
    return res.status(200).json({ success: true, provider: upd.rows[0] });
  } catch (error) {
    console.error('updateAdminServiceProvider error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update service provider' });
  }
}

async function deleteAdminServiceProvider(req, res) {
  try {
    const providerId = parseInt(req.params.id, 10);
    if (!Number.isFinite(providerId) || providerId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid provider ID' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }
    const del = await db.query('DELETE FROM service_providers WHERE id = $1 RETURNING id', [providerId]);
    if (del.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Service provider not found' });
    }
    return res.status(200).json({ success: true, deletedId: providerId });
  } catch (error) {
    console.error('deleteAdminServiceProvider error:', error);
    return res.status(500).json({ success: false, message: 'Failed to delete service provider' });
  }
}

async function deleteAdminServiceOffering(req, res) {
  try {
    const offeringId = parseInt(req.params.offeringId, 10);
    if (!Number.isFinite(offeringId) || offeringId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid offering ID' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }
    const del = await db.query('DELETE FROM service_offerings WHERE id = $1 RETURNING id, provider_id', [offeringId]);
    if (del.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Service offering not found' });
    }
    return res.status(200).json({ success: true, deletedId: offeringId });
  } catch (error) {
    console.error('deleteAdminServiceOffering error:', error);
    return res.status(500).json({ success: false, message: 'Failed to delete offering' });
  }
}

async function deleteAdminServiceReview(req, res) {
  try {
    const reviewId = parseInt(req.params.reviewId, 10);
    if (!Number.isFinite(reviewId) || reviewId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid review ID' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }
    const del = await db.query('DELETE FROM service_reviews WHERE id = $1 RETURNING id, provider_id', [reviewId]);
    if (del.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Review not found' });
    }
    const providerId = del.rows[0].provider_id;
    const agg = await db.query(
      `SELECT COUNT(*)::int AS cnt, COALESCE(ROUND(AVG(rating)::numeric, 1), 0.0) AS avg_rating
       FROM service_reviews WHERE provider_id = $1`,
      [providerId]
    );
    const cnt = Number(agg.rows[0]?.cnt || 0);
    const avg = Number(agg.rows[0]?.avg_rating || 0);
    await db.query(
      'UPDATE service_providers SET reviews_count = $2, rating = $3, updated_at = CURRENT_TIMESTAMP WHERE id = $1',
      [providerId, cnt, avg]
    );
    return res.status(200).json({ success: true, deletedId: reviewId, providerId, reviews_count: cnt, rating: avg });
  } catch (error) {
    console.error('deleteAdminServiceReview error:', error);
    return res.status(500).json({ success: false, message: 'Failed to delete review' });
  }
}

async function deleteAdminServicePortfolioItem(req, res) {
  try {
    const itemId = parseInt(req.params.itemId, 10);
    if (!Number.isFinite(itemId) || itemId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid portfolio item ID' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }
    const del = await db.query('DELETE FROM service_portfolio_items WHERE id = $1 RETURNING id', [itemId]);
    if (del.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Portfolio item not found' });
    }
    return res.status(200).json({ success: true, deletedId: itemId });
  } catch (error) {
    console.error('deleteAdminServicePortfolioItem error:', error);
    return res.status(500).json({ success: false, message: 'Failed to delete portfolio item' });
  }
}

async function getAdminOpportunityApplications(req, res) {
  try {
    const oppId = parseInt(req.params.id, 10);
    if (!Number.isFinite(oppId) || oppId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid opportunity ID' });
    }
    if (!db.isDBConnected()) {
      return res.status(200).json({ success: true, applications: [] });
    }
    const rowsRes = await db.query(
      `SELECT oa.*, u.avatar_url AS applicant_avatar
       FROM opportunity_applications oa
       LEFT JOIN users u ON u.id = oa.user_id
       WHERE oa.opportunity_id = $1
       ORDER BY oa.created_at DESC`,
      [oppId]
    );
    return res.status(200).json({ success: true, applications: rowsRes.rows || [] });
  } catch (error) {
    console.error('getAdminOpportunityApplications error:', error);
    return res.status(500).json({ success: false, message: 'Failed to load opportunity applications' });
  }
}

async function updateAdminOpportunityApplicationStatus(req, res) {
  try {
    const appId = parseInt(req.params.appId, 10);
    const { status } = req.body || {};
    const validStatuses = ['Pending', 'Shortlisted', 'Accepted', 'Rejected'];
    if (!Number.isFinite(appId) || appId <= 0 || !validStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid application ID or status' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }
    const upd = await db.query(
      `UPDATE opportunity_applications
       SET status = $1, updated_at = CURRENT_TIMESTAMP
       WHERE id = $2
       RETURNING *`,
      [status, appId]
    );
    if (upd.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Application not found' });
    }
    return res.status(200).json({ success: true, application: upd.rows[0] });
  } catch (error) {
    console.error('updateAdminOpportunityApplicationStatus error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update application status' });
  }
}

async function getAdminModerationSettings(req, res) {
  try {
    const settings = await getModerationSettings();
    return res.status(200).json({ success: true, settings });
  } catch (error) {
    console.error('getAdminModerationSettings error:', error);
    return res.status(500).json({ success: false, message: 'Failed to load moderation settings' });
  }
}

async function updateAdminModerationSettings(req, res) {
  try {
    const { requireOpportunityApproval, requireServiceApproval } = req.body || {};
    const settings = await updateModerationSettings({
      requireOpportunityApproval,
      requireServiceApproval,
    });
    return res.status(200).json({ success: true, settings });
  } catch (error) {
    console.error('updateAdminModerationSettings error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update moderation settings' });
  }
}

async function updateAdminServiceProviderStatus(req, res) {
  try {
    const providerId = parseInt(req.params.id, 10);
    const { status, isFeatured, isVerified } = req.body || {};
    const validStatuses = ['approved', 'pending', 'suspended'];
    if (!Number.isFinite(providerId) || providerId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid provider ID' });
    }
    if (status && !validStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid provider status' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    const existing = await db.query('SELECT * FROM service_providers WHERE id = $1', [providerId]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Service provider not found' });
    }
    const row = existing.rows[0];
    const upd = await db.query(
      `UPDATE service_providers
       SET status = $1,
           is_featured = $2,
           is_verified = $3,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $4
       RETURNING *`,
      [
        status || row.status || 'approved',
        typeof isFeatured === 'boolean' ? isFeatured : Boolean(row.is_featured),
        typeof isVerified === 'boolean' ? isVerified : Boolean(row.is_verified),
        providerId,
      ]
    );
    return res.status(200).json({ success: true, provider: upd.rows[0] });
  } catch (error) {
    console.error('updateAdminServiceProviderStatus error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update provider status' });
  }
}

async function ensureBlogsTable() {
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
}

function slugifyBlogTitle(title) {
  const base = String(title || 'fortaa-blog')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
  return `${base || 'blog'}-${Date.now().toString(36)}`;
}

async function getAdminBlogs(req, res) {
  try {
    if (!db.isDBConnected()) {
      return res.status(200).json({
        success: true,
        blogs: [],
        stats: { total: 0, published: 0, draft: 0, featured: 0 },
      });
    }
    await ensureBlogsTable();
    const listRes = await db.query(
      `SELECT id, title, slug, category, summary, content, cover_image,
              author_name, read_time, status, is_featured, created_at, updated_at
       FROM blogs
       ORDER BY is_featured DESC, created_at DESC, id DESC`
    );
    const blogs = listRes.rows || [];
    const stats = {
      total: blogs.length,
      published: blogs.filter((b) => b.status === 'published').length,
      draft: blogs.filter((b) => b.status !== 'published').length,
      featured: blogs.filter((b) => b.is_featured).length,
    };
    return res.status(200).json({ success: true, blogs, stats });
  } catch (error) {
    console.error('getAdminBlogs error:', error);
    return res.status(500).json({ success: false, message: 'Failed to load blogs' });
  }
}

async function createAdminBlog(req, res) {
  try {
    const title = String(req.body?.title || '').trim().slice(0, 220);
    const content = String(req.body?.content || '').trim();
    if (!title || !content) {
      return res.status(400).json({ success: false, message: 'Blog title and content are required' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }
    await ensureBlogsTable();

    const category = String(req.body?.category || 'Business Growth').trim().slice(0, 80);
    const rawSummary = String(req.body?.summary || '').trim();
    const summary = rawSummary || content.replace(/\s+/g, ' ').slice(0, 180);
    const cover_image = req.body?.coverImage || req.body?.cover_image || null;
    const author_name = String(req.body?.authorName || req.body?.author_name || 'Fortaa Admin').trim().slice(0, 120);
    const read_time = String(req.body?.readTime || req.body?.read_time || '4 min read').trim().slice(0, 40);
    const status = req.body?.status === 'draft' ? 'draft' : 'published';
    const is_featured = Boolean(req.body?.isFeatured ?? req.body?.is_featured);
    const slug = slugifyBlogTitle(title);

    const ins = await db.query(
      `INSERT INTO blogs
        (title, slug, category, summary, content, cover_image, author_name, read_time, status, is_featured)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [title, slug, category, summary, content, cover_image, author_name, read_time, status, is_featured]
    );

    return res.status(201).json({ success: true, blog: ins.rows[0], message: 'Blog published successfully' });
  } catch (error) {
    console.error('createAdminBlog error:', error);
    return res.status(500).json({ success: false, message: 'Failed to create blog' });
  }
}

async function updateAdminBlog(req, res) {
  try {
    const blogId = parseInt(req.params.id, 10);
    if (!blogId || isNaN(blogId)) {
      return res.status(400).json({ success: false, message: 'Invalid blog ID' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }
    await ensureBlogsTable();
    const cur = await db.query('SELECT * FROM blogs WHERE id = $1', [blogId]);
    if (cur.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Blog not found' });
    }
    const existing = cur.rows[0];
    const title = req.body?.title !== undefined ? String(req.body.title).trim().slice(0, 220) : existing.title;
    const content = req.body?.content !== undefined ? String(req.body.content).trim() : existing.content;
    if (!title || !content) {
      return res.status(400).json({ success: false, message: 'Title and content cannot be empty' });
    }
    const category = req.body?.category !== undefined ? String(req.body.category).trim().slice(0, 80) : existing.category;
    const summary = req.body?.summary !== undefined
      ? String(req.body.summary).trim() || content.replace(/\s+/g, ' ').slice(0, 180)
      : existing.summary;
    const cover_image =
      req.body?.coverImage !== undefined
        ? req.body.coverImage
        : req.body?.cover_image !== undefined
        ? req.body.cover_image
        : existing.cover_image;
    const author_name =
      req.body?.authorName !== undefined
        ? String(req.body.authorName).trim().slice(0, 120)
        : req.body?.author_name !== undefined
        ? String(req.body.author_name).trim().slice(0, 120)
        : existing.author_name;
    const read_time =
      req.body?.readTime !== undefined
        ? String(req.body.readTime).trim().slice(0, 40)
        : req.body?.read_time !== undefined
        ? String(req.body.read_time).trim().slice(0, 40)
        : existing.read_time;
    const status = req.body?.status !== undefined ? (req.body.status === 'draft' ? 'draft' : 'published') : existing.status;
    const is_featured =
      req.body?.isFeatured !== undefined
        ? Boolean(req.body.isFeatured)
        : req.body?.is_featured !== undefined
        ? Boolean(req.body.is_featured)
        : existing.is_featured;

    const upd = await db.query(
      `UPDATE blogs
       SET title = $1, category = $2, summary = $3, content = $4, cover_image = $5,
           author_name = $6, read_time = $7, status = $8, is_featured = $9, updated_at = NOW()
       WHERE id = $10
       RETURNING *`,
      [title, category, summary, content, cover_image, author_name, read_time, status, is_featured, blogId]
    );
    return res.status(200).json({ success: true, blog: upd.rows[0], message: 'Blog updated successfully' });
  } catch (error) {
    console.error('updateAdminBlog error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update blog' });
  }
}

async function deleteAdminBlog(req, res) {
  try {
    const blogId = parseInt(req.params.id, 10);
    if (!blogId || isNaN(blogId)) {
      return res.status(400).json({ success: false, message: 'Invalid blog ID' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }
    await ensureBlogsTable();
    const del = await db.query('DELETE FROM blogs WHERE id = $1 RETURNING id', [blogId]);
    if (del.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Blog not found' });
    }
    return res.status(200).json({ success: true, message: 'Blog deleted successfully' });
  } catch (error) {
    console.error('deleteAdminBlog error:', error);
    return res.status(500).json({ success: false, message: 'Failed to delete blog' });
  }
}

module.exports = {
  adminLogin,
  getAdminDashboardStats,
  getAdminRecentActivities,
  getAdminLatestUsers,
  getAdminTopCategories,
  getAdminLatestCompanies,
  getAdminRecentEvents,
  getAdminPlatformStats,
  getAdminOverviewCharts,
  updateAdminUser,
  deleteAdminUser,
  getAdminLeaders,
  createAdminLeader,
  updateAdminLeader,
  getAdminOpportunities,
  createAdminOpportunity,
  updateAdminOpportunity,
  deleteAdminOpportunity,
  updateAdminOpportunityStatus,
  getAdminOpportunityApplications,
  updateAdminOpportunityApplicationStatus,
  getAdminServiceProviders,
  getAdminServiceProviderDetail,
  updateAdminServiceProvider,
  deleteAdminServiceProvider,
  updateAdminServiceProviderStatus,
  deleteAdminServiceOffering,
  deleteAdminServiceReview,
  deleteAdminServicePortfolioItem,
  getAdminModerationSettings,
  updateAdminModerationSettings,
  getAdminBlogs,
  createAdminBlog,
  updateAdminBlog,
  deleteAdminBlog,
};
