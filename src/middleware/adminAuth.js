const adminAuthMiddleware = (req, res, next) => {
    if (!req.customer) {
        return res.status(401).json({ error: 'Authentication required' });
    }

    if (req.customer.role !== 'ADMIN') {
        return res.status(403).json({ error: 'Admin access required' });
    }

    next();
};

module.exports = adminAuthMiddleware;
