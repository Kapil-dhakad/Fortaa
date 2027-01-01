const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/auth.middleware');
const {
  getCompanies,
  getCompanyById,
  createCompany,
  joinCompany,
  toggleFollowCompany,
  toggleInterestCompany,
  addCompanyProduct,
  createCompanyUpdate,
  toggleCompanyUpdateLike,
} = require('../controller/company.controller');

router.get('/', authMiddleware.optionalAuth, getCompanies);
router.get('/:id', authMiddleware.optionalAuth, getCompanyById);
router.post('/', authMiddleware.optionalAuth, createCompany);
router.post('/:id/join', authMiddleware.optionalAuth, joinCompany);
router.post('/:id/follow', authMiddleware.optionalAuth, toggleFollowCompany);
router.post('/:id/interest', authMiddleware.optionalAuth, toggleInterestCompany);
router.post('/:id/products', authMiddleware.optionalAuth, addCompanyProduct);
router.post('/:id/updates', authMiddleware.optionalAuth, createCompanyUpdate);
router.post('/:id/updates/:updateId/like', authMiddleware.optionalAuth, toggleCompanyUpdateLike);

module.exports = router;
