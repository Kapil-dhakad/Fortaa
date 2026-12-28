import { Link } from 'react-router-dom';
import { FaUsers } from 'react-icons/fa';
import { FiArrowRight } from 'react-icons/fi';
import './CTABanner.css';

export default function CTABanner() {
  return (
    <section className="fl-cta-banner-section" id="cta-banner">
      <div className="fl-cta-banner-inner">
        <div className="fl-cta-left">
          <div className="fl-cta-people-badge" aria-hidden="true">
            <FaUsers size={34} />
          </div>
          <div className="fl-cta-copy">
            <h2 className="fl-cta-title">Join the Fortaa Community Today!</h2>
            <p className="fl-cta-sub">
              Be a part of the largest business networking platform in India.
            </p>
          </div>
        </div>

        <Link to="/signup" className="fl-cta-action-btn">
          <span>Create Free Account</span>
          <FiArrowRight size={15} />
        </Link>
      </div>
    </section>
  );
}
