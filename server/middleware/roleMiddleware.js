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

module.exports = { adminOnly };