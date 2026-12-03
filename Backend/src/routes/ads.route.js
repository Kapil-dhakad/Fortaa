const express = require('express');
const router = express.Router();
const {
  getPublicAdConfig,
  trackAdEvent,
  getAdminAdsOverview,
  updateAdminAdConfig,
  createSponsoredCampaign,
  updateSponsoredCampaign,
  deleteSponsoredCampaign,
} = require('../controller/ads.controller');

// Public runtime config & ad event tracking (Web + Mobile App)
router.get('/config', getPublicAdConfig);
router.post('/track', trackAdEvent);

// Admin AdMob / AdSense settings & sponsored campaigns CRUD
router.get('/admin/overview', getAdminAdsOverview);
router.put('/admin/config', updateAdminAdConfig);
router.post('/admin/campaigns', createSponsoredCampaign);
router.patch('/admin/campaigns/:id', updateSponsoredCampaign);
router.delete('/admin/campaigns/:id', deleteSponsoredCampaign);

module.exports = router;
