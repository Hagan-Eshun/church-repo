/* member.js — member portal (own data only) */
const session = Session.require("member");
const data = DB.load();
const me = data.members.find(m => m.id === session.memberId);

if (!me) { Session.clear(); window.location.href = "index.html"; }

document.getElementById("welcome").textContent = `Welcome, ${me.name}`;
document.getElementById("profile").innerHTML = `
  <p><strong>Email:</strong> ${esc(me.email)} &nbsp; <strong>Phone:</strong> ${esc(me.phone)}
  &nbsp; <strong>Member since:</strong> ${esc(me.joinDate)}
  &nbsp; <strong>Monthly pledge:</strong> ${fmt(me.pledge)}</p>`;

const mine = data.contributions.filter(c => c.memberId === me.id);
const total = mine.reduce((s, c) => s + c.amount, 0);
const thisMonth = mine
  .filter(c => c.date.startsWith(new Date().toISOString().slice(0, 7)))
  .reduce((s, c) => s + c.amount, 0);
const pct = me.pledge > 0 ? Math.min(100, Math.round(thisMonth / me.pledge * 100)) : 0;

document.getElementById("stats").innerHTML = `
  <div class="stat"><div class="num">${fmt(thisMonth)}</div><div class="lbl">Given this month</div></div>
  <div class="stat"><div class="num">${fmt(total)}</div><div class="lbl">Total given</div></div>
  <div class="stat"><div class="num">${pct}%</div><div class="lbl">Of this month's pledge</div></div>`;

document.getElementById("myContributions").innerHTML = mine.length ? `
  <table><thead><tr>
    <th>Date</th><th>Type</th><th>Method</th><th>Amount</th>
  </tr></thead><tbody>
    ${[...mine].sort((a,b) => b.date.localeCompare(a.date)).map(c => `
      <tr><td>${esc(c.date)}</td><td>${esc(c.type)}</td>
      <td>${esc(c.method)}</td><td>${fmt(c.amount)}</td></tr>`).join("")}
    <tr class="total-row"><td colspan="3">Total</td><td>${fmt(total)}</td></tr>
  </tbody></table>` : "<p>No contributions recorded yet.</p>";

function logout() { Session.clear(); window.location.href = "index.html"; }
