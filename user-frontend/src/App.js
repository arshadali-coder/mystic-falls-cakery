import React, { useEffect, useMemo, useState } from 'react';
import storeData from './data/storeData.json';
import { fetchCatalog } from './lib/api';
import Header from './components/Header';
import HeroAndCategories from './components/HeroAndCategories';
import { BakeryPromises, HomeCollections, CelebrationCallout } from './components/HomeCollections';
import ProductCard from './components/ProductCard';
import ProductModal from './components/ProductModal';
import CartDrawer from './components/CartDrawer';
import Footer from './components/Footer';
import SearchResults from './components/SearchResults';
import AccountModal from './components/AccountModal';
import { AuthProvider, useAuth } from './context/AuthContext';

const CART_STORAGE_KEY = 'mfc_cart_v1';
const MENU_PREVIEW_COUNT = 8;

function buildCartKey(entry) {
  const variantKey = Object.entries(entry.selectedVariants || {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([g, o]) => `${g}:${o}`)
    .join(',');
  const addonKey = (entry.addons || [])
    .map((a) => `${a.groupId || ''}:${a.id}`)
    .sort()
    .join(',');
  return `${entry.itemId}__${variantKey || entry.variantSummary || ''}__${addonKey}__${entry.note || ''}`;
}

function StorefrontApp() {
  const [catalogData, setCatalogData] = useState(storeData);
  const { outlet, categories, items, modifierGroups, content = {} } = catalogData;
  useEffect(() => {
    let mounted = true;
    const refresh = () => Promise.resolve(fetchCatalog()).then((data) => {
      if (mounted && data?.outlet && Array.isArray(data.items)) setCatalogData(data);
    }).catch(() => {});
    refresh();
    const timer = setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    return () => { mounted = false; clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, []);
  const auth = useAuth();

  const [activeCategory, setActiveCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [searchPageOpen, setSearchPageOpen] = useState(false);
  const [sortBy, setSortBy] = useState('featured');
  const [showAllItems, setShowAllItems] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [closingOverlay, setClosingOverlay] = useState(null);
  const [toast, setToast] = useState(null);

  const handleSearchChange = (value) => {
    setSearchInput(value);
    setSearchQuery(value.trim());
    if (value.trim()) setSearchPageOpen(true);
  };

  const handleSearchSubmit = (value) => {
    setSearchInput(value);
    setSearchQuery(value.trim());
    if (value.trim()) setSearchPageOpen(true);
  };

  useEffect(() => {
    setShowAllItems(false);
  }, [activeCategory, searchQuery]);

  const [cart, setCart] = useState(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {}
  }, [cart]);

  const showToast = (message) => {
    setToast({ id: Date.now(), message });
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(t);
  }, [toast]);

  const handleAddToCart = (entry) => {
    const key = buildCartKey(entry);
    setCart((prev) => {
      const idx = prev.findIndex((x) => x.key === key);
      if (idx !== -1) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + entry.qty };
        return next;
      }
      return [...prev, { ...entry, key }];
    });
    showToast(`Added ${entry.name} to cart`);
  };

  const handleQuickAdd = (item) => {
    handleAddToCart({
      itemId: item.id,
      name: item.name,
      image: item.image,
      isVeg: item.isVeg,
      unitPrice: item.basePrice,
      basePrice: item.basePrice,
      qty: 1,
      selectedVariants: {},
      variantSummary: '',
      addons: [],
      note: '',
    });
  };

  const handleUpdateQty = (key, newQty) => {
    if (newQty <= 0) {
      setCart((prev) => prev.filter((x) => x.key !== key));
      return;
    }
    setCart((prev) => prev.map((x) => (x.key === key ? { ...x, qty: newQty } : x)));
  };

  const handleUpdateSimpleQty = (itemId, newQty) => {
    const key = buildCartKey({ itemId, variantSummary: '', addons: [], note: '' });
    handleUpdateQty(key, newQty);
  };

  const handleRemove = (key) => {
    setCart((prev) => prev.filter((x) => x.key !== key));
  };

  const closeOverlay = (overlay) => {
    if (closingOverlay) return;
    setClosingOverlay(overlay);
    window.setTimeout(() => {
      if (overlay === 'cart') setCartOpen(false);
      if (overlay === 'product') setSelectedItem(null);
      setClosingOverlay(null);
    }, 210);
  };

  const handleClearCart = () => setCart([]);

  const simpleQtyMap = useMemo(() => {
    const map = {};
    for (const c of cart) {
      if (!c.variantSummary && (!c.addons || c.addons.length === 0) && !c.note) {
        map[c.itemId] = (map[c.itemId] || 0) + c.qty;
      }
    }
    return map;
  }, [cart]);

  const cartCount = useMemo(() => cart.reduce((sum, x) => sum + x.qty, 0), [cart]);
  const cartSubtotal = useMemo(() => cart.reduce((sum, x) => sum + x.unitPrice * x.qty, 0), [cart]);

  const activeCategoryObj = useMemo(
    () => categories.find((c) => c.slug === activeCategory) || null,
    [categories, activeCategory]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = items.filter((item) => {
      const catMatch =
        activeCategory === 'all' || (item.categorySlugs || []).includes(activeCategory);
      if (!catMatch) return false;
      if (!q) return true;
      const hay = [
        item.name,
        item.desc,
        ...(item.categories || []),
        ...(item.subcategories || []),
        ...(item.tags || []),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });

    if (sortBy === 'price-asc') {
      list = [...list].sort((a, b) => (a.minPrice || a.basePrice) - (b.minPrice || b.basePrice));
    } else if (sortBy === 'price-desc') {
      list = [...list].sort((a, b) => (b.minPrice || b.basePrice) - (a.minPrice || a.basePrice));
    } else if (sortBy === 'name-asc') {
      list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    return list;
  }, [items, activeCategory, searchQuery, sortBy]);

  const visibleMenuItems = showAllItems
    ? filteredItems
    : filteredItems.slice(0, MENU_PREVIEW_COUNT);

  const bestSellerSpotlight = useMemo(
    () => content.featuredProductIds?.length ? content.featuredProductIds.map((id) => items.find((item) => item.id === id)).filter(Boolean) : ['regular-cakes', 'pastries', 'jar-cakes', 'desserts', 'waffles']
      .map((slug) => items.find((item) => item.categorySlugs?.includes(slug)))
      .filter(Boolean),
    [items, content.featuredProductIds]
  );

  return (
    <div className="mfc-storefront bg-light-surface text-light-on-surface font-body min-h-screen flex flex-col">
      <Header
        outlet={outlet}
        content={content}
        categories={categories}
        activeCategory={activeCategory}
        onSelectCategory={setActiveCategory}
        searchQuery={searchInput}
        onExitSearch={() => {
          setSearchPageOpen(false);
          handleSearchChange('');
        }}
        searchItems={items}
        onSearchChange={handleSearchChange}
        onSearchSubmit={handleSearchSubmit}
        onSelectSearchItem={setSelectedItem}
        cartCount={cartCount}
        onOpenCart={() => setCartOpen(true)}
        onOpenAccount={() => setAccountOpen(true)}
        currentUser={auth.user}
        totalUniqueItems={items.length}
      />

      {outlet.acceptingOrders === false && <div className="bakery-store-notice" role="status">The bakery is not accepting new orders right now. You’re welcome to browse the menu.</div>}
      <main className="bakery-main">
        {searchPageOpen ? (
          <SearchResults
            query={searchInput}
            onQueryChange={handleSearchChange}
            onSearchSubmit={handleSearchSubmit}
            categories={categories}
            activeCategory={activeCategory}
            onSelectCategory={setActiveCategory}
            sortBy={sortBy}
            onSortChange={setSortBy}
            items={filteredItems}
            totalItems={items.length}
            onOpenItem={setSelectedItem}
            onQuickAdd={handleQuickAdd}
            simpleQtyMap={simpleQtyMap}
            onUpdateSimpleQty={handleUpdateSimpleQty}
          />
        ) : (
          <>
        <HeroAndCategories
          outlet={outlet}
          content={content}
          onSelectCategory={setActiveCategory}
        />

        <BakeryPromises outlet={outlet} />
        {activeCategory === 'all' && !searchQuery.trim() && content.showCollections !== false && <HomeCollections categories={categories} content={content} onSelectCategory={setActiveCategory} />}

        {/* Best seller collage (shown on default view) */}
        {activeCategory === 'all' && !searchQuery.trim() && content.showBestsellers !== false && bestSellerSpotlight.length > 0 && (
          <section
            aria-labelledby="bestsellers-heading"
            className="bakery-bestsellers"
          >
            <div className="bakery-bestseller-heading">
              <div><p className="bakery-eyebrow">LOVED BY OUR CUSTOMERS</p><h2 id="bestsellers-heading">{content.bestsellerTitle || <>A few sweet <em>favourites.</em></>}</h2><p>The cakes and desserts you keep coming back for.</p></div>
              <button type="button" className="bakery-text-link" onClick={() => { setActiveCategory('all'); document.getElementById('menu-catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>Explore the menu <span aria-hidden="true">→</span></button>
            </div>
            <div className="bakery-spotlight-grid">
              {bestSellerSpotlight.map((item, index) => (
                <button
                  key={`bestseller_${item.id}`}
                  type="button"
                  onClick={() => setSelectedItem(item)}
                  aria-label={`View ${item.name}`}
                  className={`bakery-spotlight group ${index === 0 ? 'bakery-spotlight-main' : ''}`}
                >
                  <img src={item.image} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
                  <span className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />
                  <span className="bakery-spotlight-tag">
                    {index === 0 ? 'BESTSELLER' : 'CUSTOMER FAVOURITE'}
                  </span>
                  <span className="bakery-spotlight-copy">
                    <span className="block font-headline text-title-sm sm:text-title-lg leading-tight line-clamp-2">{item.name}</span>
                    <span className="mt-1 block font-label text-label-sm sm:text-label-md">
                      {item.minPrice && item.maxPrice && item.minPrice !== item.maxPrice
                        ? `₹${item.minPrice} – ₹${item.maxPrice}`
                        : `₹${item.basePrice}`}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Full Menu Catalog */}
        <section id="menu-catalog" className="bakery-catalog">
          <div className="bakery-catalog-heading">
            <div>
              <p className="bakery-eyebrow">THE MYSTIC FALLS MENU</p>
              <h2 className="font-headline text-headline-lg text-light-on-surface">
                {activeCategoryObj ? activeCategoryObj.name : content.menuTitle || 'Baked with love. Picked by you.'}
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant mt-0.5">
                Showing <strong>{filteredItems.length}</strong>{' '}
                {filteredItems.length === 1 ? 'item' : 'items'}
                {searchQuery.trim() ? ` matching “${searchQuery.trim()}”` : ''} · 100% Vegetarian
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {(activeCategory !== 'all' || searchQuery.trim()) && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveCategory('all');
                    handleSearchChange('');
                  }}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-light-surface-container-high hover:bg-light-surface-container-highest font-label text-label-sm text-light-on-surface transition-colors"
                >
                  <span className="material-symbols-outlined text-[15px]">close</span>
                  Clear filters
                </button>
              )}

              <label className="flex items-center gap-2 text-body-sm text-light-on-surface-variant">
                <span className="hidden sm:inline">Sort:</span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="rounded-full border border-light-outline-variant bg-light-surface-container-lowest py-1.5 pl-3.5 pr-8 font-label text-label-md text-light-on-surface focus:border-light-secondary focus:ring-light-secondary"
                >
                  <option value="featured">Featured</option>
                  <option value="price-asc">Price: Low to High</option>
                  <option value="price-desc">Price: High to Low</option>
                  <option value="name-asc">Name: A to Z</option>
                </select>
              </label>
            </div>
          </div>

          {filteredItems.length === 0 ? (
            <div className="py-16 text-center bg-light-surface-container-low rounded-lg border border-light-outline-variant/50 flex flex-col items-center gap-3">
              <span className="material-symbols-outlined text-[40px] text-light-on-surface-variant">
                search_off
              </span>
              <h3 className="font-headline text-headline-sm text-light-on-surface">
                No matching items found
              </h3>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Try another keyword like “chocolate”, “waffle”, “cheesecake”, or “bento”.
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveCategory('all');
                  handleSearchChange('');
                }}
                className="mt-2 px-5 py-2 rounded-full bg-light-primary-container text-light-on-primary-container font-label text-label-md"
              >
                Show all {items.length} items
              </button>
            </div>
          ) : (
            <div className="bakery-product-grid">
              {visibleMenuItems.map((item) => (
                <ProductCard
                  key={item.id}
                  item={item}
                  onOpen={setSelectedItem}
                  onQuickAdd={handleQuickAdd}
                  simpleCartQty={simpleQtyMap[item.id] || 0}
                  onUpdateSimpleQty={handleUpdateSimpleQty}
                />
              ))}
            </div>
          )}
          {filteredItems.length > MENU_PREVIEW_COUNT && (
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
              className="bakery-load-more"
            >
              {showAllItems ? 'Show less' : `Show more (${filteredItems.length - MENU_PREVIEW_COUNT} more)`}
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {showAllItems ? 'expand_less' : 'expand_more'}
              </span>
            </button>
          )}
        </section>
        {content.showCallout !== false && <CelebrationCallout outlet={outlet} content={content} onSelectCategory={setActiveCategory} />}
          </>
        )}
      </main>

      <Footer outlet={outlet} />

      {/* Mobile Floating Cart Bar */}
      {cartCount > 0 && !cartOpen && !selectedItem && (
        <div className="bakery-floating-cart fixed bottom-4 left-4 right-4 z-30 md:hidden anim-step-in">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="w-full px-5 py-3.5 rounded-full bg-light-inverse-surface text-light-inverse-on-surface shadow-xl flex items-center justify-between font-label text-label-lg"
          >
            <span className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-full bg-accent text-on-accent font-label text-label-sm tabular-nums">
                {cartCount}
              </span>
              <span>View Cart</span>
            </span>
            <span className="tabular-nums">₹{cartSubtotal} →</span>
          </button>
        </div>
      )}

      {/* Customization Modal */}
      {selectedItem && (
        <ProductModal
          item={selectedItem}
          modifierGroups={modifierGroups}
          onClose={() => closeOverlay('product')}
          isClosing={closingOverlay === 'product'}
          onAddToCart={handleAddToCart}
        />
      )}

      {/* Cart & Checkout Drawer */}
      {cartOpen && (
        <CartDrawer
          outlet={outlet}
          cart={cart}
          currentUser={auth.user}
          accessToken={auth.accessToken}
          onClose={() => closeOverlay('cart')}
          isClosing={closingOverlay === 'cart'}
          onUpdateQty={handleUpdateQty}
          onRemove={handleRemove}
          onClearCart={handleClearCart}
        />
      )}

      {/* Account / Google Sign-in & Orders Modal */}
      {accountOpen && (
        <AccountModal
          user={auth.user}
          accessToken={auth.accessToken}
          isConfigured={auth.isConfigured}
          authLoading={auth.loading}
          authError={auth.authError}
          onSignIn={auth.signInWithGoogle}
          onSignOut={async () => {
            const { error } = await auth.signOut();
            if (!error) {
              setAccountOpen(false);
              showToast('Signed out');
            }
          }}
          onClose={() => setAccountOpen(false)}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          key={toast.id}
          role="status"
          className="fixed bottom-6 left-1/2 z-50 px-5 py-2.5 rounded-full bg-light-inverse-surface text-light-inverse-on-surface font-label text-label-md shadow-xl flex items-center gap-2 anim-toast whitespace-nowrap"
        >
          <span className="material-symbols-outlined text-[18px] text-accent">check_circle</span>
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <StorefrontApp />
    </AuthProvider>
  );
}
