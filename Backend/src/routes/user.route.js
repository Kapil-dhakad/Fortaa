const express = require('express');
const router = express.Router();
const {
  registerUser,
  loginUser,
  getMe,
  logoutUser,
  getAllUsers,
  getUserStats,
  checkEmail,
  checkMobile,
  getUserProfile,
  updateUserProfile,
  getUserTeam,
  forgotPassword,
  verifyResetOtp,
  resetPassword,
} = require('../controller/user.controller');
const { handleGoogleAuth, renderGoogleMobileAuthPage } = require('../controller/googleAuth.controller');
const {
  sendEmailOtp,
  verifyEmailOtp,
  sendWhatsAppOtp,
  verifyWhatsAppOtp,
} = require('../controller/otp.controller');
const { validateGoogleAuth, validateRegistration } = require('../validators/auth.validator');
const authMiddleware = require('../middleware/auth.middleware');

// Authentication routes
router.get('/check-email', checkEmail);
router.get('/check-mobile', checkMobile);
router.post('/register', validateRegistration, registerUser);
router.post('/login', loginUser);
router.post('/google-login', validateGoogleAuth, handleGoogleAuth);
router.get('/google-mobile-auth', renderGoogleMobileAuthPage);
router.post('/send-email-otp', sendEmailOtp);
router.post('/verify-email-otp', verifyEmailOtp);
router.post('/send-whatsapp-otp', sendWhatsAppOtp);
router.post('/verify-whatsapp-otp', verifyWhatsAppOtp);
router.post('/forgot-password', forgotPassword);
router.post('/verify-reset-otp', verifyResetOtp);
router.post('/reset-password', resetPassword);
router.get('/me', authMiddleware, getMe);
router.post('/logout', logoutUser);

// Admin user data routes
router.get('/all', getAllUsers);
router.get('/stats', getUserStats);

// Profile routes
router.get('/profile/:id', getUserProfile);
router.put('/profile/:id', updateUserProfile);
router.get('/team/:id', getUserTeam);

module.exports = router;
