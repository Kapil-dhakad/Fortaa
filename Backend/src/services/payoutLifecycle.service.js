const db = require('../db/db');

const FAILURE_GATEWAY_STATES = new Set(['reversed', 'failed', 'rejected', 'cancelled']);

/**
 * Atomically transitions a payout_requests row from RazorpayX gateway state updates
 * (processed -> paid with UTR, or reversed/failed/rejected -> rejected + wallet refund).
 * Caller must pass a locked DB client inside a BEGIN transaction.
 */
async function applyGatewayPayoutUpdate(client, { payoutRow, nextGatewayStatus, utrNumber = null, failureReason = '' }) {
  if (!payoutRow) return { changed: false, status: null, payout: null };

  const gwStatus = String(nextGatewayStatus || '').trim().toLowerCase();
  const isFailure = FAILURE_GATEWAY_STATES.has(gwStatus);
  const isSuccess = gwStatus === 'processed';

  if (isSuccess) {
    if (payoutRow.status === 'paid' && payoutRow.gateway_status === 'processed' && (!utrNumber || payoutRow.utr_number === utrNumber)) {
      return { changed: false, status: 'paid', payout: payoutRow };
    }

    const upd = await client.query(
      `UPDATE payout_requests
       SET status = 'paid',
           gateway_status = 'processed',
           utr_number = COALESCE(NULLIF($1, ''), utr_number),
           processed_at = COALESCE(processed_at, NOW())
       WHERE id = $2
       RETURNING *`,
      [utrNumber || '', payoutRow.id]
    );
    const updated = upd.rows[0];
    const utrPart = updated.utr_number ? ` (UTR: ${updated.utr_number})` : '';
    return {
      changed: true,
      status: 'paid',
      payout: updated,
      notificationMessage: `Your withdrawal of ₹${updated.amount} has been credited${utrPart}!`,
    };
  }

  if (isFailure) {
    if (payoutRow.status === 'rejected') {
      return { changed: false, status: 'rejected', payout: payoutRow };
    }

    const reasonText = String(failureReason || `Gateway payout ${gwStatus}`).trim().slice(0, 280);
    const upd = await client.query(
      `UPDATE payout_requests
       SET status = 'rejected',
           gateway_status = $1,
           admin_note = COALESCE(NULLIF($2, ''), admin_note),
           processed_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [gwStatus, reasonText, payoutRow.id]
    );

    const refundAmt = Number(payoutRow.amount || 0);
    const walletRes = await client.query(
      `UPDATE users
       SET wallet_balance = COALESCE(wallet_balance, 0) + $1
       WHERE id = $2
       RETURNING wallet_balance::float8 AS wallet_balance`,
      [refundAmt, payoutRow.user_id]
    );
    const newBalance = Number(walletRes.rows[0]?.wallet_balance || 0);

    await client.query(
      `INSERT INTO wallet_transactions (user_id, type, amount, balance_after, reference_type, reference_id, description)
       VALUES ($1, 'refund', $2, $3, 'payout_request', $4, $5)`,
      [
        payoutRow.user_id,
        refundAmt,
        newBalance,
        payoutRow.id,
        `Payout ${gwStatus} & auto-refunded (${reasonText})`,
      ]
    );

    return {
      changed: true,
      status: 'rejected',
      payout: upd.rows[0],
      notificationMessage: `Your withdrawal of ₹${payoutRow.amount} could not be processed (${reasonText}) and has been refunded to your wallet.`,
    };
  }

  const upd = await client.query(
    `UPDATE payout_requests
     SET status = CASE WHEN status = 'paid' THEN 'paid' ELSE 'processing' END,
         gateway_status = COALESCE(NULLIF($1, ''), gateway_status)
     WHERE id = $2
     RETURNING *`,
    [gwStatus || 'processing', payoutRow.id]
  );

  return {
    changed: true,
    status: upd.rows[0].status,
    payout: upd.rows[0],
    notificationMessage: null,
  };
}

/**
 * Sends a non-blocking payout_update notification to the user.
 */
async function notifyPayoutUser(userId, message, payoutId) {
  if (!userId || !message) return;
  try {
    await db.query(
      `INSERT INTO notifications (user_id, actor_id, actor_name, type, message, ref_id, is_read)
       VALUES ($1, NULL, 'Fortaa Wallet', 'payout_update', $2, $3, FALSE)`,
      [userId, message, payoutId]
    );
  } catch {
    // Non-blocking notification
  }
}

module.exports = {
  FAILURE_GATEWAY_STATES,
  applyGatewayPayoutUpdate,
  notifyPayoutUser,
};
