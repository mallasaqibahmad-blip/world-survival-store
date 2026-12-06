const state = {
  currency: 'USD',
  options: {
    INR: { currency: 'INR', amount: '100.00', displayPrice: '₹100', label: 'India (UPI / GPay / PhonePe / Cards)' },
    USD: { currency: 'USD', amount: '1.00', displayPrice: '$1', label: 'International Cards (via PayU Global)' },
  },
  payuReady: false,
};

const el = (id) => document.getElementById(id);

function renderPricing() {
  const active = state.options[state.currency];
  el('price-main').textContent = active.displayPrice;
  el('price-sub').textContent = active.label;
  el('buy-btn-text').textContent = `Pay via PayU — ${active.displayPrice}`;
  el('btn-inr').classList.toggle('active', state.currency === 'INR');
  el('btn-usd').classList.toggle('active', state.currency === 'USD');
}

function showStatus(msg) {
  const box = el('status-box');
  box.textContent = msg;
  box.hidden = false;
}

function hideStatus() {
  el('status-box').hidden = true;
}

function checkCallbackState() {
  const q = new URLSearchParams(window.location.search);
  const payment = q.get('payment');
  if (payment === 'success' && q.get('token')) {
    el('download-link').href = `/api/download?token=${encodeURIComponent(q.get('token'))}`;
    el('download-box').hidden = false;
    el('buy-btn-text').textContent = 'Unlocked!';
  } else if (payment === 'failed') {
    showStatus(q.get('reason') || 'Payment cancelled or failed. Please try again.');
  }
}

async function detectGeoPricing() {
  try {
    const res = await fetch('/api/pricing');
    if (!res.ok) throw new Error('pricing check unavailable');
    const data = await res.json();
    state.currency = data.currency === 'INR' ? 'INR' : 'USD';
    state.payuReady = Boolean(data.payuReady);
    if (data.options) state.options = data.options;
    el('geo-status').textContent = `Region: ${data.countryCode}`;
  } catch {
    el('geo-status').textContent = 'Global Pricing';
  }
  renderPricing();
}

async function handleCheckout() {
  hideStatus();
  const btn = el('buy-btn');
  btn.disabled = true;
  const origText = el('buy-btn-text').textContent;
  el('buy-btn-text').textContent = 'Redirecting to PayU…';

  try {
    const firstname = el('buyer-name')?.value.trim() || 'Creator';
    const email = el('buyer-email').value.trim();
    const orderRes = await fetch('/api/create-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currency: state.currency, firstname, email }),
    });
    const order = await orderRes.json();
    if (!orderRes.ok) {
      throw new Error(order.error || 'Could not initialize PayU checkout');
    }

    const form = document.createElement('form');
    form.method = 'POST';
    form.action = order.actionUrl;
    Object.entries(order.params).forEach(([k, v]) => {
      const inp = document.createElement('input');
      inp.type = 'hidden';
      inp.name = k;
      inp.value = String(v);
      form.appendChild(inp);
    });
    document.body.appendChild(form);
    form.submit();
  } catch (err) {
    showStatus(err.message || 'Unable to start PayU checkout.');
    btn.disabled = false;
    el('buy-btn-text').textContent = origText;
  }
}

el('btn-inr').addEventListener('click', () => { state.currency = 'INR'; renderPricing(); });
el('btn-usd').addEventListener('click', () => { state.currency = 'USD'; renderPricing(); });
el('buy-btn').addEventListener('click', handleCheckout);

checkCallbackState();
detectGeoPricing();
