/* Morkity client onboarding, SIMULATION MODE.
   Without ?invite=… : the AI COO's tool to create a one-time, expiring invite link for a won deal.
   With ?invite=…    : the client creates their account and completes the onboarding intake.
   Everything is stored in this browser only. Nothing is emailed and no real account is created;
   passwords are checked for length and never stored. */
(function () {
  var KEY = 'morkity-sim-onboarding';
  var DAYS_VALID = 7;
  function $(id) { return document.getElementById(id); }
  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || { invites: [], jobs: [] }; } catch (e) { return { invites: [], jobs: [] }; } }
  function save(db) { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { /* private mode */ } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function token() { var b = new Uint8Array(16); crypto.getRandomValues(b); return Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  function fmt(iso) { return new Date(iso).toLocaleString(undefined, { timeZone: 'America/Chicago', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' Central Time'; }
  function linkFor(t) { return location.origin + location.pathname + '?invite=' + t; }

  var inviteToken = new URLSearchParams(location.search).get('invite');

  /* ---------- COO: create invite ---------- */
  function cooMode() {
    $('mode-coo').hidden = false;
    var f = $('invite-form');
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var err = $('invite-error'), deal = f.deal_id.value.trim().toUpperCase(), email = f.email.value.trim().toLowerCase();
      var missing = ['deal_id', 'name', 'email', 'business'].filter(function (k) { return !f[k].value.trim(); });
      err.hidden = true;
      if (missing.length || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { err.textContent = 'Fill in every field marked * with a valid email.'; err.hidden = false; return; }
      // Sprint has an approved 50% deposit requirement (DEC-0008): no invite until the CFO verifies it.
      if (f.offer.value === 'OFFER-001' && !f.deposit_ok.checked) {
        err.textContent = 'The Sprint needs a verified 50% deposit before onboarding. Ask the CFO to verify the payment first.'; err.hidden = false; return;
      }
      var db = load(), now = new Date();
      // Replay-safe: one live invite per deal. Creating it again returns the same link.
      var existing = db.invites.find(function (i) { return i.deal_id === deal && i.status === 'pending' && new Date(i.expires_at) > now; });
      var inv = existing;
      if (!inv) {
        inv = { invite_id: 'INV-' + String(db.invites.length + 1).padStart(4, '0'), token: token(), deal_id: deal, offer_id: f.offer.value,
          client_name: f.name.value.trim(), client_email: email, business_name: f.business.value.trim(),
          deposit_verified: f.deposit_ok.checked, created_at: now.toISOString(),
          expires_at: new Date(now.getTime() + DAYS_VALID * 864e5).toISOString(), status: 'pending', mode: 'simulation' };
        db.invites.push(inv); save(db);
      }
      var link = linkFor(inv.token);
      $('invite-result').hidden = false;
      $('invite-result').innerHTML = '<h2>' + (existing ? 'An invite already exists for this deal' : 'Invite created') + '</h2>' +
        '<p>' + (existing ? 'No second invite was made. ' : '') + 'Link for ' + esc(inv.client_name) + ', valid until ' + fmt(inv.expires_at) + ':</p>' +
        '<p><a href="' + esc(link) + '">' + esc(link) + '</a></p>' +
        '<p><button class="btn light" type="button" id="open-as-client">Open it as the client (test)</button></p>' +
        '<h3>Email draft (not sent)</h3><pre>Subject: Welcome to Morkity: set up your account\n\nHi ' + esc(inv.client_name.split(' ')[0]) +
        ',\n\nThank you for choosing Morkity. Please use this private link to create your account and answer a few onboarding questions. It takes about 10 minutes:\n\n' +
        esc(link) + '\n\nThe link works until ' + fmt(inv.expires_at) + '. Once we have your answers and brand files, we will book your kickoff call.\n\nThe Morkity team</pre>' +
        '<p class="form-note">Sending this email needs your permission for live customer messaging.</p>';
      $('open-as-client').addEventListener('click', function () {
        $('mode-coo').hidden = true; clientMode(load().invites.find(function (x) { return x.token === inv.token; })); scrollTo(0, 0);
      });
      renderList();
    });
    $('inv-sample').addEventListener('click', function () {
      f.deal_id.value = 'DEAL-SIM-0001'; f.offer.value = 'OFFER-001'; f.name.value = 'Jamie Rivera';
      f.email.value = 'jamie@brightpathcleaning.example'; f.business.value = 'BrightPath Home Cleaning'; f.deposit_ok.checked = true;
    });
    $('onb-download').addEventListener('click', function () {
      var blob = new Blob([JSON.stringify(load(), null, 2)], { type: 'application/json' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'morkity-simulated-onboarding.json'; a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    });
    renderList();
  }

  function renderList() {
    var db = load(), now = new Date();
    $('invite-list').innerHTML = db.invites.length ? db.invites.map(function (i) {
      var st = i.status === 'pending' && new Date(i.expires_at) < now ? 'expired' : i.status;
      var job = db.jobs.find(function (j) { return j.invite_id === i.invite_id; });
      return '<li><strong>' + i.invite_id + '</strong> · ' + esc(i.deal_id) + ' · ' + esc(i.business_name) + ' · ' + st.replace('_', ' ') +
        (st === 'pending' ? ' · <a href="' + esc(linkFor(i.token)) + '">open link</a>' : '') + (job ? ' · ' + job.job_id : '') + '</li>';
    }).join('') : '<li class="form-note">No invites yet.</li>';
  }

  /* ---------- Client: account + onboarding ---------- */
  function clientMode(inv) {
    $('mode-client').hidden = false;
    $('inv-expiry').textContent = fmt(inv.expires_at);
    $('acc_email').value = inv.client_email;
    $('acc_name').value = inv.client_name;
    if (inv.status === 'account_created') showStep(2);

    $('account-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var err = $('account-error'), pw = $('acc_pw').value, msg = '';
      if (!$('acc_name').value.trim()) msg = 'Enter your name.';
      else if (pw.length < 10) msg = 'Use a password of at least 10 characters.';
      else if (pw !== $('acc_pw2').value) msg = 'The two passwords do not match.';
      else if (!$('acc_terms').checked) msg = 'Please accept the terms and privacy policy.';
      err.textContent = msg; err.hidden = !msg;
      if (msg) return;
      var db = load(), i = db.invites.find(function (x) { return x.token === inv.token; });
      if (i.status === 'pending') {
        i.status = 'account_created';
        i.account = { name: $('acc_name').value.trim(), email: i.client_email, created_at: new Date().toISOString(), password: 'not stored (simulation)' };
        save(db);
      }
      $('acc_pw').value = $('acc_pw2').value = '';
      showStep(2);
    });

    var of = $('onboard-form');
    of.addEventListener('submit', function (e) {
      e.preventDefault();
      var bad = null;
      of.querySelectorAll('[required]').forEach(function (el) {
        var b = !el.value.trim() || (el.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(el.value.trim()));
        el.setAttribute('aria-invalid', b ? 'true' : 'false'); if (b && !bad) bad = el;
      });
      $('onboard-error').hidden = !bad;
      if (bad) { bad.focus(); return; }
      var db = load(), i = db.invites.find(function (x) { return x.token === inv.token; });
      var job = db.jobs.find(function (j) { return j.invite_id === i.invite_id; });
      if (!job) {   // replay-safe: a second submit never creates a second job
        var fd = new FormData(of), answers = {};
        fd.forEach(function (v, k) {
          if (k === 'files') { if (v && v.name) (answers.files = answers.files || []).push(v.name); return; }
          if (k === 'platforms') { (answers.platforms = answers.platforms || []).push(v); return; }
          answers[k] = typeof v === 'string' ? v.trim() : v;
        });
        var now = new Date().toISOString();
        job = { job_id: 'JOB-' + String(db.jobs.length + 1).padStart(4, '0'), deal_id: i.deal_id, invite_id: i.invite_id, offer_id: i.offer_id,
          client: { name: i.account.name, email: i.client_email, business: i.business_name }, status: 'onboarding_submitted',
          submitted_at: now, onboarding: answers, mode: 'simulation',
          coo_checklist: [
            { item: 'Review answers against the agreed scope', status: 'open' },
            { item: 'Send access instructions for: ' + ((answers.platforms || []).join(', ') || 'none listed'), status: 'open' },
            { item: 'Confirm brand files received', status: (answers.files || answers.asset_link) ? 'check' : 'missing' },
            { item: 'Book kickoff call; day 1 of 30 starts when assets are in', status: 'open' },
            { item: 'Pass billing contact to the CFO', status: answers.billing_email ? 'open' : 'missing' },
            { item: 'Request client copy from the CMO after kickoff', status: 'open' }
          ] };
        db.jobs.push(job); i.status = 'completed'; i.completed_at = now; save(db);
      }
      showStep(3, job);
    });

    $('onb-sample').addEventListener('click', function () {
      var s = { legal_name: 'BrightPath Home Cleaning LLC', website: 'brightpathcleaning.example', phone: '(512) 555-0142', service_area: 'Austin, Texas and nearby suburbs',
        services_offered: 'Recurring home cleaning, deep cleans, move-out cleans.', hours: 'Mon to Sat 8am to 6pm',
        success: '20 new quote requests a month from our website and Facebook.', ideal_customer: 'Busy families and professionals in Austin who want a reliable weekly cleaner.',
        priority_offer: 'First deep clean', competitors: 'Sparkle Maids, Austin Fresh Cleaning', brand_colors: 'Teal and white', voice: 'Friendly and casual',
        avoid: 'No "eco-friendly" claims (not certified)', asset_link: 'https://drive.example/brightpath-brand', data_sources: 'Facebook insights, booking spreadsheet',
        approver_name: 'Jamie Rivera', approver_email: 'jamie@brightpathcleaning.example', billing_name: 'Jamie Rivera', billing_email: 'billing@brightpathcleaning.example',
        kickoff_times: 'Tue or Thu mornings, Central Time' };
      Object.keys(s).forEach(function (k) { of.elements[k].value = s[k]; });
      of.querySelectorAll('input[name=platforms]').forEach(function (c) { c.checked = ['facebook', 'instagram', 'google_business'].indexOf(c.value) !== -1; });
    });
  }

  function showStep(n, job) {
    $('account-form').hidden = n !== 1; $('onboard-form').hidden = n !== 2;
    ['sb-1', 'sb-2', 'sb-3'].forEach(function (id, k) { $(id).className = k + 1 < n ? 'done' : (k + 1 === n ? 'on' : ''); });
    if (n === 3) {
      var d = $('onboard-done'); d.hidden = false;
      d.innerHTML = '<h2>Thank you, you are all set</h2><p>We have your answers. Your Morkity team will review them and send times for your kickoff call within one business day.</p>' +
        '<h3>Simulation: record the AI COO receives</h3><pre>' + esc(JSON.stringify(job, null, 2)) + '</pre>';
      d.scrollIntoView({ behavior: 'smooth' });
    }
  }

  if (!inviteToken) return cooMode();
  var db = load(), inv = db.invites.find(function (x) { return x.token === inviteToken; });
  var reason = !inv ? 'We could not find this invite. It may have been mistyped, or it was created on another device (in simulation, invites only exist in the browser that made them).'
    : inv.status === 'completed' ? 'Onboarding for this link is already complete. Sign in to your client portal instead.'
    : new Date(inv.expires_at) < new Date() ? 'This invite expired on ' + fmt(inv.expires_at) + '.' : '';
  if (reason) { $('mode-bad').hidden = false; $('bad-reason').textContent = reason; if (inv && inv.status === 'completed') $('mode-bad').querySelector('p:last-child').innerHTML = '<a class="btn" href="login.html">Go to Client Login</a>'; return; }
  clientMode(inv);
})();
