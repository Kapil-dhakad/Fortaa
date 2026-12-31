import { useNavigate } from 'react-router-dom';
import { FiArrowRight, FiCheckCircle, FiMapPin } from 'react-icons/fi';
import { FaStar } from 'react-icons/fa';
import { buildInitialsAvatarDataUri, handleAvatarImageError } from '../utils/avatarFallback';
import './FeaturedCompanies.css';

export default function FeaturedCompanies({ companies = [], loading = false, onOpenDirectory }) {
  const navigate = useNavigate();
  const visibleCompanies = Array.isArray(companies) ? companies.slice(0, 12) : [];
  const shouldMarquee = visibleCompanies.length >= 3;
  const marqueeList = shouldMarquee ? [...visibleCompanies, ...visibleCompanies] : visibleCompanies;

  const handleOpenCompaniesList = () => {
    if (onOpenDirectory) {
      onOpenDirectory('companies');
      return;
    }
    navigate('/services');
  };

  return (
    <section className="fl-companies-section" id="companies">
      <div className="fl-companies-container">
        <div className="fl-companies-header">
          <div>
            <h2 className="fl-companies-title">Featured Companies</h2>
            <p className="fl-companies-subtitle">
              Explore trusted and leading direct selling companies &amp; business brands
            </p>
          </div>

          <button
            type="button"
            className="fl-companies-view-all"
            onClick={handleOpenCompaniesList}
          >
            <span>View All Companies</span>
            <FiArrowRight size={15} />
          </button>
        </div>

        {loading && visibleCompanies.length === 0 ? (
          <div className="fl-companies-empty">Loading featured companies...</div>
        ) : visibleCompanies.length === 0 ? (
          <div className="fl-companies-empty">
            <span>No featured companies listed yet. Register your business to appear here.</span>
            <button
              type="button"
              className="fl-companies-register-btn"
              onClick={() => navigate('/signup')}
            >
              Register Business <FiArrowRight size={14} />
            </button>
          </div>
        ) : (
          <div className={`fl-companies-viewport ${shouldMarquee ? 'is-marquee' : ''}`}>
            <div className={`fl-companies-track ${shouldMarquee ? 'animate' : ''}`}>
              {marqueeList.map((company, idx) => (
                <button
                  key={`${company.id}-${idx}`}
                  type="button"
                  className="fl-company-card"
                  onClick={handleOpenCompaniesList}
                  title={company.name}
                >
                  <div className="fl-company-card-top">
                    <div className="fl-company-logo-box">
                      <img
                        src={company.avatarUrl || buildInitialsAvatarDataUri(company.name)}
                        alt={company.name}
                        referrerPolicy="no-referrer"
                        onError={(e) => handleAvatarImageError(e, company.name)}
                      />
                    </div>
                    <div className="fl-company-meta">
                      <div className="fl-company-name">
                        <span className="fl-company-name-text">{company.name}</span>
                        <FiCheckCircle size={14} color="#6D28D9" className="fl-company-verified" />
                      </div>
                      <span className="fl-company-cat">
                        {company.category || 'Verified Partner'}
                      </span>
                    </div>
                    {company.badge && (
                      <span className="fl-company-pill-badge">{company.badge}</span>
                    )}
                  </div>

                  <p className="fl-company-desc">
                    {company.description ||
                      `${company.specialization || company.category || 'Trusted business'} operating on Fortaa.`}
                  </p>

                  <div className="fl-company-card-foot">
                    <span className="fl-company-loc">
                      <FiMapPin size={12} /> {company.location || 'India'}
                    </span>
                    <span className="fl-company-foot-right">
                      {company.rating && Number(company.rating) > 0 ? (
                        <span className="fl-company-rating">
                          <FaStar size={11} color="#F59E0B" /> {company.rating}
                        </span>
                      ) : null}
                      <span className="fl-company-cta">
                        View <FiArrowRight size={12} />
                      </span>
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
