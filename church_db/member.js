const session = Session.require('member');

async function logout() {
  try { await API.logout(); } catch {}
  Session.clear();
  location.href = 'index.html';
}

async function loadMember() {
  try {
    const { member, contributions } = await API.member();
    const contribs = contributions || [];
    document.getElementById('welcome').textContent = `Welcome, ${member.name}`;
    document.getElementById('profile').innerHTML = `
      <div class="member-detail"><span>Email address</span><strong>${esc(member.email)}</strong></div>
      <div class="member-detail"><span>Phone number</span><strong>${esc(member.phone)}</strong></div>
      <div class="member-detail"><span>Member since</span><strong>${esc(member.joinDate)}</strong></div>
      <div class="member-detail"><span>Monthly pledge</span><strong>${fmt(member.pledge)}</strong></div>
    `;
    const total = contribs.reduce((s, c) => s + Number(c.amount || 0), 0);
    const month = new Date().toISOString().slice(0, 7);
    const thisMonth = contribs.filter(c => c.date && c.date.startsWith(month)).reduce((s, c) => s + Number(c.amount || 0), 0);
    const pledge = Number(member.pledge || 0);
    const pct = pledge > 0 ? Math.min(100, Math.round(thisMonth / pledge * 100)) : 0;

    document.getElementById('stats').innerHTML = `
      <article class="admin-stat-card"><span class="admin-stat-icon giving" aria-hidden="true">＄</span><p>Given this month</p><strong>${fmt(thisMonth)}</strong><small>Your contributions this month</small></article>
      <article class="admin-stat-card"><span class="admin-stat-icon members" aria-hidden="true">◇</span><p>Monthly pledge</p><strong>${fmt(pledge)}</strong><small>Your monthly giving goal</small></article>
      <article class="admin-stat-card"><span class="admin-stat-icon total" aria-hidden="true">↗</span><p>Total given</p><strong>${fmt(total)}</strong><small>${contribs.length.toLocaleString()} recorded contributions</small></article>
    `;
    document.getElementById('progressPercent').textContent = `${pct}%`;
    document.getElementById('progressGiven').textContent = fmt(thisMonth);
    document.getElementById('progressPledge').textContent = fmt(pledge);
    document.getElementById('progressBar').style.width = `${pct}%`;
    document.querySelector('.member-progress-track').setAttribute('aria-valuenow', String(pct));
    document.getElementById('progressMessage').textContent = pledge > 0
      ? 'Your giving this month compared with your monthly pledge.'
      : 'A monthly pledge has not been set for your account yet.';

    document.getElementById('myContributions').innerHTML = contribs.length ? `
      <table>
        <thead><tr><th>Date</th><th>Type</th><th>Method</th><th>Amount</th></tr></thead>
        <tbody>
          ${[...contribs].sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).map(c => `
            <tr>
              <td>${esc(c.date)}</td>
              <td>${esc(c.type)}</td>
              <td>${esc(c.method)}</td>
              <td>${fmt(c.amount)}</td>
            </tr>
          `).join('')}
          <tr class="total-row"><td colspan="3">Total</td><td>${fmt(total)}</td></tr>
        </tbody>
      </table>
    ` : '<p class="member-empty-state">No contributions have been recorded for your account yet.</p>';
  } catch (error) {
    document.getElementById('profile').innerHTML = `<p class="member-error" role="alert">${esc(error.message)}</p>`;
    document.getElementById('myContributions').innerHTML = '<p class="member-empty-state">Your contribution history is not available.</p>';
    if (error.message === 'Please sign in again.') location.href = 'index.html';
  }
}

if (session) loadMember();

document.querySelectorAll('.member-dashboard .admin-nav a[href^="#"]').forEach(link => {
  link.addEventListener('click', () => {
    document.querySelectorAll('.member-dashboard .admin-nav a').forEach(item => item.classList.remove('active'));
    link.classList.add('active');
  });
});
