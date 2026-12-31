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
  getAdminOpportunityApplications,
  updateAdminOpportunityApplicationStatus,
  getAdminServiceProviders,
  getAdminServiceProviderDetail,
  updateAdminServiceProvider,
  deleteAdminServiceProvider,
  updateAdminServiceProviderStatus,
  deleteAdminServiceOffering,
  deleteAdminServiceReview,
  deleteAdminServicePortfolioItem,
  getAdminModerationSettings,
  updateAdminModerationSettings,
  getAdminBlogs,
  createAdminBlog,
  updateAdminBlog,
  deleteAdminBlog,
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
router.get('/moderation-settings', getAdminModerationSettings);
router.patch('/moderation-settings', updateAdminModerationSettings);
router.get('/opportunities', getAdminOpportunities);
router.post('/opportunities', createAdminOpportunity);
router.patch('/opportunities/:id', updateAdminOpportunity);
router.delete('/opportunities/:id', deleteAdminOpportunity);
router.patch('/opportunities/:id/status', updateAdminOpportunityStatus);
router.get('/opportunities/:id/applications', getAdminOpportunityApplications);
router.patch('/opportunities/applications/:appId/status', updateAdminOpportunityApplicationStatus);
router.get('/service-providers', getAdminServiceProviders);
router.get('/service-providers/:id', getAdminServiceProviderDetail);
router.patch('/service-providers/:id', updateAdminServiceProvider);
router.delete('/service-providers/:id', deleteAdminServiceProvider);
router.patch('/service-providers/:id/status', updateAdminServiceProviderStatus);
router.delete('/service-offerings/:offeringId', deleteAdminServiceOffering);
router.delete('/service-reviews/:reviewId', deleteAdminServiceReview);
router.delete('/service-portfolio/:itemId', deleteAdminServicePortfolioItem);

// Admin Blog CMS Routes
router.get('/blogs', getAdminBlogs);
router.post('/blogs', createAdminBlog);
router.patch('/blogs/:id', updateAdminBlog);
router.delete('/blogs/:id', deleteAdminBlog);

module.exports = router;
