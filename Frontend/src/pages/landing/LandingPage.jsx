import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../../components/Navbar';
import HeroSection from '../../components/HeroSection';
import ExploreCategories from '../../components/ExploreCategories';
import FeaturedCompanies from '../../components/FeaturedCompanies';
import BusinessOpportunity from '../../components/BusinessOpportunity';
import LatestNews from '../../components/LatestNews';
import CTABanner from '../../components/CTABanner';
import Newsletter from '../../components/Newsletter';
import Footer from '../../components/Footer';
import { fetchLandingOverviewApi } from '../../services/dashboard.service';

export default function LandingPage() {
  const navigate = useNavigate();
  const [landingData, setLandingData] = useState(null);
  const [loadingLanding, setLoadingLanding] = useState(true);

  // If already logged in, redirect to Dashboard automatically so user is never logged out unexpectedly
  useEffect(() => {
    try {
      const user = JSON.parse(localStorage.getItem('fortaa_user') || 'null');
      if (user && (user.id || user.email)) {
        navigate('/dashboard', { replace: true });
      }
    } catch {
      // not logged in
    }
  }, [navigate]);

  useEffect(() => {
    let active = true;
    fetchLandingOverviewApi()
      .then((res) => {
        if (active && res) setLandingData(res);
      })
      .finally(() => {
        if (active) setLoadingLanding(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <>
      <Navbar />
      <main>
        <HeroSection stats={landingData?.stats} loading={loadingLanding} />
        <ExploreCategories />
        <FeaturedCompanies companies={landingData?.companies} loading={loadingLanding} />
        <BusinessOpportunity
          opportunities={landingData?.opportunities}
          leaders={landingData?.leaders}
          services={landingData?.services}
          loading={loadingLanding}
        />
        <LatestNews
          stories={landingData?.stories}
          events={landingData?.events}
          loading={loadingLanding}
        />
        <CTABanner />
        <Newsletter />
      </main>
      <Footer />
    </>
  );
}
