const $ = id => document.getElementById(id);
const config = window.MR_SUPABASE_CONFIG || {};
const dialog = $('accountDialog');
let supabase = null;
let pendingPlan = null;

function message(text, isError = false) {
  const target = $('accountMessage');
  target.textContent = text;
  target.classList.toggle('error', isError);
}

function openDialog() {
  if (!dialog.open) dialog.showModal();
}

function stripeUrl(value, host) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === host ? url.href : null;
  } catch {
    return null;
  }
}

async function updateAccount(user) {
  $('accountForm').hidden = Boolean(user);
  $('signedInPanel').hidden = !user;
  if (!user) {
    $('accountTitle').textContent = 'Your account';
    $('membershipStatus').textContent = '';
    $('manageBilling').hidden = true;
    return;
  }

  $('accountTitle').textContent = 'Account';
  $('signedInEmail').textContent = user.email || '';
  $('membershipStatus').textContent = 'Checking membership…';
  const { data, error } = await supabase
    .from('subscriptions')
    .select('plan,billing_interval,status,current_period_end,stripe_customer_id')
    .eq('user_id', user.id)
    .maybeSingle();

  if (error) {
    $('membershipStatus').textContent = 'Could not load membership status. Please try again.';
    message(error.message, true);
    return;
  }
  if (!data) {
    $('membershipStatus').textContent = 'Free plan. No active paid membership.';
    $('manageBilling').hidden = true;
    return;
  }
  const paid = ['active', 'trialing', 'past_due'].includes(data.status);
  const end = data.current_period_end
    ? new Date(data.current_period_end).toLocaleDateString()
    : '';
  $('membershipStatus').textContent = `${data.plan} (${data.billing_interval}), ${data.status}${end ? ` · renews or ends ${end}` : ''}${paid ? '' : ' · paid access is inactive'}`;
  $('manageBilling').hidden = !data.stripe_customer_id;
}

async function startCheckout(plan) {
  if (!supabase) {
    message('Account setup is not connected yet. The site owner must finish the Supabase and Stripe setup.', true);
    openDialog();
    return;
  }
  const { data, error } = await supabase.functions.invoke('create-checkout-session', {
    body: { plan, interval: window.MR_BILLING_INTERVAL || 'year' }
  });
  if (error) {
    message(`Could not start checkout: ${error.message}`, true);
    openDialog();
    return;
  }
  const checkout = stripeUrl(data?.url, 'checkout.stripe.com');
  if (!checkout) {
    message('Checkout returned an invalid payment link. Please contact the site owner.', true);
    openDialog();
    return;
  }
  window.location.assign(checkout);
}

async function initialize() {
  $('accountButton').addEventListener('click', openDialog);
  $('closeAccount').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });

  document.querySelectorAll('.join[data-plan]').forEach(button => {
    button.addEventListener('click', async event => {
      event.preventDefault();
      if (!supabase) {
        openDialog();
        return;
      }
      const { data: { session }, error } = await supabase.auth.getSession();
      if (error) {
        message(`Could not check your sign-in: ${error.message}`, true);
        openDialog();
        return;
      }
      if (!session) {
        pendingPlan = button.dataset.plan;
        message('Sign in or create an account to continue to secure checkout.');
        openDialog();
        return;
      }
      await startCheckout(button.dataset.plan);
    });
  });

  if (!config.url || !config.anonKey) {
    $('accountForm').hidden = true;
    message('Account setup is not connected yet. The site owner must add the Supabase project URL and publishable anon key.');
    $('signInButton').disabled = true;
    $('signUpButton').disabled = true;
    $('accountForm').addEventListener('submit', event => event.preventDefault());
    $('signUpButton').addEventListener('click', event => event.preventDefault());
    return;
  }

  try {
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
    supabase = createClient(config.url, config.anonKey, {
      auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }
    });
  } catch (error) {
    message(`Account service failed to load: ${error.message}`, true);
    $('accountForm').hidden = true;
    return;
  }

  supabase.auth.onAuthStateChange((_event, session) => {
    queueMicrotask(() => {
      void updateAccount(session?.user || null);
    });
  });

  $('accountForm').addEventListener('submit', async event => {
    event.preventDefault();
    const email = $('accountEmail').value.trim();
    const password = $('accountPassword').value;
    $('signInButton').disabled = true;
    $('signUpButton').disabled = true;
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      message(`Signed in as ${data.user.email}.`);
      await updateAccount(data.user);
      if (pendingPlan) {
        const plan = pendingPlan;
        pendingPlan = null;
        await startCheckout(plan);
      }
    } catch (error) {
      message(error.message || 'Sign-in failed. Please try again.', true);
    } finally {
      $('signInButton').disabled = false;
      $('signUpButton').disabled = false;
    }
  });

  $('signUpButton').addEventListener('click', async () => {
    const email = $('accountEmail').value.trim();
    const password = $('accountPassword').value;
    if (!$('accountForm').reportValidity()) return;
    $('signInButton').disabled = true;
    $('signUpButton').disabled = true;
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: `${location.origin}${location.pathname}` }
      });
      if (error) throw error;
      if (data.session) {
        message('Account created and signed in.');
        await updateAccount(data.user);
        if (pendingPlan) {
          const plan = pendingPlan;
          pendingPlan = null;
          await startCheckout(plan);
        }
      } else {
        message('Account created. Check your email to confirm your address, then sign in here.');
      }
    } catch (error) {
      message(error.message || 'Account creation failed. Please try again.', true);
    } finally {
      $('signInButton').disabled = false;
      $('signUpButton').disabled = false;
    }
  });

  $('manageBilling').addEventListener('click', async () => {
    $('manageBilling').disabled = true;
    try {
      const { data, error } = await supabase.functions.invoke('create-portal-session');
      if (error) throw error;
      const portal = stripeUrl(data?.url, 'billing.stripe.com');
      if (!portal) throw new Error('Stripe returned an invalid billing portal link.');
      location.assign(portal);
    } catch (error) {
      message(`Could not open billing management: ${error.message}`, true);
    } finally {
      $('manageBilling').disabled = false;
    }
  });

  $('signOutButton').addEventListener('click', async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      message(`Could not sign out: ${error.message}`, true);
      return;
    }
    message('You are signed out.');
  });

  const { data: { session }, error } = await supabase.auth.getSession();
  if (error) message(`Could not restore your sign-in: ${error.message}`, true);
  else await updateAccount(session?.user || null);
  const query = new URLSearchParams(location.search);
  if (query.get('checkout') === 'success') {
    message('Payment submitted. Your membership status will update after Stripe confirms it.');
    openDialog();
    query.delete('checkout');
    const remainingQuery = query.toString();
    const cleanUrl = `${location.pathname}${remainingQuery ? `?${remainingQuery}` : ''}${location.hash}`;
    history.replaceState(null, '', cleanUrl);
  }
}

void initialize().catch(error => {
  console.error('Account initialization failed:', error);
  message(`Account service failed to initialize: ${error.message || 'Please try again later.'}`, true);
  $('accountForm').hidden = true;
});
