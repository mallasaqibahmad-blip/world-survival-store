const state = {
  currency: 'INR',
  options: {
    INR: {
      currency: 'INR',
      displayPrice: '₹100',
      label: 'Scan with GPay / PhonePe / Paytm / BHIM',
      qrImage: '/assets/upi-qr.png',
      upiId: 'saqibahmadmalla@nyes',
      upiDeepLink: 'upi://pay?pa=saqibahmadmalla@nyes&pn=Saqib%20Jan&am=100&cu=INR&tn=WorldSurvivalShorts',
    },
    USD: {
      currency: 'USD',
      displayPrice: '$1',
      label: 'Scan with PayPal app to send $1 USD',
      qrImage: '/assets/paypal-qr.jpg',
    },
  },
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
    ? 'Step 2: Enter 12-digit UPI UTR / Ref No. to unlock'
    : 'Step 2: Enter PayPal Transaction ID to unlock';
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

async function handleVerify() {
  hideStatus();
  const btn = el('verify-btn');
  const txnRef = el('txn-ref').value.trim();
  btn.disabled = true;
  el('verify-btn-text').textContent = 'Verifying…';

  try {
    const res = await fetch('/api/verify-utr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currency: state.currency, txnRef }),
    });
    const data = await res.json();
    if (!res.ok || !data.verified) {
      throw new Error(data.error || 'Could not verify transaction reference');
    }
    el('download-link').href = data.downloadUrl;
    el('download-box').hidden = false;
    el('verify-btn-text').textContent = 'Unlocked!';
  } catch (err) {
    showStatus(err.message);
    btn.disabled = false;
    el('verify-btn-text').textContent = 'Verify & Unlock Download';
  }
}

el('btn-inr').addEventListener('click', () => { state.currency = 'INR'; hideStatus(); renderCurrencyUI(); });
el('btn-usd').addEventListener('click', () => { state.currency = 'USD'; hideStatus(); renderCurrencyUI(); });
el('verify-btn').addEventListener('click', handleVerify);
el('copy-upi-btn').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText('saqibahmadmalla@nyes');
    el('copy-upi-btn').textContent = 'Copied: saqibahmadmalla@nyes';
    setTimeout(() => { el('copy-upi-btn').textContent = 'Copy UPI: saqibahmadmalla@nyes'; }, 2200);
  } catch {}
});

renderCurrencyUI();
detectGeoPricing();
