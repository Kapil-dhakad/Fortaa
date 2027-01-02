const jwt = require('jsonwebtoken');
const db = require('../db/db');
const {
  SAMPLE_ANDROID_APP_ID,
  SAMPLE_IOS_APP_ID,
  DEFAULT_AD_CONFIG,
  DEFAULT_FALLBACK_CAMPAIGNS,
  clampInt,
  cleanAdString,
  sanitizeTargetUrl,
  extractPublisherId,
  formatAdConfigRow,
  getAdSettings,
  getActiveCampaigns,
} = require('../services/ads.service');

const VALID_STORY_MODES = ['native_slide', 'interstitial', 'hybrid'];
const VALID_PLACEMENTS = ['feed', 'story', 'both', 'reels', 'banner', 'services', 'promotions_feed'];
const VALID_PLATFORMS = ['all', 'web', 'mobile'];
const VALID_MEDIA_TYPES = ['image', 'video'];
const VALID_EVENT_TYPES = ['impression', 'click'];
const VALID_SOURCES = ['adsense', 'admob', 'sponsored'];
const VALID_EVENT_PLACEMENTS = ['feed', 'story', 'sidebar', 'banner', 'reels', 'services', 'promotions_feed'];
const VALID_EVENT_PLATFORMS = ['web', 'android', 'ios'];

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

function resolveOptionalUserId(req) {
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
      // Ignore expired/invalid token for public tracking fallback
    }
  }

  const parsed = parseInt(req.body?.userId || req.query?.userId, 10);
  return parsed > 0 ? parsed : null;
}

/**
 * GET /api/ads/config?platform=web|android|ios
 * Returns active global AdMob / AdSense configuration & active Sponsored campaigns.
 */
async function getPublicAdConfig(req, res) {
  try {
    const platform = String(req.query?.platform || 'all').toLowerCase();
    const config = await getAdSettings();
    const campaigns = await getActiveCampaigns(platform);

    return res.status(200).json({
      success: true,
      config,
      campaigns,
    });
  } catch (err) {
    console.error('[getPublicAdConfig Error]:', err);
    return res.status(200).json({
      success: true,
      config: DEFAULT_AD_CONFIG,
      campaigns: DEFAULT_FALLBACK_CAMPAIGNS,
    });
  }
}

/**
 * POST /api/ads/track
 * Lightweight impression & click tracker for Feed / Story / Sidebar ads.
 */
