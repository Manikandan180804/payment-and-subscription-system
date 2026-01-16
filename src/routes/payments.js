const express = require('express');
const paymentService = require('../services/paymentService');
const billingService = require('../services/billingService');
const authMiddleware = require('../middleware/auth');

const router = express.Router();

// All routes require authentication
router.use(authMiddleware);

/**
 * Create payment intent
 */
router.post('/intent', async (req, res) => {
    try {
        const { amount, currency, metadata } = req.body;

        if (!amount) {
            return res.status(400).json({ error: 'Amount is required' });
        }

        const result = await paymentService.createPaymentIntent({
            customerId: req.customer.id,
            amount,
            currency: currency || 'usd',
            metadata
        });

        res.json(result);
    } catch (error) {
        console.error('Error creating payment intent:', error);
        res.status(500).json({ error: 'Failed to create payment intent' });
    }
});

/**
 * Save payment method
 */
router.post('/methods', async (req, res) => {
    try {
        const { paymentMethodId, setAsDefault } = req.body;

        if (!paymentMethodId) {
            return res.status(400).json({ error: 'Payment method ID is required' });
        }

        const paymentMethod = await paymentService.savePaymentMethod({
            customerId: req.customer.id,
            paymentMethodId,
            setAsDefault: setAsDefault === true
        });

        res.status(201).json(paymentMethod);
    } catch (error) {
        console.error('Error saving payment method:', error);
        res.status(500).json({ error: error.message || 'Failed to save payment method' });
    }
});

/**
 * Get customer payment methods
 */
router.get('/methods', async (req, res) => {
    try {
        const paymentMethods = await paymentService.getPaymentMethods(req.customer.id);
        res.json(paymentMethods);
    } catch (error) {
        console.error('Error fetching payment methods:', error);
        res.status(500).json({ error: 'Failed to fetch payment methods' });
    }
});

/**
 * Delete payment method
 */
router.delete('/methods/:id', async (req, res) => {
    try {
        const result = await paymentService.deletePaymentMethod(req.params.id);
        res.json(result);
    } catch (error) {
        console.error('Error deleting payment method:', error);
        res.status(500).json({ error: 'Failed to delete payment method' });
    }
});

/**
 * Set default payment method
 */
router.put('/methods/:id/default', async (req, res) => {
    try {
        const result = await paymentService.setDefaultPaymentMethod(
            req.customer.id,
            req.params.id
        );
        res.json(result);
    } catch (error) {
        console.error('Error setting default payment method:', error);
        res.status(500).json({ error: 'Failed to set default payment method' });
    }
});

/**
 * Get payment history
 */
router.get('/history', async (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 20;
        const payments = await paymentService.getPaymentHistory(req.customer.id, limit);
        res.json(payments);
    } catch (error) {
        console.error('Error fetching payment history:', error);
        res.status(500).json({ error: 'Failed to fetch payment history' });
    }
});

/**
 * Get customer invoices
 */
router.get('/invoices', async (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 20;
        const invoices = await billingService.getCustomerInvoices(req.customer.id, limit);
        res.json(invoices);
    } catch (error) {
        console.error('Error fetching invoices:', error);
        res.status(500).json({ error: 'Failed to fetch invoices' });
    }
});

/**
 * Get invoice by ID
 */
router.get('/invoices/:id', async (req, res) => {
    try {
        const invoice = await billingService.getInvoice(req.params.id);

        if (!invoice) {
            return res.status(404).json({ error: 'Invoice not found' });
        }

        // Ensure customer owns this invoice
        if (invoice.customerId !== req.customer.id && req.customer.role !== 'ADMIN') {
            return res.status(403).json({ error: 'Access denied' });
        }

        res.json(invoice);
    } catch (error) {
        console.error('Error fetching invoice:', error);
        res.status(500).json({ error: 'Failed to fetch invoice' });
    }
});

module.exports = router;
