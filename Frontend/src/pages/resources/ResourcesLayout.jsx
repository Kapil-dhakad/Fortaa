import { Link } from 'react-router-dom';
import Navbar from '../../components/Navbar';
import Footer from '../../components/Footer';
import './ArticlesHubPage.css';

const RESOURCE_TABS = [
  { key: 'articles', label: 'Articles & Insights', to: '/articles' },
  { key: 'guides', label: 'Business Guides', to: '/guides' },
  { key: 'stories', label: 'Success Stories', to: '/success-stories' },
  { key: 'events', label: 'Events & Workshops', to: '/events' },
  { key: 'faq', label: 'FAQs & Help Center', to: '/faq' },
];

/** Shared layout shell for public editorial, guide, and FAQ resource pages. */
export default function ResourcesLayout({ activeTab, pillText, title, subtitle, children }) {
  return (
    <div className="res-page-root">
      <Navbar />

      <section className="res-hero">
        <div className="res-hero-inner">
          <span className="res-pill">{pillText}</span>
          <h1 className="res-hero-title">{title}</h1>
          <p className="res-hero-sub">{subtitle}</p>
        </div>
      </section>

      <div className="res-tabs-bar-wrap">
        <nav className="res-tabs-bar" aria-label="Fortaa Knowledge Hub">
          {RESOURCE_TABS.map((tab) => (
            <Link
              key={tab.key}
              to={tab.to}
              className={`res-tab-link ${tab.key === activeTab ? 'active' : ''}`}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
      </div>

      <main className="res-main">{children}</main>

      <Footer />
    </div>
  );
}
