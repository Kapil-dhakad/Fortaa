import { useNavigate } from 'react-router-dom';
import { FiArrowRight, FiCheckCircle } from 'react-icons/fi';
import { buildInitialsAvatarDataUri, handleAvatarImageError } from '../utils/avatarFallback';
import { navigateProtected } from '../utils/auth';
import './FeaturedCompanies.css';

export default function FeaturedCompanies({ companies = [], loading = false }) {
  const navigate = useNavigate();
  const visibleCompanies = Array.isArray(companies) ? companies.slice(0, 6) : [];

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
            onClick={() => navigateProtected(navigate, '/services')}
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
          <div className="fl-companies-grid">
            {visibleCompanies.map((company) => (
              <button
                key={company.id}
                type="button"
                className="fl-company-tile"
                onClick={() => navigateProtected(navigate, company.targetRoute || '/services')}
                title={company.name}
              >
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
                    <FiCheckCircle size={13} color="#6D28D9" className="fl-company-verified" />
                  </div>
                  <span className="fl-company-cat">
                    {company.category || company.location || 'Verified Partner'}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
