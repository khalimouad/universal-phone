import { database } from './catalog.js';

const $ = selector => document.querySelector(selector);
const accountDialog = $('#account-dialog');
const accountForm = $('#account-form');
const accountStatus = $('#account-status');
const quoteDialog = $('#quote-dialog');
const quoteForm = $('#quote-form');
const quoteStatus = $('#quote-status');
let clientPromise;
let user;
let mode = 'signin';
let recovery = false;
let draft;
let quoteAfterSignIn = false;
let historyRequest = 0;

function getClient() {
  clientPromise ??= import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.95.3/+esm')
    .then(async ({ createClient }) => {
      const client = createClient(database.url, database.key);
      client.auth.onAuthStateChange((event, session) => {
        user = session?.user;
        if (event === 'PASSWORD_RECOVERY') {
          recovery = true;
          setMode('password');
          renderAccount();
          if (!accountDialog.open) accountDialog.showModal();
        } else if (event === 'SIGNED_OUT') {
          recovery = false;
          draft = undefined;
          quoteAfterSignIn = false;
          quoteForm.reset();
          if (quoteDialog.open) quoteDialog.close();
          setMode('signin');
          renderAccount();
        }
      });
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      user = data.session?.user;
      return client;
    })
    .catch(error => {
      clientPromise = undefined;
      throw error;
    });
  return clientPromise;
}

function setMode(next) {
  mode = next;
  const signup = mode === 'signup';
  const reset = mode === 'reset';
  const password = mode === 'password';
  $('#account-title').textContent = {
    signin: 'Customer sign in', signup: 'Create a wholesale account',
    reset: 'Reset your password', password: 'Set a new password'
  }[mode];
  $('#account-submit').textContent = {
    signin: 'Sign in', signup: 'Create account',
    reset: 'Send reset link', password: 'Update password'
  }[mode];
  $('#business-field').hidden = !signup;
  accountForm.elements.business.required = signup;
  $('#email-field').hidden = password;
  accountForm.elements.email.required = !password;
  $('#password-field').hidden = reset;
  accountForm.elements.password.required = !reset;
  accountForm.elements.password.minLength = signup || password ? 8 : 1;
  accountForm.elements.password.autocomplete = signup || password ? 'new-password' : 'current-password';
  accountForm.elements.password.value = '';
  $('#account-links').hidden = password;
  $('#account-switch').textContent = mode === 'signin' ? 'Create an account' : 'Back to sign in';
  $('#account-reset').hidden = mode !== 'signin';
  accountStatus.textContent = '';
}

function renderAccount() {
  const signedIn = Boolean(user && !recovery);
  accountForm.hidden = signedIn;
  $('#account-profile').hidden = !signedIn;
  $('#account-title').textContent = signedIn ? 'Customer account' : $('#account-submit').textContent;
  $('#account-email').textContent = signedIn ? user.email : '';
}

async function loadHistory(client) {
  const request = ++historyRequest;
  const list = $('#quote-history');
  const status = $('#quote-history-status');
  list.replaceChildren();
  status.textContent = 'Loading quote requests…';
  const { data, error } = await client.from('wholesale_quotes')
    .select('id,created_at,status,items').order('created_at', { ascending: false }).limit(20);
  if (request !== historyRequest || !user) return;
  status.textContent = error ? 'Quote history is unavailable right now.' : data.length ? '' : 'You have no quote requests yet.';
  if (error) return;
  for (const quote of data) {
    const item = document.createElement('li');
    const units = quote.items.reduce((total, line) => total + line.quantity, 0);
    const date = new Date(quote.created_at).toLocaleDateString();
    item.textContent = '#' + quote.id.slice(0, 8) + ' · ' + date + ' · ' + units + ' units · ' + quote.status;
    list.append(item);
  }
}

async function showAccount(forQuote = false) {
  quoteAfterSignIn = forQuote;
  if (!recovery) setMode('signin');
  accountForm.hidden = true;
  $('#account-profile').hidden = true;
  accountStatus.textContent = 'Loading account…';
  if (!accountDialog.open) accountDialog.showModal();
  try {
    const client = await getClient();
    accountStatus.textContent = forQuote && !user ? 'Sign in to send your quote request.' : '';
    renderAccount();
    if (user && !recovery) {
      if (forQuote) showQuote();
      else await loadHistory(client);
    }
  } catch {
    accountStatus.textContent = 'Account service is unavailable. Close this window and try again.';
  }
}

