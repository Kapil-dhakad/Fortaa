import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  Alert,
  Platform,
  KeyboardAvoidingView,
  ActivityIndicator,
  Modal,
  RefreshControl,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import UserHeader from '../components/UserHeader';
import FeedGoogleAdCard from '../components/FeedGoogleAdCard';
import {
  getAdPackagesMetaApi,
  getMyAdvertiserOverviewApi,
  submitAdvertiserKycApi,
  saveAdCampaignDraftApi,
  checkoutAdCampaignApi,
  controlAdCampaignApi,
  topUpAdWalletApi,
  uploadMediaApi,
  getPublicAdConfigApi,
} from '../services/api';

const showFeedback = (title, message) => {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.alert) {
    window.alert(`${title}\n${message}`);
  } else {
    Alert.alert(title, message);
  }
};

const BANNED_CLAIM_REGEX =
  /\b(guaranteed\s+(?:income|return|profit|money)|100%\s*return|get\s*rich\s*quick|double\s*(?:your\s*)?money|risk[\s-]*free\s*profit|no\s*loss\s*guarantee|instant\s*millionaire|ponzi|assured\s*monthly\s*income)\b/i;

const FORMAT_OPTIONS = [
  { id: 'native_feed', label: 'Feed Card', desc: 'Native card in Home feed' },
  { id: 'carousel', label: 'Carousel', desc: 'Multi-slide swipe cards' },
  { id: 'banner', label: 'Banner', desc: 'Compact strip across pages' },
  { id: 'reel_video', label: 'Reel Ad', desc: 'Full-screen vertical reel' },
];

const OBJECTIVE_OPTIONS = [
  { key: 'lead_generation', label: 'Lead Generation' },
  { key: 'brand_awareness', label: 'Brand Awareness' },
  { key: 'website_traffic', label: 'Website Traffic' },
  { key: 'whatsapp_leads', label: 'WhatsApp Leads' },
  { key: 'boost_post', label: 'Boost Post' },
];

const CTA_OPTIONS = ['Learn More', 'Join Now', 'Sign Up', 'Visit Website', 'Contact Us'];

const PLACEMENT_OPTIONS = [
  { id: 'home_feed', label: 'Home Feed' },
  { id: 'promotions_feed', label: 'Promotions Feed' },
  { id: 'reels', label: 'Reels Vertical Feed' },
  { id: 'services', label: 'Services & Marketplace' },
];

const STATUS_STYLE_MAP = {
  ACTIVE: { bg: '#ECFDF5', text: '#047857', label: 'LIVE' },
  PENDING_REVIEW: { bg: '#FFFBEB', text: '#B45309', label: 'UNDER REVIEW' },
  PAUSED: { bg: '#F1F5F9', text: '#475569', label: 'PAUSED' },
  REJECTED: { bg: '#FEF2F2', text: '#B91C1C', label: 'REJECTED' },
  DRAFT: { bg: '#EFF6FF', text: '#1D4ED8', label: 'DRAFT' },
  COMPLETED: { bg: '#F5F3FF', text: '#6D28D9', label: 'COMPLETED' },
};

const KYC_STYLE_MAP = {
  approved: { bg: '#ECFDF5', text: '#047857', label: 'KYC VERIFIED' },
  pending: { bg: '#FFFBEB', text: '#B45309', label: 'KYC UNDER REVIEW' },
  rejected: { bg: '#FEF2F2', text: '#B91C1C', label: 'KYC REJECTED' },
  unsubmitted: { bg: '#F1F5F9', text: '#475569', label: 'KYC NOT SUBMITTED' },
};

const INITIAL_WIZARD = {
  editingCampaignId: null,
  boostedPostId: null,
  advertiserCategory: 'Product Brands',
  objective: 'brand_awareness',
  adFormat: 'native_feed',
  headline: '',
  bodyCopy: '',
  imageUrl: '',
  videoUrl: '',
  carouselItems: [],
  ctaLabel: 'Learn More',
  destinationUrl: 'https://fortaa.com',
  whatsappNumber: '',
  targetingLocation: 'Pan-India',
  targetingRolesText: 'Leaders, Business Builders, Direct Sellers',
  placements: ['home_feed', 'promotions_feed', 'reels', 'services'],
  pricingModel: 'fixed', // 'fixed' | 'cpm' | 'cpc'
  packageId: 'growth_pro',
  totalBudgetInr: '999',
  dailyBudgetInr: '250',
};

