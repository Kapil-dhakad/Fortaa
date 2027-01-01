const db = require('../db/db');

let initialSeedAttempted = false;

function makeSlug(name, suffix = '') {
  const base = String(name || 'company')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
  return `${base || 'company'}${suffix ? `-${suffix}` : ''}`;
}

function computeProgressPct({ name, about, mission, vision, logo_url, productsCount }) {
  let score = 25;
  if (name) score += 10;
  if (about && about.length >= 15) score += 15;
  if (mission) score += 15;
  if (vision) score += 15;
  if (logo_url) score += 10;
  if (productsCount > 0) score += 10;
  return Math.min(100, score);
}

/**
 * Populate companies table once from existing verified service_providers and business users
 * if the companies table is empty, so users see real Fortaa companies immediately.
 */
async function ensureCompaniesSeeded() {
  if (initialSeedAttempted) return;
  try {
    const countRes = await db.query('SELECT COUNT(*)::int AS cnt FROM companies');
    if ((countRes.rows[0]?.cnt || 0) > 0) {
      initialSeedAttempted = true;
      return;
    }

    const [providersRes, bizUsersRes] = await Promise.all([
      db.query(`
        SELECT id, user_id, name, business_name, category, specialization, bio, location,
               avatar_url, cover_url, is_featured, created_at
        FROM service_providers
        WHERE COALESCE(status, 'approved') = 'approved'
        ORDER BY is_featured DESC, rating DESC, id DESC
        LIMIT 25
      `),
      db.query(`
        SELECT id, name, business_name, company_brand, business_category, account_type,
               avatar_url, cover_url, location, bio, created_at
        FROM users
        WHERE COALESCE(account_type, '') <> 'Administrator'
          AND LOWER(email) NOT IN ('alex.morgan@fortaa.com', 'sarah.jenkins@fortaa.com', 'demo@fortaa.com')
          AND (
            account_type = 'Business / Company'
            OR COALESCE(NULLIF(TRIM(company_brand), ''), NULLIF(TRIM(business_name), '')) IS NOT NULL
          )
        ORDER BY id DESC
        LIMIT 25
      `),
    ]);

    const seenNames = new Set();
    let idx = 0;

    for (const sp of providersRes.rows || []) {
      const displayName = String(sp.business_name || sp.name || '').trim();
      if (!displayName || seenNames.has(displayName.toLowerCase())) continue;
      seenNames.add(displayName.toLowerCase());
      idx += 1;

      const aboutText =
        (sp.bio || '').trim() ||
        `${displayName} is a verified Fortaa business partner specializing in ${sp.specialization || sp.category || 'networking & growth'} across ${sp.location || 'India'}.`;

      await db.query(
        `INSERT INTO companies (
          owner_id, name, slug, business_type, category, start_date, about, mission, vision,
          logo_url, cover_url, location, status, is_popular, progress_pct
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
        ON CONFLICT (slug) DO NOTHING`,
        [
          sp.user_id || null,
          displayName,
          makeSlug(displayName, `${idx}`),
          sp.category || 'Verified Business',
          sp.specialization || sp.category || 'Business & Networking',
          sp.created_at ? new Date(sp.created_at).toISOString().slice(0, 10) : '2025-10-26',
          aboutText,
          'Empowering partners with transparent products, training, and sustainable market growth.',
          'To build a trusted, high-impact business ecosystem across India and beyond.',
          sp.avatar_url || '',
          sp.cover_url || '',
          sp.location || 'India',
          'Active',
          Boolean(sp.is_featured || idx <= 6),
          75,
        ]
      );
    }

    for (const u of bizUsersRes.rows || []) {
      const displayName = String(u.company_brand || u.business_name || '').trim();
      if (!displayName || seenNames.has(displayName.toLowerCase())) continue;
      seenNames.add(displayName.toLowerCase());
      idx += 1;

      const aboutText =
        (u.bio || '').trim() ||
        `${displayName} is a member brand led by ${u.name || 'Fortaa Leader'} operating in ${u.location || 'India'}.`;

      await db.query(
        `INSERT INTO companies (
          owner_id, name, slug, business_type, category, start_date, about, mission, vision,
          logo_url, cover_url, location, status, is_popular, progress_pct
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
        ON CONFLICT (slug) DO NOTHING`,
        [
          u.id,
          displayName,
          makeSlug(displayName, `${idx}`),
          u.account_type || 'Member Brand',
          u.business_category || 'Direct Selling & Business',
          u.created_at ? new Date(u.created_at).toISOString().slice(0, 10) : '2026-01-15',
          aboutText,
          'Connecting skilled professionals with real business opportunities and mentorship.',
          'Scaling collaborative teams with ethical business practices.',
          u.avatar_url || '',
          u.cover_url || '',
          u.location || 'India',
          'Active',
          idx <= 6,
          65,
        ]
      );
    }

    initialSeedAttempted = true;
  } catch (err) {
    console.warn('[CompanyController] Seed check skipped:', err.message);
  }
}

