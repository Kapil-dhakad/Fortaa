import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  FiSearch,
  FiGrid,
  FiList,
  FiStar,
  FiUsers,
  FiCheckCircle,
  FiHeart,
  FiBriefcase,
  FiMonitor,
  FiBookOpen,
  FiHome,
  FiSmile,
  FiShoppingBag,
  FiArrowRight,
  FiAward,
  FiFilter,
  FiPlus,
  FiMessageSquare,
  FiMapPin,
  FiUpload,
} from 'react-icons/fi';
import UserHeader from '../../components/layout/UserHeader';
import UserSidebar from '../../components/layout/UserSidebar';
import UserMobileBottomNav from '../../components/layout/UserMobileBottomNav';
import AuthGateModal from '../../components/auth/AuthGateModal';
import ServiceChatDrawer from '../../components/services/ServiceChatDrawer';
import WebAdSlotCard from '../../components/ads/WebAdSlotCard';
import { fetchPublicAdConfig } from '../../services/ads.service';
import { buildInitialsAvatarDataUri, handleAvatarImageError } from '../../utils/avatarFallback';
import {
  fetchServiceProvidersOverview,
  registerServiceProviderApi,
  fetchServiceConversationsApi,
  sendProviderPhoneOtpApi,
  verifyProviderPhoneOtpApi,
  checkWhatsAppVerificationStatusApi,
  sendProviderEmailOtpApi,
  verifyProviderEmailOtpApi,
} from '../../services/dashboard.service';
import { uploadSingleImage } from '../../services/upload.service';
import { joinChat, subscribeToServiceChatEvents } from '../../services/socket.service';
import ctaRocketImg from '../../assets/figma/cta_rocket.png';
import servicesHeroArtwork from '../../assets/dashboard/services_hero_artwork.jpg';
import './ServicesPage.css';

const SERVICE_CATEGORIES = [
  { id: 'Health & Wellness', label: 'Health & Wellness', Icon: FiHeart, bg: '#EC4899' },
  { id: 'Business Services', label: 'Business Services', Icon: FiBriefcase, bg: '#3B82F6' },
  { id: 'IT & Digital', label: 'IT & Digital', Icon: FiMonitor, bg: '#6366F1' },
  { id: 'Education', label: 'Education', Icon: FiBookOpen, bg: '#0EA5E9' },
  { id: 'Home Services', label: 'Home Services', Icon: FiHome, bg: '#F59E0B' },
  { id: 'Lifestyle & Personal Care', label: 'Lifestyle & Personal Care', Icon: FiSmile, bg: '#9333EA' },
  { id: 'Other Services', label: 'Other Services', Icon: FiShoppingBag, bg: '#2563EB' },
];

