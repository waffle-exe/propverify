/* Public lead intake. Uses Firebase RTDB REST API and the provided web config.
   The database must enforce create-only, schema-validated writes at propverifyLeads. */
(() => {
  'use strict';
  const form = document.getElementById('contactForm');
  if (!form) return;
  const feedback = document.getElementById('contactFeedback');
  const button = document.getElementById('contactSubmit');
  const label = document.getElementById('submitLabel');
  button.disabled = false;
  const interest = document.getElementById('interest');
  let pending = false, lastSuccess = 0;
  const choices = new Set([...interest.options].map(o => o.value));
  document.querySelectorAll('[data-interest]').forEach(link => {
    link.addEventListener('click', () => {
      if (!pending && choices.has(link.dataset.interest)) interest.value = link.dataset.interest;
    });
  });
  function message(text, state) {
    feedback.textContent = text;
    feedback.dataset.state = state;
  }
  function busy(value) {
    pending = value;
    form.setAttribute('aria-busy', String(value));
    button.disabled = value;
    label.textContent = value ? 'Submitting your enquiry…' : 'Send my enquiry';
    form.querySelectorAll('input,select,textarea').forEach(el => { el.disabled = value; });
  }
  function endpoint() {
    const config = window.PROPVERIFY_FIREBASE;
    if (!config?.databaseURL || !window.PROPVERIFY_LEAD_PATH) throw new Error('CONFIG');
    const url = new URL(config.databaseURL);
    if (url.protocol !== 'https:') throw new Error('CONFIG');
    return url.href.replace(/\/$/, '') + '/' + window.PROPVERIFY_LEAD_PATH + '.json';
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (pending || !form.reportValidity()) return;
    if (Date.now() - lastSuccess < 30000) {
      message('Your previous enquiry was received. Please wait a moment before sending another.', 'success');
      return;
    }
    const fields = new FormData(form);
    const value = key => String(fields.get(key) || '').trim();
    const lead = {
      name: value('name'), company: value('company'), email: value('email'),
      interest: value('interest'), message: value('message'),
      consent: fields.get('consent') === 'on', source: 'propverify-website',
      status: 'new', createdAt: { '.sv': 'timestamp' }
    };
    if (value('website')) {
      message('The enquiry could not be submitted. Please contact us by email.', 'error');
      return;
    }
    if (!lead.name || !lead.company || lead.name.length > 100 || lead.company.length > 150 ||
        lead.email.length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.email) ||
        !choices.has(lead.interest) || lead.message.length > 1500 || !lead.consent) {
      message('Please enter your name, company, valid work email and consent, then try again.', 'error');
      return;
    }
    busy(true);
    message('Sending your details to our enquiry inbox…', 'pending');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(endpoint(), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(lead), signal: controller.signal,
        cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer'
      });
      if (!response.ok) {
        const error = new Error('DATABASE'); error.status = response.status; throw error;
      }
      const result = await response.json();
      if (!result || typeof result.name !== 'string' || !result.name) throw new Error('UNCONFIRMED');
      lastSuccess = Date.now();
      form.reset();
      message('Thank you — your enquiry has been received. We will contact you using your work email. Reference: ' + result.name + '.', 'success');
    } catch (error) {
      if (error.status === 401 || error.status === 403) {
        message('Our enquiry inbox is not accepting submissions right now. Your details have not been confirmed. Please email astrodingra@gmail.com.', 'error');
      } else if (error.status === 429) {
        message('The enquiry inbox is busy. Please try again later or email astrodingra@gmail.com.', 'error');
      } else if (error.message === 'CONFIG') {
        message('Our enquiry service is temporarily unavailable. Please email astrodingra@gmail.com.', 'error');
      } else {
        message('We could not confirm delivery. Your details are still in the form. Please check your connection or contact us by email before retrying to avoid a duplicate enquiry.', 'error');
      }
    } finally {
      clearTimeout(timer);
      busy(false);
    }
  });
})();
