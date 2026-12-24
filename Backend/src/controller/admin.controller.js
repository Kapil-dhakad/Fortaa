const db = require('../db/db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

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
          { expiresIn: '7d' }
        );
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
      { expiresIn: '7d' }
    );

    res.cookie('admin_token', token, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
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
    const days = rawRange === '3m' || rawRange.includes('3') ? 90 : rawRange === '30d' || rawRange.includes('30') ? 30 : 7;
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
      userDates,
      postDates,
      storyDates,
      adEventDates,
      distRows,
      latestPostRows,
    ] = await Promise.all([
      safeRows(`SELECT created_at FROM users WHERE created_at >= NOW() - ($1 || ' days')::INTERVAL`, [days]),
      safeRows(`SELECT created_at FROM posts WHERE created_at >= NOW() - ($1 || ' days')::INTERVAL`, [days]),
      safeRows(`SELECT created_at FROM stories WHERE created_at >= NOW() - ($1 || ' days')::INTERVAL`, [days]),
      safeRows(`SELECT created_at FROM ad_events WHERE created_at >= NOW() - ($1 || ' days')::INTERVAL`, [days]),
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
      registrationSeries: buckets.map((b) => ({ label: b.label, value: b.registrations })),
      userDistribution,
      totalDistUsers,
      latestPosts,
    });
  } catch (error) {
    console.error('getAdminOverviewCharts error:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
}

// ─── Admin Opportunities & Services Moderation ───
async function getAdminOpportunities(req, res) {
  try {
    if (!db.isDBConnected()) {
      return res.status(200).json({ success: true, opportunities: [] });
    }
    const result = await db.query(
      `SELECT o.*,
              (SELECT COUNT(*)::int FROM opportunity_applications oa WHERE oa.opportunity_id = o.id) AS applications_count
       FROM opportunities o
       ORDER BY o.created_at DESC, o.id DESC
       LIMIT 100`
    );
    return res.status(200).json({ success: true, opportunities: result.rows || [] });
  } catch (error) {
    console.error('getAdminOpportunities error:', error);
    return res.status(500).json({ success: false, message: 'Failed to load opportunities' });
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
      return res.status(200).json({ success: true, providers: [], recentBookings: [] });
    }
    const [providersRes, bookingsRes] = await Promise.all([
      db.query(
        `SELECT sp.*,
                (SELECT COUNT(*)::int FROM service_offerings so WHERE so.provider_id = sp.id) AS offerings_count,
                (SELECT COUNT(*)::int FROM service_bookings sb WHERE sb.provider_id = sp.id) AS bookings_count
         FROM service_providers sp
         ORDER BY sp.is_featured DESC, sp.created_at DESC
         LIMIT 100`
      ),
      db.query(
        `SELECT sb.*, sp.name AS provider_name
         FROM service_bookings sb
         JOIN service_providers sp ON sp.id = sb.provider_id
         ORDER BY sb.created_at DESC
         LIMIT 50`
      ),
    ]);
    return res.status(200).json({
      success: true,
      providers: providersRes.rows || [],
      recentBookings: bookingsRes.rows || [],
    });
  } catch (error) {
    console.error('getAdminServiceProviders error:', error);
    return res.status(500).json({ success: false, message: 'Failed to load service providers' });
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
  getAdminOpportunities,
  updateAdminOpportunityStatus,
  getAdminServiceProviders,
  updateAdminServiceProviderStatus,
};
