// Frontend Service for Fortaa Admin Dashboard APIs

const BASE_URL = '/api/admin';

export async function loginAdmin(email, password) {
  try {
    const res = await fetch(`${BASE_URL}/login`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password }),
    });
    return await res.json();
  } catch (err) {
    console.error('loginAdmin error:', err);
    return { success: false, message: 'Unable to connect to server' };
  }
}

export async function fetchAdminStats() {
  try {
    const res = await fetch(`${BASE_URL}/stats`);
    if (!res.ok) throw new Error('Failed to fetch admin stats');
    return await res.json();
  } catch (err) {
    console.error('fetchAdminStats error:', err);
    return { success: false, stats: {} };
  }
}

export async function fetchAdminRecentActivities() {
  try {
    const res = await fetch(`${BASE_URL}/recent-activities`);
    if (!res.ok) throw new Error('Failed to fetch recent activities');
    return await res.json();
  } catch (err) {
    console.error('fetchAdminRecentActivities error:', err);
    return { success: false, activities: [] };
  }
}

export async function fetchAdminLatestUsers() {
  try {
    const res = await fetch(`${BASE_URL}/latest-users`);
    if (!res.ok) throw new Error('Failed to fetch latest users');
    return await res.json();
  } catch (err) {
    console.error('fetchAdminLatestUsers error:', err);
    return { success: false, users: [] };
  }
}

export async function fetchAdminTopCategories() {
  try {
    const res = await fetch(`${BASE_URL}/top-categories`);
    if (!res.ok) throw new Error('Failed to fetch top categories');
    return await res.json();
  } catch (err) {
    console.error('fetchAdminTopCategories error:', err);
    return { success: false, categories: [] };
  }
}

export async function fetchAdminLatestCompanies() {
  try {
    const res = await fetch(`${BASE_URL}/latest-companies`);
    if (!res.ok) throw new Error('Failed to fetch latest companies');
    return await res.json();
  } catch (err) {
    console.error('fetchAdminLatestCompanies error:', err);
    return { success: false, companies: [] };
  }
}

export async function fetchAdminRecentEvents() {
  try {
    const res = await fetch(`${BASE_URL}/recent-events`);
    if (!res.ok) throw new Error('Failed to fetch recent events');
    return await res.json();
  } catch (err) {
    console.error('fetchAdminRecentEvents error:', err);
    return { success: false, events: [] };
  }
}

export async function fetchAdminPlatformStats() {
  try {
    const res = await fetch(`${BASE_URL}/platform-stats`);
    if (!res.ok) throw new Error('Failed to fetch platform stats');
    return await res.json();
  } catch (err) {
    console.error('fetchAdminPlatformStats error:', err);
    return { success: false, platformStats: {} };
  }
}

export async function fetchAdminOverviewCharts(rangeLabel = 'Last 7 Days') {
  try {
    const lower = String(rangeLabel || '').toLowerCase();
    const rangeParam = lower.includes('30') ? '30d' : lower.includes('3') || lower.includes('month') ? '3m' : '7d';
    const res = await fetch(`${BASE_URL}/overview-charts?range=${encodeURIComponent(rangeParam)}`);
    if (!res.ok) throw new Error('Failed to fetch overview charts');
    return await res.json();
  } catch (err) {
    console.error('fetchAdminOverviewCharts error:', err);
    return {
      success: false,
      trafficSeries: [],
      registrationSeries: [],
      userDistribution: [],
      totalDistUsers: 0,
      latestPosts: [],
    };
  }
}

/**
 * Convert a numeric series [{ label, value }] into smooth SVG path geometry + Y-axis ticks.
 */
