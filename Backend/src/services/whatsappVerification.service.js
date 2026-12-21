const db = require('../db/db');
const { formatPhoneNumber, sendMetaWhatsAppMessage } = require('./whatsapp.service');

// Fallback in-memory session map when PostgreSQL is unavailable
const memorySessions = new Map();
let tableReady = false;

async function ensureVerificationTable() {
  if (tableReady || !db.isDBConnected()) return;
  await db.query(`
    CREATE TABLE IF NOT EXISTS whatsapp_verifications (
      id SERIAL PRIMARY KEY,
      phone VARCHAR(30) NOT NULL,
      code VARCHAR(12) NOT NULL,
      user_id INT,
      verified BOOLEAN DEFAULT FALSE,
      verified_at TIMESTAMP,
      expires_at TIMESTAMP NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_wa_verif_phone_code ON whatsapp_verifications (phone, code);
  `);
  tableReady = true;
}

function getLast10Digits(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

/**
 * Starts a free user-initiated WhatsApp verification session (₹0 incoming flow).
 */
async function createVerificationSession({ phone, userId = null }) {
  const standardPhone = formatPhoneNumber(phone);
  const code = Math.floor(100000 + Math.random() * 900000).toString();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

  if (db.isDBConnected()) {
    await ensureVerificationTable();
    await db.query(
      `INSERT INTO whatsapp_verifications (phone, code, user_id, verified, expires_at)
       VALUES ($1, $2, $3, FALSE, $4)`,
      [standardPhone, code, userId ? Number(userId) : null, expiresAt]
    );
  } else {
    memorySessions.set(`${standardPhone}:${code}`, {
      phone: standardPhone,
      code,
      userId: userId ? Number(userId) : null,
      verified: false,
      expiresAt: expiresAt.getTime(),
    });
  }

  const botNumber = formatPhoneNumber(process.env.WHATSAPP_BOT_NUMBER || '');
  const verifyText = `Verify Fortaa: ${code}`;
  const whatsappUrl = botNumber
    ? `https://wa.me/${botNumber}?text=${encodeURIComponent(verifyText)}`
    : null;

  return {
    phone: standardPhone,
    code,
    expiresAt: expiresAt.toISOString(),
    botNumber: botNumber || null,
    botConfigured: Boolean(botNumber),
    verifyText,
    whatsappUrl,
  };
}

/**
 * Checks whether a user-initiated WhatsApp verification code has been confirmed via webhook.
 */
async function checkVerificationStatus({ phone, code }) {
  const standardPhone = formatPhoneNumber(phone);
  const cleanCode = String(code || '').trim();
  if (!standardPhone || !cleanCode) {
    return { verified: false, expired: false };
  }

  if (db.isDBConnected()) {
    await ensureVerificationTable();
    const res = await db.query(
      `SELECT verified, expires_at
       FROM whatsapp_verifications
       WHERE (phone = $1 OR RIGHT(phone, 10) = $2)
         AND code = $3
       ORDER BY id DESC
       LIMIT 1`,
      [standardPhone, getLast10Digits(standardPhone), cleanCode]
    );
    if (res.rows.length === 0) {
      return { verified: false, expired: false };
    }
    const row = res.rows[0];
    const expired = !row.verified && new Date(row.expires_at).getTime() < Date.now();
    return { verified: Boolean(row.verified), expired };
  }

  const mem = memorySessions.get(`${standardPhone}:${cleanCode}`);
  if (!mem) return { verified: false, expired: false };
  return {
    verified: Boolean(mem.verified),
    expired: !mem.verified && mem.expiresAt < Date.now(),
  };
}

/**
 * Processes an incoming Meta WhatsApp Cloud API webhook message and verifies matching phone/code.
 */
async function completeVerificationByWebhook({ senderPhone, messageText }) {
  const senderLast10 = getLast10Digits(senderPhone);
  const match = String(messageText || '').match(/\b(\d{6})\b/);
  if (!senderLast10 || !match) {
    return { matched: false, reason: 'NO_CODE_OR_SENDER' };
  }

  const code = match[1];
  let matchedUserId = null;
  let matchedPhone = formatPhoneNumber(senderPhone);

  if (db.isDBConnected()) {
    await ensureVerificationTable();
    const res = await db.query(
      `UPDATE whatsapp_verifications
       SET verified = TRUE, verified_at = NOW()
       WHERE id = (
         SELECT id FROM whatsapp_verifications
         WHERE code = $1
           AND RIGHT(phone, 10) = $2
           AND expires_at > NOW()
         ORDER BY id DESC
         LIMIT 1
       )
       RETURNING user_id, phone`,
      [code, senderLast10]
    );
    if (res.rows.length === 0) {
      return { matched: false, reason: 'NOT_FOUND_OR_MISMATCH' };
    }
    matchedUserId = res.rows[0].user_id;
    matchedPhone = res.rows[0].phone;

    if (matchedUserId) {
      await db.query(
        `UPDATE users
         SET mobile_verified = TRUE,
             whatsapp_number = COALESCE(NULLIF(whatsapp_number, ''), $2)
         WHERE id = $1`,
        [matchedUserId, matchedPhone]
      );
    }
  } else {
    let found = null;
    for (const session of memorySessions.values()) {
      if (
        session.code === code &&
        getLast10Digits(session.phone) === senderLast10 &&
        session.expiresAt > Date.now()
      ) {
        session.verified = true;
        found = session;
        break;
      }
    }
    if (!found) {
      return { matched: false, reason: 'NOT_FOUND_OR_MISMATCH' };
    }
    matchedUserId = found.userId;
    matchedPhone = found.phone;
  }

  // Send a free 24-hour customer-service reply confirming verification (if API credentials exist)
  if (process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_ACCESS_TOKEN) {
    await sendMetaWhatsAppMessage(
      senderPhone,
      '✅ *Verified on FORTAA!*\n\nYour phone number has been verified. Return to the FORTAA app or website to finish your submission.'
    );
  }

  return { matched: true, phone: matchedPhone, userId: matchedUserId };
}

module.exports = {
  createVerificationSession,
  checkVerificationStatus,
  completeVerificationByWebhook,
};
