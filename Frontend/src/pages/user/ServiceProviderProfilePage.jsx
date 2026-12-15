import React, { useState, useEffect } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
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
  FiShield,
  FiPlus,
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
  createServiceOfferingApi,
} from '../../services/dashboard.service';
import { processWebPayment, parsePriceToInr, fetchPaymentCheckoutEnabled } from '../../services/payment.service';
import userAvatarImg from '../../assets/dashboard/user_avatar_rahul.png';
import './ServiceProviderProfilePage.css';
import './ServicesPage.css';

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

export default function ServiceProviderProfilePage() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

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
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('About');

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

  // Review Form State
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [previewImage, setPreviewImage] = useState(null);

  // Add Service Offering Modal State
  const [addServiceOpen, setAddServiceOpen] = useState(false);
  const [addingService, setAddingService] = useState(false);
  const [serviceForm, setServiceForm] = useState({
    title: '',
    price: '₹2,999',
    priceUnit: '/Project',
    deliveryDays: '5–7 Days',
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

  const handleShareProfile = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: provider?.name || 'Service Provider', url });
      } else {
        await navigator.clipboard.writeText(url);
        toast.success('Provider profile link copied!');
      }
    } catch {
      toast.success('Profile link ready!');
    }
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

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!reviewComment.trim()) {
      toast.error('Please enter a review message');
      return;
    }
    setSubmittingReview(true);
    try {
      const res = await addServiceReviewApi(provider.id, {
        userId: currentUserId,
        reviewerName: storedUser.name || 'Fortaa Member',
        reviewerAvatar: storedUser.avatarUrl || null,
        rating: reviewRating,
        comment: reviewComment.trim(),
      });
      setReviews((prev) => [res.review, ...prev]);
      setProvider((prev) =>
        prev ? { ...prev, reviews_count: res.reviews_count ?? Number(prev.reviews_count) + 1 } : prev
      );
      setReviewComment('');
      toast.success('Thank you for your review!');
    } catch (err) {
      toast.error(err.message || 'Could not post review');
    } finally {
      setSubmittingReview(false);
    }
  };

  const canManageProvider = Boolean(
    isUserAuthenticated &&
      (!provider?.user_id || Number(provider.user_id) === Number(currentUserId))
  );

  const handleAddServiceSubmit = async (e) => {
    e.preventDefault();
    if (!provider?.id || !serviceForm.title.trim() || !serviceForm.price.trim()) {
      toast.error('Please enter service title and price');
      return;
    }
    setAddingService(true);
    try {
      const created = await createServiceOfferingApi(provider.id, {
        title: serviceForm.title.trim(),
        price: serviceForm.price.trim(),
        priceUnit: serviceForm.priceUnit || '/Project',
        deliveryDays: serviceForm.deliveryDays || '5–7 Days',
        description: serviceForm.description.trim(),
        userId: currentUserId,
      });
      setServices((prev) => [...prev, created]);
      setAddServiceOpen(false);
      setServiceForm({
        title: '',
        price: '₹2,999',
        priceUnit: '/Project',
        deliveryDays: '5–7 Days',
        description: '',
      });
      toast.success(`Service "${created.title}" published! 🎉`);
    } catch (err) {
      toast.error(err.message || 'Failed to add service');
    } finally {
      setAddingService(false);
    }
  };

  const portfolioImages =
    Array.isArray(provider?.portfolio) && provider.portfolio.length > 0
      ? provider.portfolio
      : [];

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
                      src={provider?.avatar_url || userAvatarImg}
                      alt={provider?.name || 'Service Provider'}
                      className="spp-avatar-img"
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
                          <FiUsers size={14} color="#6220FE" />
                          <span>{formatCompactCount(provider?.followers_count ?? 0)} Followers</span>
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
                      <button
                        type="button"
                        className={`spp-btn-follow ${provider?.is_following ? 'following' : ''}`}
                        onClick={handleToggleFollow}
                      >
                        {provider?.is_following ? <FiUserCheck size={14} /> : <FiUserPlus size={14} />}
                        <span>{provider?.is_following ? 'Following' : 'Follow'}</span>
                      </button>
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
                  { id: 'Portfolio', label: 'Portfolio', Icon: FiImage },
                  {
                    id: 'Reviews',
                    label: `Reviews (${formatCompactCount(provider?.reviews_count || reviews.length)})`,
                    Icon: FiStar,
                  },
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
                const aboutCard = (
                  <div className="spp-panel-card">
                    <div className="spp-panel-title-wrap">
                      <div className="spp-panel-icon-badge">
                        <FiUser size={16} />
                      </div>
                      <h3 className="spp-panel-title">About {provider?.name || 'Provider'}</h3>
                    </div>
                    <p className="spp-sidebar-about-text">
                      {provider?.bio || 'No bio added yet.'}
                    </p>
                    <button
                      type="button"
                      className="spp-link-btn"
                      style={{ alignSelf: 'flex-start' }}
                      onClick={() => setActiveTab('About')}
                    >
                      Read More →
                    </button>
                  </div>
                );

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
                    </div>
                    <div className="spp-contact-row">
                      <FiMail size={14} color="#6220FE" />
                      <span>{provider?.email || 'Not provided'}</span>
                    </div>
                    <div className="spp-contact-row">
                      <FiMapPin size={14} color="#6220FE" />
                      <span>{provider?.location || 'Not provided'}</span>
                    </div>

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
                      <span>Trusted by {formatCompactCount(provider?.followers_count ?? 0)} Followers</span>
                    </div>

                    <div className="spp-rating-summary">
                      <div>
                        <div className="spp-big-rating">{provider?.rating ?? '0.0'}</div>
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
                            src={rev.reviewer_avatar || userAvatarImg}
                            alt={rev.reviewer_name}
                            className="spp-review-avatar"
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
                        <h2 className="spp-panel-title">Portfolio / Work Gallery</h2>
                      </div>
                      <button
                        type="button"
                        className="spp-link-btn"
                        onClick={() => setActiveTab('Portfolio')}
                      >
                        View All ➜
                      </button>
                    </div>
                    {portfolioImages.length === 0 ? (
                      <p style={{ margin: 0, fontSize: 13, color: '#64748B' }}>
                        No portfolio work uploaded yet.
                      </p>
                    ) : (
                      <div className="spp-portfolio-grid">
                        {portfolioImages.map((imgUrl, idx) => (
                          <button
                            key={idx}
                            type="button"
                            className="spp-portfolio-thumb-btn"
                            onClick={() => setPreviewImage(imgUrl)}
                          >
                            <img src={imgUrl} alt={`Work ${idx + 1}`} className="spp-portfolio-img" />
                          </button>
                        ))}
                      </div>
                    )}
                  </section>
                );

                if (activeTab === 'Services') {
                  return (
                    <>
                      <div className="spp-content-split">
                        <div className="spp-left-col">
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
                              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                {canManageProvider && (
                                  <button
                                    type="button"
                                    className="spp-book-btn"
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '7px 12px', marginTop: 0 }}
                                    onClick={() => setAddServiceOpen(true)}
                                  >
                                    <FiPlus size={14} />
                                    <span>Add Service</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="spp-link-btn"
                                  onClick={() => setActiveTab('Services')}
                                >
                                  View All Services →
                                </button>
                              </div>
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
                                      <h3 className="spp-offering-title">{srv.title}</h3>
                                      <p className="spp-offering-desc">{srv.description}</p>
                                      <div className="spp-offering-price">
                                        {srv.price} <span>{srv.price_unit || '/Project'}</span>
                                      </div>
                                      <button
                                        type="button"
                                        className="spp-book-btn"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setBookingService(srv);
                                        }}
                                      >
                                        Book Now ➜
                                      </button>
                                    </div>
                                  </div>
                                ))
                              )}
                            </div>
                          </section>
                        </div>

                        <aside className="spp-right-col">
                          {aboutCard}
                          {contactCard}
                        </aside>
                      </div>

                      {/* Balanced Bottom Row: Portfolio Gallery + Trusted Reviews */}
                      <div className="spp-bottom-split">
                        {portfolioCard}
                        {trustedCard}
                      </div>
                    </>
                  );
                }

                return (
                  <div className="spp-content-split">
                    <div className="spp-left-col">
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
                          <p style={{ margin: 0, fontSize: 13.5, lineHeight: 21, color: '#334155' }}>
                            {provider?.bio || 'No bio added yet.'}
                          </p>
                          <div className="spp-about-highlights">
                            <div className="spp-highlight-box">
                              <strong>Experience</strong>
                              <span>
                                {Number(provider?.experience_years) > 0
                                  ? `${provider.experience_years}+ Years Active`
                                  : 'Not specified'}
                              </span>
                            </div>
                            <div className="spp-highlight-box">
                              <strong>Location</strong>
                              <span>{provider?.location || 'Not specified'}</span>
                            </div>
                            <div className="spp-highlight-box">
                              <strong>Rating</strong>
                              <span>
                                {Number(provider?.rating || 0).toFixed(1)} ★ ({formatCompactCount(provider?.reviews_count || 0)} Reviews)
                              </span>
                            </div>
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
                              <h2 className="spp-panel-title">Client Reviews &amp; Ratings ({reviews.length})</h2>
                            </div>
                          </div>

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

                          <div className="spp-reviews-list">
                            {reviews.length === 0 ? (
                              <p style={{ margin: 0, fontSize: 13, color: '#64748B' }}>
                                No client reviews yet. Be the first to share your experience!
                              </p>
                            ) : (
                              reviews.map((rev) => (
                                <div key={rev.id} className="spp-review-card">
                                  <img
                                    src={rev.reviewer_avatar || userAvatarImg}
                                    alt={rev.reviewer_name}
                                    className="spp-review-avatar"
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

        {/* ADD SERVICE OFFERING MODAL */}
        {addServiceOpen && (
          <div className="srv-modal-backdrop" onClick={() => setAddServiceOpen(false)}>
            <div className="srv-modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="srv-modal-head">
                <h3>Add New Service</h3>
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
                  <label htmlFor="add-srv-title">Service Title *</label>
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
                    <label htmlFor="add-srv-price">Price *</label>
                    <input
                      id="add-srv-price"
                      required
                      value={serviceForm.price}
                      onChange={(e) => setServiceForm((p) => ({ ...p, price: e.target.value }))}
                      placeholder="₹2,999"
                    />
                  </div>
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
                    {addingService ? 'Publishing...' : 'Publish Service'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* PORTFOLIO LIGHTBOX PREVIEW */}
        {previewImage && (
          <div className="srv-modal-backdrop" onClick={() => setPreviewImage(null)}>
            <div className="spp-lightbox-box" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="spp-lightbox-close"
                onClick={() => setPreviewImage(null)}
                aria-label="Close preview"
              >
                ✕
              </button>
              <img src={previewImage} alt="Portfolio Preview" className="spp-lightbox-img" />
            </div>
          </div>
        )}

        <UserMobileBottomNav active="Services" />
      </div>
    </>
  );
}
