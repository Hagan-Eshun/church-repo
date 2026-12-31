Session.require('admin');
let state = { users: [], members: [], contributions: [], audit: [], scripturePosts: [], announcements: [], events: [], galleryPhotos: [] };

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
  const activeButton = btn || document.querySelector(`.admin-nav [data-tab="${name}"]`);
  document.querySelectorAll('.admin-nav [data-tab]').forEach(button => {
    button.classList.toggle('active', button === activeButton);
  });
  document.getElementById('tab-overview').classList.toggle('hidden', name !== 'overview');
  ['payments','members','add','record','audit','scripture','announcements','events'].forEach(tab => {
    document.getElementById(`tab-${tab}`).classList.toggle('hidden', tab !== name);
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
    <article class="admin-stat-card"><span class="admin-stat-icon members" aria-hidden="true">♧</span><p>Total members</p><strong>${members.length.toLocaleString()}</strong><small>${active.toLocaleString()} active members</small></article>
    <article class="admin-stat-card"><span class="admin-stat-icon giving" aria-hidden="true">＄</span><p>Giving this month</p><strong>${fmt(thisMonth)}</strong><small>Current month contributions</small></article>
    <article class="admin-stat-card"><span class="admin-stat-icon total" aria-hidden="true">↗</span><p>All-time giving</p><strong>${fmt(total)}</strong><small>${contribs.length.toLocaleString()} recorded payments</small></article>
    <article class="admin-stat-card"><span class="admin-stat-icon updates" aria-hidden="true">▤</span><p>Weekly updates</p><strong>${(state.announcements || []).length.toLocaleString()}</strong><small>${(state.scripturePosts || []).length.toLocaleString()} scriptures published</small></article>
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
      ${announcement.image ? `<img src="${esc(announcement.image)}" alt="${esc(announcement.title)}">` : ''}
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

function renderEvents() {
  const target = document.getElementById('eventAdminList');
  target.innerHTML = state.events.length ? state.events.map(event => `
    <article class="scripture-admin-post">
      ${event.image ? `<img src="${esc(event.image)}" alt="${esc(event.title)}">` : ''}
      <div class="scripture-admin-copy">
        <p class="announcement-week">${esc(event.event_date)}</p>
        <h4>${esc(event.title)}</h4>
        <p class="announcement-content">${esc(event.description)}</p>
        ${event.video_url ? `<p><a href="${esc(event.video_url)}" target="_blank" rel="noopener noreferrer">View event video</a></p>` : ''}
        <div class="scripture-form-actions">
          <button class="btn small secondary" type="button" onclick="editEvent(${Number(event.id)})">Edit</button>
          <button class="btn small danger" type="button" onclick="deleteEvent(${Number(event.id)})">Delete</button>
        </div>
      </div>
    </article>
  `).join('') : '<p>No events have been published yet.</p>';
}

function renderGalleryPhotos() {
  const target = document.getElementById('galleryPhotoAdminList');
  const photos = [...state.galleryPhotos].sort((a, b) =>
    String(b.created_at).localeCompare(String(a.created_at)) || Number(b.id) - Number(a.id));
  target.innerHTML = photos.length ? photos.map(photo => {
    const dateKey = String(photo.created_at || '').slice(0, 10);
    const date = new Date(`${dateKey}T00:00:00`);
    const posted = dateKey && !Number.isNaN(date.getTime())
      ? new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'long', day: 'numeric' }).format(date)
      : dateKey;
    return `
      <article class="scripture-admin-post">
        <img src="${esc(photo.image)}" alt="${esc(photo.title)}">
        <div class="scripture-admin-copy">
          <p class="announcement-week">Posted ${esc(posted)}</p>
          <h4>${esc(photo.title)}</h4>
          ${photo.caption ? `<p class="announcement-content">${esc(photo.caption)}</p>` : ''}
          <div class="scripture-form-actions">
            <button class="btn small secondary" type="button" onclick="editGalleryPhoto(${Number(photo.id)})">Edit</button>
            <button class="btn small danger" type="button" onclick="deleteGalleryPhoto(${Number(photo.id)})">Delete</button>
          </div>
        </div>
      </article>
    `;
  }).join('') : '<p>No gallery photos have been published yet.</p>';
}

function render() {
  renderStats();
  fillMemberSelects();
  renderPayments();
  renderMembers();
  renderAudit();
  renderScripturePosts();
  renderAnnouncements();
  renderEvents();
  renderGalleryPhotos();
}

