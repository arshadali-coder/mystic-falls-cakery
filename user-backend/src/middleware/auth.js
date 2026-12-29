function extractBearerToken(req) {
  const header = req.headers.authorization || '';
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match) return { malformed: true };
  return { token: match[1].trim() };
}

function createAuthMiddleware({ authService, config }) {
  async function resolveUser(req, res, next, required) {
    const parsed = extractBearerToken(req);
    if (!parsed) {
      if (required) {
        return res.status(401).json({
          error: 'Authentication required. Please sign in with Google.',
          code: 'AUTH_REQUIRED',
        });
      }
      req.user = null;
      return next();
    }

    if (parsed.malformed || !parsed.token) {
      return res.status(401).json({
        error: 'Malformed Authorization header.',
        code: 'INVALID_AUTH_HEADER',
      });
    }

    if (!authService) {
      return res.status(503).json({
        error: 'Authentication service is not configured on the server.',
        code: 'AUTH_NOT_CONFIGURED',
      });
    }

    try {
      const user = await authService.getUserFromToken(parsed.token);
      if (!user) {
        return res.status(401).json({
          error: 'Invalid or expired session. Please sign in again.',
          code: 'INVALID_TOKEN',
        });
      }
      req.user = user;
      return next();
    } catch (err) {
      return next(err);
    }
  }

  function optionalAuth(req, res, next) {
    return resolveUser(req, res, next, false);
  }

  function requireAuth(req, res, next) {
    return resolveUser(req, res, next, true);
  }

  function requireAdmin(req, res, next) {
    return resolveUser(req, res, (err) => {
      if (err) return next(err);
      if (!req.user) {
        return res.status(401).json({
          error: 'Admin authentication required.',
          code: 'AUTH_REQUIRED',
        });
      }
      const email = String(req.user.email || '').trim().toLowerCase();
      const emailVerified = Boolean(
        req.user.email_confirmed_at ||
          req.user.confirmed_at ||
          req.user.user_metadata?.email_verified
      );

      if (!email || !emailVerified) {
        return res.status(403).json({
          error: 'A verified email account is required for admin access.',
          code: 'EMAIL_NOT_VERIFIED',
        });
      }

      if (!config.adminEmails || config.adminEmails.length === 0) {
        return res.status(403).json({
          error: 'Admin access is disabled because ADMIN_EMAILS is not configured.',
          code: 'ADMIN_ALLOWLIST_EMPTY',
        });
      }

      if (!config.adminEmails.includes(email)) {
        return res.status(403).json({
          error: 'Your account is not authorized to access the admin dashboard.',
          code: 'FORBIDDEN_ADMIN',
        });
      }

      return next();
    }, true);
  }

  return {
    optionalAuth,
    requireAuth,
    requireAdmin,
  };
}

module.exports = {
  createAuthMiddleware,
};
