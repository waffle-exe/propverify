/* Authorized owner inbox. Firebase Auth REST + database rules; no embedded passwords or admin keys. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const config = window.PROPVERIFY_FIREBASE;
  const base = config?.databaseURL?.replace(/\/$/, '');
  const path = window.PROPVERIFY_LEAD_PATH;
  let session = null, leads = [], generation = 0, loading = false;
  const states = ['new','contacted','closed'];
  $('loginBtn').disabled = false;
  function status(id, msg, error = false) { $(id).textContent = msg; $(id).dataset.error = String(error); }
  function element(tag, text, cls) { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; }
  async function request(url, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(url, { ...options, signal: controller.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: options.referrerPolicy || 'no-referrer' });
      if (!res.ok) { const err = new Error('REQUEST'); err.status = res.status; throw err; }
      return await res.json();
    } finally { clearTimeout(timer); }
  }
  function dbUrl(suffix = '', query = {}) {
    if (!session || Date.now() >= session.expiresAt) throw new Error('EXPIRED');
    const url = new URL(base + '/' + path + suffix + '.json');
    url.searchParams.set('auth', session.token);
    Object.entries(query).forEach(([k,v]) => url.searchParams.set(k,v));
    return url.href;
  }
  function signOut(msg = '') {
    generation++; session = null; leads = []; loading = false;
    $('cards').replaceChildren(); $('signedIn').textContent = ''; $('search').value = ''; $('filter').value = 'all'; ['total','newCount','contactedCount','closedCount'].forEach(id=>$(id).textContent='0'); $('inbox').hidden = true; $('loginPanel').hidden = false;
    $('loginForm').reset(); $('loginBtn').disabled = false; $('refreshBtn').disabled = false;
    status('loginStatus', msg, !!msg); status('inboxStatus','');
  }
  function handleError(err, fallback) {
    if (err.message === 'EXPIRED' || err.status === 401) signOut('Session expired or database access denied. Sign in again and check your authorized Firebase UID.');
    else status('inboxStatus', err.status === 403 ? 'Access denied by database rules. Confirm the owner UID and rule configuration.' : fallback, true);
  }
  $('loginForm').addEventListener('submit', async event => {
    event.preventDefault(); if ($('loginBtn').disabled) return;
    const fd = new FormData(event.currentTarget); $('loginBtn').disabled = true;
    status('loginStatus','Signing in…'); const current = ++generation;
    try {
      if (!config?.apiKey || !base || !path) throw new Error('CONFIG');
      const payload = { email: String(fd.get('email')).trim(), password: String(fd.get('password')), returnSecureToken: true };
      const data = await request('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + encodeURIComponent(config.apiKey), {
        method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload), referrerPolicy:'strict-origin-when-cross-origin'
      });
      if (current !== generation) return;
      if (!data?.idToken || !Number(data.expiresIn)) throw new Error('AUTH');
      session = {token: data.idToken, email: data.email || payload.email, expiresAt: Date.now() + Number(data.expiresIn)*1000 - 5000};
      $('loginForm').reset(); $('loginPanel').hidden = true; $('inbox').hidden = false;
      $('signedIn').textContent = 'Signed in as ' + session.email;
      status('loginStatus',''); await refresh();
    } catch (err) {
      if (current === generation) status('loginStatus', 'Sign-in failed. Confirm your email/password and that Email/Password authentication is enabled in Firebase.', true);
    } finally { if (current === generation) { $('loginBtn').disabled = false; $('loginForm').querySelector('[name=password]').value = ''; } }
  });
  async function refresh() {
    if (loading || !session) return;
    loading = true; $('refreshBtn').disabled = true; const current = generation;
    status('inboxStatus','Loading enquiries…');
    try {
      const data = await request(dbUrl('', {orderBy:'"createdAt"',limitToLast:'500'}));
      if (current !== generation) return;
      leads = Object.entries(data || {}).filter(([id,d]) => d && typeof d === 'object' && !Array.isArray(d)).map(([id,d]) => ({...d,id})).sort((a,b) => (Number(b.createdAt)||0)-(Number(a.createdAt)||0));
      render(); status('inboxStatus', 'Inbox updated. ' + leads.length + ' recent enquiries loaded.');
    } catch (err) { if (current === generation) handleError(err, 'Could not load enquiries. Check your connection and database rules, then refresh.'); }
    finally { if (current === generation) { loading = false; $('refreshBtn').disabled = false; } }
  }
  function visibleLeads() {
    const q = $('search').value.trim().toLowerCase(), f = $('filter').value;
    return leads.filter(l => (f === 'all' || l.status === f) && (!q || [l.name,l.company,l.email,l.interest,l.message].some(v => String(v||'').toLowerCase().includes(q))));
  }
  function stamp(value) { const d = new Date(Number(value)); return Number.isFinite(d.getTime()) && Number(value)>0 ? d.toLocaleString() : 'Date unavailable'; }
  async function changeStatus(lead, select, button) {
    if (!session || !states.includes(select.value) || lead.status === select.value) return;
    button.disabled = true; select.disabled = true; const current = generation; const next = select.value;
    try {
      await request(dbUrl('/'+encodeURIComponent(lead.id)+'/status'), {method:'PUT', headers:{'Content-Type':'application/json'},body:JSON.stringify(next)});
      if (current !== generation) return;
      lead.status = next; render(); status('inboxStatus','Enquiry status updated.');
    } catch(err) { if (current === generation) { select.value = lead.status; handleError(err,'Status update failed. Please refresh and retry.'); } }
    finally { select.disabled = false; button.disabled = false; }
  }
  function render() {
    $('total').textContent = leads.length;
    states.forEach(s => { $(s+'Count').textContent = leads.filter(l => l.status === s).length; });
    const shown = visibleLeads(); $('cards').replaceChildren(); $('exportBtn').disabled = !shown.length;
    if (!shown.length) { $('cards').append(element('div','No enquiries match this view.','empty')); return; }
    shown.forEach(l => {
      const card = element('article',undefined,'lead');
      const line = element('div',undefined,'line'), tag = element('span',String(l.status||'unknown'),'tag'); tag.dataset.status = String(l.status||'');
      line.append(tag,element('small',stamp(l.createdAt),'micro')); card.append(line,element('h2',String(l.company||'Unnamed company')),element('p',String(l.name||'Unknown contact')));
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(l.email||''))) { const email = element('a',String(l.email)); email.href = 'mailto:' + encodeURIComponent(String(l.email)).replace(/%40/g,'@'); card.append(email); }
      else card.append(element('p',String(l.email||'No email')));
      card.append(element('strong',String(l.interest||'General enquiry')),element('p',String(l.message||'No workflow notes supplied.'),'message'),element('small','Reference: '+l.id,'micro'));
      const foot = element('div',undefined,'foot'), select = element('select'); select.setAttribute('aria-label','Status for '+String(l.company||'enquiry'));
      states.forEach(s => {const opt = element('option',s[0].toUpperCase()+s.slice(1));opt.value=s;select.append(opt)}); select.value = states.includes(l.status)?l.status:'new';
      const save = element('button','Save status','btn light'); save.type='button';save.addEventListener('click',()=>changeStatus(l,select,save)); foot.append(select,save);card.append(foot);$('cards').append(card);
    });
  }
  $('refreshBtn').addEventListener('click',refresh); $('logoutBtn').addEventListener('click',()=>signOut()); $('search').addEventListener('input',render); $('filter').addEventListener('change',render);
  function csvCell(value) { let s = String(value??''); if (/^[\s\u0000-\u001f]*[=+@-]/.test(s) || /^[\t\r\n]/.test(s)) s="'"+s;return '"'+s.replace(/"/g,'""')+'"'; }
  $('exportBtn').addEventListener('click',()=>{
    if (!session || Date.now()>=session.expiresAt) { signOut('Your session expired. Sign in again.');return; }
    const fields = ['id','createdAt','name','company','email','interest','message','status','consent','source'];
    const lines = [fields.join(','),...visibleLeads().map(l => fields.map(f=>csvCell(f==='createdAt'&&Number(l[f])>0 ? new Date(Number(l[f])).toISOString() : l[f])).join(','))];
    const url=URL.createObjectURL(new Blob(['\uFEFF'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'}));const a=element('a');a.href=url;a.download='propverify-enquiries-'+new Date().toISOString().slice(0,10)+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  setInterval(()=>{if(session&&Date.now()>=session.expiresAt)signOut('Your session expired. Sign in again.');},15000);
})();
