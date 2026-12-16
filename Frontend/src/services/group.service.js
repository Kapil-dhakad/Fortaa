// Group API service for Fortaa

const API_BASE = '/api/groups';

function authJsonHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  try {
    const token = localStorage.getItem('fortaa_token');
    if (token) headers.Authorization = `Bearer ${token}`;
  } catch {}
  return headers;
}

/**
 * Fetch all groups with membership status for current user
 */
export async function fetchGroups(userId) {
  try {
    const url = userId ? `${API_BASE}?userId=${encodeURIComponent(userId)}` : API_BASE;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
    const data = await res.json();
    return data.groups || [];
  } catch (error) {
    console.error('[group.service] fetchGroups failed:', error);
    return [];
  }
}

/**
 * Fetch groups joined by specific user
 */
export async function fetchUserGroups(userId) {
  try {
    if (!userId) return [];
    const res = await fetch(`${API_BASE}/user/${encodeURIComponent(userId)}`);
    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
    const data = await res.json();
    const list = data.groups || [];
    list.joinedGroups = data.joinedGroups || [];
    list.createdGroups = data.createdGroups || [];
    return list;
  } catch (error) {
    console.error('[group.service] fetchUserGroups failed:', error);
    return [];
  }
}

/**
 * Fetch members of a specific group
 */
export async function fetchGroupMembers(groupId) {
  try {
    const res = await fetch(`${API_BASE}/${encodeURIComponent(groupId)}/members`);
    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
    const data = await res.json();
    return data;
  } catch (error) {
    console.error('[group.service] fetchGroupMembers failed:', error);
    return { success: false, members: [], total: 0 };
  }
}

/**
 * Join a group
 */
export async function joinGroup(userId, groupId) {
  try {
    const res = await fetch(`${API_BASE}/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, groupId }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Failed to join group');
    }
    return data;
  } catch (error) {
    console.error('[group.service] joinGroup failed:', error);
    throw error;
  }
}

/**
 * Leave a group
 */
export async function leaveGroup(userId, groupId) {
  try {
    const res = await fetch(`${API_BASE}/leave`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, groupId }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Failed to leave group');
    }
    return data;
  } catch (error) {
    console.error('[group.service] leaveGroup failed:', error);
    throw error;
  }
}

/**
 * Create a new group
 */
export async function createGroup(groupData) {
  try {
    const res = await fetch(`${API_BASE}/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(groupData),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Failed to create group');
    }
    return data.group;
  } catch (error) {
    console.error('[group.service] createGroup failed:', error);
    throw error;
  }
}

/**
 * Fetch single group details with membership & counts
 */
export async function fetchGroupById(groupId, userId) {
  try {
    const q = userId ? `?userId=${encodeURIComponent(userId)}` : '';
    const res = await fetch(`${API_BASE}/${encodeURIComponent(groupId)}${q}`);
    const data = await res.json();
    return data.success ? data.group : null;
  } catch (error) {
    console.error('[group.service] fetchGroupById failed:', error);
    return null;
  }
}

/**
 * Fetch posts inside a group (available even for preview before joining)
 */
export async function fetchGroupPosts(groupId, userId) {
  try {
    const q = userId ? `?userId=${encodeURIComponent(userId)}` : '';
    const res = await fetch(`${API_BASE}/${encodeURIComponent(groupId)}/posts${q}`);
    const data = await res.json();
    return data.success ? (data.posts || []) : [];
  } catch (error) {
    console.error('[group.service] fetchGroupPosts failed:', error);
    return [];
  }
}

/**
 * Publish a post inside a group (members only)
 */
export async function createGroupPost(groupId, postData) {
  const res = await fetch(`${API_BASE}/${encodeURIComponent(groupId)}/posts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(postData),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to create post');
  }
  return data.post;
}

/**
 * Share a group invite with one or more Fortaa users in chat
 */
export async function shareGroupToUsers(groupId, { senderId, recipientIds, note }) {
  const res = await fetch(`${API_BASE}/${encodeURIComponent(groupId)}/share`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ senderId, recipientIds, note }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to share group');
  }
  return data;
}

/**
 * Promote/Demote a member (Make Admin / Dismiss Admin) — Admin only
 */
export async function updateGroupMemberRole(groupId, targetUserId, { actorUserId, role }) {
  const res = await fetch(
    `${API_BASE}/${encodeURIComponent(groupId)}/members/${encodeURIComponent(targetUserId)}/role`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actorUserId, role }),
    }
  );
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to update member role');
  }
  return data;
}

/**
 * Remove a member from a group — Admin only
 */
export async function removeGroupMember(groupId, targetUserId, actorUserId) {
  const res = await fetch(
    `${API_BASE}/${encodeURIComponent(groupId)}/members/${encodeURIComponent(targetUserId)}?actorUserId=${encodeURIComponent(actorUserId)}`,
    {
      method: 'DELETE',
      headers: authJsonHeaders(),
      body: JSON.stringify({ actorUserId }),
    }
  );
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to remove member');
  }
  return data;
}

/**
 * Add members directly to a group — Admin only (WhatsApp style)
 */
export async function addGroupMembers(groupId, { actorUserId, memberIds }) {
  const res = await fetch(`${API_BASE}/${encodeURIComponent(groupId)}/members`, {
    method: 'POST',
    headers: authJsonHeaders(),
    body: JSON.stringify({ actorUserId, memberIds }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to add members');
  }
  return data;
}

/**
 * Update group name / category / description — Admin only
 */
export async function updateGroupDetails(groupId, { actorUserId, name, description, category }) {
  const res = await fetch(`${API_BASE}/${encodeURIComponent(groupId)}`, {
    method: 'PATCH',
    headers: authJsonHeaders(),
    body: JSON.stringify({ actorUserId, name, description, category }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to update group details');
  }
  return data;
}
