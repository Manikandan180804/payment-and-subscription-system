const express = require('express');
const prisma = require('../config/database');
const authMiddleware = require('../middleware/auth');
const adminAuthMiddleware = require('../middleware/adminAuth');

const router = express.Router();

/**
 * Get all plans
 */
router.get('/', async (req, res) => {
    try {
        const plans = await prisma.plan.findMany({
            where: { isActive: true },
            orderBy: { amount: 'asc' }
        });

        res.json(plans);
    } catch (error) {
        console.error('Error fetching plans:', error);
        res.status(500).json({ error: 'Failed to fetch plans' });
    }
});

/**
 * Get plan by ID
 */
router.get('/:id', async (req, res) => {
    try {
        const plan = await prisma.plan.findUnique({
            where: { id: req.params.id }
        });

        if (!plan) {
            return res.status(404).json({ error: 'Plan not found' });
        }

        res.json(plan);
    } catch (error) {
        console.error('Error fetching plan:', error);
        res.status(500).json({ error: 'Failed to fetch plan' });
    }
});

/**
 * Create plan (Admin only)
 */
router.post('/', authMiddleware, adminAuthMiddleware, async (req, res) => {
    try {
        const { name, description, amount, currency, interval, intervalCount, features, trialDays } = req.body;

        const plan = await prisma.plan.create({
            data: {
                name,
                description,
                amount,
                currency: currency || 'usd',
                interval,
                intervalCount: intervalCount || 1,
                features: features || [],
                trialDays: trialDays || 0
            }
        });

        res.status(201).json(plan);
    } catch (error) {
        console.error('Error creating plan:', error);
        res.status(500).json({ error: 'Failed to create plan' });
    }
});

/**
 * Update plan (Admin only)
 */
router.put('/:id', authMiddleware, adminAuthMiddleware, async (req, res) => {
    try {
        const { name, description, amount, features, isActive, trialDays } = req.body;

        const plan = await prisma.plan.update({
            where: { id: req.params.id },
            data: {
                ...(name && { name }),
                ...(description !== undefined && { description }),
                ...(amount && { amount }),
                ...(features && { features }),
                ...(isActive !== undefined && { isActive }),
                ...(trialDays !== undefined && { trialDays })
            }
        });

        res.json(plan);
    } catch (error) {
        console.error('Error updating plan:', error);
        res.status(500).json({ error: 'Failed to update plan' });
    }
});

/**
 * Delete/Archive plan (Admin only)
 */
router.delete('/:id', authMiddleware, adminAuthMiddleware, async (req, res) => {
    try {
        await prisma.plan.update({
            where: { id: req.params.id },
            data: { isActive: false }
        });

        res.json({ message: 'Plan archived successfully' });
    } catch (error) {
        console.error('Error archiving plan:', error);
        res.status(500).json({ error: 'Failed to archive plan' });
    }
});

module.exports = router;
