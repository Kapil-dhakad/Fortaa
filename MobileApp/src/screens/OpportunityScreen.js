import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  FlatList,
  ScrollView,
  TouchableOpacity,
  Image,
  TextInput,
  Modal,
  Alert,
  ActivityIndicator,
  RefreshControl,
  Dimensions,
  Platform,
  Linking,
  Animated,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import UserHeader from '../components/UserHeader';
import FortaaShareModal from '../components/FortaaShareModal';
import { getSafeTopPadding, getSafeBottomPadding } from '../utils/safeArea';
import {
  getOpportunitiesApi,
  getOpportunityDetailApi,
  toggleOpportunityInterestApi,
  createOpportunityApi,
  updateOpportunityApi,
  deleteOpportunityApi,
  uploadOpportunityDocumentApi,
  uploadMediaApi,
} from '../services/api';
import { processMobilePayment, fetchMobileCheckoutEnabled } from '../services/payment';
import {
  COUNTRY_OPTIONS,
  MONTH_NAMES,
  DATE_YEAR_OPTIONS,
  getDistrictOptions,
  getCityOptions,
  parseDateParts,
  formatDateParts,
  formatDisplayDate,
  parseLocationFields,
  composeLocationValue,
} from '../utils/locationOptions';

function showNotice(title, message) {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.alert === 'function') {
    window.alert(message ? `${title}\n\n${message}` : title);
  } else {
    Alert.alert(title, message);
  }
}

const { width } = Dimensions.get('window');
const CARD_WIDTH = (width - 24 - 10) / 2;

const DEFAULT_MOBILE_OPP_FORM = {
  title: '',
  category: 'Business',
  badge: 'New',
  location: '',
  country: '',
  customCountry: '',
  district: '',
  customDistrict: '',
  city: '',
  customCity: '',
  startDate: '',
  eventDate: '',
  minInvestment: '',
  isFree: true,
  priceAmount: '',
  whatsappGroupUrl: '',
  documentUrl: '',
  documentName: '',
  imageUrl: '',
  description: '',
  highlights: '',
};

const CATEGORY_TABS = [
  { id: 'All', label: 'All', icon: 'grid' },
  { id: 'Business', label: 'Business', icon: 'briefcase' },
  { id: 'Digital', label: 'Digital', icon: 'globe' },
  { id: 'Leadership', label: 'Leadership', icon: 'users' },
  { id: 'Financial', label: 'Financial', icon: 'dollar-sign' },
  { id: 'Health & wellness', label: 'Health & wellness', icon: 'heart' },
  { id: 'Tech', label: 'Tech', icon: 'cpu' },
];

const POPULAR_TAGS = [
  { id: 'Hot', label: '🔥 Hot', bg: '#F60808', color: '#FFFFFF' },
  { id: 'New', label: 'New', bg: '#F1F9FB', color: '#232356' },
  { id: 'Popular', label: 'Popular', bg: '#F4F8FF', color: '#232356' },
  { id: 'Trending', label: 'Trending', bg: '#4E13F8', color: '#FFFFFF' },
  { id: 'Free', label: 'Free', bg: '#C7FFD1', color: '#2C8401' },
  { id: 'Paid', label: 'Paid', bg: '#D2EEEE', color: '#5A2CE4' },
];

const SORT_OPTIONS = ['Latest', 'Most Interested', 'Free First', 'Price: Low to High', 'Price: High to Low'];

function getBadgeMeta(badgeRaw, isNew) {
  const b = String(badgeRaw || (isNew ? 'New' : 'Popular')).trim();
  const low = b.toLowerCase();
  if (low === 'hot') return { label: '🔥 Hot', bg: '#F60808' };
  if (low === 'new') return { label: '🆕 New', bg: '#19BA04' };
  if (low === 'trending') return { label: '📈 Trending', bg: '#FF5195' };
  return { label: '⭐ Popular', bg: '#D51CFD' };
}

function formatInterested(n) {
  const count = Number(n) || 0;
  if (count >= 1000) return `${(count / 1000).toFixed(1).replace(/\.0$/, '')}K Interested`;
  return `${count} Interested`;
}

function isItemFree(item) {
  return (
    Boolean(item?.is_free) ||
    Number(item?.price_amount) === 0 ||
    String(item?.price || '').trim().toLowerCase() === 'free'
  );
}

