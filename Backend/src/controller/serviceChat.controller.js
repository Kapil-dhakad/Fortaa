const db = require('../db/db');
const {
  parsePositiveInt,
  resolveActorUserId,
  createUserNotification,
} = require('../utils/controllerHelpers');

const CONVERSATION_SELECT_SQL = `
  SELECT
    sc.*,
    sp.name AS provider_name,
    sp.specialization AS provider_specialization,
    sp.category AS provider_category,
    sp.avatar_url AS provider_avatar,
    sp.is_online AS provider_is_online,
    sp.user_id AS linked_provider_user_id,
    cu.name AS client_name,
    cu.avatar_url AS client_avatar
  FROM service_conversations sc
  JOIN service_providers sp ON sp.id = sc.provider_id
  JOIN users cu ON cu.id = sc.client_user_id
`;

function formatConversationRow(row, currentUserId) {
  const effectiveProviderUid = row.provider_user_id || row.linked_provider_user_id || null;
  const isProviderSide =
    Boolean(currentUserId && effectiveProviderUid && Number(effectiveProviderUid) === Number(currentUserId)) &&
    Number(row.client_user_id) !== Number(currentUserId);

  return {
    id: row.id,
    provider_id: row.provider_id,
    provider_user_id: effectiveProviderUid,
    client_user_id: row.client_user_id,
    service_title: row.service_title || null,
    last_message: row.last_message || '',
    last_message_at: row.last_message_at,
    created_at: row.created_at,
    provider_name: row.provider_name,
    provider_specialization: row.provider_specialization,
    provider_category: row.provider_category,
    provider_avatar: row.provider_avatar,
    client_name: row.client_name,
    client_avatar: row.client_avatar,
    role: isProviderSide ? 'provider' : 'client',
    peer_name: isProviderSide ? row.client_name : row.provider_name,
    peer_avatar: isProviderSide ? row.client_avatar : row.provider_avatar,
    peer_subtitle: isProviderSide
      ? row.service_title || 'Client Service Inquiry'
      : row.provider_specialization || row.provider_category || 'Service Provider',
    peer_user_id: isProviderSide ? row.client_user_id : effectiveProviderUid,
    unread_count: Number(row.unread_count) || 0,
  };
}

function canParticipateInConversation(row, userId) {
  if (!row || !userId) return false;
  const uid = Number(userId);
  const provUid = row.provider_user_id || row.linked_provider_user_id;
  return Number(row.client_user_id) === uid || (provUid && Number(provUid) === uid);
}

// 1. List Service Conversations for current user (both client inquiries & provider inbox)
async function getServiceConversations(req, res) {
  try {
    const activeUserId = resolveActorUserId(req);
    if (!activeUserId) {
      return res.status(401).json({ success: false, message: 'Please sign in to view service chats' });
    }
    if (!db.isDBConnected()) {
      return res.status(200).json({ success: true, conversations: [], unreadTotal: 0 });
    }

    const result = await db.query(
      `SELECT
        base.*,
        (
          SELECT COUNT(*)::int
          FROM service_chat_messages m
          WHERE m.conversation_id = base.id
            AND m.is_read = FALSE
            AND m.sender_user_id <> $1
        ) AS unread_count
      FROM (${CONVERSATION_SELECT_SQL}) base
      WHERE base.client_user_id = $1
         OR base.provider_user_id = $1
         OR base.linked_provider_user_id = $1
      ORDER BY COALESCE(base.last_message_at, base.created_at) DESC, base.id DESC`,
      [activeUserId]
    );

    const conversations = (result.rows || []).map((row) => formatConversationRow(row, activeUserId));
    const unreadTotal = conversations.reduce((sum, c) => sum + (c.unread_count || 0), 0);

    return res.status(200).json({
      success: true,
      conversations,
      unreadTotal,
    });
  } catch (error) {
    console.error('getServiceConversations error:', error);
    return res.status(500).json({ success: false, message: 'Failed to load service chats' });
  }
}

