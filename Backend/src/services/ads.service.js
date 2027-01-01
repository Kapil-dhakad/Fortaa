const db = require('../db/db');

const SAMPLE_ANDROID_APP_ID = 'ca-app-pub-3940256099942544~3347511713';
const SAMPLE_IOS_APP_ID = 'ca-app-pub-3940256099942544~1458002511';
const SAMPLE_PUB_ID = 'pub-3940256099942544';

const DEFAULT_AD_CONFIG = {
  adsEnabled: true,
  testMode: true,
  webAdsEnabled: true,
  mobileAdsEnabled: true,
  feedAdInterval: 6,
  storyAdInterval: 3,
  storyAdCooldownSec: 60,
  storyAdMode: 'hybrid',
  adsenseClientId: 'ca-pub-9796115667009347',
  adsenseFeedSlotId: '',
  adsenseFeedLayoutKey: '',
  adsenseSidebarSlotId: '',
  admobAndroidAppId: SAMPLE_ANDROID_APP_ID,
  admobAndroidFeedUnitId: '',
  admobAndroidStoryUnitId: '',
  admobAndroidInterstitialUnitId: '',
  admobIosAppId: SAMPLE_IOS_APP_ID,
  admobIosFeedUnitId: '',
  admobIosStoryUnitId: '',
  admobIosInterstitialUnitId: '',
  updatedAt: null,
};

const DEFAULT_FALLBACK_CAMPAIGNS = [
  {
    id: 1,
    title: 'Fortaa Partner Growth Program',
    headline: 'Invite 10 Active Leaders & Unlock 5-Level Team Wallet Rewards',
    description:
      'Earn instant bonus across 5 network levels when your invited team joins Fortaa. Zero joining fee, direct UPI payout.',
    advertiser_name: 'Fortaa Business',
    advertiser_badge: 'Sponsored',
    advertiser_avatar_url: null,
    media_url: null,
    media_type: 'image',
    cta_text: 'Refer & Earn',
    target_url: '/refer-and-earn',
    placement: 'both',
    platform: 'all',
    priority: 20,
    is_active: true,
    impressions_count: 0,
    clicks_count: 0,
  },
  {
    id: 2,
    title: 'Feature Your Brand on Fortaa Stories & Feed',
    headline: 'Reach Direct Selling Leaders Across India With Native Promotions',
    description:
      'Promote your wellness brand, franchise opportunity, or leadership summit right inside Fortaa stories and user feeds.',
    advertiser_name: 'Fortaa Promotions',
    advertiser_badge: 'Sponsored · Partner Ad',
    advertiser_avatar_url: null,
    media_url: null,
    media_type: 'image',
    cta_text: 'Explore Promotions',
    target_url: '/promotions',
    placement: 'both',
    platform: 'all',
    priority: 10,
    is_active: true,
    impressions_count: 0,
    clicks_count: 0,
  },
];

function clampInt(value, min, max, fallback) {
  const num = parseInt(value, 10);
  if (Number.isNaN(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function cleanAdString(value, maxLen = 140) {
  if (value === undefined || value === null) return '';
  return String(value).trim().slice(0, maxLen);
}

function sanitizeTargetUrl(rawUrl) {
  const clean = String(rawUrl || '').trim();
  if (!clean) return '/promotions';
  if (clean.startsWith('/') && !clean.startsWith('//')) {
    return clean;
  }
  if (/^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(clean)) {
    return clean;
  }
  throw new Error('Target URL must start with https://, http://, or /');
}

function extractPublisherId(rawValue) {
  const str = String(rawValue || '').trim();
  const match = str.match(/pub-\d{10,20}/i);
  if (!match) return null;
  const normalized = match[0].toLowerCase();
  if (normalized === SAMPLE_PUB_ID) return null;
  return normalized;
}

function formatAdConfigRow(row) {
  if (!row) return { ...DEFAULT_AD_CONFIG };
  return {
    adsEnabled: row.ads_enabled !== false,
    testMode: row.test_mode !== false,
    webAdsEnabled: row.web_ads_enabled !== false,
    mobileAdsEnabled: row.mobile_ads_enabled !== false,
    feedAdInterval: clampInt(row.feed_ad_interval, 2, 30, 6),
    storyAdInterval: clampInt(row.story_ad_interval, 1, 20, 3),
    storyAdCooldownSec: clampInt(row.story_ad_cooldown_sec, 10, 600, 60),
    storyAdMode: ['native_slide', 'interstitial', 'hybrid'].includes(row.story_ad_mode)
      ? row.story_ad_mode
      : 'hybrid',
    adsenseClientId: row.adsense_client_id || '',
    adsenseFeedSlotId: row.adsense_feed_slot_id || '',
    adsenseFeedLayoutKey: row.adsense_feed_layout_key || '',
    adsenseSidebarSlotId: row.adsense_sidebar_slot_id || '',
    admobAndroidAppId: row.admob_android_app_id || SAMPLE_ANDROID_APP_ID,
    admobAndroidFeedUnitId: row.admob_android_feed_unit_id || '',
    admobAndroidStoryUnitId: row.admob_android_story_unit_id || '',
    admobAndroidInterstitialUnitId: row.admob_android_interstitial_unit_id || '',
    admobIosAppId: row.admob_ios_app_id || SAMPLE_IOS_APP_ID,
    admobIosFeedUnitId: row.admob_ios_feed_unit_id || '',
    admobIosStoryUnitId: row.admob_ios_story_unit_id || '',
    admobIosInterstitialUnitId: row.admob_ios_interstitial_unit_id || '',
    updatedAt: row.updated_at || null,
  };
}

async function getAdSettings() {
  if (!db.isDBConnected()) {
    return { ...DEFAULT_AD_CONFIG };
  }
  const res = await db.query('SELECT * FROM ad_settings WHERE id = 1 LIMIT 1');
  if (res.rows.length === 0) {
    return { ...DEFAULT_AD_CONFIG };
  }
  return formatAdConfigRow(res.rows[0]);
}

async function getActiveCampaigns(platform = 'all') {
  if (!db.isDBConnected()) {
    return DEFAULT_FALLBACK_CAMPAIGNS;
  }

  const normalizedPlatform = ['web', 'mobile', 'android', 'ios'].includes(String(platform).toLowerCase())
    ? String(platform).toLowerCase() === 'web'
      ? 'web'
      : 'mobile'
    : 'all';

  const res = await db.query(
    `SELECT id, title, headline, description, advertiser_name, advertiser_badge,
            advertiser_avatar_url, media_url, media_type, cta_text, target_url,
            placement, platform, priority, is_active, impressions_count, clicks_count,
            ad_format, carousel_items, source_campaign_id,
            starts_at, ends_at, created_at
     FROM sponsored_campaigns
     WHERE is_active = TRUE
       AND (starts_at IS NULL OR starts_at <= NOW())
       AND (ends_at IS NULL OR ends_at >= NOW())
       AND ($1 = 'all' OR platform = 'all' OR platform = $1)
     ORDER BY priority DESC, created_at DESC`,
    [normalizedPlatform]
  );

  return res.rows || [];
}

module.exports = {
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
};
