import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { makeRedirectUri } from 'expo-auth-session';
import { BASE_URL } from './api';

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

let cachedMobileCheckoutFlag = null;

export async function fetchMobileCheckoutEnabled() {
  if (cachedMobileCheckoutFlag !== null) return cachedMobileCheckoutFlag;
  try {
    const res = await fetch(`${BASE_URL}/api/payments/config`);
    const data = await res.json().catch(() => ({}));
    cachedMobileCheckoutFlag = Boolean(res.ok && data?.checkoutEnabled);
    return cachedMobileCheckoutFlag;
  } catch {
    return false;
  }
}

async function createMobileOrder(payload) {
  const res = await fetch(`${BASE_URL}/api/payments/create-order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    throw new Error(data.message || `Unable to initiate payment (HTTP ${res.status})`);
  }
  return data;
}

async function verifyMobileOrder(payload) {
  const res = await fetch(`${BASE_URL}/api/payments/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Payment verification failed');
  }
  return data;
}

async function getMobileOrderStatus(orderUid) {
  const res = await fetch(`${BASE_URL}/api/payments/order/${encodeURIComponent(orderUid)}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) return null;
  return data.order || null;
}

function loadWebRazorpay() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

/**
 * Initiates a Razorpay payment from Expo (Native WebBrowser bridge or Web Checkout.js).
 * Falls back to onDirectFree() if the server confirms amountInr === 0.
 */
export async function processMobilePayment({ orderPayload, onDirectFree }) {
  const redirectUrl = makeRedirectUri({ scheme: 'mobileapp', path: 'payment-result' });
  const order = await createMobileOrder({ ...orderPayload, returnUrl: redirectUrl });

  if (order.free) {
    const result = typeof onDirectFree === 'function' ? await onDirectFree() : null;
    return { mode: 'free', cancelled: false, result };
  }

  if (Platform.OS === 'web') {
    const loaded = await loadWebRazorpay();
    if (!loaded || !window.Razorpay) {
      throw new Error('Could not load Razorpay Checkout.');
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
            const verified = await verifyMobileOrder({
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
      rzp.on('payment.failed', (e) => {
        if (!settled) {
          settled = true;
          reject(new Error(e?.error?.description || 'Payment failed'));
        }
      });
      rzp.open();
    });
  }

  const checkoutUrl = `${BASE_URL}/api/payments/checkout/${encodeURIComponent(order.orderUid)}?returnUrl=${encodeURIComponent(redirectUrl)}`;
  const authRes = await WebBrowser.openAuthSessionAsync(checkoutUrl, redirectUrl);

  if (authRes.type === 'success' && authRes.url) {
    const parsedUrl = String(authRes.url);
    const statusMatch = /[?&]status=([^&]+)/i.exec(parsedUrl);
    const status = statusMatch ? decodeURIComponent(statusMatch[1]).toLowerCase() : '';
    const msgMatch = /[?&]message=([^&]+)/i.exec(parsedUrl);
    const errMsg = msgMatch ? decodeURIComponent(msgMatch[1]) : '';

    if (status === 'cancelled') {
      return { mode: 'razorpay', cancelled: true };
    }
    if (status === 'failed') {
      throw new Error(errMsg || 'Payment failed');
    }
  }

  // Verify authoritative payment status on backend (handles dismiss/redirect edge cases cleanly)
  const latestOrder = await getMobileOrderStatus(order.orderUid);
  if (latestOrder?.status === 'paid') {
    return {
      mode: 'razorpay',
      cancelled: false,
      order: latestOrder,
      verified: { success: true, status: 'paid', orderUid: order.orderUid },
    };
  }

  if (authRes.type === 'cancel' || authRes.type === 'dismiss') {
    return { mode: 'razorpay', cancelled: true };
  }

  throw new Error('Payment was not completed. Please try again.');
}
