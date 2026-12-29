import React, { useMemo, useState } from 'react';
import { BakeryIcon } from './BakeryBrand';
import './ShoppingPages.css';

const available = (option) => !option.state || option.state === 'available';
function defaultSelections(groups) {
  const selections = {};
  for (const group of groups || []) {
    const option = group.options.find((o) => o.isDefault && available(o)) || group.options.find(available);
    if (option) Object.assign(selections, { [group.id]: option.id }, defaultSelections(option.groups));
  }
  return selections;
}

export default function ProductPage({ item, modifierGroups, outlet, onBack, onAddToCart, onBuyNow, onOpenCart }) {
  const [selections, setSelections] = useState(() => defaultSelections(item.groups));
  const [mods, setMods] = useState({});
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState('');
  const [added, setAdded] = useState(false);
  const resolved = useMemo(() => {
    const result = { variants: {}, labels: [], price: 0, hasPrice: false, valid: true, modIds: new Set(item.modifierGroupIds || []) };
    const walk = (groups) => {
      for (const group of groups || []) {
        const option = group.options.find((o) => o.id === selections[group.id] && available(o));
        if (!option) { result.valid = false; continue; }
        result.variants[group.id] = option.id;
        result.labels.push(`${group.name}: ${option.name}`);
        (option.modifierGroupIds || []).forEach((id) => result.modIds.add(id));
        if (option.groups?.length) walk(option.groups);
        else { result.price += option.price || 0; result.hasPrice = true; }
      }
    };
    walk(item.groups);
    return result;
  }, [item, selections]);
  const activeGroups = [...resolved.modIds].map((id) => modifierGroups[id]).filter(Boolean);
  const addons = activeGroups.flatMap((group) => group.items.filter((option) => available(option) && (mods[group.id] || []).includes(option.id))
    .map((option) => ({ id: option.id, groupId: group.id, group: group.name, name: option.name, price: option.price })));
  const basePrice = resolved.hasPrice ? resolved.price : item.basePrice;
  const unitPrice = basePrice + addons.reduce((sum, addon) => sum + addon.price, 0);
  const missingGroup = activeGroups.find((group) => addons.filter((addon) => addon.groupId === group.id).length < (group.min || 0));
  const canOrder = available(item) && resolved.valid && !missingGroup && outlet.acceptingOrders !== false;
  const entry = () => ({ itemId: item.id, name: item.name, image: item.image, isVeg: item.isVeg, basePrice, unitPrice, qty,
    selectedVariants: resolved.variants, variantSummary: resolved.labels.join(' · '), addons, note: note.trim() });
  const renderGroups = (groups) => (groups || []).map((group) => {
    const selected = group.options.find((option) => option.id === selections[group.id]);
    return <fieldset key={group.id} className="shop-options">
      <legend>Choose {group.name} <span>Required</span></legend>
      <div className="shop-option-grid">{group.options.map((option) => <label key={option.id} className={`shop-option ${selected?.id === option.id ? 'is-selected' : ''} ${!available(option) ? 'is-unavailable' : ''}`}>
        <input type="radio" name={group.id} value={option.id} checked={selected?.id === option.id} disabled={!available(option)}
          onChange={() => { setSelections((prev) => ({ ...prev, [group.id]: option.id, ...defaultSelections(option.groups) })); setMods({}); setAdded(false); }} />
        <span>{option.name}{!available(option) && <small>Unavailable</small>}</span>
        {option.price > 0 && <strong>₹{option.price}</strong>}
      </label>)}</div>
      {selected?.groups?.length > 0 && renderGroups(selected.groups)}
    </fieldset>;
  });

  return <section className="shop-product-page" aria-labelledby="product-title">
    <nav className="shop-breadcrumb" aria-label="Breadcrumb"><button onClick={onBack}>Menu</button><span>/</span><span>{item.primaryCategory}</span><span>/</span><span aria-current="page">{item.name}</span></nav>
    <div className="shop-product-layout">
      <div className="shop-product-gallery">
        <div className="shop-product-photo"><img src={item.image || undefined} alt={item.name} />{item.isVeg && <span className="shop-veg"><span className="veg-mark" />100% Vegetarian</span>}</div>
        <div className="shop-photo-caption"><BakeryIcon name="cake" /><span>A little celebration, made your way.</span></div>
        <p className="shop-photo-note">Product images are for reference. Handcrafted decoration may vary.</p>
      </div>
      <div className="shop-product-details">
        <p className="bakery-eyebrow">{item.primaryCategory}</p>
        <h1 id="product-title">{item.name}</h1>
        <p className="shop-product-description">{item.desc}</p>
        <div className="shop-price"><strong>₹{unitPrice}</strong><span>per item{addons.length > 0 ? ' · including selected add-ons' : ''}</span></div>
        <div className="shop-delivery-note"><BakeryIcon name="delivery" /><span>Delivery in {outlet.city || 'Greater Noida'}<small>Free delivery on orders of ₹{outlet.freeDeliveryThresholdInr ?? 499} or more</small></span></div>
        {renderGroups(item.groups)}
        {activeGroups.length > 0 && <div className="shop-addons"><h2>Make it extra special</h2><p>Choose your party add-ons and toppers.</p>{activeGroups.map((group) => <details key={group.id} open={group.min > 0 || undefined}>
          <summary>{group.name}<span>{group.min ? `Choose ${group.min}–${group.max}` : `Optional · up to ${group.max}`}</span></summary>
          <div className="shop-addon-options">{group.items.map((option) => {
            const checked = (mods[group.id] || []).includes(option.id);
            const atLimit = (mods[group.id] || []).length >= group.max;
            return <label key={option.id}><input type="checkbox" checked={checked} disabled={!available(option) || (!checked && atLimit)}
              onChange={() => { setMods((prev) => ({ ...prev, [group.id]: checked ? (prev[group.id] || []).filter((id) => id !== option.id) : [...(prev[group.id] || []), option.id] })); setAdded(false); }} /><span>{option.name}</span><strong>+₹{option.price}</strong></label>;
          })}</div>
        </details>)}</div>}
        <label className="shop-note" htmlFor="product-note">Message on cake / special instruction <span>Optional</span>
          <input id="product-note" maxLength={80} placeholder="e.g. Happy Birthday, Aarav!" value={note} onChange={(e) => { setNote(e.target.value); setAdded(false); }} />
        </label>
        <div className="shop-quantity-row"><span>Quantity</span><div className="shop-quantity"><button aria-label="Decrease quantity" disabled={qty <= 1} onClick={() => setQty((v) => v - 1)}>−</button><output aria-label="Quantity">{qty}</output><button aria-label="Increase quantity" disabled={qty >= 20} onClick={() => setQty((v) => v + 1)}>+</button></div><strong>₹{unitPrice * qty}</strong></div>
        {!canOrder && <p role="status" className="shop-order-notice">{outlet.acceptingOrders === false ? 'Ordering is currently paused.' : missingGroup ? `Please choose the required ${missingGroup.name} add-ons.` : 'This selection is currently unavailable.'}</p>}
        <div className="shop-purchase-actions"><button className="shop-button shop-button-outline" disabled={!canOrder} onClick={() => { onAddToCart(entry()); setAdded(true); }}><BakeryIcon name="bag" />Add to Cart</button><button className="shop-button shop-button-primary" disabled={!canOrder} onClick={() => onBuyNow(entry())}>Buy Now <span aria-hidden="true">→</span></button></div>
        {added && <div className="shop-added" role="status">Added to your cart.<button onClick={onOpenCart}>View cart →</button></div>}
        <p className="shop-checkout-hint">Buy Now takes you to delivery details and payment.</p>
      </div>
    </div>
  </section>;
}