function getEffectiveUserId(req) {
  const raw = req.userId || req.query?.userId || req.body?.userId || null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function mapCompanyRow(row) {
  return {
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    slug: row.slug,
    businessType: row.business_type,
    category: row.category,
    startDate: row.start_date,
    endDate: row.end_date,
    about: row.about,
    mission: row.mission,
    vision: row.vision,
    logoUrl: row.logo_url || '',
    coverUrl: row.cover_url || '',
    mediaUrls: Array.isArray(row.media_urls) ? row.media_urls : [],
    location: row.location || 'India',
    website: row.website || '',
    teamSize: row.team_size || '11-50 members',
    status: row.status || 'Active',
    isPopular: Boolean(row.is_popular),
    progressPct: Number(row.progress_pct || 70),
    followersCount: Number(row.followers_count || 0),
    membersCount: Number(row.members_count || 0),
    productsCount: Number(row.products_count || 0),
    isJoined: Boolean(row.is_joined),
    isFollowing: Boolean(row.is_following),
    isInterested: Boolean(row.is_interested),
    memberCode: row.member_code || '',
    placement: row.placement || 'Global',
    joinedAt: row.joined_at || null,
    createdAt: row.created_at,
  };
}

// GET /api/companies
async function getCompanies(req, res) {
  try {
    await ensureCompaniesSeeded();
    const userId = getEffectiveUserId(req);
    const {
      tab = 'all', // all | active | popular | joined | created | interested
      search = '',
      category = '',
      page = 1,
      limit = 6,
    } = req.query;

    const uidParam = userId || 0;
    const listRes = await db.query(
      `
      SELECT
        c.*,
        COALESCE(m.is_joined, FALSE) AS is_joined,
        COALESCE(m.is_following, FALSE) AS is_following,
        COALESCE(m.is_interested, FALSE) AS is_interested,
        COALESCE(m.member_code, '') AS member_code,
        COALESCE(m.placement, 'Global') AS placement,
        m.joined_at,
        (SELECT COUNT(*)::int FROM company_memberships cm WHERE cm.company_id = c.id AND cm.is_following = TRUE) AS followers_count,
        (SELECT COUNT(*)::int FROM company_memberships cm WHERE cm.company_id = c.id AND cm.is_joined = TRUE) AS members_count,
        (SELECT COUNT(*)::int FROM company_products cp WHERE cp.company_id = c.id) AS products_count
      FROM companies c
      LEFT JOIN company_memberships m
        ON m.company_id = c.id AND m.user_id = $1
      ORDER BY c.is_popular DESC, c.id DESC
      `,
      [uidParam]
    );

    const allMapped = (listRes.rows || []).map(mapCompanyRow);

    const counts = {
      all: allMapped.length,
      active: allMapped.filter((c) => String(c.status).toLowerCase() === 'active').length,
      popular: allMapped.filter((c) => c.isPopular || c.followersCount > 0 || c.membersCount > 0).length,
      joined: allMapped.filter((c) => c.isJoined).length,
      created: userId ? allMapped.filter((c) => Number(c.ownerId) === Number(userId)).length : 0,
      interested: allMapped.filter((c) => c.isInterested).length,
    };

    const categories = Array.from(
      new Set(allMapped.map((c) => String(c.category || '').trim()).filter(Boolean))
    );

    let filtered = allMapped;
    if (tab === 'active') {
      filtered = filtered.filter((c) => String(c.status).toLowerCase() === 'active');
    } else if (tab === 'popular') {
      filtered = filtered.filter((c) => c.isPopular || c.followersCount > 0 || c.membersCount > 0);
    } else if (tab === 'joined') {
      filtered = filtered.filter((c) => c.isJoined);
    } else if (tab === 'created') {
      filtered = userId ? filtered.filter((c) => Number(c.ownerId) === Number(userId)) : [];
    } else if (tab === 'interested') {
      filtered = filtered.filter((c) => c.isInterested);
    }

    if (category && category !== 'all') {
      const catLower = String(category).trim().toLowerCase();
      filtered = filtered.filter((c) => String(c.category || '').toLowerCase() === catLower);
    }

    const q = String(search || '').trim().toLowerCase();
    if (q) {
      filtered = filtered.filter((c) =>
        [c.name, c.category, c.businessType, c.location, c.about]
          .filter(Boolean)
          .some((val) => String(val).toLowerCase().includes(q))
      );
    }

    const safeLimit = Math.max(1, Math.min(50, Number(limit) || 6));
    const totalFiltered = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / safeLimit));
    const safePage = Math.max(1, Math.min(totalPages, Number(page) || 1));
    const startIdx = (safePage - 1) * safeLimit;
    const items = filtered.slice(startIdx, startIdx + safeLimit);

    return res.json({
      success: true,
      companies: items,
      counts,
      categories,
      pagination: {
        page: safePage,
        limit: safeLimit,
        total: totalFiltered,
        totalPages,
      },
    });
  } catch (err) {
    console.error('getCompanies error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load companies.' });
  }
}

