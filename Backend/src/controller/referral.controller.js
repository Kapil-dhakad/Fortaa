const jwt = require('jsonwebtoken');
const db = require('../db/db');
const {
  getReferralConfig,
  DEFAULT_LEVEL_RATES,
  DEFAULT_MIN_WITHDRAWAL,
  DEFAULT_WITHDRAWAL_MULTIPLE,
  DEFAULT_PROCESSING_FEE_PERCENT,
  calculateWithdrawalBreakdown,
  formatNumericMemberId,
  toNumericReferralCode,
} = require('../services/referral.service');
const {
  getRazorpayConfig,
  validatePayoutDestination,
  fetchRazorpayXPayoutStatus,
  executeRazorpayXPayout,
} = require('../services/razorpay.service');
const {
  applyGatewayPayoutUpdate,
  notifyPayoutUser,
} = require('../services/payoutLifecycle.service');

/**
 * Resolve authenticated user ID from JWT cookie/Authorization header,
 * falling back to explicit userId param for MobileApp session parity.
 */
function resolveUserId(req) {
  const token =
    req.cookies?.token ||
    (req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.split(' ')[1]
      : null);

  if (token) {
    try {
      const decoded = jwt.verify(
        token,
        process.env.JWT_SECRET || 'fortaa_super_secret_jwt_key_2026'
      );
      if (decoded?.id) return Number(decoded.id);
    } catch {
      // Fall through to query/body userId only if invalid/absent token isn't enforced
    }
  }

  const rawId = req.query?.userId || req.body?.userId;
  const parsed = parseInt(rawId, 10);
  return parsed > 0 ? parsed : null;
}

function getSafeOrigin(req) {
  const rawOrigin = String(req.headers.origin || req.query?.origin || '').trim();
  if (/^https?:\/\/[a-zA-Z0-9.-]+(:\d+)?$/.test(rawOrigin)) {
    return rawOrigin;
  }
  return 'https://fortaa.com';
}

function isAdminAuthorized(req) {
  const token =
    req.cookies?.admin_token ||
    req.cookies?.token ||
    (req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.split(' ')[1]
      : null);
  if (!token) return false;
  try {
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET || 'fortaa_super_secret_jwt_key_2026'
    );
    return decoded?.role === 'admin';
  } catch {
    return false;
  }
}

/**
 * GET /api/referrals/overview
 * Returns user's referral code, share link, wallet balance, and 5-level earnings breakdown.
 */