export function buildAreaChartGeometry(series = [], opts = {}) {
  const width = opts.width || 650;
  const topY = opts.topY || 15;
  const bottomY = opts.bottomY || 180;
  const padX = opts.padX || 30;
  const pointsInput = Array.isArray(series) && series.length > 0
    ? series
    : [{ label: 'Today', value: 0 }];

  const maxRaw = Math.max(...pointsInput.map((p) => Number(p.value || 0)), 0);
  const niceMax = Math.max(5, Math.ceil((maxRaw * 1.25) / 5) * 5);
  const spanX = pointsInput.length > 1 ? (width - padX * 2) / (pointsInput.length - 1) : 0;

  const coords = pointsInput.map((pt, idx) => {
    const val = Number(pt.value || 0);
    const x = pointsInput.length > 1 ? padX + idx * spanX : width / 2;
    const ratio = niceMax > 0 ? val / niceMax : 0;
    const y = bottomY - ratio * (bottomY - topY);
    return {
      ...pt,
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      label: pt.label,
      value: val,
    };
  });

  let linePath = `M ${coords[0].x},${coords[0].y}`;
  for (let i = 1; i < coords.length; i++) {
    const prev = coords[i - 1];
    const curr = coords[i];
    const midX = (prev.x + curr.x) / 2;
    linePath += ` C ${midX},${prev.y} ${midX},${curr.y} ${curr.x},${curr.y}`;
  }
  const last = coords[coords.length - 1];
  const first = coords[0];
  const areaPath = `${linePath} L ${last.x},${bottomY} L ${first.x},${bottomY} Z`;

  const yTicks = [5, 4, 3, 2, 1, 0].map((step) => Math.round((niceMax * step) / 5));

  return { coords, linePath, areaPath, yTicks, niceMax, bottomY };
}

// ─── Leader Management APIs ───
export async function fetchAdminLeaders() {
  try {
    const res = await fetch(`${BASE_URL}/leaders`);
    if (!res.ok) throw new Error('Failed to fetch leaders');
    return await res.json();
  } catch (err) {
    console.error('fetchAdminLeaders error:', err);
    return {
      success: false,
      leaders: [],
      stats: { totalLeaders: 0, topLeaders: 0, verifiedCount: 0, pendingApproval: 0 },
      levelCounts: { all: 0, top: 0, Diamond: 0, Platinum: 0, Gold: 0, Silver: 0, Bronze: 0 },
      pendingRequests: [],
      featuredSlots: [],
    };
  }
}

