import React from 'react';

export default function ProductCard({
  item,
  onOpen,
  onQuickAdd,
  simpleCartQty,
  onUpdateSimpleQty,
  compact = false,
}) {
  const hasRange = item.minPrice && item.maxPrice && item.minPrice !== item.maxPrice;
  const priceLabel = hasRange
    ? `₹${item.minPrice} – ₹${item.maxPrice}`
    : `₹${item.basePrice}`;

  return (
    <article className="group bg-light-surface-container-lowest rounded-lg shadow-sm hover:shadow-md transition-all duration-state-change overflow-hidden flex flex-col h-full border border-light-outline-variant/40">
      {/* Image */}
      <button
        type="button"
        onClick={() => onOpen(item)}
        className={`relative w-full bg-light-surface-container-low overflow-hidden text-left ${
          compact ? 'aspect-square' : 'aspect-[4/3]'
        }`}
      >
        <img
          src={item.image}
          alt={item.name}
          loading="lazy"
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        />
        {/* Veg Badge */}
        {item.isVeg && (
          <span
            title="100% Veg"
            className="absolute top-3 left-3 bg-white/90 backdrop-blur-sm p-1 rounded-xs shadow-sm flex items-center"
          >
            <span className="veg-mark" />
          </span>
        )}
        {/* Customizable / Category Pill */}
        {item.isCustomizable && (
          <span className="absolute top-3 right-3 px-2.5 py-0.5 rounded-full bg-light-surface-container-lowest/95 backdrop-blur-sm text-light-on-surface font-label text-[11px] shadow-sm">
            Customizable
          </span>
        )}
      </button>

      {/* Body */}
      <div className={`flex flex-col flex-1 ${compact ? 'p-3 sm:p-4 gap-1.5' : 'p-4 gap-2'}`}>
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => onOpen(item)}
            className="text-left font-title text-title-lg text-light-on-surface hover:text-light-secondary transition-colors line-clamp-2"
          >
            {item.name}
          </button>
        </div>

        {!compact && (
          <p className="font-body text-body-sm text-light-on-surface-variant line-clamp-2 flex-1">
            {item.desc || `${item.primaryCategory} · Freshly baked to order with premium ingredients.`}
          </p>
        )}

        {/* Bottom Price + Action */}
        <div className={`${compact ? 'pt-2' : 'pt-3 mt-1 border-t border-light-outline-variant/40'} flex items-center justify-between gap-2`}>
          <div className="flex flex-col leading-tight">
            <span className={`font-headline text-light-on-surface tabular-nums ${compact ? 'text-title-md' : 'text-title-lg'}`}>
              {priceLabel}
            </span>
            {item.hasVariants && (
              <span className="font-body text-[11px] text-light-on-surface-variant">
                Multiple options
              </span>
            )}
          </div>

          {!item.isCustomizable && simpleCartQty > 0 ? (
            <div className="inline-flex items-center rounded-full bg-light-primary-container text-light-on-primary-container shadow-sm overflow-hidden">
              <button
                type="button"
                onClick={() => onUpdateSimpleQty(item.id, simpleCartQty - 1)}
                aria-label={`Decrease quantity of ${item.name}`}
                className="px-2.5 py-1.5 hover:bg-black/10 font-bold"
              >
                −
              </button>
              <span key={simpleCartQty} className="px-2 font-label text-label-md tabular-nums anim-quantity">{simpleCartQty}</span>
              <button
                type="button"
                onClick={() => onUpdateSimpleQty(item.id, simpleCartQty + 1)}
                aria-label={`Increase quantity of ${item.name}`}
                className="px-2.5 py-1.5 hover:bg-black/10 font-bold"
              >
                +
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => (item.isCustomizable ? onOpen(item) : onQuickAdd(item))}
              className="inline-flex items-center gap-1 px-4 py-1.5 rounded-full bg-light-primary-container text-light-on-primary-container font-label text-label-md hover:shadow-sm transition-all duration-state-change shrink-0"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                {item.isCustomizable ? 'tune' : 'add'}
              </span>
              {item.isCustomizable ? 'Customize' : 'Add'}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
