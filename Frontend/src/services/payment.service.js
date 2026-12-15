function buildAuthHeaders() {
  const token = localStorage.getItem('fortaa_token');
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export function parsePriceToInr(rawPrice) {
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

export function loadRazorpayScript() {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.getElementById('razorpay-checkout-js');
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.id = 'razorpay-checkout-js';
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

let cachedCheckoutFlag = null;

export async function fetchPaymentCheckoutEnabled() {
  if (cachedCheckoutFlag !== null) return cachedCheckoutFlag;
  try {
    const res = await fetch('/api/payments/config', { credentials: 'include' });
    const data = await res.json().catch(() => ({}));
    cachedCheckoutFlag = Boolean(res.ok && data?.checkoutEnabled);
    return cachedCheckoutFlag;
  } catch {
    return false;
  }
}

export async function createPaymentOrderApi(payload) {
  const res = await fetch('/api/payments/create-order', {
    method: 'POST',
    headers: buildAuthHeaders(),
    credentials: 'include',
    body: JSON.stringify(payload || {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    const err = new Error(data.message || 'Unable to initiate payment order');
    err.code = data.code;
    throw err;
  }
  return data;
}

export async function verifyPaymentApi(payload) {
  const res = await fetch('/api/payments/verify', {
    method: 'POST',
    headers: buildAuthHeaders(),
    credentials: 'include',
    body: JSON.stringify(payload || {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Payment verification failed');
  }
  return data;
}

/**
 * Initiates a backend Razorpay order; executes onDirectFree when free/unpriced,
 * otherwise launches Razorpay Checkout modal and verifies payment signature.
 */
export async function processWebPayment({ orderPayload, onDirectFree }) {
  const order = await createPaymentOrderApi(orderPayload);
  if (order.free) {
    const freeResult = typeof onDirectFree === 'function' ? await onDirectFree() : null;
    return { mode: 'free', cancelled: false, result: freeResult };
  }

  const loaded = await loadRazorpayScript();
  if (!loaded || !window.Razorpay) {
    throw new Error('Failed to load Razorpay Checkout. Check your internet connection.');
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    const rzp = new window.Razorpay({
      key: order.keyId,
      amount: order.amountPaise,
      currency: order.currency || 'INR',
      name: order.name || 'FORTAA',
      description: order.description || 'Fortaa Payment',
      order_id: order.razorpayOrderId,
      prefill: order.prefill || {},
      theme: { color: '#6220FE' },
      modal: {
        ondismiss: () => {
          if (!settled) {
            settled = true;
            resolve({ mode: 'razorpay', cancelled: true });
          }
        },
      },
      handler: async (response) => {
        try {
          const verified = await verifyPaymentApi({
            orderUid: order.orderUid,
            razorpayOrderId: response.razorpay_order_id,
            razorpayPaymentId: response.razorpay_payment_id,
            razorpaySignature: response.razorpay_signature,
          });
          if (!settled) {
            settled = true;
            resolve({ mode: 'razorpay', cancelled: false, order, verified });
          }
        } catch (err) {
          if (!settled) {
            settled = true;
            reject(err);
          }
        }
      },
    });

    rzp.on('payment.failed', (errResp) => {
      if (!settled) {
        settled = true;
        reject(new Error(errResp?.error?.description || 'Payment failed'));
      }
    });

    rzp.open();
  });
}
