const adminOnly = (req, res, next) => {
  // Check if user exists
  if (!req.user || !req.user.role) {
    return res.status(403).json({ message: 'Access denied. No role found.' });
  }

  // Convert to lowercase to match 'admin', 'Admin', or 'ADMIN'
  const role = req.user.role.toLowerCase();

  if (role === 'admin' || role === 'shopkeeper') {
    next();
  } else {
    res.status(403).json({ 
      message: `Access denied. You are a ${req.user.role}, but this action requires Admin.` 
    });
  }
};

const kitchenOrAdmin = (req, res, next) => {
  if (!req.user || !req.user.role) {
    return res.status(403).json({ message: 'Access denied. No role found.' });
  }

  const role = req.user.role.toLowerCase();

  if (role === 'admin' || role === 'shopkeeper' || role === 'kitchen') {
    next();
  } else {
    res.status(403).json({
      message: `Access denied. You are a ${req.user.role}, but this action requires Kitchen or Admin.`
    });
  }
};

const receptionOrAdmin = (req, res, next) => {
  if (!req.user || !req.user.role) {
    return res.status(403).json({ message: 'Access denied. No role found.' });
  }

  const role = req.user.role.toLowerCase();

  if (role === 'admin' || role === 'shopkeeper' || role === 'reception') {
    next();
  } else {
    res.status(403).json({
      message: `Access denied. You are a ${req.user.role}, but this action requires Reception or Admin.`
    });
  }
};

module.exports = { adminOnly, kitchenOrAdmin, receptionOrAdmin };