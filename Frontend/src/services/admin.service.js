// Frontend Service for Fortaa Admin Dashboard APIs

const BASE_URL = '/api/admin';

export async function loginAdmin(email, password) {
  try {
    const res = await fetch(`${BASE_URL}/login`, {
      method: 'POST',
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
    const rangeParam = lower.includes('3') ? '3m' : lower.includes('30') ? '30d' : '7d';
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
    return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, label: pt.label, value: val };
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
