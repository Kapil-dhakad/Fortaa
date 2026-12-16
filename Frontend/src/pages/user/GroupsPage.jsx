import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  FiUsers,
  FiSearch,
  FiX,
  FiPlusCircle,
  FiMessageSquare,
  FiInfo,
  FiShare2,
  FiSend,
  FiImage,
  FiArrowLeft,
  FiCopy,
  FiCheck,
  FiLock,
  FiLogOut,
  FiUserPlus,
  FiShield,
  FiUserMinus,
  FiEdit2,
  FiChevronDown,
  FiUser,
} from 'react-icons/fi';
import UserHeader from '../../components/layout/UserHeader';
import UserSidebar from '../../components/layout/UserSidebar';
import UserMobileBottomNav from '../../components/layout/UserMobileBottomNav';
import AuthGateModal from '../../components/auth/AuthGateModal';
import { fetchCurrentUser } from '../../services/user.service';
import {
  fetchGroups,
  fetchGroupById,
  fetchGroupMembers,
  addGroupMembers,
  updateGroupDetails,
  updateGroupMemberRole,
  removeGroupMember,
  shareGroupToUsers,
  joinGroup,
  leaveGroup,
  createGroup,
} from '../../services/group.service';
import { fetchLeaders } from '../../services/dashboard.service';
import { fetchChatHistory, sendChatMessageHttp } from '../../services/message.service';
import {
  joinChat,
  joinGroupRoom,
  leaveGroupRoom,
  emitSendMessage,
  subscribeToNewMessages,
  subscribeToSentMessage,
} from '../../services/socket.service';
import { uploadSingleImage } from '../../services/upload.service';
import './GroupsPage.css';

const CATEGORIES = ['Leadership', 'Direct Selling', 'Motivation', 'Health & Wellness', 'Marketing'];

function fallbackAvatarUrl(name, bg = '6220FE') {
  return `https://ui-avatars.com/api/?name=${encodeURIComponent(name || 'U')}&background=${bg}&color=fff&bold=true`;
}

function formatGroupAvatar(group) {
  if (group?.icon_url) return group.icon_url;
  return fallbackAvatarUrl(group?.name || 'Group', '6B11D7');
}

function formatUserAvatar(name, avatarUrl) {
  const val = String(avatarUrl || '').trim();
  if (!val || val.includes('user_avatar_rahul') || val === '/avatar.png') {
    return fallbackAvatarUrl(name || 'User');
  }
  if (val.startsWith('/') && !val.startsWith('//') && typeof window !== 'undefined' && window.location.port === '5173') {
    return `http://localhost:3000${val}`;
  }
  return val;
}

function getMemberCountLabel(group) {
  if (typeof group?.actual_members_count === 'number' && group.actual_members_count > 0) {
    const c = group.actual_members_count;
    return `${c} ${c === 1 ? 'member' : 'members'}`;
  }
  return group?.members || '1 member';
}

