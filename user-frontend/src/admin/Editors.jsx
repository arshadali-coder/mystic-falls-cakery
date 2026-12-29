import React, { useState } from 'react';
import { adminImage, adminRequest, uid } from './api';

export function Field({ label, children, hint, ...props }) { return <label className="adm-field"><span>{label}</span>{children || <input {...props} />}{hint && <small>{hint}</small>}</label>; }
export function Check({ label, ...props }) { return <label className="adm-check"><input type="checkbox" {...props} /><span>{label}</span></label>; }
export function ImageField({ value, onChange, token, label = 'Product image' }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const upload = async (file) => {
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) { setError('Choose an image smaller than 4 MB.'); return; }
    setBusy(true); setError('');
    try {
      const data = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(file); });
      const result = await adminRequest('/media', token, { method: 'POST', body: { data } }); onChange(result.url);
    } catch (err) { setError(err.message || 'Image upload failed.'); } finally { setBusy(false); }
  };
  return <div className="adm-image-field"><Field label={label} value={value} onChange={(e) => onChange(e.target.value)} placeholder="https://… or upload below" />
    <div className="adm-upload-row">{value ? <img src={adminImage(value)} alt="Preview" /> : <div className="adm-image-placeholder">Image</div>}<label className="adm-button adm-secondary">{busy ? 'Uploading…' : 'Upload image'}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={(e) => upload(e.target.files[0])} /></label><small>PNG, JPG or WebP<br />Up to 4 MB</small></div>{error && <p role="alert" className="adm-error">{error}</p>}</div>;
}
export function MultiCheck({ options, values, onChange }) { return <div className="adm-multicheck">{options.map(({ id, name }) => <Check key={id} label={name} checked={values.includes(id)} onChange={(e) => onChange(e.target.checked ? [...values, id] : values.filter((v) => v !== id))} />)}</div>; }
const newOption = () => ({ id: uid('opt'), name: '', price: 0, state: 'available', modifierGroupIds: [], groups: [] });
const newGroup = () => ({ id: uid('group'), name: '', min: 1, max: 1, options: [newOption()] });

