const express = require('express');
const stripe = require('../config/stripe');
const billingService = require('../services/billingService');
const dunningService = require('../services/dunningService');
const prisma = require('../config/database');

const router = express.Router();

/**
 * Stripe webhook endpoint
 * Verifies webhook signature and processes events
 */
router.post('/', express.raw({ type: 'application/json' }), async (req, res) => {
    const sig = req.headers['stripe-signature'];
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

    let event;

    try {
        // Verify webhook signature
        event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
    } catch (err) {
        console.error('Webhook signature verification failed:', err.message);
        return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    // Handle the event
    try {
        switch (event.type) {
            case 'payment_intent.succeeded':
                await handlePaymentSucceeded(event.data.object);
                break;

            case 'payment_intent.payment_failed':
                await handlePaymentFailed(event.data.object);
                break;

            case 'customer.subscription.created':
                await handleSubscriptionCreated(event.data.object);
                break;

            case 'customer.subscription.updated':
                await handleSubscriptionUpdated(event.data.object);
                break;

            case 'customer.subscription.deleted':
                await handleSubscriptionDeleted(event.data.object);
                break;

            case 'invoice.payment_succeeded':
                await handleInvoicePaymentSucceeded(event.data.object);
                break;

            case 'invoice.payment_failed':
                await handleInvoicePaymentFailed(event.data.object);
                break;

            case 'invoice.finalized':
                await handleInvoiceFinalized(event.data.object);
                break;

            default:
                console.log(`Unhandled event type: ${event.type}`);
        }

        res.json({ received: true });
    } catch (error) {
        console.error(`Error processing webhook ${event.type}:`, error);
        res.status(500).json({ error: 'Webhook processing failed' });
    }
});

/**
 * Handle successful payment
 */
async function handlePaymentSucceeded(paymentIntent) {
    console.log('Payment succeeded:', paymentIntent.id);

    const payment = await prisma.payment.findUnique({
        where: { stripePaymentId: paymentIntent.id }
    });

    if (payment) {
        await prisma.payment.update({
            where: { id: payment.id },
            data: { status: 'SUCCEEDED' }
        });
    }
}

/**
 * Handle failed payment
 */
async function handlePaymentFailed(paymentIntent) {
    console.log('Payment failed:', paymentIntent.id);

    const payment = await prisma.payment.findUnique({
        where: { stripePaymentId: paymentIntent.id }
    });

    if (payment) {
        await dunningService.handleFailedPayment(
            payment.id,
            paymentIntent.last_payment_error?.message || 'Payment failed'
        );
    }
}

/**
 * Handle subscription created
 */
async function handleSubscriptionCreated(stripeSubscription) {
    console.log('Subscription created:', stripeSubscription.id);

    // Subscription should already be in database from API call
    // This is a confirmation event
}

/**
 * Handle subscription updated
 */
async function handleSubscriptionUpdated(stripeSubscription) {
    console.log('Subscription updated:', stripeSubscription.id);

    const subscription = await prisma.subscription.findUnique({
        where: { stripeSubscriptionId: stripeSubscription.id }
    });

    if (subscription) {
        await prisma.subscription.update({
            where: { id: subscription.id },
            data: {
                status: billingService.mapStripeStatus(stripeSubscription.status),
                currentPeriodStart: new Date(stripeSubscription.current_period_start * 1000),
                currentPeriodEnd: new Date(stripeSubscription.current_period_end * 1000),
                cancelAtPeriodEnd: stripeSubscription.cancel_at_period_end
            }
        });
    }
}

/**
 * Handle subscription deleted
 */
async function handleSubscriptionDeleted(stripeSubscription) {
    console.log('Subscription deleted:', stripeSubscription.id);

    const subscription = await prisma.subscription.findUnique({
        where: { stripeSubscriptionId: stripeSubscription.id }
    });

    if (subscription) {
        await prisma.subscription.update({
            where: { id: subscription.id },
            data: {
                status: 'CANCELED',
                canceledAt: new Date()
            }
        });
    }
}

/**
 * Handle successful invoice payment
 */
async function handleInvoicePaymentSucceeded(stripeInvoice) {
    console.log('Invoice payment succeeded:', stripeInvoice.id);

    const invoice = await prisma.invoice.findUnique({
        where: { stripeInvoiceId: stripeInvoice.id }
    });

    if (invoice) {
        await prisma.invoice.update({
            where: { id: invoice.id },
            data: {
                status: 'PAID',
                paidAt: new Date(),
                amountPaid: stripeInvoice.amount_paid
            }
        });

        // Update subscription status to ACTIVE if it was PAST_DUE
        if (invoice.subscriptionId) {
            const subscription = await prisma.subscription.findUnique({
                where: { id: invoice.subscriptionId }
            });

            if (subscription && subscription.status === 'PAST_DUE') {
                await prisma.subscription.update({
                    where: { id: subscription.id },
                    data: { status: 'ACTIVE' }
                });
            }
        }
    }
}

/**
 * Handle failed invoice payment
 */
async function handleInvoicePaymentFailed(stripeInvoice) {
    console.log('Invoice payment failed:', stripeInvoice.id);

    // Find or create invoice
    let invoice = await prisma.invoice.findUnique({
        where: { stripeInvoiceId: stripeInvoice.id },
        include: { subscription: true }
    });

    if (!invoice && stripeInvoice.subscription) {
        // Create invoice if it doesn't exist
        const subscription = await prisma.subscription.findUnique({
            where: { stripeSubscriptionId: stripeInvoice.subscription }
        });

        if (subscription) {
            invoice = await billingService.createInvoiceFromStripe(stripeInvoice, subscription);
        }
    }

    if (invoice) {
        // Find associated payment
        const payment = await prisma.payment.findFirst({
            where: { invoiceId: invoice.id },
            orderBy: { createdAt: 'desc' }
        });

        if (payment) {
            await dunningService.handleFailedPayment(
                payment.id,
                stripeInvoice.last_finalization_error?.message || 'Invoice payment failed'
            );
        }
    }
}

/**
 * Handle invoice finalized
 */
async function handleInvoiceFinalized(stripeInvoice) {
    console.log('Invoice finalized:', stripeInvoice.id);

    const subscription = await prisma.subscription.findUnique({
        where: { stripeSubscriptionId: stripeInvoice.subscription }
    });

    if (subscription) {
        await billingService.createInvoiceFromStripe(stripeInvoice, subscription);
    }
}

module.exports = router;
