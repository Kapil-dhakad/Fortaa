import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  Modal,
  TouchableWithoutFeedback,
  Alert,
  ActivityIndicator,
  RefreshControl,
  Share,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getSafeTopPadding, getSafeBottomPadding } from '../utils/safeArea';
import UserHeader from '../components/UserHeader';
import {
  getAllGroupsApi,
  getGroupByIdApi,
  joinGroupApi,
  leaveGroupApi,
  createGroupApi,
  getGroupMembersApi,
  addGroupMembersApi,
  updateGroupDetailsApi,
  updateGroupMemberRoleApi,
  removeGroupMemberApi,
  shareGroupToUsersApi,
  getChatHistoryApi,
  sendMessageApi,
  uploadChatMediaApi,
  getLeadersApi,
  getFullAvatarUrl,
} from '../services/api';

const CATEGORIES = ['All', 'My Groups', 'Leadership', 'Direct Selling', 'Motivation', 'Health & Wellness', 'Marketing'];
const CREATE_CATEGORIES = ['Leadership', 'Direct Selling', 'Motivation', 'Health & Wellness', 'Marketing'];

function getMemberCountNumber(g) {
  if (typeof g?.actual_members_count === 'number' && g.actual_members_count > 0) return g.actual_members_count;
  const parsed = parseInt(String(g?.members || '1').replace(/[^\d]/g, ''), 10);
  return Number.isNaN(parsed) ? 1 : parsed;
}

