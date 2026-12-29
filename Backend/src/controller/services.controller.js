const db = require('../db/db');
const { getIO } = require('../socket/chat.socket');
const {
  parsePositiveInt,
  resolveActorUserId,
  sanitizeStringList,
  createUserNotification,
} = require('../utils/controllerHelpers');
const { getModerationSettings } = require('../utils/moderationSettings');

const VALID_BOOKING_STATUSES = ['Pending', 'Confirmed', 'In Progress', 'Completed', 'Cancelled'];

let serviceExtendedSchemaPromise = null;

async function ensureServiceExtendedSchema() {
  if (!db.isDBConnected()) return;
  if (!serviceExtendedSchemaPromise) {
    serviceExtendedSchemaPromise = Promise.all([
      db.query(`ALTER TABLE service_providers ADD COLUMN IF NOT EXISTS business_name VARCHAR(180)`),
      db.query(`ALTER TABLE service_providers ADD COLUMN IF NOT EXISTS city VARCHAR(100)`),
      db.query(`ALTER TABLE service_providers ADD COLUMN IF NOT EXISTS district VARCHAR(100)`),
      db.query(`ALTER TABLE service_providers ADD COLUMN IF NOT EXISTS country VARCHAR(100)`),
      db.query(`ALTER TABLE service_providers ADD COLUMN IF NOT EXISTS working_since VARCHAR(40)`),
      db.query(`ALTER TABLE service_providers ADD COLUMN IF NOT EXISTS website_url TEXT`),
      db.query(`ALTER TABLE service_providers ADD COLUMN IF NOT EXISTS phone_verified BOOLEAN DEFAULT FALSE`),
      db.query(`ALTER TABLE service_providers ADD COLUMN IF NOT EXISTS email_verified BOOLEAN DEFAULT FALSE`),
      db.query(`ALTER TABLE service_providers ADD COLUMN IF NOT EXISTS visits_count INTEGER DEFAULT 0`),
      db.query(`ALTER TABLE service_offerings ADD COLUMN IF NOT EXISTS price_min VARCHAR(80)`),
      db.query(`ALTER TABLE service_offerings ADD COLUMN IF NOT EXISTS price_max VARCHAR(80)`),
      db.query(`ALTER TABLE service_offerings ADD COLUMN IF NOT EXISTS demo_url TEXT`),
      db.query(`ALTER TABLE service_reviews ADD COLUMN IF NOT EXISTS likes_count INTEGER DEFAULT 0`),
      db.query(`ALTER TABLE service_reviews ADD COLUMN IF NOT EXISTS reviewer_email VARCHAR(255)`),
      db.query(`ALTER TABLE service_reviews ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP`),
      db.query(`CREATE INDEX IF NOT EXISTS idx_service_reviews_provider_email ON service_reviews (provider_id, LOWER(reviewer_email))`),
      db.query(`
        CREATE TABLE IF NOT EXISTS service_review_likes (
          id SERIAL PRIMARY KEY,
          review_id INTEGER NOT NULL REFERENCES service_reviews(id) ON DELETE CASCADE,
          user_id INTEGER NOT NULL,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(review_id, user_id)
        )
      `),
      db.query(`
        CREATE TABLE IF NOT EXISTS service_portfolio_items (
          id SERIAL PRIMARY KEY,
          provider_id INTEGER NOT NULL REFERENCES service_providers(id) ON DELETE CASCADE,
          title VARCHAR(180),
          category VARCHAR(100) NOT NULL DEFAULT 'Projects',
          media_type VARCHAR(20) NOT NULL DEFAULT 'photo',
          media_url TEXT NOT NULL,
          description TEXT,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `),
      db.query(`
        CREATE TABLE IF NOT EXISTS service_provider_visits (
          id SERIAL PRIMARY KEY,
          provider_id INTEGER NOT NULL REFERENCES service_providers(id) ON DELETE CASCADE,
          visitor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
          visitor_name VARCHAR(150) NOT NULL DEFAULT 'Guest Visitor',
          visitor_avatar TEXT,
          visited_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `),
    ]).catch((err) => {
      serviceExtendedSchemaPromise = null;
      throw err;
    });
  }
  return serviceExtendedSchemaPromise;
}

function normalizeHttpUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function formatPriceRange(priceMin, priceMax, fallbackPrice) {
  const minVal = String(priceMin || '').trim();
  const maxVal = String(priceMax || '').trim();
  const baseVal = String(fallbackPrice || '').trim();
  if (minVal && maxVal) {
    return `${minVal} - ${maxVal}`;
  }
  return minVal || maxVal || baseVal || 'Contact for quote';
}

// 1. List Service Providers (server-side filters, search, sort & optional pagination)
async function getServiceProviders(req, res) {
  try {
    const activeUserId = resolveActorUserId(req);
    const {
      category = '',
      location = '',
      minRating = '',
      search = '',
      sort = 'popular',
      status = 'approved',
      page,
      limit,
    } = req.query || {};

    if (!db.isDBConnected()) {
      return res.status(200).json({
        success: true,
        providers: [],
        topRated: [],
        categoryCounts: {},
        totalCount: 0,
        totalPages: 1,
        currentPage: 1,
      });
    }
    await ensureServiceExtendedSchema();

    const params = [];
    const conditions = [];

    if (activeUserId) {
      params.push(activeUserId);
    }

    if (status && status !== 'all') {
      params.push(String(status).trim());
      conditions.push(`COALESCE(sp.status, 'approved') = $${params.length}`);
    }
    if (category && category !== 'All' && category !== 'All Categories') {
      params.push(`%${String(category).trim()}%`);
      conditions.push(`sp.category ILIKE $${params.length}`);
    }
    if (location && location !== 'All Locations') {
      params.push(`%${String(location).trim()}%`);
      const locIdx = params.length;
      conditions.push(
        `(sp.location ILIKE $${locIdx} OR COALESCE(sp.city,'') ILIKE $${locIdx} OR COALESCE(sp.district,'') ILIKE $${locIdx} OR COALESCE(sp.country,'') ILIKE $${locIdx})`
      );
    }
    if (minRating && Number(minRating) > 0) {
      params.push(Number(minRating));
      conditions.push(`sp.rating >= $${params.length}`);
    }
    if (search && String(search).trim()) {
      params.push(`%${String(search).trim()}%`);
      const idx = params.length;
      conditions.push(
        `(sp.name ILIKE $${idx} OR COALESCE(sp.business_name,'') ILIKE $${idx} OR sp.specialization ILIKE $${idx} OR COALESCE(sp.bio,'') ILIKE $${idx} OR COALESCE(sp.category,'') ILIKE $${idx} OR COALESCE(sp.city,'') ILIKE $${idx} OR COALESCE(sp.district,'') ILIKE $${idx} OR COALESCE(sp.country,'') ILIKE $${idx})`
      );
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    let orderSql = 'ORDER BY sp.is_featured DESC, sp.rating DESC, sp.id ASC';
    if (sort === 'rating') orderSql = 'ORDER BY sp.rating DESC, sp.reviews_count DESC, sp.id ASC';
    else if (sort === 'reviews') orderSql = 'ORDER BY sp.reviews_count DESC, sp.rating DESC, sp.id ASC';
    else if (sort === 'newest') orderSql = 'ORDER BY sp.created_at DESC, sp.id DESC';

    const followSelect = activeUserId
      ? `EXISTS (SELECT 1 FROM service_provider_follows f WHERE f.provider_id = sp.id AND f.user_id = $1) AS is_following`
      : `FALSE AS is_following`;

    const fullRes = await db.query(
      `SELECT sp.*, ${followSelect} FROM service_providers sp ${whereSql} ${orderSql}`,
      params
    );

    const providers = fullRes.rows || [];
    const topRated = providers
      .filter((p) => Number(p.reviews_count || 0) > 0)
      .sort((a, b) => Number(b.rating) - Number(a.rating) || Number(b.followers_count) - Number(a.followers_count))
      .slice(0, 3);

    const categoryCounts = providers.reduce((acc, p) => {
      const cat = (p.category || 'Other Services').trim();
      acc[cat] = (acc[cat] || 0) + 1;
      return acc;
    }, {});

    const parsedLimit = parsePositiveInt(limit);
    const parsedPage = parsePositiveInt(page) || 1;
    let pagedProviders = providers;
    let totalPages = 1;

    if (parsedLimit) {
      totalPages = Math.max(1, Math.ceil(providers.length / parsedLimit));
      const safePage = Math.min(parsedPage, totalPages);
      const offset = (safePage - 1) * parsedLimit;
      pagedProviders = providers.slice(offset, offset + parsedLimit);
    }

    return res.status(200).json({
      success: true,
      providers: pagedProviders,
      topRated,
      categoryCounts,
      totalCount: providers.length,
      totalPages,
      currentPage: Math.min(parsedPage, totalPages),
    });
  } catch (error) {
    console.error('getServiceProviders error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch service providers' });
  }
}

