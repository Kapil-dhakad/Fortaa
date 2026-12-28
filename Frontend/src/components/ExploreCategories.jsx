import { useNavigate } from 'react-router-dom';
import {
  FaBuilding,
  FaStar,
  FaBriefcase,
  FaCog,
  FaBullhorn,
  FaCalendarAlt,
  FaTrophy,
  FaComments,
} from 'react-icons/fa';
import { FiArrowRight } from 'react-icons/fi';
import './ExploreCategories.css';

const FEATURES = [
  {
    id: 'companies',
    title: 'Companies',
    desc: 'Discover top direct selling companies',
    cta: 'Explore',
    Icon: FaBuilding,
    tint: '#4F46E5',
    bg: 'linear-gradient(180deg, #F5F4FF 0%, #FFFFFF 100%)',
    iconBg: '#EDE9FE',
    targetId: 'companies',
    route: '/services',
  },
  {
    id: 'leaders',
    title: 'Leaders',
    desc: 'Connect with industry leaders',
    cta: 'View Leaders',
    Icon: FaStar,
    tint: '#16A34A',
    bg: 'linear-gradient(180deg, #F0FDF4 0%, #FFFFFF 100%)',
    iconBg: '#DCFCE7',
    targetId: 'leaders',
    route: '/leaders',
  },
  {
    id: 'opportunities',
    title: 'Opportunities',
    desc: 'Find business opportunities',
    cta: 'Explore',
    Icon: FaBriefcase,
    tint: '#EA580C',
    bg: 'linear-gradient(180deg, #FFF7ED 0%, #FFFFFF 100%)',
    iconBg: '#FFEDD5',
    targetId: 'opportunities',
    route: '/opportunities',
  },
  {
    id: 'services',
    title: 'Services',
    desc: 'Explore business services',
    cta: 'Discover',
    Icon: FaCog,
    tint: '#2563EB',
    bg: 'linear-gradient(180deg, #EFF6FF 0%, #FFFFFF 100%)',
    iconBg: '#DBEAFE',
    route: '/services',
  },
  {
    id: 'promotions',
    title: 'Promotions',
    desc: 'Promote your business for free',
    cta: 'Promote',
    Icon: FaBullhorn,
    tint: '#9333EA',
    bg: 'linear-gradient(180deg, #FAF5FF 0%, #FFFFFF 100%)',
    iconBg: '#F3E8FF',
    targetId: 'promotions',
    route: '/promotions',
  },
  {
    id: 'events',
    title: 'News & Events',
    desc: 'Stay updated with latest news',
    cta: 'Read More',
    Icon: FaCalendarAlt,
    tint: '#16A34A',
    bg: 'linear-gradient(180deg, #F0FDF4 0%, #FFFFFF 100%)',
    iconBg: '#DCFCE7',
    targetId: 'events',
    route: '/articles',
  },
  {
    id: 'stories',
    title: 'Success Stories',
    desc: 'Get inspired by real stories',
    cta: 'Read Stories',
    Icon: FaTrophy,
    tint: '#DB2777',
    bg: 'linear-gradient(180deg, #FDF2F8 0%, #FFFFFF 100%)',
    iconBg: '#FCE7F3',
    targetId: 'stories',
    route: '/success-stories',
  },
  {
    id: 'networking',
    title: 'Networking',
    desc: 'Follow & message professionals',
    cta: 'Connect',
    Icon: FaComments,
    tint: '#2563EB',
    bg: 'linear-gradient(180deg, #EFF6FF 0%, #FFFFFF 100%)',
    iconBg: '#DBEAFE',
    route: '/leaders',
  },
];

export default function ExploreCategories() {
  const navigate = useNavigate();

  const handleFeatureClick = (item) => {
    if (item.targetId) {
      const el = document.getElementById(item.targetId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }
    navigate(item.route || '/opportunities');
  };

  return (
    <section className="fl-features-section" id="explore">
      <div className="fl-features-container">
        <div className="fl-features-header">
          <h2 className="fl-features-title">Explore Fortaa&apos;s Powerful Features</h2>
          <p className="fl-features-subtitle">
            Everything you need to grow your business and network effectively
          </p>
        </div>

        <div className="fl-features-grid">
          {FEATURES.map((item) => {
            const IconComp = item.Icon;
            return (
              <div
                key={item.id}
                className="fl-feature-card"
                style={{ background: item.bg }}
                onClick={() => handleFeatureClick(item)}
              >
                <div
                  className="fl-feature-icon-wrap"
                  style={{ background: item.iconBg, color: item.tint }}
                >
                  <IconComp size={24} />
                </div>

                <h3 className="fl-feature-name">{item.title}</h3>
                <p className="fl-feature-desc">{item.desc}</p>

                <button
                  type="button"
                  className="fl-feature-cta"
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate(item.route);
                  }}
                >
                  <span>{item.cta}</span>
                  <FiArrowRight size={13} />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