export default function PromotionsScreen({
  user,
  initialBoostPost = null,
  onClearBoostPost,
  onNavigateToMessages,
  onNavigateToNotifications,
  onNavigateToProfile,
  onNavigateToSettings,
  onLogout,
  onBack,
}) {
  const userId = Number(user?.id || 0);

  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'create' | 'kyc'
  const [wizardStep, setWizardStep] = useState(1); // 1..5
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingField, setUploadingField] = useState('');

  const [packages, setPackages] = useState([]);
  const [categories, setCategories] = useState([]);
  const [rates, setRates] = useState({ cpmInr: 60, cpcInr: 4 });
  const [overview, setOverview] = useState(null);
  const [adBundle, setAdBundle] = useState({ config: null, campaigns: [] });

  const [form, setForm] = useState(INITIAL_WIZARD);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [topupModalOpen, setTopupModalOpen] = useState(false);
  const [topupAmount, setTopupAmount] = useState('1000');

  const [kycForm, setKycForm] = useState({
    businessName: user?.business_name || user?.name || '',
    category: 'Product Brands',
    gstOrRegNumber: '',
    websiteUrl: '',
    docProofUrl: '',
    riskDisclosureAccepted: false,
  });

  const loadData = useCallback(
    async (isPull = false) => {
      if (!userId) return;
      if (isPull) setRefreshing(true);
      else setLoading(true);
      try {
        const [metaRes, meRes, pubAds] = await Promise.all([
          getAdPackagesMetaApi(),
          getMyAdvertiserOverviewApi(userId),
          getPublicAdConfigApi(isPull).catch(() => null),
        ]);
        if (pubAds?.config) setAdBundle(pubAds);
        if (metaRes?.success) {
          setPackages(Array.isArray(metaRes.packages) ? metaRes.packages : []);
          setCategories(Array.isArray(metaRes.categories) ? metaRes.categories : []);
          if (metaRes.rates) setRates(metaRes.rates);
        }
        if (meRes?.success) {
          setOverview(meRes);
          if (meRes.advertiserProfile) {
            const p = meRes.advertiserProfile;
            setKycForm((prev) => ({
              ...prev,
              businessName: p.business_name || prev.businessName,
              category: p.category || prev.category,
              gstOrRegNumber: p.gst_or_reg_number || '',
              websiteUrl: p.website_url || '',
              docProofUrl: p.doc_proof_url || '',
              riskDisclosureAccepted: Boolean(p.risk_disclosure_accepted),
            }));
          }
        }
      } catch (err) {
        console.error('PromotionsScreen load error:', err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [userId]
  );

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  useEffect(() => {
    if (!initialBoostPost) return;
    const rawCaption = String(initialBoostPost.content || '').trim();
    const isVid = Boolean(initialBoostPost.video_url && !initialBoostPost.image_url);
    setForm({
      ...INITIAL_WIZARD,
      boostedPostId: initialBoostPost.id || null,
      objective: 'boost_post',
      adFormat: isVid ? 'reel_video' : 'native_feed',
      headline: rawCaption.slice(0, 75) || 'Featured Post on Fortaa',
      bodyCopy: rawCaption.slice(0, 260),
      imageUrl: isVid ? '' : initialBoostPost.image_url || '',
      videoUrl: isVid ? initialBoostPost.video_url : '',
      destinationUrl: 'https://fortaa.com/dashboard',
    });
    setActiveTab('create');
    setWizardStep(2);
    onClearBoostPost?.();
  }, [initialBoostPost, onClearBoostPost]);

  const selectedCategoryMeta = useMemo(() => {
    const found = categories.find((c) => c.key === form.advertiserCategory || c.label === form.advertiserCategory);
    const strictKyc =
      found?.verificationLevel === 'strict_kyc' ||
      ['MLM Companies', 'Crypto & Trading'].includes(form.advertiserCategory);
    return { ...(found || {}), strictKyc };
  }, [categories, form.advertiserCategory]);

  const kycCategoryMeta = useMemo(() => {
    const found = categories.find((c) => c.key === kycForm.category || c.label === kycForm.category);
    const strictKyc =
      found?.verificationLevel === 'strict_kyc' ||
      ['MLM Companies', 'Crypto & Trading'].includes(kycForm.category);
    return { ...(found || {}), strictKyc };
  }, [categories, kycForm.category]);

  const hasBannedCopy = useMemo(() => {
    return BANNED_CLAIM_REGEX.test(`${form.headline} ${form.bodyCopy}`);
  }, [form.headline, form.bodyCopy]);

  const selectedPackage = useMemo(() => {
    return (
      packages.find((p) => p.id === form.packageId) ||
      packages[1] || {
        id: 'growth_pro',
        name: 'Growth Pro',
        priceInr: 999,
        durationDays: 7,
        estimatedReach: 14000,
      }
    );
  }, [packages, form.packageId]);

  const effectiveBudgetInr = useMemo(() => {
    if (form.pricingModel === 'fixed') return Number(selectedPackage?.priceInr || 999);
    return Math.max(100, Number(form.totalBudgetInr || 499));
  }, [form.pricingModel, form.totalBudgetInr, selectedPackage]);

  const handlePickAndUpload = async (field, isVideo = false) => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm?.granted) {
        showFeedback('Permission Required', 'Please grant media library access to upload ad media.');
        return;
      }
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: isVideo
          ? ImagePicker.MediaTypeOptions.Videos
          : ImagePicker.MediaTypeOptions.Images,
        quality: 0.85,
      });
      if (picked.canceled || !picked.assets?.length) return;
      const asset = picked.assets[0];
      setUploadingField(field);
      const uploadedUrl = await uploadMediaApi(asset.uri, isVideo, 'fortaa_ads', asset);
      if (!uploadedUrl) {
        showFeedback('Upload Failed', 'Could not upload creative media. Please try again.');
        return;
      }
      if (field === 'kyc_doc') {
        setKycForm((prev) => ({ ...prev, docProofUrl: uploadedUrl }));
      } else if (field === 'carousel_add') {
        setForm((prev) => ({
          ...prev,
          carouselItems: [
            ...(prev.carouselItems || []),
            {
              title: prev.headline || 'Featured Slide',
              imageUrl: uploadedUrl,
              targetUrl: prev.destinationUrl || 'https://fortaa.com',
              ctaText: prev.ctaLabel || 'Learn More',
            },
          ],
        }));
      } else {
        setForm((prev) => ({ ...prev, [field]: uploadedUrl }));
      }
    } catch (err) {
      showFeedback('Upload Error', err?.message || 'Failed to pick media.');
    } finally {
      setUploadingField('');
    }
  };

  const handleSaveKyc = async () => {
    if (!kycForm.businessName.trim()) {
      showFeedback('Missing Fields', 'Please enter Business / Brand Name.');
      return;
    }
    if (kycCategoryMeta.strictKyc) {
      if (!kycForm.gstOrRegNumber.trim() && !kycForm.docProofUrl.trim()) {
        showFeedback(
          'Document Required',
          'MLM Companies and Crypto & Trading advertisers must enter a GST / Registration Number or upload Proof.'
        );
        return;
      }
      if (!kycForm.riskDisclosureAccepted) {
        showFeedback(
          'Risk Disclosure Required',
          'Please accept the regulatory risk disclosure confirmation for restricted categories.'
        );
        return;
      }
    }
    setSubmitting(true);
    try {
      const res = await submitAdvertiserKycApi({
        userId,
        businessName: kycForm.businessName.trim(),
        category: kycForm.category,
        gstOrRegNumber: kycForm.gstOrRegNumber.trim(),
        websiteUrl: kycForm.websiteUrl.trim(),
        docProofUrl: kycForm.docProofUrl.trim(),
        riskDisclosureAccepted: kycForm.riskDisclosureAccepted,
      });
      if (res?.success) {
        showFeedback('KYC Updated ✅', res.message || 'Your advertiser KYC details were saved.');
        await loadData(false);
        setActiveTab('overview');
      } else {
        showFeedback('KYC Failed', res?.message || 'Unable to submit KYC.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleTopUpWallet = async () => {
    const amt = Number(topupAmount || 0);
    if (!Number.isFinite(amt) || amt < 100) {
      showFeedback('Invalid Amount', 'Minimum Ad Wallet top-up is ₹100.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await topUpAdWalletApi({
        userId,
        amountInr: amt,
        mode: 'sandbox',
      });
      if (res?.success) {
        setTopupModalOpen(false);
        showFeedback('Wallet Credited 💰', res.message || `₹${amt} added to your Fortaa Ad Wallet.`);
        await loadData(false);
      } else {
        showFeedback('Top-Up Failed', res?.message || 'Unable to process Ad Wallet top-up.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const buildCampaignPayload = () => {
    const targetingRoles = String(form.targetingRolesText || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    let mediaUrls = [];
    if (form.adFormat === 'carousel') {
      mediaUrls = Array.isArray(form.carouselItems) ? form.carouselItems : [];
    } else if (form.adFormat === 'reel_video') {
      if (form.videoUrl) mediaUrls.push(form.videoUrl);
      if (form.imageUrl) mediaUrls.push(form.imageUrl);
    } else if (form.imageUrl) {
      mediaUrls.push(form.imageUrl);
    }

    const placements =
      Array.isArray(form.placements) && form.placements.length > 0
        ? form.placements
        : ['home_feed', 'promotions_feed'];

    return {
      userId,
      id: form.editingCampaignId || undefined,
      boostedPostId: form.boostedPostId || undefined,
      objective: form.objective,
      advertiserCategory: form.advertiserCategory,
      adFormat: form.adFormat,
      headline: form.headline.trim(),
      bodyCopy: form.bodyCopy.trim(),
      ctaLabel: form.ctaLabel || 'Learn More',
      destinationUrl: form.destinationUrl.trim() || '/promotions',
      whatsappNumber: form.whatsappNumber.trim(),
      mediaUrls,
      targetingLocation: form.targetingLocation.trim() || 'Pan-India',
      targetingRoles,
      placements,
      pricingModel: form.pricingModel,
      packageId: form.pricingModel === 'fixed' ? form.packageId : null,
      totalBudgetInr: effectiveBudgetInr,
      dailyBudgetInr: Number(form.dailyBudgetInr || 0),
    };
  };

  const handleSaveDraftOnly = async () => {
    if (hasBannedCopy) {
      showFeedback('Policy Violation', 'Remove prohibited guaranteed-income or misleading claims first.');
      return;
    }
    if (!form.headline.trim()) {
      showFeedback('Missing Headline', 'Please enter an ad headline before saving.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await saveAdCampaignDraftApi(buildCampaignPayload());
      if (res?.success) {
        showFeedback('Draft Saved', 'Your ad draft is saved. Launch it anytime from My Campaigns.');
        setForm(INITIAL_WIZARD);
        setWizardStep(1);
        setActiveTab('overview');
        await loadData(false);
      } else {
        showFeedback('Save Failed', res?.message || 'Unable to save draft.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleLaunchAndCheckout = async (paymentMethod = 'wallet') => {
    if (hasBannedCopy) {
      showFeedback('Policy Violation', 'Remove prohibited guaranteed-income claims before launching.');
      return;
    }
    if (!form.headline.trim()) {
      showFeedback('Missing Headline', 'Please complete Step 2 creative headline.');
      return;
    }
    setSubmitting(true);
    try {
      const saveRes = await saveAdCampaignDraftApi(buildCampaignPayload());
      if (!saveRes?.success || !saveRes?.campaign?.id) {
        showFeedback('Campaign Error', saveRes?.message || 'Could not save campaign.');
        return;
      }
      const payRes = await checkoutAdCampaignApi(saveRes.campaign.id, {
        userId,
        paymentMethod,
      });
      if (payRes?.success) {
        showFeedback(
          'Submitted for Review 🚀',
          payRes.message || 'Your ad is now in PENDING_REVIEW and will go live right after admin approval.'
        );
        setForm(INITIAL_WIZARD);
        setWizardStep(1);
        setActiveTab('overview');
        await loadData(false);
      } else {
        showFeedback('Checkout Issue', payRes?.message || 'Unable to complete checkout.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCampaignControl = async (campaign, action) => {
    if (action === 'edit') {
      const rawMedia = Array.isArray(campaign.media_urls) ? campaign.media_urls : [];
      const firstMedia = typeof rawMedia[0] === 'string' ? rawMedia[0] : '';
      const isVid = Boolean(campaign.ad_format === 'reel_video' || /\.mp4|\.mov/i.test(firstMedia));
      const slides =
        campaign.ad_format === 'carousel'
          ? rawMedia.map((m) =>
              typeof m === 'string'
                ? { title: campaign.headline, imageUrl: m, targetUrl: campaign.destination_url, ctaText: campaign.cta_label }
                : m
            )
          : [];
      setForm({
        ...INITIAL_WIZARD,
        editingCampaignId: campaign.id,
        boostedPostId: campaign.boosted_post_id || null,
        advertiserCategory: campaign.advertiser_category || 'Product Brands',
        objective: campaign.objective || 'brand_awareness',
        adFormat: campaign.ad_format || 'native_feed',
        headline: campaign.headline || '',
        bodyCopy: campaign.body_copy || '',
        imageUrl: isVid ? '' : firstMedia,
        videoUrl: isVid ? firstMedia : '',
        carouselItems: slides,
        ctaLabel: campaign.cta_label || 'Learn More',
        destinationUrl: campaign.destination_url || 'https://fortaa.com',
        whatsappNumber: campaign.whatsapp_number || '',
        targetingLocation: campaign.targeting_location || 'Pan-India',
        targetingRolesText: Array.isArray(campaign.targeting_roles)
          ? campaign.targeting_roles.join(', ')
          : '',
        placements:
          Array.isArray(campaign.placements) && campaign.placements.length > 0
            ? campaign.placements.map((p) => (p === 'services_banner' ? 'services' : p))
            : ['home_feed', 'promotions_feed'],
        pricingModel: campaign.pricing_model || 'fixed',
        packageId: campaign.package_id || 'growth_pro',
        totalBudgetInr: String(campaign.total_budget_inr || 999),
        dailyBudgetInr: String(campaign.daily_budget_inr || 250),
      });
      setActiveTab('create');
      setWizardStep(2);
      return;
    }

    if (action === 'checkout') {
      setSubmitting(true);
      try {
        const payRes = await checkoutAdCampaignApi(campaign.id, { userId, paymentMethod: 'wallet' });
        if (payRes?.success) {
          showFeedback('Submitted 🚀', payRes.message || 'Campaign submitted for admin review.');
          await loadData(false);
        } else {
          showFeedback('Wallet Notice', payRes?.message || 'Unable to pay from wallet.');
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      const res = await controlAdCampaignApi(campaign.id, {
        userId,
        action,
        headline: campaign.headline,
        bodyCopy: campaign.body_copy,
      });
      if (res?.success) {
        showFeedback('Campaign Updated', `Status updated to ${res.status || action}.`);
        await loadData(false);
      } else {
        showFeedback('Action Failed', res?.message || 'Unable to update campaign.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const kycStatus = String(overview?.advertiserProfile?.kyc_status || 'unsubmitted').toLowerCase();
  const kycStyle = KYC_STYLE_MAP[kycStatus] || KYC_STYLE_MAP.unsubmitted;
  const walletBalance = Number(overview?.walletBalance ?? overview?.advertiserProfile?.wallet_balance ?? 0);
  const kpi = overview?.summary || {};
  const myCampaigns = Array.isArray(overview?.campaigns) ? overview.campaigns : [];
  const walletLedger = Array.isArray(overview?.transactions) ? overview.transactions : [];

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'web' ? undefined : 'padding'}
    >
      <UserHeader
        user={user}
        onNavigateToMessages={onNavigateToMessages}
        onNavigateToNotifications={onNavigateToNotifications}
        onNavigateToProfile={onNavigateToProfile}
        onNavigateToSettings={onNavigateToSettings}
        onLogout={onLogout}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadData(true)}
            colors={['#5321E8']}
          />
        }
      >
        <View style={styles.topRow}>
          <TouchableOpacity style={styles.backBtn} onPress={onBack} activeOpacity={0.75}>
            <Feather name="arrow-left" size={18} color="#1E1B4B" />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.topTitle}>Fortaa Ads</Text>
            <Text style={styles.topSub}>Self-Serve Native Business Promotions</Text>
          </View>
          <TouchableOpacity
            style={styles.walletChip}
            onPress={() => setTopupModalOpen(true)}
            activeOpacity={0.8}
          >
            <Feather name="credit-card" size={13} color="#5321E8" />
            <Text style={styles.walletChipText}>₹{walletBalance.toLocaleString('en-IN')}</Text>
            <Feather name="plus-circle" size={13} color="#5321E8" />
          </TouchableOpacity>
        </View>

        <View style={styles.tabsBar}>
          {[
            { key: 'overview', label: 'Campaigns', icon: 'bar-chart-2' },
            { key: 'create', label: 'Create Ad', icon: 'plus-square' },
            { key: 'kyc', label: 'KYC', icon: 'shield' },
          ].map((t) => {
            const active = activeTab === t.key;
            return (
              <TouchableOpacity
                key={t.key}
                style={[styles.tabPill, active && styles.tabPillActive]}
                onPress={() => setActiveTab(t.key)}
                activeOpacity={0.8}
              >
                <Feather name={t.icon} size={14} color={active ? '#FFFFFF' : '#475569'} />
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{t.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {loading ? (
          <View style={styles.centerLoader}>
            <ActivityIndicator size="large" color="#5321E8" />
            <Text style={styles.loaderLabel}>Loading Fortaa Ads Portal...</Text>
          </View>
        ) : activeTab === 'overview' ? (
          <View style={styles.sectionStack}>
            <LinearGradient
              colors={['#2E0362', '#5321E8', '#7C3AED']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.heroCard}
            >
              <View style={styles.heroTopRow}>
                <View style={[styles.statusBadge, { backgroundColor: kycStyle.bg }]}>
                  <Text style={[styles.statusBadgeText, { color: kycStyle.text }]}>{kycStyle.label}</Text>
                </View>
                <TouchableOpacity onPress={() => setActiveTab('kyc')}>
                  <Text style={styles.kycLinkText}>Manage KYC →</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.heroTitle}>Promote Your Brand on Fortaa</Text>
              <Text style={styles.heroSub}>
                Reach verified leaders, companies & buyers across Home Feed, Reels, and Banners.
              </Text>
              <View style={styles.heroActionsRow}>
                <TouchableOpacity
                  style={styles.heroPrimaryBtn}
                  onPress={() => {
                    setForm(INITIAL_WIZARD);
                    setWizardStep(1);
                    setActiveTab('create');
                  }}
                >
                  <Feather name="zap" size={15} color="#2E0362" />
                  <Text style={styles.heroPrimaryBtnText}>Launch New Ad</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.heroSecondaryBtn}
                  onPress={() => setTopupModalOpen(true)}
                >
                  <Text style={styles.heroSecondaryBtnText}>+ Add Funds</Text>
                </TouchableOpacity>
              </View>
            </LinearGradient>

            {adBundle?.campaigns?.length > 0 && (
              <FeedGoogleAdCard
                config={adBundle.config}
                campaigns={adBundle.campaigns}
                placement="promotions_feed"
                slotIndex={0}
                currentUserId={userId || null}
              />
            )}

            <View style={styles.kpiGrid}>
              {[
                { label: 'Active Ads', val: kpi.activeCampaigns || 0, icon: 'activity', color: '#059669' },
                { label: 'Impressions', val: (kpi.totalImpressions || 0).toLocaleString('en-IN'), icon: 'eye', color: '#5321E8' },
                { label: 'Clicks', val: (kpi.totalClicks || 0).toLocaleString('en-IN'), icon: 'mouse-pointer', color: '#0284C7' },
                { label: 'Ad Spend', val: `₹${Math.round(kpi.totalSpendInr || 0).toLocaleString('en-IN')}`, icon: 'trending-up', color: '#9F21FE' },
              ].map((item) => (
                <View key={item.label} style={styles.kpiCard}>
                  <View style={[styles.kpiIconWrap, { backgroundColor: `${item.color}15` }]}>
                    <Feather name={item.icon} size={15} color={item.color} />
                  </View>
                  <Text style={styles.kpiVal}>{item.val}</Text>
                  <Text style={styles.kpiLabel}>{item.label}</Text>
                </View>
              ))}
            </View>

            <View style={styles.panelCard}>
              <Text style={styles.panelTitle}>My Campaigns ({myCampaigns.length})</Text>
              {myCampaigns.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Feather name="layers" size={26} color="#94A3B8" />
                  <Text style={styles.emptyTitle}>No Campaigns Yet</Text>
                  <Text style={styles.emptySub}>
                    Create a Feed Card, Carousel, Banner, or Reel Ad starting at ₹499.
                  </Text>
                </View>
              ) : (
                myCampaigns.map((camp) => {
                  const st = STATUS_STYLE_MAP[camp.status] || STATUS_STYLE_MAP.DRAFT;
                  const impressions = Number(camp.impressions_count || 0);
                  const clicks = Number(camp.clicks_count || 0);
                  const ctr = impressions > 0 ? ((clicks / impressions) * 100).toFixed(2) : '0.00';
                  return (
                    <View key={camp.id} style={styles.campCard}>
                      <View style={styles.campHeader}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.campTitle} numberOfLines={1}>
                            {camp.headline}
                          </Text>
                          <Text style={styles.campMeta}>
                            {camp.ad_format} · {camp.advertiser_category} · ₹{camp.total_budget_inr}
                          </Text>
                        </View>
                        <View style={[styles.statusBadge, { backgroundColor: st.bg }]}>
                          <Text style={[styles.statusBadgeText, { color: st.text }]}>{st.label}</Text>
                        </View>
                      </View>

                      {camp.status === 'REJECTED' && !!camp.rejection_reason && (
                        <View style={styles.rejectReasonBox}>
                          <Feather name="alert-triangle" size={13} color="#B91C1C" />
                          <Text style={styles.rejectReasonText}>
                            Rejected: {camp.rejection_reason} (Budget auto-refunded to wallet)
                          </Text>
                        </View>
                      )}

                      <View style={styles.campMetricsRow}>
                        <Text style={styles.campStat}>👁 {impressions}</Text>
                        <Text style={styles.campStat}>👆 {clicks}</Text>
                        <Text style={styles.campStat}>CTR {ctr}%</Text>
                        <Text style={styles.campStat}>Spent ₹{Math.round(camp.spent_amount_inr || 0)}</Text>
                      </View>

                      <View style={styles.campActionsRow}>
                        {camp.status === 'DRAFT' && (
                          <TouchableOpacity
                            style={styles.campActionPrimary}
                            onPress={() => handleCampaignControl(camp, 'checkout')}
                          >
                            <Text style={styles.campActionPrimaryText}>Pay & Submit</Text>
                          </TouchableOpacity>
                        )}
                        {camp.status === 'ACTIVE' && (
                          <TouchableOpacity
                            style={styles.campActionBtn}
                            onPress={() => handleCampaignControl(camp, 'pause')}
                          >
                            <Text style={styles.campActionBtnText}>Pause</Text>
                          </TouchableOpacity>
                        )}
                        {camp.status === 'PAUSED' && (
                          <TouchableOpacity
                            style={styles.campActionPrimary}
                            onPress={() => handleCampaignControl(camp, 'resume')}
                          >
                            <Text style={styles.campActionPrimaryText}>Resume</Text>
                          </TouchableOpacity>
                        )}
                        {camp.status === 'REJECTED' && (
                          <TouchableOpacity
                            style={styles.campActionPrimary}
                            onPress={() => handleCampaignControl(camp, 'resubmit')}
                          >
                            <Text style={styles.campActionPrimaryText}>Resubmit</Text>
                          </TouchableOpacity>
                        )}
                        <TouchableOpacity
                          style={styles.campActionBtn}
                          onPress={() => handleCampaignControl(camp, 'edit')}
                        >
                          <Text style={styles.campActionBtnText}>Edit</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })
              )}
            </View>

            {walletLedger.length > 0 && (
              <View style={styles.panelCard}>
                <Text style={styles.panelTitle}>Recent Ad Wallet Transactions</Text>
                {walletLedger.slice(0, 6).map((tx) => {
                  const isDebit = tx.tx_type === 'campaign_debit';
                  return (
                    <View key={tx.id} style={styles.txRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.txTitle}>{tx.note || tx.tx_type}</Text>
                        <Text style={styles.txDate}>
                          {new Date(tx.created_at).toLocaleDateString('en-IN')}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.txAmt,
                          { color: isDebit ? '#DC2626' : '#059669' },
                        ]}
                      >
                        {isDebit ? '-' : '+'}₹{tx.amount_inr}
                      </Text>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        ) : activeTab === 'create' ? (
          <View style={styles.panelCard}>
            <View style={styles.wizardStepBar}>
              {[1, 2, 3, 4, 5].map((s) => (
                <TouchableOpacity
                  key={s}
                  style={[
                    styles.stepCircle,
                    wizardStep === s && styles.stepCircleActive,
                    wizardStep > s && styles.stepCircleDone,
                  ]}
                  onPress={() => setWizardStep(s)}
                >
                  <Text
                    style={[
                      styles.stepCircleText,
                      (wizardStep === s || wizardStep > s) && { color: '#FFFFFF' },
                    ]}
                  >
                    {s}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.wizardHeading}>
              {wizardStep === 1 && 'Step 1 · Category & Ad Format'}
              {wizardStep === 2 && 'Step 2 · Creative & Ad Copy'}
              {wizardStep === 3 && 'Step 3 · Audience Targeting'}
              {wizardStep === 4 && 'Step 4 · Budget & Pricing'}
              {wizardStep === 5 && 'Step 5 · Review & Launch'}
            </Text>

            {wizardStep === 1 && (
              <View style={styles.stepBody}>
                <Text style={styles.fieldLabel}>Advertiser Category</Text>
                <View style={styles.chipsWrap}>
                  {(categories.length
                    ? categories
                    : [
                        { key: 'Product Brands', label: 'Product Brands', verificationLevel: 'standard' },
                        { key: 'MLM Companies', label: 'MLM Companies', verificationLevel: 'strict_kyc' },
                        { key: 'Service Providers', label: 'Service Providers', verificationLevel: 'standard' },
                        { key: 'Crypto & Trading', label: 'Crypto & Trading', verificationLevel: 'strict_kyc' },
                      ]
                  ).map((cat) => {
                    const catName = cat.key || cat.label;
                    const selected = form.advertiserCategory === catName;
                    return (
                      <TouchableOpacity
                        key={catName}
                        style={[styles.choiceChip, selected && styles.choiceChipActive]}
                        onPress={() => setForm((p) => ({ ...p, advertiserCategory: catName }))}
                      >
                        <Text style={[styles.choiceChipText, selected && styles.choiceChipTextActive]}>
                          {cat.label || catName} {cat.verificationLevel === 'strict_kyc' ? '🔒' : ''}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {selectedCategoryMeta.strictKyc && (
                  <View style={styles.warningBox}>
                    <Feather name="shield" size={14} color="#92400E" />
                    <Text style={styles.warningText}>
                      Strict Compliance: Approved Advertiser KYC + GST + Risk Disclosure required before going live.
                    </Text>
                  </View>
                )}

                <Text style={styles.fieldLabel}>Campaign Objective</Text>
                <View style={styles.chipsWrap}>
                  {OBJECTIVE_OPTIONS.map((obj) => {
                    const selected = form.objective === obj.key;
                    return (
                      <TouchableOpacity
                        key={obj.key}
                        style={[styles.choiceChip, selected && styles.choiceChipActive]}
                        onPress={() => setForm((p) => ({ ...p, objective: obj.key }))}
                      >
                        <Text style={[styles.choiceChipText, selected && styles.choiceChipTextActive]}>
                          {obj.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={styles.fieldLabel}>Native Ad Format</Text>
                <View style={styles.formatGrid}>
                  {FORMAT_OPTIONS.map((fmt) => {
                    const selected = form.adFormat === fmt.id;
                    return (
                      <TouchableOpacity
                        key={fmt.id}
                        style={[styles.formatCard, selected && styles.formatCardActive]}
                        onPress={() => setForm((p) => ({ ...p, adFormat: fmt.id }))}
                      >
                        <Text style={[styles.formatTitle, selected && { color: '#5321E8' }]}>
                          {fmt.label}
                        </Text>
                        <Text style={styles.formatDesc}>{fmt.desc}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <View style={styles.inlineFormatPreviewBox}>
                  <Text style={styles.inlineFormatPreviewLabel}>
                    LIVE LAYOUT PREVIEW ({form.adFormat.replace('_', ' ').toUpperCase()})
                  </Text>
                  {form.adFormat === 'reel_video' ? (
                    <LinearGradient colors={['#0F0728', '#2E0362']} style={styles.inlineReelMock}>
                      <Feather name="play-circle" size={26} color="#C4B5FD" />
                      <Text style={styles.inlineMockTitle}>9:16 Reel Video Preview</Text>
                      <Text style={styles.inlineMockSub}>Full-screen vertical video + CTA overlay</Text>
                    </LinearGradient>
                  ) : form.adFormat === 'banner' ? (
                    <LinearGradient colors={['#2E0362', '#5A2CE4', '#9F21FE']} style={styles.inlineBannerMock}>
                      <Text style={styles.inlineMockBadge}>SPONSORED BANNER · 16:5 WIDE</Text>
                      <Text style={styles.inlineMockTitle}>16:5 Wide Display Banner Preview</Text>
                      <Text style={styles.inlineMockSub}>Dashboard, Feed breaks &amp; Promotions slot</Text>
                    </LinearGradient>
                  ) : form.adFormat === 'carousel' ? (
                    <View style={styles.inlineCarouselRow}>
                      {[1, 2, 3].map((n) => (
                        <LinearGradient key={n} colors={['#1E0B4B', '#5B21B6']} style={styles.inlineCarouselTile}>
                          <Feather name="layers" size={16} color="#DDD6FE" />
                          <Text style={styles.inlineCarouselTileText}>Slide {n}</Text>
                        </LinearGradient>
                      ))}
                    </View>
                  ) : (
                    <LinearGradient colors={['#12093A', '#4C1D95']} style={styles.inlineBannerMock}>
                      <Feather name="image" size={20} color="#C4B5FD" />
                      <Text style={styles.inlineMockTitle}>1:1 / 16:9 Feed Media Preview</Text>
                      <Text style={styles.inlineMockSub}>Image/Video + Headline + CTA inside feed</Text>
                    </LinearGradient>
                  )}
                </View>
              </View>
            )}

            {wizardStep === 2 && (
              <View style={styles.stepBody}>
                {hasBannedCopy && (
                  <View style={styles.errorBox}>
                    <Feather name="alert-octagon" size={15} color="#B91C1C" />
                    <Text style={styles.errorText}>
                      Policy Block: Remove claims like "guaranteed income", "100% return", or "get rich quick".
                    </Text>
                  </View>
                )}

                <Text style={styles.fieldLabel}>Ad Headline *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. Grow Your Direct Selling Brand Across India"
                  value={form.headline}
                  onChangeText={(v) => setForm((p) => ({ ...p, headline: v }))}
                />

                <Text style={styles.fieldLabel}>Description / Body Copy</Text>
                <TextInput
                  style={[styles.input, { height: 84, textAlignVertical: 'top' }]}
                  multiline
                  placeholder="Describe your product, opportunity, or event clearly..."
                  value={form.bodyCopy}
                  onChangeText={(v) => setForm((p) => ({ ...p, bodyCopy: v }))}
                />

                <Text style={styles.fieldLabel}>Creative Media</Text>
                <View style={styles.mediaUploadRow}>
                  <TouchableOpacity
                    style={styles.uploadBtn}
                    onPress={() => handlePickAndUpload('imageUrl', false)}
                    disabled={!!uploadingField}
                  >
                    <Feather name="image" size={15} color="#5321E8" />
                    <Text style={styles.uploadBtnText}>
                      {uploadingField === 'imageUrl' ? 'Uploading...' : 'Upload Image'}
                    </Text>
                  </TouchableOpacity>
                  {form.adFormat === 'reel_video' && (
                    <TouchableOpacity
                      style={styles.uploadBtn}
                      onPress={() => handlePickAndUpload('videoUrl', true)}
                      disabled={!!uploadingField}
                    >
                      <Feather name="video" size={15} color="#5321E8" />
                      <Text style={styles.uploadBtnText}>
                        {uploadingField === 'videoUrl' ? 'Uploading...' : 'Upload Video'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>

                {!!form.imageUrl && (
                  <Image source={{ uri: form.imageUrl }} style={styles.uploadedThumb} resizeMode="cover" />
                )}

                {form.adFormat === 'carousel' && (
                  <View style={styles.carouselBox}>
                    <View style={styles.carouselHead}>
                      <Text style={styles.fieldLabel}>
                        Carousel Slides ({(form.carouselItems || []).length})
                      </Text>
                      <TouchableOpacity
                        style={styles.addSlideBtn}
                        onPress={() => handlePickAndUpload('carousel_add', false)}
                        disabled={!!uploadingField}
                      >
                        <Text style={styles.addSlideBtnText}>+ Add Slide</Text>
                      </TouchableOpacity>
                    </View>
                    {(form.carouselItems || []).map((slide, idx) => (
                      <View key={idx} style={styles.slideItem}>
                        <Image source={{ uri: slide.imageUrl }} style={styles.slideThumb} />
                        <TextInput
                          style={[styles.input, { flex: 1, marginBottom: 0 }]}
                          value={slide.title}
                          onChangeText={(val) =>
                            setForm((p) => {
                              const next = [...(p.carouselItems || [])];
                              next[idx] = { ...next[idx], title: val };
                              return { ...p, carouselItems: next };
                            })
                          }
                          placeholder={`Slide ${idx + 1} title`}
                        />
                      </View>
                    ))}
                  </View>
                )}

                <Text style={styles.fieldLabel}>Call-To-Action Button</Text>
                <View style={styles.chipsWrap}>
                  {CTA_OPTIONS.map((cta) => {
                    const selected = form.ctaLabel === cta;
                    return (
                      <TouchableOpacity
                        key={cta}
                        style={[styles.choiceChip, selected && styles.choiceChipActive]}
                        onPress={() => setForm((p) => ({ ...p, ctaLabel: cta }))}
                      >
                        <Text style={[styles.choiceChipText, selected && styles.choiceChipTextActive]}>
                          {cta}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {form.objective === 'whatsapp_leads' ? (
                  <>
                    <Text style={styles.fieldLabel}>WhatsApp Lead Number (with 91)</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="phone-pad"
                      placeholder="e.g. 919876543210"
                      value={form.whatsappNumber}
                      onChangeText={(v) => setForm((p) => ({ ...p, whatsappNumber: v }))}
                    />
                  </>
                ) : (
                  <>
                    <Text style={styles.fieldLabel}>Destination URL</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="https://fortaa.com/..."
                      autoCapitalize="none"
                      value={form.destinationUrl}
                      onChangeText={(v) => setForm((p) => ({ ...p, destinationUrl: v }))}
                    />
                  </>
                )}

                <TouchableOpacity
                  style={styles.previewTriggerBtn}
                  onPress={() => setPreviewOpen(true)}
                >
                  <Feather name="eye" size={15} color="#5321E8" />
                  <Text style={styles.previewTriggerText}>Preview Native Ad Card</Text>
                </TouchableOpacity>
              </View>
            )}

            {wizardStep === 3 && (
              <View style={styles.stepBody}>
                <Text style={styles.fieldLabel}>Target Location</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. Pan-India, Maharashtra, Delhi NCR, Indore"
                  value={form.targetingLocation}
                  onChangeText={(v) => setForm((p) => ({ ...p, targetingLocation: v }))}
                />

                <Text style={styles.fieldLabel}>Target Audience Interests / Roles</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. Leaders, Entrepreneurs, Product Sellers"
                  value={form.targetingRolesText}
                  onChangeText={(v) => setForm((p) => ({ ...p, targetingRolesText: v }))}
                />

                <Text style={styles.fieldLabel}>Target Placements</Text>
                <View style={styles.chipsWrap}>
                  {PLACEMENT_OPTIONS.map((pl) => {
                    const active = (form.placements || []).includes(pl.id);
                    return (
                      <TouchableOpacity
                        key={pl.id}
                        style={[styles.choiceChip, active && styles.choiceChipActive]}
                        onPress={() =>
                          setForm((p) => {
                            const cur = Array.isArray(p.placements) ? p.placements : [];
                            const exists = cur.includes(pl.id);
                            if (exists && cur.length <= 1) return p;
                            return {
                              ...p,
                              placements: exists ? cur.filter((x) => x !== pl.id) : [...cur, pl.id],
                            };
                          })
                        }
                      >
                        <Text style={[styles.choiceChipText, active && styles.choiceChipTextActive]}>
                          {pl.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {wizardStep === 4 && (
              <View style={styles.stepBody}>
                <Text style={styles.fieldLabel}>Billing Model</Text>
                <View style={styles.chipsWrap}>
                  {[
                    { key: 'fixed', label: 'Fixed Boost Package' },
                    { key: 'cpm', label: `CPM · ₹${rates.cpmInr || 60} / 1,000 Views` },
                    { key: 'cpc', label: `CPC · ₹${rates.cpcInr || 4} / Click` },
                  ].map((bm) => {
                    const selected = form.pricingModel === bm.key;
                    return (
                      <TouchableOpacity
                        key={bm.key}
                        style={[styles.choiceChip, selected && styles.choiceChipActive]}
                        onPress={() => setForm((p) => ({ ...p, pricingModel: bm.key }))}
                      >
                        <Text style={[styles.choiceChipText, selected && styles.choiceChipTextActive]}>
                          {bm.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {form.pricingModel === 'fixed' ? (
                  <View style={{ gap: 10, marginTop: 6 }}>
                    {packages.map((pkg) => {
                      const selected = form.packageId === pkg.id;
                      return (
                        <TouchableOpacity
                          key={pkg.id}
                          style={[styles.pkgCard, selected && styles.pkgCardActive]}
                          onPress={() => setForm((p) => ({ ...p, packageId: pkg.id }))}
                        >
                          <View style={styles.pkgRow}>
                            <Text style={styles.pkgName}>{pkg.name}</Text>
                            <Text style={styles.pkgPrice}>₹{pkg.priceInr}</Text>
                          </View>
                          <Text style={styles.pkgMeta}>
                            {pkg.durationDays} Days · Est. {(pkg.estimatedReach || 0).toLocaleString('en-IN')} Reach
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ) : (
                  <View style={{ flexDirection: 'row', gap: 12, marginTop: 6 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>Total Budget (₹ INR)</Text>
                      <TextInput
                        style={styles.input}
                        keyboardType="numeric"
                        value={form.totalBudgetInr}
                        onChangeText={(v) => setForm((p) => ({ ...p, totalBudgetInr: v }))}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>Daily Cap (₹ INR)</Text>
                      <TextInput
                        style={styles.input}
                        keyboardType="numeric"
                        value={form.dailyBudgetInr}
                        onChangeText={(v) => setForm((p) => ({ ...p, dailyBudgetInr: v }))}
                      />
                    </View>
                  </View>
                )}
              </View>
            )}

            {wizardStep === 5 && (
              <View style={styles.stepBody}>
                <View style={styles.summaryCard}>
                  <Text style={styles.summaryLine}>Headline: {form.headline || '—'}</Text>
                  <Text style={styles.summaryLine}>Format: {form.adFormat}</Text>
                  <Text style={styles.summaryLine}>Category: {form.advertiserCategory}</Text>
                  <Text style={styles.summaryLine}>
                    Pricing: {form.pricingModel.toUpperCase()} · ₹{effectiveBudgetInr}
                  </Text>
                  <Text style={styles.summaryLine}>
                    Ad Wallet Balance: ₹{walletBalance.toLocaleString('en-IN')}
                  </Text>
                </View>

                <TouchableOpacity
                  style={styles.launchWalletBtn}
                  onPress={() => handleLaunchAndCheckout('wallet')}
                  disabled={submitting}
                >
                  <Text style={styles.launchWalletBtnText}>
                    {submitting
                      ? 'Submitting...'
                      : `Pay ₹${effectiveBudgetInr} via Ad Wallet & Submit`}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.launchDirectBtn}
                  onPress={() => handleLaunchAndCheckout('sandbox')}
                  disabled={submitting}
                >
                  <Text style={styles.launchDirectBtnText}>
                    Instant Checkout (Test / Gateway) →
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.saveDraftBtn}
                  onPress={handleSaveDraftOnly}
                  disabled={submitting}
                >
                  <Text style={styles.saveDraftBtnText}>Save as Draft Only</Text>
                </TouchableOpacity>
              </View>
            )}

            <View style={styles.wizardFooter}>
              <TouchableOpacity
                style={[styles.navBtn, wizardStep === 1 && { opacity: 0.4 }]}
                disabled={wizardStep === 1}
                onPress={() => setWizardStep((s) => Math.max(1, s - 1))}
              >
                <Text style={styles.navBtnText}>← Back</Text>
              </TouchableOpacity>
              {wizardStep < 5 && (
                <TouchableOpacity
                  style={styles.navPrimaryBtn}
                  onPress={() => setWizardStep((s) => Math.min(5, s + 1))}
                >
                  <Text style={styles.navPrimaryBtnText}>Next Step →</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        ) : (
          <View style={styles.panelCard}>
            <View style={styles.kycHeaderRow}>
              <Text style={styles.panelTitle}>Advertiser KYC & Compliance</Text>
              <View style={[styles.statusBadge, { backgroundColor: kycStyle.bg }]}>
                <Text style={[styles.statusBadgeText, { color: kycStyle.text }]}>{kycStyle.label}</Text>
              </View>
            </View>
            <Text style={styles.kycHelp}>
              Verified advertisers get faster approvals. MLM Companies and Crypto & Trading advertisers require GST / Registration Proof & Risk Disclosure before campaigns go live.
            </Text>

            <Text style={styles.fieldLabel}>Business / Brand Name *</Text>
            <TextInput
              style={styles.input}
              placeholder="Registered business or leader brand name"
              value={kycForm.businessName}
              onChangeText={(v) => setKycForm((p) => ({ ...p, businessName: v }))}
            />

            <Text style={styles.fieldLabel}>Primary Advertiser Category</Text>
            <View style={styles.chipsWrap}>
              {(categories.length
                ? categories
                : [
                    { key: 'Product Brands', label: 'Product Brands', verificationLevel: 'standard' },
                    { key: 'MLM Companies', label: 'MLM Companies', verificationLevel: 'strict_kyc' },
                    { key: 'Service Providers', label: 'Service Providers', verificationLevel: 'standard' },
                    { key: 'Crypto & Trading', label: 'Crypto & Trading', verificationLevel: 'strict_kyc' },
                  ]
              ).map((cat) => {
                const catName = cat.key || cat.label;
                const selected = kycForm.category === catName;
                return (
                  <TouchableOpacity
                    key={catName}
                    style={[styles.choiceChip, selected && styles.choiceChipActive]}
                    onPress={() => setKycForm((p) => ({ ...p, category: catName }))}
                  >
                    <Text style={[styles.choiceChipText, selected && styles.choiceChipTextActive]}>
                      {cat.label || catName} {cat.verificationLevel === 'strict_kyc' ? '🔒' : ''}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.fieldLabel}>
              GST / PAN / Registration Number {kycCategoryMeta.strictKyc ? '(Mandatory *)' : '(Optional)'}
            </Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. 22AAAAA0000A1Z5 or ABCDE1234F"
              autoCapitalize="characters"
              value={kycForm.gstOrRegNumber}
              onChangeText={(v) => setKycForm((p) => ({ ...p, gstOrRegNumber: v }))}
            />

            <Text style={styles.fieldLabel}>Official Website URL (Optional)</Text>
            <TextInput
              style={styles.input}
              placeholder="https://yourcompany.com"
              autoCapitalize="none"
              value={kycForm.websiteUrl}
              onChangeText={(v) => setKycForm((p) => ({ ...p, websiteUrl: v }))}
            />

            <TouchableOpacity
              style={styles.uploadBtn}
              onPress={() => handlePickAndUpload('kyc_doc', false)}
              disabled={!!uploadingField}
            >
              <Feather name="upload" size={15} color="#5321E8" />
              <Text style={styles.uploadBtnText}>
                {uploadingField === 'kyc_doc'
                  ? 'Uploading Document...'
                  : kycForm.docProofUrl
                  ? 'Replace Verification Document ✓'
                  : 'Upload PAN / GST / Registration Proof'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.checkboxRow}
              onPress={() =>
                setKycForm((p) => ({ ...p, riskDisclosureAccepted: !p.riskDisclosureAccepted }))
              }
            >
              <View
                style={[
                  styles.checkboxBox,
                  kycForm.riskDisclosureAccepted && styles.checkboxBoxChecked,
                ]}
              >
                {kycForm.riskDisclosureAccepted && <Feather name="check" size={13} color="#FFFFFF" />}
              </View>
              <Text style={styles.checkboxLabel}>
                I confirm my ads contain no guaranteed income / false return claims and follow Fortaa & regulatory risk disclosure norms.
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.launchWalletBtn}
              onPress={handleSaveKyc}
              disabled={submitting}
            >
              <Text style={styles.launchWalletBtnText}>
                {submitting ? 'Submitting KYC...' : 'Submit Advertiser KYC'}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      <Modal
        visible={topupModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setTopupModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Add Funds to Fortaa Ad Wallet</Text>
            <Text style={styles.modalSub}>Current Balance: ₹{walletBalance.toLocaleString('en-IN')}</Text>
            <View style={styles.chipsWrap}>
              {['500', '1000', '2500', '5000'].map((amt) => (
                <TouchableOpacity
                  key={amt}
                  style={[styles.choiceChip, topupAmount === amt && styles.choiceChipActive]}
                  onPress={() => setTopupAmount(amt)}
                >
                  <Text
                    style={[
                      styles.choiceChipText,
                      topupAmount === amt && styles.choiceChipTextActive,
                    ]}
                  >
                    +₹{amt}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              value={topupAmount}
              onChangeText={setTopupAmount}
              placeholder="Custom amount in INR"
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity
                style={[styles.navBtn, { flex: 1, alignItems: 'center' }]}
                onPress={() => setTopupModalOpen(false)}
              >
                <Text style={styles.navBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.navPrimaryBtn, { flex: 1, alignItems: 'center' }]}
                onPress={handleTopUpWallet}
                disabled={submitting}
              >
                <Text style={styles.navPrimaryBtnText}>
                  {submitting ? 'Processing...' : 'Add Balance'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={previewOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setPreviewOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.previewHeadRow}>
              <Text style={styles.modalTitle}>Live Native Preview ({form.adFormat})</Text>
              <TouchableOpacity onPress={() => setPreviewOpen(false)}>
                <Feather name="x" size={20} color="#475569" />
              </TouchableOpacity>
            </View>
            <View style={styles.previewAdCard}>
              <View style={styles.previewAuthorRow}>
                <LinearGradient colors={['#30027E', '#7C3AED']} style={styles.previewAvatar}>
                  <Text style={{ color: '#fff', fontWeight: '800', fontSize: 12 }}>
                    {(kycForm.businessName || user?.name || 'F')[0].toUpperCase()}
                  </Text>
                </LinearGradient>
                <View>
                  <Text style={{ fontWeight: '700', color: '#0F172A', fontSize: 13 }}>
                    {kycForm.businessName || user?.name || 'Fortaa Advertiser'}
                  </Text>
                  <Text style={{ fontSize: 11, color: '#6D28D9', fontWeight: '600' }}>
                    Sponsored · {form.advertiserCategory}
                  </Text>
                </View>
              </View>
              {form.imageUrl ? (
                <Image source={{ uri: form.imageUrl }} style={styles.previewImg} resizeMode="cover" />
              ) : form.adFormat === 'carousel' ? (
                <View style={styles.inlineCarouselRow}>
                  {(form.carouselItems?.length ? form.carouselItems : [1, 2, 3]).map((s, idx) => (
                    <LinearGradient key={idx} colors={['#1E0B4B', '#5B21B6']} style={styles.inlineCarouselTile}>
                      <Feather name="layers" size={16} color="#DDD6FE" />
                      <Text style={styles.inlineCarouselTileText}>
                        {typeof s === 'object' && s?.title ? s.title : `Slide ${idx + 1}`}
                      </Text>
                    </LinearGradient>
                  ))}
                </View>
              ) : (
                <LinearGradient
                  colors={
                    form.adFormat === 'banner'
                      ? ['#2E0362', '#5A2CE4', '#9F21FE']
                      : ['#12093A', '#4C1D95']
                  }
                  style={form.adFormat === 'reel_video' ? styles.inlineReelMock : styles.inlineBannerMock}
                >
                  <Feather
                    name={form.adFormat === 'reel_video' ? 'play-circle' : form.adFormat === 'banner' ? 'monitor' : 'image'}
                    size={22}
                    color="#DDD6FE"
                  />
                  <Text style={styles.inlineMockTitle}>
                    {form.adFormat === 'reel_video'
                      ? '9:16 Reel Video Preview'
                      : form.adFormat === 'banner'
                      ? '16:5 Wide Display Banner Preview'
                      : '1:1 / 16:9 Native Feed Media Preview'}
                  </Text>
                </LinearGradient>
              )}
              <Text style={styles.previewHeadline}>
                {form.headline || 'Your Compelling Ad Headline Here'}
              </Text>
              {!!form.bodyCopy && <Text style={styles.previewDesc}>{form.bodyCopy}</Text>}
              <View style={styles.previewCtaBar}>
                <Text style={styles.previewDomain} numberOfLines={1}>
                  {form.destinationUrl || 'fortaa.com'}
                </Text>
                <View style={styles.previewCtaPill}>
                  <Text style={styles.previewCtaText}>{form.ctaLabel || 'Learn More'}</Text>
                </View>
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F5F2F2' },
  scrollContent: { padding: 14, paddingBottom: 90, gap: 12 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  topTitle: { fontSize: 19, fontWeight: '800', color: '#1E1B4B' },
  topSub: { fontSize: 11.5, color: '#64748B', fontWeight: '500' },
  walletChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DDD6FE',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
  },
  walletChipText: { fontSize: 12.5, fontWeight: '800', color: '#5321E8' },

  tabsBar: { flexDirection: 'row', gap: 8 },
  tabPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  tabPillActive: { backgroundColor: '#5321E8', borderColor: '#5321E8' },
  tabText: { fontSize: 12.5, fontWeight: '700', color: '#475569' },
  tabTextActive: { color: '#FFFFFF' },

  centerLoader: { paddingVertical: 60, alignItems: 'center', gap: 10 },
  loaderLabel: { fontSize: 13, color: '#64748B', fontWeight: '600' },
  sectionStack: { gap: 12 },

  heroCard: { borderRadius: 18, padding: 18, gap: 8 },
  heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  kycLinkText: { color: '#E9D5FF', fontSize: 12, fontWeight: '700' },
  heroTitle: { fontSize: 19, fontWeight: '800', color: '#FFFFFF' },
  heroSub: { fontSize: 12.5, color: '#EDE9FE', lineHeight: 18 },
  heroActionsRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  heroPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  heroPrimaryBtnText: { fontSize: 13, fontWeight: '800', color: '#2E0362' },
  heroSecondaryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.45)',
  },
  heroSecondaryBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },

  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  kpiCard: {
    width: '48.7%',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 4,
  },
  kpiIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiVal: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  kpiLabel: { fontSize: 11.5, color: '#64748B', fontWeight: '600' },

  panelCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 15,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  panelTitle: { fontSize: 15.5, fontWeight: '800', color: '#1E1B4B' },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  statusBadgeText: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.3 },

  emptyBox: { alignItems: 'center', paddingVertical: 22, gap: 6 },
  emptyTitle: { fontSize: 14, fontWeight: '700', color: '#334155' },
  emptySub: { fontSize: 12, color: '#64748B', textAlign: 'center' },

  campCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    gap: 8,
    backgroundColor: '#FAFAFF',
  },
  campHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  campTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  campMeta: { fontSize: 11.5, color: '#64748B', marginTop: 2 },
  rejectReasonBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF2F2',
    padding: 8,
    borderRadius: 8,
  },
  rejectReasonText: { flex: 1, fontSize: 11.5, color: '#B91C1C', fontWeight: '600' },
  campMetricsRow: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 },
  campStat: { fontSize: 11.5, fontWeight: '600', color: '#334155' },
  campActionsRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  campActionPrimary: {
    backgroundColor: '#5321E8',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
  },
  campActionPrimaryText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  campActionBtn: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
  },
  campActionBtnText: { color: '#334155', fontSize: 12, fontWeight: '600' },

  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  txTitle: { fontSize: 12.5, fontWeight: '600', color: '#0F172A' },
  txDate: { fontSize: 11, color: '#94A3B8' },
  txAmt: { fontSize: 13.5, fontWeight: '800' },

  wizardStepBar: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  stepCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCircleActive: { backgroundColor: '#5321E8' },
  stepCircleDone: { backgroundColor: '#059669' },
  stepCircleText: { fontSize: 12.5, fontWeight: '800', color: '#475569' },
  wizardHeading: { fontSize: 15, fontWeight: '800', color: '#1E1B4B' },
  stepBody: { gap: 8 },

  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#334155', marginTop: 4 },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: '#0F172A',
  },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  choiceChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  choiceChipActive: { backgroundColor: '#EDE9FE', borderColor: '#5321E8' },
  choiceChipText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  choiceChipTextActive: { color: '#5321E8', fontWeight: '800' },

  formatGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  formatCard: {
    width: '48.7%',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    padding: 10,
    backgroundColor: '#FFFFFF',
  },
  formatCardActive: { borderColor: '#5321E8', backgroundColor: '#F5F3FF' },
  formatTitle: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
  formatDesc: { fontSize: 11, color: '#64748B', marginTop: 2 },

  warningBox: {
    flexDirection: 'row',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  warningText: { flex: 1, fontSize: 11.5, color: '#92400E', lineHeight: 16 },
  errorBox: {
    flexDirection: 'row',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorText: { flex: 1, fontSize: 12, color: '#B91C1C', fontWeight: '600' },

  mediaUploadRow: { flexDirection: 'row', gap: 8 },
  uploadBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#8B5CF6',
    borderRadius: 10,
    paddingVertical: 11,
    backgroundColor: '#FAF5FF',
  },
  uploadBtnText: { fontSize: 12.5, fontWeight: '700', color: '#5321E8' },
  uploadedThumb: { width: '100%', height: 150, borderRadius: 10 },

  carouselBox: { gap: 8, padding: 10, borderRadius: 10, backgroundColor: '#F8FAFC' },
  carouselHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  addSlideBtn: {
    backgroundColor: '#5321E8',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  addSlideBtnText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '700' },
  slideItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  slideThumb: { width: 42, height: 42, borderRadius: 6 },

  previewTriggerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#DDD6FE',
    backgroundColor: '#F5F3FF',
  },
  previewTriggerText: { fontSize: 12.5, fontWeight: '700', color: '#5321E8' },

  pkgCard: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    padding: 12,
    backgroundColor: '#FFFFFF',
  },
  pkgCardActive: { borderColor: '#5321E8', backgroundColor: '#F5F3FF' },
  pkgRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pkgName: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  pkgPrice: { fontSize: 15, fontWeight: '800', color: '#5321E8' },
  pkgMeta: { fontSize: 11.5, color: '#64748B', marginTop: 3 },

  summaryCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    gap: 5,
  },
  summaryLine: { fontSize: 12.5, color: '#1E293B', fontWeight: '600' },

  launchWalletBtn: {
    backgroundColor: '#5321E8',
    paddingVertical: 13,
    borderRadius: 11,
    alignItems: 'center',
  },
  launchWalletBtnText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' },
  launchDirectBtn: {
    backgroundColor: '#059669',
    paddingVertical: 12,
    borderRadius: 11,
    alignItems: 'center',
  },
  launchDirectBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  saveDraftBtn: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingVertical: 11,
    borderRadius: 11,
    alignItems: 'center',
  },
  saveDraftBtnText: { color: '#475569', fontSize: 13, fontWeight: '700' },

  wizardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  navBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  navBtnText: { fontSize: 13, fontWeight: '700', color: '#475569' },
  navPrimaryBtn: {
    backgroundColor: '#5321E8',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 9,
  },
  navPrimaryBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },

  kycHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  kycHelp: { fontSize: 12, color: '#64748B', lineHeight: 17 },
  checkboxRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', marginVertical: 4 },
  checkboxBox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  checkboxBoxChecked: { backgroundColor: '#5321E8', borderColor: '#5321E8' },
  checkboxLabel: { flex: 1, fontSize: 12, color: '#334155', lineHeight: 17 },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    gap: 10,
  },
  modalTitle: { fontSize: 15.5, fontWeight: '800', color: '#0F172A' },
  modalSub: { fontSize: 12.5, color: '#64748B' },
  previewHeadRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  previewAdCard: {
    borderWidth: 1,
    borderColor: '#DDD6FE',
    borderRadius: 12,
    padding: 12,
    gap: 8,
    backgroundColor: '#FFFFFF',
  },
  previewAuthorRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  previewAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewImg: { width: '100%', height: 155, borderRadius: 10 },
  previewHeadline: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  previewDesc: { fontSize: 12, color: '#475569' },
  previewCtaBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  previewDomain: { flex: 1, fontSize: 11.5, color: '#64748B', marginRight: 8 },
  previewCtaPill: {
    backgroundColor: '#5321E8',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  previewCtaText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '700' },
  inlineFormatPreviewBox: {
    marginTop: 6,
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  inlineFormatPreviewLabel: { fontSize: 11, fontWeight: '800', color: '#5321E8', letterSpacing: 0.4 },
  inlineBannerMock: {
    borderRadius: 10,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 110,
  },
  inlineReelMock: {
    borderRadius: 12,
    padding: 18,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 160,
  },
  inlineMockBadge: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#F5F3FF',
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 99,
  },
  inlineMockTitle: { fontSize: 13, fontWeight: '800', color: '#FFFFFF', textAlign: 'center' },
  inlineMockSub: { fontSize: 11, color: '#DDD6FE', textAlign: 'center' },
  inlineCarouselRow: { flexDirection: 'row', gap: 8 },
  inlineCarouselTile: {
    flex: 1,
    minHeight: 92,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    padding: 8,
  },
  inlineCarouselTileText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
});
