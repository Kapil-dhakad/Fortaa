const express = require('express');
const router = express.Router();
const {
  getReferralOverview,
  getReferralTree,
  getReferralTransactions,
  getReferralLeaderboard,
  requestWithdrawal,
  getAdminReferralSummary,
  updateAdminPayoutStatus,
  syncAdminPayoutStatus,
  updateAdminReferralConfig,
} = require('../controller/referral.controller');

// User Refer & Earn endpoints (accepts Bearer JWT or userId fallback for MobileApp parity)
router.get('/overview', getReferralOverview);
router.get('/tree', getReferralTree);
router.get('/transactions', getReferralTransactions);
router.get('/leaderboard', getReferralLeaderboard);
router.post('/withdraw', requestWithdrawal);

// Admin payout & configuration endpoints
router.get('/admin/summary', getAdminReferralSummary);
router.post('/admin/payout/:id/status', updateAdminPayoutStatus);
router.post('/admin/payout/:id/sync', syncAdminPayoutStatus);
router.put('/admin/config', updateAdminReferralConfig);

module.exports = router;
