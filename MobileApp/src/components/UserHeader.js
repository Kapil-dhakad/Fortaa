import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  Image,
  Platform,
  StatusBar,
  Modal,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getSafeTopPadding } from '../utils/safeArea';
import { getLeadersApi } from '../services/api';
import {
  subscribeUnreadCounts,
  startUnreadCountPolling,
  clearNotificationBadge,
} from '../services/unreadCountService';

export default function UserHeader({
  user,
  searchQuery = '',
  onSearchChange,
  onNavigateToMessages,
  onNavigateToNotifications,
  onNavigateToProfile,
  onNavigateToSettings,
  onLogout,
  onSelectLeader,
  onViewAllLeaders,
  notificationCount = 0,
  messageCount = 0,
}) {
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const searchInputRef = useRef(null);
  const [leadersList, setLeadersList] = useState([]);
  const [unreadNotifCount, setUnreadNotifCount] = useState(notificationCount || 0);
  const [unreadMsgCount, setUnreadMsgCount] = useState(messageCount || 0);
  const insets = useSafeAreaInsets();
  const safeTopPad = getSafeTopPadding(insets, 6);

  useEffect(() => {
    if (user?.id) {
      startUnreadCountPolling(user.id);
    }
    const unsubscribe = subscribeUnreadCounts((counts) => {
      setUnreadNotifCount(counts.notificationCount);
      setUnreadMsgCount(counts.messageCount);
    });
    return () => {
      unsubscribe();
    };
  }, [user?.id]);

  useEffect(() => {
    getLeadersApi().then((data) => {
      if (Array.isArray(data)) setLeadersList(data);
    });
  }, []);

  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase().trim();
    return leadersList.filter((l) =>
      (l.name || '').toLowerCase().includes(q) ||
      (l.designation || l.role || '').toLowerCase().includes(q) ||
      (l.company_brand || l.business_name || '').toLowerCase().includes(q)
    );
  }, [searchQuery, leadersList]);

  const displayName = user?.name || 'Nilesh';
  const displayRole = user?.designation || user?.accountType || 'Marketing';
  const displayAvatar = user?.avatarUrl || user?.avatar_url;

  return (
    <View style={styles.headerContainer}>
      <LinearGradient
        colors={['#4E1AD9', '#320CA0']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.gradientBg, { paddingTop: safeTopPad }]}
      >
        {/* Top Bar Row: Logo Pill (Left) + Bell, Message, Avatar (Right) */}
        <View style={styles.topRow}>
          {/* Logo Card Pill (White background with Fortaa logo & tagline) */}
          <View style={styles.brandPill}>
            <Image
              source={require('../../assets/figma/logo_icon_img.png')}
              style={styles.logoIcon}
              resizeMode="contain"
            />
            <View style={styles.logoTextWrap}>
              <Image
                source={require('../../assets/figma/logo_text_img.png')}
                style={styles.logoWord}
                resizeMode="contain"
              />
              <Text style={styles.logoTagline}>Discover, easy and Grow</Text>
            </View>
          </View>

          {/* Right Action Icons: Search, Bell, Message, Avatar */}
          <View style={styles.rightActions}>
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={() => {
                if (mobileSearchOpen) {
                  setMobileSearchOpen(false);
                  if (onSearchChange) onSearchChange('');
                } else {
                  setMobileSearchOpen(true);
                  setTimeout(() => {
                    searchInputRef.current?.focus();
                  }, 60);
                }
              }}
              activeOpacity={0.7}
              accessibilityLabel={mobileSearchOpen ? 'Close search' : 'Open search'}
            >
              <Feather name={mobileSearchOpen ? 'x' : 'search'} size={19} color="#FFFFFF" />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={() => {
                clearNotificationBadge(user?.id);
                if (onNavigateToNotifications) onNavigateToNotifications();
              }}
              activeOpacity={0.7}
            >
              <Feather name="bell" size={20} color="#FFFFFF" />
              {unreadNotifCount > 0 && (
                <View style={styles.badgeCountPill}>
                  <Text style={styles.badgeCountText}>
                    {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.iconBtn}
              onPress={onNavigateToMessages}
              activeOpacity={0.7}
            >
              <Feather name="message-square" size={20} color="#FFFFFF" />
              {unreadMsgCount > 0 && (
                <View style={styles.badgeCountPill}>
                  <Text style={styles.badgeCountText}>
                    {unreadMsgCount > 99 ? '99+' : unreadMsgCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>

            {/* User Profile Avatar with dropdown trigger */}
            <TouchableOpacity
              style={styles.avatarBtn}
              onPress={() => setProfileDropdownOpen((prev) => !prev)}
              activeOpacity={0.8}
            >
              {displayAvatar ? (
                <Image
                  source={{ uri: displayAvatar }}
                  style={styles.userAvatarImg}
                  resizeMode="cover"
                />
              ) : (
                <Image
                  source={require('../../assets/dashboard/user_avatar_rahul.png')}
                  style={styles.userAvatarImg}
                  resizeMode="cover"
                />
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Expandable Global Search Bar */}
        {mobileSearchOpen && (
          <View style={[styles.searchContainer, { marginTop: 10 }]}>
            <Feather name="search" size={17} color="#64748B" style={styles.searchIcon} />
            <TextInput
              ref={searchInputRef}
              style={styles.searchInput}
              placeholder="Search people, posts, companies, products, opportunities..."
              placeholderTextColor="#94A3B8"
              value={searchQuery}
              onChangeText={onSearchChange}
              returnKeyType="search"
            />
            <TouchableOpacity
              onPress={() => {
                if (onSearchChange) onSearchChange('');
                setMobileSearchOpen(false);
              }}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Feather name="x" size={16} color="#64748B" />
            </TouchableOpacity>
          </View>
        )}

        {/* Search Results Dropdown (Matching User's Screenshot 2) */}
        {mobileSearchOpen && searchQuery.trim().length > 0 && (
          <View style={styles.searchDropdownCard}>
            {searchResults.length > 0 ? (
              <>
                <View style={styles.searchDropdownHeader}>
                  <Text style={styles.searchDropdownHeaderText}>PEOPLE & LEADERS</Text>
                  <Text style={styles.searchDropdownCount}>{searchResults.length} found</Text>
                </View>

                <View style={styles.searchDropdownDivider} />

                {searchResults.slice(0, 5).map((person) => (
                  <TouchableOpacity
                    key={person.id}
                    style={styles.searchDropdownItem}
                    onPress={() => {
                      setMobileSearchOpen(false);
                      if (onSearchChange) onSearchChange('');
                      if (onSelectLeader) onSelectLeader(person);
                    }}
                    activeOpacity={0.7}
                  >
                    <View style={styles.searchItemAvatarCircle}>
                      {person.avatar_url ? (
                        <Image source={{ uri: person.avatar_url }} style={styles.searchItemAvatar} />
                      ) : (
                        <Text style={styles.searchItemInitial}>
                          {(person.name || 'U')[0].toUpperCase()}
                        </Text>
                      )}
                    </View>

                    <View style={styles.searchItemInfo}>
                      <Text style={styles.searchItemName}>{person.name}</Text>
                      <Text style={styles.searchItemRole}>
                        {person.role || person.designation || 'Leader'}
                        {person.company_brand || person.business_name ? ` • ${person.company_brand || person.business_name}` : ''}
                      </Text>
                    </View>

                    <Feather name="arrow-right" size={16} color="#64748B" />
                  </TouchableOpacity>
                ))}

                <View style={styles.searchDropdownDivider} />

                <TouchableOpacity
                  style={styles.searchDropdownFooter}
                  onPress={() => {
                    setMobileSearchOpen(false);
                    if (onViewAllLeaders) onViewAllLeaders(searchQuery);
                    if (onSearchChange) onSearchChange('');
                  }}
                  activeOpacity={0.7}
                >
                  <Text style={styles.searchDropdownFooterText}>
                    View all leaders matching "{searchQuery}" →
                  </Text>
                </TouchableOpacity>
              </>
            ) : (
              <View style={styles.searchEmptyBox}>
                <Text style={styles.searchEmptyText}>No leaders matching "{searchQuery}"</Text>
              </View>
            )}
          </View>
        )}
      </LinearGradient>

      {/* Profile Dropdown Menu (Screenshot 5 Match) */}
      <Modal
        visible={profileDropdownOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setProfileDropdownOpen(false)}
      >
        <TouchableOpacity
          style={styles.dropdownModalBackdrop}
          activeOpacity={1}
          onPress={() => setProfileDropdownOpen(false)}
        >
          <TouchableOpacity
            style={[styles.dropdownCard, { top: safeTopPad + 38 }]}
            activeOpacity={1}
            onPress={(e) => {
              if (e && e.stopPropagation) e.stopPropagation();
            }}
          >
            <View style={styles.dropdownUserRow}>
              {displayAvatar ? (
                <Image
                  source={{ uri: displayAvatar }}
                  style={styles.dropdownAvatar}
                  resizeMode="cover"
                />
              ) : (
                <Image
                  source={require('../../assets/dashboard/user_avatar_rahul.png')}
                  style={styles.dropdownAvatar}
                  resizeMode="cover"
                />
              )}
              <View style={styles.dropdownUserMeta}>
                <Text style={styles.dropdownUserName}>{displayName}</Text>
                <Text style={styles.dropdownUserRole}>{displayRole}</Text>
              </View>
            </View>

            <View style={styles.dropdownDivider} />

            <TouchableOpacity
              style={styles.dropdownItem}
              onPress={() => {
                setProfileDropdownOpen(false);
                if (onNavigateToProfile) onNavigateToProfile();
              }}
              activeOpacity={0.7}
            >
              <Feather name="user" size={17} color="#475569" />
              <Text style={styles.dropdownItemText}>My Profile</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.dropdownItem}
              onPress={() => {
                setProfileDropdownOpen(false);
                if (onNavigateToSettings) onNavigateToSettings();
              }}
              activeOpacity={0.7}
            >
              <Feather name="settings" size={17} color="#475569" />
              <Text style={styles.dropdownItemText}>Settings</Text>
            </TouchableOpacity>

            <View style={styles.dropdownDivider} />

            <TouchableOpacity
              style={styles.dropdownLogoutBtn}
              onPress={() => {
                setProfileDropdownOpen(false);
                if (onLogout) onLogout();
              }}
              activeOpacity={0.8}
            >
              <View style={styles.logoutIconBox}>
                <Feather name="log-out" size={16} color="#DC2626" />
              </View>
              <Text style={styles.logoutText}>Log Out</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const safeHeaderTopPadding = Platform.select({
  ios: 52,
  android: Math.max((StatusBar.currentHeight || 0) + 16, 52),
  default: 16,
});

const styles = StyleSheet.create({
  headerContainer: {
    width: '100%',
    zIndex: 100,
    position: 'relative',
  },
  gradientBg: {
    paddingTop: safeHeaderTopPadding,
    paddingHorizontal: 14,
    paddingBottom: 11,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 0,
  },
  brandPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    gap: 7,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 3,
  },
  logoIcon: {
    width: 24,
    height: 24,
  },
  logoTextWrap: {
    justifyContent: 'center',
  },
  logoWord: {
    width: 68,
    height: 16,
  },
  logoTagline: {
    fontSize: 7.5,
    color: '#34285B',
    letterSpacing: 0.2,
    fontWeight: '600',
    marginTop: -1,
  },
  rightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBtn: {
    padding: 6,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  badgeCountPill: {
    position: 'absolute',
    top: -2,
    right: -4,
    backgroundColor: '#F60808',
    borderRadius: 9,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#4E1AD9',
  },
  badgeCountText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
    textAlign: 'center',
    includeFontPadding: false,
    lineHeight: 12,
  },
  avatarBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: '#BE84FC',
    overflow: 'hidden',
  },
  userAvatarImg: {
    width: '100%',
    height: '100%',
  },

  /* Search Bar */
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    height: 38,
    paddingHorizontal: 10,
    gap: 8,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  searchIcon: {
    marginLeft: 2,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#1E1B4B',
    padding: 0,
  },

  /* Dropdown Menu */
  dropdownModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.06)',
  },
  dropdownCard: {
    position: 'absolute',
    top: safeHeaderTopPadding + 38,
    right: 12,
    backgroundColor: '#FFFFFF',
    width: 210,
    borderRadius: 14,
    padding: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.22,
    shadowRadius: 18,
    elevation: 10,
    borderWidth: 1,
    borderColor: '#ECEAF5',
  },
  dropdownUserRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  dropdownAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#7C3AED',
  },
  dropdownUserMeta: {
    flex: 1,
  },
  dropdownUserName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  dropdownUserRole: {
    fontSize: 11,
    color: '#6D28D9',
    fontWeight: '600',
  },
  dropdownDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 6,
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  dropdownItemText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#374151',
  },
  dropdownLogoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 8,
    marginTop: 4,
  },
  logoutIconBox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#DC2626',
  },

  /* Search Dropdown Styles (Screenshot 2 Match) */
  searchDropdownCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    marginTop: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  searchDropdownHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 8,
  },
  searchDropdownHeaderText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  searchDropdownCount: {
    fontSize: 11.5,
    color: '#64748B',
  },
  searchDropdownDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
  },
  searchDropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 12,
  },
  searchItemAvatarCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#EDE9FE',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  searchItemAvatar: {
    width: '100%',
    height: '100%',
  },
  searchItemInitial: {
    fontSize: 16,
    fontWeight: '800',
    color: '#5321E8',
  },
  searchItemInfo: {
    flex: 1,
  },
  searchItemName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  searchItemRole: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 1,
  },
  searchDropdownFooter: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
    backgroundColor: '#FAF5FF',
  },
  searchDropdownFooterText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#5321E8',
  },
  searchEmptyBox: {
    padding: 16,
    alignItems: 'center',
  },
  searchEmptyText: {
    fontSize: 13,
    color: '#64748B',
  },
});
