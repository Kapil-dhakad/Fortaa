import { useNavigate } from 'react-router-dom';
import {
  FaBuilding,
  FaStar,
  FaBriefcase,
  FaCog,
  FaBullhorn,
  FaCalendarAlt,
  FaTrophy,
  FaNewspaper,
} from 'react-icons/fa';
import { FiArrowRight } from 'react-icons/fi';
import { navigateProtected } from '../utils/auth';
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
    directoryType: 'companies',
  },
  {
    id: 'leaders',
    title: 'Leaders & Network',
    desc: 'Follow & connect with top leaders',
    cta: 'View Leaders',
    Icon: FaStar,
    tint: '#16A34A',
    bg: 'linear-gradient(180deg, #F0FDF4 0%, #FFFFFF 100%)',
    iconBg: '#DCFCE7',
    directoryType: 'leaders',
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
    directoryType: 'opportunities',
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
    directoryType: 'services',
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
    route: '/promotions',
  },
  {
    id: 'news',
    title: 'News & Blogs',
    desc: 'Read latest insights & updates',
    cta: 'Read Blogs',
    Icon: FaNewspaper,
    tint: '#0284C7',
    bg: 'linear-gradient(180deg, #F0F9FF 0%, #FFFFFF 100%)',
    iconBg: '#E0F2FE',
    scrollToId: 'blogs',
  },
  {
    id: 'events',
    title: 'Events',
    desc: 'Join upcoming workshops & meets',
    cta: 'View Events',
    Icon: FaCalendarAlt,
    tint: '#16A34A',
    bg: 'linear-gradient(180deg, #F0FDF4 0%, #FFFFFF 100%)',
    iconBg: '#DCFCE7',
    directoryType: 'events',
  },
  {
    id: 'stories',
    title: 'Success Stories',
    desc: 'Explore real leader achievements',
    cta: 'View Stories',
    Icon: FaTrophy,
    tint: '#DB2777',
    bg: 'linear-gradient(180deg, #FDF2F8 0%, #FFFFFF 100%)',
    iconBg: '#FCE7F3',
    directoryType: 'stories',
  },
];

export default function ExploreCategories({ onOpenDirectory }) {
  const navigate = useNavigate();

  const handleFeatureNav = (item) => {
    if (item.directoryType && onOpenDirectory) {
      onOpenDirectory(item.directoryType);
      return;
    }
    if (item.scrollToId) {
      const el = document.getElementById(item.scrollToId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      navigate('/articles');
      return;
    }
    const target = item.route || '/opportunities';
    navigateProtected(navigate, target);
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
                onClick={() => handleFeatureNav(item)}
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
                    handleFeatureNav(item);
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
