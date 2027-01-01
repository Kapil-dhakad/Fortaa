const API_BASE = '/api/ads';

const FALLBACK_CONFIG = {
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
};

let cachedPublicAds = null;
let cachedAt = 0;
let pendingConfigPromise = null;
let loadedAdSenseClientId = null;

function buildAuthHeaders(isAdmin = false) {
  const token = isAdmin
    ? localStorage.getItem('fortaa_admin_token')
    : localStorage.getItem('fortaa_token');
  const headers = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

export async function fetchPublicAdConfig(platform = 'web', forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedPublicAds && now - cachedAt < 30000) {
    return cachedPublicAds;
  }
  if (!forceRefresh && pendingConfigPromise) {
    return pendingConfigPromise;
  }

  pendingConfigPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE}/config?platform=${encodeURIComponent(platform)}`, {
        method: 'GET',
        credentials: 'include',
      });
      const data = await res.json();
      if (res.ok && data?.success) {
        const result = {
          config: data.config || FALLBACK_CONFIG,
          campaigns: Array.isArray(data.campaigns) ? data.campaigns : [],
        };
        cachedPublicAds = result;
        cachedAt = Date.now();
        return result;
      }
    } catch {
      // Fallback safely on transient network errors
    }
    return cachedPublicAds || { config: FALLBACK_CONFIG, campaigns: [] };
  })();

  try {
    return await pendingConfigPromise;
  } finally {
    pendingConfigPromise = null;
  }
}

export function clearCachedAdConfig() {
  cachedPublicAds = null;
  cachedAt = 0;
}

export function trackAdEvent({
  eventType,
  source,
  placement,
  platform = 'web',
  campaignId = null,
  userId = null,
}) {
  if (!eventType || !source || !placement) return;
  try {
    let resolvedUserId = userId;
    if (!resolvedUserId && typeof window !== 'undefined') {
      try {
        const u = JSON.parse(localStorage.getItem('fortaa_user') || '{}');
        resolvedUserId = u?.id || null;
      } catch {
        // ignore
      }
    }

    fetch(`${API_BASE}/track`, {
      method: 'POST',
      headers: buildAuthHeaders(false),
      credentials: 'include',
      keepalive: true,
      body: JSON.stringify({
        eventType,
        source,
        placement,
        platform,
        campaignId,
        userId: resolvedUserId,
      }),
    }).catch(() => {});
  } catch {
    // Non-blocking analytics
  }
}

/**
 * Dynamically injects Google AdSense script once when a valid Publisher Client ID is configured.
 * Avoids throwing or duplicating scripts during SPA client-side routing.
 */
export function ensureAdSenseScriptLoaded(clientId) {
  if (typeof document === 'undefined' || !clientId) return false;
  const cleanId = String(clientId).trim();
  if (!/^ca-pub-\d{10,20}$/i.test(cleanId)) return false;

  if (loadedAdSenseClientId === cleanId) return true;

  const existing = document.querySelector(
    'script[data-fortaa-adsense="true"], script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]'
  );
  if (existing) {
    loadedAdSenseClientId = cleanId;
    return true;
  }

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(cleanId)}`;
  script.crossOrigin = 'anonymous';
  script.setAttribute('data-fortaa-adsense', 'true');
  document.head.appendChild(script);
  loadedAdSenseClientId = cleanId;
  return true;
}

