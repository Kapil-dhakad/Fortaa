import React, { useState, useEffect, useMemo, useCallback } from 'react';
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
  Share,
  ActivityIndicator,
  RefreshControl,
  Dimensions,
  Platform,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import UserHeader from '../components/UserHeader';
import ServiceChatModal from '../components/ServiceChatModal';
import {
  getServiceProvidersApi,
  getServiceProviderDetailApi,
  registerServiceProviderApi,
  createServiceOfferingApi,
  toggleFollowServiceProviderApi,
  bookServiceOfferingApi,
  getServiceConversationsApi,
} from '../services/api';
import { processMobilePayment, parsePriceToInr, fetchMobileCheckoutEnabled } from '../services/payment';

function showNotice(title, message) {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.alert === 'function') {
    window.alert(message ? `${title}\n\n${message}` : title);
  } else {
    Alert.alert(title, message);
  }
}

const { width } = Dimensions.get('window');
const CARD_WIDTH = (width - 24 - 10) / 2;

const SERVICE_CATEGORIES = [
  { id: 'All', label: 'All', icon: 'grid', bg: '#6220FE' },
  { id: 'Health & Wellness', label: 'Health', icon: 'heart', bg: '#EC4899' },
  { id: 'Business Services', label: 'Business', icon: 'briefcase', bg: '#3B82F6' },
  { id: 'IT & Digital', label: 'IT & Digital', icon: 'monitor', bg: '#6366F1' },
  { id: 'Education', label: 'Education', icon: 'book-open', bg: '#0EA5E9' },
  { id: 'Home Services', label: 'Home', icon: 'home', bg: '#F59E0B' },
  { id: 'Lifestyle & Personal Care', label: 'Lifestyle', icon: 'smile', bg: '#9333EA' },
  { id: 'Other Services', label: 'Other', icon: 'shopping-bag', bg: '#2563EB' },
];

