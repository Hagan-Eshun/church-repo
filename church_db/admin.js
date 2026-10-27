Session.require('admin');
let state = { users: [], members: [], contributions: [], audit: [], scripturePosts: [], announcements: [] };

function message(id, error, ok = false) {
  const box = document.getElementById(id);
  box.className = `msg ${ok ? 'ok' : 'err'}`;
  box.textContent = error;
}

async function logout() {
  try { await API.logout(); } catch {}
  Session.clear();
  location.href = 'index.html';
}

function showTab(name, btn) {
  document.querySelectorAll('.tabs button').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  ['payments','members','add','record','audit','scripture','announcements'].forEach(t => {
    document.getElementById(`tab-${t}`).classList.toggle('hidden', t !== name);
  });
}

function memberName(id) {
  return state.members.find(m => Number(m.id) === Number(id))?.name || '—';
}

function renderStats() {
  const contribs = state.contributions || [];
  const members = state.members || [];
  const total = contribs.reduce((s, c) => s + Number(c.amount || 0), 0);
  const month = new Date().toISOString().slice(0, 7);
  const thisMonth = contribs.filter(c => c.date && c.date.startsWith(month)).reduce((s, c) => s + Number(c.amount || 0), 0);
  const active = members.filter(m => m.status === 'active').length;

  document.getElementById('stats').innerHTML = `
    <div class="stat"><div class="num">${members.length}</div><div class="lbl">Total members (${active} active)</div></div>
    <div class="stat"><div class="num">${fmt(thisMonth)}</div><div class="lbl">Giving this month</div></div>
    <div class="stat"><div class="num">${fmt(total)}</div><div class="lbl">All-time giving</div></div>
  `;
}

function renderPayments() {
  const filter = document.getElementById('filterMember').value;
  const contribs = state.contributions || [];
  const rows = contribs
    .filter(c => !filter || String(c.memberId) === String(filter))
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  const total = rows.reduce((s, c) => s + Number(c.amount || 0), 0);

  document.getElementById('paymentsTable').innerHTML = `
    <table>
      <thead><tr><th>Date</th><th>Member</th><th>Type</th><th>Method</th><th>Amount</th><th></th></tr></thead>
      <tbody>
        ${rows.map(c => `
          <tr>
            <td>${esc(c.date)}</td>
            <td>${esc(memberName(c.memberId))}</td>
            <td>${esc(c.type)}</td>
            <td>${esc(c.method)}</td>
            <td>${fmt(c.amount)}</td>
            <td><button class="btn danger small" onclick="deletePayment(${c.id})">Delete</button></td>
          </tr>
        `).join('')}
        <tr class="total-row"><td colspan="4">Total</td><td>${fmt(total)}</td><td></td></tr>
      </tbody>
    </table>
  `;
}

function renderMembers() {
  const members = state.members || [];
  const contribs = state.contributions || [];

  document.getElementById('membersTable').innerHTML = `
    <table>
      <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Joined</th><th>Pledge</th><th>Given (total)</th><th>Progress</th><th>Status</th><th></th></tr></thead>
      <tbody>
        ${members.map(m => {
          const given = contribs.filter(c => Number(c.memberId) === Number(m.id)).reduce((s, c) => s + Number(c.amount || 0), 0);
          const pledge = Number(m.pledge || 0);
          const pct = pledge > 0 ? Math.min(100, Math.round(given / pledge * 100)) : 0;
          return `
            <tr>
              <td>${esc(m.name)}</td>
              <td>${esc(m.email)}</td>
              <td>${esc(m.phone)}</td>
              <td>${esc(m.joinDate)}</td>
              <td>${fmt(pledge)}/mo</td>
              <td>${fmt(given)}</td>
              <td>
                <div style="background:#eee;border-radius:6px;width:120px">
                  <div style="background:${pct>=100?'var(--ok)':'var(--accent)'};width:${pct}%;border-radius:6px;height:8px"></div>
                </div>
                <small>${pct}% of pledge</small>
              </td>
              <td><span class="badge ${esc(m.status)}">${esc(m.status)}</span></td>
              <td><button class="btn small secondary" onclick="toggleStatus(${m.id})">${m.status === 'active' ? 'Deactivate' : 'Activate'}</button></td>
            </tr>
          `;
        }).join('')}
      </tbody>
    </table>
  `;
}

function fillMemberSelects() {
  const members = state.members || [];
  const opts = members.map(m => `<option value="${m.id}">${esc(m.name)}</option>`).join('');
  document.getElementById('pMember').innerHTML = opts;
  const filter = document.getElementById('filterMember');
  const selected = filter.value;
  filter.innerHTML = `<option value="">All members</option>${opts}`;
  filter.value = selected;
}

