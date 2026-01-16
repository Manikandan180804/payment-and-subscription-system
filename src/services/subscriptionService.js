const prisma = require('../config/database');
const stripe = require('../config/stripe');

class SubscriptionService {
    /**
     * Create a new subscription for a customer
     */
    async createSubscription({ customerId, planId, paymentMethodId, trialDays = 0 }) {
        try {
            // Get customer and plan
            const customer = await prisma.customer.findUnique({ where: { id: customerId } });
            const plan = await prisma.plan.findUnique({ where: { id: planId } });

            if (!customer || !plan) {
                throw new Error('Customer or plan not found');
            }

            // Ensure Stripe customer exists
            let stripeCustomerId = customer.stripeCustomerId;
            if (!stripeCustomerId) {
                const stripeCustomer = await stripe.customers.create({
                    email: customer.email,
                    name: customer.name,
                    metadata: { customerId: customer.id }
                });
                stripeCustomerId = stripeCustomer.id;

                await prisma.customer.update({
                    where: { id: customerId },
                    data: { stripeCustomerId }
                });
            }

            // Attach payment method to Stripe customer
            if (paymentMethodId) {
                await stripe.paymentMethods.attach(paymentMethodId, {
                    customer: stripeCustomerId
                });

                await stripe.customers.update(stripeCustomerId, {
                    invoice_settings: {
                        default_payment_method: paymentMethodId
                    }
                });
            }

            // Create subscription in Stripe
            const now = new Date();
            const trialEnd = trialDays > 0 ? new Date(now.getTime() + trialDays * 24 * 60 * 60 * 1000) : null;

            const stripeSubscription = await stripe.subscriptions.create({
                customer: stripeCustomerId,
                items: [{ price: plan.stripePriceId }],
                trial_end: trialEnd ? Math.floor(trialEnd.getTime() / 1000) : undefined,
                expand: ['latest_invoice.payment_intent']
            });

            // Create subscription in database
            const subscription = await prisma.subscription.create({
                data: {
                    customerId,
                    planId,
                    stripeSubscriptionId: stripeSubscription.id,
                    status: trialEnd ? 'TRIALING' : 'ACTIVE',
                    currentPeriodStart: new Date(stripeSubscription.current_period_start * 1000),
                    currentPeriodEnd: new Date(stripeSubscription.current_period_end * 1000),
                    trialEnd
                },
                include: {
                    plan: true,
                    customer: true
                }
            });

            return subscription;
        } catch (error) {
            console.error('Error creating subscription:', error);
            throw error;
        }
    }

    /**
     * Upgrade subscription to a higher plan (with proration)
     */
    async upgradeSubscription(subscriptionId, newPlanId) {
        try {
            const subscription = await prisma.subscription.findUnique({
                where: { id: subscriptionId },
                include: { plan: true, customer: true }
            });

            if (!subscription) {
                throw new Error('Subscription not found');
            }

            const newPlan = await prisma.plan.findUnique({ where: { id: newPlanId } });
            if (!newPlan) {
                throw new Error('New plan not found');
            }

            // Update in Stripe with proration
            const stripeSubscription = await stripe.subscriptions.retrieve(subscription.stripeSubscriptionId);
            const updatedStripeSubscription = await stripe.subscriptions.update(subscription.stripeSubscriptionId, {
                items: [{
                    id: stripeSubscription.items.data[0].id,
                    price: newPlan.stripePriceId
                }],
                proration_behavior: 'always_invoice'
            });

            // Update in database
            const updatedSubscription = await prisma.subscription.update({
                where: { id: subscriptionId },
                data: {
                    planId: newPlanId,
                    currentPeriodStart: new Date(updatedStripeSubscription.current_period_start * 1000),
                    currentPeriodEnd: new Date(updatedStripeSubscription.current_period_end * 1000)
                },
                include: { plan: true }
            });

            return updatedSubscription;
        } catch (error) {
            console.error('Error upgrading subscription:', error);
            throw error;
        }
    }

