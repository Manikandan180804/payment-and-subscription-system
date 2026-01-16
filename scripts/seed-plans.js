require('dotenv').config();
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function seedPlans() {
    console.log('🌱 Seeding subscription plans...');

    try {
        // Clear existing plans
        console.log('🧹 Clearing existing plans...');
        await prisma.plan.deleteMany();

        // Create Basic Plan
        const basic = await prisma.plan.create({
            data: {
                name: 'Basic',
                description: 'Perfect for individuals and small projects',
                amount: 999, // $9.99 in cents
                currency: 'usd',
                interval: 'MONTH',
                intervalCount: 1,
                features: [
                    'Up to 5 projects',
                    '10GB storage',
                    'Email support',
                    'Basic analytics',
                    'Community access'
                ],
                isActive: true,
                trialDays: 14
            }
        });
        console.log('✅ Created Basic plan:', basic.name);

        // Create Pro Plan
        const pro = await prisma.plan.create({
            data: {
                name: 'Pro',
                description: 'Best for growing teams and businesses',
                amount: 2999, // $29.99 in cents
                currency: 'usd',
                interval: 'MONTH',
                intervalCount: 1,
                features: [
                    'Unlimited projects',
                    '100GB storage',
                    'Priority support',
                    'Advanced analytics',
                    'Team collaboration',
                    'API access',
                    'Custom integrations'
                ],
                isActive: true,
                trialDays: 14
            }
        });
        console.log('✅ Created Pro plan:', pro.name);

        // Create Enterprise Plan
        const enterprise = await prisma.plan.create({
            data: {
                name: 'Enterprise',
                description: 'For large organizations with custom needs',
                amount: 9999, // $99.99 in cents
                currency: 'usd',
                interval: 'MONTH',
                intervalCount: 1,
                features: [
                    'Everything in Pro',
                    'Unlimited storage',
                    '24/7 phone support',
                    'Dedicated account manager',
                    'Custom SLA',
                    'Advanced security',
                    'On-premise option',
                    'Training & onboarding'
                ],
                isActive: true,
                trialDays: 30
            }
        });
        console.log('✅ Created Enterprise plan:', enterprise.name);

        // Create Annual Plans
        const basicAnnual = await prisma.plan.create({
            data: {
                name: 'Basic (Annual)',
                description: 'Perfect for individuals and small projects - Save 20%',
                amount: 9590, // $95.90 in cents (20% off $119.88)
                currency: 'usd',
                interval: 'YEAR',
                intervalCount: 1,
                features: [
                    'Up to 5 projects',
                    '10GB storage',
                    'Email support',
                    'Basic analytics',
                    'Community access',
                    '💰 Save 20% with annual billing'
                ],
                isActive: true,
                trialDays: 14
            }
        });
        console.log('✅ Created Basic Annual plan:', basicAnnual.name);

        const proAnnual = await prisma.plan.create({
            data: {
                name: 'Pro (Annual)',
                description: 'Best for growing teams - Save 20%',
                amount: 28790, // $287.90 in cents (20% off $359.88)
                currency: 'usd',
                interval: 'YEAR',
                intervalCount: 1,
                features: [
                    'Unlimited projects',
                    '100GB storage',
                    'Priority support',
                    'Advanced analytics',
                    'Team collaboration',
                    'API access',
                    'Custom integrations',
                    '💰 Save 20% with annual billing'
                ],
                isActive: true,
                trialDays: 14
            }
        });
        console.log('✅ Created Pro Annual plan:', proAnnual.name);

        const enterpriseAnnual = await prisma.plan.create({
            data: {
                name: 'Enterprise (Annual)',
                description: 'For large organizations - Save 20%',
                amount: 95990, // $959.90 in cents (20% off $1199.88)
                currency: 'usd',
                interval: 'YEAR',
                intervalCount: 1,
                features: [
                    'Everything in Pro',
                    'Unlimited storage',
                    '24/7 phone support',
                    'Dedicated account manager',
                    'Custom SLA',
                    'Advanced security',
                    'On-premise option',
                    'Training & onboarding',
                    '💰 Save 20% with annual billing'
                ],
                isActive: true,
                trialDays: 30
            }
        });
        console.log('✅ Created Enterprise Annual plan:', enterpriseAnnual.name);

        console.log('\n🎉 Successfully seeded 6 subscription plans!');
        console.log('📊 Plans: Basic, Pro, Enterprise (Monthly & Annual)');
    } catch (error) {
        console.error('❌ Error seeding plans:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

seedPlans()
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
