const prisma = require('../config/database');
const stripe = require('../config/stripe');
const emailService = require('../utils/emailService');

class BillingService {
    /**
     * Process billing for all subscriptions due today
     */
    async processDueSubscriptions() {
        try {
            const today = new Date();
            today.setHours(0, 0, 0, 0);

            const tomorrow = new Date(today);
            tomorrow.setDate(tomorrow.getDate() + 1);

            // Find subscriptions ending today
            const dueSubscriptions = await prisma.subscription.findMany({
                where: {
                    currentPeriodEnd: {
                        gte: today,
                        lt: tomorrow
                    },
                    status: {
                        in: ['ACTIVE', 'TRIALING']
                    }
                },
                include: {
                    customer: true,
                    plan: true
                }
            });

            console.log(`Processing ${dueSubscriptions.length} due subscriptions`);

            const results = [];
            for (const subscription of dueSubscriptions) {
                try {
                    const result = await this.billSubscription(subscription);
                    results.push(result);
                } catch (error) {
                    console.error(`Error billing subscription ${subscription.id}:`, error);
                    results.push({ subscriptionId: subscription.id, success: false, error: error.message });
                }
            }

            return results;
        } catch (error) {
            console.error('Error processing due subscriptions:', error);
            throw error;
        }
    }

    /**
     * Bill a specific subscription
     */
    async billSubscription(subscription) {
        try {
            // Stripe handles automatic billing, but we need to sync our database
            const stripeSubscription = await stripe.subscriptions.retrieve(subscription.stripeSubscriptionId);

            // Create invoice record
            const latestInvoice = await stripe.invoices.retrieve(stripeSubscription.latest_invoice);

            const invoice = await this.createInvoiceFromStripe(latestInvoice, subscription);

            // Send invoice email
            await emailService.sendInvoiceEmail(subscription.customer, invoice);

            // Update subscription period
            await prisma.subscription.update({
                where: { id: subscription.id },
                data: {
                    currentPeriodStart: new Date(stripeSubscription.current_period_start * 1000),
                    currentPeriodEnd: new Date(stripeSubscription.current_period_end * 1000),
                    status: this.mapStripeStatus(stripeSubscription.status)
                }
            });

            return { subscriptionId: subscription.id, success: true, invoiceId: invoice.id };
        } catch (error) {
            console.error(`Error billing subscription ${subscription.id}:`, error);
            throw error;
        }
    }

    /**
     * Create invoice record from Stripe invoice
     */
    async createInvoiceFromStripe(stripeInvoice, subscription) {
        try {
            // Check if invoice already exists
            const existingInvoice = await prisma.invoice.findUnique({
                where: { stripeInvoiceId: stripeInvoice.id }
            });

            if (existingInvoice) {
                return existingInvoice;
            }

            // Generate invoice number
            const invoiceCount = await prisma.invoice.count();
            const invoiceNumber = `INV-${String(invoiceCount + 1).padStart(6, '0')}`;

            // Extract line items
            const lineItems = stripeInvoice.lines.data.map(line => ({
                description: line.description,
                amount: line.amount,
                quantity: line.quantity,
                priceId: line.price?.id
            }));

            const invoice = await prisma.invoice.create({
                data: {
                    customerId: subscription.customerId,
                    subscriptionId: subscription.id,
                    stripeInvoiceId: stripeInvoice.id,
                    number: invoiceNumber,
                    status: this.mapInvoiceStatus(stripeInvoice.status),
                    subtotal: stripeInvoice.subtotal,
                    tax: stripeInvoice.tax || 0,
                    total: stripeInvoice.total,
                    amountPaid: stripeInvoice.amount_paid,
                    amountDue: stripeInvoice.amount_due,
                    currency: stripeInvoice.currency,
                    dueDate: stripeInvoice.due_date ? new Date(stripeInvoice.due_date * 1000) : null,
                    paidAt: stripeInvoice.status_transitions?.paid_at
                        ? new Date(stripeInvoice.status_transitions.paid_at * 1000)
                        : null,
                    invoiceUrl: stripeInvoice.hosted_invoice_url,
                    pdfUrl: stripeInvoice.invoice_pdf,
                    lineItems
                }
            });

            // Create payment record if paid
            if (stripeInvoice.status === 'paid' && stripeInvoice.payment_intent) {
                await prisma.payment.create({
                    data: {
                        customerId: subscription.customerId,
                        invoiceId: invoice.id,
                        stripePaymentId: stripeInvoice.payment_intent,
                        amount: stripeInvoice.amount_paid,
                        currency: stripeInvoice.currency,
                        status: 'SUCCEEDED',
                        paymentMethodType: 'card'
                    }
                });
            }

            return invoice;
        } catch (error) {
            console.error('Error creating invoice from Stripe:', error);
            throw error;
        }
    }

    /**
     * Get customer invoices
     */
    async getCustomerInvoices(customerId, limit = 20) {
        return await prisma.invoice.findMany({
            where: { customerId },
            include: {
                subscription: {
                    include: { plan: true }
                }
            },
            orderBy: { createdAt: 'desc' },
            take: limit
        });
    }

    /**
     * Get invoice by ID
     */
    async getInvoice(invoiceId) {
        return await prisma.invoice.findUnique({
            where: { id: invoiceId },
            include: {
                customer: true,
                subscription: {
                    include: { plan: true }
                },
                payments: true
            }
        });
    }

    /**
     * Map Stripe subscription status to our enum
     */
    mapStripeStatus(stripeStatus) {
        const statusMap = {
            'active': 'ACTIVE',
            'trialing': 'TRIALING',
            'past_due': 'PAST_DUE',
            'canceled': 'CANCELED',
            'unpaid': 'UNPAID',
            'paused': 'PAUSED'
        };
        return statusMap[stripeStatus] || 'ACTIVE';
    }

    /**
     * Map Stripe invoice status to our enum
     */
    mapInvoiceStatus(stripeStatus) {
        const statusMap = {
            'draft': 'DRAFT',
            'open': 'OPEN',
            'paid': 'PAID',
            'void': 'VOID',
            'uncollectible': 'UNCOLLECTIBLE'
        };
        return statusMap[stripeStatus] || 'OPEN';
    }
}

module.exports = new BillingService();
