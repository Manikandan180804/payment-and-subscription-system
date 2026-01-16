const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../config/database');
const authMiddleware = require('../middleware/auth');

const router = express.Router();

/**
 * Register new customer
 */
router.post('/register', async (req, res) => {
    try {
        const { email, name, password } = req.body;

        // Validate input
        if (!email || !name || !password) {
            return res.status(400).json({ error: 'All fields are required' });
        }

        // Check if customer already exists
        const existingCustomer = await prisma.customer.findUnique({
            where: { email }
        });

        if (existingCustomer) {
            return res.status(400).json({ error: 'Email already registered' });
        }

        // Hash password
        const passwordHash = await bcrypt.hash(password, 10);

        // Create customer
        const customer = await prisma.customer.create({
            data: {
                email,
                name,
                passwordHash
            },
            select: {
                id: true,
                email: true,
                name: true,
                role: true
            }
        });

        // Generate JWT token
        const token = jwt.sign(
            { customerId: customer.id },
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
        );

        res.status(201).json({
            customer,
            token
        });
    } catch (error) {
        console.error('Error registering customer:', error);
        res.status(500).json({ error: 'Registration failed' });
    }
});

/**
 * Login
 */
router.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        // Validate input
        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password are required' });
        }

        // Find customer
        const customer = await prisma.customer.findUnique({
            where: { email }
        });

        if (!customer) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        // Verify password
        const isValidPassword = await bcrypt.compare(password, customer.passwordHash);

        if (!isValidPassword) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        // Generate JWT token
        const token = jwt.sign(
            { customerId: customer.id },
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
        );

        res.json({
            customer: {
                id: customer.id,
                email: customer.email,
                name: customer.name,
                role: customer.role
            },
            token
        });
    } catch (error) {
        console.error('Error logging in:', error);
        res.status(500).json({ error: 'Login failed' });
    }
});

/**
 * Get current customer profile
 */
router.get('/me', authMiddleware, async (req, res) => {
    try {
        const customer = await prisma.customer.findUnique({
            where: { id: req.customer.id },
            select: {
                id: true,
                email: true,
                name: true,
                role: true,
                createdAt: true,
                subscriptions: {
                    where: { status: { in: ['ACTIVE', 'TRIALING'] } },
                    include: { plan: true }
                }
            }
        });

        res.json(customer);
    } catch (error) {
        console.error('Error fetching profile:', error);
        res.status(500).json({ error: 'Failed to fetch profile' });
    }
});

module.exports = router;
