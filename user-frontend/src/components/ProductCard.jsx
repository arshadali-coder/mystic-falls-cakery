import React from 'react';
import { BakeryIcon } from './BakeryBrand';

export default function ProductCard({ item, onOpen, onQuickAdd, simpleCartQty, onUpdateSimpleQty, compact = false }) {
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
          {!item.isCustomizable && simpleCartQty > 0 ? (
            <div className="bakery-quantity">
              <button type="button" onClick={() => onUpdateSimpleQty(item.id, simpleCartQty - 1)} aria-label={`Decrease quantity of ${item.name}`}>−</button>
              <span key={simpleCartQty} className="anim-quantity">{simpleCartQty}</span>
              <button type="button" onClick={() => onUpdateSimpleQty(item.id, simpleCartQty + 1)} aria-label={`Increase quantity of ${item.name}`}>+</button>
            </div>
          ) : (
            <button type="button" onClick={() => (item.isCustomizable ? onOpen(item) : onQuickAdd(item))} className="bakery-product-add">
              {item.isCustomizable ? <BakeryIcon name="cake" /> : <span aria-hidden="true">+</span>}
              {item.isCustomizable ? 'Customize' : 'Add'}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