function VariantEditor({ groups, onChange, addons, depth = 0 }) {
  const setGroup = (index, patch) => onChange(groups.map((g, i) => i === index ? { ...g, ...patch } : g));
  return <div className="adm-variants">{groups.map((group, index) => <div key={group.id} className="adm-variant-group">
    <div className="adm-inline"><Field label="Option group (e.g. Size or Flavour)" required value={group.name} onChange={(e) => setGroup(index, { name: e.target.value })} /><button type="button" className="adm-text-danger" onClick={() => onChange(groups.filter((_, i) => i !== index))}>Remove group</button></div>
    {group.options.map((option, oi) => {
      const setOption = (patch) => setGroup(index, { options: group.options.map((o, i) => i === oi ? { ...o, ...patch } : o) });
      return <div className="adm-variant-option" key={option.id}><div className="adm-form-grid"><Field label="Option name" required value={option.name} onChange={(e) => setOption({ name: e.target.value })} /><Field label="Price (₹)" type="number" min="0" max="1000000" step="0.01" required value={option.price} onChange={(e) => setOption({ price: Number(e.target.value) })} /></div>
        <div className="adm-inline"><Check label="Available" checked={option.state === 'available' || !option.state} onChange={(e) => setOption({ state: e.target.checked ? 'available' : 'unavailable' })} /><button type="button" className="adm-text-danger" disabled={group.options.length === 1} onClick={() => setGroup(index, { options: group.options.filter((_, i) => i !== oi) })}>Remove option</button></div>
        <details><summary>Nested options &amp; add-ons</summary><MultiCheck options={addons.map((a) => ({ id: a.id, name: a.name }))} values={option.modifierGroupIds || []} onChange={(ids) => setOption({ modifierGroupIds: ids })} />{depth < 4 && <VariantEditor groups={option.groups || []} onChange={(nested) => setOption({ groups: nested })} addons={addons} depth={depth + 1} />}</details>
      </div>;
    })}<button type="button" className="adm-button adm-secondary" onClick={() => setGroup(index, { options: [...group.options, newOption()] })}>+ Add option</button>
  </div>)}<button type="button" className="adm-button adm-secondary" onClick={() => onChange([...groups, newGroup()])}>+ Add {depth ? 'nested ' : ''}variant group</button></div>;
}
export function ProductEditor({ initial, catalog, token, onSave, busy }) {
  const [form, setForm] = useState(initial || { name: '', desc: '', image: '', basePrice: 0, state: 'draft', isVeg: true, categorySlugs: [], tags: [], groups: [], modifierGroupIds: [] });
  const set = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));
  const addons = Object.values(catalog.modifierGroups);
  return <form onSubmit={(e) => { e.preventDefault(); onSave(form); }} className="adm-editor-form">
    <div className="adm-form-grid"><Field label="Product name" required maxLength="200" value={form.name} onChange={(e) => set('name', e.target.value)} /><Field label="Base price (₹)" required type="number" min="0.01" max="1000000" step="0.01" value={form.basePrice} onChange={(e) => set('basePrice', Number(e.target.value))} /></div>
    <Field label="Description"><textarea rows="3" maxLength="4000" value={form.desc || ''} onChange={(e) => set('desc', e.target.value)} /></Field>
    <ImageField value={form.image} onChange={(value) => set('image', value)} token={token} />
    <div className="adm-form-grid"><Field label="Availability"><select value={form.state || 'available'} onChange={(e) => set('state', e.target.value)}><option value="draft">Draft — hidden</option><option value="available">Published — available</option><option value="unavailable">Out of stock — hidden</option><option value="archived">Archived — hidden</option></select></Field><Field label="Tags" hint="Separate with commas" value={(form.tags || []).join(', ')} onChange={(e) => set('tags', e.target.value.split(',').map((t) => t.trim()))} /></div>
    <Check label="100% vegetarian product" checked={form.isVeg} onChange={(e) => set('isVeg', e.target.checked)} />
    <fieldset><legend>Categories <small>Select at least one</small></legend><MultiCheck options={catalog.categories.filter((c) => c.state !== 'archived').map((c) => ({ id: c.slug, name: c.name }))} values={form.categorySlugs} onChange={(value) => set('categorySlugs', value)} /></fieldset>
    <fieldset><legend>Sizes, flavours &amp; variants</legend><p className="adm-muted">Each group is a required choice. Leaf option prices replace the base price; separate groups are added together. Zero uses the base price.</p><VariantEditor groups={form.groups || []} onChange={(value) => set('groups', value)} addons={addons} /></fieldset>
    <fieldset><legend>Available party add-ons</legend><MultiCheck options={addons.map((a) => ({ id: a.id, name: a.name }))} values={form.modifierGroupIds || []} onChange={(value) => set('modifierGroupIds', value)} /></fieldset>
    <button className="adm-button adm-primary adm-save" disabled={busy || !form.categorySlugs.length}>{busy ? 'Saving…' : initial ? 'Save product changes' : 'Create product'}</button>
  </form>;
}
export function CategoryEditor({ initial, token, onSave, busy }) {
  const [form, setForm] = useState(initial || { name: '', slug: '', image: '', state: 'available', sortOrder: 0 });
  const set = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));
  return <form className="adm-editor-form" onSubmit={(e) => { e.preventDefault(); onSave(form); }}><Field label="Category name" required value={form.name} onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value, ...(!initial ? { slug: e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') } : {}) }))} /><Field label="Slug" required pattern="[a-zA-Z0-9_-]+" disabled={Boolean(initial)} value={form.slug} onChange={(e) => set('slug', e.target.value)} /><ImageField label="Category image" value={form.image} onChange={(value) => set('image', value)} token={token} /><div className="adm-form-grid"><Field label="Display order" type="number" min="0" value={form.sortOrder || 0} onChange={(e) => set('sortOrder', Number(e.target.value))} /><Field label="Visibility"><select value={form.state} onChange={(e) => set('state', e.target.value)}><option value="available">Visible</option><option value="draft">Hidden</option><option value="archived">Archived</option></select></Field></div><button className="adm-button adm-primary" disabled={busy}>{busy ? 'Saving…' : 'Save category'}</button></form>;
}
export function AddonEditor({ initial, onSave, busy }) {
  const [form, setForm] = useState(initial || { name: '', min: 0, max: 1, maxPerItem: 1, items: [{ id: uid('addon'), name: '', price: 0, state: 'available', isVeg: true }] });
  const set = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));
  return <form className="adm-editor-form" onSubmit={(e) => { e.preventDefault(); onSave(form); }}><Field label="Group name" required value={form.name} onChange={(e) => set('name', e.target.value)} /><div className="adm-form-grid">{[['min','Minimum selections'],['max','Maximum selections'],['maxPerItem','Maximum per option']].map(([key,label]) => <Field key={key} label={label} type="number" min={key === 'min' ? 0 : 1} max="30" value={form[key]} onChange={(e) => set(key, Number(e.target.value))} />)}</div>
    {form.items.map((item, index) => { const update = (patch) => set('items', form.items.map((i, n) => n === index ? { ...i, ...patch } : i)); return <div className="adm-variant-option" key={item.id}><div className="adm-form-grid"><Field label="Add-on name" required value={item.name} onChange={(e) => update({ name: e.target.value })} /><Field label="Price (₹)" type="number" min="0" step="0.01" required value={item.price} onChange={(e) => update({ price: Number(e.target.value) })} /></div><div className="adm-inline"><Check label="Available" checked={item.state === 'available'} onChange={(e) => update({ state: e.target.checked ? 'available' : 'unavailable' })} /><button type="button" disabled={form.items.length === 1} className="adm-text-danger" onClick={() => set('items', form.items.filter((_, n) => n !== index))}>Remove</button></div></div>; })}
    <button type="button" className="adm-button adm-secondary" onClick={() => set('items', [...form.items, { id: uid('addon'), name: '', price: 0, state: 'available', isVeg: true }])}>+ Add item</button><button className="adm-button adm-primary" disabled={busy}>{busy ? 'Saving…' : 'Save add-on group'}</button>
  </form>;
}