// 2. Start or open a Service Chat Conversation with a Provider
async function startServiceConversation(req, res) {
  try {
    const activeUserId = resolveActorUserId(req);
    const providerId = parsePositiveInt(req.body?.providerId);
    const serviceTitle = req.body?.serviceTitle ? String(req.body.serviceTitle).trim().slice(0, 175) : null;

    if (!activeUserId) {
      return res.status(401).json({ success: false, message: 'Please sign in to message this provider' });
    }
    if (!providerId) {
      return res.status(400).json({ success: false, message: 'Valid provider ID is required' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    const userRes = await db.query('SELECT id FROM users WHERE id = $1', [activeUserId]);
    if (userRes.rows.length === 0) {
      return res.status(401).json({ success: false, message: 'User session invalid. Please log in again.' });
    }

    const provRes = await db.query(
      'SELECT id, user_id, name, specialization FROM service_providers WHERE id = $1',
      [providerId]
    );
    if (provRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Service provider not found' });
    }

    const provider = provRes.rows[0];
    if (provider.user_id && Number(provider.user_id) === Number(activeUserId)) {
      return res.status(200).json({
        success: true,
        isSelfProvider: true,
        conversation: null,
        message: 'Opening your provider service inbox',
      });
    }

    const upsertRes = await db.query(
      `INSERT INTO service_conversations (provider_id, provider_user_id, client_user_id, service_title)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (provider_id, client_user_id)
       DO UPDATE SET
         provider_user_id = COALESCE(EXCLUDED.provider_user_id, service_conversations.provider_user_id),
         service_title = COALESCE(EXCLUDED.service_title, service_conversations.service_title)
       RETURNING id`,
      [provider.id, provider.user_id || null, activeUserId, serviceTitle]
    );

    const convId = upsertRes.rows[0].id;
    const detailRes = await db.query(
      `SELECT base.*, 0::int AS unread_count FROM (${CONVERSATION_SELECT_SQL}) base WHERE base.id = $1`,
      [convId]
    );

    const msgRes = await db.query(
      `SELECT m.*, u.name AS sender_name, u.avatar_url AS sender_avatar
       FROM service_chat_messages m
       JOIN users u ON u.id = m.sender_user_id
       WHERE m.conversation_id = $1
       ORDER BY m.created_at ASC, m.id ASC
       LIMIT 200`,
      [convId]
    );

    return res.status(200).json({
      success: true,
      isSelfProvider: false,
      conversation: formatConversationRow(detailRes.rows[0], activeUserId),
      messages: msgRes.rows || [],
    });
  } catch (error) {
    console.error('startServiceConversation error:', error);
    return res.status(500).json({ success: false, message: 'Failed to open service chat' });
  }
}

// 3. Get Messages for a Service Conversation (+ mark incoming as read)
async function getServiceChatMessages(req, res) {
  try {
    const activeUserId = resolveActorUserId(req);
    const convId = parsePositiveInt(req.params.conversationId);

    if (!activeUserId) {
      return res.status(401).json({ success: false, message: 'Please sign in to read service messages' });
    }
    if (!convId) {
      return res.status(400).json({ success: false, message: 'Invalid conversation ID' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    const convRes = await db.query(`${CONVERSATION_SELECT_SQL} WHERE sc.id = $1`, [convId]);
    if (convRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Service chat not found' });
    }
    const convRow = convRes.rows[0];
    if (!canParticipateInConversation(convRow, activeUserId)) {
      return res.status(403).json({ success: false, message: 'Access denied to this service conversation' });
    }

    await db.query(
      `UPDATE service_chat_messages
       SET is_read = TRUE
       WHERE conversation_id = $1 AND sender_user_id <> $2 AND is_read = FALSE`,
      [convId, activeUserId]
    );

    const msgsRes = await db.query(
      `SELECT m.*, u.name AS sender_name, u.avatar_url AS sender_avatar
       FROM service_chat_messages m
       JOIN users u ON u.id = m.sender_user_id
       WHERE m.conversation_id = $1
       ORDER BY m.created_at ASC, m.id ASC
       LIMIT 300`,
      [convId]
    );

    const io = req.app.get('io');
    if (io) {
      io.to(`service_conv_${convId}`).emit('service_chat_read', {
        conversationId: convId,
        readerId: activeUserId,
      });
    }

    return res.status(200).json({
      success: true,
      conversation: formatConversationRow({ ...convRow, unread_count: 0 }, activeUserId),
      messages: msgsRes.rows || [],
    });
  } catch (error) {
    console.error('getServiceChatMessages error:', error);
    return res.status(500).json({ success: false, message: 'Failed to load chat history' });
  }
}

// 4. Send a Service Chat Message (+ broadcast via Socket.IO in real time)
async function sendServiceChatMessage(req, res) {
  try {
    const activeUserId = resolveActorUserId(req);
    const convId = parsePositiveInt(req.params.conversationId);
    const rawText = req.body?.text;

    if (!activeUserId) {
      return res.status(401).json({ success: false, message: 'Please sign in to send messages' });
    }
    if (!convId || !rawText || !String(rawText).trim()) {
      return res.status(400).json({ success: false, message: 'Message text is required' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    const cleanText = String(rawText).trim().slice(0, 2000);
    const convRes = await db.query(`${CONVERSATION_SELECT_SQL} WHERE sc.id = $1`, [convId]);
    if (convRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Service chat not found' });
    }

    const convRow = convRes.rows[0];
    if (!canParticipateInConversation(convRow, activeUserId)) {
      return res.status(403).json({ success: false, message: 'Access denied to this service conversation' });
    }

    const effectiveProviderUid = convRow.provider_user_id || convRow.linked_provider_user_id || null;
    const senderRole =
      effectiveProviderUid &&
      Number(effectiveProviderUid) === Number(activeUserId) &&
      Number(convRow.client_user_id) !== Number(activeUserId)
        ? 'provider'
        : 'client';

    const insRes = await db.query(
      `INSERT INTO service_chat_messages (conversation_id, sender_user_id, sender_role, text, is_read)
       VALUES ($1, $2, $3, $4, FALSE)
       RETURNING *`,
      [convId, activeUserId, senderRole, cleanText]
    );

    await db.query(
      `UPDATE service_conversations
       SET last_message = $1, last_message_at = CURRENT_TIMESTAMP
       WHERE id = $2`,
      [cleanText.slice(0, 300), convId]
    );

    const senderRes = await db.query('SELECT name, avatar_url FROM users WHERE id = $1', [activeUserId]);
    const sender = senderRes.rows[0] || {};
    const savedMessage = {
      ...insRes.rows[0],
      sender_name: sender.name || 'Fortaa Member',
      sender_avatar: sender.avatar_url || null,
    };

    const recipientUserId =
      senderRole === 'provider' ? convRow.client_user_id : effectiveProviderUid;

    const io = req.app.get('io');
    if (io) {
      io.to(`service_conv_${convId}`).emit('service_chat_message', savedMessage);
      if (recipientUserId) {
        io.to(`room_${String(recipientUserId)}`).emit('service_chat_notification', {
          conversationId: convId,
          providerId: convRow.provider_id,
          message: savedMessage,
        });
      }
    }

    if (recipientUserId) {
      createUserNotification({
        userId: recipientUserId,
        actorId: activeUserId,
        actorName: sender.name || 'Fortaa Member',
        actorAvatar: sender.avatar_url || null,
        type: 'service_message',
        message: `New service inquiry message: "${cleanText.slice(0, 80)}"`,
        refId: convRow.provider_id,
      });
    }

    return res.status(201).json({
      success: true,
      message: savedMessage,
    });
  } catch (error) {
    console.error('sendServiceChatMessage error:', error);
    return res.status(500).json({ success: false, message: 'Failed to send service message' });
  }
}

module.exports = {
  getServiceConversations,
  startServiceConversation,
  getServiceChatMessages,
  sendServiceChatMessage,
};
