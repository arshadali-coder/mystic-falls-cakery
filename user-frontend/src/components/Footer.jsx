import React from 'react';
import { BakeryIcon, BakeryWordmark, BakeryWave } from './BakeryBrand';
import './Footer.css';

export default function Footer({ outlet }) {
  const socialLinks = outlet.socialLinks || {};
  return (
    <footer id="outlet-info" className="mfc-footer">
      <BakeryWave className="mfc-footer-top-wave" />
      <div className="mfc-footer-cake" aria-hidden="true" />
      <div className="mfc-footer-cupcake" aria-hidden="true" />
      <div className="mfc-footer-content">
        <section className="mfc-footer-about" aria-label="About the bakery">
          <div className="mfc-footer-brand"><BakeryWordmark name={outlet.name} logoUrl={outlet.logoUrl} /></div>
          <p>{outlet.tagline}</p>
          <a className="mfc-footer-rating" href={outlet.zomatoUrl} target="_blank" rel="noopener noreferrer">
            <span aria-hidden="true">★</span> {outlet.rating} ({outlet.ratingSubtitle}) · {outlet.ratingCount} ratings
          </a>
        </section>
        <section className="mfc-footer-contact" aria-labelledby="footer-contact-heading">
          <BakeryIcon name="cake" className="mfc-footer-doodle" />
          <h2 id="footer-contact-heading"><span className="mfc-footer-heading-icon"><BakeryIcon name="location" /></span><span>Location &amp; Contact</span></h2>
          <div className="mfc-footer-detail"><BakeryIcon name="location" /><address>{outlet.address} – {outlet.postalCode}</address></div>
          <div className="mfc-footer-detail mfc-footer-phone"><BakeryIcon name="phone" /><a href={`tel:${outlet.phone}`}>{outlet.phone}</a></div>
          <div className="mfc-footer-links">
            <a href={outlet.mapsUrl} target="_blank" rel="noopener noreferrer"><BakeryIcon name="location" className="mfc-map-pin" />Google Maps</a>
            <a href={outlet.zomatoUrl} target="_blank" rel="noopener noreferrer"><span className="mfc-zomato-mark" aria-hidden="true">zomato</span>Zomato Page</a>
          </div>
        </section>
        <section className="mfc-footer-hours" aria-labelledby="footer-hours-heading">
          <BakeryIcon name="chef" className="mfc-footer-doodle" />
          <h2 id="footer-hours-heading"><span className="mfc-footer-heading-icon"><BakeryIcon name="clock" /></span><span>Opening Hours</span></h2>
          <ul>{outlet.openingHours.map((hours) => <li key={hours.days} className="mfc-footer-detail"><BakeryIcon name="calendar" /><span><strong>{hours.days}</strong><span>{hours.timing}</span></span></li>)}</ul>
          <div className="mfc-footer-detail mfc-nearby"><BakeryIcon name="location" /><span><strong>Nearby Areas</strong><span>{outlet.nearbyAreas.join(' · ')}</span></span></div>
        </section>
      </div>
      <div className="mfc-footer-bottom">
        <BakeryWave className="mfc-footer-bottom-wave" />
        <div className="mfc-footer-bottom-inner">
          <p>© {new Date().getFullYear()} {outlet.name}, {outlet.locality}. All rights reserved.</p>
          <div className="mfc-footer-social"><span>Follow Us</span>{['instagram', 'facebook', 'youtube'].map((network) => socialLinks[network]
            ? <a key={network} href={socialLinks[network]} target="_blank" rel="noopener noreferrer" aria-label={`Follow us on ${network}`}><BakeryIcon name={network} /></a>
            : <span key={network} className="mfc-social-icon" role="img" aria-label={network}><BakeryIcon name={network} /></span>
          )}</div>
        </div>
      </div>
    </footer>
  );
}
