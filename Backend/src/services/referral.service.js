const db = require('../db/db');

const DEFAULT_LEVEL_RATES = [
  { level: 1, amount: 10, label: 'Direct Invite (Level 1)', is_active: true, min_withdrawal: 100 },
  { level: 2, amount: 5, label: '2nd Level Network', is_active: true, min_withdrawal: 100 },
  { level: 3, amount: 3, label: '3rd Level Network', is_active: true, min_withdrawal: 100 },
  { level: 4, amount: 1, label: '4th Level Network', is_active: true, min_withdrawal: 100 },
  { level: 5, amount: 1, label: '5th Level Network', is_active: true, min_withdrawal: 100 },
];

const DEFAULT_MIN_WITHDRAWAL = 100;

/**
 * Resolve sponsor user row from a referral code (member_id or FT-<id>).
 */
async function resolveSponsorByCode(executor, referralCode) {
  const clean = String(referralCode || '').trim().toUpperCase();
  if (!clean) return null;

  const byMember = await executor.query(
    `SELECT id, member_id, name FROM users WHERE LOWER(TRIM(member_id)) = LOWER(TRIM($1)) LIMIT 1`,
    [clean]
  );
  if (byMember.rows.length > 0) {
    return byMember.rows[0];
  }

  const ftMatch = clean.match(/^FT-(\d+)$/);
  if (ftMatch) {
    const numericId = parseInt(ftMatch[1], 10);
    if (numericId > 0) {
      const byId = await executor.query(
        `SELECT id, member_id, name FROM users WHERE id = $1 LIMIT 1`,
        [numericId]
      );
      if (byId.rows.length > 0) {
        return byId.rows[0];
      }
    }
  }

  return null;
}

/**
 * Load active 5-level commission configuration from DB (with safe defaults).
 */
async function getReferralConfig(executor = db) {
  if (!db.isDBConnected()) {
    return {
      levels: DEFAULT_LEVEL_RATES,
      minWithdrawal: DEFAULT_MIN_WITHDRAWAL,
    };
  }

  const res = await executor.query(
    `SELECT level, amount::float8 AS amount, label, is_active, min_withdrawal::float8 AS min_withdrawal
     FROM referral_level_config
     ORDER BY level ASC`
  );

  if (res.rows.length === 0) {
    return {
      levels: DEFAULT_LEVEL_RATES,
      minWithdrawal: DEFAULT_MIN_WITHDRAWAL,
    };
  }

  return {
    levels: res.rows.map((r) => ({
      level: Number(r.level),
      amount: Number(r.amount),
      label: r.label,
      is_active: Boolean(r.is_active),
      min_withdrawal: Number(r.min_withdrawal || DEFAULT_MIN_WITHDRAWAL),
    })),
    minWithdrawal: Number(res.rows[0]?.min_withdrawal || DEFAULT_MIN_WITHDRAWAL),
  };
}

/**
 * Link a newly joined user to their sponsor (if referralCode provided) and distribute
 * up to 5 levels of commissions atomically with idempotency & cycle protection.
 */
