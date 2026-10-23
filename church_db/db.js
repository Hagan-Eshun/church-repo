const API_BASE = ['localhost', '127.0.0.1'].includes(window.location.hostname) && window.location.port !== '3000'
  ? `${window.location.protocol}//${window.location.hostname}:3000/api`
  : '/api';
const API = {
  token: () => localStorage.getItem('churchToken'),
  async request(path, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (this.token()) headers.Authorization = `Bearer ${this.token()}`;
    const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
    const value = await response.json();
    if (!response.ok) { if (response.status === 401) Session.clear(); throw new Error(value.error || 'Request failed'); }
    return value;
  },
  login(email, password) { return this.request('/login', { method: 'POST', body: JSON.stringify({ email, password }) }); },
  register(value) { return this.request('/register', { method: 'POST', body: JSON.stringify(value) }); },
  admin() { return this.request('/admin'); },
  member() { return this.request('/member'); },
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
const fmt = n => 'KES ' + Number(n).toLocaleString();
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
