const state = {
  currency: 'INR',
  options: {
    INR: {
      currency: 'INR',
      displayPrice: '₹100',
      label: 'Scan with GPay / PhonePe / Paytm / BHIM',
      qrImage: '/assets/upi-qr.png',
    },
    USD: {
      currency: 'USD',
      displayPrice: '$1',
      label: 'Scan with PayPal app to send $1 USD',
      qrImage: '/assets/paypal-qr.jpg',
    },
  },
  pollTimer: null,
};

const el = (id) => document.getElementById(id);

function renderCurrencyUI() {
  const active = state.options[state.currency];
  const isInr = state.currency === 'INR';

  el('price-main').textContent = active.displayPrice;
  el('price-sub').textContent = active.label;
  el('qr-img').src = active.qrImage;
  el('btn-inr').classList.toggle('active', isInr);
  el('btn-usd').classList.toggle('active', !isInr);

  el('upi-actions').hidden = !isInr;
  el('paypal-note').hidden = isInr;

  el('txn-label').textContent = isInr
    ? 'Step 3: Enter 12-digit UPI UTR / Ref No.'
    : 'Step 3: Enter PayPal Transaction ID';
  el('txn-ref').placeholder = isInr ? 'e.g. 412345678901' : 'e.g. 9AB12345CD678901E';
}

function showStatus(msg) {
  const box = el('status-box');
  box.textContent = msg;
  box.hidden = false;
}

function hideStatus() {
  el('status-box').hidden = true;
}

function stopPolling() {
  if (state.pollTimer) {
    clearInterval(state.pollTimer);
    state.pollTimer = null;
  }
}

async function checkOrderStatus(orderId) {
  try {
    const res = await fetch(`/api/order-status?orderId=${encodeURIComponent(orderId)}`);
    if (!res.ok) return;
    const data = await res.json();

    if (data.status === 'pending') {
      el('pending-ref').textContent = data.txnRef;
      el('pending-order-id').textContent = data.orderId;
      el('status-permalink').href = `/?order=${encodeURIComponent(data.orderId)}#checkout-card`;
      el('pending-box').hidden = false;
      el('download-box').hidden = true;
      el('verify-btn').disabled = true;
      el('verify-btn-text').textContent = 'Waiting for Approval…';
    } else if (data.status === 'approved' && data.downloadUrl) {
      stopPolling();
      el('pending-box').hidden = true;
      el('download-link').href = data.downloadUrl;
      el('download-box').hidden = false;
      el('verify-btn').disabled = true;
      el('verify-btn-text').textContent = 'Approved!';
    } else if (data.status === 'rejected') {
      stopPolling();
      el('pending-box').hidden = true;
      el('download-box').hidden = true;
      el('verify-btn').disabled = false;
      el('verify-btn-text').textContent = 'Submit Payment for Approval';
      showStatus('This payment reference was rejected by the owner. Please check your UTR/Transaction ID and try again.');
    }
  } catch {}
}

function startPolling(orderId) {
  stopPolling();
  try { localStorage.setItem('wss_last_order', orderId); } catch {}
  checkOrderStatus(orderId);
  state.pollTimer = setInterval(() => checkOrderStatus(orderId), 4000);
}

async function detectGeoPricing() {
  try {
    const res = await fetch('/api/pricing');
    if (!res.ok) throw new Error('pricing unavailable');
    const data = await res.json();
    state.currency = data.currency === 'USD' ? 'USD' : 'INR';
    if (data.options) state.options = data.options;
    el('geo-status').textContent = `Region: ${data.countryCode}`;
  } catch {
    el('geo-status').textContent = 'Direct QR Checkout';
  }
  renderCurrencyUI();
}

async function handleSubmitOrder() {
  hideStatus();
  const btn = el('verify-btn');
  const buyerEmail = el('buyer-email').value.trim();
  const txnRef = el('txn-ref').value.trim();
  btn.disabled = true;
  el('verify-btn-text').textContent = 'Submitting for Approval…';

  try {
    const res = await fetch('/api/submit-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currency: state.currency, buyerEmail, txnRef }),
    });
    const data = await res.json();
    if (!res.ok || !data.orderId) {
      throw new Error(data.error || 'Could not submit payment reference');
    }
    startPolling(data.orderId);
  } catch (err) {
    showStatus(err.message);
    btn.disabled = false;
    el('verify-btn-text').textContent = 'Submit Payment for Approval';
  }
}

el('btn-inr').addEventListener('click', () => { state.currency = 'INR'; hideStatus(); renderCurrencyUI(); });
el('btn-usd').addEventListener('click', () => { state.currency = 'USD'; hideStatus(); renderCurrencyUI(); });
el('verify-btn').addEventListener('click', handleSubmitOrder);
el('copy-upi-btn').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText('saqibahmadmalla@nyes');
    el('copy-upi-btn').textContent = 'Copied: saqibahmadmalla@nyes';
    setTimeout(() => { el('copy-upi-btn').textContent = 'Copy UPI: saqibahmadmalla@nyes'; }, 2200);
  } catch {}
});

renderCurrencyUI();
detectGeoPricing();

const urlOrder = new URLSearchParams(window.location.search).get('order');
const savedOrder = (() => { try { return localStorage.getItem('wss_last_order'); } catch { return null; } })();
if (urlOrder || savedOrder) {
  startPolling(urlOrder || savedOrder);
}
