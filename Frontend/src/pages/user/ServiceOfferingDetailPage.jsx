import React, { useState, useEffect } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  FiHome,
  FiCheck,
  FiClock,
  FiRefreshCw,
  FiMessageSquare,
  FiShare2,
  FiStar,
  FiUsers,
  FiArrowLeft,
  FiShield,
  FiPlayCircle,
  FiExternalLink,
} from 'react-icons/fi';
import UserHeader from '../../components/layout/UserHeader';
import UserSidebar from '../../components/layout/UserSidebar';
import UserMobileBottomNav from '../../components/layout/UserMobileBottomNav';
import AuthGateModal from '../../components/auth/AuthGateModal';
import { OfferingGraphic } from '../../components/services/OfferingGraphic';
import {
  fetchServiceProviderDetailApi,
  bookServiceOfferingApi,
} from '../../services/dashboard.service';
import { processWebPayment, parsePriceToInr, fetchPaymentCheckoutEnabled } from '../../services/payment.service';
import userAvatarImg from '../../assets/dashboard/user_avatar_rahul.png';
import './ServiceOfferingDetailPage.css';
import './ServicesPage.css';

function formatCompactCount(num) {
  const n = Number(num) || 0;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(n);
}

export default function ServiceOfferingDetailPage() {
  const { providerId, offeringId } = useParams();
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
  const [fetchedProvider, setFetchedProvider] = useState(null);
  const [fetchedServices, setFetchedServices] = useState([]);
  const [loading, setLoading] = useState(!location.state?.service);

  // Booking Modal State
  const [bookingOpen, setBookingOpen] = useState(false);
  const [bookingSubmitting, setBookingSubmitting] = useState(false);
  const [checkoutEnabled, setCheckoutEnabled] = useState(false);

  useEffect(() => {
    fetchPaymentCheckoutEnabled().then(setCheckoutEnabled);
  }, []);
  const [bookingForm, setBookingForm] = useState({
    customerName: storedUser.name || '',
    customerPhone: storedUser.mobileNumber || '',
    customerEmail: storedUser.email || '',
    preferredDate: '',
    notes: '',
  });

  useEffect(() => {
    let mounted = true;
    fetchServiceProviderDetailApi(providerId, currentUserId)
      .then((res) => {
        if (!mounted) return;
        setFetchedProvider(res.provider || null);
        setFetchedServices(Array.isArray(res.services) ? res.services : []);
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
  }, [providerId, offeringId, currentUserId]);

  const provider = fetchedProvider || location.state?.provider || null;
  const allServices =
    fetchedServices.length > 0
      ? fetchedServices
      : Array.isArray(location.state?.allServices)
        ? location.state.allServices
        : [];
  const service =
    allServices.find((item) => String(item.id) === String(offeringId)) ||
    (String(location.state?.service?.id) === String(offeringId) ? location.state?.service : null) ||
    allServices[0] ||
    null;

  const deliverables = Array.isArray(service?.deliverables) ? service.deliverables : [];

  const handleShareService = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: `${service?.title || 'Service'} — ${provider?.name || 'FORTAA'}`, url });
      } else {
        await navigator.clipboard.writeText(url);
        toast.success('Service link copied!');
      }
    } catch {
      toast.success('Service link ready!');
    }
  };

  const handleBookSubmit = async (e) => {
    e.preventDefault();
    if (!bookingForm.customerName.trim()) {
      toast.error('Please enter your name');
      return;
    }
    setBookingSubmitting(true);
    try {
      const priceLabel = `${service?.price || 'Contact for quote'} ${service?.price ? service?.price_unit || '/Project' : ''}`.trim();
      const payload = {
        providerId: provider?.id || Number(providerId),
        offeringId: service?.id || Number(offeringId),
        serviceTitle: service?.title || 'Service Booking',
        userId: currentUserId,
        quotedPrice: priceLabel,
        ...bookingForm,
        notes: bookingForm.notes.trim(),
      };

      const outcome = await processWebPayment({
        orderPayload: { entityType: 'service_booking', ...payload },
        onDirectFree: () => bookServiceOfferingApi(payload),
      });

      if (outcome.cancelled) {
        toast('Payment cancelled — booking was not placed.');
        return;
      }

      toast.success(
        outcome.mode === 'razorpay'
          ? `Payment successful! "${service?.title}" booked.`
          : `Booking requested for "${service?.title}"!`
      );
      setBookingOpen(false);
      setBookingForm((prev) => ({ ...prev, preferredDate: '', notes: '' }));
    } catch (err) {
      toast.error(err.message || 'Booking failed');
    } finally {
      setBookingSubmitting(false);
    }
  };

  const otherServices = allServices.filter((s) => String(s.id) !== String(service?.id || offeringId));

  return (
    <>
      {!isUserAuthenticated && <AuthGateModal type="profile" />}
      <div className={`sod-page-root ${!isUserAuthenticated ? 'auth-gated-blur' : ''}`}>
        <UserHeader
          user={storedUser}
          mobileMenuOpen={mobileMenuOpen}
          setMobileMenuOpen={setMobileMenuOpen}
        />

        <div className="sod-main-wrapper">
          <UserSidebar
            activeTab="Services"
            mobileMenuOpen={mobileMenuOpen}
            setMobileMenuOpen={setMobileMenuOpen}
          />

          <div className="sod-scroll-container">
            <div className="sod-body-wrapper">
              {/* HERO HEADER */}
              <section className="sod-hero-card">
                <div className="sod-hero-top-row">
                  <div className="sod-breadcrumb-row">
                    <button
                      type="button"
                      className="sod-breadcrumb-pill"
                      onClick={() => navigate('/services')}
                    >
                      <FiHome size={13} />
                      <span>Services</span>
                    </button>
                    <span className="sod-crumb-sep">›</span>
                    <button
                      type="button"
                      className="sod-breadcrumb-pill"
                      onClick={() => navigate(`/services/provider/${provider?.id || providerId}`)}
                    >
                      <FiArrowLeft size={12} />
                      <span>{provider?.name || 'Provider Profile'}</span>
                    </button>
                    <span className="sod-crumb-sep">›</span>
                    <span className="sod-crumb-current">{service?.title || 'Service Details'}</span>
                  </div>

                  <button type="button" className="sod-share-btn" onClick={handleShareService}>
                    <FiShare2 size={14} />
                    <span>Share</span>
                  </button>
                </div>

                <div className="sod-hero-content">
                  <div className="sod-hero-icon-tile">
                    <OfferingGraphic iconKey={service?.icon_key} title={service?.title} size={46} />
                  </div>

                  <div className="sod-hero-copy">
                    {!!service?.badge && <span className="sod-hero-badge">{service.badge}</span>}
                    <h1 className="sod-hero-title">
                      {service?.title || (loading ? 'Loading Service...' : 'Service Details')}
                    </h1>
                    {!!(service?.tagline || service?.description) && (
                      <p className="sod-hero-sub">{service.tagline || service.description}</p>
                    )}

                    <div className="sod-hero-meta-strip">
                      {!!service?.delivery_days && (
                        <span className="sod-meta-chip">
                          <FiClock size={13} />
                          <span>Delivery: {service.delivery_days}</span>
                        </span>
                      )}
                      {!!service?.revisions && (
                        <span className="sod-meta-chip">
                          <FiRefreshCw size={13} />
                          <span>{service.revisions}</span>
                        </span>
                      )}
                      <span className="sod-meta-chip">
                        <FiShield size={13} />
                        <span>FORTAA Service</span>
                      </span>
                    </div>
                  </div>

                  <div className="sod-hero-cta-box">
                    <div className="sod-hero-price-label">
                      {service?.price_min && service?.price_max ? 'Price Range' : 'Starting at'}
                    </div>
                    <div className="sod-hero-price-val">
                      {service?.price_min && service?.price_max
                        ? `${service.price_min} – ${service.price_max}`
                        : service?.price || 'Contact for quote'}{' '}
                      <span>{service?.price ? service?.price_unit || '/Project' : ''}</span>
                    </div>
                    <button type="button" className="sod-primary-btn" onClick={() => setBookingOpen(true)}>
                      Book Now ➜
                    </button>
                    {!!service?.demo_url && (
                      <a
                        href={service.demo_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="sod-outline-btn"
                        style={{
                          marginTop: 8,
                          textDecoration: 'none',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 6,
                          width: '100%',
                          boxSizing: 'border-box',
                        }}
                      >
                        <FiPlayCircle size={15} />
                        <span>View Service Demo</span>
                        <FiExternalLink size={12} />
                      </a>
                    )}
                  </div>
                </div>
              </section>

              {/* TWO COLUMN CONTENT */}
              <div className="sod-content-split">
                <main className="sod-left-col">
                  {/* OVERVIEW + DELIVERABLES */}
                  <section className="sod-panel-card">
                    <h2 className="sod-section-title">About This Service</h2>
                    <p className="sod-overview-text">
                      {service?.overview || service?.description || 'No description provided by the service provider yet.'}
                    </p>

                    {deliverables.length > 0 && (
                      <>
                        <h3 className="sod-sub-heading">Key Deliverables</h3>
                        <div className="sod-deliverables-grid">
                          {deliverables.map((item, idx) => (
                            <div key={idx} className="sod-deliverable-item">
                              <span className="sod-check-circle">
                                <FiCheck size={12} />
                              </span>
                              <span>{item}</span>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </section>
                </main>

                {/* RIGHT SIDEBAR */}
                <aside className="sod-right-col">
                  {/* SERVICE PRICING SUMMARY */}
                  <div className="sod-panel-card sod-summary-card">
                    <div className="sod-summary-top">
                      <span className="sod-summary-label">Service Price</span>
                      <span className="sod-summary-tier">{service?.title || 'Package'}</span>
                    </div>
                    <div className="sod-summary-price">
                      {service?.price_min && service?.price_max
                        ? `${service.price_min} – ${service.price_max}`
                        : service?.price || 'Contact for quote'}{' '}
                      <span>{service?.price ? service?.price_unit || '/Project' : ''}</span>
                    </div>
                    <div className="sod-summary-rows">
                      {!!service?.delivery_days && (
                        <div>
                          <FiClock size={14} color="#7000F8" />
                          <span>Turnaround: {service.delivery_days}</span>
                        </div>
                      )}
                      {!!service?.revisions && (
                        <div>
                          <FiRefreshCw size={14} color="#7000F8" />
                          <span>{service.revisions}</span>
                        </div>
                      )}
                      <div>
                        <FiShield size={14} color="#7000F8" />
                        <span>Direct Provider Inquiry</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="sod-primary-btn"
                      style={{ width: '100%' }}
                      onClick={() => setBookingOpen(true)}
                    >
                      Book This Service ➜
                    </button>
                    <button
                      type="button"
                      className="sod-outline-btn"
                      style={{ width: '100%' }}
                      onClick={() => {
                        const targetPid = provider?.id || providerId;
                        const q = new URLSearchParams({ view: 'chats', providerId: String(targetPid) });
                        if (service?.title) q.set('serviceTitle', service.title);
                        navigate(`/services?${q.toString()}`);
                      }}
                    >
                      <FiMessageSquare size={14} />
                      <span>Message Provider</span>
                    </button>
                  </div>

                  {/* PROVIDER MINI CARD */}
                  <div className="sod-panel-card">
                    <h3 className="sod-sidebar-title">Service Provider</h3>
                    <div className="sod-provider-mini">
                      <img
                        src={provider?.avatar_url || userAvatarImg}
                        alt={provider?.name || 'Provider'}
                        className="sod-provider-avatar"
                      />
                      <div style={{ minWidth: 0 }}>
                        <div className="sod-provider-name">{provider?.name || 'Verified Provider'}</div>
                        <div className="sod-provider-spec">{provider?.specialization || 'Specialist'}</div>
                        <div className="sod-provider-stats">
                          <FiStar size={12} color="#F59E0B" />
                          <span>{provider?.rating ?? '0.0'}</span>
                          <span>•</span>
                          <FiUsers size={12} color="#7000F8" />
                          <span>{formatCompactCount(provider?.followers_count ?? 0)}</span>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="sod-link-full-btn"
                      onClick={() => navigate(`/services/provider/${provider?.id || providerId}`)}
                    >
                      View Full Provider Profile →
                    </button>
                  </div>

                  {/* OTHER SERVICES BY THIS PROVIDER */}
                  {otherServices.length > 0 && (
                    <div className="sod-panel-card">
                      <h3 className="sod-sidebar-title">More Services by {provider?.name || 'Provider'}</h3>
                      <div className="sod-other-list">
                        {otherServices.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            className="sod-other-item"
                            onClick={() =>
                              navigate(`/services/offering/${provider?.id || providerId}/${item.id}`, {
                                state: { provider, service: item, allServices },
                              })
                            }
                          >
                            <span className="sod-other-icon">
                              <OfferingGraphic iconKey={item.icon_key} title={item.title} size={22} />
                            </span>
                            <span className="sod-other-text">
                              <strong>{item.title}</strong>
                              <small>
                                {item.price} {item.price_unit || '/Project'}
                              </small>
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </aside>
              </div>
            </div>
          </div>
        </div>

        {/* BOOK SERVICE MODAL */}
        {bookingOpen && (
          <div className="srv-modal-backdrop" onClick={() => setBookingOpen(false)}>
            <div className="srv-modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="srv-modal-head">
                <h3>Book: {service?.title}</h3>
                <button
                  type="button"
                  className="srv-link-btn"
                  style={{ color: '#FFFFFF', fontSize: 18 }}
                  onClick={() => setBookingOpen(false)}
                >
                  ✕
                </button>
              </div>
              <form className="srv-modal-body" onSubmit={handleBookSubmit}>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#7000F8' }}>
                  {provider?.name} • {selectedPkg.name} ({selectedPkg.price} {selectedPkg.unit})
                </div>
                <div className="srv-form-2col">
                  <div className="srv-field">
                    <label htmlFor="sod-bk-name">Your Name *</label>
                    <input
                      id="sod-bk-name"
                      required
                      value={bookingForm.customerName}
                      onChange={(e) => setBookingForm((p) => ({ ...p, customerName: e.target.value }))}
                    />
                  </div>
                  <div className="srv-field">
                    <label htmlFor="sod-bk-phone">Phone Number</label>
                    <input
                      id="sod-bk-phone"
                      value={bookingForm.customerPhone}
                      onChange={(e) => setBookingForm((p) => ({ ...p, customerPhone: e.target.value }))}
                      placeholder="+91 98..."
                    />
                  </div>
                </div>
                <div className="srv-form-2col">
                  <div className="srv-field">
                    <label htmlFor="sod-bk-email">Email</label>
                    <input
                      id="sod-bk-email"
                      type="email"
                      value={bookingForm.customerEmail}
                      onChange={(e) => setBookingForm((p) => ({ ...p, customerEmail: e.target.value }))}
                    />
                  </div>
                  <div className="srv-field">
                    <label htmlFor="sod-bk-date">Preferred Start Date</label>
                    <input
                      id="sod-bk-date"
                      placeholder="e.g. Tomorrow / 15 Dec"
                      value={bookingForm.preferredDate}
                      onChange={(e) => setBookingForm((p) => ({ ...p, preferredDate: e.target.value }))}
                    />
                  </div>
                </div>
                <div className="srv-field">
                  <label htmlFor="sod-bk-notes">Project Requirements</label>
                  <textarea
                    id="sod-bk-notes"
                    rows={3}
                    placeholder="Share your business goals or project brief..."
                    value={bookingForm.notes}
                    onChange={(e) => setBookingForm((p) => ({ ...p, notes: e.target.value }))}
                  />
                </div>
                <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                  <button type="button" className="srv-btn-outline" onClick={() => setBookingOpen(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="srv-btn-primary" disabled={bookingSubmitting}>
                    {bookingSubmitting
                      ? 'Processing...'
                      : checkoutEnabled && parsePriceToInr(selectedPkg?.price) > 0
                      ? `Pay ${selectedPkg.price} & Book`
                      : 'Confirm Booking'}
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
