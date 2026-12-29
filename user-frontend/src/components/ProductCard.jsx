import React from 'react';
import { BakeryIcon } from './BakeryBrand';

export default function ProductCard({ item, onOpen, compact = false }) {
  const hasRange = item.minPrice && item.maxPrice && item.minPrice !== item.maxPrice;
  const priceLabel = hasRange ? `₹${item.minPrice} – ₹${item.maxPrice}` : `₹${item.basePrice}`;

  return (
    <article className={`bakery-product-card ${compact ? 'bakery-product-compact' : ''}`}>
      <button type="button" onClick={() => onOpen(item)} className="bakery-product-image" aria-label={`View ${item.name}`}>
        <img src={item.image || undefined} alt="" loading="lazy" />
        {item.isVeg && <span title="100% Veg" className="bakery-product-veg"><span className="veg-mark" aria-hidden="true" /><span className="sr-only">100% Vegetarian</span></span>}
        {item.isCustomizable && <span className="bakery-product-badge">Made your way</span>}
        <span className="bakery-product-view" aria-hidden="true">View details <span>↗</span></span>
      </button>
      <div className="bakery-product-body">
        <p className="bakery-product-category">{item.primaryCategory}</p>
        <h3><button type="button" onClick={() => onOpen(item)}>{item.name}</button></h3>
        {!compact && <p className="bakery-product-description">{item.desc || `${item.primaryCategory} · A sweet addition to your day.`}</p>}
        <div className="bakery-product-bottom">
          <div className="bakery-product-price"><strong>{priceLabel}</strong>{item.hasVariants && <small>Choose your size &amp; flavour</small>}</div>
          <button type="button" onClick={() => onOpen(item)} className="bakery-product-add" aria-label={`Choose ${item.name}`}>
            <BakeryIcon name="cake" />
            {item.isCustomizable ? 'Choose options' : 'View product'}
          </button>
        </div>
      </div>
    </article>
  );
}
