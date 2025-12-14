const jwt = require('jsonwebtoken');
const User = require('../models/User'); // Optional but good practice

const protect = async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      // 1. Get token from header
      token = req.headers.authorization.split(' ')[1];

      // 2. Verify token
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      // 3. CRITICAL: Attach the decoded user payload to the request object
      // The decoded object contains { id: '...', role: 'Admin', ... }
      req.user = decoded;
      
      // We are logged in and authenticated, continue to the next step (e.g., the adminOnly check)
      return next();

    } catch (error) {
      console.error('TOKEN VERIFICATION FAILED:', error.message);
      return res.status(401).json({ message: 'Not authorized, token failed' });
    }
  }

  // If we reach here, it means the 'Authorization' header was missing or didn't have a Bearer token.
  return res.status(401).json({ message: 'Not authorized, no token' });
};

module.exports = protect;