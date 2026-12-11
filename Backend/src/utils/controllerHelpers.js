const db = require('../db/db');

function parsePositiveInt(value) {
  const num = parseInt(value, 10);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function resolveActorUserId(req) {
  return (
    parsePositiveInt(req.userId) ||
    parsePositiveInt(req.body?.userId) ||
    parsePositiveInt(req.query?.userId) ||
    null
  );
}

function sanitizeStringList(value, delimiter = ',', fallback = []) {
  if (Array.isArray(value)) {
    const cleaned = value.map((item) => String(item || '').trim()).filter(Boolean);
    return cleaned.length > 0 ? cleaned : fallback;
  }
  if (typeof value === 'string' && value.trim()) {
    const cleaned = value
      .split(delimiter)
      .map((item) => item.trim())
      .filter(Boolean);
    return cleaned.length > 0 ? cleaned : fallback;
  }
  return fallback;
}

async function createUserNotification({
  userId,
  actorId = null,
  actorName = 'Fortaa Member',
  actorAvatar = null,
  type = 'system',
  message = '',
  refId = null,
}) {
  try {
    const targetUid = parsePositiveInt(userId);
    if (!targetUid || !db.isDBConnected() || (actorId && targetUid === actorId)) {
      return;
    }
    await db.query(
      `INSERT INTO notifications (user_id, actor_id, actor_name, actor_avatar, type, message, ref_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        targetUid,
        parsePositiveInt(actorId),
        String(actorName || 'Fortaa Member').slice(0, 140),
        actorAvatar || null,
        String(type).slice(0, 45),
        String(message || ''),
        parsePositiveInt(refId),
      ]
    );
  } catch (err) {
    console.warn('createUserNotification non-fatal error:', err.message);
  }
}

module.exports = {
  parsePositiveInt,
  resolveActorUserId,
  sanitizeStringList,
  createUserNotification,
};
