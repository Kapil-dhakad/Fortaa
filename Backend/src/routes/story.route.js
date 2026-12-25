const express = require('express');
const router = express.Router();
const { optionalAuth } = require('../middleware/auth.middleware');
const {
  getActiveStories,
  createStory,
  recordStoryView,
  voteStoryPoll,
  deleteStory,
  getStoryViewers,
  toggleStoryLike,
  replyToStory,
} = require('../controller/story.controller');

// Get all active stories grouped by user
router.get('/', optionalAuth, getActiveStories);

// Create new story (photo, video, text, poll)
router.post('/', optionalAuth, createStory);

// Record story view
router.post('/:id/view', optionalAuth, recordStoryView);

// Get story viewers list
router.get('/:id/viewers', optionalAuth, getStoryViewers);

// Toggle story like
router.post('/:id/like', optionalAuth, toggleStoryLike);

// Reply to a story
router.post('/:id/reply', optionalAuth, replyToStory);

// Vote on a story poll
router.post('/:id/poll-vote', optionalAuth, voteStoryPoll);

// Delete story
router.delete('/:id', optionalAuth, deleteStory);

module.exports = router;
