import { useNavigate } from 'react-router-dom';
import {
  FaInstagram,
  FaYoutube,
  FaLinkedinIn,
  FaTelegramPlane,
  FaFacebookF,
} from 'react-icons/fa';
import { FiMail, FiGlobe } from 'react-icons/fi';
import logoIcon from '../assets/figma/logo_icon_img.png';
import logoText from '../assets/figma/logo_text_img.png';
import './Footer.css';

const quickLinks = [
  { name: 'Home', href: '/', targetId: 'home' },
  { name: 'Companies', href: '#companies', targetId: 'companies' },
  { name: 'Opportunities', href: '#opportunities', targetId: 'opportunities' },
  { name: 'Leaders', href: '#leaders', targetId: 'leaders' },
  { name: 'Services', href: '/services', isRoute: true },
  { name: 'Promotions', href: '#promotions', targetId: 'promotions' },
  { name: 'About', href: '/about', isRoute: true },
  { name: 'FAQs', href: '/faq', isRoute: true },
];

const legalLinks = [
  { name: 'Terms & Conditions', href: '/terms' },
  { name: 'Privacy Policy', href: '/privacy-policy' },
  { name: 'Child Safety Standards', href: '/child-safety' },
  { name: 'Help Center', href: '/help-center' },
  { name: 'Disclaimer', href: '/disclaimer' },
  { name: 'Delete Account', href: '/delete-account' },
];

const socialIcons = [
  { icon: <FaYoutube size={15} />, label: 'YouTube', href: 'https://youtube.com' },
  { icon: <FaTelegramPlane size={14} />, label: 'Telegram', href: 'https://telegram.org' },
  { icon: <FaLinkedinIn size={14} />, label: 'LinkedIn', href: 'https://linkedin.com' },
  { icon: <FaInstagram size={14} />, label: 'Instagram', href: 'https://instagram.com' },
  { icon: <FaFacebookF size={14} />, label: 'Facebook', href: 'https://facebook.com' },
];

export default function Footer() {
  const navigate = useNavigate();

  const handleLinkClick = (e, link) => {
    e.preventDefault();
    if (link.isRoute) {
      navigate(link.href);
      return;
    }
    if (link.targetId === 'home') {
      if (window.location.pathname === '/') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        navigate('/');
      }
      return;
    }
    if (link.targetId) {
      const elem = document.getElementById(link.targetId);
      if (elem) {
        elem.scrollIntoView({ behavior: 'smooth', block: 'start' });
        window.history.pushState(null, '', `#${link.targetId}`);
        return;
      }
      navigate(`/${link.href}`);
      return;
    }
    navigate('/');
  };

  return (
    <footer className="fl-footer" id="footer">
      <div className="fl-footer-container">
        <div className="fl-footer-top-grid">
          {/* Col 1: Brand */}
          <div className="fl-footer-brand-col">
            <div className="fl-footer-logo-row" onClick={() => navigate('/')}>
              <img src={logoIcon} alt="Fortaa" className="fl-footer-logo-icon" />
              <div className="fl-footer-logo-meta">
                <img src={logoText} alt="FORTAA" className="fl-footer-logo-text" />
                <span className="fl-footer-tagline">Connect &bull; Grow &bull; Succeed</span>
              </div>
            </div>
          </div>

          {/* Col 2: Quick Links */}
          <div className="fl-footer-col">
            <h4 className="fl-footer-col-title">Quick Links</h4>
            <div className="fl-footer-quick-grid">
              {quickLinks.map((link) => (
                <a
                  key={link.name}
                  href={link.href}
                  onClick={(e) => handleLinkClick(e, link)}
                  className="fl-footer-link"
                >
                  {link.name}
                </a>
              ))}
            </div>
          </div>

          {/* Col 3: Get In Touch */}
          <div className="fl-footer-col">
            <h4 className="fl-footer-col-title">Get In Touch</h4>
            <div className="fl-footer-contact-list">
              <a href="mailto:support@fortaa.com" className="fl-footer-contact-item">
                <FiMail size={14} />
                <span>support@fortaa.com</span>
              </a>
              <a href="https://fortaa.com" className="fl-footer-contact-item">
                <FiGlobe size={14} />
                <span>www.fortaa.com</span>
              </a>
            </div>
          </div>

          {/* Col 4: Follow Us */}
          <div className="fl-footer-col">
            <h4 className="fl-footer-col-title">Follow Us</h4>
            <div className="fl-footer-socials">
              {socialIcons.map((s) => (
                <a
                  key={s.label}
                  href={s.href}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={s.label}
                  title={s.label}
                  className="fl-footer-social-btn"
                >
                  {s.icon}
                </a>
              ))}
            </div>
          </div>

          {/* Col 5: Script Motto */}
          <div className="fl-footer-motto-col">
            <span className="fl-footer-script">
              Together for a
              <br />
              Stronger Business Community
            </span>
          </div>
        </div>

        <div className="fl-footer-bottom">
          <span className="fl-footer-copy">&copy; 2026 Fortaa. All Rights Reserved.</span>
          <div className="fl-footer-legal-links">
            {legalLinks.map((item, idx) => (
              <span key={item.name} className="fl-footer-legal-item">
                {idx > 0 && <span className="fl-footer-sep">|</span>}
                <a
                  href={item.href}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(item.href);
                  }}
                >
                  {item.name}
                </a>
              </span>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
