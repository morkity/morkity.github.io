/* Morkity UI behaviour: navigation, confirmations, loading states, responsive tables, time zones. */
(function () {
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
  };

  // Legacy and menu toggles: [data-toggle="id"] opens/closes an element.
  document.querySelectorAll('[data-toggle]').forEach(function (b) {
    b.addEventListener('click', function () {
      var el = document.getElementById(b.dataset.toggle);
      if (!el) return;
      var open = el.classList.toggle('open');
      b.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  });

  // Close open drawers and menus with Escape or a click outside them.
  function closeAll(except) {
    document.querySelectorAll('.app-nav.open, .account-menu.open').forEach(function (el) {
      if (el === except) return;
      el.classList.remove('open');
      document.querySelectorAll('[data-toggle="' + el.id + '"]').forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
    });
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeAll(); });
  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-toggle]')) return;
    var inside = e.target.closest('.app-nav, .account-menu');
    closeAll(inside);
  });

  // Admin sidebar: collapse to icons, and collapsible groups (state remembered).
  var shell = document.querySelector('.app-shell');
  if (shell && store.get('nav-collapsed') === '1') shell.classList.add('nav-collapsed');
  var collapse = document.querySelector('[data-collapse-nav]');
  if (collapse && shell) collapse.addEventListener('click', function () {
    var c = shell.classList.toggle('nav-collapsed');
    store.set('nav-collapsed', c ? '1' : '0');
    collapse.setAttribute('aria-expanded', c ? 'false' : 'true');
  });
  document.querySelectorAll('.nav-group').forEach(function (g) {
    var key = 'nav-group-' + g.dataset.group, btn = g.querySelector('.nav-group-toggle');
    if (store.get(key) === 'closed' && !g.querySelector('[aria-current="page"]')) g.classList.add('closed');
    btn.setAttribute('aria-expanded', g.classList.contains('closed') ? 'false' : 'true');
    btn.addEventListener('click', function () {
      var closed = g.classList.toggle('closed');
      btn.setAttribute('aria-expanded', closed ? 'false' : 'true');
      store.set(key, closed ? 'closed' : 'open');
    });
  });

  // Confirmation dialogs: <form data-confirm="Message"> asks before submitting.
  var dlg = document.getElementById('confirm-dialog');
  document.querySelectorAll('form[data-confirm]').forEach(function (f) {
    f.addEventListener('submit', function (e) {
      if (f.dataset.confirmed === '1' || !dlg || !dlg.showModal) return;
      e.preventDefault();
      document.getElementById('confirm-text').textContent = f.dataset.confirm;
      document.getElementById('confirm-ok').textContent = f.dataset.confirmLabel || 'Confirm';
      dlg.returnValue = '';
      dlg.showModal();
      dlg.addEventListener('close', function onClose() {
        dlg.removeEventListener('close', onClose);
        if (dlg.returnValue === 'ok') { f.dataset.confirmed = '1'; f.requestSubmit ? f.requestSubmit() : f.submit(); }
      });
    });
  });

  // Loading state: the submit button says "Working…" and cannot be pressed twice.
  document.querySelectorAll('form').forEach(function (f) {
    f.addEventListener('submit', function (e) {
      if (e.defaultPrevented || (f.method || '').toLowerCase() !== 'post') return;
      var b = e.submitter || f.querySelector('button[type=submit], button:not([type])');
      if (b && !b.disabled) {
        b.dataset.label = b.textContent;
        setTimeout(function () { b.disabled = true; b.textContent = 'Working…'; b.setAttribute('aria-busy', 'true'); }, 0);
      }
    });
  });

  // Responsive tables: label each cell with its column header for the stacked mobile layout.
  document.querySelectorAll('table.rtable').forEach(function (t) {
    var heads = Array.prototype.map.call(t.querySelectorAll('thead th, tr:first-child th'), function (th) { return th.textContent.trim(); });
    t.querySelectorAll('tbody tr, tr').forEach(function (tr) {
      Array.prototype.forEach.call(tr.children, function (td, i) { if (td.tagName === 'TD' && heads[i]) td.setAttribute('data-label', heads[i]); });
    });
  });

  // Times: <time data-utc="2026-12-23T10:00:00" data-tz="America/New_York"> shows the time in that zone.
  document.querySelectorAll('time[data-utc]').forEach(function (el) {
    var tz = el.dataset.tz || Intl.DateTimeFormat().resolvedOptions().timeZone;
    try {
      var d = new Date(el.dataset.utc.replace(' ', 'T') + 'Z');
      el.textContent = d.toLocaleString(undefined, { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' (' + tz.replace('_', ' ') + ')';
      el.title = el.dataset.utc + ' UTC';
    } catch (e) { /* unknown zone: keep the UTC text */ }
  });

  // Fill hidden timezone fields with the visitor's own zone.
  document.querySelectorAll('input[data-fill-timezone]').forEach(function (i) {
    if (!i.value) i.value = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  });

  // Tabs: role=tablist with buttons controlling panels (keyboard arrows supported).
  document.querySelectorAll('[role=tablist]').forEach(function (list) {
    var tabs = list.querySelectorAll('[role=tab]');
    function select(t) {
      tabs.forEach(function (x) {
        var on = x === t;
        x.setAttribute('aria-selected', on ? 'true' : 'false'); x.tabIndex = on ? 0 : -1;
        var p = document.getElementById(x.getAttribute('aria-controls')); if (p) p.hidden = !on;
      });
      if (t.dataset.hash) history.replaceState(null, '', '#' + t.dataset.hash);
    }
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { select(t); });
      t.addEventListener('keydown', function (e) {
        var j = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : null;
        if (j === null) return; e.preventDefault();
        var n = tabs[(j + tabs.length) % tabs.length]; n.focus(); select(n);
      });
    });
    var want = location.hash.slice(1), hit = want && list.querySelector('[data-hash="' + want + '"]');
    select(hit || list.querySelector('[aria-selected=true]') || tabs[0]);
  });

  // Offline / disconnected state.
  var off = document.querySelector('.offline-banner');
  function net() { if (off) off.hidden = navigator.onLine !== false; }
  window.addEventListener('online', net); window.addEventListener('offline', net); net();
})();
