const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { scryptSync } = require('crypto');
const request = require('supertest');
const { createApp } = require('../src/app');
const { loadConfig } = require('../src/config');
const { loadCatalog } = require('../src/catalog');
const { createSiteStore, productSchema } = require('../src/admin/siteStore');
const { createLocalOrderStore } = require('../src/admin/localOrderStore');
const { createLocalAdminAuth } = require('../src/admin/localAuth');

function setup(t, extraConfig = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'mfc-admin-test-'));
  t.after(() => fs.rmSync(dir,{ recursive:true,force:true }));
  const config = { ...loadConfig({ NODE_ENV:'test' }), dataDir:dir, adminEmails:['owner@bakery.test'], supabaseConfigured:false, supabaseAuthConfigured:false, razorpayConfigured:false, ...extraConfig };
  const siteStore = createSiteStore({ file:path.join(dir,'storefront.json'),seed:loadCatalog(),config });
  const orderStore = createLocalOrderStore(path.join(dir,'orders.json'));
  const authService = { getUserFromToken:async (token) => token === 'owner-token' ? { id:'owner',email:'owner@bakery.test',email_confirmed_at:'2026-01-01' } : token === 'customer-token' ? { id:'customer',email:'customer@bakery.test',email_confirmed_at:'2026-01-01' } : null };
  const app = createApp({ config,siteStore,orderStore,authService,razorpayClient:null,disableRateLimit:true });
  return { app,config,siteStore,orderStore,dir };
}
const product = () => ({ name:'Test celebration cake',desc:'A test product',image:'https://example.com/cake.jpg',basePrice:150,state:'available',isVeg:true,categorySlugs:['regular-cakes'],tags:[],groups:[],modifierGroupIds:[] });
const owner = (req) => req.set('Authorization','Bearer owner-token');

