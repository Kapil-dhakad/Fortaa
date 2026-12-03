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
