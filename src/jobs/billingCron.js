const cron = require('node-cron');
const billingService = require('../services/billingService');
const dunningService = require('../services/dunningService');

/**
 * Daily billing job - runs at 2:00 AM every day
 * Processes subscriptions that are due for renewal
 */
const billingCronJob = cron.schedule('0 2 * * *', async () => {
    console.log('Running daily billing job...');

    try {
        const results = await billingService.processDueSubscriptions();
        console.log(`Billing job completed. Processed ${results.length} subscriptions.`);

        const successful = results.filter(r => r.success).length;
        const failed = results.length - successful;
        console.log(`Successful: ${successful}, Failed: ${failed}`);
    } catch (error) {
        console.error('Error in billing cron job:', error);
    }
}, {
    scheduled: false,
    timezone: 'UTC'
});

/**
 * Dunning retry job - runs every 6 hours
 * Processes payment retry attempts for failed payments
 */
const dunningCronJob = cron.schedule('0 */6 * * *', async () => {
    console.log('Running dunning retry job...');

    try {
        const results = await dunningService.processRetries();
        console.log(`Dunning job completed. Processed ${results.length} retry attempts.`);

        const successful = results.filter(r => r.success).length;
        const failed = results.length - successful;
        console.log(`Successful: ${successful}, Failed: ${failed}`);
    } catch (error) {
        console.error('Error in dunning cron job:', error);
    }
}, {
    scheduled: false,
    timezone: 'UTC'
});

/**
 * Start all cron jobs
 */
function startCronJobs() {
    console.log('Starting cron jobs...');
    billingCronJob.start();
    dunningCronJob.start();
    console.log('Cron jobs started successfully');
}

/**
 * Stop all cron jobs
 */
function stopCronJobs() {
    console.log('Stopping cron jobs...');
    billingCronJob.stop();
    dunningCronJob.stop();
    console.log('Cron jobs stopped');
}

module.exports = {
    startCronJobs,
    stopCronJobs,
    billingCronJob,
    dunningCronJob
};