async function refresh() {
  try {
    const [adminState, scripturePosts, announcements, events] = await Promise.all([
      API.admin(), API.scripturePosts(), API.weeklyAnnouncements(), API.events()
    ]);
    state = { ...adminState, scripturePosts, announcements, events, galleryPhotos: [] };
    state.audit = state.audit || [];
    try {
      state.galleryPhotos = await API.galleryPhotos();
      showGalleryPhotoMessage('');
    } catch (error) {
      showGalleryPhotoMessage(`Photo gallery could not be loaded: ${error.message}`);
    }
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
  document.getElementById('announcementImage').value = '';
  document.getElementById('announcementRemoveImage').checked = false;
  document.getElementById('announcementSaveButton').textContent = 'Publish announcement';
  document.getElementById('announcementCancelButton').classList.add('hidden');
  document.getElementById('announcementEditorHeading').textContent = 'Write an announcement';
  showAnnouncementMessage('');
}

function editAnnouncement(id) {
  const announcement = state.announcements.find(item => Number(item.id) === Number(id));
  if (!announcement) return;
  document.getElementById('announcementId').value = announcement.id;
  document.getElementById('announcementWeek').value = announcement.week_of;
  document.getElementById('announcementTitle').value = announcement.title;
  document.getElementById('announcementContent').value = announcement.content;
  document.getElementById('announcementImage').value = '';
  document.getElementById('announcementRemoveImage').checked = false;
  document.getElementById('announcementSaveButton').textContent = 'Save changes';
  document.getElementById('announcementCancelButton').classList.remove('hidden');
  document.getElementById('announcementEditorHeading').textContent = 'Edit announcement';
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

function showEventMessage(text, ok = false) {
  const box = document.getElementById('eventMsg');
  box.className = text ? `msg ${ok ? 'ok' : 'err'}` : 'msg';
  box.textContent = text;
}

function cancelEventEdit() {
  document.getElementById('eventForm').reset();
  document.getElementById('eventId').value = '';
  document.getElementById('eventImage').value = '';
  document.getElementById('eventRemoveImage').checked = false;
  document.getElementById('eventSaveButton').textContent = 'Publish event';
  document.getElementById('eventCancelButton').classList.add('hidden');
  document.getElementById('eventEditorHeading').textContent = 'Add an event';
  showEventMessage('');
}

function editEvent(id) {
  const event = state.events.find(item => Number(item.id) === Number(id));
  if (!event) return;
  document.getElementById('eventId').value = event.id;
  document.getElementById('eventDate').value = event.event_date;
  document.getElementById('eventTitle').value = event.title;
  document.getElementById('eventDescription').value = event.description;
  document.getElementById('eventVideoUrl').value = event.video_url || '';
  document.getElementById('eventImage').value = '';
  document.getElementById('eventRemoveImage').checked = false;
  document.getElementById('eventSaveButton').textContent = 'Save changes';
  document.getElementById('eventCancelButton').classList.remove('hidden');
  document.getElementById('eventEditorHeading').textContent = 'Edit event';
  document.getElementById('eventTitle').focus();
}

async function deleteEvent(id) {
  const event = state.events.find(item => Number(item.id) === Number(id));
  if (!event || !confirm(`Delete "${event.title}"? This cannot be undone.`)) return;
  try {
    await API.deleteEvent(id);
    if (Number(document.getElementById('eventId').value) === Number(id)) cancelEventEdit();
    await refresh();
    showEventMessage('Event deleted.', true);
  } catch (error) {
    showEventMessage(error.message);
  }
}

function showGalleryPhotoMessage(text, ok = false) {
  const box = document.getElementById('galleryPhotoMsg');
  box.className = text ? `msg ${ok ? 'ok' : 'err'}` : 'msg';
  box.textContent = text;
}

function cancelGalleryPhotoEdit() {
  document.getElementById('galleryPhotoForm').reset();
  document.getElementById('galleryPhotoId').value = '';
  document.getElementById('galleryPhotoImage').required = true;
  document.getElementById('galleryPhotoSaveButton').textContent = 'Publish photo';
  document.getElementById('galleryPhotoCancelButton').classList.add('hidden');
  document.getElementById('galleryPhotoEditorHeading').textContent = 'Add a gallery photo';
  showGalleryPhotoMessage('');
}

function editGalleryPhoto(id) {
  const photo = state.galleryPhotos.find(item => Number(item.id) === Number(id));
  if (!photo) return;
  document.getElementById('galleryPhotoId').value = photo.id;
  document.getElementById('galleryPhotoTitle').value = photo.title;
  document.getElementById('galleryPhotoCaption').value = photo.caption || '';
  document.getElementById('galleryPhotoImage').value = '';
  document.getElementById('galleryPhotoImage').required = false;
  document.getElementById('galleryPhotoSaveButton').textContent = 'Save changes';
  document.getElementById('galleryPhotoCancelButton').classList.remove('hidden');
  document.getElementById('galleryPhotoEditorHeading').textContent = 'Edit gallery photo';
  document.getElementById('galleryPhotoTitle').focus();
}

async function deleteGalleryPhoto(id) {
  const photo = state.galleryPhotos.find(item => Number(item.id) === Number(id));
  if (!photo || !confirm(`Delete "${photo.title}" from the photo gallery? This cannot be undone.`)) return;
  try {
    await API.deleteGalleryPhoto(id);
    if (Number(document.getElementById('galleryPhotoId').value) === Number(id)) cancelGalleryPhotoEdit();
    await refresh();
    showGalleryPhotoMessage('Gallery photo deleted.', true);
  } catch (error) {
    showGalleryPhotoMessage(error.message);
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
  document.getElementById('scriptureSaveButton').textContent = 'Publish weekly scripture';
  document.getElementById('scriptureCancelButton').classList.add('hidden');
  document.getElementById('scriptureEditorHeading').textContent = 'Add a weekly scripture';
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
  document.getElementById('scriptureEditorHeading').textContent = 'Edit weekly scripture';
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
    showScriptureMessage(id ? 'Weekly scripture updated.' : 'Weekly scripture published.', true);
    await refresh();
  } catch (error) {
    showScriptureMessage(error.message);
  }
});

document.getElementById('announcementForm').addEventListener('submit', async e => {
  e.preventDefault();
  const id = document.getElementById('announcementId').value;
  const imageFile = document.getElementById('announcementImage').files[0];
  if (imageFile && imageFile.size > 3 * 1024 * 1024) {
    showAnnouncementMessage('Images must be no larger than 3 MB.');
    return;
  }
  const value = {
    week_of: document.getElementById('announcementWeek').value,
    title: document.getElementById('announcementTitle').value.trim(),
    content: document.getElementById('announcementContent').value.trim()
  };
  try {
    if (imageFile) value.image = await readImage(imageFile);
    else if (id && document.getElementById('announcementRemoveImage').checked) value.image = null;
    if (id) await API.updateAnnouncement(id, value);
    else await API.addAnnouncement(value);
    cancelAnnouncementEdit();
    await refresh();
    showAnnouncementMessage(id ? 'Announcement updated.' : 'Announcement published.', true);
  } catch (error) {
    showAnnouncementMessage(error.message);
  }
});

document.getElementById('eventForm').addEventListener('submit', async e => {
  e.preventDefault();
  const id = document.getElementById('eventId').value;
  const imageFile = document.getElementById('eventImage').files[0];
  if (imageFile && imageFile.size > 3 * 1024 * 1024) {
    showEventMessage('Images must be no larger than 3 MB.');
    return;
  }
  const value = {
    event_date: document.getElementById('eventDate').value,
    title: document.getElementById('eventTitle').value.trim(),
    description: document.getElementById('eventDescription').value.trim(),
    video_url: document.getElementById('eventVideoUrl').value.trim()
  };
  try {
    if (imageFile) value.image = await readImage(imageFile);
    else if (id && document.getElementById('eventRemoveImage').checked) value.image = null;
    if (id) await API.updateEvent(id, value);
    else await API.addEvent(value);
    cancelEventEdit();
    await refresh();
    showEventMessage(id ? 'Event updated.' : 'Event published.', true);
  } catch (error) {
    showEventMessage(error.message);
  }
});

document.getElementById('galleryPhotoForm').addEventListener('submit', async e => {
  e.preventDefault();
  const id = document.getElementById('galleryPhotoId').value;
  const imageFile = document.getElementById('galleryPhotoImage').files[0];
  if (!id && !imageFile) {
    showGalleryPhotoMessage('Choose a photo to publish.');
    return;
  }
  if (imageFile && imageFile.size > 3 * 1024 * 1024) {
    showGalleryPhotoMessage('Images must be no larger than 3 MB.');
    return;
  }
  const value = {
    title: document.getElementById('galleryPhotoTitle').value.trim(),
    caption: document.getElementById('galleryPhotoCaption').value.trim()
  };
  try {
    if (imageFile) value.image = await readImage(imageFile);
    if (id) await API.updateGalleryPhoto(id, value);
    else await API.addGalleryPhoto(value);
    cancelGalleryPhotoEdit();
    await refresh();
    showGalleryPhotoMessage(id ? 'Gallery photo updated.' : 'Gallery photo published.', true);
  } catch (error) {
    showGalleryPhotoMessage(error.message);
  }
});

document.getElementById('filterMember').addEventListener('change', renderPayments);
document.getElementById('pDate').value = new Date().toISOString().slice(0, 10);
refresh();
