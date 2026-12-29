import React, { useState } from 'react';
import { Field, Check, ImageField, MultiCheck } from './Editors';

export function SettingsEditor({ outlet, mode, token, busy, onSave }) {
  const [form, setForm] = useState({ ...outlet, logoUrl: outlet.logoUrl || '', acceptingOrders: outlet.acceptingOrders !== false, codEnabled: outlet.codEnabled !== false, socialLinks: { instagram: '', facebook: '', youtube: '', ...outlet.socialLinks }, deliveryFeeInr: outlet.deliveryFeeInr ?? 39, freeDeliveryThresholdInr: outlet.freeDeliveryThresholdInr ?? 499 });
  const set = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));
  return <form className="adm-panel adm-editor-form" onSubmit={(e) => { e.preventDefault(); onSave(form); }}>
    {mode === 'delivery' ? <>
      <div className="adm-panel-heading"><h2>Ordering &amp; delivery</h2><p>Changes apply to storefront totals and server-side order validation.</p></div>
      <div className="adm-switches"><Check label="Accept new orders" checked={form.acceptingOrders} onChange={(e) => set('acceptingOrders', e.target.checked)} /><Check label="Cash on Delivery" checked={form.codEnabled} onChange={(e) => set('codEnabled', e.target.checked)} /><Check label="Online / Razorpay payments" checked={form.onlinePayments} onChange={(e) => set('onlinePayments', e.target.checked)} /></div>
      <p className="adm-note">Online payment is offered only when Razorpay is connected. Existing orders remain accessible when ordering is paused.</p>
      <div className="adm-form-grid">{[['minOrderAmount','Minimum order (₹)'],['deliveryFeeInr','Delivery fee (₹)'],['freeDeliveryThresholdInr','Free delivery from (₹)']].map(([key,label]) => <Field key={key} label={label} required type="number" min="0" max="1000000" step="0.01" value={form[key]} onChange={(e) => set(key, Number(e.target.value))} />)}</div>
      <Field label="Nearby delivery areas" hint="Separate area names with commas" value={form.nearbyAreas.join(', ')} onChange={(e) => set('nearbyAreas', e.target.value.split(',').map((s) => s.trim()))} />
    </> : <>
      <div className="adm-panel-heading"><h2>Store identity &amp; contact</h2><p>Your header, footer and contact links use these details.</p></div>
      <div className="adm-form-grid"><Field label="Bakery name" required value={form.name} onChange={(e) => set('name', e.target.value)} /><Field label="Phone number" required value={form.phone} onChange={(e) => set('phone', e.target.value)} /></div>
      <Field label="About the bakery"><textarea rows="3" value={form.tagline} onChange={(e) => set('tagline', e.target.value)} /></Field>
      <ImageField label="Custom logo (optional)" value={form.logoUrl} onChange={(v) => set('logoUrl', v)} token={token} />
      <Field label="Address" required value={form.address} onChange={(e) => set('address', e.target.value)} />
      <div className="adm-form-grid">{[['locality','Locality'],['city','City'],['postalCode','Postal code'],['fssai','FSSAI licence']].map(([key,label]) => <Field key={key} label={label} required={key !== 'fssai'} value={form[key] || ''} onChange={(e) => set(key,e.target.value)} />)}</div>
      <div className="adm-form-grid"><Field label="Google Maps link" type="url" value={form.mapsUrl} onChange={(e) => set('mapsUrl', e.target.value)} /><Field label="Zomato page" type="url" value={form.zomatoUrl} onChange={(e) => set('zomatoUrl', e.target.value)} /></div>
      <fieldset><legend>Social profiles</legend><div className="adm-form-grid">{['instagram','facebook','youtube'].map((network) => <Field key={network} label={network} type="url" value={form.socialLinks[network]} onChange={(e) => set('socialLinks', { ...form.socialLinks, [network]: e.target.value })} />)}</div></fieldset>
      <fieldset><legend>Opening hours</legend><Field label="Today's displayed hours" value={form.openingHoursToday} onChange={(e) => set('openingHoursToday',e.target.value)} />{form.openingHours.map((hours,index) => <div className="adm-inline" key={index}><Field label="Days" required value={hours.days} onChange={(e) => set('openingHours', form.openingHours.map((h,i) => i === index ? { ...h,days:e.target.value } : h))} /><Field label="Hours" required value={hours.timing} onChange={(e) => set('openingHours', form.openingHours.map((h,i) => i === index ? { ...h,timing:e.target.value } : h))} /><button type="button" className="adm-text-danger" disabled={form.openingHours.length === 1} onClick={() => set('openingHours', form.openingHours.filter((_,i) => i !== index))}>Remove</button></div>)}<button type="button" className="adm-button adm-secondary" onClick={() => set('openingHours',[...form.openingHours,{ days:'',timing:'' }])}>+ Add schedule</button></fieldset>
    </>}
    <button className="adm-button adm-primary adm-save" disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</button>
  </form>;
}
export function ContentEditor({ catalog, token, busy, onSave }) {
  const [form, setForm] = useState(catalog.content);
  const set = (key,value) => setForm((prev) => ({ ...prev, [key]: value }));
  return <form className="adm-panel adm-editor-form" onSubmit={(e) => { e.preventDefault(); onSave(form); }}>
    <div className="adm-panel-heading"><h2>Homepage &amp; banners</h2><p>Choose the banner, arrange featured collections and edit the copy on your website.</p></div>
    <Field label="Announcement text" hint="Leave blank to show the delivery and opening-hours strip." value={form.announcement} onChange={(e) => set('announcement',e.target.value)} />
    <Field label="Hero banner layout"><select value={form.heroMode} onChange={(e) => set('heroMode',e.target.value)}><option value="reference">Original celebration artwork</option><option value="custom">Editable text + custom photograph</option></select></Field>
    <p className="adm-note">The original artwork contains printed text. Select editable layout to change its headline, photograph and description.</p>
    <ImageField label="Custom hero photograph" value={form.heroImage} onChange={(v) => set('heroImage',v)} token={token} />
    <div className="adm-form-grid"><Field label="Hero headline" required value={form.heroTitle} onChange={(e) => set('heroTitle',e.target.value)} /><Field label="Hero accent line" value={form.heroAccent} onChange={(e) => set('heroAccent',e.target.value)} /></div>
    <Field label="Hero description"><textarea rows="3" value={form.heroDescription} onChange={(e) => set('heroDescription',e.target.value)} /></Field>
    <fieldset><legend>Featured collections</legend><Check label="Show category collections" checked={form.showCollections} onChange={(e) => set('showCollections',e.target.checked)} /><Field label="Section heading" required value={form.collectionTitle} onChange={(e) => set('collectionTitle',e.target.value)} /><Field label="Supporting text" value={form.collectionSubtitle} onChange={(e) => set('collectionSubtitle',e.target.value)} /><MultiCheck options={catalog.categories.filter((c) => c.state === 'available').map((c) => ({ id:c.slug,name:c.name }))} values={form.featuredCategorySlugs} onChange={(v) => set('featuredCategorySlugs',v)} /></fieldset>
    <fieldset><legend>Featured products</legend><Check label="Show customer favourites" checked={form.showBestsellers} onChange={(e) => set('showBestsellers',e.target.checked)} /><Field label="Favourites heading" required value={form.bestsellerTitle} onChange={(e) => set('bestsellerTitle',e.target.value)} /><p className="adm-muted">Choose up to 5 products. Leave all empty to use the curated category selection.</p><div className="adm-product-picker"><MultiCheck options={catalog.items.filter((i) => i.state === 'available').map((i) => ({ id:i.id,name:i.name }))} values={form.featuredProductIds} onChange={(v) => { if (v.length <= 5) set('featuredProductIds',v); }} /></div></fieldset>
    <Field label="Full menu heading" required value={form.menuTitle} onChange={(e) => set('menuTitle',e.target.value)} />
    <fieldset><legend>Celebration callout</legend><Check label="Show celebration section" checked={form.showCallout} onChange={(e) => set('showCallout',e.target.checked)} /><Field label="Callout heading" required value={form.calloutTitle} onChange={(e) => set('calloutTitle',e.target.value)} /><Field label="Callout description"><textarea value={form.calloutDescription} onChange={(e) => set('calloutDescription',e.target.value)} /></Field></fieldset>
    <button className="adm-button adm-primary adm-save" disabled={busy}>{busy ? 'Publishing…' : 'Publish website changes'}</button>
  </form>;
}