test('all existing catalog products remain editable with the CMS schema', () => {
  for (const item of loadCatalog().items) assert.equal(productSchema.safeParse(item).success,true,`Schema should accept ${item.name}`);
});
test('management APIs reject unauthenticated users and customers', async (t) => {
  const { app } = setup(t);
  await request(app).get('/api/admin/site').expect(401);
  await request(app).post('/api/admin/products').send({ revision:1,data:product() }).expect(401);
  await request(app).get('/api/admin/site').set('Authorization','Bearer customer-token').expect(403);
  await request(app).put('/api/admin/settings').set('Authorization','Bearer customer-token').send({}).expect(403);
  await request(app).post('/api/admin/media').send({}).expect(401);
});
test('products persist, appear publicly, reject stale writes and can be archived', async (t) => {
  const { app,dir,config } = setup(t);
  const created = await owner(request(app).post('/api/admin/products')).send({ revision:1,data:product() }).expect(200);
  assert.equal(created.body.revision,2);
  const id = created.body.catalog.items[0].id;
  const publicCatalog = await request(app).get('/api/catalog').expect(200);
  assert.equal(publicCatalog.body.items.find((i) => i.id === id).basePrice,150);
  assert.equal(publicCatalog.body.audit,undefined);
  await owner(request(app).patch(`/api/admin/products/${id}`)).send({ revision:1,data:{ ...product(),basePrice:1 } }).expect(409);
  await owner(request(app).patch(`/api/admin/products/${id}`)).send({ revision:2,data:{ ...product(),basePrice:-5 } }).expect(400);
  await owner(request(app).patch(`/api/admin/products/${id}`)).send({ revision:2,data:{ ...product(),state:'archived' } }).expect(200);
  assert.equal((await request(app).get('/api/catalog')).body.items.some((i) => i.id === id),false);
  const reopened = createSiteStore({ file:path.join(dir,'storefront.json'),seed:loadCatalog(),config });
  assert.equal(reopened.get().catalog.items.find((i) => i.id === id).state,'archived');
  assert.equal(reopened.get().audit.length,2);
});
test('new categories, nested variants and add-ons are validated', async (t) => {
  const { app } = setup(t);
  const category = { name:'Celebrations',slug:'celebrations',image:'',state:'available',sortOrder:12 };
  await owner(request(app).post('/api/admin/categories')).send({ revision:1,data:category }).expect(200);
  await owner(request(app).post('/api/admin/categories')).send({ revision:2,data:category }).expect(409);
  await owner(request(app).post('/api/admin/products')).send({ revision:2,data:{ ...product(),modifierGroupIds:['does-not-exist'] } }).expect(400);
  const addon = await owner(request(app).post('/api/admin/addons')).send({ revision:2,data:{ name:'Candles',min:0,max:2,maxPerItem:1,items:[{ id:'candle_1',name:'Gold candle',price:25,state:'available',isVeg:true }] } }).expect(200);
  const addonId = Object.keys(addon.body.catalog.modifierGroups).find((id) => addon.body.catalog.modifierGroups[id].name === 'Candles');
  await owner(request(app).post('/api/admin/products')).send({ revision:3,data:{ ...product(),categorySlugs:['celebrations'],modifierGroupIds:[addonId],groups:[{ id:'size',name:'Size',options:[{ id:'half',name:'Half kg',price:250,state:'available',groups:[],modifierGroupIds:[] }] }] } }).expect(200);
  await owner(request(app).patch('/api/admin/categories/celebrations')).send({ revision:4,data:{ ...category,state:'archived' } }).expect(400);
  assert.equal((await request(app).get('/api/catalog')).body.categories.find((c) => c.slug === 'celebrations').count,1);
});
test('CMS delivery settings control server pricing and order pause; local orders persist', async (t) => {
  const { app,siteStore,dir } = setup(t);
  const created = await owner(request(app).post('/api/admin/products')).send({ revision:1,data:product() }).expect(200);
  const id = created.body.catalog.items[0].id;
  const settings = { ...siteStore.get().catalog.outlet,minOrderAmount:10,deliveryFeeInr:55,freeDeliveryThresholdInr:1000,acceptingOrders:true };
  await owner(request(app).put('/api/admin/settings')).send({ revision:2,data:settings }).expect(200);
  const payload = { customer:{ name:'Test Customer',phone:'9876543210',address:'Test house, Greater Noida' },paymentMethod:'cod',items:[{ itemId:id,qty:1,selectedVariants:{},addons:[] }] };
  const order = await request(app).post('/api/orders').send(payload).expect(201);
  assert.equal(order.body.order.total,205);
  assert.equal((await owner(request(app).get('/api/admin/orders'))).body.orders.length,1);
  const reopened = createLocalOrderStore(path.join(dir,'orders.json'));
  assert.equal((await reopened.getOrderById(order.body.order.id)).customer.name,'Test Customer');
  await owner(request(app).patch(`/api/admin/orders/${order.body.order.id}/status`)).send({ status:'delivered' }).expect(409);
  await owner(request(app).patch(`/api/admin/orders/${order.body.order.id}/status`)).send({ status:'confirmed' }).expect(200);
  await owner(request(app).put('/api/admin/settings')).send({ revision:3,data:{ ...settings,acceptingOrders:false } }).expect(200);
  await request(app).post('/api/orders').send(payload).expect(409);
});
test('media upload validates bytes and exposes only generated image files', async (t) => {
  const { app,dir } = setup(t);
  await owner(request(app).post('/api/admin/media')).send({ data:'data:image/svg+xml;base64,PHN2Zz4=' }).expect(400);
  await owner(request(app).post('/api/admin/media')).send({ data:'data:image/png;base64,PGh0bWw+PC9odG1sPg==' }).expect(400);
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j7RYAAAAASUVORK5CYII=';
  const upload = await owner(request(app).post('/api/admin/media')).send({ data:`data:image/png;base64,${png}` }).expect(201);
  assert.match(upload.body.url,/^\/uploads\/[a-f0-9-]+\.png$/);
  assert.equal(fs.existsSync(path.join(dir,'uploads',upload.body.url.split('/').pop())),true);
  await request(app).get(upload.body.url).expect('Content-Type',/image\/png/).expect(200);
});
test('local owner login requires a password, is loopback-only, expires on logout and is disabled in production', async () => {
  const password = 'test-only-password';
  const config = { localAdminEnabled:true,isProduction:false,localAdminUsername:'admin',localAdminPasswordHash:`salt:${scryptSync(password,'salt',64).toString('hex')}` };
  const auth = createLocalAdminAuth(config), req = { socket:{ remoteAddress:'127.0.0.1' },headers:{} };
  assert.equal(await auth.login(req,'admin','wrong'),null);
  assert.equal(await auth.login({ ...req,socket:{ remoteAddress:'192.0.2.1' } },'admin',password),null);
  const result = await auth.login(req,'admin',password); assert.ok(result.token);
  req.headers.authorization = `Bearer ${result.token}`; assert.equal(auth.resolve(req).localAdmin,true);
  auth.logout(req); assert.equal(auth.resolve(req),null);
  assert.equal(createLocalAdminAuth({ ...config,isProduction:true }).enabled,false);
});


test('local HTTP sessions are rejected after logout and expose no password hashes', async (t) => {
  const password = 'test-local-password';
  const { app } = setup(t, { localAdminEnabled:true,localAdminUsername:'admin',localAdminPasswordHash:`salt:${scryptSync(password,'salt',64).toString('hex')}` });
  await request(app).post('/api/admin/auth/login').send({ username:'admin',password:'wrong' }).expect(401);
  const login = await request(app).post('/api/admin/auth/login').send({ username:'admin',password }).expect(200);
  const token = login.body.token;
  assert.ok(token.startsWith('local_'));
  assert.equal(login.body.localAdminPasswordHash,undefined);
  await request(app).get('/api/admin/session').set('Authorization',`Bearer ${token}`).expect(200);
  await request(app).post('/api/admin/auth/logout').set('Authorization',`Bearer ${token}`).expect(200);
  await request(app).get('/api/admin/session').set('Authorization',`Bearer ${token}`).expect(401);
  await request(app).get('/api/admin/site').set('Authorization','Bearer local_expired').expect(401);
});

test('content edits are visible on the public catalog and preserve missing-feature validation', async (t) => {
  const { app,siteStore } = setup(t);
  const content = { ...siteStore.get().catalog.content, heroMode:'custom', heroTitle:'Your new cake collection', showBestsellers:false };
  await owner(request(app).put('/api/admin/content')).send({ revision:1,data:content }).expect(200);
  const result = await request(app).get('/api/catalog').expect(200);
  assert.equal(result.body.content.heroTitle,'Your new cake collection');
  assert.equal(result.body.content.showBestsellers,false);
  await owner(request(app).put('/api/admin/content')).send({ revision:2,data:{ ...content,featuredProductIds:['missing-product'] } }).expect(400);
});
