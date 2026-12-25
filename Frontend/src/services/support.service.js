import toast from 'react-hot-toast';
import { getSocket } from './socket.service';

const BASE_URL = '/api/support';

/**
 * Submit user support query
 */
export async function submitSupportQuery(data) {
  try {
    const res = await fetch(`${BASE_URL}/query`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    });
    return await res.json();
  } catch (err) {
    console.error('submitSupportQuery error:', err);
    return { success: false, message: 'Network error. Please try again.' };
  }
}

/**
 * Fetch all support queries for Admin Dashboard
 */
export async function fetchSupportQueries() {
  try {
    const res = await fetch(`${BASE_URL}/queries`);
    if (!res.ok) throw new Error('Failed to fetch support queries');
    return await res.json();
  } catch (err) {
    console.error('fetchSupportQueries error:', err);
    return { success: false, queries: [], unreadCount: 0 };
  }
}

/**
 * Fetch messages for logged-in user's support chat
 */
export async function fetchUserSupportMessages(userId, email) {
  try {
    const params = new URLSearchParams();
    if (userId) params.append('userId', userId);
    if (email) params.append('email', email);

    const res = await fetch(`${BASE_URL}/user-messages?${params.toString()}`);
    if (!res.ok) throw new Error('Failed to fetch user support messages');
    const data = await res.json();
    return data.messages || [];
  } catch (err) {
    console.error('fetchUserSupportMessages error:', err);
    return [];
  }
}

/**
 * Admin replies to or resolves a support query
 */
export async function replySupportQuery(id, reply, status = 'Resolved') {
  try {
    const res = await fetch(`${BASE_URL}/reply/${id}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ reply, status }),
    });
    return await res.json();
  } catch (err) {
    console.error('replySupportQuery error:', err);
    return { success: false, message: 'Failed to send reply' };
  }
}

/**
 * Mark a query as read
 */
export async function markSupportQueryRead(id) {
  try {
    const res = await fetch(`${BASE_URL}/read/${id}`, {
      method: 'PATCH',
    });
    return await res.json();
  } catch (err) {
    console.error('markSupportQueryRead error:', err);
    return { success: false };
  }
}

/**
 * Fetch unread count for Admin topbar chat badge
 */
export async function fetchUnreadSupportCount() {
  try {
    const res = await fetch(`${BASE_URL}/unread-count`);
    if (!res.ok) throw new Error('Failed to fetch unread count');
    const data = await res.json();
    return data.count || 0;
  } catch (err) {
    console.error('fetchUnreadSupportCount error:', err);
    return 0;
  }
}

export async function markAllSupportRead() {
  try {
    const res = await fetch(`${BASE_URL}/mark-all-read`, { method: 'PATCH' });
    return await res.json();
  } catch (err) {
    console.error('markAllSupportRead error:', err);
    return { success: false };
  }
}

export async function deleteSupportQuery(id) {
  try {
    const res = await fetch(`${BASE_URL}/${id}`, { method: 'DELETE' });
    return await res.json();
  } catch (err) {
    console.error('deleteSupportQuery error:', err);
    return { success: false, message: 'Failed to delete query' };
  }
}

export async function markSupportBatchRead(ids) {
  try {
    const res = await fetch(`${BASE_URL}/read-batch`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids }),
    });
    return await res.json();
  } catch (err) {
    console.error('markSupportBatchRead error:', err);
    return { success: false };
  }
}

export async function deleteSupportThread(ids) {
  try {
    const res = await fetch(`${BASE_URL}/delete-thread`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids }),
    });
    return await res.json();
  } catch (err) {
    console.error('deleteSupportThread error:', err);
    return { success: false, message: 'Failed to delete conversation' };
  }
}

/**
 * Subscribe Admin UI to instant Socket.IO support alerts & unread count sync
 */
export function subscribeToAdminSupportEvents({
  onNewQuery,
  onUnreadCount,
  showToast = true,
} = {}) {
  const socket = getSocket();
  if (!socket) return () => {};

  const handleNewQuery = (newQuery) => {
    if (showToast && newQuery) {
      const sender = newQuery.name || 'User';
      const topic = newQuery.subject || 'Support Message';
      toast.success(`New support message from ${sender}: ${topic}`, {
        id: `support-msg-${newQuery.id || Date.now()}`,
        duration: 5000,
      });
    }
    onNewQuery?.(newQuery);
  };

  const handleUnreadUpdated = (payload) => {
    if (typeof payload?.count === 'number') {
      onUnreadCount?.(payload.count);
    }
  };

  socket.on('new_support_query', handleNewQuery);
  socket.on('support_unread_updated', handleUnreadUpdated);

  return () => {
    socket.off('new_support_query', handleNewQuery);
    socket.off('support_unread_updated', handleUnreadUpdated);
  };
}
