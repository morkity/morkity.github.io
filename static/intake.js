/* Morkity client intake form, SIMULATION MODE.
   Submitting builds a lead record for the AI CRO and stores it in this browser only.
   Nothing is sent to any server, inbox or person. */
(function () {
  var form = document.getElementById('intake-form');
  if (!form) return;

  var STORE_KEY = 'morkity-sim-leads';
  var SOURCE_ID = 'SRC-001';             // Website inquiry form (business profile, section 4)
  var OFFER_ID = 'OFFER-001';            // 30-Day Content & Lead Generation Sprint
  var SPRINT_LAUNCH_PRICE = 975;         // USD, DEC-0009. Used only to check budget fit, never shown.
  var SERVED = ['US', 'CA', 'UK', 'EU', 'EUROPE_OTHER'];  // DEC-0006

  // Campaign attribution: ?cmp=CMP-2026-001 (or utm_campaign) on the link the visitor used.
  var params = new URLSearchParams(location.search);
  var cmp = (params.get('cmp') || params.get('utm_campaign') || '').trim().toUpperCase();
  document.getElementById('campaign_id').value = /^CMP-[A-Z0-9-]{1,40}$/.test(cmp) ? cmp : 'CMP-UNATTRIBUTED';

  // One submission id per page load, so a double click or a resubmit is one event.
  var submissionId = 'SUB-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);

  function load() { try { return JSON.parse(localStorage.getItem(STORE_KEY)) || []; } catch (e) { return []; } }
  function save(list) { try { localStorage.setItem(STORE_KEY, JSON.stringify(list)); } catch (e) { /* private mode */ } }

  // Show the virtual assistant questions only when that service is ticked.
  var vaBlock = document.getElementById('va-block');
  form.addEventListener('change', function () {
    vaBlock.hidden = !form.querySelector('input[name=services][value=virtual_assistant]').checked;
  });

  function values() {
    var fd = new FormData(form), v = {};
    fd.forEach(function (val, key) {
      if (key === 'services' || key === 'current_marketing') (v[key] = v[key] || []).push(val);
      else v[key] = typeof val === 'string' ? val.trim() : val;
    });
    v.services = v.services || []; v.current_marketing = v.current_marketing || [];
    v.consent = form.consent.checked;
    return v;
  }

  function validate(v) {
    var ok = true, first = null;
    form.querySelectorAll('[required]').forEach(function (el) {
      if (el.type === 'radio' || el.type === 'checkbox') return;
      var bad = !el.value.trim() || (el.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(el.value.trim()));
      el.setAttribute('aria-invalid', bad ? 'true' : 'false');
      if (bad) { ok = false; first = first || el; }
    });
    var svcErr = document.getElementById('services-error'); svcErr.hidden = v.services.length > 0;
    if (!v.services.length) { ok = false; first = first || form.querySelector('input[name=services]'); }
    var conErr = document.getElementById('consent-error'); conErr.hidden = v.consent;
    if (!v.consent) { ok = false; first = first || form.consent; }
    if (first) first.focus();
    return ok;
  }

  // Qualification against the business profile's criteria. The CRO makes the final call.
  function qualify(v) {
    var checks = [], flags = [];
    var dm = v.role === 'owner' || v.role === 'manager';
    checks.push({ rule: 'Decision maker on the inquiry', pass: dm, note: dm ? '' : 'Ask who approves marketing spend' });
    var geo = SERVED.indexOf(v.country) !== -1;
    checks.push({ rule: 'Based in a market we serve (US, Canada, Europe)', pass: geo, note: geo ? '' : 'Outside current markets: owner to decide' });
    var soon = v.timeline !== 'exploring';
    checks.push({ rule: 'Wants to start within 3 months', pass: soon, note: soon ? '' : 'Just exploring: nurture, no hard sell' });
    var wantsMarketing = v.services.some(function (s) { return s !== 'virtual_assistant'; });
    var budgetOk = v.budget !== 'under_500';
    if (wantsMarketing) {
      checks.push({ rule: 'Budget fits the Sprint launch price', pass: budgetOk,
        note: v.budget === 'discuss' ? 'Budget not stated: confirm on the call' : (budgetOk ? '' : 'Stated budget is below the Sprint price') });
    }
    if (v.services.indexOf('virtual_assistant') !== -1) flags.push('VA interest: quote only the owner-approved VA prices.');
    if (v.budget === 'discuss') flags.push('Budget not stated.');
    if (v.industry === 'Health, wellness or beauty') flags.push('Check for regulated claims before writing any copy.');
    var failed = checks.filter(function (c) { return !c.pass; });
    var status = failed.length === 0 ? 'qualified' : (!soon && failed.length === 1 ? 'nurture' : 'needs_review');
    return { status: status, checks: checks, flags: flags };
  }

  function dayPlus(base, days) { var d = new Date(base); d.setUTCDate(d.getUTCDate() + days); return d.toISOString(); }

  function buildLead(v, list) {
    var now = new Date().toISOString();
    var seq = String(list.length + 1).padStart(4, '0');
    var q = qualify(v);
    var lead = {
      lead_id: 'LEAD-' + now.slice(0, 10).replace(/-/g, '') + '-' + seq,
      event_id: submissionId,
      mode: 'simulation',
      created_at: now,
      updated_at: now,
      source_id: SOURCE_ID,
      campaign_id: v.campaign_id,
      offer_id: v.services.indexOf('sprint') !== -1 ? OFFER_ID : null,
      status: 'new',
      qualification: q,
      contact: { name: v.full_name, email: v.email.toLowerCase(), phone: v.phone || null, role: v.role, reply_preference: v.contact_pref, timezone: v.timezone || null },
      business: { name: v.business_name, website: v.website || null, industry: v.industry, team_size: v.team_size, country: v.country, region: v.region || null },
      needs: { services: v.services, main_goal: v.main_goal, timeline: v.timeline, current_marketing: v.current_marketing,
        va_tasks: v.va_tasks || null, va_hours: v.va_hours || null, details: v.details || null },
      budget: v.budget,
      heard_from: v.heard_from || null,
      consent_to_contact: v.consent,
      opted_out: false,
      follow_up: {
        first_reply: { target: 'within 2 minutes', status: 'draft_logged_not_sent' },
        cadence_days: [1, 3, 7],
        scheduled: [1, 3, 7].map(function (d) { return { day: d, due_at: dayPlus(now, d), status: 'scheduled_simulation' }; }),
        stop_when: ['replied', 'booked', 'declined', 'opted_out', 'bought']
      }
    };
    return lead;
  }

  function render(lead, note) {
    var q = lead.qualification;
    var badge = { qualified: 'st-approved', needs_review: 'st-waiting', nurture: 'st-queued' }[q.status];
    var html = '<p>' + note + '</p><p><strong>' + lead.lead_id + '</strong> · campaign <code>' + lead.campaign_id +
      '</code> · <span class="badge ' + badge + '">' + q.status.replace('_', ' ') + '</span></p><ul class="qual-list">';
    q.checks.forEach(function (c) { html += '<li>' + (c.pass ? '✓ ' : '✗ ') + c.rule + (c.note ? ': ' + c.note : '') + '</li>'; });
    q.flags.forEach(function (f) { html += '<li>! ' + f + '</li>'; });
    document.getElementById('sim-summary').innerHTML = html + '</ul>';
    document.getElementById('sim-record').textContent = JSON.stringify(lead, null, 2);
    var steps = [
      'Reply to ' + lead.contact.name + ' by ' + lead.contact.reply_preference + ' within 2 minutes (drafted and logged; sending needs owner permission).',
      q.status === 'qualified' ? 'Offer discovery call times from confirmed availability (US business hours, Chicago).' :
        q.status === 'nurture' ? 'Send helpful content, check back later; no call push.' : 'Resolve the open checks above before offering a call.',
      'Follow up on days 1, 3 and 7 if there is no answer. Stop when they reply, book, decline, opt out or buy.'
    ];
    document.getElementById('sim-steps').innerHTML = steps.map(function (s) { return '<li>' + s + '</li>'; }).join('');
    var panel = document.getElementById('sim-panel'); panel.hidden = false; panel.scrollIntoView({ behavior: 'smooth' });
  }

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function renderList() {
    var list = load();
    document.getElementById('sim-count').textContent = list.length;
    document.getElementById('sim-list').innerHTML = list.length ? list.map(function (l) {
      return '<li><strong>' + l.lead_id + '</strong> · ' + esc(l.business.name) + ' · ' + esc(l.contact.email) + ' · ' + l.qualification.status.replace('_', ' ') + ' · ' + l.campaign_id + '</li>';
    }).join('') : '<li class="form-note">No test leads yet.</li>';
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (form.company_url.value) return;               // bot filled the hidden field
    var v = values();
    if (!validate(v)) return;
    var list = load(), note;
    var sameEvent = list.find(function (l) { return l.event_id === submissionId; });
    var sameEmail = list.find(function (l) { return l.contact.email === v.email.toLowerCase(); });
    if (sameEvent) {
      note = 'This submission was already recorded. No duplicate lead or follow-ups were created.';
      render(sameEvent, note); return;
    }
    if (sameEmail) {
      // Same person writing again: update their lead, keep its follow-up schedule, create nothing new.
      var fresh = buildLead(v, list);
      sameEmail.updated_at = fresh.created_at;
      sameEmail.event_id = submissionId;
      ['campaign_id', 'contact', 'business', 'needs', 'budget', 'qualification', 'offer_id', 'heard_from'].forEach(function (k) { sameEmail[k] = fresh[k]; });
      (sameEmail.history = sameEmail.history || []).push({ at: fresh.created_at, event: 'resubmitted', event_id: submissionId });
      save(list); renderList();
      note = 'This email already has a lead, so the existing record was updated. No second lead or extra follow-ups were created.';
      render(sameEmail, note); return;
    }
    var lead = buildLead(v, list);
    list.push(lead); save(list); renderList();
    render(lead, 'Thanks! In live mode the visitor would see a thank-you message here. In simulation, this is the record the AI CRO receives.');
  });

  document.getElementById('fill-sample').addEventListener('click', function () {
    // Fictional test lead. Not a real person or business.
    var s = { full_name: 'Jamie Rivera', email: 'jamie@brightpathcleaning.example', phone: '(512) 555-0142', role: 'owner',
      business_name: 'BrightPath Home Cleaning', website: 'brightpathcleaning.example', industry: 'Home services or trades',
      team_size: '2 to 10', country: 'US', region: 'Austin, Texas', main_goal: 'more_leads', timeline: '30_days', budget: '1000_2500',
      heard_from: 'Facebook', details: 'Most jobs come from referrals. We post on Facebook now and then but get few inquiries from it.' };
    Object.keys(s).forEach(function (k) { form.elements[k].value = s[k]; });
    form.querySelectorAll('input[name=services], input[name=current_marketing]').forEach(function (c) {
      c.checked = c.value === 'sprint' || c.value === 'social' || c.value === 'google_profile';
    });
    form.consent.checked = true;
    form.dispatchEvent(new Event('change'));
  });

  document.getElementById('sim-download').addEventListener('click', function () {
    var blob = new Blob([JSON.stringify(load(), null, 2)], { type: 'application/json' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'morkity-simulated-leads.json'; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });

  document.getElementById('sim-clear-form').addEventListener('submit', function (e) {
    if (this.dataset.confirmed !== '1') return;       // app.js asks first
    e.preventDefault(); this.dataset.confirmed = '';
    save([]); renderList(); document.getElementById('sim-panel').hidden = true;
  });

  renderList();
})();