export async function fetchAdminAdsOverview() {
  const res = await fetch(`${API_BASE}/admin/overview`, {
    method: 'GET',
    headers: buildAuthHeaders(true),
    credentials: 'include',
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to load Ad Monetization overview');
  }
  return data;
}

export async function updateAdminAdConfig(payload) {
  const res = await fetch(`${API_BASE}/admin/config`, {
    method: 'PUT',
    headers: buildAuthHeaders(true),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to save Ad configuration');
  }
  clearCachedAdConfig();
  return data;
}

export async function createAdminSponsoredCampaign(payload) {
  const res = await fetch(`${API_BASE}/admin/campaigns`, {
    method: 'POST',
    headers: buildAuthHeaders(true),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to create sponsored campaign');
  }
  clearCachedAdConfig();
  return data;
}

export async function updateAdminSponsoredCampaign(id, payload) {
  const res = await fetch(`${API_BASE}/admin/campaigns/${id}`, {
    method: 'PATCH',
    headers: buildAuthHeaders(true),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to update campaign');
  }
  clearCachedAdConfig();
  return data;
}

export async function deleteAdminSponsoredCampaign(id) {
  const res = await fetch(`${API_BASE}/admin/campaigns/${id}`, {
    method: 'DELETE',
    headers: buildAuthHeaders(true),
    credentials: 'include',
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to delete campaign');
  }
  clearCachedAdConfig();
  return data;
}

// ============================================================================
// SELF-SERVICE FORTAA ADS SERVICE (Web Advertiser & Admin Moderation Queue)
// ============================================================================
function getCurrentUserId() {
  try {
    const u = JSON.parse(localStorage.getItem('fortaa_user') || '{}');
    return u?.id || '';
  } catch {
    return '';
  }
}

export async function fetchAdPackagesMeta() {
  try {
    const res = await fetch(`${API_BASE}/packages`, { method: 'GET' });
    return await res.json();
  } catch {
    return { success: false, categories: [], packages: [], rates: { cpmInr: 60, cpcInr: 4 }, formats: [] };
  }
}

export async function fetchMyAdvertiserOverview() {
  const userId = getCurrentUserId();
  const qs = userId ? `?userId=${encodeURIComponent(userId)}` : '';
  const res = await fetch(`${API_BASE}/advertiser/me${qs}`, {
    method: 'GET',
    headers: buildAuthHeaders(false),
    credentials: 'include',
  });
  return await res.json();
}

export async function submitAdvertiserKyc(payload) {
  const userId = getCurrentUserId();
  const res = await fetch(`${API_BASE}/advertiser/kyc`, {
    method: 'POST',
    headers: buildAuthHeaders(false),
    credentials: 'include',
    body: JSON.stringify({ ...payload, userId }),
  });
  return await res.json();
}

export async function saveAdCampaignDraft(payload) {
  const userId = getCurrentUserId();
  const res = await fetch(`${API_BASE}/campaigns`, {
    method: 'POST',
    headers: buildAuthHeaders(false),
    credentials: 'include',
    body: JSON.stringify({ ...payload, userId }),
  });
  return await res.json();
}

export async function checkoutAdCampaign(campaignId, payload) {
  const userId = getCurrentUserId();
  const res = await fetch(`${API_BASE}/campaigns/${campaignId}/checkout`, {
    method: 'POST',
    headers: buildAuthHeaders(false),
    credentials: 'include',
    body: JSON.stringify({ ...payload, userId }),
  });
  clearCachedAdConfig();
  return await res.json();
}

export async function controlAdCampaign(campaignId, payload) {
  const userId = getCurrentUserId();
  const res = await fetch(`${API_BASE}/campaigns/${campaignId}/control`, {
    method: 'PATCH',
    headers: buildAuthHeaders(false),
    credentials: 'include',
    body: JSON.stringify({ ...payload, userId }),
  });
  clearCachedAdConfig();
  return await res.json();
}

export async function topUpAdWallet(payload) {
  const userId = getCurrentUserId();
  const res = await fetch(`${API_BASE}/wallet/topup`, {
    method: 'POST',
    headers: buildAuthHeaders(false),
    credentials: 'include',
    body: JSON.stringify({ ...payload, userId }),
  });
  return await res.json();
}

export function trackSelfServeAdEvent({ eventType, campaignId, placement = 'home_feed', platform = 'web' }) {
  if (!eventType || !campaignId) return;
  const userId = getCurrentUserId();
  fetch(`${API_BASE}/events/track`, {
    method: 'POST',
    headers: buildAuthHeaders(false),
    credentials: 'include',
    keepalive: true,
    body: JSON.stringify({ eventType, campaignId, placement, platform, userId }),
  }).catch(() => {});
}

export async function fetchAdminSelfServeOverview() {
  const res = await fetch(`${API_BASE}/admin/self-serve`, {
    method: 'GET',
    headers: buildAuthHeaders(true),
    credentials: 'include',
  });
  return await res.json();
}

export async function moderateSelfServeCampaign(campaignId, payload) {
  const res = await fetch(`${API_BASE}/admin/self-serve/${campaignId}/moderate`, {
    method: 'PATCH',
    headers: buildAuthHeaders(true),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  clearCachedAdConfig();
  return await res.json();
}

export async function moderateAdvertiserKyc(profileId, payload) {
  const res = await fetch(`${API_BASE}/admin/kyc/${profileId}/moderate`, {
    method: 'PATCH',
    headers: buildAuthHeaders(true),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  return await res.json();
}
