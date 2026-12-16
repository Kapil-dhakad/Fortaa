const express = require('express');
const router = express.Router();
const { optionalAuth } = require('../middleware/auth.middleware');
const {
  getAllGroups,
  getGroupById,
  joinGroup,
  leaveGroup,
  createGroup,
  getUserGroups,
  getGroupMembers,
  addGroupMembers,
  updateGroupDetails,
  updateGroupMemberRole,
  removeGroupMember,
  getGroupPosts,
  createGroupPost,
  shareGroupToUsers,
} = require('../controller/group.controller');

router.use(optionalAuth);

router.get('/', getAllGroups);
router.post('/join', joinGroup);
router.post('/leave', leaveGroup);
router.post('/create', createGroup);
router.get('/my-groups/:userId', getUserGroups);
router.get('/user/:userId', getUserGroups);
router.get('/:groupId/members', getGroupMembers);
router.post('/:groupId/members', addGroupMembers);
router.patch('/:groupId/members/:targetUserId/role', updateGroupMemberRole);
router.delete('/:groupId/members/:targetUserId', removeGroupMember);
router.get('/:groupId/posts', getGroupPosts);
router.post('/:groupId/posts', createGroupPost);
router.post('/:groupId/share', shareGroupToUsers);
router.patch('/:groupId', updateGroupDetails);
router.get('/:groupId', getGroupById);

module.exports = router;
