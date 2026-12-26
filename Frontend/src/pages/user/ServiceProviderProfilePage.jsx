import React, { useState, useEffect } from 'react';
import { useParams, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  FiHome,
  FiBriefcase,
  FiUser,
  FiImage,
  FiCamera,
  FiStar,
  FiUsers,
  FiUserPlus,
  FiUserCheck,
  FiMapPin,
  FiPhone,
  FiMail,
  FiShare2,
  FiMessageSquare,
  FiCheck,
  FiCheckCircle,
  FiShield,
  FiPlus,
  FiGlobe,
  FiCalendar,
  FiExternalLink,
  FiPlayCircle,
  FiEdit2,
  FiTrash2,
  FiEye,
  FiEyeOff,
  FiThumbsUp,
  FiVideo,
  FiUpload,
  FiLock,
} from 'react-icons/fi';
import {
  FaCrown,
  FaLinkedinIn,
  FaYoutube,
  FaInstagram,
  FaFacebookF,
} from 'react-icons/fa';
import { RiTwitterXFill } from 'react-icons/ri';
import UserHeader from '../../components/layout/UserHeader';
import UserSidebar from '../../components/layout/UserSidebar';
import UserMobileBottomNav from '../../components/layout/UserMobileBottomNav';
import AuthGateModal from '../../components/auth/AuthGateModal';
import { OfferingGraphic } from '../../components/services/OfferingGraphic';
import ServiceChatDrawer from '../../components/services/ServiceChatDrawer';
import {
  fetchServiceProviderDetailApi,
  toggleFollowServiceProviderApi,
  bookServiceOfferingApi,
  addServiceReviewApi,
  updateServiceReviewApi,
  deleteServiceReviewApi,
  createServiceOfferingApi,
  updateServiceProviderApi,
  updateServiceOfferingApi,
  deleteServiceOfferingApi,
  toggleLikeServiceReviewApi,
  addServicePortfolioItemApi,
  deleteServicePortfolioItemApi,
} from '../../services/dashboard.service';
import { uploadSingleImage, uploadSingleVideo } from '../../services/upload.service';
import { processWebPayment, parsePriceToInr, fetchPaymentCheckoutEnabled } from '../../services/payment.service';
import { buildInitialsAvatarDataUri, handleAvatarImageError } from '../../utils/avatarFallback';
import ShareModal from '../../components/posts/ShareModal';
import './ServiceProviderProfilePage.css';
import './ServicesPage.css';

const PORTFOLIO_CATEGORIES = [
  'Projects',
  'Client Results',
  'Before & After',
  'Testimonials',
  'Events',
  'Certifications',
];

const CURRENT_YEAR = new Date().getFullYear();
const WORKING_SINCE_YEARS = Array.from(
  { length: CURRENT_YEAR - 1969 },
  (_, idx) => String(CURRENT_YEAR - idx)
);

function getYouTubeEmbedUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  const match = s.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
  return match ? `https://www.youtube.com/embed/${match[1]}` : null;
}

