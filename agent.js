/* Cash Express – agent app: new transfer, payout, dashboard, agents.
   Runs after index.html's script; uses window.CX (Supabase client, rates, helpers). */
(() => {
const $ = id => document.getElementById(id);
const CX = window.CX;
const esc = CX.esc, nf = CX.nf;
const SITE = "https://cash-express.netlify.app";
let me = null, role = null, built = false, rt = null;

/* same rules as the database: Rwanda 07… → 2507…, Chad 8 digits → 235… */
function normPhone(p) {
  let d = String(p || "").replace(/\D/g, "").replace(/^00/, "");
  if (d.length === 10 && d.startsWith("07")) d = "250" + d.slice(1);
  if (d.length === 9 && d.startsWith("7")) d = "250" + d;
  if (d.length === 8) d = "235" + d;
  return d;
}
const fmtPhone = d => "+" + d;
const when = t => new Date(t).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const dirTxt = d => d === "TR" ? "Tchad → Rwanda" : "Rwanda → Tchad";
const STAT = { available: ["Disponible", "st-ok"], paid: ["Retiré", "st-paid"], cancelled: ["Annulé", "st-can"] };
const pill = s => `<span class="pill ${STAT[s][1]}">${STAT[s][0]}</span>`;
const ERR = {
  not_staff: "Ce compte n'est pas autorisé. Demandez au propriétaire de vous ajouter.",
  bad_phone: "Numéro de téléphone invalide (expéditeur ou bénéficiaire).",
  bad_input: "Montant ou taux invalide.",
  out_of_range: "Montant hors de la grille : entre 25 000 et 1 000 000 FCFA.",
  id_required: "Cochez d'abord que vous avez vérifié la pièce d'identité.",
  not_found: "Aucun transfert avec ce code.",
  already_paid: "Ce transfert a déjà été retiré.",
  already_cancelled: "Ce transfert a été annulé.",
  owner_only: "Seul le propriétaire peut faire cela.",
  cannot_cancel: "Ce transfert ne peut plus être annulé."
};
const errMsg = e => { const m = (e && e.message) || ""; const k = Object.keys(ERR).find(k => m.includes(k)); return k ? ERR[k] : "Erreur : " + m; };
const say = (el, msg, bad) => { el.textContent = msg; el.className = "msg" + (bad ? " err" : ""); };
const wa = (phone, text) => `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;

/* ---------- styles ---------- */
document.head.insertAdjacentHTML("beforeend", `<style>
.adm.wide{max-width:980px}
.tabs{display:flex;gap:6px;overflow-x:auto;margin:14px 0 18px;padding-bottom:2px;scrollbar-width:none}
#admin .tabs button{flex:none;border:1.5px solid var(--line);background:none;color:var(--ink);border-radius:99px;min-height:42px;padding:0 16px;font-weight:600;margin:0}
#admin .tabs button[aria-selected=true]{background:var(--navy);border-color:var(--navy);color:#fff}
.pane h3{font-size:20px;margin:0 0 4px}
.fg{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:4px 14px}
.fg .full{grid-column:1/-1}
.adm select{width:100%;border:1.5px solid var(--line);border-radius:10px;padding:12px;background:var(--bg);color:var(--ink);font-size:16px}
.seg{display:grid;grid-template-columns:1fr 1fr;gap:4px;background:var(--soft);border-radius:12px;padding:4px;margin-top:6px}
.adm .seg button{margin:0;min-height:44px;background:none;color:var(--mute);border-radius:9px}
.adm .seg button[aria-pressed=true]{background:var(--navy);color:#fff}
.sum{background:var(--soft);border-radius:12px;padding:12px 14px;margin-top:14px;display:grid;gap:4px;font-size:15px}
.sum div{display:flex;justify-content:space-between;gap:10px}.sum div:last-child{font-weight:700}
.msg{margin:12px 0 0;font-weight:600;color:#1fae4b}.msg.err{color:#e5484d}
.done{border:2px solid #22b455;border-radius:16px;padding:18px;margin-top:16px;text-align:center}
.done .code{font:800 clamp(30px,8vw,44px)/1 Manrope,sans-serif;letter-spacing:.06em;margin:8px 0 12px;color:var(--ink)}
.acts{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:12px}
#admin .acts a,#admin .acts button{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:0 16px;border-radius:10px;font-weight:700;text-decoration:none;margin:0}
.acts .w{background:#22b455;color:#fff}.acts .o{border:1.5px solid var(--line);color:var(--ink);background:none}
.card2{border:1px solid var(--line);border-radius:14px;padding:16px;margin-top:14px}
.kv{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;font-size:15px}.kv dt{color:var(--mute)}.kv dd{margin:0;text-align:end;font-weight:600;overflow-wrap:anywhere}
.tgl{position:relative;display:inline-block;width:50px;height:30px;flex:none}.tgl input{opacity:0;position:absolute;inset:0;width:100%;height:100%;margin:0;cursor:pointer;z-index:1}
.tgl span{position:absolute;inset:0;background:#cfd5ea;border-radius:99px;transition:background .2s}.tgl span:after{content:"";position:absolute;top:3px;left:3px;width:24px;height:24px;background:#fff;border-radius:50%;box-shadow:0 1px 4px #0004;transition:transform .2s}
.tgl input:checked+span{background:#16a34a}.tgl input:checked+span:after{transform:translateX(20px)}
#tabs button.has{position:relative}#tabs button.has:after{z-index:1;content:"";position:absolute;top:6px;right:calc(50% - 22px);width:9px;height:9px;border-radius:50%;background:#e11d48;border:2px solid #fff}
.pill{display:inline-block;padding:3px 10px;border-radius:99px;font-size:12.5px;font-weight:700;white-space:nowrap}
.st-ok{background:#22b4551f;color:#178a41}.st-paid{background:var(--soft);color:var(--mute)}.st-can{background:#e5484d1f;color:#c0353a}
#admin .chk{display:flex;gap:12px;align-items:flex-start;margin:16px 0 0;font-weight:600;color:var(--ink);font-size:15px}#admin .chk input{width:24px;height:24px;flex:none;margin:1px 0 0;padding:0;accent-color:#22b455}
.tiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.tile{background:var(--soft);border-radius:12px;padding:12px}.tile span{display:block;font-size:12.5px;color:var(--mute)}.tile b{font:800 19px/1.25 Manrope,sans-serif;display:block}
.tile.cash{background:var(--navy);color:#fff}.tile.cash span{color:#b8c0e2}
@media(max-width:760px){.tiles{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.fg{grid-template-columns:minmax(0,1fr)}}
.list{margin-top:10px;border:1px solid var(--line);border-radius:12px;overflow:hidden}
.row{display:grid;grid-template-columns:auto 1fr auto;gap:4px 12px;padding:10px 12px;border-bottom:1px solid var(--line);cursor:pointer;align-items:center}
.row:last-child{border:0}.row:hover{background:var(--soft)}
.row .c{font-weight:800;letter-spacing:.04em}.row small{color:var(--mute);display:block;font-size:12.5px}
.srow{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:10px 0;border-bottom:1px solid var(--line)}
.srow b{flex:1;min-width:180px}.srow small{color:var(--mute)}
.adm .mini{margin:0;min-height:38px;padding:0 12px;font-size:14px}
#aIn a{color:var(--ink);font-weight:600}
/* phones: tabs wrap instead of cutting off, transfer rows stack, cards use the screen width */
@media(max-width:600px){
  .adm{padding:16px;margin:0 4px;border-radius:14px}
  .adm.wide{max-width:none}
  #admin .tabs{flex-wrap:wrap;overflow:visible;margin:12px 0 16px}
  #admin .tabs button{min-height:40px;padding:0 12px;font-size:14px}
  .row{grid-template-columns:minmax(0,1fr) auto}
  .row>span:nth-child(2){grid-column:1/-1;grid-row:2;min-width:0;overflow-wrap:anywhere}
  .row small{white-space:normal}
}
/* ===== agent app shell (only on the agent page) ===== */
body.agent{background:#eef1f8}
body.agent .band#admin{padding:0 0 96px}
body.agent .adm,body.agent .adm.wide{max-width:none;margin:0;border:0;border-radius:0;box-shadow:none;background:transparent;padding:0}
.ah{position:sticky;top:0;z-index:20;display:flex;align-items:center;gap:12px;padding:calc(12px + env(safe-area-inset-top)) 18px 12px;background:linear-gradient(120deg,#0b1638,#13224f);color:#fff;box-shadow:0 10px 30px -18px #000}
.ah::after{content:"";position:absolute;left:0;right:0;bottom:0;height:3px;background:linear-gradient(90deg,var(--gold),var(--mar2))}
.ah .lg{width:40px;height:40px;border-radius:12px;display:grid;place-items:center;background:linear-gradient(135deg,#f2b705,#f0a43a);flex:none}
.ah .lg svg{width:22px;height:22px}
.ah b{display:block;white-space:nowrap;font:800 17px/1.1 Manrope,sans-serif}.ah small{display:block;color:#aab3d6;font-size:12px;margin-top:2px}
.ah .me{margin-inline-start:auto;display:flex;align-items:center;gap:8px;min-width:0}
.ah .me span{max-width:96px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12.5px;color:#c9cfee}
.ah .me a{color:#fff;background:#ffffff18;border:1px solid #ffffff30;border-radius:10px;padding:8px 12px;font-size:13px;font-weight:700;text-decoration:none;white-space:nowrap}
body.agent .adm>h2,body.agent #aIn>p{display:none}
body.agent #aIn{padding:0 14px}
body.agent #aOut{max-width:440px;margin:6vh 14px 0;background:#fff;border-radius:20px;padding:28px 24px;box-shadow:0 30px 60px -30px #0b1638aa}
body.agent #aOut::before{content:"Espace agent";display:block;font:800 24px Manrope,sans-serif;color:var(--navy);margin-bottom:4px}
body.agent #aOut>p:first-child{margin-top:0}
body.agent .pane{background:#fff;border-radius:18px;padding:18px 16px;margin-top:14px;box-shadow:0 14px 34px -26px #0b1638}
body.agent #aIn .pane#p-dash{background:transparent;box-shadow:none;padding:0}
.pane h3{font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:.1em;color:var(--mute);margin:20px 0 10px}
.pane h3:first-child{margin-top:2px}
/* bottom navigation on phones, top tabs on larger screens */
body.agent #tabs{position:fixed;left:0;right:0;bottom:0;z-index:30;display:flex;gap:0;margin:0;padding:6px 6px calc(6px + env(safe-area-inset-bottom));background:#fff;border-top:1px solid var(--line);box-shadow:0 -12px 30px -20px #0b1638;overflow:visible}
body.agent #admin .tabs button{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;gap:3px;border:0;border-radius:12px;background:none;color:var(--mute);min-height:54px;padding:6px 2px;font-size:11px;font-weight:700}
body.agent #admin .tabs button svg{width:22px;height:22px;flex:none}
body.agent #admin .tabs button{white-space:nowrap}
body.agent #admin .tabs button[aria-selected=true]{background:#0b16380f;color:var(--navy)}
body.agent #admin .tabs button[aria-selected=true] svg{color:var(--mar2)}
@media(min-width:480px){body.agent #aOut{margin-inline:auto}}
@media(min-width:761px){
 #tabs button.has:after{top:8px;right:8px}
 body.agent #aIn,.ah{padding-inline:max(24px,calc((100vw - 980px)/2))}
 body.agent #tabs{position:static;display:inline-flex;margin:18px 0 0;padding:5px;border:1px solid var(--line);border-radius:14px;box-shadow:none}
 body.agent #admin .tabs button{flex:none;flex-direction:row;gap:8px;min-height:42px;padding:0 16px;font-size:14px}
 body.agent .band#admin{padding-bottom:48px}
}
/* KPI cards */
.tile{position:relative;border:1px solid #e3e7f3;border-radius:16px;background:#fff;padding:14px;box-shadow:0 14px 30px -24px #0b1638}
.tile span{font-size:12px;color:var(--mute);font-weight:600}
.tile b{font:800 20px/1.25 Manrope,sans-serif;color:var(--navy);margin-top:4px}
.tile.cash{background:linear-gradient(135deg,#0b1638,#1a2d63);border:0;color:#fff;overflow:hidden}
.tile.cash::after{content:"";position:absolute;right:-24px;top:-24px;width:90px;height:90px;border-radius:50%;background:#f2b7051f}
.tile.cash b{color:#fff}.tile.cash span{color:#aab3d6}
.tiles{gap:12px}
/* controls */
.adm input,.adm select,.adm textarea{border-radius:12px;border:1.5px solid #dfe4f1;background:#f7f8fc}
.adm textarea{width:100%;box-sizing:border-box;padding:12px 14px;font:inherit;resize:vertical;min-height:90px}
.adm input:focus,.adm select:focus,.adm textarea:focus{outline:none;border-color:var(--navy);background:#fff;box-shadow:0 0 0 4px #0b163820}
.adm button{border-radius:12px;font-weight:700;box-shadow:0 10px 20px -14px #0b1638;transition:filter .2s,transform .1s}
.adm button:not(.sec):not(.mini):not([data-p]){background:linear-gradient(135deg,#0b1638,#1a2d63)}
body.agent #admin .tabs button{box-shadow:none}
.adm button:hover{filter:brightness(1.1)}.adm button:active{transform:scale(.98)}
.adm button.sec{background:#fff;box-shadow:none}
.adm .seg{background:#eef1f8;border-radius:14px;padding:4px}
.adm .seg button{box-shadow:none}
.adm .seg button[aria-pressed=true]{background:linear-gradient(135deg,#0b1638,#1a2d63);box-shadow:0 8px 16px -10px #0b1638}
/* transfer list */
.list{background:#fff;border:1px solid #e3e7f3;border-radius:16px;box-shadow:0 14px 30px -26px #0b1638}
.row{padding:14px;transition:background .15s}.row:hover{background:#f6f8fd}
.row .c{color:var(--navy);font:800 15px Manrope,sans-serif}
.pill{font-size:12px;padding:4px 11px}
.hero2{position:relative;overflow:hidden;margin-top:16px;padding:18px;border-radius:20px;color:#fff;background:linear-gradient(135deg,#0b1638 0%,#1a2d63 60%,#6e1a3a 130%);box-shadow:0 24px 40px -26px #0b1638}
.hero2::after{content:"";position:absolute;right:-30px;top:-40px;width:150px;height:150px;border-radius:50%;background:radial-gradient(#f2b70540,#0000 70%)}
.hero2 small{display:block;color:#aab3d6;font-size:13px}.hero2 strong{display:block;font:700 15px Manrope,sans-serif;margin-top:2px}
.hero2 .rt{margin-top:14px;display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}.hero2 .rt b{font:800 30px/1 Manrope,sans-serif;color:#f2c14a}.hero2 .rt span{color:#c9cfee;font-size:13px}.hero2 .rt span:last-child{flex-basis:100%}
#aIn .hero2 a{display:inline-block;margin-top:14px;color:#fff;font-weight:700;font-size:14px;text-decoration:none;border-bottom:2px solid var(--gold);padding-bottom:2px}
.qa{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px}
.qa button{margin:0!important;min-height:50px;display:flex;align-items:center;justify-content:center;gap:6px;padding:0 8px;font-size:14px;white-space:nowrap}
.qa svg{width:20px;height:20px;flex:none}
.tile{display:block}
.tile i{display:grid;place-items:center;width:34px;height:34px;border-radius:10px;margin-bottom:10px}.tile i svg{width:18px;height:18px}
.k-navy i{background:#0b16380f;color:#0b1638}.k-green i{background:#22b4551f;color:#178a41}.k-gold i{background:#f2b70530;color:#a87500}.k-mar i{background:#b3264f1f;color:#8c1d40}
.tile small{font-size:11px;font-weight:700;color:var(--mute)}.tile.cash small{color:#f2c14a}
.tile.cash em{position:absolute;right:12px;top:12px;font:800 11px Manrope,sans-serif;letter-spacing:.08em;background:#ffffff1c;color:#f2c14a;border-radius:8px;padding:3px 8px;font-style:normal}
.tile.cash b{font-size:21px;margin:6px 0 2px}
.tile.cash>span:first-of-type{display:block;padding-right:34px;font-size:12.5px}
.av{display:grid;place-items:center;width:44px;height:44px;border-radius:14px;font:800 10px Manrope,sans-serif;letter-spacing:.02em;text-align:center;line-height:1.1}
.av.td{background:#f2b70526;color:#8a6200}.av.rw{background:#1a2d631f;color:#1a2d63}
.row{grid-template-columns:auto minmax(0,1fr) auto!important;gap:12px!important;align-items:center}
.row>span:nth-child(2){grid-column:auto!important;grid-row:auto!important}
.row .c{display:block;margin-bottom:2px}
.row .num{display:block;font-weight:600;font-size:14px}
@media(max-width:560px){.row{position:relative;grid-template-columns:auto minmax(0,1fr)!important}.row .pill{position:absolute;top:10px;right:12px}.row .c{padding-right:96px;margin-bottom:8px}.row .num{white-space:normal}}
/* ---- shared screen polish: titles, forms, summary, buttons ---- */
body.agent .pane>h3:first-child{font:800 22px/1.2 Manrope,sans-serif;text-transform:none;letter-spacing:-.01em;color:var(--navy);margin:2px 0 4px}
body.agent #p-dash>h3:first-child{font-size:12px;text-transform:uppercase}
.pane .sub{margin:0 0 16px;color:var(--mute);font-size:14px;line-height:1.45}
.pane label{display:block;font-size:12.5px;font-weight:700;color:var(--mute);letter-spacing:.02em;margin:0 0 6px}
.pane .fg{gap:14px}
.pane input,.pane select{min-height:50px;font-size:16px}
.pane>button:not(.sec),.pane>.acts button{width:100%;min-height:52px;font-size:16px;margin-top:14px}
.pane>button.sec{width:100%;min-height:48px;margin-top:10px}
.adm .seg button:not([aria-pressed=true]){background:transparent!important;color:var(--mute)!important;box-shadow:none!important}
.adm .seg{margin-bottom:18px}
.sum{padding:0!important}
#cur:empty{display:none}
.adm .seg button{min-height:48px;font-size:14px;white-space:nowrap}
#nAmt{font:800 26px Manrope,sans-serif;min-height:60px;color:var(--navy)}
.sum{margin-top:18px;border:1px solid #e3e7f3;border-radius:16px;overflow:hidden;background:#fff}
.sum>div{display:flex;justify-content:space-between;gap:12px;padding:12px 14px;border-bottom:1px dashed #dfe4f1;font-size:14px}
.sum>div span:first-child{color:var(--mute)}.sum .num{font-weight:700;color:var(--navy)}
.sum>div:last-child{border-bottom:0;background:linear-gradient(135deg,#0b1638,#1a2d63);color:#fff;font-size:16px}
.sum>div:last-child span,.sum>div:last-child .num{color:#fff;font-weight:800}
#pCode{font:800 26px Manrope,sans-serif!important;text-align:center;min-height:64px;color:var(--navy);border-style:dashed}
#cur{margin:0 0 14px!important;padding:12px 14px;border-radius:14px;background:#f2b7051c;border-left:4px solid var(--gold);color:var(--navy);font-size:14px}
#p-rate .r{display:grid;grid-template-columns:1fr 1fr;gap:12px}
#p-rate .r input{font:800 22px Manrope,sans-serif;min-height:60px;color:var(--navy);text-align:center}
#p-rate .r label{text-align:center}
#hint{font-size:13px!important}
#sList>div,#sList .row{border:1px solid #e3e7f3;border-radius:14px;background:#fff;margin-top:10px}


</style>`);

/* ---------- tabs ---------- */
let homed = false, builtRole = null;
function tab(p) {
  document.querySelectorAll("#tabs button").forEach(b => b.setAttribute("aria-selected", b.dataset.p === p));
  document.querySelectorAll("#aIn .pane").forEach(el => el.hidden = el.id !== "p-" + p);
  if (p === "dash") loadDash();
  if (p === "staff") loadStaff();
  if (p === "tem") loadTem();
}
$("tabs").addEventListener("click", e => { const b = e.target.closest("button[data-p]"); if (b) tab(b.dataset.p); });

/* ---------- new transfer ---------- */
let dir = "TR", feeIn = false;
function buildNew() {
  $("p-new").innerHTML = `
  <h3>Nouveau transfert</h3><p class="sub">Enregistrez l'argent déposé par le client. Un code de retrait est créé.</p>
  <div class="seg" id="nDir"><button data-d="TR" aria-pressed="true">Tchad → Rwanda</button><button data-d="RT" aria-pressed="false">Rwanda → Tchad</button></div>
  <div class="seg" id="nFee" style="margin-top:10px"><button data-f="0" aria-pressed="true">Frais en plus</button><button data-f="1" aria-pressed="false">Frais inclus</button></div>
  <div class="fg">
   <div class="full"><label for="nAmt"><span id="nLbl">Montant à envoyer</span> (<span id="nCur">FCFA</span>)</label><input id="nAmt" inputmode="numeric" autocomplete="off"></div>
   <div><label for="nSp">Téléphone de l'expéditeur *</label><input id="nSp" type="tel" inputmode="tel"></div>
   <div><label for="nSn">Nom de l'expéditeur</label><input id="nSn" autocomplete="off"></div>
   <div><label for="nRp">Téléphone du bénéficiaire *</label><input id="nRp" type="tel" inputmode="tel"></div>
   <div><label for="nRn">Nom du bénéficiaire</label><input id="nRn" autocomplete="off"></div>
  </div>
  <div class="sum" id="nSum"></div>
  <button id="nGo">Enregistrer le transfert</button>
  <p class="msg" id="nMsg"></p>
  <div id="nDone"></div>`;
  $("nDir").onclick = e => { const b = e.target.closest("button"); if (!b) return; dir = b.dataset.d;
    $("nDir").querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b)); preview(); };
  $("nFee").onclick = e => { const b = e.target.closest("button"); if (!b) return; feeIn = b.dataset.f === "1";
    $("nFee").querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b)); preview(); };
  $("nAmt").oninput = () => { const v = CX.parse($("nAmt").value); $("nAmt").value = v ? nf(v) : ""; preview(); };
  $("nGo").onclick = createTransfer;
  preview();
}
function feeFor(fcfa) { const f = CX.FEES.find(([a, b]) => fcfa >= a && (fcfa < b || (b === 1e6 && fcfa <= b))); return f ? f[2] : null; }
function calcNew() {
  const R = CX.R, T = CX.parse($("nAmt").value), tr = dir === "TR", rate = tr ? R.r1 : R.r2, cur = tr ? "FCFA" : "RWF";
  const base = { rate, cur, oc: tr ? "RWF" : "FCFA", total: T };
  if (!feeIn) {
    const fx = tr ? T : T * rate, f = feeFor(fx);
    return { ...base, a: T, fee: f == null ? null : Math.round(tr ? f : f / rate), get: Math.round(T * rate) };
  }
  /* fee included: the typed total already contains the fee, so find the amount that is converted */
  let a = 0, fee = null;
  if (T) for (let j = CX.FEES.length - 1; j >= 0; j--) {
    const fj = CX.FEES[j][2], fc = Math.round(tr ? fj : fj / rate), net = T - fc;
    if (net > 0 && feeFor(tr ? net : net * rate) === fj) { a = net; fee = fc; break; }
  }
  /* between two fee brackets no amount adds up exactly: take the bracket of the total and keep the real fee of the converted amount */
  if (T && fee == null) { const f0 = feeFor(tr ? T : T * rate);
    if (f0 != null) { const n = T - Math.round(tr ? f0 : f0 / rate), f1 = feeFor(tr ? n : n * rate); if (n > 0 && f1 != null) { a = n; fee = Math.round(tr ? f1 : f1 / rate); } } }
  return { ...base, a, fee, get: Math.round(a * rate) };
}
function preview() {
  const c = calcNew(); $("nCur").textContent = c.cur;
  $("nLbl").textContent = feeIn ? "Total encaissé, frais inclus" : "Montant à envoyer";
  const rateTxt = dir === "TR" ? `1 FCFA = ${c.rate} RWF` : `1 RWF = ${c.rate} FCFA`;
  $("nSum").innerHTML = !c.total ? `<div><span>Taux du jour</span><span class="num">${rateTxt}</span></div>`
    : c.fee == null ? `<div><span>${feeIn ? "Montant impossible avec frais inclus (hors grille 25 000 – 1 000 000 FCFA)" : "Hors grille (25 000 – 1 000 000 FCFA)"}</span><span></span></div>`
    : `<div><span>Taux</span><span class="num">${rateTxt}</span></div><div><span>Frais</span><span class="num">${nf(c.fee)} ${c.cur}</span></div>
       ${feeIn ? `<div><span>Montant converti</span><span class="num">${nf(c.a)} ${c.cur}</span></div>` : ""}
       <div><span>Le bénéficiaire reçoit</span><span class="num">${nf(c.get)} ${c.oc}</span></div><div><span>Total à encaisser</span><span class="num">${nf(c.a + c.fee)} ${c.cur}</span></div>
       ${feeIn && c.a + c.fee !== c.total ? `<div><span>Total ajusté (le montant saisi tombe entre deux tranches de frais)</span><span></span></div>` : ""}`;
}
async function createTransfer() {
  const c = calcNew(), m = $("nMsg");
  if (!c.a || c.fee == null) return say(m, ERR.out_of_range, 1);
  const sp = normPhone($("nSp").value), rp = normPhone($("nRp").value);
  if (sp.length < 11 || rp.length < 11) return say(m, ERR.bad_phone, 1);
  $("nGo").disabled = true; say(m, "Enregistrement…");
  const { data, error } = await CX.sb.rpc("create_transfer", { p_direction: dir, p_amount: c.a, p_rate: c.rate,
    p_sender_phone: sp, p_recipient_phone: rp, p_sender_name: $("nSn").value.trim() || null, p_recipient_name: $("nRn").value.trim() || null });
  $("nGo").disabled = false;
  if (error) return say(m, errMsg(error), 1);
  say(m, ""); showDone(data);
}
function messages(t) {
  const rate = t.direction === "TR" ? `1 FCFA = ${+t.rate} RWF` : `1 RWF = ${+t.rate} FCFA`;
  const toR = `Cash Express : ${t.recipient_name ? t.recipient_name + ", v" : "V"}ous avez reçu ${nf(t.amount_receive)} ${t.currency_receive}` +
    `${t.sender_name ? " de " + t.sender_name : ""}.\nCode de retrait : ${t.code}\n` +
    `Présentez ce code et une pièce d'identité à l'agence.\nSuivi : ${SITE}/#suivi`;
  const toS = `Cash Express – Reçu\nCode : ${t.code}\nSens : ${dirTxt(t.direction)}\nMontant envoyé : ${nf(t.amount_sent)} ${t.currency_sent}\n` +
    `Frais : ${nf(t.fee)} ${t.currency_sent}\nTotal payé : ${nf(+t.amount_sent + +t.fee)} ${t.currency_sent}\nTaux : ${rate}\n` +
    `Bénéficiaire : ${t.recipient_name ? t.recipient_name + " · " : ""}${fmtPhone(t.recipient_phone)}\nReçoit : ${nf(t.amount_receive)} ${t.currency_receive}\n` +
    `Date : ${when(t.created_at)}\nSuivez le retrait avec votre numéro et ce code : ${SITE}/#suivi\nMerci de votre confiance.`;
  return { toR, toS };
}
function showDone(t) {
  const { toR, toS } = messages(t);
  $("nDone").innerHTML = `<div class="done">
    <div>Transfert enregistré · ${esc(dirTxt(t.direction))}</div>
    <div class="code">${esc(t.code)}</div>
    <div><b class="num">${nf(t.amount_receive)} ${esc(t.currency_receive)}</b> pour <span class="num">${esc(fmtPhone(t.recipient_phone))}</span></div>
    <div class="acts">
     <a class="w" href="${wa(t.recipient_phone, toR)}" target="_blank" rel="noopener">1 · Code au bénéficiaire</a>
     <a class="w" href="${wa(t.sender_phone, toS)}" target="_blank" rel="noopener">2 · Reçu à l'expéditeur</a>
     <button class="o" id="nAgain">Nouveau transfert</button>
    </div></div>`;
  $("nAgain").onclick = () => { ["nAmt", "nSp", "nSn", "nRp", "nRn"].forEach(id => $(id).value = ""); $("nDone").innerHTML = ""; preview(); $("nAmt").focus(); };
  $("nDone").scrollIntoView({ behavior: "smooth", block: "center" });
}

/* ---------- payout ---------- */
function buildPay() {
  $("p-pay").innerHTML = `
  <h3>Payer un transfert</h3><p class="sub">Entrez le code que le bénéficiaire vous montre, puis vérifiez sa pièce d'identité.</p>
  <div class="fg"><div class="full"><label for="pCode">Code de retrait</label><input id="pCode" autocomplete="off" autocapitalize="characters" placeholder="CX-XXXXX" style="text-transform:uppercase;font-weight:700;letter-spacing:.08em"></div></div>
  <button id="pFind">Chercher</button>
  <p class="msg" id="pMsg"></p>
  <div id="pOut"></div>`;
  $("pFind").onclick = () => findCode($("pCode").value);
  $("pCode").onkeydown = e => { if (e.key === "Enter") findCode($("pCode").value); };
}
const cleanCode = v => { v = String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^CX/, ""); return v ? "CX-" + v : ""; };
async function findCode(v) {
  const code = cleanCode(v), m = $("pMsg"); $("pOut").innerHTML = "";
  if (code.length < 8) return say(m, "Entrez le code complet (CX- et 5 caractères).", 1);
  say(m, "Recherche…");
  const { data, error } = await CX.sb.from("transfers").select("*").eq("code", code).maybeSingle();
  if (error) return say(m, errMsg(error), 1);
  if (!data) return say(m, ERR.not_found, 1);
  say(m, ""); showPay(data);
}
function showPay(t) {
  $("pCode").value = t.code;
  const extra = t.status === "paid" ? `<dt>Retiré</dt><dd>${esc(when(t.paid_at))} · ${esc(t.paid_by)}</dd>`
    : t.status === "cancelled" ? `<dt>Annulé</dt><dd>${esc(when(t.cancelled_at))} · ${esc(t.cancelled_by || "")}</dd>` : "";
  $("pOut").innerHTML = `<div class="card2">
   <div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><b style="font:800 22px Manrope,sans-serif">${esc(t.code)}</b>${pill(t.status)}</div>
   <div style="font:800 30px/1.2 Manrope,sans-serif;margin:8px 0" class="num">${nf(t.amount_receive)} ${esc(t.currency_receive)}</div>
   <dl class="kv">
    <dt>Bénéficiaire</dt><dd>${esc(t.recipient_name || "—")} · ${esc(fmtPhone(t.recipient_phone))}</dd>
    <dt>Expéditeur</dt><dd>${esc(t.sender_name || "—")} · ${esc(fmtPhone(t.sender_phone))}</dd>
    <dt>Sens</dt><dd>${esc(dirTxt(t.direction))}</dd>
    <dt>Envoyé</dt><dd>${nf(t.amount_sent)} ${esc(t.currency_sent)} + ${nf(t.fee)} frais</dd>
    <dt>Enregistré</dt><dd>${esc(when(t.created_at))} · ${esc(t.created_by)}</dd>${extra}
   </dl>
   ${t.status === "available" ? `
   <label class="chk"><input type="checkbox" id="pId"> J'ai vérifié la pièce d'identité du bénéficiaire et le nom correspond.</label>
   <button id="pPay" style="width:100%">Marquer comme payé</button>
   ${role === "owner" ? `<button id="pCancel" class="sec" style="width:100%">Annuler ce transfert</button>` : ""}` : ""}
   <p class="msg" id="pMsg2"></p></div>`;
  if (t.status !== "available") return;
  $("pPay").onclick = async () => {
    const m = $("pMsg2"); if (!$("pId").checked) return say(m, ERR.id_required, 1);
    $("pPay").disabled = true; say(m, "Enregistrement…");
    const { data, error } = await CX.sb.rpc("mark_paid", { p_code: t.code, p_id_checked: true });
    $("pPay").disabled = false; if (error) return say(m, errMsg(error), 1);
    showPay(data); say($("pMsg2"), "Payé ✓ Remettez l'argent au bénéficiaire.");
  };
  if ($("pCancel")) $("pCancel").onclick = async () => {
    const m = $("pMsg2"), b = $("pCancel");
    if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "Confirmer l'annulation"; return say(m, "Touchez encore pour confirmer. Rendez l'argent à l'expéditeur.", 1); }
    const { data, error } = await CX.sb.rpc("cancel_transfer", { p_code: t.code, p_note: null });
    if (error) return say(m, errMsg(error), 1); showPay(data); say($("pMsg2"), "Transfert annulé.");
  };
}

/* ---------- dashboard ---------- */
function buildDash() {
  $("p-dash").innerHTML = `
  <div class="hero2" id="dHero"></div>
  <div class="qa"><button data-go="new" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>Nouveau transfert</button><button data-go="pay" type="button" class="sec"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>Payer un retrait</button></div>
  <h3>Aujourd'hui</h3>
  <div class="tiles" id="dTiles"></div>
  <h3 style="margin-top:18px">Caisse</h3>
  <div class="tiles" id="dCash"></div>
  <div id="dAdj"></div>
  <h3 style="margin-top:18px">Transferts</h3>
  <div class="fg"><input id="dQ" placeholder="Chercher : code, téléphone ou nom" autocomplete="off">
   <select id="dSt" aria-label="Statut"><option value="">Tous les statuts</option><option value="available">À payer (en attente)</option><option value="paid">Payés</option><option value="cancelled">Annulés</option></select></div>
  <div class="list" id="dList"></div>`;
  $("p-dash").querySelectorAll("[data-go]").forEach(b => b.onclick = () => tab(b.dataset.go));
  let tq; $("dQ").oninput = () => { clearTimeout(tq); tq = setTimeout(loadList, 300); };
  $("dSt").onchange = loadList;
  if (role === "owner") {
    $("dAdj").innerHTML = `<details style="margin-top:10px"><summary style="cursor:pointer;font-weight:600">Ajuster la caisse (apport ou retrait d'argent)</summary>
     <div class="fg" style="margin-top:8px"><div><label for="aC">Pays</label><select id="aC"><option value="TD">Tchad (FCFA)</option><option value="RW">Rwanda (RWF)</option></select></div>
     <div><label for="aA">Montant (+ apport, − retrait)</label><input id="aA" inputmode="text" placeholder="ex. 500000 ou -200000"></div>
     <div class="full"><label for="aN">Note</label><input id="aN" placeholder="ex. Fonds de départ"></div></div>
     <button id="aGo" class="mini">Enregistrer</button><p class="msg" id="aMsg"></p></details>`;
    $("aGo").onclick = async () => {
      const v = Number(String($("aA").value).replace(/[^\d-]/g, "")); if (!v) return say($("aMsg"), "Entrez un montant.", 1);
      const { error } = await CX.sb.rpc("add_cash", { p_country: $("aC").value, p_amount: v, p_note: $("aN").value.trim() || null });
      if (error) return say($("aMsg"), errMsg(error), 1); $("aA").value = $("aN").value = ""; say($("aMsg"), "Caisse mise à jour ✓"); loadDash();
    };
  }
}
async function loadDash() {
  const { data: d, error } = await CX.sb.rpc("dashboard");
  if (error) { $("dTiles").innerHTML = `<p class="msg err">${esc(errMsg(error))}</p>`; return; }
  const ic = p => `<i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="${p}"/></svg></i>`;
  const T = (l, v, p, c) => `<div class="tile k-${c}">${ic(p)}<span>${l}</span><b class="num">${v}</b></div>`;
  $("dTiles").innerHTML = T("Transferts", nf(d.today_count), "M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4", "navy") + T("Retirés", nf(d.today_paid), "M20 6 9 17l-5-5", "green") +
    T("Envoyé", `${nf(d.today_sent_fcfa)} <small>FCFA</small><br>${nf(d.today_sent_rwf)} <small>RWF</small>`, "M3 17l6-6 4 4 8-8M15 7h6v6", "gold") + T("Frais gagnés", `${nf(d.today_fees_fcfa)} <small>FCFA</small><br>${nf(d.today_fees_rwf)} <small>RWF</small>`, "M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6", "mar");
  const C = (l, v, u, s, f) => `<div class="tile cash"><em>${f}</em><span>${l}</span><b class="num">${v} <small>${u}</small></b><span>${s}</span></div>`;
  $("dCash").innerHTML = C("Caisse Tchad", nf(d.cash_td), "FCFA", "à avoir au Tchad", "TD") + C("Caisse Rwanda", nf(d.cash_rw), "RWF", "à avoir au Rwanda", "RW") +
    C("À payer au Rwanda", nf(d.to_pay_rw), "RWF", "pas encore retiré", "RW") + C("À payer au Tchad", nf(d.to_pay_td), "FCFA", "pas encore retiré", "TD");
  const R = CX.R || {}, nm = (me || "").split("@")[0], hr = new Date().getHours();
  $("dHero").innerHTML = `<div><small>${hr < 18 ? "Bonjour" : "Bonsoir"}, ${esc(nm)}</small><strong>Taux affiché aux clients</strong></div><div class="rt"><span>1 FCFA</span><b class="num">${R.r1 != null ? R.r1 : "…"} RWF</b><span>1 RWF = ${R.r2 != null ? R.r2 : "…"} FCFA</span></div><a href="#" id="dHeroGo">Modifier le taux →</a>`;
  $("dHeroGo").onclick = e => { e.preventDefault(); tab("rate"); };
  loadList();
}
async function loadList() {
  const q = $("dQ").value.trim().replace(/[^\p{L}\p{N} +-]/gu, "");
  let req = CX.sb.from("transfers").select("*").order("created_at", { ascending: false }).limit(50);
  if ($("dSt").value) req = req.eq("status", $("dSt").value);
  if (q) { const ph = normPhone(q), c = q.toUpperCase().replace(/^CX-?/, "");
    req = req.or(`code.ilike.%${c}%,recipient_phone.ilike.%${ph || q}%,sender_phone.ilike.%${ph || q}%,recipient_name.ilike.%${q}%,sender_name.ilike.%${q}%`); }
  const { data, error } = await req;
  if (error) { $("dList").innerHTML = `<p class="msg err" style="padding:10px">${esc(errMsg(error))}</p>`; return; }
  $("dList").innerHTML = (data || []).length ? (data || []).map(t => `<div class="row" data-c="${esc(t.code)}">
    <span class="av ${t.direction === "TR" ? "td" : "rw"}">${t.direction === "TR" ? "TD→RW" : "RW→TD"}</span>
    <span><b class="c">${esc(t.code)}</b><span class="num">${nf(t.amount_sent)} ${esc(t.currency_sent)} → ${nf(t.amount_receive)} ${esc(t.currency_receive)}</span><small>${esc(when(t.created_at))} · ${esc(t.recipient_name || fmtPhone(t.recipient_phone))}</small></span>
    ${pill(t.status)}</div>`).join("") : `<p style="padding:12px;color:var(--mute);margin:0">Aucun transfert${q ? " trouvé" : " pour l'instant"}.</p>`;
}
document.addEventListener("click", e => { const r = e.target.closest("#dList .row"); if (r) { tab("pay"); findCode(r.dataset.c); } });

/* ---------- agents (owner) ---------- */
function buildStaff() {
  $("p-staff").innerHTML = `
  <h3>Agents</h3><p class="sub">Ajoutez l'e-mail de l'agent ici, puis il crée son compte avec cet e-mail sur cette page.</p>
  <div class="fg"><div><label for="sE">E-mail</label><input id="sE" type="email" autocapitalize="off"></div>
   <div><label for="sN">Nom</label><input id="sN"></div>
   <div><label for="sR">Rôle</label><select id="sR"><option value="agent">Agent</option><option value="owner">Propriétaire</option></select></div></div>
  <button id="sGo">Ajouter</button><p class="msg" id="sMsg"></p>
  <div id="sList" style="margin-top:8px"></div>`;
  $("sGo").onclick = async () => {
    const e = $("sE").value.trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return say($("sMsg"), "E-mail invalide.", 1);
    const { error } = await CX.sb.from("staff").upsert({ email: e, name: $("sN").value.trim() || null, role: $("sR").value, active: true, added_by: me });
    if (error) return say($("sMsg"), errMsg(error), 1); $("sE").value = $("sN").value = ""; say($("sMsg"), "Ajouté ✓"); loadStaff();
  };
}
async function loadStaff() {
  const { data, error } = await CX.sb.from("staff").select("*").order("added_at");
  if (error) { $("sList").innerHTML = `<p class="msg err">${esc(errMsg(error))}</p>`; return; }
  $("sList").innerHTML = data.map(s => `<div class="srow"><b>${esc(s.name || s.email)}<small style="display:block;font-weight:400">${esc(s.email)} · ${s.role === "owner" ? "Propriétaire" : "Agent"}</small></b>
    ${pill(s.active ? "available" : "cancelled").replace("Disponible", "Actif").replace("Annulé", "Désactivé")}
    ${s.email === me ? "" : `<button class="sec mini" data-e="${esc(s.email)}" data-a="${s.active ? 0 : 1}">${s.active ? "Désactiver" : "Réactiver"}</button>`}</div>`).join("");
}
document.addEventListener("click", async e => { const b = e.target.closest("#sList button[data-e]"); if (!b) return;
  const { error } = await CX.sb.from("staff").update({ active: b.dataset.a === "1" }).eq("email", b.dataset.e);
  if (error) say($("sMsg"), errMsg(error), 1); loadStaff(); });


/* ---------- avis / testimonials (owner + agent) ---------- */
const TST = { published: ["Publié", "st-ok"], pending: ["En attente", "st-paid"], hidden: ["Masqué", "st-can"] };
function buildTem() {
  $("p-tem").innerHTML = `
  <h3>Avis clients</h3><p class="sub">Les avis envoyés sur le site apparaissent tout de suite, sauf si vous activez la validation.</p>
  <div class="srow"><b>Validation avant publication<small style="display:block;font-weight:400">Si activé, les nouveaux avis attendent votre accord.</small></b>
   <label class="tgl"><input type="checkbox" id="tMod"><span></span></label></div>
  <p class="msg" id="tSet"></p>
  <h4 style="margin:18px 0 6px">Ajouter un avis</h4>
  <div class="fg"><div><label for="tN">Nom du client</label><input id="tN" maxlength="60"></div>
   <div><label for="tC">Pays</label><select id="tC"><option value="TD">Tchad</option><option value="RW">Rwanda</option><option value="other">Autre</option></select></div>
   <div><label for="tR">Note</label><select id="tR"><option>5</option><option>4</option><option>3</option><option>2</option><option>1</option></select></div></div>
  <label for="tM">Message</label><textarea id="tM" rows="3" maxlength="400"></textarea>
  <button id="tGo" style="margin-top:8px">Ajouter</button><p class="msg" id="tMsg"></p>
  <h4 style="margin:18px 0 6px">Tous les avis <span id="tCnt"></span></h4><div id="tList"></div>`;
  $("tMod").onchange = async () => {
    const { error } = await CX.sb.from("site_settings").update({ moderate_testimonials: $("tMod").checked }).eq("id", 1);
    if (error) { $("tMod").checked = !$("tMod").checked; return say($("tSet"), errMsg(error), 1); }
    say($("tSet"), $("tMod").checked ? "Validation activée ✓" : "Publication immédiate ✓");
  };
  $("tGo").onclick = async () => {
    const n = $("tN").value.trim(), m = $("tM").value.trim();
    if (n.length < 2) return say($("tMsg"), "Nom trop court.", 1);
    if (m.length < 10) return say($("tMsg"), "Message trop court (10 caractères minimum).", 1);
    const { error } = await CX.sb.from("testimonials").insert({ name: n, country: $("tC").value, rating: +$("tR").value, message: m, status: "published", by_staff: me });
    if (error) return say($("tMsg"), errMsg(error), 1);
    $("tN").value = $("tM").value = ""; say($("tMsg"), "Avis ajouté ✓"); loadTem();
  };
}
async function loadTem() {
  const [s, t] = await Promise.all([CX.sb.from("site_settings").select("moderate_testimonials").eq("id", 1).maybeSingle(),
    CX.sb.from("testimonials").select("*").order("created_at", { ascending: false }).limit(200)]);
  if (s.data) $("tMod").checked = !!s.data.moderate_testimonials;
  if (t.error) { $("tList").innerHTML = `<p class="msg err">${esc(errMsg(t.error))}</p>`; return; }
  const pend = t.data.filter(x => x.status === "pending").length;
  $("tCnt").textContent = `(${t.data.length}${pend ? " · " + pend + " en attente" : ""})`;
  const b = document.querySelector('#tabs [data-p="tem"]'); b.classList.toggle("has", pend > 0);
  $("tList").innerHTML = t.data.length ? t.data.map(x => {
    const st = TST[x.status] || TST.hidden, d = new Date(x.created_at).toLocaleDateString("fr-FR");
    return `<div class="srow" style="align-items:flex-start;flex-wrap:wrap"><b style="flex:1 1 200px">${esc(x.name)} · <span style="color:#f5b800">${"★".repeat(x.rating)}</span>
      <small style="display:block;font-weight:400;white-space:normal">${esc(x.message)}</small>
      <small style="display:block;font-weight:400">${d}${x.by_staff ? " · ajouté par " + esc(x.by_staff) : ""}</small></b>
      <span class="pill ${st[1]}">${st[0]}</span>
      <span style="display:flex;gap:6px;flex-wrap:wrap">
       ${x.status === "published" ? `<button class="sec mini" data-i="${x.id}" data-s="hidden">Masquer</button>` : `<button class="mini" data-i="${x.id}" data-s="published">${x.status === "pending" ? "Approuver" : "Publier"}</button>`}
       <button class="sec mini" data-i="${x.id}" data-del="1">Supprimer</button></span></div>`;
  }).join("") : `<p class="sub">Aucun avis pour le moment.</p>`;
}
document.addEventListener("click", async e => {
  const b = e.target.closest("#tList button[data-i]"); if (!b) return;
  if (b.dataset.del) { if (!confirm("Supprimer cet avis définitivement ?")) return;
    const { error } = await CX.sb.from("testimonials").delete().eq("id", b.dataset.i); if (error) say($("tMsg"), errMsg(error), 1);
  } else { const { error } = await CX.sb.from("testimonials").update({ status: b.dataset.s }).eq("id", b.dataset.i); if (error) say($("tMsg"), errMsg(error), 1); }
  loadTem();
});

/* ---------- start when an agent logs in ---------- */
async function start(u) {
  const box = document.querySelector("#admin .adm");
  if (!u) { box.classList.remove("wide"); me = role = null; homed = false; return; }
  me = (u.email || "").toLowerCase(); box.classList.add("wide");
  /* first login of a session: open on the dashboard (later refreshes keep the agent's tab) */
  const { data } = await CX.sb.from("staff").select("role,active,name").eq("email", me).maybeSingle();
  role = data && data.active ? data.role : null;
  document.querySelector('#tabs [data-p="staff"]').hidden = role !== "owner";
  if (!built) { buildNew(); buildPay(); buildDash(); buildStaff(); buildTem(); built = true; } else if (role !== builtRole) buildDash();
  builtRole = role;
  /* open on the dashboard once per login, after the screens exist, and always (re)load its figures */
  if (!homed) { homed = true; tab("dash"); } else if (!$("p-dash").hidden) loadDash();
  if (!role) { $("p-new").insertAdjacentHTML("afterbegin", `<p class="msg err">${ERR.not_staff}</p>`); return; }
  if (!rt) rt = CX.sb.channel("transfers").on("postgres_changes", { event: "*", schema: "public", table: "transfers" }, () => {
    if (!$("p-dash").hidden) loadDash(); }).subscribe();
}
/* agent app header and tab icons */
(function () {
  if (!document.body.classList.contains("agent")) return;
  const adm = document.querySelector("#admin .adm");
  const h = document.createElement("div"); h.className = "ah";
  h.innerHTML = `<span class="lg"><svg viewBox="0 0 24 24" fill="none" stroke="#0b1638" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4"/></svg></span><div><b>Cash Express</b><small>Espace agent</small></div><div class="me"><span id="ahWho"></span><a href="#admin" id="ahOut">Quitter</a></div>`;
  adm.parentNode.insertBefore(h, adm);
  const I = { new: "M12 5v14M5 12h14", pay: "M20 6 9 17l-5-5", dash: "M4 20V10M10 20V4M16 20v-8M22 20H2", rate: "M3 17l6-6 4 4 8-8M15 7h6v6", tem: "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z", staff: "M16 11a4 4 0 1 0-8 0M4 20a8 8 0 0 1 16 0" };
  document.querySelectorAll("#tabs button[data-p]").forEach(b => { const d = I[b.dataset.p]; if (d) b.insertAdjacentHTML("afterbegin", `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`); });
  $("ahOut").onclick = e => { e.preventDefault(); $("logout").click(); };
  document.addEventListener("cx-auth", e => { const u = e.detail; h.querySelector(".me").style.display = u ? "flex" : "none"; $("ahWho").textContent = u ? u.email : ""; });
  h.querySelector(".me").style.display = "none";
})();
document.addEventListener("cx-auth", e => start(e.detail).catch(() => {}));
if (CX.ses && CX.ses.user) start(CX.ses.user).catch(() => {});
})();
