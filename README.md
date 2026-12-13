# Margin & Runway

A static small-business pricing and cash-flow site hosted on GitHub Pages. Supabase Auth and Edge Functions provide accounts and a server-side integration with Stripe subscriptions.

## What is included

- Email/password sign-up and sign-in using Supabase Auth.
- Authenticated Stripe Checkout for Pro, Growth, and Business monthly or yearly plans.
- Stripe Customer Portal links for customers to manage billing.
- A Stripe webhook that records subscription status in Supabase.
- Row-level security so a signed-in user can read only their own subscription record.

The calculator and business records still stay in the visitor's browser. They are not synced to accounts. Account email and subscription status are handled by Supabase; card details are handled by Stripe. Paid-only product features still need to be implemented and access-controlled before those benefits are advertised as available.

## Configure Supabase

1. Create a Supabase project and copy its Project URL and publishable anon key.
2. Put those two **public** values in `supabase-config.js`:

   ```js
   window.MR_SUPABASE_CONFIG = {
     url: "https://YOUR_PROJECT_REF.supabase.co",
     anonKey: "YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY"
   };
   ```

   The anon/publishable key is intended for browser use. Never put a Supabase service-role key or Stripe secret key in this file or any frontend code.
3. Configure Supabase Auth's Site URL and allowed redirect URL to:
   `https://faithunlockstrength.github.io/margin-and-runway/`
4. Apply the database migration:

   ```sh
   supabase login
   supabase link --project-ref YOUR_PROJECT_REF
   supabase db push
   ```

   The webhook function has JWT verification disabled in `supabase/config.toml` because Stripe authenticates requests with its webhook signature. Checkout and portal functions require a signed-in Supabase user.

## Configure Stripe

1. Start in Stripe test mode. Create recurring monthly and yearly Prices matching the displayed plan amounts, then copy their Price IDs.
2. Set these Supabase Edge Function secrets (replace every example value):

   ```sh
   supabase secrets set \
     SITE_URL="https://faithunlockstrength.github.io/margin-and-runway/" \
     STRIPE_SECRET_KEY="sk_test_..." \
     STRIPE_PRICE_PRO_MONTH="price_..." \
     STRIPE_PRICE_PRO_YEAR="price_..." \
     STRIPE_PRICE_GROWTH_MONTH="price_..." \
     STRIPE_PRICE_GROWTH_YEAR="price_..." \
     STRIPE_PRICE_BUSINESS_MONTH="price_..." \
     STRIPE_PRICE_BUSINESS_YEAR="price_..."
   ```

   Supabase supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. Do not copy the service-role key into this repository.
3. Deploy the Edge Functions:

   ```sh
   supabase functions deploy create-checkout-session
   supabase functions deploy create-portal-session
   supabase functions deploy stripe-webhook
   ```

4. In Stripe, create a webhook endpoint at:
   `https://YOUR_PROJECT_REF.supabase.co/functions/v1/stripe-webhook`
   Subscribe it to `checkout.session.completed`, `customer.subscription.updated`, and `customer.subscription.deleted`. Set the endpoint's signing secret in Supabase:

   ```sh
   supabase secrets set STRIPE_WEBHOOK_SECRET="whsec_..."
   ```

5. Enable and configure Stripe's Customer Portal, then test sign-up, email confirmation, a test checkout, subscription updates, and billing management before switching Stripe to live mode.

## Publish

Commit and push the site files to `main`; GitHub Actions deploys the static site to Pages. `supabase-config.js` contains public client configuration, while Stripe secrets remain in Supabase. Edge Functions and database migrations are deployed separately with the Supabase CLI.

Before accepting live payments, confirm the prices, refund/cancellation terms, and which paid features are actually delivered.
