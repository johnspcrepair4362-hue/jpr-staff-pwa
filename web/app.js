/*
 * JPR Staff. Same flow as the Apps Script staff page, talking to doPost in Api.gs.
 * The session token from staffLogin is kept in localStorage. The PIN is not stored.
 *
 * Cross-origin calls use Content-Type text/plain so the browser does not preflight.
 * Apps Script answers with a redirect to script.googleusercontent.com; fetch follows it.
 */
(function () {
  'use strict';

  var TOKEN_KEY = 'jprStaffToken';
  var USER_KEY = 'jprStaffUser';
  var NAME_KEY = 'jprUser';

  var token = null, user = '', DATA = { customers: [], services: [], techs: [], today: '' };
  var lastPin = '', forcedChange = false;
  var addingNew = false, selected = null;
  var pending = { duplicate: false, conflict: false };
  var busyNow = false;

  function $(id) { return document.getElementById(id); }
  function msg(id, text) { var e = $(id); e.textContent = text || ''; e.style.display = text ? 'block' : 'none'; }
  function hide(id, on) { $(id).classList.toggle('hidden', !!on); }
  function view(name) {
    var el = document.activeElement;
    if (el && el !== document.body && el.blur) el.blur();
    hide('sLogin', name !== 'login');
    hide('sChange', name !== 'change');
    hide('sMain', name !== 'main');
  }
  function failText(e) { return ((e && e.message) ? e.message : String(e)).replace(/^Error:\s*/, ''); }

  function apiUrl() {
    try {
      var host = location.hostname;
      if (host === 'localhost' || host === '127.0.0.1') {
        var q = new URLSearchParams(location.search).get('api') || '';
        if (/^http:\/\/(127\.0\.0\.1|localhost):\d+\/exec$/.test(q)) return q;
      }
    } catch (e) {}
    return window.JPR_API_URL;
  }

  function callApi(action, args) {
    return fetch(apiUrl(), {
      method: 'POST',
      mode: 'cors',
      credentials: 'omit',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: action, args: args || [] })
    }).then(function (res) {
      return res.text().then(function (text) {
        var data;
        try { data = JSON.parse(text); }
        catch (e) {
          throw new Error('The staff service returned a page instead of data. Deploy Api.gs as a new version of the same web app.');
        }
        if (!data || typeof data !== 'object') throw new Error('Unexpected response from the staff service.');
        if (data.ok === false) throw new Error(data.error || 'Request failed.');
        if (data.ok !== true || !Object.prototype.hasOwnProperty.call(data, 'result')) {
          throw new Error('Unexpected response from the staff service.');
        }
        return data.result;
      });
    }, function () {
      throw new Error('Could not reach the staff service. Check your connection and try again.');
    });
  }

  function run(fn, args, ok, fail) {
    callApi(fn, args).then(ok).catch(function (e) {
      var m = failText(e);
      if (/session expired/i.test(m)) { toLogin(m); return; }
      if (fail) fail(m);
    });
  }

  function readStore(key) {
    try { return window.localStorage.getItem(key) || ''; } catch (e) { return ''; }
  }
  function writeStore(key, value) {
    try { window.localStorage.setItem(key, value); } catch (e) {}
  }
  function dropStore(key) {
    try { window.localStorage.removeItem(key); } catch (e) {}
  }

  function saveSession(tok, who) {
    token = tok;
    user = who;
    writeStore(TOKEN_KEY, tok);
    writeStore(USER_KEY, who);
    writeStore(NAME_KEY, who);
    $('who').textContent = 'Signed in: ' + who;
  }

  function clearSession() {
    token = null;
    user = '';
    lastPin = '';
    dropStore(TOKEN_KEY);
    dropStore(USER_KEY);
    $('who').textContent = '';
  }

  function toLogin(note) {
    clearSession();
    $('pin').value = '';
    view('login');
    msg('loginErr', note || '');
  }

  try {
    var savedName = readStore(NAME_KEY);
    if (savedName === 'John' || savedName === 'Ethan') $('userSel').value = savedName;
  } catch (e) {}

  $('pin').addEventListener('keydown', function (e) { if (e.key === 'Enter') doLogin(); });
  $('loginBtn').addEventListener('click', doLogin);

  function doLogin() {
    if (busyNow) return;
    msg('loginErr', '');
    var u = $('userSel').value, p = $('pin').value;
    if (!/^\d{4,6}$/.test(p)) { msg('loginErr', 'Enter your 4 to 6 digit PIN.'); return; }
    busyNow = true; $('loginBtn').disabled = true;
    run('staffLogin', [u, p], function (r) {
      busyNow = false; $('loginBtn').disabled = false;
      if (!r || !r.ok) { msg('loginErr', (r && r.message) || 'Login failed.'); $('pin').value = ''; return; }
      saveSession(r.token, r.user);
      lastPin = p;
      $('pin').value = '';
      if (r.mustChange) showChange(true); else enterMain();
    }, function (m) { busyNow = false; $('loginBtn').disabled = false; msg('loginErr', m); });
  }

  $('logoutLink').addEventListener('click', function () {
    var t = token;
    toLogin('');
    if (t) callApi('staffLogout', [t]).catch(function () {});
  });

  function showChange(forced) {
    forcedChange = forced;
    ['curPin', 'newPin', 'newPin2'].forEach(function (id) { $(id).value = ''; });
    msg('chErr', '');
    $('chTitle').textContent = forced ? 'Choose your own PIN' : 'Change my PIN';
    $('chIntro').textContent = forced ? 'You logged in with a temporary PIN. Pick a new 4 to 6 digit PIN to continue.' : '';
    hide('curWrap', forced && !!lastPin);
    hide('chCancel', forced);
    view('change');
  }
  $('chLink').addEventListener('click', function () { showChange(false); });
  $('chCancel').addEventListener('click', function () { view('main'); });
  $('chBtn').addEventListener('click', function () {
    if (busyNow) return;
    msg('chErr', '');
    var cur = (forcedChange && lastPin) ? lastPin : $('curPin').value;
    var n1 = $('newPin').value, n2 = $('newPin2').value;
    if (!/^\d{4,6}$/.test(cur)) { msg('chErr', 'Enter your current PIN.'); return; }
    if (!/^\d{4,6}$/.test(n1)) { msg('chErr', 'The new PIN must be 4 to 6 digits (numbers only).'); return; }
    if (n1 !== n2) { msg('chErr', 'The two new PINs do not match.'); return; }
    busyNow = true; $('chBtn').disabled = true;
    run('staffChangePin', [token, cur, n1], function (r) {
      busyNow = false; $('chBtn').disabled = false;
      if (!r || !r.ok) { msg('chErr', (r && r.message) || 'Could not change the PIN.'); return; }
      saveSession(r.token, r.user || user);
      lastPin = '';
      ['curPin', 'newPin', 'newPin2'].forEach(function (id) { $(id).value = ''; });
      if (DATA.customers.length) { view('main'); msg('pinOk', 'Your PIN was changed.'); }
      else enterMain('Your PIN was changed.');
    }, function (m) { busyNow = false; $('chBtn').disabled = false; msg('chErr', m); });
  });

  function enterMain(note) {
    view('main');
    msg('pinOk', note || '');
    run('staffGetFormData', [token], function (d) {
      DATA = d;
      fill($('service'), d.services); fill($('tech'), d.techs);
      $('tech').value = d.user;
      $('date').value = d.today;
      resetAppt();
    }, function (m) {
      if (/set a new PIN/i.test(m)) { showChange(true); return; }
      msg('apErr', m);
    });
  }

  function clearNode(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }
  function fill(sel, items) {
    clearNode(sel);
    (items || []).forEach(function (t) {
      var o = document.createElement('option');
      o.value = t;
      o.textContent = t;
      sel.appendChild(o);
    });
  }

  $('tabAppt').addEventListener('click', function () { tab('appt'); });
  $('tabCust').addEventListener('click', function () { tab('cust'); });
  function tab(w) {
    $('tabAppt').classList.toggle('on', w === 'appt');
    $('tabCust').classList.toggle('on', w === 'cust');
    hide('pAppt', w !== 'appt'); hide('pCust', w !== 'cust');
    msg('pinOk', '');
  }

  function labelOf(c) { return c.name + (c.phone ? ' \u2022 ' + c.phone : '') + ' \u2022 ' + c.id; }

  $('custQ').addEventListener('input', function () {
    var q = $('custQ').value.trim().toLowerCase();
    var box = $('custResults');
    clearNode(box);
    if (q.length < 2) { box.style.display = 'none'; return; }
    var qd = q.replace(/\D/g, '');
    var hits = (DATA.customers || []).filter(function (c) {
      return c.name.toLowerCase().indexOf(q) >= 0 || c.id.toLowerCase() === q ||
        (qd.length >= 3 && String(c.phone || '').replace(/\D/g, '').indexOf(qd) >= 0);
    }).slice(0, 8);
    if (!hits.length) {
      var n = document.createElement('div');
      n.style.padding = '10px';
      n.textContent = 'No match. Use "Add a new customer instead".';
      box.appendChild(n);
    }
    hits.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = labelOf(c);
      b.addEventListener('click', function () { pickCustomer(c); });
      box.appendChild(b);
    });
    box.style.display = 'block';
  });

  function pickCustomer(c) {
    selected = c;
    $('custResults').style.display = 'none';
    $('custQ').value = '';
    var ch = $('custChosen');
    ch.textContent = labelOf(c);
    ch.style.display = 'block';
    if (c.address) $('address').value = c.address;
    refreshInvite();
  }

  function currentEmail() { return addingNew ? $('nEmail').value.trim() : (selected ? selected.email : ''); }
  function refreshInvite() {
    var email = currentEmail(), box = $('invite');
    box.disabled = !email;
    if (!email) box.checked = false;
    $('inviteHint').textContent = email ? '(' + email + ')' : '(needs an email)';
  }
  $('nEmail').addEventListener('input', refreshInvite);
  $('nAddress').addEventListener('input', function () { if (addingNew) $('address').value = $('nAddress').value; });
  $('newCustLink').addEventListener('click', function () { setNew(true); });
  $('existingLink').addEventListener('click', function () { setNew(false); });
  function setNew(on) {
    addingNew = on;
    $('newBox').style.display = on ? 'block' : 'none';
    $('custQ').disabled = on;
    $('newCustLink').style.display = on ? 'none' : 'inline';
    hide('nMore', !on);
    refreshInvite();
  }

  function resetAppt() {
    selected = null; setNew(false);
    $('custChosen').style.display = 'none'; $('custQ').value = '';
    ['nName', 'nPhone', 'nEmail', 'nAddress', 'address', 'notes'].forEach(function (id) { $(id).value = ''; });
    $('tech').value = user; $('time').value = '09:00'; $('date').value = DATA.today;
    pending = { duplicate: false, conflict: false };
    msg('apWarn', ''); msg('apErr', ''); msg('apOk', '');
    hide('apConfirm', true); $('apSave').disabled = false;
    $('minutes').value = '60';
    $('apMore').open = false; updateMoreCounts();
    refreshInvite();
  }

  function updateMoreCounts() {
    var n = 0;
    if ($('minutes').value !== '60') n++;
    if (addingNew && $('nEmail').value.trim()) n++;
    if (addingNew && $('nAddress').value.trim()) n++;
    if ($('address').value.trim()) n++;
    if ($('notes').value.trim()) n++;
    if ($('invite').checked && !$('invite').disabled) n++;
    $('apMoreCnt').textContent = n ? '(' + n + ' filled in)' : '';
    var m = 0;
    ['cEmail', 'cAddress', 'cPref', 'cSource', 'cDevices', 'cNotes'].forEach(function (id) { if ($(id).value.trim()) m++; });
    $('cuMoreCnt').textContent = m ? '(' + m + ' filled in)' : '';
  }
  ['apMore', 'cuMore'].forEach(function (id) { $(id).addEventListener('toggle', updateMoreCounts); });
  document.addEventListener('input', updateMoreCounts);
  document.addEventListener('change', updateMoreCounts);

  function collectAppt(confirmed) {
    var d = {
      date: $('date').value, time: $('time').value, minutes: $('minutes').value,
      service: $('service').value, tech: $('tech').value, address: $('address').value.trim(),
      notes: $('notes').value, invite: $('invite').checked && !$('invite').disabled,
      confirmDuplicate: confirmed && pending.duplicate, ignoreConflicts: confirmed && pending.conflict
    };
    if (addingNew) {
      d.newCustomer = { name: $('nName').value, phone: $('nPhone').value, email: $('nEmail').value, address: $('nAddress').value };
    } else {
      if (!selected) throw new Error('Pick a customer first (or add a new one).');
      d.customerId = selected.id;
    }
    return d;
  }

  function saveAppt(confirmed) {
    if (busyNow) return;
    msg('apErr', ''); msg('apOk', '');
    var d;
    try { d = collectAppt(confirmed); } catch (e) { msg('apErr', e.message); return; }
    if (!confirmed) { msg('apWarn', ''); hide('apConfirm', true); pending = { duplicate: false, conflict: false }; }
    busyNow = true; $('apSave').disabled = true; $('apConfirm').disabled = true;
    run('staffSaveAppointment', [token, d], function (r) {
      busyNow = false; $('apConfirm').disabled = false;
      var guests = (r && r.guests) || [];
      if (r && r.needsConfirm === 'conflict') {
        $('apSave').disabled = false; pending.conflict = true;
        msg('apWarn', 'The calendar already has something then:\n' + (r.conflicts || []).join('\n') + '\n\nTap "Create anyway" if that is OK.');
        hide('apConfirm', false); return;
      }
      if (r && r.needsConfirm === 'duplicate') {
        $('apSave').disabled = false; pending.duplicate = true;
        msg('apWarn', 'This new customer looks like someone already in the list:\n' +
          (r.duplicates || []).map(function (x) { return x.name + ' (' + x.id + ') - ' + x.why; }).join('\n') +
          '\n\nPick them from the list instead, or tap "Create anyway" if it is a different person.');
        hide('apConfirm', false); return;
      }
      msg('apWarn', ''); hide('apConfirm', true); pending = { duplicate: false, conflict: false };
      msg('apOk', 'Created ' + r.apptId + ' for ' + r.when + (r.newCustomer ? ' (new customer ' + r.customerId + ')' : '') +
        (guests.length ? '. Invites sent to: ' + guests.join(', ') : '. No invites sent.'));
      run('staffGetFormData', [token], function (dd) { DATA.customers = dd.customers; });
      setTimeout(function () { var ok = $('apOk').textContent; resetAppt(); msg('apOk', ok); }, 50);
    }, function (m) { busyNow = false; $('apSave').disabled = false; $('apConfirm').disabled = false; msg('apErr', m); });
  }
  $('apSave').addEventListener('click', function () { saveAppt(false); });
  $('apConfirm').addEventListener('click', function () { saveAppt(true); });

  function collectCust() {
    return { name: $('cName').value, phone: $('cPhone').value, email: $('cEmail').value, address: $('cAddress').value,
             preferred: $('cPref').value, source: $('cSource').value, devices: $('cDevices').value, notes: $('cNotes').value };
  }
  function saveCust(force) {
    if (busyNow) return;
    msg('cuErr', ''); msg('cuOk', '');
    if (!force) { msg('cuWarn', ''); hide('cuForce', true); }
    busyNow = true; $('cuSave').disabled = true;
    run('staffSaveCustomer', [token, collectCust(), force], function (r) {
      busyNow = false; $('cuSave').disabled = false;
      if (r && r.needsConfirm) {
        msg('cuWarn', 'This looks like someone already in the list:\n' +
          (r.duplicates || []).map(function (x) { return x.name + ' (' + x.id + ') - ' + x.why; }).join('\n') +
          '\n\nTap "Add anyway" only if it is a different person.');
        hide('cuForce', false); return;
      }
      msg('cuWarn', ''); hide('cuForce', true);
      msg('cuOk', 'Added ' + r.name + ' as ' + r.id + ' (row ' + r.row + ').');
      ['cName', 'cPhone', 'cEmail', 'cAddress', 'cPref', 'cSource', 'cDevices', 'cNotes'].forEach(function (id) { $(id).value = ''; });
      $('cuMore').open = false; updateMoreCounts();
      run('staffGetFormData', [token], function (dd) { DATA.customers = dd.customers; });
    }, function (m) { busyNow = false; $('cuSave').disabled = false; msg('cuErr', m); });
  }
  $('cuSave').addEventListener('click', function () { saveCust(false); });
  $('cuForce').addEventListener('click', function () { saveCust(true); });

  if (apiUrl() !== window.JPR_API_URL) {
    var note = document.createElement('div');
    note.className = 'sample';
    note.id = 'sampleBanner';
    note.textContent = 'Sample data. This screen is not connected to the live sheet.';
    var wrap = document.querySelector('.wrap');
    wrap.insertBefore(note, wrap.firstChild);
  }

  var savedToken = readStore(TOKEN_KEY);
  if (savedToken) {
    token = savedToken;
    user = readStore(USER_KEY);
    if (user) $('who').textContent = 'Signed in: ' + user;
    enterMain();
  } else {
    view('login');
  }

  if ('serviceWorker' in navigator) {
    var hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (!hadController) { hadController = true; return; }
      location.reload();
    });
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }

  // ?debug=1 draws the finger position so a phone screenshot can show a missed tap.
  try {
    if (new URLSearchParams(location.search).get('debug') === '1') {
      var bar = document.createElement('div');
      bar.id = 'jprDebug';
      var dot = document.createElement('div');
      dot.id = 'jprDebugDot';
      document.body.appendChild(bar);
      document.body.appendChild(dot);
      function debugName(el) {
        if (!el) return 'none';
        var name = el.tagName ? el.tagName.toLowerCase() : '?';
        if (el.id) name += '#' + el.id;
        return name;
      }
      function debugStats() {
        var vv = window.visualViewport;
        return 'vv.top ' + (vv ? Math.round(vv.offsetTop) : '-') +
          ' scale ' + (vv ? vv.scale : '-') +
          ' scrollY ' + Math.round(window.scrollY);
      }
      function debugAt(x, y) {
        var hit = document.elementFromPoint(x, y);
        dot.style.display = 'block';
        dot.style.left = x + 'px';
        dot.style.top = y + 'px';
        bar.textContent = 'point ' + debugName(hit) + ' | ' + debugStats();
      }
      document.addEventListener('touchstart', function (e) {
        var t = e.changedTouches && e.changedTouches[0];
        if (t) debugAt(t.clientX, t.clientY);
      }, true);
      bar.textContent = debugStats();
    }
  } catch (e) {}
})();
