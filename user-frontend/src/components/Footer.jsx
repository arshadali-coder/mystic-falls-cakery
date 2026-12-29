import React from 'react';

export default function Footer({ outlet }) {
  return (
    <footer id="outlet-info" className="bg-light-surface-container-low border-t border-light-outline-variant/60 mt-8">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-page-margin py-10">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {/* Brand & About */}
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <svg width="32" height="32" viewBox="0 0 36 36" fill="none" aria-hidden="true">
                <rect width="36" height="36" rx="10" fill="#FACC15" />
                <path
                  d="M9 19.5C9 17.567 10.567 16 12.5 16H23.5C25.433 16 27 17.567 27 19.5V25C27 26.105 26.105 27 25 27H11C9.895 27 9 26.105 9 25V19.5Z"
                  fill="#1F1B11"
                />
                <path
                  d="M9 21C11 22.8 13 22.8 15 21C17 22.8 19 22.8 21 21C23 22.8 25 22.8 27 21"
                  stroke="#FACC15"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <rect x="16.5" y="10" width="3" height="6" rx="1.5" fill="#1F1B11" />
                <path d="M18 6C19.5 7.4 19.5 9.2 18 10C16.5 9.2 16.5 7.4 18 6Z" fill="#B45309" />
              </svg>
              <span className="font-headline text-headline-sm text-light-on-surface">
                {outlet.name}
              </span>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant leading-relaxed">
              {outlet.tagline}
            </p>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-success text-on-success font-label text-label-sm">
              <span className="material-symbols-outlined material-symbols-filled text-[14px]">star</span>
              {outlet.rating} ({outlet.ratingSubtitle}) · {outlet.ratingCount} ratings
            </div>
          </div>

          {/* Address & Contact */}
          <div className="space-y-3">
            <h3 className="font-title text-title-lg text-light-on-surface">Location &amp; Contact</h3>
            <p className="font-body text-body-sm text-light-on-surface-variant flex items-start gap-2">
              <span className="material-symbols-outlined text-[18px] text-light-secondary shrink-0 mt-0.5">
                location_on
              </span>
              <span>
                {outlet.address} - {outlet.postalCode}
              </span>
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-light-secondary shrink-0">
                call
              </span>
              <a href={`tel:${outlet.phone}`} className="hover:underline text-light-on-surface font-medium">
                {outlet.phone}
              </a>
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <a
                href={outlet.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm hover:shadow-sm"
              >
                <span className="material-symbols-outlined text-[14px]">directions</span>
                Google Maps
              </a>
              <a
                href={outlet.zomatoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-sm hover:bg-light-surface-container"
              >
                Zomato Page
              </a>
            </div>
          </div>

          {/* Hours & Delivery Areas */}
          <div className="space-y-3">
            <h3 className="font-title text-title-lg text-light-on-surface">Opening Hours</h3>
            <ul className="space-y-1.5 font-body text-body-sm text-light-on-surface-variant">
              {outlet.openingHours.map((h) => (
                <li key={h.days} className="flex flex-col">
                  <span className="font-medium text-light-on-surface">{h.days}</span>
                  <span>{h.timing}</span>
                </li>
              ))}
            </ul>
            <div className="pt-1">
              <p className="font-label text-label-sm text-light-on-surface mb-1">Nearby Areas</p>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                {outlet.nearbyAreas.join(' · ')}
              </p>
            </div>
          </div>

        </div>

        <div className="mt-8 pt-5 border-t border-light-outline-variant/50 flex flex-wrap items-center justify-between gap-2 text-body-sm text-light-on-surface-variant">
          <p>© {new Date().getFullYear()} {outlet.name}, Delta 1, Greater Noida. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
}
