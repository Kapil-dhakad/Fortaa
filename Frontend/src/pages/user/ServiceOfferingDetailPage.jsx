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
  FiChevronDown,
  FiChevronUp,
  FiArrowLeft,
  FiShield,
} from 'react-icons/fi';
import UserHeader from '../../components/layout/UserHeader';
import UserSidebar from '../../components/layout/UserSidebar';
import UserMobileBottomNav from '../../components/layout/UserMobileBottomNav';
import AuthGateModal from '../../components/auth/AuthGateModal';
import { OfferingGraphic } from '../../components/services/OfferingGraphic';
import { getServiceDetailSpec } from '../../components/services/serviceOfferingSpecs';
import {
  fetchServiceProviderDetailApi,
  bookServiceOfferingApi,
} from '../../services/dashboard.service';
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

  const [selectedPkgId, setSelectedPkgId] = useState('starter');
  const [openFaqIdx, setOpenFaqIdx] = useState(0);

  // Booking Modal State
  const [bookingOpen, setBookingOpen] = useState(false);
  const [bookingSubmitting, setBookingSubmitting] = useState(false);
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

  const spec = getServiceDetailSpec(service);
  const selectedPkg = spec.packages.find((p) => p.id === selectedPkgId) || spec.packages[0];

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
      const packageNote = `[Package: ${selectedPkg.name} • ${selectedPkg.price} ${selectedPkg.unit}]`;
      const combinedNotes = bookingForm.notes.trim()
        ? `${packageNote} ${bookingForm.notes.trim()}`
        : packageNote;
      await bookServiceOfferingApi({
        providerId: provider?.id || Number(providerId),
        offeringId: service?.id || Number(offeringId),
        serviceTitle: service?.title || 'Service Booking',
        userId: currentUserId,
        packageTier: selectedPkg.name,
        quotedPrice: `${selectedPkg.price} ${selectedPkg.unit}`,
        ...bookingForm,
        notes: combinedNotes,
      });
      toast.success(`Booking requested for "${service?.title}" (${selectedPkg.name})!`);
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
                    <span className="sod-hero-badge">{spec.badge}</span>
                    <h1 className="sod-hero-title">
                      {service?.title || (loading ? 'Loading Service...' : 'Service Details')}
                    </h1>
                    <p className="sod-hero-sub">{spec.tagline}</p>

                    <div className="sod-hero-meta-strip">
                      <span className="sod-meta-chip">
                        <FiClock size={13} />
                        <span>Delivery: {spec.deliveryDays}</span>
                      </span>
                      <span className="sod-meta-chip">
                        <FiRefreshCw size={13} />
                        <span>{spec.revisions}</span>
                      </span>
                      <span className="sod-meta-chip">
                        <FiShield size={13} />
                        <span>FORTAA Verified Service</span>
                      </span>
                    </div>
                  </div>

                  <div className="sod-hero-cta-box">
                    <div className="sod-hero-price-label">Starting at</div>
                    <div className="sod-hero-price-val">
                      {service?.price || 'Contact for quote'}{' '}
                      <span>{service?.price ? service?.price_unit || '/Project' : ''}</span>
                    </div>
                    <button type="button" className="sod-primary-btn" onClick={() => setBookingOpen(true)}>
                      Book Now ➜
                    </button>
                  </div>
                </div>
              </section>

              {/* TWO COLUMN CONTENT */}
              <div className="sod-content-split">
                <main className="sod-left-col">
                  {/* OVERVIEW + DELIVERABLES */}
                  <section className="sod-panel-card">
                    <h2 className="sod-section-title">About This Service</h2>
                    <p className="sod-overview-text">{spec.overview}</p>

                    <h3 className="sod-sub-heading">What You Will Receive (Key Deliverables)</h3>
                    <div className="sod-deliverables-grid">
                      {spec.deliverables.map((item, idx) => (
                        <div key={idx} className="sod-deliverable-item">
                          <span className="sod-check-circle">
                            <FiCheck size={12} />
                          </span>
                          <span>{item}</span>
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* PACKAGES / PRICING TIERS */}
                  <section className="sod-panel-card">
                    <div className="sod-panel-head">
                      <div>
                        <h2 className="sod-section-title">Choose Your Package</h2>
                        <p className="sod-section-sub">Select a plan tailored to your project stage</p>
                      </div>
                    </div>

                    <div className="sod-packages-grid">
                      {spec.packages.map((pkg) => {
                        const isSelected = pkg.id === selectedPkgId;
                        return (
                          <div
                            key={pkg.id}
                            className={`sod-package-card ${isSelected ? 'selected' : ''}`}
                            onClick={() => setSelectedPkgId(pkg.id)}
                          >
                            {pkg.popular && <span className="sod-popular-tag">Most Popular</span>}
                            <div className="sod-pkg-name">{pkg.name}</div>
                            <div className="sod-pkg-price">
                              {pkg.price} <span>{pkg.unit}</span>
                            </div>
                            <div className="sod-pkg-meta">
                              <span>{pkg.delivery}</span> • <span>{pkg.revisions}</span>
                            </div>
                            <ul className="sod-pkg-list">
                              {pkg.highlights.map((hl, i) => (
                                <li key={i}>
                                  <FiCheck size={13} color="#7000F8" />
                                  <span>{hl}</span>
                                </li>
                              ))}
                            </ul>
                            <button
                              type="button"
                              className={`sod-pkg-select-btn ${isSelected ? 'active' : ''}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedPkgId(pkg.id);
                                setBookingOpen(true);
                              }}
                            >
                              {isSelected ? 'Book Selected Plan ➜' : 'Select & Book ➜'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </section>

                  {/* 4-STEP PROCESS TIMELINE */}
                  <section className="sod-panel-card">
                    <h2 className="sod-section-title">Execution Process &amp; Workflow</h2>
                    <div className="sod-steps-grid">
                      {spec.steps.map((st, idx) => (
                        <div key={idx} className="sod-step-card">
                          <div className="sod-step-num">0{idx + 1}</div>
                          <h3 className="sod-step-title">{st.title}</h3>
                          <p className="sod-step-desc">{st.desc}</p>
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* FAQ ACCORDION */}
                  <section className="sod-panel-card">
                    <h2 className="sod-section-title">Frequently Asked Questions</h2>
                    <div className="sod-faq-list">
                      {spec.faqs.map((faq, idx) => {
                        const isOpen = openFaqIdx === idx;
                        return (
                          <div key={idx} className="sod-faq-item">
                            <button
                              type="button"
                              className="sod-faq-q"
                              onClick={() => setOpenFaqIdx(isOpen ? -1 : idx)}
                            >
                              <span>{faq.q}</span>
                              {isOpen ? <FiChevronUp size={16} /> : <FiChevronDown size={16} />}
                            </button>
                            {isOpen && <div className="sod-faq-a">{faq.a}</div>}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                </main>

                {/* RIGHT SIDEBAR */}
                <aside className="sod-right-col">
                  {/* STICKY PACKAGE SUMMARY */}
                  <div className="sod-panel-card sod-summary-card">
                    <div className="sod-summary-top">
                      <span className="sod-summary-label">Selected Plan</span>
                      <span className="sod-summary-tier">{selectedPkg.name}</span>
                    </div>
                    <div className="sod-summary-price">
                      {selectedPkg.price} <span>{selectedPkg.unit}</span>
                    </div>
                    <div className="sod-summary-rows">
                      <div>
                        <FiClock size={14} color="#7000F8" />
                        <span>Turnaround: {selectedPkg.delivery}</span>
                      </div>
                      <div>
                        <FiRefreshCw size={14} color="#7000F8" />
                        <span>{selectedPkg.revisions}</span>
                      </div>
                      <div>
                        <FiShield size={14} color="#7000F8" />
                        <span>Direct FORTAA Provider Support</span>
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
                    {bookingSubmitting ? 'Confirming...' : 'Confirm Booking'}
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
