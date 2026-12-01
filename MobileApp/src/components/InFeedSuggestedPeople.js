import React, { useState, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  Image,
} from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { getFullAvatarUrl } from '../services/api';

function getInitials(name = 'U') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return (parts[0]?.slice(0, 2) || 'U').toUpperCase();
}

function PersonAvatar({ avatarUrl, name, isTrainer }) {
  const [imgFailed, setImgFailed] = useState(false);
  const resolved = useMemo(() => {
    if (!avatarUrl || String(avatarUrl).includes('user_avatar_rahul')) return null;
    return getFullAvatarUrl(avatarUrl);
  }, [avatarUrl]);

  const initials = getInitials(name);

  return (
    <View style={styles.avatarRingWrap}>
      <LinearGradient
        colors={['#5A2CE4', '#D51CFD']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.avatarGradientRing}
      >
        <View style={styles.avatarInner}>
          {resolved && !imgFailed ? (
            <Image
              source={{ uri: resolved }}
              style={styles.avatarImg}
              resizeMode="cover"
              onError={() => setImgFailed(true)}
            />
          ) : (
            <View style={styles.avatarInitialsBg}>
              <Text style={styles.avatarInitialsText}>{initials}</Text>
            </View>
          )}
        </View>
      </LinearGradient>

      {isTrainer && (
        <View style={styles.trainerBadge}>
          <Ionicons name="star" size={10} color="#D97706" />
        </View>
      )}
    </View>
  );
}