function formatVisitorTime(dateValue) {
  if (!dateValue) return 'Just now';
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return 'Recently';
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatCompactCount(num) {
  const n = Number(num) || 0;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(n);
}

function formatReviewTime(dateValue) {
  if (!dateValue) return '2 days ago';
  const ts = new Date(dateValue).getTime();
  if (Number.isNaN(ts)) return 'Recently';
  const diffDays = Math.floor((Date.now() - ts) / 86400000);
  if (diffDays <= 0) return 'Today';
  if (diffDays === 1) return '1 day ago';
  if (diffDays < 30) return `${diffDays} days ago`;
  return new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function cleanPriceDisplay(rawPrice) {
  return String(rawPrice || '')
    .trim()
    .replace(/^[A-Za-z]+\s*(?=[₹$€£])/, '');
}

export default function ServiceProviderProfilePage() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  let storedUser = {};
  try {
    storedUser = JSON.parse(localStorage.getItem('fortaa_user') || '{}');
  } catch {
    storedUser = {};
  }
  const isUserAuthenticated = Boolean(storedUser && (storedUser.id || storedUser.email));
  const currentUserId = storedUser.id || storedUser._id || null;

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [checkoutEnabled, setCheckoutEnabled] = useState(false);

  useEffect(() => {
    fetchPaymentCheckoutEnabled().then(setCheckoutEnabled);
  }, []);
  const [provider, setProvider] = useState(location.state?.provider || null);
  const [services, setServices] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [portfolioItems, setPortfolioItems] = useState([]);
  const [visitors, setVisitors] = useState([]);
  const [loading, setLoading] = useState(true);
  const requestedTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState(() =>
    ['About', 'Services', 'Portfolio', 'Reviews', 'Visitors', 'Chat'].includes(requestedTab)
      ? requestedTab
      : 'About'
  );

  useEffect(() => {
    if (['About', 'Services', 'Portfolio', 'Reviews', 'Visitors', 'Chat'].includes(requestedTab)) {
      setActiveTab(requestedTab);
    }
  }, [requestedTab]);
  const [shareModalOpen, setShareModalOpen] = useState(false);

  // Booking Modal State
  const [bookingService, setBookingService] = useState(null);
  const [bookingSubmitting, setBookingSubmitting] = useState(false);
  const [bookingForm, setBookingForm] = useState({
    customerName: storedUser.name || '',
    customerPhone: storedUser.mobileNumber || '',
    customerEmail: storedUser.email || '',
    preferredDate: '',
    notes: '',
  });

  // Review Form & Edit State
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewFeedback, setReviewFeedback] = useState({ type: '', message: '' });
  const [editingReviewId, setEditingReviewId] = useState(null);
  const [editReviewRating, setEditReviewRating] = useState(5);
  const [editReviewComment, setEditReviewComment] = useState('');
  const [savingReviewEdit, setSavingReviewEdit] = useState(false);
  const [deletingReviewId, setDeletingReviewId] = useState(null);
  const [likingReviewId, setLikingReviewId] = useState(null);
  const [previewItem, setPreviewItem] = useState(null);

  // Add / Edit Service Offering Modal State
  const [addServiceOpen, setAddServiceOpen] = useState(false);
  const [editingServiceId, setEditingServiceId] = useState(null);
  const [addingService, setAddingService] = useState(false);
  const [serviceForm, setServiceForm] = useState({
    title: '',
    priceMin: '₹2,999',
    priceMax: '',
    demoUrl: '',
    priceUnit: '/Project',
    deliveryDays: '5–7 Days',
    description: '',
  });

  // Edit Provider Profile Modal State
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingEditLogo, setUploadingEditLogo] = useState(false);
  const [editProfileForm, setEditProfileForm] = useState({
    businessName: '',
    specialization: '',
    category: 'Business Services',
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

  // Portfolio Filters & Add Portfolio Modal State
  const [portfolioCategory, setPortfolioCategory] = useState('All');
  const [portfolioMediaFilter, setPortfolioMediaFilter] = useState('all');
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

  useEffect(() => {
    let mounted = true;
    fetchServiceProviderDetailApi(id, currentUserId)
      .then((res) => {
        if (!mounted) return;
        setProvider(res.provider);
        setServices(Array.isArray(res.services) ? res.services : []);
        setReviews(Array.isArray(res.reviews) ? res.reviews : []);
        setPortfolioItems(Array.isArray(res.portfolioItems) ? res.portfolioItems : []);
        setVisitors(Array.isArray(res.visitors) ? res.visitors : []);
      })
      .catch((err) => {
        console.error(err);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [id, currentUserId]);

  const handleToggleFollow = async () => {
    if (!provider?.id) return;
    try {
      const res = await toggleFollowServiceProviderApi(provider.id, currentUserId);
      setProvider((prev) =>
        prev ? { ...prev, is_following: res.following, followers_count: res.followers_count } : prev
      );
      toast.success(res.following ? `Following ${provider.name}` : `Unfollowed ${provider.name}`);
    } catch (err) {
      toast.error(err.message || 'Could not update follow');
    }
  };

  const handleShareProfile = () => {
    setShareModalOpen(true);
  };

  const handleBookSubmit = async (e) => {
    e.preventDefault();
    if (!bookingService || !bookingForm.customerName.trim()) {
      toast.error('Please enter your name');
      return;
    }
    setBookingSubmitting(true);
    try {
      const payload = {
        providerId: provider.id,
        offeringId: bookingService.id,
        serviceTitle: bookingService.title,
        userId: currentUserId,
        quotedPrice: bookingService.price || '',
        ...bookingForm,
      };
      const outcome = await processWebPayment({
        orderPayload: { entityType: 'service_booking', ...payload },
        onDirectFree: () => bookServiceOfferingApi(payload),
      });
      if (outcome.cancelled) {
        toast('Payment cancelled.');
        return;
      }
      toast.success(
        outcome.mode === 'razorpay'
          ? `Payment verified & "${bookingService.title}" booked!`
          : `Booking requested for "${bookingService.title}"!`
      );
      setBookingService(null);
      setBookingForm((p) => ({ ...p, preferredDate: '', notes: '' }));
    } catch (err) {
      toast.error(err.message || 'Booking failed');
    } finally {
      setBookingSubmitting(false);
    }
  };

  const normalizedUserEmail = String(storedUser?.email || '').trim().toLowerCase();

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

  const myExistingReview = reviews.find(isMyReview) || null;

  const startEditReview = (rev) => {
    if (!rev) return;
    setReviewFeedback({ type: '', message: '' });
    setEditingReviewId(rev.id);
    setEditReviewRating(Number(rev.rating) || 5);
    setEditReviewComment(rev.comment || '');
  };

  const cancelEditReview = () => {
    setEditingReviewId(null);
    setEditReviewRating(5);
    setEditReviewComment('');
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    setReviewFeedback({ type: '', message: '' });
    if (myExistingReview) {
      const dupMsg = 'Only one review per email is allowed. Click Edit on your review below to update it.';
      setReviewFeedback({ type: 'error', message: dupMsg });
      toast.error(dupMsg);
      return;
    }
    if (!reviewComment.trim()) {
      const msg = 'Please enter a review message';
      setReviewFeedback({ type: 'error', message: msg });
      toast.error(msg);
      return;
    }
    setSubmittingReview(true);
    try {
      const res = await addServiceReviewApi(provider.id, {
        userId: currentUserId,
        reviewerName: storedUser.name || 'Fortaa Member',
        reviewerEmail: storedUser.email || null,
        reviewerAvatar: storedUser.avatarUrl || null,
        rating: reviewRating,
        comment: reviewComment.trim(),
      });
      setReviews((prev) => [res.review, ...prev]);
      setProvider((prev) =>
        prev
          ? {
              ...prev,
              rating: res.rating ?? prev.rating,
              reviews_count: res.reviews_count ?? Number(prev.reviews_count || 0) + 1,
            }
          : prev
      );
      setReviewComment('');
      const okMsg = 'Thank you for your review!';
      setReviewFeedback({ type: 'success', message: okMsg });
      toast.success(okMsg);
    } catch (err) {
      const msg = err.message || 'Could not post review';
      setReviewFeedback({ type: 'error', message: msg });
      toast.error(msg);
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleSaveReviewEdit = async (e, reviewId) => {
    e.preventDefault();
    setReviewFeedback({ type: '', message: '' });
    if (!editReviewComment.trim()) {
      const msg = 'Review comment cannot be empty';
      setReviewFeedback({ type: 'error', message: msg });
      toast.error(msg);
      return;
    }
    setSavingReviewEdit(true);
    try {
      const res = await updateServiceReviewApi(reviewId, {
        userId: currentUserId,
        reviewerEmail: storedUser.email || null,
        rating: editReviewRating,
        comment: editReviewComment.trim(),
      });
      setReviews((prev) =>
        prev.map((r) => (r.id === reviewId ? { ...r, ...res.review } : r))
      );
      setProvider((prev) =>
        prev
          ? {
              ...prev,
              rating: res.rating ?? prev.rating,
              reviews_count: res.reviews_count ?? prev.reviews_count,
            }
          : prev
      );
      cancelEditReview();
      const okMsg = 'Your review has been updated!';
      setReviewFeedback({ type: 'success', message: okMsg });
      toast.success(okMsg);
    } catch (err) {
      const msg = err.message || 'Failed to update review';
      setReviewFeedback({ type: 'error', message: msg });
      toast.error(msg);
    } finally {
      setSavingReviewEdit(false);
    }
  };

  const handleDeleteReview = async (reviewId) => {
    if (!reviewId || deletingReviewId) return;
    if (!window.confirm('Delete your review? This will remove your rating and comment.')) {
      return;
    }
    setReviewFeedback({ type: '', message: '' });
    setDeletingReviewId(reviewId);
    try {
      const res = await deleteServiceReviewApi(reviewId, {
        userId: currentUserId,
        reviewerEmail: storedUser.email || null,
      });
      setReviews((prev) => prev.filter((r) => r.id !== reviewId));
      if (editingReviewId === reviewId) cancelEditReview();
      setProvider((prev) =>
        prev
          ? {
              ...prev,
              rating: res.rating ?? 0,
              reviews_count: res.reviews_count ?? Math.max(0, Number(prev.reviews_count || 1) - 1),
            }
          : prev
      );
      const okMsg = 'Your review has been deleted.';
      setReviewFeedback({ type: 'success', message: okMsg });
      toast.success(okMsg);
    } catch (err) {
      const msg = err.message || 'Failed to delete review';
      setReviewFeedback({ type: 'error', message: msg });
      toast.error(msg);
    } finally {
      setDeletingReviewId(null);
    }
  };

  const handleToggleLikeReview = async (review) => {
    if (!currentUserId) {
      toast.error('Please sign in to like reviews');
      return;
    }
    if (likingReviewId === review.id) return;
    setLikingReviewId(review.id);
    try {
      const res = await toggleLikeServiceReviewApi(review.id, currentUserId);
      setReviews((prev) =>
        prev.map((r) =>
          r.id === review.id
            ? { ...r, is_liked: res.liked, likes_count: res.likes_count }
            : r
        )
      );
    } catch (err) {
      toast.error(err.message || 'Could not update like');
    } finally {
      setLikingReviewId(null);
    }
  };

  const canManageProvider = Boolean(
    isUserAuthenticated &&
      (!provider?.user_id || Number(provider.user_id) === Number(currentUserId))
  );

  const openEditProfileModal = () => {
    setEditProfileForm({
      businessName: provider?.business_name || provider?.name || '',
      specialization: provider?.specialization || '',
      category: provider?.category || 'Business Services',
      city: provider?.city || '',
      district: provider?.district || '',
      country: provider?.country || 'India',
      workingSince: provider?.working_since || '',
      websiteUrl: provider?.website_url || '',
      phone: provider?.phone || '',
      email: provider?.email || '',
      avatarUrl: provider?.avatar_url || '',
      bio: provider?.bio || '',
    });
    setEditProfileOpen(true);
  };

  const handleSaveProfileSubmit = async (e) => {
    e.preventDefault();
    if (!provider?.id || !editProfileForm.businessName.trim() || !editProfileForm.specialization.trim()) {
      toast.error('Business Name and Specialization are required');
      return;
    }
    setSavingProfile(true);
    try {
      const updated = await updateServiceProviderApi(provider.id, {
        ...editProfileForm,
        name: editProfileForm.businessName.trim(),
        businessName: editProfileForm.businessName.trim(),
        userId: currentUserId,
      });
      setProvider((prev) => (prev ? { ...prev, ...updated } : updated));
      setEditProfileOpen(false);
      toast.success('Provider profile updated!');
    } catch (err) {
      toast.error(err.message || 'Failed to update profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const openAddServiceModal = () => {
    setEditingServiceId(null);
    setServiceForm({
      title: '',
      priceMin: '₹2,999',
      priceMax: '',
      demoUrl: '',
      priceUnit: '/Project',
      deliveryDays: '5–7 Days',
      description: '',
    });
    setAddServiceOpen(true);
  };

  const openEditServiceModal = (e, srv) => {
    e.stopPropagation();
    setEditingServiceId(srv.id);
    setServiceForm({
      title: srv.title || '',
      priceMin: srv.price_min || srv.price || '',
      priceMax: srv.price_max || '',
      demoUrl: srv.demo_url || '',
      priceUnit: srv.price_unit || '/Project',
      deliveryDays: srv.delivery_days || '5–7 Days',
      description: srv.description || '',
    });
    setAddServiceOpen(true);
  };

  const handleAddServiceSubmit = async (e) => {
    e.preventDefault();
    if (!provider?.id || !serviceForm.title.trim() || !serviceForm.priceMin.trim()) {
      toast.error('Please enter service name and starting price');
      return;
    }
    setAddingService(true);
    try {
      const formattedPrice = [serviceForm.priceMin.trim(), serviceForm.priceMax.trim()]
        .filter(Boolean)
        .join(' - ');
      if (editingServiceId) {
        const updated = await updateServiceOfferingApi(editingServiceId, {
          title: serviceForm.title.trim(),
          price: formattedPrice,
          priceMin: serviceForm.priceMin.trim(),
          priceMax: serviceForm.priceMax.trim(),
          demoUrl: serviceForm.demoUrl.trim(),
          priceUnit: serviceForm.priceUnit || '/Project',
          deliveryDays: serviceForm.deliveryDays || '5–7 Days',
          description: serviceForm.description.trim(),
          userId: currentUserId,
        });
        setServices((prev) => prev.map((s) => (s.id === editingServiceId ? updated : s)));
        toast.success(`Service "${updated.title}" updated!`);
      } else {
        const created = await createServiceOfferingApi(provider.id, {
          title: serviceForm.title.trim(),
          price: formattedPrice,
          priceMin: serviceForm.priceMin.trim(),
          priceMax: serviceForm.priceMax.trim(),
          demoUrl: serviceForm.demoUrl.trim(),
          priceUnit: serviceForm.priceUnit || '/Project',
          deliveryDays: serviceForm.deliveryDays || '5–7 Days',
          description: serviceForm.description.trim(),
          userId: currentUserId,
        });
        setServices((prev) => [...prev, created]);
        toast.success(`Service "${created.title}" published! 🎉`);
      }
      setAddServiceOpen(false);
      setEditingServiceId(null);
      setServiceForm({
        title: '',
        priceMin: '₹2,999',
        priceMax: '',
        demoUrl: '',
        priceUnit: '/Project',
        deliveryDays: '5–7 Days',
        description: '',
      });
    } catch (err) {
      toast.error(err.message || 'Failed to save service');
    } finally {
      setAddingService(false);
    }
  };

  const handleToggleServiceVisibility = async (e, srv) => {
    e.stopPropagation();
    const nextActive = srv.is_active === false;
    try {
      const updated = await updateServiceOfferingApi(srv.id, {
        isActive: nextActive,
        userId: currentUserId,
      });
      setServices((prev) => prev.map((s) => (s.id === srv.id ? updated : s)));
      toast.success(nextActive ? `"${srv.title}" is now visible` : `"${srv.title}" hidden from visitors`);
    } catch (err) {
      toast.error(err.message || 'Could not update visibility');
    }
  };

  const handleDeleteService = async (e, srv) => {
    e.stopPropagation();
    if (typeof window !== 'undefined' && !window.confirm(`Delete "${srv.title}"?`)) return;
    try {
      await deleteServiceOfferingApi(srv.id, currentUserId);
      setServices((prev) => prev.filter((s) => s.id !== srv.id));
      toast.success(`Service "${srv.title}" deleted`);
    } catch (err) {
      toast.error(err.message || 'Failed to delete service');
    }
  };

  const handleAddPortfolioSubmit = async (e) => {
    e.preventDefault();
    if (!provider?.id || !portfolioForm.mediaUrl.trim()) {
      toast.error('Please upload a file or paste a photo/video URL');
      return;
    }
    setAddingPortfolio(true);
    try {
      const created = await addServicePortfolioItemApi(provider.id, {
        ...portfolioForm,
        userId: currentUserId,
      });
      setPortfolioItems((prev) => [created, ...prev]);
      setAddPortfolioOpen(false);
      setPortfolioForm({
        title: '',
        category: 'Projects',
        mediaType: 'photo',
        mediaUrl: '',
        description: '',
      });
      toast.success('Portfolio item added!');
    } catch (err) {
      toast.error(err.message || 'Failed to add portfolio item');
    } finally {
      setAddingPortfolio(false);
    }
  };

  const handleDeletePortfolio = async (e, item) => {
    e.stopPropagation();
    if (!provider?.id || String(item.id).startsWith('legacy-')) return;
    if (typeof window !== 'undefined' && !window.confirm('Remove this portfolio item?')) return;
    try {
      await deleteServicePortfolioItemApi(provider.id, item.id, currentUserId);
      setPortfolioItems((prev) => prev.filter((it) => it.id !== item.id));
      toast.success('Portfolio item removed');
    } catch (err) {
      toast.error(err.message || 'Failed to delete portfolio item');
    }
  };

  const availablePortfolioCategories = [
    'All',
    ...Array.from(
      new Set([...PORTFOLIO_CATEGORIES, ...portfolioItems.map((it) => it.category).filter(Boolean)])
    ),
  ];

  const filteredPortfolioItems = portfolioItems.filter((item) => {
    const catOk = portfolioCategory === 'All' || item.category === portfolioCategory;
    const typeOk = portfolioMediaFilter === 'all' || item.media_type === portfolioMediaFilter;
    return catOk && typeOk;
  });

  return (
    <>
      {!isUserAuthenticated && <AuthGateModal type="profile" />}
      <div className={`spp-page-root ${!isUserAuthenticated ? 'auth-gated-blur' : ''}`}>
        <UserHeader
          user={storedUser}
          mobileMenuOpen={mobileMenuOpen}
          setMobileMenuOpen={setMobileMenuOpen}
        />

        <div className="spp-main-wrapper">
          <UserSidebar
            activeTab="Services"
            mobileMenuOpen={mobileMenuOpen}
            setMobileMenuOpen={setMobileMenuOpen}
          />

          <div className="spp-scroll-container">
            <div className="spp-body-wrapper">
              {/* 1. PROFILE HEADER CARD (Full Banner Backdrop + Floating Avatar & Info Box) */}
              <section className="spp-profile-header-card">
                <div className="spp-cover-top-row">
                  <button
                    type="button"
                    className="spp-breadcrumb-pill"
                    onClick={() => navigate('/services')}
                  >
                    <FiHome size={13} />
                    <span>›</span>
                    <span>Services</span>
                    <span>›</span>
                    <span>Provider Profile</span>
                  </button>
                </div>

                <div className="spp-profile-main-row">
                  <div className="spp-avatar-box">
                    <img
                      src={provider?.avatar_url || buildInitialsAvatarDataUri(provider?.name)}
                      alt={provider?.name || 'Service Provider'}
                      className="spp-avatar-img"
                      referrerPolicy="no-referrer"
                      onError={(e) => handleAvatarImageError(e, provider?.name)}
                    />
                      {provider?.is_verified && (
                        <span className="spp-avatar-verified-pill">
                          <FiShield size={11} />
                          <span>Verified</span>
                        </span>
                      )}
                  </div>

                  <div className="spp-floating-info-card">
                    <div className="spp-profile-info">
                      <div className="spp-name-row">
                        <h1 className="spp-name">
                          {provider?.name || (loading ? 'Loading...' : 'Service Provider')}
                        </h1>
                        {provider?.is_verified && (
                          <span className="spp-verified-circle" title="Verified Provider">
                            <FiCheck size={11} />
                          </span>
                        )}
                      </div>

                      {Number(provider?.reviews_count || 0) > 0 && Number(provider?.rating || 0) >= 4.5 && (
                        <span className="spp-top-badge">
                          <FaCrown size={11} />
                          <span>Top Rated Provider</span>
                        </span>
                      )}
                      <div className="spp-spec">
                        {provider?.specialization || 'Service Provider'}
                      </div>

                      <div className="spp-meta-strip">
                        <span className="spp-meta-item">
                          <FiStar size={14} color="#F59E0B" />
                          <span>
                            {Number(provider?.rating ?? 0).toFixed(1)} ({formatCompactCount(provider?.reviews_count ?? 0)} Reviews)
                          </span>
                        </span>
                        <span className="spp-meta-item">
                          <FiEye size={14} color="#6220FE" />
                          <span>{formatCompactCount(provider?.visits_count ?? visitors.length)} Visits</span>
                        </span>
                        {provider?.location && (
                          <span className="spp-meta-item">
                            <FiMapPin size={14} color="#6220FE" />
                            <span>{provider.location}</span>
                          </span>
                        )}
                      </div>

                      {!!provider?.bio && <p className="spp-bio">{provider.bio}</p>}
                    </div>

                    <div className="spp-header-actions">
                      {canManageProvider ? (
                        <button
                          type="button"
                          className="spp-btn-follow"
                          onClick={openEditProfileModal}
                        >
                          <FiEdit2 size={14} />
                          <span>Edit Profile &amp; Logo</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={`spp-btn-follow ${provider?.is_following ? 'following' : ''}`}
                          onClick={handleToggleFollow}
                        >
                          {provider?.is_following ? <FiUserCheck size={14} /> : <FiUserPlus size={14} />}
                          <span>{provider?.is_following ? 'Following' : 'Follow'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="spp-btn-outline"
                        onClick={() => {
                          setActiveTab('Chat');
                          document.getElementById('spp-tabs-bar')?.scrollIntoView({
                            behavior: 'smooth',
                            block: 'start',
                          });
                        }}
                      >
                        <FiMessageSquare size={14} />
                        <span>{canManageProvider ? 'Service Chats' : 'Message'}</span>
                      </button>
                      <button type="button" className="spp-btn-outline" onClick={handleShareProfile}>
                        <FiShare2 size={14} />
                        <span>Share Profile</span>
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              {/* 2. NAVIGATION TABS */}
              <div className="spp-tabs-bar" id="spp-tabs-bar">
                {[
                  { id: 'About', label: 'About', Icon: FiUser },
                  { id: 'Services', label: `Services (${services.length})`, Icon: FiBriefcase },
                  { id: 'Portfolio', label: `Portfolio (${portfolioItems.length})`, Icon: FiImage },
                  {
                    id: 'Reviews',
                    label: `Reviews (${formatCompactCount(provider?.reviews_count || reviews.length)})`,
                    Icon: FiStar,
                  },
                  ...(canManageProvider
                    ? [{ id: 'Visitors', label: `Visitors (${visitors.length})`, Icon: FiEye }]
                    : []),
                  { id: 'Chat', label: 'Service Chat', Icon: FiMessageSquare },
                ].map(({ id: tabId, label, Icon }) => (
                  <button
                    key={tabId}
                    type="button"
                    className={`spp-tab-btn ${activeTab === tabId ? 'active' : ''}`}
                    onClick={() => setActiveTab(tabId)}
                  >
                    <Icon size={14} />
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              {/* 3. MAIN CONTENT AREA */}
              {(() => {
                const contactCard = (
                  <div className="spp-panel-card">
                    <div className="spp-panel-title-wrap">
                      <div className="spp-panel-icon-badge">
                        <FiPhone size={15} />
                      </div>
                      <h3 className="spp-panel-title">Contact Info</h3>
                    </div>
                    <div className="spp-contact-row">
                      <FiPhone size={14} color="#6220FE" />
                      <span>{provider?.phone || 'Not provided'}</span>
                      {provider?.phone_verified && (
                        <FiCheckCircle
                          size={13}
                          color="#16A34A"
                          title="OTP Verified"
                          style={{ marginLeft: 'auto', flexShrink: 0 }}
                        />
                      )}
                    </div>
                    <div className="spp-contact-row">
                      <FiMail size={14} color="#6220FE" />
                      <span>{provider?.email || 'Not provided'}</span>
                      {provider?.email_verified && (
                        <FiCheckCircle
                          size={13}
                          color="#16A34A"
                          title="OTP Verified"
                          style={{ marginLeft: 'auto', flexShrink: 0 }}
                        />
                      )}
                    </div>
                    <div className="spp-contact-row">
                      <FiMapPin size={14} color="#6220FE" />
                      <span>
                        {[provider?.city, provider?.district, provider?.country]
                          .filter(Boolean)
                          .join(', ') ||
                          provider?.location ||
                          'Not provided'}
                      </span>
                    </div>
                    {!!provider?.working_since && (
                      <div className="spp-contact-row">
                        <FiCalendar size={14} color="#6220FE" />
                        <span>Working since {provider.working_since}</span>
                      </div>
                    )}
                    {!!provider?.website_url && (
                      <div className="spp-contact-row">
                        <FiGlobe size={14} color="#6220FE" />
                        <a
                          href={provider.website_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            color: '#6220FE',
                            fontWeight: 600,
                            textDecoration: 'none',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            wordBreak: 'break-all',
                          }}
                        >
                          <span>{provider.website_url.replace(/^https?:\/\//i, '')}</span>
                          <FiExternalLink size={12} />
                        </a>
                      </div>
                    )}

                    <div className="spp-connect-heading">Connect With Me</div>
                    <div className="spp-social-row">
                      <button
                        type="button"
                        className="spp-social-circle"
                        style={{ background: '#0A66C2' }}
                        onClick={handleShareProfile}
                        aria-label="LinkedIn"
                      >
                        <FaLinkedinIn size={13} />
                      </button>
                      <button
                        type="button"
                        className="spp-social-circle"
                        style={{ background: '#FF0000' }}
                        onClick={handleShareProfile}
                        aria-label="YouTube"
                      >
                        <FaYoutube size={14} />
                      </button>
                      <button
                        type="button"
                        className="spp-social-circle"
                        style={{
                          background:
                            'linear-gradient(135deg, #F58529 0%, #DD2A7B 52%, #8134AF 100%)',
                        }}
                        onClick={handleShareProfile}
                        aria-label="Instagram"
                      >
                        <FaInstagram size={13} />
                      </button>
                      <button
                        type="button"
                        className="spp-social-circle"
                        style={{ background: '#1877F2' }}
                        onClick={handleShareProfile}
                        aria-label="Facebook"
                      >
                        <FaFacebookF size={13} />
                      </button>
                      <button
                        type="button"
                        className="spp-social-circle"
                        style={{ background: '#0F172A' }}
                        onClick={handleShareProfile}
                        aria-label="X"
                      >
                        <RiTwitterXFill size={13} />
                      </button>
                    </div>
                  </div>
                );

                const trustedCard = (
                  <div className="spp-panel-card spp-trusted-card">
                    <div className="spp-trusted-header">
                      <FiStar size={15} color="#F59E0B" />
                      <span>Verified Ratings &amp; Client Trust</span>
                    </div>

                    <div className="spp-rating-summary">
                      <div>
                        <div className="spp-big-rating">{Number(provider?.rating ?? 0).toFixed(1)}</div>
                        <div className="spp-stars-row">★★★★★</div>
                        <div className="spp-review-count-label">
                          ({formatCompactCount(provider?.reviews_count ?? 0)} Reviews)
                        </div>
                      </div>
                      <div className="spp-trust-list">
                        {provider?.is_verified && (
                          <span className="spp-trust-item">
                            <span className="spp-trust-dot">
                              <FiCheck size={9} />
                            </span>
                            <span>Verified Profile</span>
                          </span>
                        )}
                        {Number(provider?.reviews_count || 0) > 0 && Number(provider?.rating || 0) >= 4.5 && (
                          <span className="spp-trust-item">
                            <span className="spp-trust-dot">
                              <FiCheck size={9} />
                            </span>
                            <span>Top Rated Provider</span>
                          </span>
                        )}
                        <span className="spp-trust-item">
                          <span className="spp-trust-dot">
                            <FiCheck size={9} />
                          </span>
                          <span>Fortaa Service Member</span>
                        </span>
                      </div>
                    </div>

                    {reviews.length === 0 ? (
                      <p style={{ margin: 0, fontSize: 12.5, color: '#64748B' }}>
                        No client reviews yet.
                      </p>
                    ) : (
                      reviews.slice(0, 1).map((rev) => (
                        <div key={rev.id} className="spp-review-card">
                          <img
                            src={rev.reviewer_avatar || buildInitialsAvatarDataUri(rev.reviewer_name)}
                            alt={rev.reviewer_name}
                            className="spp-review-avatar"
                            referrerPolicy="no-referrer"
                            onError={(e) => handleAvatarImageError(e, rev.reviewer_name)}
                          />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div className="spp-review-author-row">
                              <span>{rev.reviewer_name}</span>
                              <span className="spp-review-stars">{'★'.repeat(rev.rating || 5)}</span>
                            </div>
                            <p className="spp-review-comment">{rev.comment}</p>
                            <div className="spp-review-date">{formatReviewTime(rev.created_at)}</div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                );

                const portfolioCard = (
                  <section className="spp-panel-card spp-portfolio-panel">
                    <div className="spp-panel-head">
                      <div className="spp-panel-title-wrap">
                        <div className="spp-panel-icon-badge spp-portfolio-icon-badge">
                          <FiCamera size={17} />
                        </div>
                        <div>
                          <h2 className="spp-panel-title">Portfolio / Work Gallery</h2>
                          <p className="spp-panel-sub">Category-wise Photos &amp; Videos</p>
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        {canManageProvider && (
                          <button
                            type="button"
                            className="spp-book-btn"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '7px 12px', marginTop: 0 }}
                            onClick={() => setAddPortfolioOpen(true)}
                          >
                            <FiPlus size={14} />
                            <span>Add Photo / Video</span>
                          </button>
                        )}
                        {activeTab !== 'Portfolio' && (
                          <button
                            type="button"
                            className="spp-link-btn"
                            onClick={() => setActiveTab('Portfolio')}
                          >
                            View All ➜
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="spp-portfolio-filters">
                      <div className="spp-filter-chips-row">
                        {availablePortfolioCategories.map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            className={`spp-filter-chip ${portfolioCategory === cat ? 'active' : ''}`}
                            onClick={() => setPortfolioCategory(cat)}
                          >
                            {cat}
                          </button>
                        ))}
                      </div>
                      <div className="spp-filter-chips-row">
                        {[
                          { id: 'all', label: 'All' },
                          { id: 'photo', label: 'Photos' },
                          { id: 'video', label: 'Videos' },
                        ].map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            className={`spp-filter-chip ${portfolioMediaFilter === m.id ? 'active' : ''}`}
                            onClick={() => setPortfolioMediaFilter(m.id)}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {filteredPortfolioItems.length === 0 ? (
                      <p style={{ margin: 0, fontSize: 13, color: '#64748B' }}>
                        No portfolio photos or videos in this category yet.
                      </p>
                    ) : (
                      <div className="spp-portfolio-rich-grid">
                        {filteredPortfolioItems.map((item) => {
                          const ytEmbed = item.media_type === 'video' ? getYouTubeEmbedUrl(item.media_url) : null;
                          return (
                            <div key={item.id} className="spp-portfolio-card">
                              <div
                                className="spp-portfolio-media-box"
                                onClick={() => setPreviewItem(item)}
                              >
                                {item.media_type === 'video' ? (
                                  ytEmbed ? (
                                    <iframe
                                      src={ytEmbed}
                                      title={item.title || 'Portfolio video'}
                                      style={{ width: '100%', height: '100%', border: 'none', pointerEvents: 'none' }}
                                    />
                                  ) : (
                                    <video src={item.media_url} muted playsInline preload="metadata" />
                                  )
                                ) : (
                                  <img src={item.media_url} alt={item.title || 'Portfolio'} />
                                )}
                                <span className="spp-portfolio-type-pill">
                                  {item.media_type === 'video' ? <FiVideo size={11} /> : <FiCamera size={11} />}
                                  <span>{item.media_type === 'video' ? 'Video' : 'Photo'}</span>
                                </span>
                                {canManageProvider && !String(item.id).startsWith('legacy-') && (
                                  <button
                                    type="button"
                                    className="spp-portfolio-del-btn"
                                    title="Delete item"
                                    onClick={(e) => handleDeletePortfolio(e, item)}
                                  >
                                    <FiTrash2 size={12} />
                                  </button>
                                )}
                              </div>
                              <div className="spp-portfolio-card-meta">
                                <span style={{ fontSize: 10.5, fontWeight: 700, color: '#6220FE' }}>
                                  {item.category}
                                </span>
                                <strong style={{ fontSize: 13, color: '#140744' }}>
                                  {item.title || 'Work Sample'}
                                </strong>
                                {!!item.description && (
                                  <span style={{ fontSize: 11.5, color: '#64748B' }}>
                                    {item.description}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                );

                return (
                  <div className="spp-content-split">
                    <div className="spp-left-col">
                      {activeTab === 'Services' && (
                        <section className="spp-panel-card spp-services-panel">
                          <div className="spp-panel-head">
                            <div className="spp-panel-title-wrap">
                              <div className="spp-panel-icon-badge">
                                <FiBriefcase size={17} />
                              </div>
                              <div>
                                <h2 className="spp-panel-title">Our Services</h2>
                                <p className="spp-panel-sub">
                                  Professional Services to Grow Your Business
                                </p>
                              </div>
                            </div>
                            {canManageProvider && (
                              <button
                                type="button"
                                className="spp-book-btn"
                                style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '7px 12px', marginTop: 0 }}
                                onClick={openAddServiceModal}
                              >
                                <FiPlus size={14} />
                                <span>Add Service</span>
                              </button>
                            )}
                          </div>

                          <div className="spp-offerings-grid">
                            {services.length === 0 ? (
                              <p style={{ gridColumn: '1/-1', color: '#64748B', fontSize: 13 }}>
                                Contact {provider?.name || 'provider'} directly for custom service packages.
                              </p>
                            ) : (
                              services.map((srv) => (
                                <div
                                  key={srv.id}
                                  className="spp-offering-card"
                                  role="button"
                                  tabIndex={0}
                                  onClick={() =>
                                    navigate(`/services/offering/${provider?.id || id}/${srv.id}`, {
                                      state: { provider, service: srv, allServices: services },
                                    })
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      navigate(`/services/offering/${provider?.id || id}/${srv.id}`, {
                                        state: { provider, service: srv, allServices: services },
                                      });
                                    }
                                  }}
                                >
                                  <div className="spp-offering-icon">
                                    <OfferingGraphic iconKey={srv.icon_key} title={srv.title} />
                                  </div>
                                  <div className="spp-offering-body">
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                                      <h3 className="spp-offering-title">{srv.title}</h3>
                                      {srv.is_active === false && (
                                        <span className="spp-hidden-pill">
                                          <FiEyeOff size={10} />
                                          <span>Hidden</span>
                                        </span>
                                      )}
                                    </div>
                                    {!!srv.description && (
                                      <p className="spp-offering-desc">{srv.description}</p>
                                    )}
                                    <div className="spp-offering-footer">
                                      <div className="spp-offering-price">
                                        {srv.price_min && srv.price_max
                                          ? `${cleanPriceDisplay(srv.price_min)} – ${cleanPriceDisplay(srv.price_max)}`
                                          : cleanPriceDisplay(srv.price_min || srv.price)}
                                        <span>{srv.price_unit || '/Project'}</span>
                                      </div>
                                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                                        <button
                                          type="button"
                                          className="spp-book-btn"
                                          style={{ flex: 1 }}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setBookingService(srv);
                                          }}
                                        >
                                          Book Now ➜
                                        </button>
                                        {!!srv.demo_url && (
                                          <a
                                            href={srv.demo_url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            onClick={(e) => e.stopPropagation()}
                                            style={{
                                              display: 'inline-flex',
                                              alignItems: 'center',
                                              gap: 4,
                                              padding: '6px 10px',
                                              borderRadius: 8,
                                              border: '1px solid #C4B5FD',
                                              background: '#F5F0FF',
                                              color: '#6220FE',
                                              fontSize: 12,
                                              fontWeight: 700,
                                              textDecoration: 'none',
                                            }}
                                          >
                                            <FiPlayCircle size={13} />
                                            <span>Demo</span>
                                          </a>
                                        )}
                                      </div>
                                      {canManageProvider && (
                                        <div className="spp-srv-owner-bar">
                                          <button
                                            type="button"
                                            className="spp-srv-owner-btn"
                                            onClick={(e) => openEditServiceModal(e, srv)}
                                          >
                                            <FiEdit2 size={11} />
                                            <span>Edit</span>
                                          </button>
                                          <button
                                            type="button"
                                            className="spp-srv-owner-btn"
                                            onClick={(e) => handleToggleServiceVisibility(e, srv)}
                                          >
                                            {srv.is_active === false ? <FiEye size={11} /> : <FiEyeOff size={11} />}
                                            <span>{srv.is_active === false ? 'Show' : 'Hide'}</span>
                                          </button>
                                          <button
                                            type="button"
                                            className="spp-srv-owner-btn danger"
                                            onClick={(e) => handleDeleteService(e, srv)}
                                          >
                                            <FiTrash2 size={11} />
                                            <span>Delete</span>
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        </section>
                      )}

                      {activeTab === 'About' && (
                        <section className="spp-panel-card">
                          <div className="spp-panel-title-wrap">
                            <div className="spp-panel-icon-badge">
                              <FiUser size={17} />
                            </div>
                            <div>
                              <h2 className="spp-panel-title">About {provider?.name || 'Provider'}</h2>
                              <p className="spp-panel-sub">
                                {provider?.specialization || 'Service Provider'}
                                {Number(provider?.experience_years) > 0
                                  ? ` • ${provider.experience_years}+ Years Experience`
                                  : ''}
                              </p>
                            </div>
                          </div>
                          <p style={{ margin: 0, fontSize: 13.5, lineHeight: '22px', color: '#334155', wordBreak: 'break-word' }}>
                            {provider?.bio || 'No bio added yet.'}
                          </p>
                          <div className="spp-about-highlights">
                            <div className="spp-highlight-box">
                              <strong>Working Since</strong>
                              <span>
                                {provider?.working_since ||
                                  (Number(provider?.experience_years) > 0
                                    ? `${provider.experience_years}+ Years Active`
                                    : 'Not specified')}
                              </span>
                            </div>
                            <div className="spp-highlight-box">
                              <strong>Location</strong>
                              <span>
                                {[provider?.city, provider?.district, provider?.country]
                                  .filter(Boolean)
                                  .join(', ') ||
                                  provider?.location ||
                                  'Not specified'}
                              </span>
                            </div>
                            <div className="spp-highlight-box">
                              <strong>Rating</strong>
                              <span>
                                {Number(provider?.rating || 0).toFixed(1)} ★ ({formatCompactCount(provider?.reviews_count || 0)} Reviews)
                              </span>
                            </div>
                            {!!provider?.website_url && (
                              <div className="spp-highlight-box">
                                <strong>Website</strong>
                                <a
                                  href={provider.website_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  style={{ color: '#6220FE', fontWeight: 700, textDecoration: 'none' }}
                                >
                                  Visit Website ↗
                                </a>
                              </div>
                            )}
                          </div>
                        </section>
                      )}

                      {activeTab === 'Portfolio' && portfolioCard}

                      {activeTab === 'Reviews' && (
                        <section className="spp-panel-card">
                          <div className="spp-panel-head">
                            <div className="spp-panel-title-wrap">
                              <div className="spp-panel-icon-badge">
                                <FiStar size={17} />
                              </div>
                              <div>
                                <h2 className="spp-panel-title">Client Reviews &amp; Ratings ({reviews.length})</h2>
                                <p className="spp-panel-sub" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                  <FiLock size={11} />
                                  <span>Only the reviewer can edit or delete their review — providers cannot delete reviews</span>
                                </p>
                              </div>
                            </div>
                          </div>

                          {reviewFeedback.message && (
                            <div
                              className={`spp-review-feedback ${reviewFeedback.type === 'error' ? 'error' : 'success'}`}
                              role={reviewFeedback.type === 'error' ? 'alert' : 'status'}
                            >
                              {reviewFeedback.message}
                            </div>
                          )}

                          {myExistingReview ? (
                            <div className="spp-already-reviewed-box">
                              <span>
                                You have already submitted a review for this provider (1 review per user). You can edit or delete your review below.
                              </span>
                            </div>
                          ) : (
                            <form onSubmit={handleReviewSubmit} className="spp-review-form">
                              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                                <span style={{ fontSize: 13, fontWeight: 600 }}>Your Rating:</span>
                                {[1, 2, 3, 4, 5].map((num) => (
                                  <button
                                    key={num}
                                    type="button"
                                    onClick={() => setReviewRating(num)}
                                    className="spp-rate-star-btn"
                                    style={{
                                      background: reviewRating >= num ? '#F59E0B' : '#E2E8F0',
                                    }}
                                  >
                                    ★
                                  </button>
                                ))}
                              </div>
                              <textarea
                                rows={2}
                                placeholder="Write your experience with this provider..."
                                value={reviewComment}
                                onChange={(e) => setReviewComment(e.target.value)}
                                className="spp-review-textarea"
                              />
                              <button
                                type="submit"
                                className="spp-book-btn"
                                style={{ padding: '0 18px', height: 32 }}
                                disabled={submittingReview}
                              >
                                {submittingReview ? 'Posting...' : 'Post Review'}
                              </button>
                            </form>
                          )}

                          <div className="spp-reviews-list">
                            {reviews.length === 0 ? (
                              <p style={{ margin: 0, fontSize: 13, color: '#64748B' }}>
                                No client reviews yet. Be the first to share your experience!
                              </p>
                            ) : (
                              reviews.map((rev) => {
                                const canEditThis = isMyReview(rev);
                                const isEditingThis = editingReviewId === rev.id;
                                const isEdited =
                                  rev.updated_at &&
                                  rev.created_at &&
                                  new Date(rev.updated_at).getTime() - new Date(rev.created_at).getTime() > 5000;

                                return (
                                  <div key={rev.id} className="spp-review-card">
                                    <img
                                      src={rev.reviewer_avatar || buildInitialsAvatarDataUri(rev.reviewer_name)}
                                      alt={rev.reviewer_name}
                                      className="spp-review-avatar"
                                      referrerPolicy="no-referrer"
                                      onError={(e) => handleAvatarImageError(e, rev.reviewer_name)}
                                    />
                                    <div style={{ minWidth: 0, flex: 1 }}>
                                      <div className="spp-review-author-row" style={{ justifyContent: 'space-between' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                          <span>{rev.reviewer_name}</span>
                                          <span className="spp-review-stars">{'★'.repeat(rev.rating || 5)}</span>
                                          {isEdited && <span className="spp-review-edited-tag">(Edited)</span>}
                                        </div>
                                        {canEditThis && !isEditingThis && (
                                          <div className="spp-review-actions-row">
                                            <button
                                              type="button"
                                              className="spp-review-edit-btn"
                                              onClick={() => startEditReview(rev)}
                                            >
                                              <FiEdit2 size={11} />
                                              <span>Edit</span>
                                            </button>
                                            <button
                                              type="button"
                                              className="spp-review-delete-btn"
                                              disabled={deletingReviewId === rev.id}
                                              onClick={() => handleDeleteReview(rev.id)}
                                            >
                                              <FiTrash2 size={11} />
                                              <span>{deletingReviewId === rev.id ? '...' : 'Delete'}</span>
                                            </button>
                                          </div>
                                        )}
                                      </div>

                                      {isEditingThis ? (
                                        <form
                                          onSubmit={(e) => handleSaveReviewEdit(e, rev.id)}
                                          className="spp-review-edit-box"
                                        >
                                          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                            <span style={{ fontSize: 12, fontWeight: 600 }}>Rating:</span>
                                            {[1, 2, 3, 4, 5].map((num) => (
                                              <button
                                                key={num}
                                                type="button"
                                                onClick={() => setEditReviewRating(num)}
                                                className="spp-rate-star-btn"
                                                style={{
                                                  width: 24,
                                                  height: 24,
                                                  background: editReviewRating >= num ? '#F59E0B' : '#E2E8F0',
                                                }}
                                              >
                                                ★
                                              </button>
                                            ))}
                                          </div>
                                          <textarea
                                            rows={2}
                                            value={editReviewComment}
                                            onChange={(e) => setEditReviewComment(e.target.value)}
                                            className="spp-review-textarea"
                                            placeholder="Update your review..."
                                          />
                                          <div style={{ display: 'flex', gap: 8 }}>
                                            <button
                                              type="submit"
                                              className="spp-book-btn"
                                              style={{ padding: '0 14px', height: 30 }}
                                              disabled={savingReviewEdit}
                                            >
                                              {savingReviewEdit ? 'Saving...' : 'Save Review'}
                                            </button>
                                            <button
                                              type="button"
                                              className="spp-review-edit-btn"
                                              onClick={cancelEditReview}
                                              disabled={savingReviewEdit}
                                            >
                                              Cancel
                                            </button>
                                          </div>
                                        </form>
                                      ) : (
                                        <p className="spp-review-comment">{rev.comment}</p>
                                      )}

                                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 4 }}>
                                        <span className="spp-review-date">{formatReviewTime(rev.created_at)}</span>
                                        <button
                                          type="button"
                                          className={`spp-review-like-btn ${rev.is_liked ? 'liked' : ''}`}
                                          disabled={likingReviewId === rev.id}
                                          onClick={() => handleToggleLikeReview(rev)}
                                        >
                                          <FiThumbsUp size={12} />
                                          <span>Like ({Number(rev.likes_count || 0)})</span>
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })
                            )}
                          </div>
                        </section>
                      )}

                      {activeTab === 'Visitors' && canManageProvider && (
                        <section className="spp-panel-card">
                          <div className="spp-panel-head">
                            <div className="spp-panel-title-wrap">
                              <div className="spp-panel-icon-badge">
                                <FiEye size={17} />
                              </div>
                              <div>
                                <h2 className="spp-panel-title">Profile Visitors ({visitors.length})</h2>
                                <p className="spp-panel-sub">
                                  Total profile views: {Number(provider?.visits_count ?? visitors.length)}
                                </p>
                              </div>
                            </div>
                          </div>

                          {visitors.length === 0 ? (
                            <p style={{ margin: 0, fontSize: 13, color: '#64748B' }}>
                              No visitors recorded yet. When Fortaa members visit your profile, they appear here.
                            </p>
                          ) : (
                            <div className="spp-visitors-list">
                              {visitors.map((vis) => (
                                <div key={vis.id} className="spp-visitor-row">
                                  <div className="spp-visitor-left">
                                    <img
                                      src={vis.visitor_avatar || buildInitialsAvatarDataUri(vis.visitor_name)}
                                      alt={vis.visitor_name}
                                      className="spp-visitor-avatar"
                                      referrerPolicy="no-referrer"
                                      onError={(e) => handleAvatarImageError(e, vis.visitor_name)}
                                    />
                                    <div style={{ minWidth: 0 }}>
                                      <strong style={{ fontSize: 13.5, color: '#140744', display: 'block' }}>
                                        {vis.visitor_name}
                                      </strong>
                                      <span style={{ fontSize: 11.5, color: '#64748B' }}>
                                        Visited your service profile
                                      </span>
                                    </div>
                                  </div>
                                  <span style={{ fontSize: 11.5, fontWeight: 600, color: '#6220FE', whiteSpace: 'nowrap' }}>
                                    {formatVisitorTime(vis.visited_at)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </section>
                      )}

                      {activeTab === 'Chat' && (
                        <ServiceChatDrawer
                          embedded
                          compact
                          isOpen
                          currentUserId={currentUserId}
                          initialProvider={canManageProvider ? null : provider}
                          isOwnProviderProfile={canManageProvider}
                          onBrowseServices={() => navigate('/services?view=chats')}
                        />
                      )}
                    </div>

                    <aside className="spp-right-col">
                      {contactCard}
                      {trustedCard}
                    </aside>
                  </div>
                );
              })()}

              {/* 4. BOTTOM JOIN FORTAA CTA */}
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
                  onClick={() => navigate('/services')}
                >
                  Explore More Services →
                </button>
              </section>
            </div>
          </div>
        </div>

        {/* BOOK SERVICE MODAL */}
        {bookingService && (
          <div className="srv-modal-backdrop" onClick={() => setBookingService(null)}>
            <div className="srv-modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="srv-modal-head">
                <h3>Book: {bookingService.title}</h3>
                <button
                  type="button"
                  className="srv-link-btn"
                  style={{ color: '#FFFFFF', fontSize: 18 }}
                  onClick={() => setBookingService(null)}
                >
                  ✕
                </button>
              </div>
              <form className="srv-modal-body" onSubmit={handleBookSubmit}>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#6220FE' }}>
                  Provider: {provider?.name} • {bookingService.price} {bookingService.price_unit}
                </div>
                <div className="srv-form-2col">
                  <div className="srv-field">
                    <label htmlFor="bk-name">Your Name *</label>
                    <input
                      id="bk-name"
                      required
                      value={bookingForm.customerName}
                      onChange={(e) => setBookingForm((p) => ({ ...p, customerName: e.target.value }))}
                    />
                  </div>
                  <div className="srv-field">
                    <label htmlFor="bk-phone">Phone Number</label>
                    <input
                      id="bk-phone"
                      value={bookingForm.customerPhone}
                      onChange={(e) => setBookingForm((p) => ({ ...p, customerPhone: e.target.value }))}
                      placeholder="+91 98..."
                    />
                  </div>
                </div>
                <div className="srv-form-2col">
                  <div className="srv-field">
                    <label htmlFor="bk-email">Email</label>
                    <input
                      id="bk-email"
                      type="email"
                      value={bookingForm.customerEmail}
                      onChange={(e) => setBookingForm((p) => ({ ...p, customerEmail: e.target.value }))}
                    />
                  </div>
                  <div className="srv-field">
                    <label htmlFor="bk-date">Preferred Start Date</label>
                    <input
                      id="bk-date"
                      placeholder="e.g. Tomorrow / 15 Dec"
                      value={bookingForm.preferredDate}
                      onChange={(e) => setBookingForm((p) => ({ ...p, preferredDate: e.target.value }))}
                    />
                  </div>
                </div>
                <div className="srv-field">
                  <label htmlFor="bk-notes">Project Requirements</label>
                  <textarea
                    id="bk-notes"
                    rows={3}
                    placeholder="Share your goals or requirements..."
                    value={bookingForm.notes}
                    onChange={(e) => setBookingForm((p) => ({ ...p, notes: e.target.value }))}
                  />
                </div>
                <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                  <button type="button" className="srv-btn-outline" onClick={() => setBookingService(null)}>
                    Cancel
                  </button>
                  <button type="submit" className="srv-btn-primary" disabled={bookingSubmitting}>
                    {bookingSubmitting
                      ? 'Processing...'
                      : checkoutEnabled && parsePriceToInr(bookingService?.price) > 0
                      ? `Pay ${bookingService.price} & Book`
                      : 'Confirm Booking'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ADD / EDIT SERVICE OFFERING MODAL */}
        {addServiceOpen && (
          <div className="srv-modal-backdrop" onClick={() => setAddServiceOpen(false)}>
            <div className="srv-modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="srv-modal-head">
                <h3>{editingServiceId ? 'Edit Service' : 'Add New Service'}</h3>
                <button
                  type="button"
                  className="srv-link-btn"
                  style={{ color: '#FFFFFF', fontSize: 18 }}
                  onClick={() => setAddServiceOpen(false)}
                >
                  ✕
                </button>
              </div>
              <form className="srv-modal-body" onSubmit={handleAddServiceSubmit}>
                <div className="srv-field">
                  <label htmlFor="add-srv-title">Service Name *</label>
                  <input
                    id="add-srv-title"
                    required
                    value={serviceForm.title}
                    onChange={(e) => setServiceForm((p) => ({ ...p, title: e.target.value }))}
                    placeholder="e.g. Digital Marketing Strategy"
                  />
                </div>
                <div className="srv-form-2col">
                  <div className="srv-field">
                    <label htmlFor="add-srv-min">Starting Price *</label>
                    <input
                      id="add-srv-min"
                      required
                      value={serviceForm.priceMin}
                      onChange={(e) => setServiceForm((p) => ({ ...p, priceMin: e.target.value }))}
                      placeholder="₹2,999"
                    />
                  </div>
                  <div className="srv-field">
                    <label htmlFor="add-srv-max">End Price</label>
                    <input
                      id="add-srv-max"
                      value={serviceForm.priceMax}
                      onChange={(e) => setServiceForm((p) => ({ ...p, priceMax: e.target.value }))}
                      placeholder="₹9,999"
                    />
                  </div>
                </div>
                <div className="srv-form-2col">
                  <div className="srv-field">
                    <label htmlFor="add-srv-unit">Billing Unit</label>
                    <select
                      id="add-srv-unit"
                      value={serviceForm.priceUnit}
                      onChange={(e) => setServiceForm((p) => ({ ...p, priceUnit: e.target.value }))}
                    >
                      <option value="/Project">/Project</option>
                      <option value="/Month">/Month</option>
                      <option value="/Session">/Session</option>
                      <option value="/Hour">/Hour</option>
                    </select>
                  </div>
                  <div className="srv-field">
                    <label htmlFor="add-srv-days">Delivery Time</label>
                    <input
                      id="add-srv-days"
                      value={serviceForm.deliveryDays}
                      onChange={(e) => setServiceForm((p) => ({ ...p, deliveryDays: e.target.value }))}
                      placeholder="5–7 Days"
                    />
                  </div>
                </div>
                <div className="srv-field">
                  <label htmlFor="add-srv-demo">Service Demo Link (Optional)</label>
                  <input
                    id="add-srv-demo"
                    type="text"
                    value={serviceForm.demoUrl}
                    onChange={(e) => setServiceForm((p) => ({ ...p, demoUrl: e.target.value }))}
                    placeholder="https://youtube.com/... or portfolio/demo URL"
                  />
                </div>
                <div className="srv-field">
                  <label htmlFor="add-srv-desc">Description</label>
                  <textarea
                    id="add-srv-desc"
                    rows={3}
                    value={serviceForm.description}
                    onChange={(e) => setServiceForm((p) => ({ ...p, description: e.target.value }))}
                    placeholder="Describe what clients get in this service..."
                  />
                </div>
                <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                  <button type="button" className="srv-btn-outline" onClick={() => setAddServiceOpen(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="srv-btn-primary" disabled={addingService}>
                    {addingService
                      ? 'Saving...'
                      : editingServiceId
                      ? 'Save Changes'
                      : 'Publish Service'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* EDIT PROVIDER PROFILE MODAL (Brand Logo + Details) */}
        {editProfileOpen && (
          <div className="srv-modal-backdrop" onClick={() => setEditProfileOpen(false)}>
            <div className="srv-modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="srv-modal-head">
                <h3>Edit Provider Profile &amp; Brand Logo</h3>
                <button
                  type="button"
                  className="srv-link-btn"
                  style={{ color: '#FFFFFF', fontSize: 18 }}
                  onClick={() => setEditProfileOpen(false)}
                >
                  ✕
                </button>
              </div>
              <form className="srv-modal-body" onSubmit={handleSaveProfileSubmit}>
                <div className="srv-field">
                  <label>Brand Logo</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    {!!editProfileForm.avatarUrl && (
                      <img
                        src={editProfileForm.avatarUrl}
                        alt="Brand Logo"
                        style={{
                          width: 52,
                          height: 52,
                          borderRadius: 10,
                          objectFit: 'cover',
                          border: '1.5px solid #D8B4FE',
                        }}
                      />
                    )}
                    <label
                      htmlFor="edit-brand-logo-file"
                      className="srv-otp-trigger-btn"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}
                    >
                      <FiUpload size={13} />
                      <span>{uploadingEditLogo ? 'Uploading...' : 'Change Brand Logo'}</span>
                    </label>
                    <input
                      id="edit-brand-logo-file"
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setUploadingEditLogo(true);
                        try {
                          const url = await uploadSingleImage(file, 'services');
                          setEditProfileForm((p) => ({ ...p, avatarUrl: url }));
                          toast.success('Brand logo uploaded!');
                        } catch (err) {
                          toast.error(err.message || 'Logo upload failed');
                        } finally {
                          setUploadingEditLogo(false);
                          e.target.value = '';
                        }
                      }}
                    />
                  </div>
                </div>
                <div className="srv-form-2col">
                  <div className="srv-field">
                    <label>Business Name *</label>
                    <input
                      required
                      value={editProfileForm.businessName}
                      onChange={(e) => setEditProfileForm((p) => ({ ...p, businessName: e.target.value }))}
                    />
                  </div>
                  <div className="srv-field">
                    <label>Specialization *</label>
                    <input
                      required
                      value={editProfileForm.specialization}
                      onChange={(e) => setEditProfileForm((p) => ({ ...p, specialization: e.target.value }))}
                    />
                  </div>
                </div>
                <div className="srv-form-3col">
                  <div className="srv-field">
                    <label>City</label>
                    <input
                      value={editProfileForm.city}
                      onChange={(e) => setEditProfileForm((p) => ({ ...p, city: e.target.value }))}
                    />
                  </div>
                  <div className="srv-field">
                    <label>District</label>
                    <input
                      value={editProfileForm.district}
                      onChange={(e) => setEditProfileForm((p) => ({ ...p, district: e.target.value }))}
                    />
                  </div>
                  <div className="srv-field">
                    <label>Country</label>
                    <input
                      value={editProfileForm.country}
                      onChange={(e) => setEditProfileForm((p) => ({ ...p, country: e.target.value }))}
                    />
                  </div>
                </div>
                <div className="srv-form-2col">
                  <div className="srv-field">
                    <label>Working Since</label>
                    <select
                      value={editProfileForm.workingSince}
                      onChange={(e) => setEditProfileForm((p) => ({ ...p, workingSince: e.target.value }))}
                    >
                      <option value="">Select Year</option>
                      {(() => {
                        const curVal = String(editProfileForm.workingSince || '').trim();
                        const yrs =
                          curVal && !WORKING_SINCE_YEARS.includes(curVal)
                            ? [curVal, ...WORKING_SINCE_YEARS]
                            : WORKING_SINCE_YEARS;
                        return yrs.map((yr) => (
                          <option key={yr} value={yr}>
                            {yr}
                          </option>
                        ));
                      })()}
                    </select>
                  </div>
                  <div className="srv-field">
                    <label>Company Website</label>
                    <input
                      value={editProfileForm.websiteUrl}
                      onChange={(e) => setEditProfileForm((p) => ({ ...p, websiteUrl: e.target.value }))}
                      placeholder="https://..."
                    />
                  </div>
                </div>
                <div className="srv-form-2col">
                  <div className="srv-field">
                    <label>Phone</label>
                    <input
                      value={editProfileForm.phone}
                      onChange={(e) => setEditProfileForm((p) => ({ ...p, phone: e.target.value }))}
                    />
                  </div>
                  <div className="srv-field">
                    <label>Email</label>
                    <input
                      value={editProfileForm.email}
                      onChange={(e) => setEditProfileForm((p) => ({ ...p, email: e.target.value }))}
                    />
                  </div>
                </div>
                <div className="srv-field">
                  <label>About / Bio</label>
                  <textarea
                    rows={3}
                    value={editProfileForm.bio}
                    onChange={(e) => setEditProfileForm((p) => ({ ...p, bio: e.target.value }))}
                  />
                </div>
                <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                  <button type="button" className="srv-btn-outline" onClick={() => setEditProfileOpen(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="srv-btn-primary" disabled={savingProfile}>
                    {savingProfile ? 'Saving...' : 'Save Profile'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ADD PORTFOLIO ITEM MODAL (Category-wise Photos & Videos) */}
        {addPortfolioOpen && (
          <div className="srv-modal-backdrop" onClick={() => setAddPortfolioOpen(false)}>
            <div className="srv-modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="srv-modal-head">
                <h3>Add Portfolio Photo / Video</h3>
                <button
                  type="button"
                  className="srv-link-btn"
                  style={{ color: '#FFFFFF', fontSize: 18 }}
                  onClick={() => setAddPortfolioOpen(false)}
                >
                  ✕
                </button>
              </div>
              <form className="srv-modal-body" onSubmit={handleAddPortfolioSubmit}>
                <div className="srv-form-2col">
                  <div className="srv-field">
                    <label>Title *</label>
                    <input
                      required
                      value={portfolioForm.title}
                      onChange={(e) => setPortfolioForm((p) => ({ ...p, title: e.target.value }))}
                      placeholder="e.g. E-commerce Growth Campaign"
                    />
                  </div>
                  <div className="srv-field">
                    <label>Category *</label>
                    <select
                      value={portfolioForm.category}
                      onChange={(e) => setPortfolioForm((p) => ({ ...p, category: e.target.value }))}
                    >
                      {PORTFOLIO_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="srv-field">
                  <label>Media Type</label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {['photo', 'video'].map((t) => (
                      <button
                        key={t}
                        type="button"
                        className={`spp-filter-chip ${portfolioForm.mediaType === t ? 'active' : ''}`}
                        onClick={() => setPortfolioForm((p) => ({ ...p, mediaType: t }))}
                      >
                        {t === 'photo' ? '📷 Photo' : '🎬 Video'}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="srv-field">
                  <label>Upload {portfolioForm.mediaType === 'video' ? 'Video' : 'Photo'} or Paste URL *</label>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <label
                      htmlFor="portfolio-media-file"
                      className="srv-otp-trigger-btn"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}
                    >
                      <FiUpload size={13} />
                      <span>
                        {uploadingPortfolioMedia
                          ? 'Uploading...'
                          : portfolioForm.mediaType === 'video'
                          ? 'Upload Video'
                          : 'Upload Photo'}
                      </span>
                    </label>
                    <input
                      id="portfolio-media-file"
                      type="file"
                      accept={portfolioForm.mediaType === 'video' ? 'video/*' : 'image/*'}
                      style={{ display: 'none' }}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setUploadingPortfolioMedia(true);
                        try {
                          const url =
                            portfolioForm.mediaType === 'video'
                              ? await uploadSingleVideo(file, 'portfolio')
                              : await uploadSingleImage(file, 'portfolio');
                          setPortfolioForm((p) => ({ ...p, mediaUrl: url }));
                          toast.success('Media uploaded!');
                        } catch (err) {
                          toast.error(err.message || 'Upload failed');
                        } finally {
                          setUploadingPortfolioMedia(false);
                          e.target.value = '';
                        }
                      }}
                    />
                  </div>
                  <input
                    style={{ marginTop: 6 }}
                    value={portfolioForm.mediaUrl}
                    onChange={(e) => setPortfolioForm((p) => ({ ...p, mediaUrl: e.target.value }))}
                    placeholder={
                      portfolioForm.mediaType === 'video'
                        ? 'Or paste YouTube / video URL...'
                        : 'Or paste image URL...'
                    }
                  />
                </div>
                <div className="srv-field">
                  <label>Description</label>
                  <textarea
                    rows={2}
                    value={portfolioForm.description}
                    onChange={(e) => setPortfolioForm((p) => ({ ...p, description: e.target.value }))}
                    placeholder="Short note about this work..."
                  />
                </div>
                <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                  <button type="button" className="srv-btn-outline" onClick={() => setAddPortfolioOpen(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="srv-btn-primary" disabled={addingPortfolio}>
                    {addingPortfolio ? 'Adding...' : 'Add to Portfolio'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* PORTFOLIO PHOTO / VIDEO LIGHTBOX PREVIEW */}
        {previewItem && (
          <div className="srv-modal-backdrop" onClick={() => setPreviewItem(null)}>
            <div className="spp-lightbox-box" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="spp-lightbox-close"
                onClick={() => setPreviewItem(null)}
                aria-label="Close preview"
              >
                ✕
              </button>
              {previewItem.media_type === 'video' ? (
                getYouTubeEmbedUrl(previewItem.media_url) ? (
                  <iframe
                    src={getYouTubeEmbedUrl(previewItem.media_url)}
                    title={previewItem.title || 'Portfolio Video'}
                    style={{ width: '100%', height: '62vh', border: 'none', borderRadius: 8 }}
                    allowFullScreen
                  />
                ) : (
                  <video src={previewItem.media_url} controls autoPlay className="spp-lightbox-img" />
                )
              ) : (
                <img src={previewItem.media_url} alt={previewItem.title || 'Portfolio Preview'} className="spp-lightbox-img" />
              )}
              <div style={{ padding: '8px 6px 2px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <strong style={{ color: '#140744', fontSize: 14 }}>{previewItem.title || 'Work Sample'}</strong>
                  {!!previewItem.description && (
                    <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748B' }}>{previewItem.description}</p>
                  )}
                </div>
                <span className="spp-filter-chip active">{previewItem.category}</span>
              </div>
            </div>
          </div>
        )}

        <UserMobileBottomNav active="Services" />

        <ShareModal
          isOpen={shareModalOpen}
          onClose={() => setShareModalOpen(false)}
          currentUser={storedUser}
          shareEntity={
            provider
              ? {
                  kind: 'service',
                  sheetTitle: 'Share Service Profile',
                  badgeName: 'Shared Service',
                  entityId: provider.id || id,
                  title: `${provider.name || 'Service Provider'} (${provider.specialization || 'Service'})`,
                  path: `/services/${id}`,
                  url: window.location.href,
                  shareText: `Check out ${provider.name || 'this service provider'} (${provider.specialization || 'Services'}) on FORTAA`,
                  mediaUrl: provider.avatar_url || null,
                  mediaType: 'image',
                  authorName: provider.name || 'Service Provider',
                  authorAvatar: provider.avatar_url || null,
                  caption: provider.specialization || provider.city || 'Fortaa Services',
                }
              : null
          }
        />
      </div>
    </>
  );
}
