/**
 * Environment variables validation
 * Ensures all required environment variables are present before starting the server
 */

const requiredEnvVars = [
    'DATABASE_URL',
    'JWT_SECRET',
    'STRIPE_SECRET_KEY',
    'STRIPE_WEBHOOK_SECRET',
];

const optionalEnvVars = [
    'PORT',
    'NODE_ENV',
    'APP_URL',
    'API_URL',
    'EMAIL_HOST',
    'EMAIL_PORT',
    'EMAIL_USER',
    'EMAIL_PASSWORD',
    'EMAIL_FROM',
];

function validateEnv() {
    const missing = requiredEnvVars.filter(varName => !process.env[varName]);

    if (missing.length > 0) {
        console.error('❌ Missing required environment variables:');
        missing.forEach(varName => {
            console.error(`   - ${varName}`);
        });
        console.error('\nPlease set these variables in your environment or .env file.');

        if (process.env.NODE_ENV === 'production') {
            console.error('CRITICAL: Missing environment variables in production. Exiting...');
            process.exit(1);
        }
    }

    const missingOptional = optionalEnvVars.filter(varName => !process.env[varName]);
    if (missingOptional.length > 0) {
        console.warn('⚠️ Missing optional environment variables (using defaults if available):');
        missingOptional.forEach(varName => {
            console.warn(`   - ${varName}`);
        });
    }
}

module.exports = { validateEnv };
