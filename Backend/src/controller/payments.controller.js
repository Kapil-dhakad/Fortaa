const crypto = require('crypto');
const db = require('../db/db');
const {
  parsePositiveInt,
  resolveActorUserId,
  createUserNotification,
} = require('../utils/controllerHelpers');
const {
  getRazorpayConfig,
  parsePriceToInr,
  createRazorpayOrder,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} = require('../services/razorpay.service');
const { applyGatewayPayoutUpdate, notifyPayoutUser } = require('../services/payoutLifecycle.service');

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildPublicOrigin(req) {
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.get('host') || 'fortaa.com').split(',')[0].trim();
  return `${proto}://${host}`;
}

/**
 * Idempotently marks a payment_orders row paid and finalizes the linked Service Booking or Paid Opportunity.
 */
async function finalizePaidOrder(client, orderRow, razorpayPaymentId, razorpaySignature = null) {
  if (orderRow.status === 'paid') {
    return { alreadyPaid: true, order: orderRow, entityResult: null };
  }

  const updOrder = await client.query(
    `UPDATE payment_orders
     SET status = 'paid',
         razorpay_payment_id = COALESCE($1, razorpay_payment_id),
         razorpay_signature = COALESCE($2, razorpay_signature),
         paid_at = COALESCE(paid_at, NOW()),
         updated_at = NOW()
     WHERE id = $3
     RETURNING *`,
    [razorpayPaymentId || null, razorpaySignature || null, orderRow.id]
  );
  const updatedOrder = updOrder.rows[0];
  const meta = updatedOrder.metadata && typeof updatedOrder.metadata === 'object' ? updatedOrder.metadata : {};
  let entityResult = null;

  if (updatedOrder.entity_type === 'service_booking') {
    const providerId = parsePositiveInt(updatedOrder.provider_id || meta.providerId);
    const offeringId = parsePositiveInt(meta.offeringId) || null;
    const serviceTitle = String(meta.serviceTitle || 'Service Booking').trim();
    const customerName = String(meta.customerName || 'Fortaa Member').trim();
    const customerPhone = String(meta.customerPhone || '').trim();
    const customerEmail = String(meta.customerEmail || '').trim();
    const preferredDate = String(meta.preferredDate || '').trim();
    const packageTier = String(meta.packageTier || 'Standard').trim();
    const quotedPrice = String(meta.quotedPrice || `₹${updatedOrder.amount_inr}`).trim();
    const notes = String(meta.notes || '').trim();

    const ins = await client.query(
      `INSERT INTO service_bookings (
        provider_id, offering_id, service_title, user_id, customer_name,
        customer_phone, customer_email, preferred_date, package_tier, quoted_price,
        notes, status, payment_status, payment_order_id, razorpay_payment_id, paid_amount
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'Confirmed','paid',$12,$13,$14)
      RETURNING *`,
      [
        providerId,
        offeringId,
        serviceTitle,
        updatedOrder.user_id || null,
        customerName,
        customerPhone,
        customerEmail,
        preferredDate,
        packageTier,
        quotedPrice,
        notes,
        updatedOrder.id,
        razorpayPaymentId || null,
        updatedOrder.amount_inr,
      ]
    );
    entityResult = { type: 'service_booking', booking: ins.rows[0] };

    await client.query('UPDATE payment_orders SET entity_id = $1 WHERE id = $2', [ins.rows[0].id, updatedOrder.id]);

    if (providerId) {
      const provRes = await client.query('SELECT user_id FROM service_providers WHERE id = $1', [providerId]);
      const provUserId = provRes.rows[0]?.user_id;
      if (provUserId) {
        await createUserNotification({
          userId: provUserId,
          actorId: updatedOrder.user_id || null,
          actorName: customerName,
          type: 'service_booking',
          message: `paid ₹${Number(updatedOrder.amount_inr).toLocaleString('en-IN')} & booked "${serviceTitle}"`,
          refId: ins.rows[0].id,
        });
      }
    }
  } else if (updatedOrder.entity_type === 'opportunity') {
    const oppId = parsePositiveInt(updatedOrder.entity_id || meta.opportunityId);
    const activeUserId = updatedOrder.user_id;
    let updatedCount = null;

    if (oppId) {
      if (activeUserId) {
        const existingInt = await client.query(
          'SELECT id FROM opportunity_interests WHERE opportunity_id = $1 AND user_id = $2',
          [oppId, activeUserId]
        );
        if (existingInt.rows.length === 0) {
          await client.query(
            `INSERT INTO opportunity_interests (
              opportunity_id, user_id, note, payment_status, payment_order_id, razorpay_payment_id, paid_amount
            ) VALUES ($1,$2,$3,'paid',$4,$5,$6)`,
            [
              oppId,
              activeUserId,
              String(meta.note || 'Paid Opportunity Registration'),
              updatedOrder.id,
              razorpayPaymentId || null,
              updatedOrder.amount_inr,
            ]
          );
          const cntUpd = await client.query(
            'UPDATE opportunities SET interested_count = COALESCE(interested_count, 0) + 1 WHERE id = $1 RETURNING interested_count, host_id, title',
            [oppId]
          );
          updatedCount = cntUpd.rows[0]?.interested_count ?? null;
          if (cntUpd.rows[0]?.host_id) {
            await createUserNotification({
              userId: cntUpd.rows[0].host_id,
              actorId: activeUserId,
              actorName: String(meta.customerName || 'Fortaa Member'),
              type: 'opportunity_interest',
              message: `paid ₹${Number(updatedOrder.amount_inr).toLocaleString('en-IN')} & joined "${cntUpd.rows[0].title}"`,
              refId: oppId,
            });
          }
        } else {
          await client.query(
            `UPDATE opportunity_interests
             SET payment_status = 'paid',
                 payment_order_id = $1,
                 razorpay_payment_id = $2,
                 paid_amount = $3
             WHERE opportunity_id = $4 AND user_id = $5`,
            [updatedOrder.id, razorpayPaymentId || null, updatedOrder.amount_inr, oppId, activeUserId]
          );
          const cntRes = await client.query('SELECT interested_count FROM opportunities WHERE id = $1', [oppId]);
          updatedCount = cntRes.rows[0]?.interested_count ?? null;
        }
      } else {
        const cntUpd = await client.query(
          'UPDATE opportunities SET interested_count = COALESCE(interested_count, 0) + 1 WHERE id = $1 RETURNING interested_count',
          [oppId]
        );
        updatedCount = cntUpd.rows[0]?.interested_count ?? null;
      }

      entityResult = {
        type: 'opportunity',
        opportunityId: oppId,
        interested: true,
        interested_count: updatedCount,
      };
    }
  } else if (updatedOrder.entity_type === 'ad_campaign') {
    const campaignId = parsePositiveInt(updatedOrder.entity_id || meta.campaignId);
    if (campaignId) {
      const invoiceNumber = `INV-FT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${updatedOrder.id}`;
      await client.query(
        `UPDATE ad_campaigns
         SET status = 'PENDING_REVIEW',
             payment_method = 'razorpay',
             payment_status = 'paid',
             invoice_number = $1,
             updated_at = NOW()
         WHERE id = $2`,
        [invoiceNumber, campaignId]
      );
      await client.query(
        `INSERT INTO ad_wallet_transactions (
          user_id, campaign_id, tx_type, amount_inr, balance_after, payment_order_id, gateway_ref, invoice_number, note
        ) VALUES ($1, $2, 'direct_checkout', $3, (SELECT COALESCE(wallet_balance, 0) FROM advertiser_profiles WHERE user_id = $1), $4, $5, $6, $7)`,
        [
          updatedOrder.user_id,
          campaignId,
          updatedOrder.amount_inr,
          updatedOrder.id,
          razorpayPaymentId || null,
          invoiceNumber,
          `Razorpay Checkout for Campaign #${campaignId}`,
        ]
      );
      entityResult = { type: 'ad_campaign', campaignId, invoiceNumber };
    }
  } else if (updatedOrder.entity_type === 'ad_wallet_topup') {
    const activeUserId = updatedOrder.user_id;
    if (activeUserId) {
      const invoiceNumber = `INV-FT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${updatedOrder.id}`;
      const profUpd = await client.query(
        `UPDATE advertiser_profiles
         SET wallet_balance = COALESCE(wallet_balance, 0) + $1, updated_at = NOW()
         WHERE user_id = $2
         RETURNING wallet_balance`,
        [updatedOrder.amount_inr, activeUserId]
      );
      const nextBalance = Number(profUpd.rows[0]?.wallet_balance || updatedOrder.amount_inr);
      await client.query(
        `INSERT INTO ad_wallet_transactions (
          user_id, tx_type, amount_inr, balance_after, payment_order_id, gateway_ref, invoice_number, note
        ) VALUES ($1, 'wallet_topup', $2, $3, $4, $5, $6, 'Fortaa Ad Wallet Top-Up')`,
        [activeUserId, updatedOrder.amount_inr, nextBalance, updatedOrder.id, razorpayPaymentId || null, invoiceNumber]
      );
      entityResult = { type: 'ad_wallet_topup', walletBalance: nextBalance, invoiceNumber };
    }
  }

  return { alreadyPaid: false, order: updatedOrder, entityResult };
}

