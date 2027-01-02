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
  Platform,
  Linking,
  Animated,
} from 'react-native';
import { Feather, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import UserHeader from '../components/UserHeader';
import ServiceChatModal from '../components/ServiceChatModal';
import FortaaShareModal from '../components/FortaaShareModal';
import FeedGoogleAdCard from '../components/FeedGoogleAdCard';
import {
  getServiceProvidersApi,
  getPublicAdConfigApi,
  getServiceProviderDetailApi,
  registerServiceProviderApi,
  updateServiceProviderApi,
  createServiceOfferingApi,
  updateServiceOfferingApi,
  deleteServiceOfferingApi,
  toggleFollowServiceProviderApi,
  bookServiceOfferingApi,
  getServiceConversationsApi,
  addServiceReviewApi,
  updateServiceReviewApi,
  deleteServiceReviewApi,
  toggleLikeServiceReviewApi,
  addServicePortfolioItemApi,
  deleteServicePortfolioItemApi,
  uploadMediaApi,
  sendEmailOtpApi,
  verifyEmailOtpApi,
  sendWhatsAppOtpApi,
  verifyWhatsAppOtpApi,
  checkWhatsAppVerificationStatusApi,
} from '../services/api';
import { processMobilePayment, parsePriceToInr, fetchMobileCheckoutEnabled } from '../services/payment';

function showNotice(title, message) {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.alert === 'function') {
    window.alert(message ? `${title}\n\n${message}` : title);
  } else {
    Alert.alert(title, message);
  }
}

function cleanPriceDisplay(rawPrice) {
  return String(rawPrice || '')
    .trim()
    .replace(/^[A-Za-z]+\s*(?=[₹$€£])/, '');
}

const SPECIALIZATION_OPTIONS = [
  'Digital Marketing Specialist',
  'SEO & Content Strategist',
  'Social Media Marketing Expert',
  'Web & App Developer',
  'Business & Direct Selling Coach',
  'Sales & Lead Generation Expert',
  'Health & Wellness Advisor',
  'Financial & Tax Consultant',
  'Legal & Compliance Advisor',
  'Graphic & Video Designer',
  'Other',
];

const COUNTRY_OPTIONS = [
  'India',
  'United Arab Emirates',
  'United States',
  'United Kingdom',
  'Singapore',
  'Canada',
  'Australia',
  'Other',
];

const COUNTRY_DISTRICTS = {
  India: [
    'Indore',
    'Bhopal',
    'Ujjain',
    'Dewas',
    'Jabalpur',
    'Gwalior',
    'Ratlam',
    'Sagar',
    'Rewa',
    'Satna',
    'Mumbai',
    'Pune',
    'Nagpur',
    'Nashik',
    'Thane',
    'Delhi',
    'Gurugram',
    'Gautam Buddha Nagar',
    'Faridabad',
    'Ghaziabad',
    'Bengaluru Urban',
    'Mysuru',
    'Hyderabad',
    'Chennai',
    'Coimbatore',
    'Ahmedabad',
    'Surat',
    'Vadodara',
    'Rajkot',
    'Jaipur',
    'Jodhpur',
    'Udaipur',
    'Kota',
    'Lucknow',
    'Kanpur',
    'Varanasi',
    'Agra',
    'Kolkata',
    'Patna',
    'Ranchi',
    'Khordha',
    'Chandigarh',
    'Ludhiana',
    'Amritsar',
    'Ernakulam',
    'Raipur',
    'Dehradun',
  ],
  'United Arab Emirates': ['Dubai', 'Abu Dhabi', 'Sharjah'],
  'United States': ['New York', 'Los Angeles', 'Chicago', 'San Francisco', 'Austin'],
  'United Kingdom': ['London', 'Manchester', 'Birmingham'],
  Singapore: ['Singapore'],
  Canada: ['Toronto', 'Vancouver', 'Calgary'],
  Australia: ['Sydney', 'Melbourne', 'Brisbane'],
};

const DISTRICT_CITIES = {
  Indore: ['Indore', 'Mhow', 'Pithampur', 'Sanwer', 'Depalpur'],
  Bhopal: ['Bhopal', 'Berasia', 'Kolar'],
  Ujjain: ['Ujjain', 'Nagda', 'Barnagar', 'Khachrod'],
  Dewas: ['Dewas', 'Sonkatch', 'Bagli'],
  Jabalpur: ['Jabalpur', 'Sihora', 'Patan'],
  Gwalior: ['Gwalior', 'Dabra'],
  Ratlam: ['Ratlam', 'Jaora', 'Alot'],
  Sagar: ['Sagar', 'Bina', 'Khurai'],
  Rewa: ['Rewa', 'Mauganj'],
  Satna: ['Satna', 'Maihar'],
  Mumbai: ['Mumbai', 'Andheri', 'Bandra', 'Borivali'],
  Pune: ['Pune', 'Pimpri-Chinchwad', 'Lonavala'],
  Nagpur: ['Nagpur', 'Kamptee'],
  Nashik: ['Nashik', 'Malegaon'],
  Thane: ['Thane', 'Kalyan', 'Navi Mumbai'],
  Delhi: ['New Delhi', 'South Delhi', 'Dwarka', 'Rohini'],
  Gurugram: ['Gurugram', 'Sohna', 'Manesar'],
  'Gautam Buddha Nagar': ['Noida', 'Greater Noida', 'Dadri'],
  Faridabad: ['Faridabad', 'Ballabgarh'],
  Ghaziabad: ['Ghaziabad', 'Modinagar'],
  'Bengaluru Urban': ['Bengaluru', 'Yelahanka', 'Electronic City'],
  Mysuru: ['Mysuru', 'Nanjangud'],
  Hyderabad: ['Hyderabad', 'Secunderabad', 'Madhapur'],
  Chennai: ['Chennai', 'Tambaram', 'Velachery'],
  Coimbatore: ['Coimbatore', 'Pollachi'],
  Ahmedabad: ['Ahmedabad', 'Sanand'],
  Surat: ['Surat', 'Bardoli'],
  Vadodara: ['Vadodara', 'Savli'],
  Rajkot: ['Rajkot', 'Gondal'],
  Jaipur: ['Jaipur', 'Sanganer', 'Chomu'],
  Jodhpur: ['Jodhpur', 'Phalodi'],
  Udaipur: ['Udaipur', 'Salumbar'],
  Kota: ['Kota', 'Ramganj Mandi'],
  Lucknow: ['Lucknow', 'Mohanlalganj'],
  Kanpur: ['Kanpur', 'Bilhaur'],
  Varanasi: ['Varanasi', 'Ramnagar'],
  Agra: ['Agra', 'Fatehabad'],
  Kolkata: ['Kolkata', 'Salt Lake', 'New Town'],
  Patna: ['Patna', 'Danapur', 'Bihta'],
  Ranchi: ['Ranchi', 'Bundu'],
  Khordha: ['Bhubaneswar', 'Khordha', 'Jatni'],
  Chandigarh: ['Chandigarh', 'Mohali', 'Panchkula'],
  Ludhiana: ['Ludhiana', 'Khanna'],
  Amritsar: ['Amritsar', 'Ajnala'],
  Ernakulam: ['Kochi', 'Aluva', 'Kakkanad'],
  Raipur: ['Raipur', 'Naya Raipur'],
  Dehradun: ['Dehradun', 'Rishikesh', 'Mussoorie'],
  Dubai: ['Dubai', 'Deira', 'Jumeirah'],
  'Abu Dhabi': ['Abu Dhabi', 'Al Ain'],
  Sharjah: ['Sharjah'],
  London: ['London', 'Westminster', 'Croydon'],
  Manchester: ['Manchester'],
  Birmingham: ['Birmingham'],
  'New York': ['New York', 'Brooklyn', 'Manhattan'],
  'Los Angeles': ['Los Angeles', 'Santa Monica'],
  Chicago: ['Chicago'],
  'San Francisco': ['San Francisco', 'San Jose'],
  Austin: ['Austin'],
  Singapore: ['Singapore'],
  Toronto: ['Toronto', 'Mississauga', 'Brampton'],
  Vancouver: ['Vancouver', 'Surrey'],
  Calgary: ['Calgary'],
  Sydney: ['Sydney', 'Parramatta'],
  Melbourne: ['Melbourne'],
  Brisbane: ['Brisbane'],
};

const ALL_FALLBACK_CITIES = Array.from(new Set(Object.values(DISTRICT_CITIES).flat()));

const CURRENT_YEAR = new Date().getFullYear();
const WORKING_SINCE_YEARS = Array.from(
  { length: CURRENT_YEAR - 1969 },
  (_, idx) => String(CURRENT_YEAR - idx)
);

const EMPTY_SERVICE_ROW = {
  title: '',
  description: '',
  priceMin: '',
  priceMax: '',
  demoUrl: '',
};

const PORTFOLIO_CATEGORIES = [
  'Projects',
  'Client Results',
  'Before & After',
  'Testimonials',
  'Events',
  'Certifications',
];