// GET /api/companies/:id
async function getCompanyById(req, res) {
  try {
    await ensureCompaniesSeeded();
    const companyId = Number(req.params.id);
    if (!Number.isFinite(companyId) || companyId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid company ID.' });
    }
    const userId = getEffectiveUserId(req) || 0;

    const compRes = await db.query(
      `
      SELECT
        c.*,
        u.name AS owner_name,
        u.avatar_url AS owner_avatar,
        u.designation AS owner_designation,
        COALESCE(m.is_joined, FALSE) AS is_joined,
        COALESCE(m.is_following, FALSE) AS is_following,
        COALESCE(m.is_interested, FALSE) AS is_interested,
        COALESCE(m.member_code, '') AS member_code,
        COALESCE(m.placement, 'Global') AS placement,
        m.joined_at,
        (SELECT COUNT(*)::int FROM company_memberships cm WHERE cm.company_id = c.id AND cm.is_following = TRUE) AS followers_count,
        (SELECT COUNT(*)::int FROM company_memberships cm WHERE cm.company_id = c.id AND cm.is_joined = TRUE) AS members_count,
        (SELECT COUNT(*)::int FROM company_products cp WHERE cp.company_id = c.id) AS products_count
      FROM companies c
      LEFT JOIN users u ON u.id = c.owner_id
      LEFT JOIN company_memberships m ON m.company_id = c.id AND m.user_id = $2
      WHERE c.id = $1
      `,
      [companyId, userId]
    );

    if (compRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Company not found.' });
    }

    const row = compRes.rows[0];
    const company = {
      ...mapCompanyRow(row),
      ownerName: row.owner_name || 'Fortaa Partner',
      ownerAvatar: row.owner_avatar || '',
      ownerDesignation: row.owner_designation || 'Founder / Leader',
    };

    const [productsRes, membersRes, updatesRes, oppsRes] = await Promise.all([
      db.query(
        'SELECT id, company_id, name, description, category, image_url, price, created_at FROM company_products WHERE company_id = $1 ORDER BY id DESC',
        [companyId]
      ),
      db.query(
        `SELECT cm.id, cm.user_id, cm.is_joined, cm.is_following, cm.member_code, cm.placement, cm.role_title, cm.joined_at,
                u.name, u.avatar_url, u.designation, u.location
         FROM company_memberships cm
         JOIN users u ON u.id = cm.user_id
         WHERE cm.company_id = $1 AND (cm.is_joined = TRUE OR cm.is_following = TRUE)
         ORDER BY cm.is_joined DESC, cm.joined_at DESC NULLS LAST, cm.id DESC
         LIMIT 50`,
        [companyId]
      ),
      db.query(
        `SELECT cu.*, u.name AS author_name, u.avatar_url AS author_avatar, u.designation AS author_role,
                EXISTS(SELECT 1 FROM company_update_likes cul WHERE cul.update_id = cu.id AND cul.user_id = $2) AS is_liked
         FROM company_updates cu
         LEFT JOIN users u ON u.id = cu.author_id
         WHERE cu.company_id = $1
         ORDER BY cu.created_at DESC, cu.id DESC
         LIMIT 30`,
        [companyId, userId]
      ),
      db.query(
        `SELECT id, title, category, location, price, is_free, badge, description, host_name, created_at
         FROM opportunities
         WHERE COALESCE(status, 'approved') = 'approved'
           AND (
             LOWER(COALESCE(host_name, '')) = LOWER($1)
             OR LOWER(COALESCE(title, '')) LIKE '%' || LOWER($1) || '%'
             OR LOWER(COALESCE(category, '')) = LOWER($2)
           )
         ORDER BY id DESC
         LIMIT 10`,
        [company.name, company.category || '']
      ),
    ]);

    return res.json({
      success: true,
      company,
      products: productsRes.rows || [],
      people: membersRes.rows || [],
      updates: updatesRes.rows || [],
      opportunities: oppsRes.rows || [],
    });
  } catch (err) {
    console.error('getCompanyById error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load company details.' });
  }
}