export async function createAdminLeader(payload) {
  const res = await fetch(`${BASE_URL}/leaders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return await res.json();
}

export async function updateAdminLeader(leaderId, payload) {
  const res = await fetch(`${BASE_URL}/leaders/${leaderId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return await res.json();
}

// ─── Opportunity Management APIs ───
export async function fetchAdminOpportunities() {
  try {
    const res = await fetch(`${BASE_URL}/opportunities`);
    if (!res.ok) throw new Error('Failed to fetch opportunities');
    return await res.json();
  } catch (err) {
    console.error('fetchAdminOpportunities error:', err);
    return {
      success: false,
      opportunities: [],
      stats: { total: 0, active: 0, pending: 0, rejected: 0, closed: 0, totalApplications: 0, newThisMonth: 0 },
      categoryDistribution: [],
      recentActivity: [],
    };
  }
}

export async function createAdminOpportunity(payload) {
  const res = await fetch(`${BASE_URL}/opportunities`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return await res.json();
}

export async function updateAdminOpportunity(oppId, payload) {
  const res = await fetch(`${BASE_URL}/opportunities/${oppId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return await res.json();
}

export async function updateAdminOpportunityStatus(oppId, payload) {
  const res = await fetch(`${BASE_URL}/opportunities/${oppId}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return await res.json();
}

export async function deleteAdminOpportunity(oppId) {
  const res = await fetch(`${BASE_URL}/opportunities/${oppId}`, {
    method: 'DELETE',
  });
  return await res.json();
}

export async function updateAdminUser(userId, payload) {
  const res = await fetch(`${BASE_URL}/users/${userId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return await res.json();
}

export async function deleteAdminUser(userId) {
  const res = await fetch(`${BASE_URL}/users/${userId}`, {
    method: 'DELETE',
  });
  return await res.json();
}

// ─── Platform Moderation Settings ───
export async function fetchAdminModerationSettings() {
  try {
    const res = await fetch(`${BASE_URL}/moderation-settings`);
    if (!res.ok) throw new Error('Failed');
    return await res.json();
  } catch {
    return {
      success: false,
      settings: { requireOpportunityApproval: false, requireServiceApproval: false },
    };
  }
}

export async function updateAdminModerationSettings(payload) {
  const res = await fetch(`${BASE_URL}/moderation-settings`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return await res.json();
}

// ─── Opportunity Applications (Admin) ───
export async function fetchAdminOpportunityApplications(oppId) {
  try {
    const res = await fetch(`${BASE_URL}/opportunities/${oppId}/applications`);
    if (!res.ok) throw new Error('Failed');
    return await res.json();
  } catch {
    return { success: false, applications: [] };
  }
}

export async function updateAdminOpportunityApplicationStatus(appId, status) {
  const res = await fetch(`${BASE_URL}/opportunities/applications/${appId}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
  return await res.json();
}

// ─── Service Providers Management (Admin) ───
export async function fetchAdminServiceProviders() {
  try {
    const res = await fetch(`${BASE_URL}/service-providers`);
    if (!res.ok) throw new Error('Failed to load providers');
    return await res.json();
  } catch (err) {
    console.error('fetchAdminServiceProviders error:', err);
    return {
      success: false,
      providers: [],
      recentBookings: [],
      recentReviews: [],
      stats: {
        total: 0,
        approved: 0,
        pending: 0,
        suspended: 0,
        verified: 0,
        featured: 0,
        totalOfferings: 0,
        totalBookings: 0,
        totalReviews: 0,
      },
    };
  }
}

export async function fetchAdminServiceProviderDetail(providerId) {
  const res = await fetch(`${BASE_URL}/service-providers/${providerId}`);
  return await res.json();
}

export async function updateAdminServiceProvider(providerId, payload) {
  const res = await fetch(`${BASE_URL}/service-providers/${providerId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return await res.json();
}

export async function updateAdminServiceProviderStatus(providerId, payload) {
  const res = await fetch(`${BASE_URL}/service-providers/${providerId}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return await res.json();
}

export async function deleteAdminServiceProvider(providerId) {
  const res = await fetch(`${BASE_URL}/service-providers/${providerId}`, {
    method: 'DELETE',
  });
  return await res.json();
}

export async function deleteAdminServiceOffering(offeringId) {
  const res = await fetch(`${BASE_URL}/service-offerings/${offeringId}`, {
    method: 'DELETE',
  });
  return await res.json();
}

export async function deleteAdminServiceReview(reviewId) {
  const res = await fetch(`${BASE_URL}/service-reviews/${reviewId}`, {
    method: 'DELETE',
  });
  return await res.json();
}

export async function deleteAdminServicePortfolioItem(itemId) {
  const res = await fetch(`${BASE_URL}/service-portfolio/${itemId}`, {
    method: 'DELETE',
  });
  return await res.json();
}

export async function fetchAdminBlogs() {
  try {
    const res = await fetch(`${BASE_URL}/blogs`);
    return await res.json();
  } catch (err) {
    console.error('fetchAdminBlogs error:', err);
    return { success: false, blogs: [], stats: {} };
  }
}

export async function createAdminBlog(payload) {
  const res = await fetch(`${BASE_URL}/blogs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return await res.json();
}

export async function updateAdminBlog(blogId, payload) {
  const res = await fetch(`${BASE_URL}/blogs/${blogId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return await res.json();
}

export async function deleteAdminBlog(blogId) {
  const res = await fetch(`${BASE_URL}/blogs/${blogId}`, {
    method: 'DELETE',
  });
  return await res.json();
}
