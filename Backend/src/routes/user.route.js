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
  getUserExperiences,
  addUserExperience,
  updateUserExperience,
  deleteUserExperience,
  getUserTeam,
  forgotPassword,
  verifyResetOtp,
  resetPassword,
  changePassword,
  deleteAccount,
  requestAccountDeletion,
  sendPlatformInvite,
} = require('../controller/user.controller');
const { handleGoogleAuth, renderGoogleMobileAuthPage } = require('../controller/googleAuth.controller');
const {
  sendEmailOtp,
  verifyEmailOtp,
  sendWhatsAppOtp,
  verifyWhatsAppOtp,
  startWhatsAppVerification,
  getWhatsAppVerificationStatus,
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
router.post('/whatsapp-verify/start', startWhatsAppVerification);
router.get('/whatsapp-verify/status', getWhatsAppVerificationStatus);
router.post('/forgot-password', forgotPassword);
router.post('/verify-reset-otp', verifyResetOtp);
router.post('/reset-password', resetPassword);
router.post('/change-password', changePassword);
router.get('/me', authMiddleware, getMe);
router.post('/logout', logoutUser);
router.delete('/account', deleteAccount);
router.post('/delete-account', deleteAccount);
router.post('/delete-account-request', requestAccountDeletion);

// Admin user data routes
router.get('/all', getAllUsers);
router.get('/stats', getUserStats);

// Profile & Invite routes
router.post('/invite', authMiddleware, sendPlatformInvite);
router.get('/profile/:id', getUserProfile);
router.put('/profile/:id', updateUserProfile);
router.get('/profile/:id/experiences', getUserExperiences);
router.post('/profile/:id/experiences', authMiddleware.optionalAuth, addUserExperience);
router.put('/profile/:id/experiences/:expId', authMiddleware.optionalAuth, updateUserExperience);
router.delete('/profile/:id/experiences/:expId', authMiddleware.optionalAuth, deleteUserExperience);
router.get('/team/:id', getUserTeam);

module.exports = router;
