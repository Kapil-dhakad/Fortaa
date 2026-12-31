const express = require('express');
const router = express.Router();
const { optionalAuth } = require('../middleware/auth.middleware');
const {
  getDashboardOverview,
  getLandingOverview,
  getPublicBlogs,
  getPosts,
  createPost,
  votePoll,
  likePost,
  getPostLikers,
  updatePost,
  deletePost,
  getPostComments,
  addPostComment,
  likePostComment,
  deletePostComment,
  sharePost,
  reportPost,
  getTrainers,
  getLeaders,
  getServices,
  getEvents,
  getGroups,
} = require('../controller/dashboard.controller');

const {
  getOpportunities,
  getOpportunityById,
  createOpportunity,
  updateOpportunity,
  deleteOpportunity,
  toggleOpportunityInterest,
  toggleOpportunityBookmark,
  getSavedOpportunities,
  applyToOpportunity,
  getOpportunityApplications,
  updateOpportunityApplicationStatus,
} = require('../controller/opportunities.controller');

const {
  getServiceProviders,
  getServiceProviderById,
  getServiceOfferingById,
  registerServiceProvider,
  updateServiceProvider,
  createServiceOffering,
  updateServiceOffering,
  deleteServiceOffering,
  toggleFollowServiceProvider,
  bookServiceOffering,
  getMyServiceBookings,
  getProviderBookings,
  updateServiceBookingStatus,
  addServiceReview,
  updateServiceReview,
  toggleLikeServiceReview,
  deleteServiceReview,
  addPortfolioItem,
  deletePortfolioItem,
  getProviderVisitors,
} = require('../controller/services.controller');

const {
  getServiceConversations,
  startServiceConversation,
  getServiceChatMessages,
  sendServiceChatMessage,
} = require('../controller/serviceChat.controller');

// Dashboard Overview / Stats & Public Landing Data
router.get('/overview', getDashboardOverview);
router.get('/landing', getLandingOverview);
router.get('/blogs', getPublicBlogs);

// Posts
router.get('/posts', optionalAuth, getPosts);
router.post('/posts', optionalAuth, createPost);
router.post('/posts/:id/vote', optionalAuth, votePoll);
router.post('/posts/:id/like', optionalAuth, likePost);
router.get('/posts/:id/likes', optionalAuth, getPostLikers);
router.put('/posts/:id', optionalAuth, updatePost);
router.delete('/posts/:id', optionalAuth, deletePost);

// Comments & Shares
router.get('/posts/:id/comments', optionalAuth, getPostComments);
router.post('/posts/:id/comments', optionalAuth, addPostComment);
router.post('/comments/:id/like', optionalAuth, likePostComment);
router.delete('/comments/:id', optionalAuth, deletePostComment);
router.post('/posts/:id/share', optionalAuth, sharePost);
router.post('/posts/:id/report', optionalAuth, reportPost);

// Supporting Cards
router.get('/trainers', getTrainers);
router.get('/leaders', getLeaders);
router.get('/services', getServices);
router.get('/events', getEvents);
router.get('/groups', getGroups);

// Services Marketplace & Provider Management (Production Endpoints)
router.get('/service-providers', optionalAuth, getServiceProviders);
router.post('/service-providers', optionalAuth, registerServiceProvider);
router.get('/service-providers/:id', optionalAuth, getServiceProviderById);
router.patch('/service-providers/:id', optionalAuth, updateServiceProvider);
router.post('/service-providers/:id/follow', optionalAuth, toggleFollowServiceProvider);
router.post('/service-providers/:id/reviews', optionalAuth, addServiceReview);
router.patch('/services/reviews/:reviewId', optionalAuth, updateServiceReview);
router.post('/services/reviews/:reviewId/like', optionalAuth, toggleLikeServiceReview);
router.delete('/services/reviews/:reviewId', optionalAuth, deleteServiceReview);
router.post('/service-providers/:id/portfolio', optionalAuth, addPortfolioItem);
router.delete('/service-providers/:id/portfolio/:itemId', optionalAuth, deletePortfolioItem);
router.get('/service-providers/:id/visitors', optionalAuth, getProviderVisitors);
router.post('/service-providers/:id/offerings', optionalAuth, createServiceOffering);
router.get('/service-providers/:id/bookings', optionalAuth, getProviderBookings);

router.get('/services/offerings/:id', optionalAuth, getServiceOfferingById);
router.patch('/services/offerings/:offeringId', optionalAuth, updateServiceOffering);
router.delete('/services/offerings/:offeringId', optionalAuth, deleteServiceOffering);
router.post('/services/book', optionalAuth, bookServiceOffering);
router.get('/services/bookings/my', optionalAuth, getMyServiceBookings);
router.patch('/services/bookings/:bookingId/status', optionalAuth, updateServiceBookingStatus);

// Dedicated Service Section Chats (isolated from general social messages)
router.get('/service-chats', optionalAuth, getServiceConversations);
router.post('/service-chats/start', optionalAuth, startServiceConversation);
router.get('/service-chats/:conversationId/messages', optionalAuth, getServiceChatMessages);
router.post('/service-chats/:conversationId/messages', optionalAuth, sendServiceChatMessage);

// Opportunities Marketplace & Applications (Production Endpoints)
router.get('/opportunities', optionalAuth, getOpportunities);
router.get('/opportunities/saved', optionalAuth, getSavedOpportunities);
router.post('/opportunities', optionalAuth, createOpportunity);
router.get('/opportunities/:id', optionalAuth, getOpportunityById);
router.patch('/opportunities/:id', optionalAuth, updateOpportunity);
router.delete('/opportunities/:id', optionalAuth, deleteOpportunity);
router.post('/opportunities/:id/interest', optionalAuth, toggleOpportunityInterest);
router.post('/opportunities/:id/bookmark', optionalAuth, toggleOpportunityBookmark);
router.post('/opportunities/:id/apply', optionalAuth, applyToOpportunity);
router.get('/opportunities/:id/applications', optionalAuth, getOpportunityApplications);
router.patch('/opportunities/applications/:appId/status', optionalAuth, updateOpportunityApplicationStatus);

module.exports = router;
