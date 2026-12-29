const crypto = require('crypto');
const { promisify } = require('util');
const scrypt = promisify(crypto.scrypt);
const isLoopback = (req) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
function createLocalAdminAuth(config) {
  const sessions = new Map();
  const enabled = Boolean(config.localAdminEnabled && !config.isProduction && config.localAdminPasswordHash);
  return {
    enabled,
    async login(req, username, password) {
      if (!enabled || !isLoopback(req)) return null;
      const [salt, encoded] = config.localAdminPasswordHash.split(':');
      if (!salt || !encoded) return null;
      const actual = await scrypt(password, salt, 64);
      const expected = Buffer.from(encoded, 'hex');
      if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected) || username !== config.localAdminUsername) return null;
      const now = Date.now(); for (const [token, value] of sessions) if (value.expiresAt <= now) sessions.delete(token);
      const token = `local_${crypto.randomBytes(32).toString('base64url')}`;
      sessions.set(token, { expiresAt: now + 8 * 60 * 60 * 1000 });
      return { token, expiresAt: new Date(now + 8 * 60 * 60 * 1000).toISOString(), username: config.localAdminUsername };
    },
    resolve(req) {
      if (!enabled || !isLoopback(req)) return null;
      const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
      const session = sessions.get(token);
      if (!session || session.expiresAt <= Date.now()) { sessions.delete(token); return null; }
      return { id: 'local-owner', email: config.localAdminUsername, localAdmin: true };
    },
    logout(req) { sessions.delete((req.headers.authorization || '').replace(/^Bearer\s+/i, '')); },
  };
}
module.exports = { createLocalAdminAuth, isLoopback };
