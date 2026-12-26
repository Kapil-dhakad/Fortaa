// Frontend Service for Fortaa User Dashboard APIs

const BASE_URL = '/api/dashboard';

async function parseJsonSafe(res) {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function getAuthHeaders(extra = {}) {
  const token = localStorage.getItem('fortaa_token');
  return token ? { ...extra, Authorization: `Bearer ${token}` } : { ...extra };
}

export async function fetchDashboardOverview(email = '') {
  try {
    const token = localStorage.getItem('fortaa_token');
    const headers = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const url = email ? `${BASE_URL}/overview?email=${encodeURIComponent(email)}` : `${BASE_URL}/overview`;
    const res = await fetch(url, { headers });
    if (!res.ok) throw new Error('Failed to fetch dashboard overview');
    return await res.json();
  } catch (err) {
    console.error('fetchDashboardOverview error:', err);
    return null;
  }
}

export async function fetchPosts(userId = null, filter = '', currentUserId = null, extraParams = {}) {
  try {
    let activeRequesterId = currentUserId;
    if (!activeRequesterId) {
      try {
        const u = JSON.parse(localStorage.getItem('fortaa_user') || '{}');
        activeRequesterId = u.id || u._id;
      } catch {}
    }
    const params = new URLSearchParams();
    if (userId) params.append('userId', userId);
    if (filter) params.append('filter', filter);
    if (activeRequesterId) params.append('currentUserId', activeRequesterId);
    if (extraParams && typeof extraParams === 'object') {
      Object.entries(extraParams).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') params.append(k, String(v));
      });
    }
    const queryString = params.toString() ? `?${params.toString()}` : '';

    const res = await fetch(`${BASE_URL}/posts${queryString}`);
    if (!res.ok) throw new Error('Failed to fetch posts');
    const data = await res.json();
    return data.posts || [];
  } catch (err) {
    console.error('fetchPosts error:', err);
    return [];
  }
}

export async function submitPost(postData) {
  const res = await fetch(`${BASE_URL}/posts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(postData),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Failed to publish post');
  }
  return data.post;
}

export async function votePollApi(postId, optionId, userId) {
  try {
    const res = await fetch(`${BASE_URL}/posts/${postId}/vote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ optionId, userId }),
    });
    const data = await res.json();
    return data;
  } catch (err) {
    console.error('votePollApi error:', err);
    return null;
  }
}

export async function likePostApi(postId, userId) {
  try {
    const res = await fetch(`${BASE_URL}/posts/${postId}/like`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });
    const data = await res.json();
    return data;
  } catch (err) {
    console.error('likePostApi error:', err);
    return null;
  }
}

export async function fetchPostLikersApi(postId, userId) {
  try {
    const query = userId ? `?userId=${userId}` : '';
    const res = await fetch(`${BASE_URL}/posts/${postId}/likes${query}`);
    const data = await res.json();
    return data?.likers || [];
  } catch (err) {
    console.error('fetchPostLikersApi error:', err);
    return [];
  }
}

export async function updatePostApi(postId, { content, tags, userId }) {
  try {
    const res = await fetch(`${BASE_URL}/posts/${postId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content, tags, userId }),
    });
    return await res.json();
  } catch (err) {
    console.error('updatePostApi error:', err);
    return { success: false, message: 'Failed to update post' };
  }
}

export async function deletePostApi(postId, userId) {
  try {
    const res = await fetch(`${BASE_URL}/posts/${postId}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });
    return await res.json();
  } catch (err) {
    console.error('deletePostApi error:', err);
    return { success: false, message: 'Failed to delete post' };
  }
}

export async function fetchTrainers() {
  try {
    const res = await fetch(`${BASE_URL}/trainers`);
    const data = await res.json();
    return data.trainers || [];
  } catch (err) {
    console.error('fetchTrainers error:', err);
    return [];
  }
}

export async function fetchLeaders(userId) {
  try {
    const url = userId ? `${BASE_URL}/leaders?userId=${userId}` : `${BASE_URL}/leaders`;
    const res = await fetch(url);
    const data = await res.json();
    return data.leaders || [];
  } catch (err) {
    console.error('fetchLeaders error:', err);
    return [];
  }
}

export async function fetchServices() {
  try {
    const res = await fetch(`${BASE_URL}/services`);
    const data = await res.json();
    return data.services || [];
  } catch (err) {
    console.error('fetchServices error:', err);
    return [];
  }
}

export async function fetchEvents() {
  try {
    const res = await fetch(`${BASE_URL}/events`);
    const data = await res.json();
    return data.events || [];
  } catch (err) {
    console.error('fetchEvents error:', err);
    return [];
  }
}

