/* db.js — tiny localStorage "database" layer */
const DB_KEY = "churchDB";

const DB = {
  load() {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) return JSON.parse(raw);
    // Seed demo data on first run
    const seed = {
      users: [
        { id: 1, email: "admin@church.com", password: "admin123", role: "admin", memberId: null },
        { id: 2, email: "john@church.com", password: "member123", role: "member", memberId: 1 },
        { id: 3, email: "mary@church.com", password: "member123", role: "member", memberId: 2 }
      ],
      members: [
        { id: 1, name: "John Mwangi", email: "john@church.com", phone: "0712 000 001", joinDate: "2023-01-15", status: "active", pledge: 5000 },
        { id: 2, name: "Mary Wanjiku", email: "mary@church.com", phone: "0712 000 002", joinDate: "2023-03-22", status: "active", pledge: 8000 },
        { id: 3, name: "Peter Otieno", email: "peter@church.com", phone: "0712 000 003", joinDate: "2024-06-10", status: "active", pledge: 3000 }
      ],
      contributions: [
        { id: 1, memberId: 1, amount: 5000, type: "Tithe", method: "M-Pesa", date: "2026-09-01", enteredBy: "admin" },
        { id: 2, memberId: 1, amount: 2000, type: "Offering", method: "Cash", date: "2026-09-08", enteredBy: "admin" },
        { id: 3, memberId: 2, amount: 8000, type: "Tithe", method: "Bank", date: "2026-09-01", enteredBy: "admin" },
        { id: 4, memberId: 2, amount: 1500, type: "Building Fund", method: "M-Pesa", date: "2026-09-15", enteredBy: "admin" },
        { id: 5, memberId: 3, amount: 3000, type: "Tithe", method: "Cash", date: "2026-09-01", enteredBy: "admin" },
        { id: 6, memberId: 1, amount: 5000, type: "Tithe", method: "M-Pesa", date: "2026-10-01", enteredBy: "admin" }
      ],
      audit: []
    };
    localStorage.setItem(DB_KEY, JSON.stringify(seed));
    return seed;
  },
  save(data) { localStorage.setItem(DB_KEY, JSON.stringify(data)); },
  nextId(arr) { return arr.length ? Math.max(...arr.map(x => x.id)) + 1 : 1; },
  log(action, detail) {
    const d = this.load();
    d.audit.push({ ts: new Date().toISOString(), action, detail });
    this.save(d);
  }
};

/* Session helpers */
const Session = {
  get() { return JSON.parse(localStorage.getItem("churchSession") || "null"); },
  set(user) { localStorage.setItem("churchSession", JSON.stringify(user)); },
  clear() { localStorage.removeItem("churchSession"); },
  require(role) {
    const s = this.get();
    if (!s || (role && s.role !== role)) {
      window.location.href = "index.html";
    }
    return s;
  }
};

/* Formatting helpers */
const fmt = n => "KES " + Number(n).toLocaleString();
const esc = s => String(s ?? "").replace(/[&<>"']/g, c =>
  ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