/**
 * GET /api/payments/config
 */
async function getPaymentConfig(req, res) {
  const cfg = getRazorpayConfig();
  return res.status(200).json({
    success: true,
    configured: cfg.checkoutEnabled,
    checkoutEnabled: cfg.checkoutEnabled,
    keyId: cfg.checkoutEnabled ? cfg.keyId : '',
    mode: cfg.mode,
    xConfigured: cfg.xConfigured,
    currency: 'INR',
  });
}

/**
 * POST /api/payments/create-order
 * Server calculates authoritative price from DB and initializes a Razorpay order.
 */
async function createPaymentOrder(req, res) {
  try {
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    const cfg = getRazorpayConfig();
    if (!cfg.checkoutEnabled) {
      return res.status(200).json({
        success: true,
        free: true,
        checkoutEnabled: false,
        amountInr: 0,
        amountPaise: 0,
      });
    }

    const body = req.body || {};
    const entityType = String(body.entityType || '').trim();
    const activeUserId = resolveActorUserId(req) || parsePositiveInt(body.userId) || null;
    const returnUrl = String(body.returnUrl || '').trim();

    if (!['service_booking', 'opportunity'].includes(entityType)) {
      return res.status(400).json({ success: false, message: 'Unsupported payment entityType' });
    }

    let amountInr = 0;
    let providerId = null;
    let entityId = null;
    let displayTitle = 'Fortaa Order';
    let displayDesc = 'Fortaa Marketplace Payment';
    let metadata = {};

    if (entityType === 'service_booking') {
      providerId = parsePositiveInt(body.providerId);
      const offeringId = parsePositiveInt(body.offeringId) || null;
      const customerName = String(body.customerName || '').trim();

      if (!providerId || !customerName) {
        return res.status(400).json({ success: false, message: 'Provider and customer name are required' });
      }

      const provRes = await db.query('SELECT id, user_id, name FROM service_providers WHERE id = $1', [providerId]);
      if (provRes.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Service provider not found' });
      }

      let dbPriceRaw = body.quotedPrice || '';
      let dbTitle = String(body.serviceTitle || 'Service Booking').trim();

      if (offeringId) {
        const offRes = await db.query(
          'SELECT id, title, price, price_unit FROM service_offerings WHERE id = $1 AND provider_id = $2',
          [offeringId, providerId]
        );
        if (offRes.rows.length === 0) {
          return res.status(404).json({ success: false, message: 'Service offering not found' });
        }
        dbTitle = offRes.rows[0].title;
        dbPriceRaw = offRes.rows[0].price;
      }

      amountInr = parsePriceToInr(dbPriceRaw);
      displayTitle = dbTitle;
      displayDesc = `Service Booking with ${provRes.rows[0].name}`;
      metadata = {
        providerId,
        offeringId,
        serviceTitle: dbTitle,
        customerName,
        customerPhone: String(body.customerPhone || '').trim(),
        customerEmail: String(body.customerEmail || '').trim(),
        preferredDate: String(body.preferredDate || '').trim(),
        packageTier: String(body.packageTier || 'Standard').trim(),
        quotedPrice: String(dbPriceRaw || '').trim(),
        notes: String(body.notes || '').trim(),
      };
    } else if (entityType === 'opportunity') {
      entityId = parsePositiveInt(body.opportunityId);
      if (!entityId) {
        return res.status(400).json({ success: false, message: 'Valid opportunityId is required' });
      }

      const oppRes = await db.query(
        'SELECT id, title, price, price_amount, is_free, status FROM opportunities WHERE id = $1',
        [entityId]
      );
      if (oppRes.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Opportunity not found' });
      }
      const opp = oppRes.rows[0];
      if (opp.status === 'closed') {
        return res.status(400).json({ success: false, message: 'Opportunity is closed' });
      }

      const rawAmt = Number(opp.price_amount) > 0 ? Number(opp.price_amount) : parsePriceToInr(opp.price);
      amountInr = opp.is_free ? 0 : rawAmt;
      displayTitle = opp.title;
      displayDesc = `Opportunity Registration: ${opp.title}`;
      metadata = {
        opportunityId: opp.id,
        title: opp.title,
        customerName: String(body.customerName || '').trim(),
        customerPhone: String(body.customerPhone || '').trim(),
        customerEmail: String(body.customerEmail || '').trim(),
        note: String(body.note || '').trim(),
      };
    }

    if (amountInr <= 0) {
      return res.status(200).json({
        success: true,
        free: true,
        amountInr: 0,
        amountPaise: 0,
      });
    }

    const cfgCheck = getRazorpayConfig();
    if (!cfgCheck.configured) {
      return res.status(503).json({
        success: false,
        code: 'PAYMENT_GATEWAY_NOT_CONFIGURED',
        message: 'Razorpay payment gateway is not configured yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Backend/.env.',
      });
    }

    const amountPaise = Math.max(100, Math.round(amountInr * 100));
    const orderUid = `ord_${crypto.randomBytes(10).toString('hex')}`;
    const receipt = `ft_${entityType === 'service_booking' ? 'srv' : 'opp'}_${Date.now()}`;

    const rzpOrder = await createRazorpayOrder({
      amountPaise,
      currency: 'INR',
      receipt,
      notes: {
        entityType,
        orderUid,
        ...(entityId ? { opportunityId: String(entityId) } : {}),
        ...(providerId ? { providerId: String(providerId) } : {}),
      },
    });

    await db.query(
      `INSERT INTO payment_orders (
        order_uid, user_id, entity_type, entity_id, provider_id,
        amount_paise, amount_inr, currency, gateway, razorpay_order_id,
        status, receipt, return_url, metadata
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,'INR','razorpay',$8,'created',$9,$10,$11)`,
      [
        orderUid,
        activeUserId,
        entityType,
        entityId,
        providerId,
        amountPaise,
        amountInr,
        rzpOrder.id,
        receipt,
        returnUrl || null,
        JSON.stringify({ ...metadata, displayTitle, displayDesc }),
      ]
    );

    const origin = buildPublicOrigin(req);
    return res.status(201).json({
      success: true,
      free: false,
      configured: true,
      mode: cfgCheck.mode,
      keyId: cfgCheck.keyId,
      orderUid,
      razorpayOrderId: rzpOrder.id,
      amountPaise,
      amountInr,
      currency: 'INR',
      name: 'FORTAA',
      description: displayDesc,
      prefill: {
        name: metadata.customerName || '',
        email: metadata.customerEmail || '',
        contact: metadata.customerPhone || '',
      },
      checkoutPageUrl: `${origin}/api/payments/checkout/${orderUid}`,
    });
  } catch (error) {
    console.error('createPaymentOrder error:', error);
    return res.status(error.statusCode || 500).json({
      success: false,
      code: error.code || 'ORDER_CREATE_FAILED',
      message: error.message || 'Failed to initiate payment order',
    });
  }
}