function renderAudit() {
  const rows = [...(state.audit || [])].slice(0, 50);
  document.getElementById('auditTable').innerHTML = rows.length ? `
    <table>
      <thead><tr><th>Time</th><th>Action</th><th>Details</th></tr></thead>
      <tbody>
        ${rows.map(a => `
          <tr>
            <td>${esc(String(a.ts || '').replace('T', ' ').slice(0, 19))}</td>
            <td>${esc(a.action)}</td>
            <td>${esc(a.detail)}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  ` : '<p>No activity yet.</p>';
}

function renderScripturePosts() {
  const target = document.getElementById('scriptureAdminPosts');
  target.innerHTML = state.scripturePosts.length ? state.scripturePosts.map(post => `
    <article class="scripture-admin-post">
      ${post.image ? `<img src="${esc(post.image)}" alt="${esc(post.title)}">` : ''}
      <div class="scripture-admin-copy">
        <h4>${esc(post.title)}</h4>
        <p class="scripture-reference">${esc(post.reference)}</p>
        <p class="scripture-explanation">${esc(post.explanation)}</p>
        <div class="scripture-form-actions">
          <button class="btn small secondary" type="button" onclick="editScripturePost(${Number(post.id)})">Edit</button>
          <button class="btn small danger" type="button" onclick="deleteScripturePost(${Number(post.id)})">Delete</button>
        </div>
      </div>
    </article>
  `).join('') : '<p>No reflections have been published yet.</p>';
}

function renderAnnouncements() {
  const target = document.getElementById('announcementAdminList');
  target.innerHTML = state.announcements.length ? state.announcements.map(announcement => `
    <article class="scripture-admin-post">
      <div class="scripture-admin-copy">
        <p class="announcement-week">Week of ${esc(announcement.week_of)}</p>
        <h4>${esc(announcement.title)}</h4>
        <p class="announcement-content">${esc(announcement.content)}</p>
        <div class="scripture-form-actions">
          <button class="btn small secondary" type="button" onclick="editAnnouncement(${Number(announcement.id)})">Edit</button>
          <button class="btn small danger" type="button" onclick="deleteAnnouncement(${Number(announcement.id)})">Delete</button>
        </div>
      </div>
    </article>
  `).join('') : '<p>No weekly announcements have been published yet.</p>';
}

function render() {
  renderStats();
  fillMemberSelects();
  renderPayments();
  renderMembers();
  renderAudit();
  renderScripturePosts();
  renderAnnouncements();
}

async function refresh() {
  try {
    const [adminState, scripturePosts, announcements] = await Promise.all([
      API.admin(), API.scripturePosts(), API.weeklyAnnouncements()
    ]);
    state = { ...adminState, scripturePosts, announcements };
    state.audit = state.audit || [];
    render();
  } catch (e) {
    message('addMsg', e.message);
  }
}

function showAnnouncementMessage(text, ok = false) {
  const box = document.getElementById('announcementMsg');
  box.className = text ? `msg ${ok ? 'ok' : 'err'}` : 'msg';
  box.textContent = text;
}

function cancelAnnouncementEdit() {
  document.getElementById('announcementForm').reset();
  document.getElementById('announcementId').value = '';
  document.getElementById('announcementSaveButton').textContent = 'Publish announcement';
  document.getElementById('announcementCancelButton').classList.add('hidden');
  showAnnouncementMessage('');
}

function editAnnouncement(id) {
  const announcement = state.announcements.find(item => Number(item.id) === Number(id));
  if (!announcement) return;
  document.getElementById('announcementId').value = announcement.id;
  document.getElementById('announcementWeek').value = announcement.week_of;
  document.getElementById('announcementTitle').value = announcement.title;
  document.getElementById('announcementContent').value = announcement.content;
  document.getElementById('announcementSaveButton').textContent = 'Save changes';
  document.getElementById('announcementCancelButton').classList.remove('hidden');
  document.getElementById('announcementTitle').focus();
}

async function deleteAnnouncement(id) {
  const announcement = state.announcements.find(item => Number(item.id) === Number(id));
  if (!announcement || !confirm(`Delete "${announcement.title}"? This cannot be undone.`)) return;
  try {
    await API.deleteAnnouncement(id);
    if (Number(document.getElementById('announcementId').value) === Number(id)) cancelAnnouncementEdit();
    await refresh();
    showAnnouncementMessage('Announcement deleted.', true);
  } catch (error) {
    showAnnouncementMessage(error.message);
  }
}

function showScriptureMessage(text, ok = false) {
  const box = document.getElementById('scriptureMsg');
  box.className = text ? `msg ${ok ? 'ok' : 'err'}` : 'msg';
  box.textContent = text;
}

function cancelScriptureEdit() {
  document.getElementById('scriptureForm').reset();
  document.getElementById('scripturePostId').value = '';
  document.getElementById('scriptureSaveButton').textContent = 'Publish reflection';
  document.getElementById('scriptureCancelButton').classList.add('hidden');
  showScriptureMessage('');
}

function editScripturePost(id) {
  const post = state.scripturePosts.find(item => Number(item.id) === Number(id));
  if (!post) return;
  document.getElementById('scripturePostId').value = post.id;
  document.getElementById('scripturePostTitle').value = post.title;
  document.getElementById('scripturePostReference').value = post.reference;
  document.getElementById('scripturePostExplanation').value = post.explanation;
  document.getElementById('scripturePostImage').value = '';
  document.getElementById('scriptureRemoveImage').checked = false;
  document.getElementById('scriptureSaveButton').textContent = 'Save changes';
  document.getElementById('scriptureCancelButton').classList.remove('hidden');
  document.getElementById('scripturePostTitle').focus();
}

async function deleteScripturePost(id) {
  const post = state.scripturePosts.find(item => Number(item.id) === Number(id));
  if (!post || !confirm(`Delete "${post.title}"? This cannot be undone.`)) return;
  try {
    await API.deleteScripturePost(id);
    cancelScriptureEdit();
    await refresh();
  } catch (error) {
    showScriptureMessage(error.message);
  }
}

function readImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('The selected photo could not be read.'));
    reader.readAsDataURL(file);
  });
}

async function deletePayment(id) {
  if (!confirm('Delete this payment record?')) return;
  try {
    await API.deleteContribution(id);
    await refresh();
  } catch (e) {
    message('payMsg', e.message);
  }
}

async function toggleStatus(id) {
  try {
    await API.toggleMember(id);
    await refresh();
  } catch (e) {
    message('addMsg', e.message);
  }
}

document.getElementById('addMemberForm').addEventListener('submit', async e => {
  e.preventDefault();
  const value = {
    name: document.getElementById('mName').value.trim(),
    email: document.getElementById('mEmail').value.trim().toLowerCase(),
    phone: document.getElementById('mPhone').value.trim(),
    pledge: Number(document.getElementById('mPledge').value),
    password: document.getElementById('mPass').value
  };
  try {
    const member = await API.addMember(value);
    message('addMsg', `${member.name} added successfully.`, true);
    e.target.reset();
    await refresh();
  } catch (err) {
    message('addMsg', err.message);
  }
});

document.getElementById('payForm').addEventListener('submit', async e => {
  e.preventDefault();
  const value = {
    memberId: Number(document.getElementById('pMember').value),
    amount: Number(document.getElementById('pAmount').value),
    type: document.getElementById('pType').value,
    method: document.getElementById('pMethod').value,
    date: document.getElementById('pDate').value
  };
  try {
    await API.addContribution(value);
    message('payMsg', `Saved: ${fmt(value.amount)} from ${memberName(value.memberId)}.`, true);
    e.target.reset();
    document.getElementById('pDate').value = new Date().toISOString().slice(0, 10);
    await refresh();
  } catch (err) {
    message('payMsg', err.message);
  }
});

document.getElementById('scriptureForm').addEventListener('submit', async e => {
  e.preventDefault();
  const id = document.getElementById('scripturePostId').value;
  const imageFile = document.getElementById('scripturePostImage').files[0];
  if (imageFile && imageFile.size > 3 * 1024 * 1024) {
    showScriptureMessage('Images must be no larger than 3 MB.');
    return;
  }
  const value = {
    title: document.getElementById('scripturePostTitle').value.trim(),
    reference: document.getElementById('scripturePostReference').value.trim(),
    explanation: document.getElementById('scripturePostExplanation').value.trim()
  };
  try {
    if (imageFile) value.image = await readImage(imageFile);
    else if (id && document.getElementById('scriptureRemoveImage').checked) value.image = null;
    if (id) await API.updateScripturePost(id, value);
    else await API.addScripturePost(value);
    cancelScriptureEdit();
    showScriptureMessage(id ? 'Reflection updated.' : 'Reflection published.', true);
    await refresh();
  } catch (error) {
    showScriptureMessage(error.message);
  }
});

document.getElementById('announcementForm').addEventListener('submit', async e => {
  e.preventDefault();
  const id = document.getElementById('announcementId').value;
  const value = {
    week_of: document.getElementById('announcementWeek').value,
    title: document.getElementById('announcementTitle').value.trim(),
    content: document.getElementById('announcementContent').value.trim()
  };
  try {
    if (id) await API.updateAnnouncement(id, value);
    else await API.addAnnouncement(value);
    cancelAnnouncementEdit();
    await refresh();
    showAnnouncementMessage(id ? 'Announcement updated.' : 'Announcement published.', true);
  } catch (error) {
    showAnnouncementMessage(error.message);
  }
});

document.getElementById('filterMember').addEventListener('change', renderPayments);
document.getElementById('pDate').value = new Date().toISOString().slice(0, 10);
refresh();
