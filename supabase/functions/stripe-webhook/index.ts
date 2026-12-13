import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import Stripe from "https://esm.sh/stripe@14.25.0?target=deno";
import { requiredEnv } from "../_shared/http.ts";

const stripe = new Stripe(requiredEnv("STRIPE_SECRET_KEY"), {
  httpClient: Stripe.createFetchHttpClient(),
});
const cryptoProvider = Stripe.createSubtleCryptoProvider();

function isPlan(value: string | undefined): value is "pro" | "growth" | "business" {
  return value === "pro" || value === "growth" || value === "business";
}

function isInterval(value: string | undefined): value is "month" | "year" {
  return value === "month" || value === "year";
}

async function saveSubscription(subscription: Stripe.Subscription, userId: string) {
  const plan = subscription.metadata.plan;
  const interval = subscription.metadata.billing_interval;
  if (!isPlan(plan) || !isInterval(interval)) {
    throw new Error("Subscription metadata is missing or invalid.");
  }

  const admin = createClient(
    requiredEnv("SUPABASE_URL"),
    requiredEnv("SUPABASE_SERVICE_ROLE_KEY"),
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
  const { error } = await admin.from("subscriptions").upsert({
    user_id: userId,
    stripe_customer_id: subscription.customer,
    stripe_subscription_id: subscription.id,
    plan,
    billing_interval: interval,
    status: subscription.status,
    current_period_end: new Date(subscription.current_period_end * 1000).toISOString(),
    updated_at: new Date().toISOString(),
  }, { onConflict: "user_id" });
  if (error) throw error;
}

Deno.serve(async request => {
  if (request.method !== "POST") {
    return new Response("Method not allowed.", { status: 405 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) return new Response("Missing Stripe signature.", { status: 400 });

  let event: Stripe.Event;
  try {
    const body = await request.text();
    event = await stripe.webhooks.constructEventAsync(
      body,
      signature,
      requiredEnv("STRIPE_WEBHOOK_SECRET"),
      undefined,
      cryptoProvider,
    );
  } catch (error) {
    console.error("Stripe webhook signature verification failed:", error);
    return new Response("Invalid Stripe webhook signature.", { status: 400 });
  }

  try {
    if (event.type === "checkout.session.completed") {
      const session = event.data.object as Stripe.Checkout.Session;
      const subscriptionId = typeof session.subscription === "string"
        ? session.subscription
        : session.subscription?.id;
      const userId = session.metadata?.user_id || session.client_reference_id;
      if (session.mode === "subscription" && subscriptionId && userId) {
        const subscription = await stripe.subscriptions.retrieve(subscriptionId);
        await saveSubscription(subscription, userId);
      }
    } else if (
      event.type === "customer.subscription.updated"
      || event.type === "customer.subscription.deleted"
    ) {
      const subscription = event.data.object as Stripe.Subscription;
      const userId = subscription.metadata.user_id;
      if (!userId) throw new Error("Subscription event is missing its user ID.");
      await saveSubscription(subscription, userId);
    }
  } catch (error) {
    console.error(`Stripe webhook ${event.type} could not be processed:`, error);
    return new Response("Webhook processing failed.", { status: 500 });
  }

  return Response.json({ received: true });
});
