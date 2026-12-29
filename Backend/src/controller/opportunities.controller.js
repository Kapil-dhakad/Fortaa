const db = require('../db/db');
const {
  parsePositiveInt,
  resolveActorUserId,
  sanitizeStringList,
  createUserNotification,
} = require('../utils/controllerHelpers');
const { getModerationSettings } = require('../utils/moderationSettings');

const VALID_APPLICATION_STATUSES = ['Pending', 'Shortlisted', 'Accepted', 'Rejected'];

let oppExtendedSchemaPromise = null;

async function ensureOpportunitiesExtendedSchema() {
  if (!db.isDBConnected()) return;
  if (!oppExtendedSchemaPromise) {
    oppExtendedSchemaPromise = Promise.all([
      db.query(`ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS start_date VARCHAR(80)`),
      db.query(`ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS min_investment VARCHAR(100)`),
      db.query(`ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS whatsapp_group_url TEXT`),
      db.query(`ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS document_url TEXT`),
      db.query(`ALTER TABLE opportunities ADD COLUMN IF NOT EXISTS document_name VARCHAR(200)`),
    ]).catch((err) => {
      oppExtendedSchemaPromise = null;
      throw err;
    });
  }
  return oppExtendedSchemaPromise;
}

function normalizeHttpUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return null;
  if (/^https?:\/\//i.test(s)) return s;
  return `https://${s}`;
}

function buildOpportunityUserFlags(userId) {
  if (!userId) {
    return {
      selectClause: ', FALSE AS is_interested, FALSE AS is_saved, FALSE AS has_applied',
      params: [],
    };
  }
  return {
    selectClause: `,
      EXISTS (SELECT 1 FROM opportunity_interests oi WHERE oi.opportunity_id = o.id AND oi.user_id = $1) AS is_interested,
      EXISTS (SELECT 1 FROM opportunity_bookmarks ob WHERE ob.opportunity_id = o.id AND ob.user_id = $1) AS is_saved,
      EXISTS (SELECT 1 FROM opportunity_applications oa WHERE oa.opportunity_id = o.id AND oa.user_id = $1) AS has_applied`,
    params: [userId],
  };
}

