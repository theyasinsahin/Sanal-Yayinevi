import React, { useEffect, useState } from 'react';
import { MainLayout } from '../../components/Layout/MainLayout';
import HeroSection from '../../components/Landing/HeroSection';
import FeaturedBooks from '../../components/Landing/FeaturedBooks';
import CampaignShowcase from '../../components/Landing/CampaignShowcase';
import HowItWorks from '../../components/Landing/HowItWorks';
import TrustedPublishers from '../../components/Landing/TrustedPublishers';

const LandingPage = () => {
  const [search, setSearch] = useState('');
  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'Betik — Yaz, yayınla, okurla buluş';
    const metadata = { description: 'Betik’te yeni kitaplar keşfet, hikâyeni paylaş ve okurların desteğiyle basılı bir kitaba dönüştür.', 'og:title': 'Betik — Yaz, yayınla, okurla buluş', 'og:description': 'Hikâyenin ilk satırından kitaplığın rafına. Betik’te yaz, oku ve kitapların basılmasına destek ol.', 'og:type': 'website', 'twitter:card': 'summary_large_image' };
    const cleanup = Object.entries(metadata).map(([name, content]) => {
      const attribute = name.startsWith('og:') ? 'property' : 'name';
      const existing = document.head.querySelector(`meta[${attribute}="${name}"]`);
      const node = existing || document.createElement('meta');
      const previous = node.getAttribute('content');
      node.setAttribute(attribute, name); node.setAttribute('content', content);
      if (!existing) document.head.appendChild(node);
      return () => { if (!existing) node.remove(); else if (previous !== null) node.setAttribute('content', previous); };
    });
    return () => { document.title = previousTitle; cleanup.forEach(restore => restore()); };
  }, []);

  return (
    <MainLayout>
      <HeroSection search={search} onSearchChange={setSearch} />
      <FeaturedBooks search={search} onClearSearch={() => setSearch('')} />
      <HowItWorks />
      <CampaignShowcase />
      <TrustedPublishers />
    </MainLayout>
  );
};

export default LandingPage;