function formatVisitTime(val) {
  if (!val) return 'Just now';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return 'Recently';
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

const INITIAL_OTP_STATE = {
  sent: false,
  code: '',
  sending: false,
  verifying: false,
  verified: false,
  waitingWa: false,
  waUrl: null,
  waCode: '',
};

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
  const [provPortfolio, setProvPortfolio] = useState([]);
  const [provVisitors, setProvVisitors] = useState([]);
  const [provTab, setProvTab] = useState('About');
  const [shareSheetItem, setShareSheetItem] = useState(null);

  // Edit Provider Profile State
  const [editProvOpen, setEditProvOpen] = useState(false);
  const [editYearPickerOpen, setEditYearPickerOpen] = useState(false);
  const [savingProv, setSavingProv] = useState(false);
  const [uploadingEditLogo, setUploadingEditLogo] = useState(false);
  const [editProvForm, setEditProvForm] = useState({
    businessName: '',
    specialization: '',
    city: '',
    district: '',
    country: 'India',
    workingSince: '',
    websiteUrl: '',
    phone: '',
    email: '',
    avatarUrl: '',
    bio: '',
  });

  // Portfolio Filters & Add State
  const [portfolioCat, setPortfolioCat] = useState('All');
  const [portfolioType, setPortfolioType] = useState('all');
  const [addPortfolioOpen, setAddPortfolioOpen] = useState(false);
  const [addingPortfolio, setAddingPortfolio] = useState(false);
  const [uploadingPortfolioMedia, setUploadingPortfolioMedia] = useState(false);
  const [portfolioForm, setPortfolioForm] = useState({
    title: '',
    category: 'Projects',
    mediaType: 'photo',
    mediaUrl: '',
    description: '',
  });
  const [previewPortfolioItem, setPreviewPortfolioItem] = useState(null);

  // Reviews Create, Edit, Delete & Like State
  const [newReviewRating, setNewReviewRating] = useState(5);
  const [newReviewComment, setNewReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [editingReviewId, setEditingReviewId] = useState(null);
  const [editReviewRating, setEditReviewRating] = useState(5);
  const [editReviewComment, setEditReviewComment] = useState('');
  const [savingReviewEdit, setSavingReviewEdit] = useState(false);
  const [deletingReviewId, setDeletingReviewId] = useState(null);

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
  const [uploadingProvLogo, setUploadingProvLogo] = useState(false);
  const [specDropdownOpen, setSpecDropdownOpen] = useState(false);
  const [activeLocPicker, setActiveLocPicker] = useState(null);
  const [provForm, setProvForm] = useState({
    businessName: '',
    specialization: 'Digital Marketing Specialist',
    customSpecialization: '',
    category: 'Business Services',
    city: '',
    customCity: '',
    district: '',
    customDistrict: '',
    country: '',
    customCountry: '',
    workingSince: '',
    websiteUrl: '',
    avatarUrl: '',
    phone: user?.mobileNumber || '',
    email: user?.email || '',
    services: [{ ...EMPTY_SERVICE_ROW }],
    bio: '',
  });
  const [phoneOtpState, setPhoneOtpState] = useState(INITIAL_OTP_STATE);
  const [emailOtpState, setEmailOtpState] = useState(INITIAL_OTP_STATE);

  // Add / Edit Service Offering Modal State
  const [addServiceOpen, setAddServiceOpen] = useState(false);
  const [editingSrvId, setEditingSrvId] = useState(null);
  const [addingService, setAddingService] = useState(false);
  const [serviceForm, setServiceForm] = useState({
    title: '',
    priceMin: '₹2,999',
    priceMax: '',
    demoUrl: '',
    priceUnit: '/Project',
    description: '',
    deliveryDays: '5–7 Days',
  });

  // Dedicated Service Section Chat State
  const [serviceChatOpen, setServiceChatOpen] = useState(false);
  const [chatProvider, setChatProvider] = useState(null);
  const [serviceChatUnread, setServiceChatUnread] = useState(0);
  const [checkoutEnabled, setCheckoutEnabled] = useState(false);
  const [adBundle, setAdBundle] = useState({ config: null, campaigns: [] });
  const heroFadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    fetchMobileCheckoutEnabled().then(setCheckoutEnabled);
    Animated.timing(heroFadeAnim, {
      toValue: 1,
      duration: 520,
      useNativeDriver: true,
    }).start();
  }, [heroFadeAnim]);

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
    getPublicAdConfigApi()
      .then((res) => {
        if (res?.config) setAdBundle(res);
      })
      .catch(() => {});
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
    setPortfolioCat('All');
    setPortfolioType('all');
    try {
      const detail = await getServiceProviderDetailApi(prov.id, currentUserId);
      if (detail?.provider) setSelectedProv(detail.provider);
      setProvServices(detail?.services || []);
      setProvReviews(detail?.reviews || []);
      setProvPortfolio(detail?.portfolioItems || []);
      setProvVisitors(detail?.visitors || []);
    } catch {
      setProvServices([]);
      setProvReviews([]);
      setProvPortfolio([]);
      setProvVisitors([]);
    }
  };

  const pickAndUploadMedia = async (isVideo = false, onUploaded, setBusy) => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        showNotice('Permission Needed', 'Please allow photo/media library access.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: isVideo ? ['videos'] : ['images'],
        quality: 0.85,
      });
      if (res.canceled || !res.assets?.[0]?.uri) return;
      const asset = res.assets[0];
      setBusy(true);
      const url = await uploadMediaApi(
        asset.uri,
        isVideo,
        'services',
        { fileName: asset.fileName || null, mimeType: asset.mimeType || null, fileSize: asset.fileSize || null },
        { throwOnError: true }
      );
      if (url) onUploaded(url);
      else showNotice('Upload Failed', 'Could not upload file.');
    } catch (err) {
      showNotice('Upload Error', err?.message || 'Failed to upload media.');
    } finally {
      setBusy(false);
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

  const mobileDistrictOptions = useMemo(() => {
    const list = COUNTRY_DISTRICTS[provForm.country] || Object.keys(DISTRICT_CITIES);
    return [...list, 'Other'];
  }, [provForm.country]);

  const mobileCityOptions = useMemo(() => {
    const distCities =
      provForm.district && provForm.district !== 'Other'
        ? DISTRICT_CITIES[provForm.district] || []
        : [];
    const countryDists = COUNTRY_DISTRICTS[provForm.country] || [];
    const countryCities = countryDists.flatMap((d) => DISTRICT_CITIES[d] || []);
    return Array.from(
      new Set([
        ...distCities,
        ...(countryCities.length > 0 ? countryCities : ALL_FALLBACK_CITIES),
        'Other',
      ])
    );
  }, [provForm.country, provForm.district]);

  useEffect(() => {
    if (!phoneOtpState.waitingWa || !phoneOtpState.waCode || phoneOtpState.verified || !createProvOpen) {
      return undefined;
    }
    const timer = setInterval(async () => {
      try {
        const res = await checkWhatsAppVerificationStatusApi(provForm.phone, phoneOtpState.waCode);
        if (res?.verified) {
          setPhoneOtpState((s) => ({
            ...s,
            verified: true,
            waitingWa: false,
            sent: false,
            code: '',
          }));
          showNotice('Verified ✓', 'WhatsApp number verified automatically!');
        }
      } catch {
        // retry on next interval
      }
    }, 2500);
    return () => clearInterval(timer);
  }, [
    phoneOtpState.waitingWa,
    phoneOtpState.waCode,
    phoneOtpState.verified,
    provForm.phone,
    createProvOpen,
  ]);

  const handleSendPhoneOtp = async () => {
    const cleanDigits = String(provForm.phone || '').replace(/\D/g, '');
    if (cleanDigits.length < 10) {
      showNotice('Invalid Phone', 'Please enter a valid 10-digit phone number.');
      return;
    }
    setPhoneOtpState((s) => ({ ...s, sending: true }));
    try {
      await sendWhatsAppOtpApi(provForm.phone).catch(() => null);
      setPhoneOtpState((s) => ({
        ...s,
        sent: true,
        sending: false,
        verified: false,
        waitingWa: false,
        waUrl: null,
        waCode: '',
      }));
      showNotice('OTP Ready', 'Enter OTP 111111 to verify your WhatsApp number.');
    } catch (err) {
      setPhoneOtpState((s) => ({ ...s, sending: false }));
      showNotice('OTP Error', err.message || 'Could not start WhatsApp verification.');
    }
  };

  const handleCheckWaVerification = async () => {
    if (!phoneOtpState.waCode) return;
    setPhoneOtpState((s) => ({ ...s, verifying: true }));
    try {
      const res = await checkWhatsAppVerificationStatusApi(provForm.phone, phoneOtpState.waCode);
      if (res?.verified) {
        setPhoneOtpState((s) => ({ ...s, verified: true, waitingWa: false, verifying: false, sent: false }));
        showNotice('Verified ✓', 'WhatsApp number verified successfully!');
      } else {
        setPhoneOtpState((s) => ({ ...s, verifying: false }));
        showNotice('Waiting', 'Please send the pre-filled message in WhatsApp first, then tap Check Status.');
      }
    } catch (err) {
      setPhoneOtpState((s) => ({ ...s, verifying: false }));
      showNotice('Check Error', err.message || 'Could not check status.');
    }
  };

  const handleVerifyPhoneOtp = async () => {
    if (!phoneOtpState.code.trim()) {
      showNotice('Enter OTP', 'Please enter phone OTP (use 111111).');
      return;
    }
    setPhoneOtpState((s) => ({ ...s, verifying: true }));
    try {
      await verifyWhatsAppOtpApi(provForm.phone, phoneOtpState.code.trim());
      setPhoneOtpState({ sent: false, code: '', sending: false, verifying: false, verified: true });
      showNotice('Verified ✓', 'Phone number verified successfully!');
    } catch (err) {
      setPhoneOtpState((s) => ({ ...s, verifying: false }));
      showNotice('Invalid OTP', err.message || 'Could not verify phone OTP.');
    }
  };

  const handleSendEmailOtp = async () => {
    const cleanEmail = String(provForm.email || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      showNotice('Invalid Email', 'Please enter a valid email address.');
      return;
    }
    setEmailOtpState((s) => ({ ...s, sending: true }));
    try {
      await sendEmailOtpApi(cleanEmail, { allowExisting: true, purpose: 'service_provider' });
      setEmailOtpState((s) => ({ ...s, sent: true, sending: false, verified: false }));
      showNotice('OTP Sent', '6-digit verification code sent to your email.');
    } catch (err) {
      setEmailOtpState((s) => ({ ...s, sending: false }));
      showNotice('OTP Error', err.message || 'Could not send email OTP.');
    }
  };

  const handleVerifyEmailOtp = async () => {
    if (!emailOtpState.code.trim()) {
      showNotice('Enter OTP', 'Please enter the 6-digit email OTP.');
      return;
    }
    setEmailOtpState((s) => ({ ...s, verifying: true }));
    try {
      await verifyEmailOtpApi(provForm.email.trim(), emailOtpState.code.trim());
      setEmailOtpState({ sent: false, code: '', sending: false, verifying: false, verified: true });
      showNotice('Verified ✓', 'Email verified successfully!');
    } catch (err) {
      setEmailOtpState((s) => ({ ...s, verifying: false }));
      showNotice('Invalid OTP', err.message || 'Could not verify email OTP.');
    }
  };

  const handleRegisterProv = async () => {
    const resolvedBusinessName = provForm.businessName.trim();
    const resolvedSpecialization =
      provForm.specialization === 'Other'
        ? provForm.customSpecialization.trim()
        : provForm.specialization.trim();
    const resolvedCity =
      provForm.city === 'Other' ? provForm.customCity.trim() : provForm.city.trim();
    const resolvedDistrict =
      provForm.district === 'Other' ? provForm.customDistrict.trim() : provForm.district.trim();
    const resolvedCountry =
      provForm.country === 'Other' ? provForm.customCountry.trim() : provForm.country.trim();

    if (!resolvedBusinessName || !resolvedSpecialization) {
      showNotice('Missing Fields', 'Business Name and Specialization are required.');
      return;
    }
    if (!resolvedCity || !resolvedCountry) {
      showNotice('Location Required', 'Please select your City and Country.');
      return;
    }
    if (!phoneOtpState.verified || !emailOtpState.verified) {
      showNotice('Verification Required', 'Please verify both Phone and Email first.');
      return;
    }

    setCreatingProv(true);
    try {
      const cleanedServices = (provForm.services || [])
        .map((s) => ({
          title: String(s?.title || '').trim(),
          description: String(s?.description || '').trim(),
          priceMin: String(s?.priceMin || '').trim(),
          priceMax: String(s?.priceMax || '').trim(),
          price: [String(s?.priceMin || '').trim(), String(s?.priceMax || '').trim()]
            .filter(Boolean)
            .join(' - '),
          demoUrl: String(s?.demoUrl || '').trim(),
        }))
        .filter((s) => s.title.length > 0);
      const composedLocation = [resolvedCity, resolvedDistrict, resolvedCountry]
        .filter(Boolean)
        .join(', ');

      const created = await registerServiceProviderApi({
        businessName: resolvedBusinessName,
        name: resolvedBusinessName,
        specialization: resolvedSpecialization,
        category: provForm.category,
        city: resolvedCity,
        district: resolvedDistrict,
        country: resolvedCountry,
        location: composedLocation,
        workingSince: provForm.workingSince.trim(),
        websiteUrl: provForm.websiteUrl.trim(),
        phone: provForm.phone.trim(),
        email: provForm.email.trim(),
        phoneVerified: phoneOtpState.verified,
        emailVerified: emailOtpState.verified,
        bio: provForm.bio.trim(),
        services: cleanedServices,
        startingServiceTitle: cleanedServices[0]?.title || '',
        startingServicePrice: cleanedServices[0]?.price || '',
        userId: currentUserId,
        avatarUrl: provForm.avatarUrl.trim() || undefined,
      });
      setProviders((prev) => [created, ...prev]);
      setCreateProvOpen(false);
      setSpecDropdownOpen(false);
      setActiveLocPicker(null);
      setProvForm({
        businessName: '',
        specialization: 'Digital Marketing Specialist',
        customSpecialization: '',
        category: 'Business Services',
        city: '',
        customCity: '',
        district: '',
        customDistrict: '',
        country: '',
        customCountry: '',
        workingSince: '',
        websiteUrl: '',
        avatarUrl: '',
        phone: user?.mobileNumber || '',
        email: user?.email || '',
        services: [{ ...EMPTY_SERVICE_ROW }],
        bio: '',
      });
      setPhoneOtpState(INITIAL_OTP_STATE);
      setEmailOtpState(INITIAL_OTP_STATE);
      showNotice('Success 🎉', 'Your Service Provider profile is live!');
    } catch (err) {
      showNotice('Error', err.message || 'Could not register.');
    } finally {
      setCreatingProv(false);
    }
  };

  const handleSaveProviderEdit = async () => {
    if (!selectedProv?.id || !editProvForm.businessName.trim() || !editProvForm.specialization.trim()) {
      showNotice('Missing Fields', 'Business Name and Specialization are required.');
      return;
    }
    setSavingProv(true);
    try {
      const updated = await updateServiceProviderApi(selectedProv.id, {
        ...editProvForm,
        name: editProvForm.businessName.trim(),
        businessName: editProvForm.businessName.trim(),
        userId: currentUserId,
      });
      setSelectedProv((prev) => (prev ? { ...prev, ...updated } : updated));
      setProviders((prev) => prev.map((p) => (p.id === selectedProv.id ? { ...p, ...updated } : p)));
      setEditProvOpen(false);
      showNotice('Updated ✓', 'Service provider profile updated!');
    } catch (err) {
      showNotice('Error', err.message || 'Could not update profile.');
    } finally {
      setSavingProv(false);
    }
  };

  const handleAddServiceOffering = async () => {
    if (!selectedProv?.id || !serviceForm.title.trim() || !serviceForm.priceMin.trim()) {
      showNotice('Missing Fields', 'Please enter Service Name and Starting Price.');
      return;
    }
    setAddingService(true);
    try {
      const formattedPrice = [serviceForm.priceMin.trim(), serviceForm.priceMax.trim()]
        .filter(Boolean)
        .join(' - ');
      if (editingSrvId) {
        const updated = await updateServiceOfferingApi(editingSrvId, {
          title: serviceForm.title.trim(),
          price: formattedPrice,
          priceMin: serviceForm.priceMin.trim(),
          priceMax: serviceForm.priceMax.trim(),
          demoUrl: serviceForm.demoUrl.trim(),
          priceUnit: serviceForm.priceUnit || '/Project',
          description: serviceForm.description.trim(),
          deliveryDays: serviceForm.deliveryDays || '5–7 Days',
          userId: currentUserId,
        });
        setProvServices((prev) => prev.map((s) => (s.id === editingSrvId ? updated : s)));
        showNotice('Updated ✓', `"${updated.title}" updated.`);
      } else {
        const created = await createServiceOfferingApi(selectedProv.id, {
          title: serviceForm.title.trim(),
          price: formattedPrice,
          priceMin: serviceForm.priceMin.trim(),
          priceMax: serviceForm.priceMax.trim(),
          demoUrl: serviceForm.demoUrl.trim(),
          priceUnit: serviceForm.priceUnit || '/Project',
          description: serviceForm.description.trim(),
          deliveryDays: serviceForm.deliveryDays || '5–7 Days',
          userId: currentUserId,
        });
        setProvServices((prev) => [...prev, created]);
        showNotice('Service Added 🎉', `"${created.title}" is now listed on your profile.`);
      }
      setAddServiceOpen(false);
      setEditingSrvId(null);
      setServiceForm({
        title: '',
        priceMin: '₹2,999',
        priceMax: '',
        demoUrl: '',
        priceUnit: '/Project',
        description: '',
        deliveryDays: '5–7 Days',
      });
    } catch (err) {
      showNotice('Error', err.message || 'Could not save service.');
    } finally {
      setAddingService(false);
    }
  };

  const handleToggleMobileServiceVisibility = async (srv) => {
    const nextActive = srv.is_active === false;
    try {
      const updated = await updateServiceOfferingApi(srv.id, {
        isActive: nextActive,
        userId: currentUserId,
      });
      setProvServices((prev) => prev.map((s) => (s.id === srv.id ? updated : s)));
    } catch (err) {
      showNotice('Error', err.message || 'Could not update visibility.');
    }
  };

  const handleDeleteMobileService = (srv) => {
    Alert.alert('Delete Service', `Delete "${srv.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteServiceOfferingApi(srv.id, currentUserId);
            setProvServices((prev) => prev.filter((s) => s.id !== srv.id));
          } catch (err) {
            showNotice('Error', err.message || 'Could not delete service.');
          }
        },
      },
    ]);
  };

  const handleMobileAddPortfolio = async () => {
    if (!selectedProv?.id || !portfolioForm.mediaUrl.trim()) {
      showNotice('Missing Media', 'Upload a photo/video or paste its URL.');
      return;
    }
    setAddingPortfolio(true);
    try {
      const created = await addServicePortfolioItemApi(selectedProv.id, {
        ...portfolioForm,
        userId: currentUserId,
      });
      setProvPortfolio((prev) => [created, ...prev]);
      setAddPortfolioOpen(false);
      setPortfolioForm({ title: '', category: 'Projects', mediaType: 'photo', mediaUrl: '', description: '' });
      showNotice('Added ✓', 'Portfolio item published!');
    } catch (err) {
      showNotice('Error', err.message || 'Could not add portfolio item.');
    } finally {
      setAddingPortfolio(false);
    }
  };

  const handleMobileDeletePortfolio = async (item) => {
    if (!selectedProv?.id || String(item.id).startsWith('legacy-')) return;
    try {
      await deleteServicePortfolioItemApi(selectedProv.id, item.id, currentUserId);
      setProvPortfolio((prev) => prev.filter((it) => it.id !== item.id));
    } catch (err) {
      showNotice('Error', err.message || 'Could not delete item.');
    }
  };

  const normalizedUserEmail = String(user?.email || '').trim().toLowerCase();

  const isMyReview = (rev) => {
    if (!rev) return false;
    if (currentUserId && rev.user_id && Number(rev.user_id) === Number(currentUserId)) {
      return true;
    }
    if (
      normalizedUserEmail &&
      rev.reviewer_email &&
      String(rev.reviewer_email).trim().toLowerCase() === normalizedUserEmail
    ) {
      return true;
    }
    return false;
  };

  const myExistingReview = provReviews.find(isMyReview) || null;

  const startMobileEditReview = (rev) => {
    if (!rev) return;
    setEditingReviewId(rev.id);
    setEditReviewRating(Number(rev.rating) || 5);
    setEditReviewComment(rev.comment || '');
  };

  const cancelMobileEditReview = () => {
    setEditingReviewId(null);
    setEditReviewRating(5);
    setEditReviewComment('');
  };

  const handleMobilePostReview = async () => {
    if (myExistingReview) {
      showNotice('Already Reviewed', 'Only one review per user is allowed. Edit or delete your existing review below.');
      return;
    }
    if (!selectedProv?.id || !newReviewComment.trim()) {
      showNotice('Enter Review', 'Please write your review comment.');
      return;
    }
    setSubmittingReview(true);
    try {
      const res = await addServiceReviewApi(selectedProv.id, {
        userId: currentUserId,
        reviewerName: user?.name || 'Fortaa Member',
        reviewerEmail: user?.email || null,
        reviewerAvatar: user?.avatarUrl || null,
        rating: newReviewRating,
        comment: newReviewComment.trim(),
      });
      setProvReviews((prev) => [res.review, ...prev]);
      setSelectedProv((prev) =>
        prev
          ? {
              ...prev,
              rating: res.rating ?? prev.rating,
              reviews_count: res.reviews_count ?? Number(prev.reviews_count || 0) + 1,
            }
          : prev
      );
      setNewReviewComment('');
      showNotice('Posted ✓', 'Thank you for your review!');
    } catch (err) {
      showNotice('Error', err.message || 'Could not post review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleMobileSaveReviewEdit = async (reviewId) => {
    if (!editReviewComment.trim()) {
      showNotice('Enter Review', 'Review comment cannot be empty.');
      return;
    }
    setSavingReviewEdit(true);
    try {
      const res = await updateServiceReviewApi(reviewId, {
        userId: currentUserId,
        reviewerEmail: user?.email || null,
        rating: editReviewRating,
        comment: editReviewComment.trim(),
      });
      setProvReviews((prev) =>
        prev.map((r) => (r.id === reviewId ? { ...r, ...res.review } : r))
      );
      setSelectedProv((prev) =>
        prev
          ? {
              ...prev,
              rating: res.rating ?? prev.rating,
              reviews_count: res.reviews_count ?? prev.reviews_count,
            }
          : prev
      );
      cancelMobileEditReview();
      showNotice('Updated ✓', 'Your review has been updated.');
    } catch (err) {
      showNotice('Error', err.message || 'Failed to update review.');
    } finally {
      setSavingReviewEdit(false);
    }
  };

  const performMobileDeleteReview = async (reviewId) => {
    setDeletingReviewId(reviewId);
    try {
      const res = await deleteServiceReviewApi(reviewId, {
        userId: currentUserId,
        reviewerEmail: user?.email || null,
      });
      setProvReviews((prev) => prev.filter((r) => r.id !== reviewId));
      if (editingReviewId === reviewId) cancelMobileEditReview();
      setSelectedProv((prev) =>
        prev
          ? {
              ...prev,
              rating: res.rating ?? 0,
              reviews_count: res.reviews_count ?? Math.max(0, Number(prev.reviews_count || 1) - 1),
            }
          : prev
      );
      showNotice('Deleted ✓', 'Your review has been deleted.');
    } catch (err) {
      showNotice('Error', err.message || 'Could not delete review.');
    } finally {
      setDeletingReviewId(null);
    }
  };

  const handleMobileDeleteReview = (reviewId) => {
    if (!reviewId || deletingReviewId) return;
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.confirm) {
      if (window.confirm('Delete your review? This will remove your rating and comment.')) {
        performMobileDeleteReview(reviewId);
      }
      return;
    }
    Alert.alert('Delete Review', 'Delete your review? This will remove your rating and comment.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => performMobileDeleteReview(reviewId) },
    ]);
  };

  const handleMobileToggleLikeReview = async (rev) => {
    if (!currentUserId) {
      showNotice('Sign In Required', 'Please sign in to like reviews.');
      return;
    }
    try {
      const res = await toggleLikeServiceReviewApi(rev.id, currentUserId);
      setProvReviews((prev) =>
        prev.map((r) =>
          r.id === rev.id ? { ...r, is_liked: res.liked, likes_count: res.likes_count } : r
        )
      );
    } catch (err) {
      showNotice('Error', err.message || 'Could not update like.');
    }
  };

  const renderListHeader = () => (
    <View style={{ gap: 10 }}>
      {/* Hero Banner */}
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
          colors={['#160336', '#5B21B6', '#BE185D']}
          start={{ x: 0.05, y: 0 }}
          end={{ x: 0.95, y: 1 }}
          style={styles.heroCard}
        >
          <View style={styles.heroTopRow}>
            {onBack && (
              <TouchableOpacity onPress={onBack} style={styles.backIconPill}>
                <Feather name="arrow-left" size={16} color="#FFFFFF" />
              </TouchableOpacity>
            )}
            <View style={styles.heroBadgePill}>
              <Feather name="briefcase" size={11} color="#FDE68A" />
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
              <Feather name="plus" size={13} color="#5B21B6" />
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
      </Animated.View>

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

      {adBundle?.campaigns?.length > 0 && (
        <View style={{ paddingHorizontal: 14, paddingTop: 10 }}>
          <FeedGoogleAdCard
            config={adBundle.config}
            campaigns={adBundle.campaigns}
            placement="services"
            slotIndex={0}
            currentUserId={currentUserId || null}
          />
        </View>
      )}
    </View>
  );

  const renderProviderCard = ({ item }) => (
    <TouchableOpacity
      activeOpacity={0.9}
      style={[styles.card, { flex: 1, maxWidth: '48.8%', minWidth: 0 }]}
      onPress={() => handleOpenProvider(item)}
    >
      <View style={styles.photoWrap}>
        <Image source={{ uri: item.avatar_url }} style={styles.photoImg} />
        {item.is_featured && (
          <View style={styles.featBadge}>
            <Ionicons name="star" size={10} color="#FFFFFF" />
            <Text style={styles.featBadgeText}>Featured</Text>
          </View>
        )}
        {item.is_verified && (
          <View style={styles.photoVerifiedBadge}>
            <Feather name="check" size={11} color="#FFFFFF" />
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
        <View style={styles.iconStatRow}>
          <Ionicons name="star" size={12} color="#F59E0B" />
          <Text style={styles.cardStat} numberOfLines={1}>
            {Number(item.rating || 0).toFixed(1)} ({formatCompact(item.reviews_count || 0)} Reviews)
          </Text>
        </View>
        {!!item.location && (
          <View style={styles.iconStatRow}>
            <Feather name="map-pin" size={11} color="#6D28D9" />
            <Text style={styles.cardStat} numberOfLines={1}>
              {item.location}
            </Text>
          </View>
        )}

        <View style={styles.cardBtnRow}>
          <TouchableOpacity
            style={styles.followBtn}
            onPress={() => handleOpenProvider(item)}
          >
            <Text style={styles.followBtnText} numberOfLines={1}>
              View More
            </Text>
            <Feather name="arrow-right" size={11} color="#FFFFFF" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.msgBtn}
            onPress={() => openServiceChatForProvider(item)}
          >
            <Feather name="message-circle" size={11} color="#6D28D9" />
            <Text style={styles.msgBtnText} numberOfLines={1}>
              Message
            </Text>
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
            <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
              <LinearGradient
                colors={['#160336', '#5B21B6', '#BE185D']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.provCover}
              />
              <View style={styles.provProfileCard}>
                <View style={styles.provPhotoRow}>
                  <View style={styles.provPhotoLeftGroup}>
                    <TouchableOpacity
                      style={styles.provBackBtn}
                      activeOpacity={0.85}
                      onPress={() => setSelectedProv(null)}
                    >
                      <Feather name="arrow-left" size={18} color="#160336" />
                    </TouchableOpacity>
                    <Image source={{ uri: selectedProv.avatar_url }} style={styles.provAvatar} />
                  </View>
                  <TouchableOpacity
                    style={styles.provShareBtn}
                    activeOpacity={0.85}
                    onPress={() => {
                      const path = `/services/${selectedProv.id}`;
                      const url = `https://fortaa.com${path}`;
                      setShareSheetItem({
                        kind: 'service',
                        sheetTitle: 'Share Service Profile',
                        badgeName: 'Shared Service',
                        entityId: selectedProv.id,
                        title: `${selectedProv.name} (${selectedProv.specialization || 'Service'})`,
                        mediaUrl: selectedProv.avatar_url || null,
                        mediaType: 'image',
                        authorName: selectedProv.name || 'Service Provider',
                        authorAvatar: selectedProv.avatar_url || null,
                        caption: selectedProv.specialization || selectedProv.city || 'Fortaa Services',
                        path,
                        url,
                        shareText: `Check out ${selectedProv.name} (${selectedProv.specialization || 'Service Provider'}) on FORTAA!\n\n${url}`,
                      });
                    }}
                  >
                    <Feather name="share-2" size={15} color="#6D28D9" />
                    <Text style={styles.provShareBtnText}>Share</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.provNameRow}>
                  <Text style={styles.provName}>{selectedProv.name}</Text>
                  {selectedProv.is_verified && (
                    <MaterialCommunityIcons name="check-decagram" size={18} color="#6D28D9" />
                  )}
                </View>

                {Number(selectedProv.reviews_count || 0) > 0 && Number(selectedProv.rating || 0) >= 4.5 && (
                  <View style={styles.topRatedPill}>
                    <MaterialCommunityIcons name="crown" size={12} color="#FFFFFF" />
                    <Text style={styles.topRatedText}>Top Rated Provider</Text>
                  </View>
                )}

                <Text style={styles.provSpec}>{selectedProv.specialization}</Text>

                <View style={styles.provMetaWrap}>
                  <View style={styles.provMetaChip}>
                    <Ionicons name="star" size={13} color="#F59E0B" />
                    <Text style={styles.provMeta}>
                      {Number(selectedProv.rating || 0).toFixed(1)} ({formatCompact(selectedProv.reviews_count || 0)} Reviews)
                    </Text>
                  </View>
                  <View style={styles.provMetaChip}>
                    <Feather name="eye" size={13} color="#6D28D9" />
                    <Text style={styles.provMeta}>
                      {formatCompact(selectedProv.visits_count ?? provVisitors.length)} Visits
                    </Text>
                  </View>
                  {!!selectedProv.location && (
                    <View style={styles.provMetaChip}>
                      <Feather name="map-pin" size={12} color="#6D28D9" />
                      <Text style={styles.provMeta} numberOfLines={1}>
                        {selectedProv.location}
                      </Text>
                    </View>
                  )}
                </View>
                {!!selectedProv.bio && <Text style={styles.provBio}>{selectedProv.bio}</Text>}

                <View style={styles.provActionRow}>
                  {currentUserId && (!selectedProv.user_id || Number(selectedProv.user_id) === Number(currentUserId)) ? (
                    <TouchableOpacity
                      style={[styles.followBtn, { flex: 1, height: 38 }]}
                      onPress={() => {
                        setEditProvForm({
                          businessName: selectedProv.business_name || selectedProv.name || '',
                          specialization: selectedProv.specialization || '',
                          city: selectedProv.city || '',
                          district: selectedProv.district || '',
                          country: selectedProv.country || 'India',
                          workingSince: selectedProv.working_since || '',
                          websiteUrl: selectedProv.website_url || '',
                          phone: selectedProv.phone || '',
                          email: selectedProv.email || '',
                          avatarUrl: selectedProv.avatar_url || '',
                          bio: selectedProv.bio || '',
                        });
                        setEditProvOpen(true);
                      }}
                    >
                      <Feather name="edit-2" size={13} color="#FFFFFF" />
                      <Text style={styles.followBtnText}>Edit Profile</Text>
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity
                      style={[styles.followBtn, { flex: 1, height: 38 }, selectedProv.is_following && styles.followBtnActive]}
                      onPress={() => handleToggleFollow(selectedProv)}
                    >
                      <Feather name={selectedProv.is_following ? 'user-check' : 'user-plus'} size={13} color="#FFFFFF" />
                      <Text style={styles.followBtnText}>
                        {selectedProv.is_following ? 'Following' : 'Follow'}
                      </Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    style={[styles.msgBtn, { flex: 1, height: 38 }]}
                    onPress={() => openServiceChatForProvider(selectedProv)}
                  >
                    <Feather name="message-circle" size={13} color="#6D28D9" />
                    <Text style={styles.msgBtnText}>Message</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.msgBtn, { flex: 1, height: 38 }]}
                    onPress={() => {
                      if (provServices[0]) setBookingItem(provServices[0]);
                      else showNotice('Contact Info', `${selectedProv.phone || 'Not provided'}\n${selectedProv.email || 'Not provided'}`);
                    }}
                  >
                    <Feather name="calendar" size={13} color="#6D28D9" />
                    <Text style={styles.msgBtnText}>Book</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Profile Sub-Tabs */}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.subTabsRow}>
                {[
                  { key: 'About', label: 'About', icon: 'user' },
                  { key: 'Services', label: `Services (${provServices.length})`, icon: 'briefcase' },
                  { key: 'Portfolio', label: `Portfolio (${provPortfolio.length})`, icon: 'image' },
                  { key: 'Reviews', label: `Reviews (${provReviews.length})`, icon: 'star' },
                  ...((!selectedProv.user_id ||
                    (currentUserId && Number(selectedProv.user_id) === Number(currentUserId)))
                    ? [{ key: 'Visitors', label: `Visitors (${provVisitors.length})`, icon: 'eye' }]
                    : []),
                ].map((tb) => {
                  const active = provTab === tb.key;
                  return (
                    <TouchableOpacity
                      key={tb.key}
                      style={[styles.subTabBtn, active && styles.subTabBtnActive]}
                      onPress={() => setProvTab(tb.key)}
                    >
                      <Feather name={tb.icon} size={13} color={active ? '#FFFFFF' : '#6D28D9'} />
                      <Text style={[styles.subTabText, active && styles.subTabTextActive]}>
                        {tb.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {provTab === 'Services' && (() => {
                const isOwner = Boolean(
                  currentUserId && (!selectedProv.user_id || Number(selectedProv.user_id) === Number(currentUserId))
                );
                return (
                <View style={styles.secPad}>
                  <View style={styles.sheetHead}>
                    <Text style={styles.secTitle}>Our Services ({provServices.length})</Text>
                    {isOwner && (
                      <TouchableOpacity
                        style={styles.bookNowBtn}
                        onPress={() => {
                          setEditingSrvId(null);
                          setServiceForm({
                            title: '',
                            priceMin: '₹2,999',
                            priceMax: '',
                            demoUrl: '',
                            priceUnit: '/Project',
                            description: '',
                            deliveryDays: '5–7 Days',
                          });
                          setAddServiceOpen(true);
                        }}
                      >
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
                        <View key={srv.id} style={[styles.offeringBox, { flexDirection: 'column', alignItems: 'stretch' }]}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                            <View style={{ flex: 1, gap: 3 }}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                <Text style={styles.offTitle}>{srv.title}</Text>
                                {srv.is_active === false && (
                                  <View style={styles.hiddenPill}>
                                    <Text style={styles.hiddenPillText}>Hidden</Text>
                                  </View>
                                )}
                              </View>
                              {!!srv.description && <Text style={styles.offDesc}>{srv.description}</Text>}
                              <Text style={styles.offPrice}>
                                {srv.price_min && srv.price_max
                                  ? `${cleanPriceDisplay(srv.price_min)} – ${cleanPriceDisplay(srv.price_max)}`
                                  : cleanPriceDisplay(srv.price_min || srv.price)}{' '}
                                <Text style={{ color: '#64748B', fontWeight: '500' }}>{srv.price_unit}</Text>
                              </Text>
                              {!!srv.demo_url && (
                                <TouchableOpacity
                                  style={styles.demoBtn}
                                  onPress={() => Linking.openURL(srv.demo_url).catch(() => {})}
                                >
                                  <Feather name="play-circle" size={13} color="#6220FE" />
                                  <Text style={styles.demoBtnText}>View Demo</Text>
                                </TouchableOpacity>
                              )}
                            </View>
                            <TouchableOpacity style={styles.bookNowBtn} onPress={() => setBookingItem(srv)}>
                              <Text style={styles.bookNowText}>Book Now →</Text>
                            </TouchableOpacity>
                          </View>

                          {isOwner && (
                            <View style={styles.ownerActionRow}>
                              <TouchableOpacity
                                style={styles.ownerMiniBtn}
                                onPress={() => {
                                  setEditingSrvId(srv.id);
                                  setServiceForm({
                                    title: srv.title || '',
                                    priceMin: srv.price_min || srv.price || '',
                                    priceMax: srv.price_max || '',
                                    demoUrl: srv.demo_url || '',
                                    priceUnit: srv.price_unit || '/Project',
                                    description: srv.description || '',
                                    deliveryDays: srv.delivery_days || '5–7 Days',
                                  });
                                  setAddServiceOpen(true);
                                }}
                              >
                                <Feather name="edit-2" size={12} color="#160336" />
                                <Text style={styles.ownerMiniBtnText}>Edit</Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                style={styles.ownerMiniBtn}
                                onPress={() => handleToggleMobileServiceVisibility(srv)}
                              >
                                <Feather name={srv.is_active === false ? 'eye' : 'eye-off'} size={12} color="#160336" />
                                <Text style={styles.ownerMiniBtnText}>
                                  {srv.is_active === false ? 'Show' : 'Hide'}
                                </Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                style={[styles.ownerMiniBtn, styles.ownerMiniBtnDanger]}
                                onPress={() => handleDeleteMobileService(srv)}
                              >
                                <Feather name="trash-2" size={12} color="#DC2626" />
                                <Text style={[styles.ownerMiniBtnText, { color: '#DC2626' }]}>Delete</Text>
                              </TouchableOpacity>
                            </View>
                          )}
                        </View>
                      ))
                    )}
                  </View>
                </View>
                );
              })()}

              {provTab === 'Portfolio' && (() => {
                const isOwner = Boolean(
                  currentUserId && (!selectedProv.user_id || Number(selectedProv.user_id) === Number(currentUserId))
                );
                const cats = [
                  'All',
                  ...Array.from(
                    new Set([...PORTFOLIO_CATEGORIES, ...provPortfolio.map((it) => it.category).filter(Boolean)])
                  ),
                ];
                const items = provPortfolio.filter((it) => {
                  const catOk = portfolioCat === 'All' || it.category === portfolioCat;
                  const typeOk = portfolioType === 'all' || it.media_type === portfolioType;
                  return catOk && typeOk;
                });
                return (
                  <View style={styles.secPad}>
                    <View style={styles.sheetHead}>
                      <Text style={styles.secTitle}>Portfolio ({items.length})</Text>
                      {isOwner && (
                        <TouchableOpacity style={styles.bookNowBtn} onPress={() => setAddPortfolioOpen(true)}>
                          <Text style={styles.bookNowText}>+ Add Photo / Video</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                      {cats.map((c) => (
                        <TouchableOpacity
                          key={c}
                          style={[styles.catChip, portfolioCat === c && styles.catChipActive]}
                          onPress={() => setPortfolioCat(c)}
                        >
                          <Text style={[styles.catChipText, portfolioCat === c && styles.catChipTextActive]}>{c}</Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      {[
                        { id: 'all', label: 'All' },
                        { id: 'photo', label: 'Photos' },
                        { id: 'video', label: 'Videos' },
                      ].map((m) => (
                        <TouchableOpacity
                          key={m.id}
                          style={[styles.catChip, portfolioType === m.id && styles.catChipActive]}
                          onPress={() => setPortfolioType(m.id)}
                        >
                          <Text style={[styles.catChipText, portfolioType === m.id && styles.catChipTextActive]}>{m.label}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    {items.length === 0 ? (
                      <Text style={styles.offDesc}>No portfolio items in this category yet.</Text>
                    ) : (
                      <View style={{ gap: 10 }}>
                        {items.map((item) => (
                          <View key={item.id} style={styles.portCard}>
                            <TouchableOpacity
                              activeOpacity={0.9}
                              onPress={() => {
                                if (item.media_type === 'video') {
                                  Linking.openURL(item.media_url).catch(() => {});
                                } else {
                                  setPreviewPortfolioItem(item);
                                }
                              }}
                            >
                              {item.media_type === 'photo' ? (
                                <Image source={{ uri: item.media_url }} style={styles.portMediaImg} />
                              ) : (
                                <View style={styles.portVideoThumb}>
                                  <Feather name="play-circle" size={32} color="#FFFFFF" />
                                  <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 12 }}>
                                    Tap to Play Video
                                  </Text>
                                </View>
                              )}
                            </TouchableOpacity>
                            <View style={{ padding: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                              <View style={{ flex: 1 }}>
                                <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#6220FE' }}>{item.category}</Text>
                                <Text style={styles.offTitle}>{item.title || 'Work Sample'}</Text>
                                {!!item.description && <Text style={styles.offDesc}>{item.description}</Text>}
                              </View>
                              {isOwner && !String(item.id).startsWith('legacy-') && (
                                <TouchableOpacity
                                  style={styles.removeRowBtn}
                                  onPress={() => handleMobileDeletePortfolio(item)}
                                >
                                  <Feather name="trash-2" size={14} color="#DC2626" />
                                </TouchableOpacity>
                              )}
                            </View>
                          </View>
                        ))}
                      </View>
                    )}
                  </View>
                );
              })()}

              {provTab === 'About' && (
                <View style={styles.secPad}>
                  <Text style={styles.secTitle}>About &amp; Contact</Text>
                  <View style={styles.aboutSectionCard}>
                    <Text style={styles.offDesc}>{selectedProv.bio || 'No bio provided yet.'}</Text>
                    {!!selectedProv.phone && (
                      <View style={styles.aboutContactRow}>
                        <Feather name="phone" size={14} color="#6D28D9" />
                        <Text style={styles.offPrice}>{selectedProv.phone}</Text>
                        {selectedProv.phone_verified && (
                          <MaterialCommunityIcons name="check-decagram" size={15} color="#16A34A" />
                        )}
                      </View>
                    )}
                    {!!selectedProv.email && (
                      <View style={styles.aboutContactRow}>
                        <Feather name="mail" size={14} color="#6D28D9" />
                        <Text style={styles.offPrice}>{selectedProv.email}</Text>
                        {selectedProv.email_verified && (
                          <MaterialCommunityIcons name="check-decagram" size={15} color="#16A34A" />
                        )}
                      </View>
                    )}
                    {(selectedProv.city || selectedProv.district || selectedProv.country || selectedProv.location) && (
                      <View style={styles.aboutContactRow}>
                        <Feather name="map-pin" size={14} color="#6D28D9" />
                        <Text style={styles.offPrice}>
                          {[selectedProv.city, selectedProv.district, selectedProv.country]
                            .filter(Boolean)
                            .join(', ') || selectedProv.location}
                        </Text>
                      </View>
                    )}
                    {!!selectedProv.working_since && (
                      <View style={styles.aboutContactRow}>
                        <Feather name="calendar" size={14} color="#6D28D9" />
                        <Text style={styles.offPrice}>Working since {selectedProv.working_since}</Text>
                      </View>
                    )}
                    {!!selectedProv.website_url && (
                      <TouchableOpacity
                        style={styles.aboutContactRow}
                        onPress={() => Linking.openURL(selectedProv.website_url).catch(() => {})}
                      >
                        <Feather name="globe" size={14} color="#6D28D9" />
                        <Text style={[styles.offPrice, { color: '#6D28D9', textDecorationLine: 'underline' }]}>
                          {selectedProv.website_url.replace(/^https?:\/\//i, '')}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              )}

              {provTab === 'Reviews' && (
                <View style={styles.secPad}>
                  <Text style={styles.secTitle}>Client Reviews ({provReviews.length})</Text>
                  <View style={styles.aboutContactRow}>
                    <Feather name="lock" size={12} color="#64748B" />
                    <Text style={{ fontSize: 11.5, color: '#64748B', flex: 1 }}>
                      Only the reviewer can edit or delete their review — providers cannot delete reviews
                    </Text>
                  </View>

                  {myExistingReview ? (
                    <View style={styles.reviewComposerCard}>
                      <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#2E0362' }}>
                        You have already submitted a review for this provider (1 review per user). You can edit or delete your review below.
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.reviewComposerCard}>
                      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                        {[1, 2, 3, 4, 5].map((num) => (
                          <TouchableOpacity
                            key={num}
                            onPress={() => setNewReviewRating(num)}
                            style={{
                              paddingHorizontal: 9,
                              paddingVertical: 5,
                              borderRadius: 8,
                              backgroundColor: newReviewRating >= num ? '#F59E0B' : '#E2E8F0',
                            }}
                          >
                            <Ionicons name="star" size={14} color="#FFFFFF" />
                          </TouchableOpacity>
                        ))}
                      </View>
                      <TextInput
                        style={[styles.input, { height: 64, textAlignVertical: 'top' }]}
                        multiline
                        placeholder="Write your experience..."
                        value={newReviewComment}
                        onChangeText={setNewReviewComment}
                      />
                      <TouchableOpacity
                        style={[styles.bookNowBtn, { alignSelf: 'flex-start' }]}
                        disabled={submittingReview}
                        onPress={handleMobilePostReview}
                      >
                        <Text style={styles.bookNowText}>
                          {submittingReview ? 'Posting...' : 'Post Review'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {provReviews.length === 0 ? (
                    <Text style={styles.offDesc}>No reviews yet.</Text>
                  ) : (
                    provReviews.map((r) => {
                      const canEditOrDelete = isMyReview(r);
                      const isEditingThis = editingReviewId === r.id;
                      const isEdited =
                        r.updated_at &&
                        r.created_at &&
                        new Date(r.updated_at).getTime() - new Date(r.created_at).getTime() > 5000;
                      return (
                        <View key={r.id} style={styles.offeringBox}>
                          <View style={{ flex: 1, gap: 6 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', flex: 1 }}>
                                <Text style={styles.offTitle}>{r.reviewer_name}</Text>
                                <View style={{ flexDirection: 'row', gap: 2 }}>
                                  {Array.from({ length: Number(r.rating || 5) }).map((_, idx) => (
                                    <Ionicons key={idx} name="star" size={12} color="#F59E0B" />
                                  ))}
                                </View>
                                {isEdited && (
                                  <Text style={{ fontSize: 10.5, color: '#64748B', fontWeight: '600' }}>(Edited)</Text>
                                )}
                              </View>
                              {canEditOrDelete && !isEditingThis && (
                                <View style={{ flexDirection: 'row', gap: 6 }}>
                                  <TouchableOpacity
                                    style={styles.ownerMiniBtn}
                                    onPress={() => startMobileEditReview(r)}
                                  >
                                    <Feather name="edit-2" size={11} color="#5B21B6" />
                                    <Text style={[styles.ownerMiniBtnText, { color: '#5B21B6' }]}>Edit</Text>
                                  </TouchableOpacity>
                                  <TouchableOpacity
                                    style={[styles.ownerMiniBtn, styles.ownerMiniBtnDanger]}
                                    disabled={deletingReviewId === r.id}
                                    onPress={() => handleMobileDeleteReview(r.id)}
                                  >
                                    <Feather name="trash-2" size={11} color="#DC2626" />
                                    <Text style={[styles.ownerMiniBtnText, { color: '#DC2626' }]}>
                                      {deletingReviewId === r.id ? '...' : 'Delete'}
                                    </Text>
                                  </TouchableOpacity>
                                </View>
                              )}
                            </View>

                            {isEditingThis ? (
                              <View style={{ gap: 8, marginTop: 4 }}>
                                <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                                  {[1, 2, 3, 4, 5].map((num) => (
                                    <TouchableOpacity
                                      key={num}
                                      onPress={() => setEditReviewRating(num)}
                                      style={{
                                        paddingHorizontal: 8,
                                        paddingVertical: 4,
                                        borderRadius: 7,
                                        backgroundColor: editReviewRating >= num ? '#F59E0B' : '#E2E8F0',
                                      }}
                                    >
                                      <Ionicons name="star" size={13} color="#FFFFFF" />
                                    </TouchableOpacity>
                                  ))}
                                </View>
                                <TextInput
                                  style={[styles.input, { height: 60, textAlignVertical: 'top' }]}
                                  multiline
                                  placeholder="Update your review..."
                                  value={editReviewComment}
                                  onChangeText={setEditReviewComment}
                                />
                                <View style={{ flexDirection: 'row', gap: 8 }}>
                                  <TouchableOpacity
                                    style={styles.bookNowBtn}
                                    disabled={savingReviewEdit}
                                    onPress={() => handleMobileSaveReviewEdit(r.id)}
                                  >
                                    <Text style={styles.bookNowText}>
                                      {savingReviewEdit ? 'Saving...' : 'Save Review'}
                                    </Text>
                                  </TouchableOpacity>
                                  <TouchableOpacity
                                    style={styles.ownerMiniBtn}
                                    disabled={savingReviewEdit}
                                    onPress={cancelMobileEditReview}
                                  >
                                    <Text style={styles.ownerMiniBtnText}>Cancel</Text>
                                  </TouchableOpacity>
                                </View>
                              </View>
                            ) : (
                              <Text style={styles.offDesc}>{r.comment}</Text>
                            )}

                            <TouchableOpacity
                              style={[styles.likePillBtn, r.is_liked && styles.likePillBtnActive]}
                              onPress={() => handleMobileToggleLikeReview(r)}
                            >
                              <Feather name="thumbs-up" size={12} color={r.is_liked ? '#6D28D9' : '#475569'} />
                              <Text style={[styles.likePillText, r.is_liked && { color: '#6D28D9' }]}>
                                Like ({Number(r.likes_count || 0)})
                              </Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      );
                    })
                  )}
                </View>
              )}

              {provTab === 'Visitors' && (
                <View style={styles.secPad}>
                  <Text style={styles.secTitle}>Profile Visitors ({provVisitors.length})</Text>
                  <Text style={styles.offDesc}>
                    Total profile views: {Number(selectedProv.visits_count ?? provVisitors.length)}
                  </Text>
                  {provVisitors.length === 0 ? (
                    <Text style={styles.offDesc}>No visitors recorded yet.</Text>
                  ) : (
                    provVisitors.map((vis) => (
                      <View key={vis.id} style={styles.visitorRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.offTitle}>{vis.visitor_name}</Text>
                          <Text style={styles.offDesc}>{formatVisitTime(vis.visited_at)}</Text>
                        </View>
                        <Feather name="eye" size={15} color="#6220FE" />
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
                    <Text style={styles.secTitle}>{editingSrvId ? 'Edit Service' : 'Add New Service'}</Text>
                    <TouchableOpacity onPress={() => setAddServiceOpen(false)}>
                      <Feather name="x" size={20} color="#232356" />
                    </TouchableOpacity>
                  </View>
                  <TextInput
                    style={styles.input}
                    placeholder="Service Name (e.g. SEO Audit & Plan) *"
                    value={serviceForm.title}
                    onChangeText={(t) => setServiceForm((p) => ({ ...p, title: t }))}
                  />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      placeholder="Starting Price (e.g. ₹2,999) *"
                      value={serviceForm.priceMin}
                      onChangeText={(t) => setServiceForm((p) => ({ ...p, priceMin: t }))}
                    />
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      placeholder="End Price (e.g. ₹9,999)"
                      value={serviceForm.priceMax}
                      onChangeText={(t) => setServiceForm((p) => ({ ...p, priceMax: t }))}
                    />
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      placeholder="Unit (/Project, /Month)"
                      value={serviceForm.priceUnit}
                      onChangeText={(t) => setServiceForm((p) => ({ ...p, priceUnit: t }))}
                    />
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      placeholder="Delivery (e.g. 5–7 Days)"
                      value={serviceForm.deliveryDays}
                      onChangeText={(t) => setServiceForm((p) => ({ ...p, deliveryDays: t }))}
                    />
                  </View>
                  <TextInput
                    style={styles.input}
                    placeholder="Service Demo Link (Optional URL)"
                    autoCapitalize="none"
                    value={serviceForm.demoUrl}
                    onChangeText={(t) => setServiceForm((p) => ({ ...p, demoUrl: t }))}
                  />
                  <TextInput
                    style={[styles.input, { height: 72, textAlignVertical: 'top' }]}
                    multiline
                    placeholder="Short description of this service..."
                    value={serviceForm.description}
                    onChangeText={(t) => setServiceForm((p) => ({ ...p, description: t }))}
                  />
                  <TouchableOpacity style={styles.fullPurpleBtn} disabled={addingService} onPress={handleAddServiceOffering}>
                    <Text style={styles.fullPurpleText}>
                      {addingService ? 'Saving...' : editingSrvId ? 'Save Changes' : 'Publish Service'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* EDIT PROVIDER PROFILE OVERLAY (Brand Logo + Details) */}
            {editProvOpen && (
              <View style={styles.inlineSheetBackdrop}>
                <View style={[styles.sheetCard, { maxHeight: '86%' }]}>
                  <View style={styles.sheetHead}>
                    <Text style={styles.secTitle}>Edit Profile &amp; Brand Logo</Text>
                    <TouchableOpacity onPress={() => setEditProvOpen(false)}>
                      <Feather name="x" size={20} color="#232356" />
                    </TouchableOpacity>
                  </View>
                  <ScrollView contentContainerStyle={{ gap: 9 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      {!!editProvForm.avatarUrl && (
                        <Image
                          source={{ uri: editProvForm.avatarUrl }}
                          style={{ width: 46, height: 46, borderRadius: 10 }}
                        />
                      )}
                      <TouchableOpacity
                        style={styles.otpBtn}
                        disabled={uploadingEditLogo}
                        onPress={() =>
                          pickAndUploadMedia(
                            false,
                            (url) => setEditProvForm((p) => ({ ...p, avatarUrl: url })),
                            setUploadingEditLogo
                          )
                        }
                      >
                        <Text style={styles.otpBtnText}>
                          {uploadingEditLogo ? 'Uploading...' : 'Change Brand Logo'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                    <TextInput
                      style={styles.input}
                      placeholder="Business Name *"
                      value={editProvForm.businessName}
                      onChangeText={(t) => setEditProvForm((p) => ({ ...p, businessName: t }))}
                    />
                    <TextInput
                      style={styles.input}
                      placeholder="Specialization *"
                      value={editProvForm.specialization}
                      onChangeText={(t) => setEditProvForm((p) => ({ ...p, specialization: t }))}
                    />
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <TextInput
                        style={[styles.input, { flex: 1 }]}
                        placeholder="City"
                        value={editProvForm.city}
                        onChangeText={(t) => setEditProvForm((p) => ({ ...p, city: t }))}
                      />
                      <TextInput
                        style={[styles.input, { flex: 1 }]}
                        placeholder="District"
                        value={editProvForm.district}
                        onChangeText={(t) => setEditProvForm((p) => ({ ...p, district: t }))}
                      />
                      <TextInput
                        style={[styles.input, { flex: 1 }]}
                        placeholder="Country"
                        value={editProvForm.country}
                        onChangeText={(t) => setEditProvForm((p) => ({ ...p, country: t }))}
                      />
                    </View>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <TouchableOpacity
                        style={[styles.dropdownBtn, { flex: 1 }]}
                        onPress={() => setEditYearPickerOpen((prev) => !prev)}
                      >
                        <Text numberOfLines={1} style={styles.dropdownBtnText}>
                          {editProvForm.workingSince || 'Working Since'}
                        </Text>
                        <Feather
                          name={editYearPickerOpen ? 'chevron-up' : 'chevron-down'}
                          size={14}
                          color="#232356"
                        />
                      </TouchableOpacity>
                      <TextInput
                        style={[styles.input, { flex: 1.4 }]}
                        placeholder="Website"
                        autoCapitalize="none"
                        value={editProvForm.websiteUrl}
                        onChangeText={(t) => setEditProvForm((p) => ({ ...p, websiteUrl: t }))}
                      />
                    </View>
                    {editYearPickerOpen && (
                      <ScrollView nestedScrollEnabled style={[styles.dropdownList, { maxHeight: 150 }]}>
                        {WORKING_SINCE_YEARS.map((yr) => {
                          const active = String(editProvForm.workingSince || '') === yr;
                          return (
                            <TouchableOpacity
                              key={yr}
                              style={[styles.dropdownItem, active && styles.dropdownItemActive]}
                              onPress={() => {
                                setEditProvForm((p) => ({ ...p, workingSince: yr }));
                                setEditYearPickerOpen(false);
                              }}
                            >
                              <Text
                                style={[
                                  styles.dropdownItemText,
                                  active && { color: '#6220FE', fontWeight: '700' },
                                ]}
                              >
                                {yr}
                              </Text>
                              {active && <Feather name="check" size={14} color="#6220FE" />}
                            </TouchableOpacity>
                          );
                        })}
                      </ScrollView>
                    )}
                    <TextInput
                      style={[styles.input, { height: 66, textAlignVertical: 'top' }]}
                      multiline
                      placeholder="About / Bio"
                      value={editProvForm.bio}
                      onChangeText={(t) => setEditProvForm((p) => ({ ...p, bio: t }))}
                    />
                  </ScrollView>
                  <TouchableOpacity style={styles.fullPurpleBtn} disabled={savingProv} onPress={handleSaveProviderEdit}>
                    <Text style={styles.fullPurpleText}>{savingProv ? 'Saving...' : 'Save Profile'}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* ADD PORTFOLIO ITEM OVERLAY */}
            {addPortfolioOpen && (
              <View style={styles.inlineSheetBackdrop}>
                <View style={[styles.sheetCard, { maxHeight: '84%' }]}>
                  <View style={styles.sheetHead}>
                    <Text style={styles.secTitle}>Add Portfolio Photo / Video</Text>
                    <TouchableOpacity onPress={() => setAddPortfolioOpen(false)}>
                      <Feather name="x" size={20} color="#232356" />
                    </TouchableOpacity>
                  </View>
                  <ScrollView contentContainerStyle={{ gap: 9 }}>
                    <TextInput
                      style={styles.input}
                      placeholder="Title *"
                      value={portfolioForm.title}
                      onChangeText={(t) => setPortfolioForm((p) => ({ ...p, title: t }))}
                    />
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                      {PORTFOLIO_CATEGORIES.map((c) => (
                        <TouchableOpacity
                          key={c}
                          style={[styles.catChip, portfolioForm.category === c && styles.catChipActive]}
                          onPress={() => setPortfolioForm((p) => ({ ...p, category: c }))}
                        >
                          <Text style={[styles.catChipText, portfolioForm.category === c && styles.catChipTextActive]}>
                            {c}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      {['photo', 'video'].map((mt) => (
                        <TouchableOpacity
                          key={mt}
                          style={[styles.catChip, portfolioForm.mediaType === mt && styles.catChipActive]}
                          onPress={() => setPortfolioForm((p) => ({ ...p, mediaType: mt }))}
                        >
                          <Text style={[styles.catChipText, portfolioForm.mediaType === mt && styles.catChipTextActive]}>
                            {mt === 'photo' ? '📷 Photo' : '🎬 Video'}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    <TouchableOpacity
                      style={styles.otpBtn}
                      disabled={uploadingPortfolioMedia}
                      onPress={() =>
                        pickAndUploadMedia(
                          portfolioForm.mediaType === 'video',
                          (url) => setPortfolioForm((p) => ({ ...p, mediaUrl: url })),
                          setUploadingPortfolioMedia
                        )
                      }
                    >
                      <Text style={styles.otpBtnText}>
                        {uploadingPortfolioMedia
                          ? 'Uploading...'
                          : portfolioForm.mediaType === 'video'
                          ? 'Pick & Upload Video'
                          : 'Pick & Upload Photo'}
                      </Text>
                    </TouchableOpacity>
                    <TextInput
                      style={styles.input}
                      placeholder="Or paste photo / video URL..."
                      autoCapitalize="none"
                      value={portfolioForm.mediaUrl}
                      onChangeText={(t) => setPortfolioForm((p) => ({ ...p, mediaUrl: t }))}
                    />
                    <TextInput
                      style={[styles.input, { height: 56, textAlignVertical: 'top' }]}
                      multiline
                      placeholder="Short description..."
                      value={portfolioForm.description}
                      onChangeText={(t) => setPortfolioForm((p) => ({ ...p, description: t }))}
                    />
                  </ScrollView>
                  <TouchableOpacity style={styles.fullPurpleBtn} disabled={addingPortfolio} onPress={handleMobileAddPortfolio}>
                    <Text style={styles.fullPurpleText}>{addingPortfolio ? 'Adding...' : 'Add to Portfolio'}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* IMAGE PREVIEW OVERLAY */}
            {Boolean(previewPortfolioItem) && (
              <View style={[styles.inlineSheetBackdrop, { justifyContent: 'center', padding: 16 }]}>
                <View style={{ backgroundColor: '#FFFFFF', borderRadius: 12, padding: 10, gap: 8 }}>
                  <Image
                    source={{ uri: previewPortfolioItem.media_url }}
                    style={{ width: '100%', height: 280, borderRadius: 8 }}
                    resizeMode="contain"
                  />
                  <Text style={styles.offTitle}>{previewPortfolioItem.title}</Text>
                  <TouchableOpacity style={styles.fullPurpleBtn} onPress={() => setPreviewPortfolioItem(null)}>
                    <Text style={styles.fullPurpleText}>Close</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            <FortaaShareModal
              visible={Boolean(shareSheetItem)}
              onClose={() => setShareSheetItem(null)}
              currentUser={user}
              shareItem={shareSheetItem}
            />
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
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                {!!provForm.avatarUrl && (
                  <Image
                    source={{ uri: provForm.avatarUrl }}
                    style={{ width: 44, height: 44, borderRadius: 10 }}
                  />
                )}
                <TouchableOpacity
                  style={styles.otpBtn}
                  disabled={uploadingProvLogo}
                  onPress={() =>
                    pickAndUploadMedia(
                      false,
                      (url) => setProvForm((p) => ({ ...p, avatarUrl: url })),
                      setUploadingProvLogo
                    )
                  }
                >
                  <Text style={styles.otpBtnText}>
                    {uploadingProvLogo ? 'Uploading...' : 'Upload Brand Logo (Optional)'}
                  </Text>
                </TouchableOpacity>
              </View>
              <TextInput
                style={styles.input}
                placeholder="Business Name *"
                value={provForm.businessName}
                onChangeText={(t) => setProvForm((p) => ({ ...p, businessName: t }))}
              />

              <View>
                <TouchableOpacity
                  style={styles.dropdownBtn}
                  onPress={() => setSpecDropdownOpen((o) => !o)}
                >
                  <Text style={styles.dropdownBtnText}>
                    {provForm.specialization || 'Select Specialization *'}
                  </Text>
                  <Feather
                    name={specDropdownOpen ? 'chevron-up' : 'chevron-down'}
                    size={16}
                    color="#232356"
                  />
                </TouchableOpacity>
                {specDropdownOpen && (
                  <View style={styles.dropdownList}>
                    {SPECIALIZATION_OPTIONS.map((spec) => {
                      const active = provForm.specialization === spec;
                      return (
                        <TouchableOpacity
                          key={spec}
                          style={[styles.dropdownItem, active && styles.dropdownItemActive]}
                          onPress={() => {
                            setProvForm((p) => ({ ...p, specialization: spec }));
                            setSpecDropdownOpen(false);
                          }}
                        >
                          <Text
                            style={[
                              styles.dropdownItemText,
                              active && { color: '#6220FE', fontWeight: '700' },
                            ]}
                          >
                            {spec}
                          </Text>
                          {active && <Feather name="check" size={14} color="#6220FE" />}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
              </View>

              {provForm.specialization === 'Other' && (
                <TextInput
                  style={styles.input}
                  placeholder="Enter Custom Specialization *"
                  value={provForm.customSpecialization}
                  onChangeText={(t) => setProvForm((p) => ({ ...p, customSpecialization: t }))}
                />
              )}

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

              <View style={{ flexDirection: 'row', gap: 6 }}>
                <TouchableOpacity
                  style={[styles.dropdownBtn, { flex: 1 }]}
                  onPress={() => setActiveLocPicker((p) => (p === 'country' ? null : 'country'))}
                >
                  <Text numberOfLines={1} style={styles.dropdownBtnText}>
                    {provForm.country || 'Country *'}
                  </Text>
                  <Feather
                    name={activeLocPicker === 'country' ? 'chevron-up' : 'chevron-down'}
                    size={14}
                    color="#232356"
                  />
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.dropdownBtn, { flex: 1 }]}
                  onPress={() => setActiveLocPicker((p) => (p === 'district' ? null : 'district'))}
                >
                  <Text numberOfLines={1} style={styles.dropdownBtnText}>
                    {provForm.district || 'District'}
                  </Text>
                  <Feather
                    name={activeLocPicker === 'district' ? 'chevron-up' : 'chevron-down'}
                    size={14}
                    color="#232356"
                  />
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.dropdownBtn, { flex: 1 }]}
                  onPress={() => setActiveLocPicker((p) => (p === 'city' ? null : 'city'))}
                >
                  <Text numberOfLines={1} style={styles.dropdownBtnText}>
                    {provForm.city || 'City *'}
                  </Text>
                  <Feather
                    name={activeLocPicker === 'city' ? 'chevron-up' : 'chevron-down'}
                    size={14}
                    color="#232356"
                  />
                </TouchableOpacity>
              </View>

              {Boolean(activeLocPicker && activeLocPicker !== 'workingSince') && (
                <ScrollView nestedScrollEnabled style={[styles.dropdownList, { maxHeight: 165 }]}>
                  {(activeLocPicker === 'country'
                    ? COUNTRY_OPTIONS
                    : activeLocPicker === 'district'
                    ? mobileDistrictOptions
                    : mobileCityOptions
                  ).map((item) => {
                    const active = provForm[activeLocPicker] === item;
                    return (
                      <TouchableOpacity
                        key={item}
                        style={[styles.dropdownItem, active && styles.dropdownItemActive]}
                        onPress={() => {
                          if (activeLocPicker === 'country') {
                            setProvForm((p) => ({
                              ...p,
                              country: item,
                              district: item === 'Other' ? 'Other' : '',
                              city: item === 'Other' ? 'Other' : '',
                            }));
                          } else if (activeLocPicker === 'district') {
                            const allowedCities = DISTRICT_CITIES[item] || [];
                            setProvForm((p) => ({
                              ...p,
                              district: item,
                              city:
                                item === 'Other'
                                  ? 'Other'
                                  : allowedCities.includes(p.city)
                                  ? p.city
                                  : '',
                            }));
                          } else {
                            setProvForm((p) => ({ ...p, city: item }));
                          }
                          setActiveLocPicker(null);
                        }}
                      >
                        <Text
                          style={[
                            styles.dropdownItemText,
                            active && { color: '#6220FE', fontWeight: '700' },
                          ]}
                        >
                          {item}
                        </Text>
                        {active && <Feather name="check" size={14} color="#6220FE" />}
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}

              {(provForm.country === 'Other' ||
                provForm.district === 'Other' ||
                provForm.city === 'Other') && (
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {provForm.country === 'Other' && (
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      placeholder="Country Name *"
                      value={provForm.customCountry}
                      onChangeText={(t) => setProvForm((p) => ({ ...p, customCountry: t }))}
                    />
                  )}
                  {provForm.district === 'Other' && (
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      placeholder="District Name"
                      value={provForm.customDistrict}
                      onChangeText={(t) => setProvForm((p) => ({ ...p, customDistrict: t }))}
                    />
                  )}
                  {provForm.city === 'Other' && (
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      placeholder="City Name *"
                      value={provForm.customCity}
                      onChangeText={(t) => setProvForm((p) => ({ ...p, customCity: t }))}
                    />
                  )}
                </View>
              )}

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TouchableOpacity
                  style={[styles.dropdownBtn, { flex: 1 }]}
                  onPress={() => setActiveLocPicker((p) => (p === 'workingSince' ? null : 'workingSince'))}
                >
                  <Text numberOfLines={1} style={styles.dropdownBtnText}>
                    {provForm.workingSince || 'Working Since (Year)'}
                  </Text>
                  <Feather
                    name={activeLocPicker === 'workingSince' ? 'chevron-up' : 'chevron-down'}
                    size={14}
                    color="#232356"
                  />
                </TouchableOpacity>
                <TextInput
                  style={[styles.input, { flex: 1.4 }]}
                  placeholder="Company Website (https://...)"
                  autoCapitalize="none"
                  value={provForm.websiteUrl}
                  onChangeText={(t) => setProvForm((p) => ({ ...p, websiteUrl: t }))}
                />
              </View>
              {activeLocPicker === 'workingSince' && (
                <ScrollView nestedScrollEnabled style={[styles.dropdownList, { maxHeight: 165 }]}>
                  {WORKING_SINCE_YEARS.map((yr) => {
                    const active = provForm.workingSince === yr;
                    return (
                      <TouchableOpacity
                        key={yr}
                        style={[styles.dropdownItem, active && styles.dropdownItemActive]}
                        onPress={() => {
                          setProvForm((p) => ({ ...p, workingSince: yr }));
                          setActiveLocPicker(null);
                        }}
                      >
                        <Text
                          style={[
                            styles.dropdownItemText,
                            active && { color: '#6220FE', fontWeight: '700' },
                          ]}
                        >
                          {yr}
                        </Text>
                        {active && <Feather name="check" size={14} color="#6220FE" />}
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}

              {/* Phone + OTP */}
              <View style={{ gap: 6 }}>
                <View style={styles.otpRow}>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    placeholder="Phone *"
                    keyboardType="phone-pad"
                    value={provForm.phone}
                    onChangeText={(t) => {
                      setProvForm((p) => ({ ...p, phone: t }));
                      setPhoneOtpState(INITIAL_OTP_STATE);
                    }}
                  />
                  {phoneOtpState.verified ? (
                    <View style={styles.otpVerifiedPill}>
                      <Text style={styles.otpVerifiedText}>Verified ✓</Text>
                    </View>
                  ) : (
                    <TouchableOpacity
                      style={styles.otpBtn}
                      disabled={phoneOtpState.sending}
                      onPress={handleSendPhoneOtp}
                    >
                      <Text style={styles.otpBtnText}>
                        {phoneOtpState.sending
                          ? '...'
                          : phoneOtpState.sent
                          ? 'Resend'
                          : 'Verify OTP'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
                {phoneOtpState.sent && !phoneOtpState.verified && (
                  phoneOtpState.waitingWa ? (
                    <View style={[styles.otpVerifyBox, { flexWrap: 'wrap', gap: 8 }]}>
                      <Text style={[styles.otpHintText, { flex: 1 }]}>
                        Send code {phoneOtpState.waCode} in WhatsApp to auto-verify.
                      </Text>
                      <TouchableOpacity
                        style={styles.otpBtn}
                        onPress={() => phoneOtpState.waUrl && Linking.openURL(phoneOtpState.waUrl).catch(() => {})}
                      >
                        <Text style={styles.otpBtnText}>Open WhatsApp</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.bookNowBtn}
                        disabled={phoneOtpState.verifying}
                        onPress={handleCheckWaVerification}
                      >
                        <Text style={styles.bookNowText}>
                          {phoneOtpState.verifying ? '...' : 'Check Status'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <>
                      <View style={styles.otpVerifyBox}>
                        <TextInput
                          style={[styles.input, { flex: 1, paddingVertical: 6 }]}
                          placeholder="Enter OTP (111111)"
                          keyboardType="number-pad"
                          maxLength={6}
                          value={phoneOtpState.code}
                          onChangeText={(t) => setPhoneOtpState((s) => ({ ...s, code: t }))}
                        />
                        <TouchableOpacity
                          style={styles.bookNowBtn}
                          disabled={phoneOtpState.verifying}
                          onPress={handleVerifyPhoneOtp}
                        >
                          <Text style={styles.bookNowText}>
                            {phoneOtpState.verifying ? '...' : 'Confirm'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                      <Text style={styles.otpHintText}>WhatsApp OTP: 111111</Text>
                    </>
                  )
                )}
              </View>

              {/* Email + OTP */}
              <View style={{ gap: 6 }}>
                <View style={styles.otpRow}>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    placeholder="Email *"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    value={provForm.email}
                    onChangeText={(t) => {
                      setProvForm((p) => ({ ...p, email: t }));
                      setEmailOtpState(INITIAL_OTP_STATE);
                    }}
                  />
                  {emailOtpState.verified ? (
                    <View style={styles.otpVerifiedPill}>
                      <Text style={styles.otpVerifiedText}>Verified ✓</Text>
                    </View>
                  ) : (
                    <TouchableOpacity
                      style={styles.otpBtn}
                      disabled={emailOtpState.sending}
                      onPress={handleSendEmailOtp}
                    >
                      <Text style={styles.otpBtnText}>
                        {emailOtpState.sending
                          ? '...'
                          : emailOtpState.sent
                          ? 'Resend'
                          : 'Verify OTP'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
                {emailOtpState.sent && !emailOtpState.verified && (
                  <View style={styles.otpVerifyBox}>
                    <TextInput
                      style={[styles.input, { flex: 1, paddingVertical: 6 }]}
                      placeholder="Enter 6-digit Email OTP"
                      keyboardType="number-pad"
                      maxLength={6}
                      value={emailOtpState.code}
                      onChangeText={(t) => setEmailOtpState((s) => ({ ...s, code: t }))}
                    />
                    <TouchableOpacity
                      style={styles.bookNowBtn}
                      disabled={emailOtpState.verifying}
                      onPress={handleVerifyEmailOtp}
                    >
                      <Text style={styles.bookNowText}>
                        {emailOtpState.verifying ? '...' : 'Confirm'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>

              <View style={styles.multiServicesBox}>
                <View style={styles.sheetHead}>
                  <Text style={styles.offTitle}>Services Offered (Multiple Allowed)</Text>
                  <TouchableOpacity
                    style={styles.addRowBtn}
                    onPress={() =>
                      setProvForm((p) => ({
                        ...p,
                        services: [...(p.services || []), { ...EMPTY_SERVICE_ROW }],
                      }))
                    }
                  >
                    <Text style={styles.addRowBtnText}>+ Add More</Text>
                  </TouchableOpacity>
                </View>
                {(provForm.services || []).map((srvItem, idx) => (
                  <View key={idx} style={styles.multiServiceCard}>
                    <View style={styles.sheetHead}>
                      <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#6220FE' }}>
                        Service #{idx + 1}
                      </Text>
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
                    <TextInput
                      style={styles.input}
                      placeholder="Service Name *"
                      value={srvItem.title}
                      onChangeText={(t) =>
                        setProvForm((p) => ({
                          ...p,
                          services: p.services.map((it, i) => (i === idx ? { ...it, title: t } : it)),
                        }))
                      }
                    />
                    <TextInput
                      style={[styles.input, { height: 54, textAlignVertical: 'top' }]}
                      multiline
                      placeholder="Service Description..."
                      value={srvItem.description}
                      onChangeText={(t) =>
                        setProvForm((p) => ({
                          ...p,
                          services: p.services.map((it, i) =>
                            i === idx ? { ...it, description: t } : it
                          ),
                        }))
                      }
                    />
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <TextInput
                        style={[styles.input, { flex: 1 }]}
                        placeholder="Starting Price *"
                        value={srvItem.priceMin}
                        onChangeText={(t) =>
                          setProvForm((p) => ({
                            ...p,
                            services: p.services.map((it, i) =>
                              i === idx ? { ...it, priceMin: t } : it
                            ),
                          }))
                        }
                      />
                      <TextInput
                        style={[styles.input, { flex: 1 }]}
                        placeholder="End Price"
                        value={srvItem.priceMax}
                        onChangeText={(t) =>
                          setProvForm((p) => ({
                            ...p,
                            services: p.services.map((it, i) =>
                              i === idx ? { ...it, priceMax: t } : it
                            ),
                          }))
                        }
                      />
                    </View>
                    <TextInput
                      style={styles.input}
                      placeholder="Service Demo Link (Optional URL)"
                      autoCapitalize="none"
                      value={srvItem.demoUrl}
                      onChangeText={(t) =>
                        setProvForm((p) => ({
                          ...p,
                          services: p.services.map((it, i) =>
                            i === idx ? { ...it, demoUrl: t } : it
                          ),
                        }))
                      }
                    />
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
  colWrap: { paddingHorizontal: 12, gap: 10, justifyContent: 'space-between' },
  heroCard: {
    marginHorizontal: 12,
    borderRadius: 18,
    padding: 16,
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
    elevation: 6,
    shadowColor: '#5B21B6',
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
  },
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
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(109, 40, 217, 0.16)',
    padding: 9,
    gap: 6,
    elevation: 4,
    shadowColor: '#5B21B6',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  photoWrap: { width: '100%', height: 112, borderRadius: 12, overflow: 'hidden', position: 'relative' },
  photoImg: { width: '100%', height: '100%' },
  featBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    backgroundColor: '#D97706',
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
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
  cardBody: { gap: 4, flex: 1 },
  iconStatRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  cardName: { fontSize: 13, fontWeight: '700', color: '#160336' },
  cardSpec: { fontSize: 11, color: '#475569', fontWeight: '500' },
  cardStat: { fontSize: 10.5, color: '#160336', fontWeight: '500', flex: 1 },
  cardBtnRow: { flexDirection: 'row', gap: 5, marginTop: 6 },
  followBtn: {
    flex: 1.2,
    height: 30,
    borderRadius: 999,
    backgroundColor: '#6D28D9',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 6,
  },
  followBtnActive: { backgroundColor: '#16A34A' },
  followBtnText: { fontSize: 10, fontWeight: '700', color: '#FFFFFF' },
  msgBtn: {
    flex: 1,
    height: 30,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(109, 40, 217, 0.28)',
    backgroundColor: '#FAF8FF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 5,
  },
  msgBtnText: { fontSize: 10, fontWeight: '700', color: '#160336' },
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
  provCover: { height: 92 },
  provProfileCard: {
    marginHorizontal: 12,
    marginTop: -44,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 15,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.28)',
    elevation: 4,
    shadowColor: '#5B21B6',
    shadowOpacity: 0.1,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    gap: 7,
    alignItems: 'flex-start',
  },
  provPhotoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    gap: 10,
  },
  provPhotoLeftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  provBackBtn: {
    width: 36,
    height: 36,
    borderRadius: 999,
    backgroundColor: '#F5F0FF',
    borderWidth: 1,
    borderColor: 'rgba(109, 40, 217, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  provShareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    height: 34,
    borderRadius: 999,
    backgroundColor: '#FAF8FF',
    borderWidth: 1,
    borderColor: 'rgba(109, 40, 217, 0.25)',
  },
  provShareBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#6D28D9',
  },
  provAvatar: { width: 74, height: 74, borderRadius: 14, borderWidth: 3, borderColor: '#FFFBEB' },
  provNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 2 },
  provName: { fontSize: 19, fontWeight: '800', color: '#160336' },
  topRatedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#D97706',
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: 999,
  },
  topRatedText: { fontSize: 10.5, fontWeight: '700', color: '#FFFFFF' },
  provSpec: { fontSize: 13.5, fontWeight: '700', color: '#160336' },
  provMetaWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' },
  provMetaChip: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  provMeta: { fontSize: 11.5, color: '#475569', fontWeight: '600' },
  provBio: { fontSize: 12.5, lineHeight: 18, color: '#475569' },
  provActionRow: { flexDirection: 'row', gap: 8, width: '100%', marginTop: 6 },
  subTabsRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingRight: 20, marginTop: 12 },
  subTabBtn: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 14,
    height: 36,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(109, 40, 217, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  subTabBtnActive: { backgroundColor: '#6D28D9', borderColor: '#6D28D9' },
  subTabText: { fontSize: 12.5, fontWeight: '700', color: '#160336' },
  subTabTextActive: { color: '#FFFFFF' },
  aboutSectionCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(109, 40, 217, 0.16)',
    borderRadius: 15,
    padding: 14,
    gap: 10,
  },
  aboutContactRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  reviewComposerCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(109, 40, 217, 0.16)',
    borderRadius: 15,
    padding: 12,
    gap: 9,
  },
  secPad: { padding: 12, gap: 10 },
  secTitle: { fontSize: 16, fontWeight: '800', color: '#160336' },
  offeringBox: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(109, 40, 217, 0.18)',
    borderRadius: 15,
    padding: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  offTitle: { fontSize: 13.5, fontWeight: '700', color: '#160336' },
  offDesc: { fontSize: 12, color: '#475569' },
  offPrice: { fontSize: 12.5, fontWeight: '700', color: '#160336' },
  bookNowBtn: { backgroundColor: '#6D28D9', paddingHorizontal: 13, height: 32, borderRadius: 999, justifyContent: 'center' },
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
  dropdownBtn: {
    borderWidth: 1,
    borderColor: '#D5D9E8',
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
  },
  dropdownBtnText: { fontSize: 13, color: '#232356', fontWeight: '600' },
  dropdownList: {
    marginTop: 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  dropdownItem: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  dropdownItemActive: { backgroundColor: '#F5F0FF' },
  dropdownItemText: { fontSize: 12.5, color: '#232356' },
  otpRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  otpBtn: {
    height: 38,
    paddingHorizontal: 11,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#6220FE',
    backgroundColor: '#F5F0FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  otpBtnText: { fontSize: 11.5, fontWeight: '700', color: '#6220FE' },
  otpVerifiedPill: {
    height: 38,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    backgroundColor: '#ECFDF5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  otpVerifiedText: { fontSize: 11.5, fontWeight: '700', color: '#15803D' },
  otpVerifyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 7,
    borderRadius: 8,
    backgroundColor: '#F8F6FF',
    borderWidth: 1,
    borderColor: '#E2D9FF',
  },
  multiServiceCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 9,
    gap: 7,
  },
  demoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#C4B5FD',
    backgroundColor: '#F5F0FF',
  },
  demoBtnText: { fontSize: 11.5, fontWeight: '700', color: '#6220FE' },
  otpHintText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#5B21B6',
    backgroundColor: '#F5F0FF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  hiddenPill: {
    backgroundColor: '#FEF3C7',
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  hiddenPillText: { fontSize: 10, fontWeight: '700', color: '#B45309' },
  ownerActionRow: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  ownerMiniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#D5D9E8',
    backgroundColor: '#FFFFFF',
  },
  ownerMiniBtnDanger: {
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
  },
  ownerMiniBtnText: { fontSize: 11, fontWeight: '600', color: '#232356' },
  likePillBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  likePillBtnActive: {
    borderColor: '#C4B5FD',
    backgroundColor: '#F3EEFF',
  },
  likePillText: { fontSize: 11.5, fontWeight: '600', color: '#475569' },
  portCard: {
    borderWidth: 1,
    borderColor: '#E8E0F7',
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#FCFAFF',
  },
  portMediaImg: { width: '100%', height: 170 },
  portVideoThumb: {
    width: '100%',
    height: 150,
    backgroundColor: '#1E1B4B',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  visitorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#EDE9FE',
    backgroundColor: '#FCFAFF',
  },
});
