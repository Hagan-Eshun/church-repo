/* admin.js — admin dashboard logic */
Session.require("admin");

function logout() { Session.clear(); window.location.href = "index.html"; }

function showTab(name, btn) {
  document.querySelectorAll(".tabs button").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
  ["payments","members","add","record","audit"].forEach(t =>
    document.getElementById("tab-" + t).classList.toggle("hidden", t !== name));
}

function memberName(id) {
  const m = DB.load().members.find(x => x.id === id);
  return m ? m.name : "—";
}

/* ---- Stats ---- */
function renderStats() {
  const d = DB.load();
  const total = d.contributions.reduce((s, c) => s + c.amount, 0);
  const thisMonth = d.contributions
    .filter(c => c.date.startsWith(new Date().toISOString().slice(0, 7)))
    .reduce((s, c) => s + c.amount, 0);
  const active = d.members.filter(m => m.status === "active").length;
  document.getElementById("stats").innerHTML = `
    <div class="stat"><div class="num">${d.members.length}</div><div class="lbl">Total members (${active} active)</div></div>
    <div class="stat"><div class="num">${fmt(thisMonth)}</div><div class="lbl">Giving this month</div></div>
    <div class="stat"><div class="num">${fmt(total)}</div><div class="lbl">All-time giving</div></div>`;
}

/* ---- Payments ---- */
function renderPayments() {
  const d = DB.load();
  const filter = document.getElementById("filterMember").value;
  const rows = d.contributions
    .filter(c => !filter || c.memberId == filter)
    .sort((a, b) => b.date.localeCompare(a.date));
  const total = rows.reduce((s, c) => s + c.amount, 0);
  document.getElementById("paymentsTable").innerHTML = `
    <table><thead><tr>
      <th>Date</th><th>Member</th><th>Type</th><th>Method</th><th>Amount</th><th></th>
    </tr></thead><tbody>
      ${rows.map(c => `<tr>
        <td>${esc(c.date)}</td><td>${esc(memberName(c.memberId))}</td>
        <td>${esc(c.type)}</td><td>${esc(c.method)}</td><td>${fmt(c.amount)}</td>
        <td><button class="btn danger small" onclick="deletePayment(${c.id})">Delete</button></td>
      </tr>`).join("")}
      <tr class="total-row"><td colspan="4">Total</td><td>${fmt(total)}</td><td></td></tr>
    </tbody></table>`;
}

function deletePayment(id) {
  if (!confirm("Delete this payment record?")) return;
  const d = DB.load();
  const c = d.contributions.find(x => x.id === id);
  d.contributions = d.contributions.filter(x => x.id !== id);
  DB.save(d);
  DB.log("DELETE_PAYMENT", `${memberName(c.memberId)} — ${fmt(c.amount)} on ${c.date}`);
  refresh();
}

/* ---- Members ---- */
function renderMembers() {
  const d = DB.load();
  document.getElementById("membersTable").innerHTML = `
    <table><thead><tr>
      <th>Name</th><th>Email</th><th>Phone</th><th>Joined</th><th>Pledge</th>
      <th>Given (total)</th><th>Progress</th><th>Status</th><th></th>
    </tr></thead><tbody>
      ${d.members.map(m => {
        const given = d.contributions
          .filter(c => c.memberId === m.id)
          .reduce((s, c) => s + c.amount, 0);
        const pct = m.pledge > 0 ? Math.min(100, Math.round(given / m.pledge * 100)) : 0;
        return `<tr>
          <td>${esc(m.name)}</td><td>${esc(m.email)}</td><td>${esc(m.phone)}</td>
          <td>${esc(m.joinDate)}</td><td>${fmt(m.pledge)}/mo</td><td>${fmt(given)}</td>
          <td><div style="background:#eee;border-radius:6px;width:120px">
            <div style="background:${pct >= 100 ? "var(--ok)" : "var(--accent)"};
              width:${pct}%;border-radius:6px;height:8px"></div></div>
            <small>${pct}% of pledge</small></td>
          <td><span class="badge ${m.status}">${m.status}</span></td>
          <td><button class="btn small secondary" onclick="toggleStatus(${m.id})">
            ${m.status === "active" ? "Deactivate" : "Activate"}</button></td>
        </tr>`;
      }).join("")}
    </tbody></table>`;
}