// 2. Get Single Service Provider Detail + Active Offerings + Reviews + Breakdown
async function getServiceProviderById(req, res) {
  try {
    const providerId = parsePositiveInt(req.params.id);
    const activeUserId = resolveActorUserId(req);

    if (!providerId) {
      return res.status(400).json({ success: false, message: 'Invalid provider ID' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }
    await ensureServiceExtendedSchema();

    const provRes = await db.query(
      activeUserId
        ? `SELECT sp.*,
            EXISTS (
              SELECT 1 FROM service_provider_follows f
              WHERE f.provider_id = sp.id AND f.user_id = $2
            ) AS is_following
           FROM service_providers sp WHERE sp.id = $1`
        : `SELECT sp.*, FALSE AS is_following FROM service_providers sp WHERE sp.id = $1`,
      activeUserId ? [providerId, activeUserId] : [providerId]
    );

    if (provRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Service provider not found' });
    }
    let providerRow = provRes.rows[0];
    const isOwner = Boolean(
      activeUserId && providerRow.user_id && Number(providerRow.user_id) === Number(activeUserId)
    );

    if (activeUserId && !isOwner) {
      try {
        const visitorRes = await db.query('SELECT name, avatar_url FROM users WHERE id = $1', [activeUserId]);
        const vUser = visitorRes.rows[0] || {};
        const vName = vUser.name || 'Fortaa Member';
        const vAvatar = vUser.avatar_url || null;

        const existingVisit = await db.query(
          `SELECT id FROM service_provider_visits
           WHERE provider_id = $1 AND visitor_user_id = $2
           ORDER BY visited_at DESC, id DESC
           LIMIT 1`,
          [providerId, activeUserId]
        );

        if (existingVisit.rows.length > 0) {
          await db.query(
            `UPDATE service_provider_visits
             SET visited_at = CURRENT_TIMESTAMP,
                 visitor_name = $2,
                 visitor_avatar = $3
             WHERE id = $1`,
            [existingVisit.rows[0].id, vName, vAvatar]
          );
        } else {
          await db.query(
            `INSERT INTO service_provider_visits (provider_id, visitor_user_id, visitor_name, visitor_avatar)
             VALUES ($1,$2,$3,$4)`,
            [providerId, activeUserId, vName, vAvatar]
          );
        }

        const vUpd = await db.query(
          `UPDATE service_providers
           SET visits_count = (
             SELECT COUNT(DISTINCT COALESCE(visitor_user_id::text, LOWER(visitor_name)))::int
             FROM service_provider_visits
             WHERE provider_id = $1
           )
           WHERE id = $1
           RETURNING visits_count`,
          [providerId]
        );
        if (vUpd.rows[0]) {
          providerRow = { ...providerRow, visits_count: vUpd.rows[0].visits_count };
        }
      } catch (visitErr) {
        console.warn('record visit warning:', visitErr.message);
      }
    }

    const offeringsSql = isOwner
      ? `SELECT * FROM service_offerings WHERE provider_id = $1 ORDER BY id ASC`
      : `SELECT * FROM service_offerings WHERE provider_id = $1 AND COALESCE(is_active, TRUE) = TRUE ORDER BY id ASC`;

    const reviewsSql = activeUserId
      ? `SELECT sr.*,
          COALESCE(NULLIF(sr.reviewer_email, ''), u.email) AS reviewer_email,
          COALESCE(sr.likes_count, 0) AS likes_count,
          EXISTS (
            SELECT 1 FROM service_review_likes l WHERE l.review_id = sr.id AND l.user_id = $2
          ) AS is_liked
         FROM service_reviews sr
         LEFT JOIN users u ON u.id = sr.user_id
         WHERE sr.provider_id = $1
         ORDER BY sr.created_at DESC
         LIMIT 50`
      : `SELECT sr.*,
          COALESCE(NULLIF(sr.reviewer_email, ''), u.email) AS reviewer_email,
          COALESCE(sr.likes_count, 0) AS likes_count,
          FALSE AS is_liked
         FROM service_reviews sr
         LEFT JOIN users u ON u.id = sr.user_id
         WHERE sr.provider_id = $1
         ORDER BY sr.created_at DESC
         LIMIT 50`;

    const [offeringsRes, reviewsRes, breakdownRes, portfolioRes, visitorsRes] = await Promise.all([
      db.query(offeringsSql, [providerId]),
      db.query(reviewsSql, activeUserId ? [providerId, activeUserId] : [providerId]),
      db.query(
        'SELECT rating, COUNT(*)::int AS count FROM service_reviews WHERE provider_id = $1 GROUP BY rating',
        [providerId]
      ),
      db.query(
        'SELECT * FROM service_portfolio_items WHERE provider_id = $1 ORDER BY created_at DESC, id DESC',
        [providerId]
      ),
      db.query(
        `SELECT * FROM (
           SELECT DISTINCT ON (COALESCE(visitor_user_id::text, LOWER(visitor_name))) *
           FROM service_provider_visits
           WHERE provider_id = $1
           ORDER BY COALESCE(visitor_user_id::text, LOWER(visitor_name)), visited_at DESC, id DESC
         ) dedup_visits
         ORDER BY visited_at DESC
         LIMIT 50`,
        [providerId]
      ),
    ]);

    const dbPortfolio = portfolioRes.rows || [];
    const legacyUrls = Array.isArray(providerRow.portfolio) ? providerRow.portfolio : [];
    const existingUrls = new Set(dbPortfolio.map((item) => item.media_url));
    const legacyItems = legacyUrls
      .filter((u) => u && !existingUrls.has(u))
      .map((u, idx) => ({
        id: `legacy-${idx}`,
        provider_id: providerId,
        title: `Work Sample ${idx + 1}`,
        category: 'Projects',
        media_type: /\.(mp4|webm|mov|m4v)(\?|$)/i.test(u) ? 'video' : 'photo',
        media_url: u,
        description: '',
        created_at: providerRow.created_at,
        is_legacy: true,
      }));

    const dedupVisitors = visitorsRes.rows || [];
    if (dedupVisitors.length > 0 && Number(providerRow.visits_count || 0) !== dedupVisitors.length && dedupVisitors.length < 50) {
      providerRow = { ...providerRow, visits_count: dedupVisitors.length };
    }

    return res.status(200).json({
      success: true,
      provider: providerRow,
      services: offeringsRes.rows || [],
      reviews: reviewsRes.rows || [],
      ratingBreakdown: breakdownRes.rows || [],
      portfolioItems: [...dbPortfolio, ...legacyItems],
      visitors: dedupVisitors,
    });
  } catch (error) {
    console.error('getServiceProviderById error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch service provider details' });
  }
}

// 3. Get Single Service Offering Detail (by Offering ID)
async function getServiceOfferingById(req, res) {
  try {
    const offeringId = parsePositiveInt(req.params.id);
    const activeUserId = resolveActorUserId(req);

    if (!offeringId) {
      return res.status(400).json({ success: false, message: 'Invalid offering ID' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }
    await ensureServiceExtendedSchema();

    const offRes = await db.query('SELECT * FROM service_offerings WHERE id = $1', [offeringId]);
    if (offRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Service offering not found' });
    }
    const offering = offRes.rows[0];

    const [provRes, siblingsRes] = await Promise.all([
      db.query(
        activeUserId
          ? `SELECT sp.*,
              EXISTS (SELECT 1 FROM service_provider_follows f WHERE f.provider_id = sp.id AND f.user_id = $2) AS is_following
             FROM service_providers sp WHERE sp.id = $1`
          : `SELECT sp.*, FALSE AS is_following FROM service_providers sp WHERE sp.id = $1`,
        activeUserId ? [offering.provider_id, activeUserId] : [offering.provider_id]
      ),
      db.query(
        `SELECT * FROM service_offerings
         WHERE provider_id = $1 AND COALESCE(is_active, TRUE) = TRUE
         ORDER BY id ASC`,
        [offering.provider_id]
      ),
    ]);

    return res.status(200).json({
      success: true,
      service: offering,
      provider: provRes.rows[0] || null,
      allServices: siblingsRes.rows || [],
    });
  } catch (error) {
    console.error('getServiceOfferingById error:', error);
    return res.status(500).json({ success: false, message: 'Failed to load service offering' });
  }
}

// 4. Register as a Service Provider
async function registerServiceProvider(req, res) {
  try {
    const {
      userId,
      name,
      businessName,
      specialization,
      category = 'Business Services',
      location = '',
      city = '',
      district = '',
      country = '',
      bio = '',
      avatarUrl,
      tags,
      phone,
      email,
      phoneVerified = false,
      emailVerified = false,
      workingSince = '',
      websiteUrl = '',
      experienceYears = 0,
      startingServiceTitle,
      startingServicePrice = '',
      services: servicesList,
    } = req.body || {};

    const resolvedName = String(businessName || name || '').trim();
    if (!resolvedName || !specialization || !String(specialization).trim()) {
      return res.status(400).json({ success: false, message: 'Business name and specialization are required' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }
    await ensureServiceExtendedSchema();

    let resolvedUid = parsePositiveInt(req.userId) || parsePositiveInt(userId) || null;
    if (resolvedUid) {
      const userCheck = await db.query('SELECT id FROM users WHERE id = $1', [resolvedUid]);
      if (userCheck.rows.length === 0) resolvedUid = null;
    }
    const tagArr = sanitizeStringList(tags, ',', [String(category).split(' ')[0]]);
    const cleanCity = String(city || '').trim();
    const cleanDistrict = String(district || '').trim();
    const cleanCountry = String(country || '').trim();
    const resolvedLocation =
      [cleanCity, cleanDistrict, cleanCountry].filter(Boolean).join(', ') ||
      String(location || '').trim() ||
      'Indore, Madhya Pradesh';
    const cleanWebsiteUrl = normalizeHttpUrl(websiteUrl);
    const cleanWorkingSince = String(workingSince || '').trim() || null;
    const { requireServiceApproval } = await getModerationSettings();
    const initialStatus = requireServiceApproval ? 'pending' : 'approved';
    const initialVerified = !requireServiceApproval;

    const ins = await db.query(
      `INSERT INTO service_providers (
        user_id, name, business_name, specialization, category, location, city, district, country,
        rating, reviews_count, followers_count, following_count,
        bio, avatar_url, tags, is_featured, is_online, is_verified,
        phone, email, phone_verified, email_verified, working_since, website_url,
        experience_years, portfolio, status
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,0.0,0,0,0,$10,$11,$12,false,true,$21,$13,$14,$15,$16,$17,$18,$19,$20,$22)
      RETURNING *`,
      [
        resolvedUid,
        resolvedName,
        resolvedName,
        String(specialization).trim(),
        String(category).trim(),
        resolvedLocation,
        cleanCity || null,
        cleanDistrict || null,
        cleanCountry || null,
        String(bio || '').trim(),
        avatarUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(resolvedName)}&background=6220FE&color=fff&size=300`,
        tagArr,
        phone ? String(phone).trim() : null,
        email ? String(email).trim() : null,
        Boolean(phoneVerified),
        Boolean(emailVerified),
        cleanWorkingSince,
        cleanWebsiteUrl,
        parseInt(experienceYears, 10) || 0,
        null,
        initialVerified,
        initialStatus,
      ]
    );

    const provider = ins.rows[0];
    const requestedServices = Array.isArray(servicesList)
      ? servicesList
          .map((item) => {
            const pMin = String(item?.priceMin ?? item?.startingPrice ?? '').trim();
            const pMax = String(item?.priceMax ?? item?.endPrice ?? '').trim();
            return {
              title: String(item?.title || '').trim(),
              description: String(item?.description || '').trim(),
              priceMin: pMin || null,
              priceMax: pMax || null,
              price: formatPriceRange(pMin, pMax, item?.price),
              priceUnit: String(item?.priceUnit || '/Project').trim() || '/Project',
              demoUrl: normalizeHttpUrl(item?.demoUrl || item?.demoLink || ''),
            };
          })
          .filter((item) => item.title.length > 0)
      : [];

    if (
      requestedServices.length === 0 &&
      startingServiceTitle &&
      String(startingServiceTitle).trim()
    ) {
      requestedServices.push({
        title: String(startingServiceTitle).trim(),
        description: '',
        priceMin: String(startingServicePrice || '').trim() || null,
        priceMax: null,
        price: formatPriceRange(startingServicePrice, '', startingServicePrice),
        priceUnit: '/Project',
        demoUrl: null,
      });
    }

    const createdServices = [];
    for (const srv of requestedServices) {
      const srvIns = await db.query(
        `INSERT INTO service_offerings (provider_id, title, description, price, price_min, price_max, demo_url, price_unit, icon_key)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'briefcase')
         RETURNING *`,
        [
          provider.id,
          srv.title,
          srv.description || '',
          srv.price || 'Contact for quote',
          srv.priceMin,
          srv.priceMax,
          srv.demoUrl,
          srv.priceUnit,
        ]
      );
      if (srvIns.rows[0]) createdServices.push(srvIns.rows[0]);
    }

    return res.status(201).json({
      success: true,
      provider: { ...provider, is_following: false },
      services: createdServices,
    });
  } catch (error) {
    console.error('registerServiceProvider error:', error);
    return res.status(500).json({ success: false, message: 'Failed to register service provider' });
  }
}

// 5. Update Service Provider Profile (Owner only)
async function updateServiceProvider(req, res) {
  try {
    const providerId = parsePositiveInt(req.params.id);
    const activeUserId = resolveActorUserId(req);
    if (!providerId) {
      return res.status(400).json({ success: false, message: 'Invalid provider ID' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }
    await ensureServiceExtendedSchema();

    const existingRes = await db.query('SELECT * FROM service_providers WHERE id = $1', [providerId]);
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Service provider not found' });
    }
    const existing = existingRes.rows[0];
    if (existing.user_id && activeUserId && existing.user_id !== activeUserId) {
      return res.status(403).json({ success: false, message: 'Only the provider account owner can update this profile' });
    }

    const b = req.body || {};
    const nextBusinessName =
      b.businessName !== undefined || b.name !== undefined
        ? String(b.businessName || b.name || '').trim() || existing.name
        : existing.business_name || existing.name;
    const nextCity = b.city !== undefined ? String(b.city || '').trim() : existing.city;
    const nextDistrict = b.district !== undefined ? String(b.district || '').trim() : existing.district;
    const nextCountry = b.country !== undefined ? String(b.country || '').trim() : existing.country;
    const composedLoc = [nextCity, nextDistrict, nextCountry].filter(Boolean).join(', ');
    const nextLocation =
      b.location !== undefined && String(b.location).trim()
        ? String(b.location).trim()
        : composedLoc || existing.location;
    const nextWebsiteUrl =
      b.websiteUrl !== undefined ? normalizeHttpUrl(b.websiteUrl) : existing.website_url;
    const nextWorkingSince =
      b.workingSince !== undefined ? String(b.workingSince || '').trim() || null : existing.working_since;

    const upd = await db.query(
      `UPDATE service_providers
       SET name = $1,
           business_name = $2,
           specialization = $3,
           category = $4,
           location = $5,
           city = $6,
           district = $7,
           country = $8,
           bio = $9,
           phone = $10,
           email = $11,
           working_since = $12,
           website_url = $13,
           avatar_url = $14,
           experience_years = $15,
           is_online = $16,
           social_links = $17,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $18
       RETURNING *`,
      [
        nextBusinessName,
        nextBusinessName,
        b.specialization ? String(b.specialization).trim() : existing.specialization,
        b.category ? String(b.category).trim() : existing.category,
        nextLocation,
        nextCity || null,
        nextDistrict || null,
        nextCountry || null,
        b.bio !== undefined ? String(b.bio).trim() : existing.bio,
        b.phone !== undefined ? String(b.phone).trim() : existing.phone,
        b.email !== undefined ? String(b.email).trim() : existing.email,
        nextWorkingSince,
        nextWebsiteUrl,
        b.avatarUrl !== undefined ? String(b.avatarUrl || '').trim() || existing.avatar_url : existing.avatar_url,
        b.experienceYears !== undefined ? parseInt(b.experienceYears, 10) || existing.experience_years : existing.experience_years,
        typeof b.isOnline === 'boolean' ? b.isOnline : existing.is_online,
        b.socialLinks && typeof b.socialLinks === 'object' ? JSON.stringify(b.socialLinks) : existing.social_links || '{}',
        providerId,
      ]
    );

    return res.status(200).json({ success: true, provider: upd.rows[0] });
  } catch (error) {
    console.error('updateServiceProvider error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update provider profile' });
  }
}

// 6. Add Service Offering under a Provider
async function createServiceOffering(req, res) {
  try {
    const providerId = parsePositiveInt(req.params.id);
    const activeUserId = resolveActorUserId(req);
    const {
      title,
      description = '',
      price,
      priceMin = '',
      priceMax = '',
      demoUrl = '',
      priceUnit = '/Project',
      iconKey = 'briefcase',
      badge = null,
      tagline = null,
      overview = null,
      deliveryDays = null,
      revisions = null,
      deliverables = [],
    } = req.body || {};

    const cleanPriceMin = String(priceMin || '').trim();
    const cleanPriceMax = String(priceMax || '').trim();
    const resolvedPrice = formatPriceRange(cleanPriceMin, cleanPriceMax, price);

    if (!providerId || !title || !String(title).trim() || (!String(price || '').trim() && !cleanPriceMin)) {
      return res.status(400).json({ success: false, message: 'Provider ID, service title, and starting price are required' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }
    await ensureServiceExtendedSchema();

    const provRes = await db.query('SELECT id, user_id FROM service_providers WHERE id = $1', [providerId]);
    if (provRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Service provider not found' });
    }
    if (provRes.rows[0].user_id && activeUserId && provRes.rows[0].user_id !== activeUserId) {
      return res.status(403).json({ success: false, message: 'Only the provider owner can add services' });
    }

    const resolvedDeliverables = sanitizeStringList(deliverables, '\n', []);
    const cleanDemoUrl = normalizeHttpUrl(demoUrl);
    const ins = await db.query(
      `INSERT INTO service_offerings (
        provider_id, title, description, price, price_min, price_max, demo_url, price_unit, icon_key,
        badge, tagline, overview, delivery_days, revisions, deliverables
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
      RETURNING *`,
      [
        providerId,
        String(title).trim(),
        String(description || '').trim(),
        resolvedPrice,
        cleanPriceMin || null,
        cleanPriceMax || null,
        cleanDemoUrl,
        String(priceUnit || '/Project').trim(),
        String(iconKey || 'briefcase').trim(),
        badge ? String(badge).trim() : null,
        tagline ? String(tagline).trim() : null,
        overview ? String(overview).trim() : null,
        deliveryDays ? String(deliveryDays).trim() : null,
        revisions ? String(revisions).trim() : null,
        resolvedDeliverables.length > 0 ? resolvedDeliverables : null,
      ]
    );

    return res.status(201).json({ success: true, offering: ins.rows[0] });
  } catch (error) {
    console.error('createServiceOffering error:', error);
    return res.status(500).json({ success: false, message: 'Failed to add service offering' });
  }
}

// 7. Update / Delete Service Offering
async function updateServiceOffering(req, res) {
  try {
    const offeringId = parsePositiveInt(req.params.offeringId);
    const activeUserId = resolveActorUserId(req);
    if (!offeringId) {
      return res.status(400).json({ success: false, message: 'Invalid offering ID' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    const existingRes = await db.query(
      `SELECT so.*, sp.user_id AS owner_user_id
       FROM service_offerings so
       JOIN service_providers sp ON sp.id = so.provider_id
       WHERE so.id = $1`,
      [offeringId]
    );
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Service offering not found' });
    }
    const existing = existingRes.rows[0];
    if (existing.owner_user_id && activeUserId && existing.owner_user_id !== activeUserId) {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    const b = req.body || {};
    const nextPriceMin = b.priceMin !== undefined ? String(b.priceMin || '').trim() || null : existing.price_min;
    const nextPriceMax = b.priceMax !== undefined ? String(b.priceMax || '').trim() || null : existing.price_max;
    const nextPrice =
      b.priceMin !== undefined || b.priceMax !== undefined || b.price !== undefined
        ? formatPriceRange(nextPriceMin, nextPriceMax, b.price || existing.price)
        : existing.price;
    const nextDemoUrl = b.demoUrl !== undefined ? normalizeHttpUrl(b.demoUrl) : existing.demo_url;
    const nextDeliveryDays =
      b.deliveryDays !== undefined ? String(b.deliveryDays || '').trim() || null : existing.delivery_days;

    const upd = await db.query(
      `UPDATE service_offerings
       SET title = $1, description = $2, price = $3, price_min = $4, price_max = $5,
           price_unit = $6, delivery_days = $7, demo_url = $8, is_active = $9, updated_at = CURRENT_TIMESTAMP
       WHERE id = $10
       RETURNING *`,
      [
        b.title ? String(b.title).trim() : existing.title,
        b.description !== undefined ? String(b.description).trim() : existing.description,
        nextPrice,
        nextPriceMin,
        nextPriceMax,
        b.priceUnit ? String(b.priceUnit).trim() : existing.price_unit,
        nextDeliveryDays,
        nextDemoUrl,
        typeof b.isActive === 'boolean' ? b.isActive : existing.is_active,
        offeringId,
      ]
    );

    return res.status(200).json({ success: true, offering: upd.rows[0] });
  } catch (error) {
    console.error('updateServiceOffering error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update service offering' });
  }
}

async function deleteServiceOffering(req, res) {
  try {
    const offeringId = parsePositiveInt(req.params.offeringId);
    const activeUserId = resolveActorUserId(req);
    if (!offeringId) {
      return res.status(400).json({ success: false, message: 'Invalid offering ID' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    const existingRes = await db.query(
      `SELECT so.id, sp.user_id AS owner_user_id
       FROM service_offerings so
       JOIN service_providers sp ON sp.id = so.provider_id
       WHERE so.id = $1`,
      [offeringId]
    );
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Service offering not found' });
    }
    if (existingRes.rows[0].owner_user_id && activeUserId && existingRes.rows[0].owner_user_id !== activeUserId) {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    await db.query('DELETE FROM service_offerings WHERE id = $1', [offeringId]);
    return res.status(200).json({ success: true, message: 'Service offering removed' });
  } catch (error) {
    console.error('deleteServiceOffering error:', error);
    return res.status(500).json({ success: false, message: 'Failed to delete service offering' });
  }
}

// 8. Toggle Follow on Service Provider
async function toggleFollowServiceProvider(req, res) {
  try {
    const providerId = parsePositiveInt(req.params.id);
    const activeUserId = resolveActorUserId(req);

    if (!providerId) {
      return res.status(400).json({ success: false, message: 'Invalid provider ID' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }
    await ensureServiceExtendedSchema();

    const provRes = await db.query('SELECT id, user_id, name FROM service_providers WHERE id = $1', [providerId]);
    if (provRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Service provider not found' });
    }
    const providerRow = provRes.rows[0];

    if (activeUserId) {
      const existing = await db.query(
        'SELECT id FROM service_provider_follows WHERE provider_id = $1 AND user_id = $2',
        [providerId, activeUserId]
      );
      let following = false;
      let followersCount = 0;

      if (existing.rows.length > 0) {
        await db.query('DELETE FROM service_provider_follows WHERE provider_id = $1 AND user_id = $2', [providerId, activeUserId]);
        const upd = await db.query(
          'UPDATE service_providers SET followers_count = GREATEST(0, COALESCE(followers_count,0) - 1) WHERE id = $1 RETURNING followers_count',
          [providerId]
        );
        followersCount = upd.rows[0]?.followers_count ?? 0;
      } else {
        await db.query(
          'INSERT INTO service_provider_follows (provider_id, user_id) VALUES ($1,$2) ON CONFLICT (provider_id, user_id) DO NOTHING',
          [providerId, activeUserId]
        );
        const upd = await db.query(
          'UPDATE service_providers SET followers_count = COALESCE(followers_count,0) + 1 WHERE id = $1 RETURNING followers_count',
          [providerId]
        );
        followersCount = upd.rows[0]?.followers_count ?? 0;
        following = true;

        if (providerRow.user_id) {
          await createUserNotification({
            userId: providerRow.user_id,
            actorId: activeUserId,
            actorName: req.body?.userName || 'Fortaa Member',
            type: 'service_follow',
            message: 'started following your Service Provider profile',
            refId: providerId,
          });
        }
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

// 9. Book a Service Offering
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
      packageTier = 'Starter',
      quotedPrice = '',
      notes = '',
    } = req.body || {};

    const parsedProviderId = parsePositiveInt(providerId);
    if (!parsedProviderId || !serviceTitle || !customerName) {
      return res.status(400).json({ success: false, message: 'Provider, service title, and customer name are required' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }
    await ensureServiceExtendedSchema();

    const provRes = await db.query('SELECT id, user_id, name FROM service_providers WHERE id = $1', [parsedProviderId]);
    if (provRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Service provider not found' });
    }

    const activeUserId = parsePositiveInt(req.userId) || parsePositiveInt(userId) || null;
    const parsedOfferingId = parsePositiveInt(offeringId);

    const ins = await db.query(
      `INSERT INTO service_bookings (
        provider_id, offering_id, service_title, user_id, customer_name,
        customer_phone, customer_email, preferred_date, package_tier, quoted_price, notes, status
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'Pending')
      RETURNING *`,
      [
        parsedProviderId,
        parsedOfferingId,
        String(serviceTitle).trim(),
        activeUserId,
        String(customerName).trim(),
        String(customerPhone || '').trim(),
        String(customerEmail || '').trim(),
        String(preferredDate || '').trim(),
        String(packageTier || 'Starter').trim(),
        String(quotedPrice || '').trim(),
        String(notes || '').trim(),
      ]
    );

    const providerRow = provRes.rows[0];
    if (providerRow.user_id) {
      await createUserNotification({
        userId: providerRow.user_id,
        actorId: activeUserId,
        actorName: String(customerName).trim(),
        type: 'service_booking',
        message: `booked "${String(serviceTitle).trim()}" (${String(packageTier || 'Starter')})`,
        refId: ins.rows[0].id,
      });
    }

    return res.status(201).json({ success: true, booking: ins.rows[0] });
  } catch (error) {
    console.error('bookServiceOffering error:', error);
    return res.status(500).json({ success: false, message: 'Failed to book service' });
  }
}

// 10. List Bookings for Customer & Provider + Update Booking Status
async function getMyServiceBookings(req, res) {
  try {
    const activeUserId = resolveActorUserId(req);
    if (!activeUserId) {
      return res.status(200).json({ success: true, bookings: [] });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    const resRows = await db.query(
      `SELECT sb.*, sp.name AS provider_name, sp.specialization AS provider_specialization, sp.avatar_url AS provider_avatar
       FROM service_bookings sb
       JOIN service_providers sp ON sp.id = sb.provider_id
       WHERE sb.user_id = $1
       ORDER BY sb.created_at DESC`,
      [activeUserId]
    );
    return res.status(200).json({ success: true, bookings: resRows.rows || [] });
  } catch (error) {
    console.error('getMyServiceBookings error:', error);
    return res.status(500).json({ success: false, message: 'Failed to load your service bookings' });
  }
}

async function getProviderBookings(req, res) {
  try {
    const providerId = parsePositiveInt(req.params.id);
    if (!providerId) {
      return res.status(400).json({ success: false, message: 'Invalid provider ID' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    const resRows = await db.query(
      'SELECT * FROM service_bookings WHERE provider_id = $1 ORDER BY created_at DESC',
      [providerId]
    );
    return res.status(200).json({ success: true, bookings: resRows.rows || [] });
  } catch (error) {
    console.error('getProviderBookings error:', error);
    return res.status(500).json({ success: false, message: 'Failed to load provider bookings' });
  }
}

async function updateServiceBookingStatus(req, res) {
  try {
    const bookingId = parsePositiveInt(req.params.bookingId);
    const { status } = req.body || {};

    if (!bookingId || !VALID_BOOKING_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Status must be one of: ${VALID_BOOKING_STATUSES.join(', ')}`,
      });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    const upd = await db.query(
      `UPDATE service_bookings
       SET status = $1, updated_at = CURRENT_TIMESTAMP
       WHERE id = $2
       RETURNING *`,
      [status, bookingId]
    );
    if (upd.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    const booking = upd.rows[0];
    if (booking.user_id) {
      await createUserNotification({
        userId: booking.user_id,
        actorId: resolveActorUserId(req),
        actorName: 'Fortaa Services',
        type: 'booking_status',
        message: `Your booking for "${booking.service_title}" is now ${status}`,
        refId: booking.id,
      });
    }

    return res.status(200).json({ success: true, booking });
  } catch (error) {
    console.error('updateServiceBookingStatus error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update booking status' });
  }
}

async function syncProviderRatingStats(providerId) {
  const statsRes = await db.query(
    `SELECT COUNT(*)::int AS total_reviews,
            COALESCE(ROUND(AVG(rating)::numeric, 1), 0) AS avg_rating
     FROM service_reviews
     WHERE provider_id = $1`,
    [providerId]
  );
  const calculatedAvg = Number(statsRes.rows[0]?.avg_rating) || 0;
  const totalReviews = statsRes.rows[0]?.total_reviews ?? 0;

  const upd = await db.query(
    `UPDATE service_providers
     SET reviews_count = $3,
         rating = $2,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $1
     RETURNING rating, reviews_count`,
    [providerId, calculatedAvg, totalReviews]
  );
  return upd.rows[0] || { rating: calculatedAvg, reviews_count: totalReviews };
}

// 11. Add Service Provider Review (1 review per email/user per provider; recalculates average rating)
async function addServiceReview(req, res) {
  try {
    const providerId = parsePositiveInt(req.params.id);
    const {
      userId = null,
      reviewerName = 'Fortaa Member',
      reviewerEmail = null,
      reviewerAvatar = null,
      rating = 5,
      comment = '',
    } = req.body || {};
    const numRating = Math.min(5, Math.max(1, parseInt(rating, 10) || 5));

    if (!providerId || !String(comment).trim()) {
      return res.status(400).json({ success: false, message: 'Valid provider and review comment are required' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }
    await ensureServiceExtendedSchema();

    const provRes = await db.query(
      'SELECT id, user_id, name, email, rating, reviews_count FROM service_providers WHERE id = $1',
      [providerId]
    );
    if (provRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Service provider not found' });
    }
    const provRow = provRes.rows[0];

    const activeUserId = parsePositiveInt(req.userId) || parsePositiveInt(userId) || null;
    let resolvedUser = null;
    if (activeUserId) {
      const userRes = await db.query('SELECT id, name, email, avatar_url FROM users WHERE id = $1', [activeUserId]);
      if (userRes.rows.length > 0) {
        resolvedUser = userRes.rows[0];
      }
    }

    const normalizedEmail = String(resolvedUser?.email || reviewerEmail || '')
      .trim()
      .toLowerCase() || null;

    if (!activeUserId && !normalizedEmail) {
      return res.status(401).json({
        success: false,
        message: 'Please sign in with your account email to submit a review.',
      });
    }

    const dupConditions = [];
    const dupParams = [providerId];
    if (activeUserId) {
      dupParams.push(activeUserId);
      dupConditions.push(`sr.user_id = $${dupParams.length}`);
    }
    if (normalizedEmail) {
      dupParams.push(normalizedEmail);
      dupConditions.push(`LOWER(COALESCE(NULLIF(sr.reviewer_email, ''), u.email, '')) = $${dupParams.length}`);
    }

    if (dupConditions.length > 0) {
      const existingRev = await db.query(
        `SELECT sr.*, COALESCE(NULLIF(sr.reviewer_email, ''), u.email) AS reviewer_email
         FROM service_reviews sr
         LEFT JOIN users u ON u.id = sr.user_id
         WHERE sr.provider_id = $1 AND (${dupConditions.join(' OR ')})
         LIMIT 1`,
        dupParams
      );
      if (existingRev.rows.length > 0) {
        return res.status(409).json({
          success: false,
          code: 'REVIEW_EXISTS',
          existingReview: existingRev.rows[0],
          message: 'Only one review per email is allowed for this provider. You can edit your existing review.',
        });
      }
    }

    const finalReviewerName = String(reviewerName || resolvedUser?.name || 'Fortaa Member').trim();
    const finalReviewerAvatar = reviewerAvatar || resolvedUser?.avatar_url || null;

    const ins = await db.query(
      `INSERT INTO service_reviews (provider_id, user_id, reviewer_name, reviewer_email, reviewer_avatar, rating, comment)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       RETURNING *`,
      [
        providerId,
        activeUserId,
        finalReviewerName,
        normalizedEmail,
        finalReviewerAvatar,
        numRating,
        String(comment).trim(),
      ]
    );

    const stats = await syncProviderRatingStats(providerId);

    let targetOwnerUserId = parsePositiveInt(provRow.user_id);
    if (!targetOwnerUserId && provRow.email) {
      const ownerLookup = await db.query(
        'SELECT id FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1',
        [String(provRow.email).trim()]
      );
      targetOwnerUserId = parsePositiveInt(ownerLookup.rows[0]?.id);
    }

    if (targetOwnerUserId && (!activeUserId || targetOwnerUserId !== activeUserId)) {
      const reviewNotifMessage = `left a ${numRating}-star review on your ${provRow.name || 'service'} profile`;
      await createUserNotification({
        userId: targetOwnerUserId,
        actorId: activeUserId,
        actorName: finalReviewerName,
        actorAvatar: finalReviewerAvatar,
        type: 'service_review',
        message: reviewNotifMessage,
        refId: providerId,
      });
      try {
        const io = req.app?.get('io') || getIO();
        if (io) {
          io.to(`room_${targetOwnerUserId}`).emit('new_notification', {
            type: 'service_review',
            actorId: activeUserId,
            actorName: finalReviewerName,
            actorAvatar: finalReviewerAvatar,
            message: reviewNotifMessage,
            refId: providerId,
          });
        }
      } catch (sockErr) {
        console.warn('service review socket notification warning:', sockErr.message);
      }
    }

    return res.status(201).json({
      success: true,
      review: { ...ins.rows[0], likes_count: 0, is_liked: false },
      rating: stats.rating,
      reviews_count: stats.reviews_count,
    });
  } catch (error) {
    console.error('addServiceReview error:', error);
    return res.status(500).json({ success: false, message: 'Failed to submit review' });
  }
}

// 11b. Edit Service Provider Review (Only the original reviewer can edit their own review)
async function updateServiceReview(req, res) {
  try {
    const reviewId = parsePositiveInt(req.params.reviewId);
    const { userId = null, reviewerEmail = null, rating, comment = '' } = req.body || {};
    const trimmedComment = String(comment || '').trim();
    const numRating = Math.min(5, Math.max(1, parseInt(rating, 10) || 5));

    if (!reviewId || !trimmedComment) {
      return res.status(400).json({ success: false, message: 'Valid review ID and comment are required' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }
    await ensureServiceExtendedSchema();

    const activeUserId = parsePositiveInt(req.userId) || parsePositiveInt(userId) || null;
    if (!activeUserId) {
      return res.status(401).json({ success: false, message: 'Please sign in to edit your review' });
    }

    const revRes = await db.query(
      `SELECT sr.*, COALESCE(NULLIF(sr.reviewer_email, ''), u.email) AS effective_email
       FROM service_reviews sr
       LEFT JOIN users u ON u.id = sr.user_id
       WHERE sr.id = $1`,
      [reviewId]
    );
    if (revRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Review not found' });
    }
    const existing = revRes.rows[0];

    let callerEmail = String(reviewerEmail || '').trim().toLowerCase() || null;
    const callerRes = await db.query('SELECT id, email FROM users WHERE id = $1', [activeUserId]);
    if (callerRes.rows.length > 0 && callerRes.rows[0].email) {
      callerEmail = String(callerRes.rows[0].email).trim().toLowerCase();
    }

    const isOwnerById = Boolean(existing.user_id && Number(existing.user_id) === Number(activeUserId));
    const isOwnerByEmail = Boolean(
      callerEmail &&
      existing.effective_email &&
      callerEmail === String(existing.effective_email).trim().toLowerCase()
    );

    if (!isOwnerById && !isOwnerByEmail) {
      return res.status(403).json({
        success: false,
        message: 'Only the user who wrote this review can edit it.',
      });
    }

    const updRev = await db.query(
      `UPDATE service_reviews
       SET rating = $2,
           comment = $3,
           reviewer_email = COALESCE(NULLIF(reviewer_email, ''), $4),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $1
       RETURNING *`,
      [reviewId, numRating, trimmedComment, existing.effective_email || callerEmail]
    );

    const stats = await syncProviderRatingStats(existing.provider_id);

    const likeCheck = await db.query(
      'SELECT 1 FROM service_review_likes WHERE review_id = $1 AND user_id = $2',
      [reviewId, activeUserId]
    );

    return res.status(200).json({
      success: true,
      review: {
        ...updRev.rows[0],
        reviewer_email: updRev.rows[0]?.reviewer_email || existing.effective_email || callerEmail,
        likes_count: Number(updRev.rows[0]?.likes_count || 0),
        is_liked: likeCheck.rows.length > 0,
      },
      rating: stats.rating,
      reviews_count: stats.reviews_count,
    });
  } catch (error) {
    console.error('updateServiceReview error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update review' });
  }
}

// 12. Like / Unlike a Client Review
async function toggleLikeServiceReview(req, res) {
  try {
    const reviewId = parsePositiveInt(req.params.reviewId);
    const activeUserId = resolveActorUserId(req);
    if (!reviewId || !activeUserId) {
      return res.status(400).json({ success: false, message: 'Review ID and user login are required' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }
    await ensureServiceExtendedSchema();

    const revRes = await db.query('SELECT id FROM service_reviews WHERE id = $1', [reviewId]);
    if (revRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Review not found' });
    }

    const existing = await db.query(
      'SELECT id FROM service_review_likes WHERE review_id = $1 AND user_id = $2',
      [reviewId, activeUserId]
    );
    let liked = false;
    if (existing.rows.length > 0) {
      await db.query('DELETE FROM service_review_likes WHERE review_id = $1 AND user_id = $2', [
        reviewId,
        activeUserId,
      ]);
    } else {
      await db.query(
        'INSERT INTO service_review_likes (review_id, user_id) VALUES ($1,$2) ON CONFLICT (review_id, user_id) DO NOTHING',
        [reviewId, activeUserId]
      );
      liked = true;
    }

    const countRes = await db.query(
      'SELECT COUNT(*)::int AS cnt FROM service_review_likes WHERE review_id = $1',
      [reviewId]
    );
    const likesCount = countRes.rows[0]?.cnt ?? 0;
    await db.query('UPDATE service_reviews SET likes_count = $2 WHERE id = $1', [reviewId, likesCount]);

    return res.status(200).json({ success: true, liked, likes_count: likesCount });
  } catch (error) {
    console.error('toggleLikeServiceReview error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update review like' });
  }
}

// 13. Delete Service Provider Review (Only the original reviewer can delete their own review; provider owners CANNOT delete client reviews)
async function deleteServiceReview(req, res) {
  try {
    const reviewId = parsePositiveInt(req.params.reviewId);
    const activeUserId = resolveActorUserId(req);
    const { reviewerEmail = null } = req.body || {};

    if (!reviewId) {
      return res.status(400).json({ success: false, message: 'Invalid review ID' });
    }
    if (!activeUserId) {
      return res.status(401).json({ success: false, message: 'Please sign in to delete your review' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }
    await ensureServiceExtendedSchema();

    const revRes = await db.query(
      `SELECT sr.id,
              sr.provider_id,
              sr.user_id AS reviewer_user_id,
              COALESCE(NULLIF(sr.reviewer_email, ''), u.email) AS effective_email,
              sp.user_id AS provider_owner_id
       FROM service_reviews sr
       JOIN service_providers sp ON sp.id = sr.provider_id
       LEFT JOIN users u ON u.id = sr.user_id
       WHERE sr.id = $1`,
      [reviewId]
    );
    if (revRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Review not found' });
    }
    const existing = revRes.rows[0];

    let callerEmail = String(reviewerEmail || req.query?.reviewerEmail || '').trim().toLowerCase() || null;
    const callerRes = await db.query('SELECT id, email FROM users WHERE id = $1', [activeUserId]);
    if (callerRes.rows.length > 0 && callerRes.rows[0].email) {
      callerEmail = String(callerRes.rows[0].email).trim().toLowerCase();
    }

    const isAuthorById = Boolean(
      existing.reviewer_user_id && Number(existing.reviewer_user_id) === Number(activeUserId)
    );
    const isAuthorByEmail = Boolean(
      callerEmail &&
      existing.effective_email &&
      callerEmail === String(existing.effective_email).trim().toLowerCase()
    );

    if (!isAuthorById && !isAuthorByEmail) {
      const isProviderOwner = Boolean(
        existing.provider_owner_id && Number(existing.provider_owner_id) === Number(activeUserId)
      );
      return res.status(403).json({
        success: false,
        message: isProviderOwner
          ? 'Service provider owner cannot delete client reviews.'
          : 'Only the user who wrote this review can delete it.',
      });
    }

    await db.query('DELETE FROM service_reviews WHERE id = $1', [reviewId]);
    const stats = await syncProviderRatingStats(existing.provider_id);

    return res.status(200).json({
      success: true,
      deletedId: reviewId,
      rating: stats.rating,
      reviews_count: stats.reviews_count,
    });
  } catch (error) {
    console.error('deleteServiceReview error:', error);
    return res.status(500).json({ success: false, message: 'Failed to delete review' });
  }
}

// 14. Add / Delete Category-wise Portfolio Items (Photos & Videos)
async function addPortfolioItem(req, res) {
  try {
    const providerId = parsePositiveInt(req.params.id);
    const activeUserId = resolveActorUserId(req);
    const {
      title = '',
      category = 'Projects',
      mediaType = 'photo',
      mediaUrl = '',
      description = '',
    } = req.body || {};

    const cleanUrl = String(mediaUrl || '').trim();
    if (!providerId || !cleanUrl) {
      return res.status(400).json({ success: false, message: 'Provider ID and media URL are required' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }
    await ensureServiceExtendedSchema();

    const provRes = await db.query('SELECT id, user_id FROM service_providers WHERE id = $1', [providerId]);
    if (provRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Service provider not found' });
    }
    if (provRes.rows[0].user_id && activeUserId && Number(provRes.rows[0].user_id) !== Number(activeUserId)) {
      return res.status(403).json({ success: false, message: 'Only the provider owner can update portfolio' });
    }

    const normalizedType = String(mediaType).toLowerCase() === 'video' ? 'video' : 'photo';
    const ins = await db.query(
      `INSERT INTO service_portfolio_items (provider_id, title, category, media_type, media_url, description)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING *`,
      [
        providerId,
        String(title || '').trim() || 'Work Sample',
        String(category || 'Projects').trim() || 'Projects',
        normalizedType,
        cleanUrl,
        String(description || '').trim(),
      ]
    );

    return res.status(201).json({ success: true, item: ins.rows[0] });
  } catch (error) {
    console.error('addPortfolioItem error:', error);
    return res.status(500).json({ success: false, message: 'Failed to add portfolio item' });
  }
}

async function deletePortfolioItem(req, res) {
  try {
    const providerId = parsePositiveInt(req.params.id);
    const itemId = parsePositiveInt(req.params.itemId);
    const activeUserId = resolveActorUserId(req);
    if (!providerId || !itemId) {
      return res.status(400).json({ success: false, message: 'Invalid portfolio item ID' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }
    await ensureServiceExtendedSchema();

    const provRes = await db.query('SELECT id, user_id FROM service_providers WHERE id = $1', [providerId]);
    if (provRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Service provider not found' });
    }
    if (provRes.rows[0].user_id && activeUserId && Number(provRes.rows[0].user_id) !== Number(activeUserId)) {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    await db.query('DELETE FROM service_portfolio_items WHERE id = $1 AND provider_id = $2', [
      itemId,
      providerId,
    ]);
    return res.status(200).json({ success: true, message: 'Portfolio item removed' });
  } catch (error) {
    console.error('deletePortfolioItem error:', error);
    return res.status(500).json({ success: false, message: 'Failed to delete portfolio item' });
  }
}

// 15. Provider Visitors List
async function getProviderVisitors(req, res) {
  try {
    const providerId = parsePositiveInt(req.params.id);
    if (!providerId) {
      return res.status(400).json({ success: false, message: 'Invalid provider ID' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }
    await ensureServiceExtendedSchema();

    const visRes = await db.query(
      'SELECT * FROM service_provider_visits WHERE provider_id = $1 ORDER BY visited_at DESC LIMIT 50',
      [providerId]
    );
    return res.status(200).json({ success: true, visitors: visRes.rows || [] });
  } catch (error) {
    console.error('getProviderVisitors error:', error);
    return res.status(500).json({ success: false, message: 'Failed to load profile visitors' });
  }
}

module.exports = {
  getServiceProviders,
  getServiceProviderById,
  getServiceOfferingById,
  registerServiceProvider,
  updateServiceProvider,
  createServiceOffering,
  updateServiceOffering,
  deleteServiceOffering,
  toggleFollowServiceProvider,
  bookServiceOffering,
  getMyServiceBookings,
  getProviderBookings,
  updateServiceBookingStatus,
  addServiceReview,
  updateServiceReview,
  toggleLikeServiceReview,
  deleteServiceReview,
  addPortfolioItem,
  deletePortfolioItem,
  getProviderVisitors,
};