async function getReferralOverview(req, res) {
  try {
    const userId = resolveUserId(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const { levels, minWithdrawal, withdrawalMultiple, processingFeePercent } = await getReferralConfig();

    if (!db.isDBConnected()) {
      const fallbackCode = formatNumericMemberId(userId);
      return res.status(200).json({
        success: true,
        referralCode: fallbackCode,
        referralLink: `${getSafeOrigin(req)}/signup?ref=${encodeURIComponent(fallbackCode)}`,
        walletBalance: 0,
        totalEarned: 0,
        totalWithdrawn: 0,
        pendingWithdrawal: 0,
        minWithdrawal,
        withdrawalMultiple,
        processingFeePercent,
        totalNetworkCount: 0,
        invitedBy: null,
        levels: levels.map((cfg) => ({
          level: cfg.level,
          label: cfg.label,
          reward: cfg.amount,
          isActive: cfg.is_active,
          membersCount: 0,
          earnedAmount: 0,
        })),
      });
    }

    const userRes = await db.query(
      `SELECT u.id, u.name, u.member_id, u.referral_id, u.referred_by_user_id,
              COALESCE(u.wallet_balance, 0)::float8 AS wallet_balance,
              s.id AS sponsor_id, s.name AS sponsor_name, s.member_id AS sponsor_member_id
       FROM users u
       LEFT JOIN users s ON s.id = u.referred_by_user_id
       WHERE u.id = $1`,
      [userId]
    );

    if (userRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const user = userRes.rows[0];
    const referralCode = toNumericReferralCode(user.member_id, user.id);
    const referralLink = `${getSafeOrigin(req)}/signup?ref=${encodeURIComponent(referralCode)}`;

    const [treeCountRes, commSummaryRes, payoutSummaryRes] = await Promise.all([
      db.query(
        `WITH RECURSIVE downline AS (
           SELECT id, 1 AS level, ARRAY[$1::int, id] AS path
           FROM users
           WHERE referred_by_user_id = $1
           UNION ALL
           SELECT u.id, d.level + 1, d.path || u.id
           FROM users u
           INNER JOIN downline d ON u.referred_by_user_id = d.id
           WHERE d.level < 5 AND NOT (u.id = ANY(d.path))
         )
         SELECT level, COUNT(*)::int AS members_count
         FROM downline
         GROUP BY level`,
        [userId]
      ),
      db.query(
        `SELECT level, COALESCE(SUM(amount), 0)::float8 AS earned_amount
         FROM referral_commissions
         WHERE beneficiary_user_id = $1 AND status = 'credited'
         GROUP BY level`,
        [userId]
      ),
      db.query(
        `SELECT
           COALESCE(SUM(CASE WHEN status = 'paid' THEN amount ELSE 0 END), 0)::float8 AS total_withdrawn,
           COALESCE(SUM(CASE WHEN status IN ('pending', 'approved', 'processing') THEN amount ELSE 0 END), 0)::float8 AS pending_withdrawal
         FROM payout_requests
         WHERE user_id = $1`,
        [userId]
      ),
    ]);

    const memberCountMap = new Map(treeCountRes.rows.map((r) => [Number(r.level), Number(r.members_count)]));
    const earnedMap = new Map(commSummaryRes.rows.map((r) => [Number(r.level), Number(r.earned_amount)]));

    let totalNetworkCount = 0;
    let totalEarned = 0;

    const levelBreakdown = levels.map((cfg) => {
      const membersCount = memberCountMap.get(cfg.level) || 0;
      const earnedAmount = earnedMap.get(cfg.level) || 0;
      totalNetworkCount += membersCount;
      totalEarned += earnedAmount;
      return {
        level: cfg.level,
        label: cfg.label,
        reward: cfg.amount,
        isActive: cfg.is_active,
        membersCount,
        earnedAmount,
      };
    });

    const payoutStats = payoutSummaryRes.rows[0] || {};

    return res.status(200).json({
      success: true,
      referralCode,
      referralLink,
      walletBalance: Number(user.wallet_balance || 0),
      totalEarned: Number(totalEarned.toFixed(2)),
      totalWithdrawn: Number(payoutStats.total_withdrawn || 0),
      pendingWithdrawal: Number(payoutStats.pending_withdrawal || 0),
      minWithdrawal,
      withdrawalMultiple,
      processingFeePercent,
      totalNetworkCount,
        invitedBy: user.sponsor_id
          ? {
              id: user.sponsor_id,
              name: user.sponsor_name,
              memberId: toNumericReferralCode(user.sponsor_member_id, user.sponsor_id),
            }
          : null,
      levels: levelBreakdown,
    });
  } catch (err) {
    console.error('[getReferralOverview Error]:', err);
    return res.status(500).json({ success: false, message: 'Failed to load referral overview' });
  }
}

/**
 * GET /api/referrals/tree?level=all|1..5
 * Returns 5-level downline members along with commission earned from each member.
 */
async function getReferralTree(req, res) {
  try {
    const userId = resolveUserId(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    if (!db.isDBConnected()) {
      return res.status(200).json({ success: true, members: [] });
    }

    const levelFilter = req.query?.level && req.query.level !== 'all'
      ? parseInt(req.query.level, 10)
      : null;

    const params = [userId];
    let levelClause = '';
    if (levelFilter && levelFilter >= 1 && levelFilter <= 5) {
      params.push(levelFilter);
      levelClause = `WHERE d.level = $2`;
    }

    const treeRes = await db.query(
      `WITH RECURSIVE downline AS (
         SELECT id, 1 AS level, ARRAY[$1::int, id] AS path
         FROM users
         WHERE referred_by_user_id = $1
         UNION ALL
         SELECT u.id, d.level + 1, d.path || u.id
         FROM users u
         INNER JOIN downline d ON u.referred_by_user_id = d.id
         WHERE d.level < 5 AND NOT (u.id = ANY(d.path))
       )
       SELECT u.id, u.name, u.member_id, u.avatar_url,
              COALESCE(u.designation, 'Member') AS designation,
              COALESCE(u.company_brand, 'Fortaa') AS company_brand,
              u.created_at AS joined_at,
              d.level,
              COALESCE(rc.amount, 0)::float8 AS commission_earned,
              rc.status AS commission_status
       FROM downline d
       INNER JOIN users u ON u.id = d.id
       LEFT JOIN referral_commissions rc
         ON rc.beneficiary_user_id = $1
         AND rc.source_user_id = u.id
         AND rc.level = d.level
       ${levelClause}
       ORDER BY d.level ASC, u.created_at DESC
       LIMIT 200`,
      params
    );

    const members = treeRes.rows.map((r) => ({
      id: r.id,
      name: r.name,
      memberId: toNumericReferralCode(r.member_id, r.id),
      avatarUrl: r.avatar_url || null,
      designation: r.designation,
      companyBrand: r.company_brand,
      level: Number(r.level),
      commissionEarned: Number(r.commission_earned || 0),
      commissionStatus: r.commission_status || 'credited',
      joinedAt: r.joined_at,
    }));

    return res.status(200).json({ success: true, members });
  } catch (err) {
    console.error('[getReferralTree Error]:', err);
    return res.status(500).json({ success: false, message: 'Failed to load referral network' });
  }
}

/**
 * GET /api/referrals/transactions
 * Returns user's wallet transaction ledger and payout requests.
 */
async function getReferralTransactions(req, res) {
  try {
    const userId = resolveUserId(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    if (!db.isDBConnected()) {
      return res.status(200).json({ success: true, transactions: [], payouts: [] });
    }

    const [txRes, payoutRes] = await Promise.all([
      db.query(
        `SELECT id, type, amount::float8 AS amount, balance_after::float8 AS balance_after,
                reference_type, reference_id, description, created_at
         FROM wallet_transactions
         WHERE user_id = $1
         ORDER BY created_at DESC, id DESC
         LIMIT 60`,
        [userId]
      ),
      db.query(
        `SELECT id, amount::float8 AS amount,
                COALESCE(fee_percent, 0)::float8 AS fee_percent,
                COALESCE(processing_fee, 0)::float8 AS processing_fee,
                COALESCE(net_amount, amount)::float8 AS net_amount,
                method, upi_id, account_holder,
                bank_account, ifsc_code, status, admin_note,
                gateway_provider, gateway_payout_id, gateway_status, utr_number,
                created_at, processed_at
         FROM payout_requests
         WHERE user_id = $1
         ORDER BY created_at DESC, id DESC
         LIMIT 30`,
        [userId]
      ),
    ]);

    return res.status(200).json({
      success: true,
      transactions: txRes.rows,
      payouts: payoutRes.rows,
    });
  } catch (err) {
    console.error('[getReferralTransactions Error]:', err);
    return res.status(500).json({ success: false, message: 'Failed to load wallet history' });
  }
}

/**
 * POST /api/referrals/withdraw
 * Submits a withdrawal request cleanly inside a locked wallet transaction.
 */
async function requestWithdrawal(req, res) {
  if (!db.isDBConnected()) {
    return res.status(503).json({ success: false, message: 'Database unavailable' });
  }

  const userId = resolveUserId(req);
  if (!userId) {
    return res.status(401).json({ success: false, message: 'Authentication required' });
  }

  const amount = Math.round(Number(req.body?.amount || 0) * 100) / 100;
  const method = req.body?.method === 'bank' ? 'bank' : 'upi';
  const upiId = String(req.body?.upiId || '').trim();
  const accountHolder = String(req.body?.accountHolder || '').trim();
  const bankAccount = String(req.body?.bankAccount || '').trim();
  const ifscCode = String(req.body?.ifscCode || '').trim().toUpperCase();

  if (!amount || isNaN(amount) || amount <= 0) {
    return res.status(400).json({ success: false, message: 'Enter a valid withdrawal amount.' });
  }

  const destCheck = validatePayoutDestination({ method, upiId, accountHolder, bankAccount, ifscCode });
  if (!destCheck.valid) {
    return res.status(400).json({ success: false, message: destCheck.message });
  }

  let autoTriggered = false;
  let committedPayout = null;
  let walletBalanceAfter = 0;
  let cfgSnapshot = null;

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');

    const { minWithdrawal, withdrawalMultiple, processingFeePercent, autoPayoutEnabled } = await getReferralConfig(client);
    cfgSnapshot = { minWithdrawal, withdrawalMultiple, processingFeePercent, autoPayoutEnabled };
    const stepAmt = Number(withdrawalMultiple || DEFAULT_WITHDRAWAL_MULTIPLE);
    const minAmt = Math.max(DEFAULT_MIN_WITHDRAWAL, Number(minWithdrawal || DEFAULT_MIN_WITHDRAWAL));
    const feePct = Number(processingFeePercent ?? DEFAULT_PROCESSING_FEE_PERCENT);

    const userRes = await client.query(
      `SELECT id, name, email, mobile_number, COALESCE(wallet_balance, 0)::float8 AS wallet_balance
       FROM users
       WHERE id = $1
       FOR UPDATE`,
      [userId]
    );

    if (userRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const userRow = userRes.rows[0];
    const currentBalance = Number(userRow.wallet_balance || 0);

    if (amount < minAmt) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: `Minimum withdrawal amount is ₹${minAmt} (in multiples of ₹${stepAmt}).`,
      });
    }

    if (Math.round(amount * 100) % (stepAmt * 100) !== 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: `Withdrawal amount must be in multiples of ₹${stepAmt} (e.g. ₹${stepAmt}, ₹${stepAmt * 2}, ₹${stepAmt * 3}).`,
      });
    }

    if (amount > currentBalance) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: `Insufficient wallet balance. Available balance is ₹${currentBalance.toFixed(2)}.`,
      });
    }

    const { feePercent, processingFee, netAmount } = calculateWithdrawalBreakdown(amount, feePct);

    const updRes = await client.query(
      `UPDATE users
       SET wallet_balance = COALESCE(wallet_balance, 0) - $1
       WHERE id = $2
       RETURNING wallet_balance::float8 AS wallet_balance`,
      [amount, userId]
    );
    walletBalanceAfter = Number(updRes.rows[0]?.wallet_balance || 0);

    const payoutRes = await client.query(
      `INSERT INTO payout_requests (
         user_id, amount, fee_percent, processing_fee, net_amount,
         method, upi_id, account_holder, bank_account, ifsc_code, status
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'pending')
       RETURNING *`,
      [
        userId,
        amount,
        feePercent,
        processingFee,
        netAmount,
        method,
        method === 'upi' ? upiId : null,
        method === 'bank' ? accountHolder : null,
        method === 'bank' ? bankAccount : null,
        method === 'bank' ? ifscCode : null,
      ]
    );

    committedPayout = payoutRes.rows[0];
    const destLabel = method === 'upi' ? upiId : `A/C ••••${bankAccount.slice(-4)}`;

    await client.query(
      `INSERT INTO wallet_transactions (user_id, type, amount, balance_after, reference_type, reference_id, description)
       VALUES ($1, 'withdrawal', $2, $3, 'payout_request', $4, $5)`,
      [
        userId,
        amount,
        walletBalanceAfter,
        committedPayout.id,
        `Withdrawal request to ${destLabel} (${feePercent}% fee: ₹${processingFee.toFixed(2)}, Net payout: ₹${netAmount.toFixed(2)})`,
      ]
    );

    await client.query('COMMIT');

    // If Admin enabled instant Auto-Payout & RazorpayX is configured, dispatch outside lock cleanly
    if (cfgSnapshot.autoPayoutEnabled && getRazorpayConfig().xConfigured) {
      try {
        const gw = await executeRazorpayXPayout({
          payout: committedPayout,
          user: { id: userRow.id, name: userRow.name, email: userRow.email, phone: userRow.mobile_number },
        });
        if (gw.executed) {
          autoTriggered = true;
          const nextStatus = gw.status === 'processed' ? 'paid' : 'processing';
          const gwUpd = await db.query(
            `UPDATE payout_requests
             SET status = $1,
                 gateway_provider = 'razorpayx',
                 gateway_payout_id = $2,
                 gateway_status = $3,
                 utr_number = COALESCE(NULLIF($4, ''), utr_number),
                 processed_at = NOW()
             WHERE id = $5
             RETURNING *`,
            [nextStatus, gw.payoutId, gw.status, gw.utr || '', committedPayout.id]
          );
          committedPayout = gwUpd.rows[0];
        }
      } catch (gwErr) {
        const refundClient = await db.pool.connect();
        try {
          await refundClient.query('BEGIN');
          const lockP = await refundClient.query('SELECT * FROM payout_requests WHERE id = $1 FOR UPDATE', [committedPayout.id]);
          const refOut = await applyGatewayPayoutUpdate(refundClient, {
            payoutRow: lockP.rows[0],
            nextGatewayStatus: 'failed',
            failureReason: gwErr.message || 'Auto payout failed',
          });
          await refundClient.query('COMMIT');
          if (refOut.notificationMessage) {
            await notifyPayoutUser(userId, refOut.notificationMessage, committedPayout.id);
          }
        } catch (rollbackErr) {
          await refundClient.query('ROLLBACK');
          console.error('[autoPayoutRefund Error]:', rollbackErr);
        } finally {
          refundClient.release();
        }
        return res.status(502).json({
          success: false,
          message: `Payout could not be processed (${gwErr.message || 'Gateway error'}). Amount refunded to wallet.`,
        });
      }
    }

    return res.status(201).json({
      success: true,
      autoTriggered,
      message: autoTriggered
        ? `Withdrawal of ₹${amount} initiated via RazorpayX (Net payout: ₹${committedPayout.net_amount})!`
        : `Withdrawal request for ₹${amount} submitted! ${feePercent}% processing fee (₹${processingFee.toFixed(2)}) deducted — Net payout: ₹${netAmount.toFixed(2)}.`,
      walletBalance: walletBalanceAfter,
      feePercent,
      processingFee,
      netAmount,
      payout: committedPayout,
    });
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {}
    console.error('[requestWithdrawal Error]:', err);
    return res.status(500).json({ success: false, message: 'Failed to submit withdrawal request' });
  } finally {
    client.release();
  }
}

