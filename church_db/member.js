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
      <p><strong>Email:</strong> ${esc(member.email)} &nbsp; <strong>Phone:</strong> ${esc(member.phone)} &nbsp; <strong>Member since:</strong> ${esc(member.joinDate)} &nbsp; <strong>Monthly pledge:</strong> ${fmt(member.pledge)}</p>
    `;
    const total = contribs.reduce((s, c) => s + Number(c.amount || 0), 0);
    const month = new Date().toISOString().slice(0, 7);
    const thisMonth = contribs.filter(c => c.date && c.date.startsWith(month)).reduce((s, c) => s + Number(c.amount || 0), 0);
    const pledge = Number(member.pledge || 0);
    const pct = pledge > 0 ? Math.min(100, Math.round(thisMonth / pledge * 100)) : 0;

    document.getElementById('stats').innerHTML = `
      <div class="stat"><div class="num">${fmt(thisMonth)}</div><div class="lbl">Given this month</div></div>
      <div class="stat"><div class="num">${fmt(total)}</div><div class="lbl">Total given</div></div>
      <div class="stat"><div class="num">${pct}%</div><div class="lbl">Of this month's pledge</div></div>
    `;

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
    ` : '<p>No contributions recorded yet.</p>';
  } catch (error) {
    document.getElementById('profile').textContent = error.message;
    if (error.message === 'Please sign in again.') location.href = 'index.html';
  }
}

if (session) loadMember();
