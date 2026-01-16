# Payment and Subscription Management System

A comprehensive, production-ready payment and subscription management system built with Node.js, Express, PostgreSQL, Stripe, and React.

## Features

### 🎯 Core Functionality
- **Subscription Management**: Create, upgrade, downgrade, and cancel subscriptions
- **Payment Processing**: Secure payment handling via Stripe
- **Automated Billing**: Scheduled billing for recurring subscriptions
- **Dunning Management**: Automated retry logic for failed payments
- **Customer Portal**: Self-service subscription and billing management
- **Admin Dashboard**: Plan management and customer overview

### 🔒  Security
- JWT authentication
- PCI-compliant payment processing (via Stripe)
- Webhook signature verification
- Secure password hashing with bcrypt

### 📊 Business Features
- Multiple subscription plans
- Proration for upgrades/downgrades
- Free trial support
- Invoice generation
- Payment method management
- Email notifications

## Tech Stack

### Backend
- **Runtime**: Node.js
- **Framework**: Express.js
- **Database**: PostgreSQL with Prisma ORM
- **Payments**: Stripe
- **Auth**: JWT
- **Scheduling**: Node-cron
- **Email**: Nodemailer

### Frontend
- **Framework**: React 18
- **Routing**: React Router v6
- **Payments**: Stripe Elements
- **Styling**: CSS (modern design system)

## Prerequisites

