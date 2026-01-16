const nodemailer = require('nodemailer');

class EmailService {
    constructor() {
        this.transporter = nodemailer.createTransport({
            host: process.env.EMAIL_HOST,
            port: parseInt(process.env.EMAIL_PORT),
            secure: process.env.EMAIL_SECURE === 'true',
            auth: {
                user: process.env.EMAIL_USER,
                pass: process.env.EMAIL_PASSWORD
            }
        });
    }

    /**
     * Send subscription confirmation email
     */
    async sendSubscriptionConfirmation(customer, subscription, plan) {
        const mailOptions = {
            from: process.env.EMAIL_FROM,
            to: customer.email,
            subject: `Welcome to ${plan.name}!`,
            html: `
        <h1>Welcome, ${customer.name}!</h1>
        <p>Thank you for subscribing to <strong>${plan.name}</strong>.</p>
        <p><strong>Subscription Details:</strong></p>
        <ul>
          <li>Plan: ${plan.name}</li>
          <li>Price: $${(plan.amount / 100).toFixed(2)}/${plan.interval}</li>
          <li>Next billing date: ${new Date(subscription.currentPeriodEnd).toLocaleDateString()}</li>
        </ul>
        <p>You can manage your subscription anytime from your dashboard.</p>
        <p>Best regards,<br>The Team</p>
      `
        };

        try {
            await this.transporter.sendMail(mailOptions);
            console.log(`Subscription confirmation sent to ${customer.email}`);
        } catch (error) {
            console.error('Error sending subscription confirmation:', error);
        }
    }

    /**
     * Send invoice email
     */
    async sendInvoiceEmail(customer, invoice) {
        const mailOptions = {
            from: process.env.EMAIL_FROM,
            to: customer.email,
            subject: `Invoice ${invoice.number} - $${(invoice.total / 100).toFixed(2)}`,
            html: `
        <h1>New Invoice</h1>
        <p>Hello ${customer.name},</p>
        <p>Your invoice is ready.</p>
        <p><strong>Invoice Details:</strong></p>
        <ul>
          <li>Invoice Number: ${invoice.number}</li>
          <li>Amount: $${(invoice.total / 100).toFixed(2)}</li>
          <li>Status: ${invoice.status}</li>
          <li>Due Date: ${invoice.dueDate ? new Date(invoice.dueDate).toLocaleDateString() : 'Paid'}</li>
        </ul>
        ${invoice.invoiceUrl ? `<p><a href="${invoice.invoiceUrl}">View Invoice</a></p>` : ''}
        ${invoice.pdfUrl ? `<p><a href="${invoice.pdfUrl}">Download PDF</a></p>` : ''}
        <p>Thank you for your business!</p>
      `
        };

        try {
            await this.transporter.sendMail(mailOptions);
            console.log(`Invoice email sent to ${customer.email}`);
        } catch (error) {
            console.error('Error sending invoice email:', error);
        }
    }

    /**
     * Send payment failed email
     */
    async sendPaymentFailedEmail(customer, payment, invoice, nextRetryDate) {
        const mailOptions = {
            from: process.env.EMAIL_FROM,
            to: customer.email,
            subject: 'Payment Failed - Action Required',
            html: `
        <h1>Payment Failed</h1>
        <p>Hello ${customer.name},</p>
        <p>We were unable to process your payment for invoice ${invoice.number}.</p>
        <p><strong>Details:</strong></p>
        <ul>
          <li>Amount: $${(payment.amount / 100).toFixed(2)}</li>
          <li>Reason: ${payment.failureReason || 'Payment declined'}</li>
        </ul>
        <p>We will automatically retry the payment on ${new Date(nextRetryDate).toLocaleDateString()}.</p>
        <p>To avoid service interruption, please update your payment method in your dashboard.</p>
        <p><a href="${process.env.APP_URL}/billing">Update Payment Method</a></p>
      `
        };

        try {
            await this.transporter.sendMail(mailOptions);
            console.log(`Payment failed email sent to ${customer.email}`);
        } catch (error) {
            console.error('Error sending payment failed email:', error);
        }
    }

