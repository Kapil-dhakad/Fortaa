const db = require('../db/db');
const {
  parsePositiveInt,
  resolveActorUserId,
  sanitizeStringList,
  createUserNotification,
} = require('../utils/controllerHelpers');

const VALID_BOOKING_STATUSES = ['Pending', 'Confirmed', 'In Progress', 'Completed', 'Cancelled'];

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
      conditions.push(`sp.location ILIKE $${params.length}`);
    }
    if (minRating && Number(minRating) > 0) {
      params.push(Number(minRating));
      conditions.push(`sp.rating >= $${params.length}`);
    }
    if (search && String(search).trim()) {
      params.push(`%${String(search).trim()}%`);
      const idx = params.length;
      conditions.push(
        `(sp.name ILIKE $${idx} OR sp.specialization ILIKE $${idx} OR COALESCE(sp.bio,'') ILIKE $${idx} OR COALESCE(sp.category,'') ILIKE $${idx})`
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
    const topRated = [...providers]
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

    const [offeringsRes, reviewsRes, breakdownRes] = await Promise.all([
      db.query(
        `SELECT * FROM service_offerings
         WHERE provider_id = $1 AND COALESCE(is_active, TRUE) = TRUE
         ORDER BY id ASC`,
        [providerId]
      ),
      db.query(
        'SELECT * FROM service_reviews WHERE provider_id = $1 ORDER BY created_at DESC LIMIT 30',
        [providerId]
      ),
      db.query(
        'SELECT rating, COUNT(*)::int AS count FROM service_reviews WHERE provider_id = $1 GROUP BY rating',
        [providerId]
      ),
    ]);

    return res.status(200).json({
      success: true,
      provider: provRes.rows[0],
      services: offeringsRes.rows || [],
      reviews: reviewsRes.rows || [],
      ratingBreakdown: breakdownRes.rows || [],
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
      services: servicesList,
    } = req.body || {};

    if (!name || !String(name).trim() || !specialization || !String(specialization).trim()) {
      return res.status(400).json({ success: false, message: 'Name and specialization are required' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    let resolvedUid = parsePositiveInt(req.userId) || parsePositiveInt(userId) || null;
    if (resolvedUid) {
      const userCheck = await db.query('SELECT id FROM users WHERE id = $1', [resolvedUid]);
      if (userCheck.rows.length === 0) resolvedUid = null;
    }
    const tagArr = sanitizeStringList(tags, ',', [String(category).split(' ')[0], 'Verified']);

    const defaultPortfolio = [
      'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=500&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=500&auto=format&fit=crop&q=80',
    ];

    const ins = await db.query(
      `INSERT INTO service_providers (
        user_id, name, specialization, category, location, rating, reviews_count, followers_count,
        bio, avatar_url, tags, is_featured, is_online, is_verified, phone, email, experience_years, portfolio, status
      ) VALUES ($1,$2,$3,$4,$5,5.0,1,1,$6,$7,$8,false,true,true,$9,$10,$11,$12,'approved')
      RETURNING *`,
      [
        resolvedUid,
        String(name).trim(),
        String(specialization).trim(),
        String(category).trim(),
        String(location).trim(),
        String(bio).trim() || `Experienced ${String(specialization).trim()} helping Fortaa members grow.`,
        avatarUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(String(name).trim())}&background=6220FE&color=fff&size=300`,
        tagArr,
        phone ? String(phone).trim() : null,
        email ? String(email).trim() : null,
        parseInt(experienceYears, 10) || 3,
        defaultPortfolio,
      ]
    );

    const provider = ins.rows[0];
    const requestedServices = Array.isArray(servicesList)
      ? servicesList
          .map((item) => ({
            title: String(item?.title || '').trim(),
            price: String(item?.price || '₹2,999').trim() || '₹2,999',
            priceUnit: String(item?.priceUnit || '/Project').trim() || '/Project',
            description: String(item?.description || '').trim(),
          }))
          .filter((item) => item.title.length > 0)
      : [];

    if (
      requestedServices.length === 0 &&
      startingServiceTitle &&
      String(startingServiceTitle).trim()
    ) {
      requestedServices.push({
        title: String(startingServiceTitle).trim(),
        price: String(startingServicePrice || '₹2,999').trim() || '₹2,999',
        priceUnit: '/Project',
        description: '',
      });
    }

    const createdServices = [];
    for (const srv of requestedServices) {
      const srvIns = await db.query(
        `INSERT INTO service_offerings (provider_id, title, description, price, price_unit, icon_key)
         VALUES ($1,$2,$3,$4,$5,'briefcase')
         RETURNING *`,
        [
          provider.id,
          srv.title,
          srv.description || `Professional ${srv.title} consultation & execution.`,
          srv.price,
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

    const existingRes = await db.query('SELECT * FROM service_providers WHERE id = $1', [providerId]);
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Service provider not found' });
    }
    const existing = existingRes.rows[0];
    if (existing.user_id && activeUserId && existing.user_id !== activeUserId) {
      return res.status(403).json({ success: false, message: 'Only the provider account owner can update this profile' });
    }

    const b = req.body || {};
    const upd = await db.query(
      `UPDATE service_providers
       SET specialization = $1,
           category = $2,
           location = $3,
           bio = $4,
           phone = $5,
           email = $6,
           experience_years = $7,
           is_online = $8,
           social_links = $9,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $10
       RETURNING *`,
      [
        b.specialization ? String(b.specialization).trim() : existing.specialization,
        b.category ? String(b.category).trim() : existing.category,
        b.location ? String(b.location).trim() : existing.location,
        b.bio !== undefined ? String(b.bio).trim() : existing.bio,
        b.phone !== undefined ? String(b.phone).trim() : existing.phone,
        b.email !== undefined ? String(b.email).trim() : existing.email,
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
      priceUnit = '/Project',
      iconKey = 'briefcase',
      badge = null,
      tagline = null,
      overview = null,
      deliveryDays = '5–7 Days',
      revisions = '3 Revisions',
      deliverables = [],
    } = req.body || {};

    if (!providerId || !title || !String(title).trim() || !price || !String(price).trim()) {
      return res.status(400).json({ success: false, message: 'Provider ID, service title, and price are required' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    const provRes = await db.query('SELECT id, user_id FROM service_providers WHERE id = $1', [providerId]);
    if (provRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Service provider not found' });
    }
    if (provRes.rows[0].user_id && activeUserId && provRes.rows[0].user_id !== activeUserId) {
      return res.status(403).json({ success: false, message: 'Only the provider owner can add services' });
    }

    const resolvedDeliverables = sanitizeStringList(deliverables, '\n', []);
    const ins = await db.query(
      `INSERT INTO service_offerings (
        provider_id, title, description, price, price_unit, icon_key,
        badge, tagline, overview, delivery_days, revisions, deliverables
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
      RETURNING *`,
      [
        providerId,
        String(title).trim(),
        String(description || '').trim(),
        String(price).trim(),
        String(priceUnit || '/Project').trim(),
        String(iconKey || 'briefcase').trim(),
        badge ? String(badge).trim() : null,
        tagline ? String(tagline).trim() : null,
        overview ? String(overview).trim() : null,
        String(deliveryDays || '5–7 Days').trim(),
        String(revisions || '3 Revisions').trim(),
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
    const upd = await db.query(
      `UPDATE service_offerings
       SET title = $1, description = $2, price = $3, price_unit = $4,
           is_active = $5, updated_at = CURRENT_TIMESTAMP
       WHERE id = $6
       RETURNING *`,
      [
        b.title ? String(b.title).trim() : existing.title,
        b.description !== undefined ? String(b.description).trim() : existing.description,
        b.price ? String(b.price).trim() : existing.price,
        b.priceUnit ? String(b.priceUnit).trim() : existing.price_unit,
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

// 11. Add Service Provider Review (recalculates average rating + increments review count)
async function addServiceReview(req, res) {
  try {
    const providerId = parsePositiveInt(req.params.id);
    const {
      userId = null,
      reviewerName = 'Fortaa Member',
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

    const provRes = await db.query('SELECT id, user_id, rating, reviews_count FROM service_providers WHERE id = $1', [providerId]);
    if (provRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Service provider not found' });
    }

    const activeUserId = parsePositiveInt(req.userId) || parsePositiveInt(userId) || null;
    const ins = await db.query(
      `INSERT INTO service_reviews (provider_id, user_id, reviewer_name, reviewer_avatar, rating, comment)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING *`,
      [
        providerId,
        activeUserId,
        String(reviewerName || 'Fortaa Member').trim(),
        reviewerAvatar,
        numRating,
        String(comment).trim(),
      ]
    );

    const avgRes = await db.query(
      'SELECT ROUND(AVG(rating)::numeric, 1) AS avg_rating FROM service_reviews WHERE provider_id = $1',
      [providerId]
    );
    const calculatedAvg = Number(avgRes.rows[0]?.avg_rating) || numRating;

    const upd = await db.query(
      `UPDATE service_providers
       SET reviews_count = COALESCE(reviews_count, 0) + 1,
           rating = $2,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $1
       RETURNING rating, reviews_count`,
      [providerId, calculatedAvg]
    );

    if (provRes.rows[0].user_id) {
      await createUserNotification({
        userId: provRes.rows[0].user_id,
        actorId: activeUserId,
        actorName: String(reviewerName || 'Fortaa Member').trim(),
        type: 'service_review',
        message: `left a ${numRating}-star review on your provider profile`,
        refId: providerId,
      });
    }

    return res.status(201).json({
      success: true,
      review: ins.rows[0],
      rating: upd.rows[0]?.rating,
      reviews_count: upd.rows[0]?.reviews_count,
    });
  } catch (error) {
    console.error('addServiceReview error:', error);
    return res.status(500).json({ success: false, message: 'Failed to submit review' });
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
};