- Node.js (v16 or higher)
- PostgreSQL (v13 or higher)
- Stripe account ([signup here](https://dashboard.stripe.com/register))

## Installation

### 1. Clone and Install Dependencies

```bash
# Clone the repository
git clone <repository-url>
cd project

# Install backend dependencies
npm install

# Install frontend dependencies
cd frontend
npm install
cd ..
```

### 2. Setup Environment Variables

#### Backend (.env)

```bash
cp .env.example .env
```

Edit `.env` with your values:

```env
# Database
DATABASE_URL="postgresql://user:password@localhost:5432/subscription_db"

# JWT
JWT_SECRET=your_super_secret_jwt_key_change_in_production

# Stripe
STRIPE_SECRET_KEY=sk_test_your_stripe_secret_key
STRIPE_PUBLISHABLE_KEY=pk_test_your_stripe_publishable_key
STRIPE_WEBHOOK_SECRET=whsec_your_webhook_secret

# Email
EMAIL_HOST=smtp.gmail.com
EMAIL_USER=your-email@gmail.com
EMAIL_PASSWORD=your-app-password
```

#### Frontend (.env)

```bash
cd frontend
cp .env.example .env
```

Edit `frontend/.env`:

```env
REACT_APP_API_URL=http://localhost:5000/api
REACT_APP_STRIPE_PUBLISHABLE_KEY=pk_test_your_stripe_publishable_key
```

### 3. Setup Database

```bash
# Generate Prisma client
npx prisma generate

# Run database migrations
npx prisma migrate dev
```

### 4. Configure Stripe

1. **Get API Keys**:
   - Go to [Stripe Dashboard](https://dashboard.stripe.com/apikeys)
   - Copy your test API keys

2. **Create Products and Prices**:
   - Create products in [Stripe Dashboard](https://dashboard.stripe.com/products)
   - Note the Price IDs

3. **Setup Webhook**:
   - Install Stripe CLI: `stripe login`
   - Forward webhooks: `stripe listen --forward-to localhost:5000/api/webhooks/stripe`
   - Copy the webhook secret to `.env`

### 5. Seed Database with Plans

Create plans manually via your application or directly in the database:

```javascript
// Example: Create a plan
POST /api/plans
{
  "name": "Pro Plan",
  "description": "Perfect for professionals",
  "amount": 2999, // $29.99 in cents
  "interval": "MONTH",
  "features": ["Feature 1", "Feature 2", "Feature 3"],
  "stripePriceId": "price_xxx",
  "stripeProductId": "prod_xxx"
}
```

## Running the Application

### Development Mode

```bash
# Terminal 1: Run backend
npm run dev

# Terminal 2: Run frontend
cd frontend
npm start

# Terminal 3: Forward Stripe webhooks
stripe listen --forward-to localhost:5000/api/webhooks/stripe
```

The application will be available at:
- Frontend: http://localhost:3000
- Backend: http://localhost:5000

### Production Mode

```bash
# Build frontend
cd frontend
npm run build

# Start backend (with built frontend)
cd ..
NODE_ENV=production npm start
```

## Testing

### Test Cards (Stripe)

- **Success**: 4242 4242 4242 4242
- **Declined**: 4000 0000 0000 0002
- **3D Secure**: 4000 0025 0000 3155
- Use any future expiry date and any 3-digit CVC

### API Testing

```bash
# Register a user
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "name": "John Doe",
    "email": "john@example.com",
    "password": "securepassword"
  }'

# Create subscription
curl -X POST http://localhost:5000/api/subscriptions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "planId": "plan_id",
    "paymentMethodId": "pm_card_visa"
  }'
```

## Project Structure

```
project/
├── src/
│   ├── config/          # Database and Stripe configuration
│   ├── middleware/      # Auth and admin middleware
│   ├── routes/          # API routes
│   ├── services/        # Business logic
│   ├── utils/           # Utilities (email, etc.)
│   ├── jobs/            # Cron jobs
│   └── server.js        # Express server
├── prisma/
│   └── schema.prisma    # Database schema
├── frontend/
│   └── src/
│       ├── pages/       # React pages
│       ├── context/     # React context
│       └── utils/       # API utilities
└── package.json

```

## Key Features Explained

### Subscription Lifecycle

1. **Sign-up**: User selects plan → enters payment → subscription created
2. **Upgrade**: Immediate access + prorated charge
3. **Downgrade**: Takes effect next billing period
4. **Cancel**: Immediate or end-of-period options

### Automated Billing

- Runs daily at 2 AM UTC
- Processes all subscriptions due for renewal
- Creates invoices automatically
- Sends email notifications

### Dunning Management

- 3 retry attempts over 7 days (1, 3, 7 days)
- Automated email notifications
- Subscription suspension after final failure
- Recovery statistics tracking

### Email Notifications

- Subscription confirmation
- Payment success/failure
- Dunning notifications
- Cancellation confirmation
- Invoice emails

## Environment Variables Reference

| Variable | Description | Required |
|----------|-------------|----------|
| DATABASE_URL | PostgreSQL connection string | Yes |
| JWT_SECRET | Secret for JWT tokens | Yes |
| STRIPE_SECRET_KEY | Stripe secret API key | Yes |
| STRIPE_PUBLISHABLE_KEY | Stripe publishable key | Yes |
| STRIPE_WEBHOOK_SECRET | Stripe webhook secret | Yes |
| EMAIL_HOST | SMTP host | Yes |
| EMAIL_USER | SMTP username | Yes |
| EMAIL_PASSWORD | SMTP password | Yes |
| PORT | Server port (default: 5000) | No |
| NODE_ENV | Environment (development/production) | No |

## Deployment

### Database Migration

```bash
# Production migration
npx prisma migrate deploy
```

### Stripe Webhooks (Production)

1. Go to [Stripe Webhooks](https://dashboard.stripe.com/webhooks)
2. Add endpoint: `https://your-domain.com/api/webhooks/stripe`
3. Select events to listen for
4. Copy webhook secret to production `.env`

### Recommended Platforms

- **Backend**: Heroku, Railway, Render (see [Render Deployment](#render-deployment))
- **Frontend**: Vercel, Netlify
- **Database**: Heroku Postgres, Supabase, Railway

### Render Deployment

1. **Create Web Service**: Connect your GitHub repository to Render.
2. **Build Command**: `npm install && npx prisma generate`
3. **Start Command**: `node src/server.js` (or `npm start`)
4. **Environment Variables**:
   Add the following in the **Environment** tab:
   - `STRIPE_SECRET_KEY`: Your Stripe secret key.
   - `DATABASE_URL`: Your PostgreSQL connection string.
   - `JWT_SECRET`: A secure random string for tokens.
   - `STRIPE_WEBHOOK_SECRET`: Your Stripe webhook secret.
   - `NODE_ENV`: `production`
   - `APP_URL`: Your frontend URL.
   - `API_URL`: Your backend URL.
5. **Database**: If using Render PostgreSQL, the `DATABASE_URL` will be provided automatically if you link the services.

## Troubleshooting

### Webhook Issues
- Verify webhook secret is correct
- Check Stripe CLI is running in development
- Ensure endpoint is publicly accessible in production

### Payment Failures
- Check Stripe Dashboard for error details
- Verify payment method is valid
- Check dunning attempts in database

### Database Connection
- Verify DATABASE_URL is correct
- Ensure PostgreSQL is running
- Check firewall settings

## License

MIT

## Support

For issues and questions:
- Check Stripe Documentation: https://stripe.com/docs
- Prisma Documentation: https://www.prisma.io/docs
- React Documentation: https://react.dev