/**
 * GET /api/referrals/admin/summary
 * Admin overview of payouts, distributed commissions, and level configuration.
 */
async function getAdminReferralSummary(req, res) {
  try {
    if (!db.isDBConnected()) {
      return res.status(200).json({
        success: true,
        summary: {
          totalCommissionsPaid: 0,
          totalUsersWithSponsor: 0,
          pendingPayoutCount: 0,
          pendingPayoutAmount: 0,
          minWithdrawal: DEFAULT_MIN_WITHDRAWAL,
          withdrawalMultiple: DEFAULT_WITHDRAWAL_MULTIPLE,
          processingFeePercent: DEFAULT_PROCESSING_FEE_PERCENT,
        },
        levels: DEFAULT_LEVEL_RATES,
        payouts: [],
      });
    }

    const [
      { levels, minWithdrawal, withdrawalMultiple, processingFeePercent, autoPayoutEnabled },
      commRes,
      sponsoredRes,
      payoutStatsRes,
      payoutsRes,
    ] =
      await Promise.all([
        getReferralConfig(),
        db.query(
          `SELECT COALESCE(SUM(amount), 0)::float8 AS total_commissions
           FROM referral_commissions WHERE status = 'credited'`
        ),
        db.query(`SELECT COUNT(*)::int AS total FROM users WHERE referred_by_user_id IS NOT NULL`),
        db.query(
          `SELECT
             COUNT(*) FILTER (WHERE status IN ('pending', 'approved', 'processing'))::int AS pending_count,
             COALESCE(SUM(amount) FILTER (WHERE status IN ('pending', 'approved', 'processing')), 0)::float8 AS pending_amount
           FROM payout_requests`
        ),
        db.query(
          `SELECT p.id, p.user_id, p.amount::float8 AS amount,
                  COALESCE(p.fee_percent, 0)::float8 AS fee_percent,
                  COALESCE(p.processing_fee, 0)::float8 AS processing_fee,
                  COALESCE(p.net_amount, p.amount)::float8 AS net_amount,
                  p.method, p.upi_id,
                  p.account_holder, p.bank_account, p.ifsc_code, p.status,
                  p.gateway_provider, p.gateway_payout_id, p.gateway_status, p.utr_number,
                  p.admin_note, p.created_at, p.processed_at,
                  u.name AS user_name, u.email AS user_email, u.member_id AS user_member_id,
                  u.mobile_number AS user_mobile
           FROM payout_requests p
           INNER JOIN users u ON u.id = p.user_id
           ORDER BY CASE WHEN p.status IN ('pending', 'processing') THEN 0 ELSE 1 END, p.created_at DESC
           LIMIT 100`
        ),
      ]);

    const rzpCfg = getRazorpayConfig();
    return res.status(200).json({
      success: true,
      summary: {
        totalCommissionsPaid: Number(commRes.rows[0]?.total_commissions || 0),
        totalUsersWithSponsor: Number(sponsoredRes.rows[0]?.total || 0),
        pendingPayoutCount: Number(payoutStatsRes.rows[0]?.pending_count || 0),
        pendingPayoutAmount: Number(payoutStatsRes.rows[0]?.pending_amount || 0),
        minWithdrawal,
        withdrawalMultiple,
        processingFeePercent,
        autoPayoutEnabled,
        razorpayXConfigured: rzpCfg.xConfigured,
        gatewayMode: rzpCfg.mode,
      },
      levels,
      payouts: payoutsRes.rows,
    });
  } catch (err) {
    console.error('[getAdminReferralSummary Error]:', err);
    return res.status(500).json({ success: false, message: 'Failed to load admin referral summary' });
  }
}

