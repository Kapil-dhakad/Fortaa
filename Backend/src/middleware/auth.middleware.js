const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'fortaa_super_secret_jwt_key_2026';

function extractToken(req) {
  return (
    req.cookies?.token ||
    (req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.split(' ')[1]
      : null)
  );
}

function authMiddleware(req, res, next) {
  try {
    const token = extractToken(req);

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Access denied. No authentication token provided.',
      });
    }

    const decoded = jwt.verify(token, JWT_SECRET);
    req.userId = decoded.id;
    next();
  } catch {
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired token.',
    });
  }
}

function optionalAuthMiddleware(req, res, next) {
  try {
    const token = extractToken(req);
    if (token) {
      const decoded = jwt.verify(token, JWT_SECRET);
      req.userId = decoded.id;
    }
  } catch {
    // Public endpoints continue gracefully if an optional token is stale/absent
  }
  next();
}

authMiddleware.optionalAuth = optionalAuthMiddleware;
module.exports = authMiddleware;
