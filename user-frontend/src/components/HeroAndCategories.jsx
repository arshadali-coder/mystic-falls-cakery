import React from 'react';
import { BakeryIcon, BakeryWordmark } from './BakeryBrand';
import celebrationBanner from '../assets/celebration-banner.png';
import './HeroAndCategories.css';

const specialties = [
  { icon: 'cake', label: 'Designer Cakes' },
  { icon: 'cupcake', label: 'Bento Cakes' },
  { icon: 'waffle', label: 'Waffles' },
  { icon: 'jar', label: 'Jar Cakes' },
  { icon: 'dessert', label: 'Desserts' },
  { icon: 'gift', label: 'Party Add-ons' },
];

export default function HeroAndCategories({ outlet, content = {}, onSelectCategory }) {
  const goToCategory = (slug) => {
    onSelectCategory(slug);
    document.getElementById('menu-catalog')?.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      block: 'start',
    });
  };

  return (
    <section className={`mfc-celebration ${content.heroMode === 'custom' ? 'mfc-celebration-custom' : ''}`} aria-labelledby="celebration-heading">
      <img className="mfc-celebration-art" src={celebrationBanner} width="2172" height="724" alt="" aria-hidden="true" fetchPriority="high" />
      <div className="mfc-celebration-copy">
        <div className="mfc-celebration-brand" aria-hidden="true"><BakeryWordmark name={outlet.name} logoUrl={outlet.logoUrl} /></div>
        <p className="mfc-celebration-veg"><span className="veg-mark" aria-hidden="true" />100% Eggless / Veg</p>
        <h1 id="celebration-heading">{content.heroTitle || 'Celebration Cakes & Warm'} <em>{content.heroAccent || 'Desserts, Baked Fresh Daily'}</em></h1>
        <p className="mfc-celebration-description">{content.heroDescription || <>{outlet.tagline} Custom sizes, flavours and doorstep delivery from <strong>{outlet.address}.</strong></>}</p>
        <ul className="mfc-celebration-specialties" aria-label="Bakery specialties">
          {specialties.map(({ icon, label }) => <li key={label}><BakeryIcon name={icon} /><span>{label}</span></li>)}
        </ul>
      </div>
      <div className="mfc-celebration-actions">
        <button type="button" className="mfc-celebration-designer" onClick={() => goToCategory('mfc-designer-cakes')}>
          <BakeryIcon name="cake" /><span>Explore Designer Cakes</span>
        </button>
        <button type="button" className="mfc-celebration-menu" onClick={() => goToCategory('all')}>
          <span>Browse Full Menu</span><span aria-hidden="true">→</span>
        </button>
      </div>
      <div className="mfc-celebration-mobile-photo" style={content.heroMode === 'custom' ? { backgroundImage: `url("${(content.heroImage || outlet.heroImage).replaceAll('"', '%22')}")`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined} role="img" aria-label={content.heroMode === 'custom' ? `${outlet.name} featured cake` : 'Golden celebration cake with a handcrafted treats badge.'} />
    </section>
  );
}