// 1. List Opportunities (supports filtering, search, sort & pagination; preserves full list when limit is omitted)
async function getOpportunities(req, res) {
  try {
    const activeUserId = resolveActorUserId(req);
    const {
      category = '',
      location = '',
      priceType = '',
      search = '',
      sort = '',
      savedOnly = '',
      myPosted = '',
      status = 'approved',
      page,
      limit,
    } = req.query || {};

    if (!db.isDBConnected()) {
      return res.status(200).json({
        success: true,
        opportunities: [],
        topOpportunities: [],
        categoryCounts: {},
        totalCount: 0,
        totalPages: 1,
        currentPage: 1,
      });
    }
    await ensureOpportunitiesExtendedSchema();

    const { selectClause, params } = buildOpportunityUserFlags(activeUserId);
    const conditions = [];

    if (status && status !== 'all') {
      params.push(String(status).trim());
      conditions.push(`COALESCE(o.status, 'approved') = $${params.length}`);
    }
    if (category && category !== 'All' && category !== 'All Categories') {
      params.push(`%${String(category).trim()}%`);
      conditions.push(`o.category ILIKE $${params.length}`);
    }
    if (location && location !== 'All Locations') {
      params.push(`%${String(location).trim()}%`);
      conditions.push(`o.location ILIKE $${params.length}`);
    }
    if (priceType === 'free') {
      conditions.push(`o.is_free = TRUE`);
    } else if (priceType === 'paid') {
      conditions.push(`o.is_free = FALSE`);
    }
    if (search && String(search).trim()) {
      params.push(`%${String(search).trim()}%`);
      const idx = params.length;
      conditions.push(`(o.title ILIKE $${idx} OR COALESCE(o.description,'') ILIKE $${idx} OR COALESCE(o.category,'') ILIKE $${idx} OR COALESCE(o.host_name,'') ILIKE $${idx})`);
    }
    if (savedOnly === 'true' && activeUserId) {
      conditions.push(`EXISTS (SELECT 1 FROM opportunity_bookmarks ob WHERE ob.opportunity_id = o.id AND ob.user_id = $1)`);
    }
    if (myPosted === 'true' && activeUserId) {
      conditions.push(`o.host_id = $1`);
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    let orderSql = 'ORDER BY o.created_at DESC, o.id DESC';
    if (sort === 'newest') orderSql = 'ORDER BY o.created_at DESC, o.id DESC';
    else if (sort === 'popular' || sort === 'trending') orderSql = 'ORDER BY o.interested_count DESC, o.views_count DESC, o.id DESC';

    const fullRes = await db.query(
      `SELECT o.*${selectClause} FROM opportunities o ${whereSql} ${orderSql}`,
      params
    );

    const rows = fullRes.rows || [];
    const topOpportunities = [...rows]
      .sort((a, b) => (Number(b.interested_count) || 0) - (Number(a.interested_count) || 0))
      .slice(0, 4);

    const categoryCounts = rows.reduce((acc, item) => {
      const cat = (item.category || 'Business').trim();
      acc[cat] = (acc[cat] || 0) + 1;
      return acc;
    }, {});

    const parsedLimit = parsePositiveInt(limit);
    const parsedPage = parsePositiveInt(page) || 1;
    let pagedRows = rows;
    let totalPages = 1;

    if (parsedLimit) {
      totalPages = Math.max(1, Math.ceil(rows.length / parsedLimit));
      const safePage = Math.min(parsedPage, totalPages);
      const offset = (safePage - 1) * parsedLimit;
      pagedRows = rows.slice(offset, offset + parsedLimit);
    }

    return res.status(200).json({
      success: true,
      opportunities: pagedRows,
      topOpportunities,
      categoryCounts,
      totalCount: rows.length,
      totalPages,
      currentPage: Math.min(parsedPage, totalPages),
    });
  } catch (error) {
    console.error('getOpportunities error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch opportunities' });
  }
}