export default function OpportunityScreen({
  user,
  onNavigateToMessages,
  onNavigateToProfile,
  onNavigateToSettings,
  onLogout,
}) {
  const insets = useSafeAreaInsets();
  const currentUserId = user?.id || user?._id || null;

  const [opportunities, setOpportunities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filter & Toolbar States
  const [activeCategory, setActiveCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('Latest');
  const [sortModalOpen, setSortModalOpen] = useState(false);
  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [locationFilter, setLocationFilter] = useState('All');
  const [priceFilter, setPriceFilter] = useState('All');
  const [activeTag, setActiveTag] = useState('');
  const [viewMode, setViewMode] = useState('grid');

  // Detail & Create Modals
  const [selectedOpp, setSelectedOpp] = useState(null);
  const [shareSheetItem, setShareSheetItem] = useState(null);
  const [interestBusy, setInterestBusy] = useState(false);
  const [checkoutEnabled, setCheckoutEnabled] = useState(false);
  const heroFadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    fetchMobileCheckoutEnabled().then(setCheckoutEnabled);
    Animated.timing(heroFadeAnim, {
      toValue: 1,
      duration: 520,
      useNativeDriver: true,
    }).start();
  }, [heroFadeAnim]);
  const [detailTab, setDetailTab] = useState('Business Plan');
  const [savedOppIds, setSavedOppIds] = useState([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [editingOppId, setEditingOppId] = useState(null);
  const [creating, setCreating] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [createForm, setCreateForm] = useState(DEFAULT_MOBILE_OPP_FORM);
  const [datePickerTarget, setDatePickerTarget] = useState(null);
  const [dateDraft, setDateDraft] = useState(() => parseDateParts(''));
  const [locPickerTarget, setLocPickerTarget] = useState(null);

  const loadOpportunities = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const data = await getOpportunitiesApi(currentUserId);
      setOpportunities(Array.isArray(data.opportunities) ? data.opportunities : []);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [currentUserId]);

  useEffect(() => {
    loadOpportunities(false);
  }, [loadOpportunities]);

  const categoryCounts = useMemo(() => {
    const counts = { All: opportunities.length };
    CATEGORY_TABS.slice(1).forEach((t) => {
      counts[t.id] = 0;
    });
    opportunities.forEach((opp) => {
      const cat = String(opp.category || 'Business').trim();
      const hit = CATEGORY_TABS.find((t) => t.id !== 'All' && t.id.toLowerCase() === cat.toLowerCase());
      if (hit) counts[hit.id] = (counts[hit.id] || 0) + 1;
      else counts.Business = (counts.Business || 0) + 1;
    });
    return counts;
  }, [opportunities]);

  const locationOptions = useMemo(() => {
    const set = new Set();
    opportunities.forEach((o) => {
      if (o.location && String(o.location).trim()) set.add(String(o.location).trim());
    });
    return ['All', ...Array.from(set)];
  }, [opportunities]);

  const filteredOpportunities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = opportunities.filter((item) => {
      if (activeCategory !== 'All') {
        if (String(item.category || 'Business').trim().toLowerCase() !== activeCategory.toLowerCase()) {
          return false;
        }
      }
      if (locationFilter !== 'All') {
        if (String(item.location || '').trim().toLowerCase() !== locationFilter.toLowerCase()) {
          return false;
        }
      }
      const free = isItemFree(item);
      const amount = Number(item.price_amount) || 0;
      if (priceFilter === 'Free' && !free) return false;
      if (priceFilter === 'Paid' && free) return false;
      if (priceFilter === 'Under 3000' && (free || amount >= 3000)) return false;

      if (activeTag) {
        const lt = activeTag.toLowerCase();
        const badgeLow = String(item.badge || '').toLowerCase();
        const tags = Array.isArray(item.tags) ? item.tags.map((t) => String(t).toLowerCase()) : [];
        if (lt === 'free') {
          if (!free) return false;
        } else if (lt === 'paid') {
          if (free) return false;
        } else if (badgeLow !== lt && !tags.includes(lt)) {
          return false;
        }
      }

      if (q) {
        const hay = `${item.title || ''} ${item.description || ''} ${item.category || ''} ${item.location || ''} ${item.host_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'Most Interested') return (Number(b.interested_count) || 0) - (Number(a.interested_count) || 0);
      if (sortBy === 'Free First') return (isItemFree(a) ? 0 : 1) - (isItemFree(b) ? 0 : 1);
      if (sortBy === 'Price: Low to High') return (Number(a.price_amount) || 0) - (Number(b.price_amount) || 0);
      if (sortBy === 'Price: High to Low') return (Number(b.price_amount) || 0) - (Number(a.price_amount) || 0);
      return Number(b.id) - Number(a.id);
    });
  }, [opportunities, activeCategory, locationFilter, priceFilter, activeTag, searchQuery, sortBy]);

  const openOpportunityDetail = async (opp) => {
    if (!opp?.id) return;
    setDetailTab('Business Plan');
    setSelectedOpp(opp);
    try {
      const detail = await getOpportunityDetailApi(opp.id, currentUserId);
      if (detail?.opportunity) {
        setSelectedOpp(detail.opportunity);
        setOpportunities((prev) =>
          prev.map((it) => (Number(it.id) === Number(opp.id) ? detail.opportunity : it))
        );
      }
    } catch {
      // Keep already-loaded row if detail fetch fails
    }
  };

  const topOpportunities = useMemo(() => {
    return [...opportunities]
      .sort((a, b) => (Number(b.interested_count) || 0) - (Number(a.interested_count) || 0))
      .slice(0, 4);
  }, [opportunities]);

  const clearAllFilters = () => {
    setActiveCategory('All');
    setLocationFilter('All');
    setPriceFilter('All');
    setActiveTag('');
    setSearchQuery('');
    setSortBy('Latest');
  };

  const handleToggleInterest = async (opp) => {
    if (!opp?.id || interestBusy) return;
    setInterestBusy(true);
    try {
      if (!isItemFree(opp) && !opp.is_interested) {
        const outcome = await processMobilePayment({
          orderPayload: {
            entityType: 'opportunity',
            opportunityId: opp.id,
            userId: currentUserId,
            customerName: user?.name || '',
            customerEmail: user?.email || '',
            customerPhone: user?.mobile || user?.phone || '',
          },
          onDirectFree: () => toggleOpportunityInterestApi(opp.id, currentUserId),
        });
        if (outcome.cancelled) {
          showNotice('Payment Cancelled', 'Registration was not completed.');
          return;
        }
        const paidResult = outcome.mode === 'razorpay' ? outcome.verified?.entityResult : outcome.result;
        const nextCount = paidResult?.interested_count ?? (Number(opp.interested_count) || 0) + 1;
        setOpportunities((prev) =>
          prev.map((it) =>
            Number(it.id) === Number(opp.id)
              ? { ...it, is_interested: true, interested_count: nextCount }
              : it
          )
        );
        setSelectedOpp((prev) =>
          prev && Number(prev.id) === Number(opp.id)
            ? { ...prev, is_interested: true, interested_count: nextCount }
            : prev
        );
        showNotice('Payment Verified 🎉', `You have successfully joined "${opp.title}".`);
        return;
      }

      const res = await toggleOpportunityInterestApi(opp.id, currentUserId);
      setOpportunities((prev) =>
        prev.map((it) =>
          Number(it.id) === Number(opp.id)
            ? { ...it, is_interested: res.interested, interested_count: res.interested_count }
            : it
        )
      );
      setSelectedOpp((prev) =>
        prev && Number(prev.id) === Number(opp.id)
          ? { ...prev, is_interested: res.interested, interested_count: res.interested_count }
          : prev
      );
      showNotice(
        res.interested ? 'Interest Registered' : 'Interest Removed',
        res.interested
          ? `You are now marked interested in "${opp.title}".`
          : `Removed your interest from "${opp.title}".`
      );
    } catch (err) {
      showNotice('Error', err?.message || 'Could not update opportunity interest.');
    } finally {
      setInterestBusy(false);
    }
  };

  const handleShareOpp = (opp) => {
    if (!opp) return;
    const path = `/opportunities/${opp.id}`;
    const url = `https://fortaa.com${path}`;
    setShareSheetItem({
      kind: 'opportunity',
      sheetTitle: 'Share Opportunity',
      badgeName: 'Shared Opportunity',
      entityId: opp.id,
      title: opp.title,
      mediaUrl: opp.image_url || opp.host_avatar || null,
      mediaType: 'image',
      authorName: opp.title || 'Fortaa Opportunity',
      authorAvatar: opp.host_avatar || null,
      caption: `${opp.category || 'Business'} • ${opp.location || 'Online'}`,
      path,
      url,
      shareText: `Check out "${opp.title}" (${opp.category || 'Business'} • ${opp.location || 'Online'}) on FORTAA!\n\n${url}`,
    });
  };

  const openMobileCreateModal = () => {
    setEditingOppId(null);
    setDatePickerTarget(null);
    setLocPickerTarget(null);
    setCreateForm({ ...DEFAULT_MOBILE_OPP_FORM });
    setCreateOpen(true);
  };

  const openMobileEditModal = (opp) => {
    const parsedLocation = parseLocationFields(opp.location);
    setEditingOppId(opp.id);
    setDatePickerTarget(null);
    setLocPickerTarget(null);
    setCreateForm({
      title: opp.title || '',
      category: opp.category || 'Business',
      badge: opp.badge || 'New',
      location: opp.location || '',
      ...parsedLocation,
      startDate: formatDisplayDate(opp.start_date),
      eventDate: formatDisplayDate(opp.event_date),
      minInvestment: opp.min_investment || (isItemFree(opp) ? '' : String(opp.price || '')),
      isFree: isItemFree(opp),
      priceAmount: opp.price_amount ? String(opp.price_amount) : '',
      whatsappGroupUrl: opp.whatsapp_group_url || '',
      documentUrl: opp.document_url || '',
      documentName: opp.document_name || '',
      imageUrl: opp.image_url || '',
      description: opp.description || '',
      highlights: Array.isArray(opp.highlights) ? opp.highlights.join('\n') : '',
    });
    setCreateOpen(true);
  };

  const handleMobileDeleteOpp = (opp) => {
    const runDelete = async () => {
      try {
        await deleteOpportunityApi(opp.id, currentUserId);
        setOpportunities((prev) => prev.filter((it) => Number(it.id) !== Number(opp.id)));
        if (selectedOpp && Number(selectedOpp.id) === Number(opp.id)) {
          setSelectedOpp(null);
        }
        showNotice('Deleted', `"${opp.title}" removed.`);
      } catch (err) {
        showNotice('Error', err?.message || 'Could not delete opportunity.');
      }
    };
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.confirm === 'function') {
      if (window.confirm(`Delete "${opp.title}"?`)) runDelete();
    } else {
      Alert.alert('Delete Opportunity', `Delete "${opp.title}"?`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: runDelete },
      ]);
    }
  };

  const handlePickDocumentFile = async () => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = '.pdf,.doc,.docx,application/pdf';
      inp.onchange = async (e) => {
        const file = e.target?.files?.[0];
        if (!file) return;
        setUploadingDoc(true);
        try {
          const url = await uploadOpportunityDocumentApi(file, file.type, file.name);
          setCreateForm((p) => ({ ...p, documentUrl: url, documentName: file.name }));
          showNotice('Uploaded ✓', `"${file.name}" attached.`);
        } catch (err) {
          showNotice('Upload Failed', err?.message || 'Could not upload document.');
        } finally {
          setUploadingDoc(false);
        }
      };
      inp.click();
    } else {
      showNotice('Document URL', 'On mobile native, paste your PDF / Google Drive brochure link below.');
    }
  };

  const handlePickCoverImage = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        showNotice('Permission Needed', 'Please allow photo library access.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
      if (res.canceled || !res.assets?.[0]?.uri) return;
      setUploadingCover(true);
      const url = await uploadMediaApi(res.assets[0].uri, false);
      if (url) setCreateForm((p) => ({ ...p, imageUrl: url }));
    } catch (err) {
      showNotice('Upload Failed', err?.message || 'Could not upload cover image.');
    } finally {
      setUploadingCover(false);
    }
  };

  const handleCreateOpp = async () => {
    if (!createForm.title.trim()) {
      showNotice('Missing Title', 'Please enter an opportunity title.');
      return;
    }
    setCreating(true);
    try {
      const payload = {
        title: createForm.title.trim(),
        category: createForm.category,
        badge: createForm.badge,
        location: composeLocationValue(createForm),
        startDate: formatDisplayDate(createForm.startDate),
        eventDate: formatDisplayDate(createForm.eventDate) || 'Upcoming',
        minInvestment: createForm.minInvestment.trim(),
        isFree: createForm.isFree,
        priceAmount: createForm.isFree ? 0 : Number(createForm.priceAmount) || 0,
        price: createForm.isFree ? 'Free' : (Number(createForm.priceAmount) || 0).toLocaleString('en-IN'),
        whatsappGroupUrl: createForm.whatsappGroupUrl.trim(),
        documentUrl: createForm.documentUrl.trim(),
        documentName: createForm.documentName.trim(),
        imageUrl: createForm.imageUrl.trim() || undefined,
        description: createForm.description.trim(),
        highlights: createForm.highlights.trim(),
        userId: currentUserId,
        hostId: currentUserId,
        hostName: user?.name || 'Fortaa Leader',
        hostHandle: user?.designation || user?.email?.split('@')[0] || 'partner',
        hostAvatar: user?.avatarUrl || null,
      };
      if (editingOppId) {
        const updated = await updateOpportunityApi(editingOppId, payload);
        setOpportunities((prev) => prev.map((it) => (Number(it.id) === Number(editingOppId) ? updated : it)));
        if (selectedOpp && Number(selectedOpp.id) === Number(editingOppId)) {
          setSelectedOpp(updated);
        }
        showNotice('Updated ✓', 'Opportunity updated successfully!');
      } else {
        const created = await createOpportunityApi(payload);
        setOpportunities((prev) => [created, ...prev]);
        showNotice('Published 🎉', 'Your opportunity is now live for the Fortaa community.');
      }
      setCreateOpen(false);
      setEditingOppId(null);
      setDatePickerTarget(null);
      setLocPickerTarget(null);
      setCreateForm({ ...DEFAULT_MOBILE_OPP_FORM });
    } catch (err) {
      showNotice('Error', err.message || 'Could not save opportunity.');
    } finally {
      setCreating(false);
    }
  };

  const renderCard = ({ item }) => {
    const badge = getBadgeMeta(item.badge, item.is_new);
    const free = isItemFree(item);
    const priceLabel = free ? 'Free' : String(item.price || item.price_amount || 'Paid');
    const isList = viewMode === 'list';

    return (
      <TouchableOpacity
        activeOpacity={0.9}
        style={[styles.card, isList ? styles.cardList : { width: CARD_WIDTH }]}
        onPress={() => openOpportunityDetail(item)}
      >
        <View style={[styles.coverWrap, isList && styles.coverWrapList, { backgroundColor: '#2E0362' }]}>
          {item.image_url ? (
            <Image
              source={{ uri: item.image_url }}
              style={styles.coverImg}
              resizeMode="cover"
            />
          ) : (
            <LinearGradient
              colors={['#2E0362', '#5B24FF']}
              style={styles.coverImg}
            />
          )}
          <LinearGradient
            colors={['#0284C7', '#4F46E5']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.categoryBadgePill}
          >
            <Text style={styles.categoryBadgeText} numberOfLines={1}>
              {item.category || 'Business'}
            </Text>
          </LinearGradient>

          <View style={[styles.statusBadgePill, { backgroundColor: badge.bg }]}>
            <Text style={styles.statusBadgeText} numberOfLines={1}>
              {badge.label}
            </Text>
          </View>
        </View>

        <View style={styles.cardBody}>
          <Text style={styles.cardTitle} numberOfLines={2}>
            {item.title}
          </Text>
          {!!item.description && (
            <Text style={styles.cardDesc} numberOfLines={2}>
              {item.description}
            </Text>
          )}

          <View style={styles.metaRow}>
            <View style={styles.metaChip}>
              <Feather name="map-pin" size={10} color="#232356" />
              <Text style={styles.metaText} numberOfLines={1}>
                {item.location || 'Online'}
              </Text>
            </View>
            <View style={styles.metaChip}>
              <Feather name="clock" size={10} color="#2563EB" />
              <Text style={styles.metaText} numberOfLines={1}>
                {item.event_date || 'Upcoming'}
              </Text>
            </View>
            <View style={styles.metaChip}>
              <Text style={[styles.metaPrice, free && styles.metaPriceFree]} numberOfLines={1}>
                🪙 {priceLabel}
              </Text>
            </View>
          </View>

          <View style={styles.cardFooter}>
            <View style={styles.hostWrap}>
              <Image
                source={{
                  uri:
                    item.host_avatar ||
                    `https://ui-avatars.com/api/?name=${encodeURIComponent(item.host_name || 'Host')}&background=6220FE&color=fff&size=80`,
                }}
                style={styles.hostAvatar}
              />
              <View style={styles.hostTextCol}>
                <Text style={styles.hostName} numberOfLines={1}>
                  {item.host_name || 'Fortaa Leader'}
                </Text>
                <Text style={styles.hostHandle} numberOfLines={1}>
                  {item.host_handle || 'Partner'}
                </Text>
              </View>
            </View>

            <TouchableOpacity activeOpacity={0.85} onPress={() => openOpportunityDetail(item)}>
              <LinearGradient
                colors={['#0284C7', '#4F46E5', '#7C3AED']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.viewBtn}
              >
                <Text style={styles.viewBtnText}>View Details →</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const renderListHeader = () => (
    <View>
      {/* Top Aurora Midnight-Cyan Hero Banner */}
      <Animated.View
        style={{
          opacity: heroFadeAnim,
          transform: [
            {
              translateY: heroFadeAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [12, 0],
              }),
            },
          ],
        }}
      >
        <LinearGradient
          colors={['#050B24', '#1E1B4B', '#0284C7']}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.95, y: 1 }}
          style={styles.heroBanner}
        >
          <View style={styles.heroRow}>
            <LinearGradient colors={['#06B6D4', '#4F46E5']} style={styles.heroCircle}>
              <Feather name="target" size={24} color="#FFFFFF" />
            </LinearGradient>
            <View style={styles.heroTextCol}>
              <Text style={styles.heroTitle}>Opportunities</Text>
              <Text style={styles.heroSubtitle}>
                Discover your next big opportunity and take your growth to the next level.
              </Text>
            </View>
            <TouchableOpacity
              style={styles.heroPostBtn}
              activeOpacity={0.85}
              onPress={openMobileCreateModal}
            >
              <Feather name="plus" size={14} color="#FFFFFF" />
              <Text style={styles.heroPostBtnText}>Post</Text>
            </TouchableOpacity>
          </View>
        </LinearGradient>
      </Animated.View>

      {/* Rounded White Content Sheet */}
      <View style={styles.sheetTop}>
        {/* Category Tabs + Filter Icon Button */}
        <View style={styles.catRow}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.catScrollContent}
          >
            {CATEGORY_TABS.map((tab) => {
              const active = activeCategory === tab.id;
              return (
                <TouchableOpacity
                  key={tab.id}
                  style={[styles.catPill, active && styles.catPillActive]}
                  activeOpacity={0.85}
                  onPress={() => setActiveCategory(tab.id)}
                >
                  <Feather name={tab.icon} size={12} color={active ? '#FFFFFF' : '#232356'} />
                  <Text style={[styles.catLabel, active && styles.catLabelActive]}>{tab.label}</Text>
                  <View style={[styles.catCountPill, active && styles.catCountPillActive]}>
                    <Text style={[styles.catCountText, active && styles.catCountTextActive]}>
                      {categoryCounts[tab.id] ?? 0}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <TouchableOpacity
            style={styles.filterIconBtn}
            activeOpacity={0.8}
            onPress={() => setFilterModalOpen(true)}
          >
            <Feather name="sliders" size={16} color="#6220FE" />
          </TouchableOpacity>
        </View>

        {/* Search + Sort Row */}
        <View style={styles.searchSortRow}>
          <View style={styles.searchBox}>
            <Feather name="search" size={14} color="#8892AC" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search Opportunities..."
              placeholderTextColor="#94A3B8"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <Feather name="x" size={14} color="#64748B" />
              </TouchableOpacity>
            )}
          </View>

          <TouchableOpacity
            style={styles.sortDropdownBtn}
            activeOpacity={0.8}
            onPress={() => setSortModalOpen(true)}
          >
            <Text style={styles.sortBtnLabel} numberOfLines={1}>
              Sort by: <Text style={styles.sortBtnVal}>{sortBy === 'Latest' ? 'Latest' : sortBy}</Text>
            </Text>
            <Feather name="chevron-down" size={14} color="#232356" />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <UserHeader
        user={user}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onNavigateToMessages={onNavigateToMessages}
        onNavigateToNotifications={() => Alert.alert('Notifications', 'All caught up!')}
        onNavigateToProfile={onNavigateToProfile}
        onNavigateToSettings={onNavigateToSettings}
        onLogout={onLogout}
      />

      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color="#6220FE" />
          <Text style={styles.loadingText}>Loading Opportunities...</Text>
        </View>
      ) : (
        <FlatList
          key={viewMode}
          data={filteredOpportunities}
          keyExtractor={(item) => String(item.id)}
          numColumns={viewMode === 'grid' ? 2 : 1}
          columnWrapperStyle={viewMode === 'grid' ? styles.columnWrap : undefined}
          contentContainerStyle={styles.listContent}
          ListHeaderComponent={renderListHeader}
          renderItem={renderCard}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadOpportunities(true)}
              colors={['#6220FE']}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Feather name="compass" size={34} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No Opportunities Found</Text>
              <Text style={styles.emptyDesc}>Try resetting your filters or search keyword.</Text>
              <TouchableOpacity style={styles.emptyResetBtn} onPress={clearAllFilters}>
                <Text style={styles.emptyResetText}>Reset Filters</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}

      {/* SORT MODAL */}
      <Modal visible={sortModalOpen} transparent animationType="fade" onRequestClose={() => setSortModalOpen(false)}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={() => setSortModalOpen(false)}>
          <View style={styles.sortModalCard}>
            <Text style={styles.sheetHeading}>Sort Opportunities</Text>
            {SORT_OPTIONS.map((opt) => (
              <TouchableOpacity
                key={opt}
                style={[styles.sortOptionRow, sortBy === opt && styles.sortOptionRowActive]}
                onPress={() => {
                  setSortBy(opt);
                  setSortModalOpen(false);
                }}
              >
                <Text style={[styles.sortOptionText, sortBy === opt && styles.sortOptionTextActive]}>
                  {opt}
                </Text>
                {sortBy === opt && <Feather name="check" size={16} color="#6220FE" />}
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* FILTER + TOP OPPORTUNITIES + VIEW MODE BOTTOM SHEET */}
      <Modal visible={filterModalOpen} transparent animationType="slide" onRequestClose={() => setFilterModalOpen(false)}>
        <View style={styles.sheetBackdrop}>
          <View style={styles.filterSheet}>
            <View style={styles.filterSheetHead}>
              <Text style={styles.sheetHeading}>Filter & Explore</Text>
              <View style={styles.sheetHeadRight}>
                <TouchableOpacity onPress={clearAllFilters}>
                  <Text style={styles.clearLink}>Clear All</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setFilterModalOpen(false)}>
                  <Feather name="x" size={20} color="#232356" />
                </TouchableOpacity>
              </View>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingBottom: 16 }}>
              {/* View Layout Toggle */}
              <View>
                <Text style={styles.filterLabel}>View Layout</Text>
                <View style={styles.pillWrap}>
                  <TouchableOpacity
                    style={[styles.choiceChip, viewMode === 'grid' && styles.choiceChipActive]}
                    onPress={() => setViewMode('grid')}
                  >
                    <Text style={[styles.choiceText, viewMode === 'grid' && styles.choiceTextActive]}>
                      Grid (2 Columns)
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.choiceChip, viewMode === 'list' && styles.choiceChipActive]}
                    onPress={() => setViewMode('list')}
                  >
                    <Text style={[styles.choiceText, viewMode === 'list' && styles.choiceTextActive]}>
                      List View
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Popular Tags */}
              <View>
                <Text style={styles.filterLabel}>Popular Tags</Text>
                <View style={styles.pillWrap}>
                  {POPULAR_TAGS.map((tag) => {
                    const selected = activeTag === tag.id;
                    return (
                      <TouchableOpacity
                        key={tag.id}
                        style={[
                          styles.popTag,
                          { backgroundColor: tag.bg },
                          selected && styles.popTagActive,
                        ]}
                        onPress={() => setActiveTag((p) => (p === tag.id ? '' : tag.id))}
                      >
                        <Text style={[styles.popTagText, { color: tag.color }]}>{tag.label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Location */}
              <View>
                <Text style={styles.filterLabel}>Location</Text>
                <View style={styles.pillWrap}>
                  {locationOptions.map((loc) => (
                    <TouchableOpacity
                      key={loc}
                      style={[styles.choiceChip, locationFilter === loc && styles.choiceChipActive]}
                      onPress={() => setLocationFilter(loc)}
                    >
                      <Text style={[styles.choiceText, locationFilter === loc && styles.choiceTextActive]}>
                        {loc}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Price Range */}
              <View>
                <Text style={styles.filterLabel}>Price Range</Text>
                <View style={styles.pillWrap}>
                  {['All', 'Free', 'Paid', 'Under 3000'].map((pr) => (
                    <TouchableOpacity
                      key={pr}
                      style={[styles.choiceChip, priceFilter === pr && styles.choiceChipActive]}
                      onPress={() => setPriceFilter(pr)}
                    >
                      <Text style={[styles.choiceText, priceFilter === pr && styles.choiceTextActive]}>
                        {pr}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Top Opportunities Quick Access */}
              <View>
                <Text style={styles.filterLabel}>Top Opportunities</Text>
                <View style={{ gap: 8 }}>
                  {topOpportunities.map((top) => (
                    <TouchableOpacity
                      key={top.id}
                      style={styles.topRowCard}
                      onPress={() => {
                        setFilterModalOpen(false);
                        openOpportunityDetail(top);
                      }}
                    >
                      <Image
                        source={{ uri: top.image_url || 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=200' }}
                        style={styles.topThumb}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.topRowTitle} numberOfLines={1}>
                          {top.title}
                        </Text>
                        <Text style={styles.topRowSub}>{formatInterested(top.interested_count)}</Text>
                      </View>
                      <Feather name="chevron-right" size={16} color="#6220FE" />
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </ScrollView>

            <TouchableOpacity style={styles.applySheetBtn} onPress={() => setFilterModalOpen(false)}>
              <Text style={styles.applySheetBtnText}>
                Show {filteredOpportunities.length} Opportunities
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* OPPORTUNITY DETAILS FULL MODAL */}
      <Modal
        visible={Boolean(selectedOpp)}
        animationType="slide"
        statusBarTranslucent={false}
        onRequestClose={() => setSelectedOpp(null)}
      >
        {selectedOpp && (
          <View style={styles.detailFullScreen}>
            {/* Top Bar */}
            <View
              style={[
                styles.detailTopBar,
                { paddingTop: Platform.OS === 'ios' ? getSafeTopPadding(insets, 10) : 14 },
              ]}
            >
              <TouchableOpacity
                style={[styles.detailBackBtn, { flex: 1, minWidth: 0, paddingRight: 8 }]}
                onPress={() => {
                  setSelectedOpp(null);
                  setDetailTab('Business Plan');
                }}
              >
                <Feather name="arrow-left" size={18} color="#232356" />
                <Text style={styles.detailBackText} numberOfLines={1}>Back to Opportunities</Text>
              </TouchableOpacity>
              <View style={{ flexDirection: 'row', gap: 8, flexShrink: 0 }}>
                {Boolean(currentUserId && (!selectedOpp.host_id || Number(selectedOpp.host_id) === Number(currentUserId))) && (
                  <>
                    <TouchableOpacity style={styles.detailMiniBtn} onPress={() => openMobileEditModal(selectedOpp)}>
                      <Feather name="edit-2" size={14} color="#6220FE" />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.detailMiniBtn, { borderColor: '#FECACA', backgroundColor: '#FEF2F2' }]}
                      onPress={() => handleMobileDeleteOpp(selectedOpp)}
                    >
                      <Feather name="trash-2" size={14} color="#DC2626" />
                    </TouchableOpacity>
                  </>
                )}
                <TouchableOpacity
                  style={styles.detailMiniBtn}
                  onPress={() => {
                    const key = String(selectedOpp.id);
                    const has = savedOppIds.includes(key);
                    setSavedOppIds((p) => (has ? p.filter((x) => x !== key) : [...p, key]));
                  }}
                >
                  <Feather
                    name="bookmark"
                    size={15}
                    color={savedOppIds.includes(String(selectedOpp.id)) ? '#6220FE' : '#232356'}
                  />
                  <Text style={styles.detailMiniText}>
                    {savedOppIds.includes(String(selectedOpp.id)) ? 'Saved' : 'Save'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.detailMiniBtn} onPress={() => handleShareOpp(selectedOpp)}>
                  <Feather name="share-2" size={15} color="#232356" />
                </TouchableOpacity>
              </View>
            </View>

            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 24 }}>
              {/* Aurora Detail Hero Card */}
              <LinearGradient
                colors={['#050B24', '#1E1B4B', '#0284C7']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.detailHeroCard}
              >
                <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                  <View style={styles.detailThumbWrap}>
                    <Image
                      source={{
                        uri:
                          selectedOpp.image_url ||
                          'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=700',
                      }}
                      style={styles.detailCover}
                    />
                    <View style={styles.detailThumbBadge}>
                      <Text style={styles.statusBadgeText}>⚡ {selectedOpp.badge || 'Trending'}</Text>
                    </View>
                  </View>
                  <View style={{ flex: 1, gap: 5 }}>
                    <Text style={styles.detailHeroTitle}>{selectedOpp.title}</Text>
                    <View style={styles.detailOrgPill}>
                      <Text style={styles.detailOrgText} numberOfLines={1}>
                        🏅 {selectedOpp.host_handle || 'Fortaa Partner'} | {selectedOpp.eligibility || 'Community'}
                      </Text>
                    </View>
                    <Text style={styles.detailHeroMeta} numberOfLines={2}>
                      Plan Type: {selectedOpp.category || 'Business'} • {selectedOpp.location || 'Online'} • Mini Investment: {selectedOpp.min_investment || (isItemFree(selectedOpp) ? 'Not specified' : `₹${selectedOpp.price}`)}
                    </Text>
                  </View>
                </View>

                {Array.isArray(selectedOpp.tags) && selectedOpp.tags.length > 0 && (
                  <View style={styles.detailTagRow}>
                    {selectedOpp.tags.slice(0, 4).map((tg) => (
                      <View key={tg} style={styles.detailTagChip}>
                        <Text style={styles.detailTagChipText}>{tg}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </LinearGradient>

              {/* 4 Stats Grid */}
              <View style={styles.detailStatsGrid}>
                <View style={styles.detailStatBox}>
                  <Text style={styles.detailStatLbl}>REGISTERED</Text>
                  <Text style={styles.detailStatVal}>{(Number(selectedOpp.interested_count) || 0).toLocaleString('en-IN')}</Text>
                </View>
                <View style={styles.detailStatBox}>
                  <Text style={styles.detailStatLbl}>VISITS</Text>
                  <Text style={styles.detailStatVal}>{(Number(selectedOpp.views_count) || 0).toLocaleString('en-IN')}</Text>
                </View>
                <View style={styles.detailStatBox}>
                  <Text style={styles.detailStatLbl}>START DATE</Text>
                  <Text style={styles.detailStatVal}>{selectedOpp.start_date || selectedOpp.event_date || 'Not specified'}</Text>
                </View>
                <View style={styles.detailStatBox}>
                  <Text style={styles.detailStatLbl}>UPCOMING DATE</Text>
                  <Text style={styles.detailStatVal}>{selectedOpp.event_date || 'Upcoming'}</Text>
                </View>
              </View>

              {/* Horizontal Detail Tabs */}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {['Business Plan', 'Details', 'Requirements', 'Plans', 'FAQS'].map((t) => {
                  const act = detailTab === t;
                  return (
                    <TouchableOpacity
                      key={t}
                      style={[styles.detailTabPill, act && styles.detailTabPillActive]}
                      onPress={() => setDetailTab(t)}
                    >
                      <Text style={[styles.detailTabText, act && styles.detailTabTextActive]}>{t}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Tab Content Box */}
              <View style={styles.detailCardBox}>
                <Text style={styles.detailSectionTitle}>{detailTab}</Text>

                {detailTab === 'Business Plan' && (
                  <>
                    <Text style={styles.detailDesc}>
                      {selectedOpp.description || 'No business plan description provided yet.'}
                    </Text>

                    {!!selectedOpp.document_url && (
                      <TouchableOpacity
                        style={{
                          marginTop: 6,
                          padding: 10,
                          borderRadius: 9,
                          backgroundColor: '#F5F0FF',
                          borderWidth: 1,
                          borderColor: '#DDD6FE',
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                        }}
                        onPress={() => Linking.openURL(selectedOpp.document_url).catch(() => {})}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                          <Feather name="file-text" size={16} color="#6220FE" />
                          <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#140744' }} numberOfLines={1}>
                            {selectedOpp.document_name || 'Business Plan PDF'}
                          </Text>
                        </View>
                        <Text style={{ fontSize: 12, fontWeight: '700', color: '#6220FE' }}>View PDF ↗</Text>
                      </TouchableOpacity>
                    )}

                    {Array.isArray(selectedOpp.highlights) && selectedOpp.highlights.length > 0 && (
                      <>
                        <Text style={[styles.filterLabel, { marginTop: 4 }]}>Key Highlights</Text>
                        {selectedOpp.highlights.map((hl, idx) => (
                          <View key={idx} style={styles.hlRow}>
                            <Feather name="check-circle" size={14} color="#16A34A" />
                            <Text style={styles.hlText}>{hl}</Text>
                          </View>
                        ))}
                      </>
                    )}
                  </>
                )}

                {detailTab === 'Details' && (
                  <View style={{ gap: 8 }}>
                    <Text style={styles.hlText}>• Plan Type: {selectedOpp.category || 'Business'}</Text>
                    <Text style={styles.hlText}>• Mode / Location: {selectedOpp.location || 'Online'}</Text>
                    <Text style={styles.hlText}>• Start Date: {selectedOpp.start_date || selectedOpp.event_date || 'Not specified'}</Text>
                    <Text style={styles.hlText}>• Upcoming Date: {selectedOpp.event_date || 'Upcoming'}</Text>
                    <Text style={styles.hlText}>• Eligibility: {selectedOpp.eligibility || 'Open to All'}</Text>
                    <Text style={styles.hlText}>• Mini Investment: {selectedOpp.min_investment || (isItemFree(selectedOpp) ? 'Not specified' : `₹${selectedOpp.price}`)}</Text>
                  </View>
                )}

                {detailTab === 'Requirements' && (
                  <View style={{ gap: 6 }}>
                    {Array.isArray(selectedOpp.requirements) && selectedOpp.requirements.length > 0 ? (
                      selectedOpp.requirements.map((r, idx) => (
                        <View key={idx} style={styles.hlRow}>
                          <Feather name="check-circle" size={14} color="#16A34A" />
                          <Text style={styles.hlText}>{r}</Text>
                        </View>
                      ))
                    ) : (
                      <Text style={styles.detailDesc}>No specific requirements listed.</Text>
                    )}
                  </View>
                )}

                {detailTab === 'Plans' && (
                  <View style={{ gap: 6 }}>
                    {Array.isArray(selectedOpp.benefits) && selectedOpp.benefits.length > 0 ? (
                      selectedOpp.benefits.map((b, i) => (
                        <View key={i} style={styles.hlRow}>
                          <Feather name="check-circle" size={14} color="#16A34A" />
                          <Text style={styles.hlText}>{b}</Text>
                        </View>
                      ))
                    ) : (
                      <Text style={styles.detailDesc}>No additional plans listed yet.</Text>
                    )}
                  </View>
                )}

                {detailTab === 'FAQS' && (
                  <View style={{ gap: 8 }}>
                    {Array.isArray(selectedOpp.faqs) && selectedOpp.faqs.length > 0 ? (
                      selectedOpp.faqs.map((faq, idx) => (
                        <View key={idx} style={{ gap: 2 }}>
                          <Text style={styles.detailHostName}>{faq.q || faq.question}</Text>
                          <Text style={styles.detailDesc}>{faq.a || faq.answer}</Text>
                        </View>
                      ))
                    ) : (
                      <Text style={styles.detailDesc}>No FAQs added for this opportunity yet.</Text>
                    )}
                  </View>
                )}
              </View>

              {/* Quote Banner */}
              <LinearGradient colors={['#E2F8FF', '#9EF2D6']} style={styles.detailQuoteBox}>
                <Text style={styles.detailQuoteText}>
                  “Opportunity doesn’t knock twice, be ready!” — {selectedOpp.host_name || 'Fortaa Leader'}
                </Text>
              </LinearGradient>

              {/* Opportunity Leader Card */}
              <View style={styles.detailHostBox}>
                <Image
                  source={{
                    uri:
                      selectedOpp.host_avatar ||
                      `https://ui-avatars.com/api/?name=${encodeURIComponent(selectedOpp.host_name || 'Host')}&background=6220FE&color=fff&size=80`,
                  }}
                  style={styles.detailHostAvatar}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.detailHostName}>{selectedOpp.host_name || 'Fortaa Leader'}</Text>
                  <Text style={styles.detailHostHandle}>
                    @{selectedOpp.host_handle || 'fortaa_partner'} • {selectedOpp.location || 'India'}
                  </Text>
                </View>
              </View>

              {/* Related Opportunities */}
              {topOpportunities.filter((x) => x.id !== selectedOpp.id).length > 0 && (
                <View style={{ gap: 8 }}>
                  <Text style={styles.filterLabel}>Related Opportunities</Text>
                  {topOpportunities
                    .filter((x) => x.id !== selectedOpp.id)
                    .slice(0, 3)
                    .map((rel) => (
                      <TouchableOpacity
                        key={rel.id}
                        style={styles.topRowCard}
                        onPress={() => {
                          setSelectedOpp(rel);
                          setDetailTab('Business Plan');
                        }}
                      >
                        <Image
                          source={{ uri: rel.image_url || 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=200' }}
                          style={styles.topThumb}
                        />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.topRowTitle} numberOfLines={1}>{rel.title}</Text>
                          <Text style={styles.topRowSub}>{rel.location || 'Online'} • {isItemFree(rel) ? 'Free' : rel.price}</Text>
                        </View>
                        <Feather name="chevron-right" size={16} color="#6220FE" />
                      </TouchableOpacity>
                    ))}
                </View>
              )}
            </ScrollView>

            <View
              style={[
                styles.detailFooter,
                { paddingBottom: getSafeBottomPadding(insets, 10) },
              ]}
            >
              <TouchableOpacity
                style={{ flex: 1 }}
                disabled={interestBusy}
                onPress={() => handleToggleInterest(selectedOpp)}
              >
                <LinearGradient
                  colors={selectedOpp.is_interested ? ['#16A34A', '#15803D'] : ['#0284C7', '#4F46E5', '#7C3AED']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.detailInterestBtn}
                >
                  <Text style={styles.detailInterestText}>
                    {selectedOpp.is_interested
                      ? 'Registered ✓'
                      : checkoutEnabled && !isItemFree(selectedOpp)
                      ? `Pay ₹${selectedOpp.price || selectedOpp.price_amount} & Register →`
                      : 'Register Now →'}
                  </Text>
                </LinearGradient>
              </TouchableOpacity>
              {!!selectedOpp.whatsapp_group_url && (
                <TouchableOpacity
                  style={{
                    height: 44,
                    paddingHorizontal: 12,
                    borderRadius: 10,
                    backgroundColor: '#16A34A',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                  onPress={() => Linking.openURL(selectedOpp.whatsapp_group_url).catch(() => {})}
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 12.5 }}>💬 WhatsApp</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity style={styles.detailShareBtn} onPress={() => handleShareOpp(selectedOpp)}>
                <Feather name="share-2" size={17} color="#232356" />
              </TouchableOpacity>
            </View>

            <FortaaShareModal
              visible={Boolean(shareSheetItem)}
              onClose={() => setShareSheetItem(null)}
              currentUser={user}
              shareItem={shareSheetItem}
            />
          </View>
        )}
      </Modal>

      {/* CREATE / EDIT OPPORTUNITY MODAL */}
      <Modal visible={createOpen} transparent animationType="slide" onRequestClose={() => setCreateOpen(false)}>
        <View style={styles.sheetBackdrop}>
          <View style={[styles.filterSheet, { paddingBottom: getSafeBottomPadding(insets, 14) }]}>
            <View style={styles.filterSheetHead}>
              <Text style={styles.sheetHeading}>{editingOppId ? 'Edit Opportunity' : 'Post Opportunity'}</Text>
              <TouchableOpacity onPress={() => setCreateOpen(false)}>
                <Feather name="x" size={20} color="#232356" />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 11, paddingBottom: 14 }}>
              <View>
                <Text style={styles.filterLabel}>Title *</Text>
                <TextInput
                  style={styles.inputField}
                  placeholder="e.g. Business Scaling Bootcamp"
                  value={createForm.title}
                  onChangeText={(t) => setCreateForm((p) => ({ ...p, title: t }))}
                />
              </View>

              <View>
                <Text style={styles.filterLabel}>Plan Type</Text>
                <View style={styles.pillWrap}>
                  {CATEGORY_TABS.slice(1).map((c) => (
                    <TouchableOpacity
                      key={c.id}
                      style={[styles.choiceChip, createForm.category === c.id && styles.choiceChipActive]}
                      onPress={() => setCreateForm((p) => ({ ...p, category: c.id }))}
                    >
                      <Text style={[styles.choiceText, createForm.category === c.id && styles.choiceTextActive]}>
                        {c.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <View style={styles.twoColInputs}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.filterLabel}>Start Date</Text>
                  <TouchableOpacity
                    style={styles.pickerTriggerBtn}
                    activeOpacity={0.8}
                    onPress={() => {
                      setDateDraft(parseDateParts(createForm.startDate));
                      setDatePickerTarget('startDate');
                    }}
                  >
                    <Feather name="calendar" size={14} color="#6220FE" />
                    <Text
                      style={
                        createForm.startDate ? styles.pickerTriggerText : styles.pickerPlaceholderText
                      }
                      numberOfLines={1}
                    >
                      {createForm.startDate || 'Select Start Date'}
                    </Text>
                  </TouchableOpacity>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.filterLabel}>Upcoming Date</Text>
                  <TouchableOpacity
                    style={styles.pickerTriggerBtn}
                    activeOpacity={0.8}
                    onPress={() => {
                      setDateDraft(parseDateParts(createForm.eventDate));
                      setDatePickerTarget('eventDate');
                    }}
                  >
                    <Feather name="calendar" size={14} color="#6220FE" />
                    <Text
                      style={
                        createForm.eventDate ? styles.pickerTriggerText : styles.pickerPlaceholderText
                      }
                      numberOfLines={1}
                    >
                      {createForm.eventDate || 'Select Date'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.twoColInputs}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.filterLabel}>Location (Online / Country)</Text>
                  <TouchableOpacity
                    style={styles.pickerTriggerBtn}
                    activeOpacity={0.8}
                    onPress={() => setLocPickerTarget('country')}
                  >
                    <Feather name="map-pin" size={14} color="#6220FE" />
                    <Text
                      style={
                        createForm.country ? styles.pickerTriggerText : styles.pickerPlaceholderText
                      }
                      numberOfLines={1}
                    >
                      {createForm.country || 'Select Country'}
                    </Text>
                    <Feather name="chevron-down" size={14} color="#64748B" />
                  </TouchableOpacity>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.filterLabel}>Mini Investment</Text>
                  <TextInput
                    style={styles.inputField}
                    placeholder="e.g. ₹999 or Free"
                    value={createForm.minInvestment}
                    onChangeText={(t) => setCreateForm((p) => ({ ...p, minInvestment: t }))}
                  />
                </View>
              </View>

              {Boolean(createForm.country && createForm.country !== 'Online') && (
                <>
                  {createForm.country === 'Other' && (
                    <View>
                      <Text style={styles.filterLabel}>Country Name</Text>
                      <TextInput
                        style={styles.inputField}
                        placeholder="Enter country name"
                        value={createForm.customCountry}
                        onChangeText={(t) =>
                          setCreateForm((p) => ({ ...p, customCountry: t }))
                        }
                      />
                    </View>
                  )}
                  <View style={styles.twoColInputs}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.filterLabel}>District</Text>
                      <TouchableOpacity
                        style={styles.pickerTriggerBtn}
                        activeOpacity={0.8}
                        onPress={() => setLocPickerTarget('district')}
                      >
                        <Text
                          style={
                            createForm.district
                              ? styles.pickerTriggerText
                              : styles.pickerPlaceholderText
                          }
                          numberOfLines={1}
                        >
                          {createForm.district || 'Select District'}
                        </Text>
                        <Feather name="chevron-down" size={14} color="#64748B" />
                      </TouchableOpacity>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.filterLabel}>City</Text>
                      <TouchableOpacity
                        style={styles.pickerTriggerBtn}
                        activeOpacity={0.8}
                        onPress={() => setLocPickerTarget('city')}
                      >
                        <Text
                          style={
                            createForm.city
                              ? styles.pickerTriggerText
                              : styles.pickerPlaceholderText
                          }
                          numberOfLines={1}
                        >
                          {createForm.city || 'Select City'}
                        </Text>
                        <Feather name="chevron-down" size={14} color="#64748B" />
                      </TouchableOpacity>
                    </View>
                  </View>
                  {createForm.district === 'Other' && (
                    <View>
                      <Text style={styles.filterLabel}>Other District</Text>
                      <TextInput
                        style={styles.inputField}
                        placeholder="Enter district name"
                        value={createForm.customDistrict}
                        onChangeText={(t) =>
                          setCreateForm((p) => ({ ...p, customDistrict: t }))
                        }
                      />
                    </View>
                  )}
                  {createForm.city === 'Other' && (
                    <View>
                      <Text style={styles.filterLabel}>Other City</Text>
                      <TextInput
                        style={styles.inputField}
                        placeholder="Enter city name"
                        value={createForm.customCity}
                        onChangeText={(t) =>
                          setCreateForm((p) => ({ ...p, customCity: t }))
                        }
                      />
                    </View>
                  )}
                </>
              )}

              <View style={styles.twoColInputs}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.filterLabel}>Pricing</Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TouchableOpacity
                      style={[styles.choiceChip, createForm.isFree && styles.choiceChipActive]}
                      onPress={() => setCreateForm((p) => ({ ...p, isFree: true }))}
                    >
                      <Text style={[styles.choiceText, createForm.isFree && styles.choiceTextActive]}>Free</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.choiceChip, !createForm.isFree && styles.choiceChipActive]}
                      onPress={() => setCreateForm((p) => ({ ...p, isFree: false }))}
                    >
                      <Text style={[styles.choiceText, !createForm.isFree && styles.choiceTextActive]}>Paid</Text>
                    </TouchableOpacity>
                  </View>
                </View>
                {!createForm.isFree && (
                  <View style={{ flex: 1 }}>
                    <Text style={styles.filterLabel}>Fee (₹)</Text>
                    <TextInput
                      style={styles.inputField}
                      keyboardType="numeric"
                      placeholder="2999"
                      value={createForm.priceAmount}
                      onChangeText={(t) => setCreateForm((p) => ({ ...p, priceAmount: t }))}
                    />
                  </View>
                )}
              </View>

              <View>
                <Text style={styles.filterLabel}>WhatsApp Group Link (For Register Now)</Text>
                <TextInput
                  style={styles.inputField}
                  placeholder="https://chat.whatsapp.com/..."
                  autoCapitalize="none"
                  value={createForm.whatsappGroupUrl}
                  onChangeText={(t) => setCreateForm((p) => ({ ...p, whatsappGroupUrl: t }))}
                />
              </View>

              <View style={styles.twoColInputs}>
                <View style={{ flex: 1 }}>
                  <TouchableOpacity
                    style={[styles.choiceChip, { justifyContent: 'center', borderColor: '#6220FE', backgroundColor: '#F5F0FF' }]}
                    disabled={uploadingDoc}
                    onPress={handlePickDocumentFile}
                  >
                    <Text style={[styles.choiceText, { color: '#6220FE' }]}>
                      {uploadingDoc ? 'Uploading...' : createForm.documentName ? `📄 ${createForm.documentName}` : '📄 Upload PDF / Doc'}
                    </Text>
                  </TouchableOpacity>
                </View>
                <View style={{ flex: 1 }}>
                  <TouchableOpacity
                    style={[styles.choiceChip, { justifyContent: 'center' }]}
                    disabled={uploadingCover}
                    onPress={handlePickCoverImage}
                  >
                    <Text style={styles.choiceText}>
                      {uploadingCover ? 'Uploading...' : createForm.imageUrl ? '🖼️ Cover Ready ✓' : '🖼️ Upload Cover'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View>
                <Text style={styles.filterLabel}>Document / PDF Link (Optional)</Text>
                <TextInput
                  style={styles.inputField}
                  placeholder="Or paste PDF / brochure URL..."
                  autoCapitalize="none"
                  value={createForm.documentUrl}
                  onChangeText={(t) => setCreateForm((p) => ({ ...p, documentUrl: t }))}
                />
              </View>

              <View>
                <Text style={styles.filterLabel}>Business Plan</Text>
                <TextInput
                  style={[styles.inputField, { height: 78, textAlignVertical: 'top' }]}
                  multiline
                  placeholder="Describe the business plan and earning structure..."
                  value={createForm.description}
                  onChangeText={(t) => setCreateForm((p) => ({ ...p, description: t }))}
                />
              </View>
            </ScrollView>

            <TouchableOpacity
              style={[styles.applySheetBtn, creating && { opacity: 0.7 }]}
              disabled={creating}
              onPress={handleCreateOpp}
            >
              <Text style={styles.applySheetBtnText}>
                {creating ? 'Saving...' : editingOppId ? 'Save Changes' : 'Publish Opportunity'}
              </Text>
            </TouchableOpacity>

            {Boolean(datePickerTarget) && (
              <View style={styles.subPickerOverlay}>
                <View style={styles.subPickerCard}>
                  <View style={styles.subPickerHead}>
                    <Text style={styles.sheetHeading}>
                      {datePickerTarget === 'startDate' ? 'Select Start Date' : 'Select Upcoming Date'}
                    </Text>
                    <TouchableOpacity onPress={() => setDatePickerTarget(null)}>
                      <Feather name="x" size={20} color="#232356" />
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.filterLabel}>Year</Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 6, paddingBottom: 6 }}
                  >
                    {DATE_YEAR_OPTIONS.map((yr) => {
                      const active = dateDraft.year === yr;
                      return (
                        <TouchableOpacity
                          key={yr}
                          style={[styles.choiceChip, active && styles.choiceChipActive]}
                          onPress={() => setDateDraft((d) => ({ ...d, year: yr }))}
                        >
                          <Text style={[styles.choiceText, active && styles.choiceTextActive]}>{yr}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>

                  <Text style={styles.filterLabel}>Month</Text>
                  <View style={styles.pillWrap}>
                    {MONTH_NAMES.map((mon, idx) => {
                      const active = dateDraft.monthIdx === idx;
                      return (
                        <TouchableOpacity
                          key={mon}
                          style={[styles.choiceChip, active && styles.choiceChipActive]}
                          onPress={() => setDateDraft((d) => ({ ...d, monthIdx: idx }))}
                        >
                          <Text style={[styles.choiceText, active && styles.choiceTextActive]}>{mon}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <Text style={styles.filterLabel}>Day</Text>
                  <ScrollView style={{ maxHeight: 165 }} showsVerticalScrollIndicator={false}>
                    <View style={styles.dayGrid}>
                      {Array.from(
                        {
                          length: new Date(
                            Number(dateDraft.year),
                            dateDraft.monthIdx + 1,
                            0
                          ).getDate(),
                        },
                        (_, i) => i + 1
                      ).map((dayNum) => {
                        const active = dateDraft.day === dayNum;
                        return (
                          <TouchableOpacity
                            key={dayNum}
                            style={[styles.dayChip, active && styles.dayChipActive]}
                            onPress={() => setDateDraft((d) => ({ ...d, day: dayNum }))}
                          >
                            <Text style={[styles.choiceText, active && styles.choiceTextActive]}>
                              {dayNum}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </ScrollView>

                  <View style={[styles.twoColInputs, { marginTop: 8 }]}>
                    <TouchableOpacity
                      style={[styles.choiceChip, { flex: 1, alignItems: 'center', paddingVertical: 10 }]}
                      onPress={() => {
                        setCreateForm((p) => ({ ...p, [datePickerTarget]: '' }));
                        setDatePickerTarget(null);
                      }}
                    >
                      <Text style={styles.choiceText}>Clear</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.applySheetBtn, { flex: 1.6, marginTop: 0 }]}
                      onPress={() => {
                        const formatted = formatDateParts(
                          dateDraft.day,
                          dateDraft.monthIdx,
                          dateDraft.year
                        );
                        setCreateForm((p) => ({ ...p, [datePickerTarget]: formatted }));
                        setDatePickerTarget(null);
                      }}
                    >
                      <Text style={styles.applySheetBtnText}>
                        Set {formatDateParts(dateDraft.day, dateDraft.monthIdx, dateDraft.year)}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            )}

            {Boolean(locPickerTarget) && (
              <View style={styles.subPickerOverlay}>
                <View style={styles.subPickerCard}>
                  <View style={styles.subPickerHead}>
                    <Text style={styles.sheetHeading}>
                      {locPickerTarget === 'country'
                        ? 'Select Country or Online'
                        : locPickerTarget === 'district'
                        ? 'Select District'
                        : 'Select City'}
                    </Text>
                    <TouchableOpacity onPress={() => setLocPickerTarget(null)}>
                      <Feather name="x" size={20} color="#232356" />
                    </TouchableOpacity>
                  </View>
                  <ScrollView style={{ maxHeight: 300 }} showsVerticalScrollIndicator={false}>
                    {(locPickerTarget === 'country'
                      ? ['Online', ...COUNTRY_OPTIONS]
                      : locPickerTarget === 'district'
                      ? getDistrictOptions(createForm.country)
                      : getCityOptions(createForm.country, createForm.district)
                    ).map((opt) => {
                      const active = createForm[locPickerTarget] === opt;
                      return (
                        <TouchableOpacity
                          key={opt}
                          style={[styles.subPickerItem, active && styles.subPickerItemActive]}
                          onPress={() => {
                            if (locPickerTarget === 'country') {
                              setCreateForm((p) => ({
                                ...p,
                                country: opt,
                                customCountry: opt === 'Other' ? p.customCountry : '',
                                district: '',
                                customDistrict: '',
                                city: '',
                                customCity: '',
                              }));
                            } else if (locPickerTarget === 'district') {
                              setCreateForm((p) => ({
                                ...p,
                                district: opt,
                                customDistrict: opt === 'Other' ? p.customDistrict : '',
                                city: '',
                                customCity: '',
                              }));
                            } else {
                              setCreateForm((p) => ({
                                ...p,
                                city: opt,
                                customCity: opt === 'Other' ? p.customCity : '',
                              }));
                            }
                            setLocPickerTarget(null);
                          }}
                        >
                          <Text
                            style={[
                              styles.subPickerItemText,
                              active && styles.subPickerItemTextActive,
                            ]}
                          >
                            {opt}
                          </Text>
                          {active && <Feather name="check" size={16} color="#6220FE" />}
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#6220FE',
  },
  listContent: {
    paddingBottom: 28,
    backgroundColor: '#FFFFFF',
  },
  columnWrap: {
    paddingHorizontal: 12,
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  heroBanner: {
    paddingHorizontal: 14,
    paddingTop: 18,
    paddingBottom: 32,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  heroCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.4)',
  },
  heroTextCol: {
    flex: 1,
  },
  heroTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  heroSubtitle: {
    fontSize: 11.5,
    lineHeight: 15,
    color: '#E2D7FD',
    marginTop: 2,
  },
  heroPostBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    paddingHorizontal: 10,
    height: 30,
    borderRadius: 8,
  },
  heroPostBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  sheetTop: {
    marginTop: -18,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 14,
    paddingBottom: 10,
    gap: 10,
  },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 12,
    paddingRight: 12,
    gap: 8,
  },
  catScrollContent: {
    gap: 7,
    paddingRight: 4,
  },
  catPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    height: 32,
    borderRadius: 7,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DDD8EA',
  },
  catPillActive: {
    backgroundColor: '#0284C7',
    borderColor: '#0284C7',
  },
  catLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#232356',
  },
  catLabelActive: {
    color: '#FFFFFF',
  },
  catCountPill: {
    backgroundColor: '#EEF2FA',
    paddingHorizontal: 6,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catCountPillActive: {
    backgroundColor: '#FFFFFF',
  },
  catCountText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#232356',
  },
  catCountTextActive: {
    color: '#6220FE',
  },
  filterIconBtn: {
    width: 34,
    height: 32,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#DDD8EA',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchSortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 8,
  },
  searchBox: {
    flex: 1,
    height: 35,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#D5D9E8',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    gap: 6,
  },
  searchInput: {
    flex: 1,
    fontSize: 12,
    color: '#232356',
    paddingVertical: 0,
  },
  sortDropdownBtn: {
    height: 35,
    paddingHorizontal: 9,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#D5D9E8',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: 145,
  },
  sortBtnLabel: {
    fontSize: 11,
    color: '#64748B',
  },
  sortBtnVal: {
    fontWeight: '700',
    color: '#232356',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.25)',
    overflow: 'hidden',
    elevation: 4,
    shadowColor: '#0284C7',
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  cardList: {
    marginHorizontal: 12,
    marginBottom: 10,
  },
  coverWrap: {
    width: '100%',
    height: 82,
    backgroundColor: '#1E1B4B',
    position: 'relative',
  },
  coverWrapList: {
    height: 118,
  },
  coverImg: {
    width: '100%',
    height: '100%',
  },
  categoryBadgePill: {
    position: 'absolute',
    top: 6,
    left: 6,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 4,
  },
  categoryBadgeText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  statusBadgePill: {
    position: 'absolute',
    top: 6,
    right: 6,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 4,
  },
  statusBadgeText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  cardBody: {
    padding: 8,
    gap: 5,
    flex: 1,
  },
  cardTitle: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 17,
    color: '#232356',
  },
  cardDesc: {
    fontSize: 10.5,
    lineHeight: 14,
    color: '#4B5563',
    minHeight: 28,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    paddingBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F8',
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  metaText: {
    fontSize: 9.5,
    fontWeight: '500',
    color: '#334155',
  },
  metaPrice: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#232356',
  },
  metaPriceFree: {
    color: '#16A34A',
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 5,
    marginTop: 'auto',
    paddingTop: 2,
  },
  hostWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minWidth: 0,
  },
  hostAvatar: {
    width: 22,
    height: 22,
    borderRadius: 11,
  },
  hostTextCol: {
    flex: 1,
    minWidth: 0,
  },
  hostName: {
    fontSize: 10,
    fontWeight: '700',
    color: '#232356',
  },
  hostHandle: {
    fontSize: 8.5,
    color: '#64748B',
  },
  viewBtn: {
    paddingHorizontal: 10,
    height: 26,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewBtnText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  emptyBox: {
    margin: 20,
    padding: 28,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderStyle: 'dashed',
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#232356',
  },
  emptyDesc: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
  },
  emptyResetBtn: {
    marginTop: 8,
    backgroundColor: '#6220FE',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  emptyResetText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 12.5,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 10, 42, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  sortModalCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    gap: 8,
  },
  sheetHeading: {
    fontSize: 16,
    fontWeight: '700',
    color: '#232356',
  },
  sortOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  sortOptionRowActive: {
    backgroundColor: '#F3EEFF',
  },
  sortOptionText: {
    fontSize: 13.5,
    color: '#334155',
    fontWeight: '500',
  },
  sortOptionTextActive: {
    color: '#6220FE',
    fontWeight: '700',
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 10, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  filterSheet: {
    maxHeight: '88%',
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 18,
    gap: 12,
  },
  filterSheetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sheetHeadRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  clearLink: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#6220FE',
  },
  filterLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#232356',
    marginBottom: 6,
  },
  pillWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  choiceChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#D5D9E8',
    backgroundColor: '#FFFFFF',
  },
  choiceChipActive: {
    backgroundColor: '#6220FE',
    borderColor: '#6220FE',
  },
  choiceText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#232356',
  },
  choiceTextActive: {
    color: '#FFFFFF',
  },
  popTag: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 6,
  },
  popTagActive: {
    borderWidth: 2,
    borderColor: '#232356',
  },
  popTagText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  topRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 8,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#EAE9F4',
    backgroundColor: '#FAFBFD',
  },
  topThumb: {
    width: 38,
    height: 38,
    borderRadius: 7,
  },
  topRowTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#232356',
  },
  topRowSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  applySheetBtn: {
    backgroundColor: '#6220FE',
    borderRadius: 10,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applySheetBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  detailSheet: {
    maxHeight: '90%',
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: 'hidden',
  },
  detailHero: {
    width: '100%',
    height: 170,
    position: 'relative',
    backgroundColor: '#1E1B4B',
  },
  detailCover: {
    width: '100%',
    height: '100%',
  },
  detailCloseBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(15,10,42,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailBody: {
    paddingHorizontal: 18,
    paddingTop: 14,
  },
  detailCatPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 5,
  },
  detailTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#232356',
    lineHeight: 24,
  },
  detailDesc: {
    fontSize: 13,
    lineHeight: 19,
    color: '#475569',
  },
  detailStatsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    backgroundColor: '#F5FAFF',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.25)',
    borderRadius: 14,
    padding: 12,
  },
  detailStatBox: {
    width: '47%',
  },
  detailStatLbl: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
  },
  detailStatVal: {
    fontSize: 13,
    fontWeight: '700',
    color: '#232356',
    marginTop: 2,
  },
  hlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  hlText: {
    fontSize: 12.5,
    color: '#334155',
    flex: 1,
  },
  detailHostBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#F6F4FF',
    borderWidth: 1,
    borderColor: '#E4DCFF',
  },
  detailHostAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  detailHostName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#232356',
  },
  detailHostHandle: {
    fontSize: 11.5,
    color: '#64748B',
  },
  detailFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    backgroundColor: '#FFFFFF',
  },
  detailInterestBtn: {
    height: 42,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailInterestText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  detailShareBtn: {
    width: 44,
    height: 42,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#D5D9E8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputField: {
    borderWidth: 1,
    borderColor: '#D5D9E8',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: '#232356',
    backgroundColor: '#FFFFFF',
  },
  twoColInputs: {
    flexDirection: 'row',
    gap: 10,
  },
  detailFullScreen: {
    flex: 1,
    backgroundColor: '#F5FDFF',
  },
  detailTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#EAE9F4',
  },
  detailBackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  detailBackText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#232356',
  },
  detailMiniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    height: 30,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#D9DCEB',
    backgroundColor: '#FFFFFF',
  },
  detailMiniText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#232356',
  },
  detailHeroCard: {
    borderRadius: 10,
    padding: 13,
    gap: 10,
  },
  detailThumbWrap: {
    width: 96,
    height: 88,
    borderRadius: 8,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  detailThumbBadge: {
    position: 'absolute',
    top: 4,
    left: 4,
    backgroundColor: '#4F24FF',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 3,
  },
  detailHeroTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  detailOrgPill: {
    backgroundColor: '#541C98',
    borderWidth: 0.5,
    borderColor: 'rgba(255,255,255,0.8)',
    borderRadius: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    alignSelf: 'flex-start',
  },
  detailOrgText: {
    fontSize: 9.5,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  detailHeroMeta: {
    fontSize: 11,
    color: '#E0F2FE',
    fontWeight: '500',
  },
  detailTagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  detailTagChip: {
    backgroundColor: 'rgba(96, 98, 164, 0.85)',
    borderWidth: 1,
    borderColor: '#CCC7D9',
    borderRadius: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  detailTagChipText: {
    fontSize: 10.5,
    color: '#FFFFFF',
    fontWeight: '600',
  },
  detailTabPill: {
    paddingHorizontal: 14,
    height: 32,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#D5D9E8',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailTabPillActive: {
    backgroundColor: '#6220FE',
    borderColor: '#6220FE',
  },
  detailTabText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#232356',
  },
  detailTabTextActive: {
    color: '#FFFFFF',
  },
  detailCardBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D9D9D9',
    padding: 13,
    gap: 10,
  },
  detailSectionTitle: {
    fontSize: 16.5,
    fontWeight: '700',
    color: '#232356',
  },
  detailFeatureTile: {
    width: 86,
    height: 76,
    backgroundColor: '#F1F3FF',
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
    gap: 5,
  },
  detailFeatureLbl: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#232356',
    textAlign: 'center',
  },
  detailQuoteBox: {
    borderRadius: 9,
    padding: 12,
    borderWidth: 1,
    borderColor: '#C6EFE5',
  },
  detailQuoteText: {
    fontSize: 12,
    fontStyle: 'italic',
    fontWeight: '600',
    color: '#232356',
  },
  pickerTriggerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#D5D9E8',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    backgroundColor: '#FFFFFF',
  },
  pickerTriggerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
    color: '#232356',
  },
  pickerPlaceholderText: {
    flex: 1,
    fontSize: 13,
    color: '#94A3B8',
  },
  subPickerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 10, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
    zIndex: 50,
  },
  subPickerCard: {
    width: '100%',
    maxHeight: '90%',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    gap: 8,
  },
  subPickerHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  subPickerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    borderRadius: 6,
  },
  subPickerItemActive: {
    backgroundColor: '#F5F3FF',
  },
  subPickerItemText: {
    fontSize: 14,
    color: '#232356',
    fontWeight: '500',
  },
  subPickerItemTextActive: {
    color: '#6220FE',
    fontWeight: '700',
  },
  dayGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingVertical: 4,
  },
  dayChip: {
    width: 38,
    height: 34,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#D5D9E8',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayChipActive: {
    backgroundColor: '#6220FE',
    borderColor: '#6220FE',
  },
});