function toggleStatus(id) {
  const d = DB.load();
  const m = d.members.find(x => x.id === id);
  m.status = m.status === "active" ? "inactive" : "active";
  DB.save(d);
  DB.log("MEMBER_STATUS", `${m.name} → ${m.status}`);
  refresh();
}

/* ---- Add member ---- */
document.getElementById("addMemberForm").addEventListener("submit", e => {
  e.preventDefault();
  const d = DB.load();
  const email = document.getElementById("mEmail").value.trim().toLowerCase();
  const box = document.getElementById("addMsg");
  if (d.users.some(u => u.email === email) || d.members.some(m => m.email === email)) {
    box.className = "msg err"; box.textContent = "That email is already registered.";
    return;
  }
  const member = {
    id: DB.nextId(d.members),
    name: document.getElementById("mName").value.trim(),
    email,
    phone: document.getElementById("mPhone").value.trim(),
    joinDate: new Date().toISOString().slice(0, 10),
    status: "active",
    pledge: Number(document.getElementById("mPledge").value)
  };
  d.members.push(member);
  d.users.push({
    id: DB.nextId(d.users), email,
    password: document.getElementById("mPass").value,
    role: "member", memberId: member.id
  });
  DB.save(d);
  DB.log("ADD_MEMBER", `${member.name} <${email}>`);
  box.className = "msg ok"; box.textContent = `${member.name} added successfully.`;
  e.target.reset();
  refresh();
});

/* ---- Record payment ---- */
function fillMemberSelects() {
  const d = DB.load();
  const opts = d.members.map(m => `<option value="${m.id}">${esc(m.name)}</option>`).join("");
  document.getElementById("pMember").innerHTML = opts;
  document.getElementById("filterMember").innerHTML =
    `<option value="">All members</option>` + opts;
}

document.getElementById("payForm").addEventListener("submit", e => {
  e.preventDefault();
  const d = DB.load();
  const c = {
    id: DB.nextId(d.contributions),
    memberId: Number(document.getElementById("pMember").value),
    amount: Number(document.getElementById("pAmount").value),
    type: document.getElementById("pType").value,
    method: document.getElementById("pMethod").value,
    date: document.getElementById("pDate").value,
    enteredBy: Session.get().email
  };
  d.contributions.push(c);
  DB.save(d);
  DB.log("ADD_PAYMENT", `${memberName(c.memberId)} — ${fmt(c.amount)} (${c.type})`);
  const box = document.getElementById("payMsg");
  box.className = "msg ok";
  box.textContent = `Saved: ${fmt(c.amount)} from ${memberName(c.memberId)}.`;
  e.target.reset();
  refresh();
});

/* ---- Audit ---- */
function renderAudit() {
  const d = DB.load();
  const rows = [...d.audit].reverse().slice(0, 50);
  document.getElementById("auditTable").innerHTML = rows.length ? `
    <table><thead><tr><th>Time</th><th>Action</th><th>Details</th></tr></thead><tbody>
      ${rows.map(a => `<tr><td>${esc(a.ts.replace("T", " ").slice(0, 19))}</td>
        <td>${esc(a.action)}</td><td>${esc(a.detail)}</td></tr>`).join("")}
    </tbody></table>` : "<p>No activity yet.</p>";
}

function refresh() {
  renderStats(); renderPayments(); renderMembers(); renderAudit(); fillMemberSelects();
}
document.getElementById("pDate").value = new Date().toISOString().slice(0, 10);
refresh();
