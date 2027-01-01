const BASE_URL = '/api/companies';

function getAuthHeaders(includeJson = true) {
  const token = localStorage.getItem('fortaa_token');
  const headers = {};
  if (includeJson) headers['Content-Type'] = 'application/json';
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

function getCurrentUserId() {
  try {
    const u = JSON.parse(localStorage.getItem('fortaa_user') || '{}');
    return u?.id || u?._id || '';
  } catch {
    return '';
  }
}

export async function fetchCompaniesApi({
  tab = 'all',
  search = '',
  category = '',
  page = 1,
  limit = 6,
} = {}) {
  try {
    const userId = getCurrentUserId();
    const params = new URLSearchParams({
      tab,
      search,
      category,
      page: String(page),
      limit: String(limit),
    });
    if (userId) params.set('userId', String(userId));

    const res = await fetch(`${BASE_URL}?${params.toString()}`, {
      method: 'GET',
      headers: getAuthHeaders(false),
    });
    const data = await res.json();
    return data;
  } catch (err) {
    console.error('fetchCompaniesApi error:', err);
    return { success: false, companies: [], counts: {}, categories: [], pagination: { page: 1, totalPages: 1 } };
  }
}

export async function fetchCompanyByIdApi(id) {
  try {
    const userId = getCurrentUserId();
    const qs = userId ? `?userId=${encodeURIComponent(userId)}` : '';
    const res = await fetch(`${BASE_URL}/${id}${qs}`, {
      method: 'GET',
      headers: getAuthHeaders(false),
    });
    return await res.json();
  } catch (err) {
    console.error('fetchCompanyByIdApi error:', err);
    return { success: false, message: 'Failed to load company.' };
  }
}

export async function createCompanyApi(payload) {
  try {
    const userId = getCurrentUserId();
    const res = await fetch(BASE_URL, {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify({ ...payload, userId }),
    });
    return await res.json();
  } catch (err) {
    console.error('createCompanyApi error:', err);
    return { success: false, message: 'Network error while creating company.' };
  }
}

export async function joinCompanyApi(id) {
  try {
    const userId = getCurrentUserId();
    const res = await fetch(`${BASE_URL}/${id}/join`, {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify({ userId }),
    });
    return await res.json();
  } catch (err) {
    console.error('joinCompanyApi error:', err);
    return { success: false, message: 'Failed to join company.' };
  }
}

export async function toggleFollowCompanyApi(id) {
  try {
    const userId = getCurrentUserId();
    const res = await fetch(`${BASE_URL}/${id}/follow`, {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify({ userId }),
    });
    return await res.json();
  } catch (err) {
    console.error('toggleFollowCompanyApi error:', err);
    return { success: false };
  }
}

export async function toggleInterestCompanyApi(id) {
  try {
    const userId = getCurrentUserId();
    const res = await fetch(`${BASE_URL}/${id}/interest`, {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify({ userId }),
    });
    return await res.json();
  } catch (err) {
    console.error('toggleInterestCompanyApi error:', err);
    return { success: false };
  }
}

export async function addCompanyProductApi(id, payload) {
  try {
    const userId = getCurrentUserId();
    const res = await fetch(`${BASE_URL}/${id}/products`, {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify({ ...payload, userId }),
    });
    return await res.json();
  } catch (err) {
    console.error('addCompanyProductApi error:', err);
    return { success: false, message: 'Failed to add product.' };
  }
}

export async function createCompanyUpdateApi(id, payload) {
  try {
    const userId = getCurrentUserId();
    const res = await fetch(`${BASE_URL}/${id}/updates`, {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify({ ...payload, userId }),
    });
    return await res.json();
  } catch (err) {
    console.error('createCompanyUpdateApi error:', err);
    return { success: false, message: 'Failed to post update.' };
  }
}

export async function toggleCompanyUpdateLikeApi(companyId, updateId) {
  try {
    const userId = getCurrentUserId();
    const res = await fetch(`${BASE_URL}/${companyId}/updates/${updateId}/like`, {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify({ userId }),
    });
    return await res.json();
  } catch (err) {
    console.error('toggleCompanyUpdateLikeApi error:', err);
    return { success: false };
  }
}
