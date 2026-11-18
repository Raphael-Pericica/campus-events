//only lets the request through if the logged in user has one of the allowed roles
//put it after requireAuth because it needs req.user to be set
//  router.post('/', requireAuth, requireRole('organiser', 'admin'), ...)
//not logged in gives 401 (from requireAuth), wrong role gives 403

const { ROLES } = require('../roles');

function requireRole(...roles) {
  //catch mistakes like requireRole() or requireRole(['admin']) when the app starts
  //instead of silently blocking everyone later
  if (roles.length === 0 || !roles.every(role => typeof role === 'string' && role.trim())) {
    throw new Error('requireRole needs at least one role name, e.g. requireRole("admin")');
  }

  //every name has to be a real role exactly like in roles.js
  //this also catches ' organiser' with a space which gets past the check above but would never match
  const unknown = roles.filter(role => !ROLES.includes(role));
  if (unknown.length > 0) {
    throw new Error(`requireRole got unknown role(s): ${unknown.join(', ')}. Valid roles: ${ROLES.join(', ')}`);
  }

  const allowed = new Set(roles);

  return function (req, res, next) {
    //if requireAuth wasnt put before this, treat it as not logged in rather than crashing
    if (!req.user) {
      return res.status(401).json({ error: 'Please log in' });
    }

    if (!allowed.has(req.user.role)) {
      return res.status(403).json({ error: 'You do not have permission to do this' });
    }

    next();
  };
}

module.exports = { requireRole };
