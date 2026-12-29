import React, { useEffect, useRef, useState } from 'react';
import './Header.css';

import { BakeryIcon as HeaderIcon, BakeryWordmark, BakeryWave, categoryIcons } from './BakeryBrand';

export default function Header({
  outlet, content = {}, categories, activeCategory, onSelectCategory, searchQuery, onExitSearch,
  onSearchChange, onSearchSubmit, onSelectSearchItem, searchItems, cartCount,
  onOpenCart, onOpenAccount, currentUser, totalUniqueItems,
}) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [railState, setRailState] = useState({ back: false, next: false });
  const searchInputRef = useRef(null);
  const categoryRailRef = useRef(null);
  const displayName = currentUser?.user_metadata?.full_name || currentUser?.email || '';
  const closeSearch = () => setSearchOpen(false);

  useEffect(() => {
    const rail = categoryRailRef.current;
    const update = () => setRailState({
      back: rail.scrollLeft > 2,
      next: rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 2,
    });
    update();
    rail.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    observer?.observe(rail);
    return () => {
      rail.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      observer?.disconnect();
    };
  }, [categories]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const matchingItems = normalizedQuery ? searchItems.filter((item) => [
    item.name, item.desc, item.primaryCategory, ...(item.categories || []),
    ...(item.subcategories || []), ...(item.tags || []),
  ].join(' ').toLowerCase().includes(normalizedQuery)).slice(0, 6) : [];
  const matchingSuggestions = normalizedQuery ? [...new Set(searchItems.flatMap((item) => [
    item.primaryCategory, ...(item.categories || []), ...(item.subcategories || []), ...(item.tags || []),
  ]).filter(Boolean))].filter((suggestion) => suggestion.toLowerCase().includes(normalizedQuery)).slice(0, 5) : [];
  const suggestions = matchingSuggestions.length ? matchingSuggestions : matchingItems.map((item) => item.name).slice(0, 5);

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    onSearchSubmit(searchQuery);
    closeSearch();
  };
  const handleCategoryClick = (slug) => {
    closeSearch();
    onSelectCategory(slug);
    document.getElementById('menu-catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const scrollCategories = (direction) => categoryRailRef.current?.scrollBy({
    left: direction * categoryRailRef.current.clientWidth * 0.7,
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
  });

  return (
    <>
      <div className="mfc-announcement">
        <div className="mfc-header-container mfc-announcement-inner">
          <div className="mfc-announcement-details">
            {content.announcement ? <span className="mfc-announcement-custom">{content.announcement}</span> : <>
            <span className="mfc-delivery"><HeaderIcon name="delivery" /><span>Delivery only · Min order <strong>{outlet.minOrderDisplay}</strong></span></span>
            <span className="mfc-opening"><HeaderIcon name="clock" /><span>Open today <strong>{outlet.openingHoursToday}</strong></span></span>
            </>}
          </div>
          <div className="mfc-announcement-links">
            <button type="button" className="mfc-festive" onClick={() => handleCategoryClick('christmas-special')}><HeaderIcon name="gift" />Festive Specials</button>
            <a href={`tel:${outlet.phone}`} className="mfc-call"><HeaderIcon name="phone" /><span>Call <strong>{outlet.phone}</strong></span></a>
            <a href={outlet.mapsUrl} target="_blank" rel="noopener noreferrer" className="mfc-directions"><HeaderIcon name="location" />Directions</a>
          </div>
        </div>
      </div>
      {searchOpen && <button type="button" aria-label="Close search suggestions" onClick={closeSearch} className="mfc-search-backdrop" />}
      <header className={`mfc-header ${searchOpen ? 'mfc-header-searching' : ''}`}
        onKeyDown={(event) => { if (event.key === 'Escape') { searchInputRef.current?.focus(); closeSearch(); } }}
        onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) closeSearch(); }}>
        <div className="mfc-header-container mfc-main-row">
          <button type="button" className="mfc-brand" aria-label={`${outlet.name} home`} onClick={() => {
            onSelectCategory('all'); onSearchChange(''); onSearchSubmit(''); onExitSearch(); closeSearch();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}>
            <BakeryWordmark name={outlet.name} logoUrl={outlet.logoUrl} />
          </button>
          <a href={outlet.mapsUrl} target="_blank" rel="noopener noreferrer" className="mfc-location">
            <span className="mfc-location-icon"><HeaderIcon name="location" /></span>
            <span><span className="mfc-location-label">Delivering from</span><strong>{outlet.locality?.split(',')[0] || 'Delta 1'}, {outlet.postalCode}</strong></span>
            <HeaderIcon name="right" className="mfc-location-chevron" />
          </a>
          <form role="search" onSubmit={handleSearchSubmit} className="mfc-search">
            <button type="submit" aria-label="Search" className="mfc-search-submit"><HeaderIcon name="search" /></button>
            <input ref={searchInputRef} type="search" value={searchQuery} aria-label="Search menu" placeholder="Search cakes, pastries, desserts…"
              aria-controls={searchOpen ? 'header-search-suggestions' : undefined}
              onFocus={() => setSearchOpen(Boolean(searchQuery.trim()))}
              onChange={(event) => { onSearchChange(event.target.value); setSearchOpen(Boolean(event.target.value.trim())); }} />
            {searchQuery && <button type="button" className="mfc-search-clear" aria-label="Clear search" onClick={() => {
              onSearchChange(''); searchInputRef.current?.focus(); closeSearch();
            }}><HeaderIcon name="close" /></button>}
          </form>
          <div className="mfc-actions">
            <button type="button" onClick={() => { closeSearch(); onOpenAccount(); }} className="mfc-account"
              aria-label={currentUser ? `Account (${displayName})` : 'Account'} title={currentUser ? displayName : 'Sign in / Account'}>
              {currentUser ? <span className="mfc-avatar">{displayName.charAt(0).toUpperCase()}</span> : <HeaderIcon name="person" />}
              <span className="mfc-account-label">{currentUser ? displayName.split(/[ @]/)[0] : 'Sign in'}</span>
            </button>
            <button type="button" onClick={() => { closeSearch(); onOpenCart(); }} className="mfc-cart" aria-label={`Cart, ${cartCount} items`}>
              <HeaderIcon name="bag" /><span className="mfc-cart-label">My cart</span><span className="mfc-cart-count">{cartCount}</span>
            </button>
          </div>
          {searchOpen && (
            <section
              id="header-search-suggestions"
              aria-label="Search suggestions"
              className={`mfc-search-suggestions absolute left-0 right-0 top-full z-[70] max-h-[calc(100dvh-140px)] w-full translate-x-0 overflow-x-hidden overflow-y-auto border border-light-outline-variant/50 bg-light-surface-container-lowest shadow-xl sm:left-1/2 sm:right-auto sm:w-[min(940px,calc(100vw-32px))] sm:-translate-x-1/2 anim-dropdown`}
            >
              <div className="grid grid-cols-1 sm:grid-cols-[minmax(160px,0.65fr)_minmax(0,1.35fr)]">
                <div className="border-b border-light-outline-variant/50 p-4 sm:border-b-0 sm:border-r">
                  <h2 className="mb-3 font-label text-label-sm uppercase tracking-widest text-light-on-surface-variant">
                    Suggestions
                  </h2>
                  {suggestions.length > 0 ? (
                    <ul className="space-y-1">
                      {suggestions.map((suggestion) => (
                        <li key={suggestion}>
                          <button
                            type="button"
                            onClick={() => { onSearchChange(suggestion); searchInputRef.current?.focus(); }}
                            className="w-full rounded-sm px-2 py-2 text-left font-title text-title-md text-light-on-surface hover:bg-light-surface-container-low"
                          >
                            {suggestion}
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="px-2 py-2 font-body text-body-sm text-light-on-surface-variant">
                      Keep typing to see suggestions.
                    </p>
                  )}
                </div>

                <div className="p-4">
                  <h2 className="mb-2 border-b border-light-outline-variant/50 pb-2 font-label text-label-sm uppercase tracking-widest text-light-on-surface-variant">
                    Products
                  </h2>
                  {matchingItems.length > 0 ? (
                    <ul className="divide-y divide-light-outline-variant/40">
                      {matchingItems.map((item) => (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => {
                              onSelectSearchItem(item);
                              closeSearch();
                            }}
                            className="flex w-full items-center gap-4 py-2.5 text-left hover:bg-light-surface-container-low"
                          >
                            <img
                              src={item.image || undefined}
                              alt=""
                              className="h-12 w-14 shrink-0 object-cover"
                              loading="lazy"
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-title text-title-md text-light-on-surface">
                                {item.name}
                              </span>
                              <span className="font-body text-body-sm text-light-on-surface-variant">
                                {item.minPrice && item.minPrice !== item.basePrice
                                  ? `From ₹${item.minPrice}`
                                  : `₹${item.basePrice}`}
                              </span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="py-4 font-body text-body-sm text-light-on-surface-variant">
                      No matching products yet.
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={handleSearchSubmit}
                className="sticky bottom-0 flex w-full items-center justify-between border-t border-light-outline-variant/50 bg-light-surface-container-lowest px-5 py-3.5 text-left font-title text-title-md text-light-on-surface hover:bg-light-surface-container-low"
              >
                <span>Search for “{searchQuery.trim()}”</span>
                <span className="material-symbols-outlined" aria-hidden="true">arrow_forward</span>
              </button>
            </section>
          )}

        </div>
        <nav aria-label="Menu categories" className="mfc-category-nav">
          <div className="mfc-header-container mfc-category-row">
            <button type="button" onClick={() => handleCategoryClick('all')} aria-pressed={activeCategory === 'all'} className={`mfc-all-menu ${activeCategory === 'all' ? 'is-active' : ''}`}>
              <HeaderIcon name="grid" /><span>All Menu ({totalUniqueItems})</span>
            </button>
            <div className="mfc-category-rail" ref={categoryRailRef}>
              {categories.map((cat) => <button key={cat.slug} type="button" onClick={() => handleCategoryClick(cat.slug)}
                aria-pressed={activeCategory === cat.slug} className={`mfc-category ${activeCategory === cat.slug ? 'is-active' : ''}`}>
                <HeaderIcon name={categoryIcons[cat.slug] || 'cake'} /><span>{cat.name}</span>
              </button>)}
            </div>
            <div className="mfc-category-controls">
              <button type="button" aria-label="Previous categories" disabled={!railState.back} onClick={() => scrollCategories(-1)}><HeaderIcon name="left" /></button>
              <button type="button" aria-label="More categories" disabled={!railState.next} onClick={() => scrollCategories(1)}><HeaderIcon name="right" /></button>
            </div>
          </div>
        </nav>
        <BakeryWave className="mfc-header-wave" />
      </header>
    </>
  );
}