$('#account-toggle').onclick = () => showAccount();
$('#account-switch').onclick = () => setMode(mode === 'signin' ? 'signup' : 'signin');
$('#account-reset').onclick = () => setMode('reset');

accountForm.onsubmit = async event => {
  event.preventDefault();
  const fields = new FormData(accountForm);
  const email = fields.get('email').trim();
  const password = fields.get('password');
  const redirect = location.origin + '/';
  const action = mode;
  const controls = [...accountForm.elements];
  controls.forEach(control => { control.disabled = true; });
  accountStatus.textContent = 'Please wait…';
  try {
    const { auth } = await getClient();
    if (action === 'reset') {
      const { error } = await auth.resetPasswordForEmail(email, { redirectTo: redirect });
      if (error) throw error;
      setMode('signin');
      accountStatus.textContent = 'If an account exists for that email, a reset link will arrive shortly.';
      return;
    }
    if (action === 'password') {
      const { error } = await auth.updateUser({ password });
      if (error) throw error;
      recovery = false;
    } else if (action === 'signup') {
      const business = fields.get('business').trim();
      if (!business) {
        accountStatus.textContent = 'Enter your business name.';
        return;
      }
      const { data, error } = await auth.signUp({
        email, password, options: { emailRedirectTo: redirect, data: { business_name: business } }
      });
      if (error) throw error;
      if (!data.session) {
        setMode('signin');
        accountStatus.textContent = 'Check your email to confirm your account, then sign in.';
        return;
      }
      user = data.session.user;
    } else {
      const { data, error } = await auth.signInWithPassword({ email, password });
      if (error) throw error;
      user = data.user;
    }
    accountForm.reset();
    accountStatus.textContent = action === 'password' ? 'Password updated.' : '';
    renderAccount();
    const client = await getClient();
    if (quoteAfterSignIn && accountDialog.open) showQuote();
    else await loadHistory(client);
  } catch (error) {
    accountStatus.textContent = error.message || 'Unable to complete your request. Try again.';
  } finally {
    controls.forEach(control => { control.disabled = false; });
  }
};

$('#account-signout').onclick = async event => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const client = await getClient();
    const { error } = await client.auth.signOut({ scope: 'local' });
    if (error) throw error;
    ++historyRequest;
    $('#quote-history').replaceChildren();
    user = undefined;
    setMode('signin');
    renderAccount();
    accountStatus.textContent = 'Signed out.';
  } catch {
    accountStatus.textContent = 'Unable to sign out. Try again.';
  } finally {
    button.disabled = false;
  }
};

export function openQuote(items, units) {
  if (JSON.stringify(draft?.items) !== JSON.stringify(items)) {
    draft = { items, units, id: crypto.randomUUID() };
    quoteForm.reset();
  }
  showAccount(true);
}

function showQuote() {
  quoteAfterSignIn = false;
  if (accountDialog.open) accountDialog.close();
  $('#quote-summary').textContent = draft.units + ' units across ' + draft.items.length + ' products. No payment is due.';
  quoteForm.elements.business.value ||= user.user_metadata?.business_name || '';
  quoteStatus.textContent = '';
  quoteForm.querySelector('button').hidden = draft.sent === true;
  if (draft.sent) quoteStatus.textContent = 'Quote request received. Reference #' + draft.id.slice(0, 8) + '.';
  quoteDialog.showModal();
}

quoteForm.onsubmit = async event => {
  event.preventDefault();
  const fields = new FormData(quoteForm);
  const business = fields.get('business').trim();
  if (!business) {
    quoteStatus.textContent = 'Enter your business name.';
    return;
  }
  const request = draft;
  const button = quoteForm.querySelector('button');
  button.disabled = true;
  quoteStatus.textContent = 'Sending quote request…';
  try {
    const client = await getClient();
    const { error } = await client.rpc('request_wholesale_quote', {
      request_id: request.id, business, notes: fields.get('notes').trim(), requested_items: request.items
    });
    if (error) throw error;
    request.sent = true;
    if (draft === request) {
      quoteStatus.textContent = 'Quote request received. Reference #' + request.id.slice(0, 8) + '.';
      button.hidden = true;
    }
  } catch (error) {
    if (draft === request) {
      quoteStatus.textContent = error.code === '22023' ? error.message : 'Unable to send the quote request. Try again or sign in again.';
    }
  } finally {
    button.disabled = false;
  }
};

const authParams = new URLSearchParams(location.hash.slice(1));
if (authParams.has('access_token') || new URLSearchParams(location.search).has('code')) {
  showAccount();
}