// 2. Get Single Opportunity Detail (+ increment views_count atomically)
async function getOpportunityById(req, res) {
  try {
    const oppId = parsePositiveInt(req.params.id);
    if (!oppId) {
      return res.status(400).json({ success: false, message: 'Invalid opportunity ID' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }
    await ensureOpportunitiesExtendedSchema();

    const activeUserId = resolveActorUserId(req);
    await db.query('UPDATE opportunities SET views_count = COALESCE(views_count, 0) + 1 WHERE id = $1', [oppId]);

    const { selectClause, params } = buildOpportunityUserFlags(activeUserId);
    const idParamIndex = params.length + 1;
    const resOpp = await db.query(
      `SELECT o.*${selectClause} FROM opportunities o WHERE o.id = $${idParamIndex}`,
      [...params, oppId]
    );

    if (resOpp.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Opportunity not found' });
    }

    const opportunity = resOpp.rows[0];
    const relatedRes = await db.query(
      `SELECT id, title, category, badge, price, is_free, location, event_date, image_url, interested_count, host_name
       FROM opportunities
       WHERE id <> $1 AND COALESCE(status, 'approved') = 'approved'
       ORDER BY (category = $2) DESC, interested_count DESC
       LIMIT 3`,
      [oppId, opportunity.category || 'Business']
    );

    return res.status(200).json({
      success: true,
      opportunity,
      relatedOpportunities: relatedRes.rows || [],
    });
  } catch (error) {
    console.error('getOpportunityById error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch opportunity details' });
  }
}

// 3. Create Opportunity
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
      startDate,
      start_date,
      minInvestment,
      min_investment,
      whatsappGroupUrl,
      whatsapp_group_url,
      documentUrl,
      document_url,
      documentName,
      document_name,
      duration = '',
      eligibility = 'Open to All',
      price,
      priceAmount,
      price_amount,
      isFree,
      is_free,
      tags,
      highlights,
      requirements,
      benefits,
      gallery,
      faqs,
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
      deadline = null,
    } = req.body || {};

    if (!title || !String(title).trim()) {
      return res.status(400).json({ success: false, message: 'Opportunity title is required' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }
    await ensureOpportunitiesExtendedSchema();

    const cleanTitle = String(title).trim().slice(0, 195);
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

    let resolvedHostId =
      parsePositiveInt(req.userId) || parsePositiveInt(hostId ?? host_id) || null;
    if (resolvedHostId) {
      const userCheck = await db.query('SELECT id FROM users WHERE id = $1', [resolvedHostId]);
      if (userCheck.rows.length === 0) resolvedHostId = null;
    }
    const cleanBadge = String(badge || 'New').trim().slice(0, 35);
    const isNewFlag = cleanBadge.toLowerCase() === 'new';

    const resolvedTags = sanitizeStringList(tags, ',', [cleanBadge, resolvedIsFree ? 'Free' : 'Paid']);
    const resolvedHighlights = sanitizeStringList(highlights, '\n', []);
    const resolvedRequirements = sanitizeStringList(requirements, '\n', []);
    const resolvedBenefits = sanitizeStringList(benefits, '\n', []);
    const resolvedGallery = sanitizeStringList(gallery, ',', []);
    const resolvedFaqs = Array.isArray(faqs) ? JSON.stringify(faqs) : null;
    const resolvedStartDate = String(startDate ?? start_date ?? '').trim().slice(0, 75) || null;
    const resolvedMinInvestment =
      String(minInvestment ?? min_investment ?? '').trim().slice(0, 95) ||
      (resolvedIsFree ? null : `₹${displayPrice}`);
    const resolvedWhatsappUrl = normalizeHttpUrl(whatsappGroupUrl ?? whatsapp_group_url);
    const resolvedDocUrl = String(documentUrl ?? document_url ?? '').trim() || null;
    const resolvedDocName = String(documentName ?? document_name ?? '').trim().slice(0, 195) || null;
    const { requireOpportunityApproval } = await getModerationSettings();
    const initialStatus = requireOpportunityApproval ? 'pending' : 'approved';

    const insertRes = await db.query(
      `INSERT INTO opportunities (
        title, category, badge, is_new, tags, price, price_amount, is_free,
        location, event_date, start_date, min_investment, whatsapp_group_url, document_url, document_name,
        duration, eligibility, description, image_url,
        host_id, host_name, host_handle, host_avatar, interested_count,
        highlights, requirements, benefits, gallery, faqs, apply_url, deadline, status
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32)
      RETURNING *`,
      [
        cleanTitle,
        String(category || 'Business').trim().slice(0, 75),
        cleanBadge,
        isNewFlag,
        resolvedTags,
        displayPrice,
        resolvedIsFree ? 0 : (Number.isFinite(numericPrice) ? numericPrice : 0),
        resolvedIsFree,
        String(location || 'Online').trim().slice(0, 115),
        String(eventDate || event_date || 'Upcoming').trim().slice(0, 75),
        resolvedStartDate,
        resolvedMinInvestment,
        resolvedWhatsappUrl,
        resolvedDocUrl,
        resolvedDocName,
        String(duration || resolvedStartDate || '').trim().slice(0, 95) || null,
        String(eligibility || '').trim().slice(0, 115) || null,
        String(description || '').trim(),
        String(imageUrl || image_url || '').trim() || null,
        resolvedHostId,
        String(hostName || host_name || 'Fortaa Leader').trim().slice(0, 145),
        String(hostHandle || host_handle || 'fortaa_partner').trim().slice(0, 115),
        hostAvatar || host_avatar || null,
        0,
        resolvedHighlights.length > 0 ? resolvedHighlights : null,
        resolvedRequirements.length > 0 ? resolvedRequirements : null,
        resolvedBenefits.length > 0 ? resolvedBenefits : null,
        resolvedGallery.length > 0 ? resolvedGallery : null,
        resolvedFaqs,
        applyUrl || apply_url || null,
        deadline || null,
        initialStatus,
      ]
    );

    return res.status(201).json({
      success: true,
      opportunity: { ...insertRes.rows[0], is_interested: false, is_saved: false, has_applied: false },
    });
  } catch (error) {
    console.error('createOpportunity error:', error);
    return res.status(500).json({ success: false, message: 'Failed to create opportunity' });
  }
}

