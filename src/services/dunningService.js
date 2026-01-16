const prisma = require('../config/database');
const stripe = require('../config/stripe');
const emailService = require('../utils/emailService');

class DunningService {
    constructor() {
        this.maxAttempts = parseInt(process.env.DUNNING_MAX_ATTEMPTS) || 3;
        this.retryDays = (process.env.DUNNING_RETRY_DAYS || '1,3,7').split(',').map(d => parseInt(d));
        this.gracePeriodDays = parseInt(process.env.DUNNING_GRACE_PERIOD_DAYS) || 7;
    }

    /**
     * Handle failed payment and initiate dunning process
     */
    async handleFailedPayment(paymentId, errorMessage) {
        try {
            const payment = await prisma.payment.findUnique({
                where: { id: paymentId },
                include: {
                    customer: true,
                    invoice: {
                        include: {
                            subscription: {
                                include: { plan: true }
                            }
                        }
                    }
                }
            });

            if (!payment) {
                throw new Error('Payment not found');
            }

            // Update payment status
            await prisma.payment.update({
                where: { id: paymentId },
                data: {
                    status: 'FAILED',
                    failureReason: errorMessage
                }
            });

            // Create first dunning attempt
            const dunningAttempt = await prisma.dunningAttempt.create({
                data: {
                    paymentId,
                    attemptNumber: 1,
                    status: 'PENDING',
                    errorMessage,
                    nextRetryAt: this.calculateNextRetry(1)
                }
            });

            // Send failure notification email
            await emailService.sendPaymentFailedEmail(
                payment.customer,
                payment,
                payment.invoice,
                dunningAttempt.nextRetryAt
            );

            // Update subscription status
            if (payment.invoice?.subscription) {
                await prisma.subscription.update({
                    where: { id: payment.invoice.subscription.id },
                    data: { status: 'PAST_DUE' }
                });
            }

            return dunningAttempt;
        } catch (error) {
            console.error('Error handling failed payment:', error);
            throw error;
        }
    }

    /**
     * Process retry for failed payments
     */
    async processRetries() {
        try {
            const now = new Date();

            // Find payments due for retry
            const pendingRetries = await prisma.dunningAttempt.findMany({
                where: {
                    status: 'PENDING',
                    nextRetryAt: {
                        lte: now
                    },
                    attemptNumber: {
                        lte: this.maxAttempts
                    }
                },
                include: {
                    payment: {
                        include: {
                            customer: true,
                            invoice: {
                                include: {
                                    subscription: true
                                }
                            }
                        }
                    }
                }
            });

            console.log(`Processing ${pendingRetries.length} payment retries`);

            const results = [];
            for (const retry of pendingRetries) {
                try {
                    const result = await this.retryPayment(retry);
                    results.push(result);
                } catch (error) {
                    console.error(`Error retrying payment ${retry.paymentId}:`, error);
                    results.push({
                        attemptId: retry.id,
                        success: false,
                        error: error.message
                    });
                }
            }

            return results;
        } catch (error) {
            console.error('Error processing retries:', error);
            throw error;
        }
    }

    /**
     * Retry a specific payment
     */
    async retryPayment(dunningAttempt) {
        try {
            const payment = dunningAttempt.payment;
            const customer = payment.customer;
            const invoice = payment.invoice;

            // Update attempt status
            await prisma.dunningAttempt.update({
                where: { id: dunningAttempt.id },
                data: { status: 'RETRYING' }
            });

            // Attempt to pay invoice via Stripe
            try {
                const stripeInvoice = await stripe.invoices.pay(invoice.stripeInvoiceId);

                if (stripeInvoice.status === 'paid') {
                    // Payment successful
                    await this.handleSuccessfulRetry(dunningAttempt, payment, invoice);

                    return {
                        attemptId: dunningAttempt.id,
                        success: true,
                        message: 'Payment retry successful'
                    };
                } else {
                    // Payment still pending
                    await this.handlePendingRetry(dunningAttempt);

                    return {
                        attemptId: dunningAttempt.id,
                        success: false,
                        message: 'Payment still pending'
                    };
                }
            } catch (stripeError) {
                // Payment failed again
                await this.handleFailedRetry(dunningAttempt, payment, invoice, stripeError.message);

                return {
                    attemptId: dunningAttempt.id,
                    success: false,
                    message: stripeError.message
                };
            }
        } catch (error) {
            console.error('Error retrying payment:', error);
            throw error;
        }
    }

