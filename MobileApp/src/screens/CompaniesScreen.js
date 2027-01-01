import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  Image,
  TextInput,
  Modal,
  Alert,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import UserHeader from '../components/UserHeader';
import {
  getCompaniesApi,
  getCompanyDetailApi,
  createCompanyApi,
  joinCompanyApi,
  toggleFollowCompanyApi,
  toggleInterestCompanyApi,
  createCompanyUpdateApi,
  toggleCompanyUpdateLikeApi,
  uploadMediaApi,
} from '../services/api';

const BUSINESS_TYPES = [
  'Direct Selling / Network Marketing',
  'Technology & SaaS',
  'E-Commerce & Trading',
  'Health & Wellness',
  'Education & Learning',
  'Finance & Investment',
  'Business & Consulting Services',
];

const CATEGORIES = [
  'Technology & Networking',
  'E-commerce & Trading',
  'Health & Wellness',
  'Renewable Energy',
  'Education & Learning',
  'Finance & Investment',
  'Lifestyle & Fashion',
];

export default function CompaniesScreen({
  user,
  onNavigateToNotifications,
  onNavigateToMessages,
  onNavigateToProfile,
  onNavigateToSettings,
  onLogout,
  onBack,
}) {
  const userId = user?.id || user?._id || null;

  const [mainView, setMainView] = useState('all'); // all | my
  const [allTab, setAllTab] = useState('all'); // all | active | popular | joined
  const [myTab, setMyTab] = useState('joined'); // joined | created | interested
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [showFilters, setShowFilters] = useState(false);

  const [companies, setCompanies] = useState([]);
  const [counts, setCounts] = useState({
    all: 0,
    active: 0,
    popular: 0,
    joined: 0,
    created: 0,
    interested: 0,
  });
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Join confirmation modal state
  const [joinConfirm, setJoinConfirm] = useState(null);

  // LinkedIn-style detail modal state
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailTab, setDetailTab] = useState('home'); // home | posts | products | people
  const [detailData, setDetailData] = useState(null);
  const [newPostText, setNewPostText] = useState('');

  // Create Company 4-Step Wizard Modal
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [formState, setFormState] = useState({
    name: '',
    businessType: BUSINESS_TYPES[0],
    category: CATEGORIES[0],
    startDate: new Date().toISOString().slice(0, 10),
    endDate: '',
    location: 'India',
    about: '',
    mission: '',
    vision: '',
    logoUrl: '',
    coverUrl: '',
    products: [],
  });
  const [draftProduct, setDraftProduct] = useState({
    name: '',
    description: '',
    category: CATEGORIES[0],
    price: '',
  });

  const activeTabParam = mainView === 'my' ? myTab : allTab;

  const loadCompanies = useCallback(async () => {
    setLoading(true);
    const res = await getCompaniesApi({
      tab: activeTabParam,
      search: searchQuery,
      category: selectedCategory,
      page: 1,
      limit: 30,
      userId,
    });
    if (res?.success) {
      setCompanies(res.companies || []);
      if (res.counts) setCounts(res.counts);
      if (res.categories) setCategories(res.categories);
    }
    setLoading(false);
    setRefreshing(false);
  }, [activeTabParam, searchQuery, selectedCategory, userId]);

  useEffect(() => {
    loadCompanies();
  }, [loadCompanies]);

  const openCompanyDetail = async (companyId) => {
    setDetailModalOpen(true);
    setDetailTab('home');
    setDetailLoading(true);
    const res = await getCompanyDetailApi(companyId, userId);
    if (res?.success) {
      setDetailData(res);
    }
    setDetailLoading(false);
  };

  const handleJoin = async (company) => {
    const res = await joinCompanyApi(company.id, userId);
    if (!res?.success) {
      Alert.alert('Companies', res?.message || 'Unable to join company.');
      return;
    }
    setJoinConfirm({ ...res.confirmation, logoUrl: company.logoUrl });
    loadCompanies();
    if (detailModalOpen && detailData?.company?.id === company.id) {
      openCompanyDetail(company.id);
    }
  };

  const handleFollow = async (companyId) => {
    const res = await toggleFollowCompanyApi(companyId, userId);
    if (!res?.success) return;
    setCompanies((prev) =>
      prev.map((c) =>
        c.id === companyId
          ? { ...c, isFollowing: res.isFollowing, followersCount: res.followersCount }
          : c
      )
    );
    if (detailData?.company?.id === companyId) {
      setDetailData((d) => ({
        ...d,
        company: {
          ...d.company,
          isFollowing: res.isFollowing,
          followersCount: res.followersCount,
        },
      }));
    }
  };

  const handleInterest = async (companyId) => {
    const res = await toggleInterestCompanyApi(companyId, userId);
    if (!res?.success) return;
    if (detailData?.company?.id === companyId) {
      setDetailData((d) => ({
        ...d,
        company: { ...d.company, isInterested: res.isInterested },
      }));
    }
    loadCompanies();
  };

  const handlePickUpload = async (targetKey) => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission needed', 'Please allow photo access to upload images.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    const up = await uploadMediaApi(asset.uri, false, 'companies', asset);
    const url = up?.url || up?.imageUrl;
    if (url) {
      setFormState((f) => ({ ...f, [targetKey]: url }));
    } else {
      Alert.alert('Upload Failed', 'Could not upload selected image.');
    }
  };

  const handlePublishCompany = async () => {
    if (!formState.name.trim()) {
      Alert.alert('Required', 'Please enter Business Name.');
      return;
    }
    const finalProducts = draftProduct.name.trim()
      ? [...formState.products, draftProduct]
      : formState.products;
    setSubmitting(true);
    const res = await createCompanyApi({
      ...formState,
      products: finalProducts,
      userId,
    });
    setSubmitting(false);
    if (!res?.success) {
      Alert.alert('Error', res?.message || 'Failed to publish company.');
      return;
    }
    setCreateModalOpen(false);
    setWizardStep(1);
    Alert.alert('Success', 'Company published!');
    loadCompanies();
    if (res.company?.id) {
      openCompanyDetail(res.company.id);
    }
  };

  const handlePostUpdate = async () => {
    if (!newPostText.trim() || !detailData?.company?.id) return;
    const res = await createCompanyUpdateApi(detailData.company.id, {
      userId,
      content: newPostText,
    });
    if (res?.success) {
      setDetailData((d) => ({
        ...d,
        updates: [res.update, ...(d.updates || [])],
      }));
      setNewPostText('');
    }
  };

  const handleLikeUpdate = async (updateId) => {
    if (!detailData?.company?.id) return;
    const res = await toggleCompanyUpdateLikeApi(detailData.company.id, updateId, userId);
    if (!res?.success) return;
    setDetailData((d) => ({
      ...d,
      updates: (d.updates || []).map((u) =>
        u.id === updateId ? { ...u, is_liked: res.isLiked, likes_count: res.likesCount } : u
      ),
    }));
  };

  return (
    <View style={styles.container}>
      <UserHeader
        user={user}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onNavigateToNotifications={onNavigateToNotifications}
        onNavigateToMessages={onNavigateToMessages}
        onNavigateToProfile={onNavigateToProfile}
        onNavigateToSettings={onNavigateToSettings}
        onLogout={onLogout}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadCompanies();
            }}
            colors={['#7135EE']}
          />
        }
      >
        {/* Top Switcher */}
        <View style={styles.topRow}>
          <View style={styles.viewPillsWrap}>
            <TouchableOpacity
              style={[styles.viewPill, mainView === 'all' && styles.viewPillActive]}
              onPress={() => setMainView('all')}
            >
              <Text style={[styles.viewPillText, mainView === 'all' && styles.viewPillTextActive]}>
                All Companies
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.viewPill, mainView === 'my' && styles.viewPillActive]}
              onPress={() => setMainView('my')}
            >
              <Text style={[styles.viewPillText, mainView === 'my' && styles.viewPillTextActive]}>
                My Companies
              </Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.createBtn}
            onPress={() => {
              setWizardStep(1);
              setCreateModalOpen(true);
            }}
          >
            <Feather name="plus" size={16} color="#FFFFFF" />
            <Text style={styles.createBtnText}>Create</Text>
          </TouchableOpacity>
        </View>

        {/* Explore Hero Banner (All Companies) */}
        {mainView === 'all' && (
          <LinearGradient
            colors={['#060C47', '#140C7B', '#3E1C96']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.heroCard}
          >
            <Text style={styles.heroTitle}>Explore Top Companies</Text>
            <Text style={styles.heroDesc}>
              Discover trusted companies, explore opportunities, and connect like LinkedIn.
            </Text>
            <View style={styles.heroActions}>
              <TouchableOpacity
                style={styles.heroPrimaryBtn}
                onPress={() => {
                  setWizardStep(1);
                  setCreateModalOpen(true);
                }}
              >
                <Text style={styles.heroPrimaryBtnText}>List Your Business</Text>
                <Feather name="arrow-right" size={14} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </LinearGradient>
        )}

        {mainView === 'my' && <Text style={styles.myHeading}>My Companies</Text>}

        {/* Tabs */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsRow}>
          {(mainView === 'all'
            ? [
                { key: 'all', label: `All (${counts.all})` },
                { key: 'active', label: `Active (${counts.active})` },
                { key: 'popular', label: `Popular (${counts.popular})` },
                { key: 'joined', label: `Joined (${counts.joined})` },
              ]
            : [
                { key: 'joined', label: `Joined (${counts.joined})` },
                { key: 'created', label: `Created (${counts.created})` },
                { key: 'interested', label: `Interested (${counts.interested})` },
              ]
          ).map((t) => {
            const isActive = activeTabParam === t.key;
            return (
              <TouchableOpacity
                key={t.key}
                style={[styles.tabPill, isActive && styles.tabPillActive]}
                onPress={() => (mainView === 'all' ? setAllTab(t.key) : setMyTab(t.key))}
              >
                <Text style={[styles.tabPillText, isActive && styles.tabPillTextActive]}>
                  {t.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Search + Filter */}
        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <Feather name="search" size={16} color="#8892AC" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search companies, industries..."
              placeholderTextColor="#9AA3B8"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>
          <TouchableOpacity
            style={[styles.filterBtn, showFilters && styles.filterBtnActive]}
            onPress={() => setShowFilters((v) => !v)}
          >
            <Feather name="sliders" size={17} color={showFilters ? '#7135EE' : '#232356'} />
          </TouchableOpacity>
        </View>

        {showFilters && categories.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsRow}>
            <TouchableOpacity
              style={[styles.catChip, selectedCategory === 'all' && styles.catChipActive]}
              onPress={() => setSelectedCategory('all')}
            >
              <Text style={[styles.catChipText, selectedCategory === 'all' && { color: '#FFFFFF' }]}>
                All Industries
              </Text>
            </TouchableOpacity>
            {categories.map((cat) => (
              <TouchableOpacity
                key={cat}
                style={[styles.catChip, selectedCategory === cat && styles.catChipActive]}
                onPress={() => setSelectedCategory(cat)}
              >
                <Text style={[styles.catChipText, selectedCategory === cat && { color: '#FFFFFF' }]}>
                  {cat}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        {/* List */}
        {loading ? (
          <ActivityIndicator size="large" color="#7135EE" style={{ marginTop: 32 }} />
        ) : companies.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>No companies found in this section yet.</Text>
          </View>
        ) : (
          companies.map((c) => (
            <View key={c.id} style={styles.companyCard}>
              <View style={styles.cardTopRow}>
                <TouchableOpacity
                  style={styles.cardIdentity}
                  onPress={() => openCompanyDetail(c.id)}
                  activeOpacity={0.85}
                >
                  {c.logoUrl ? (
                    <Image source={{ uri: c.logoUrl }} style={styles.companyLogo} />
                  ) : (
                    <View style={styles.logoFallback}>
                      <Text style={styles.logoFallbackText}>
                        {String(c.name || 'C').slice(0, 2).toUpperCase()}
                      </Text>
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.companyName} numberOfLines={1}>
                      {c.name}
                    </Text>
                    <Text style={styles.companyIndustry} numberOfLines={1}>
                      {c.category || c.businessType}
                    </Text>
                    <Text style={styles.companyMeta}>
                      {c.followersCount || 0} followers · {c.membersCount || 0} members
                    </Text>
                  </View>
                </TouchableOpacity>

                <View style={styles.statusBadge}>
                  <Text style={styles.statusText}>{c.status || 'Active'}</Text>
                </View>
              </View>

              {mainView === 'my' && (
                <View style={styles.progressWrap}>
                  <Text style={styles.progressLabel}>Progress</Text>
                  <View style={styles.progressRow}>
                    <View style={styles.progressTrack}>
                      <View style={[styles.progressFill, { width: `${c.progressPct || 70}%` }]} />
                    </View>
                    <Text style={styles.progressPct}>{c.progressPct || 70}%</Text>
                  </View>
                </View>
              )}

              <View style={styles.cardFooter}>
                <TouchableOpacity
                  style={styles.viewDetailsBtn}
                  onPress={() => openCompanyDetail(c.id)}
                >
                  <Text style={styles.viewDetailsText}>View Details</Text>
                  <Feather name="arrow-right" size={13} color="#7135EE" />
                </TouchableOpacity>

                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity
                    style={[styles.followBtn, c.isFollowing && styles.followBtnActive]}
                    onPress={() => handleFollow(c.id)}
                  >
                    <Text style={[styles.followBtnText, c.isFollowing && { color: '#6D28D9' }]}>
                      {c.isFollowing ? 'Following' : '+ Follow'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.joinBtn, c.isJoined && styles.joinBtnDone]}
                    onPress={() => (c.isJoined ? openCompanyDetail(c.id) : handleJoin(c))}
                  >
                    <Text style={[styles.joinBtnText, c.isJoined && { color: '#229578' }]}>
                      {c.isJoined ? 'Joined' : 'Join'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          ))
        )}
      </ScrollView>

      {/* ── JOIN CONFIRMATION MODAL (Figma Screen 2) ── */}
      <Modal visible={Boolean(joinConfirm)} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.confirmCard}>
            <View style={styles.confirmCircle}>
              <Feather name="check" size={34} color="#FFFFFF" />
            </View>
            <Text style={styles.confirmTitle}>You&apos;re in.</Text>
            <Text style={styles.confirmSub}>
              You have successfully joined {joinConfirm?.companyName}.
            </Text>

            <View style={styles.confirmStatsGrid}>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>Member ID</Text>
                <Text style={styles.statVal}>{joinConfirm?.memberId}</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>Join Date</Text>
                <Text style={styles.statVal}>{joinConfirm?.joinDate}</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>Placement</Text>
                <Text style={styles.statVal}>{joinConfirm?.placement}</Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.primaryFullBtn}
              onPress={() => {
                const targetId = joinConfirm?.companyId;
                setJoinConfirm(null);
                if (targetId) openCompanyDetail(targetId);
              }}
            >
              <Text style={styles.primaryFullBtnText}>Go to Company Dashboard</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.outlineFullBtn}
              onPress={() => {
                setJoinConfirm(null);
                setMainView('my');
                setMyTab('joined');
              }}
            >
              <Text style={styles.outlineFullBtnText}>View My Companies</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── LINKEDIN-STYLE COMPANY DETAIL MODAL ── */}
      <Modal visible={detailModalOpen} animationType="slide" onRequestClose={() => setDetailModalOpen(false)}>
        <View style={{ flex: 1, backgroundColor: '#F5F2F2' }}>
          <View style={styles.detailTopBar}>
            <TouchableOpacity onPress={() => setDetailModalOpen(false)} style={styles.detailBackBtn}>
              <Feather name="arrow-left" size={20} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 15 }}>Companies</Text>
            </TouchableOpacity>
          </View>

          {detailLoading || !detailData?.company ? (
            <ActivityIndicator size="large" color="#7135EE" style={{ marginTop: 48 }} />
          ) : (
            <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
              {/* Cover + Logo */}
              <View style={styles.detailHeaderCard}>
                {detailData.company.coverUrl ? (
                  <Image source={{ uri: detailData.company.coverUrl }} style={styles.detailCover} />
                ) : (
                  <LinearGradient
                    colors={['#100859', '#4C1D95', '#7135EE']}
                    style={styles.detailCover}
                  />
                )}
                <View style={{ padding: 16 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: -42 }}>
                    {detailData.company.logoUrl ? (
                      <Image source={{ uri: detailData.company.logoUrl }} style={styles.detailLogo} />
                    ) : (
                      <View style={[styles.detailLogo, { alignItems: 'center', justifyContent: 'center', backgroundColor: '#EDE9FE' }]}>
                        <Text style={{ fontSize: 22, fontWeight: '800', color: '#5B21B6' }}>
                          {String(detailData.company.name || 'C').slice(0, 2).toUpperCase()}
                        </Text>
                      </View>
                    )}
                    <View style={styles.statusBadge}>
                      <Text style={styles.statusText}>{detailData.company.status || 'Active'}</Text>
                    </View>
                  </View>

                  <Text style={styles.detailTitle}>{detailData.company.name}</Text>
                  <Text style={styles.detailSub}>
                    {detailData.company.category} · {detailData.company.location || 'India'}
                  </Text>
                  <Text style={styles.companyMeta}>
                    {detailData.company.followersCount || 0} followers · {detailData.company.membersCount || 0} members
                  </Text>

                  <View style={styles.detailActionRow}>
                    <TouchableOpacity
                      style={[styles.primaryPillBtn, detailData.company.isFollowing && { backgroundColor: '#EDE9FE' }]}
                      onPress={() => handleFollow(detailData.company.id)}
                    >
                      <Text style={[styles.primaryPillBtnText, detailData.company.isFollowing && { color: '#5B21B6' }]}>
                        {detailData.company.isFollowing ? 'Following' : '+ Follow'}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.secondaryPillBtn}
                      onPress={() => handleJoin(detailData.company)}
                    >
                      <Text style={styles.secondaryPillBtnText}>
                        {detailData.company.isJoined ? 'Joined' : 'Join Company'}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.secondaryPillBtn}
                      onPress={() => handleInterest(detailData.company.id)}
                    >
                      <Text style={styles.secondaryPillBtnText}>
                        {detailData.company.isInterested ? 'Saved' : 'Save'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ borderTopWidth: 1, borderTopColor: '#E9EDF5' }}>
                  {[
                    { key: 'home', label: 'Home' },
                    { key: 'posts', label: `Posts (${(detailData.updates || []).length})` },
                    { key: 'products', label: `Products (${(detailData.products || []).length})` },
                    { key: 'people', label: `People (${(detailData.people || []).length})` },
                  ].map((tab) => (
                    <TouchableOpacity
                      key={tab.key}
                      style={[styles.detailTabBtn, detailTab === tab.key && styles.detailTabBtnActive]}
                      onPress={() => setDetailTab(tab.key)}
                    >
                      <Text style={[styles.detailTabText, detailTab === tab.key && { color: '#229578' }]}>
                        {tab.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>

              <View style={{ padding: 14, gap: 12 }}>
                {detailTab === 'home' && (
                  <View style={styles.sectionCard}>
                    <Text style={styles.sectionHeading}>About</Text>
                    <Text style={styles.proseText}>{detailData.company.about}</Text>
                    {detailData.company.mission ? (
                      <>
                        <Text style={[styles.sectionHeading, { marginTop: 12 }]}>Mission</Text>
                        <Text style={styles.proseText}>{detailData.company.mission}</Text>
                      </>
                    ) : null}
                    {detailData.company.vision ? (
                      <>
                        <Text style={[styles.sectionHeading, { marginTop: 12 }]}>Vision</Text>
                        <Text style={styles.proseText}>{detailData.company.vision}</Text>
                      </>
                    ) : null}
                  </View>
                )}

                {detailTab === 'posts' && (
                  <View style={styles.sectionCard}>
                    <Text style={styles.sectionHeading}>Company Updates</Text>
                    <TextInput
                      style={styles.textArea}
                      placeholder="Share an update with followers..."
                      multiline
                      value={newPostText}
                      onChangeText={setNewPostText}
                    />
                    <TouchableOpacity style={styles.primaryFullBtn} onPress={handlePostUpdate}>
                      <Text style={styles.primaryFullBtnText}>Post Update</Text>
                    </TouchableOpacity>

                    {(detailData.updates || []).map((u) => (
                      <View key={u.id} style={styles.updateItem}>
                        <Text style={{ fontWeight: '700', color: '#111A45' }}>{u.author_name}</Text>
                        <Text style={[styles.proseText, { marginTop: 4 }]}>{u.content}</Text>
                        <TouchableOpacity
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}
                          onPress={() => handleLikeUpdate(u.id)}
                        >
                          <Ionicons name={u.is_liked ? 'heart' : 'heart-outline'} size={16} color="#7135EE" />
                          <Text style={{ fontSize: 12.5, color: '#7135EE', fontWeight: '600' }}>
                            {u.likes_count || 0} Likes
                          </Text>
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                )}

                {detailTab === 'products' && (
                  <View style={styles.sectionCard}>
                    <Text style={styles.sectionHeading}>Products &amp; Services</Text>
                    {(detailData.products || []).length === 0 ? (
                      <Text style={styles.proseText}>No products added yet.</Text>
                    ) : (
                      (detailData.products || []).map((p) => (
                        <View key={p.id} style={styles.updateItem}>
                          <Text style={{ fontWeight: '700', color: '#111A45' }}>{p.name}</Text>
                          <Text style={{ fontSize: 12, color: '#7135EE' }}>
                            {p.category} {p.price ? `· ${p.price}` : ''}
                          </Text>
                          {p.description ? <Text style={styles.proseText}>{p.description}</Text> : null}
                        </View>
                      ))
                    )}
                  </View>
                )}

                {detailTab === 'people' && (
                  <View style={styles.sectionCard}>
                    <Text style={styles.sectionHeading}>Team &amp; Followers</Text>
                    {(detailData.people || []).length === 0 ? (
                      <Text style={styles.proseText}>Be the first to join!</Text>
                    ) : (
                      (detailData.people || []).map((p) => (
                        <View key={p.id} style={[styles.updateItem, { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}>
                          <View>
                            <Text style={{ fontWeight: '700', color: '#111A45' }}>{p.name}</Text>
                            <Text style={{ fontSize: 12, color: '#64748B' }}>
                              {p.role_title || p.designation || 'Member'}
                            </Text>
                          </View>
                          <View style={styles.statusBadge}>
                            <Text style={styles.statusText}>{p.is_joined ? 'Joined' : 'Follower'}</Text>
                          </View>
                        </View>
                      ))
                    )}
                  </View>
                )}
              </View>
            </ScrollView>
          )}
        </View>
      </Modal>

      {/* ── CREATE NEW COMPANY 4-STEP WIZARD MODAL ── */}
      <Modal visible={createModalOpen} animationType="slide" onRequestClose={() => setCreateModalOpen(false)}>
        <View style={{ flex: 1, backgroundColor: '#FFFFFF' }}>
          <View style={styles.detailTopBar}>
            <TouchableOpacity onPress={() => setCreateModalOpen(false)} style={styles.detailBackBtn}>
              <Feather name="x" size={20} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 15 }}>
                Create New Company ({wizardStep}/4)
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}>
            <View style={styles.stepperRow}>
              {['Basic', 'About', 'Products', 'Media'].map((lbl, idx) => (
                <View key={lbl} style={{ alignItems: 'center', gap: 4 }}>
                  <View style={[styles.stepDot, wizardStep >= idx + 1 && { backgroundColor: '#6114D6' }]}>
                    <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>{idx + 1}</Text>
                  </View>
                  <Text style={{ fontSize: 11.5, fontWeight: '600', color: '#34285B' }}>{lbl}</Text>
                </View>
              ))}
            </View>

            {wizardStep === 1 && (
              <>
                <Text style={styles.inputLabel}>Business Name *</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="Enter your Business Name"
                  value={formState.name}
                  onChangeText={(v) => setFormState((f) => ({ ...f, name: v }))}
                />
                <Text style={styles.inputLabel}>Business Type</Text>
                <TextInput
                  style={styles.textInput}
                  value={formState.businessType}
                  onChangeText={(v) => setFormState((f) => ({ ...f, businessType: v }))}
                />
                <Text style={styles.inputLabel}>Category</Text>
                <TextInput
                  style={styles.textInput}
                  value={formState.category}
                  onChangeText={(v) => setFormState((f) => ({ ...f, category: v }))}
                />
                <Text style={styles.inputLabel}>Location</Text>
                <TextInput
                  style={styles.textInput}
                  value={formState.location}
                  onChangeText={(v) => setFormState((f) => ({ ...f, location: v }))}
                />
              </>
            )}

            {wizardStep === 2 && (
              <>
                <Text style={styles.inputLabel}>About Company *</Text>
                <TextInput
                  style={styles.textArea}
                  multiline
                  placeholder="Write a short description about your company..."
                  value={formState.about}
                  onChangeText={(v) => setFormState((f) => ({ ...f, about: v }))}
                />
                <Text style={styles.inputLabel}>Mission</Text>
                <TextInput
                  style={styles.textArea}
                  multiline
                  placeholder="Enter mission statement..."
                  value={formState.mission}
                  onChangeText={(v) => setFormState((f) => ({ ...f, mission: v }))}
                />
                <Text style={styles.inputLabel}>Vision</Text>
                <TextInput
                  style={styles.textArea}
                  multiline
                  placeholder="Enter vision statement..."
                  value={formState.vision}
                  onChangeText={(v) => setFormState((f) => ({ ...f, vision: v }))}
                />
              </>
            )}

            {wizardStep === 3 && (
              <>
                <Text style={styles.inputLabel}>Product / Service Name</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="Enter product/service name"
                  value={draftProduct.name}
                  onChangeText={(v) => setDraftProduct((p) => ({ ...p, name: v }))}
                />
                <Text style={styles.inputLabel}>Description</Text>
                <TextInput
                  style={styles.textArea}
                  multiline
                  placeholder="Describe your product/service..."
                  value={draftProduct.description}
                  onChangeText={(v) => setDraftProduct((p) => ({ ...p, description: v }))}
                />
                <TouchableOpacity
                  style={styles.outlineFullBtn}
                  onPress={() => {
                    if (!draftProduct.name.trim()) return;
                    setFormState((f) => ({ ...f, products: [...f.products, draftProduct] }));
                    setDraftProduct({ name: '', description: '', category: CATEGORIES[0], price: '' });
                  }}
                >
                  <Text style={styles.outlineFullBtnText}>
                    + Add Product ({formState.products.length} added)
                  </Text>
                </TouchableOpacity>
              </>
            )}

            {wizardStep === 4 && (
              <>
                <TouchableOpacity style={styles.outlineFullBtn} onPress={() => handlePickUpload('logoUrl')}>
                  <Text style={styles.outlineFullBtnText}>
                    {formState.logoUrl ? 'Logo Uploaded (Tap to Change)' : 'Upload Company Logo'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.outlineFullBtn} onPress={() => handlePickUpload('coverUrl')}>
                  <Text style={styles.outlineFullBtnText}>
                    {formState.coverUrl ? 'Cover Banner Uploaded (Tap to Change)' : 'Upload Cover Banner'}
                  </Text>
                </TouchableOpacity>
              </>
            )}

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
              <TouchableOpacity
                style={[styles.outlineFullBtn, { flex: 1 }]}
                onPress={() =>
                  wizardStep === 1 ? setCreateModalOpen(false) : setWizardStep((s) => s - 1)
                }
              >
                <Text style={styles.outlineFullBtnText}>{wizardStep === 1 ? 'Cancel' : 'Back'}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.primaryFullBtn, { flex: 1 }]}
                disabled={submitting}
                onPress={() =>
                  wizardStep < 4 ? setWizardStep((s) => s + 1) : handlePublishCompany()
                }
              >
                <Text style={styles.primaryFullBtnText}>
                  {wizardStep < 4 ? 'Next Save' : submitting ? 'Publishing...' : 'Publish Company'}
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F5F2F2' },
  scrollContent: { padding: 14, paddingBottom: 100, gap: 14 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  viewPillsWrap: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 4,
    borderWidth: 1,
    borderColor: '#E9EDF5',
  },
  viewPill: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  viewPillActive: { backgroundColor: '#7135EE' },
  viewPillText: { fontSize: 13, fontWeight: '600', color: '#626E8A' },
  viewPillTextActive: { color: '#FFFFFF' },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#6114D6',
    paddingHorizontal: 14,
    height: 38,
    borderRadius: 10,
  },
  createBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  heroCard: { borderRadius: 14, padding: 18, gap: 10 },
  heroTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
  heroDesc: { fontSize: 13.5, color: '#ECEBFF', lineHeight: 19 },
  heroActions: { flexDirection: 'row', marginTop: 4 },
  heroPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#7C3AED',
    paddingHorizontal: 14,
    height: 38,
    borderRadius: 10,
  },
  heroPrimaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  myHeading: { fontSize: 22, fontWeight: '700', color: '#232356' },
  tabsRow: { gap: 8, paddingVertical: 2 },
  tabPill: {
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E9EDF5',
    justifyContent: 'center',
  },
  tabPillActive: { backgroundColor: '#7135EE', borderColor: '#7135EE' },
  tabPillText: { fontSize: 13, fontWeight: '600', color: '#626E8A' },
  tabPillTextActive: { color: '#FFFFFF' },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 42,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E9EDF5',
    paddingHorizontal: 12,
  },
  searchInput: { flex: 1, fontSize: 13.5, color: '#232356' },
  filterBtn: {
    width: 42,
    height: 42,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E9EDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBtnActive: { backgroundColor: '#F3E8FF', borderColor: '#7135EE' },
  catChip: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
  },
  catChipActive: { backgroundColor: '#7135EE', borderColor: '#7135EE' },
  catChipText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  companyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E9EDF5',
    padding: 14,
    gap: 12,
  },
  cardTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  cardIdentity: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  companyLogo: { width: 52, height: 52, borderRadius: 10, backgroundColor: '#FAF8FF' },
  logoFallback: {
    width: 52,
    height: 52,
    borderRadius: 10,
    backgroundColor: '#EDE9FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoFallbackText: { fontSize: 16, fontWeight: '800', color: '#5B21B6' },
  companyName: { fontSize: 17, fontWeight: '700', color: '#111A45' },
  companyIndustry: { fontSize: 13, color: '#8892AC', marginTop: 2 },
  companyMeta: { fontSize: 12, color: '#64748B', marginTop: 3 },
  statusBadge: {
    backgroundColor: '#E6F8F1',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  statusText: { fontSize: 11, fontWeight: '600', color: '#229578' },
  progressWrap: { gap: 4 },
  progressLabel: { fontSize: 12.5, fontWeight: '600', color: '#8892AC' },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  progressTrack: { flex: 1, height: 8, backgroundColor: '#EEF3F7', borderRadius: 10, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: '#633FD1', borderRadius: 10 },
  progressPct: { fontSize: 15, fontWeight: '700', color: '#111A45' },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#E9EDF5',
    paddingTop: 10,
  },
  viewDetailsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#DCD2F4',
    borderRadius: 8,
    paddingHorizontal: 12,
    height: 32,
  },
  viewDetailsText: { fontSize: 12, fontWeight: '600', color: '#7135EE' },
  followBtn: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 32,
    justifyContent: 'center',
  },
  followBtnActive: { backgroundColor: '#F3E8FF', borderColor: '#C4B5FD' },
  followBtnText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  joinBtn: {
    backgroundColor: '#7135EE',
    borderRadius: 8,
    paddingHorizontal: 12,
    height: 32,
    justifyContent: 'center',
  },
  joinBtnDone: { backgroundColor: '#E6F8F1' },
  joinBtnText: { fontSize: 12, fontWeight: '600', color: '#FFFFFF' },
  emptyBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 32,
    alignItems: 'center',
  },
  emptyText: { fontSize: 14, color: '#64748B', fontWeight: '600' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17,26,69,0.6)',
    justifyContent: 'center',
    padding: 18,
  },
  confirmCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 22,
    alignItems: 'center',
    gap: 12,
  },
  confirmCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#6114D6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmTitle: { fontSize: 24, fontWeight: '800', color: '#111A45' },
  confirmSub: { fontSize: 14, color: '#475569', textAlign: 'center' },
  confirmStatsGrid: { flexDirection: 'row', gap: 8, width: '100%' },
  statBox: {
    flex: 1,
    backgroundColor: '#FAF8FF',
    borderRadius: 10,
    padding: 10,
    alignItems: 'center',
  },
  statLabel: { fontSize: 11, color: '#64748B' },
  statVal: { fontSize: 13, fontWeight: '700', color: '#111A45', marginTop: 2 },
  primaryFullBtn: {
    width: '100%',
    height: 46,
    borderRadius: 10,
    backgroundColor: '#5A2CE4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryFullBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14.5 },
  outlineFullBtn: {
    width: '100%',
    height: 46,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineFullBtnText: { color: '#232356', fontWeight: '700', fontSize: 14.5 },
  detailTopBar: {
    backgroundColor: '#2E0362',
    paddingTop: 44,
    paddingBottom: 12,
    paddingHorizontal: 14,
  },
  detailBackBtn: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  detailHeaderCard: { backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E9EDF5' },
  detailCover: { width: '100%', height: 120 },
  detailLogo: { width: 76, height: 76, borderRadius: 14, borderWidth: 3, borderColor: '#FFFFFF' },
  detailTitle: { fontSize: 21, fontWeight: '800', color: '#111A45', marginTop: 10 },
  detailSub: { fontSize: 13.5, color: '#475569', marginTop: 3 },
  detailActionRow: { flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' },
  primaryPillBtn: {
    backgroundColor: '#7135EE',
    paddingHorizontal: 16,
    height: 36,
    borderRadius: 20,
    justifyContent: 'center',
  },
  primaryPillBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  secondaryPillBtn: {
    borderWidth: 1,
    borderColor: '#7135EE',
    paddingHorizontal: 14,
    height: 36,
    borderRadius: 20,
    justifyContent: 'center',
  },
  secondaryPillBtnText: { color: '#7135EE', fontWeight: '700', fontSize: 13 },
  detailTabBtn: {
    paddingHorizontal: 16,
    height: 44,
    justifyContent: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  detailTabBtnActive: { borderBottomColor: '#229578' },
  detailTabText: { fontSize: 13.5, fontWeight: '700', color: '#626E8A' },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E9EDF5',
    gap: 8,
  },
  sectionHeading: { fontSize: 16, fontWeight: '700', color: '#111A45' },
  proseText: { fontSize: 13.5, color: '#334155', lineHeight: 20 },
  updateItem: { borderTopWidth: 1, borderTopColor: '#F1F5F9', paddingTop: 12, marginTop: 8 },
  stepperRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8 },
  stepDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputLabel: { fontSize: 14, fontWeight: '600', color: '#232356' },
  textInput: {
    height: 46,
    borderWidth: 1,
    borderColor: '#CCC7D9',
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 14,
    color: '#232356',
  },
  textArea: {
    minHeight: 86,
    borderWidth: 1,
    borderColor: '#CCC7D9',
    borderRadius: 10,
    padding: 12,
    fontSize: 14,
    color: '#232356',
    textAlignVertical: 'top',
  },
});