// 4. Update Opportunity (Owner only)
async function updateOpportunity(req, res) {
  try {
    const oppId = parsePositiveInt(req.params.id);
    const activeUserId = resolveActorUserId(req);
    if (!oppId) {
      return res.status(400).json({ success: false, message: 'Invalid opportunity ID' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }
    await ensureOpportunitiesExtendedSchema();

    const existingRes = await db.query('SELECT * FROM opportunities WHERE id = $1', [oppId]);
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Opportunity not found' });
    }
    const existing = existingRes.rows[0];
    if (existing.host_id && activeUserId && Number(existing.host_id) !== Number(activeUserId)) {
      return res.status(403).json({ success: false, message: 'Only the host can update this opportunity' });
    }

    const body = req.body || {};
    const nextTitle = body.title ? String(body.title).trim().slice(0, 195) : existing.title;
    const nextCat = body.category ? String(body.category).trim().slice(0, 75) : existing.category;
    const nextBadge = body.badge ? String(body.badge).trim().slice(0, 35) : existing.badge;
    const nextDesc = body.description !== undefined ? String(body.description).trim() : existing.description;
    const nextLocation = body.location !== undefined ? String(body.location).trim() || 'Online' : existing.location;
    const nextEventDate =
      body.eventDate !== undefined || body.event_date !== undefined
        ? String(body.eventDate ?? body.event_date ?? '').trim() || 'Upcoming'
        : existing.event_date;
    const nextStartDate =
      body.startDate !== undefined || body.start_date !== undefined
        ? String(body.startDate ?? body.start_date ?? '').trim() || null
        : existing.start_date;
    const nextIsFree =
      typeof body.isFree === 'boolean'
        ? body.isFree
        : typeof body.is_free === 'boolean'
          ? body.is_free
          : existing.is_free;
    const nextPriceAmount =
      body.priceAmount !== undefined || body.price_amount !== undefined
        ? (nextIsFree ? 0 : Number(body.priceAmount ?? body.price_amount) || 0)
        : Number(existing.price_amount) || 0;
    const nextPrice = nextIsFree
      ? 'Free'
      : body.price !== undefined
        ? String(body.price).trim() || nextPriceAmount.toLocaleString('en-IN')
        : nextPriceAmount > 0
          ? nextPriceAmount.toLocaleString('en-IN')
          : existing.price;
    const nextMinInvestment =
      body.minInvestment !== undefined || body.min_investment !== undefined
        ? String(body.minInvestment ?? body.min_investment ?? '').trim() || null
        : existing.min_investment;
    const nextWhatsappUrl =
      body.whatsappGroupUrl !== undefined || body.whatsapp_group_url !== undefined
        ? normalizeHttpUrl(body.whatsappGroupUrl ?? body.whatsapp_group_url)
        : existing.whatsapp_group_url;
    const nextDocUrl =
      body.documentUrl !== undefined || body.document_url !== undefined
        ? String(body.documentUrl ?? body.document_url ?? '').trim() || null
        : existing.document_url;
    const nextDocName =
      body.documentName !== undefined || body.document_name !== undefined
        ? String(body.documentName ?? body.document_name ?? '').trim() || null
        : existing.document_name;
    const nextImageUrl =
      body.imageUrl !== undefined || body.image_url !== undefined
        ? String(body.imageUrl ?? body.image_url ?? '').trim() || null
        : existing.image_url;
    const nextHighlights =
      body.highlights !== undefined ? sanitizeStringList(body.highlights, '\n', []) : existing.highlights;
    const nextRequirements =
      body.requirements !== undefined ? sanitizeStringList(body.requirements, '\n', []) : existing.requirements;
    const nextBenefits =
      body.benefits !== undefined ? sanitizeStringList(body.benefits, '\n', []) : existing.benefits;
    const nextStatus =
      body.status && ['approved', 'closed', 'pending'].includes(body.status) ? body.status : existing.status;

    const upd = await db.query(
      `UPDATE opportunities
       SET title = $1, category = $2, badge = $3, description = $4, location = $5,
           event_date = $6, start_date = $7, min_investment = $8, is_free = $9,
           price_amount = $10, price = $11, whatsapp_group_url = $12,
           document_url = $13, document_name = $14, image_url = $15,
           highlights = $16, requirements = $17, benefits = $18,
           status = $19, updated_at = CURRENT_TIMESTAMP
       WHERE id = $20
       RETURNING *`,
      [
        nextTitle,
        nextCat,
        nextBadge,
        nextDesc,
        nextLocation,
        nextEventDate,
        nextStartDate,
        nextMinInvestment,
        nextIsFree,
        nextPriceAmount,
        nextPrice,
        nextWhatsappUrl,
        nextDocUrl,
        nextDocName,
        nextImageUrl,
        nextHighlights && nextHighlights.length > 0 ? nextHighlights : null,
        nextRequirements && nextRequirements.length > 0 ? nextRequirements : null,
        nextBenefits && nextBenefits.length > 0 ? nextBenefits : null,
        nextStatus,
        oppId,
      ]
    );

    return res.status(200).json({ success: true, opportunity: upd.rows[0] });
  } catch (error) {
    console.error('updateOpportunity error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update opportunity' });
  }
}