    /**
     * Send payment success email
     */
    async sendPaymentSuccessEmail(customer, payment, invoice) {
        const mailOptions = {
            from: process.env.EMAIL_FROM,
            to: customer.email,
            subject: 'Payment Successful',
            html: `
        <h1>Payment Received</h1>
        <p>Hello ${customer.name},</p>
        <p>Thank you! We've successfully received your payment.</p>
        <p><strong>Details:</strong></p>
        <ul>
          <li>Invoice: ${invoice.number}</li>
          <li>Amount: $${(payment.amount / 100).toFixed(2)}</li>
          <li>Date: ${new Date().toLocaleDateString()}</li>
        </ul>
        ${invoice.pdfUrl ? `<p><a href="${invoice.pdfUrl}">Download Receipt</a></p>` : ''}
      `
        };

        try {
            await this.transporter.sendMail(mailOptions);
            console.log(`Payment success email sent to ${customer.email}`);
        } catch (error) {
            console.error('Error sending payment success email:', error);
        }
    }

    /**
     * Send payment retry notification
     */
    async sendPaymentRetryEmail(customer, payment, attemptNumber, maxAttempts) {
        const mailOptions = {
            from: process.env.EMAIL_FROM,
            to: customer.email,
            subject: `Payment Retry ${attemptNumber} of ${maxAttempts}`,
            html: `
        <h1>Payment Retry Notification</h1>
        <p>Hello ${customer.name},</p>
        <p>We attempted to retry your payment but it failed again.</p>
        <p><strong>Attempt ${attemptNumber} of ${maxAttempts}</strong></p>
        <p>Amount: $${(payment.amount / 100).toFixed(2)}</p>
        <p>Please update your payment method to avoid service interruption.</p>
        <p><a href="${process.env.APP_URL}/billing">Update Payment Method</a></p>
      `
        };

        try {
            await this.transporter.sendMail(mailOptions);
            console.log(`Payment retry email sent to ${customer.email}`);
        } catch (error) {
            console.error('Error sending payment retry email:', error);
        }
    }

    /**
     * Send subscription suspended email
     */
    async sendSubscriptionSuspendedEmail(customer, subscription) {
        const mailOptions = {
            from: process.env.EMAIL_FROM,
            to: customer.email,
            subject: 'Subscription Suspended - Immediate Action Required',
            html: `
        <h1>Subscription Suspended</h1>
        <p>Hello ${customer.name},</p>
        <p>Your subscription has been suspended due to multiple failed payment attempts.</p>
        <p>To restore your access, please update your payment method and contact support.</p>
        <p><a href="${process.env.APP_URL}/billing">Update Payment Method</a></p>
        <p>If you have questions, please contact our support team.</p>
      `
        };

        try {
            await this.transporter.sendMail(mailOptions);
            console.log(`Subscription suspended email sent to ${customer.email}`);
        } catch (error) {
            console.error('Error sending subscription suspended email:', error);
        }
    }

    /**
     * Send cancellation confirmation
     */
    async sendCancellationConfirmation(customer, subscription, plan) {
        const mailOptions = {
            from: process.env.EMAIL_FROM,
            to: customer.email,
            subject: 'Subscription Canceled',
            html: `
        <h1>Subscription Canceled</h1>
        <p>Hello ${customer.name},</p>
        <p>Your subscription to <strong>${plan.name}</strong> has been canceled.</p>
        <p>Your access will continue until ${new Date(subscription.currentPeriodEnd).toLocaleDateString()}.</p>
        <p>We're sorry to see you go. If you change your mind, you can reactivate your subscription anytime.</p>
        <p>Thank you for being with us!</p>
      `
        };

        try {
            await this.transporter.sendMail(mailOptions);
            console.log(`Cancellation confirmation sent to ${customer.email}`);
        } catch (error) {
            console.error('Error sending cancellation confirmation:', error);
        }
    }
}

module.exports = new EmailService();