/**
 * POST /api/payments/verify
 * Verifies Razorpay signature and finalizes the linked booking or opportunity registration.
 */
async function verifyPayment(req, res) {
  if (!db.isDBConnected()) {
    return res.status(503).json({ success: false, message: 'Database unavailable' });
  }

  const {
    orderUid = '',
    razorpayOrderId = '',
    razorpayPaymentId = '',
    razorpaySignature = '',
  } = req.body || {};

  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    return res.status(400).json({ success: false, message: 'Missing Razorpay verification fields' });
  }

  const isSignatureValid = verifyRazorpayPaymentSignature({
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
  });

  if (!isSignatureValid) {
    return res.status(400).json({ success: false, message: 'Invalid payment signature verification failed' });
  }

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    const orderRes = await client.query(
      `SELECT * FROM payment_orders
       WHERE razorpay_order_id = $1 OR ($2 <> '' AND order_uid = $2)
       FOR UPDATE`,
      [razorpayOrderId, String(orderUid || '').trim()]
    );

    if (orderRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Payment order not found' });
    }

    const result = await finalizePaidOrder(client, orderRes.rows[0], razorpayPaymentId, razorpaySignature);
    await client.query('COMMIT');

    return res.status(200).json({
      success: true,
      alreadyPaid: result.alreadyPaid,
      orderUid: result.order.order_uid,
      status: 'paid',
      entityResult: result.entityResult,
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('verifyPayment error:', error);
    return res.status(500).json({ success: false, message: 'Failed to verify and confirm payment' });
  } finally {
    client.release();
  }
}