async function trackAdEvent(req, res) {
  try {
    const eventType = String(req.body?.eventType || '').toLowerCase();
    const source = String(req.body?.source || '').toLowerCase();
    const placement = String(req.body?.placement || '').toLowerCase();
    const platform = String(req.body?.platform || 'web').toLowerCase();
    const rawCampaignId = parseInt(req.body?.campaignId, 10);
    const campaignId = rawCampaignId > 0 ? rawCampaignId : null;

    if (!VALID_EVENT_TYPES.includes(eventType)) {
      return res.status(400).json({ success: false, message: 'Invalid ad eventType' });
    }
    if (!VALID_SOURCES.includes(source)) {
      return res.status(400).json({ success: false, message: 'Invalid ad source' });
    }
    if (!VALID_EVENT_PLACEMENTS.includes(placement)) {
      return res.status(400).json({ success: false, message: 'Invalid ad placement' });
    }

    const safePlatform = VALID_EVENT_PLATFORMS.includes(platform) ? platform : 'web';
    const userId = resolveOptionalUserId(req);

    if (!db.isDBConnected()) {
      return res.status(200).json({ success: true, tracked: false });
    }

    let validCampaignId = null;
    if (campaignId) {
      const counterCol = eventType === 'click' ? 'clicks_count' : 'impressions_count';
      const campRes = await db.query(
        `UPDATE sponsored_campaigns
         SET ${counterCol} = COALESCE(${counterCol}, 0) + 1
         WHERE id = $1
         RETURNING id`,
        [campaignId]
      );
      if (campRes.rows.length > 0) {
        validCampaignId = campRes.rows[0].id;
      }
    }

    let safeUserId = null;
    if (userId) {
      const uRes = await db.query('SELECT id FROM users WHERE id = $1 LIMIT 1', [userId]);
      if (uRes.rows.length > 0) safeUserId = uRes.rows[0].id;
    }

    await db.query(
      `INSERT INTO ad_events (user_id, campaign_id, event_type, source, placement, platform)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [safeUserId, validCampaignId, eventType, source, placement, safePlatform]
    );

    return res.status(200).json({ success: true, tracked: true });
  } catch (err) {
    console.error('[trackAdEvent Error]:', err);
    return res.status(200).json({ success: true, tracked: false });
  }
}

/**
 * GET /ads.txt (Google AdSense authorized digital sellers verification)
 */
async function getAdsTxt(req, res) {
  try {
    const config = await getAdSettings();
    const pubIds = new Set();
    const webPub = extractPublisherId(config.adsenseClientId);
    if (webPub) pubIds.add(webPub);

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');

    if (pubIds.size === 0) {
      return res
        .status(200)
        .send('# Fortaa ads.txt - Configure AdSense Publisher ID (ca-pub-...) in Admin Panel > Ad Monetization\n');
    }

    const lines = Array.from(pubIds).map(
      (pubId) => `google.com, ${pubId}, DIRECT, f08c47fec0942fa0`
    );
    return res.status(200).send(`${lines.join('\n')}\n`);
  } catch {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.status(200).send('# Fortaa ads.txt\n');
  }
}

/**
 * GET /app-ads.txt (Google AdMob authorized digital sellers verification)
 */
async function getAppAdsTxt(req, res) {
  try {
    const config = await getAdSettings();
    const pubIds = new Set();
    [
      config.admobAndroidAppId,
      config.admobAndroidFeedUnitId,
      config.admobAndroidStoryUnitId,
      config.admobAndroidInterstitialUnitId,
      config.admobIosAppId,
      config.admobIosFeedUnitId,
      config.admobIosStoryUnitId,
      config.admobIosInterstitialUnitId,
      config.adsenseClientId,
    ].forEach((val) => {
      const pubId = extractPublisherId(val);
      if (pubId) pubIds.add(pubId);
    });

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');

    if (pubIds.size === 0) {
      return res
        .status(200)
        .send('# Fortaa app-ads.txt - Configure production AdMob App ID in Admin Panel > Ad Monetization\n');
    }

    const lines = Array.from(pubIds).map(
      (pubId) => `google.com, ${pubId}, DIRECT, f08c47fec0942fa0`
    );
    return res.status(200).send(`${lines.join('\n')}\n`);
  } catch {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.status(200).send('# Fortaa app-ads.txt\n');
  }
}

/**
 * GET /api/ads/admin/overview
 */
async function getAdminAdsOverview(req, res) {
  try {
    if (!isAdminAuthorized(req)) {
      return res.status(403).json({ success: false, message: 'Admin authorization required' });
    }

    const config = await getAdSettings();
    if (!db.isDBConnected()) {
      return res.status(200).json({
        success: true,
        config,
        campaigns: DEFAULT_FALLBACK_CAMPAIGNS,
        analytics: {
          totalImpressions: 0,
          totalClicks: 0,
          ctrPercent: 0,
          byPlacement: [],
          bySource: [],
          last7DaysImpressions: 0,
        },
      });
    }

    const [campaignsRes, totalsRes, byPlacementRes, bySourceRes] = await Promise.all([
      db.query(`SELECT * FROM sponsored_campaigns ORDER BY priority DESC, created_at DESC`),
      db.query(`
        SELECT
          COUNT(*) FILTER (WHERE event_type = 'impression')::int AS total_impressions,
          COUNT(*) FILTER (WHERE event_type = 'click')::int AS total_clicks,
          COUNT(*) FILTER (WHERE event_type = 'impression' AND created_at >= NOW() - INTERVAL '7 days')::int AS last_7_days_impressions
        FROM ad_events
      `),
      db.query(`
        SELECT
          placement,
          COUNT(*) FILTER (WHERE event_type = 'impression')::int AS impressions,
          COUNT(*) FILTER (WHERE event_type = 'click')::int AS clicks
        FROM ad_events
        GROUP BY placement
        ORDER BY impressions DESC
      `),
      db.query(`
        SELECT
          source,
          COUNT(*) FILTER (WHERE event_type = 'impression')::int AS impressions,
          COUNT(*) FILTER (WHERE event_type = 'click')::int AS clicks
        FROM ad_events
        GROUP BY source
        ORDER BY impressions DESC
      `),
    ]);

    const t = totalsRes.rows[0] || {
      total_impressions: 0,
      total_clicks: 0,
      last_7_days_impressions: 0,
    };
    const ctrPercent =
      t.total_impressions > 0
        ? Number(((t.total_clicks / t.total_impressions) * 100).toFixed(2))
        : 0;

    return res.status(200).json({
      success: true,
      config,
      campaigns: campaignsRes.rows || [],
      analytics: {
        totalImpressions: t.total_impressions,
        totalClicks: t.total_clicks,
        ctrPercent,
        last7DaysImpressions: t.last_7_days_impressions,
        byPlacement: byPlacementRes.rows || [],
        bySource: bySourceRes.rows || [],
      },
    });
  } catch (err) {
    console.error('[getAdminAdsOverview Error]:', err);
    return res.status(500).json({ success: false, message: 'Failed to load Ad Monetization overview' });
  }
}

/**
 * PUT /api/ads/admin/config
 */
async function updateAdminAdConfig(req, res) {
  try {
    if (!isAdminAuthorized(req)) {
      return res.status(403).json({ success: false, message: 'Admin authorization required' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    const body = req.body || {};
    const adsEnabled = body.adsEnabled !== false;
    const testMode = body.testMode !== false;
    const webAdsEnabled = body.webAdsEnabled !== false;
    const mobileAdsEnabled = body.mobileAdsEnabled !== false;
    const feedAdInterval = clampInt(body.feedAdInterval, 2, 30, 6);
    const storyAdInterval = clampInt(body.storyAdInterval, 1, 20, 3);
    const storyAdCooldownSec = clampInt(body.storyAdCooldownSec, 10, 600, 60);
    const storyAdMode = VALID_STORY_MODES.includes(body.storyAdMode) ? body.storyAdMode : 'hybrid';

    const adsenseClientId = cleanAdString(body.adsenseClientId, 120);
    if (adsenseClientId && !/^ca-pub-\d{10,20}$/i.test(adsenseClientId)) {
      return res.status(400).json({
        success: false,
        message: 'AdSense Client ID must look like ca-pub-1234567890123456',
      });
    }

    const adsenseFeedSlotId = cleanAdString(body.adsenseFeedSlotId, 120);
    const adsenseFeedLayoutKey = cleanAdString(body.adsenseFeedLayoutKey, 120);
    const adsenseSidebarSlotId = cleanAdString(body.adsenseSidebarSlotId, 120);

    const admobAndroidAppId = cleanAdString(body.admobAndroidAppId, 140) || SAMPLE_ANDROID_APP_ID;
    const admobAndroidFeedUnitId = cleanAdString(body.admobAndroidFeedUnitId, 140);
    const admobAndroidStoryUnitId = cleanAdString(body.admobAndroidStoryUnitId, 140);
    const admobAndroidInterstitialUnitId = cleanAdString(body.admobAndroidInterstitialUnitId, 140);

    const admobIosAppId = cleanAdString(body.admobIosAppId, 140) || SAMPLE_IOS_APP_ID;
    const admobIosFeedUnitId = cleanAdString(body.admobIosFeedUnitId, 140);
    const admobIosStoryUnitId = cleanAdString(body.admobIosStoryUnitId, 140);
    const admobIosInterstitialUnitId = cleanAdString(body.admobIosInterstitialUnitId, 140);

    const upsertRes = await db.query(
      `INSERT INTO ad_settings (
        id, ads_enabled, test_mode, web_ads_enabled, mobile_ads_enabled,
        feed_ad_interval, story_ad_interval, story_ad_cooldown_sec, story_ad_mode,
        adsense_client_id, adsense_feed_slot_id, adsense_feed_layout_key, adsense_sidebar_slot_id,
        admob_android_app_id, admob_android_feed_unit_id, admob_android_story_unit_id, admob_android_interstitial_unit_id,
        admob_ios_app_id, admob_ios_feed_unit_id, admob_ios_story_unit_id, admob_ios_interstitial_unit_id,
        updated_at
      )
      VALUES (
        1, $1, $2, $3, $4,
        $5, $6, $7, $8,
        $9, $10, $11, $12,
        $13, $14, $15, $16,
        $17, $18, $19, $20,
        NOW()
      )
      ON CONFLICT (id) DO UPDATE SET
        ads_enabled = EXCLUDED.ads_enabled,
        test_mode = EXCLUDED.test_mode,
        web_ads_enabled = EXCLUDED.web_ads_enabled,
        mobile_ads_enabled = EXCLUDED.mobile_ads_enabled,
        feed_ad_interval = EXCLUDED.feed_ad_interval,
        story_ad_interval = EXCLUDED.story_ad_interval,
        story_ad_cooldown_sec = EXCLUDED.story_ad_cooldown_sec,
        story_ad_mode = EXCLUDED.story_ad_mode,
        adsense_client_id = EXCLUDED.adsense_client_id,
        adsense_feed_slot_id = EXCLUDED.adsense_feed_slot_id,
        adsense_feed_layout_key = EXCLUDED.adsense_feed_layout_key,
        adsense_sidebar_slot_id = EXCLUDED.adsense_sidebar_slot_id,
        admob_android_app_id = EXCLUDED.admob_android_app_id,
        admob_android_feed_unit_id = EXCLUDED.admob_android_feed_unit_id,
        admob_android_story_unit_id = EXCLUDED.admob_android_story_unit_id,
        admob_android_interstitial_unit_id = EXCLUDED.admob_android_interstitial_unit_id,
        admob_ios_app_id = EXCLUDED.admob_ios_app_id,
        admob_ios_feed_unit_id = EXCLUDED.admob_ios_feed_unit_id,
        admob_ios_story_unit_id = EXCLUDED.admob_ios_story_unit_id,
        admob_ios_interstitial_unit_id = EXCLUDED.admob_ios_interstitial_unit_id,
        updated_at = NOW()
      RETURNING *`,
      [
        adsEnabled,
        testMode,
        webAdsEnabled,
        mobileAdsEnabled,
        feedAdInterval,
        storyAdInterval,
        storyAdCooldownSec,
        storyAdMode,
        adsenseClientId,
        adsenseFeedSlotId,
        adsenseFeedLayoutKey,
        adsenseSidebarSlotId,
        admobAndroidAppId,
        admobAndroidFeedUnitId,
        admobAndroidStoryUnitId,
        admobAndroidInterstitialUnitId,
        admobIosAppId,
        admobIosFeedUnitId,
        admobIosStoryUnitId,
        admobIosInterstitialUnitId,
      ]
    );

    return res.status(200).json({
      success: true,
      message: 'Ad configuration updated successfully',
      config: formatAdConfigRow(upsertRes.rows[0]),
    });
  } catch (err) {
    console.error('[updateAdminAdConfig Error]:', err);
    return res.status(500).json({ success: false, message: 'Failed to update Ad configuration' });
  }
}

/**
 * POST /api/ads/admin/campaigns
 */
async function createSponsoredCampaign(req, res) {
  try {
    if (!isAdminAuthorized(req)) {
      return res.status(403).json({ success: false, message: 'Admin authorization required' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    const body = req.body || {};
    const title = cleanAdString(body.title, 180);
    const advertiserName = cleanAdString(body.advertiserName || body.advertiser_name, 120);
    if (!title || !advertiserName) {
      return res.status(400).json({
        success: false,
        message: 'Campaign title and advertiser name are required',
      });
    }

    let safeTargetUrl;
    try {
      safeTargetUrl = sanitizeTargetUrl(body.targetUrl || body.target_url);
    } catch (e) {
      return res.status(400).json({ success: false, message: e.message });
    }

    const headline = cleanAdString(body.headline || title, 240);
    const description = cleanAdString(body.description, 1000);
    const advertiserBadge = cleanAdString(body.advertiserBadge || body.advertiser_badge || 'Sponsored', 60);
    const advertiserAvatarUrl = cleanAdString(body.advertiserAvatarUrl || body.advertiser_avatar_url, 500) || null;
    const mediaUrl = cleanAdString(body.mediaUrl || body.media_url, 500) || null;
    const mediaType = VALID_MEDIA_TYPES.includes(body.mediaType || body.media_type)
      ? body.mediaType || body.media_type
      : 'image';
    const ctaText = cleanAdString(body.ctaText || body.cta_text || 'Learn More', 50);
    const placement = VALID_PLACEMENTS.includes(body.placement) ? body.placement : 'both';
    const platform = VALID_PLATFORMS.includes(body.platform) ? body.platform : 'all';
    const priority = clampInt(body.priority, 1, 100, 10);
    const isActive = body.isActive !== false && body.is_active !== false;

    const insRes = await db.query(
      `INSERT INTO sponsored_campaigns (
        title, headline, description, advertiser_name, advertiser_badge,
        advertiser_avatar_url, media_url, media_type, cta_text, target_url,
        placement, platform, priority, is_active
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
      RETURNING *`,
      [
        title,
        headline,
        description,
        advertiserName,
        advertiserBadge,
        advertiserAvatarUrl,
        mediaUrl,
        mediaType,
        ctaText,
        safeTargetUrl,
        placement,
        platform,
        priority,
        isActive,
      ]
    );

    return res.status(201).json({
      success: true,
      message: 'Sponsored campaign created',
      campaign: insRes.rows[0],
    });
  } catch (err) {
    console.error('[createSponsoredCampaign Error]:', err);
    return res.status(500).json({ success: false, message: 'Failed to create sponsored campaign' });
  }
}

/**
 * PATCH /api/ads/admin/campaigns/:id
 */
async function updateSponsoredCampaign(req, res) {
  try {
    if (!isAdminAuthorized(req)) {
      return res.status(403).json({ success: false, message: 'Admin authorization required' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    const campaignId = parseInt(req.params.id, 10);
    if (!campaignId) {
      return res.status(400).json({ success: false, message: 'Invalid campaign ID' });
    }

    const existing = await db.query('SELECT * FROM sponsored_campaigns WHERE id = $1 LIMIT 1', [campaignId]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Campaign not found' });
    }
    const cur = existing.rows[0];
    const body = req.body || {};

    let safeTargetUrl = cur.target_url;
    if (body.targetUrl !== undefined || body.target_url !== undefined) {
      try {
        safeTargetUrl = sanitizeTargetUrl(body.targetUrl ?? body.target_url);
      } catch (e) {
        return res.status(400).json({ success: false, message: e.message });
      }
    }

    const nextIsActive =
      body.isActive !== undefined
        ? Boolean(body.isActive)
        : body.is_active !== undefined
        ? Boolean(body.is_active)
        : cur.is_active;

    const updRes = await db.query(
      `UPDATE sponsored_campaigns
       SET title = $1,
           headline = $2,
           description = $3,
           advertiser_name = $4,
           advertiser_badge = $5,
           media_url = $6,
           cta_text = $7,
           target_url = $8,
           placement = $9,
           platform = $10,
           priority = $11,
           is_active = $12
       WHERE id = $13
       RETURNING *`,
      [
        cleanAdString(body.title ?? cur.title, 180) || cur.title,
        cleanAdString(body.headline ?? cur.headline, 240) || cur.headline,
        body.description !== undefined ? cleanAdString(body.description, 1000) : cur.description,
        cleanAdString(body.advertiserName ?? body.advertiser_name ?? cur.advertiser_name, 120) ||
          cur.advertiser_name,
        cleanAdString(body.advertiserBadge ?? body.advertiser_badge ?? cur.advertiser_badge, 60) ||
          'Sponsored',
        body.mediaUrl !== undefined || body.media_url !== undefined
          ? cleanAdString(body.mediaUrl ?? body.media_url, 500) || null
          : cur.media_url,
        cleanAdString(body.ctaText ?? body.cta_text ?? cur.cta_text, 50) || 'Learn More',
        safeTargetUrl,
        VALID_PLACEMENTS.includes(body.placement) ? body.placement : cur.placement,
        VALID_PLATFORMS.includes(body.platform) ? body.platform : cur.platform,
        body.priority !== undefined ? clampInt(body.priority, 1, 100, cur.priority) : cur.priority,
        nextIsActive,
        campaignId,
      ]
    );

    return res.status(200).json({
      success: true,
      message: 'Sponsored campaign updated',
      campaign: updRes.rows[0],
    });
  } catch (err) {
    console.error('[updateSponsoredCampaign Error]:', err);
    return res.status(500).json({ success: false, message: 'Failed to update campaign' });
  }
}

/**
 * DELETE /api/ads/admin/campaigns/:id
 */
async function deleteSponsoredCampaign(req, res) {
  try {
    if (!isAdminAuthorized(req)) {
      return res.status(403).json({ success: false, message: 'Admin authorization required' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    const campaignId = parseInt(req.params.id, 10);
    if (!campaignId) {
      return res.status(400).json({ success: false, message: 'Invalid campaign ID' });
    }

    await db.query('DELETE FROM sponsored_campaigns WHERE id = $1', [campaignId]);
    return res.status(200).json({ success: true, message: 'Sponsored campaign deleted' });
  } catch (err) {
    console.error('[deleteSponsoredCampaign Error]:', err);
    return res.status(500).json({ success: false, message: 'Failed to delete campaign' });
  }
}

module.exports = {
  getPublicAdConfig,
  trackAdEvent,
  getAdsTxt,
  getAppAdsTxt,
  getAdminAdsOverview,
  updateAdminAdConfig,
  createSponsoredCampaign,
  updateSponsoredCampaign,
  deleteSponsoredCampaign,
};
