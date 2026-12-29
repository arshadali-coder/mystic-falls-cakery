const express = require('express');
const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');
const { isLoopback } = require('./localAuth');

function installAdminRoutes(app, { config, siteStore, orderStore, requireAdmin, localAuth, loginLimiter }) {
  app.get('/api/admin/auth/options', (req, res) => res.json({ local: localAuth.enabled && isLoopback(req), google: config.supabaseAuthConfigured }));
  app.post('/api/admin/auth/login', loginLimiter, async (req, res, next) => {
    try {
      const { username, password } = req.body || {};
      if (typeof username !== 'string' || typeof password !== 'string' || password.length > 256) return res.status(400).json({ error: 'Enter your username and password.' });
      const session = await localAuth.login(req, username.trim(), password);
      if (!session) return res.status(401).json({ error: 'Invalid credentials or local admin login is unavailable.' });
      return res.json(session);
    } catch (err) { return next(err); }
  });
  app.post('/api/admin/auth/logout', (req, res) => { localAuth.logout(req); res.json({ ok: true }); });
  const router = express.Router();
  router.use(requireAdmin);
  router.get('/session', (req, res) => res.json({ user: { email: req.user.email, local: Boolean(req.user.localAdmin) } }));
  router.get('/integrations', (req, res) => res.json({ database: config.supabaseConfigured ? 'supabase' : orderStore ? 'local' : 'unconfigured', payments: config.razorpayConfigured, webhook: config.razorpayWebhookConfigured, google: config.supabaseAuthConfigured, adminEmails: config.adminEmails, localLogin: localAuth.enabled, catalogStorage: 'persistent-file', orderLimit: config.supabaseConfigured ? 250 : null }));
  router.get('/site', (req, res) => { if (!siteStore) return res.status(503).json({ error: 'Store management is unavailable.' }); return res.json(siteStore.get()); });
  router.get('/backup', (req, res) => { if (!siteStore) return res.status(503).json({ error: 'Store management is unavailable.' }); res.set('Content-Disposition', 'attachment; filename="bakery-catalog-backup.json"').json(siteStore.get()); });
  const mutate = (handler) => (req, res, next) => {
    try { if (!siteStore) return res.status(503).json({ error: 'Store management is unavailable.' }); return res.json(handler(req)); }
    catch (err) { return next(err); }
  };
  for (const [route, method] of [['products', 'product'], ['categories', 'category'], ['addons', 'modifier']]) {
    router.post(`/${route}`, mutate((req) => siteStore[method](null, req.body.data, req.body.revision, req.user.email)));
    router.patch(`/${route}/:id`, mutate((req) => siteStore[method](req.params.id, req.body.data, req.body.revision, req.user.email)));
  }
  router.put('/settings', mutate((req) => siteStore.settings(req.body.data, req.body.revision, req.user.email)));
  router.put('/content', mutate((req) => siteStore.content(req.body.data, req.body.revision, req.user.email)));
  router.post('/media', (req, res, next) => {
    try {
      const { data } = req.body || {};
      if (typeof data !== 'string' || data.length > 5600000) return res.status(400).json({ error: 'Upload a PNG, JPEG or WebP image up to 4 MB.' });
      const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=\r\n]+)$/.exec(data);
      if (!match) return res.status(400).json({ error: 'Only PNG, JPEG and WebP images are accepted.' });
      const buffer = Buffer.from(match[2], 'base64');
      const kind = match[1];
      const valid = kind === 'png' ? buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) : kind === 'jpeg' ? buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255 : buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP';
      if (!valid || buffer.length < 12 || buffer.length > 4 * 1024 * 1024) return res.status(400).json({ error: 'Invalid image or image exceeds 4 MB.' });
      const directory = path.join(config.dataDir, 'uploads'); fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
      const filename = `${randomUUID()}.${kind === 'jpeg' ? 'jpg' : kind}`;
      fs.writeFileSync(path.join(directory, filename), buffer, { mode: 0o600 });
      return res.status(201).json({ url: `/uploads/${filename}` });
    } catch (err) { return next(err); }
  });
  app.use('/api/admin', router);
}
module.exports = { installAdminRoutes };