export default function GroupsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // User identity
  let storedUser = {};
  try {
    storedUser = JSON.parse(localStorage.getItem('fortaa_user') || '{}');
  } catch {
    storedUser = {};
  }
  const [currentUser, setCurrentUser] = useState(storedUser);
  const currentUserId = currentUser?.id || currentUser?._id || null;

  useEffect(() => {
    if (!currentUserId) {
      fetchCurrentUser()
        .then((me) => {
          if (me?.id) setCurrentUser(me);
        })
        .catch(() => {});
    }
  }, [currentUserId]);

  // Groups list state
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('explore'); // 'explore' | 'my-groups'
  const [searchQuery, setSearchQuery] = useState('');
  const [actionLoadingId, setActionLoadingId] = useState(null);

  // Selected Group Workspace (WhatsApp style right pane)
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [workspaceTab, setWorkspaceTab] = useState('chat'); // 'chat' | 'info'

  // Chat state inside selectedGroup
  const [chatMessages, setChatMessages] = useState([]);
  const [loadingChat, setLoadingChat] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const [uploadingChatImg, setUploadingChatImg] = useState(false);
  const chatEndRef = useRef(null);
  const chatFileInputRef = useRef(null);

  // Info / Members state inside selectedGroup
  const [members, setMembers] = useState([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [managingMemberId, setManagingMemberId] = useState(null);
  const [activeMemberMenuId, setActiveMemberMenuId] = useState(null);
  const memberMenuRef = useRef(null);

  useEffect(() => {
    const closeMenu = (e) => {
      if (memberMenuRef.current && !memberMenuRef.current.contains(e.target)) {
        setActiveMemberMenuId(null);
      }
    };
    document.addEventListener('mousedown', closeMenu);
    return () => document.removeEventListener('mousedown', closeMenu);
  }, []);

  // Admin: Add Members Modal & Edit Group Info State
  const [showAddMembersModal, setShowAddMembersModal] = useState(false);
  const [addMemberSearch, setAddMemberSearch] = useState('');
  const [selectedAddMemberIds, setSelectedAddMemberIds] = useState([]);
  const [addingMembers, setAddingMembers] = useState(false);
  const [editingGroupInfo, setEditingGroupInfo] = useState(false);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState('Leadership');
  const [editDesc, setEditDesc] = useState('');
  const [savingGroupInfo, setSavingGroupInfo] = useState(false);

  // Create Group Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupCategory, setNewGroupCategory] = useState('Leadership');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [creatingGroup, setCreatingGroup] = useState(false);

  // Share Group Modal
  const [shareModalGroup, setShareModalGroup] = useState(null);
  const [shareUsersList, setShareUsersList] = useState([]);
  const [loadingShareUsers, setLoadingShareUsers] = useState(false);
  const [shareSearch, setShareSearch] = useState('');
  const [selectedRecipientIds, setSelectedRecipientIds] = useState([]);
  const [shareNote, setShareNote] = useState('');
  const [sharingGroup, setSharingGroup] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Load groups
  const loadGroups = async () => {
    try {
      setLoading(true);
      const data = await fetchGroups(currentUserId);
      const list = Array.isArray(data) ? data : [];
      setGroups(list);
      return list;
    } catch (err) {
      console.error('Failed to load groups:', err);
      setGroups([]);
      return [];
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGroups();
  }, [currentUserId]);

  // Handle ?groupId=... URL deep-link
  useEffect(() => {
    const paramGroupId = searchParams.get('groupId');
    if (!paramGroupId) return;

    const matched = groups.find((g) => String(g.id) === String(paramGroupId));
    if (matched) {
      setSelectedGroup(matched);
      return;
    }

    fetchGroupById(paramGroupId, currentUserId).then((fetched) => {
      if (fetched) {
        setSelectedGroup(fetched);
      }
    });
  }, [searchParams, groups, currentUserId]);

  const handleSelectGroup = (group) => {
    setSelectedGroup(group);
    setWorkspaceTab('chat');
    setSearchParams({ groupId: String(group.id) }, { replace: true });
  };

  // Load group members whenever selectedGroup changes
  useEffect(() => {
    if (!selectedGroup?.id) return;
    let isMounted = true;

    setLoadingMembers(true);
    fetchGroupMembers(selectedGroup.id)
      .then((data) => {
        if (isMounted && data?.success) {
          setMembers(data.members || []);
        }
      })
      .finally(() => {
        if (isMounted) setLoadingMembers(false);
      });

    return () => {
      isMounted = false;
    };
  }, [selectedGroup?.id]);

  // Live Group Chat history & Socket.IO listener (separate from 1-on-1 Messages!)
  useEffect(() => {
    if (!selectedGroup?.id || workspaceTab !== 'chat' || !currentUserId) return;
    let isMounted = true;
    const gid = selectedGroup.id;

    setLoadingChat(true);
    fetchChatHistory(currentUserId, `group_${gid}`)
      .then((history) => {
        if (isMounted) {
          setChatMessages(Array.isArray(history) ? history : []);
        }
      })
      .finally(() => {
        if (isMounted) setLoadingChat(false);
      });

    joinChat(currentUserId);
    joinGroupRoom(gid);

    const handleIncoming = (msg) => {
      const msgGid = msg?.group_id || (String(msg?.receiver_id || '').startsWith('group_')
        ? parseInt(String(msg.receiver_id).replace('group_', ''), 10)
        : null);
      if (String(msgGid) !== String(gid)) return;

      setChatMessages((prev) => {
        if (prev.some((m) => String(m.id) === String(msg.id))) return prev;
        return [...prev, msg];
      });
    };

    const unsubNew = subscribeToNewMessages(handleIncoming);
    const unsubSent = subscribeToSentMessage(handleIncoming);

    return () => {
      isMounted = false;
      leaveGroupRoom(gid);
      unsubNew?.();
      unsubSent?.();
    };
  }, [selectedGroup?.id, workspaceTab, currentUserId]);

  useEffect(() => {
    if (workspaceTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages, workspaceTab]);

  // Determine whether current user is Admin of selectedGroup
  const isCurrentUserGroupAdmin = useMemo(() => {
    if (!selectedGroup || !currentUserId) return false;
    if (selectedGroup.is_admin) return true;
    if (selectedGroup.created_by && String(selectedGroup.created_by) === String(currentUserId)) return true;
    return members.some((m) => String(m.user_id) === String(currentUserId) && m.role === 'admin');
  }, [selectedGroup, currentUserId, members]);

  // Join / Leave Group
  const handleJoin = async (group) => {
    if (!currentUserId) {
      toast.error('Please log in to join this group');
      return;
    }
    try {
      setActionLoadingId(group.id);
      const applyJoined = (g) => {
        if (String(g.id) !== String(group.id)) return g;
        const nextCount = typeof g.actual_members_count === 'number' ? g.actual_members_count + 1 : 1;
        return { ...g, is_member: true, actual_members_count: nextCount };
      };
      setGroups((prev) => prev.map(applyJoined));
      setSelectedGroup((prev) => (prev ? applyJoined(prev) : prev));

      await joinGroup(currentUserId, group.id);
      toast.success(`Joined "${group.name}"! You can now chat in this group.`);

      if (selectedGroup && String(selectedGroup.id) === String(group.id)) {
        const memData = await fetchGroupMembers(group.id);
        if (memData?.success) setMembers(memData.members || []);
      }
    } catch (err) {
      console.error('Join error:', err);
      setGroups((prev) => prev.map((g) => (String(g.id) === String(group.id) ? { ...g, is_member: false } : g)));
      setSelectedGroup((prev) => (prev && String(prev.id) === String(group.id) ? { ...prev, is_member: false } : prev));
      toast.error(err.message || 'Failed to join group');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleLeave = async (group) => {
    const confirmLeave = window.confirm(`Are you sure you want to leave "${group.name}"?`);
    if (!confirmLeave) return;

    try {
      setActionLoadingId(group.id);
      const applyLeft = (g) => {
        if (String(g.id) !== String(group.id)) return g;
        const nextCount = typeof g.actual_members_count === 'number' ? Math.max(0, g.actual_members_count - 1) : 0;
        return { ...g, is_member: false, actual_members_count: nextCount };
      };
      setGroups((prev) => prev.map(applyLeft));
      setSelectedGroup((prev) => (prev ? applyLeft(prev) : prev));

      await leaveGroup(currentUserId, group.id);
      toast(`Left ${group.name}`);

      if (selectedGroup && String(selectedGroup.id) === String(group.id)) {
        const memData = await fetchGroupMembers(group.id);
        if (memData?.success) setMembers(memData.members || []);
      }
    } catch (err) {
      console.error('Leave error:', err);
      toast.error(err.message || 'Failed to leave group');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Admin: Make / Dismiss Admin
  const handleToggleAdminRole = async (member) => {
    if (!selectedGroup?.id || !currentUserId) return;
    const nextRole = member.role === 'admin' ? 'member' : 'admin';
    try {
      setManagingMemberId(member.user_id);
      const res = await updateGroupMemberRole(selectedGroup.id, member.user_id, {
        actorUserId: currentUserId,
        role: nextRole,
      });
      setMembers((prev) =>
        prev.map((m) => (String(m.user_id) === String(member.user_id) ? { ...m, role: nextRole } : m))
      );
      toast.success(res.message || `Updated ${member.name}'s role`);
    } catch (err) {
      toast.error(err.message || 'Failed to update admin role');
    } finally {
      setManagingMemberId(null);
    }
  };

  // Admin: Remove User from Group
  const handleRemoveMember = async (member) => {
    if (!selectedGroup?.id || !currentUserId) return;
    const ok = window.confirm(`Remove ${member.name} from "${selectedGroup.name}"?`);
    if (!ok) return;

    try {
      setManagingMemberId(member.user_id);
      await removeGroupMember(selectedGroup.id, member.user_id, currentUserId);
      setMembers((prev) => prev.filter((m) => String(m.user_id) !== String(member.user_id)));
      setGroups((prev) =>
        prev.map((g) =>
          String(g.id) === String(selectedGroup.id)
            ? { ...g, actual_members_count: Math.max(1, (g.actual_members_count || 1) - 1) }
            : g
        )
      );
      setSelectedGroup((prev) =>
        prev && String(prev.id) === String(selectedGroup.id)
          ? { ...prev, actual_members_count: Math.max(1, (prev.actual_members_count || 1) - 1) }
          : prev
      );
      toast.success(`${member.name} removed from group`);
    } catch (err) {
      toast.error(err.message || 'Failed to remove member');
    } finally {
      setManagingMemberId(null);
    }
  };

  // Admin: Open Add Members Modal
  const openAddMembersModal = async () => {
    setShowAddMembersModal(true);
    setSelectedAddMemberIds([]);
    setAddMemberSearch('');
    if (shareUsersList.length === 0) {
      setLoadingShareUsers(true);
      try {
        const list = await fetchLeaders(currentUserId);
        setShareUsersList(Array.isArray(list) ? list : []);
      } finally {
        setLoadingShareUsers(false);
      }
    }
  };

  const handleConfirmAddMembers = async () => {
    if (!selectedGroup?.id || selectedAddMemberIds.length === 0) {
      toast.error('Select at least one user to add');
      return;
    }
    try {
      setAddingMembers(true);
      const res = await addGroupMembers(selectedGroup.id, {
        actorUserId: currentUserId,
        memberIds: selectedAddMemberIds,
      });
      toast.success(res.message || 'Members added to group!');
      setShowAddMembersModal(false);
      const memData = await fetchGroupMembers(selectedGroup.id);
      if (memData?.success) {
        setMembers(memData.members || []);
        const newCount = memData.members?.length || selectedGroup.actual_members_count || 1;
        setGroups((prev) =>
          prev.map((g) => (String(g.id) === String(selectedGroup.id) ? { ...g, actual_members_count: newCount } : g))
        );
        setSelectedGroup((prev) => (prev ? { ...prev, actual_members_count: newCount } : prev));
      }
    } catch (err) {
      toast.error(err.message || 'Failed to add members');
    } finally {
      setAddingMembers(false);
    }
  };

  // Admin: Save Group Name / Category / Description
  const handleSaveGroupInfo = async (e) => {
    e.preventDefault();
    if (!selectedGroup?.id || !editName.trim()) {
      toast.error('Group name is required');
      return;
    }
    try {
      setSavingGroupInfo(true);
      const res = await updateGroupDetails(selectedGroup.id, {
        actorUserId: currentUserId,
        name: editName.trim(),
        category: editCategory,
        description: editDesc.trim(),
      });
      const updated = res.group || {
        ...selectedGroup,
        name: editName.trim(),
        category: editCategory,
        description: editDesc.trim(),
      };
      setGroups((prev) =>
        prev.map((g) => (String(g.id) === String(selectedGroup.id) ? { ...g, ...updated } : g))
      );
      setSelectedGroup((prev) => (prev ? { ...prev, ...updated } : prev));
      setEditingGroupInfo(false);
      toast.success('Group info updated!');
    } catch (err) {
      toast.error(err.message || 'Failed to update group info');
    } finally {
      setSavingGroupInfo(false);
    }
  };

  // Create Group (creator becomes admin automatically)
  const handleCreateGroupSubmit = async (e) => {
    e.preventDefault();
    const nameTrimmed = newGroupName.trim();
    if (!nameTrimmed) {
      toast.error('Please enter a group name');
      return;
    }

    try {
      setCreatingGroup(true);
      const created = await createGroup({
        name: nameTrimmed,
        category: newGroupCategory,
        description: newGroupDesc.trim() || 'Connect and collaborate with direct selling leaders.',
        userId: currentUserId,
      });

      const groupObj = {
        ...created,
        id: created?.id || Date.now(),
        name: created?.name || nameTrimmed,
        category: created?.category || newGroupCategory,
        description: created?.description || newGroupDesc.trim(),
        created_by: created?.created_by || currentUserId,
        actual_members_count: 1,
        is_member: true,
        is_admin: true,
      };

      setGroups((prev) => [groupObj, ...prev.filter((g) => String(g.id) !== String(groupObj.id))]);
      setShowCreateModal(false);
      setNewGroupName('');
      setNewGroupDesc('');
      setActiveTab('my-groups');
      handleSelectGroup(groupObj);
      toast.success(`Group "${groupObj.name}" created! You are the Group Admin.`);
    } catch (err) {
      console.error('Create group error:', err);
      toast.error(err.message || 'Failed to create group');
    } finally {
      setCreatingGroup(false);
    }
  };

  // Group Chat Send Message & Photo
  const handleSendGroupMessage = async (e) => {
    e?.preventDefault();
    const text = chatInput.trim();
    if (!text || !selectedGroup?.id || !currentUserId || sendingChat) return;
    setSendingChat(true);
    setChatInput('');
    try {
      emitSendMessage({
        senderId: currentUserId,
        receiverId: `group_${selectedGroup.id}`,
        groupId: selectedGroup.id,
        text,
      });
    } catch {
      await sendChatMessageHttp({
        senderId: currentUserId,
        receiverId: `group_${selectedGroup.id}`,
        groupId: selectedGroup.id,
        text,
      });
    } finally {
      setSendingChat(false);
    }
  };

  const handleUploadChatPhoto = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !selectedGroup?.id || !currentUserId) return;
    try {
      setUploadingChatImg(true);
      const url = await uploadSingleImage(file, 'chat');
      if (url) {
        emitSendMessage({
          senderId: currentUserId,
          receiverId: `group_${selectedGroup.id}`,
          groupId: selectedGroup.id,
          text: '',
          attachment: { type: 'image', url, name: file.name },
        });
      }
    } catch {
      toast.error('Failed to send photo');
    } finally {
      setUploadingChatImg(false);
      if (chatFileInputRef.current) chatFileInputRef.current.value = '';
    }
  };

  // Share Group Modal Handlers
  const openShareModal = async (group) => {
    setShareModalGroup(group);
    setSelectedRecipientIds([]);
    setShareNote('');
    setShareSearch('');
    setCopiedLink(false);

    if (shareUsersList.length === 0) {
      setLoadingShareUsers(true);
      try {
        const list = await fetchLeaders(currentUserId);
        setShareUsersList(Array.isArray(list) ? list : []);
      } finally {
        setLoadingShareUsers(false);
      }
    }
  };

  const handleCopyGroupLink = async (group) => {
    const shareUrl = `${window.location.origin}/groups?groupId=${group.id}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      toast.success('Group invite link copied!');
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      toast.error('Copy failed');
    }
  };

  const handleShareToSelectedUsers = async () => {
    if (!shareModalGroup || selectedRecipientIds.length === 0) {
      toast.error('Select at least one user to share this group');
      return;
    }
    try {
      setSharingGroup(true);
      const res = await shareGroupToUsers(shareModalGroup.id, {
        senderId: currentUserId,
        recipientIds: selectedRecipientIds,
        note: shareNote,
      });
      toast.success(res.message || 'Group shared in chat!');
      setShareModalGroup(null);
    } catch (err) {
      toast.error(err.message || 'Failed to share group');
    } finally {
      setSharingGroup(false);
    }
  };

  // Filtered lists
  const filteredGroups = useMemo(() => {
    return groups.filter((g) => {
      if (activeTab === 'my-groups' && !g.is_member) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = (g.name || '').toLowerCase().includes(q);
        const matchCat = (g.category || '').toLowerCase().includes(q);
        const matchDesc = (g.description || '').toLowerCase().includes(q);
        if (!matchName && !matchCat && !matchDesc) return false;
      }
      return true;
    });
  }, [groups, activeTab, searchQuery]);

  const filteredMembers = useMemo(() => {
    const base = !memberSearch.trim()
      ? [...members]
      : members.filter((m) => {
          const q = memberSearch.toLowerCase();
          return (
            (m.name || '').toLowerCase().includes(q) ||
            (m.level_title || m.role || '').toLowerCase().includes(q)
          );
        });
    // Sort You first, then Group admins, then members (WhatsApp Group info order)
    return base.sort((a, b) => {
      const aSelf = String(a.user_id) === String(currentUserId) ? 0 : 1;
      const bSelf = String(b.user_id) === String(currentUserId) ? 0 : 1;
      if (aSelf !== bSelf) return aSelf - bSelf;
      const aAdmin = a.role === 'admin' ? 0 : 1;
      const bAdmin = b.role === 'admin' ? 0 : 1;
      return aAdmin - bAdmin;
    });
  }, [members, memberSearch, currentUserId]);

  const filteredShareUsers = useMemo(() => {
    return shareUsersList.filter((u) => {
      if (String(u.id) === String(currentUserId)) return false;
      if (!shareSearch.trim()) return true;
      const q = shareSearch.toLowerCase();
      return (
        (u.name || '').toLowerCase().includes(q) ||
        (u.designation || '').toLowerCase().includes(q) ||
        (u.company_brand || '').toLowerCase().includes(q)
      );
    });
  }, [shareUsersList, shareSearch, currentUserId]);

  const isUserAuthenticated = Boolean(storedUser && (storedUser.id || storedUser.email));

  return (
    <>
      {!isUserAuthenticated && <AuthGateModal type="group" targetName="" />}
      <div className={`grp-page-root ${!isUserAuthenticated ? 'auth-gated-blur' : ''}`}>
        <UserHeader
          user={currentUser}
          mobileMenuOpen={mobileMenuOpen}
          setMobileMenuOpen={setMobileMenuOpen}
        />

        <div className="grp-main-layout">
          <UserSidebar
            activeTab="Groups"
            mobileMenuOpen={mobileMenuOpen}
            setMobileMenuOpen={setMobileMenuOpen}
          />

          <main className="grp-content-container">
            <div className={`grp-wa-shell ${selectedGroup ? 'has-selected-group' : ''}`}>
              {/* LEFT PANE: Separate Groups Directory */}
              <section className="grp-left-pane">
                <div className="grp-left-header">
                  <div className="grp-left-title-row">
                    <h2 className="grp-section-title">Groups</h2>
                    <button
                      type="button"
                      className="grp-figma-create-btn"
                      onClick={() => setShowCreateModal(true)}
                    >
                      <FiPlusCircle size={14} />
                      <span>New Group</span>
                    </button>
                  </div>

                  <div className="grp-figma-tabs">
                    <button
                      type="button"
                      className={`grp-figma-tab-btn ${activeTab === 'explore' ? 'active' : ''}`}
                      onClick={() => setActiveTab('explore')}
                    >
                      <span>All Groups</span>
                    </button>
                    <button
                      type="button"
                      className={`grp-figma-tab-btn ${activeTab === 'my-groups' ? 'active' : ''}`}
                      onClick={() => setActiveTab('my-groups')}
                    >
                      <span>My Groups</span>
                    </button>
                  </div>

                  <div className="grp-figma-search grp-left-search">
                    <FiSearch className="grp-figma-search-icon" />
                    <input
                      type="text"
                      placeholder="Search groups or topics..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="grp-figma-search-input"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        className="grp-figma-search-clear"
                        onClick={() => setSearchQuery('')}
                      >
                        <FiX size={12} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="grp-left-list">
                  {loading ? (
                    <div className="grp-loading-box">
                      <div className="grp-spinner" />
                      <span>Loading groups...</span>
                    </div>
                  ) : filteredGroups.length === 0 ? (
                    <div className="grp-empty-box">
                      <p>
                        {activeTab === 'my-groups'
                          ? "You haven't joined any groups yet."
                          : 'No groups found matching your search.'}
                      </p>
                      <button
                        type="button"
                        className="grp-figma-create-btn"
                        style={{ marginTop: 12 }}
                        onClick={() => (activeTab === 'my-groups' ? setActiveTab('explore') : setShowCreateModal(true))}
                      >
                        {activeTab === 'my-groups' ? 'Explore Groups' : 'Create Group'}
                      </button>
                    </div>
                  ) : (
                    filteredGroups.map((group) => {
                      const isMember = Boolean(group.is_member);
                      const isSelected = selectedGroup && String(selectedGroup.id) === String(group.id);
                      const isActionLoading = actionLoadingId === group.id;

                      return (
                        <div
                          key={group.id}
                          className={`grp-list-item ${isSelected ? 'selected' : ''}`}
                          onClick={() => handleSelectGroup(group)}
                        >
                          <img
                            src={formatGroupAvatar(group)}
                            alt={group.name}
                            className="grp-figma-avatar"
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = fallbackAvatarUrl(group.name || 'G', '6B11D7');
                            }}
                          />
                          <div className="grp-figma-info" style={{ flex: 1 }}>
                            <div className="grp-item-top-row">
                              <span className="grp-figma-name">{group.name}</span>
                              {isMember && <span className="grp-joined-pill">Joined</span>}
                            </div>
                            <span className="grp-figma-sub">
                              {group.category || 'Community'} • {getMemberCountLabel(group)}
                            </span>
                          </div>

                          {!isMember && (
                            <button
                              type="button"
                              className="grp-quick-join-btn"
                              disabled={isActionLoading}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleJoin(group);
                              }}
                            >
                              {isActionLoading ? '...' : 'Join'}
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </section>

              {/* RIGHT PANE: WhatsApp-style Group Chat & Info (No Posts, Isolated from Messages) */}
              <section className="grp-right-pane">
                {!selectedGroup ? (
                  <div className="grp-wa-welcome">
                    <div className="grp-wa-welcome-icon">
                      <FiUsers size={38} />
                    </div>
                    <h3>WhatsApp-Style Groups</h3>
                    <p>
                      Select any group from the left to preview the group chat &amp; members list.
                      Join anytime to participate, manage members (Admin), or share the group invite link with others.
                    </p>
                  </div>
                ) : (
                  <div className="grp-workspace">
                    {/* Top WhatsApp-style Group Bar */}
                    <div className="grp-ws-header">
                      <div className="grp-ws-header-left">
                        <button
                          type="button"
                          className="grp-ws-back-btn"
                          onClick={() => {
                            setSelectedGroup(null);
                            setSearchParams({}, { replace: true });
                          }}
                          aria-label="Back to groups"
                        >
                          <FiArrowLeft size={19} />
                        </button>
                        <img
                          src={formatGroupAvatar(selectedGroup)}
                          alt={selectedGroup.name}
                          className="grp-ws-avatar"
                          onClick={() => setWorkspaceTab('info')}
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = fallbackAvatarUrl(selectedGroup.name || 'G', '6B11D7');
                          }}
                        />
                        <div className="grp-ws-title-box" onClick={() => setWorkspaceTab('info')}>
                          <h3>{selectedGroup.name}</h3>
                          <span>
                            {getMemberCountLabel(selectedGroup)} • {selectedGroup.category || 'Community'}
                            {isCurrentUserGroupAdmin ? ' • You are Admin' : ''}
                          </span>
                        </div>
                      </div>

                      <div className="grp-ws-header-actions">
                        <button
                          type="button"
                          className="grp-ws-share-btn"
                          onClick={() => openShareModal(selectedGroup)}
                          title="Share Group with Users"
                        >
                          <FiShare2 size={15} />
                          <span>Share</span>
                        </button>

                        {selectedGroup.is_member ? (
                          <button
                            type="button"
                            className="grp-ws-joined-btn"
                            onClick={() => handleLeave(selectedGroup)}
                            disabled={actionLoadingId === selectedGroup.id}
                            title="Click to leave group"
                          >
                            <FiCheck size={14} />
                            <span>Joined</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="grp-ws-join-btn"
                            onClick={() => handleJoin(selectedGroup)}
                            disabled={actionLoadingId === selectedGroup.id}
                          >
                            <FiUserPlus size={14} />
                            <span>{actionLoadingId === selectedGroup.id ? 'Joining...' : 'Join Group'}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* 2 Clean Tabs: Group Chat | Info & Members */}
                    <div className="grp-ws-tabs">
                      <button
                        type="button"
                        className={`grp-ws-tab ${workspaceTab === 'chat' ? 'active' : ''}`}
                        onClick={() => setWorkspaceTab('chat')}
                      >
                        <FiMessageSquare size={15} />
                        <span>Group Chat</span>
                      </button>
                      <button
                        type="button"
                        className={`grp-ws-tab ${workspaceTab === 'info' ? 'active' : ''}`}
                        onClick={() => setWorkspaceTab('info')}
                      >
                        <FiInfo size={15} />
                        <span>Info &amp; Members ({members.length})</span>
                      </button>
                    </div>

                    {/* TAB 1: WHATSAPP-STYLE GROUP CHAT */}
                    {workspaceTab === 'chat' && (
                      <div className="grp-chat-container">
                        {!selectedGroup.is_member && (
                          <div className="grp-preview-strip">
                            <span>Previewing group — Join to participate in chat</span>
                            <button
                              type="button"
                              className="grp-ws-join-btn"
                              onClick={() => handleJoin(selectedGroup)}
                            >
                              Join Group
                            </button>
                          </div>
                        )}

                        <div className="grp-chat-messages">
                          {loadingChat ? (
                            <div className="grp-loading-box">
                              <div className="grp-spinner" />
                              <span>Loading group chat...</span>
                            </div>
                          ) : chatMessages.length === 0 ? (
                            <div className="grp-empty-box" style={{ padding: '44px 16px' }}>
                              <FiMessageSquare size={32} color="#94A3B8" />
                              <p style={{ marginTop: 10 }}>
                                No messages in {selectedGroup.name} yet. Say hello!
                              </p>
                            </div>
                          ) : (
                            chatMessages.map((msg, idx) => {
                              if (msg.attachment?.type === 'group_event') {
                                return (
                                  <div key={msg.id || idx} className="grp-chat-system-pill">
                                    <span>{msg.attachment.eventText || msg.text}</span>
                                  </div>
                                );
                              }
                              const isMe = String(msg.sender_id) === String(currentUserId);
                              return (
                                <div
                                  key={msg.id || idx}
                                  className={`grp-chat-row ${isMe ? 'me' : 'them'}`}
                                >
                                  {!isMe && (
                                    <img
                                      src={formatUserAvatar(msg.sender_name, msg.sender_avatar)}
                                      alt={msg.sender_name || 'Member'}
                                      className="grp-chat-msg-avatar"
                                      onError={(e) => {
                                        e.currentTarget.onerror = null;
                                        e.currentTarget.src = fallbackAvatarUrl(msg.sender_name || 'M');
                                      }}
                                    />
                                  )}
                                  <div className="grp-chat-bubble">
                                    {!isMe && (
                                      <div className="grp-chat-sender-name">{msg.sender_name || 'Member'}</div>
                                    )}
                                    {msg.attachment?.type === 'image' && msg.attachment?.url && (
                                      <img
                                        src={msg.attachment.url}
                                        alt="attachment"
                                        className="grp-chat-img"
                                        onClick={() => window.open(msg.attachment.url, '_blank')}
                                      />
                                    )}
                                    {msg.text && <p className="grp-chat-text">{msg.text}</p>}
                                    <span className="grp-chat-time">
                                      {msg.created_at
                                        ? new Date(msg.created_at).toLocaleTimeString([], {
                                            hour: '2-digit',
                                            minute: '2-digit',
                                          })
                                        : 'Now'}
                                    </span>
                                  </div>
                                </div>
                              );
                            })
                          )}
                          <div ref={chatEndRef} />
                        </div>

                        {selectedGroup.is_member ? (
                          <form className="grp-chat-input-bar" onSubmit={handleSendGroupMessage}>
                            <input
                              ref={chatFileInputRef}
                              type="file"
                              accept="image/*"
                              style={{ display: 'none' }}
                              onChange={handleUploadChatPhoto}
                            />
                            <button
                              type="button"
                              className="grp-chat-attach-btn"
                              onClick={() => chatFileInputRef.current?.click()}
                              disabled={uploadingChatImg}
                              title="Send Photo"
                            >
                              <FiImage size={18} />
                            </button>
                            <input
                              type="text"
                              className="grp-chat-input"
                              placeholder={`Message ${selectedGroup.name}...`}
                              value={chatInput}
                              onChange={(e) => setChatInput(e.target.value)}
                            />
                            <button
                              type="submit"
                              className="grp-chat-send-btn"
                              disabled={!chatInput.trim() || sendingChat}
                              title="Send Message"
                            >
                              <FiSend size={16} />
                            </button>
                          </form>
                        ) : (
                          <div className="grp-chat-join-gate">
                            <div className="grp-chat-lock-text">
                              <FiLock size={15} />
                              <span>Join this group to send messages in chat</span>
                            </div>
                            <button
                              type="button"
                              className="grp-ws-join-btn"
                              onClick={() => handleJoin(selectedGroup)}
                              disabled={actionLoadingId === selectedGroup.id}
                            >
                              Join Group to Chat
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* TAB 2: GROUP INFO, ADMIN CONTROLS & MEMBERS */}
                    {workspaceTab === 'info' && (
                      <div className="grp-ws-body">
                        <div className="grp-info-card">
                          <div className="grp-info-hero">
                            <img
                              src={formatGroupAvatar(selectedGroup)}
                              alt={selectedGroup.name}
                              className="grp-info-hero-img"
                              onError={(e) => {
                                e.currentTarget.onerror = null;
                                e.currentTarget.src = fallbackAvatarUrl(selectedGroup.name || 'G', '6B11D7');
                              }}
                            />
                            <h4>{selectedGroup.name}</h4>
                            <span className="grp-info-badge">{selectedGroup.category || 'Community'}</span>
                            <p className="grp-info-desc">
                              {selectedGroup.description || 'Connect and collaborate with Fortaa leaders.'}
                            </p>
                            {isCurrentUserGroupAdmin && !editingGroupInfo && (
                              <button
                                type="button"
                                className="grp-edit-info-btn"
                                onClick={() => {
                                  setEditName(selectedGroup.name || '');
                                  setEditCategory(selectedGroup.category || 'Leadership');
                                  setEditDesc(selectedGroup.description || '');
                                  setEditingGroupInfo(true);
                                }}
                              >
                                <FiEdit2 size={13} />
                                <span>Edit Group Info</span>
                              </button>
                            )}
                          </div>

                          {isCurrentUserGroupAdmin && editingGroupInfo && (
                            <form className="grp-edit-info-form" onSubmit={handleSaveGroupInfo}>
                              <input
                                type="text"
                                className="grp-form-input"
                                placeholder="Group Name"
                                value={editName}
                                onChange={(e) => setEditName(e.target.value)}
                                required
                              />
                              <select
                                className="grp-form-select"
                                value={editCategory}
                                onChange={(e) => setEditCategory(e.target.value)}
                              >
                                {CATEGORIES.map((c) => (
                                  <option key={c} value={c}>{c}</option>
                                ))}
                              </select>
                              <textarea
                                className="grp-form-textarea"
                                rows={2}
                                placeholder="Description"
                                value={editDesc}
                                onChange={(e) => setEditDesc(e.target.value)}
                              />
                              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                                <button
                                  type="button"
                                  className="grp-modal-cancel"
                                  onClick={() => setEditingGroupInfo(false)}
                                >
                                  Cancel
                                </button>
                                <button type="submit" className="grp-modal-submit" disabled={savingGroupInfo}>
                                  {savingGroupInfo ? 'Saving...' : 'Save Info'}
                                </button>
                              </div>
                            </form>
                          )}

                          <div className="grp-info-actions-grid">
                            <button
                              type="button"
                              className="grp-info-action-tile"
                              onClick={() => openShareModal(selectedGroup)}
                            >
                              <FiShare2 size={18} />
                              <span>Share with Users</span>
                            </button>
                            <button
                              type="button"
                              className="grp-info-action-tile"
                              onClick={() => handleCopyGroupLink(selectedGroup)}
                            >
                              {copiedLink ? <FiCheck size={18} /> : <FiCopy size={18} />}
                              <span>{copiedLink ? 'Link Copied' : 'Copy Invite Link'}</span>
                            </button>
                            {selectedGroup.is_member ? (
                              <button
                                type="button"
                                className="grp-info-action-tile danger"
                                onClick={() => handleLeave(selectedGroup)}
                              >
                                <FiLogOut size={18} />
                                <span>Leave Group</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="grp-info-action-tile primary"
                                onClick={() => handleJoin(selectedGroup)}
                              >
                                <FiUserPlus size={18} />
                                <span>Join Group</span>
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="grp-info-members-box">
                          <div className="grp-members-head">
                            <h5>Members ({members.length})</h5>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                              {isCurrentUserGroupAdmin && (
                                <button
                                  type="button"
                                  className="grp-figma-create-btn"
                                  onClick={openAddMembersModal}
                                >
                                  <FiUserPlus size={13} />
                                  <span>Add Member</span>
                                </button>
                              )}
                              <div className="grp-figma-search">
                                <FiSearch className="grp-figma-search-icon" />
                                <input
                                  type="text"
                                  placeholder="Search member..."
                                  value={memberSearch}
                                  onChange={(e) => setMemberSearch(e.target.value)}
                                  className="grp-figma-search-input"
                                />
                              </div>
                            </div>
                          </div>

                          {loadingMembers ? (
                            <div className="grp-loading-box">
                              <div className="grp-spinner" />
                            </div>
                          ) : filteredMembers.length === 0 ? (
                            <p style={{ color: '#64748B', fontSize: 13 }}>No members visible yet.</p>
                          ) : (
                            <div className="grp-members-list">
                              {filteredMembers.map((m) => {
                                const isSelf = String(m.user_id) === String(currentUserId);
                                const isCreator = Boolean(m.is_creator);
                                const isMemberAdmin = m.role === 'admin';
                                const isBusy = managingMemberId === m.user_id;
                                const isMenuOpen = activeMemberMenuId === m.user_id;

                                return (
                                  <div
                                    key={m.user_id}
                                    className={`grp-member-row wa-style ${isMenuOpen ? 'menu-open' : ''}`}
                                    onClick={() => {
                                      if (!isSelf) {
                                        setActiveMemberMenuId(isMenuOpen ? null : m.user_id);
                                      }
                                    }}
                                  >
                                    <img
                                      src={formatUserAvatar(m.name, m.avatar_url)}
                                      alt={m.name}
                                      className="grp-member-avatar"
                                      onError={(e) => {
                                        e.currentTarget.onerror = null;
                                        e.currentTarget.src = fallbackAvatarUrl(m.name || 'M');
                                      }}
                                    />
                                    <div className="grp-member-meta">
                                      <strong>{isSelf ? 'You' : m.name}</strong>
                                      <span>{m.level_title || m.company_brand || 'Fortaa Leader'}</span>
                                    </div>

                                    <div className="grp-wa-member-right">
                                      {isMemberAdmin && (
                                        <span className="grp-wa-admin-pill">
                                          Group admin
                                        </span>
                                      )}

                                      {!isSelf && (
                                        <div
                                          className="grp-wa-member-menu-wrap"
                                          ref={isMenuOpen ? memberMenuRef : null}
                                          onClick={(e) => e.stopPropagation()}
                                        >
                                          <button
                                            type="button"
                                            className="grp-wa-chevron-btn"
                                            aria-label="Member actions"
                                            disabled={isBusy}
                                            onClick={() => setActiveMemberMenuId(isMenuOpen ? null : m.user_id)}
                                          >
                                            <FiChevronDown size={16} />
                                          </button>

                                          {isMenuOpen && (
                                            <div className="grp-wa-context-menu">
                                              <button
                                                type="button"
                                                className="grp-wa-menu-item"
                                                onClick={() => {
                                                  setActiveMemberMenuId(null);
                                                  navigate(`/messages?userId=${m.user_id}`);
                                                }}
                                              >
                                                <FiMessageSquare size={14} />
                                                <span>Message {m.name}</span>
                                              </button>

                                              <button
                                                type="button"
                                                className="grp-wa-menu-item"
                                                onClick={() => {
                                                  setActiveMemberMenuId(null);
                                                  navigate(`/profile/${m.user_id}`);
                                                }}
                                              >
                                                <FiUser size={14} />
                                                <span>View profile</span>
                                              </button>

                                              {isCurrentUserGroupAdmin && !isCreator && (
                                                <>
                                                  <div className="grp-wa-menu-divider" />
                                                  <button
                                                    type="button"
                                                    className="grp-wa-menu-item"
                                                    disabled={isBusy}
                                                    onClick={() => {
                                                      setActiveMemberMenuId(null);
                                                      handleToggleAdminRole(m);
                                                    }}
                                                  >
                                                    <FiShield size={14} />
                                                    <span>{isMemberAdmin ? 'Dismiss as admin' : 'Make group admin'}</span>
                                                  </button>
                                                  <button
                                                    type="button"
                                                    className="grp-wa-menu-item danger"
                                                    disabled={isBusy}
                                                    onClick={() => {
                                                      setActiveMemberMenuId(null);
                                                      handleRemoveMember(m);
                                                    }}
                                                  >
                                                    <FiUserMinus size={14} />
                                                    <span>Remove {m.name}</span>
                                                  </button>
                                                </>
                                              )}
                                            </div>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </section>
            </div>
          </main>
        </div>

        {/* Create Group Modal */}
        {showCreateModal && (
          <div className="grp-modal-backdrop" onClick={() => setShowCreateModal(false)}>
            <div className="grp-modal-box" onClick={(e) => e.stopPropagation()}>
              <div className="grp-modal-header">
                <div>
                  <h3 className="grp-modal-title">Create New Group</h3>
                  <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748B' }}>
                    You automatically become the Group Admin — manage members &amp; chat together
                  </p>
                </div>
                <button
                  type="button"
                  className="grp-modal-close"
                  onClick={() => setShowCreateModal(false)}
                >
                  <FiX />
                </button>
              </div>

              <form onSubmit={handleCreateGroupSubmit} className="grp-modal-form">
                <div className="grp-form-group">
                  <label className="grp-form-label">Group Name *</label>
                  <input
                    type="text"
                    className="grp-form-input"
                    placeholder="e.g. Mumbai Direct Selling Masterminds"
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    required
                    autoFocus
                  />
                </div>

                <div className="grp-form-group">
                  <label className="grp-form-label">Category</label>
                  <select
                    className="grp-form-select"
                    value={newGroupCategory}
                    onChange={(e) => setNewGroupCategory(e.target.value)}
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grp-form-group">
                  <label className="grp-form-label">Description</label>
                  <textarea
                    className="grp-form-textarea"
                    rows={3}
                    placeholder="Describe your group topics, goals, and rules..."
                    value={newGroupDesc}
                    onChange={(e) => setNewGroupDesc(e.target.value)}
                  />
                </div>

                <div className="grp-modal-actions">
                  <button
                    type="button"
                    className="grp-modal-cancel"
                    onClick={() => setShowCreateModal(false)}
                    disabled={creatingGroup}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="grp-modal-submit"
                    disabled={creatingGroup || !newGroupName.trim()}
                  >
                    {creatingGroup ? 'Creating...' : 'Create Group'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Share Group With Users Modal */}
        {shareModalGroup && (
          <div className="grp-modal-backdrop" onClick={() => setShareModalGroup(null)}>
            <div className="grp-modal-box" onClick={(e) => e.stopPropagation()}>
              <div className="grp-modal-header">
                <div>
                  <h3 className="grp-modal-title">Share "{shareModalGroup.name}"</h3>
                  <p style={{ margin: '4px 0 0 0', fontSize: '12.5px', color: '#64748B' }}>
                    Send a direct group invite or copy link to share anywhere
                  </p>
                </div>
                <button
                  type="button"
                  className="grp-modal-close"
                  onClick={() => setShareModalGroup(null)}
                >
                  <FiX />
                </button>
              </div>

              <div className="grp-share-link-bar">
                <span className="grp-share-link-url">
                  {window.location.origin}/groups?groupId={shareModalGroup.id}
                </span>
                <button
                  type="button"
                  className="grp-figma-create-btn"
                  onClick={() => handleCopyGroupLink(shareModalGroup)}
                >
                  {copiedLink ? <FiCheck size={13} /> : <FiCopy size={13} />}
                  <span>{copiedLink ? 'Copied' : 'Copy'}</span>
                </button>
              </div>

              <div className="grp-figma-search" style={{ width: '100%', boxSizing: 'border-box', marginBottom: 10 }}>
                <FiSearch className="grp-figma-search-icon" />
                <input
                  type="text"
                  placeholder="Search Fortaa users to invite..."
                  value={shareSearch}
                  onChange={(e) => setShareSearch(e.target.value)}
                  className="grp-figma-search-input"
                  style={{ width: '100%' }}
                />
              </div>

              <div className="grp-share-users-list">
                {loadingShareUsers ? (
                  <div className="grp-loading-box" style={{ padding: 24 }}>
                    <div className="grp-spinner" />
                  </div>
                ) : filteredShareUsers.length === 0 ? (
                  <p style={{ textAlign: 'center', color: '#64748B', fontSize: 13 }}>No users found.</p>
                ) : (
                  filteredShareUsers.map((u) => {
                    const checked = selectedRecipientIds.includes(u.id);
                    return (
                      <div
                        key={u.id}
                        className={`grp-share-user-row ${checked ? 'checked' : ''}`}
                        onClick={() =>
                          setSelectedRecipientIds((prev) =>
                            checked ? prev.filter((id) => id !== u.id) : [...prev, u.id]
                          )
                        }
                      >
                        <img
                          src={formatUserAvatar(u.name, u.avatar_url)}
                          alt={u.name}
                          className="grp-member-avatar"
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = fallbackAvatarUrl(u.name || 'U');
                          }}
                        />
                        <div className="grp-member-meta">
                          <strong>{u.name}</strong>
                          <span>{u.designation || u.company_brand || 'Fortaa Member'}</span>
                        </div>
                        <div className={`grp-share-checkbox ${checked ? 'checked' : ''}`}>
                          {checked && <FiCheck size={12} color="#fff" />}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <input
                type="text"
                className="grp-form-input"
                style={{ marginTop: 10 }}
                placeholder="Optional note (e.g. Join this awesome community!)"
                value={shareNote}
                onChange={(e) => setShareNote(e.target.value)}
              />

              <div className="grp-modal-actions">
                <button
                  type="button"
                  className="grp-modal-cancel"
                  onClick={() => setShareModalGroup(null)}
                >
                  Close
                </button>
                <button
                  type="button"
                  className="grp-modal-submit"
                  disabled={sharingGroup || selectedRecipientIds.length === 0}
                  onClick={handleShareToSelectedUsers}
                >
                  {sharingGroup
                    ? 'Sending...'
                    : `Send Invite (${selectedRecipientIds.length})`}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Admin: Add Members Modal */}
        {showAddMembersModal && selectedGroup && (
          <div className="grp-modal-backdrop" onClick={() => setShowAddMembersModal(false)}>
            <div className="grp-modal-box" onClick={(e) => e.stopPropagation()}>
              <div className="grp-modal-header">
                <div>
                  <h3 className="grp-modal-title">Add Members to "{selectedGroup.name}"</h3>
                  <p style={{ margin: '4px 0 0 0', fontSize: '12.5px', color: '#64748B' }}>
                    Only Group Admins can directly add Fortaa users to this group
                  </p>
                </div>
                <button
                  type="button"
                  className="grp-modal-close"
                  onClick={() => setShowAddMembersModal(false)}
                >
                  <FiX />
                </button>
              </div>

              <div className="grp-figma-search" style={{ width: '100%', boxSizing: 'border-box', marginBottom: 10 }}>
                <FiSearch className="grp-figma-search-icon" />
                <input
                  type="text"
                  placeholder="Search user to add..."
                  value={addMemberSearch}
                  onChange={(e) => setAddMemberSearch(e.target.value)}
                  className="grp-figma-search-input"
                  style={{ width: '100%' }}
                />
              </div>

              <div className="grp-share-users-list">
                {loadingShareUsers ? (
                  <div className="grp-loading-box" style={{ padding: 24 }}>
                    <div className="grp-spinner" />
                  </div>
                ) : (
                  shareUsersList
                    .filter((u) => {
                      const alreadyIn = members.some((m) => String(m.user_id) === String(u.id));
                      if (alreadyIn) return false;
                      if (!addMemberSearch.trim()) return true;
                      const q = addMemberSearch.toLowerCase();
                      return (u.name || '').toLowerCase().includes(q) || (u.designation || '').toLowerCase().includes(q);
                    })
                    .map((u) => {
                      const checked = selectedAddMemberIds.includes(u.id);
                      return (
                        <div
                          key={u.id}
                          className={`grp-share-user-row ${checked ? 'checked' : ''}`}
                          onClick={() =>
                            setSelectedAddMemberIds((prev) =>
                              checked ? prev.filter((id) => id !== u.id) : [...prev, u.id]
                            )
                          }
                        >
                          <img
                            src={formatUserAvatar(u.name, u.avatar_url)}
                            alt={u.name}
                            className="grp-member-avatar"
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = fallbackAvatarUrl(u.name || 'U');
                            }}
                          />
                          <div className="grp-member-meta">
                            <strong>{u.name}</strong>
                            <span>{u.designation || u.company_brand || 'Fortaa Member'}</span>
                          </div>
                          <div className={`grp-share-checkbox ${checked ? 'checked' : ''}`}>
                            {checked && <FiCheck size={12} color="#fff" />}
                          </div>
                        </div>
                      );
                    })
                )}
              </div>

              <div className="grp-modal-actions">
                <button
                  type="button"
                  className="grp-modal-cancel"
                  onClick={() => setShowAddMembersModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="grp-modal-submit"
                  disabled={addingMembers || selectedAddMemberIds.length === 0}
                  onClick={handleConfirmAddMembers}
                >
                  {addingMembers ? 'Adding...' : `Add Members (${selectedAddMemberIds.length})`}
                </button>
              </div>
            </div>
          </div>
        )}

        <UserMobileBottomNav active="Groups" />
      </div>
    </>
  );
}
