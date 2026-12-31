import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../../components/Navbar';
import HeroSection from '../../components/HeroSection';
import ExploreCategories from '../../components/ExploreCategories';
import FeaturedCompanies from '../../components/FeaturedCompanies';
import BusinessOpportunity from '../../components/BusinessOpportunity';
import LatestNews from '../../components/LatestNews';
import EditorialShowcase from '../../components/EditorialShowcase';
import CTABanner from '../../components/CTABanner';
import Footer from '../../components/Footer';
import LandingDirectoryModal from '../../components/LandingDirectoryModal';
import { fetchLandingOverviewApi } from '../../services/dashboard.service';

export default function LandingPage() {
  const navigate = useNavigate();
  const [landingData, setLandingData] = useState(null);
  const [loadingLanding, setLoadingLanding] = useState(true);
  const [directoryModal, setDirectoryModal] = useState({ isOpen: false, type: 'companies' });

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

  const openDirectory = (type) => {
    setDirectoryModal({ isOpen: true, type });
  };

  const directoryItemsMap = {
    companies: landingData?.companies || [],
    leaders: landingData?.leaders || [],
    opportunities: landingData?.opportunities || [],
    services: landingData?.services || [],
    events: landingData?.events || [],
    stories: landingData?.stories || [],
  };

  return (
    <>
      <Navbar />
      <main>
        <HeroSection stats={landingData?.stats} loading={loadingLanding} />
        <ExploreCategories onOpenDirectory={openDirectory} />
        <FeaturedCompanies
          companies={landingData?.companies}
          loading={loadingLanding}
          onOpenDirectory={openDirectory}
        />
        <BusinessOpportunity
          opportunities={landingData?.opportunities}
          leaders={landingData?.leaders}
          loading={loadingLanding}
          onOpenDirectory={openDirectory}
        />
        <LatestNews
          stories={landingData?.stories}
          events={landingData?.events}
          loading={loadingLanding}
          onOpenDirectory={openDirectory}
        />
        <EditorialShowcase blogs={landingData?.blogs} loading={loadingLanding} />
        <CTABanner />
      </main>
      <Footer />

      <LandingDirectoryModal
        isOpen={directoryModal.isOpen}
        type={directoryModal.type}
        items={directoryItemsMap[directoryModal.type] || []}
        onClose={() => setDirectoryModal((prev) => ({ ...prev, isOpen: false }))}
      />
    </>
  );
}
