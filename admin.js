const loginView = document.getElementById('loginView');
const dashView = document.getElementById('dashView');
const loginForm = document.getElementById('loginForm');
const loginStatus = document.getElementById('loginStatus');
const passwordInput = document.getElementById('passwordInput');
const logoutBtn = document.getElementById('logoutBtn');

const prayerBadge = document.getElementById('prayerBadge');
const subBadge = document.getElementById('subBadge');
const prayersList = document.getElementById('prayersList');
const subsList = document.getElementById('subsList');

let pollTimer;

// ----- view switching -----
function showDashboard(){
  loginView.classList.add('hidden');
  dashView.classList.remove('hidden');
  loadPrayers();
  loadSubs();
  refreshBadges();
  pollTimer = setInterval(refreshBadges, 15000);
}
function showLogin(){
  clearInterval(pollTimer);
  dashView.classList.add('hidden');
  loginView.classList.remove('hidden');
}

// ----- check existing session -----
(async function init(){
  try{
    const res = await fetch('/api/admin/check');
    const data = await res.json();
    if(data.loggedIn) showDashboard();
    else showLogin();
  }catch{
    showLogin();
  }
})();

// ----- login -----
loginForm.addEventListener('submit', async e => {
  e.preventDefault();
  loginStatus.textContent = 'Checking...';
  try{
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: passwordInput.value })
    });
    if(res.ok){
      loginStatus.textContent = '';
      passwordInput.value = '';
      showDashboard();
    } else {
      const data = await res.json();
      loginStatus.textContent = data.error || 'Login failed.';
    }
  }catch{
    loginStatus.textContent = 'Network error.';
  }
});

// ----- logout -----
logoutBtn.addEventListener('click', async () => {
  await fetch('/api/admin/logout', { method: 'POST' });
  showLogin();
});

// ----- tabs -----
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    const target = tab.dataset.tab;
    document.getElementById('prayersPanel').classList.toggle('hidden', target !== 'prayers');
    document.getElementById('subsPanel').classList.toggle('hidden', target !== 'subs');
  });
});

// ----- badges / notifications -----
async function refreshBadges(){
  try{
    const res = await fetch('/api/admin/unread-count');
    if(!res.ok) return;
    const { prayers, subs, total } = await res.json();
    prayerBadge.textContent = prayers;
    subBadge.textContent = subs;
    prayerBadge.classList.toggle('show', prayers > 0);
    subBadge.classList.toggle('show', subs > 0);
    document.title = total > 0 ? `(${total}) City of Light — Admin` : 'City of Light — Admin';
  }catch{ /* ignore */ }
}

// ----- load data -----
async function loadPrayers(){
  const res = await fetch('/api/admin/prayers');
  if(!res.ok) return;
  const items = await res.json();
  prayersList.innerHTML = items.length ? '' : '<p class="empty">No prayer requests yet.</p>';
  items.forEach(item => {
    const card = document.createElement('div');
    card.className = 'item-card' + (item.read ? '' : ' unread');
    card.innerHTML = `
      <div class="item-head">
        <div>
          <strong>${escapeHTML(item.name)}</strong>
          <span class="muted">&lt;${escapeHTML(item.email)}&gt;</span>
        </div>
        <span class="date">${formatDate(item.createdAt)}</span>
      </div>
      ${item.topic ? `<p class="topic">Topic: ${escapeHTML(item.topic)}</p>` : ''}
      <p class="message">${escapeHTML(item.message) || '<em>No message provided.</em>'}</p>
      <div class="item-actions">
        ${item.read ? '' : `<button class="btn btn-small" data-action="read" data-type="prayer" data-id="${item.id}">Mark Read</button>`}
        <button class="btn btn-small btn-danger" data-action="delete" data-type="prayer" data-id="${item.id}">Delete</button>
      </div>
    `;
    prayersList.appendChild(card);
  });
}

async function loadSubs(){
  const res = await fetch('/api/admin/subscribers');
  if(!res.ok) return;
  const items = await res.json();
  subsList.innerHTML = items.length ? '' : '<p class="empty">No subscribers yet.</p>';
  items.forEach(item => {
    const card = document.createElement('div');
    card.className = 'item-card' + (item.read ? '' : ' unread');
    card.innerHTML = `
      <div class="item-head">
        <div><strong>${escapeHTML(item.email)}</strong></div>
        <span class="date">${formatDate(item.createdAt)}</span>
      </div>
      <div class="item-actions">
        ${item.read ? '' : `<button class="btn btn-small" data-action="read" data-type="subscriber" data-id="${item.id}">Mark Read</button>`}
        <button class="btn btn-small btn-danger" data-action="delete" data-type="subscriber" data-id="${item.id}">Delete</button>
      </div>
    `;
    subsList.appendChild(card);
  });
}

// ----- action delegation (mark read / delete) -----
document.addEventListener('click', async e => {
  const btn = e.target.closest('button[data-action]');
  if(!btn) return;
  const { action, type, id } = btn.dataset;

  if(action === 'read'){
    await fetch('/api/admin/mark-read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: type === 'prayer' ? 'prayer' : 'subscriber', id })
    });
  } else if(action === 'delete'){
    if(!confirm('Delete this entry?')) return;
    const apiType = type === 'prayer' ? 'prayers' : 'subscribers';
    await fetch(`/api/admin/${apiType}/${id}`, { method: 'DELETE' });
  }

  if(type === 'prayer') loadPrayers(); else loadSubs();
  refreshBadges();
});

// ----- helpers -----
function escapeHTML(str){
  return String(str || '').replace(/[&<>"']/g, c => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  }[c]));
}
function formatDate(iso){
  const d = new Date(iso);
  return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}