    /**
     * Handle successful retry
     */
    async handleSuccessfulRetry(dunningAttempt, payment, invoice) {
        // Mark dunning attempt as successful
        await prisma.dunningAttempt.update({
            where: { id: dunningAttempt.id },
            data: { status: 'SUCCESS' }
        });

        // Update payment
        await prisma.payment.update({
            where: { id: payment.id },
            data: { status: 'SUCCEEDED' }
        });

        // Update invoice
        await prisma.invoice.update({
            where: { id: invoice.id },
            data: {
                status: 'PAID',
                paidAt: new Date(),
                amountPaid: invoice.total
            }
        });

        // Reactivate subscription
        if (invoice.subscription) {
            await prisma.subscription.update({
                where: { id: invoice.subscription.id },
                data: { status: 'ACTIVE' }
            });
        }

        // Send success email
        await emailService.sendPaymentSuccessEmail(payment.customer, payment, invoice);
    }

    /**
     * Handle failed retry
     */
    async handleFailedRetry(dunningAttempt, payment, invoice, errorMessage) {
        const nextAttemptNumber = dunningAttempt.attemptNumber + 1;

        if (nextAttemptNumber > this.maxAttempts) {
            // Final attempt failed - abandon dunning
            await prisma.dunningAttempt.update({
                where: { id: dunningAttempt.id },
                data: {
                    status: 'ABANDONED',
                    errorMessage
                }
            });

            // Suspend subscription
            if (invoice.subscription) {
                await prisma.subscription.update({
                    where: { id: invoice.subscription.id },
                    data: { status: 'UNPAID' }
                });

                // Send final failure email
                await emailService.sendSubscriptionSuspendedEmail(
                    payment.customer,
                    invoice.subscription
                );
            }
        } else {
            // Create next retry attempt
            await prisma.dunningAttempt.update({
                where: { id: dunningAttempt.id },
                data: {
                    status: 'FAILED',
                    errorMessage
                }
            });

            await prisma.dunningAttempt.create({
                data: {
                    paymentId: payment.id,
                    attemptNumber: nextAttemptNumber,
                    status: 'PENDING',
                    errorMessage,
                    nextRetryAt: this.calculateNextRetry(nextAttemptNumber)
                }
            });

            // Send retry notification
            await emailService.sendPaymentRetryEmail(
                payment.customer,
                payment,
                nextAttemptNumber,
                this.maxAttempts
            );
        }
    }

    /**
     * Handle pending retry
     */
    async handlePendingRetry(dunningAttempt) {
        await prisma.dunningAttempt.update({
            where: { id: dunningAttempt.id },
            data: { status: 'PENDING' }
        });
    }

    /**
     * Calculate next retry date
     */
    calculateNextRetry(attemptNumber) {
        const daysToAdd = this.retryDays[attemptNumber - 1] || this.retryDays[this.retryDays.length - 1];
        const nextRetry = new Date();
        nextRetry.setDate(nextRetry.getDate() + daysToAdd);
        return nextRetry;
    }

    /**
     * Get dunning statistics
     */
    async getDunningStats() {
        const totalFailed = await prisma.dunningAttempt.count({
            where: { status: { in: ['FAILED', 'ABANDONED'] } }
        });

        const totalRecovered = await prisma.dunningAttempt.count({
            where: { status: 'SUCCESS' }
        });

        const pendingRetries = await prisma.dunningAttempt.count({
            where: { status: 'PENDING' }
        });

        const recoveryRate = totalFailed + totalRecovered > 0
            ? (totalRecovered / (totalFailed + totalRecovered)) * 100
            : 0;

        return {
            totalFailed,
            totalRecovered,
            pendingRetries,
            recoveryRate: recoveryRate.toFixed(2)
        };
    }

    /**
     * Get customer dunning attempts
     */
    async getCustomerDunningAttempts(customerId) {
        return await prisma.dunningAttempt.findMany({
            where: {
                payment: {
                    customerId
                }
            },
            include: {
                payment: {
                    include: {
                        invoice: true
                    }
                }
            },
            orderBy: { attemptedAt: 'desc' }
        });
    }
}

module.exports = new DunningService();
