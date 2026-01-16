const express = require('express');
const subscriptionService = require('../services/subscriptionService');
const emailService = require('../utils/emailService');
const authMiddleware = require('../middleware/auth');
const prisma = require('../config/database');

const router = express.Router();

// All routes require authentication
router.use(authMiddleware);

/**
 * Create new subscription
 */
router.post('/', async (req, res) => {
    try {
        const { planId, paymentMethodId, trialDays } = req.body;

        if (!planId || !paymentMethodId) {
            return res.status(400).json({ error: 'Plan ID and payment method are required' });
        }

        const subscription = await subscriptionService.createSubscription({
            customerId: req.customer.id,
            planId,
            paymentMethodId,
            trialDays
        });

        // Send confirmation email
        await emailService.sendSubscriptionConfirmation(
            req.customer,
            subscription,
            subscription.plan
        );

        res.status(201).json(subscription);
    } catch (error) {
        console.error('Error creating subscription:', error);
        res.status(500).json({ error: error.message || 'Failed to create subscription' });
    }
});

/**
 * Get customer's subscriptions
 */
router.get('/', async (req, res) => {
    try {
        const subscriptions = await subscriptionService.getCustomerSubscriptions(req.customer.id);
        res.json(subscriptions);
    } catch (error) {
        console.error('Error fetching subscriptions:', error);
        res.status(500).json({ error: 'Failed to fetch subscriptions' });
    }
});

/**
 * Get subscription by ID
 */
router.get('/:id', async (req, res) => {
    try {
        const subscription = await subscriptionService.getSubscription(req.params.id);

        if (!subscription) {
            return res.status(404).json({ error: 'Subscription not found' });
        }

        // Ensure customer owns this subscription
        if (subscription.customerId !== req.customer.id && req.customer.role !== 'ADMIN') {
            return res.status(403).json({ error: 'Access denied' });
        }

        res.json(subscription);
    } catch (error) {
        console.error('Error fetching subscription:', error);
        res.status(500).json({ error: 'Failed to fetch subscription' });
    }
});

/**
 * Upgrade subscription
 */
router.put('/:id/upgrade', async (req, res) => {
    try {
        const { newPlanId } = req.body;

        if (!newPlanId) {
            return res.status(400).json({ error: 'New plan ID is required' });
        }

        // Verify ownership
        const subscription = await prisma.subscription.findUnique({
            where: { id: req.params.id }
        });

        if (!subscription || subscription.customerId !== req.customer.id) {
            return res.status(403).json({ error: 'Access denied' });
        }

        const updatedSubscription = await subscriptionService.upgradeSubscription(
            req.params.id,
            newPlanId
        );

        res.json(updatedSubscription);
    } catch (error) {
        console.error('Error upgrading subscription:', error);
        res.status(500).json({ error: error.message || 'Failed to upgrade subscription' });
    }
});

/**
 * Downgrade subscription
 */
router.put('/:id/downgrade', async (req, res) => {
    try {
        const { newPlanId } = req.body;

        if (!newPlanId) {
            return res.status(400).json({ error: 'New plan ID is required' });
        }

        // Verify ownership
        const subscription = await prisma.subscription.findUnique({
            where: { id: req.params.id }
        });

        if (!subscription || subscription.customerId !== req.customer.id) {
            return res.status(403).json({ error: 'Access denied' });
        }

        const updatedSubscription = await subscriptionService.downgradeSubscription(
            req.params.id,
            newPlanId
        );

        res.json(updatedSubscription);
    } catch (error) {
        console.error('Error downgrading subscription:', error);
        res.status(500).json({ error: error.message || 'Failed to downgrade subscription' });
    }
});

/**
 * Cancel subscription
 */
router.delete('/:id', async (req, res) => {
    try {
        const { immediate } = req.query;

        // Verify ownership
        const subscription = await prisma.subscription.findUnique({
            where: { id: req.params.id },
            include: { plan: true }
        });

        if (!subscription || subscription.customerId !== req.customer.id) {
            return res.status(403).json({ error: 'Access denied' });
        }

        const canceledSubscription = await subscriptionService.cancelSubscription(
            req.params.id,
            immediate === 'true'
        );

        // Send cancellation email
        await emailService.sendCancellationConfirmation(
            req.customer,
            canceledSubscription,
            subscription.plan
        );

        res.json(canceledSubscription);
    } catch (error) {
        console.error('Error canceling subscription:', error);
        res.status(500).json({ error: error.message || 'Failed to cancel subscription' });
    }
});

/**
 * Reactivate subscription
 */
router.post('/:id/reactivate', async (req, res) => {
    try {
        // Verify ownership
        const subscription = await prisma.subscription.findUnique({
            where: { id: req.params.id }
        });

        if (!subscription || subscription.customerId !== req.customer.id) {
            return res.status(403).json({ error: 'Access denied' });
        }

        const reactivatedSubscription = await subscriptionService.reactivateSubscription(req.params.id);
        res.json(reactivatedSubscription);
    } catch (error) {
        console.error('Error reactivating subscription:', error);
        res.status(500).json({ error: error.message || 'Failed to reactivate subscription' });
    }
});

module.exports = router;
