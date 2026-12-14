const BASE_URL = '/api/referrals';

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

export async function fetchReferralOverview(userId = null) {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const qs = new URLSearchParams();
  if (userId) qs.set('userId', String(userId));
  if (origin) qs.set('origin', origin);

  const res = await fetch(`${BASE_URL}/overview?${qs.toString()}`, {
    method: 'GET',
    headers: buildAuthHeaders(),
    credentials: 'include',
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to load Refer & Earn overview');
  }
  return data;
}

export async function fetchReferralTree(userId = null, level = 'all') {
  const qs = new URLSearchParams();
  if (userId) qs.set('userId', String(userId));
  if (level && level !== 'all') qs.set('level', String(level));

  const res = await fetch(`${BASE_URL}/tree?${qs.toString()}`, {
    method: 'GET',
    headers: buildAuthHeaders(),
    credentials: 'include',
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to load referral team');
  }
  return data.members || [];
}

export async function fetchReferralTransactions(userId = null) {
  const qs = new URLSearchParams();
  if (userId) qs.set('userId', String(userId));

  const res = await fetch(`${BASE_URL}/transactions?${qs.toString()}`, {
    method: 'GET',
    headers: buildAuthHeaders(),
    credentials: 'include',
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to load wallet history');
  }
  return {
    transactions: data.transactions || [],
    payouts: data.payouts || [],
  };
}

export async function fetchRecentReferralBonuses() {
  try {
    const res = await fetch(`${BASE_URL}/leaderboard`, {
      method: 'GET',
      headers: buildAuthHeaders(),
      credentials: 'include',
    });
    const data = await res.json();
    if (res.ok && data.success) {
      return data.recentBonuses || [];
    }
  } catch {
    // Fallback gracefully
  }
  return [];
}

export async function submitWithdrawalRequest(payload) {
  const res = await fetch(`${BASE_URL}/withdraw`, {
    method: 'POST',
    headers: buildAuthHeaders(),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to submit withdrawal request');
  }
  return data;
}

export async function fetchAdminReferralSummary() {
  const res = await fetch(`${BASE_URL}/admin/summary`, {
    method: 'GET',
    headers: buildAuthHeaders(true),
    credentials: 'include',
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to load admin referral summary');
  }
  return data;
}

export async function updateAdminPayoutStatus(payoutId, status, adminNote = '') {
  const res = await fetch(`${BASE_URL}/admin/payout/${payoutId}/status`, {
    method: 'POST',
    headers: buildAuthHeaders(true),
    credentials: 'include',
    body: JSON.stringify({ status, adminNote }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to update payout status');
  }
  return data;
}

export async function syncAdminPayoutStatus(payoutId) {
  const res = await fetch(`${BASE_URL}/admin/payout/${payoutId}/sync`, {
    method: 'POST',
    headers: buildAuthHeaders(true),
    credentials: 'include',
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to sync payout status');
  }
  return data;
}

export async function updateAdminReferralConfig(levels, minWithdrawal, autoPayoutEnabled = false) {
  const res = await fetch(`${BASE_URL}/admin/config`, {
    method: 'PUT',
    headers: buildAuthHeaders(true),
    credentials: 'include',
    body: JSON.stringify({ levels, minWithdrawal, autoPayoutEnabled }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to save referral settings');
  }
  return data;
}