/**
 * GET /api/payments/checkout/:orderUid
 * Hosted Razorpay Checkout bridge for MobileApp Expo WebBrowser (supports UPI apps + Card + NetBanking).
 */
async function renderMobileCheckoutPage(req, res) {
  try {
    if (!db.isDBConnected()) {
      return res.status(503).send('Database unavailable');
    }

    const orderUid = String(req.params.orderUid || '').trim();
    const orderRes = await db.query('SELECT * FROM payment_orders WHERE order_uid = $1', [orderUid]);
    if (orderRes.rows.length === 0) {
      return res.status(404).send('Order not found');
    }

    const order = orderRes.rows[0];
    const cfg = getRazorpayConfig();
    const returnUrl = String(req.query.returnUrl || order.return_url || 'mobileapp://payment-result').trim();
    const meta = order.metadata && typeof order.metadata === 'object' ? order.metadata : {};

    if (order.status === 'paid') {
      const sep = returnUrl.includes('?') ? '&' : '?';
      return res.redirect(`${returnUrl}${sep}status=success&orderUid=${encodeURIComponent(orderUid)}`);
    }

    const safeCfg = JSON.stringify({
      keyId: cfg.keyId,
      orderUid,
      razorpayOrderId: order.razorpay_order_id,
      amountPaise: order.amount_paise,
      currency: order.currency || 'INR',
      amountInr: Number(order.amount_inr || 0),
      description: String(meta.displayDesc || 'Fortaa Payment'),
      prefillName: String(meta.customerName || ''),
      prefillEmail: String(meta.customerEmail || ''),
      prefillContact: String(meta.customerPhone || ''),
      returnUrl,
    });

    return res.setHeader('Content-Type', 'text/html; charset=utf-8').send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>FORTAA Secure Checkout</title>
  <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
  <style>
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #F5F3FF; color: #1E1B4B; display: flex; min-height: 100vh; align-items: center; justify-content: center; padding: 20px; }
    .card { background: #FFFFFF; border-radius: 18px; padding: 24px; max-width: 380px; width: 100%; box-shadow: 0 18px 40px rgba(48, 2, 126, 0.14); text-align: center; }
    .badge { display: inline-block; background: #EDE9FE; color: #5A2CE4; font-weight: 700; font-size: 12px; padding: 4px 10px; border-radius: 999px; margin-bottom: 10px; }
    .amt { font-size: 30px; font-weight: 800; margin: 8px 0 4px; color: #30027E; }
    .desc { font-size: 14px; color: #64748B; margin-bottom: 20px; }
    .btn { width: 100%; border: none; border-radius: 12px; background: linear-gradient(90deg, #4F24FF, #9F21FE); color: #FFFFFF; font-size: 15px; font-weight: 700; padding: 13px 16px; cursor: pointer; }
    .btn-sec { margin-top: 10px; width: 100%; border: 1px solid #CBD5E1; border-radius: 12px; background: #FFFFFF; color: #475569; font-size: 14px; font-weight: 600; padding: 11px 16px; cursor: pointer; }
    .status { font-size: 13px; color: #475569; margin-top: 12px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">FORTAA SECURE CHECKOUT</div>
    <div class="amt">₹${escapeHtml(Number(order.amount_inr || 0).toLocaleString('en-IN'))}</div>
    <div class="desc">${escapeHtml(meta.displayDesc || 'Fortaa Payment')}</div>
    <button id="pay-btn" class="btn" onclick="openCheckout()">Pay Now with Razorpay</button>
    <button class="btn-sec" onclick="goBack('cancelled')">Cancel &amp; Return to App</button>
    <div id="status" class="status">Opening Razorpay payment options...</div>
  </div>
  <script>
    const CFG = ${safeCfg};
    function goBack(status, extra) {
      const sep = CFG.returnUrl.includes('?') ? '&' : '?';
      let target = CFG.returnUrl + sep + 'status=' + encodeURIComponent(status) + '&orderUid=' + encodeURIComponent(CFG.orderUid);
      if (extra) target += '&message=' + encodeURIComponent(extra);
      window.location.href = target;
    }
    function openCheckout() {
      if (typeof Razorpay === 'undefined') {
        document.getElementById('status').textContent = 'Unable to load Razorpay. Check your internet connection.';
        return;
      }
      const rzp = new Razorpay({
        key: CFG.keyId,
        amount: CFG.amountPaise,
        currency: CFG.currency,
        name: 'FORTAA',
        description: CFG.description,
        order_id: CFG.razorpayOrderId,
        prefill: { name: CFG.prefillName, email: CFG.prefillEmail, contact: CFG.prefillContact },
        theme: { color: '#6220FE' },
        modal: {
          ondismiss: function () { goBack('cancelled'); }
        },
        handler: async function (resp) {
          document.getElementById('status').textContent = 'Verifying payment...';
          try {
            const verifyRes = await fetch('/api/payments/verify', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                orderUid: CFG.orderUid,
                razorpayOrderId: resp.razorpay_order_id,
                razorpayPaymentId: resp.razorpay_payment_id,
                razorpaySignature: resp.razorpay_signature
              })
            });
            const data = await verifyRes.json();
            if (verifyRes.ok && data.success) {
              document.getElementById('status').textContent = 'Payment verified! Returning to Fortaa...';
              goBack('success');
            } else {
              goBack('failed', data.message || 'Verification failed');
            }
          } catch (e) {
            goBack('failed', e.message || 'Network verification error');
          }
        }
      });
      rzp.on('payment.failed', function (err) {
        goBack('failed', err && err.error ? err.error.description : 'Payment failed');
      });
      rzp.open();
    }
    window.addEventListener('load', function () { setTimeout(openCheckout, 350); });
  </script>
</body>
</html>`);
  } catch (error) {
    console.error('renderMobileCheckoutPage error:', error);
    return res.status(500).send('Checkout error');
  }
}

/**
 * GET /api/payments/order/:orderUid
 */
async function getOrderStatus(req, res) {
  try {
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }
    const orderUid = String(req.params.orderUid || '').trim();
    const orderRes = await db.query(
      `SELECT id, order_uid, entity_type, entity_id, provider_id, amount_inr, currency, status,
              razorpay_order_id, razorpay_payment_id, paid_at, created_at
       FROM payment_orders WHERE order_uid = $1`,
      [orderUid]
    );
    if (orderRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }
    return res.status(200).json({ success: true, order: orderRes.rows[0] });
  } catch (error) {
    console.error('getOrderStatus error:', error);
    return res.status(500).json({ success: false, message: 'Failed to load order status' });
  }
}

/**
 * GET /api/payments/my
 */
async function getMyPayments(req, res) {
  try {
    const activeUserId = resolveActorUserId(req);
    if (!activeUserId) {
      return res.status(401).json({ success: false, message: 'Login required' });
    }
    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }
    const rowsRes = await db.query(
      `SELECT id, order_uid, entity_type, entity_id, provider_id, amount_inr, currency, status,
              razorpay_order_id, razorpay_payment_id, metadata->>'displayTitle' AS title, paid_at, created_at
       FROM payment_orders
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [activeUserId]
    );
    return res.status(200).json({ success: true, payments: rowsRes.rows || [] });
  } catch (error) {
    console.error('getMyPayments error:', error);
    return res.status(500).json({ success: false, message: 'Failed to load payment history' });
  }
}

/**
 * POST /api/payments/webhook
 * Handles Razorpay server-to-server events (payment.captured, payment.failed, order.paid).
 */
async function handleRazorpayWebhook(req, res) {
  try {
    const sig = req.headers['x-razorpay-signature'];
    const raw = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
    if (!verifyRazorpayWebhookSignature(raw, sig)) {
      return res.status(400).json({ success: false, message: 'Invalid webhook signature' });
    }

    if (!db.isDBConnected()) {
      return res.status(503).json({ success: false, message: 'Database unavailable' });
    }

    const event = req.body?.event;
    const paymentEntity = req.body?.payload?.payment?.entity;
    const orderId = paymentEntity?.order_id;
    const paymentId = paymentEntity?.id;

    if (orderId && (event === 'payment.captured' || event === 'order.paid')) {
      const client = await db.pool.connect();
      try {
        await client.query('BEGIN');
        const orderRes = await client.query('SELECT * FROM payment_orders WHERE razorpay_order_id = $1 FOR UPDATE', [orderId]);
        if (orderRes.rows.length > 0) {
          await finalizePaidOrder(client, orderRes.rows[0], paymentId, null);
        }
        await client.query('COMMIT');
      } catch (e) {
        await client.query('ROLLBACK');
        throw e;
      } finally {
        client.release();
      }
    } else if (orderId && event === 'payment.failed') {
      await db.query(
        `UPDATE payment_orders
         SET status = CASE WHEN status = 'paid' THEN 'paid' ELSE 'failed' END,
             failure_reason = $1,
             updated_at = NOW()
         WHERE razorpay_order_id = $2`,
        [paymentEntity?.error_description || 'Payment failed', orderId]
      );
    } else if (['payout.processed', 'payout.reversed', 'payout.failed', 'payout.rejected'].includes(event)) {
      const payoutEntity = req.body?.payload?.payout?.entity;
      const gwPayoutId = payoutEntity?.id;
      if (gwPayoutId) {
        let notifyInfo = null;
        const client = await db.pool.connect();
        try {
          await client.query('BEGIN');
          const pRes = await client.query(
            'SELECT * FROM payout_requests WHERE gateway_payout_id = $1 FOR UPDATE',
            [gwPayoutId]
          );
          if (pRes.rows.length > 0) {
            const pRow = pRes.rows[0];
            const nextGwStatus = event.replace('payout.', '');
            const outcome = await applyGatewayPayoutUpdate(client, {
              payoutRow: pRow,
              nextGatewayStatus: nextGwStatus,
              utrNumber: payoutEntity?.utr || null,
              failureReason: payoutEntity?.failure_reason || payoutEntity?.status_details?.description || '',
            });
            if (outcome.changed && outcome.notificationMessage) {
              notifyInfo = { userId: pRow.user_id, message: outcome.notificationMessage, payoutId: pRow.id };
            }
          }
          await client.query('COMMIT');
        } catch (e) {
          await client.query('ROLLBACK');
          throw e;
        } finally {
          client.release();
        }
        if (notifyInfo) {
          await notifyPayoutUser(notifyInfo.userId, notifyInfo.message, notifyInfo.payoutId);
        }
      }
    }

    return res.status(200).json({ success: true });
  } catch (error) {
    console.error('handleRazorpayWebhook error:', error);
    return res.status(500).json({ success: false, message: 'Webhook processing error' });
  }
}

module.exports = {
  getPaymentConfig,
  createPaymentOrder,
  verifyPayment,
  renderMobileCheckoutPage,
  getOrderStatus,
  getMyPayments,
  handleRazorpayWebhook,
};
