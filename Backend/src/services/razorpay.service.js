const crypto = require('crypto');

const RAZORPAY_API_BASE = 'https://api.razorpay.com/v1';

/**
 * Reads active Razorpay API credentials and determines gateway mode.
 */
function getRazorpayConfig() {
  const keyId = String(process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = String(process.env.RAZORPAY_KEY_SECRET || '').trim();
  const webhookSecret = String(process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  const xAccountNumber = String(process.env.RAZORPAYX_ACCOUNT_NUMBER || '').trim();
  const configured = Boolean(keyId && keySecret);
  const checkoutEnabled = Boolean(
    configured && String(process.env.RAZORPAY_CHECKOUT_ENABLED || '').trim().toLowerCase() === 'true'
  );
  const mode = !configured
    ? 'unconfigured'
    : keyId.startsWith('rzp_live_')
    ? 'live'
    : 'test';

  return {
    configured,
    checkoutEnabled,
    keyId,
    keySecret,
    webhookSecret,
    xAccountNumber,
    xConfigured: Boolean(configured && xAccountNumber),
    mode,
  };
}

/**
 * Parses price labels such as "₹5,999", "2,500 /Project", "Free" into numeric INR.
 */
function parsePriceToInr(rawPrice) {
  if (typeof rawPrice === 'number') {
    return Number.isFinite(rawPrice) && rawPrice > 0 ? Math.round(rawPrice * 100) / 100 : 0;
  }
  const str = String(rawPrice || '').trim();
  if (!str || /free|contact|negotiable/i.test(str)) return 0;
  const cleaned = str.replace(/,/g, '');
  const match = cleaned.match(/(\d+(?:\.\d{1,2})?)/);
  if (!match) return 0;
  const num = Number(match[1]);
  return Number.isFinite(num) && num > 0 ? Math.round(num * 100) / 100 : 0;
}

function buildBasicAuthHeader(keyId, keySecret) {
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;
}

async function callRazorpayApi(path, { method = 'POST', body = null } = {}) {
  const { configured, keyId, keySecret } = getRazorpayConfig();
  if (!configured) {
    const err = new Error('Razorpay API keys are not configured on server.');
    err.code = 'PAYMENT_GATEWAY_NOT_CONFIGURED';
    err.statusCode = 503;
    throw err;
  }

  const res = await fetch(`${RAZORPAY_API_BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: buildBasicAuthHeader(keyId, keySecret),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const desc = data?.error?.description || data?.error?.reason || `Razorpay API error (${res.status})`;
    const err = new Error(desc);
    err.code = data?.error?.code || 'RAZORPAY_API_ERROR';
    err.statusCode = res.status >= 400 && res.status < 600 ? res.status : 502;
    throw err;
  }
  return data;
}

/**
 * Creates a Razorpay Order in paise via REST API.
 */
async function createRazorpayOrder({ amountPaise, currency = 'INR', receipt, notes = {} }) {
  return callRazorpayApi('/orders', {
    method: 'POST',
    body: {
      amount: Math.round(Number(amountPaise)),
      currency,
      receipt: String(receipt || '').slice(0, 40),
      payment_capture: 1,
      notes,
    },
  });
}

function safeTimingEqualHex(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (!bufA.length || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Verifies Razorpay Checkout signature (HMAC-SHA256 of orderId|paymentId).
 */
function verifyRazorpayPaymentSignature({ razorpayOrderId, razorpayPaymentId, razorpaySignature }) {
  const { keySecret } = getRazorpayConfig();
  if (!keySecret || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) return false;
  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');
  return safeTimingEqualHex(expected, razorpaySignature);
}

/**
 * Verifies X-Razorpay-Signature webhook header against raw request body.
 */
function verifyRazorpayWebhookSignature(rawBody, signatureHeader) {
  const { webhookSecret } = getRazorpayConfig();
  if (!webhookSecret || !rawBody || !signatureHeader) return false;
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');
  return safeTimingEqualHex(expected, signatureHeader);
}

/**
 * Validates UPI ID or Bank Account + IFSC syntax strictly before accepting payout requests.
 */
function validatePayoutDestination({ method, upiId = '', accountHolder = '', bankAccount = '', ifscCode = '' }) {
  if (method === 'upi') {
    const cleanUpi = String(upiId || '').trim();
    if (!cleanUpi || !/^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,}$/.test(cleanUpi)) {
      return { valid: false, message: 'Please enter a valid UPI ID (e.g. name@okicici or 98xxxx@ybl).' };
    }
    return { valid: true };
  }

  const holder = String(accountHolder || '').trim();
  const acct = String(bankAccount || '').trim();
  const ifsc = String(ifscCode || '').trim().toUpperCase();
  if (!holder || holder.length < 2) {
    return { valid: false, message: 'Please enter a valid account holder name.' };
  }
  if (!/^\d{9,18}$/.test(acct)) {
    return { valid: false, message: 'Bank account number must be 9 to 18 digits.' };
  }
  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) {
    return { valid: false, message: 'Please enter a valid 11-character IFSC code (e.g. HDFC0001234).' };
  }
  return { valid: true };
}

/**
 * Fetches latest payout status & UTR from RazorpayX.
 */
async function fetchRazorpayXPayoutStatus(payoutId) {
  if (!payoutId) throw new Error('Gateway payout ID is required');
  const res = await callRazorpayApi(`/payouts/${encodeURIComponent(payoutId)}`, {
    method: 'GET',
  });
  return {
    id: res.id,
    status: String(res.status || 'processing').toLowerCase(),
    utr: res.utr || null,
    failureReason: res.failure_reason || res.status_details?.description || '',
  };
}

/**
 * Executes an automated UPI or IMPS/NEFT bank payout via RazorpayX.
 * Requires RAZORPAYX_ACCOUNT_NUMBER alongside RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET.
 */
async function executeRazorpayXPayout({ payout, user }) {
  const cfg = getRazorpayConfig();
  if (!cfg.xConfigured) {
    return { executed: false, mode: 'manual' };
  }

  const netInr = Number(payout.net_amount ?? payout.amount ?? 0);
  const amountPaise = Math.round(netInr * 100);
  if (amountPaise < 100) {
    throw new Error('Payout net amount must be at least ₹1 for RazorpayX.');
  }

  const contact = await callRazorpayApi('/contacts', {
    method: 'POST',
    body: {
      name: String(payout.account_holder || user?.name || `Fortaa User ${payout.user_id}`).slice(0, 50),
      email: user?.email || undefined,
      contact: user?.phone ? String(user.phone).slice(0, 15) : undefined,
      type: 'customer',
      reference_id: `fortaa_user_${payout.user_id}`,
    },
  });

  const isUpi = String(payout.method || '').toLowerCase() === 'upi' || Boolean(payout.upi_id && !payout.bank_account);
  const fundPayload = isUpi
    ? {
        contact_id: contact.id,
        account_type: 'vpa',
        vpa: { address: String(payout.upi_id || '').trim() },
      }
    : {
        contact_id: contact.id,
        account_type: 'bank_account',
        bank_account: {
          name: String(payout.account_holder || user?.name || 'Fortaa User').slice(0, 120),
          ifsc: String(payout.ifsc_code || '').trim().toUpperCase(),
          account_number: String(payout.bank_account || '').trim(),
        },
      };

  const fundAccount = await callRazorpayApi('/fund_accounts', {
    method: 'POST',
    body: fundPayload,
  });

  const rzpPayout = await callRazorpayApi('/payouts', {
    method: 'POST',
    body: {
      account_number: cfg.xAccountNumber,
      fund_account_id: fundAccount.id,
      amount: amountPaise,
      currency: 'INR',
      mode: isUpi ? 'UPI' : 'IMPS',
      purpose: 'payout',
      queue_if_low_balance: true,
      reference_id: `fortaa_payout_${payout.id}`,
      narration: 'Fortaa Wallet Payout',
    },
  });

  return {
    executed: true,
    mode: 'razorpayx',
    payoutId: rzpPayout.id,
    status: rzpPayout.status || 'processing',
    utr: rzpPayout.utr || null,
  };
}

module.exports = {
  getRazorpayConfig,
  parsePriceToInr,
  createRazorpayOrder,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
  validatePayoutDestination,
  fetchRazorpayXPayoutStatus,
  executeRazorpayXPayout,
};