function formatCompact(n) {
  const num = Number(n) || 0;
  if (num >= 1000) return `${(num / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(num);
}

export default function ServicesScreen({
  user,
  onNavigateToMessages,
  onNavigateToProfile,
  onNavigateToSettings,
  onLogout,
  onBack,
}) {
  const currentUserId = user?.id || user?._id || null;

  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [activeCategory, setActiveCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('Most Popular');

  // Provider Profile Modal State
  const [selectedProv, setSelectedProv] = useState(null);
  const [provServices, setProvServices] = useState([]);
  const [provReviews, setProvReviews] = useState([]);
  const [provTab, setProvTab] = useState('About');

  // Booking Modal State
  const [bookingItem, setBookingItem] = useState(null);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingForm, setBookingForm] = useState({
    customerName: user?.name || '',
    customerPhone: user?.mobileNumber || '',
    preferredDate: '',
    notes: '',
  });

  // Become Provider Modal State
  const [createProvOpen, setCreateProvOpen] = useState(false);
  const [creatingProv, setCreatingProv] = useState(false);
  const [provForm, setProvForm] = useState({
    name: user?.name || '',
    specialization: '',
    category: 'Business Services',
    location: '',
    phone: user?.mobileNumber || '',
    email: user?.email || '',
    services: [{ title: '', price: '' }],
    bio: '',
  });

  // Add Service Offering Modal State
  const [addServiceOpen, setAddServiceOpen] = useState(false);
  const [addingService, setAddingService] = useState(false);
  const [serviceForm, setServiceForm] = useState({
    title: '',
    price: '₹2,999',
    priceUnit: '/Project',
    description: '',
    deliveryDays: '5–7 Days',
  });

  // Dedicated Service Section Chat State
  const [serviceChatOpen, setServiceChatOpen] = useState(false);
  const [chatProvider, setChatProvider] = useState(null);
  const [serviceChatUnread, setServiceChatUnread] = useState(0);
  const [checkoutEnabled, setCheckoutEnabled] = useState(false);

  useEffect(() => {
    fetchMobileCheckoutEnabled().then(setCheckoutEnabled);
  }, []);

  const openServiceChatForProvider = (prov = null) => {
    if (!currentUserId) {
      showNotice('Sign In Required', 'Please sign in to chat with service providers.');
      return;
    }
    setSelectedProv(null);
    setChatProvider(prov);
    setServiceChatOpen(true);
  };

  const loadProviders = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const data = await getServiceProvidersApi(currentUserId);
      setProviders(Array.isArray(data.providers) ? data.providers : []);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [currentUserId]);

  useEffect(() => {
    loadProviders(false);
    if (currentUserId) {
      getServiceConversationsApi(currentUserId)
        .then((res) => setServiceChatUnread(res.unreadTotal || 0))
        .catch(() => {});
    }
  }, [loadProviders, currentUserId]);

  const filteredProviders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = providers.filter((p) => {
      if (activeCategory !== 'All' && String(p.category || '').toLowerCase() !== activeCategory.toLowerCase()) {
        return false;
      }
      if (q) {
        const hay = `${p.name || ''} ${p.specialization || ''} ${p.category || ''} ${p.location || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'Highest Rated') return Number(b.rating) - Number(a.rating);
      if (sortBy === 'Most Reviewed') return Number(b.reviews_count) - Number(a.reviews_count);
      return Number(b.followers_count) - Number(a.followers_count);
    });
  }, [providers, activeCategory, searchQuery, sortBy]);

  const handleOpenProvider = async (prov) => {
    setSelectedProv(prov);
    setProvTab('About');
    try {
      const detail = await getServiceProviderDetailApi(prov.id, currentUserId);
      if (detail?.provider) setSelectedProv(detail.provider);
      setProvServices(detail?.services || []);
      setProvReviews(detail?.reviews || []);
    } catch {
      setProvServices([]);
      setProvReviews([]);
    }
  };

  const handleToggleFollow = async (prov) => {
    try {
      const res = await toggleFollowServiceProviderApi(prov.id, currentUserId);
      setProviders((prev) =>
        prev.map((it) =>
          Number(it.id) === Number(prov.id)
            ? { ...it, is_following: res.following, followers_count: res.followers_count }
            : it
        )
      );
      setSelectedProv((prev) =>
        prev && Number(prev.id) === Number(prov.id)
          ? { ...prev, is_following: res.following, followers_count: res.followers_count }
          : prev
      );
    } catch (err) {
      showNotice('Error', err?.message || 'Could not update follow status.');
    }
  };

  const handleBookConfirm = async () => {
    if (!bookingItem || !bookingForm.customerName.trim()) {
      showNotice('Missing Details', 'Please enter your name.');
      return;
    }
    setBookingBusy(true);
    try {
      const payload = {
        providerId: selectedProv.id,
        offeringId: bookingItem.id,
        serviceTitle: bookingItem.title,
        userId: currentUserId,
        quotedPrice: bookingItem.price || '',
        customerEmail: user?.email || '',
        ...bookingForm,
      };
      const outcome = await processMobilePayment({
        orderPayload: { entityType: 'service_booking', ...payload },
        onDirectFree: () => bookServiceOfferingApi(payload),
      });
      if (outcome.cancelled) {
        showNotice('Payment Cancelled', 'Your booking was not placed.');
        return;
      }
      setBookingItem(null);
      showNotice(
        outcome.mode === 'razorpay' ? 'Payment Verified 🎉' : 'Booking Confirmed 🎉',
        outcome.mode === 'razorpay'
          ? `Paid & booked "${bookingItem.title}" with ${selectedProv.name}.`
          : `Requested "${bookingItem.title}" with ${selectedProv.name}.`
      );
    } catch (err) {
      showNotice('Error', err.message || 'Could not confirm booking.');
    } finally {
      setBookingBusy(false);
    }
  };

  const handleRegisterProv = async () => {
    if (!provForm.name.trim() || !provForm.specialization.trim()) {
      showNotice('Missing Fields', 'Name and Specialization are required.');
      return;
    }
    setCreatingProv(true);
    try {
      const cleanedServices = (provForm.services || [])
        .map((s) => ({
          title: String(s?.title || '').trim(),
          price: String(s?.price || '').trim(),
        }))
        .filter((s) => s.title.length > 0);
      const created = await registerServiceProviderApi({
        ...provForm,
        services: cleanedServices,
        startingServiceTitle: cleanedServices[0]?.title || '',
        startingServicePrice: cleanedServices[0]?.price || '',
        userId: currentUserId,
        avatarUrl: user?.avatarUrl || undefined,
      });
      setProviders((prev) => [created, ...prev]);
      setCreateProvOpen(false);
      setProvForm({
        name: user?.name || '',
        specialization: '',
        category: 'Business Services',
        location: '',
        phone: user?.mobileNumber || '',
        email: user?.email || '',
        services: [{ title: '', price: '' }],
        bio: '',
      });
      showNotice('Success 🎉', 'Your Service Provider profile is live!');
    } catch (err) {
      showNotice('Error', err.message || 'Could not register.');
    } finally {
      setCreatingProv(false);
    }
  };

  const handleAddServiceOffering = async () => {
    if (!selectedProv?.id || !serviceForm.title.trim() || !serviceForm.price.trim()) {
      showNotice('Missing Fields', 'Please enter Service Title and Price.');
      return;
    }
    setAddingService(true);
    try {
      const created = await createServiceOfferingApi(selectedProv.id, {
        title: serviceForm.title.trim(),
        price: serviceForm.price.trim(),
        priceUnit: serviceForm.priceUnit || '/Project',
        description: serviceForm.description.trim(),
        deliveryDays: serviceForm.deliveryDays || '5–7 Days',
        userId: currentUserId,
      });
      setProvServices((prev) => [...prev, created]);
      setAddServiceOpen(false);
      setServiceForm({
        title: '',
        price: '₹2,999',
        priceUnit: '/Project',
        description: '',
        deliveryDays: '5–7 Days',
      });
      showNotice('Service Added 🎉', `"${created.title}" is now listed on your profile.`);
    } catch (err) {
      showNotice('Error', err.message || 'Could not add service.');
    } finally {
      setAddingService(false);
    }
  };

  const renderListHeader = () => (
    <View style={{ gap: 10 }}>
      {/* Hero Banner */}
      <LinearGradient colors={['#2E0362', '#5B24FF', '#8B17F8']} style={styles.heroCard}>
        <View style={styles.heroTopRow}>
          {onBack && (
            <TouchableOpacity onPress={onBack} style={styles.backIconPill}>
              <Feather name="arrow-left" size={16} color="#FFFFFF" />
            </TouchableOpacity>
          )}
          <View style={styles.heroBadgePill}>
            <Feather name="briefcase" size={11} color="#FFFFFF" />
            <Text style={styles.heroBadgeText}>Services Marketplace</Text>
          </View>
        </View>
        <Text style={styles.heroTitle}>Find the Best Service Providers</Text>
        <Text style={styles.heroSub}>
          Connect with verified professionals, grow your network and explore opportunities on FORTAA.
        </Text>
        <View style={[styles.heroBtnRow, { flexWrap: 'wrap' }]}>
          <TouchableOpacity
            style={styles.heroPrimaryBtn}
            onPress={() => setCreateProvOpen(true)}
          >
            <Feather name="plus" size={13} color="#6220FE" />
            <Text style={styles.heroPrimaryBtnText}>Become a Provider</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.heroOutlineBtn}
            onPress={() => openServiceChatForProvider(null)}
          >
            <Text style={styles.heroOutlineBtnText}>
              Service Chats{serviceChatUnread > 0 ? ` (${serviceChatUnread})` : ''}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.heroOutlineBtn}
            onPress={() =>
              setSortBy((prev) => (prev === 'Most Popular' ? 'Highest Rated' : 'Most Popular'))
            }
          >
            <Text style={styles.heroOutlineBtnText}>Sort: {sortBy}</Text>
          </TouchableOpacity>
        </View>
      </LinearGradient>

      {/* Horizontal Category Pills */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 12, gap: 7 }}
      >
        {SERVICE_CATEGORIES.map((cat) => {
          const active = activeCategory === cat.id;
          return (
            <TouchableOpacity
              key={cat.id}
              style={[styles.catChip, active && styles.catChipActive]}
              onPress={() => setActiveCategory(cat.id)}
            >
              <View style={[styles.catIconDot, { backgroundColor: active ? 'rgba(255,255,255,0.25)' : cat.bg }]}>
                <Feather name={cat.icon} size={11} color="#FFFFFF" />
              </View>
              <Text style={[styles.catChipText, active && styles.catChipTextActive]}>{cat.label}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Search Bar */}
      <View style={styles.searchWrap}>
        <Feather name="search" size={15} color="#8892AC" />
        <TextInput
          style={styles.searchInput}
          placeholder="Search for service providers..."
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
    </View>
  );

  const renderProviderCard = ({ item }) => (
    <TouchableOpacity
      activeOpacity={0.9}
      style={[styles.card, { width: CARD_WIDTH }]}
      onPress={() => handleOpenProvider(item)}
    >
      <View style={styles.photoWrap}>
        <Image source={{ uri: item.avatar_url }} style={styles.photoImg} />
        {item.is_featured && (
          <View style={styles.featBadge}>
            <Text style={styles.featBadgeText}>★ Featured</Text>
          </View>
        )}
        {item.is_verified && (
          <View style={styles.photoVerifiedBadge}>
            <Text style={styles.photoVerifiedText}>✓</Text>
          </View>
        )}
      </View>

      <View style={styles.cardBody}>
        <Text style={styles.cardName} numberOfLines={1}>
          {item.name}
        </Text>
        <Text style={styles.cardSpec} numberOfLines={1}>
          {item.specialization}
        </Text>
        <Text style={styles.cardStat} numberOfLines={1}>
          ⭐ {Number(item.rating || 0).toFixed(1)} ({formatCompact(item.reviews_count || 0)} Reviews)
        </Text>
        <Text style={styles.cardStat} numberOfLines={1}>
          👥 {formatCompact(item.followers_count || 0)} Followers
        </Text>

        <View style={styles.cardBtnRow}>
          <TouchableOpacity
            style={[styles.followBtn, item.is_following && styles.followBtnActive]}
            onPress={() => handleToggleFollow(item)}
          >
            <Text style={styles.followBtnText}>{item.is_following ? 'Following' : 'Follow'}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.msgBtn}
            onPress={() => openServiceChatForProvider(item)}
          >
            <Text style={styles.msgBtnText}>Message</Text>
          </TouchableOpacity>
        </View>
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <UserHeader
        user={user}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onNavigateToMessages={onNavigateToMessages}
        onNavigateToProfile={onNavigateToProfile}
        onNavigateToSettings={onNavigateToSettings}
        onLogout={onLogout}
      />

      {loading ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator size="large" color="#6220FE" />
          <Text style={styles.loadingText}>Loading Service Providers...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredProviders}
          keyExtractor={(item) => String(item.id)}
          numColumns={2}
          columnWrapperStyle={styles.colWrap}
          contentContainerStyle={{ paddingBottom: 28, paddingTop: 10, gap: 10 }}
          ListHeaderComponent={renderListHeader}
          renderItem={renderProviderCard}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => loadProviders(true)} colors={['#6220FE']} />
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Feather name="briefcase" size={32} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No Service Providers Found</Text>
              <Text style={styles.emptyDesc}>
                Be the first to register a service provider profile or reset your search filters.
              </Text>
              <TouchableOpacity
                style={styles.bookNowBtn}
                onPress={() => {
                  setActiveCategory('All');
                  setSearchQuery('');
                  setCreateProvOpen(true);
                }}
              >
                <Text style={styles.bookNowText}>+ Become a Provider</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}

      {/* PROVIDER PROFILE FULL MODAL */}
      <Modal visible={Boolean(selectedProv)} animationType="slide" onRequestClose={() => setSelectedProv(null)}>
        {selectedProv && (
          <View style={styles.provFull}>
            <View style={styles.provTopBar}>
              <TouchableOpacity style={styles.rowGap6} onPress={() => setSelectedProv(null)}>
                <Feather name="arrow-left" size={18} color="#232356" />
                <Text style={styles.provTopTitle}>Services › Provider Profile</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => Share.share({ message: `Check out ${selectedProv.name} (${selectedProv.specialization}) on FORTAA!` })}
              >
                <Feather name="share-2" size={18} color="#6220FE" />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={{ paddingBottom: 28 }}>
              <LinearGradient colors={['#2E0362', '#6220FE', '#8B5CF6']} style={styles.provCover} />
              <View style={styles.provProfileCard}>
                <Image source={{ uri: selectedProv.avatar_url }} style={styles.provAvatar} />
                <Text style={styles.provName}>
                  {selectedProv.name}
                  {selectedProv.is_verified ? ' ✓' : ''}
                </Text>
                {Number(selectedProv.reviews_count || 0) > 0 && Number(selectedProv.rating || 0) >= 4.5 && (
                  <View style={styles.topRatedPill}>
                    <Text style={styles.topRatedText}>👑 Top Rated Provider</Text>
                  </View>
                )}
                <Text style={styles.provSpec}>{selectedProv.specialization}</Text>
                <Text style={styles.provMeta}>
                  ⭐ {Number(selectedProv.rating || 0).toFixed(1)} ({formatCompact(selectedProv.reviews_count || 0)} Reviews) • 👥 {formatCompact(selectedProv.followers_count || 0)} Followers
                  {selectedProv.location ? ` • 📍 ${selectedProv.location}` : ''}
                </Text>
                {!!selectedProv.bio && <Text style={styles.provBio}>{selectedProv.bio}</Text>}

                <View style={styles.provActionRow}>
                  <TouchableOpacity
                    style={[styles.followBtn, { flex: 1, height: 38 }, selectedProv.is_following && styles.followBtnActive]}
                    onPress={() => handleToggleFollow(selectedProv)}
                  >
                    <Text style={styles.followBtnText}>
                      {selectedProv.is_following ? 'Following ✓' : 'Follow'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.msgBtn, { flex: 1, height: 38 }]}
                    onPress={() => openServiceChatForProvider(selectedProv)}
                  >
                    <Text style={styles.msgBtnText}>Message</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.msgBtn, { flex: 1, height: 38 }]}
                    onPress={() => {
                      if (provServices[0]) setBookingItem(provServices[0]);
                      else showNotice('Contact Info', `${selectedProv.phone || 'Not provided'}\n${selectedProv.email || 'Not provided'}`);
                    }}
                  >
                    <Text style={styles.msgBtnText}>Book</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Profile Sub-Tabs */}
              <View style={styles.subTabsRow}>
                {['About', 'Services', 'Reviews'].map((tb) => (
                  <TouchableOpacity
                    key={tb}
                    style={[styles.subTabBtn, provTab === tb && styles.subTabBtnActive]}
                    onPress={() => setProvTab(tb)}
                  >
                    <Text style={[styles.subTabText, provTab === tb && styles.subTabTextActive]}>{tb}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {provTab === 'Services' && (
                <View style={styles.secPad}>
                  <View style={styles.sheetHead}>
                    <Text style={styles.secTitle}>Our Services</Text>
                    {(!selectedProv.user_id ||
                      (currentUserId && Number(selectedProv.user_id) === Number(currentUserId))) && (
                      <TouchableOpacity style={styles.bookNowBtn} onPress={() => setAddServiceOpen(true)}>
                        <Text style={styles.bookNowText}>+ Add Service</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  <View style={{ gap: 10 }}>
                    {provServices.length === 0 ? (
                      <Text style={styles.offDesc}>
                        No services listed yet. Contact {selectedProv.name} directly or add a service package.
                      </Text>
                    ) : (
                      provServices.map((srv) => (
                        <View key={srv.id} style={styles.offeringBox}>
                          <View style={{ flex: 1, gap: 3 }}>
                            <Text style={styles.offTitle}>{srv.title}</Text>
                            {!!srv.description && <Text style={styles.offDesc}>{srv.description}</Text>}
                            <Text style={styles.offPrice}>
                              {srv.price} <Text style={{ color: '#64748B', fontWeight: '500' }}>{srv.price_unit}</Text>
                            </Text>
                          </View>
                          <TouchableOpacity style={styles.bookNowBtn} onPress={() => setBookingItem(srv)}>
                            <Text style={styles.bookNowText}>Book Now →</Text>
                          </TouchableOpacity>
                        </View>
                      ))
                    )}
                  </View>
                </View>
              )}

              {provTab === 'About' && (
                <View style={styles.secPad}>
                  <Text style={styles.secTitle}>About &amp; Contact</Text>
                  <Text style={styles.offDesc}>{selectedProv.bio || 'No bio provided yet.'}</Text>
                  {!!selectedProv.phone && <Text style={styles.offPrice}>📞 {selectedProv.phone}</Text>}
                  {!!selectedProv.email && <Text style={styles.offPrice}>✉️ {selectedProv.email}</Text>}
                  {!!selectedProv.location && <Text style={styles.offPrice}>📍 {selectedProv.location}</Text>}
                </View>
              )}

              {provTab === 'Reviews' && (
                <View style={styles.secPad}>
                  <Text style={styles.secTitle}>Trusted Reviews</Text>
                  {provReviews.length === 0 ? (
                    <Text style={styles.offDesc}>No reviews yet.</Text>
                  ) : (
                    provReviews.map((r) => (
                      <View key={r.id} style={styles.offeringBox}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.offTitle}>
                            {r.reviewer_name} · {'★'.repeat(r.rating || 5)}
                          </Text>
                          <Text style={styles.offDesc}>{r.comment}</Text>
                        </View>
                      </View>
                    ))
                  )}
                </View>
              )}
            </ScrollView>

            {/* BOOK SERVICE OVERLAY (inside Provider Modal so iOS/Android always renders cleanly) */}
            {Boolean(bookingItem) && (
              <View style={styles.inlineSheetBackdrop}>
                <View style={styles.sheetCard}>
                  <View style={styles.sheetHead}>
                    <Text style={styles.secTitle}>Book: {bookingItem?.title}</Text>
                    <TouchableOpacity onPress={() => setBookingItem(null)}>
                      <Feather name="x" size={20} color="#232356" />
                    </TouchableOpacity>
                  </View>
                  <TextInput
                    style={styles.input}
                    placeholder="Your Name *"
                    value={bookingForm.customerName}
                    onChangeText={(t) => setBookingForm((p) => ({ ...p, customerName: t }))}
                  />
                  <TextInput
                    style={styles.input}
                    placeholder="Phone Number"
                    value={bookingForm.customerPhone}
                    onChangeText={(t) => setBookingForm((p) => ({ ...p, customerPhone: t }))}
                  />
                  <TextInput
                    style={styles.input}
                    placeholder="Preferred Date (e.g. Tomorrow)"
                    value={bookingForm.preferredDate}
                    onChangeText={(t) => setBookingForm((p) => ({ ...p, preferredDate: t }))}
                  />
                  <TextInput
                    style={[styles.input, { height: 70, textAlignVertical: 'top' }]}
                    multiline
                    placeholder="Notes / Requirements..."
                    value={bookingForm.notes}
                    onChangeText={(t) => setBookingForm((p) => ({ ...p, notes: t }))}
                  />
                  <TouchableOpacity style={styles.fullPurpleBtn} disabled={bookingBusy} onPress={handleBookConfirm}>
                    <Text style={styles.fullPurpleText}>
                      {bookingBusy
                        ? 'Processing...'
                        : checkoutEnabled && parsePriceToInr(bookingItem?.price) > 0
                        ? `Pay ${bookingItem.price} & Book`
                        : 'Confirm Booking'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* ADD SERVICE OFFERING OVERLAY */}
            {addServiceOpen && (
              <View style={styles.inlineSheetBackdrop}>
                <View style={styles.sheetCard}>
                  <View style={styles.sheetHead}>
                    <Text style={styles.secTitle}>Add New Service</Text>
                    <TouchableOpacity onPress={() => setAddServiceOpen(false)}>
                      <Feather name="x" size={20} color="#232356" />
                    </TouchableOpacity>
                  </View>
                  <TextInput
                    style={styles.input}
                    placeholder="Service Title (e.g. SEO Audit & Plan) *"
                    value={serviceForm.title}
                    onChangeText={(t) => setServiceForm((p) => ({ ...p, title: t }))}
                  />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      placeholder="Price (e.g. ₹2,999) *"
                      value={serviceForm.price}
                      onChangeText={(t) => setServiceForm((p) => ({ ...p, price: t }))}
                    />
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      placeholder="Unit (/Project, /Month)"
                      value={serviceForm.priceUnit}
                      onChangeText={(t) => setServiceForm((p) => ({ ...p, priceUnit: t }))}
                    />
                  </View>
                  <TextInput
                    style={styles.input}
                    placeholder="Delivery Time (e.g. 5–7 Days)"
                    value={serviceForm.deliveryDays}
                    onChangeText={(t) => setServiceForm((p) => ({ ...p, deliveryDays: t }))}
                  />
                  <TextInput
                    style={[styles.input, { height: 72, textAlignVertical: 'top' }]}
                    multiline
                    placeholder="Short description of this service..."
                    value={serviceForm.description}
                    onChangeText={(t) => setServiceForm((p) => ({ ...p, description: t }))}
                  />
                  <TouchableOpacity style={styles.fullPurpleBtn} disabled={addingService} onPress={handleAddServiceOffering}>
                    <Text style={styles.fullPurpleText}>{addingService ? 'Adding...' : 'Publish Service'}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        )}
      </Modal>

      {/* BECOME A PROVIDER MODAL */}
      <Modal visible={createProvOpen} transparent animationType="slide" onRequestClose={() => setCreateProvOpen(false)}>
        <View style={styles.sheetBackdrop}>
          <View style={[styles.sheetCard, { maxHeight: '86%' }]}>
            <View style={styles.sheetHead}>
              <Text style={styles.secTitle}>Become a Service Provider</Text>
              <TouchableOpacity onPress={() => setCreateProvOpen(false)}>
                <Feather name="x" size={20} color="#232356" />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              <TextInput
                style={styles.input}
                placeholder="Full Name *"
                value={provForm.name}
                onChangeText={(t) => setProvForm((p) => ({ ...p, name: t }))}
              />
              <TextInput
                style={styles.input}
                placeholder="Specialization (e.g. Digital Marketing Specialist) *"
                value={provForm.specialization}
                onChangeText={(t) => setProvForm((p) => ({ ...p, specialization: t }))}
              />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {SERVICE_CATEGORIES.slice(1).map((cat) => {
                  const active = provForm.category === cat.id;
                  return (
                    <TouchableOpacity
                      key={cat.id}
                      style={[styles.catChip, active && styles.catChipActive]}
                      onPress={() => setProvForm((p) => ({ ...p, category: cat.id }))}
                    >
                      <Text style={[styles.catChipText, active && styles.catChipTextActive]}>{cat.id}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
              <TextInput
                style={styles.input}
                placeholder="Location"
                value={provForm.location}
                onChangeText={(t) => setProvForm((p) => ({ ...p, location: t }))}
              />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Phone"
                  value={provForm.phone}
                  onChangeText={(t) => setProvForm((p) => ({ ...p, phone: t }))}
                />
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Email"
                  value={provForm.email}
                  onChangeText={(t) => setProvForm((p) => ({ ...p, email: t }))}
                />
              </View>
              <View style={styles.multiServicesBox}>
                <View style={styles.sheetHead}>
                  <Text style={styles.offTitle}>Services Offered (Multiple Allowed)</Text>
                  <TouchableOpacity
                    style={styles.addRowBtn}
                    onPress={() =>
                      setProvForm((p) => ({
                        ...p,
                        services: [...(p.services || []), { title: '', price: '₹2,999' }],
                      }))
                    }
                  >
                    <Text style={styles.addRowBtnText}>+ Add More</Text>
                  </TouchableOpacity>
                </View>
                {(provForm.services || []).map((srvItem, idx) => (
                  <View key={idx} style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                    <TextInput
                      style={[styles.input, { flex: 1.5 }]}
                      placeholder={`Service Title ${idx + 1}`}
                      value={srvItem.title}
                      onChangeText={(t) =>
                        setProvForm((p) => ({
                          ...p,
                          services: p.services.map((it, i) => (i === idx ? { ...it, title: t } : it)),
                        }))
                      }
                    />
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      placeholder="Price"
                      value={srvItem.price}
                      onChangeText={(t) =>
                        setProvForm((p) => ({
                          ...p,
                          services: p.services.map((it, i) => (i === idx ? { ...it, price: t } : it)),
                        }))
                      }
                    />
                    {(provForm.services || []).length > 1 && (
                      <TouchableOpacity
                        style={styles.removeRowBtn}
                        onPress={() =>
                          setProvForm((p) => ({
                            ...p,
                            services: p.services.filter((_, i) => i !== idx),
                          }))
                        }
                      >
                        <Text style={styles.removeRowBtnText}>✕</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                ))}
              </View>
              <TextInput
                style={[styles.input, { height: 70, textAlignVertical: 'top' }]}
                multiline
                placeholder="About / Bio..."
                value={provForm.bio}
                onChangeText={(t) => setProvForm((p) => ({ ...p, bio: t }))}
              />
            </ScrollView>
            <TouchableOpacity style={styles.fullPurpleBtn} disabled={creatingProv} onPress={handleRegisterProv}>
              <Text style={styles.fullPurpleText}>{creatingProv ? 'Submitting...' : 'Register Service Profile'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      {/* DEDICATED SERVICE SECTION CHAT MODAL */}
      <ServiceChatModal
        visible={serviceChatOpen}
        onClose={() => {
          setServiceChatOpen(false);
          setChatProvider(null);
        }}
        currentUserId={currentUserId}
        initialProvider={chatProvider}
        availableProviders={providers}
        onUnreadChange={setServiceChatUnread}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F5F7FD' },
  centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  loadingText: { fontSize: 13, fontWeight: '600', color: '#6220FE' },
  colWrap: { paddingHorizontal: 12, justifyContent: 'space-between' },
  heroCard: { marginHorizontal: 12, borderRadius: 14, padding: 15, gap: 7 },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  backIconPill: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
  },
  heroBadgeText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
  heroTitle: { fontSize: 20, fontWeight: '800', color: '#FFFFFF' },
  heroSub: { fontSize: 12, lineHeight: 16, color: '#EDE9FE' },
  heroBtnRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  heroPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    height: 34,
    borderRadius: 8,
  },
  heroPrimaryBtnText: { fontSize: 12, fontWeight: '700', color: '#6220FE' },
  heroOutlineBtn: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.5)',
    paddingHorizontal: 12,
    height: 34,
    borderRadius: 8,
    justifyContent: 'center',
  },
  heroOutlineBtnText: { fontSize: 11.5, fontWeight: '600', color: '#FFFFFF' },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 10,
    height: 34,
    borderRadius: 9,
  },
  catChipActive: { backgroundColor: '#6220FE', borderColor: '#6220FE' },
  catIconDot: { width: 20, height: 20, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  catChipText: { fontSize: 12, fontWeight: '600', color: '#232356' },
  catChipTextActive: { color: '#FFFFFF' },
  searchWrap: {
    marginHorizontal: 12,
    height: 38,
    backgroundColor: '#FFFFFF',
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#D5D9E8',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 12.5, color: '#232356', paddingVertical: 0 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#E5E7F2',
    padding: 8,
    gap: 6,
  },
  photoWrap: { width: '100%', height: 112, borderRadius: 8, overflow: 'hidden', position: 'relative' },
  photoImg: { width: '100%', height: '100%' },
  featBadge: {
    position: 'absolute',
    top: 5,
    left: 5,
    backgroundColor: '#6220FE',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  featBadgeText: { fontSize: 9, fontWeight: '700', color: '#FFFFFF' },
  photoVerifiedBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#6220FE',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoVerifiedText: { fontSize: 11, fontWeight: '800', color: '#FFFFFF' },
  multiServicesBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E5E7F2',
    borderRadius: 10,
    padding: 10,
    gap: 8,
  },
  addRowBtn: {
    borderWidth: 1,
    borderColor: '#6220FE',
    backgroundColor: '#F3EEFF',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  addRowBtnText: { fontSize: 11, fontWeight: '700', color: '#6220FE' },
  removeRowBtn: {
    width: 30,
    height: 36,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeRowBtnText: { fontSize: 12, fontWeight: '700', color: '#DC2626' },
  cardBody: { gap: 3, flex: 1 },
  cardName: { fontSize: 13, fontWeight: '700', color: '#232356' },
  cardSpec: { fontSize: 11, color: '#475569', fontWeight: '500' },
  cardStat: { fontSize: 10.5, color: '#232356', fontWeight: '500' },
  cardBtnRow: { flexDirection: 'row', gap: 5, marginTop: 6 },
  followBtn: {
    flex: 1,
    height: 28,
    borderRadius: 6,
    backgroundColor: '#6220FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  followBtnActive: { backgroundColor: '#16A34A' },
  followBtnText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
  msgBtn: {
    flex: 1,
    height: 28,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#D5D9E8',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  msgBtnText: { fontSize: 11, fontWeight: '700', color: '#232356' },
  provFull: { flex: 1, backgroundColor: '#F5F7FD' },
  provTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7F2',
  },
  rowGap6: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  provTopTitle: { fontSize: 13.5, fontWeight: '700', color: '#232356' },
  provCover: { height: 110 },
  provProfileCard: {
    marginHorizontal: 12,
    marginTop: -42,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E5E7F2',
    gap: 6,
    alignItems: 'flex-start',
  },
  provAvatar: { width: 78, height: 78, borderRadius: 12, borderWidth: 3, borderColor: '#FFFFFF' },
  provName: { fontSize: 19, fontWeight: '800', color: '#232356' },
  topRatedPill: { backgroundColor: '#6220FE', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 12 },
  topRatedText: { fontSize: 10.5, fontWeight: '700', color: '#FFFFFF' },
  provSpec: { fontSize: 13.5, fontWeight: '700', color: '#232356' },
  provMeta: { fontSize: 11.5, color: '#475569', fontWeight: '600' },
  provBio: { fontSize: 12.5, lineHeight: 18, color: '#475569' },
  provActionRow: { flexDirection: 'row', gap: 8, width: '100%', marginTop: 6 },
  subTabsRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, marginTop: 12 },
  subTabBtn: {
    flex: 1,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D5D9E8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  subTabBtnActive: { backgroundColor: '#6220FE', borderColor: '#6220FE' },
  subTabText: { fontSize: 12.5, fontWeight: '700', color: '#232356' },
  subTabTextActive: { color: '#FFFFFF' },
  secPad: { padding: 12, gap: 10 },
  secTitle: { fontSize: 16, fontWeight: '800', color: '#232356' },
  offeringBox: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7F2',
    borderRadius: 10,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  offTitle: { fontSize: 13.5, fontWeight: '700', color: '#232356' },
  offDesc: { fontSize: 12, color: '#475569' },
  offPrice: { fontSize: 12.5, fontWeight: '700', color: '#232356' },
  bookNowBtn: { backgroundColor: '#6220FE', paddingHorizontal: 10, height: 32, borderRadius: 7, justifyContent: 'center' },
  bookNowText: { fontSize: 11.5, fontWeight: '700', color: '#FFFFFF' },
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(15,10,42,0.55)', justifyContent: 'flex-end' },
  inlineSheetBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15,10,42,0.55)',
    justifyContent: 'flex-end',
    zIndex: 40,
  },
  emptyBox: {
    margin: 16,
    padding: 24,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7F2',
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: '#232356' },
  emptyDesc: { fontSize: 12.5, color: '#64748B', textAlign: 'center' },
  sheetCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    padding: 18,
    gap: 10,
  },
  sheetHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  input: {
    borderWidth: 1,
    borderColor: '#D5D9E8',
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 13,
    color: '#232356',
  },
  fullPurpleBtn: { backgroundColor: '#6220FE', height: 42, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  fullPurpleText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});