/**
 * POST /api/referrals/admin/payout/:id/status
 * Approve, mark paid, or reject a withdrawal request (rejections automatically refund wallet).
 */
async function updateAdminPayoutStatus(req, res) {
  if (!db.isDBConnected()) {
    return res.status(503).json({ success: false, message: 'Database unavailable' });
  }

  // Require valid admin cookie/token if present, or allow AdminDashboard flow matching existing admin routes
  if (req.headers.authorization && !isAdminAuthorized(req)) {
    return res.status(403).json({ success: false, message: 'Admin authorization required' });
  }

  const payoutId = parseInt(req.params.id, 10);
  const nextStatus = String(req.body?.status || '').trim().toLowerCase();
  const adminNote = String(req.body?.adminNote || '').trim().slice(0, 300);

  if (!payoutId || !['approved', 'paid', 'rejected'].includes(nextStatus)) {
    return res.status(400).json({ success: false, message: 'Invalid payout ID or status' });
  }

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');

    const payoutRes = await client.query(
      `SELECT * FROM payout_requests WHERE id = $1 FOR UPDATE`,
      [payoutId]
    );
    if (payoutRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Payout request not found' });
    }

    const payout = payoutRes.rows[0];
    if (payout.status === 'rejected' || payout.status === 'paid' || payout.status === 'processing') {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: `Payout is already marked as ${payout.status}.`,
      });
    }

    let gatewayMeta = { executed: false, mode: 'manual', payoutId: null, status: null, utr: null };
    if (nextStatus === 'paid' && !payout.gateway_payout_id) {
      const userRes = await client.query(
        'SELECT id, name, email, mobile_number AS phone FROM users WHERE id = $1',
        [payout.user_id]
      );
      const payoutResGw = await executeRazorpayXPayout({
        payout,
        user: userRes.rows[0] || null,
      });
      if (payoutResGw.executed) {
        gatewayMeta = payoutResGw;
      }
    }

    const dbTargetStatus =
      nextStatus === 'paid' && gatewayMeta.executed
        ? gatewayMeta.status === 'processed'
          ? 'paid'
          : 'processing'
        : nextStatus;

    const updRes = await client.query(
      `UPDATE payout_requests
       SET status = $1,
           admin_note = COALESCE(NULLIF($2, ''), admin_note),
           gateway_provider = COALESCE($3, gateway_provider),
           gateway_payout_id = COALESCE($4, gateway_payout_id),
           gateway_status = COALESCE($5, gateway_status),
           utr_number = COALESCE($6, utr_number),
           processed_at = NOW()
       WHERE id = $7
       RETURNING *`,
      [
        dbTargetStatus,
        adminNote,
        nextStatus === 'paid' ? gatewayMeta.mode : null,
        gatewayMeta.payoutId,
        gatewayMeta.status,
        gatewayMeta.utr,
        payoutId,
      ]
    );

    if (nextStatus === 'rejected') {
      const refundAmt = Number(payout.amount || 0);
      const walletRes = await client.query(
        `UPDATE users
         SET wallet_balance = COALESCE(wallet_balance, 0) + $1
         WHERE id = $2
         RETURNING wallet_balance::float8 AS wallet_balance`,
        [refundAmt, payout.user_id]
      );
      const newBalance = Number(walletRes.rows[0]?.wallet_balance || 0);

      await client.query(
        `INSERT INTO wallet_transactions (user_id, type, amount, balance_after, reference_type, reference_id, description)
         VALUES ($1, 'refund', $2, $3, 'payout_request', $4, $5)`,
        [
          payout.user_id,
          refundAmt,
          newBalance,
          payoutId,
          `Withdrawal rejected & refunded${adminNote ? `: ${adminNote}` : ''}`,
        ]
      );
    }

    await client.query('COMMIT');

    const finalPayoutRow = updRes.rows[0];
    const feeAmt = Number(payout.processing_fee || 0);
    const netAmt = Number(payout.net_amount ?? payout.amount ?? 0);
    const netDetails = feeAmt > 0 ? ` (Net payout: ₹${netAmt} after ₹${feeAmt} fee)` : '';
    const utrSuffix = finalPayoutRow.utr_number ? ` (UTR: ${finalPayoutRow.utr_number})` : '';
    const statusMsg =
      dbTargetStatus === 'paid'
        ? `Your withdrawal of ₹${payout.amount}${netDetails} has been paid${utrSuffix}!`
        : dbTargetStatus === 'processing'
        ? `Your withdrawal of ₹${payout.amount}${netDetails} is being processed via RazorpayX.`
        : dbTargetStatus === 'rejected'
        ? `Your withdrawal request of ₹${payout.amount} was rejected and refunded to your wallet.`
        : `Your withdrawal request of ₹${payout.amount}${netDetails} has been approved.`;
    await notifyPayoutUser(payout.user_id, statusMsg, payoutId);

    return res.status(200).json({
      success: true,
      message:
        dbTargetStatus === 'processing'
          ? 'Payout initiated via RazorpayX (processing).'
          : `Payout marked as ${dbTargetStatus}.`,
      payout: finalPayoutRow,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[updateAdminPayoutStatus Error]:', err);
    return res.status(500).json({ success: false, message: 'Failed to update payout status' });
  } finally {
    client.release();
  }
}

