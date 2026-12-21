const jwt = require('jsonwebtoken');

function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!token) {
    return res.status(401).json({ message: 'Authentication token is required.' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    return next();
  } catch {
    return res.status(401).json({ message: 'Invalid or expired token.' });
  }
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ message: 'Admin access is required.' });
  }
  return next();
}

function requireTaOrAdmin(req, res, next) {
  if (!['admin', 'ta'].includes(req.user?.role)) {
    return res.status(403).json({ message: 'Access denied.' });
  }
  return next();
}

function requireEventCreator(req, res, next) {
  if (!['admin', 'ta', 'event_user'].includes(req.user?.role)) {
    return res.status(403).json({ message: 'Access denied.' });
  }
  return next();
}

const requirePortalRead = requireEventCreator;

module.exports = { authenticate, requireAdmin, requireTaOrAdmin, requireEventCreator, requirePortalRead };
