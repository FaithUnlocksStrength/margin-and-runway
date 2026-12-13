import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import Stripe from "https://esm.sh/stripe@14.25.0?target=deno";
import { jsonResponse, optionsResponse, requiredEnv } from "../_shared/http.ts";

Deno.serve(async request => {
  const options = optionsResponse(request);
  if (options) return options;
  if (request.method !== "POST") {
    return jsonResponse(request, { error: "Method not allowed." }, 405);
  }

  try {
    const authorization = request.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) {
      return jsonResponse(request, { error: "Sign in before managing billing." }, 401);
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

    const { data: subscription, error: subscriptionError } = await supabase
      .from("subscriptions")
      .select("stripe_customer_id")
      .eq("user_id", user.id)
      .maybeSingle();
    if (subscriptionError) throw subscriptionError;
    if (!subscription?.stripe_customer_id) {
      return jsonResponse(request, { error: "No billing account was found for this user." }, 404);
    }

    const stripe = new Stripe(requiredEnv("STRIPE_SECRET_KEY"), {
      httpClient: Stripe.createFetchHttpClient(),
    });
    const siteUrl = new URL(requiredEnv("SITE_URL"));
    const returnUrl = new URL(siteUrl);
    returnUrl.hash = "pricing";
    const session = await stripe.billingPortal.sessions.create({
      customer: subscription.stripe_customer_id,
      return_url: returnUrl.href,
    });
    return jsonResponse(request, { url: session.url });
  } catch (error) {
    console.error("Billing portal session creation failed:", error);
    return jsonResponse(request, { error: "Unable to open billing management. Please try again later." }, 500);
  }
});