export default function InFeedSuggestedPeople({
  type = 'trainers',
  trainers = [],
  leaders = [],
  followingIds = new Set(),
  pendingIds = new Set(),
  currentUserId,
  onToggleFollow,
  onPressProfile,
  onViewAll,
}) {
  const isTrainers = type === 'trainers';
  const title = isTrainers ? 'Trainers' : 'Leaders';
  const [dismissedKeys, setDismissedKeys] = useState([]);

  const items = useMemo(() => {
    if (isTrainers) {
      return (trainers || []).map((t, i) => ({
        key: `trainer-${t.id || i}`,
        id: t.id,
        name: t.name || 'Trainer',
        role: t.role || t.designation || 'Diamond Leader',
        stats: t.followers || t.network || '2K Followers',
        avatar_url: t.avatar_url || t.avatarUrl || t.avatar || null,
        isTrainer: true,
        company: t.company_brand || t.company || 'Fortaa',
        location: t.location || 'India',
        bio: t.bio || '',
        raw: t,
      }));
    }

    return (leaders || []).map((l, i) => ({
      key: `leader-${l.id || i}`,
      id: l.id,
      name: l.name || 'Leader',
      role: l.role || l.designation || 'Business Leader',
      stats: 'Direct Selling Leader',
      avatar_url: l.avatar_url || l.avatarUrl || l.avatar || null,
      isTrainer: false,
      company: l.company_brand || l.business_name || 'Fortaa',
      username: l.username,
      bio: l.bio || '',
      location: l.location || 'India',
      follow_status: l.follow_status,
      followers_count: l.followers_count,
      following_count: l.following_count,
      posts_count: l.posts_count,
      cover_url: l.cover_url,
      skills: l.skills,
      created_at: l.created_at,
      profile_visibility: l.profile_visibility,
      raw: l,
    }));
  }, [isTrainers, trainers, leaders]);

  const visibleItems = useMemo(() => {
    return items.filter((p) => {
      if (dismissedKeys.includes(p.key)) return false;
      if (!p.isTrainer && currentUserId && String(p.id) === String(currentUserId)) {
        return false;
      }
      return true;
    });
  }, [items, dismissedKeys, currentUserId]);

  if (!visibleItems.length) return null;

  const isIdInSet = (setObj, targetId) => {
    if (!targetId || !setObj) return false;
    if (setObj instanceof Set) {
      return setObj.has(targetId) || setObj.has(Number(targetId)) || setObj.has(String(targetId));
    }
    if (Array.isArray(setObj)) {
      return setObj.some((id) => String(id) === String(targetId));
    }
    return false;
  };

  return (
    <View style={styles.cardContainer}>
      {/* Header */}
      <View style={styles.headerRow}>
        <View style={styles.titleGroup}>
          <Feather name="users" size={17} color="#312E81" />
          <Text style={styles.headerTitle}>{title}</Text>
        </View>

        <TouchableOpacity
          onPress={() => onViewAll && onViewAll(type)}
          hitSlop={{ top: 8, bottom: 8, left: 10, right: 6 }}
          activeOpacity={0.7}
        >
          <Text style={styles.viewAllText}>View All →</Text>
        </TouchableOpacity>
      </View>

      {/* Horizontal Scroll Row */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {visibleItems.map((person) => {
          const isFollowed =
            isIdInSet(followingIds, person.id) || person.follow_status === 'accepted';
          const isPending =
            !isFollowed &&
            (isIdInSet(pendingIds, person.id) || person.follow_status === 'pending');

          const btnLabel = isFollowed
            ? 'Following ✓'
            : isPending
            ? 'Pending'
            : person.isTrainer
            ? 'Follow'
            : 'Connect';

          return (
            <View key={person.key} style={styles.personCard}>
              {/* Dismiss X button */}
              <TouchableOpacity
                style={styles.dismissBtn}
                onPress={() => setDismissedKeys((prev) => [...prev, person.key])}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                activeOpacity={0.7}
              >
                <Feather name="x" size={12} color="#6B7280" />
              </TouchableOpacity>

              {/* Clickable Profile Area (Avatar, Name, Role) */}
              <TouchableOpacity
                style={styles.profileTapArea}
                onPress={() => onPressProfile && onPressProfile(person)}
                activeOpacity={0.75}
              >
                <PersonAvatar
                  avatarUrl={person.avatar_url}
                  name={person.name}
                  isTrainer={person.isTrainer}
                />

                <Text style={styles.personName} numberOfLines={1}>
                  {person.name}
                </Text>
                <Text style={styles.personRole} numberOfLines={1}>
                  {person.role}
                </Text>
                <Text style={styles.personStats} numberOfLines={1}>
                  {person.stats}
                </Text>
              </TouchableOpacity>

              {/* Connect / Follow / Pending / Following Button */}
              <TouchableOpacity
                style={[
                  styles.actionBtn,
                  isFollowed
                    ? styles.actionBtnFollowed
                    : isPending
                    ? styles.actionBtnPending
                    : styles.actionBtnPrimary,
                ]}
                onPress={() => onToggleFollow && onToggleFollow(person)}
                activeOpacity={0.82}
              >
                <Text
                  style={[
                    styles.actionBtnText,
                    isFollowed
                      ? styles.actionBtnTextFollowed
                      : isPending
                      ? styles.actionBtnTextPending
                      : styles.actionBtnTextPrimary,
                  ]}
                >
                  {btnLabel}
                </Text>
              </TouchableOpacity>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  cardContainer: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 14,
    marginHorizontal: 12,
    marginTop: 8,
    marginBottom: 4,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  titleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#111827',
  },
  viewAllText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#5A2CE4',
  },
  scrollContent: {
    gap: 10,
    paddingVertical: 2,
    paddingRight: 4,
  },
  personCard: {
    position: 'relative',
    width: 148,
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    paddingTop: 14,
    paddingBottom: 12,
    paddingHorizontal: 10,
    alignItems: 'center',
  },
  dismissBtn: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0, 0, 0, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 3,
  },
  profileTapArea: {
    width: '100%',
    alignItems: 'center',
  },
  avatarRingWrap: {
    position: 'relative',
    width: 60,
    height: 60,
    marginBottom: 8,
  },
  avatarGradientRing: {
    width: 60,
    height: 60,
    borderRadius: 30,
    padding: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInner: {
    width: '100%',
    height: '100%',
    borderRadius: 28,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: {
    width: '100%',
    height: '100%',
  },
  avatarInitialsBg: {
    width: '100%',
    height: '100%',
    backgroundColor: '#6220FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitialsText: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  trainerBadge: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 19,
    height: 19,
    borderRadius: 9.5,
    backgroundColor: '#FEF3C7',
    borderWidth: 1.5,
    borderColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  personName: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#111827',
    textAlign: 'center',
    width: '100%',
  },
  personRole: {
    fontSize: 11.5,
    color: '#6B7280',
    textAlign: 'center',
    width: '100%',
    marginTop: 2,
  },
  personStats: {
    fontSize: 10.5,
    color: '#9CA3AF',
    textAlign: 'center',
    width: '100%',
    marginTop: 2,
    marginBottom: 10,
  },
  actionBtn: {
    width: '100%',
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnPrimary: {
    backgroundColor: '#5A2CE4',
    borderColor: '#5A2CE4',
  },
  actionBtnFollowed: {
    backgroundColor: '#F3F4F6',
    borderColor: '#D1D5DB',
  },
  actionBtnPending: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FCD34D',
  },
  actionBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  actionBtnTextPrimary: {
    color: '#FFFFFF',
  },
  actionBtnTextFollowed: {
    color: '#374151',
  },
  actionBtnTextPending: {
    color: '#92400E',
  },
});
