const el = (id) => document.getElementById(id);

const state = {
  orders: [],
  filter: 'pending',
  poll: null,
};

function showLogin(show) {
  el('login-view').hidden = !show;
  el('dash-view').hidden = show;
}

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function renderOrders() {
  const list = el('orders-list');
  const filtered = state.filter === 'all' ? state.orders : state.orders.filter((o) => o.status === state.filter);

  if (!filtered.length) {
    list.innerHTML = `<div class="empty-state">No ${state.filter === 'all' ? '' : state.filter} orders yet.</div>`;
    return;
  }

  list.innerHTML = filtered.map((o) => {
    const dt = o.createdAt ? new Date(o.createdAt).toLocaleString() : '';
    const stClass = o.status === 'approved' ? 'st-approved' : o.status === 'rejected' ? 'st-rejected' : 'st-pending';
    return `
      <div class="order-row">
        <div class="order-main">
          <div class="order-top">
            <span class="st-pill ${stClass}">${escapeHtml(o.status)}</span>
            <strong>${escapeHtml(o.amount)} (${escapeHtml(o.currency)})</strong>
            <span class="order-ref">Ref: ${escapeHtml(o.txnRef)}</span>
          </div>
          <div class="order-sub">Buyer: <strong>${escapeHtml(o.buyerEmail)}</strong> · ${escapeHtml(o.orderId)} · ${escapeHtml(dt)}</div>
        </div>
        <div class="order-btns">
          ${o.status !== 'approved' ? `<button type="button" class="btn-approve" data-id="${escapeHtml(o.orderId)}" data-act="approve">Approve</button>` : ''}
          ${o.status !== 'rejected' ? `<button type="button" class="btn-reject" data-id="${escapeHtml(o.orderId)}" data-act="reject">Reject</button>` : ''}
        </div>
      </div>
    `;
  }).join('');

  list.querySelectorAll('button[data-id]').forEach((btn) => {
    btn.addEventListener('click', () => handleAction(btn.dataset.id, btn.dataset.act, btn));
  });
}

async function fetchOrders() {
  const res = await fetch('/api/admin-orders');
  if (res.status === 401) {
    stopPolling();
    showLogin(true);
    return;
  }
  const data = await res.json();
  state.orders = data.orders || [];
  renderOrders();
}

async function handleAction(orderId, action, btn) {
  btn.disabled = true;
  try {
    const res = await fetch('/api/admin-orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId, action }),
    });
    if (res.ok) await fetchOrders();
  } finally {
    btn.disabled = false;
  }
}

function stopPolling() {
  if (state.poll) { clearInterval(state.poll); state.poll = null; }
}

function startPolling() {
  stopPolling();
  state.poll = setInterval(fetchOrders, 10000);
}

async function checkSession() {
  try {
    const res = await fetch('/api/admin-login');
    if (res.ok) {
      const data = await res.json();
      el('admin-who').textContent = `Logged in as ${data.email}`;
      showLogin(false);
      await fetchOrders();
      startPolling();
      return;
    }
  } catch {}
  showLogin(true);
}

el('login-btn').addEventListener('click', async () => {
  el('login-err').hidden = true;
  const email = el('admin-email').value.trim();
  const password = el('admin-pw').value;
  el('login-btn').disabled = true;
  try {
    const res = await fetch('/api/admin-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok) {
      el('login-err').textContent = data.error || 'Login failed';
      el('login-err').hidden = false;
      return;
    }
    el('admin-pw').value = '';
    el('admin-who').textContent = `Logged in as ${data.email}`;
    showLogin(false);
    await fetchOrders();
    startPolling();
  } finally {
    el('login-btn').disabled = false;
  }
});

el('admin-pw').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') el('login-btn').click();
});

el('refresh-btn').addEventListener('click', fetchOrders);
el('logout-btn').addEventListener('click', async () => {
  stopPolling();
  await fetch('/api/admin-logout', { method: 'POST' });
  showLogin(true);
});

document.querySelectorAll('.tab-btn').forEach((b) => {
  b.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    state.filter = b.dataset.filter;
    renderOrders();
  });
});

checkSession();