export default function GroupsScreen({
  user,
  initialGroupId = null,
  onClearInitialGroup = null,
  onNavigateToMessages,
  onNavigateToProfile,
  onNavigateToNotifications,
  onNavigateToSettings,
  onLogout,
}) {
  const insets = useSafeAreaInsets();
  const currentUserId = user?.id || user?._id || null;

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Create Group Modal
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupCat, setNewGroupCat] = useState('Leadership');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [creatingGroup, setCreatingGroup] = useState(false);

  // WhatsApp-style Group View (Isolated inside Groups section)
  const [activeGroup, setActiveGroup] = useState(null);
  const [activeGroupTab, setActiveGroupTab] = useState('chat'); // 'chat' | 'info'
  const [actionBusyId, setActionBusyId] = useState(null);

  // Group Chat
  const [chatMessages, setChatMessages] = useState([]);
  const [loadingChat, setLoadingChat] = useState(false);
  const [chatText, setChatText] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const [uploadingChatImg, setUploadingChatImg] = useState(false);
  const chatScrollRef = useRef(null);

  // Group Members & Admin Management
  const [groupMembers, setGroupMembers] = useState([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [managingMemberId, setManagingMemberId] = useState(null);
  const [actionSheetMember, setActionSheetMember] = useState(null);

  // Admin: Add Members & Edit Info
  const [addMembersModalOpen, setAddMembersModalOpen] = useState(false);
  const [addMemberSearch, setAddMemberSearch] = useState('');
  const [selectedAddMembers, setSelectedAddMembers] = useState([]);
  const [addingMembers, setAddingMembers] = useState(false);
  const [editingInfo, setEditingInfo] = useState(false);
  const [editGroupName, setEditGroupName] = useState('');
  const [editGroupCat, setEditGroupCat] = useState('Leadership');
  const [editGroupDesc, setEditGroupDesc] = useState('');
  const [savingInfo, setSavingInfo] = useState(false);

  // Share Modal
  const [shareModalGroup, setShareModalGroup] = useState(null);
  const [shareUsers, setShareUsers] = useState([]);
  const [loadingShareUsers, setLoadingShareUsers] = useState(false);
  const [shareSearch, setShareSearch] = useState('');
  const [selectedRecipients, setSelectedRecipients] = useState([]);
  const [shareNote, setShareNote] = useState('');
  const [sendingShare, setSendingShare] = useState(false);

  const loadGroups = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const list = await getAllGroupsApi(currentUserId);
      setGroups(list);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [currentUserId]);

  useEffect(() => {
    loadGroups();
  }, [loadGroups]);

  // Auto-open shared group invite when navigated from chat invite card
  useEffect(() => {
    if (!initialGroupId) return;
    const match = groups.find((g) => String(g.id) === String(initialGroupId));
    if (match) {
      setActiveGroup(match);
      setActiveGroupTab('chat');
      onClearInitialGroup?.();
      return;
    }
    getGroupByIdApi(initialGroupId, currentUserId).then((fetched) => {
      if (fetched) {
        setActiveGroup(fetched);
        setActiveGroupTab('chat');
      }
      onClearInitialGroup?.();
    });
  }, [initialGroupId, groups, currentUserId, onClearInitialGroup]);

  // Load members when activeGroup opens
  useEffect(() => {
    if (!activeGroup?.id) return;
    let isMounted = true;

    setLoadingMembers(true);
    getGroupMembersApi(activeGroup.id)
      .then((m) => {
        if (isMounted) setGroupMembers(m);
      })
      .finally(() => {
        if (isMounted) setLoadingMembers(false);
      });

    return () => {
      isMounted = false;
    };
  }, [activeGroup?.id]);

  // Load + poll group chat messages while Chat tab is visible
  useEffect(() => {
    if (!activeGroup?.id || activeGroupTab !== 'chat') return;
    let isMounted = true;
    const targetRoom = `group_${activeGroup.id}`;
    const uidForHistory = currentUserId || 0;

    const fetchMsgs = async (showLoader = false) => {
      if (showLoader) setLoadingChat(true);
      try {
        const msgs = await getChatHistoryApi(uidForHistory, targetRoom);
        if (isMounted) setChatMessages(Array.isArray(msgs) ? msgs : []);
      } finally {
        if (isMounted && showLoader) setLoadingChat(false);
      }
    };

    fetchMsgs(true);
    const interval = setInterval(() => fetchMsgs(false), 3500);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [activeGroup?.id, activeGroupTab, currentUserId]);

  const isCurrentUserGroupAdmin = useMemo(() => {
    if (!activeGroup || !currentUserId) return false;
    if (activeGroup.is_admin) return true;
    if (activeGroup.created_by && String(activeGroup.created_by) === String(currentUserId)) return true;
    return groupMembers.some((m) => String(m.user_id) === String(currentUserId) && m.role === 'admin');
  }, [activeGroup, currentUserId, groupMembers]);

  const handleOpenGroup = (group) => {
    setActiveGroup(group);
    setActiveGroupTab('chat');
  };

  // Join / Leave
  const handleToggleJoin = async (group) => {
    if (!currentUserId) {
      Alert.alert('Login Required', 'Please log in to join groups.');
      return;
    }
    const isCurrentlyMember = Boolean(group.is_member);
    if (isCurrentlyMember) {
      Alert.alert('Leave Group', `Are you sure you want to leave "${group.name}"?`, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Leave',
          style: 'destructive',
          onPress: async () => {
            try {
              setActionBusyId(group.id);
              await leaveGroupApi(currentUserId, group.id);
              const updater = (g) =>
                String(g.id) === String(group.id)
                  ? { ...g, is_member: false, actual_members_count: Math.max(0, getMemberCountNumber(g) - 1) }
                  : g;
              setGroups((prev) => prev.map(updater));
              setActiveGroup((prev) => (prev ? updater(prev) : prev));
              if (activeGroup && String(activeGroup.id) === String(group.id)) {
                setGroupMembers(await getGroupMembersApi(group.id));
              }
            } catch (err) {
              Alert.alert('Error', err.message || 'Could not leave group');
            } finally {
              setActionBusyId(null);
            }
          },
        },
      ]);
      return;
    }

    try {
      setActionBusyId(group.id);
      await joinGroupApi(currentUserId, group.id);
      const updater = (g) =>
        String(g.id) === String(group.id)
          ? { ...g, is_member: true, actual_members_count: getMemberCountNumber(g) + 1 }
          : g;
      setGroups((prev) => prev.map(updater));
      setActiveGroup((prev) => (prev ? updater(prev) : prev));
      Alert.alert('Joined 🎉', `You joined "${group.name}". You can now chat in this group!`);
      if (activeGroup && String(activeGroup.id) === String(group.id)) {
        setGroupMembers(await getGroupMembersApi(group.id));
      }
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not join group');
    } finally {
      setActionBusyId(null);
    }
  };

  // Create Group (creator becomes Admin automatically)
  const handleCreateGroup = async () => {
    if (!newGroupName.trim()) {
      Alert.alert('Missing Name', 'Please enter a group name.');
      return;
    }
    try {
      setCreatingGroup(true);
      const created = await createGroupApi({
        name: newGroupName.trim(),
        category: newGroupCat,
        description: newGroupDesc.trim() || 'Connect and collaborate with direct selling leaders.',
        userId: currentUserId,
      });
      const enriched = {
        ...created,
        created_by: created?.created_by || currentUserId,
        actual_members_count: 1,
        is_member: true,
        is_admin: true,
      };
      setGroups((prev) => [enriched, ...prev]);
      setNewGroupName('');
      setNewGroupDesc('');
      setCreateModalOpen(false);
      handleOpenGroup(enriched);
      Alert.alert('Group Created 🎉', `"${enriched.name}" is live! You are the Group Admin.`);
    } catch (err) {
      Alert.alert('Error', err.message || 'Failed to create group');
    } finally {
      setCreatingGroup(false);
    }
  };

  // Send Group Chat Text Message
  const handleSendChat = async () => {
    const txt = chatText.trim();
    if (!txt || !activeGroup?.id || !currentUserId || sendingChat) return;
    setChatText('');
    setSendingChat(true);
    try {
      const sent = await sendMessageApi({
        senderId: currentUserId,
        receiverId: `group_${activeGroup.id}`,
        text: txt,
      });
      if (sent) {
        setChatMessages((prev) => {
          if (prev.some((m) => String(m.id) === String(sent.id))) return prev;
          return [...prev, { ...sent, sender_name: user?.name, sender_avatar: user?.avatar_url }];
        });
        setTimeout(() => chatScrollRef.current?.scrollToEnd({ animated: true }), 100);
      } else {
        Alert.alert('Error', 'Message could not be sent.');
      }
    } catch (err) {
      Alert.alert('Error', err.message || 'Message failed to send');
    } finally {
      setSendingChat(false);
    }
  };

  // Send Photo in Group Chat
  const handlePickChatPhoto = async () => {
    if (!activeGroup?.id || !currentUserId || uploadingChatImg) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission Needed', 'Please allow photo library access.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    if (result.canceled || !result.assets?.[0]?.uri) return;

    try {
      setUploadingChatImg(true);
      const asset = result.assets[0];
      const uploaded = await uploadChatMediaApi(asset.uri, asset.mimeType || 'image/jpeg', asset.fileName || 'photo.jpg');
      if (!uploaded?.url) {
        Alert.alert('Upload Failed', 'Could not upload photo.');
        return;
      }
      const sent = await sendMessageApi({
        senderId: currentUserId,
        receiverId: `group_${activeGroup.id}`,
        text: '',
        attachment: { type: 'image', url: uploaded.url, name: uploaded.filename || 'Photo' },
      });
      if (sent) {
        setChatMessages((prev) => {
          if (prev.some((m) => String(m.id) === String(sent.id))) return prev;
          return [...prev, { ...sent, sender_name: user?.name, sender_avatar: user?.avatar_url }];
        });
        setTimeout(() => chatScrollRef.current?.scrollToEnd({ animated: true }), 100);
      }
    } catch (err) {
      Alert.alert('Error', err.message || 'Failed to send photo');
    } finally {
      setUploadingChatImg(false);
    }
  };

  // Admin: Make Admin / Dismiss Admin
  const handleToggleAdminRole = async (member) => {
    if (!activeGroup?.id || !currentUserId) return;
    const nextRole = member.role === 'admin' ? 'member' : 'admin';
    try {
      setManagingMemberId(member.user_id);
      const res = await updateGroupMemberRoleApi(activeGroup.id, member.user_id, {
        actorUserId: currentUserId,
        role: nextRole,
      });
      setGroupMembers((prev) =>
        prev.map((m) => (String(m.user_id) === String(member.user_id) ? { ...m, role: nextRole } : m))
      );
      Alert.alert('Updated', res.message || `Role updated to ${nextRole}`);
    } catch (err) {
      Alert.alert('Error', err.message || 'Failed to update admin role');
    } finally {
      setManagingMemberId(null);
    }
  };

  // Admin: Remove User from Group
  const handleRemoveMember = (member) => {
    if (!activeGroup?.id || !currentUserId) return;
    Alert.alert('Remove Member', `Remove ${member.name} from "${activeGroup.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            setManagingMemberId(member.user_id);
            await removeGroupMemberApi(activeGroup.id, member.user_id, currentUserId);
            setGroupMembers((prev) => prev.filter((m) => String(m.user_id) !== String(member.user_id)));
            setGroups((prev) =>
              prev.map((g) =>
                String(g.id) === String(activeGroup.id)
                  ? { ...g, actual_members_count: Math.max(1, getMemberCountNumber(g) - 1) }
                  : g
              )
            );
            setActiveGroup((prev) =>
              prev && String(prev.id) === String(activeGroup.id)
                ? { ...prev, actual_members_count: Math.max(1, getMemberCountNumber(prev) - 1) }
                : prev
            );
          } catch (err) {
            Alert.alert('Error', err.message || 'Failed to remove member');
          } finally {
            setManagingMemberId(null);
          }
        },
      },
    ]);
  };

  // Admin: Add Members Modal & Save Info
  const openAddMembersModal = async () => {
    setAddMembersModalOpen(true);
    setSelectedAddMembers([]);
    setAddMemberSearch('');
    if (shareUsers.length === 0) {
      setLoadingShareUsers(true);
      try {
        const list = await getLeadersApi(currentUserId);
        setShareUsers(Array.isArray(list) ? list : []);
      } finally {
        setLoadingShareUsers(false);
      }
    }
  };

  const handleConfirmAddMembers = async () => {
    if (!activeGroup?.id || selectedAddMembers.length === 0) {
      Alert.alert('Select User', 'Choose at least one user to add.');
      return;
    }
    try {
      setAddingMembers(true);
      const res = await addGroupMembersApi(activeGroup.id, {
        actorUserId: currentUserId,
        memberIds: selectedAddMembers,
      });
      Alert.alert('Added 🎉', res.message || 'Members added to group!');
      setAddMembersModalOpen(false);
      const updatedMembers = await getGroupMembersApi(activeGroup.id);
      setGroupMembers(updatedMembers);
      const nextCount = updatedMembers.length || getMemberCountNumber(activeGroup);
      setGroups((prev) =>
        prev.map((g) => (String(g.id) === String(activeGroup.id) ? { ...g, actual_members_count: nextCount } : g))
      );
      setActiveGroup((prev) => (prev ? { ...prev, actual_members_count: nextCount } : prev));
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not add members');
    } finally {
      setAddingMembers(false);
    }
  };

  const handleSaveGroupInfo = async () => {
    if (!activeGroup?.id || !editGroupName.trim()) {
      Alert.alert('Required', 'Group name cannot be empty.');
      return;
    }
    try {
      setSavingInfo(true);
      const res = await updateGroupDetailsApi(activeGroup.id, {
        actorUserId: currentUserId,
        name: editGroupName.trim(),
        category: editGroupCat,
        description: editGroupDesc.trim(),
      });
      const updated = res.group || {
        ...activeGroup,
        name: editGroupName.trim(),
        category: editGroupCat,
        description: editGroupDesc.trim(),
      };
      setGroups((prev) =>
        prev.map((g) => (String(g.id) === String(activeGroup.id) ? { ...g, ...updated } : g))
      );
      setActiveGroup((prev) => (prev ? { ...prev, ...updated } : prev));
      setEditingInfo(false);
      Alert.alert('Saved', 'Group info updated!');
    } catch (err) {
      Alert.alert('Error', err.message || 'Failed to update group info');
    } finally {
      setSavingInfo(false);
    }
  };

  // Share Group Modal
  const openShareModal = async (group) => {
    setShareModalGroup(group);
    setSelectedRecipients([]);
    setShareNote('');
    setShareSearch('');
    if (shareUsers.length === 0) {
      setLoadingShareUsers(true);
      try {
        const list = await getLeadersApi(currentUserId);
        setShareUsers(Array.isArray(list) ? list : []);
      } finally {
        setLoadingShareUsers(false);
      }
    }
  };

  const handleNativeShareLink = async (group) => {
    try {
      await Share.share({
        message: `Join "${group.name}" on Fortaa! View & chat here: https://fortaa.com/groups?groupId=${group.id}`,
      });
    } catch {}
  };

  const handleSendGroupInvite = async () => {
    if (!shareModalGroup || selectedRecipients.length === 0) {
      Alert.alert('Select User', 'Choose at least one user to share this group.');
      return;
    }
    try {
      setSendingShare(true);
      const res = await shareGroupToUsersApi(shareModalGroup.id, {
        senderId: currentUserId,
        recipientIds: selectedRecipients,
        note: shareNote,
      });
      Alert.alert('Shared 🎉', res.message || 'Group invite sent in chat!');
      setShareModalGroup(null);
    } catch (err) {
      Alert.alert('Error', err.message || 'Failed to share group');
    } finally {
      setSendingShare(false);
    }
  };

  const filteredGroups = useMemo(() => {
    return groups.filter((g) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const mName = (g.name || '').toLowerCase().includes(q);
        const mDesc = (g.description || '').toLowerCase().includes(q);
        const mCat = (g.category || '').toLowerCase().includes(q);
        if (!mName && !mDesc && !mCat) return false;
      }
      if (selectedCategory === 'My Groups') return Boolean(g.is_member);
      if (selectedCategory !== 'All') return (g.category || '').toLowerCase() === selectedCategory.toLowerCase();
      return true;
    });
  }, [groups, searchQuery, selectedCategory]);

  const filteredShareUsers = useMemo(() => {
    return shareUsers.filter((u) => {
      if (String(u.id) === String(currentUserId)) return false;
      if (!shareSearch.trim()) return true;
      const q = shareSearch.toLowerCase();
      return (u.name || '').toLowerCase().includes(q) || (u.designation || '').toLowerCase().includes(q);
    });
  }, [shareUsers, shareSearch, currentUserId]);

  return (
    <View style={styles.container}>
      <UserHeader
        user={user}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onNavigateToMessages={onNavigateToMessages}
        onNavigateToNotifications={onNavigateToNotifications || (() => {})}
        onNavigateToProfile={onNavigateToProfile}
        onNavigateToSettings={onNavigateToSettings}
        onLogout={onLogout}
      />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: getSafeBottomPadding(insets, 24) },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadGroups(true)} />}
      >
        <View style={styles.topActionRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.pageTitle}>Community Groups</Text>
            <Text style={styles.pageSubtitle}>View groups, join, chat live &amp; share with leaders</Text>
          </View>
          <TouchableOpacity
            style={styles.createGroupBtn}
            onPress={() => setCreateModalOpen(true)}
            activeOpacity={0.8}
          >
            <LinearGradient
              colors={['#DC3AEE', '#5321E8']}
              style={styles.createGroupGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
            >
              <Feather name="plus" size={16} color="#FFFFFF" />
              <Text style={styles.createGroupBtnText}>New Group</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryPills}
        >
          {CATEGORIES.map((cat) => {
            const isActive = selectedCategory === cat;
            return (
              <TouchableOpacity
                key={cat}
                style={[styles.catPill, isActive && styles.catPillActive]}
                onPress={() => setSelectedCategory(cat)}
                activeOpacity={0.7}
              >
                <Text style={[styles.catPillText, isActive && styles.catPillTextActive]}>{cat}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {loading ? (
          <View style={styles.centerStateBox}>
            <ActivityIndicator size="large" color="#6B11D7" />
            <Text style={styles.centerStateText}>Loading groups...</Text>
          </View>
        ) : filteredGroups.length === 0 ? (
          <View style={styles.centerStateBox}>
            <Feather name="users" size={34} color="#94A3B8" />
            <Text style={styles.centerStateText}>No groups found.</Text>
          </View>
        ) : (
          <View style={styles.groupsList}>
            {filteredGroups.map((group) => {
              const isMember = Boolean(group.is_member);
              const avatarUrl = getFullAvatarUrl(group.icon_url);
              const count = getMemberCountNumber(group);

              return (
                <TouchableOpacity
                  key={group.id}
                  style={styles.groupCard}
                  activeOpacity={0.9}
                  onPress={() => handleOpenGroup(group)}
                >
                  <View style={styles.groupHeaderRow}>
                    {avatarUrl ? (
                      <Image source={{ uri: avatarUrl }} style={styles.groupAvatarImg} />
                    ) : (
                      <LinearGradient colors={['#6B11D7', '#9F21FE']} style={styles.groupAvatarCircle}>
                        <Text style={styles.groupAvatarText}>
                          {(group.name || 'GR').substring(0, 2).toUpperCase()}
                        </Text>
                      </LinearGradient>
                    )}

                    <View style={styles.groupMeta}>
                      <Text style={styles.groupName} numberOfLines={1}>
                        {group.name}
                      </Text>
                      <View style={styles.groupBadgesRow}>
                        <View style={styles.catBadge}>
                          <Text style={styles.catBadgeText}>{group.category || 'Community'}</Text>
                        </View>
                        <Text style={styles.membersCountText}>👥 {count} members</Text>
                      </View>
                    </View>
                  </View>

                  <Text style={styles.groupTagline} numberOfLines={2}>
                    {group.description || 'Connect and collaborate with Fortaa leaders.'}
                  </Text>

                  <View style={styles.groupActionsRow}>
                    <TouchableOpacity
                      style={styles.viewGroupBtn}
                      onPress={() => handleOpenGroup(group)}
                    >
                      <Feather name="eye" size={14} color="#5321E8" />
                      <Text style={styles.viewGroupBtnText}>View Group</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.joinBtn, isMember ? styles.joinedBtn : styles.notJoinedBtn]}
                      onPress={() => handleToggleJoin(group)}
                      disabled={actionBusyId === group.id}
                    >
                      <Feather name={isMember ? 'check' : 'user-plus'} size={14} color={isMember ? '#059669' : '#FFFFFF'} />
                      <Text style={[styles.joinBtnText, isMember ? styles.joinedBtnText : styles.notJoinedBtnText]}>
                        {isMember ? 'Joined' : 'Join'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.shareIconBtn}
                      onPress={() => openShareModal(group)}
                    >
                      <Feather name="share-2" size={16} color="#5321E8" />
                    </TouchableOpacity>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* WHATSAPP-STYLE GROUP VIEW MODAL (Isolated Chat & Admin Info, No Posts) */}
      <Modal
        visible={Boolean(activeGroup)}
        animationType="slide"
        onRequestClose={() => setActiveGroup(null)}
      >
        <KeyboardAvoidingView
          style={{ flex: 1, backgroundColor: '#F8F9FD' }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          {activeGroup && (
            <>
              <View style={[styles.wsHeader, { paddingTop: getSafeTopPadding(insets, 10) }]}>
                <TouchableOpacity style={styles.wsBackBtn} onPress={() => setActiveGroup(null)}>
                  <Feather name="arrow-left" size={20} color="#1E1B4B" />
                </TouchableOpacity>
                <TouchableOpacity style={styles.wsTitleCol} onPress={() => setActiveGroupTab('info')}>
                  <Text style={styles.wsTitle} numberOfLines={1}>
                    {activeGroup.name}
                  </Text>
                  <Text style={styles.wsSubtitle} numberOfLines={1}>
                    {getMemberCountNumber(activeGroup)} members • {activeGroup.category || 'Community'}
                    {isCurrentUserGroupAdmin ? ' • Admin' : ''}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.wsShareBtn}
                  onPress={() => openShareModal(activeGroup)}
                >
                  <Feather name="share-2" size={18} color="#5321E8" />
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.wsJoinPill, activeGroup.is_member && styles.wsJoinedPill]}
                  onPress={() => handleToggleJoin(activeGroup)}
                  disabled={actionBusyId === activeGroup.id}
                >
                  <Text style={[styles.wsJoinPillText, activeGroup.is_member && styles.wsJoinedPillText]}>
                    {activeGroup.is_member ? 'Joined ✓' : 'Join'}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* 2 Tabs: Group Chat | Info & Members */}
              <View style={styles.wsTabsRow}>
                <TouchableOpacity
                  style={[styles.wsTabBtn, activeGroupTab === 'chat' && styles.wsTabBtnActive]}
                  onPress={() => setActiveGroupTab('chat')}
                >
                  <Text style={[styles.wsTabText, activeGroupTab === 'chat' && styles.wsTabTextActive]}>
                    Group Chat
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.wsTabBtn, activeGroupTab === 'info' && styles.wsTabBtnActive]}
                  onPress={() => setActiveGroupTab('info')}
                >
                  <Text style={[styles.wsTabText, activeGroupTab === 'info' && styles.wsTabTextActive]}>
                    Info &amp; Members ({groupMembers.length})
                  </Text>
                </TouchableOpacity>
              </View>

              {/* TAB 1: WHATSAPP-STYLE GROUP CHAT (Previewable, Live inside Group Section) */}
              {activeGroupTab === 'chat' && (
                <View style={{ flex: 1, backgroundColor: '#EFEAE2' }}>
                  {!activeGroup.is_member && (
                    <View style={styles.previewBanner}>
                      <Text style={styles.previewBannerSub}>Previewing group — Join to chat with members</Text>
                      <TouchableOpacity style={styles.wsJoinPill} onPress={() => handleToggleJoin(activeGroup)}>
                        <Text style={styles.wsJoinPillText}>Join</Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  <ScrollView
                    ref={chatScrollRef}
                    style={{ flex: 1 }}
                    contentContainerStyle={{ padding: 14, gap: 8 }}
                    onContentSizeChange={() => chatScrollRef.current?.scrollToEnd({ animated: false })}
                  >
                    {loadingChat ? (
                      <ActivityIndicator color="#5321E8" style={{ marginTop: 32 }} />
                    ) : chatMessages.length === 0 ? (
                      <View style={styles.centerStateBox}>
                        <Feather name="message-square" size={30} color="#94A3B8" />
                        <Text style={styles.centerStateText}>No messages yet. Say hi to {activeGroup.name}!</Text>
                      </View>
                    ) : (
                      chatMessages.map((m, idx) => {
                        if (m.attachment?.type === 'group_event') {
                          return (
                            <View key={m.id || idx} style={styles.systemEventPill}>
                              <Text style={styles.systemEventText}>
                                {m.attachment.eventText || m.text}
                              </Text>
                            </View>
                          );
                        }
                        const isMe = String(m.sender_id) === String(currentUserId);
                        const imgUrl = m.attachment?.type === 'image' ? getFullAvatarUrl(m.attachment?.url) : null;
                        return (
                          <View key={m.id || idx} style={[styles.chatBubbleWrap, isMe ? styles.chatMe : styles.chatThem]}>
                            <View style={[styles.chatBubble, isMe ? styles.chatBubbleMe : styles.chatBubbleThem]}>
                              {!isMe && <Text style={styles.chatSenderName}>{m.sender_name || 'Member'}</Text>}
                              {imgUrl ? (
                                <Image source={{ uri: imgUrl }} style={styles.chatAttachImg} resizeMode="cover" />
                              ) : null}
                              {m.text ? (
                                <Text style={[styles.chatMsgText, isMe && { color: '#FFFFFF' }]}>{m.text}</Text>
                              ) : null}
                            </View>
                          </View>
                        );
                      })
                    )}
                  </ScrollView>

                  {activeGroup.is_member ? (
                    <View style={[styles.chatBar, { paddingBottom: getSafeBottomPadding(insets, 10) }]}>
                      <TouchableOpacity
                        style={styles.chatAttachBtn}
                        onPress={handlePickChatPhoto}
                        disabled={uploadingChatImg}
                      >
                        {uploadingChatImg ? (
                          <ActivityIndicator size="small" color="#5321E8" />
                        ) : (
                          <Feather name="image" size={18} color="#5321E8" />
                        )}
                      </TouchableOpacity>
                      <TextInput
                        style={styles.chatInput}
                        placeholder={`Message ${activeGroup.name}...`}
                        placeholderTextColor="#94A3B8"
                        value={chatText}
                        onChangeText={setChatText}
                      />
                      <TouchableOpacity style={styles.chatSendCircle} onPress={handleSendChat} disabled={sendingChat}>
                        <Feather name="send" size={16} color="#FFFFFF" />
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <View style={[styles.chatLockBar, { paddingBottom: getSafeBottomPadding(insets, 12) }]}>
                      <Feather name="lock" size={15} color="#475569" />
                      <Text style={{ flex: 1, fontSize: 12.5, color: '#475569', fontWeight: '600' }}>
                        Join this group to send messages
                      </Text>
                      <TouchableOpacity style={styles.wsJoinPill} onPress={() => handleToggleJoin(activeGroup)}>
                        <Text style={styles.wsJoinPillText}>Join &amp; Chat</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              )}

              {/* TAB 2: GROUP INFO, ADMIN CONTROLS & MEMBERS */}
              {activeGroupTab === 'info' && (
                <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 14, gap: 12, paddingBottom: 32 }}>
                  <View style={styles.infoCard}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={[styles.infoHeading, { flex: 1 }]}>{activeGroup.name}</Text>
                      {isCurrentUserGroupAdmin && !editingInfo && (
                        <TouchableOpacity
                          style={styles.adminCtrlBtn}
                          onPress={() => {
                            setEditGroupName(activeGroup.name || '');
                            setEditGroupCat(activeGroup.category || 'Leadership');
                            setEditGroupDesc(activeGroup.description || '');
                            setEditingInfo(true);
                          }}
                        >
                          <Feather name="edit-2" size={12} color="#6B11D7" />
                          <Text style={styles.adminCtrlText}>Edit Info</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                    {editingInfo ? (
                      <View style={{ gap: 8, marginTop: 4 }}>
                        <TextInput
                          style={styles.formInput}
                          placeholder="Group Name"
                          value={editGroupName}
                          onChangeText={setEditGroupName}
                        />
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                          {CREATE_CATEGORIES.map((c) => (
                            <TouchableOpacity
                              key={c}
                              style={[styles.pickerPill, editGroupCat === c && styles.pickerPillActive]}
                              onPress={() => setEditGroupCat(c)}
                            >
                              <Text style={[styles.pickerPillText, editGroupCat === c && styles.pickerPillTextActive]}>
                                {c}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </ScrollView>
                        <TextInput
                          style={[styles.formInput, { height: 68, textAlignVertical: 'top' }]}
                          placeholder="Description"
                          multiline
                          value={editGroupDesc}
                          onChangeText={setEditGroupDesc}
                        />
                        <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'flex-end' }}>
                          <TouchableOpacity style={styles.adminCtrlBtnMuted} onPress={() => setEditingInfo(false)}>
                            <Text style={{ fontSize: 12, fontWeight: '600', color: '#475569', padding: 6 }}>Cancel</Text>
                          </TouchableOpacity>
                          <TouchableOpacity style={styles.sendInviteBtn} onPress={handleSaveGroupInfo} disabled={savingInfo}>
                            <Text style={styles.sendInviteBtnText}>{savingInfo ? 'Saving...' : 'Save Info'}</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    ) : (
                      <Text style={styles.infoDesc}>
                        {activeGroup.description || 'Connect and collaborate with Fortaa leaders.'}
                      </Text>
                    )}
                    <View style={styles.infoBtnRow}>
                      <TouchableOpacity style={styles.viewGroupBtn} onPress={() => openShareModal(activeGroup)}>
                        <Feather name="share-2" size={14} color="#5321E8" />
                        <Text style={styles.viewGroupBtnText}>Share with User</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.viewGroupBtn} onPress={() => handleNativeShareLink(activeGroup)}>
                        <Feather name="external-link" size={14} color="#5321E8" />
                        <Text style={styles.viewGroupBtnText}>Share Link</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  <View style={styles.infoCard}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                      <Text style={styles.infoHeading}>Members ({groupMembers.length})</Text>
                      {isCurrentUserGroupAdmin && (
                        <TouchableOpacity style={styles.sendInviteBtn} onPress={openAddMembersModal}>
                          <Text style={styles.sendInviteBtnText}>+ Add Member</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                    {loadingMembers ? (
                      <ActivityIndicator color="#5321E8" style={{ marginVertical: 14 }} />
                    ) : groupMembers.length === 0 ? (
                      <Text style={{ color: '#64748B', fontSize: 13 }}>No members loaded yet.</Text>
                    ) : (
                      [...groupMembers]
                        .sort((a, b) => {
                          const aSelf = String(a.user_id) === String(currentUserId) ? 0 : 1;
                          const bSelf = String(b.user_id) === String(currentUserId) ? 0 : 1;
                          if (aSelf !== bSelf) return aSelf - bSelf;
                          const aAdm = a.role === 'admin' ? 0 : 1;
                          const bAdm = b.role === 'admin' ? 0 : 1;
                          return aAdm - bAdm;
                        })
                        .map((m) => {
                          const isSelf = String(m.user_id) === String(currentUserId);
                          const isMemberAdmin = m.role === 'admin';

                          return (
                            <TouchableOpacity
                              key={m.user_id}
                              style={styles.memberItemRow}
                              activeOpacity={isSelf ? 1 : 0.75}
                              onPress={() => {
                                if (!isSelf) setActionSheetMember(m);
                              }}
                            >
                              <View style={{ flex: 1 }}>
                                <Text style={styles.memberName}>{isSelf ? 'You' : m.name}</Text>
                                <Text style={styles.memberRole}>{m.level_title || m.company_brand || 'Leader'}</Text>
                              </View>

                              {isMemberAdmin && (
                                <View style={styles.waAdminPill}>
                                  <Text style={styles.waAdminPillText}>Group admin</Text>
                                </View>
                              )}

                              {!isSelf && (
                                <Feather name="chevron-down" size={16} color="#64748B" />
                              )}
                            </TouchableOpacity>
                          );
                        })
                    )}
                  </View>
                </ScrollView>
              )}
            </>
          )}
        </KeyboardAvoidingView>
      </Modal>

      {/* WHATSAPP-STYLE MEMBER ACTION SHEET MODAL */}
      <Modal
        visible={Boolean(actionSheetMember)}
        transparent
        animationType="fade"
        onRequestClose={() => setActionSheetMember(null)}
      >
        <TouchableWithoutFeedback onPress={() => setActionSheetMember(null)}>
          <View style={styles.modalOverlay}>
            <TouchableWithoutFeedback>
              <View style={styles.createModalCard}>
                {actionSheetMember && (
                  <>
                    <View style={styles.createModalHeader}>
                      <View>
                        <Text style={styles.createModalTitle}>{actionSheetMember.name}</Text>
                        <Text style={styles.memberRole}>
                          {actionSheetMember.level_title || actionSheetMember.company_brand || 'Group Member'}
                        </Text>
                      </View>
                      <TouchableOpacity onPress={() => setActionSheetMember(null)}>
                        <Feather name="x" size={20} color="#64748B" />
                      </TouchableOpacity>
                    </View>

                    <View style={{ gap: 8 }}>
                      {onNavigateToMessages && (
                        <TouchableOpacity
                          style={styles.sheetOptionBtn}
                          onPress={() => {
                            const target = actionSheetMember;
                            setActionSheetMember(null);
                            setActiveGroup(null);
                            onNavigateToMessages({ id: target.user_id, name: target.name, avatar_url: target.avatar_url });
                          }}
                        >
                          <Feather name="message-square" size={16} color="#1E1B4B" />
                          <Text style={styles.sheetOptionText}>Message {actionSheetMember.name}</Text>
                        </TouchableOpacity>
                      )}

                      {isCurrentUserGroupAdmin && !actionSheetMember.is_creator && (
                        <>
                          <TouchableOpacity
                            style={styles.sheetOptionBtn}
                            disabled={managingMemberId === actionSheetMember.user_id}
                            onPress={() => {
                              const target = actionSheetMember;
                              setActionSheetMember(null);
                              handleToggleAdminRole(target);
                            }}
                          >
                            <Feather name="shield" size={16} color="#6B11D7" />
                            <Text style={styles.sheetOptionText}>
                              {actionSheetMember.role === 'admin' ? 'Dismiss as admin' : 'Make group admin'}
                            </Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={[styles.sheetOptionBtn, styles.sheetOptionDanger]}
                            disabled={managingMemberId === actionSheetMember.user_id}
                            onPress={() => {
                              const target = actionSheetMember;
                              setActionSheetMember(null);
                              handleRemoveMember(target);
                            }}
                          >
                            <Feather name="user-minus" size={16} color="#DC2626" />
                            <Text style={[styles.sheetOptionText, { color: '#DC2626' }]}>
                              Remove {actionSheetMember.name}
                            </Text>
                          </TouchableOpacity>
                        </>
                      )}
                    </View>
                  </>
                )}
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      {/* SHARE GROUP WITH USERS MODAL */}
      <Modal
        visible={Boolean(shareModalGroup)}
        transparent
        animationType="fade"
        onRequestClose={() => setShareModalGroup(null)}
      >
        <TouchableWithoutFeedback onPress={() => setShareModalGroup(null)}>
          <View style={styles.modalOverlay}>
            <TouchableWithoutFeedback>
              <View style={styles.createModalCard}>
                <View style={styles.createModalHeader}>
                  <Text style={styles.createModalTitle}>Share "{shareModalGroup?.name}"</Text>
                  <TouchableOpacity onPress={() => setShareModalGroup(null)}>
                    <Feather name="x" size={20} color="#64748B" />
                  </TouchableOpacity>
                </View>

                <TextInput
                  style={styles.formInput}
                  placeholder="Search user to send group invite..."
                  placeholderTextColor="#94A3B8"
                  value={shareSearch}
                  onChangeText={setShareSearch}
                />

                <ScrollView style={{ maxHeight: 210, marginVertical: 10 }}>
                  {loadingShareUsers ? (
                    <ActivityIndicator color="#5321E8" style={{ marginVertical: 16 }} />
                  ) : (
                    filteredShareUsers.map((u) => {
                      const checked = selectedRecipients.includes(u.id);
                      return (
                        <TouchableOpacity
                          key={u.id}
                          style={[styles.shareUserRow, checked && styles.shareUserRowChecked]}
                          onPress={() =>
                            setSelectedRecipients((prev) =>
                              checked ? prev.filter((id) => id !== u.id) : [...prev, u.id]
                            )
                          }
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={styles.memberName}>{u.name}</Text>
                            <Text style={styles.memberRole}>{u.designation || 'Fortaa Leader'}</Text>
                          </View>
                          <Feather
                            name={checked ? 'check-square' : 'square'}
                            size={18}
                            color={checked ? '#5321E8' : '#94A3B8'}
                          />
                        </TouchableOpacity>
                      );
                    })
                  )}
                </ScrollView>

                <TextInput
                  style={[styles.formInput, { marginBottom: 10 }]}
                  placeholder="Optional message note..."
                  placeholderTextColor="#94A3B8"
                  value={shareNote}
                  onChangeText={setShareNote}
                />

                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <TouchableOpacity
                    style={[styles.viewGroupBtn, { flex: 1 }]}
                    onPress={() => shareModalGroup && handleNativeShareLink(shareModalGroup)}
                  >
                    <Feather name="share" size={14} color="#5321E8" />
                    <Text style={styles.viewGroupBtnText}>Share Link</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.sendInviteBtn, { flex: 1.4, opacity: selectedRecipients.length === 0 ? 0.55 : 1 }]}
                    onPress={handleSendGroupInvite}
                    disabled={sendingShare || selectedRecipients.length === 0}
                  >
                    <Text style={styles.sendInviteBtnText}>
                      {sendingShare ? 'Sending...' : `Send (${selectedRecipients.length})`}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      {/* CREATE GROUP MODAL */}
      <Modal
        visible={createModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCreateModalOpen(false)}
      >
        <TouchableWithoutFeedback onPress={() => setCreateModalOpen(false)}>
          <View style={styles.modalOverlay}>
            <TouchableWithoutFeedback>
              <View style={styles.createModalCard}>
                <View style={styles.createModalHeader}>
                  <Text style={styles.createModalTitle}>Create New Group</Text>
                  <TouchableOpacity onPress={() => setCreateModalOpen(false)}>
                    <Feather name="x" size={20} color="#64748B" />
                  </TouchableOpacity>
                </View>

                <View style={styles.createForm}>
                  <View style={styles.formGroup}>
                    <Text style={styles.formLabel}>Group Name *</Text>
                    <TextInput
                      style={styles.formInput}
                      placeholder="e.g. Bhopal Leaders Team"
                      placeholderTextColor="#94A3B8"
                      value={newGroupName}
                      onChangeText={setNewGroupName}
                    />
                  </View>

                  <View style={styles.formGroup}>
                    <Text style={styles.formLabel}>Category</Text>
                    <View style={styles.categoryPickerRow}>
                      {CREATE_CATEGORIES.map((c) => (
                        <TouchableOpacity
                          key={c}
                          style={[styles.pickerPill, newGroupCat === c && styles.pickerPillActive]}
                          onPress={() => setNewGroupCat(c)}
                        >
                          <Text style={[styles.pickerPillText, newGroupCat === c && styles.pickerPillTextActive]}>
                            {c}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>

                  <View style={styles.formGroup}>
                    <Text style={styles.formLabel}>Description</Text>
                    <TextInput
                      style={[styles.formInput, { height: 74, textAlignVertical: 'top' }]}
                      placeholder="What is this group about?"
                      placeholderTextColor="#94A3B8"
                      multiline
                      value={newGroupDesc}
                      onChangeText={setNewGroupDesc}
                    />
                  </View>

                  <TouchableOpacity
                    style={styles.submitCreateBtn}
                    onPress={handleCreateGroup}
                    disabled={creatingGroup}
                  >
                    <LinearGradient colors={['#DC3AEE', '#5321E8']} style={styles.submitCreateGrad}>
                      <Text style={styles.submitCreateText}>
                        {creatingGroup ? 'Creating...' : 'Create Group'}
                      </Text>
                    </LinearGradient>
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      {/* ADMIN: ADD MEMBERS TO GROUP MODAL */}
      <Modal
        visible={addMembersModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setAddMembersModalOpen(false)}
      >
        <TouchableWithoutFeedback onPress={() => setAddMembersModalOpen(false)}>
          <View style={styles.modalOverlay}>
            <TouchableWithoutFeedback>
              <View style={styles.createModalCard}>
                <View style={styles.createModalHeader}>
                  <Text style={styles.createModalTitle}>Add Members</Text>
                  <TouchableOpacity onPress={() => setAddMembersModalOpen(false)}>
                    <Feather name="x" size={20} color="#64748B" />
                  </TouchableOpacity>
                </View>

                <TextInput
                  style={styles.formInput}
                  placeholder="Search user to add to group..."
                  placeholderTextColor="#94A3B8"
                  value={addMemberSearch}
                  onChangeText={setAddMemberSearch}
                />

                <ScrollView style={{ maxHeight: 220, marginVertical: 10 }}>
                  {loadingShareUsers ? (
                    <ActivityIndicator color="#5321E8" style={{ marginVertical: 16 }} />
                  ) : (
                    shareUsers
                      .filter((u) => {
                        const alreadyIn = groupMembers.some((m) => String(m.user_id) === String(u.id));
                        if (alreadyIn) return false;
                        if (!addMemberSearch.trim()) return true;
                        const q = addMemberSearch.toLowerCase();
                        return (u.name || '').toLowerCase().includes(q) || (u.designation || '').toLowerCase().includes(q);
                      })
                      .map((u) => {
                        const checked = selectedAddMembers.includes(u.id);
                        return (
                          <TouchableOpacity
                            key={u.id}
                            style={[styles.shareUserRow, checked && styles.shareUserRowChecked]}
                            onPress={() =>
                              setSelectedAddMembers((prev) =>
                                checked ? prev.filter((id) => id !== u.id) : [...prev, u.id]
                              )
                            }
                          >
                            <View style={{ flex: 1 }}>
                              <Text style={styles.memberName}>{u.name}</Text>
                              <Text style={styles.memberRole}>{u.designation || 'Fortaa Leader'}</Text>
                            </View>
                            <Feather
                              name={checked ? 'check-square' : 'square'}
                              size={18}
                              color={checked ? '#5321E8' : '#94A3B8'}
                            />
                          </TouchableOpacity>
                        );
                      })
                  )}
                </ScrollView>

                <TouchableOpacity
                  style={[styles.sendInviteBtn, { opacity: selectedAddMembers.length === 0 ? 0.55 : 1 }]}
                  onPress={handleConfirmAddMembers}
                  disabled={addingMembers || selectedAddMembers.length === 0}
                >
                  <Text style={styles.sendInviteBtnText}>
                    {addingMembers ? 'Adding...' : `Add Selected (${selectedAddMembers.length})`}
                  </Text>
                </TouchableOpacity>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F8FC' },
  scrollContent: { padding: 14 },
  topActionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, gap: 10 },
  pageTitle: { fontSize: 20, fontWeight: '700', color: '#1E1B4B' },
  pageSubtitle: { fontSize: 12, color: '#64748B', marginTop: 2 },
  createGroupBtn: { borderRadius: 10, overflow: 'hidden' },
  createGroupGradient: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 8 },
  createGroupBtnText: { fontSize: 12.5, fontWeight: '700', color: '#FFFFFF' },
  categoryPills: { gap: 8, paddingBottom: 12 },
  catPill: { backgroundColor: '#FFFFFF', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 7, borderWidth: 1, borderColor: '#E2E8F0' },
  catPillActive: { backgroundColor: '#5321E8', borderColor: '#5321E8' },
  catPillText: { fontSize: 12, fontWeight: '600', color: '#64748B' },
  catPillTextActive: { color: '#FFFFFF' },
  centerStateBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 40, gap: 8 },
  centerStateText: { fontSize: 13, color: '#64748B', textAlign: 'center' },
  groupsList: { gap: 12 },
  groupCard: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: '#E8EBF5' },
  groupHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
  groupAvatarImg: { width: 46, height: 46, borderRadius: 12 },
  groupAvatarCircle: { width: 46, height: 46, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  groupAvatarText: { fontSize: 16, fontWeight: '800', color: '#FFFFFF' },
  groupMeta: { flex: 1 },
  groupName: { fontSize: 15, fontWeight: '700', color: '#1E1B4B', marginBottom: 4 },
  groupBadgesRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  catBadge: { backgroundColor: '#F3E8FF', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  catBadgeText: { fontSize: 10.5, fontWeight: '600', color: '#6B21A8' },
  membersCountText: { fontSize: 11.5, color: '#64748B', fontWeight: '500' },
  groupTagline: { fontSize: 12.5, color: '#475569', lineHeight: 17, marginBottom: 12 },
  groupActionsRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  viewGroupBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#F5F3FF',
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#DDD6FE',
  },
  viewGroupBtnText: { fontSize: 12.5, fontWeight: '700', color: '#5321E8' },
  joinBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 8, borderRadius: 9 },
  notJoinedBtn: { backgroundColor: '#5321E8' },
  joinedBtn: { backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#A7F3D0' },
  joinBtnText: { fontSize: 12.5, fontWeight: '700' },
  notJoinedBtnText: { color: '#FFFFFF' },
  joinedBtnText: { color: '#059669' },
  shareIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 9,
    backgroundColor: '#F5F3FF',
    borderWidth: 1,
    borderColor: '#DDD6FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wsHeader: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E8EBF5',
    paddingHorizontal: 14,
    paddingBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  wsBackBtn: { padding: 4 },
  wsTitleCol: { flex: 1 },
  wsTitle: { fontSize: 16, fontWeight: '700', color: '#1E1B4B' },
  wsSubtitle: { fontSize: 11.5, color: '#64748B' },
  wsShareBtn: { padding: 7, backgroundColor: '#F5F3FF', borderRadius: 8 },
  wsJoinPill: { backgroundColor: '#6B11D7', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6 },
  wsJoinedPill: { backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#A7F3D0' },
  wsJoinPillText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  wsJoinedPillText: { color: '#059669' },
  wsTabsRow: { flexDirection: 'row', backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E8EBF5' },
  wsTabBtn: { flex: 1, paddingVertical: 11, alignItems: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  wsTabBtnActive: { borderBottomColor: '#6B11D7' },
  wsTabText: { fontSize: 13, fontWeight: '600', color: '#64748B' },
  wsTabTextActive: { color: '#6B11D7', fontWeight: '700' },
  previewBanner: {
    backgroundColor: '#FFFBEB',
    borderBottomWidth: 1,
    borderBottomColor: '#FDE68A',
    paddingHorizontal: 14,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  previewBannerSub: { fontSize: 12, fontWeight: '600', color: '#92400E', flex: 1 },
  chatBubbleWrap: { maxWidth: '78%' },
  chatMe: { alignSelf: 'flex-end' },
  chatThem: { alignSelf: 'flex-start' },
  chatBubble: { borderRadius: 12, paddingHorizontal: 11, paddingVertical: 8 },
  chatBubbleMe: { backgroundColor: '#6B11D7' },
  chatBubbleThem: { backgroundColor: '#FFFFFF' },
  chatSenderName: { fontSize: 10.5, fontWeight: '700', color: '#6B11D7', marginBottom: 2 },
  chatAttachImg: { width: 190, height: 150, borderRadius: 8, marginBottom: 4 },
  chatMsgText: { fontSize: 13.5, color: '#1E293B', lineHeight: 18 },
  chatBar: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFFFFF', paddingHorizontal: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#E2E8F0' },
  chatAttachBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#F3E8FF', alignItems: 'center', justifyContent: 'center' },
  chatInput: { flex: 1, borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8, fontSize: 13.5, color: '#1E1B4B' },
  chatSendCircle: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#6B11D7', alignItems: 'center', justifyContent: 'center' },
  chatLockBar: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFFFFF', paddingHorizontal: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#E2E8F0' },
  infoCard: { backgroundColor: '#FFFFFF', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: '#E8EBF5', gap: 8 },
  infoHeading: { fontSize: 16, fontWeight: '700', color: '#1E1B4B' },
  infoDesc: { fontSize: 13, color: '#475569', lineHeight: 18 },
  infoBtnRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  memberItemRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F1F5F9', gap: 8 },
  memberName: { fontSize: 13.5, fontWeight: '700', color: '#1E1B4B' },
  memberRole: { fontSize: 11.5, color: '#64748B', marginTop: 1 },
  adminPill: { backgroundColor: '#F3E8FF', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  adminPillText: { fontSize: 10, fontWeight: '700', color: '#6B11D7' },
  adminControlsRow: { flexDirection: 'row', gap: 8, marginTop: 7 },
  adminCtrlBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: '#DDD6FE', backgroundColor: '#F5F3FF', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  adminCtrlBtnMuted: { borderColor: '#E2E8F0', backgroundColor: '#F8FAFC' },
  adminCtrlText: { fontSize: 11, fontWeight: '600', color: '#6B11D7' },
  removeCtrlBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: '#FECACA', backgroundColor: '#FEF2F2', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  removeCtrlText: { fontSize: 11, fontWeight: '600', color: '#DC2626' },
  dmBtn: { borderWidth: 1, borderColor: '#8B5CF6', borderRadius: 6, paddingHorizontal: 10, paddingVertical: 6 },
  dmBtnText: { fontSize: 11.5, fontWeight: '600', color: '#6B11D7' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', alignItems: 'center', padding: 18 },
  createModalCard: { width: '100%', maxWidth: 420, backgroundColor: '#FFFFFF', borderRadius: 18, padding: 18 },
  createModalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  createModalTitle: { fontSize: 17, fontWeight: '700', color: '#1E1B4B' },
  createForm: { gap: 12 },
  formGroup: { gap: 5 },
  formLabel: { fontSize: 12.5, fontWeight: '600', color: '#334155' },
  formInput: { borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13.5, color: '#1E1B4B', backgroundColor: '#F8FAFC' },
  categoryPickerRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pickerPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: '#F1F5F9' },
  pickerPillActive: { backgroundColor: '#5321E8' },
  pickerPillText: { fontSize: 11.5, fontWeight: '600', color: '#475569' },
  pickerPillTextActive: { color: '#FFFFFF' },
  submitCreateBtn: { borderRadius: 10, overflow: 'hidden', marginTop: 4 },
  submitCreateGrad: { paddingVertical: 12, alignItems: 'center' },
  submitCreateText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  shareUserRow: { flexDirection: 'row', alignItems: 'center', padding: 10, borderRadius: 8, borderWidth: 1, borderColor: '#E2E8F0', marginBottom: 6 },
  shareUserRowChecked: { backgroundColor: '#F5F3FF', borderColor: '#8B5CF6' },
  sendInviteBtn: { backgroundColor: '#6B11D7', paddingHorizontal: 16, paddingVertical: 9, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  sendInviteBtnText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' },
  systemEventPill: {
    alignSelf: 'center',
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginVertical: 3,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  systemEventText: { fontSize: 11, fontWeight: '600', color: '#475569', textAlign: 'center' },
  waAdminPill: {
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  waAdminPillText: { fontSize: 10.5, fontWeight: '700', color: '#15803D' },
  sheetOptionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  sheetOptionDanger: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
  sheetOptionText: { fontSize: 14, fontWeight: '600', color: '#1E1B4B' },
});
