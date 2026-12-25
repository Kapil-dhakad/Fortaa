const express = require('express');
const router = express.Router();
const {
  adminLogin,
  getAdminDashboardStats,
  getAdminRecentActivities,
  getAdminLatestUsers,
  getAdminTopCategories,
  getAdminLatestCompanies,
  getAdminRecentEvents,
  getAdminPlatformStats,
  getAdminOverviewCharts,
  updateAdminUser,
  deleteAdminUser,
  getAdminLeaders,
  createAdminLeader,
  updateAdminLeader,
  getAdminOpportunities,
  createAdminOpportunity,
  updateAdminOpportunity,
  deleteAdminOpportunity,
  updateAdminOpportunityStatus,
  getAdminServiceProviders,
  updateAdminServiceProviderStatus,
} = require('../controller/admin.controller');

// Admin Login Endpoint
router.post('/login', adminLogin);

// Admin Dashboard Stats (Total Users, Companies, Products, Events + module counts)
router.get('/stats', getAdminDashboardStats);

// Recent Activities feed
router.get('/recent-activities', getAdminRecentActivities);

// Latest Users / Leads table
router.get('/latest-users', getAdminLatestUsers);

// Top Categories
router.get('/top-categories', getAdminTopCategories);

// Latest Companies / Groups / Providers
router.get('/latest-companies', getAdminLatestCompanies);

// Recent Events
router.get('/recent-events', getAdminRecentEvents);

// Platform Statistics
router.get('/platform-stats', getAdminPlatformStats);

// Real Time-Series Charts, User Distribution & Latest Posts
router.get('/overview-charts', getAdminOverviewCharts);

// User Management Actions (Edit, Suspend/Activate, Delete)
router.patch('/users/:id', updateAdminUser);
router.delete('/users/:id', deleteAdminUser);

// Leader Management (Admin CRUD, Verification & Featured Placement)
router.get('/leaders', getAdminLeaders);
router.post('/leaders', createAdminLeader);
router.patch('/leaders/:id', updateAdminLeader);

// Opportunities & Services Moderation
router.get('/opportunities', getAdminOpportunities);
router.post('/opportunities', createAdminOpportunity);
router.patch('/opportunities/:id', updateAdminOpportunity);
router.delete('/opportunities/:id', deleteAdminOpportunity);
router.patch('/opportunities/:id/status', updateAdminOpportunityStatus);
router.get('/service-providers', getAdminServiceProviders);
router.patch('/service-providers/:id/status', updateAdminServiceProviderStatus);

module.exports = router;
