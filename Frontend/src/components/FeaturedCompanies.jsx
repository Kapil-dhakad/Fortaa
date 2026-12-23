import { useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import iconNetwork from '../assets/figma/icon_network.png';
import iconRightArrow from '../assets/figma/icon_right_arrow.png';
import { buildInitialsAvatarDataUri, handleAvatarImageError } from '../utils/avatarFallback';
import './FeaturedCompanies.css';

export default function FeaturedCompanies({ companies = [], loading = false }) {
  const navigate = useNavigate();
  const scrollContainerRef = useRef(null);

  const handleScroll = (direction) => {
    if (scrollContainerRef.current) {
      const scrollAmount = direction === 'left' ? -350 : 350;
      scrollContainerRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  const handleViewAll = () => {
    navigate('/services');
  };

  return (
    <section className="figma-featured-companies-sec" id="companies">
      <div className="figma-fc-frame48">
        {/* Header Row */}
        <div className="figma-fc-header">
          <div className="figma-fc-header-left">
            <div className="figma-fc-tag">
              <img src={iconNetwork} alt="" className="figma-fc-tag-icon" />
              <span>EXPLORE FORTAA</span>
            </div>
            <h2 className="figma-fc-title">Discover Featured Companies</h2>
            <p className="figma-fc-subtitle">
              Explore registered businesses and service brands gaining visibility across Fortaa.
            </p>
          </div>

          <div className="figma-fc-header-right">
            <div className="figma-fc-nav-controls">
              <button
                type="button"
                className="figma-fc-scroll-btn"
                aria-label="Scroll left"
                onClick={() => handleScroll('left')}
                title="Previous companies"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#5A2CE4" strokeWidth="2.5">
                  <path d="M15 18l-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              <button
                type="button"
                className="figma-fc-scroll-btn"
                aria-label="Scroll right"
                onClick={() => handleScroll('right')}
                title="Next companies"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#5A2CE4" strokeWidth="2.5">
                  <path d="M9 18l6-6-6-6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>

            <button
              type="button"
              onClick={handleViewAll}
              className="figma-fc-view-all"
            >
              <span>View All Services</span>
              <svg width="18" height="16" viewBox="0 0 24 24" fill="none" stroke="#750292" strokeWidth="2.2">
                <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
        </div>

        {/* Scrollable Cards Row */}
        <div className="figma-fc-cards-wrapper">
          <div className="figma-fc-cards-row" ref={scrollContainerRef}>
            {loading && companies.length === 0 ? (
              <div className="figma-fc-card" style={{ justifyContent: 'center', minWidth: 280 }}>
                <span style={{ color: '#64748B', fontSize: 13, fontWeight: 600 }}>
                  Loading registered companies...
                </span>
              </div>
            ) : companies.length === 0 ? (
              <div className="figma-fc-card" style={{ justifyContent: 'space-between', minWidth: 340, padding: 18 }}>
                <div>
                  <h3 className="figma-fc-company-name" style={{ marginBottom: 6 }}>No Companies Listed Yet</h3>
                  <p style={{ margin: 0, fontSize: 12.5, color: '#64748B' }}>
                    Register your business profile on FORTAA to be featured here.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/signup')}
                  className="figma-fc-btn-view"
                >
                  <span>Register Business</span>
                  <img src={iconRightArrow} alt="" />
                </button>
              </div>
            ) : (
              companies.map((c, idx) => (
                <div key={c.id} className="figma-fc-card">
                  {/* Left side: Logo + Decorative Soft Shape */}
                  <div className="figma-fc-card-left">
                    <div className="figma-fc-logo-wrap">
                      <img
                        src={c.avatarUrl || buildInitialsAvatarDataUri(c.name)}
                        alt={c.name}
                        referrerPolicy="no-referrer"
                        onError={(e) => handleAvatarImageError(e, c.name)}
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover',
                          borderRadius: 12,
                        }}
                      />
                    </div>

                    {idx % 2 === 0 ? (
                      <div className="figma-fc-ellipse-shape" />
                    ) : (
                      <div className="figma-fc-polygon-shape">
                        <svg width="86" height="82" viewBox="0 0 113 111" fill="none">
                          <path
                            d="M50.2 6.8C54.5 -0.2 64.7 -0.2 69.0 6.8L108.8 71.8C113.3 79.1 108.0 88.5 99.4 88.5H19.8C11.2 88.5 5.9 79.1 10.4 71.8L50.2 6.8Z"
                            fill="#EFEEFD"
                            transform="rotate(165 56.5 55.5)"
                          />
                          <circle cx="45" cy="48" r="3.5" fill="#D5D4F7" />
                          <circle cx="68" cy="48" r="3.5" fill="#D5D4F7" />
                          <circle cx="56" cy="67" r="3.5" fill="#D5D4F7" />
                        </svg>
                      </div>
                    )}
                  </div>

                  {/* Right side: Badge + Name + Rating/Category + View Button */}
                  <div className="figma-fc-card-right">
                    <span className={`figma-fc-badge ${idx % 2 === 0 ? 'badge-solid' : 'badge-grad'}`}>
                      {c.badge || 'Verified'}
                    </span>

                    <h3 className="figma-fc-company-name" title={c.name}>{c.name}</h3>

                    <div className="figma-fc-rating-row">
                      <span className="figma-fc-star">★</span>
                      <span className="figma-fc-rating-text">
                        {c.reviewsCount > 0
                          ? `${c.rating} (${c.reviewsCount} reviews)`
                          : c.category || c.location}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => navigate(c.targetRoute || '/services')}
                      className="figma-fc-btn-view"
                    >
                      <span>View Company</span>
                      <img src={iconRightArrow} alt="" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
