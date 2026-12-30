(function () {
  // Call tracking: every tel: link pushes a call_click event to the data layer (for Google Ads conversions in GTM)
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="tel:"]');
    if (!a) return;
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({
      event: 'call_click',
      call_location: a.className || 'tel_link',
      page_path: window.location.pathname
    });
  });

  // Mobile menu
  var mb = document.querySelector('.menu-btn');
  var mn = document.getElementById('mnav');
  if (mb && mn) {
    mb.addEventListener('click', function () {
      var open = mn.classList.toggle('open');
      mb.setAttribute('aria-expanded', String(open));
    });
    mn.addEventListener('click', function (e) {
      if (e.target.tagName === 'A') {
        mn.classList.remove('open');
        mb.setAttribute('aria-expanded', 'false');
      }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && mn.classList.contains('open')) {
        mn.classList.remove('open');
        mb.setAttribute('aria-expanded', 'false');
        mb.focus();
      }
    });
  }

  // Pest identification filter (works with ?q= from the header search)
  var pq = document.getElementById('pidq');
  if (!pq) return;
  var cards = [].slice.call(document.querySelectorAll('.pid-card'));
  var cnt = document.getElementById('pidcount');
  var empty = document.getElementById('pidempty');

  function run() {
    var toks = pq.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    var n = 0;
    cards.forEach(function (c) {
      var hay = (c.textContent + ' ' + c.getAttribute('data-k')).toLowerCase();
      var words = hay.split(/[^a-z0-9]+/);
      var hit = toks.every(function (t) {
        return words.some(function (w) { return w.indexOf(t) === 0; });
      });
      c.hidden = !hit;
      if (hit) n++;
    });
    cnt.textContent = n + ' of ' + cards.length + ' pests shown';
    empty.hidden = n > 0;
  }

  var params = new URLSearchParams(window.location.search);
  var q = params.get('q');
  if (q) {
    pq.value = q;
    var hq = document.getElementById('hq');
    if (hq) hq.value = q;
  }
  pq.addEventListener('input', run);
  run();
})();

// Service areas: suburb finder and region sections
(function () {
  var q = document.getElementById('subq');
  if (!q) return;
  var regs = [].slice.call(document.querySelectorAll('.region'));
  var none = document.getElementById('subnone');
  function rest() {
    var wide = window.matchMedia('(min-width:861px)').matches;
    var id = window.location.hash.slice(1);
    var known = regs.some(function (r) { return r.id === id; });
    regs.forEach(function (r, i) { r.open = wide || (known ? r.id === id : i === 0); });
  }
  function go() {
    rest();
    var t = document.getElementById(window.location.hash.slice(1));
    if (t && regs.indexOf(t) > -1) t.scrollIntoView();
  }
  q.addEventListener('input', function () {
    var v = q.value.trim().toLowerCase(), hits = 0;
    regs.forEach(function (r) {
      var n = 0;
      r.querySelectorAll('li').forEach(function (li) {
        var ok = !v || (' ' + li.textContent.toLowerCase()).indexOf(' ' + v) > -1;
        li.hidden = !ok;
        if (ok) n++;
      });
      r.hidden = !n;
      if (v) r.open = true;
      hits += n;
    });
    none.hidden = hits > 0;
    if (!v) rest();
  });
  window.addEventListener('hashchange', go);
  go();
})();

// Front page pest photos: arrow buttons (swiping is built in)
(function () {
  var box = document.getElementById('slices');
  if (!box) return;
  var btns = [].slice.call(document.querySelectorAll('.swipe-nav button'));
  function step() { var a = box.children; return a[1].offsetLeft - a[0].offsetLeft; }
  function state() {
    btns[0].disabled = box.scrollLeft < 4;
    btns[1].disabled = box.scrollLeft > box.scrollWidth - box.clientWidth - 4;
  }
  btns.forEach(function (b) {
    b.addEventListener('click', function () {
      var calm = window.matchMedia('(prefers-reduced-motion:reduce)').matches;
      box.scrollBy({ left: Number(b.getAttribute('data-dir')) * step() * 2, behavior: calm ? 'auto' : 'smooth' });
    });
  });
  box.addEventListener('scroll', state, { passive: true });
  window.addEventListener('resize', state);
  state();
})();