// 5. Delete Opportunity (Owner only)
async function deleteOpportunity(req, res) {
  try {
    const oppId = parsePositiveInt(req.params.id);
    const activeUserId = resolveActorUserId(req);
    if (!oppId) {
      return res.status(400).json({ success: false, message: 'Invalid opportunity ID' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    const existingRes = await db.query('SELECT id, host_id FROM opportunities WHERE id = $1', [oppId]);
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Opportunity not found' });
    }
    if (existingRes.rows[0].host_id && activeUserId && Number(existingRes.rows[0].host_id) !== Number(activeUserId)) {
      return res.status(403).json({ success: false, message: 'Only the host can delete this opportunity' });
    }

    await db.query('DELETE FROM opportunities WHERE id = $1', [oppId]);
    return res.status(200).json({ success: true, message: 'Opportunity deleted successfully' });
  } catch (error) {
    console.error('deleteOpportunity error:', error);
    return res.status(500).json({ success: false, message: 'Failed to delete opportunity' });
  }
}

// 6. Toggle / Express Interest in Opportunity
async function toggleOpportunityInterest(req, res) {
  try {
    const oppId = parsePositiveInt(req.params.id);
    const activeUserId = resolveActorUserId(req);
    const note = typeof req.body?.note === 'string' ? req.body.note.trim() : null;

    if (!oppId) {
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

    if (activeUserId) {
      const existing = await db.query(
        'SELECT id FROM opportunity_interests WHERE opportunity_id = $1 AND user_id = $2',
        [oppId, activeUserId]
      );

      let interested = false;
      let updatedCount = Number(opp.interested_count) || 0;

      if (existing.rows.length > 0) {
        await db.query('DELETE FROM opportunity_interests WHERE opportunity_id = $1 AND user_id = $2', [oppId, activeUserId]);
        const upd = await db.query(
          'UPDATE opportunities SET interested_count = GREATEST(0, COALESCE(interested_count, 0) - 1) WHERE id = $1 RETURNING interested_count',
          [oppId]
        );
        updatedCount = upd.rows[0].interested_count;
      } else {
        await db.query(
          'INSERT INTO opportunity_interests (opportunity_id, user_id, note) VALUES ($1, $2, $3) ON CONFLICT (opportunity_id, user_id) DO NOTHING',
          [oppId, activeUserId, note]
        );
        const upd = await db.query(
          'UPDATE opportunities SET interested_count = COALESCE(interested_count, 0) + 1 WHERE id = $1 RETURNING interested_count',
          [oppId]
        );
        updatedCount = upd.rows[0].interested_count;
        interested = true;

        if (opp.host_id) {
          await createUserNotification({
            userId: opp.host_id,
            actorId: activeUserId,
            actorName: req.body?.userName || 'Fortaa Member',
            type: 'opportunity_interest',
            message: `expressed interest in "${opp.title}"`,
            refId: opp.id,
          });
        }
      }

      return res.status(200).json({
        success: true,
        interested,
        interested_count: updatedCount,
      });
    }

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
    return res.status(500).json({ success: false, message: 'Failed to update interest' });
  }
}

// 7. Toggle Bookmark / Save Opportunity
async function toggleOpportunityBookmark(req, res) {
  try {
    const oppId = parsePositiveInt(req.params.id);
    const activeUserId = resolveActorUserId(req);

    if (!oppId) {
      return res.status(400).json({ success: false, message: 'Invalid opportunity ID' });
    }
    if (!activeUserId) {
      return res.status(401).json({ success: false, message: 'Please log in to save opportunities' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    const existing = await db.query(
      'SELECT id FROM opportunity_bookmarks WHERE opportunity_id = $1 AND user_id = $2',
      [oppId, activeUserId]
    );

    let saved = false;
    if (existing.rows.length > 0) {
      await db.query('DELETE FROM opportunity_bookmarks WHERE opportunity_id = $1 AND user_id = $2', [oppId, activeUserId]);
      saved = false;
    } else {
      await db.query(
        'INSERT INTO opportunity_bookmarks (opportunity_id, user_id) VALUES ($1, $2) ON CONFLICT (opportunity_id, user_id) DO NOTHING',
        [oppId, activeUserId]
      );
      saved = true;
    }

    return res.status(200).json({ success: true, saved });
  } catch (error) {
    console.error('toggleOpportunityBookmark error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update bookmark' });
  }
}

// 8. List User's Saved Opportunities
async function getSavedOpportunities(req, res) {
  try {
    const activeUserId = resolveActorUserId(req);
    if (!activeUserId) {
      return res.status(200).json({ success: true, opportunities: [] });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    const resRows = await db.query(
      `SELECT o.*, TRUE AS is_saved,
              EXISTS (SELECT 1 FROM opportunity_interests oi WHERE oi.opportunity_id = o.id AND oi.user_id = $1) AS is_interested,
              EXISTS (SELECT 1 FROM opportunity_applications oa WHERE oa.opportunity_id = o.id AND oa.user_id = $1) AS has_applied
       FROM opportunity_bookmarks ob
       JOIN opportunities o ON o.id = ob.opportunity_id
       WHERE ob.user_id = $1
       ORDER BY ob.created_at DESC`,
      [activeUserId]
    );

    return res.status(200).json({ success: true, opportunities: resRows.rows || [] });
  } catch (error) {
    console.error('getSavedOpportunities error:', error);
    return res.status(500).json({ success: false, message: 'Failed to load saved opportunities' });
  }
}

// 9. Apply to Opportunity (Persists full application + notifies host)
async function applyToOpportunity(req, res) {
  try {
    const oppId = parsePositiveInt(req.params.id);
    const activeUserId = resolveActorUserId(req);
    const {
      applicantName,
      applicantPhone = '',
      applicantEmail = '',
      pitchNote = '',
      resumeUrl = null,
    } = req.body || {};

    if (!oppId) {
      return res.status(400).json({ success: false, message: 'Invalid opportunity ID' });
    }
    if (!applicantName || !String(applicantName).trim()) {
      return res.status(400).json({ success: false, message: 'Applicant name is required' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    const oppRes = await db.query('SELECT id, title, host_id, status FROM opportunities WHERE id = $1', [oppId]);
    if (oppRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Opportunity not found' });
    }
    const opp = oppRes.rows[0];
    if (opp.status === 'closed') {
      return res.status(400).json({ success: false, message: 'This opportunity is no longer accepting applications' });
    }

    if (activeUserId) {
      const dup = await db.query(
        'SELECT id FROM opportunity_applications WHERE opportunity_id = $1 AND user_id = $2',
        [oppId, activeUserId]
      );
      if (dup.rows.length > 0) {
        return res.status(409).json({ success: false, message: 'You have already applied to this opportunity' });
      }
    }

    const ins = await db.query(
      `INSERT INTO opportunity_applications (
        opportunity_id, user_id, applicant_name, applicant_phone, applicant_email, pitch_note, resume_url, status
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,'Pending')
      RETURNING *`,
      [
        oppId,
        activeUserId,
        String(applicantName).trim(),
        String(applicantPhone || '').trim(),
        String(applicantEmail || '').trim(),
        String(pitchNote || '').trim(),
        resumeUrl || null,
      ]
    );

    // Sync interest count if user has not already expressed interest
    if (activeUserId) {
      const interestIns = await db.query(
        `INSERT INTO opportunity_interests (opportunity_id, user_id, note)
         VALUES ($1, $2, $3)
         ON CONFLICT (opportunity_id, user_id) DO NOTHING
         RETURNING id`,
        [oppId, activeUserId, String(pitchNote || '').trim() || 'Applied']
      );
      if (interestIns.rows.length > 0) {
        await db.query(
          'UPDATE opportunities SET interested_count = COALESCE(interested_count, 0) + 1 WHERE id = $1',
          [oppId]
        );
      }
    }

    if (opp.host_id) {
      await createUserNotification({
        userId: opp.host_id,
        actorId: activeUserId,
        actorName: String(applicantName).trim(),
        type: 'opportunity_application',
        message: `applied for "${opp.title}"`,
        refId: opp.id,
      });
    }

    return res.status(201).json({ success: true, application: ins.rows[0] });
  } catch (error) {
    console.error('applyToOpportunity error:', error);
    return res.status(500).json({ success: false, message: 'Failed to submit application' });
  }
}

// 10. List Applications for a Host's Opportunity
async function getOpportunityApplications(req, res) {
  try {
    const oppId = parsePositiveInt(req.params.id);
    if (!oppId) {
      return res.status(400).json({ success: false, message: 'Invalid opportunity ID' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    const resRows = await db.query(
      `SELECT oa.*, u.avatar_url AS applicant_avatar
       FROM opportunity_applications oa
       LEFT JOIN users u ON u.id = oa.user_id
       WHERE oa.opportunity_id = $1
       ORDER BY oa.created_at DESC`,
      [oppId]
    );
    return res.status(200).json({ success: true, applications: resRows.rows || [] });
  } catch (error) {
    console.error('getOpportunityApplications error:', error);
    return res.status(500).json({ success: false, message: 'Failed to load applications' });
  }
}

// 11. Update Application Status
async function updateOpportunityApplicationStatus(req, res) {
  try {
    const appId = parsePositiveInt(req.params.appId);
    const { status } = req.body || {};
    if (!appId || !VALID_APPLICATION_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Status must be one of: ${VALID_APPLICATION_STATUSES.join(', ')}`,
      });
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

    const appRow = upd.rows[0];
    if (appRow.user_id) {
      await createUserNotification({
        userId: appRow.user_id,
        actorId: resolveActorUserId(req),
        actorName: 'Fortaa Opportunities',
        type: 'application_status',
        message: `Your opportunity application status changed to ${status}`,
        refId: appRow.opportunity_id,
      });
    }

    return res.status(200).json({ success: true, application: appRow });
  } catch (error) {
    console.error('updateOpportunityApplicationStatus error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update application status' });
  }
}

module.exports = {
  getOpportunities,
  getOpportunityById,
  createOpportunity,
  updateOpportunity,
  deleteOpportunity,
  toggleOpportunityInterest,
  toggleOpportunityBookmark,
  getSavedOpportunities,
  applyToOpportunity,
  getOpportunityApplications,
  updateOpportunityApplicationStatus,
};
