const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');
const { z } = require('zod');

const text = (max = 200) => z.string().trim().max(max);
const identifier = z.string().min(1).max(100).regex(/^[a-zA-Z0-9_-]+$/);
const price = z.number().finite().min(0).max(1000000);
const mediaUrl = z.string().max(2000).refine((value) => !value || /^https?:\/\//i.test(value) || /^\/uploads\/[a-zA-Z0-9.-]+$/.test(value), 'Use an http(s) image URL or upload an image.');
const webUrl = z.string().max(2000).refine((value) => !value || /^https?:\/\//i.test(value), 'Use a complete http(s) URL.');
const availability = z.enum(['available', 'unavailable', 'draft', 'archived']);
const groupSchema = z.lazy(() => z.object({
  id: identifier, name: text(100).min(1), label: text(100).optional(), min: z.number().int().min(0).max(1).default(1), max: z.number().int().min(1).max(1).default(1),
  options: z.array(z.object({ id: identifier, name: text(120).min(1), price, isDefault: z.boolean().optional(), state: availability.default('available'), modifierGroupIds: z.array(identifier).max(30).default([]), groups: z.array(groupSchema).max(10).default([]) })).min(1).max(50),
}));
const productSchema = z.object({
  name: text(200).min(1), desc: text(4000).default(''), image: mediaUrl,
  basePrice: price.refine((value) => value > 0, 'Price must be greater than zero.'),
  state: availability.default('draft'), isVeg: z.boolean().default(true),
  categorySlugs: z.array(identifier).min(1).max(15), tags: z.array(text(80)).max(30).default([]),
  groups: z.array(groupSchema).max(10).default([]), modifierGroupIds: z.array(identifier).max(30).default([]),
});
const categorySchema = z.object({ name: text(120).min(1), slug: identifier, image: mediaUrl, state: availability.default('available'), sortOrder: z.number().int().min(0).max(10000).default(0) });
const modifierSchema = z.object({ name: text(100).min(1), min: z.number().int().min(0).max(30), max: z.number().int().min(1).max(30), maxPerItem: z.number().int().min(1).max(20).default(1), items: z.array(z.object({ id: identifier, name: text(150).min(1), price, state: availability.default('available'), isVeg: z.boolean().default(true) })).min(1).max(100) }).refine((g) => g.min <= g.max, 'Minimum selections cannot exceed maximum selections.');
const settingsSchema = z.object({
  name: text(150).min(1), tagline: text(2000), address: text(500).min(1), locality: text(150).min(1), city: text(100).min(1), postalCode: text(20).min(1), phone: text(30).min(5),
  mapsUrl: webUrl, zomatoUrl: webUrl, logoUrl: mediaUrl.default(''),
  minOrderAmount: price, deliveryFeeInr: price, freeDeliveryThresholdInr: price,
  acceptingOrders: z.boolean(), codEnabled: z.boolean(), onlinePayments: z.boolean(),
  openingHoursToday: text(100), openingHours: z.array(z.object({ days: text(100).min(1), timing: text(150).min(1) })).min(1).max(14),
  nearbyAreas: z.array(text(100)).max(50), socialLinks: z.object({ instagram: webUrl, facebook: webUrl, youtube: webUrl }),
  fssai: text(80).default(''),
});
const contentSchema = z.object({
  heroMode: z.enum(['reference', 'custom']), heroImage: mediaUrl.default(''), heroTitle: text(200).min(1), heroAccent: text(200), heroDescription: text(2000),
  announcement: text(200), collectionTitle: text(150).min(1), collectionSubtitle: text(500), bestsellerTitle: text(150).min(1),
  menuTitle: text(150).min(1), calloutTitle: text(200).min(1), calloutDescription: text(1000),
  showCollections: z.boolean(), showBestsellers: z.boolean(), showCallout: z.boolean(),
  featuredCategorySlugs: z.array(identifier).max(12), featuredProductIds: z.array(identifier).max(5),
});
const defaults = {
  heroMode: 'reference', heroImage: '', heroTitle: 'Celebration Cakes & Warm', heroAccent: 'Desserts, Baked Fresh Daily', heroDescription: '',
  announcement: '', collectionTitle: 'Find your kind of sweet.', collectionSubtitle: 'From little cravings to big celebrations, there’s something for you.',
  bestsellerTitle: 'A few sweet favourites.', menuTitle: 'Baked with love. Picked by you.', calloutTitle: 'Make their day a little sweeter.', calloutDescription: 'Choose a designer cake, add a personal message, and let the celebrations begin.',
  showCollections: true, showBestsellers: true, showCallout: true,
  featuredCategorySlugs: ['mfc-designer-cakes', 'regular-cakes', 'pastries', 'waffles', 'jar-cakes', 'gift-hampers'], featuredProductIds: [],
};
function fail(message, status = 400) { const error = new Error(message); error.status = status; throw error; }
function parse(schema, value) { const parsed = schema.safeParse(value); if (!parsed.success) fail(parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')); return parsed.data; }
function writeAtomic(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const temp = `${file}.${randomUUID()}.tmp`;
  try { fs.writeFileSync(temp, JSON.stringify(data, null, 2), { mode: 0o600 }); fs.renameSync(temp, file); }
  catch (error) { if (fs.existsSync(temp)) fs.unlinkSync(temp); throw error; }
}
const clone = (data) => JSON.parse(JSON.stringify(data));
function normalize(catalog) {
  for (const item of catalog.items) {
    const categories = catalog.categories.filter((c) => item.categorySlugs.includes(c.slug));
    item.categories = categories.map((c) => c.name); item.primaryCategory = categories[0]?.name || ''; item.primaryCategorySlug = categories[0]?.slug || '';
    item.hasVariants = item.groups?.length > 0; item.hasModifiers = item.modifierGroupIds?.length > 0; item.isCustomizable = item.hasVariants || item.hasModifiers;
    const ranges = (groups) => (groups || []).map((g) => {
      const values = g.options.filter((o) => o.state === 'available' || !o.state).map((o) => o.groups?.length ? ranges(o.groups) : [o.price, o.price]);
      return values.length ? [Math.min(...values.map((v) => v[0])), Math.max(...values.map((v) => v[1]))] : [item.basePrice, item.basePrice];
    }).reduce((a, v) => [a[0] + v[0], a[1] + v[1]], [0, 0]);
    [item.minPrice, item.maxPrice] = item.hasVariants ? ranges(item.groups).map((value) => value || item.basePrice) : [item.basePrice, item.basePrice];
  }
  for (const category of catalog.categories) {
    const items = catalog.items.filter((i) => i.categorySlugs.includes(category.slug) && i.state === 'available');
    category.itemIds = items.map((i) => i.id); category.count = items.length;
    category.minPrice = items.length ? Math.min(...items.map((i) => i.minPrice || i.basePrice)) : 0;
  }
  catalog.categories.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
  catalog.outlet.minOrderDisplay = `₹${catalog.outlet.minOrderAmount}`;
  return catalog;
}
function createSiteStore({ file, seed, config }) {
  let state = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {
    revision: 1, updatedAt: null, audit: [], catalog: { ...clone(seed), content: clone(defaults) },
  };
  state.catalog.content = { ...defaults, ...state.catalog.content };
  state.catalog.outlet = { deliveryFeeInr: config.deliveryFeeInr, freeDeliveryThresholdInr: config.freeDeliveryThresholdInr, acceptingOrders: true, codEnabled: true, logoUrl: '', socialLinks: { instagram: '', facebook: '', youtube: '' }, ...state.catalog.outlet };
  state.catalog.categories = state.catalog.categories.map((c, index) => ({ state: 'available', sortOrder: index, ...c }));
  normalize(state.catalog);
  function transact(expectedRevision, actor, action, mutate) {
    if (!Number.isInteger(expectedRevision) || expectedRevision !== state.revision) fail('Someone changed the store. Refresh and try again to avoid overwriting their changes.', 409);
    const next = clone(state); mutate(next.catalog); normalize(next.catalog);
    next.revision++; next.updatedAt = new Date().toISOString();
    next.audit = [{ id: randomUUID(), at: next.updatedAt, actor, action }, ...(next.audit || [])].slice(0, 200);
    writeAtomic(file, next); state = next; return clone(state);
  }
  function validateProduct(product, catalog) {
    if (product.categorySlugs.some((slug) => !catalog.categories.find((c) => c.slug === slug && c.state !== 'archived'))) fail('Select existing, non-archived categories.');
    const groupIds = new Set(), optionIds = new Set();
    const checkModifiers = (ids) => { if (ids.some((id) => !catalog.modifierGroups[id])) fail('An add-on group no longer exists.'); };
    checkModifiers(product.modifierGroupIds);
    function visit(groups, depth = 0) {
      if (depth > 4) fail('Variant nesting cannot exceed 5 levels.');
      for (const group of groups) {
        if (groupIds.has(group.id)) fail('Variant group IDs must be unique.'); groupIds.add(group.id);
        for (const opt of group.options) { if (optionIds.has(opt.id)) fail('Variant option IDs must be unique.'); optionIds.add(opt.id); checkModifiers(opt.modifierGroupIds); visit(opt.groups, depth + 1); }
      }
    }
    visit(product.groups);
  }
  return {
    get: () => clone(state), getCatalog: () => clone(state.catalog),
    product(id, body, revision, actor) { const product = parse(productSchema, body); return transact(revision, actor, `${id ? 'Updated' : 'Created'} product: ${product.name}`, (catalog) => {
      validateProduct(product, catalog); const index = catalog.items.findIndex((i) => i.id === id);
      if (id && index < 0) fail('Product not found.', 404);
      if (index >= 0) catalog.items[index] = { ...catalog.items[index], ...product, updatedAt: new Date().toISOString() };
      else catalog.items.unshift({ ...product, id: `prd_${randomUUID()}`, subcategories: [], createdAt: new Date().toISOString() });
    }); },
    category(id, body, revision, actor) { const category = parse(categorySchema, body); return transact(revision, actor, `${id ? 'Updated' : 'Created'} category: ${category.name}`, (catalog) => {
      if (id && id !== category.slug) fail('Category slug cannot be changed after creation.');
      const index = catalog.categories.findIndex((c) => c.slug === category.slug);
      if (!id && index >= 0) fail('A category with this slug already exists.', 409);
      if (id && index < 0) fail('Category not found.', 404);
      if (category.state === 'archived' && catalog.items.some((i) => i.state !== 'archived' && i.categorySlugs.includes(category.slug))) fail('Reassign or archive this category’s products before archiving it.');
      if (index >= 0) catalog.categories[index] = { ...catalog.categories[index], ...category }; else catalog.categories.push({ ...category, subcategories: [] });
    }); },
    modifier(id, body, revision, actor) { const modifier = parse(modifierSchema, body); return transact(revision, actor, `${id ? 'Updated' : 'Created'} add-on group: ${modifier.name}`, (catalog) => {
      if (id && !catalog.modifierGroups[id]) fail('Add-on group not found.', 404);
      if (new Set(modifier.items.map((i) => i.id)).size !== modifier.items.length) fail('Add-on IDs must be unique.');
      const key = id || `mg_${randomUUID()}`; catalog.modifierGroups[key] = { ...modifier, id: key, label: modifier.name };
    }); },
    settings(body, revision, actor) { const outlet = parse(settingsSchema, body); return transact(revision, actor, 'Updated store and delivery settings', (catalog) => { catalog.outlet = { ...catalog.outlet, ...outlet }; }); },
    content(body, revision, actor) { const content = parse(contentSchema, body); return transact(revision, actor, 'Updated website content', (catalog) => {
      if (content.featuredProductIds.some((id) => !catalog.items.some((i) => i.id === id))) fail('Featured product not found.');
      if (content.featuredCategorySlugs.some((slug) => !catalog.categories.some((c) => c.slug === slug))) fail('Featured category not found.');
      catalog.content = content;
    }); },
  };
}
module.exports = { createSiteStore, writeAtomic, productSchema, groupSchema };