export async function fetchGroups() {
  try {
    const res = await fetch(`${BASE_URL}/groups`);
    const data = await res.json();
    return data.groups || [];
  } catch (err) {
    console.error('fetchGroups error:', err);
    return [];
  }
}

export async function fetchOpportunities(userId) {
  try {
    const query = userId ? `?userId=${encodeURIComponent(userId)}` : '';
    const res = await fetch(`${BASE_URL}/opportunities${query}`);
    const data = await res.json();
    return data.opportunities || [];
  } catch (err) {
    console.error('fetchOpportunities error:', err);
    return [];
  }
}

export async function fetchOpportunitiesOverview(userId, filters = {}) {
  try {
    const params = new URLSearchParams();
    if (userId) params.set('userId', userId);
    if (filters.category && filters.category !== 'All') params.set('category', filters.category);
    if (filters.location) params.set('location', filters.location);
    if (filters.priceType) params.set('priceType', filters.priceType);
    if (filters.search) params.set('search', filters.search);
    if (filters.sort) params.set('sort', filters.sort);
    if (filters.page) params.set('page', filters.page);
    if (filters.limit) params.set('limit', filters.limit);
    const query = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`${BASE_URL}/opportunities${query}`, { headers: getAuthHeaders() });
    const data = await res.json();
    return {
      opportunities: data.opportunities || [],
      topOpportunities: data.topOpportunities || [],
      categoryCounts: data.categoryCounts || {},
      totalCount: data.totalCount || 0,
      totalPages: data.totalPages || 1,
      currentPage: data.currentPage || 1,
    };
  } catch (err) {
    console.error('fetchOpportunitiesOverview error:', err);
    return { opportunities: [], topOpportunities: [], categoryCounts: {}, totalCount: 0, totalPages: 1, currentPage: 1 };
  }
}

export async function fetchOpportunityDetailApi(opportunityId, userId) {
  const query = userId ? `?userId=${encodeURIComponent(userId)}` : '';
  const res = await fetch(`${BASE_URL}/opportunities/${opportunityId}${query}`, { headers: getAuthHeaders() });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Opportunity not found');
  }
  return data;
}

export async function createOpportunityApi(payload) {
  const res = await fetch(`${BASE_URL}/opportunities`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to create opportunity (HTTP ${res.status})`);
  }
  return data.opportunity;
}

export async function updateOpportunityApi(opportunityId, payload) {
  const res = await fetch(`${BASE_URL}/opportunities/${opportunityId}`, {
    method: 'PATCH',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to update opportunity (HTTP ${res.status})`);
  }
  return data.opportunity;
}

export async function deleteOpportunityApi(opportunityId, userId) {
  const res = await fetch(`${BASE_URL}/opportunities/${opportunityId}`, {
    method: 'DELETE',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ userId }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to delete opportunity (HTTP ${res.status})`);
  }
  return data;
}

export async function toggleOpportunityInterestApi(opportunityId, userId, note) {
  const res = await fetch(`${BASE_URL}/opportunities/${opportunityId}/interest`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ userId, note }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to update interest');
  }
  return data;
}

export async function toggleOpportunityBookmarkApi(opportunityId, userId) {
  const res = await fetch(`${BASE_URL}/opportunities/${opportunityId}/bookmark`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ userId }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to save opportunity');
  }
  return data;
}

export async function applyToOpportunityApi(opportunityId, payload) {
  const res = await fetch(`${BASE_URL}/opportunities/${opportunityId}/apply`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to apply');
  }
  return data;
}

export async function fetchServiceProvidersOverview(userId, filters = {}) {
  try {
    const params = new URLSearchParams();
    if (userId) params.set('userId', userId);
    if (filters.category) params.set('category', filters.category);
    if (filters.location) params.set('location', filters.location);
    if (filters.minRating) params.set('minRating', filters.minRating);
    if (filters.search) params.set('search', filters.search);
    if (filters.sort) params.set('sort', filters.sort);
    const q = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`${BASE_URL}/service-providers${q}`, { headers: getAuthHeaders() });
    const data = await res.json();
    return {
      providers: data.providers || [],
      topRated: data.topRated || [],
      categoryCounts: data.categoryCounts || {},
      totalCount: data.totalCount || (data.providers || []).length,
    };
  } catch (err) {
    console.error('fetchServiceProvidersOverview error:', err);
    return { providers: [], topRated: [], categoryCounts: {}, totalCount: 0 };
  }
}

export async function fetchServiceProviderDetailApi(providerId, userId) {
  const q = userId ? `?userId=${encodeURIComponent(userId)}` : '';
  const res = await fetch(`${BASE_URL}/service-providers/${providerId}${q}`, { headers: getAuthHeaders() });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Provider not found');
  }
  return data;
}

export async function fetchServiceOfferingDetailApi(offeringId, userId) {
  const q = userId ? `?userId=${encodeURIComponent(userId)}` : '';
  const res = await fetch(`${BASE_URL}/services/offerings/${offeringId}${q}`, { headers: getAuthHeaders() });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Service offering not found');
  }
  return data;
}

export async function registerServiceProviderApi(payload) {
  const res = await fetch(`${BASE_URL}/service-providers`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to register provider (HTTP ${res.status})`);
  }
  return data.provider;
}

