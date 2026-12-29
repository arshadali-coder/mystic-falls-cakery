import React, { useEffect, useState } from 'react';
import ProductCard from './ProductCard';

const SEARCH_PREVIEW_COUNT = 8;

export default function SearchResults({
  query,
  onQueryChange,
  onSearchSubmit,
  categories,
  activeCategory,
  onSelectCategory,
  sortBy,
  onSortChange,
  items,
  totalItems,
  onOpenItem,
  onQuickAdd,
  simpleQtyMap,
  onUpdateSimpleQty,
}) {
  const [showAllItems, setShowAllItems] = useState(false);

  useEffect(() => {
    setShowAllItems(false);
  }, [query, activeCategory]);

  const visibleItems = showAllItems ? items : items.slice(0, SEARCH_PREVIEW_COUNT);

  const handleSubmit = (event) => {
    event.preventDefault();
    onSearchSubmit(query);
  };

  return (
    <section id="menu-catalog" aria-labelledby="search-results-heading" className="bakery-search-results scroll-mt-36 flex flex-col gap-6 sm:gap-8">
      <h1
        id="search-results-heading"
        className="text-center font-headline text-headline-lg sm:text-display-sm text-light-on-surface"
      >
        Search results
      </h1>

      <form
        role="search"
        onSubmit={handleSubmit}
        className="bakery-search-form flex items-center border border-light-outline-variant bg-light-surface-container-lowest px-4 py-2 sm:px-6 sm:py-3"
      >
        <label className="min-w-0 flex-1">
          <span className="block font-label text-label-sm text-light-on-surface-variant">Search</span>
          <input
            type="search"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            aria-label="Search menu"
            placeholder="Search cakes, desserts, and more"
            className="w-full border-0 bg-transparent p-0 text-body-lg text-light-on-surface placeholder:text-light-on-surface-variant focus:ring-0"
          />
        </label>
        {query && (
          <button
            type="button"
            onClick={() => onQueryChange('')}
            aria-label="Clear search"
            className="ml-3 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-light-on-surface-variant hover:bg-light-surface-container-high"
          >
            <span className="material-symbols-outlined" aria-hidden="true">close</span>
          </button>
        )}
        <button
          type="submit"
          aria-label="Search"
          className="ml-2 flex h-10 w-10 shrink-0 items-center justify-center border-l border-light-outline-variant text-light-on-surface-variant"
        >
          <span className="material-symbols-outlined" aria-hidden="true">search</span>
        </button>
      </form>

      <div className="bakery-search-filters flex flex-wrap items-center justify-between gap-3 pt-2">
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-2 font-label text-label-lg text-light-on-surface">
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              tune
            </span>
            Filter and sort
          </span>
          <label className="sr-only" htmlFor="search-category-filter">Filter by category</label>
          <select
            id="search-category-filter"
            value={activeCategory}
            onChange={(event) => onSelectCategory(event.target.value)}
            className="rounded-full border border-light-outline-variant bg-light-surface-container-lowest px-3 py-1.5 font-label text-label-md text-light-on-surface"
          >
            <option value="all">All categories</option>
            {categories.map((category) => (
              <option key={category.slug} value={category.slug}>{category.name}</option>
            ))}
          </select>
          <label className="sr-only" htmlFor="search-sort">Sort results</label>
          <select
            id="search-sort"
            value={sortBy}
            onChange={(event) => onSortChange(event.target.value)}
            className="rounded-full border border-light-outline-variant bg-light-surface-container-lowest px-3 py-1.5 font-label text-label-md text-light-on-surface"
          >
            <option value="featured">Featured</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
            <option value="name-asc">Name: A to Z</option>
          </select>
        </div>
        <p className="font-body text-body-md text-light-on-surface-variant">
          {items.length} {items.length === 1 ? 'result' : 'results'}
          <span className="sr-only"> out of {totalItems} menu items</span>
        </p>
      </div>

      {items.length === 0 ? (
        <div className="rounded-lg bg-light-surface-container-low px-5 py-16 text-center">
          <span className="material-symbols-outlined text-[40px] text-light-on-surface-variant" aria-hidden="true">
            search_off
          </span>
          <h2 className="mt-3 font-headline text-headline-sm text-light-on-surface">
            No matching items found
          </h2>
          <p className="mt-1 font-body text-body-md text-light-on-surface-variant">
            Try another search or choose a different category.
          </p>
        </div>
      ) : (
        <div className="bakery-product-grid bakery-search-grid">
          {visibleItems.map((item) => (
            <ProductCard
              key={item.id}
              item={item}
              onOpen={onOpenItem}
              onQuickAdd={onQuickAdd}
              simpleCartQty={simpleQtyMap[item.id] || 0}
              onUpdateSimpleQty={onUpdateSimpleQty}
              compact
            />
          ))}
        </div>
      )}
      {items.length > SEARCH_PREVIEW_COUNT && (
        <button
          type="button"
          aria-expanded={showAllItems}
          onClick={() => {
            if (showAllItems) {
              setShowAllItems(false);
              window.requestAnimationFrame(() => {
                document.getElementById('menu-catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              });
            } else {
              setShowAllItems(true);
            }
          }}
          className="mx-auto inline-flex items-center gap-2 rounded-full bg-light-primary-container px-6 py-2.5 font-label text-label-md text-light-on-primary-container shadow-sm transition-shadow hover:shadow-md"
        >
          {showAllItems ? 'Show less' : `Show more (${items.length - SEARCH_PREVIEW_COUNT} more)`}
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {showAllItems ? 'expand_less' : 'expand_more'}
          </span>
        </button>
      )}
    </section>
  );
}
