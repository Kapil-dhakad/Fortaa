const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const db = require('../db/db');
const { createUserNotification } = require('../utils/controllerHelpers');
const { sanitizeTargetUrl } = require('../services/ads.service');
const { getRazorpayConfig, createRazorpayOrder } = require('../services/razorpay.service');

const ADVERTISER_CATEGORIES = [
  {
    key: 'MLM Companies',
    label: 'MLM Companies',
    examples: 'Business plans, joining opportunities, leadership expansion',
    verificationLevel: 'strict_kyc',
  },
  {
    key: 'Crypto & Trading',
    label: 'Crypto & Trading',
    examples: 'Educational platforms, trading tools, advisory services',
    verificationLevel: 'strict_kyc',
  },
  {
    key: 'Product Brands',
    label: 'Product Brands',
    examples: 'Health, wellness, beauty, and lifestyle products',
    verificationLevel: 'standard',
  },
  {
    key: 'Service Providers',
    label: 'Service Providers',
    examples: 'Digital marketing, software development, consultancy',
    verificationLevel: 'standard',
  },
  {
    key: 'Startups',
    label: 'Startups',
    examples: 'Mobile apps, websites, new product launches',
    verificationLevel: 'standard',
  },
  {
    key: 'Personal Brands',
    label: 'Personal Brands',
    examples: 'Influencers, coaches, mentors, corporate trainers',
    verificationLevel: 'standard',
  },
  {
    key: 'Local Businesses',
    label: 'Local Businesses',
    examples: 'Retail shops, agencies, regional services',
    verificationLevel: 'standard',
  },
  {
    key: 'Education',
    label: 'Education',
    examples: 'Online courses, skill training, live webinars',
    verificationLevel: 'standard',
  },
];

const STRICT_KYC_CATEGORIES = new Set(['MLM Companies', 'Crypto & Trading']);

const AD_PACKAGES = [
  {
    id: 'starter_boost',
    name: 'Starter Boost',
    priceInr: 499,
    durationDays: 3,
    estimatedReach: 5000,
    estimatedClicks: 160,
    badge: 'Quick Start',
    description: '3-day Native Feed + Promotions slot boost for posts, services & events.',
  },
  {
    id: 'growth_pro',
    name: 'Growth Pro',
    priceInr: 999,
    durationDays: 7,
    estimatedReach: 14000,
    estimatedClicks: 480,
    badge: 'Most Popular',
    description: '7-day high-priority Home Feed, Reels Video & Banner ad rotation.',
  },
  {
    id: 'mega_reach',
    name: 'Mega Reach',
    priceInr: 2499,
    durationDays: 15,
    estimatedReach: 40000,
    estimatedClicks: 1450,
    badge: 'Max Scale',
    description: '15-day Pan-India multi-placement reach across Feed, Reels, Stories & Services.',
  },
];

const PRICING_RATES = {
  cpmInr: 60, // Rs 60 per 1,000 impressions
  cpcInr: 4, // Rs 4 per click
};

const BANNED_CLAIM_REGEX =
  /(guaranteed\s+income|100%\s*guaranteed\s*(profit|return|earning)|double\s+your\s+money|risk[\s-]*free\s+returns?|get\s+rich\s+quick|assured\s+monthly\s+payout)/i;

