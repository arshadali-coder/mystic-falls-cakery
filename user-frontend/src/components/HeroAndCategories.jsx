import React from 'react';

export default function HeroAndCategories({ outlet, onSelectCategory }) {
  const goToCategory = (slug) => {
    onSelectCategory(slug);
    const el = document.getElementById('menu-catalog');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <>
      {/* M3 Elevated Hero Campaign Card */}
      <section
        aria-label="Featured bakery storefront hero"
        className="grid grid-cols-1 lg:grid-cols-12 bg-light-surface-container-lowest rounded-lg shadow-md overflow-hidden"
      >
        <div className="lg:col-span-6 p-6 sm:p-gutter-xl flex flex-col justify-center gap-gutter-md">
          <div className="flex flex-wrap items-center gap-gutter-sm">
            {/* Quick Trust Strip */}
            <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-on-surface-variant">
              <span className="veg-mark" aria-hidden="true" />
              100% Eggless / Veg
            </span>
          </div>

          <h1 className="font-headline text-display-lg-mobile sm:text-display-lg text-light-on-surface text-balance">
            Celebration cakes &amp; warm desserts, baked fresh daily
          </h1>

          <p className="font-body text-body-lg text-light-on-surface-variant text-pretty max-w-prose">
            {outlet.tagline} Custom sizes, 9+ flavours, party add-ons, and doorstep delivery from{' '}
            <strong className="text-light-on-surface">Shop 9, Shivam Plaza</strong>.
          </p>

          <div className="flex flex-wrap items-center gap-gutter-md pt-2">
            <button
              type="button"
              onClick={() => goToCategory('mfc-designer-cakes')}
              className="inline-flex items-center justify-center gap-2 px-gutter-lg py-2.5 rounded-full bg-light-primary-container text-light-on-primary-container shadow-sm hover:shadow-md font-label text-label-lg transition-shadow duration-state-change"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                cake
              </span>
              Explore Designer Cakes
            </button>
            <button
              type="button"
              onClick={() => goToCategory('all')}
              className="inline-flex items-center justify-center gap-2 px-gutter-lg py-2.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-lg hover:shadow-sm transition-shadow duration-state-change"
            >
              Browse Full Menu
            </button>
          </div>

        </div>

        <div className="lg:col-span-6 bg-light-surface-container-low relative flex items-center justify-center overflow-hidden p-4 sm:p-gutter-md min-h-[260px]">
          <img
            src={outlet.heroImage}
            alt="Mystic Falls Cakery handcrafted cakes and desserts showcase"
            className="w-full h-full max-h-[410px] object-cover rounded-md shadow-sm"
          />
          <div className="absolute bottom-7 left-7 right-7 sm:right-auto bg-light-surface-container-lowest/95 backdrop-blur-sm rounded-md px-4 py-2.5 shadow-md flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-light-primary-container flex items-center justify-center shrink-0 overflow-hidden">
              <img
                src="https://b.zmtcdn.com/data/dish_photos/6fa/d4a466024e6d2c050fd129e6d9fd66fa.png"
                alt="Dish"
                className="w-full h-full rounded-full object-cover"
              />
            </div>
            <div className="leading-tight">
              <p className="font-title text-title-md text-light-on-surface">
                94 Handcrafted Treats
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Custom sizes, flavours, toppers &amp; hampers
              </p>
            </div>
          </div>
        </div>
      </section>


    </>
  );
}
