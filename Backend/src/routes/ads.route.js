const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/auth.middleware');
const {
  getPublicAdConfig,
  trackAdEvent,
  getAdminAdsOverview,
  updateAdminAdConfig,
  createSponsoredCampaign,
  updateSponsoredCampaign,
  deleteSponsoredCampaign,
} = require('../controller/ads.controller');
const {
  getAdPackagesAndMeta,
  getMyAdvertiserOverview,
  submitAdvertiserKyc,
  saveAdCampaignDraft,
  checkoutAdCampaign,
  topUpAdWallet,
  controlAdCampaign,
  getPublicAdFeed,
  trackSelfServeAdEvent,
  getAdminSelfServeOverview,
  moderateSelfServeCampaign,
  moderateAdvertiserKyc,
} = require('../controller/fortaaAds.controller');

// Public runtime config & ad event tracking (Web + Mobile App)
router.get('/config', getPublicAdConfig);
router.post('/track', trackAdEvent);
router.get('/packages', getAdPackagesAndMeta);
router.get('/feed', getPublicAdFeed);
router.post('/events/track', authMiddleware.optionalAuth, trackSelfServeAdEvent);

// Self-service Fortaa Ads Advertiser Endpoints (Web + Mobile App)
router.get('/advertiser/me', authMiddleware.optionalAuth, getMyAdvertiserOverview);
router.post('/advertiser/kyc', authMiddleware.optionalAuth, submitAdvertiserKyc);
router.post('/campaigns', authMiddleware.optionalAuth, saveAdCampaignDraft);
router.post('/campaigns/:id/checkout', authMiddleware.optionalAuth, checkoutAdCampaign);
router.patch('/campaigns/:id/control', authMiddleware.optionalAuth, controlAdCampaign);
router.post('/wallet/topup', authMiddleware.optionalAuth, topUpAdWallet);

// Admin AdMob / AdSense settings, Sponsored campaigns & Self-Serve Moderation Queue
router.get('/admin/overview', getAdminAdsOverview);
router.put('/admin/config', updateAdminAdConfig);
router.post('/admin/campaigns', createSponsoredCampaign);
router.patch('/admin/campaigns/:id', updateSponsoredCampaign);
router.delete('/admin/campaigns/:id', deleteSponsoredCampaign);
router.get('/admin/self-serve', getAdminSelfServeOverview);
router.patch('/admin/self-serve/:id/moderate', moderateSelfServeCampaign);
router.patch('/admin/kyc/:profileId/moderate', moderateAdvertiserKyc);

module.exports = router;
