const express = require('express');
const router = express.Router();
const { optionalAuth } = require('../middleware/auth.middleware');
const {
  getPaymentConfig,
  createPaymentOrder,
  verifyPayment,
  renderMobileCheckoutPage,
  getOrderStatus,
  getMyPayments,
  handleRazorpayWebhook,
} = require('../controller/payments.controller');

router.get('/config', getPaymentConfig);
router.post('/create-order', optionalAuth, createPaymentOrder);
router.post('/verify', optionalAuth, verifyPayment);
router.get('/checkout/:orderUid', renderMobileCheckoutPage);
router.get('/order/:orderUid', optionalAuth, getOrderStatus);
router.get('/my', optionalAuth, getMyPayments);
router.post('/webhook', handleRazorpayWebhook);

module.exports = router;
