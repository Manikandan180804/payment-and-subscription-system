const prisma = require('../config/database');
const stripe = require('../config/stripe');

class PaymentService {
    /**
     * Create a payment intent for one-time payment
     */
    async createPaymentIntent({ customerId, amount, currency = 'usd', metadata = {} }) {
        try {
            const customer = await prisma.customer.findUnique({ where: { id: customerId } });

            if (!customer) {
                throw new Error('Customer not found');
            }

            const paymentIntent = await stripe.paymentIntents.create({
                amount,
                currency,
                customer: customer.stripeCustomerId,
                metadata: { ...metadata, customerId }
            });

            // Create payment record
            const payment = await prisma.payment.create({
                data: {
                    customerId,
                    stripePaymentId: paymentIntent.id,
                    amount,
                    currency,
                    status: 'PENDING',
                    metadata
                }
            });

            return {
                clientSecret: paymentIntent.client_secret,
                paymentId: payment.id
            };
        } catch (error) {
            console.error('Error creating payment intent:', error);
            throw error;
        }
    }

    /**
     * Save payment method for future use
     */
    async savePaymentMethod({ customerId, paymentMethodId, setAsDefault = false }) {
        try {
            const customer = await prisma.customer.findUnique({ where: { id: customerId } });

            if (!customer) {
                throw new Error('Customer not found');
            }

            // Attach payment method to Stripe customer
            const paymentMethod = await stripe.paymentMethods.attach(paymentMethodId, {
                customer: customer.stripeCustomerId
            });

            // Set as default if requested
            if (setAsDefault) {
                await stripe.customers.update(customer.stripeCustomerId, {
                    invoice_settings: {
                        default_payment_method: paymentMethodId
                    }
                });

                // Unset other default payment methods
                await prisma.paymentMethod.updateMany({
                    where: { customerId, isDefault: true },
                    data: { isDefault: false }
                });
            }

            // Save to database
            const savedPaymentMethod = await prisma.paymentMethod.create({
                data: {
                    customerId,
                    stripePaymentMethodId: paymentMethodId,
                    type: paymentMethod.type,
                    cardBrand: paymentMethod.card?.brand,
                    cardLast4: paymentMethod.card?.last4,
                    cardExpMonth: paymentMethod.card?.exp_month,
                    cardExpYear: paymentMethod.card?.exp_year,
                    isDefault: setAsDefault
                }
            });

            return savedPaymentMethod;
        } catch (error) {
            console.error('Error saving payment method:', error);
            throw error;
        }
    }

    /**
     * Process payment for invoice
     */
    async processInvoicePayment(invoiceId, paymentMethodId) {
        try {
            const invoice = await prisma.invoice.findUnique({
                where: { id: invoiceId },
                include: { customer: true }
            });

            if (!invoice) {
                throw new Error('Invoice not found');
            }

            // Pay invoice via Stripe
            const stripeInvoice = await stripe.invoices.pay(invoice.stripeInvoiceId, {
                payment_method: paymentMethodId
            });

            // Create payment record
            const payment = await prisma.payment.create({
                data: {
                    customerId: invoice.customerId,
                    invoiceId: invoice.id,
                    stripePaymentId: stripeInvoice.payment_intent,
                    amount: invoice.total,
                    currency: invoice.currency,
                    status: stripeInvoice.status === 'paid' ? 'SUCCEEDED' : 'PENDING',
                    paymentMethodType: 'card'
                }
            });

            // Update invoice status
            await prisma.invoice.update({
                where: { id: invoiceId },
                data: {
                    status: stripeInvoice.status === 'paid' ? 'PAID' : 'OPEN',
                    paidAt: stripeInvoice.status === 'paid' ? new Date() : null,
                    amountPaid: stripeInvoice.amount_paid
                }
            });

            return payment;
        } catch (error) {
            console.error('Error processing invoice payment:', error);
            throw error;
        }
    }

    /**
     * Get customer payment history
     */
    async getPaymentHistory(customerId, limit = 20) {
        return await prisma.payment.findMany({
            where: { customerId },
            include: { invoice: true },
            orderBy: { createdAt: 'desc' },
            take: limit
        });
    }

    /**
     * Get customer's payment methods
     */
    async getPaymentMethods(customerId) {
        return await prisma.paymentMethod.findMany({
            where: { customerId },
            orderBy: { isDefault: 'desc' }
        });
    }

    /**
     * Delete payment method
     */
    async deletePaymentMethod(paymentMethodId) {
        try {
            const paymentMethod = await prisma.paymentMethod.findUnique({
                where: { id: paymentMethodId }
            });

            if (!paymentMethod) {
                throw new Error('Payment method not found');
            }

            // Detach from Stripe
            await stripe.paymentMethods.detach(paymentMethod.stripePaymentMethodId);

            // Delete from database
            await prisma.paymentMethod.delete({
                where: { id: paymentMethodId }
            });

            return { success: true };
        } catch (error) {
            console.error('Error deleting payment method:', error);
            throw error;
        }
    }

    /**
     * Set default payment method
     */
    async setDefaultPaymentMethod(customerId, paymentMethodId) {
        try {
            const paymentMethod = await prisma.paymentMethod.findUnique({
                where: { id: paymentMethodId }
            });

            if (!paymentMethod || paymentMethod.customerId !== customerId) {
                throw new Error('Payment method not found');
            }

            const customer = await prisma.customer.findUnique({ where: { id: customerId } });

            // Update in Stripe
            await stripe.customers.update(customer.stripeCustomerId, {
                invoice_settings: {
                    default_payment_method: paymentMethod.stripePaymentMethodId
                }
            });

            // Update in database
            await prisma.paymentMethod.updateMany({
                where: { customerId, isDefault: true },
                data: { isDefault: false }
            });

            await prisma.paymentMethod.update({
                where: { id: paymentMethodId },
                data: { isDefault: true }
            });

            return { success: true };
        } catch (error) {
            console.error('Error setting default payment method:', error);
            throw error;
        }
    }

    /**
     * Process refund
     */
    async processRefund(paymentId, amount = null) {
        try {
            const payment = await prisma.payment.findUnique({
                where: { id: paymentId }
            });

            if (!payment) {
                throw new Error('Payment not found');
            }

            const refund = await stripe.refunds.create({
                payment_intent: payment.stripePaymentId,
                amount: amount || payment.amount
            });

            // Update payment status
            await prisma.payment.update({
                where: { id: paymentId },
                data: { status: 'REFUNDED' }
            });

            return refund;
        } catch (error) {
            console.error('Error processing refund:', error);
            throw error;
        }
    }
}

module.exports = new PaymentService();
