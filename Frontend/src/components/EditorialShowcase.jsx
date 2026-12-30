import { Link } from 'react-router-dom';
import { FiArrowRight, FiBookOpen, FiClock } from 'react-icons/fi';
import { EDITORIAL_ARTICLES } from '../data/resourcesData';
import './EditorialShowcase.css';

/**
 * Public editorial articles and business guides section rendered on the landing page
 * so visitors and search crawlers can access full industry articles without signing in.
 */
export default function EditorialShowcase() {
  const featured = EDITORIAL_ARTICLES.slice(0, 6);

  return (
    <section className="fl-editorial-section" id="articles" aria-label="Industry Articles and Guides">
      <div className="fl-editorial-container">
        <div className="fl-editorial-head">
          <div>
            <span className="fl-editorial-kicker">
              <FiBookOpen size={13} />
              <span>Fortaa Knowledge Hub</span>
            </span>
            <h2 className="fl-editorial-title">Industry Insights &amp; Business Guides</h2>
            <p className="fl-editorial-sub">
              Practical playbooks on direct-selling compliance, regional B2B networking, transparent service pricing, and sustainable growth.
            </p>
          </div>
          <div className="fl-editorial-head-actions">
            <Link to="/guides" className="fl-editorial-outline-btn">
              Business Guides
            </Link>
            <Link to="/articles" className="fl-editorial-primary-btn">
              <span>All {EDITORIAL_ARTICLES.length} Articles</span>
              <FiArrowRight size={14} />
            </Link>
          </div>
        </div>

        <div className="fl-editorial-grid">
          {featured.map((article) => (
            <article key={article.slug} className="fl-editorial-card">
              <div className="fl-editorial-card-top">
                <span className="fl-editorial-badge">{article.category}</span>
                <span className="fl-editorial-readtime">
                  <FiClock size={12} />
                  <span>{article.readTime}</span>
                </span>
              </div>
              <h3 className="fl-editorial-card-title">
                <Link to={`/articles/${article.slug}`}>{article.title}</Link>
              </h3>
              <p className="fl-editorial-card-summary">{article.summary}</p>
              <div className="fl-editorial-card-foot">
                <span className="fl-editorial-date">{article.date}</span>
                <Link to={`/articles/${article.slug}`} className="fl-editorial-read-link">
                  <span>Read Full Article</span>
                  <FiArrowRight size={13} />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
