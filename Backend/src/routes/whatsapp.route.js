const express = require('express');
const router = express.Router();
const { completeVerificationByWebhook } = require('../services/whatsappVerification.service');

/**
 * GET /api/whatsapp/webhook
 * Meta WhatsApp Cloud API webhook verification handshake.
 */
router.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  const expectedToken = String(process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || 'fortaa_wa_verify_2026').trim();

  if (mode === 'subscribe' && token === expectedToken && challenge) {
    return res.status(200).send(String(challenge));
  }
  return res.status(403).json({ success: false, message: 'Webhook verification failed' });
});

/**
 * POST /api/whatsapp/webhook
 * Receives incoming user-initiated WhatsApp messages from Meta Cloud API (₹0 cost).
 */
router.post('/webhook', async (req, res) => {
  try {
    const entries = Array.isArray(req.body?.entry) ? req.body.entry : [];
    for (const entry of entries) {
      const changes = Array.isArray(entry?.changes) ? entry.changes : [];
      for (const change of changes) {
        const messages = Array.isArray(change?.value?.messages) ? change.value.messages : [];
        for (const msg of messages) {
          if (msg?.type === 'text' && msg?.from && msg?.text?.body) {
            await completeVerificationByWebhook({
              senderPhone: msg.from,
              messageText: msg.text.body,
            });
          }
        }
      }
    }
  } catch (err) {
    console.error('[WhatsApp Webhook Error]:', err);
  }
  return res.status(200).send('EVENT_RECEIVED');
});

module.exports = router;