function resolveUserId(req) {
  const token =
    req.cookies?.token ||
    (req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.split(' ')[1]
      : null);
  if (token) {
    try {
      const decoded = jwt.verify(
        token,
        process.env.JWT_SECRET || 'fortaa_super_secret_jwt_key_2026'
      );
      if (decoded?.id) return Number(decoded.id);
    } catch {
      // ignore
    }
  }
  const raw = req.userId || req.body?.userId || req.query?.userId;
  const parsed = parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function isAdminAuthorized(req) {
  const secret = process.env.JWT_SECRET || 'fortaa_super_secret_jwt_key_2026';
  const bearerToken = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.split(' ')[1]
    : null;
  // Check explicit Bearer / admin_token first so a regular user `token` cookie in another tab never shadows Admin auth
  const candidates = [bearerToken, req.cookies?.admin_token, req.cookies?.token].filter(Boolean);
  for (const token of candidates) {
    try {
      const decoded = jwt.verify(token, secret);
      if (decoded?.role === 'admin') return true;
    } catch {
      // try next candidate token
    }
  }
  return false;
}

function estimateReachAndClicks(pricingModel, totalBudgetInr, packageId = '') {
  if (pricingModel === 'fixed') {
    const pkg = AD_PACKAGES.find((p) => p.id === packageId);
    if (pkg) {
      return { estimatedReach: pkg.estimatedReach, estimatedClicks: pkg.estimatedClicks };
    }
  }
  const budget = Math.max(100, Number(totalBudgetInr) || 499);
  if (pricingModel === 'cpc') {
    const clicks = Math.round(budget / PRICING_RATES.cpcInr);
    return { estimatedReach: clicks * 28, estimatedClicks: clicks };
  }
  const reach = Math.round((budget / PRICING_RATES.cpmInr) * 1000);
  return { estimatedReach: reach, estimatedClicks: Math.round(reach * 0.032) };
}

function validateAdCopyPolicy(headline, bodyCopy) {
  const combined = `${headline || ''} ${bodyCopy || ''}`;
  const match = combined.match(BANNED_CLAIM_REGEX);
  if (match) {
    return `Compliance rejection: Guaranteed-income or misleading claims ("${match[0]}") are strictly prohibited on Fortaa Ads.`;
  }
  return null;
}

function buildInvoiceNumber() {
  return `INV-FT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(
    1000 + Math.random() * 9000
  )}`;
}

// GET /api/ads/packages
async function getAdPackagesAndMeta(req, res) {
  return res.json({
    success: true,
    categories: ADVERTISER_CATEGORIES,
    packages: AD_PACKAGES,
    rates: PRICING_RATES,
    formats: [
      {
        id: 'native_feed',
        label: 'Native Feed Ad',
        aspect: '1:1 Square or 16:9 Landscape',
        maxSize: '15 MB (Image/Video)',
        description: 'Blends into Home & Promotions feeds with CTA button & WhatsApp/Website link.',
      },
      {
        id: 'reel_video',
        label: 'Sponsored Reel Ad',
        aspect: '9:16 Vertical (15–60 sec)',
        maxSize: '50 MB MP4/MOV',
        description: 'Full-screen vertical Reel ad with interactive CTA overlay.',
      },
      {
        id: 'carousel',
        label: 'Carousel Ad',
        aspect: '1:1 Square (2–5 Cards)',
        maxSize: '10 MB per slide',
        description: 'Swipeable multi-image showcase for catalogs & multiple offerings.',
      },
      {
        id: 'banner',
        label: 'Banner Ad',
        aspect: 'Wide 16:5 Display',
        maxSize: '10 MB PNG/JPG',
        description: 'High-visibility display banner in Dashboard, Promotions & Feed breaks.',
      },
    ],
  });
}

// GET /api/ads/advertiser/me
async function getMyAdvertiserOverview(req, res) {
  try {
    const userId = resolveUserId(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Please log in to access Fortaa Ads.' });
    }

    const [profileRes, campaignsRes, walletTxRes, totalUsersRes] = await Promise.all([
      db.query('SELECT * FROM advertiser_profiles WHERE user_id = $1 LIMIT 1', [userId]),
      db.query(
        `SELECT * FROM ad_campaigns
         WHERE user_id = $1
         ORDER BY created_at DESC, id DESC`,
        [userId]
      ),
      db.query(
        `SELECT * FROM ad_wallet_transactions
         WHERE user_id = $1
         ORDER BY created_at DESC, id DESC
         LIMIT 30`,
        [userId]
      ),
      db.query('SELECT COUNT(*)::int AS cnt FROM users'),
    ]);

    const profile = profileRes.rows[0] || null;
    const campaigns = campaignsRes.rows || [];
    const totalImpressions = campaigns.reduce((sum, c) => sum + Number(c.impressions_count || 0), 0);
    const totalClicks = campaigns.reduce((sum, c) => sum + Number(c.clicks_count || 0), 0);
    const totalSpendInr = campaigns.reduce((sum, c) => sum + Number(c.spent_amount_inr || 0), 0);
    const avgCtr = totalImpressions > 0 ? Number(((totalClicks / totalImpressions) * 100).toFixed(2)) : 0;

    return res.json({
      success: true,
      advertiserProfile: profile,
      walletBalance: Number(profile?.wallet_balance || 0),
      transactions: walletTxRes.rows || [],
      campaigns,
      summary: {
        platformReachUsers: Math.max(1000, (totalUsersRes.rows[0]?.cnt || 15) * 120),
        totalCampaigns: campaigns.length,
        activeCampaigns: campaigns.filter((c) => c.status === 'ACTIVE').length,
        totalImpressions,
        totalClicks,
        avgCtr,
        totalSpendInr,
      },
    });
  } catch (err) {
    console.error('[getMyAdvertiserOverview Error]:', err);
    return res.status(500).json({ success: false, message: 'Failed to load Fortaa Ads dashboard.' });
  }
}

// POST /api/ads/advertiser/kyc
async function submitAdvertiserKyc(req, res) {
  try {
    const userId = resolveUserId(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Please log in first.' });
    }

    const {
      businessName,
      category,
      gstOrRegNumber = '',
      websiteUrl = '',
      docProofUrl = '',
      riskDisclosureAccepted = false,
    } = req.body || {};

    if (!String(businessName || '').trim() || !String(category || '').trim()) {
      return res.status(400).json({ success: false, message: 'Business name and category are required.' });
    }

    const isStrict = STRICT_KYC_CATEGORIES.has(String(category).trim());
    const verificationLevel = isStrict ? 'strict_kyc' : 'standard';

    if (isStrict) {
      if (!String(gstOrRegNumber || '').trim() && !String(docProofUrl || '').trim()) {
        return res.status(400).json({
          success: false,
          message: 'MLM & Crypto/Trading advertisers must provide GST / Registration number or Proof Document.',
        });
      }
      if (!riskDisclosureAccepted) {
        return res.status(400).json({
          success: false,
          message: 'You must accept the mandatory Compliance & Risk Disclosure for MLM/Crypto ads.',
        });
      }
    }

    const nextKycStatus = isStrict ? 'pending' : 'approved';

    const upRes = await db.query(
      `INSERT INTO advertiser_profiles (
        user_id, business_name, category, verification_level, gst_or_reg_number,
        website_url, doc_proof_url, risk_disclosure_accepted, kyc_status
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
      ON CONFLICT (user_id)
      DO UPDATE SET
        business_name = EXCLUDED.business_name,
        category = EXCLUDED.category,
        verification_level = EXCLUDED.verification_level,
        gst_or_reg_number = COALESCE(NULLIF(EXCLUDED.gst_or_reg_number, ''), advertiser_profiles.gst_or_reg_number),
        website_url = EXCLUDED.website_url,
        doc_proof_url = COALESCE(NULLIF(EXCLUDED.doc_proof_url, ''), advertiser_profiles.doc_proof_url),
        risk_disclosure_accepted = EXCLUDED.risk_disclosure_accepted,
        kyc_status = CASE
          WHEN advertiser_profiles.kyc_status = 'approved' AND advertiser_profiles.verification_level = 'strict_kyc' THEN 'approved'
          ELSE EXCLUDED.kyc_status
        END,
        updated_at = CURRENT_TIMESTAMP
      RETURNING *`,
      [
        userId,
        String(businessName).trim(),
        String(category).trim(),
        verificationLevel,
        String(gstOrRegNumber).trim(),
        String(websiteUrl).trim(),
        String(docProofUrl).trim(),
        Boolean(riskDisclosureAccepted),
        nextKycStatus,
      ]
    );

    return res.json({
      success: true,
      message: isStrict
        ? 'Strict KYC submitted! You can create your campaign draft while compliance reviews your documents.'
        : 'Standard Advertiser verification completed!',
      advertiserProfile: upRes.rows[0],
    });
  } catch (err) {
    console.error('[submitAdvertiserKyc Error]:', err);
    return res.status(500).json({ success: false, message: 'Failed to submit KYC details.' });
  }
}

// POST /api/ads/campaigns (Create or update draft)
async function saveAdCampaignDraft(req, res) {
  try {
    const userId = resolveUserId(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Please log in first.' });
    }

    const b = req.body || {};
    const campaignId = parseInt(b.id, 10) || null;
    const headline = String(b.headline || '').trim().slice(0, 240);
    const bodyCopy = String(b.bodyCopy || '').trim();

    const policyViolation = validateAdCopyPolicy(headline, bodyCopy);
    if (policyViolation) {
      return res.status(400).json({ success: false, message: policyViolation });
    }

    const category = String(b.advertiserCategory || 'Product Brands').trim();
    const objective = String(b.objective || 'brand_awareness').trim();
    const adFormat = ['native_feed', 'reel_video', 'carousel', 'banner'].includes(b.adFormat)
      ? b.adFormat
      : 'native_feed';
    const ctaLabel = String(b.ctaLabel || 'Learn More').trim().slice(0, 50);
    const whatsappNumber = String(b.whatsappNumber || '').trim();
    let destinationUrl = String(b.destinationUrl || '/promotions').trim();

    if (objective === 'whatsapp_leads' && whatsappNumber && !destinationUrl.startsWith('http')) {
      const digits = whatsappNumber.replace(/\D/g, '');
      destinationUrl = digits ? `https://wa.me/${digits}` : '/promotions';
    } else {
      try {
        destinationUrl = sanitizeTargetUrl(destinationUrl);
      } catch (err) {
        return res.status(400).json({ success: false, message: err.message });
      }
    }

    const pricingModel = ['cpm', 'cpc', 'fixed'].includes(b.pricingModel) ? b.pricingModel : 'fixed';
    const packageId = String(b.packageId || 'starter_boost').trim();
    const pkg = AD_PACKAGES.find((p) => p.id === packageId);
    const totalBudgetInr =
      pricingModel === 'fixed' && pkg
        ? pkg.priceInr
        : Math.max(100, Number(b.totalBudgetInr) || Number(b.dailyBudgetInr) || 499);
    const dailyBudgetInr = Math.max(0, Number(b.dailyBudgetInr) || 0);
    const { estimatedReach, estimatedClicks } = estimateReachAndClicks(
      pricingModel,
      totalBudgetInr,
      packageId
    );

    const mediaUrls = Array.isArray(b.mediaUrls) ? b.mediaUrls : [];
    const normalizedPlacements = (
      Array.isArray(b.placements) && b.placements.length > 0
        ? b.placements
        : ['home_feed', 'promotions_feed']
    ).map((p) => (p === 'services_banner' ? 'services' : p));
    const placements = Array.from(new Set(normalizedPlacements));
    const targetingRoles = Array.isArray(b.targetingRoles) ? b.targetingRoles : [];

    // Ensure an advertiser profile row exists
    const profRes = await db.query('SELECT id FROM advertiser_profiles WHERE user_id = $1 LIMIT 1', [userId]);
    let advertiserProfileId = profRes.rows[0]?.id || null;
    if (!advertiserProfileId) {
      const userRes = await db.query('SELECT name, business_name, company_brand FROM users WHERE id = $1', [userId]);
      const u = userRes.rows[0] || {};
      const insProf = await db.query(
        `INSERT INTO advertiser_profiles (user_id, business_name, category, verification_level, kyc_status)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [
          userId,
          u.business_name || u.company_brand || u.name || 'Fortaa Advertiser',
          category,
          STRICT_KYC_CATEGORIES.has(category) ? 'strict_kyc' : 'standard',
          STRICT_KYC_CATEGORIES.has(category) ? 'pending' : 'approved',
        ]
      );
      advertiserProfileId = insProf.rows[0].id;
    }

    if (campaignId) {
      const upd = await db.query(
        `UPDATE ad_campaigns
         SET objective = $1,
             advertiser_category = $2,
             ad_format = $3,
             headline = $4,
             body_copy = $5,
             cta_label = $6,
             destination_url = $7,
             whatsapp_number = $8,
             media_urls = $9::jsonb,
             targeting_location = $10,
             targeting_roles = $11::jsonb,
             placements = $12::jsonb,
             start_date = $13,
             end_date = $14,
             run_continuous = $15,
             budget_type = $16,
             pricing_model = $17,
             package_id = $18,
             daily_budget_inr = $19,
             total_budget_inr = $20,
             estimated_reach = $21,
             estimated_clicks = $22,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $23 AND user_id = $24
         RETURNING *`,
        [
          objective,
          category,
          adFormat,
          headline || 'Promote Your Brand on Fortaa',
          bodyCopy,
          ctaLabel,
          destinationUrl,
          whatsappNumber,
          JSON.stringify(mediaUrls),
          String(b.targetingLocation || 'Pan-India').trim(),
          JSON.stringify(targetingRoles),
          JSON.stringify(placements),
          String(b.startDate || new Date().toISOString().slice(0, 10)),
          String(b.endDate || ''),
          Boolean(b.runContinuous),
          String(b.budgetType || (pricingModel === 'fixed' ? 'fixed_package' : 'total')),
          pricingModel,
          packageId,
          dailyBudgetInr,
          totalBudgetInr,
          estimatedReach,
          estimatedClicks,
          campaignId,
          userId,
        ]
      );
      if (upd.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Campaign not found.' });
      }
      return res.json({ success: true, campaign: upd.rows[0] });
    }

    const ins = await db.query(
      `INSERT INTO ad_campaigns (
        user_id, advertiser_profile_id, boosted_post_id, objective, advertiser_category, ad_format,
        headline, body_copy, cta_label, destination_url, whatsapp_number, media_urls,
        targeting_location, targeting_roles, placements, start_date, end_date, run_continuous,
        budget_type, pricing_model, package_id, daily_budget_inr, total_budget_inr,
        estimated_reach, estimated_clicks, status
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13,$14::jsonb,$15::jsonb,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,'DRAFT')
      RETURNING *`,
      [
        userId,
        advertiserProfileId,
        parseInt(b.boostedPostId, 10) || null,
        objective,
        category,
        adFormat,
        headline || 'Promote Your Brand on Fortaa',
        bodyCopy,
        ctaLabel,
        destinationUrl,
        whatsappNumber,
        JSON.stringify(mediaUrls),
        String(b.targetingLocation || 'Pan-India').trim(),
        JSON.stringify(targetingRoles),
        JSON.stringify(placements),
        String(b.startDate || new Date().toISOString().slice(0, 10)),
        String(b.endDate || ''),
        Boolean(b.runContinuous),
        String(b.budgetType || (pricingModel === 'fixed' ? 'fixed_package' : 'total')),
        pricingModel,
        packageId,
        dailyBudgetInr,
        totalBudgetInr,
        estimatedReach,
        estimatedClicks,
      ]
    );

    return res.status(201).json({ success: true, campaign: ins.rows[0] });
  } catch (err) {
    console.error('[saveAdCampaignDraft Error]:', err);
    return res.status(500).json({ success: false, message: 'Failed to save ad campaign.' });
  }
}

// POST /api/ads/campaigns/:id/checkout
async function checkoutAdCampaign(req, res) {
  const client = await db.pool.connect();
  try {
    const userId = resolveUserId(req);
    const campaignId = parseInt(req.params.id, 10);
    if (!userId || !campaignId) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const paymentMethod = String(req.body?.paymentMethod || 'wallet').toLowerCase(); // wallet | gateway | sandbox
    const returnUrl = String(req.body?.returnUrl || '').trim();

    await client.query('BEGIN');
    const campRes = await client.query(
      'SELECT * FROM ad_campaigns WHERE id = $1 AND user_id = $2 FOR UPDATE',
      [campaignId, userId]
    );
    if (campRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Campaign not found.' });
    }
    const camp = campRes.rows[0];
    const amountInr = Math.max(1, Number(camp.total_budget_inr) || 499);

    if (paymentMethod === 'wallet') {
      const profRes = await client.query(
        'SELECT id, wallet_balance FROM advertiser_profiles WHERE user_id = $1 FOR UPDATE',
        [userId]
      );
      const balance = Number(profRes.rows[0]?.wallet_balance || 0);
      if (balance < amountInr) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          success: false,
          code: 'INSUFFICIENT_WALLET_BALANCE',
          message: `Insufficient Fortaa Ad Wallet balance (₹${balance.toFixed(2)}). Required: ₹${amountInr.toFixed(2)}.`,
        });
      }

      const nextBalance = Number((balance - amountInr).toFixed(2));
      const invoiceNumber = buildInvoiceNumber();

      await client.query(
        'UPDATE advertiser_profiles SET wallet_balance = $1, updated_at = NOW() WHERE user_id = $2',
        [nextBalance, userId]
      );
      await client.query(
        `INSERT INTO ad_wallet_transactions (
          user_id, campaign_id, tx_type, amount_inr, balance_after, invoice_number, note
        ) VALUES ($1, $2, 'campaign_debit', $3, $4, $5, $6)`,
        [
          userId,
          campaignId,
          amountInr,
          nextBalance,
          invoiceNumber,
          `Ad Campaign Payment: ${camp.headline}`,
        ]
      );
      const updCamp = await client.query(
        `UPDATE ad_campaigns
         SET status = 'PENDING_REVIEW',
             payment_method = 'wallet',
             payment_status = 'paid',
             invoice_number = $1,
             updated_at = NOW()
         WHERE id = $2
         RETURNING *`,
        [invoiceNumber, campaignId]
      );

      await client.query('COMMIT');
      return res.json({
        success: true,
        paidVia: 'wallet',
        invoiceNumber,
        walletBalance: nextBalance,
        campaign: updCamp.rows[0],
        message: 'Payment deducted from Fortaa Ad Wallet! Campaign is now pending admin review.',
      });
    }

    // Razorpay Gateway checkout (or local sandbox test confirmation when Razorpay checkout is disabled)
    const cfg = getRazorpayConfig();
    if (!cfg.checkoutEnabled || paymentMethod === 'sandbox') {
      const invoiceNumber = buildInvoiceNumber();
      await client.query(
        `INSERT INTO ad_wallet_transactions (
          user_id, campaign_id, tx_type, amount_inr, balance_after, gateway_ref, invoice_number, note
        ) VALUES ($1, $2, 'direct_checkout', $3, (SELECT COALESCE(wallet_balance,0) FROM advertiser_profiles WHERE user_id=$1), $4, $5, $6)`,
        [
          userId,
          campaignId,
          amountInr,
          `TEST_${Date.now()}`,
          invoiceNumber,
          `Test Checkout for Campaign: ${camp.headline}`,
        ]
      );
      const updCamp = await client.query(
        `UPDATE ad_campaigns
         SET status = 'PENDING_REVIEW',
             payment_method = 'gateway_test',
             payment_status = 'paid',
             invoice_number = $1,
             updated_at = NOW()
         WHERE id = $2
         RETURNING *`,
        [invoiceNumber, campaignId]
      );
      await client.query('COMMIT');
      return res.json({
        success: true,
        paidVia: 'sandbox',
        invoiceNumber,
        campaign: updCamp.rows[0],
        message: 'Payment verified (Test Mode). Campaign submitted for Admin Review!',
      });
    }

    const amountPaise = Math.max(100, Math.round(amountInr * 100));
    const orderUid = `ord_${crypto.randomBytes(10).toString('hex')}`;
    const receipt = `ft_ad_${Date.now()}`;
    const rzpOrder = await createRazorpayOrder({
      amountPaise,
      currency: 'INR',
      receipt,
      notes: { entityType: 'ad_campaign', campaignId: String(campaignId), orderUid },
    });

    await client.query(
      `INSERT INTO payment_orders (
        order_uid, user_id, entity_type, entity_id, amount_paise, amount_inr,
        currency, gateway, razorpay_order_id, status, receipt, return_url, metadata
      ) VALUES ($1,$2,'ad_campaign',$3,$4,$5,'INR','razorpay',$6,'created',$7,$8,$9)`,
      [
        orderUid,
        userId,
        campaignId,
        amountPaise,
        amountInr,
        rzpOrder.id,
        receipt,
        returnUrl || null,
        JSON.stringify({ campaignId, displayTitle: camp.headline }),
      ]
    );
    await client.query(
      `UPDATE ad_campaigns SET status = 'PENDING_PAYMENT', payment_method = 'razorpay', updated_at = NOW() WHERE id = $1`,
      [campaignId]
    );
    await client.query('COMMIT');

    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
    const host = String(req.headers['x-forwarded-host'] || req.get('host') || 'fortaa.com').split(',')[0].trim();
    return res.status(201).json({
      success: true,
      paidVia: 'razorpay_order',
      keyId: cfg.keyId,
      orderUid,
      razorpayOrderId: rzpOrder.id,
      amountPaise,
      amountInr,
      currency: 'INR',
      checkoutUrl: `${proto}://${host}/api/payments/checkout/${orderUid}`,
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('[checkoutAdCampaign Error]:', err);
    return res.status(500).json({ success: false, message: 'Checkout failed.' });
  } finally {
    client.release();
  }
}

// POST /api/ads/wallet/topup
async function topUpAdWallet(req, res) {
  const client = await db.pool.connect();
  try {
    const userId = resolveUserId(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Please log in first.' });
    }
    const amountInr = Math.max(100, Math.min(200000, Number(req.body?.amountInr) || 1000));
    const returnUrl = String(req.body?.returnUrl || '').trim();

    await client.query('BEGIN');
    const userRes = await client.query('SELECT name, business_name, company_brand FROM users WHERE id = $1', [userId]);
    const u = userRes.rows[0] || {};
    await client.query(
      `INSERT INTO advertiser_profiles (user_id, business_name, category)
       VALUES ($1, $2, 'Product Brands')
       ON CONFLICT (user_id) DO NOTHING`,
      [userId, u.business_name || u.company_brand || u.name || 'Fortaa Advertiser']
    );

    const cfg = getRazorpayConfig();
    if (!cfg.checkoutEnabled || req.body?.mode === 'sandbox') {
      const profUpd = await client.query(
        `UPDATE advertiser_profiles
         SET wallet_balance = COALESCE(wallet_balance, 0) + $1, updated_at = NOW()
         WHERE user_id = $2
         RETURNING wallet_balance`,
        [amountInr, userId]
      );
      const nextBalance = Number(profUpd.rows[0]?.wallet_balance || amountInr);
      const invoiceNumber = buildInvoiceNumber();
      await client.query(
        `INSERT INTO ad_wallet_transactions (
          user_id, tx_type, amount_inr, balance_after, gateway_ref, invoice_number, note
        ) VALUES ($1, 'wallet_topup', $2, $3, $4, $5, $6)`,
        [userId, amountInr, nextBalance, `TOPUP_${Date.now()}`, invoiceNumber, 'Fortaa Ad Wallet Top-Up (Test Mode)']
      );
      await client.query('COMMIT');
      return res.json({
        success: true,
        credited: true,
        walletBalance: nextBalance,
        invoiceNumber,
        message: `₹${amountInr} added to Fortaa Ad Wallet!`,
      });
    }

    const amountPaise = Math.round(amountInr * 100);
    const orderUid = `ord_${crypto.randomBytes(10).toString('hex')}`;
    const receipt = `ft_wal_${Date.now()}`;
    const rzpOrder = await createRazorpayOrder({
      amountPaise,
      currency: 'INR',
      receipt,
      notes: { entityType: 'ad_wallet_topup', userId: String(userId), orderUid },
    });
    await client.query(
      `INSERT INTO payment_orders (
        order_uid, user_id, entity_type, amount_paise, amount_inr, currency,
        gateway, razorpay_order_id, status, receipt, return_url, metadata
      ) VALUES ($1,$2,'ad_wallet_topup',$3,$4,'INR','razorpay',$5,'created',$6,$7,$8)`,
      [
        orderUid,
        userId,
        amountPaise,
        amountInr,
        rzpOrder.id,
        receipt,
        returnUrl || null,
        JSON.stringify({ userId, displayTitle: `Fortaa Ad Wallet Top-Up (₹${amountInr})` }),
      ]
    );
    await client.query('COMMIT');

    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
    const host = String(req.headers['x-forwarded-host'] || req.get('host') || 'fortaa.com').split(',')[0].trim();
    return res.status(201).json({
      success: true,
      credited: false,
      keyId: cfg.keyId,
      orderUid,
      razorpayOrderId: rzpOrder.id,
      amountPaise,
      amountInr,
      currency: 'INR',
      checkoutUrl: `${proto}://${host}/api/payments/checkout/${orderUid}`,
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('[topUpAdWallet Error]:', err);
    return res.status(500).json({ success: false, message: 'Failed to top up wallet.' });
  } finally {
    client.release();
  }
}

// PATCH /api/ads/campaigns/:id/control
async function controlAdCampaign(req, res) {
  try {
    const userId = resolveUserId(req);
    const campaignId = parseInt(req.params.id, 10);
    const action = String(req.body?.action || '').toLowerCase();
    if (!userId || !campaignId) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const campRes = await db.query('SELECT * FROM ad_campaigns WHERE id = $1 AND user_id = $2', [campaignId, userId]);
    if (campRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Campaign not found.' });
    }
    const camp = campRes.rows[0];

    if (action === 'pause' && camp.status === 'ACTIVE') {
      await db.query(`UPDATE ad_campaigns SET status = 'PAUSED', updated_at = NOW() WHERE id = $1`, [campaignId]);
      if (camp.sponsored_campaign_id) {
        await db.query(`UPDATE sponsored_campaigns SET is_active = FALSE WHERE id = $1`, [camp.sponsored_campaign_id]);
      }
      return res.json({ success: true, status: 'PAUSED' });
    }

    if (action === 'resume' && camp.status === 'PAUSED') {
      await db.query(`UPDATE ad_campaigns SET status = 'ACTIVE', updated_at = NOW() WHERE id = $1`, [campaignId]);
      if (camp.sponsored_campaign_id) {
        await db.query(`UPDATE sponsored_campaigns SET is_active = TRUE WHERE id = $1`, [camp.sponsored_campaign_id]);
      }
      return res.json({ success: true, status: 'ACTIVE' });
    }

    if (action === 'resubmit' && camp.status === 'REJECTED') {
      const headline = String(req.body?.headline || camp.headline).trim();
      const bodyCopy = String(req.body?.bodyCopy || camp.body_copy).trim();
      const violation = validateAdCopyPolicy(headline, bodyCopy);
      if (violation) {
        return res.status(400).json({ success: false, message: violation });
      }
      const nextStatus = camp.payment_status === 'paid' ? 'PENDING_REVIEW' : 'DRAFT';
      const upd = await db.query(
        `UPDATE ad_campaigns
         SET headline = $1, body_copy = $2, rejection_reason = '', status = $3, updated_at = NOW()
         WHERE id = $4 RETURNING *`,
        [headline, bodyCopy, nextStatus, campaignId]
      );
      return res.json({ success: true, campaign: upd.rows[0] });
    }

    if (action === 'duplicate') {
      const dup = await db.query(
        `INSERT INTO ad_campaigns (
          user_id, advertiser_profile_id, objective, advertiser_category, ad_format,
          headline, body_copy, cta_label, destination_url, whatsapp_number, media_urls,
          targeting_location, targeting_roles, placements, start_date, end_date, run_continuous,
          budget_type, pricing_model, package_id, daily_budget_inr, total_budget_inr,
          estimated_reach, estimated_clicks, status
        )
        SELECT user_id, advertiser_profile_id, objective, advertiser_category, ad_format,
               headline || ' (Copy)', body_copy, cta_label, destination_url, whatsapp_number, media_urls,
               targeting_location, targeting_roles, placements, start_date, end_date, run_continuous,
               budget_type, pricing_model, package_id, daily_budget_inr, total_budget_inr,
               estimated_reach, estimated_clicks, 'DRAFT'
        FROM ad_campaigns WHERE id = $1
        RETURNING *`,
        [campaignId]
      );
      return res.status(201).json({ success: true, campaign: dup.rows[0] });
    }

    return res.status(400).json({ success: false, message: 'Unsupported action for current campaign status.' });
  } catch (err) {
    console.error('[controlAdCampaign Error]:', err);
    return res.status(500).json({ success: false, message: 'Failed to update campaign.' });
  }
}

// GET /api/ads/feed?placement=home_feed|reels|promotions_feed|banner
async function getPublicAdFeed(req, res) {
  try {
    const placement = String(req.query?.placement || 'home_feed').toLowerCase();
    const resRows = await db.query(
      `SELECT ac.*, ap.business_name
       FROM ad_campaigns ac
       LEFT JOIN advertiser_profiles ap ON ap.id = ac.advertiser_profile_id
       WHERE ac.status = 'ACTIVE'
         AND (ac.total_budget_inr <= 0 OR ac.spent_amount_inr < ac.total_budget_inr)
       ORDER BY ac.created_at DESC
       LIMIT 20`
    );

    const filtered = (resRows.rows || []).filter((c) => {
      const places = Array.isArray(c.placements) ? c.placements : ['home_feed'];
      if (placement === 'all') return true;
      return places.includes(placement) || (placement === 'reels' && c.ad_format === 'reel_video');
    });

    return res.json({ success: true, ads: filtered });
  } catch (err) {
    console.error('[getPublicAdFeed Error]:', err);
    return res.json({ success: true, ads: [] });
  }
}

// POST /api/ads/events/track
async function trackSelfServeAdEvent(req, res) {
  try {
    const eventType = String(req.body?.eventType || '').toLowerCase();
    const campaignId = parseInt(req.body?.campaignId, 10) || null;
    const placement = String(req.body?.placement || 'home_feed');
    const platform = String(req.body?.platform || 'web');
    const userId = resolveUserId(req);

    if (!['impression', 'click'].includes(eventType) || !campaignId) {
      return res.status(400).json({ success: false, message: 'Valid eventType and campaignId required.' });
    }

    const col = eventType === 'click' ? 'clicks_count' : 'impressions_count';
    const campRes = await db.query(
      `UPDATE ad_campaigns
       SET ${col} = COALESCE(${col}, 0) + 1,
           spent_amount_inr = CASE
             WHEN pricing_model = 'cpc' AND $2 = 'click' THEN LEAST(total_budget_inr, COALESCE(spent_amount_inr, 0) + ${PRICING_RATES.cpcInr})
             WHEN pricing_model = 'cpm' AND $2 = 'impression' THEN LEAST(total_budget_inr, COALESCE(spent_amount_inr, 0) + ${PRICING_RATES.cpmInr / 1000})
             ELSE spent_amount_inr
           END,
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, pricing_model, spent_amount_inr, total_budget_inr, sponsored_campaign_id`,
      [campaignId, eventType]
    );

    if (campRes.rows.length > 0) {
      const row = campRes.rows[0];
      const deltaSpend =
        row.pricing_model === 'cpc' && eventType === 'click'
          ? PRICING_RATES.cpcInr
          : row.pricing_model === 'cpm' && eventType === 'impression'
          ? PRICING_RATES.cpmInr / 1000
          : 0;

      await db.query(
        `INSERT INTO ad_analytics_daily (campaign_id, stat_date, impressions, clicks, spend_inr)
         VALUES ($1, CURRENT_DATE, $2, $3, $4)
         ON CONFLICT (campaign_id, stat_date)
         DO UPDATE SET
           impressions = ad_analytics_daily.impressions + EXCLUDED.impressions,
           clicks = ad_analytics_daily.clicks + EXCLUDED.clicks,
           spend_inr = ad_analytics_daily.spend_inr + EXCLUDED.spend_inr`,
        [campaignId, eventType === 'impression' ? 1 : 0, eventType === 'click' ? 1 : 0, deltaSpend]
      );

      if (row.pricing_model !== 'fixed' && Number(row.spent_amount_inr) >= Number(row.total_budget_inr)) {
        await db.query(`UPDATE ad_campaigns SET status = 'COMPLETED' WHERE id = $1`, [campaignId]);
        if (row.sponsored_campaign_id) {
          await db.query(`UPDATE sponsored_campaigns SET is_active = FALSE WHERE id = $1`, [
            row.sponsored_campaign_id,
          ]);
        }
      }

      await db.query(
        `INSERT INTO ad_events (user_id, campaign_id, event_type, source, placement, platform)
         VALUES ($1, $2, $3, 'sponsored', $4, $5)`,
        [userId, row.sponsored_campaign_id || null, eventType, placement, platform]
      );
    }

    return res.json({ success: true });
  } catch (err) {
    console.error('[trackSelfServeAdEvent Error]:', err);
    return res.json({ success: false });
  }
}

// GET /api/ads/admin/self-serve
async function getAdminSelfServeOverview(req, res) {
  try {
    if (!isAdminAuthorized(req)) {
      return res.status(403).json({ success: false, message: 'Admin authorization required.' });
    }

    const [campaignsRes, kycRes, revenueRes] = await Promise.all([
      db.query(
        `SELECT ac.*, u.name AS owner_name, u.email AS owner_email,
                ap.business_name, ap.kyc_status, ap.verification_level, ap.gst_or_reg_number, ap.doc_proof_url
         FROM ad_campaigns ac
         JOIN users u ON u.id = ac.user_id
         LEFT JOIN advertiser_profiles ap ON ap.id = ac.advertiser_profile_id
         ORDER BY
           CASE ac.status
             WHEN 'PENDING_REVIEW' THEN 1
             WHEN 'ACTIVE' THEN 2
             WHEN 'PAUSED' THEN 3
             ELSE 4
           END,
           ac.created_at DESC`
      ),
      db.query(
        `SELECT ap.*, u.name AS owner_name, u.email AS owner_email
         FROM advertiser_profiles ap
         JOIN users u ON u.id = ap.user_id
         ORDER BY CASE WHEN ap.kyc_status = 'pending' THEN 1 ELSE 2 END, ap.updated_at DESC`
      ),
      db.query(
        `SELECT COALESCE(SUM(CASE WHEN tx_type IN ('campaign_debit','direct_checkout') THEN amount_inr ELSE 0 END), 0)::numeric AS gross_ad_revenue,
                COALESCE(SUM(CASE WHEN tx_type = 'campaign_refund' THEN amount_inr ELSE 0 END), 0)::numeric AS total_refunds
         FROM ad_wallet_transactions`
      ),
    ]);

    return res.json({
      success: true,
      campaigns: campaignsRes.rows || [],
      advertiserProfiles: kycRes.rows || [],
      metrics: revenueRes.rows[0] || { gross_ad_revenue: 0, total_refunds: 0 },
    });
  } catch (err) {
    console.error('[getAdminSelfServeOverview Error]:', err);
    return res.status(500).json({ success: false, message: 'Failed to load self-serve queue.' });
  }
}

// PATCH /api/ads/admin/self-serve/:id/moderate
async function moderateSelfServeCampaign(req, res) {
  const client = await db.pool.connect();
  try {
    if (!isAdminAuthorized(req)) {
      return res.status(403).json({ success: false, message: 'Admin authorization required.' });
    }
    const campaignId = parseInt(req.params.id, 10);
    const action = String(req.body?.action || '').toUpperCase(); // APPROVED | REJECTED | PAUSED
    const reason = String(req.body?.reason || '').trim();

    if (!['APPROVED', 'REJECTED', 'PAUSED'].includes(action)) {
      return res.status(400).json({ success: false, message: 'Invalid moderation action.' });
    }
    if (action === 'REJECTED' && !reason) {
      return res.status(400).json({ success: false, message: 'Rejection reason is mandatory.' });
    }

    await client.query('BEGIN');
    const campRes = await client.query(
      `SELECT ac.*, ap.business_name, u.name AS owner_name, u.avatar_url AS owner_avatar
       FROM ad_campaigns ac
       JOIN users u ON u.id = ac.user_id
       LEFT JOIN advertiser_profiles ap ON ap.id = ac.advertiser_profile_id
       WHERE ac.id = $1 FOR UPDATE OF ac`,
      [campaignId]
    );
    if (campRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Campaign not found.' });
    }
    const camp = campRes.rows[0];

    if (action === 'APPROVED') {
      const mediaArr = Array.isArray(camp.media_urls) ? camp.media_urls : [];
      const primaryMedia = mediaArr[0]?.url || mediaArr[0] || '';
      const isVideo = camp.ad_format === 'reel_video' || /\.(mp4|mov|webm)$/i.test(String(primaryMedia));
      const places = (Array.isArray(camp.placements) && camp.placements.length > 0
        ? camp.placements
        : ['home_feed']
      ).map((p) => (p === 'services_banner' ? 'services' : p));
      const mappedPlacement =
        places.length > 1 ||
        camp.ad_format === 'reel_video' ||
        places.includes('reels') ||
        places.includes('promotions_feed') ||
        places.includes('services')
          ? 'both'
          : 'feed';

      let sponsoredId = camp.sponsored_campaign_id;
      if (sponsoredId) {
        await client.query(
          `UPDATE sponsored_campaigns
           SET title = $1, headline = $2, description = $3, advertiser_name = $4,
               media_url = $5, media_type = $6, cta_text = $7, target_url = $8,
               placement = $9, is_active = TRUE, ad_format = $10, carousel_items = $11::jsonb,
               placements = $12::jsonb
           WHERE id = $13`,
          [
            camp.headline,
            camp.headline,
            camp.body_copy,
            camp.business_name || camp.owner_name || 'Fortaa Partner',
            primaryMedia,
            isVideo ? 'video' : 'image',
            camp.cta_label || 'Learn More',
            camp.destination_url || '/promotions',
            mappedPlacement,
            camp.ad_format || 'native_feed',
            JSON.stringify(mediaArr),
            JSON.stringify(places),
            sponsoredId,
          ]
        );
      } else {
        const spIns = await client.query(
          `INSERT INTO sponsored_campaigns (
            title, headline, description, advertiser_name, advertiser_badge,
            advertiser_avatar_url, media_url, media_type, cta_text, target_url,
            placement, platform, priority, is_active, ad_format, carousel_items, placements, source_campaign_id
          ) VALUES ($1,$2,$3,$4,'Sponsored',$5,$6,$7,$8,$9,$10,'all',25,TRUE,$11,$12::jsonb,$13::jsonb,$14)
          RETURNING id`,
          [
            camp.headline,
            camp.headline,
            camp.body_copy,
            camp.business_name || camp.owner_name || 'Fortaa Partner',
            camp.owner_avatar || null,
            primaryMedia,
            isVideo ? 'video' : 'image',
            camp.cta_label || 'Learn More',
            camp.destination_url || '/promotions',
            mappedPlacement,
            camp.ad_format || 'native_feed',
            JSON.stringify(mediaArr),
            JSON.stringify(places),
            camp.id,
          ]
        );
        sponsoredId = spIns.rows[0].id;
      }

      await client.query(
        `UPDATE ad_campaigns
         SET status = 'ACTIVE', sponsored_campaign_id = $1, rejection_reason = '', updated_at = NOW()
         WHERE id = $2`,
        [sponsoredId, campaignId]
      );

      await createUserNotification({
        userId: camp.user_id,
        actorId: null,
        actorName: 'Fortaa Ads Team',
        type: 'ad_approved',
        message: `approved your Ad Campaign "${camp.headline}" — it is now LIVE!`,
        refId: campaignId,
      });
    } else if (action === 'REJECTED') {
      await client.query(
        `UPDATE ad_campaigns
         SET status = 'REJECTED', rejection_reason = $1, updated_at = NOW()
         WHERE id = $2`,
        [reason, campaignId]
      );
      if (camp.sponsored_campaign_id) {
        await client.query('UPDATE sponsored_campaigns SET is_active = FALSE WHERE id = $1', [
          camp.sponsored_campaign_id,
        ]);
      }

      // Automatic credit refund back to Fortaa Ad Wallet if campaign was paid & not yet refunded
      if (camp.payment_status === 'paid' && camp.status !== 'REJECTED') {
        const refundAmt = Math.max(0, Number(camp.total_budget_inr || 0) - Number(camp.spent_amount_inr || 0));
        if (refundAmt > 0) {
          const walUpd = await client.query(
            `UPDATE advertiser_profiles
             SET wallet_balance = COALESCE(wallet_balance, 0) + $1, updated_at = NOW()
             WHERE user_id = $2
             RETURNING wallet_balance`,
            [refundAmt, camp.user_id]
          );
          await client.query(
            `INSERT INTO ad_wallet_transactions (
              user_id, campaign_id, tx_type, amount_inr, balance_after, note
            ) VALUES ($1, $2, 'campaign_refund', $3, $4, $5)`,
            [
              camp.user_id,
              campaignId,
              refundAmt,
              Number(walUpd.rows[0]?.wallet_balance || refundAmt),
              `Auto-refund for rejected campaign: ${reason}`,
            ]
          );
        }
      }

      await createUserNotification({
        userId: camp.user_id,
        actorId: null,
        actorName: 'Fortaa Ads Compliance',
        type: 'ad_rejected',
        message: `rejected your Ad "${camp.headline}": ${reason} (Budget credited to Ad Wallet)`,
        refId: campaignId,
      });
    } else if (action === 'PAUSED') {
      await client.query(
        `UPDATE ad_campaigns SET status = 'PAUSED', rejection_reason = $1, updated_at = NOW() WHERE id = $2`,
        [reason || 'Paused by Admin Compliance', campaignId]
      );
      if (camp.sponsored_campaign_id) {
        await client.query('UPDATE sponsored_campaigns SET is_active = FALSE WHERE id = $1', [
          camp.sponsored_campaign_id,
        ]);
      }
    }

    await client.query(
      `INSERT INTO ad_moderation_logs (campaign_id, action, reason) VALUES ($1, $2, $3)`,
      [campaignId, action, reason]
    );

    await client.query('COMMIT');
    return res.json({ success: true, action, campaignId });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('[moderateSelfServeCampaign Error]:', err);
    return res.status(500).json({ success: false, message: 'Failed to moderate campaign.' });
  } finally {
    client.release();
  }
}

// PATCH /api/ads/admin/kyc/:profileId/moderate
async function moderateAdvertiserKyc(req, res) {
  try {
    if (!isAdminAuthorized(req)) {
      return res.status(403).json({ success: false, message: 'Admin authorization required.' });
    }
    const profileId = parseInt(req.params.profileId, 10);
    const status = String(req.body?.kycStatus || '').toLowerCase();
    const note = String(req.body?.reviewNote || '').trim();
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ success: false, message: 'kycStatus must be approved or rejected.' });
    }
    const upd = await db.query(
      `UPDATE advertiser_profiles
       SET kyc_status = $1, review_note = $2, updated_at = NOW()
       WHERE id = $3 RETURNING *`,
      [status, note, profileId]
    );
    if (upd.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Advertiser profile not found.' });
    }
    return res.json({ success: true, advertiserProfile: upd.rows[0] });
  } catch (err) {
    console.error('[moderateAdvertiserKyc Error]:', err);
    return res.status(500).json({ success: false, message: 'Failed to update KYC status.' });
  }
}

module.exports = {
  getAdPackagesAndMeta,
  getMyAdvertiserOverview,
  submitAdvertiserKyc,
  saveAdCampaignDraft,
  checkoutAdCampaign,
  topUpAdWallet,
  controlAdCampaign,
  getPublicAdFeed,
  trackSelfServeAdEvent,
  getAdminSelfServeOverview,
  moderateSelfServeCampaign,
  moderateAdvertiserKyc,
};