async function linkSponsorAndDistribute(sourceUserId, explicitReferralCode = null) {
  const numericUserId = parseInt(sourceUserId, 10);
  if (!numericUserId || isNaN(numericUserId) || !db.isDBConnected()) {
    return { distributed: [], linkedSponsorId: null };
  }

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');

    const userRes = await client.query(
      `SELECT id, name, member_id, referral_id, referred_by_user_id
       FROM users
       WHERE id = $1
       FOR UPDATE`,
      [numericUserId]
    );
    if (userRes.rows.length === 0) {
      await client.query('COMMIT');
      return { distributed: [], linkedSponsorId: null };
    }

    const sourceUser = userRes.rows[0];
    let sponsorId = sourceUser.referred_by_user_id ? Number(sourceUser.referred_by_user_id) : null;

    const codeToResolve = explicitReferralCode || sourceUser.referral_id;
    if (!sponsorId && codeToResolve) {
      const sponsor = await resolveSponsorByCode(client, codeToResolve);
      if (sponsor && Number(sponsor.id) !== numericUserId) {
        sponsorId = Number(sponsor.id);
        await client.query(
          `UPDATE users
           SET referred_by_user_id = $1,
               referral_id = COALESCE(NULLIF(TRIM(referral_id), ''), $2)
           WHERE id = $3`,
          [sponsorId, sponsor.member_id || String(codeToResolve).trim().toUpperCase(), numericUserId]
        );
      }
    }

    if (!sponsorId) {
      await client.query('COMMIT');
      return { distributed: [], linkedSponsorId: null };
    }

    const { levels } = await getReferralConfig(client);
    const rateMap = new Map(levels.map((l) => [l.level, l]));

    const visited = new Set([numericUserId]);
    const distributed = [];
    let currentBeneficiaryId = sponsorId;

    for (let level = 1; level <= 5; level += 1) {
      if (!currentBeneficiaryId || visited.has(currentBeneficiaryId)) {
        break;
      }
      visited.add(currentBeneficiaryId);

      const beneficiaryRes = await client.query(
        `SELECT id, name, referred_by_user_id, referral_id, wallet_balance
         FROM users
         WHERE id = $1
         FOR UPDATE`,
        [currentBeneficiaryId]
      );
      if (beneficiaryRes.rows.length === 0) {
        break;
      }

      const beneficiary = beneficiaryRes.rows[0];
      const levelCfg = rateMap.get(level);
      const rewardAmount = levelCfg && levelCfg.is_active ? Number(levelCfg.amount || 0) : 0;

      if (rewardAmount > 0) {
        const commInsert = await client.query(
          `INSERT INTO referral_commissions (beneficiary_user_id, source_user_id, level, amount, status, note)
           VALUES ($1, $2, $3, $4, 'credited', $5)
           ON CONFLICT (source_user_id, level) DO NOTHING
           RETURNING id`,
          [
            currentBeneficiaryId,
            numericUserId,
            level,
            rewardAmount,
            `Level ${level} commission from ${sourceUser.name || 'New Member'}`,
          ]
        );

        if (commInsert.rows.length > 0) {
          const commissionId = commInsert.rows[0].id;
          const walletUpd = await client.query(
            `UPDATE users
             SET wallet_balance = COALESCE(wallet_balance, 0) + $1
             WHERE id = $2
             RETURNING wallet_balance::float8 AS wallet_balance`,
            [rewardAmount, currentBeneficiaryId]
          );
          const newBalance = Number(walletUpd.rows[0]?.wallet_balance || 0);

          await client.query(
            `INSERT INTO wallet_transactions (user_id, type, amount, balance_after, reference_type, reference_id, description)
             VALUES ($1, 'credit', $2, $3, 'referral_commission', $4, $5)`,
            [
              currentBeneficiaryId,
              rewardAmount,
              newBalance,
              commissionId,
              `Level ${level} referral bonus (${sourceUser.name || 'New Member'})`,
            ]
          );

          try {
            await client.query(
              `INSERT INTO notifications (user_id, actor_id, type, message, reference_id, is_read)
               VALUES ($1, $2, 'referral_reward', $3, $4, FALSE)`,
              [
                currentBeneficiaryId,
                numericUserId,
                `earned ₹${rewardAmount} Level ${level} referral bonus when ${sourceUser.name || 'a new member'} joined!`,
                commissionId,
              ]
            );
          } catch (notifErr) {
            console.warn('[Referral Notification Warning]:', notifErr.message);
          }

          distributed.push({
            level,
            beneficiaryUserId: currentBeneficiaryId,
            amount: rewardAmount,
          });
        }
      }

      // Walk up to the next sponsor in the chain
      let nextSponsorId = beneficiary.referred_by_user_id ? Number(beneficiary.referred_by_user_id) : null;
      if (!nextSponsorId && beneficiary.referral_id) {
        const nextSponsor = await resolveSponsorByCode(client, beneficiary.referral_id);
        if (nextSponsor && !visited.has(Number(nextSponsor.id))) {
          nextSponsorId = Number(nextSponsor.id);
        }
      }
      currentBeneficiaryId = nextSponsorId;
    }

    await client.query('COMMIT');
    return { distributed, linkedSponsorId: sponsorId };
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[Referral Commission Error]:', err);
    return { distributed: [], linkedSponsorId: null, error: err.message };
  } finally {
    client.release();
  }
}

module.exports = {
  DEFAULT_LEVEL_RATES,
  DEFAULT_MIN_WITHDRAWAL,
  resolveSponsorByCode,
  getReferralConfig,
  linkSponsorAndDistribute,
};
