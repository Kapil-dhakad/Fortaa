export const SCENIC_BANNERS = [
  'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=600&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=600&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=600&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1519681393784-d120267933ba?w=600&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=600&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1432405972618-c60b0225b8f9?w=600&auto=format&fit=crop&q=80',
];

/**
 * Resolve a user's profile cover URL cleanly, preserving custom uploaded covers
 * and falling back to a consistent per-user scenic banner across cards and modals.
 */
export function resolveLeaderCoverUrl(userObj, fallbackIndex = 0) {
  const raw = userObj?.cover_url || userObj?.coverUrl || userObj?.cover;
  if (raw && typeof raw === 'string' && raw.trim()) {
    const trimmed = raw.trim();
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      return trimmed;
    }
    if (trimmed.startsWith('/')) {
      return `https://fortaa.com${trimmed}`;
    }
    return trimmed;
  }

  const rawId = parseInt(userObj?.id ?? userObj?.user_id, 10);
  const idx =
    !isNaN(rawId) && rawId >= 0
      ? rawId % SCENIC_BANNERS.length
      : Math.abs(fallbackIndex) % SCENIC_BANNERS.length;
  return SCENIC_BANNERS[idx];
}