function formatCompactCount(num) {
  const n = Number(num) || 0;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(n);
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

const DEFAULT_PROVIDER_FORM = {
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
  phone: '',
  email: '',
  workingSince: '',
  websiteUrl: '',
  avatarUrl: '',
  bio: '',
  tags: '',
  services: [{ ...EMPTY_SERVICE_ROW }],
};

const INITIAL_OTP_STATE = {
  sent: false,
  code: '',
  sending: false,
  verifying: false,
  verified: false,
  waitingWa: false,
  waUrl: null,
  waCode: '',
  error: '',
  info: '',
};

export default function ServicesPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  let storedUser = {};
  try {
    storedUser = JSON.parse(localStorage.getItem('fortaa_user') || '{}');
  } catch {
    storedUser = {};
  }
  const isUserAuthenticated = Boolean(storedUser && (storedUser.id || storedUser.email));
  const currentUserId = storedUser.id || storedUser._id || null;

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters & Toolbar
  const [activeCategory, setActiveCategory] = useState('All');
  const [locationFilter, setLocationFilter] = useState('All Locations');
  const [ratingFilter, setRatingFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('Most Popular');
  const [viewMode, setViewMode] = useState('grid');

  // Become a Provider Modal
  const [providerModalOpen, setProviderModalOpen] = useState(false);
  const [submittingProvider, setSubmittingProvider] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [providerFormError, setProviderFormError] = useState('');
  const [providerSuccessMsg, setProviderSuccessMsg] = useState('');
  const [providerForm, setProviderForm] = useState(() => ({
    ...DEFAULT_PROVIDER_FORM,
    businessName: '',
    phone: storedUser.mobileNumber || storedUser.phone || '',
    email: storedUser.email || '',
  }));
  const [phoneOtpState, setPhoneOtpState] = useState(INITIAL_OTP_STATE);
  const [emailOtpState, setEmailOtpState] = useState(INITIAL_OTP_STATE);

  const openProviderModal = () => {
    setProviderFormError('');
    setProviderModalOpen(true);
  };

  const closeProviderModal = () => {
    setProviderFormError('');
    setProviderModalOpen(false);
  };

  // Dedicated Embedded Service Section Chat (URL-driven via ?view=chats)
  const [chatProvider, setChatProvider] = useState(null);
  const [serviceChatUnread, setServiceChatUnread] = useState(0);
  const [adBundle, setAdBundle] = useState({ config: null, campaigns: [] });

  const serviceChatOpen = searchParams.get('view') === 'chats';
  const urlProviderId = searchParams.get('providerId');
  const chatServiceTitle = searchParams.get('serviceTitle') || null;
  const resolvedChatProvider = useMemo(() => {
    if (chatProvider?.id) return chatProvider;
    if (!urlProviderId) return null;
    return providers.find((p) => Number(p.id) === Number(urlProviderId)) || { id: Number(urlProviderId) };
  }, [chatProvider, urlProviderId, providers]);

  const openInlineServiceChat = (prov = null, srvTitle = null) => {
    setChatProvider(prov);
    const nextParams = { view: 'chats' };
    if (prov?.id) nextParams.providerId = String(prov.id);
    if (srvTitle) nextParams.serviceTitle = srvTitle;
    setSearchParams(nextParams);
  };

  const closeInlineServiceChat = () => {
    setChatProvider(null);
    setSearchParams({});
  };

  useEffect(() => {
    let mounted = true;
    fetchPublicAdConfig('web')
      .then((res) => {
        if (mounted && res?.config) setAdBundle(res);
      })
      .catch(() => {});

    fetchServiceProvidersOverview(currentUserId)
      .then((res) => {
        if (!mounted) return;
        setProviders(Array.isArray(res.providers) ? res.providers : []);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    if (currentUserId) {
      joinChat(currentUserId);
      fetchServiceConversationsApi(currentUserId)
        .then((res) => {
          if (mounted) setServiceChatUnread(res.unreadTotal || 0);
        })
        .catch(() => {});
      const unsub = subscribeToServiceChatEvents({
        onNotification: () => {
          fetchServiceConversationsApi(currentUserId)
            .then((res) => {
              if (mounted) setServiceChatUnread(res.unreadTotal || 0);
            })
            .catch(() => {});
        },
      });
      return () => {
        mounted = false;
        unsub();
      };
    }

    return () => {
      mounted = false;
    };
  }, [currentUserId]);

  const categoryCounts = useMemo(() => {
    const counts = {};
    SERVICE_CATEGORIES.forEach((c) => {
      counts[c.id] = 0;
    });
    providers.forEach((p) => {
      const cat = (p.category || 'Other Services').trim();
      counts[cat] = (counts[cat] || 0) + 1;
    });
    return counts;
  }, [providers]);

  const locationOptions = useMemo(() => {
    const locs = new Set();
    providers.forEach((p) => {
      if (p.location) locs.add(p.location.split(',')[0].trim());
    });
    return ['All Locations', ...Array.from(locs)];
  }, [providers]);

  const filteredProviders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = providers.filter((p) => {
      if (activeCategory !== 'All' && (p.category || '').toLowerCase() !== activeCategory.toLowerCase()) {
        return false;
      }
      if (locationFilter !== 'All Locations') {
        if (!(p.location || '').toLowerCase().includes(locationFilter.toLowerCase())) return false;
      }
      if (ratingFilter === '4.5' && Number(p.rating) < 4.5) return false;
      if (ratingFilter === '4.0' && Number(p.rating) < 4.0) return false;

      if (q) {
        const tagsStr = Array.isArray(p.tags) ? p.tags.join(' ') : '';
        const hay = `${p.name || ''} ${p.specialization || ''} ${p.category || ''} ${p.location || ''} ${tagsStr}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'Highest Rated') return Number(b.rating) - Number(a.rating);
      if (sortBy === 'Most Reviewed') return Number(b.reviews_count) - Number(a.reviews_count);
      if (sortBy === 'Newest') return Number(b.id) - Number(a.id);
      return Number(b.followers_count) - Number(a.followers_count);
    });
  }, [providers, activeCategory, locationFilter, ratingFilter, searchQuery, sortBy]);

  const topRatedProviders = useMemo(() => {
    return [...providers]
      .sort((a, b) => Number(b.rating) - Number(a.rating) || Number(b.followers_count) - Number(a.followers_count))
      .slice(0, 3);
  }, [providers]);

  const handleClearFilters = () => {
    setActiveCategory('All');
    setLocationFilter('All Locations');
    setRatingFilter('All');
    setSearchQuery('');
    setSortBy('Most Popular');
  };

  const handleOpenProvider = (provider) => {
    if (!provider?.id) return;
    navigate(`/services/provider/${provider.id}`, { state: { provider } });
  };

  const districtOptions = [
    ...(COUNTRY_DISTRICTS[providerForm.country] || Object.keys(DISTRICT_CITIES)),
    'Other',
  ];

  const distCities =
    providerForm.district && providerForm.district !== 'Other'
      ? DISTRICT_CITIES[providerForm.district] || []
      : [];
  const countryDists = COUNTRY_DISTRICTS[providerForm.country] || [];
  const countryCities = countryDists.flatMap((d) => DISTRICT_CITIES[d] || []);
  const cityOptions = [
    ...Array.from(
      new Set([
        ...distCities,
        ...(countryCities.length > 0 ? countryCities : ALL_FALLBACK_CITIES),
      ])
    ),
    'Other',
  ];

  useEffect(() => {
    if (!phoneOtpState.waitingWa || !phoneOtpState.waCode || phoneOtpState.verified || !providerModalOpen) {
      return undefined;
    }
    const timer = setInterval(async () => {
      try {
        const res = await checkWhatsAppVerificationStatusApi(providerForm.phone, phoneOtpState.waCode);
        if (res?.verified) {
          setPhoneOtpState({
            ...INITIAL_OTP_STATE,
            verified: true,
          });
          setProviderFormError('');
          toast.success('WhatsApp number verified automatically!');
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
    providerForm.phone,
    providerModalOpen,
  ]);

  const handleSendPhoneOtp = async () => {
    const cleanDigits = String(providerForm.phone || '').replace(/\D/g, '');
    if (cleanDigits.length < 10) {
      const msg = 'Please enter a valid 10-digit phone number';
      setPhoneOtpState((s) => ({ ...s, error: msg, info: '' }));
      toast.error(msg);
      return;
    }
    setProviderFormError('');
    setPhoneOtpState((s) => ({ ...s, sending: true, error: '', info: '' }));
    try {
      await sendProviderPhoneOtpApi(providerForm.phone).catch(() => null);
      const okMsg = 'OTP ready! Enter 111111 to verify your WhatsApp number.';
      setPhoneOtpState({
        ...INITIAL_OTP_STATE,
        sent: true,
        info: okMsg,
      });
      toast.success(okMsg);
    } catch (err) {
      const msg = err.message || 'Failed to send WhatsApp OTP';
      setPhoneOtpState((s) => ({ ...s, sending: false, error: msg }));
      toast.error(msg);
    }
  };

  const handleCheckWaVerification = async () => {
    if (!phoneOtpState.waCode) return;
    setPhoneOtpState((s) => ({ ...s, verifying: true, error: '', info: '' }));
    try {
      const res = await checkWhatsAppVerificationStatusApi(providerForm.phone, phoneOtpState.waCode);
      if (res?.verified) {
        setPhoneOtpState({ ...INITIAL_OTP_STATE, verified: true });
        setProviderFormError('');
        toast.success('WhatsApp number verified!');
      } else {
        const isLocalOrigin =
          typeof window !== 'undefined' &&
          ['localhost', '127.0.0.1'].includes(window.location.hostname);
        const waitMsg = isLocalOrigin
          ? 'Not verified yet. Meta WhatsApp webhook delivers to your live server (fortaa.com), so auto-verify cannot receive replies on localhost.'
          : 'Waiting for your WhatsApp message. Please tap Send in WhatsApp and try again.';
        setPhoneOtpState((s) => ({ ...s, verifying: false, info: waitMsg }));
        toast('Waiting for your WhatsApp message. Please tap Send in WhatsApp.', { icon: '⏳' });
      }
    } catch (err) {
      const msg = err.message || 'Could not check status';
      setPhoneOtpState((s) => ({ ...s, verifying: false, error: msg }));
      toast.error(msg);
    }
  };

  const handleVerifyPhoneOtp = async () => {
    if (!phoneOtpState.code.trim()) {
      const msg = 'Enter OTP (use 111111)';
      setPhoneOtpState((s) => ({ ...s, error: msg }));
      toast.error(msg);
      return;
    }
    setPhoneOtpState((s) => ({ ...s, verifying: true, error: '', info: '' }));
    try {
      await verifyProviderPhoneOtpApi(providerForm.phone, phoneOtpState.code.trim());
      setPhoneOtpState({ ...INITIAL_OTP_STATE, verified: true });
      setProviderFormError('');
      toast.success('Phone number verified!');
    } catch (err) {
      const msg = err.message || 'Invalid phone OTP';
      setPhoneOtpState((s) => ({ ...s, verifying: false, error: msg }));
      toast.error(msg);
    }
  };

  const handleSendEmailOtp = async () => {
    const cleanEmail = String(providerForm.email || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      const msg = 'Please enter a valid email address';
      setEmailOtpState((s) => ({ ...s, error: msg, info: '' }));
      toast.error(msg);
      return;
    }
    setProviderFormError('');
    setEmailOtpState((s) => ({ ...s, sending: true, error: '', info: '' }));
    try {
      await sendProviderEmailOtpApi(cleanEmail);
      setEmailOtpState({
        ...INITIAL_OTP_STATE,
        sent: true,
        info: '6-digit OTP sent to your email!',
      });
      toast.success('6-digit OTP sent to your email!');
    } catch (err) {
      const msg = err.message || 'Failed to send email OTP';
      setEmailOtpState((s) => ({ ...s, sending: false, error: msg }));
      toast.error(msg);
    }
  };

  const handleVerifyEmailOtp = async () => {
    if (!emailOtpState.code.trim()) {
      const msg = 'Enter the 6-digit email OTP';
      setEmailOtpState((s) => ({ ...s, error: msg }));
      toast.error(msg);
      return;
    }
    setEmailOtpState((s) => ({ ...s, verifying: true, error: '', info: '' }));
    try {
      await verifyProviderEmailOtpApi(providerForm.email.trim(), emailOtpState.code.trim());
      setEmailOtpState({ ...INITIAL_OTP_STATE, verified: true });
      setProviderFormError('');
      toast.success('Email verified!');
    } catch (err) {
      const msg = err.message || 'Invalid email OTP';
      setEmailOtpState((s) => ({ ...s, verifying: false, error: msg }));
      toast.error(msg);
    }
  };

  const failProviderSubmit = (msg) => {
    setProviderFormError(msg);
    toast.error(msg);
  };

  const handleRegisterProvider = async (e) => {
    e.preventDefault();
    setProviderFormError('');

    const resolvedBusinessName = providerForm.businessName.trim();
    const resolvedSpecialization =
      providerForm.specialization === 'Other'
        ? providerForm.customSpecialization.trim()
        : providerForm.specialization.trim();
    const resolvedCity =
      providerForm.city === 'Other' ? providerForm.customCity.trim() : providerForm.city.trim();
    const resolvedDistrict =
      providerForm.district === 'Other'
        ? providerForm.customDistrict.trim()
        : providerForm.district.trim();
    const resolvedCountry =
      providerForm.country === 'Other'
        ? providerForm.customCountry.trim()
        : providerForm.country.trim();

    if (!resolvedBusinessName || !resolvedSpecialization) {
      failProviderSubmit('Please enter your Business Name and Specialization.');
      return;
    }
    if (!resolvedCity || !resolvedCountry) {
      failProviderSubmit('Please select City and Country.');
      return;
    }
    if (String(providerForm.phone || '').replace(/\D/g, '').length < 10) {
      failProviderSubmit('Please enter a valid 10-digit Phone number.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(providerForm.email || '').trim())) {
      failProviderSubmit('Please enter a valid Email address.');
      return;
    }
    if (!phoneOtpState.verified && !emailOtpState.verified) {
      failProviderSubmit('Please verify both Phone and Email before registering.');
      return;
    }
    if (!phoneOtpState.verified) {
      failProviderSubmit('Please verify your Phone / WhatsApp number before registering.');
      return;
    }
    if (!emailOtpState.verified) {
      failProviderSubmit('Please verify your Email OTP before registering.');
      return;
    }

    const cleanedServices = (providerForm.services || [])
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

    if (cleanedServices.length === 0) {
      failProviderSubmit('Please enter at least one Service Name under Services Offered.');
      return;
    }

    setSubmittingProvider(true);
    try {
      const composedLocation = [resolvedCity, resolvedDistrict, resolvedCountry]
        .filter(Boolean)
        .join(', ');

      const created = await registerServiceProviderApi({
        businessName: resolvedBusinessName,
        name: resolvedBusinessName,
        specialization: resolvedSpecialization,
        category: providerForm.category,
        city: resolvedCity,
        district: resolvedDistrict,
        country: resolvedCountry,
        location: composedLocation,
        phone: providerForm.phone.trim(),
        email: providerForm.email.trim(),
        phoneVerified: phoneOtpState.verified,
        emailVerified: emailOtpState.verified,
        workingSince: providerForm.workingSince.trim(),
        websiteUrl: providerForm.websiteUrl.trim(),
        bio: providerForm.bio.trim(),
        tags: providerForm.tags,
        services: cleanedServices,
        startingServiceTitle: cleanedServices[0]?.title || '',
        startingServicePrice: cleanedServices[0]?.price || '',
        userId: currentUserId,
        avatarUrl: providerForm.avatarUrl.trim() || undefined,
      });
      setProviders((prev) => [created, ...prev]);
      closeProviderModal();
      setProviderForm({
        ...DEFAULT_PROVIDER_FORM,
        businessName: '',
        phone: storedUser.mobileNumber || storedUser.phone || '',
        email: storedUser.email || '',
        services: [{ ...EMPTY_SERVICE_ROW }],
      });
      setPhoneOtpState(INITIAL_OTP_STATE);
      setEmailOtpState(INITIAL_OTP_STATE);
      const okMsg = 'Welcome! Your Service Provider profile is live.';
      setProviderSuccessMsg(okMsg);
      toast.success(okMsg);
    } catch (err) {
      failProviderSubmit(err.message || 'Failed to register service provider');
    } finally {
      setSubmittingProvider(false);
    }
  };

  return (
    <>
      {!isUserAuthenticated && <AuthGateModal type="post" />}
      <div className={`srv-page-root ${!isUserAuthenticated ? 'auth-gated-blur' : ''}`}>
        <UserHeader
          user={storedUser}
          mobileMenuOpen={mobileMenuOpen}
          setMobileMenuOpen={setMobileMenuOpen}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
        />

        <div className="srv-main-wrapper">
          <UserSidebar
            activeTab="Services"
            mobileMenuOpen={mobileMenuOpen}
            setMobileMenuOpen={setMobileMenuOpen}
          />

          <div className="srv-scroll-container" id="srv-scroll-container">
            <div className="srv-body-wrapper">
              {serviceChatOpen ? (
                <ServiceChatDrawer
                  embedded
                  isOpen
                  onBackToServices={closeInlineServiceChat}
                  currentUserId={currentUserId}
                  initialProvider={resolvedChatProvider}
                  initialServiceTitle={chatServiceTitle}
                  availableProviders={providers}
                  onUnreadChange={setServiceChatUnread}
                />
              ) : (
                <>
              {providerSuccessMsg && (
                <div className="srv-inline-alert success" role="status">
                  <span>{providerSuccessMsg}</span>
                  <button
                    type="button"
                    className="srv-link-btn"
                    style={{ color: '#065F46', fontSize: 15 }}
                    onClick={() => setProviderSuccessMsg('')}
                    aria-label="Dismiss"
                  >
                    ✕
                  </button>
                </div>
              )}
              {/* 1. HERO BANNER (Figma #F0ECFF Lavender + City/Portrait Artwork) */}
              <section className="srv-hero-banner">
                <div className="srv-hero-left">
                  <span className="srv-hero-pill">
                    <FiGrid size={14} />
                    <span>Services Marketplace</span>
                  </span>
                  <h1 className="srv-hero-title">
                    Find the Best
                    <span>Service Providers</span>
                  </h1>
                  <p className="srv-hero-sub">
                    Connect with verified professionals, grow your network and explore new opportunities on FORTAA.
                  </p>
                  <div className="srv-hero-cta-row" style={{ flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="srv-btn-primary"
                      onClick={() =>
                        document.getElementById('srv-providers-section')?.scrollIntoView({ behavior: 'smooth' })
                      }
                    >
                      <span>Explore Services</span>
                      <FiArrowRight size={16} />
                    </button>
                    <button
                      type="button"
                      className="srv-btn-outline"
                      onClick={openProviderModal}
                    >
                      <FiPlus size={16} />
                      <span>Become a Provider</span>
                    </button>
                    <button
                      type="button"
                      className="srv-btn-outline"
                      onClick={() => openInlineServiceChat(null)}
                    >
                      <FiMessageSquare size={15} />
                      <span>Service Chats</span>
                      {serviceChatUnread > 0 && (
                        <span className="srv-chat-badge-pill">{serviceChatUnread}</span>
                      )}
                    </button>
                  </div>
                </div>

                <div className="srv-hero-right">
                  <img
                    src={servicesHeroArtwork}
                    alt="Verified Service Providers Artwork"
                    className="srv-hero-artwork-img"
                  />
                  <div className="srv-hero-feather-blend" aria-hidden="true" />

                  <div className="srv-grow-together-badge">
                    <div className="srv-grow-script">
                      Grow
                      <br />
                      Together
                    </div>
                    <svg width="78" height="12" viewBox="0 0 78 12" fill="none" style={{ marginTop: 2 }}>
                      <path d="M4 9C24 2 52 1 74 6" stroke="#140744" strokeWidth="2.4" strokeLinecap="round" />
                    </svg>
                  </div>

                  <div className="srv-hero-checks-panel">
                    <div className="srv-hero-check-item">
                      <span className="srv-check-dot">
                        <FiCheckCircle size={12} color="#FFFFFF" />
                      </span>
                      <span>Find Experts</span>
                    </div>
                    <div className="srv-hero-check-item">
                      <span className="srv-check-dot">
                        <FiCheckCircle size={12} color="#FFFFFF" />
                      </span>
                      <span>Build Connections</span>
                    </div>
                    <div className="srv-hero-check-item">
                      <span className="srv-check-dot">
                        <FiCheckCircle size={12} color="#FFFFFF" />
                      </span>
                      <span>Grow your Business</span>
                    </div>
                  </div>

                  <div className="srv-hero-dots-grid" aria-hidden="true">
                    {Array.from({ length: 15 }).map((_, dIdx) => (
                      <span key={dIdx} className="srv-hero-dot" />
                    ))}
                  </div>
                </div>
              </section>

              {/* 2. CATEGORY TILES STRIP (7 Categories + View All) */}
              <section className="srv-categories-grid">
                {SERVICE_CATEGORIES.map(({ id, label, Icon, bg }) => (
                  <button
                    key={id}
                    type="button"
                    className={`srv-cat-card ${activeCategory === id ? 'active' : ''}`}
                    onClick={() => setActiveCategory((prev) => (prev === id ? 'All' : id))}
                  >
                    <div className="srv-cat-icon-box" style={{ background: bg }}>
                      <Icon size={18} />
                    </div>
                    <span className="srv-cat-title">{label}</span>
                    <span className="srv-cat-count">({categoryCounts[id] ?? 0})</span>
                  </button>
                ))}

                <button
                  type="button"
                  className="srv-cat-card srv-cat-view-all"
                  onClick={handleClearFilters}
                >
                  <div className="srv-cat-icon-box" style={{ background: 'rgba(255,255,255,0.2)' }}>
                    <FiGrid size={18} />
                  </div>
                  <span className="srv-cat-title">View All Categories →</span>
                </button>
              </section>

              {/* 3. TWO-COLUMN BODY (Main Providers Grid Left + Right Sidebar) */}
              <div className="srv-content-split" id="srv-providers-section">
                {/* LEFT / MAIN PROVIDERS GRID */}
                <main className="srv-providers-main">
                  {/* Search + Sort + View Controls */}
                  <div className="srv-toolbar-bar">
                    <div className="srv-search-group">
                      <FiSearch size={16} color="#8892AC" />
                      <input
                        type="text"
                        placeholder="Search for service providers..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                      />
                      <button
                        type="button"
                        className="srv-search-submit-btn"
                        onClick={() => toast.success(`Found ${filteredProviders.length} providers`)}
                      >
                        <FiSearch size={14} />
                        <span>Search</span>
                      </button>
                    </div>

                    <div className="srv-sort-select-wrap">
                      <span style={{ color: '#64748B' }}>Sort by:</span>
                      <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                        <option value="Most Popular">Most Popular</option>
                        <option value="Highest Rated">Highest Rated</option>
                        <option value="Most Reviewed">Most Reviewed</option>
                        <option value="Newest">Newest</option>
                      </select>
                    </div>

                    <button
                      type="button"
                      className={`srv-view-btn ${viewMode === 'grid' ? 'active' : ''}`}
                      onClick={() => setViewMode('grid')}
                      aria-label="Grid View"
                    >
                      <FiGrid size={16} />
                    </button>
                    <button
                      type="button"
                      className={`srv-view-btn ${viewMode === 'list' ? 'active' : ''}`}
                      onClick={() => setViewMode('list')}
                      aria-label="List View"
                    >
                      <FiList size={16} />
                    </button>
                  </div>

                  {/* Sponsored Services & Marketplace Ad Slot */}
                  {adBundle.campaigns.length > 0 && (
                    <div style={{ marginBottom: 16 }}>
                      <WebAdSlotCard
                        config={adBundle.config}
                        campaigns={adBundle.campaigns}
                        placement="services"
                        slotIndex={0}
                        currentUserId={currentUserId || null}
                      />
                    </div>
                  )}

                  {/* Providers Grid / List */}
                  <div className={`srv-providers-grid ${viewMode === 'list' ? 'list-mode' : ''}`}>
                    {loading ? (
                      Array.from({ length: 8 }).map((_, idx) => (
                        <div key={idx} className="srv-provider-card" style={{ height: 290, opacity: 0.55 }} />
                      ))
                    ) : filteredProviders.length === 0 ? (
                        <div className="srv-widget-card" style={{ gridColumn: '1 / -1', alignItems: 'center', padding: 36, textAlign: 'center' }}>
                          <h3 style={{ margin: 0 }}>
                            {providers.length === 0
                              ? 'No Service Providers Registered Yet'
                              : 'No Service Providers Found'}
                          </h3>
                          <p style={{ margin: 0, color: '#64748B', fontSize: 13 }}>
                            {providers.length === 0
                              ? 'Be the first verified provider on FORTAA and showcase your services.'
                              : 'Try clearing your search or category filter.'}
                          </p>
                          {providers.length === 0 ? (
                            <button type="button" className="srv-btn-primary" onClick={openProviderModal}>
                              Become a Service Provider →
                            </button>
                          ) : (
                            <button type="button" className="srv-btn-primary" onClick={handleClearFilters}>
                              Reset Filters
                            </button>
                          )}
                        </div>
                      ) : (
                      filteredProviders.map((prov) => (
                        <article
                          key={prov.id}
                          className={`srv-provider-card ${viewMode === 'list' ? 'list-item' : ''}`}
                          onClick={() => handleOpenProvider(prov)}
                        >
                          <div className="srv-card-photo-wrap">
                            <img
                              src={prov.avatar_url || buildInitialsAvatarDataUri(prov.name)}
                              alt={prov.name}
                              className="srv-card-photo"
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              onError={(e) => handleAvatarImageError(e, prov.name)}
                            />
                            {prov.is_featured && (
                              <span className="srv-featured-badge">★ Featured</span>
                            )}
                            {prov.is_verified && (
                              <span className="srv-photo-verified-badge" title="Verified Provider">
                                ✓
                              </span>
                            )}
                          </div>

                          <div className="srv-card-body">
                            <div className="srv-card-name-row">
                              <h3 className="srv-card-name">{prov.name}</h3>
                            </div>
                            <span className="srv-card-spec">{prov.specialization}</span>

                            <div className="srv-card-stat-line">
                              <FiStar size={12} color="#F59E0B" />
                              <span>
                                <strong>{Number(prov.rating || 0).toFixed(1)}</strong> ({formatCompactCount(prov.reviews_count)} Reviews)
                              </span>
                            </div>

                            {!!prov.location && (
                              <div className="srv-card-stat-line">
                                <FiMapPin size={12} color="#6220FE" />
                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {prov.location}
                                </span>
                              </div>
                            )}

                            <div className="srv-card-tags">
                              {(Array.isArray(prov.tags) ? prov.tags.slice(0, 2) : ['Expert']).map((tag) => (
                                <span key={tag} className="srv-card-tag">{tag}</span>
                              ))}
                            </div>

                            <div className="srv-card-actions">
                              <button
                                type="button"
                                className="srv-btn-follow-card"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenProvider(prov);
                                }}
                              >
                                View More →
                              </button>
                              <button
                                type="button"
                                className="srv-btn-msg-card"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openInlineServiceChat(prov);
                                }}
                              >
                                Message
                              </button>
                            </div>
                          </div>
                        </article>
                      ))
                    )}
                  </div>
                </main>

                {/* RIGHT SIDEBAR (Shifted to Right side cleanly) */}
                <aside className="srv-right-sidebar">
                  {/* Top Rated Providers */}
                  <div className="srv-widget-card">
                    <div className="srv-widget-head">
                      <h3 className="srv-widget-title">
                        <FiAward size={15} color="#6220FE" />
                        <span>Top Rated Providers</span>
                      </h3>
                      <button
                        type="button"
                        className="srv-link-btn"
                        onClick={() => {
                          setSortBy('Highest Rated');
                          setActiveCategory('All');
                        }}
                      >
                        View All →
                      </button>
                    </div>

                    {topRatedProviders.length === 0 ? (
                      <p style={{ margin: 0, fontSize: 12.5, color: '#64748B' }}>
                        No top-rated providers registered yet.
                      </p>
                    ) : (
                      topRatedProviders.map((prov) => (
                        <div
                          key={prov.id}
                          className="srv-top-provider-row"
                          onClick={() => handleOpenProvider(prov)}
                        >
                          <div className="srv-top-prov-left">
                            <img
                              src={prov.avatar_url || buildInitialsAvatarDataUri(prov.name)}
                              alt={prov.name}
                              className="srv-top-prov-avatar"
                              referrerPolicy="no-referrer"
                              onError={(e) => handleAvatarImageError(e, prov.name)}
                            />
                            <div style={{ minWidth: 0 }}>
                              <div className="srv-top-prov-name">{prov.name}</div>
                              <div className="srv-top-prov-rate">
                                ⭐ {prov.rating} ({formatCompactCount(prov.reviews_count)})
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            className="srv-mini-follow-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenProvider(prov);
                            }}
                          >
                            View More
                          </button>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Filter Search */}
                  <div className="srv-widget-card">
                    <div className="srv-widget-head">
                      <h3 className="srv-widget-title">
                        <FiFilter size={14} color="#232356" />
                        <span>Filter Search</span>
                      </h3>
                      <button type="button" className="srv-link-btn" onClick={handleClearFilters}>
                        Clear All →
                      </button>
                    </div>

                    <div className="srv-filter-group">
                      <label className="srv-filter-label" htmlFor="srv-loc-filter">Location</label>
                      <select
                        id="srv-loc-filter"
                        className="srv-filter-select"
                        value={locationFilter}
                        onChange={(e) => setLocationFilter(e.target.value)}
                      >
                        {locationOptions.map((l) => (
                          <option key={l} value={l}>{l}</option>
                        ))}
                      </select>
                    </div>

                    <div className="srv-filter-group">
                      <label className="srv-filter-label" htmlFor="srv-cat-filter">Category</label>
                      <select
                        id="srv-cat-filter"
                        className="srv-filter-select"
                        value={activeCategory}
                        onChange={(e) => setActiveCategory(e.target.value)}
                      >
                        <option value="All">All Categories</option>
                        {SERVICE_CATEGORIES.map((c) => (
                          <option key={c.id} value={c.id}>{c.label}</option>
                        ))}
                      </select>
                    </div>

                    <div className="srv-filter-group">
                      <label className="srv-filter-label" htmlFor="srv-rating-filter">Rating</label>
                      <select
                        id="srv-rating-filter"
                        className="srv-filter-select"
                        value={ratingFilter}
                        onChange={(e) => setRatingFilter(e.target.value)}
                      >
                        <option value="All">All Ratings</option>
                        <option value="4.5">4.5+ Stars</option>
                        <option value="4.0">4+ Stars</option>
                      </select>
                    </div>

                    <button
                      type="button"
                      className="srv-apply-filter-btn"
                      onClick={() => toast.success(`Showing ${filteredProviders.length} matching providers`)}
                    >
                      Apply Filters
                    </button>
                  </div>

                  {/* Become a Service Provider Rocket Card */}
                  <div className="srv-rocket-promo">
                    <div className="srv-rocket-copy">
                      <h3 className="srv-rocket-title">Become a Service Provider</h3>
                      <p className="srv-rocket-sub">Showcase your skills &amp; grow with FORTAA.</p>
                      <button
                        type="button"
                        className="srv-rocket-btn"
                        onClick={openProviderModal}
                      >
                        Register Now →
                      </button>
                    </div>
                    <img src={ctaRocketImg} alt="Rocket" className="srv-rocket-img" />
                  </div>
                </aside>
              </div>

              {/* 4. BOTTOM CTA FOOTER BANNER */}
              <section className="srv-join-footer-banner">
                <div className="srv-join-banner-left">
                  <div className="srv-join-icon-box">
                    <FiUsers size={26} color="#FFFFFF" />
                  </div>
                  <div>
                    <h2 className="srv-join-title">Join FORTAA Today</h2>
                    <p className="srv-join-sub">
                      Connect with top professionals, grow your network and explore new opportunities.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className="srv-join-white-btn"
                  onClick={openProviderModal}
                >
                  Register Now →
                </button>
              </section>
                </>
              )}
            </div>
          </div>
        </div>

        {/* BECOME A SERVICE PROVIDER MODAL */}
        {providerModalOpen && (
          <div className="srv-modal-backdrop" onClick={closeProviderModal}>
            <div className="srv-modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="srv-modal-head">
                <h3>Become a Service Provider</h3>
                <button
                  type="button"
                  className="srv-link-btn"
                  style={{ color: '#FFFFFF', fontSize: 18 }}
                  onClick={closeProviderModal}
                >
                  ✕
                </button>
              </div>
              <form className="srv-modal-body" noValidate onSubmit={handleRegisterProvider}>
                <div className="srv-field">
                  <label>Brand Logo (Optional)</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    {providerForm.avatarUrl ? (
                      <img
                        src={providerForm.avatarUrl}
                        alt="Brand Logo"
                        style={{
                          width: 48,
                          height: 48,
                          borderRadius: 10,
                          objectFit: 'cover',
                          border: '1.5px solid #D8B4FE',
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: 48,
                          height: 48,
                          borderRadius: 10,
                          background: '#F3EEFF',
                          color: '#6220FE',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 700,
                          fontSize: 16,
                        }}
                      >
                        {(providerForm.businessName || 'B').slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <label
                      htmlFor="sp-brand-logo-file"
                      className="srv-otp-trigger-btn"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}
                    >
                      <FiUpload size={13} />
                      <span>{uploadingLogo ? 'Uploading...' : 'Upload Logo'}</span>
                    </label>
                    <input
                      id="sp-brand-logo-file"
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setUploadingLogo(true);
                        try {
                          const url = await uploadSingleImage(file, 'services');
                          setProviderForm((p) => ({ ...p, avatarUrl: url }));
                          toast.success('Brand logo uploaded!');
                        } catch (err) {
                          toast.error(err.message || 'Logo upload failed');
                        } finally {
                          setUploadingLogo(false);
                          e.target.value = '';
                        }
                      }}
                    />
                    {!!providerForm.avatarUrl && (
                      <button
                        type="button"
                        className="srv-remove-service-row-btn"
                        onClick={() => setProviderForm((p) => ({ ...p, avatarUrl: '' }))}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>

                <div className="srv-form-2col">
                  <div className="srv-field">
                    <label htmlFor="sp-business-name">Business Name *</label>
                    <input
                      id="sp-business-name"
                      required
                      value={providerForm.businessName}
                      onChange={(e) => setProviderForm((p) => ({ ...p, businessName: e.target.value }))}
                      placeholder="e.g. GrowthEdge Solutions"
                    />
                  </div>
                  <div className="srv-field">
                    <label htmlFor="sp-spec">Specialization *</label>
                    <select
                      id="sp-spec"
                      required
                      value={providerForm.specialization}
                      onChange={(e) =>
                        setProviderForm((p) => ({ ...p, specialization: e.target.value }))
                      }
                    >
                      {SPECIALIZATION_OPTIONS.map((spec) => (
                        <option key={spec} value={spec}>
                          {spec}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {providerForm.specialization === 'Other' && (
                  <div className="srv-field">
                    <label htmlFor="sp-custom-spec">Custom Specialization *</label>
                    <input
                      id="sp-custom-spec"
                      required
                      value={providerForm.customSpecialization}
                      onChange={(e) =>
                        setProviderForm((p) => ({ ...p, customSpecialization: e.target.value }))
                      }
                      placeholder="Specify your area of expertise"
                    />
                  </div>
                )}

                <div className="srv-form-2col">
                  <div className="srv-field">
                    <label htmlFor="sp-cat">Category</label>
                    <select
                      id="sp-cat"
                      value={providerForm.category}
                      onChange={(e) => setProviderForm((p) => ({ ...p, category: e.target.value }))}
                    >
                      {SERVICE_CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>{c.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="srv-field">
                    <label htmlFor="sp-working-since">Company Working Since</label>
                    <select
                      id="sp-working-since"
                      value={providerForm.workingSince}
                      onChange={(e) =>
                        setProviderForm((p) => ({ ...p, workingSince: e.target.value }))
                      }
                    >
                      <option value="">Select Year</option>
                      {WORKING_SINCE_YEARS.map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="srv-form-3col">
                  <div className="srv-field">
                    <label htmlFor="sp-city">City *</label>
                    <select
                      id="sp-city"
                      required
                      value={providerForm.city}
                      onChange={(e) => setProviderForm((p) => ({ ...p, city: e.target.value }))}
                    >
                      <option value="">Select City</option>
                      {cityOptions.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="srv-field">
                    <label htmlFor="sp-district">District</label>
                    <select
                      id="sp-district"
                      value={providerForm.district}
                      onChange={(e) => {
                        const nextDist = e.target.value;
                        const allowedCities = DISTRICT_CITIES[nextDist] || [];
                        setProviderForm((p) => ({
                          ...p,
                          district: nextDist,
                          city:
                            nextDist === 'Other'
                              ? 'Other'
                              : allowedCities.includes(p.city)
                              ? p.city
                              : '',
                        }));
                      }}
                    >
                      <option value="">Select District</option>
                      {districtOptions.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="srv-field">
                    <label htmlFor="sp-country">Country *</label>
                    <select
                      id="sp-country"
                      required
                      value={providerForm.country}
                      onChange={(e) => {
                        const nextCountry = e.target.value;
                        setProviderForm((p) => ({
                          ...p,
                          country: nextCountry,
                          district: nextCountry === 'Other' ? 'Other' : '',
                          city: nextCountry === 'Other' ? 'Other' : '',
                        }));
                      }}
                    >
                      <option value="">Select Country</option>
                      {COUNTRY_OPTIONS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {(providerForm.country === 'Other' ||
                  providerForm.district === 'Other' ||
                  providerForm.city === 'Other') && (
                  <div className="srv-form-3col">
                    {providerForm.country === 'Other' && (
                      <div className="srv-field">
                        <label htmlFor="sp-custom-country">Country Name *</label>
                        <input
                          id="sp-custom-country"
                          required
                          value={providerForm.customCountry}
                          onChange={(e) =>
                            setProviderForm((p) => ({ ...p, customCountry: e.target.value }))
                          }
                          placeholder="Enter country"
                        />
                      </div>
                    )}
                    {providerForm.district === 'Other' && (
                      <div className="srv-field">
                        <label htmlFor="sp-custom-district">District Name</label>
                        <input
                          id="sp-custom-district"
                          value={providerForm.customDistrict}
                          onChange={(e) =>
                            setProviderForm((p) => ({ ...p, customDistrict: e.target.value }))
                          }
                          placeholder="Enter district"
                        />
                      </div>
                    )}
                    {providerForm.city === 'Other' && (
                      <div className="srv-field">
                        <label htmlFor="sp-custom-city">City Name *</label>
                        <input
                          id="sp-custom-city"
                          required
                          value={providerForm.customCity}
                          onChange={(e) =>
                            setProviderForm((p) => ({ ...p, customCity: e.target.value }))
                          }
                          placeholder="Enter city"
                        />
                      </div>
                    )}
                  </div>
                )}

                <div className="srv-field">
                  <label htmlFor="sp-website">Company Website (Optional)</label>
                  <input
                    id="sp-website"
                    type="text"
                    value={providerForm.websiteUrl}
                    onChange={(e) => setProviderForm((p) => ({ ...p, websiteUrl: e.target.value }))}
                    placeholder="https://yourcompany.com"
                  />
                </div>

                <div className="srv-form-2col">
                  <div className="srv-field">
                    <label htmlFor="sp-phone">Phone *</label>
                    <div className="srv-otp-input-row">
                      <input
                        id="sp-phone"
                        required
                        value={providerForm.phone}
                        onChange={(e) => {
                          const val = e.target.value;
                          setProviderForm((p) => ({ ...p, phone: val }));
                          setPhoneOtpState(INITIAL_OTP_STATE);
                        }}
                        placeholder="+91 98765 43210"
                      />
                      {phoneOtpState.verified ? (
                        <span className="srv-otp-verified-pill">
                          <FiCheckCircle size={13} /> Verified
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="srv-otp-trigger-btn"
                          disabled={phoneOtpState.sending}
                          onClick={handleSendPhoneOtp}
                        >
                          {phoneOtpState.sending
                            ? 'Sending...'
                            : phoneOtpState.sent
                            ? 'Resend OTP'
                            : 'Verify OTP'}
                        </button>
                      )}
                    </div>
                    {phoneOtpState.sent && !phoneOtpState.verified && (
                      phoneOtpState.waitingWa ? (
                        <div className="srv-otp-verify-box" style={{ flexWrap: 'wrap', gap: 8 }}>
                          <span style={{ fontSize: 12.5, color: '#4c1d95', fontWeight: 600 }}>
                            Send code <strong>{phoneOtpState.waCode}</strong> on WhatsApp to auto-verify
                          </span>
                          <div style={{ display: 'flex', gap: 8 }}>
                            <a
                              href={phoneOtpState.waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="srv-otp-trigger-btn"
                              style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}
                            >
                              Open WhatsApp
                            </a>
                            <button
                              type="button"
                              className="srv-otp-confirm-btn"
                              disabled={phoneOtpState.verifying}
                              onClick={handleCheckWaVerification}
                            >
                              {phoneOtpState.verifying ? 'Checking...' : 'Check Status'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="srv-otp-verify-box">
                            <input
                              type="text"
                              maxLength={6}
                              value={phoneOtpState.code}
                              onChange={(e) =>
                                setPhoneOtpState((s) => ({ ...s, code: e.target.value }))
                              }
                              placeholder="Enter OTP (111111)"
                            />
                            <button
                              type="button"
                              className="srv-otp-confirm-btn"
                              disabled={phoneOtpState.verifying}
                              onClick={handleVerifyPhoneOtp}
                            >
                              {phoneOtpState.verifying ? 'Checking...' : 'Confirm'}
                            </button>
                          </div>
                          <div className="srv-otp-hint">
                            WhatsApp OTP: <strong>111111</strong>
                          </div>
                        </>
                      )
                    )}
                    {phoneOtpState.error && (
                      <div className="srv-otp-feedback error">{phoneOtpState.error}</div>
                    )}
                    {!phoneOtpState.error && phoneOtpState.info && !phoneOtpState.verified && (
                      <div className="srv-otp-feedback info">{phoneOtpState.info}</div>
                    )}
                  </div>

                  <div className="srv-field">
                    <label htmlFor="sp-email">Email *</label>
                    <div className="srv-otp-input-row">
                      <input
                        id="sp-email"
                        type="email"
                        required
                        value={providerForm.email}
                        onChange={(e) => {
                          const val = e.target.value;
                          setProviderForm((p) => ({ ...p, email: val }));
                          setEmailOtpState(INITIAL_OTP_STATE);
                        }}
                        placeholder="you@example.com"
                      />
                      {emailOtpState.verified ? (
                        <span className="srv-otp-verified-pill">
                          <FiCheckCircle size={13} /> Verified
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="srv-otp-trigger-btn"
                          disabled={emailOtpState.sending}
                          onClick={handleSendEmailOtp}
                        >
                          {emailOtpState.sending
                            ? 'Sending...'
                            : emailOtpState.sent
                            ? 'Resend OTP'
                            : 'Verify OTP'}
                        </button>
                      )}
                    </div>
                    {emailOtpState.sent && !emailOtpState.verified && (
                      <div className="srv-otp-verify-box">
                        <input
                          type="text"
                          maxLength={6}
                          value={emailOtpState.code}
                          onChange={(e) =>
                            setEmailOtpState((s) => ({ ...s, code: e.target.value }))
                          }
                          placeholder="Enter 6-digit OTP"
                        />
                        <button
                          type="button"
                          className="srv-otp-confirm-btn"
                          disabled={emailOtpState.verifying}
                          onClick={handleVerifyEmailOtp}
                        >
                          {emailOtpState.verifying ? 'Checking...' : 'Confirm'}
                        </button>
                      </div>
                    )}
                    {emailOtpState.error && (
                      <div className="srv-otp-feedback error">{emailOtpState.error}</div>
                    )}
                    {!emailOtpState.error && emailOtpState.info && !emailOtpState.verified && (
                      <div className="srv-otp-feedback info">{emailOtpState.info}</div>
                    )}
                  </div>
                </div>

                <div className="srv-services-multi-wrap">
                  <div className="srv-services-multi-head">
                    <label>Services Offered (Multiple Allowed)</label>
                    <button
                      type="button"
                      className="srv-add-service-row-btn"
                      onClick={() =>
                        setProviderForm((p) => ({
                          ...p,
                          services: [...(p.services || []), { ...EMPTY_SERVICE_ROW }],
                        }))
                      }
                    >
                      <FiPlus size={13} />
                      <span>Add More Service</span>
                    </button>
                  </div>
                  {(providerForm.services || []).map((srvItem, idx) => (
                    <div key={idx} className="srv-service-multi-card">
                      <div className="srv-service-multi-card-head">
                        <span className="srv-service-multi-card-num">Service #{idx + 1}</span>
                        {(providerForm.services || []).length > 1 && (
                          <button
                            type="button"
                            className="srv-remove-service-row-btn"
                            title="Remove service"
                            onClick={() =>
                              setProviderForm((p) => ({
                                ...p,
                                services: p.services.filter((_, i) => i !== idx),
                              }))
                            }
                          >
                            Remove
                          </button>
                        )}
                      </div>

                      <div className="srv-field">
                        <label htmlFor={`sp-srv-title-${idx}`}>Service Name *</label>
                        <input
                          id={`sp-srv-title-${idx}`}
                          value={srvItem.title}
                          onChange={(e) => {
                            const val = e.target.value;
                            setProviderForm((p) => ({
                              ...p,
                              services: p.services.map((it, i) =>
                                i === idx ? { ...it, title: val } : it
                              ),
                            }));
                          }}
                          placeholder="e.g. SEO Audit & Growth Plan"
                        />
                      </div>

                      <div className="srv-field">
                        <label htmlFor={`sp-srv-desc-${idx}`}>Description</label>
                        <textarea
                          id={`sp-srv-desc-${idx}`}
                          rows={2}
                          value={srvItem.description}
                          onChange={(e) => {
                            const val = e.target.value;
                            setProviderForm((p) => ({
                              ...p,
                              services: p.services.map((it, i) =>
                                i === idx ? { ...it, description: val } : it
                              ),
                            }));
                          }}
                          placeholder="Describe deliverables, scope, or results clients get..."
                        />
                      </div>

                      <div className="srv-form-2col">
                        <div className="srv-field">
                          <label htmlFor={`sp-srv-min-${idx}`}>Starting Price *</label>
                          <input
                            id={`sp-srv-min-${idx}`}
                            value={srvItem.priceMin}
                            onChange={(e) => {
                              const val = e.target.value;
                              setProviderForm((p) => ({
                                ...p,
                                services: p.services.map((it, i) =>
                                  i === idx ? { ...it, priceMin: val } : it
                                ),
                              }));
                            }}
                            placeholder="e.g. ₹2,999"
                          />
                        </div>
                        <div className="srv-field">
                          <label htmlFor={`sp-srv-max-${idx}`}>End Price</label>
                          <input
                            id={`sp-srv-max-${idx}`}
                            value={srvItem.priceMax}
                            onChange={(e) => {
                              const val = e.target.value;
                              setProviderForm((p) => ({
                                ...p,
                                services: p.services.map((it, i) =>
                                  i === idx ? { ...it, priceMax: val } : it
                                ),
                              }));
                            }}
                            placeholder="e.g. ₹9,999"
                          />
                        </div>
                      </div>

                      <div className="srv-field">
                        <label htmlFor={`sp-srv-demo-${idx}`}>Service Demo Link (Optional)</label>
                        <input
                          id={`sp-srv-demo-${idx}`}
                          type="text"
                          value={srvItem.demoUrl}
                          onChange={(e) => {
                            const val = e.target.value;
                            setProviderForm((p) => ({
                              ...p,
                              services: p.services.map((it, i) =>
                                i === idx ? { ...it, demoUrl: val } : it
                              ),
                            }));
                          }}
                          placeholder="https://youtube.com/... or portfolio/demo URL"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="srv-field">
                  <label htmlFor="sp-bio">About / Bio</label>
                  <textarea
                    id="sp-bio"
                    rows={3}
                    value={providerForm.bio}
                    onChange={(e) => setProviderForm((p) => ({ ...p, bio: e.target.value }))}
                    placeholder="Highlight your experience and how you help Fortaa members..."
                  />
                </div>

                {providerFormError && (
                  <div className="srv-inline-alert error" role="alert">
                    {providerFormError}
                  </div>
                )}

                <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 4 }}>
                  <button type="button" className="srv-btn-outline" onClick={closeProviderModal}>
                    Cancel
                  </button>
                  <button type="submit" className="srv-btn-primary" disabled={submittingProvider}>
                    {submittingProvider ? 'Publishing...' : 'Register Service Profile'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        <UserMobileBottomNav active="Services" />
      </div>
    </>
  );
}