    /**
     * Downgrade subscription to a lower plan (credit applied)
     */
    async downgradeSubscription(subscriptionId, newPlanId) {
        try {
            const subscription = await prisma.subscription.findUnique({
                where: { id: subscriptionId },
                include: { plan: true }
            });

            if (!subscription) {
                throw new Error('Subscription not found');
            }

            const newPlan = await prisma.plan.findUnique({ where: { id: newPlanId } });
            if (!newPlan) {
                throw new Error('New plan not found');
            }

            // Update in Stripe - proration creates credit
            const stripeSubscription = await stripe.subscriptions.retrieve(subscription.stripeSubscriptionId);
            const updatedStripeSubscription = await stripe.subscriptions.update(subscription.stripeSubscriptionId, {
                items: [{
                    id: stripeSubscription.items.data[0].id,
                    price: newPlan.stripePriceId
                }],
                proration_behavior: 'always_invoice'
            });

            // Update in database
            const updatedSubscription = await prisma.subscription.update({
                where: { id: subscriptionId },
                data: {
                    planId: newPlanId,
                    currentPeriodStart: new Date(updatedStripeSubscription.current_period_start * 1000),
                    currentPeriodEnd: new Date(updatedStripeSubscription.current_period_end * 1000)
                },
                include: { plan: true }
            });

            return updatedSubscription;
        } catch (error) {
            console.error('Error downgrading subscription:', error);
            throw error;
        }
    }

    /**
     * Cancel subscription
     */
    async cancelSubscription(subscriptionId, immediate = false) {
        try {
            const subscription = await prisma.subscription.findUnique({
                where: { id: subscriptionId }
            });

            if (!subscription) {
                throw new Error('Subscription not found');
            }

            if (immediate) {
                // Cancel immediately in Stripe
                await stripe.subscriptions.cancel(subscription.stripeSubscriptionId);

                // Update in database
                await prisma.subscription.update({
                    where: { id: subscriptionId },
                    data: {
                        status: 'CANCELED',
                        canceledAt: new Date(),
                        cancelAtPeriodEnd: false
                    }
                });
            } else {
                // Cancel at period end
                await stripe.subscriptions.update(subscription.stripeSubscriptionId, {
                    cancel_at_period_end: true
                });

                await prisma.subscription.update({
                    where: { id: subscriptionId },
                    data: {
                        cancelAtPeriodEnd: true
                    }
                });
            }

            return await prisma.subscription.findUnique({
                where: { id: subscriptionId },
                include: { plan: true }
            });
        } catch (error) {
            console.error('Error canceling subscription:', error);
            throw error;
        }
    }

    /**
     * Reactivate a canceled subscription
     */
    async reactivateSubscription(subscriptionId) {
        try {
            const subscription = await prisma.subscription.findUnique({
                where: { id: subscriptionId }
            });

            if (!subscription) {
                throw new Error('Subscription not found');
            }

            if (subscription.status === 'CANCELED' && subscription.cancelAtPeriodEnd) {
                // Remove cancel at period end flag
                await stripe.subscriptions.update(subscription.stripeSubscriptionId, {
                    cancel_at_period_end: false
                });

                await prisma.subscription.update({
                    where: { id: subscriptionId },
                    data: {
                        cancelAtPeriodEnd: false,
                        status: 'ACTIVE'
                    }
                });
            }

            return await prisma.subscription.findUnique({
                where: { id: subscriptionId },
                include: { plan: true }
            });
        } catch (error) {
            console.error('Error reactivating subscription:', error);
            throw error;
        }
    }

    /**
     * Get subscription by ID
     */
    async getSubscription(subscriptionId) {
        return await prisma.subscription.findUnique({
            where: { id: subscriptionId },
            include: {
                plan: true,
                customer: true,
                invoices: {
                    orderBy: { createdAt: 'desc' },
                    take: 10
                }
            }
        });
    }

    /**
     * Get customer's subscriptions
     */
    async getCustomerSubscriptions(customerId) {
        return await prisma.subscription.findMany({
            where: { customerId },
            include: { plan: true },
            orderBy: { createdAt: 'desc' }
        });
    }

    /**
     * Calculate prorated amount for plan change
     */
    calculateProration(currentPlan, newPlan, daysRemaining, totalDays) {
        const currentDailyRate = currentPlan.amount / totalDays;
        const newDailyRate = newPlan.amount / totalDays;

        const currentPlanCredit = currentDailyRate * daysRemaining;
        const newPlanCost = newDailyRate * daysRemaining;

        return Math.round(newPlanCost - currentPlanCredit);
    }
}

module.exports = new SubscriptionService();