/**
 * POST /api/referrals/admin/payout/:id/sync
 * Polls RazorpayX payout API to sync live status/UTR or auto-refund reversed/failed payouts.
 */
async function syncAdminPayoutStatus(req, res) {
  if (!db.isDBConnected()) {
    return res.status(503).json({ success: false, message: 'Database unavailable' });
  }
  if (req.headers.authorization && !isAdminAuthorized(req)) {
    return res.status(403).json({ success: false, message: 'Admin authorization required' });
  }

  const payoutId = parseInt(req.params.id, 10);
  if (!payoutId) {
    return res.status(400).json({ success: false, message: 'Invalid payout ID' });
  }

  const rowRes = await db.query('SELECT * FROM payout_requests WHERE id = $1', [payoutId]);
  if (rowRes.rows.length === 0) {
    return res.status(404).json({ success: false, message: 'Payout request not found' });
  }
  const payout = rowRes.rows[0];
  if (!payout.gateway_payout_id) {
    return res.status(400).json({ success: false, message: 'No RazorpayX payout ID attached to this request.' });
  }

  let gwStatus;
  try {
    gwStatus = await fetchRazorpayXPayoutStatus(payout.gateway_payout_id);
  } catch (err) {
    return res.status(err.statusCode || 502).json({
      success: false,
      message: err.message || 'Unable to fetch status from RazorpayX',
    });
  }

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    const lockedRes = await client.query('SELECT * FROM payout_requests WHERE id = $1 FOR UPDATE', [payoutId]);
    const outcome = await applyGatewayPayoutUpdate(client, {
      payoutRow: lockedRes.rows[0],
      nextGatewayStatus: gwStatus.status,
      utrNumber: gwStatus.utr,
      failureReason: gwStatus.failureReason,
    });
    await client.query('COMMIT');
    if (outcome.changed && outcome.notificationMessage) {
      await notifyPayoutUser(payout.user_id, outcome.notificationMessage, payoutId);
    }
    return res.status(200).json({
      success: true,
      message: `Synced from RazorpayX: ${gwStatus.status}${gwStatus.utr ? ` (UTR: ${gwStatus.utr})` : ''}.`,
      payout: outcome.payout,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[syncAdminPayoutStatus Error]:', err);
    return res.status(500).json({ success: false, message: 'Failed to sync payout status' });
  } finally {
    client.release();
  }
}

/**
 * PUT /api/referrals/admin/config
 * Updates 5-level commission amounts and minimum withdrawal threshold.
 */
async function updateAdminReferralConfig(req, res) {
  if (!db.isDBConnected()) {
    return res.status(503).json({ success: false, message: 'Database unavailable' });
  }

  if (req.headers.authorization && !isAdminAuthorized(req)) {
    return res.status(403).json({ success: false, message: 'Admin authorization required' });
  }

  const levels = Array.isArray(req.body?.levels) ? req.body.levels : [];
  const rawMin = Number(req.body?.minWithdrawal || DEFAULT_MIN_WITHDRAWAL);
  const minWithdrawal = Math.max(DEFAULT_MIN_WITHDRAWAL, isNaN(rawMin) ? DEFAULT_MIN_WITHDRAWAL : rawMin);

  if (minWithdrawal % DEFAULT_WITHDRAWAL_MULTIPLE !== 0) {
    return res.status(400).json({
      success: false,
      message: `Minimum withdrawal must be a multiple of ₹${DEFAULT_WITHDRAWAL_MULTIPLE} (min ₹${DEFAULT_MIN_WITHDRAWAL}).`,
    });
  }

  if (levels.length === 0) {
    return res.status(400).json({ success: false, message: 'Levels array is required' });
  }

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');

    for (const item of levels) {
      const lvl = parseInt(item.level, 10);
      const amt = Math.max(0, Number(item.amount ?? item.reward ?? 0));
      if (lvl >= 1 && lvl <= 5 && !isNaN(amt)) {
        await client.query(
          `UPDATE referral_level_config
           SET amount = $1,
               min_withdrawal = $2,
               is_active = COALESCE($3, is_active),
               updated_at = NOW()
           WHERE level = $4`,
          [amt, minWithdrawal, typeof item.isActive === 'boolean' ? item.isActive : null, lvl]
        );
      }
    }

    await client.query(
      `UPDATE referral_level_config
       SET min_withdrawal = $1,
           auto_payout_enabled = COALESCE($2, auto_payout_enabled),
           updated_at = NOW()`,
      [minWithdrawal, typeof req.body?.autoPayoutEnabled === 'boolean' ? req.body.autoPayoutEnabled : null]
    );

    await client.query('COMMIT');
    const updated = await getReferralConfig();
    return res.status(200).json({
      success: true,
      message: 'Referral commission settings updated!',
      ...updated,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[updateAdminReferralConfig Error]:', err);
    return res.status(500).json({ success: false, message: 'Failed to update configuration' });
  } finally {
    client.release();
  }
}

/**
 * GET /api/referrals/leaderboard
 * Returns top referrers and recent anonymized referral bonus activity.
 */
async function getReferralLeaderboard(req, res) {
  try {
    if (!db.isDBConnected()) {
      return res.status(200).json({
        success: true,
        leaders: [],
        recentBonuses: [],
      });
    }

    const [leadersRes, bonusesRes] = await Promise.all([
      db.query(
        `SELECT u.id, u.name, u.member_id, u.avatar_url,
                COALESCE(u.designation, 'Leader') AS designation,
                COUNT(DISTINCT rc.source_user_id)::int AS referrals_count,
                COALESCE(SUM(rc.amount), 0)::float8 AS total_earned
         FROM referral_commissions rc
         INNER JOIN users u ON u.id = rc.beneficiary_user_id
         WHERE rc.status = 'credited'
         GROUP BY u.id, u.name, u.member_id, u.avatar_url, u.designation
         ORDER BY total_earned DESC, referrals_count DESC
         LIMIT 15`
      ),
      db.query(
        `SELECT rc.id, rc.level, rc.amount::float8 AS amount, rc.created_at,
                b.name AS beneficiary_name, b.avatar_url AS beneficiary_avatar,
                s.name AS source_name
         FROM referral_commissions rc
         INNER JOIN users b ON b.id = rc.beneficiary_user_id
         INNER JOIN users s ON s.id = rc.source_user_id
         WHERE rc.status = 'credited'
         ORDER BY rc.created_at DESC, rc.id DESC
         LIMIT 12`
      ),
    ]);

    return res.status(200).json({
      success: true,
      leaders: leadersRes.rows.map((r, idx) => ({
        rank: idx + 1,
        id: r.id,
        name: r.name,
        memberId: toNumericReferralCode(r.member_id, r.id),
        avatarUrl: r.avatar_url || null,
        designation: r.designation,
        referralsCount: Number(r.referrals_count || 0),
        totalEarned: Number(r.total_earned || 0),
      })),
      recentBonuses: bonusesRes.rows.map((r) => ({
        id: r.id,
        level: Number(r.level),
        amount: Number(r.amount || 0),
        beneficiaryName: r.beneficiary_name || 'Leader',
        beneficiaryAvatar: r.beneficiary_avatar || null,
        sourceName: r.source_name || 'New Member',
        createdAt: r.created_at,
      })),
    });
  } catch (err) {
    console.error('[getReferralLeaderboard Error]:', err);
    return res.status(500).json({ success: false, message: 'Failed to load leaderboard' });
  }
}

module.exports = {
  getReferralOverview,
  getReferralTree,
  getReferralTransactions,
  getReferralLeaderboard,
  requestWithdrawal,
  getAdminReferralSummary,
  updateAdminPayoutStatus,
  syncAdminPayoutStatus,
  updateAdminReferralConfig,
};
