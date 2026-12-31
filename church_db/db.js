const API_BASE = window.API_BASE || '/api';

const API = {
  token: () => localStorage.getItem('churchToken'),
  async request(path, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (this.token()) headers.Authorization = `Bearer ${this.token()}`;
    const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
    let value;
    try {
      value = await response.json();
    } catch {
      if (!response.ok) {
        throw new Error(`The server returned HTTP ${response.status}. Check that the PHP API is deployed at ${API_BASE}.`);
      }
      throw new Error('The server returned an invalid response. Check the PHP API and database configuration.');
    }
    if (!response.ok) {
      if (response.status === 401) Session.clear();
      throw new Error(value.error || 'Request failed');
    }
    return value;
  },
  login(email, password) { return this.request('/login', { method: 'POST', body: JSON.stringify({ email, password }) }); },
  register(value) { return this.request('/register', { method: 'POST', body: JSON.stringify(value) }); },
  admin() { return this.request('/admin'); },
  member() { return this.request('/member'); },
  scripturePosts() { return this.request('/scripture'); },
  weeklyAnnouncements() { return this.request('/announcements'); },
  events() { return this.request('/events'); },
  galleryPhotos() { return this.request('/gallery'); },
  addScripturePost(value) { return this.request('/scripture', { method: 'POST', body: JSON.stringify(value) }); },
  updateScripturePost(id, value) { return this.request(`/scripture/${id}`, { method: 'PATCH', body: JSON.stringify(value) }); },
  deleteScripturePost(id) { return this.request(`/scripture/${id}`, { method: 'DELETE' }); },
  addAnnouncement(value) { return this.request('/announcements', { method: 'POST', body: JSON.stringify(value) }); },
  updateAnnouncement(id, value) { return this.request(`/announcements/${id}`, { method: 'PATCH', body: JSON.stringify(value) }); },
  deleteAnnouncement(id) { return this.request(`/announcements/${id}`, { method: 'DELETE' }); },
  addEvent(value) { return this.request('/events', { method: 'POST', body: JSON.stringify(value) }); },
  updateEvent(id, value) { return this.request(`/events/${id}`, { method: 'PATCH', body: JSON.stringify(value) }); },
  deleteEvent(id) { return this.request(`/events/${id}`, { method: 'DELETE' }); },
  addGalleryPhoto(value) { return this.request('/gallery', { method: 'POST', body: JSON.stringify(value) }); },
  updateGalleryPhoto(id, value) { return this.request(`/gallery/${id}`, { method: 'PATCH', body: JSON.stringify(value) }); },
  deleteGalleryPhoto(id) { return this.request(`/gallery/${id}`, { method: 'DELETE' }); },
  addMember(value) { return this.request('/members', { method: 'POST', body: JSON.stringify(value) }); },
  toggleMember(id) { return this.request(`/members/${id}/status`, { method: 'PATCH' }); },
  addContribution(value) { return this.request('/contributions', { method: 'POST', body: JSON.stringify(value) }); },
  deleteContribution(id) { return this.request(`/contributions/${id}`, { method: 'DELETE' }); },
  logout() { return this.request('/logout', { method: 'POST' }); }
};

const Session = {
  get() { try { return JSON.parse(localStorage.getItem('churchSession') || 'null'); } catch { return null; } },
  set(user, token) { localStorage.setItem('churchSession', JSON.stringify(user)); localStorage.setItem('churchToken', token); },
  clear() { localStorage.removeItem('churchSession'); localStorage.removeItem('churchToken'); },
  require(role) {
    const user = this.get();
    if (!user || !API.token() || (role && user.role !== role)) { window.location.href = 'index.html'; return null; }
    return user;
  }
};

const fmt = n => 'GHS ' + Number(n || 0).toLocaleString();
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
