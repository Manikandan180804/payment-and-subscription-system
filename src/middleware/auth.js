const jwt = require('jsonwebtoken');
const prisma = require('../config/database');

const authMiddleware = async (req, res, next) => {
    try {
        // Get token from header
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'No token provided' });
        }

        const token = authHeader.substring(7);

        // Verify token
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        // Get user from database
        const customer = await prisma.customer.findUnique({
            where: { id: decoded.customerId },
            select: {
                id: true,
                email: true,
                name: true,
                role: true,
                stripeCustomerId: true
            }
        });

        if (!customer) {
            return res.status(401).json({ error: 'Invalid token' });
        }

        // Attach customer to request
        req.customer = customer;
        next();
    } catch (error) {
        if (error.name === 'JsonWebTokenError') {
            return res.status(401).json({ error: 'Invalid token' });
        }
        if (error.name === 'TokenExpiredError') {
            return res.status(401).json({ error: 'Token expired' });
        }
        return res.status(500).json({ error: 'Authentication error' });
    }
};

module.exports = authMiddleware;