export async function sendProviderPhoneOtpApi(phone) {
  const res = await fetch('/api/users/send-whatsapp-otp', {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ phone }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to send phone OTP (HTTP ${res.status})`);
  }
  return data;
}

export async function verifyProviderPhoneOtpApi(phone, otp) {
  const res = await fetch('/api/users/verify-whatsapp-otp', {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ phone, otp }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Invalid phone OTP (HTTP ${res.status})`);
  }
  return data;
}

export async function startWhatsAppVerificationApi(phone, userId = null) {
  const res = await fetch('/api/users/whatsapp-verify/start', {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ phone, userId }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to start WhatsApp verification (HTTP ${res.status})`);
  }
  return data;
}

export async function checkWhatsAppVerificationStatusApi(phone, code) {
  const params = new URLSearchParams({
    phone: String(phone || '').trim(),
    code: String(code || '').trim(),
  });
  const res = await fetch(`/api/users/whatsapp-verify/status?${params.toString()}`, {
    headers: getAuthHeaders(),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || 'Failed to check verification status');
  }
  return data;
}

export async function sendProviderEmailOtpApi(email) {
  const res = await fetch('/api/users/send-email-otp', {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ email, allowExisting: true, purpose: 'service_provider' }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to send email OTP (HTTP ${res.status})`);
  }
  return data;
}

export async function verifyProviderEmailOtpApi(email, otp) {
  const res = await fetch('/api/users/verify-email-otp', {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ email, otp }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Invalid email OTP (HTTP ${res.status})`);
  }
  return data;
}

export async function createServiceOfferingApi(providerId, payload) {
  const res = await fetch(`${BASE_URL}/service-providers/${providerId}/offerings`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to create service (HTTP ${res.status})`);
  }
  return data.offering;
}

export async function updateServiceProviderApi(providerId, payload) {
  const res = await fetch(`${BASE_URL}/service-providers/${providerId}`, {
    method: 'PATCH',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to update profile (HTTP ${res.status})`);
  }
  return data.provider;
}

export async function updateServiceOfferingApi(offeringId, payload) {
  const res = await fetch(`${BASE_URL}/services/offerings/${offeringId}`, {
    method: 'PATCH',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to update service (HTTP ${res.status})`);
  }
  return data.offering;
}

export async function deleteServiceOfferingApi(offeringId, userId) {
  const res = await fetch(`${BASE_URL}/services/offerings/${offeringId}`, {
    method: 'DELETE',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ userId }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to delete service (HTTP ${res.status})`);
  }
  return data;
}

export async function toggleLikeServiceReviewApi(reviewId, userId) {
  const res = await fetch(`${BASE_URL}/services/reviews/${reviewId}/like`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ userId }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to like review (HTTP ${res.status})`);
  }
  return data;
}

export async function addServicePortfolioItemApi(providerId, payload) {
  const res = await fetch(`${BASE_URL}/service-providers/${providerId}/portfolio`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to add portfolio item (HTTP ${res.status})`);
  }
  return data.item;
}

export async function deleteServicePortfolioItemApi(providerId, itemId, userId) {
  const res = await fetch(`${BASE_URL}/service-providers/${providerId}/portfolio/${itemId}`, {
    method: 'DELETE',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ userId }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to delete portfolio item (HTTP ${res.status})`);
  }
  return data;
}

export async function toggleFollowServiceProviderApi(providerId, userId) {
  const res = await fetch(`${BASE_URL}/service-providers/${providerId}/follow`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ userId }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to update follow status');
  }
  return data;
}

export async function bookServiceOfferingApi(payload) {
  const res = await fetch(`${BASE_URL}/services/book`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to book service');
  }
  return data.booking;
}

export async function fetchMyServiceBookingsApi(userId) {
  const q = userId ? `?userId=${encodeURIComponent(userId)}` : '';
  const res = await fetch(`${BASE_URL}/services/bookings/my${q}`, { headers: getAuthHeaders() });
  const data = await res.json();
  return data.bookings || [];
}

export async function fetchLandingOverviewApi() {
  try {
    const res = await fetch(`${BASE_URL}/landing`);
    const data = await parseJsonSafe(res);
    if (!res.ok || !data?.success) {
      throw new Error(data?.message || 'Failed to load landing data');
    }
    return data;
  } catch (err) {
    console.error('fetchLandingOverviewApi error:', err);
    return null;
  }
}

