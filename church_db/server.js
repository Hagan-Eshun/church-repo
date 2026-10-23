const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = __dirname;
const dataFile = path.join(root, 'data.json');
const port = Number(process.env.PORT || 3000);
const sessions = new Map();
const seed = {
  users: [
    { id: 1, email: 'admin@church.com', password: 'admin123', role: 'admin', memberId: null },
    { id: 2, email: 'john@church.com', password: 'member123', role: 'member', memberId: 1 },
    { id: 3, email: 'mary@church.com', password: 'member123', role: 'member', memberId: 2 }
  ],
  members: [
    { id: 1, name: 'John Mwangi', email: 'john@church.com', phone: '0712 000 001', joinDate: '2023-01-15', status: 'active', pledge: 5000 },
    { id: 2, name: 'Mary Wanjiku', email: 'mary@church.com', phone: '0712 000 002', joinDate: '2023-03-22', status: 'active', pledge: 8000 },
    { id: 3, name: 'Peter Otieno', email: 'peter@church.com', phone: '0712 000 003', joinDate: '2024-06-10', status: 'active', pledge: 3000 }
  ],
  contributions: [
    { id: 1, memberId: 1, amount: 5000, type: 'Tithe', method: 'M-Pesa', date: '2026-09-01', enteredBy: 'admin' },
    { id: 2, memberId: 1, amount: 2000, type: 'Offering', method: 'Cash', date: '2026-09-08', enteredBy: 'admin' },
    { id: 3, memberId: 2, amount: 8000, type: 'Tithe', method: 'Bank', date: '2026-09-01', enteredBy: 'admin' },
    { id: 4, memberId: 2, amount: 1500, type: 'Building Fund', method: 'M-Pesa', date: '2026-09-15', enteredBy: 'admin' },
    { id: 5, memberId: 3, amount: 3000, type: 'Tithe', method: 'Cash', date: '2026-09-01', enteredBy: 'admin' },
    { id: 6, memberId: 1, amount: 5000, type: 'Tithe', method: 'M-Pesa', date: '2026-10-01', enteredBy: 'admin' }
  ], audit: []
};
function read() {
  if (!fs.existsSync(dataFile)) fs.writeFileSync(dataFile, JSON.stringify(seed, null, 2));
  return JSON.parse(fs.readFileSync(dataFile, 'utf8'));
}
function write(data) { fs.writeFileSync(dataFile, JSON.stringify(data, null, 2)); }
function send(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
}
function setApiCors(req, res) {
  const origin = req.headers.origin || '';
  if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return;
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Vary', 'Origin');
}
function body(req) {
  return new Promise((resolve, reject) => {
    let raw = ''; req.on('data', chunk => raw += chunk);
    req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}
function userFor(req) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  return sessions.get(token);
}
function audit(data, user, action, detail) {
  data.audit.push({ ts: new Date().toISOString(), action, detail, by: user.email });
}
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (url.pathname.startsWith('/api/')) {
    setApiCors(req, res);
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      return res.end();
    }
    try {
      if (req.method === 'POST' && url.pathname === '/api/login') {
        const { email = '', password = '' } = await body(req);
        const user = read().users.find(x => x.email === email.trim().toLowerCase() && x.password === password);
        if (!user) return send(res, 401, { error: 'Invalid email or password.' });
        const token = crypto.randomBytes(32).toString('hex'); sessions.set(token, user);
        return send(res, 200, { token, user: { id: user.id, email: user.email, role: user.role, memberId: user.memberId } });
      }
      if (req.method === 'POST' && url.pathname === '/api/register') {
        const data = read();
        const input = await body(req); const email = String(input.email || '').trim().toLowerCase();
        if (data.users.some(x => x.email === email)) return send(res, 409, { error: 'That email is already registered.' });
        if (!input.name || !email || !input.password || !input.phone || !Number.isFinite(Number(input.pledge))) return send(res, 400, { error: 'Complete all fields.' });
        const member = { id: Math.max(0, ...data.members.map(x => x.id)) + 1, name: String(input.name).trim(), email, phone: String(input.phone).trim(), joinDate: new Date().toISOString().slice(0, 10), status: 'active', pledge: Number(input.pledge) };
        const u = { id: Math.max(0, ...data.users.map(x => x.id)) + 1, email, password: input.password, role: 'member', memberId: member.id };
        data.members.push(member); data.users.push(u); audit(data, u, 'REGISTER', `${member.name} <${email}>`); write(data);
        const token = crypto.randomBytes(32).toString('hex'); sessions.set(token, u);
        return send(res, 201, { token, user: { id: u.id, email: u.email, role: u.role, memberId: u.memberId } });
      }
      const user = userFor(req);
      if (!user) return send(res, 401, { error: 'Please sign in again.' });
      if (req.method === 'POST' && url.pathname === '/api/logout') {
        sessions.delete((req.headers.authorization || '').replace(/^Bearer\s+/i, '')); return send(res, 200, { ok: true });
      }
      const data = read();
      if (req.method === 'GET' && url.pathname === '/api/member') {
        if (user.role !== 'member') return send(res, 403, { error: 'Forbidden' });
        const member = data.members.find(x => x.id === user.memberId);
        return member ? send(res, 200, { member, contributions: data.contributions.filter(x => x.memberId === member.id) }) : send(res, 404, { error: 'Member not found' });
      }
      if (user.role !== 'admin') return send(res, 403, { error: 'Forbidden' });
      if (req.method === 'GET' && url.pathname === '/api/admin') return send(res, 200, data);
      if (req.method === 'POST' && url.pathname === '/api/members') {
        const input = await body(req); const email = String(input.email || '').trim().toLowerCase();
        if (data.users.some(x => x.email === email)) return send(res, 409, { error: 'That email is already registered.' });
        if (!input.name || !email || !input.password || !input.phone || !Number.isFinite(Number(input.pledge))) return send(res, 400, { error: 'Complete all member fields.' });
        const member = { id: Math.max(0, ...data.members.map(x => x.id)) + 1, name: String(input.name).trim(), email, phone: String(input.phone).trim(), joinDate: new Date().toISOString().slice(0, 10), status: 'active', pledge: Number(input.pledge) };
        data.members.push(member); data.users.push({ id: Math.max(0, ...data.users.map(x => x.id)) + 1, email, password: input.password, role: 'member', memberId: member.id });
        audit(data, user, 'ADD_MEMBER', `${member.name} <${email}>`); write(data); return send(res, 201, member);
      }
      const statusMatch = url.pathname.match(/^\/api\/members\/(\d+)\/status$/);
      if (req.method === 'PATCH' && statusMatch) {
        const member = data.members.find(x => x.id === Number(statusMatch[1]));
        if (!member) return send(res, 404, { error: 'Member not found' });
        member.status = member.status === 'active' ? 'inactive' : 'active'; audit(data, user, 'MEMBER_STATUS', `${member.name} -> ${member.status}`); write(data); return send(res, 200, member);
      }
      if (req.method === 'POST' && url.pathname === '/api/contributions') {
        const x = await body(req); const memberId = Number(x.memberId); const amount = Number(x.amount);
        if (!data.members.some(m => m.id === memberId) || !(amount > 0) || !x.date || !x.type || !x.method) return send(res, 400, { error: 'Enter a valid member and payment.' });
        const c = { id: Math.max(0, ...data.contributions.map(y => y.id)) + 1, memberId, amount, type: String(x.type), method: String(x.method), date: String(x.date), enteredBy: user.email };
        data.contributions.push(c); audit(data, user, 'ADD_PAYMENT', `${data.members.find(m => m.id === memberId).name} - KES ${amount} (${c.type})`); write(data); return send(res, 201, c);
      }
      const paymentMatch = url.pathname.match(/^\/api\/contributions\/(\d+)$/);
      if (req.method === 'DELETE' && paymentMatch) {
        const c = data.contributions.find(x => x.id === Number(paymentMatch[1]));
        if (!c) return send(res, 404, { error: 'Payment not found' });
        data.contributions = data.contributions.filter(x => x.id !== c.id); audit(data, user, 'DELETE_PAYMENT', `Payment ${c.id} deleted`); write(data); return send(res, 200, { ok: true });
      }
      return send(res, 404, { error: 'Not found' });
    } catch (error) { return send(res, 400, { error: error.message || 'Invalid request' }); }
  }
  const file = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
  const full = path.resolve(root, file);
  if (!full.startsWith(root + path.sep) || !['.html', '.js', '.css'].includes(path.extname(full))) return send(res, 403, { error: 'Forbidden' });
  fs.readFile(full, (error, content) => {
    if (error) return send(res, 404, { error: 'Not found' });
    const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
    res.writeHead(200, { 'Content-Type': types[path.extname(full)] || 'application/octet-stream' }); res.end(content);
  });
});
server.listen(port, () => console.log(`ChurchDB listening at http://localhost:${port}`));
