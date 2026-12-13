import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import Stripe from "https://esm.sh/stripe@14.25.0?target=deno";
import { jsonResponse, optionsResponse, requiredEnv } from "../_shared/http.ts";

const plans = new Set(["pro", "growth", "business"]);
const intervals = new Set(["month", "year"]);

Deno.serve(async request => {
  const options = optionsResponse(request);
  if (options) return options;
  if (request.method !== "POST") {
    return jsonResponse(request, { error: "Method not allowed." }, 405);
  }

  try {
    const authorization = request.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) {
      return jsonResponse(request, { error: "Sign in before starting checkout." }, 401);
    }

    const supabase = createClient(
      requiredEnv("SUPABASE_URL"),
      requiredEnv("SUPABASE_ANON_KEY"),
      {
        auth: { autoRefreshToken: false, persistSession: false },
        global: { headers: { Authorization: authorization } },
      },
    );
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return jsonResponse(request, { error: "Your session is invalid. Please sign in again." }, 401);
    }

    const body = await request.json();
    const plan = typeof body.plan === "string" ? body.plan : "";
    const interval = typeof body.interval === "string" ? body.interval : "";
    if (!plans.has(plan) || !intervals.has(interval)) {
      return jsonResponse(request, { error: "Choose a valid plan and billing period." }, 400);
    }
    if (!user.email) {
      return jsonResponse(request, { error: "Your account needs a confirmed email address." }, 400);
    }

    const stripe = new Stripe(requiredEnv("STRIPE_SECRET_KEY"), {
      httpClient: Stripe.createFetchHttpClient(),
    });
    const priceId = requiredEnv(
      `STRIPE_PRICE_${plan.toUpperCase()}_${interval.toUpperCase()}`,
    );
    const { data: subscription, error: subscriptionError } = await supabase
      .from("subscriptions")
      .select("stripe_customer_id,status")
      .eq("user_id", user.id)
      .maybeSingle();
    if (subscriptionError) throw subscriptionError;
    if (subscription && ["active", "trialing", "past_due"].includes(subscription.status)) {
      return jsonResponse(request, {
        error: "You already have a subscription. Use Manage billing from your account.",
      }, 409);
    }

    const siteUrl = new URL(requiredEnv("SITE_URL"));
    const successUrl = new URL(siteUrl);
    successUrl.searchParams.set("checkout", "success");
    const cancelUrl = new URL(siteUrl);
    cancelUrl.hash = "pricing";
    const metadata = {
      user_id: user.id,
      plan,
      billing_interval: interval,
    };
    const customer = subscription?.stripe_customer_id
      ? { customer: subscription.stripe_customer_id }
      : { customer_email: user.email };

    const session = await stripe.checkout.sessions.create({
      ...customer,
      mode: "subscription",
      line_items: [{ price: priceId, quantity: 1 }],
      client_reference_id: user.id,
      metadata,
      subscription_data: { metadata },
      success_url: successUrl.href,
      cancel_url: cancelUrl.href,
      allow_promotion_codes: true,
    });
    if (!session.url) throw new Error("Stripe did not return a checkout URL.");

    return jsonResponse(request, { url: session.url });
  } catch (error) {
    console.error("Checkout session creation failed:", error);
    return jsonResponse(request, { error: "Unable to start checkout. Please try again later." }, 500);
  }
});
