const jwt = require('jsonwebtoken');

const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN
  
  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }
  
  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid or expired token' });
    }
    
    req.user = user;
    next();
  });
};

const authenticateWorker = (req, res, next) => {
  authenticateToken(req, res, (err) => {
    if (err) return next(err);
    
    if (req.user.userType !== 'worker') {
      return res.status(403).json({ error: 'Worker access required' });
    }
    
    next();
  });
};

const authenticateJobOwner = (req, res, next) => {
  authenticateToken(req, res, (err) => {
    if (err) return next(err);
    
    if (req.user.userType !== 'jobOwner') {
      return res.status(403).json({ error: 'Job owner access required' });
    }
    
    next();
  });
};

const optionalAuth = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  
  if (token) {
    jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
      if (!err) {
        req.user = user;
      }
      next();
    });
  } else {
    next();
  }
};

module.exports = {
  authenticateToken,
  authenticateWorker,
  authenticateJobOwner,
  optionalAuth
};