export async function addServiceReviewApi(providerId, payload) {
  const res = await fetch(`${BASE_URL}/service-providers/${providerId}/reviews`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to submit review (HTTP ${res.status})`);
  }
  return data;
}

export async function updateServiceReviewApi(reviewId, payload) {
  const res = await fetch(`${BASE_URL}/services/reviews/${reviewId}`, {
    method: 'PATCH',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to update review (HTTP ${res.status})`);
  }
  return data;
}

export async function deleteServiceReviewApi(reviewId, payload = {}) {
  const res = await fetch(`${BASE_URL}/services/reviews/${reviewId}`, {
    method: 'DELETE',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || `Failed to delete review (HTTP ${res.status})`);
  }
  return data;
}

export async function fetchPostComments(postId, userId) {
  try {
    let activeUserId = userId;
    if (!activeUserId) {
      try {
        const u = JSON.parse(localStorage.getItem('fortaa_user') || '{}');
        activeUserId = u.id || u._id;
      } catch {}
    }
    const url = `${BASE_URL}/posts/${postId}/comments${activeUserId ? `?userId=${activeUserId}` : ''}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Failed to fetch comments');
    const data = await res.json();
    return data.comments || [];
  } catch (err) {
    console.error('fetchPostComments error:', err);
    return [];
  }
}

export async function addPostCommentApi(postId, { content, userId, authorName, authorRole, authorAvatar }) {
  try {
    const res = await fetch(`${BASE_URL}/posts/${postId}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content, userId, authorName, authorRole, authorAvatar }),
    });
    const data = await res.json();
    return data;
  } catch (err) {
    console.error('addPostCommentApi error:', err);
    return { success: false, message: 'Failed to add comment' };
  }
}

export async function likePostCommentApi(commentId, userId) {
  try {
    let activeUserId = userId;
    if (!activeUserId) {
      try {
        const u = JSON.parse(localStorage.getItem('fortaa_user') || '{}');
        activeUserId = u.id || u._id;
      } catch {}
    }
    const res = await fetch(`${BASE_URL}/comments/${commentId}/like`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: activeUserId }),
    });
    return await res.json();
  } catch (err) {
    console.error('likePostCommentApi error:', err);
    return null;
  }
}

export async function deletePostCommentApi(commentId) {
  try {
    const res = await fetch(`${BASE_URL}/comments/${commentId}`, {
      method: 'DELETE',
    });
    return await res.json();
  } catch (err) {
    console.error('deletePostCommentApi error:', err);
    return null;
  }
}

export async function sharePostApi(postId, { userId, quote, repostToFeed = false }) {
  try {
    const res = await fetch(`${BASE_URL}/posts/${postId}/share`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, quote, repostToFeed }),
    });
    return await res.json();
  } catch (err) {
    console.error('sharePostApi error:', err);
    return { success: false, message: 'Failed to share post' };
  }
}

export async function reportPostApi(postId, { reporterId, reason = 'Inappropriate or misleading content' }) {
  try {
    const res = await fetch(`${BASE_URL}/posts/${postId}/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reporterId, reason }),
    });
    return await res.json();
  } catch (err) {
    console.error('reportPostApi error:', err);
    return { success: false, message: 'Failed to submit report' };
  }
}

// Dedicated Service Section Chats (isolated from general social messages)
export async function fetchServiceConversationsApi(userId) {
  const q = userId ? `?userId=${encodeURIComponent(userId)}` : '';
  const res = await fetch(`${BASE_URL}/service-chats${q}`, { headers: getAuthHeaders() });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || 'Failed to load service chats');
  }
  return {
    conversations: Array.isArray(data.conversations) ? data.conversations : [],
    unreadTotal: Number(data.unreadTotal) || 0,
  };
}

export async function startServiceConversationApi(providerId, userId, serviceTitle = null) {
  const res = await fetch(`${BASE_URL}/service-chats/start`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ providerId, userId, serviceTitle }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || 'Failed to open service chat');
  }
  return data;
}

export async function fetchServiceChatMessagesApi(conversationId, userId) {
  const q = userId ? `?userId=${encodeURIComponent(userId)}` : '';
  const res = await fetch(`${BASE_URL}/service-chats/${conversationId}/messages${q}`, {
    headers: getAuthHeaders(),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || 'Failed to load chat history');
  }
  return data;
}

export async function sendServiceChatMessageApi(conversationId, userId, text) {
  const res = await fetch(`${BASE_URL}/service-chats/${conversationId}/messages`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ userId, text }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.success) {
    throw new Error(data?.message || 'Failed to send message');
  }
  return data.message;
}
