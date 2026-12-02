/*!
 * Banner admin panel - edit materials, rates, finishing charges, size limits, artwork rules and orders.
 * Vanilla JS, no dependencies. Needs bnr-pricing.js for the live "price check".
 *
 *   BannerAdmin.mount(element, { adapter: BannerAdmin.httpAdapter({api, download, csrf}), user, storeUrl, logoutUrl })
 *
 * The browser checks input for convenience only. lib/Store.php validates everything again before saving.
 */
(function (root) {
  'use strict';
  var P = root.BannerPricing;

  function el(tag, attrs, kids) {
    var n = document.createElement(tag), k;
    if (attrs) {
      for (k in attrs) {
        if (!Object.prototype.hasOwnProperty.call(attrs, k) || attrs[k] == null || attrs[k] === false) { continue; }
        if (k === 'class') { n.className = attrs[k]; }
        else if (k === 'text') { n.textContent = attrs[k]; }
        else if (k === 'html') { n.innerHTML = attrs[k]; }          // static SVG strings only
        else if (k === 'value') { n.value = attrs[k]; }
        else if (k === 'checked') { n.checked = !!attrs[k]; }
        else if (k.slice(0, 2) === 'on') { n.addEventListener(k.slice(2), attrs[k]); }
        else { n.setAttribute(k, attrs[k] === true ? '' : attrs[k]); }
      }
    }
    if (kids != null) {
      (Array.isArray(kids) ? kids : [kids]).forEach(function (c) {
        if (c == null || c === false) { return; }
        n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
      });
    }
    return n;
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function toCents(v) {
    var s = String(v == null ? '' : v).replace(/[, ]/g, '').trim();
    if (!/^\d{1,7}(\.\d{1,2})?$/.test(s)) { return null; }
    var p = s.split('.');
    return parseInt(p[0], 10) * 100 + parseInt(((p[1] || '0') + '0').slice(0, 2), 10);
  }
  function csv(v) { return String(v || '').split(',').map(function (s) { return s.trim().toLowerCase(); }).filter(Boolean); }

  var ICON = {
    orders: '<path d="M4 3.5h12v13l-2-1.3-2 1.3-2-1.3-2 1.3-2-1.3-2 1.3z M7 7.5h6M7 10.5h6"/>',
    materials: '<path d="M3 6.5l7-3.5 7 3.5-7 3.5z M3 10l7 3.5 7-3.5 M3 13.5L10 17l7-3.5"/>',
    finishing: '<rect x="3.5" y="4.5" width="13" height="11" rx="1"/><rect x="6" y="7" width="8" height="6" stroke-dasharray="1.8 1.6"/>',
    limits: '<path d="M3 14.5L14.5 3l2.5 2.5L5.5 17z M6 11.5l1.5 1.5M8.5 9l1.5 1.5M11 6.5L12.500 8"/>',
    artwork: '<path d="M10 13V4m0 0L6.5 7.500M10 4l3.500 3.500 M4 13v2.500h12V13"/>',
    store: '<circle cx="10" cy="10" r="2.600"/><path d="M10 3v2.200M10 14.800V17M3 10h2.200M14.800 10H17M5 5l1.600 1.600M13.400 13.400L15 15M15 5l-1.600 1.600M6.600 13.400L5 15"/>',
    up: '<path d="M10 15V5M5.500 9.500L10 5l4.500 4.500"/>', down: '<path d="M10 5v10M5.500 10.500L10 15l4.500-4.500"/>',
    trash: '<path d="M4.500 6h11M8 6V4.500h4V6M6 6l.700 10h6.600L14 6M8.500 9v4.500M11.500 9v4.500"/>',
    plus: '<path d="M10 4.500v11M4.500 10h11"/>', ext: '<path d="M8 4.500H4.500v11h11V12M11 4.500h4.500V9M15.500 4.500L9 11"/>',
    file: '<path d="M5.500 3h6L15 6.500V17H5.500z M11.500 3v3.500H15"/>'
  };
  function icon(name) { return '<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.600" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[name] + '</svg>'; }

  var CHARGE = [['per_metre', 'Per metre'], ['per_sqm', 'Per m²'], ['per_piece', 'Per piece'], ['flat', 'Flat fee']];
  var EDGES = [['all', 'All four edges'], ['top_bottom', 'Top and bottom'], ['left_right', 'Left and right'], ['top', 'Top only'], ['corners', 'Corners only']];
  var STYLES = [['hem', 'Stitched hem'], ['pocket', 'Pole pocket'], ['eyelet', 'Eyelets'], ['none', 'Not drawn']];
  var TEXTURES = [['gloss', 'Gloss'], ['matte', 'Matte'], ['mesh', 'Mesh'], ['fabric', 'Fabric']];
  var STATUS = [['new', 'New'], ['confirmed', 'Confirmed'], ['in_production', 'In production'], ['completed', 'Completed'], ['cancelled', 'Cancelled']];

  var FORMS = {
    limits: {
      title: 'Size limits', group: 'limits',
      sub: 'The smallest and largest banner a customer can order. Sizes outside these limits are stopped on the page and again on the server.',
      sections: [
        { title: 'Allowed sizes', fields: [
          { k: 'min_width_cm', label: 'Minimum width', suffix: 'cm', num: true }, { k: 'max_width_cm', label: 'Maximum width', suffix: 'cm', num: true },
          { k: 'min_height_cm', label: 'Minimum height', suffix: 'cm', num: true }, { k: 'max_height_cm', label: 'Maximum height', suffix: 'cm', num: true }] },
        { title: 'What customers see first', fields: [
          { k: 'default_width_cm', label: 'Starting width', suffix: 'cm', num: true }, { k: 'default_height_cm', label: 'Starting height', suffix: 'cm', num: true },
          { k: 'size_presets', label: 'Quick-pick sizes', hint: 'Width x height in cm, separated by commas. Up to six.', wide: true }] },
        { title: 'Units and quantity', fields: [
          { k: 'units', label: 'Units customers can switch between', type: 'checks', options: [['cm', 'cm'], ['m', 'm'], ['in', 'in'], ['ft', 'ft']], wide: true },
          { k: 'default_unit', label: 'Unit shown first', type: 'select', options: [['cm', 'Centimetres'], ['m', 'Metres'], ['in', 'Inches'], ['ft', 'Feet']] },
          { k: 'max_quantity', label: 'Largest quantity per order', num: true }] }
      ]
    },
    artwork: {
      title: 'Artwork rules', group: 'artwork',
      sub: 'Files that break these rules are flagged the moment the customer adds them, and refused again on the server.',
      sections: [
        { title: 'Upload limits', fields: [
          { k: 'max_file_mb', label: 'Largest file', suffix: 'MB', num: true, hintKey: 'server' }, { k: 'max_files', label: 'Files per order', num: true },
          { k: 'min_dpi', label: 'Warn below this resolution', suffix: 'dpi', num: true, hint: 'A warning, not a block. 0 switches it off.' }] },
        { title: 'Accepted formats', fields: [
          { k: 'artwork_formats', label: 'Finished artwork', type: 'formats', wide: true },
          { k: 'brief_formats', label: 'Guidelines and reference files', type: 'formats', wide: true }] },
        { title: 'Guidelines shown to customers', fields: [
          { k: 'artwork_guidelines', label: 'One point per line', type: 'textarea', rows: 5, wide: true }] }
      ]
    },
    store: {
      title: 'Store settings', group: 'store',
      sub: 'Wording, currency and where new orders are sent.',
      sections: [
        { title: 'Page', fields: [
          { k: 'shop_name', label: 'Shop name' }, { k: 'page_title', label: 'Page heading' },
          { k: 'page_intro', label: 'Line under the heading', wide: true },
          { k: 'accent_color', label: 'Accent colour', type: 'color', hint: 'Buttons and highlights. Match it to your site.' }] },
        { title: 'Money', fields: [
          { k: 'currency_symbol', label: 'Currency symbol' }, { k: 'currency_code', label: 'Currency code' },
          { k: 'currency_position', label: 'Symbol position', type: 'select', options: [['before', 'Before the amount ($25.00)'], ['after', 'After the amount (25.00 €)']] },
          { k: 'min_order', label: 'Minimum order value', money: true, hint: 'Smaller orders are raised to this amount. 0 for none.' }] },
        { title: 'Orders', fields: [
          { k: 'notify_email', label: 'Send new orders to', hint: 'Leave empty to only see them here.' },
          { k: 'customer_email_copy', label: 'Customer email', type: 'check', text: 'Email the customer a copy of their order' },
          { k: 'checkout_note', label: 'Note shown at checkout', type: 'textarea', rows: 2, wide: true }] }
      ]
    }
  };
  var NAV = [['orders', 'Orders'], ['materials', 'Materials & rates'], ['finishing', 'Finishing options'], ['limits', 'Size limits'], ['artwork', 'Artwork rules'], ['store', 'Store settings']];

  function mount(rootEl, opts) {
    var adapter = opts.adapter;
    var data = null;                 // { config: {settings, materials, finishings, meta}, orders: [] }
    var draft = null;                // editable copy of the current page
    var page = (root.location.hash || '#orders').slice(1);
    var dirty = false, errors = {}, deleted = [], openOrder = null, toastTimer = null;
    var check = { w: 300, h: 100 };
    if (!NAV.some(function (n) { return n[0] === page; })) { page = 'orders'; }

    rootEl.classList.add('bnra');
    var R = {};
    R.nav = el('nav', { 'class': 'bnra-nav' });
    R.main = el('main', { 'class': 'bnra-main' });
    R.toast = el('div', { 'class': 'bnra-toast', role: 'status', hidden: true });
    rootEl.textContent = '';
    rootEl.appendChild(el('aside', { 'class': 'bnra-side' }, [
      el('div', { 'class': 'bnra-brand' }, [el('span', { 'class': 'bnra-logo', 'aria-hidden': 'true' }), el('span', null, [el('b', { text: 'Banner admin' }), el('small', { text: 'Ordering page' })])]),
      R.nav,
      el('div', { 'class': 'bnra-side-foot' }, [
        opts.storeUrl ? el('a', { 'class': 'bnra-sidelink', href: opts.storeUrl, target: opts.sameTab ? null : '_blank', rel: 'noopener' }, [el('span', { html: icon('ext') }), 'View ordering page']) : null,
        el('div', { 'class': 'bnra-user' }, [
          el('span', { 'class': 'bnra-avatar', text: String(opts.user || 'A').charAt(0).toUpperCase() }),
          el('span', null, [el('b', { text: opts.user || 'admin' }),
            el('span', { 'class': 'bnra-userlinks' }, [
              adapter.demo ? el('button', { type: 'button', text: 'Reset demo', onclick: function () { adapter.reset(); boot(); toast('Demo data reset.'); } })
                : el('button', { type: 'button', text: 'Password', onclick: changePassword }),
              opts.logoutUrl ? el('a', { href: opts.logoutUrl, text: 'Sign out' }) : null
            ])])
        ])
      ])
    ]));
    rootEl.appendChild(R.main);
    rootEl.appendChild(R.toast);

    root.addEventListener('hashchange', function () {
      var next = (root.location.hash || '#orders').slice(1);
      if (next === page || !NAV.some(function (n) { return n[0] === next; })) { return; }
      if (dirty && !root.confirm('You have unsaved changes on this page. Leave without saving?')) { root.location.hash = '#' + page; return; }
      go(next);
    });
    root.addEventListener('beforeunload', function (e) { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

    function toast(msg, bad) {
      R.toast.textContent = msg; R.toast.hidden = false; R.toast.classList.toggle('is-bad', !!bad);
      clearTimeout(toastTimer); toastTimer = setTimeout(function () { R.toast.hidden = true; }, 4200);
    }
    function money(cents) {
      var s = (draft && draft.settings) || data.config.settings;
      return P.money(cents, { symbol: s.currency_symbol, position: s.currency_position });
    }
    function boot() {
      Promise.resolve(adapter.load()).then(function (res) {
        if (!res || !res.ok) { R.main.textContent = (res && res.error) || 'Could not load. Please reload the page.'; return; }
        data = { config: res.config, orders: res.orders || [] };
        go(page, true);
      }, function () { R.main.textContent = 'Could not reach the server. Please reload the page.'; });
    }
    function go(next) {
      page = next; dirty = false; errors = {}; deleted = [];
      draft = { settings: clone(data.config.settings), materials: clone(data.config.materials), finishings: clone(data.config.finishings) };
      if (('#' + page) !== root.location.hash) { try { root.history.replaceState(null, '', '#' + page); } catch (e) { root.location.hash = '#' + page; } }
      render();
    }
    function touch() { if (!dirty) { dirty = true; syncBar(); } priceCheck(); }
    function syncBar() {
      if (R.save) { R.save.disabled = !dirty; R.discard.hidden = !dirty; R.state.textContent = dirty ? 'Unsaved changes' : 'All changes saved'; R.state.classList.toggle('is-dirty', dirty); }
    }

    // ---------------------------------------------------------------- shell
    function render() {
      R.nav.textContent = '';
      var fresh = data.orders.filter(function (o) { return o.status === 'new'; }).length;
      NAV.forEach(function (n) {
        R.nav.appendChild(el('a', { href: '#' + n[0], 'class': 'bnra-navlink' + (n[0] === page ? ' is-on' : ''), 'aria-current': n[0] === page ? 'page' : null }, [
          el('span', { html: icon(n[0] === 'finishing' ? 'finishing' : n[0]) }), n[1], n[0] === 'orders' && fresh ? el('em', { text: String(fresh) }) : null
        ]));
      });
      R.main.textContent = '';
      R.save = null;
      if (page === 'orders') { renderOrders(); }
      else if (page === 'materials') { renderTable('materials'); }
      else if (page === 'finishing') { renderTable('finishings'); }
      else { renderForm(FORMS[page]); }
      syncBar(); priceCheck();
    }
    function header(title, sub, withSave) {
      var actions = null;
      if (withSave) {
        R.state = el('span', { 'class': 'bnra-state' });
        R.discard = el('button', { type: 'button', 'class': 'bnra-btn', text: 'Discard', hidden: true, onclick: function () { go(page); } });
        R.save = el('button', { type: 'button', 'class': 'bnra-btn bnra-btn--primary', text: 'Save changes', disabled: true, onclick: save });
        actions = el('div', { 'class': 'bnra-top-actions' }, [R.state, R.discard, R.save]);
      }
      R.formError = el('div', { 'class': 'bnra-alert bnra-alert--error', hidden: true });
      return el('header', { 'class': 'bnra-top' }, [el('div', null, [el('h1', { text: title }), el('p', { text: sub })]), actions]);
    }

    // --------------------------------------------------- editable tables
    function cellInput(row, key, o) {
      o = o || {};
      var i = draft[o.list].indexOf(row);
      var err = errors.rows && errors.rows[i] && errors.rows[i][key];
      var input = el('input', { type: 'text', 'class': 'bnra-in' + (o.cls ? ' ' + o.cls : '') + (err ? ' is-bad' : ''), value: row[key] == null ? '' : String(row[key]), placeholder: o.placeholder, inputmode: o.num ? 'decimal' : null, 'aria-label': o.label, disabled: o.disabled });
      input.addEventListener('input', function () { row[key] = input.value; input.classList.remove('is-bad'); touch(); });
      var wrap = el('span', { 'class': 'bnra-cell' + (o.prefix ? ' has-prefix' : '') + (o.suffix ? ' has-suffix' : '') }, [o.prefix ? el('i', { text: o.prefix }) : null, input, o.suffix ? el('i', { 'class': 'is-suffix', text: o.suffix }) : null]);
      return err ? el('span', null, [wrap, el('small', { 'class': 'bnra-err', text: err })]) : wrap;
    }
    function cellSelect(row, key, options, o) {
      o = o || {};
      var i = draft[o.list].indexOf(row);
      var err = errors.rows && errors.rows[i] && errors.rows[i][key];
      var sel = el('select', { 'class': 'bnra-in bnra-select' + (err ? ' is-bad' : ''), 'aria-label': o.label }, options.map(function (op) { return el('option', { value: op[0], text: op[1] }); }));
      sel.value = row[key];
      sel.addEventListener('change', function () { row[key] = sel.value; touch(); if (o.rerender) { render(); dirty = true; syncBar(); } });
      return err ? el('span', null, [sel, el('small', { 'class': 'bnra-err', text: err })]) : sel;
    }
    function toggle(row, key, label) {
      var box = el('input', { type: 'checkbox', checked: !!row[key], 'aria-label': label });
      box.addEventListener('change', function () {
        row[key] = box.checked; touch();
        // dim or un-dim the two table rows of this entry straight away
        var tr = box.closest('tr');
        if (tr && key === 'is_active') { tr.classList.toggle('is-off', !box.checked); if (tr.nextElementSibling) { tr.nextElementSibling.classList.toggle('is-off', !box.checked); } }
      });
      return el('label', { 'class': 'bnra-switch' }, [box, el('span')]);
    }
    function rowTools(list, row) {
      var rows = draft[list], i = rows.indexOf(row);
      function move(d) { var j = i + d; if (j < 0 || j >= rows.length) { return; } rows.splice(i, 1); rows.splice(j, 0, row); errors = {}; render(); dirty = true; syncBar(); }
      return el('span', { 'class': 'bnra-tools' }, [
        el('button', { type: 'button', title: 'Move up', 'aria-label': 'Move up', disabled: i === 0, html: icon('up'), onclick: function () { move(-1); } }),
        el('button', { type: 'button', title: 'Move down', 'aria-label': 'Move down', disabled: i === rows.length - 1, html: icon('down'), onclick: function () { move(1); } }),
        el('button', { type: 'button', 'class': 'is-danger', title: 'Delete', 'aria-label': 'Delete', html: icon('trash'), onclick: function () {
          if (!root.confirm('Delete "' + (row.name || 'this row') + '"? Past orders keep their own copy of the price.')) { return; }
          if (row.id) { deleted.push(row.id); }
          rows.splice(i, 1); errors = {}; render(); dirty = true; syncBar();
        } })
      ]);
    }
    function renderTable(list) {
      var isMat = list === 'materials', cur = draft.settings.currency_symbol;
      R.main.appendChild(header(isMat ? 'Materials & rates' : 'Finishing options',
        isMat ? 'The price of one square metre of each material. Customers only see the active ones.' : 'Extras a customer can add, and how each one is charged. Switch an option off to hide it without deleting it.', true));
      R.main.appendChild(R.formError);
      var head = isMat
        ? ['Material', 'Price per m²', 'Max size, cm', 'Look', 'Active', '']
        : ['Option', 'Charged', 'Amount', 'Applied to', 'Active', ''];
      var tbody = el('tbody');
      function labelled(text, control) { return el('label', { 'class': 'bnra-lab' }, [el('span', { text: text }), control]); }
      draft[list].forEach(function (row) {
        var off = row.is_active ? '' : ' is-off', main, sub;
        var name = cellInput(row, 'name', { list: list, cls: 'is-name', label: 'Name', placeholder: isMat ? 'Material name' : 'Option name' });
        var desc = cellInput(row, 'description', { list: list, cls: 'is-desc', label: 'Description', placeholder: 'Short description shown to customers' });
        if (isMat) {
          main = [
            name,
            cellInput(row, 'rate', { list: list, num: true, prefix: cur, label: 'Price per m²', cls: 'is-num' }),
            el('span', { 'class': 'bnra-pair' }, [
              cellInput(row, 'max_width_cm', { list: list, num: true, placeholder: 'W', label: 'Max width', cls: 'is-num' }), el('i', { text: '×' }),
              cellInput(row, 'max_height_cm', { list: list, num: true, placeholder: 'H', label: 'Max height', cls: 'is-num' })
            ]),
            cellSelect(row, 'texture', TEXTURES, { list: list, label: 'Look' }),
            toggle(row, 'is_active', 'Active'), rowTools(list, row)
          ];
          sub = [desc];
        } else {
          var pre = el('input', { type: 'checkbox', checked: !!row.is_default, 'aria-label': 'Pre-selected' });
          pre.addEventListener('change', function () { row.is_default = pre.checked; touch(); });
          main = [
            name,
            cellSelect(row, 'charge_type', CHARGE, { list: list, label: 'Charged', rerender: true }),
            cellInput(row, 'amount', { list: list, num: true, prefix: cur, label: 'Amount', cls: 'is-num' }),
            cellSelect(row, 'edges', EDGES, { list: list, label: 'Applied to', rerender: true }),
            toggle(row, 'is_active', 'Active'), rowTools(list, row)
          ];
          sub = [
            desc,
            (row.charge_type === 'per_piece' && row.edges !== 'corners') ? labelled('One every', cellInput(row, 'spacing_cm', { list: list, num: true, suffix: 'cm', label: 'Spacing', cls: 'is-num' })) : null,
            labelled('Drawn as', cellSelect(row, 'style', STYLES, { list: list, label: 'Preview' })),
            el('label', { 'class': 'bnra-lab bnra-lab--check' }, [pre, el('span', { text: 'Pre-selected' })])
          ];
        }
        tbody.appendChild(el('tr', { 'class': 'bnra-rowmain' + off }, main.map(function (c) { return el('td', null, c); })));
        tbody.appendChild(el('tr', { 'class': 'bnra-rowsub' + off }, el('td', { colspan: String(main.length) }, el('div', { 'class': 'bnra-subrow' }, sub))));
      });
      var add = el('button', { type: 'button', 'class': 'bnra-btn bnra-btn--add', onclick: function () {
        draft[list].push(isMat
          ? { id: null, name: '', description: '', rate: '', max_width_cm: '', max_height_cm: '', texture: 'gloss', is_active: true }
          : { id: null, name: '', description: '', charge_type: 'per_metre', amount: '', edges: 'all', spacing_cm: '', style: 'none', is_default: false, is_active: true });
        render(); dirty = true; syncBar();
        var mains = R.main.querySelectorAll('tbody tr.bnra-rowmain'), last = mains[mains.length - 1];
        if (last && last.querySelector('input')) { last.querySelector('input').focus(); }
      } }, [el('span', { html: icon('plus') }), isMat ? 'Add material' : 'Add finishing option']);
      R.check = el('aside', { 'class': 'bnra-card bnra-check' });
      R.main.appendChild(el('div', { 'class': 'bnra-cols' }, [
        el('section', { 'class': 'bnra-card bnra-tablecard' }, [
          el('div', { 'class': 'bnra-tablewrap' }, el('table', { 'class': 'bnra-table bnra-table--' + list }, [el('thead', null, el('tr', null, head.map(function (h) { return el('th', { text: h }); }))), tbody])),
          el('footer', { 'class': 'bnra-tablefoot' }, [add, el('p', { text: isMat
            ? 'Leave the maximum size empty to use the general size limits. Use ↑ ↓ to set the order customers see.'
            : 'Example: pole pockets charged per metre on top and bottom come to 6 m on a 3 m wide banner. Per-piece options such as eyelets are counted from their spacing.' })])
        ]),
        R.check
      ]));
    }

    // --------------------------------------------------------- price check
    function draftConfig() {
      var s = draft.settings;
      return {
        min_order_cents: toCents(s.min_order) || 0,
        materials: draft.materials.filter(function (m) { return m.is_active && toCents(m.rate) != null && String(m.name).trim() !== ''; }).map(function (m) { return { id: m.id, name: m.name, rate_cents: toCents(m.rate) }; }),
        finishings: draft.finishings.filter(function (f) { return f.is_active && toCents(f.amount) != null; }).map(function (f) {
          return { id: f.id, name: f.name, type: f.charge_type, amount_cents: toCents(f.amount), edges: f.edges, spacing_mm: parseInt(f.spacing_cm, 10) > 0 ? parseInt(f.spacing_cm, 10) * 10 : null, is_default: !!f.is_default };
        })
      };
    }
    function priceCheck() {
      if (!R.check || !R.check.isConnected || !draft) { return; }
      var cfg = draftConfig(), w = parseInt(check.w, 10), h = parseInt(check.h, 10), ok = w > 0 && h > 0 && w <= 5000 && h <= 5000;
      var fins = page === 'finishing' ? cfg.finishings : cfg.finishings.filter(function (f) { return f.is_default; });
      var body = el('div', { 'class': 'bnra-check-body' });
      if (!ok) { body.appendChild(el('p', { 'class': 'bnra-muted', text: 'Enter a size in cm to test your prices.' })); }
      else if (page === 'finishing') {
        var first = cfg.materials[0];
        if (first) {
          var q = P.quote({ width_mm: w * 10, height_mm: h * 10, quantity: 1, material: first, finishings: fins, min_order_cents: 0 });
          q.lines.forEach(function (line) {
            body.appendChild(el('div', { 'class': 'bnra-check-row' + (line.kind === 'material' ? ' is-muted' : '') }, [
              el('span', null, [line.name, el('small', { text: line.kind === 'material' || line.type === 'per_sqm' ? (line.qty / 1e6).toFixed(2) + ' m²' : line.type === 'per_metre' ? (line.qty / 1000).toFixed(2) + ' m' : line.type === 'per_piece' ? line.qty + ' pieces' : 'flat fee' })]),
              el('b', { text: money(line.cents) })
            ]));
          });
          body.appendChild(el('div', { 'class': 'bnra-check-row is-total' }, [el('span', { text: 'With every option' }), el('b', { text: money(q.unit_cents) })]));
        }
      } else {
        cfg.materials.forEach(function (m) {
          var q = P.quote({ width_mm: w * 10, height_mm: h * 10, quantity: 1, material: m, finishings: fins, min_order_cents: cfg.min_order_cents });
          body.appendChild(el('div', { 'class': 'bnra-check-row' }, [el('span', null, [m.name, el('small', { text: (q.area_mm2 / 1e6).toFixed(2) + ' m² × ' + money(m.rate_cents) })]), el('b', { text: money(q.total_cents) })]));
        });
        if (!cfg.materials.length) { body.appendChild(el('p', { 'class': 'bnra-muted', text: 'No active material with a valid price yet.' })); }
      }
      var wIn = el('input', { type: 'text', inputmode: 'numeric', 'class': 'bnra-in is-num', value: String(check.w), 'aria-label': 'Test width in cm' });
      var hIn = el('input', { type: 'text', inputmode: 'numeric', 'class': 'bnra-in is-num', value: String(check.h), 'aria-label': 'Test height in cm' });
      wIn.addEventListener('change', function () { check.w = wIn.value; priceCheck(); });
      hIn.addEventListener('change', function () { check.h = hIn.value; priceCheck(); });
      R.check.textContent = '';
      R.check.appendChild(el('h2', { text: 'Price check' }));
      R.check.appendChild(el('p', { 'class': 'bnra-muted', text: 'What a customer pays with the numbers on this page, before you save.' }));
      R.check.appendChild(el('div', { 'class': 'bnra-check-size' }, [wIn, el('span', { text: '×' }), hIn, el('span', { text: 'cm' })]));
      R.check.appendChild(body);
      if (page !== 'finishing' && ok) {
        R.check.appendChild(el('p', { 'class': 'bnra-check-note', text: fins.length ? 'Includes pre-selected finishing: ' + fins.map(function (f) { return f.name; }).join(', ') + '.' : 'No finishing included.' }));
      }
    }

    // ------------------------------------------------------- settings forms
    function renderForm(form) {
      var s = draft.settings, fe = errors.fields || {};
      R.check = null;
      R.main.appendChild(header(form.title, form.sub, true));
      R.main.appendChild(R.formError);
      var cards = form.sections.map(function (sec) {
        return el('section', { 'class': 'bnra-card' }, [el('h2', { text: sec.title }), el('div', { 'class': 'bnra-formgrid' }, sec.fields.map(function (f) {
          var control, err = fe[f.k];
          if (f.type === 'select') {
            control = el('select', { 'class': 'bnra-in bnra-select' }, f.options.map(function (o) { return el('option', { value: o[0], text: o[1] }); }));
            control.value = s[f.k];
            control.addEventListener('change', function () { s[f.k] = control.value; touch(); });
          } else if (f.type === 'checks' || f.type === 'formats') {
            var options = f.type === 'formats' ? data.config.meta.formats.map(function (x) { return [x, x.toUpperCase()]; }) : f.options, on = csv(s[f.k]);
            control = el('div', { 'class': 'bnra-chips' }, options.map(function (o) {
              var box = el('input', { type: 'checkbox', checked: on.indexOf(o[0]) >= 0 });
              box.addEventListener('change', function () {
                var now = csv(s[f.k]).filter(function (x) { return x !== o[0]; });
                if (box.checked) { now.push(o[0]); }
                s[f.k] = options.map(function (x) { return x[0]; }).filter(function (x) { return now.indexOf(x) >= 0; }).join(',');
                touch();
              });
              return el('label', { 'class': 'bnra-chipbox' }, [box, el('span', { text: o[1] })]);
            }));
          } else if (f.type === 'check') {
            var cb = el('input', { type: 'checkbox', checked: s[f.k] === '1' });
            cb.addEventListener('change', function () { s[f.k] = cb.checked ? '1' : '0'; touch(); });
            control = el('label', { 'class': 'bnra-checkline' }, [cb, el('span', { text: f.text })]);
          } else if (f.type === 'textarea') {
            control = el('textarea', { 'class': 'bnra-in bnra-area' + (err ? ' is-bad' : ''), rows: String(f.rows || 3), value: s[f.k] });
            control.addEventListener('input', function () { s[f.k] = control.value; touch(); });
          } else {
            var input = el('input', { type: 'text', 'class': 'bnra-in' + (f.num || f.money ? ' is-num' : '') + (err ? ' is-bad' : ''), value: s[f.k], inputmode: f.num || f.money ? 'decimal' : null });
            input.addEventListener('input', function () { s[f.k] = input.value; input.classList.remove('is-bad'); if (sw) { sw.style.background = input.value; } touch(); });
            var sw = f.type === 'color' ? el('i', { 'class': 'bnra-colordot', style: 'background:' + s[f.k] }) : null;
            control = el('span', { 'class': 'bnra-cell' + (f.money || sw ? ' has-prefix' : '') + (f.suffix ? ' has-suffix' : '') }, [f.money ? el('i', { text: s.currency_symbol }) : sw, input, f.suffix ? el('i', { 'class': 'is-suffix', text: f.suffix }) : null]);
          }
          var hint = f.hintKey === 'server' ? 'This server accepts uploads up to ' + data.config.meta.server_upload_mb + ' MB (php.ini).' : f.hint;
          return el('div', { 'class': 'bnra-ffield' + (f.wide ? ' is-wide' : '') }, [el('label', { 'class': 'bnra-flabel', text: f.label }), control, err ? el('small', { 'class': 'bnra-err', text: err }) : (hint ? el('small', { 'class': 'bnra-hint', text: hint }) : null)]);
        }))]);
      });
      R.main.appendChild(el('div', { 'class': 'bnra-formcols' }, cards));
    }

    // ---------------------------------------------------------------- save
    function save() {
      var call;
      R.save.disabled = true; R.save.textContent = 'Saving…';
      if (page === 'materials') { call = adapter.saveMaterials(draft.materials, deleted); }
      else if (page === 'finishing') { call = adapter.saveFinishings(draft.finishings, deleted); }
      else { var values = {}; FORMS[page].sections.forEach(function (sec) { sec.fields.forEach(function (f) { values[f.k] = draft.settings[f.k]; }); }); call = adapter.saveSettings(FORMS[page].group, values); }
      Promise.resolve(call).then(function (res) {
        if (res && res.ok) {
          data.config = res.config; go(page);
          toast('Saved. The ordering page uses the new values right away.');
          return;
        }
        errors = (res && res.errors) || {};
        render(); dirty = true; syncBar();
        R.formError.textContent = errors.form || (res && res.error) || 'Please correct the highlighted fields, then save again.';
        R.formError.hidden = false;
      }, function () { R.save.disabled = false; R.save.textContent = 'Save changes'; toast('Could not reach the server. Nothing was saved.', true); });
    }
    function changePassword() {
      var current = root.prompt('Your current password:'); if (current == null) { return; }
      var next = root.prompt('New password (at least 10 characters):'); if (next == null) { return; }
      Promise.resolve(adapter.changePassword(current, next)).then(function (res) { toast(res && res.ok ? 'Password changed.' : (res && res.error) || 'Could not change the password.', !(res && res.ok)); });
    }

    // -------------------------------------------------------------- orders
    function sizeText(o) { return (o.width_mm / 10) + ' × ' + (o.height_mm / 10) + ' cm'; }
    function when(iso) {
      var d = new Date(iso); if (isNaN(d)) { return iso; }
      return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ', ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    }
    function renderOrders() {
      R.check = null;
      var s = data.config.settings, cur = { symbol: s.currency_symbol, position: s.currency_position };
      var live = data.orders.filter(function (o) { return o.status !== 'cancelled'; });
      var sum = live.reduce(function (t, o) { return t + o.total_cents; }, 0);
      R.main.appendChild(header('Orders', 'Every order with its exact price breakdown and artwork. Prices are stored as charged, so later rate changes never alter them.', false));
      R.main.appendChild(el('div', { 'class': 'bnra-tiles' }, [
        ['New', data.orders.filter(function (o) { return o.status === 'new'; }).length], ['In production', data.orders.filter(function (o) { return o.status === 'in_production'; }).length],
        ['Orders listed', data.orders.length], ['Order value', P.money(sum, cur)]
      ].map(function (t) { return el('div', { 'class': 'bnra-tile' }, [el('small', { text: t[0] }), el('b', { text: String(t[1]) })]); })));
      if (!data.orders.length) {
        R.main.appendChild(el('section', { 'class': 'bnra-card bnra-empty' }, [el('h2', { text: 'No orders yet' }), el('p', { 'class': 'bnra-muted', text: 'Orders placed on the ordering page appear here, with the artwork ready to download.' })]));
        return;
      }
      var tbody = el('tbody');
      data.orders.forEach(function (o) {
        var sel = el('select', { 'class': 'bnra-in bnra-select bnra-status is-' + o.status, 'aria-label': 'Status of ' + o.ref }, STATUS.map(function (x) { return el('option', { value: x[0], text: x[1] }); }));
        sel.value = o.status;
        sel.addEventListener('click', function (e) { e.stopPropagation(); });
        sel.addEventListener('change', function () {
          Promise.resolve(adapter.setOrderStatus(o.id, sel.value)).then(function (res) {
            if (res && res.ok) { o.status = sel.value; render(); toast('Order ' + o.ref + ' is now "' + sel.options[sel.selectedIndex].text + '".'); } else { sel.value = o.status; toast('Could not update the status.', true); }
          });
        });
        var open = openOrder === o.id;
        tbody.appendChild(el('tr', { 'class': 'bnra-orow' + (open ? ' is-open' : ''), onclick: function () { openOrder = open ? null : o.id; render(); } }, [
          el('td', null, [el('b', { 'class': 'bnra-ref', text: o.ref }), el('small', { text: when(o.created_at) })]),
          el('td', null, [el('b', { text: o.customer.name }), el('small', { text: o.customer.email })]),
          el('td', null, [el('b', { text: o.quantity + ' × ' + sizeText(o) }), el('small', { text: o.material + (o.finishing ? ' · ' + o.finishing : '') })]),
          el('td', null, [el('span', { 'class': 'bnra-art', html: icon('file') }), el('span', { text: o.files.length ? o.files.length + (o.files.length === 1 ? ' file' : ' files') : 'Guidelines' })]),
          el('td', { 'class': 'is-right' }, el('b', { text: P.money(o.total_cents, cur) })),
          el('td', null, sel)
        ]));
        if (open) {
          var lines = (o.quote && o.quote.lines) || [];
          tbody.appendChild(el('tr', { 'class': 'bnra-odetail' }, el('td', { colspan: '6' }, el('div', { 'class': 'bnra-ogrid' }, [
            el('div', null, [el('h3', { text: 'Price as charged' })].concat(lines.map(function (l) {
              return el('div', { 'class': 'bnra-check-row' }, [el('span', null, [l.name, el('small', { text: l.kind === 'material' || l.type === 'per_sqm' ? (l.qty / 1e6).toFixed(2) + ' m² × ' + P.money(l.rate_cents, cur) : l.type === 'per_metre' ? (l.qty / 1000).toFixed(2) + ' m × ' + P.money(l.rate_cents, cur) : l.type === 'per_piece' ? l.qty + ' × ' + P.money(l.rate_cents, cur) : 'flat fee' })]), el('b', { text: P.money(l.cents, cur) })]);
            })).concat([
              el('div', { 'class': 'bnra-check-row is-total' }, [el('span', { text: o.quantity + ' × ' + P.money(o.unit_cents, cur) + (o.quote && o.quote.min_adjust_cents > 0 ? ' + minimum order' : '') }), el('b', { text: P.money(o.total_cents, cur) })])
            ])),
            el('div', null, [el('h3', { text: o.artwork_mode === 'brief' ? 'Guidelines from the customer' : 'Artwork' }),
              o.artwork_notes ? el('p', { 'class': 'bnra-quote', text: o.artwork_notes }) : null
            ].concat(o.files.map(function (f) {
              var url = adapter.fileUrl ? adapter.fileUrl(f.id) : null;
              var dpi = f.width_px ? Math.floor(Math.min(f.width_px / (o.width_mm / 25.4), f.height_px / (o.height_mm / 25.4))) : null;
              return el(url ? 'a' : 'span', { 'class': 'bnra-filelink', href: url }, [el('span', { html: icon('file') }), el('span', null, [el('b', { text: f.name }), el('small', { text: (f.size_bytes / 1048576).toFixed(1) + ' MB' + (dpi ? ' · ' + f.width_px + ' × ' + f.height_px + ' px · ' + dpi + ' dpi at print size' : '') })])]);
            })).concat(!o.files.length && !o.artwork_notes ? [el('p', { 'class': 'bnra-muted', text: 'No files attached.' })] : [])),
            el('div', null, [el('h3', { text: 'Customer' }), el('p', null, [el('b', { text: o.customer.name }), el('br'), el('a', { href: 'mailto:' + o.customer.email, text: o.customer.email }), o.customer.phone ? el('br') : null, o.customer.phone || null]),
              o.customer.notes ? el('p', { 'class': 'bnra-quote', text: o.customer.notes }) : null])
          ]))));
        }
      });
      R.main.appendChild(el('section', { 'class': 'bnra-card bnra-tablecard' }, el('div', { 'class': 'bnra-tablewrap' }, el('table', { 'class': 'bnra-table bnra-table--orders' }, [
        el('thead', null, el('tr', null, ['Order', 'Customer', 'Banner', 'Artwork', 'Total', 'Status'].map(function (h, i) { return el('th', { text: h, 'class': i === 4 ? 'is-right' : null }); }))), tbody
      ]))));
    }

    boot();
    return { reload: boot };
  }

  /** Talks to admin/api.php. */
  function httpAdapter(o) {
    function call(action, body) {
      return fetch(o.api + '?action=' + action, {
        method: body ? 'POST' : 'GET', credentials: 'same-origin',
        headers: body ? { 'Content-Type': 'application/json', 'Accept': 'application/json', 'X-CSRF-Token': o.csrf } : { 'Accept': 'application/json' },
        body: body ? JSON.stringify(body) : undefined
      }).then(function (r) {
        return r.json().then(function (j) { if (r.status === 401) { root.location.reload(); } return j; });
      });
    }
    return {
      load: function () { return call('load'); },
      saveMaterials: function (rows, deleted) { return call('save_materials', { rows: rows, deleted: deleted }); },
      saveFinishings: function (rows, deleted) { return call('save_finishings', { rows: rows, deleted: deleted }); },
      saveSettings: function (group, values) { return call('save_settings', { group: group, values: values }); },
      setOrderStatus: function (id, status) { return call('order_status', { id: id, status: status }); },
      changePassword: function (current, next) { return call('change_password', { current: current, 'new': next }); },
      fileUrl: function (id) { return o.download + '?id=' + encodeURIComponent(id); }
    };
  }

  root.BannerAdmin = { mount: mount, httpAdapter: httpAdapter };
})(window);
