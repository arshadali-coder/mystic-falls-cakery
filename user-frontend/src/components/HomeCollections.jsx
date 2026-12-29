import React from 'react';
import { BakeryIcon } from './BakeryBrand';

const featuredSlugs = ['mfc-designer-cakes', 'regular-cakes', 'pastries', 'waffles', 'jar-cakes', 'gift-hampers'];
const shortNames = { 'mfc-designer-cakes': 'Designer Cakes', 'regular-cakes': 'Classic Cakes' };

export function BakeryPromises({ outlet }) {
  return <ul className="bakery-promises" aria-label="From our bakery">
    <li><span className="bakery-promise-icon"><span className="veg-mark" aria-hidden="true" /></span><span><strong>100% vegetarian</strong><small>A little joy for everyone</small></span></li>
    <li><span className="bakery-promise-icon"><BakeryIcon name="cake" /></span><span><strong>Freshly handcrafted</strong><small>Cakes, bakes &amp; sweet treats</small></span></li>
    <li><span className="bakery-promise-icon"><BakeryIcon name="gift" /></span><span><strong>Made for your moment</strong><small>Custom sizes, flavours &amp; add-ons</small></span></li>
    <li><span className="bakery-promise-icon"><BakeryIcon name="delivery" /></span><span><strong>Delivered to your door</strong><small>Orders from {outlet.minOrderDisplay} · {outlet.city}</small></span></li>
  </ul>;
}

export function HomeCollections({ categories, content = {}, onSelectCategory }) {
  const goToCategory = (slug) => {
    onSelectCategory(slug);
    document.getElementById('menu-catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  return <section className="bakery-collections" aria-labelledby="collections-heading">
    <div className="bakery-section-title">
      <p className="bakery-eyebrow">A TREAT FOR EVERY MOOD</p>
      <h2 id="collections-heading">{content.collectionTitle || <>Find your kind of <em>sweet.</em></>}</h2>
      <p>{content.collectionSubtitle || 'From little cravings to big celebrations, there’s something for you.'}</p>
      <span className="bakery-flourish" aria-hidden="true">❧</span>
    </div>
    <div className="bakery-collection-grid">{(content.featuredCategorySlugs || featuredSlugs).map((slug) => {
      const category = categories.find((entry) => entry.slug === slug);
      if (!category) return null;
      return <button type="button" key={slug} onClick={() => goToCategory(slug)} className="bakery-collection">
        <span className="bakery-collection-image"><img src={category.image || undefined} alt="" loading="lazy" /></span>
        <strong>{shortNames[slug] || category.name}</strong>
        <span>From ₹{category.minPrice} <span aria-hidden="true">↗</span></span>
      </button>;
    })}</div>
  </section>;
}

export function CelebrationCallout({ outlet, content = {}, onSelectCategory }) {
  return <section className="bakery-celebration-callout" aria-labelledby="celebration-callout-heading">
    <div className="bakery-callout-art" aria-hidden="true"><BakeryIcon name="cake" /></div>
    <div><p className="bakery-eyebrow">YOUR OCCASION. YOUR CAKE.</p><h2 id="celebration-callout-heading">{content.calloutTitle || <>Make their day <em>a little sweeter.</em></>}</h2><p>{content.calloutDescription || 'Choose a designer cake, add a personal message, and let the celebrations begin.'}</p></div>
    <div className="bakery-callout-actions"><button type="button" className="bakery-gold-button" onClick={() => { onSelectCategory('mfc-designer-cakes'); document.getElementById('menu-catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>Find a celebration cake <span aria-hidden="true">→</span></button><a href={`tel:${outlet.phone}`}><BakeryIcon name="phone" />Talk to the bakery</a></div>
  </section>;
}