// POST /api/companies
async function createCompany(req, res) {
  try {
    const userId = getEffectiveUserId(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Please log in to create a company.' });
    }

    const {
      name,
      businessType,
      category,
      startDate,
      endDate = '',
      about,
      mission = '',
      vision = '',
      logoUrl = '',
      coverUrl = '',
      mediaUrls = [],
      location = 'India',
      website = '',
      teamSize = '11-50 members',
      products = [],
    } = req.body || {};

    if (!String(name || '').trim()) {
      return res.status(400).json({ success: false, message: 'Business name is required.' });
    }

    const cleanName = String(name).trim();
    const cleanProducts = Array.isArray(products)
      ? products.filter((p) => p && String(p.name || '').trim())
      : [];

    const progressPct = computeProgressPct({
      name: cleanName,
      about: String(about || '').trim(),
      mission: String(mission || '').trim(),
      vision: String(vision || '').trim(),
      logo_url: logoUrl,
      productsCount: cleanProducts.length,
    });

    const uniqueSlug = makeSlug(cleanName, String(Date.now()).slice(-6));

    const insertRes = await db.query(
      `INSERT INTO companies (
        owner_id, name, slug, business_type, category, start_date, end_date,
        about, mission, vision, logo_url, cover_url, media_urls, location, website,
        team_size, status, is_popular, progress_pct
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
      RETURNING *`,
      [
        userId,
        cleanName,
        uniqueSlug,
        String(businessType || 'Direct Selling / Network Marketing').trim(),
        String(category || 'Business & Networking').trim(),
        String(startDate || new Date().toISOString().slice(0, 10)).trim(),
        String(endDate || '').trim(),
        String(about || '').trim(),
        String(mission || '').trim(),
        String(vision || '').trim(),
        String(logoUrl || '').trim(),
        String(coverUrl || '').trim(),
        JSON.stringify(Array.isArray(mediaUrls) ? mediaUrls.filter(Boolean) : []),
        String(location || 'India').trim(),
        String(website || '').trim(),
        String(teamSize || '11-50 members').trim(),
        'Active',
        true,
        progressPct,
      ]
    );

    const company = insertRes.rows[0];

    // Insert Step 3 products/services
    for (const prod of cleanProducts) {
      await db.query(
        `INSERT INTO company_products (company_id, name, description, category, image_url, price)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          company.id,
          String(prod.name).trim(),
          String(prod.description || '').trim(),
          String(prod.category || category || 'Service').trim(),
          String(prod.imageUrl || prod.image_url || '').trim(),
          String(prod.price || '').trim(),
        ]
      );
    }

    // Auto-join & follow creator as Founder
    const memberCode = `FT-${company.id}-${userId}`;
    await db.query(
      `INSERT INTO company_memberships (
        company_id, user_id, is_joined, is_following, is_interested,
        member_code, placement, role_title, joined_at
      ) VALUES ($1, $2, TRUE, TRUE, FALSE, $3, $4, 'Founder / Owner', CURRENT_TIMESTAMP)
      ON CONFLICT (company_id, user_id)
      DO UPDATE SET is_joined = TRUE, is_following = TRUE, role_title = 'Founder / Owner'`,
      [company.id, userId, memberCode, String(location || 'Global')]
    );

    // Seed initial LinkedIn welcome update
    await db.query(
      `INSERT INTO company_updates (company_id, author_id, content)
       VALUES ($1, $2, $3)`,
      [
        company.id,
        userId,
        `We are live on Fortaa! Explore ${cleanName} for products, opportunities, and community growth.`,
      ]
    );

    return res.status(201).json({
      success: true,
      message: 'Company published successfully!',
      company: mapCompanyRow({
        ...company,
        is_joined: true,
        is_following: true,
        is_interested: false,
        followers_count: 1,
        members_count: 1,
        products_count: cleanProducts.length,
        member_code: memberCode,
      }),
    });
  } catch (err) {
    console.error('createCompany error:', err);
    return res.status(500).json({ success: false, message: 'Failed to create company.' });
  }
}

// POST /api/companies/:id/join
async function joinCompany(req, res) {
  try {
    const companyId = Number(req.params.id);
    const userId = getEffectiveUserId(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Please log in to join a company.' });
    }
    const compRes = await db.query('SELECT id, name, location FROM companies WHERE id = $1', [companyId]);
    if (compRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Company not found.' });
    }
    const userRes = await db.query('SELECT member_id, location FROM users WHERE id = $1', [userId]);
    const uRow = userRes.rows[0] || {};
    const memberCode = uRow.member_id
      ? `NS - ${uRow.member_id}`
      : `NS - ${45000 + Number(userId)}`;
    const placement = uRow.location || req.body?.placement || 'Global';
    const joinedAt = new Date();

    await db.query(
      `INSERT INTO company_memberships (
        company_id, user_id, is_joined, is_following, member_code, placement, role_title, joined_at
      ) VALUES ($1, $2, TRUE, TRUE, $3, $4, 'Member', $5)
      ON CONFLICT (company_id, user_id)
      DO UPDATE SET
        is_joined = TRUE,
        is_following = TRUE,
        member_code = COALESCE(NULLIF(company_memberships.member_code, ''), EXCLUDED.member_code),
        joined_at = COALESCE(company_memberships.joined_at, EXCLUDED.joined_at),
        updated_at = CURRENT_TIMESTAMP`,
      [companyId, userId, memberCode, placement, joinedAt]
    );

    const countsRes = await db.query(
      `SELECT
        (SELECT COUNT(*)::int FROM company_memberships WHERE company_id = $1 AND is_joined = TRUE) AS members_count,
        (SELECT COUNT(*)::int FROM company_memberships WHERE company_id = $1 AND is_following = TRUE) AS followers_count`,
      [companyId]
    );

    return res.json({
      success: true,
      message: `You have successfully joined ${compRes.rows[0].name}.`,
      confirmation: {
        companyId,
        companyName: compRes.rows[0].name,
        memberId: memberCode,
        joinDate: joinedAt.toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }),
        placement,
      },
      counts: countsRes.rows[0] || { members_count: 1, followers_count: 1 },
    });
  } catch (err) {
    console.error('joinCompany error:', err);
    return res.status(500).json({ success: false, message: 'Failed to join company.' });
  }
}

// POST /api/companies/:id/follow
async function toggleFollowCompany(req, res) {
  try {
    const companyId = Number(req.params.id);
    const userId = getEffectiveUserId(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Please log in to follow companies.' });
    }

    const existing = await db.query(
      'SELECT is_following FROM company_memberships WHERE company_id = $1 AND user_id = $2',
      [companyId, userId]
    );

    let nextFollowing = true;
    if (existing.rows.length > 0) {
      nextFollowing = !Boolean(existing.rows[0].is_following);
      await db.query(
        'UPDATE company_memberships SET is_following = $1, updated_at = CURRENT_TIMESTAMP WHERE company_id = $2 AND user_id = $3',
        [nextFollowing, companyId, userId]
      );
    } else {
      await db.query(
        'INSERT INTO company_memberships (company_id, user_id, is_following) VALUES ($1, $2, TRUE)',
        [companyId, userId]
      );
    }

    const countRes = await db.query(
      'SELECT COUNT(*)::int AS followers_count FROM company_memberships WHERE company_id = $1 AND is_following = TRUE',
      [companyId]
    );

    return res.json({
      success: true,
      isFollowing: nextFollowing,
      followersCount: countRes.rows[0]?.followers_count || 0,
    });
  } catch (err) {
    console.error('toggleFollowCompany error:', err);
    return res.status(500).json({ success: false, message: 'Failed to update follow status.' });
  }
}

// POST /api/companies/:id/interest
async function toggleInterestCompany(req, res) {
  try {
    const companyId = Number(req.params.id);
    const userId = getEffectiveUserId(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Please log in first.' });
    }

    const existing = await db.query(
      'SELECT is_interested FROM company_memberships WHERE company_id = $1 AND user_id = $2',
      [companyId, userId]
    );

    let nextInterested = true;
    if (existing.rows.length > 0) {
      nextInterested = !Boolean(existing.rows[0].is_interested);
      await db.query(
        'UPDATE company_memberships SET is_interested = $1, updated_at = CURRENT_TIMESTAMP WHERE company_id = $2 AND user_id = $3',
        [nextInterested, companyId, userId]
      );
    } else {
      await db.query(
        'INSERT INTO company_memberships (company_id, user_id, is_interested) VALUES ($1, $2, TRUE)',
        [companyId, userId]
      );
    }

    return res.json({
      success: true,
      isInterested: nextInterested,
    });
  } catch (err) {
    console.error('toggleInterestCompany error:', err);
    return res.status(500).json({ success: false, message: 'Failed to update saved interest.' });
  }
}

// POST /api/companies/:id/products
async function addCompanyProduct(req, res) {
  try {
    const companyId = Number(req.params.id);
    const userId = getEffectiveUserId(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Please log in first.' });
    }
    const compRes = await db.query('SELECT owner_id FROM companies WHERE id = $1', [companyId]);
    if (compRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Company not found.' });
    }
    if (Number(compRes.rows[0].owner_id) !== Number(userId)) {
      return res.status(403).json({ success: false, message: 'Only company owner can add products.' });
    }

    const { name, description = '', category = 'Product', imageUrl = '', price = '' } = req.body || {};
    if (!String(name || '').trim()) {
      return res.status(400).json({ success: false, message: 'Product/service name is required.' });
    }

    const ins = await db.query(
      `INSERT INTO company_products (company_id, name, description, category, image_url, price)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [companyId, String(name).trim(), String(description).trim(), String(category).trim(), String(imageUrl).trim(), String(price).trim()]
    );

    return res.status(201).json({ success: true, product: ins.rows[0] });
  } catch (err) {
    console.error('addCompanyProduct error:', err);
    return res.status(500).json({ success: false, message: 'Failed to add product.' });
  }
}

// POST /api/companies/:id/updates
async function createCompanyUpdate(req, res) {
  try {
    const companyId = Number(req.params.id);
    const userId = getEffectiveUserId(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Please log in to post an update.' });
    }
    const { content, mediaUrl = '' } = req.body || {};
    if (!String(content || '').trim()) {
      return res.status(400).json({ success: false, message: 'Update content cannot be empty.' });
    }

    const ins = await db.query(
      `INSERT INTO company_updates (company_id, author_id, content, media_url)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [companyId, userId, String(content).trim(), String(mediaUrl).trim()]
    );

    const userRes = await db.query('SELECT name, avatar_url, designation FROM users WHERE id = $1', [userId]);
    const u = userRes.rows[0] || {};

    return res.status(201).json({
      success: true,
      update: {
        ...ins.rows[0],
        author_name: u.name || 'Fortaa Member',
        author_avatar: u.avatar_url || '',
        author_role: u.designation || 'Leader',
        is_liked: false,
      },
    });
  } catch (err) {
    console.error('createCompanyUpdate error:', err);
    return res.status(500).json({ success: false, message: 'Failed to post company update.' });
  }
}

// POST /api/companies/:id/updates/:updateId/like
async function toggleCompanyUpdateLike(req, res) {
  try {
    const updateId = Number(req.params.updateId);
    const userId = getEffectiveUserId(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Please log in first.' });
    }

    const existing = await db.query(
      'SELECT id FROM company_update_likes WHERE update_id = $1 AND user_id = $2',
      [updateId, userId]
    );

    let liked = true;
    if (existing.rows.length > 0) {
      liked = false;
      await db.query('DELETE FROM company_update_likes WHERE update_id = $1 AND user_id = $2', [updateId, userId]);
      await db.query('UPDATE company_updates SET likes_count = GREATEST(0, likes_count - 1) WHERE id = $1', [updateId]);
    } else {
      await db.query('INSERT INTO company_update_likes (update_id, user_id) VALUES ($1, $2)', [updateId, userId]);
      await db.query('UPDATE company_updates SET likes_count = likes_count + 1 WHERE id = $1', [updateId]);
    }

    const countRes = await db.query('SELECT likes_count FROM company_updates WHERE id = $1', [updateId]);
    return res.json({
      success: true,
      isLiked: liked,
      likesCount: countRes.rows[0]?.likes_count || 0,
    });
  } catch (err) {
    console.error('toggleCompanyUpdateLike error:', err);
    return res.status(500).json({ success: false, message: 'Failed to like update.' });
  }
}

module.exports = {
  getCompanies,
  getCompanyById,
  createCompany,
  joinCompany,
  toggleFollowCompany,
  toggleInterestCompany,
  addCompanyProduct,
  createCompanyUpdate,
  toggleCompanyUpdateLike,
};
