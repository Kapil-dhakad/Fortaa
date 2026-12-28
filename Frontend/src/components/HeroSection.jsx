import { Link } from 'react-router-dom';
import {
  FiTrendingUp,
  FiArrowRight,
  FiUserPlus,
  FiCheckCircle,
} from 'react-icons/fi';
import {
  FaRocket,
  FaBuilding,
  FaUsers,
  FaHandshake,
  FaTrophy,
} from 'react-icons/fa';
import heroLeaderNetwork from '../assets/landing/hero_leader_network.jpg';
import './HeroSection.css';

function formatStatCount(value, loading) {
  if (value === undefined || value === null) {
    return loading ? '...' : '0';
  }
  const num = Number(value) || 0;
  if (num >= 1000000) return `${(num / 1000000).toFixed(1).replace(/\.0$/, '')}M+`;
  if (num >= 1000) return `${(num / 1000).toFixed(1).replace(/\.0$/, '')}K+`;
  return String(num);
}

export default function HeroSection({ stats = null, loading = false }) {
  const statsList = [
    {
      Icon: FaBuilding,
      count: formatStatCount(stats?.companies, loading),
      label: 'Companies',
    },
    {
      Icon: FaUsers,
      count: formatStatCount(stats?.leaders, loading),
      label: 'Leaders',
    },
    {
      Icon: FaHandshake,
      count: formatStatCount(stats?.opportunities, loading),
      label: 'Opportunities',
    },
    {
      Icon: FaTrophy,
      count: formatStatCount(stats?.community, loading),
      label: 'Community Members',
    },
  ];

  const handleScrollExplore = (e) => {
    e.preventDefault();
    const target = document.getElementById('explore');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <section className="fl-hero-section" id="home">
      <div className="fl-hero-backdrop">
        <img
          src={heroLeaderNetwork}
          alt="Indian business leader pointing to network globe"
          className="fl-hero-bg-photo"
        />
        <div className="fl-hero-scrim" />

        <div className="fl-hero-container">
          <div className="fl-hero-left">
            <div className="fl-hero-pill">
              <FiTrendingUp size={15} />
              <span>India&apos;s Growing Business Networking Platform</span>
            </div>

            <h1 className="fl-hero-title">
              Discover Opportunities.
              <br />
              Build Connections.
              <span className="fl-hero-title-grad">Grow Your Business.</span>
            </h1>

            <p className="fl-hero-desc">
              Fortaa is a professional platform for direct selling, network marketing
              and business growth. Explore companies, find opportunities, connect with
              industry leaders and promote your business &mdash; all in one place!
            </p>

            <div className="fl-hero-cta-row">
              <a
                href="#explore"
                onClick={handleScrollExplore}
                className="fl-hero-btn-primary"
              >
                <FaRocket size={14} />
                <span>Explore Fortaa</span>
                <FiArrowRight size={15} />
              </a>
              <Link to="/signup" className="fl-hero-btn-secondary">
                <FiUserPlus size={15} />
                <span>Create Free Account</span>
              </Link>
            </div>

            <div className="fl-hero-trust-row">
              <span className="fl-trust-item">
                <FiCheckCircle size={15} color="#6D28D9" />
                <span>Free to Join</span>
              </span>
              <span className="fl-trust-item">
                <FiCheckCircle size={15} color="#6D28D9" />
                <span>Trusted Platform</span>
              </span>
              <span className="fl-trust-item">
                <FiCheckCircle size={15} color="#6D28D9" />
                <span>Growing Community</span>
              </span>
            </div>
          </div>

          <div className="fl-hero-right-script" aria-hidden="true">
            <span>Together</span>
            <span>We Grow</span>
            <span className="is-accent">Stronger!</span>
          </div>
        </div>
      </div>

      {/* Floating Stats Bar */}
      <div className="fl-stats-outer">
        <div className="fl-stats-card">
          {statsList.map(({ Icon, count, label }, idx) => (
            <div key={label} className={`fl-stat-cell ${idx > 0 ? 'has-sep' : ''}`}>
              <div className="fl-stat-icon-circle">
                <Icon size={24} />
              </div>
              <div className="fl-stat-meta">
                <strong className="fl-stat-value">{count}</strong>
                <span className="fl-stat-label">{label}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
