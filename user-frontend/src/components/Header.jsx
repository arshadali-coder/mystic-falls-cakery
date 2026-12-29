import React, { useLayoutEffect, useRef, useState } from 'react';

export default function Header({
  outlet,
  categories,
  activeCategory,
  onSelectCategory,
  searchQuery,
  onExitSearch,
  onSearchChange,
  onSearchSubmit,
  onSelectSearchItem,
  searchItems,
  cartCount,
  onOpenCart,
  onOpenAccount,
  currentUser,
  totalUniqueItems,
}) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchExpanded, setSearchExpanded] = useState(false);
  const [searchClosing, setSearchClosing] = useState(false);
  const mobileSearchInputRef = useRef(null);
  const desktopSearchInputRef = useRef(null);

  useLayoutEffect(() => {
    if (!searchExpanded) return;
    const inputRef = window.matchMedia('(max-width: 767px)').matches
      ? mobileSearchInputRef
      : desktopSearchInputRef;
    inputRef.current?.focus({ preventScroll: true });
  }, [searchExpanded]);

  const closeSearch = () => {
    if (searchClosing) return;
    setSearchClosing(true);
    window.setTimeout(() => {
      setSearchOpen(false);
      setSearchExpanded(false);
      setSearchClosing(false);
    }, 180);
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const matchesQuery = (item) => {
    const searchableText = [
      item.name,
      item.desc,
      item.primaryCategory,
      ...(item.categories || []),
      ...(item.subcategories || []),
      ...(item.tags || []),
    ]
      .join(' ')
      .toLowerCase();
    return searchableText.includes(normalizedQuery);
  };
  const matchingItems = normalizedQuery ? searchItems.filter(matchesQuery).slice(0, 6) : [];
  const matchingSuggestions = normalizedQuery
    ? [...new Set(
        searchItems.flatMap((item) => [
          item.primaryCategory,
          ...(item.categories || []),
          ...(item.subcategories || []),
          ...(item.tags || []),
        ]).filter(Boolean)
      )]
        .filter((suggestion) => suggestion.toLowerCase().includes(normalizedQuery))
        .slice(0, 5)
    : [];
  const suggestions = matchingSuggestions.length > 0
    ? matchingSuggestions
    : matchingItems.map((item) => item.name).slice(0, 5);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    onSearchSubmit(searchQuery);
    closeSearch();
  };

  const renderSearchForm = (className, isMobile = false) => (
      <div className={`flex min-w-0 items-center gap-1 overflow-hidden ${searchClosing ? 'anim-search-close' : 'anim-dropdown'} ${className}`}>
      <form onSubmit={handleSearchSubmit} className="flex min-w-0 flex-1 items-center">
        <div className="flex min-w-0 w-full items-center rounded-full bg-light-surface-container-high p-1 focus-within:bg-light-surface-container-lowest focus-within:shadow-md">
          <input
            ref={isMobile ? mobileSearchInputRef : desktopSearchInputRef}
            type="search"
            value={searchQuery}
            aria-label="Search menu"
            onFocus={() => setSearchOpen(Boolean(searchQuery.trim()))}
            onKeyDown={(event) => {
              if (event.key === 'Escape') closeSearch();
            }}
            onChange={(event) => {
              onSearchChange(event.target.value);
              setSearchOpen(Boolean(event.target.value.trim()));
            }}
            placeholder="Search cakes, desserts, and more"
            className="w-full min-w-0 border-0 bg-transparent py-1.5 pl-3 pr-2 text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:ring-0"
          />
          <button
            type="submit"
            aria-label="Search"
            className="flex shrink-0 items-center justify-center rounded-full p-2 text-light-on-surface-variant hover:bg-light-surface-container"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">search</span>
          </button>
        </div>
      </form>
    </div>
  );

  const renderSearchButton = () => (
    <button
      type="button"
      onClick={() => setSearchExpanded(true)}
      aria-label="Search"
      title="Search"
      className="flex items-center justify-center rounded-full p-2 text-light-on-surface-variant hover:bg-light-surface-container-high transition-colors"
    >
      <span className="material-symbols-outlined text-[22px]" aria-hidden="true">search</span>
    </button>
  );

  const handleCategoryClick = (slug) => {
    onSelectCategory(slug);
    const el = document.getElementById('menu-catalog');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <>
      {/* Slim Announcement Bar */}
      <div className="bg-light-secondary text-light-on-secondary py-1.5 px-4 sm:px-page-margin">
        <div className="max-w-[1280px] mx-auto flex flex-wrap items-center justify-between gap-x-gutter-md gap-y-1">
          <p className="font-body text-body-sm flex items-center gap-2">
            <span>
              Delivery only · Min order <strong>{outlet.minOrderDisplay}</strong> · Open today{' '}
              <strong>{outlet.openingHoursToday}</strong>
            </span>
          </p>
          <div className="hidden sm:flex items-center gap-gutter-lg">
            <button
              type="button"
              onClick={() => handleCategoryClick('christmas-special')}
              className="font-label text-label-sm hover:underline"
            >
              Festive Specials
            </button>
            <a href={`tel:${outlet.phone}`} className="font-label text-label-sm hover:underline">
              Call {outlet.phone}
            </a>
            <a
              href={outlet.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-label text-label-sm hover:underline"
            >
              Directions
            </a>
          </div>
        </div>
      </div>

      {/* Sticky Material 3 Top App Bar */}
      {searchOpen && (
        <button
          type="button"
          aria-label="Close search suggestions"
          onClick={closeSearch}
          className={`fixed inset-0 z-40 cursor-default bg-black/35 ${searchClosing ? 'anim-fade-out' : 'anim-fade-in'}`}
        />
      )}
      <header className={`sticky top-0 ${searchOpen ? 'z-[60]' : 'z-30'} bg-light-surface-container/95 backdrop-blur-md shadow-sm`}>
        <div className="relative max-w-[1280px] mx-auto px-4 sm:px-page-margin py-3 flex flex-wrap md:flex-nowrap items-center gap-3 md:gap-gutter-lg">
          {/* Geometric Brand Mark + Wordmark */}
          <button
            type="button"
            onClick={() => {
              onSelectCategory('all');
              onSearchChange('');
              onSearchSubmit('');
              onExitSearch();
              closeSearch();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-2.5 shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-light-secondary rounded-sm text-left"
          >
            <img src="/logo.png" alt="" className="h-10 w-10 shrink-0 rounded-sm object-contain" />
            <div className="flex flex-col leading-none">
              <span className="font-headline text-headline-sm text-light-on-surface tracking-tight">
                {outlet.name}
              </span>
            </div>
          </button>

          {/* Delivery Location Pill */}
          <a
            href={outlet.mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-full hover:bg-light-surface-container-high text-left shrink-0 transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[18px] text-light-secondary" aria-hidden="true">
              location_on
            </span>
            <span className="flex flex-col leading-tight">
              <span className="font-body text-[11px] text-light-on-surface-variant">Delivering from</span>
              <span className="font-label text-label-md text-light-on-surface">
                Delta 1, {outlet.postalCode}
              </span>
            </span>
          </a>

          {/* Mobile Header Actions */}
          <div className="flex md:hidden items-center gap-2 ml-auto">
            {!searchExpanded && renderSearchButton()}
            <button
              type="button"
              onClick={onOpenAccount}
              aria-label={
                currentUser
                  ? `Account (${currentUser.user_metadata?.full_name || currentUser.email})`
                  : 'Account'
              }
              title={
                currentUser
                  ? `${currentUser.user_metadata?.full_name || currentUser.email} (Account)`
                  : 'Sign in / Account'
              }
              className="relative p-2 rounded-full hover:bg-light-surface-container-high transition-colors"
            >
              {currentUser ? (
                <span className="w-6 h-6 rounded-full bg-light-primary-container text-light-on-primary-container font-label text-[11px] font-bold flex items-center justify-center">
                  {(
                    currentUser.user_metadata?.full_name ||
                    currentUser.email ||
                    'U'
                  )
                    .charAt(0)
                    .toUpperCase()}
                </span>
              ) : (
                <span className="material-symbols-outlined text-[20px] text-light-on-surface-variant">
                  person
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={onOpenCart}
              aria-label={`Cart, ${cartCount} items`}
              title="Cart"
              className="flex items-center justify-center rounded-full p-2 hover:bg-light-surface-container-high transition-colors"
            >
              <span className="material-symbols-outlined text-[18px] text-light-secondary" aria-hidden="true">
                shopping_bag
              </span>
            </button>
          </div>

          {searchExpanded && renderSearchForm('order-3 w-full md:hidden', true)}

          {/* Desktop Search and Actions */}
          <div className="hidden md:flex md:flex-1 items-center justify-end gap-gutter-sm">
            {searchExpanded ? (
              renderSearchForm('max-w-[440px] flex-1')
            ) : (
              renderSearchButton()
            )}
            <button
              type="button"
              onClick={onOpenAccount}
              aria-label={
                currentUser
                  ? `Account (${currentUser.user_metadata?.full_name || currentUser.email})`
                  : 'Account'
              }
              title={
                currentUser
                  ? `${currentUser.user_metadata?.full_name || currentUser.email} (Account)`
                  : 'Sign in / Account'
              }
              className="flex items-center gap-1.5 rounded-full p-2 text-light-on-surface-variant hover:bg-light-surface-container-high transition-colors duration-state-change"
            >
              {currentUser ? (
                <>
                  <span className="w-6 h-6 rounded-full bg-light-primary-container text-light-on-primary-container font-label text-[11px] font-bold flex items-center justify-center shrink-0">
                    {(
                      currentUser.user_metadata?.full_name ||
                      currentUser.email ||
                      'U'
                    )
                      .charAt(0)
                      .toUpperCase()}
                  </span>
                  <span className="hidden lg:inline max-w-[110px] truncate font-label text-label-sm text-light-on-surface">
                    {currentUser.user_metadata?.full_name?.split(' ')[0] ||
                      currentUser.email?.split('@')[0]}
                  </span>
                </>
              ) : (
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">person</span>
              )}
            </button>
            <button
              type="button"
              onClick={onOpenCart}
              aria-label={`Cart, ${cartCount} items`}
              title="Cart"
              className="flex items-center justify-center rounded-full p-2 text-light-secondary hover:bg-light-surface-container-high transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">shopping_bag</span>
            </button>
          </div>

          {searchOpen && (
            <section
              aria-label="Search suggestions"
              className={`absolute left-0 right-0 top-full z-[70] max-h-[calc(100dvh-140px)] w-full translate-x-0 overflow-x-hidden overflow-y-auto border border-light-outline-variant/50 bg-light-surface-container-lowest shadow-xl sm:left-1/2 sm:right-auto sm:w-[min(940px,calc(100vw-32px))] sm:-translate-x-1/2 ${searchClosing ? 'anim-search-close' : 'anim-dropdown'}`}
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
                            onClick={() => onSearchChange(suggestion)}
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
                              src={item.image}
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

        {/* M3 Tonal Category Sub-Navigation */}
        <nav aria-label="Menu categories" className="bg-light-surface-container-low border-t border-light-outline-variant/40">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-page-margin flex items-center gap-gutter-sm overflow-x-auto no-scrollbar py-2.5">
            <button
              type="button"
              onClick={() => handleCategoryClick('all')}
              className={`font-label text-label-md px-3.5 py-1.5 rounded-full whitespace-nowrap transition-all duration-state-change ${
                activeCategory === 'all'
                  ? 'bg-light-primary-container text-light-on-primary-container shadow-sm'
                  : 'text-light-on-surface-variant hover:bg-light-surface-container-high hover:text-light-on-surface'
              }`}
            >
              All Menu ({totalUniqueItems})
            </button>

            {categories.map((cat) => (
              <button
                key={cat.slug}
                type="button"
                onClick={() => handleCategoryClick(cat.slug)}
                className={`font-label text-label-md px-3.5 py-1.5 rounded-full whitespace-nowrap transition-all duration-state-change ${
                  activeCategory === cat.slug
                    ? 'bg-light-primary-container text-light-on-primary-container shadow-sm'
                    : 'text-light-on-surface-variant hover:bg-light-surface-container-high hover:text-light-on-surface'
                }`}
              >
                {cat.name}
              </button>
            ))}

            <button
              type="button"
              onClick={() => handleCategoryClick('new-year-cakes')}
              className="font-label text-label-md px-3.5 py-1.5 rounded-full bg-light-secondary-container text-light-on-secondary-container whitespace-nowrap ml-auto hover:shadow-sm transition-shadow"
            >
              New Year 2027
            </button>
          </div>
        </nav>
      </header>
    </>
  );
}