// "Send by text": opens the phone's messages app with the form details filled in
(function () {
  document.querySelectorAll('.sms-btn').forEach(function (b) {
    b.addEventListener('click', function () {
      var f = b.form;
      if (!f.reportValidity()) return;
      var names = { name: 'Name', phone: 'Phone', email: 'Email', suburb: 'Suburb', pest: 'Pest', message: 'Message' };
      var lines = ['Hi PestVanguard, I would like a free quote.'];
      Object.keys(names).forEach(function (k) {
        var el = f.elements[k];
        if (el && el.value && el.value.trim()) lines.push(names[k] + ': ' + el.value.trim());
      });
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ event: 'text_click', page_path: window.location.pathname });
      f.querySelector('.sms-note').hidden = false;
      window.location.href = 'sms:+61410998932?&body=' + encodeURIComponent(lines.join('\n'));
    });
  });
})();

// "Send by email": sends in the background, and gives up after 15 seconds so nobody is left waiting
(function () {
  var forms = [].slice.call(document.querySelectorAll('form[action^="https://formsubmit.co/"]'));
  forms.forEach(function (f) {
    var btn = f.querySelector('[type=submit]');
    var note = f.querySelector('.send-note');
    var label = btn.textContent;
    // Owner check: add ?formcheck=1 to the page address to see why a send failed
    var why = null;
    if (new URLSearchParams(window.location.search).get('formcheck') === '1') {
      why = document.createElement('p');
      why.className = 'send-note';
      why.hidden = true;
      note.parentNode.insertBefore(why, note.nextSibling);
    }
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      if (btn.getAttribute('aria-busy') === 'true') return;
      var data = {};
      new FormData(f).forEach(function (v, k) { data[k] = v; });
      delete data._next;
      var stop = new AbortController();
      var timer = setTimeout(function () { stop.abort(); }, 15000);
      note.hidden = true;
      if (why) why.hidden = true;
      btn.setAttribute('aria-busy', 'true');
      btn.textContent = 'Sending…';
      fetch(f.action.replace('formsubmit.co/', 'formsubmit.co/ajax/'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data),
        signal: stop.signal
      }).then(function (r) { return r.json(); }).then(function (r) {
        if (String(r.success) !== 'true') throw new Error(r.message || 'not sent');
        window.location.href = 'thanks.html';
      }).catch(function (err) {
        console.warn('Quote form:', err && err.message);
        // Backup: a link that opens the visitor's own email app with everything filled in
        var lines = [];
        ['name', 'phone', 'email', 'suburb', 'pest', 'message'].forEach(function (k) {
          if (data[k] && data[k].trim()) lines.push(k.charAt(0).toUpperCase() + k.slice(1) + ': ' + data[k].trim());
        });
        note.querySelector('.mail-app').href = 'mailto:' + f.action.split('/').pop() +
          '?subject=' + encodeURIComponent(data._subject || 'Quote request') +
          '&body=' + encodeURIComponent(lines.join('\r\n'));
        note.hidden = false;
        if (why) {
          why.textContent = 'Form check: ' + (err && err.name === 'AbortError' ? 'no reply after 15 seconds' : (err && err.message) || 'unknown error');
          why.hidden = false;
        }
      }).then(function () {
        clearTimeout(timer);
        btn.removeAttribute('aria-busy');
        btn.textContent = label;
      });
    });
  });
})();

// Hide the floating buttons while a quote form is on screen, so they never cover it
(function () {
  var f = document.querySelector('form[action^="https://formsubmit.co/"]');
  if (!f || !('IntersectionObserver' in window)) return;
  new IntersectionObserver(function (es) {
    document.body.classList.toggle('form-in-view', es[es.length - 1].isIntersecting);
  }).observe(f);
})();
