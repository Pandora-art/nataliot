/* НаталиОТ — интерфейс рабочего места моей госпожи. */
(function () {
  'use strict';

  var M = window.NModel;
  var Seed = window.NSeed;
  var Quotes = window.NQuotes;
  var Docs = window.NDocs;
  if (!M || !Seed) throw new Error('Не загружены model.js или seed.js');

  var QUESTION_CODES = ['А', 'Б', 'В'];

  function cloneQuestionBlocks(code) {
    return (Docs.TRAINING_QUESTIONS[code] || []).map(function (b) {
      return { title: b.title, items: (b.items || []).slice() };
    });
  }

  function defaultTemplateState() {
    var questions = {};
    QUESTION_CODES.forEach(function (code) {
      questions[code] = {
        version: 'демо-1', effectiveFrom: '2026-12-23',
        source: 'Демонстрационный конструктор НаталиОТ; требует проверки по НПА',
        checkedAt: '', status: 'черновик', blocks: cloneQuestionBlocks(code), history: []
      };
    });
    var forms = {};
    Docs.FORMS.forEach(function (f) {
      forms[f.id] = { version: 'демо-1', status: 'черновик', source: 'Встроенный шаблон НаталиОТ; требует проверки', checkedAt: '', history: [] };
    });
    return { questions: questions, forms: forms };
  }

  function ensureTemplateState() {
    if (!state) return false;
    var changed = false;
    if (!state.templates || !state.templates.questions || typeof state.templates.questions !== 'object') {
      state.templates = defaultTemplateState(); return true;
    }
    QUESTION_CODES.forEach(function (code) {
      var tpl = state.templates.questions[code];
      if (!tpl || !Array.isArray(tpl.blocks) || !tpl.blocks.length) {
        state.templates.questions[code] = defaultTemplateState().questions[code];
        changed = true;
      }
    });
    if (!state.templates.forms || typeof state.templates.forms !== 'object') { state.templates.forms = defaultTemplateState().forms; changed = true; }
    Docs.FORMS.forEach(function (f) {
      if (!state.templates.forms[f.id]) { state.templates.forms[f.id] = defaultTemplateState().forms[f.id]; changed = true; }
    });
    return changed;
  }

  function questionTemplate(code) {
    if (state && state.templates && state.templates.questions && state.templates.questions[code]) return state.templates.questions[code];
    return { version: 'демо-1', source: '', checkedAt: '', status: 'черновик', blocks: cloneQuestionBlocks(code), history: [] };
  }

  function questionBlocks(code) { return questionTemplate(code).blocks || []; }

  function questionCount(code) {
    return questionBlocks(code).reduce(function (n, b) { return n + (b.items || []).length; }, 0);
  }

  function programLink(code, text) {
    if (!code || QUESTION_CODES.indexOf(code) < 0) return '';
    return '<a class="inline-link program-link" href="#/programs/' + encodeURIComponent(code) + '">' + esc(text || ('программа ' + code)) + '</a>';
  }

  function formTemplate(id) {
    if (state && state.templates && state.templates.forms && state.templates.forms[id]) return state.templates.forms[id];
    return { version: 'демо-1', status: 'черновик', source: '', checkedAt: '', history: [] };
  }

  function blocksToTemplateText(blocks) {
    return (blocks || []).map(function (b, i) {
      return (i + 1) + '. ' + b.title + '\n' + (b.items || []).map(function (it) { return '- ' + it; }).join('\n');
    }).join('\n\n');
  }

  function templateTextToBlocks(text) {
    var lines = String(text || '').replace(/\r/g, '').split('\n');
    var blocks = [], cur = null;
    lines.forEach(function (raw) {
      var line = raw.trim();
      if (!line) return;
      var title = /^\d+[\.\)]\s*(.+)$/.exec(line);
      if (title) { cur = { title: title[1].trim(), items: [] }; blocks.push(cur); return; }
      var item = /^[-–—•]\s*(.+)$/.exec(line);
      if (item && cur) { cur.items.push(item[1].trim()); return; }
      if (cur) cur.items.push(line);
      else { cur = { title: 'Вопросы', items: [line] }; blocks.push(cur); }
    });
    blocks = blocks.filter(function (b) { return b.title && b.items.length; });
    if (!blocks.length) throw new Error('Нужен хотя бы один раздел с вопросом. Формат: «1. Название раздела», ниже — вопросы с «- ».');
    return blocks;
  }

  function clonePositions() { return JSON.parse(JSON.stringify(Seed.POSITIONS)); }

  function positionsList() {
    return (state && Array.isArray(state.positions)) ? state.positions : Seed.POSITIONS;
  }

  var Desktop = (window.NataliDesktop && window.NataliDesktop.isDesktop) ? window.NataliDesktop : null;
  var desktopInfo = null;
  var backupList = [];
  var APP_VERSION_LABEL = Desktop ? (Desktop.version || '1.3.0') : '1.3.0';
  var STORE_KEY = 'nataliot-demo-v02';
  var state = null;
  var route = { view: 'dashboard', id: null, query: {} };
  var storageBroken = false;
  var toastTimer = null;
  var formEmployeePicks = {};
  var FORM_EMPLOYEE_IDS = ['napravlenie', 'ppe-card', 'briefing-journal', 'briefing-intro-journal', 'med-schedule', 'ppe-issue-journal', 'sout-acknowledgement', 'weekly-plan'];

  var VIEW_TITLES = {
    dashboard: 'Обзор',
    admission: 'Допуск на смену',
    workers: 'Работники',
    deadlines: 'Сроки',
    training: 'Обучение и инструктажи',
    programs: 'Программы обучения',
    medical: 'Медосмотры',
    ppe: 'СИЗ',
    sout: 'СОУТ и рабочие места',
    norms: 'Нормы и сроки',
    setup: 'Стартовый мастер',
    permits: 'Наряды-допуски',
    inspections: 'Проверки и обходы',
    incidents: 'Происшествия',
    equipment: 'Оборудование',
    risks: 'Оценка рисков',
    documents: 'Документы и бланки',
    import: 'Импорт данных',
    quotes: 'Слоган и цитаты',
    horoscope: 'Гороскоп',
    reports: 'Отчёты',
    settings: 'Настройки',
    notfound: 'Не найдено'
  };

  /* ───────────────────────── Иконки ───────────────────────── */

  var ICONS = {
    grid: '<rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"/>',
    shield: '<path d="M12 3 20 6v6c0 5-3.4 8-8 9-4.6-1-8-4-8-9V6z"/><path d="m8.6 12 2.4 2.4 4.4-4.7"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M2.8 20c.3-3.4 2.6-5.3 6.2-5.3s5.9 1.9 6.2 5.3"/><path d="M16.2 5.2a3 3 0 0 1 0 5.7M17.7 14.9c2 .5 3.2 2.1 3.5 4.4"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6.8V12l3.4 2.1"/>',
    book: '<path d="M12 7C10.4 5.4 8.3 4.6 4.6 4.6v13.8c3.7 0 5.8.8 7.4 2.1 1.6-1.3 3.7-2.1 7.4-2.1V4.6c-3.7 0-5.8.8-7.4 2.4Z"/><path d="M12 7v13.5"/>',
    heart: '<path d="M20.8 4.6a5.2 5.2 0 0 0-7.4 0L12 6l-1.4-1.4a5.2 5.2 0 1 0-7.4 7.4L12 21l8.8-9a5.2 5.2 0 0 0 0-7.4Z"/><path d="M4.5 11.8h4.1l1.5-2.8 3.2 6 1.7-3.2h4.5"/>',
    hardhat: '<path d="M3.5 17h17"/><path d="M5.5 17a6.5 6.5 0 0 1 13 0"/><path d="M9.5 5.5h5v4h-5z"/>',
    clipboard: '<rect x="5" y="4.5" width="14" height="16.5" rx="2"/><path d="M9 4.5V3.4h6v1.1"/><path d="m8.8 13 2.2 2.2 4.3-4.5"/>',
    chart: '<path d="M4 20V11"/><path d="M10 20V4"/><path d="M16 20v-6"/><path d="M22 20H2"/>',
    settings: '<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2.3"/><circle cx="15" cy="17" r="2.3"/>',
    search: '<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.4 4.4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    check: '<path d="m5 12.5 4.4 4.4L19 7"/>',
    'chevron-left': '<path d="m14.5 5-7 7 7 7"/>',
    'chevron-right': '<path d="m9.5 5 7 7-7 7"/>',
    x: '<path d="m6 6 12 12M18 6 6 18"/>',
    print: '<path d="M7 9V4h10v5"/><rect x="4" y="9" width="16" height="8" rx="2"/><path d="M7 14h10v6H7z"/>',
    alert: '<path d="M12 3.5 21.2 19H2.8Z"/><path d="M12 9v4.5"/><circle cx="12" cy="16.5" r=".8" fill="currentColor" stroke="none"/>',
    download: '<path d="M12 3.5v11"/><path d="m7.5 10.5 4.5 4.5 4.5-4.5"/><path d="M4.5 20h15"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14.5-4.2L4 8.5"/><path d="M4 4v4.5h4.5"/><path d="M4 13a8 8 0 0 0 14.5 4.2L20 15.5"/><path d="M20 20v-4.5h-4.5"/>',
    'arrow-right': '<path d="M4 12h15"/><path d="m13 6 6 6-6 6"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="16" rx="2"/><path d="M7.5 3v4M16.5 3v4M3.5 10h17"/>',
    file: '<path d="M6 3.5h8l4 4V20.5H6z"/><path d="M14 3.5v4h4"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><circle cx="12" cy="7.6" r=".9" fill="currentColor" stroke="none"/>',
    building: '<path d="M4 21V5l10-2v18"/><path d="M14 9h6v12M2 21h20"/><path d="M7.5 8h3M7.5 12h3M7.5 16h3"/>',
    'arrow-left': '<path d="M20 12H5"/><path d="m11 6-6 6 6 6"/>',
    star: '<path d="m12 3 2.8 5.8 6.4.9-4.6 4.5 1.1 6.4L12 17.5 6.3 20.6l1.1-6.4L2.8 9.7l6.4-.9Z"/>',
    sparkles: '<path d="m12 3 1.7 4.5L18 9l-4.3 1.5L12 15l-1.7-4.5L6 9l4.3-1.5Z"/><path d="m19 14 .8 2.2L22 17l-2.2.8L19 20l-.8-2.2L16 17l2.2-.8Z"/><path d="m5 15 .6 1.5L7 17l-1.4.5L5 19l-.6-1.5L3 17l1.4-.5Z"/>',
    crown: '<path d="M3.5 18h17l1-9-5 3.3L12 5l-4.5 7.3-5-3.3Z"/><path d="M5 21h14"/>',
    upload: '<path d="M12 20V9"/><path d="m7.5 13 4.5-4.5 4.5 4.5"/><path d="M4.5 4h15"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
    message: '<path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.6L3.5 20l.9-5A8.5 8.5 0 1 1 21 11.5Z"/><path d="M8.5 11.5h.01M12.5 11.5h.01M16.5 11.5h.01"/>'
    ,
    briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'
  };

  function icon(name, size) {
    size = size || 18;
    return '<svg class="ico" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || ICONS.info) + '</svg>';
  }

  function logoMark(size) {
    size = size || 40;
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 48 48" fill="none" aria-hidden="true">' +
      '<path d="M24 2.5 43 12.6v23L24 46 5 35.6v-23Z" fill="#C58A52"/>' +
      '<path d="M24 6.2 39.5 14.4v19.2L24 42 8.5 33.6V14.4Z" stroke="#F1DCC2" stroke-opacity=".38" stroke-width="1.2"/>' +
      '<path d="M17.5 15.5v17M30.5 15.5v17M17.5 24h13" stroke="#241A13" stroke-width="3" stroke-linecap="square"/>' +
      '</svg>';
  }

  /* ───────────────────────── Хранилище и маршрут ───────────────────────── */

  function freshState() {
    var s = Seed.buildDemo(M.todayISO());
    s.positions = clonePositions();
    return s;
  }

  /* Мягкая миграция: в ранней версии роль называлась иначе. Сохраняем данные,
     меняем только подпись роли, чтобы уже внесённые правки не пропали. */
  function migrateRoleLabels(s) {
    var changed = false;
    function fix(v) {
      if (v === 'Королева охраны труда') { changed = true; return 'моя госпожа'; }
      return v;
    }
    try {
      if (s.company) s.company.userRole = fix(s.company.userRole);
      (s.employees || []).forEach(function (e) { e.position = fix(e.position); });
      (s.workplaces || []).forEach(function (w) { w.name = fix(w.name); });
      if (!Array.isArray(s.imports)) { s.imports = []; changed = true; }
      if (!Array.isArray(s.permits)) { s.permits = []; changed = true; }
      if (!Array.isArray(s.inspections)) { s.inspections = []; changed = true; }
      if (!Array.isArray(s.incidents)) { s.incidents = []; changed = true; }
      if (!Array.isArray(s.equipment)) { s.equipment = []; changed = true; }
      if (!Array.isArray(s.risks)) { s.risks = []; changed = true; }
      if (!Array.isArray(s.positions)) { s.positions = clonePositions(); changed = true; }
      state = s; if (ensureTemplateState()) changed = true;
    } catch (e) { console.error('migrateRoleLabels:', e); }
    return changed;
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        var saved = JSON.parse(raw);
        if (saved && saved.version === 2 && Array.isArray(saved.employees) && saved.company) return saved;
      }
    } catch (e) { storageBroken = true; }
    var fresh = freshState();
    saveState(fresh);
    return fresh;
  }

  function saveState(next) {
    if (next) state = next;
    if (Desktop) {
      try {
        Desktop.saveState(JSON.stringify(state)).catch(function (e) {
          console.error('saveState:', e);
          toast('Не удалось сохранить данные: ' + (e && e.message ? e.message : e));
        });
      } catch (e) {
        console.error('saveState:', e);
        toast('Не удалось сохранить данные.');
      }
      return;
    }
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
      storageBroken = false;
    } catch (e) { storageBroken = true; }
  }

  function parseRoute() {
    var raw = location.hash.replace(/^#\/?/, '');
    if (!raw) raw = 'dashboard';
    var qi = raw.indexOf('?');
    var path = qi >= 0 ? raw.slice(0, qi) : raw;
    var query = {};
    if (qi >= 0) {
      new URLSearchParams(raw.slice(qi + 1)).forEach(function (value, key) { query[key] = value; });
    }
    var parts = path.split('/').filter(Boolean);
    return {
      view: parts[0] || 'dashboard',
      id: parts[1] ? decodeURIComponent(parts[1]) : null,
      query: query
    };
  }

  function go(path) {
    location.hash = '#/' + String(path || '').replace(/^#\/?/, '');
  }

  function qs(params) {
    var p = new URLSearchParams();
    Object.keys(params || {}).forEach(function (k) {
      var v = params[k];
      if (v == null || v === '' || v === 'all') return;
      p.set(k, v);
    });
    var s = p.toString();
    return s ? '?' + s : '';
  }

  function hrefFor(base, params) { return '#/' + base + qs(params); }

  /* ───────────────────────── Мелкие помощники ───────────────────────── */

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function norm(s) {
    return String(s || '').toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
  }

  function initials(fullName) {
    var words = String(fullName || '').trim().split(/\s+/).filter(Boolean);
    return (words.slice(0, 2).map(function (w) { return w.charAt(0); }).join('') || '—').toUpperCase();
  }

  function findEmployee(id) {
    return state.employees.filter(function (e) { return e.id === id; })[0] || null;
  }

  function findWorkplace(id) {
    return state.workplaces.filter(function (w) { return w.id === id; })[0] || null;
  }

  function workplaceOfEmployee(emp) {
    return state.workplaces.filter(function (w) { return w.positionId === emp.positionId; })[0] || null;
  }

  function unitsPresent() {
    var order = [];
    positionsList().forEach(function (p) { if (order.indexOf(p.unit) < 0) order.push(p.unit); });
    var used = {};
    state.employees.forEach(function (e) { used[e.unit] = true; });
    return order.filter(function (u) { return used[u]; });
  }

  function addLog(text) {
    state.log = state.log || [];
    state.log.push({ at: new Date().toISOString(), text: text });
    if (state.log.length > 60) state.log = state.log.slice(-60);
  }

  function logTime(at) {
    try {
      return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(at)).replace(' г.', '');
    } catch (e) { return ''; }
  }

  function greeting() {
    var h = new Date().getHours();
    if (h < 5) return 'Доброй ночи';
    if (h < 12) return 'Доброе утро';
    if (h < 18) return 'Добрый день';
    return 'Добрый вечер';
  }

  function pluralCount(n, one, few, many) {
    return n + ' ' + M.plural(n, [one, few, many]);
  }

  function classTitle(cls) {
    var map = { '1': 'оптимальный', '2': 'допустимый', '3.1': 'вредный, 1 степени', '3.2': 'вредный, 2 степени', '3.3': 'вредный, 3 степени', '3.4': 'вредный, 4 степени', '4': 'опасный' };
    return map[String(cls)] || 'класс ' + cls;
  }

  function pillClass(code) {
    return { admitted: 'pill-ok', expiring: 'pill-warn', blocked: 'pill-danger', unknown: 'pill-unknown' }[code] || 'pill-unknown';
  }

  function admissionPill(st) {
    return '<span class="pill ' + pillClass(st.code) + '">' + esc(st.label) + '</span>';
  }

  function statusChip(st) {
    return '<span class="status-chip st-' + st.key + '">' + esc(st.label) + '</span>';
  }

  function kindIcon(kind) {
    return { training: 'book', briefing: 'clipboard', medical: 'heart', ppe: 'hardhat', sout: 'shield' }[kind] || 'file';
  }

  function tabForKind(kind) {
    return kind === 'training' || kind === 'briefing' ? 'training' : kind === 'medical' ? 'medical' : kind === 'ppe' ? 'ppe' : 'sout';
  }

  function subjectHref(d) {
    return d.subjectType === 'employee' ? '#/workers/' + encodeURIComponent(d.subjectId) : '#/sout';
  }

  function actionButtonForDeadline(d, label) {
    return '<button class="btn btn-xs btn-soft" data-action="open-complete" data-type="' + esc(d.subjectType) + '" data-id="' + esc(d.subjectId) + '" data-rec="' + esc(d.recordId) + '">' + icon('check', 13) + ' ' + esc(label || 'Отметить') + '</button>';
  }

  function docLine(d) {
    var doc = d.meta && d.meta.document;
    if (!doc || !doc.no) return '<span class="muted">документ не внесён</span>';
    return '№ ' + esc(doc.no) + (doc.issuedAt ? ' от ' + esc(M.fmtDate(doc.issuedAt)) : '');
  }

  function issueText(st, max) {
    if (!st.issues || !st.issues.length) return '';
    max = max || 1;
    var parts = st.issues.slice(0, max).map(function (d) { return d.title + ' — ' + d.status.label; });
    var more = st.issues.length - max;
    return parts.join('; ') + (more > 0 ? ' · ещё ' + more : '');
  }

  function periodChips(base, all, current, extra) {
    current = current || 'all';
    var periods = ['all', 'overdue', 'today', 'week', 'month', 'later'];
    return '<div class="chips" aria-label="Фильтр по сроку">' + periods.map(function (p) {
      var n = p === 'all' ? all.length : all.filter(function (d) { return d.status.key === p; }).length;
      var params = Object.assign({}, extra || {});
      if (p !== 'all') params.period = p;
      return '<a class="chip' + (current === p ? ' is-active' : '') + '" href="' + hrefFor(base, params) + '">' +
        esc(M.PERIOD_LABELS[p]) + '<span class="chip-n">' + n + '</span></a>';
    }).join('') + '</div>';
  }

  function pageHead(opts) {
    return '<div class="page-head">' +
      '<div class="page-head-copy">' +
      (opts.eyebrow ? '<div class="eyebrow">' + opts.eyebrow + '</div>' : '') +
      '<h1 class="page-title">' + (opts.titleHtml || esc(opts.title || '')) + '</h1>' +
      (opts.subtitle ? '<p class="page-sub">' + opts.subtitle + '</p>' : '') +
      '</div>' +
      (opts.actions ? '<div class="page-actions">' + opts.actions + '</div>' : '') +
      '</div>';
  }

  function emptyState(iconName, title, text) {
    return '<div class="empty-state"><div class="empty-icon">' + icon(iconName || 'check', 26) + '</div><div class="empty-title">' + esc(title) + '</div>' +
      (text ? '<div class="empty-text">' + esc(text) + '</div>' : '') + '</div>';
  }

  /* ───────────────────────── Каркас страницы ───────────────────────── */

  function navGroups(ctx) {
    var s = ctx.summary;
    var prod = productionOverview(ctx.today);
    return [
      { title: 'Сейчас', items: [
        { id: 'dashboard', label: 'Обзор', icon: 'grid' },
        { id: 'admission', label: 'Допуск на смену', icon: 'shield', badge: s.admission.blocked, tone: 'danger' },
        { id: 'deadlines', label: 'Сроки', icon: 'clock', badge: s.counts.overdue, tone: 'danger' }
      ] },
      { title: 'Люди', items: [
        { id: 'workers', label: 'Работники', icon: 'users', badge: state.employees.length, tone: 'neutral' },
        { id: 'training', label: 'Обучение и инструктажи', icon: 'book' },
        { id: 'programs', label: 'Программы обучения', icon: 'book' },
        { id: 'medical', label: 'Медосмотры', icon: 'heart' },
        { id: 'ppe', label: 'СИЗ', icon: 'hardhat' }
      ] },
      { title: 'Условия', items: [
        { id: 'sout', label: 'СОУТ и рабочие места', icon: 'clipboard' },
        { id: 'norms', label: 'Нормы и сроки', icon: 'hardhat' }
      ] },
      { title: 'Производство', items: [
        { id: 'permits', label: 'Наряды-допуски', icon: 'shield', badge: prod.permits.overdue, tone: 'danger' },
        { id: 'inspections', label: 'Проверки и обходы', icon: 'clipboard', badge: prod.inspections.overdue, tone: 'danger' },
        { id: 'incidents', label: 'Происшествия', icon: 'alert', badge: prod.incidents.overdue, tone: 'danger' },
        { id: 'equipment', label: 'Оборудование', icon: 'briefcase', badge: prod.equipment.overdue, tone: 'danger' },
        { id: 'risks', label: 'Оценка рисков', icon: 'chart', badge: prod.risks.overdue, tone: 'danger' }
      ] },
      { title: 'Выход', items: [
        { id: 'documents', label: 'Документы и бланки', icon: 'file' },
        { id: 'import', label: 'Импорт данных', icon: 'upload' },
        { id: 'reports', label: 'Отчёты', icon: 'chart' }
      ] },
      { title: 'Для моей госпожи', items: [
        { id: 'quotes', label: 'Слоган и цитаты', icon: 'sparkles' },
        { id: 'horoscope', label: 'Гороскоп', icon: 'star' }
      ] }
    ];
  }

  function renderNav(ctx) {
    return navGroups(ctx).map(function (group) {
      return '<div class="nav-group"><div class="nav-label">' + esc(group.title) + '</div>' + group.items.map(function (it) {
        var active = route.view === it.id;
        return '<a class="nav-link' + (active ? ' is-active' : '') + '" href="#/' + it.id + '"' + (active ? ' aria-current="page"' : '') + '>' +
          '<span class="nav-ico">' + icon(it.icon, 18) + '</span><span class="nav-text">' + esc(it.label) + '</span>' +
          (it.badge ? '<span class="nav-badge nav-badge-' + (it.tone || 'neutral') + '">' + it.badge + '</span>' : '') +
          '</a>';
      }).join('') + '</div>';
    }).join('');
  }

  function shell(content, ctx) {
    var crumb = VIEW_TITLES[route.view] || 'Рабочее место';
    return '<div class="app-shell">' +
      '<aside class="sidebar">' +
        '<a class="brand" href="#/dashboard" aria-label="НаталиОТ — на главную">' +
          '<span class="brand-mark">' + logoMark(38) + '</span>' +
          '<span class="brand-text"><span class="brand-name">Натали<span class="brand-o">ОТ</span></span>' +
          '<span class="brand-tagline">охрана труда на производстве</span></span>' +
        '</a>' +
        '<nav class="side-nav" aria-label="Разделы программы">' + renderNav(ctx) + '</nav>' +
        '<div class="side-foot">' +
          '<button type="button" class="nav-link nav-settings tut-side-btn" data-action="tut-open"><span class="nav-ico">' + icon('book', 18) + '</span><span class="nav-text">Обучение</span></button>' +
          '<a class="nav-link nav-settings' + (route.view === 'settings' ? ' is-active' : '') + '" href="#/settings"><span class="nav-ico">' + icon('settings', 18) + '</span><span class="nav-text">Настройки</span></a>' +
          '<div class="demo-plate"><span class="demo-dot"></span> Демо-режим · данные вымышленные</div>' +
          '<div class="user-card"><span class="avatar avatar-user">Н</span><span class="user-copy"><b>Наталья</b><span>моя госпожа</span></span></div>' +
          '<div class="version">' + (Desktop ? 'НаталиОТ · рабочая версия · ' + esc(APP_VERSION_LABEL) : 'НаталиОТ · веб-версия (PWA) · ' + esc(APP_VERSION_LABEL)) + '</div>' +
        '</div>' +
      '</aside>' +
      '<div class="main">' +
        '<header class="topbar">' +
          '<div class="crumbs"><span class="crumb-root">Рабочее место</span><span class="crumb-sep">/</span><span class="crumb-current">' + esc(crumb) + '</span></div>' +
          '<div class="topbar-right">' +
            '<button type="button" class="btn btn-ghost btn-sm tut-top-btn" data-action="tut-open" aria-label="Обучение" title="Интерактивное обучение">' + icon('book', 15) + '<span class="tut-top-label">Обучение</span></button>' +
            '<button type="button" class="ai-pill" data-action="toggle-ai">' + icon('message', 15) + '<span>DeepSeek</span></button>' +
            '<form class="top-search" id="globalSearchForm" role="search">' + icon('search', 15) +
              '<input id="globalSearch" type="search" placeholder="Найти работника…" aria-label="Найти работника" autocomplete="off">' +
              '<kbd>⌘ K</kbd>' +
            '</form>' +
          '</div>' +
        '</header>' +
        '<main class="content" id="content">' + content + '</main>' +
        '<footer class="content-foot">НаталиОТ · рабочее место моей госпожи · демонстрационное предприятие ' + esc(state.company.name) + '</footer>' +
      '</div>' +
    '</div>';
  }

  /* ───────────────────────── Обзор ───────────────────────── */

  function kpiCard(period, label, value, sub, tone) {
    return '<a class="kpi kpi-' + tone + '" href="' + hrefFor('deadlines', { period: period }) + '">' +
      '<div class="kpi-label">' + esc(label) + '</div>' +
      '<div class="kpi-value">' + value + '</div>' +
      '<div class="kpi-sub">' + esc(sub) + '</div>' +
      '<span class="kpi-arrow">' + icon('arrow-right', 15) + '</span>' +
    '</a>';
  }

  function lightRow(kind, summary) {
    var b = (summary.byKind || {})[kind] || { total: 0, overdue: 0, today: 0, week: 0, month: 0, later: 0 };
    var title = { training: 'Обучение', briefing: 'Инструктажи', medical: 'Медосмотры', ppe: 'СИЗ', sout: 'СОУТ' }[kind];
    var soon = (b.today || 0) + (b.week || 0);
    var note, cls;
    if (!b.total) { note = 'нет данных'; cls = 'neutral'; }
    else if (b.overdue) { note = 'просрочено ' + b.overdue; cls = 'danger'; }
    else if (soon) { note = 'скоро ' + soon; cls = 'warn'; }
    else { note = 'в порядке'; cls = 'ok'; }
    var total = b.total || 1;
    var order = ['overdue', 'today', 'week', 'month', 'later'];
    var segs = order.map(function (k) {
      if (!b[k]) return '';
      return '<span class="seg seg-' + k + '" style="width:' + (b[k] / total * 100).toFixed(1) + '%"></span>';
    }).join('');
    return '<a class="light-row" href="' + hrefFor('deadlines', { kind: kind }) + '">' +
      '<div class="light-top"><span class="light-name">' + title + '</span><span class="light-note light-note-' + cls + '">' + note + '</span></div>' +
      '<div class="segbar" aria-hidden="true">' + segs + '</div>' +
      '<div class="light-sub">' + b.total + ' ' + M.plural(b.total, ['требование', 'требования', 'требований']) + '</div>' +
    '</a>';
  }

  function attentionReason(st) {
    if (st.code === 'admitted') return 'Препятствий по срокам нет';
    if (st.code === 'expiring') return 'Скоро истекает: ' + issueText(st, 1);
    if (st.code === 'unknown') return 'Нужно внести данные: ' + issueText(st, 1);
    return issueText(st, 1);
  }

  function dailyStrip(today) {
    var slogan = Quotes.sloganFor(today);
    var q = Quotes.quoteFor(today);
    return '<section class="daily-strip">' +
      '<div class="daily-crown">' + icon('crown', 21) + '</div>' +
      '<div class="daily-copy">' +
        '<div class="daily-kicker">Слово дня · ' + esc(M.longDate(today)) + '</div>' +
        '<div class="daily-slogan">' + esc(slogan) + '</div>' +
        '<div class="daily-quote">«' + esc(q.text) + '» <span>— ' + esc(q.author) + '</span></div>' +
      '</div>' +
      '<div class="daily-actions"><a class="btn btn-xs btn-soft" href="#/quotes">Все цитаты</a><a class="btn btn-xs btn-ghost" href="#/horoscope">' + icon('star', 13) + ' Дева</a></div>' +
    '</section>';
  }

  function productionOverview(today) {
    var out = {
      permits: { total: 0, overdue: 0 }, inspections: { total: 0, overdue: 0 },
      incidents: { total: 0, overdue: 0 }, equipment: { total: 0, overdue: 0 },
      risks: { total: 0, overdue: 0, high: 0 }
    };
    (state.permits || []).forEach(function (p) {
      out.permits.total++;
      if (M.permitStatus(p, today).key === 'overdue') out.permits.overdue++;
    });
    (state.inspections || []).forEach(function (it) {
      out.inspections.total++;
      if (M.inspectionStatus(it, today).key === 'overdue') out.inspections.overdue++;
    });
    (state.incidents || []).forEach(function (it) {
      out.incidents.total++;
      if (M.incidentStatus(it, today).key === 'overdue') out.incidents.overdue++;
    });
    (state.equipment || []).forEach(function (it) {
      out.equipment.total++;
      if (M.equipmentStatus(it, today).key === 'overdue') out.equipment.overdue++;
    });
    (state.risks || []).forEach(function (it) {
      out.risks.total++;
      if (M.riskStatus(it, today).key === 'overdue') out.risks.overdue++;
      var rk = M.riskScore(it.probability, it.severity).key;
      if (it.status !== 'closed' && (rk === 'high' || rk === 'critical')) out.risks.high++;
    });
    return out;
  }

  function renderDashboard(ctx) {
    var s = ctx.summary;
    var c = s.counts;
    var adm = s.admission;
    var today = ctx.today;
    var greetingText = greeting() + ', ' + state.company.userName;

    var attention = state.employees.map(function (emp) {
      return { emp: emp, st: s.admissionByEmployee[emp.id] };
    }).filter(function (x) { return x.st.code !== 'admitted'; }).sort(function (a, b) {
      var rank = { blocked: 0, unknown: 1, expiring: 2 };
      var d = (rank[a.st.code] || 9) - (rank[b.st.code] || 9);
      if (d) return d;
      var da = a.st.issues[0] ? a.st.issues[0].days : 9999;
      var db = b.st.issues[0] ? b.st.issues[0].days : 9999;
      return da - db;
    });

    var urgent = ctx.deadlines.filter(function (d) { return d.status.key === 'overdue' || d.status.key === 'today' || d.status.key === 'week'; }).slice(0, 7);

    var head = pageHead({
      eyebrow: 'Обзор · ' + esc(M.longDate(today)),
      titleHtml: esc(greetingText),
      subtitle: 'Площадка «' + esc(state.company.site || '') + '» · ' + pluralCount(state.employees.length, 'работник', 'работника', 'работников') + ' · ' + unitsPresent().length + ' подразделений. Вот что требует внимания сегодня.',
      actions: '<a class="btn btn-ghost" href="#/reports">' + icon('chart', 16) + ' Отчёт руководителю</a>' +
        '<button class="btn btn-ghost" data-action="build-form" data-form="weekly-plan">' + icon('print', 16) + ' План на неделю</button>' +
        '<button class="btn btn-primary" data-action="new-worker">' + icon('plus', 16) + ' Добавить работника</button>'
    });

    var alert = '';
    if (c.overdue) {
      alert = '<div class="alert-bar">' +
        '<span class="alert-mark">' + icon('alert', 19) + '</span>' +
        '<div class="alert-copy"><b>' + c.overdue + ' ' + M.plural(c.overdue, ['срок', 'срока', 'сроков']) + ' просрочено.</b> Начните с них — это первое, что видит проверка и о чём спрашивает директор.</div>' +
        '<a class="alert-link" href="' + hrefFor('deadlines', { period: 'overdue' }) + '">Открыть сроки ' + icon('arrow-right', 15) + '</a>' +
      '</div>';
    }

    var kpis = '<div class="kpi-grid">' +
      kpiCard('overdue', 'Просрочено', c.overdue, 'из ' + c.total + ' действующих сроков', 'danger') +
      kpiCard('today', 'Сегодня', c.today, M.longDate(today), 'today') +
      kpiCard('week', 'Через 1–7 дней', c.week, 'успеть до наступления', 'week') +
      kpiCard('month', 'Через 8–30 дней', c.month, 'планировать заранее', 'month') +
      '</div>';

    var attentionHtml = attention.slice(0, 5).map(function (x) {
      return '<a class="attention-row" href="#/workers/' + encodeURIComponent(x.emp.id) + '">' +
        '<span class="avatar">' + esc(initials(x.emp.fullName)) + '</span>' +
        '<span class="attention-copy"><span class="attention-name">' + esc(x.emp.fullName) + '</span>' +
        '<span class="attention-sub">' + esc(x.emp.position) + ' · ' + esc(x.emp.unit) + '</span>' +
        '<span class="reason-line reason-' + x.st.code + '">' + icon('alert', 13) + ' ' + esc(attentionReason(x.st)) + '</span></span>' +
        admissionPill(x.st) +
      '</a>';
    }).join('');

    var admissionPanel = '<section class="panel">' +
      '<div class="panel-head"><div><div class="panel-kicker">Смена</div><h2 class="panel-title">Допуск на смену</h2></div>' +
      '<a class="panel-link" href="#/admission">Весь список ' + icon('arrow-right', 14) + '</a></div>' +
      '<div class="panel-note"><span><b>' + adm.admitted + '</b> допущено</span><span class="dot-sep">·</span><span><b class="text-danger">' + adm.blocked + '</b> не допущено</span><span class="dot-sep">·</span><span><b>' + adm.expiring + '</b> истекает срок</span></div>' +
      (attentionHtml ? '<div class="attention-list">' + attentionHtml + '</div>' : emptyState('check', 'Все допущены', 'Просроченных и истекающих требований нет.')) +
      (attention.length > 5 ? '<div class="panel-foot"><a class="panel-link" href="#/admission">Ещё ' + (attention.length - 5) + ' ' + M.plural(attention.length - 5, ['работник требует', 'работника требуют', 'работников требуют']) + ' внимания ' + icon('arrow-right', 14) + '</a></div>' : '') +
    '</section>';

    var lightPanel = '<section class="panel">' +
      '<div class="panel-head"><div><div class="panel-kicker">Контроль</div><h2 class="panel-title">Светофор</h2></div></div>' +
      '<div class="light-list">' + ['medical', 'training', 'briefing', 'ppe', 'sout'].map(function (kind) { return lightRow(kind, s); }).join('') + '</div>' +
      '<div class="legend"><span><i class="legend-dot seg-overdue"></i>просрочено</span><span><i class="legend-dot seg-today"></i>сегодня</span><span><i class="legend-dot seg-week"></i>1–7 дней</span><span><i class="legend-dot seg-later"></i>позже</span></div>' +
    '</section>';

    var tableRows = urgent.map(function (d) {
      return '<tr data-href="' + subjectHref(d) + '">' +
        '<td class="nowrap"><div class="due-date">' + esc(M.fmtDate(d.due)) + '</div>' + statusChip(d.status) + '</td>' +
        '<td><a class="person-link" href="' + subjectHref(d) + '">' + esc(d.subjectName) + '</a><div class="cell-sub">' + esc(d.subjectType === 'employee' ? d.unit : d.unit) + '</div></td>' +
        '<td><div class="cell-title">' + esc(d.title) + '</div>' + (d.meta.subtitle ? '<div class="cell-sub">' + esc(d.meta.subtitle) + '</div>' : '') + '</td>' +
        '<td class="td-action">' + actionButtonForDeadline(d) + '</td>' +
      '</tr>';
    }).join('');

    var urgentPanel = '<section class="panel">' +
      '<div class="panel-head"><div><div class="panel-kicker">Календарь</div><h2 class="panel-title">Ближайшие сроки</h2></div>' +
      '<a class="panel-link" href="#/deadlines">Все сроки ' + icon('arrow-right', 14) + '</a></div>' +
      (urgent.length ? '<div class="table-wrap"><table class="data-table compact dash-table"><thead><tr><th>Срок</th><th>Кому</th><th>Что сделать</th><th></th></tr></thead><tbody>' + tableRows + '</tbody></table></div>' :
        '<div class="panel-body">' + emptyState('check', 'На неделю ничего не запланировано', 'Действующие сроки появятся здесь.') + '</div>') +
      '<div class="panel-foot"><span class="panel-foot-text">Показаны сроки со статусом «просрочено», «сегодня» и «1–7 дней».</span></div>' +
    '</section>';

    var logs = (state.log || []).slice(-4).reverse();
    var logPanel = '<section class="panel">' +
      '<div class="panel-head"><div><div class="panel-kicker">Дневник</div><h2 class="panel-title">Последние действия</h2></div></div>' +
      '<ol class="log-list">' + logs.map(function (l) {
        return '<li><span class="log-dot"></span><div><div class="log-text">' + esc(l.text) + '</div><div class="log-time">' + esc(logTime(l.at)) + '</div></div></li>';
      }).join('') + '</ol>' +
      '<div class="panel-foot"><span class="panel-foot-text">В рабочей версии здесь будет полный журнал: кто, когда и что изменил.</span></div>' +
    '</section>';

    var prod = productionOverview(today);
    var prodAny = prod.permits.total || prod.inspections.total || prod.incidents.total || prod.equipment.total || prod.risks.total;
    var prodCards = [
      { id: 'permits', icon: 'shield', label: 'Наряды-допуски', value: prod.permits.overdue, sub: 'просрочено · всего ' + prod.permits.total },
      { id: 'inspections', icon: 'clipboard', label: 'Проверки и обходы', value: prod.inspections.overdue, sub: 'просрочено · всего ' + prod.inspections.total },
      { id: 'incidents', icon: 'alert', label: 'Происшествия', value: prod.incidents.overdue, sub: 'срок истёк · всего ' + prod.incidents.total },
      { id: 'equipment', icon: 'briefcase', label: 'Оборудование', value: prod.equipment.overdue, sub: 'проверка просрочена · всего ' + prod.equipment.total },
      { id: 'risks', icon: 'chart', label: 'Оценка рисков', value: prod.risks.overdue, sub: 'срок истёк · высоких ' + prod.risks.high }
    ].map(function (x) {
      return '<a class="prod-card' + (x.value ? ' is-danger' : '') + '" href="#/' + x.id + '">' +
        '<span class="prod-icon">' + icon(x.icon, 18) + '</span><span class="prod-copy"><b>' + x.value + '</b>' +
        '<span>' + esc(x.label) + '</span><small>' + esc(x.sub) + '</small></span></a>';
    }).join('');
    var prodPanel = prodAny ? '<section class="panel prod-panel"><div class="panel-head"><div><div class="panel-kicker">Производство</div><h2 class="panel-title">Оперативный контроль</h2></div></div>' +
      '<div class="panel-body"><div class="prod-grid">' + prodCards + '</div></div></section>' : '';

    return head + alert + dailyStrip(today) + kpis +
      '<div class="dash-grid">' + admissionPanel + lightPanel + '</div>' +
      '<div class="dash-grid">' + urgentPanel + logPanel + '</div>' + prodPanel;
  }

  /* ───────────────────────── Допуск на смену ───────────────────────── */

  function renderAdmission(ctx) {
    var s = ctx.summary;
    var f = route.query.filter || 'all';
    var allowed = { all: 1, blocked: 1, expiring: 1, admitted: 1, unknown: 1 };
    if (!allowed[f]) f = 'all';
    var rank = { blocked: 0, unknown: 1, expiring: 2, admitted: 3 };
    var all = state.employees.map(function (emp) {
      return { emp: emp, st: s.admissionByEmployee[emp.id] || { code: 'unknown', label: 'Нет данных', issues: [] } };
    }).sort(function (a, b) {
      var d = (rank[a.st.code] == null ? 9 : rank[a.st.code]) - (rank[b.st.code] == null ? 9 : rank[b.st.code]);
      if (d) return d;
      return a.emp.fullName.localeCompare(b.emp.fullName, 'ru');
    });
    var defs = [
      { id: 'all', label: 'Все', n: all.length },
      { id: 'blocked', label: 'Не допущены', n: s.admission.blocked },
      { id: 'expiring', label: 'Истекают', n: s.admission.expiring },
      { id: 'admitted', label: 'Допущены', n: s.admission.admitted },
      { id: 'unknown', label: 'Нет данных', n: s.admission.unknown }
    ];
    var chips = '<div class="chips" aria-label="Фильтр по статусу допуска">' + defs.map(function (d) {
      return '<a class="chip' + (f === d.id ? ' is-active' : '') + '" href="' + hrefFor('admission', { filter: d.id }) + '">' + esc(d.label) + '<span class="chip-n">' + d.n + '</span></a>';
    }).join('') + '</div>';

    var shown = f === 'all' ? all : all.filter(function (x) { return x.st.code === f; });
    var units = unitsPresent();
    var groups = units.map(function (unit) {
      return { unit: unit, items: shown.filter(function (x) { return x.emp.unit === unit; }) };
    }).filter(function (g) { return g.items.length; });

    var body = groups.map(function (g) {
      return '<section class="unit-group"><div class="unit-head"><h2>' + esc(g.unit) + '</h2><span>' + pluralCount(g.items.length, 'работник', 'работника', 'работников') + '</span></div>' +
        '<div class="admission-list">' + g.items.map(function (x) {
          var st = x.st;
          var reasonIcon = st.code === 'admitted' ? 'check' : 'alert';
          return '<a class="admission-row" href="#/workers/' + encodeURIComponent(x.emp.id) + '">' +
            '<span class="avatar">' + esc(initials(x.emp.fullName)) + '</span>' +
            '<span class="adm-copy"><span class="attention-name">' + esc(x.emp.fullName) + '</span>' +
            '<span class="attention-sub">' + esc(x.emp.position) + ' · таб. № ' + esc(x.emp.personnelNo) + '</span>' +
            '<span class="reason-line reason-' + st.code + '">' + icon(reasonIcon, 13) + ' ' + esc(attentionReason(st)) + '</span></span>' +
            admissionPill(st) + '<span class="adm-arrow">' + icon('chevron-right', 18) + '</span>' +
          '</a>';
        }).join('') + '</div></section>';
    }).join('');

    return pageHead({
      eyebrow: 'Контроль · перед сменой',
      title: 'Допуск на смену',
      subtitle: 'Кто может выйти в смену по внесённым медосмотрам, обучению, инструктажам и СИЗ. Статус — расчёт программы, решение о допуске принимает работодатель.',
      actions: '<button class="btn btn-ghost" data-action="print">' + icon('print', 16) + ' Печать списка</button>' +
        '<button class="btn btn-primary" data-action="new-worker">' + icon('plus', 16) + ' Добавить работника</button>'
    }) + chips +
      (body || '<section class="panel">' + emptyState('check', 'По этому фильтру никого нет', 'Измените фильтр или внесите данные о работниках.') + '</section>') +
      '<p class="fineprint">Статус «Нет данных» означает, что запись не внесена, — это не «допущен». Программа не ставит отметки автоматически и не хранит медицинские диагнозы: только годность, ограничения и реквизиты заключения.</p>';
  }

  /* ───────────────────────── Работники ───────────────────────── */

  function renderWorkers(ctx) {
    var q = route.query.q || '';
    var all = state.employees.slice().sort(function (a, b) { return a.fullName.localeCompare(b.fullName, 'ru'); });
    var rows = all.map(function (emp) {
      var st = ctx.summary.admissionByEmployee[emp.id] || { code: 'unknown', label: 'Нет данных', issues: [] };
      var next = ctx.deadlines.filter(function (d) { return d.subjectType === 'employee' && d.subjectId === emp.id; })[0] || null;
      return { emp: emp, st: st, next: next };
    });
    var units = unitsPresent();

    var unitOptions = '<option value="">Все подразделения</option>' + units.map(function (u) { return '<option value="' + esc(u) + '">' + esc(u) + '</option>'; }).join('');
    var tableRows = rows.map(function (x) {
      var emp = x.emp;
      var search = norm([emp.fullName, emp.position, emp.unit, emp.personnelNo].join(' '));
      var nextHtml = x.next
        ? '<div class="due-date">' + esc(M.fmtDate(x.next.due)) + '</div>' + statusChip(x.next.status) + '<div class="cell-sub">' + esc(x.next.title) + '</div>'
        : '<span class="muted">нет сроков</span>';
      return '<tr data-href="#/workers/' + encodeURIComponent(emp.id) + '" data-search="' + esc(search) + '" data-unit="' + esc(emp.unit) + '" data-admission="' + esc(x.st.code) + '">' +
        '<td><div class="worker-cell"><span class="avatar avatar-sm">' + esc(initials(emp.fullName)) + '</span><span><a class="person-link" href="#/workers/' + encodeURIComponent(emp.id) + '">' + esc(emp.fullName) + '</a><span class="cell-sub">Таб. № ' + esc(emp.personnelNo) + '</span></span></div></td>' +
        '<td><div class="cell-title">' + esc(emp.position) + '</div><div class="cell-sub">' + esc(emp.unit) + '</div></td>' +
        '<td>' + admissionPill(x.st) + '</td>' +
        '<td>' + nextHtml + '</td>' +
        '<td class="td-chevron">' + icon('chevron-right', 16) + '</td>' +
      '</tr>';
    }).join('');

    return pageHead({
      eyebrow: 'Люди · реестр',
      title: 'Работники',
      subtitle: 'Карточка каждого работника: сроки обучения, инструктажей, медосмотров, СИЗ и допуск к смене. Импорт из Excel появится на следующем этапе.',
      actions: '<button class="btn btn-primary" data-action="new-worker">' + icon('plus', 16) + ' Добавить работника</button>'
    }) +
      '<div class="toolbar">' +
        '<label class="search-field">' + icon('search', 16) + '<input id="workerSearch" type="search" placeholder="Фамилия, должность, табельный номер" value="' + esc(q) + '" aria-label="Поиск работника"></label>' +
        '<label class="select-field"><span class="sr-only">Подразделение</span><select id="workerUnit" aria-label="Подразделение">' + unitOptions + '</select></label>' +
        '<label class="select-field"><span class="sr-only">Статус допуска</span><select id="workerAdmission" aria-label="Статус допуска">' +
          '<option value="">Любой допуск</option><option value="admitted">Допущен</option><option value="expiring">Истекает срок</option><option value="blocked">Не допущен</option><option value="unknown">Нет данных</option>' +
        '</select></label>' +
        '<span class="toolbar-count" id="workerCount"></span>' +
      '</div>' +
      '<section class="panel flush">' +
        '<div class="table-wrap"><table class="data-table workers-table" id="workersTable">' +
          '<thead><tr><th>Работник</th><th>Должность и подразделение</th><th>Допуск</th><th>Ближайший срок</th><th></th></tr></thead>' +
          '<tbody>' + tableRows +
            '<tr id="workerEmpty" hidden><td colspan="5"><div class="table-empty">' + icon('search', 22) + '<b>Никого не нашли</b><span>Измените запрос или сбросьте фильтры.</span></div></td></tr>' +
          '</tbody>' +
        '</table></div>' +
      '</section>' +
      '<p class="fineprint">Нажмите на строку, чтобы открыть карточку. Список отсортирован по алфавиту; поиск и фильтры работают без перезагрузки страницы.</p>';
  }

  /* ───────────────────────── Карточка работника ───────────────────────── */

  function recView(rec, today) {
    var due = M.recordDue(rec);
    if (!due) {
      if (rec.completedAt) return { hasDue: false, code: 'done', label: 'Выполнено', tone: 'st-done' };
      return { hasDue: false, code: 'unknown', label: 'Нет данных', tone: 'st-missing' };
    }
    var st = M.statusOf(due, today);
    if (!rec.completedAt) {
      return {
        hasDue: true, st: st, due: due, missing: true,
        code: st.key === 'overdue' ? 'blocked' : 'unknown',
        tone: st.key === 'overdue' ? 'st-overdue' : 'st-missing'
      };
    }
    if (st.key === 'overdue') return { hasDue: true, st: st, due: due, missing: false, code: 'blocked', tone: 'st-overdue' };
    if (st.key === 'today' || st.key === 'week') return { hasDue: true, st: st, due: due, missing: false, code: 'soon', tone: 'st-' + st.key };
    return { hasDue: true, st: st, due: due, missing: false, code: 'ok', tone: 'st-' + st.key };
  }

  function sortRecords(recs) {
    return recs.slice().sort(function (a, b) {
      var da = M.recordDue(a) || '9999-12-31';
      var db = M.recordDue(b) || '9999-12-31';
      if (da !== db) return da < db ? -1 : 1;
      return String(a.title).localeCompare(String(b.title), 'ru');
    });
  }

  function aggregateRecords(recs, today) {
    if (!recs.length) return { code: 'none', label: 'Нет требований', note: '' };
    var views = recs.map(function (r) { return recView(r, today); });
    var overdue = views.filter(function (v) { return v.hasDue && v.st.key === 'overdue'; });
    var soon = views.filter(function (v) { return v.code === 'soon'; });
    var missing = recs.filter(function (r) { return !r.completedAt; });
    var dated = recs.filter(function (r) { return M.recordDue(r); }).sort(function (a, b) {
      return M.recordDue(a) < M.recordDue(b) ? -1 : 1;
    });
    var nearest = dated.length ? M.recordDue(dated[0]) : null;
    if (overdue.length) return { code: 'blocked', label: overdue.length + ' просрочено', note: 'требований: ' + recs.length };
    if (missing.length) return { code: 'unknown', label: 'Нет отметок: ' + missing.length, note: 'нужно внести документы' };
    if (soon.length) return { code: 'soon', label: 'Скоро срок', note: 'ближайший — ' + M.fmtDate(nearest) };
    if (nearest) return { code: 'ok', label: 'В порядке', note: 'ближайший — ' + M.fmtDate(nearest) };
    return { code: 'ok', label: 'Всё закрыто', note: 'следующих сроков нет' };
  }

  function recDocument(rec) {
    var doc = rec.document;
    if (!doc || !doc.no) return 'Документ не внесён';
    return '№ ' + esc(doc.no) + (doc.issuedAt ? ' от ' + esc(M.fmtDate(doc.issuedAt)) : '') + (doc.place ? ' · ' + esc(doc.place) : '');
  }

  function recordRow(emp, rec, today) {
    var v = recView(rec, today);
    var due = M.recordDue(rec);
    var chip;
    if (v.hasDue) {
      chip = statusChip(v.st) + (v.missing ? ' <span class="miss-flag">не отмечено</span>' : '');
    } else if (v.code === 'done') {
      chip = '<span class="status-chip st-done">Выполнено</span>';
    } else {
      chip = '<span class="status-chip st-missing">Нет данных</span>';
    }
    var action = '';
    if (v.hasDue || !rec.completedAt) {
      action = '<button class="btn btn-xs btn-soft" data-action="open-complete" data-type="employee" data-id="' + esc(emp.id) + '" data-rec="' + esc(rec.id) + '">' +
        icon('check', 13) + ' ' + (rec.completedAt ? 'Отметить снова' : 'Отметить выполнено') + '</button>';
    }
    var subtitle = (rec.subtitle ? esc(rec.subtitle) + ' · ' : '') +
      (rec.completedAt ? 'Событие: ' + esc(M.fmtDate(rec.completedAt)) : 'Событие не отмечено') + ' · ' + recDocument(rec);
    return '<article class="record-row">' +
      '<span class="record-kind kind-' + esc(rec.kind) + '">' + icon(kindIcon(rec.kind), 19) + '</span>' +
      '<div class="record-body"><div class="record-title">' + esc(rec.title) + (rec.kind === 'training' && rec.program ? ' ' + programLink(rec.program, 'текст программы') : '') + (rec.norm ? ' <span class="record-norm">' + esc(rec.norm) + '</span>' : '') + '</div>' +
      '<div class="record-meta">' + subtitle + '</div></div>' +
      '<div class="record-side"><div class="record-due">' + (due ? 'Срок: ' + esc(M.fmtDate(due)) : (rec.completedAt ? 'Закрыто ' + esc(M.fmtDate(rec.completedAt)) : '—')) + '</div>' +
      '<div class="record-status">' + chip + '</div>' + action + '</div>' +
    '</article>';
  }

  function renderRecordList(emp, recs, today, emptyTitle, emptyText) {
    if (!recs.length) return '<section class="panel">' + emptyState('file', emptyTitle || 'Требований пока нет', emptyText || 'Добавьте запись — она появится здесь.') + '</section>';
    return '<div class="record-list">' + sortRecords(recs).map(function (rec) { return recordRow(emp, rec, today); }).join('') + '</div>';
  }

  function stopBlock(emp, ad) {
    if (ad.code === 'admitted') return '';
    var title = ad.code === 'blocked' ? 'Есть препятствия для допуска' : ad.code === 'expiring' ? 'Сроки истекают в ближайшие 7 дней' : 'Не все отметки внесены';
    var text = ad.code === 'blocked' ? 'Пока просрочка не закрыта, работник остаётся в красной зоне.' : ad.code === 'expiring' ? 'Успейте провести процедуру до наступления срока.' : 'Без внесённой записи программа не считает допуск подтверждённым.';
    var issues = ad.issues.slice(0, 5).map(function (d) {
      return '<li><a href="#/workers/' + encodeURIComponent(emp.id) + '?tab=' + tabForKind(d.kind) + '">' + esc(d.title) + '</a><span>' + esc(d.status.label) + '</span></li>';
    }).join('');
    return '<div class="stop-block stop-' + ad.code + '">' +
      '<div class="stop-mark">' + icon('alert', 20) + '</div>' +
      '<div class="stop-copy"><b>' + title + '</b><span>' + text + '</span></div>' +
      '<ul class="stop-issues">' + issues + '</ul>' +
      (ad.issues.length > 5 ? '<div class="stop-more">и ещё ' + (ad.issues.length - 5) + '</div>' : '') +
    '</div>';
  }

  function workerTabs(emp, active, recs) {
    var tabs = [
      { id: 'summary', label: 'Сводка' },
      { id: 'training', label: 'Обучение и инструктажи', n: recs.filter(function (r) { return r.kind === 'training' || r.kind === 'briefing'; }).length },
      { id: 'medical', label: 'Медосмотры', n: recs.filter(function (r) { return r.kind === 'medical'; }).length },
      { id: 'ppe', label: 'СИЗ', n: recs.filter(function (r) { return r.kind === 'ppe'; }).length },
      { id: 'sout', label: 'СОУТ' }
    ];
    return '<nav class="worker-tabs" aria-label="Разделы карточки">' + tabs.map(function (t) {
      return '<a class="worker-tab' + (active === t.id ? ' is-active' : '') + '" href="#/workers/' + encodeURIComponent(emp.id) + '?tab=' + t.id + '">' + esc(t.label) +
        (t.n != null ? '<span class="tab-n">' + t.n + '</span>' : '') + '</a>';
    }).join('') + '</nav>';
  }

  function workplaceSoutView(wp, today) {
    var st = M.statusOf(wp.validUntil, today);
    var staff = state.employees.filter(function (e) { return e.positionId === wp.positionId; }).length;
    return '<section class="panel sout-single">' +
      '<div class="panel-head"><div><div class="panel-kicker">Условия труда</div><h2 class="panel-title">Рабочее место: ' + esc(wp.name) + '</h2></div>' +
      '<a class="panel-link" href="#/sout">Все рабочие места ' + icon('arrow-right', 14) + '</a></div>' +
      '<div class="sout-single-body">' +
        '<div class="sout-top"><span class="class-badge class-' + esc(String(wp.conditionsClass).replace('.', '-')) + '">' + esc(wp.conditionsClass) + '</span>' +
          '<div><div class="sout-class-name">' + esc(classTitle(wp.conditionsClass)) + '</div><div class="cell-sub">' + esc(wp.unit) + ' · ' + pluralCount(staff, 'работник', 'работника', 'работников') + '</div></div>' +
          statusChip(st) +
        '</div>' +
        '<div class="detail-grid">' +
          '<div><span>Факторы</span><b>' + esc(wp.factors) + '</b></div>' +
          '<div><span>Оценка проведена</span><b>' + esc(M.fmtDate(wp.assessmentDate)) + '</b></div>' +
          '<div><span>Действует до</span><b>' + esc(M.fmtDate(wp.validUntil)) + '</b></div>' +
          '<div><span>Отчёт</span><b>' + (wp.document && wp.document.no ? '№ ' + esc(wp.document.no) + ' от ' + esc(M.fmtDate(wp.document.issuedAt)) : 'не внесён') + '</b></div>' +
        '</div>' +
        '<div class="guarantee"><span>Гарантии и компенсации</span><b>' + esc(wp.guarantees || '—') + '</b></div>' +
        '<div class="panel-foot panel-foot-action"><button class="btn btn-primary" data-action="open-complete" data-type="workplace" data-id="' + esc(wp.id) + '" data-rec="sout">' + icon('refresh', 15) + ' Отметить новую оценку</button>' +
        '<span class="panel-foot-text">Новая дата — через 60 месяцев после проведения оценки.</span></div>' +
      '</div>' +
    '</section>';
  }

  function renderWorker(ctx, id) {
    var emp = findEmployee(id);
    if (!emp) return renderNotFound('Работник не найден', 'Проверьте ссылку или вернитесь к реестру.');
    var today = ctx.today;
    var ad = ctx.summary.admissionByEmployee[emp.id] || { code: 'unknown', label: 'Нет данных', issues: [] };
    var tab = route.query.tab || 'summary';
    if (['summary', 'training', 'medical', 'ppe', 'sout'].indexOf(tab) < 0) tab = 'summary';
    var wp = workplaceOfEmployee(emp);

    var hero = '<a class="back-link" href="#/workers">' + icon('arrow-left', 14) + ' Все работники</a>' +
      '<section class="worker-hero panel">' +
        '<span class="avatar avatar-xl">' + esc(initials(emp.fullName)) + '</span>' +
        '<div class="worker-main"><div class="eyebrow">Работник · табельный № ' + esc(emp.personnelNo) + '</div>' +
          '<h1 class="worker-name">' + esc(emp.fullName) + '</h1>' +
          '<div class="worker-sub">' + esc(emp.position) + ' · ' + esc(emp.unit) + ' · принят ' + esc(M.longDate(emp.hireDate)) + '</div>' +
        '</div>' +
        '<div class="worker-adm"><span class="worker-adm-label">Допуск</span>' + admissionPill(ad) + '</div>' +
      '</section>';

    var tabContent = '';
    if (tab === 'summary') {
      var groups = [
        { name: 'Обучение', kinds: ['training'], tab: 'training', icon: 'book' },
        { name: 'Инструктажи', kinds: ['briefing'], tab: 'training', icon: 'clipboard' },
        { name: 'Медосмотр', kinds: ['medical'], tab: 'medical', icon: 'heart' },
        { name: 'СИЗ', kinds: ['ppe'], tab: 'ppe', icon: 'hardhat' }
      ];
      var statCards = groups.map(function (g) {
        var recs = emp.records.filter(function (r) { return g.kinds.indexOf(r.kind) >= 0; });
        var a = aggregateRecords(recs, today);
        return '<a class="stat-card stat-' + a.code + '" href="#/workers/' + encodeURIComponent(emp.id) + '?tab=' + g.tab + '">' +
          '<span class="stat-head"><span class="stat-icon">' + icon(g.icon, 16) + '</span><span>' + g.name + '</span><span class="stat-arrow">' + icon('arrow-right', 13) + '</span></span>' +
          '<span class="stat-value">' + esc(a.label) + '</span><span class="stat-note">' + esc(a.note) + '</span>' +
        '</a>';
      }).join('');
      var nearestRecs = sortRecords(emp.records).filter(function (r) { return M.recordDue(r); }).slice(0, 4);
      var nearestHtml = nearestRecs.length
        ? '<div class="record-list">' + nearestRecs.map(function (r) { return recordRow(emp, r, today); }).join('') + '</div>'
        : '<div class="panel-body">' + emptyState('check', 'Действующих сроков нет', 'Все требования закрыты или ещё не назначены.') + '</div>';
      var conditions = '';
      if (wp) {
        var ws = M.statusOf(wp.validUntil, today);
        conditions = '<section class="panel conditions-panel">' +
          '<div class="panel-head"><div><div class="panel-kicker">Условия труда</div><h2 class="panel-title">Рабочее место и СОУТ</h2></div>' +
          '<a class="panel-link" href="#/workers/' + encodeURIComponent(emp.id) + '?tab=sout">Подробно ' + icon('arrow-right', 14) + '</a></div>' +
          '<div class="conditions-body"><div class="conditions-class"><span class="class-badge class-' + esc(String(wp.conditionsClass).replace('.', '-')) + '">' + esc(wp.conditionsClass) + '</span>' +
          '<div><b>' + esc(classTitle(wp.conditionsClass)) + '</b><span>СОУТ действует до ' + esc(M.fmtDate(wp.validUntil)) + ' · ' + esc(ws.label) + '</span></div></div>' +
          '<div class="conditions-row"><span>Факторы</span><b>' + esc(wp.factors) + '</b></div>' +
          '<div class="conditions-row"><span>Гарантии</span><b>' + esc(wp.guarantees || '—') + '</b></div></div>' +
        '</section>';
      }
      tabContent = '<div class="stat-grid">' + statCards + '</div>' +
        '<section class="panel flush"><div class="panel-head panel-head-pad"><div><div class="panel-kicker">Что делать дальше</div><h2 class="panel-title">Ближайшие сроки</h2></div>' +
        '<a class="panel-link" href="#/workers/' + encodeURIComponent(emp.id) + '?tab=training">Все требования ' + icon('arrow-right', 14) + '</a></div>' + nearestHtml + '</section>' +
        conditions;
    } else if (tab === 'training') {
      tabContent = renderRecordList(emp, emp.records.filter(function (r) { return r.kind === 'training' || r.kind === 'briefing'; }), today, 'Обучение и инструктажи не назначены');
    } else if (tab === 'medical') {
      tabContent = renderRecordList(emp, emp.records.filter(function (r) { return r.kind === 'medical'; }), today, 'Медосмотр не назначен');
    } else if (tab === 'ppe') {
      tabContent = renderRecordList(emp, emp.records.filter(function (r) { return r.kind === 'ppe'; }), today, 'СИЗ не назначены');
    } else if (tab === 'sout') {
      tabContent = wp ? workplaceSoutView(wp, today) : '<section class="panel">' + emptyState('clipboard', 'Рабочее место не найдено', 'Для этой должности ещё не создана карточка СОУТ.') + '</section>';
    }

    var quickPrint = '<section class="worker-print-bar" aria-label="Быстрая печать документов работника">' +
      '<span class="worker-print-label">' + icon('print', 16) + ' Печать по работнику:</span>' +
      '<button type="button" class="btn btn-xs btn-ghost" data-action="print-worker-form" data-id="' + esc(emp.id) + '" data-form="napravlenie">' + icon('file', 13) + ' Направление на медосмотр</button>' +
      '<button type="button" class="btn btn-xs btn-ghost" data-action="print-worker-form" data-id="' + esc(emp.id) + '" data-form="ppe-card">' + icon('hardhat', 13) + ' Карточка СИЗ</button>' +
      '<button type="button" class="btn btn-xs btn-ghost" data-action="print-worker-form" data-id="' + esc(emp.id) + '" data-form="sout-acknowledgement">' + icon('clipboard', 13) + ' Лист СОУТ</button>' +
      '<button type="button" class="btn btn-xs btn-soft" data-action="print-worker-package" data-id="' + esc(emp.id) + '">' + icon('print', 13) + ' Все документы</button>' +
    '</section>';
    return hero + quickPrint + stopBlock(emp, ad) + workerTabs(emp, tab, emp.records) + tabContent +
      '<p class="fineprint">В карточке хранятся только сведения, нужные для допуска: реквизиты заключений и протоколов, годность и ограничения. Медицинские диагнозы в программу не вносятся.</p>';
  }

  /* ───────────────────────── Журналы требований ───────────────────────── */

  var REGISTRY = {
    training: {
      kinds: ['training', 'briefing'], title: 'Обучение и инструктажи', eyebrow: 'Люди · требования', icon: 'book',
      subtitle: 'Программы обучения, инструктажи и проверка знаний. В демо — программы А и Б, повторный инструктаж раз в 6 месяцев.',
      dateHead: 'Проверка знаний', tab: 'training'
    },
    medical: {
      kinds: ['medical'], title: 'Медосмотры', eyebrow: 'Люди · допуск по здоровью', icon: 'heart',
      subtitle: 'Сроки периодических медосмотров. Диагнозы не хранятся: только годность по внесённым заключениям и реквизиты документов.',
      dateHead: 'Осмотр', tab: 'medical'
    },
    ppe: {
      kinds: ['ppe'], title: 'СИЗ', eyebrow: 'Люди · средства защиты', icon: 'hardhat',
      subtitle: 'Что выдано, по какой норме и когда менять. Нормы и сроки носки в демо упрощены.',
      dateHead: 'Выдано', tab: 'ppe'
    }
  };

  function renderRegistry(ctx, cfg) {
    var all = ctx.deadlines.filter(function (d) {
      return d.subjectType === 'employee' && cfg.kinds.indexOf(d.kind) >= 0;
    });
    var period = route.query.period || 'all';
    if (['all', 'overdue', 'today', 'week', 'month', 'later'].indexOf(period) < 0) period = 'all';
    var list = all.filter(function (d) { return M.periodFilter(d, period); });
    var units = unitsPresent();
    var overdue = all.filter(function (d) { return d.status.key === 'overdue'; }).length;
    var soon = all.filter(function (d) { return d.status.key === 'today' || d.status.key === 'week'; }).length;

    var rows = list.map(function (d) {
      var workerHref = '#/workers/' + encodeURIComponent(d.subjectId) + '?tab=' + cfg.tab;
      var search = norm([d.subjectName, d.unit, d.title, d.position, d.meta.norm || ''].join(' '));
      var progCode = d.kind === 'training' && d.meta ? d.meta.program : '';
      return '<tr data-href="' + workerHref + '" data-search="' + esc(search) + '" data-unit="' + esc(d.unit) + '">' +
        '<td><div class="worker-cell"><span class="avatar avatar-sm">' + esc(initials(d.subjectName)) + '</span><span><a class="person-link" href="' + workerHref + '">' + esc(d.subjectName) + '</a><span class="cell-sub">' + esc(d.position) + '</span></span></div></td>' +
        '<td><div class="cell-title">' + esc(d.title) + (progCode ? ' ' + programLink(progCode, 'текст программы') : '') + '</div><div class="cell-sub">' + esc(d.meta.norm || d.meta.subtitle || d.kindLabel) + '</div></td>' +
        '<td><div class="cell-title">' + (d.completedAt ? esc(M.fmtDate(d.completedAt)) : '<span class="muted">не отмечено</span>') + '</div><div class="cell-sub">' + deadlineDocText(d) + '</div></td>' +
        '<td><div class="due-date">' + esc(M.fmtDate(d.due)) + '</div><div class="cell-sub">цикл ' + d.periodMonths + ' мес.</div></td>' +
        '<td>' + deadlineStatusCell(d) + '</td>' +
        '<td class="td-action">' + actionButtonForDeadline(d, 'Отметить') + '</td>' +
      '</tr>';
    }).join('');

    var toolbar = '<div class="toolbar">' +
      '<label class="search-field">' + icon('search', 16) + '<input id="regSearch" type="search" placeholder="Найти работника или требование" aria-label="Поиск по журналу"></label>' +
      '<label class="select-field"><span class="sr-only">Подразделение</span><select id="regUnit" aria-label="Подразделение"><option value="">Все подразделения</option>' +
        units.map(function (u) { return '<option value="' + esc(u) + '">' + esc(u) + '</option>'; }).join('') +
      '</select></label>' +
      '<span class="toolbar-count" id="regCount"></span>' +
    '</div>';

    return pageHead({
      eyebrow: cfg.eyebrow,
      title: cfg.title,
      subtitle: cfg.subtitle + '<br><span class="sub-metrics">' + all.length + ' ' + M.plural(all.length, ['требование', 'требования', 'требований']) +
        ' · <b class="text-danger">' + overdue + ' просрочено</b> · ' + soon + ' в ближайшие 7 дней</span>',
      actions: (route.view === 'training' ? '<button type="button" class="btn btn-ghost" data-action="build-form" data-form="briefing-intro-journal">' + icon('print', 16) + ' Журнал вводного инструктажа</button>' : '') + (route.view === 'ppe' ? '<button type="button" class="btn btn-ghost" data-action="build-form" data-form="ppe-issue-journal">' + icon('print', 16) + ' Журнал выдачи СИЗ</button>' : '') + '<button class="btn btn-ghost" data-action="print">' + icon('print', 16) + ' Печать</button>'
    }) + periodChips(route.view, all, period, {}) + toolbar +
      '<section class="panel flush"><div class="table-wrap"><table class="data-table registry-table" id="regTable">' +
        '<thead><tr><th>Работник</th><th>Требование</th><th>' + esc(cfg.dateHead) + '</th><th>Срок</th><th>Статус</th><th></th></tr></thead>' +
        '<tbody>' + rows +
          '<tr id="regEmpty" hidden><td colspan="6"><div class="table-empty">' + icon('search', 22) + '<b>Ничего не найдено</b><span>Измените запрос, подразделение или период.</span></div></td></tr>' +
        '</tbody>' +
      '</table></div></section>' +
      '<p class="fineprint">Нажмите на строку, чтобы открыть карточку работника. Кнопка «Отметить» вносит дату и документ и пересчитывает следующий срок.</p>';
  }

  function deadlineDocText(d) {
    var doc = d.meta && d.meta.document;
    if (!doc || !doc.no) return '<span class="muted">документ не внесён</span>';
    return '№ ' + esc(doc.no) + (doc.place ? ' · ' + esc(doc.place) : '');
  }

  function deadlineStatusCell(d) {
    return '<div class="status-cell">' + statusChip(d.status) + (d.subjectType === 'employee' && !d.completedAt ? ' <span class="miss-flag">не отмечено</span>' : '') + '</div>';
  }

  /* ───────────────────────── Сроки ───────────────────────── */

  function renderDeadlines(ctx) {
    var all = ctx.deadlines;
    var period = route.query.period || 'all';
    if (['all', 'overdue', 'today', 'week', 'month', 'later'].indexOf(period) < 0) period = 'all';
    var kind = route.query.kind || 'all';
    var kinds = ['training', 'briefing', 'medical', 'ppe', 'sout'];
    if (kind !== 'all' && kinds.indexOf(kind) < 0) kind = 'all';
    var byKind = kind === 'all' ? all : all.filter(function (d) { return d.kind === kind; });
    var list = byKind.filter(function (d) { return M.periodFilter(d, period); });
    var kindTitle = { training: 'Обучение', briefing: 'Инструктажи', medical: 'Медосмотры', ppe: 'СИЗ', sout: 'СОУТ' };

    var rows = list.map(function (d) {
      var workerHref = subjectHref(d);
      var search = norm([d.subjectName, d.unit, d.title, d.meta.norm || '', d.kindLabel].join(' '));
      var cells = '<td><div class="due-date">' + esc(M.fmtDate(d.due)) + '</div><div class="cell-sub">' + esc(d.status.label) + '</div></td>' +
        '<td><a class="person-link" href="' + workerHref + '">' + esc(d.subjectName) + '</a><div class="cell-sub">' + esc(d.unit) + (d.subjectType === 'workplace' ? ' · рабочее место' : '') + '</div></td>' +
        '<td><div class="cell-title">' + esc(d.title) + '</div><div class="cell-sub">' + esc(d.meta.norm || d.meta.subtitle || d.kindLabel) + '</div></td>' +
        '<td><div class="cell-title">' + deadlineDocText(d) + '</div>' + (d.subjectType === 'employee' && !d.completedAt ? '<div class="cell-sub miss-flag">запись не внесена</div>' : '') + '</td>' +
        '<td>' + deadlineStatusCell(d) + '</td>' +
        '<td class="td-action">' + actionButtonForDeadline(d, 'Отметить') + '</td>';
      return '<tr data-href="' + workerHref + '" data-search="' + esc(search) + '" data-unit="' + esc(d.unit) + '">' + cells + '</tr>';
    }).join('');

    var head = pageHead({
      eyebrow: 'Контроль · единый календарь',
      title: 'Сроки',
      subtitle: 'Все требования с датами в одном списке: обучение, инструктажи, медосмотры, СИЗ и СОУТ. Просроченные — сверху.',
      actions: '<button class="btn btn-ghost" data-action="print">' + icon('print', 16) + ' Печать</button>'
    });

    var filters = '<div class="filters-line">' +
      '<div class="select-field select-kind"><label for="deadlineKind">Вид требования</label><select id="deadlineKind">' +
        '<option value="all"' + (kind === 'all' ? ' selected' : '') + '>Все виды</option>' +
        kinds.map(function (k) { return '<option value="' + k + '"' + (kind === k ? ' selected' : '') + '>' + kindTitle[k] + '</option>'; }).join('') +
      '</select></div>' +
      '<span class="filters-note">Сейчас показано: <b>' + list.length + '</b> из ' + byKind.length + ' сроков</span>' +
    '</div>';

    return head + periodChips('deadlines', byKind, period, { kind: kind }) + filters +
      '<div class="toolbar">' +
        '<label class="search-field">' + icon('search', 16) + '<input id="regSearch" type="search" placeholder="Найти работника, подразделение или требование" aria-label="Поиск по срокам"></label>' +
        '<span class="toolbar-count" id="regCount"></span>' +
      '</div>' +
      '<section class="panel flush"><div class="table-wrap"><table class="data-table deadlines-table" id="regTable">' +
        '<thead><tr><th>Срок</th><th>Кому / где</th><th>Что сделать</th><th>Основание</th><th>Статус</th><th></th></tr></thead>' +
        '<tbody>' + rows +
          '<tr id="regEmpty" hidden><td colspan="6"><div class="table-empty">' + icon('search', 22) + '<b>Ничего не найдено</b><span>Измените запрос, вид требования или период.</span></div></td></tr>' +
        '</tbody>' +
      '</table></div></section>' +
      '<p class="fineprint">Срок — расчёт по правилу и внесённому документу. Если нет отметки, программа пишет «не отмечено» и не считает требование выполненным.</p>';
  }

  /* ───────────────────────── СОУТ ───────────────────────── */

  function renderSout(ctx) {
    var today = ctx.today;
    var wps = state.workplaces.slice().sort(function (a, b) {
      var sa = M.statusOf(a.validUntil, today).key;
      var sb = M.statusOf(b.validUntil, today).key;
      var rank = { overdue: 0, today: 1, week: 2, month: 3, later: 4 };
      var d = (rank[sa] == null ? 9 : rank[sa]) - (rank[sb] == null ? 9 : rank[sb]);
      if (d) return d;
      return (a.unit + a.name).localeCompare(b.unit + b.name, 'ru');
    });
    var overdue = 0, soon = 0, harmful = 0;
    wps.forEach(function (wp) {
      var k = M.statusOf(wp.validUntil, today).key;
      if (k === 'overdue') overdue++;
      if (k === 'today' || k === 'week') soon++;
      if (String(wp.conditionsClass).charAt(0) !== '1' && String(wp.conditionsClass).charAt(0) !== '2') harmful++;
    });

    var cards = wps.map(function (wp) {
      var st = M.statusOf(wp.validUntil, today);
      var staff = state.employees.filter(function (e) { return e.positionId === wp.positionId; }).length;
      var doc = wp.document && wp.document.no ? '№ ' + esc(wp.document.no) : 'отчёт не внесён';
      return '<article class="wp-card wp-' + st.key + '">' +
        '<div class="wp-head"><span class="class-badge class-' + esc(String(wp.conditionsClass).replace('.', '-')) + '">' + esc(wp.conditionsClass) + '</span>' + statusChip(st) + '</div>' +
        '<h3 class="wp-name">' + esc(wp.name) + '</h3>' +
        '<div class="wp-unit">' + esc(wp.unit) + ' · ' + pluralCount(staff, 'работник', 'работника', 'работников') + '</div>' +
        '<p class="wp-factors">' + esc(wp.factors) + '</p>' +
        '<dl class="wp-meta"><div><dt>Оценка</dt><dd>' + esc(M.fmtDate(wp.assessmentDate)) + '</dd></div><div><dt>Действует до</dt><dd>' + esc(M.fmtDate(wp.validUntil)) + '</dd></div></dl>' +
        '<div class="wp-guarantee">' + esc(wp.guarantees || '—') + '</div>' +
        '<div class="wp-foot"><span class="wp-doc">' + doc + '</span>' +
          '<button class="btn btn-xs btn-soft" data-action="open-complete" data-type="workplace" data-id="' + esc(wp.id) + '" data-rec="sout">' + icon('refresh', 13) + ' Новая оценка</button>' +
        '</div>' +
      '</article>';
    }).join('');

    var summary = '<div class="sout-summary">' +
      '<div class="mini-stat"><span>Рабочих мест</span><b>' + wps.length + '</b></div>' +
      '<div class="mini-stat mini-danger"><span>Просрочено</span><b>' + overdue + '</b></div>' +
      '<div class="mini-stat"><span>Истекает в 7 дней</span><b>' + soon + '</b></div>' +
      '<div class="mini-stat"><span>Класс 3.1 и выше</span><b>' + harmful + '</b></div>' +
    '</div>';

    return pageHead({
      eyebrow: 'Условия труда',
      title: 'СОУТ и рабочие места',
      subtitle: 'Специальная оценка условий труда по рабочим местам: класс, факторы, срок пять лет и положенные гарантии. В демо данные условные.',
      actions: '<button class="btn btn-ghost" data-action="print">' + icon('print', 16) + ' Печать</button>'
    }) + summary + '<div class="wp-grid">' + cards + '</div>' +
      '<p class="fineprint">Срок действия СОУТ берётся из нормы должности (по умолчанию 60 месяцев с даты оценки) и настраивается в разделе «Нормы и сроки». Гарантии и классы нужно сверять с отчётом о СОУТ и действующей редакцией 426-ФЗ; новые правила для малых предприятий вступили в силу 01.09.2026.</p>';
  }

  /* ───────────────────────── Отчёт руководителю ───────────────────────── */

  function findPermit(id) {
    return (state.permits || []).filter(function (p) { return p.id === id; })[0] || null;
  }

  function permitKindOptions(selected) {
    var known = ['Огневые работы', 'Работы на высоте', 'Работы в электроустановках', 'Работы в замкнутых пространствах', 'Земляные работы', 'Другое'];
    if (selected && selected.kind && known.indexOf(selected.kind) < 0) known.push(selected.kind);
    return known.map(function (k) { return '<option value="' + esc(k) + '"' + (selected && selected.kind === k ? ' selected' : '') + '>' + esc(k) + '</option>'; }).join('');
  }

  function permitStatusLabel(p, today) {
    var st = M.permitStatus(p, today);
    return '<span class="permit-chip permit-' + st.key + '">' + esc(st.label) + '</span>';
  }

  function permitFormHtml(p) {
    var isNew = !p;
    var today = M.todayISO();
    p = p || { number: '', kind: 'Огневые работы', title: '', place: '', unit: '', startDate: today, endDate: M.addDays(today, 1), producer: '', responsible: '', permitter: '', crew: '', measures: '', comment: '', status: 'open' };
    return '<form id="permitForm" class="permit-form" novalidate>' +
      '<input type="hidden" name="permitId" value="' + esc(p.id || '') + '">' +
      '<div class="form-grid">' +
        '<label class="field"><span>Номер наряда</span><input name="number" type="text" required maxlength="60" placeholder="например, 12/26" value="' + esc(p.number) + '"></label>' +
        '<label class="field"><span>Вид работ</span><select name="kind">' + permitKindOptions(p) + '</select></label>' +
        '<label class="field span-2"><span>Работа</span><input name="title" type="text" required maxlength="240" placeholder="например, огневые работы на кровле" value="' + esc(p.title) + '"></label>' +
        '<label class="field span-2"><span>Место проведения</span><input name="place" type="text" maxlength="200" placeholder="цех, участок, отметка" value="' + esc(p.place) + '"></label>' +
        '<label class="field"><span>Подразделение</span><input name="unit" type="text" maxlength="120" list="permitUnits" value="' + esc(p.unit) + '"><datalist id="permitUnits">' + unitsPresent().map(function (u) { return '<option value="' + esc(u) + '">'; }).join('') + '</datalist></label>' +
        '<label class="field"><span>Допускающий</span><input name="permitter" type="text" maxlength="140" placeholder="ФИО, должность" value="' + esc(p.permitter) + '"></label>' +
        '<label class="field"><span>Начало работ</span><input name="startDate" type="date" required value="' + esc(p.startDate) + '"></label>' +
        '<label class="field"><span>Окончание работ</span><input name="endDate" type="date" required value="' + esc(p.endDate) + '"></label>' +
        '<label class="field"><span>Производитель работ</span><input name="producer" type="text" maxlength="140" placeholder="ФИО" value="' + esc(p.producer) + '"></label>' +
        '<label class="field"><span>Ответственный руководитель</span><input name="responsible" type="text" maxlength="140" placeholder="ФИО" value="' + esc(p.responsible) + '"></label>' +
        '<label class="field span-2"><span>Состав бригады <em>по одному ФИО или через запятую</em></span><textarea name="crew" rows="2" maxlength="700">' + esc(p.crew) + '</textarea></label>' +
        '<label class="field span-2"><span>Меры безопасности <em>что должно быть сделано до начала работ</em></span><textarea name="measures" rows="4" maxlength="1200">' + esc(p.measures) + '</textarea></label>' +
        '<label class="field span-2"><span>Примечание</span><input name="comment" type="text" maxlength="300" value="' + esc(p.comment) + '"></label>' +
      '</div>' +
      (!isNew && p.status === 'closed' ? '<div class="permit-closed-note">' + icon('check', 15) + ' Наряд закрыт' + (p.closedAt ? ' — ' + esc(logTime(p.closedAt)) : '') + '. Его можно оставить в архиве или исправить описание.</div>' : '') +
      '<div class="form-error" role="alert"></div>' +
      '<div class="doc-submit-row"><button type="submit" class="btn btn-primary">' + icon('check', 16) + ' ' + (isNew ? 'Создать наряд' : 'Сохранить наряд') + '</button>' +
        (!isNew && p.status !== 'closed' ? '<button type="button" class="btn btn-ghost" data-action="close-permit" data-id="' + esc(p.id) + '">' + icon('check', 15) + ' Закрыть наряд</button>' : '') +
        '<span class="doc-submit-note">' + (isNew ? 'Наряд попадёт в список с отметкой о статусе по датам.' : 'Срок действия и статус считаются по датам.') + '</span></div>' +
    '</form>';
  }

  function renderPermits(ctx) {
    var today = ctx.today;
    var list = (state.permits || []).slice().sort(function (a, b) {
      var rank = { overdue: 0, active: 1, planned: 2, draft: 3, closed: 4 };
      var sa = rank[M.permitStatus(a, today).key];
      var sb = rank[M.permitStatus(b, today).key];
      if (sa !== sb) return sa - sb;
      return String(b.startDate || '').localeCompare(String(a.startDate || ''));
    });
    var isNew = route.query.new === '1';
    var selected = (!isNew && route.query.permit) ? findPermit(route.query.permit) : (!isNew ? list[0] || null : null);
    var statusCount = { active: 0, overdue: 0, planned: 0, closed: 0 };
    list.forEach(function (p) { var k = M.permitStatus(p, today).key; if (statusCount[k] != null) statusCount[k]++; });
    var listHtml = list.length ? '<div class="permit-list">' + list.map(function (p) {
      return '<a class="permit-link' + (selected && selected.id === p.id ? ' is-active' : '') + '" href="#/permits?permit=' + encodeURIComponent(p.id) + '">' +
        '<div class="permit-link-top"><b>№ ' + esc(p.number) + '</b>' + permitStatusLabel(p, today) + '</div>' +
        '<span>' + esc(p.kind) + ' · ' + esc(p.title) + '</span>' +
        '<small>' + esc(M.fmtDate(p.startDate)) + ' — ' + esc(M.fmtDate(p.endDate)) + (p.place ? ' · ' + esc(p.place) : '') + '</small></a>';
    }).join('') + '</div>' : emptyState('shield', 'Нарядов пока нет', 'Создайте наряд-допуск: номер, работа, срок и ответственные. Статус будет считаться по датам.');
    var right;
    if (isNew || selected) {
      right = '<section class="panel permit-editor"><div class="panel-head"><div><div class="panel-kicker">' + (isNew ? 'Новый документ' : esc(selected.unit || 'Подразделение')) + '</div><h2 class="panel-title">' + (isNew ? 'Наряд-допуск' : 'Наряд-допуск № ' + esc(selected.number)) + '</h2></div>' + (!isNew ? permitStatusLabel(selected, today) : '') + '</div>' +
        '<div class="panel-body">' + permitFormHtml(selected) + (selected ? '<p class="fineprint">Ответственные, состав бригады и меры безопасности — черновые данные; перед началом работ их проверяет ответственный руководитель. Это не замена установленной форме наряда-допуска.</p>' : '') + '</div></section>';
    } else {
      right = '<section class="panel permit-editor"><div class="panel-body">' + emptyState('shield', 'Выберите наряд или создайте новый', 'Слева — список. Справа появится форма с номером, сроком, ответственным и мерами безопасности.') + '</div></section>';
    }
    return pageHead({
      eyebrow: 'Производство · безопасность работ',
      title: 'Наряды-допуски', subtitle: 'Работы повышенной опасности: номер, место, срок, производитель работ, бригада и меры безопасности. Цвет статуса считается по датам: просроченные — сверху.',
      actions: '<button type="button" class="btn btn-ghost" data-action="build-form" data-form="permits-journal">' + icon('print', 15) + ' Печать журнала</button>' + '<a class="btn btn-primary" href="#/permits?new=1">' + icon('plus', 15) + ' Новый наряд</a>'
    }) +
      '<div class="permit-summary"><span>Действуют: <b>' + statusCount.active + '</b></span><span>Просрочены: <b class="text-danger">' + statusCount.overdue + '</b></span><span>Запланированы: <b>' + statusCount.planned + '</b></span><span>Закрыты: <b>' + statusCount.closed + '</b></span></div>' +
      '<div class="permits-layout"><aside class="panel permits-list"><div class="panel-head"><div><div class="panel-kicker">Журнал</div><h2 class="panel-title">' + list.length + ' ' + M.plural(list.length, ['наряд', 'наряда', 'нарядов']) + '</h2></div></div><div class="panel-body">' + listHtml + '</div></aside>' + right + '</div>';
  }

  function submitPermit(form) {
    var fd = new FormData(form);
    var id = String(fd.get('permitId') || '');
    var number = String(fd.get('number') || '').trim();
    var title = String(fd.get('title') || '').trim();
    var startDate = String(fd.get('startDate') || '');
    var endDate = String(fd.get('endDate') || '');
    if (!number) return showFormError(form, 'Укажите номер наряда.');
    if (title.length < 3) return showFormError(form, 'Укажите работу: что именно выполняется.');
    if (!M.isISODate(startDate) || !M.isISODate(endDate)) return showFormError(form, 'Укажите даты начала и окончания работ.');
    if (endDate < startDate) return showFormError(form, 'Дата окончания не может быть раньше даты начала.');
    var existing = id ? findPermit(id) : null;
    var p = existing || { id: 'PR-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6), status: 'open', createdAt: new Date().toISOString() };
    p.number = number; p.kind = String(fd.get('kind') || 'Другое'); p.title = title;
    p.place = String(fd.get('place') || '').trim(); p.unit = String(fd.get('unit') || '').trim();
    p.startDate = startDate; p.endDate = endDate;
    p.permitter = String(fd.get('permitter') || '').trim(); p.producer = String(fd.get('producer') || '').trim();
    p.responsible = String(fd.get('responsible') || '').trim(); p.crew = String(fd.get('crew') || '').trim();
    p.measures = String(fd.get('measures') || '').trim(); p.comment = String(fd.get('comment') || '').trim();
    p.updatedAt = new Date().toISOString();
    if (!existing) {
      state.permits = Array.isArray(state.permits) ? state.permits : [];
      state.permits.push(p);
      addLog('Создан наряд-допуск № ' + p.number + ': ' + p.kind + ', ' + p.title + '.');
    } else addLog('Изменён наряд-допуск № ' + p.number + '.');
    saveState();
    if (existing) render({ keepScroll: true });
    else location.hash = '#/permits?permit=' + encodeURIComponent(p.id);
    toast(existing ? 'Наряд сохранён.' : 'Наряд-допуск создан.');
  }

  function findInspection(id) {
    return (state.inspections || []).filter(function (it) { return it.id === id; })[0] || null;
  }

  function inspectionKindOptions(selected) {
    var known = ['Обход рабочих мест', 'Плановая проверка', 'Внеплановая проверка', 'Проверка по обращению', 'Проверка подрядчика'];
    if (selected && selected.kind && known.indexOf(selected.kind) < 0) known.push(selected.kind);
    return known.map(function (k) { return '<option value="' + esc(k) + '"' + (selected && selected.kind === k ? ' selected' : '') + '>' + esc(k) + '</option>'; }).join('');
  }

  function inspectionStatusLabel(item, today) {
    var st = M.inspectionStatus(item, today);
    var cls = st.key === 'open' ? 'active' : (st.key === 'closed' ? 'closed' : 'overdue');
    return '<span class="permit-chip permit-' + cls + '">' + esc(st.label) + '</span>';
  }

  function inspectionFormHtml(item) {
    var isNew = !item;
    var today = M.todayISO();
    item = item || { number: '', kind: 'Обход рабочих мест', date: today, dueDate: M.addDays(today, 7), unit: '', place: '', inspector: '', responsible: '', title: '', finding: '', docNo: '', status: 'open' };
    return '<form id="inspectionForm" class="permit-form" novalidate>' +
      '<input type="hidden" name="inspectionId" value="' + esc(item.id || '') + '">' +
      '<div class="form-grid">' +
        '<label class="field"><span>Номер</span><input name="number" type="text" required maxlength="60" placeholder="например, 7/26" value="' + esc(item.number) + '"></label>' +
        '<label class="field"><span>Вид</span><select name="kind">' + inspectionKindOptions(item) + '</select></label>' +
        '<label class="field"><span>Дата проверки</span><input name="date" type="date" required value="' + esc(item.date) + '"></label>' +
        '<label class="field"><span>Срок устранения <em>необязательно</em></span><input name="dueDate" type="date" value="' + esc(item.dueDate || '') + '"></label>' +
        '<label class="field"><span>Подразделение</span><input name="unit" type="text" maxlength="120" list="inspectionUnits" value="' + esc(item.unit) + '"><datalist id="inspectionUnits">' + unitsPresent().map(function (u) { return '<option value="' + esc(u) + '">'; }).join('') + '</datalist></label>' +
        '<label class="field"><span>Место</span><input name="place" type="text" maxlength="200" placeholder="участок, цех, оборудование" value="' + esc(item.place) + '"></label>' +
        '<label class="field"><span>Проверяющий</span><input name="inspector" type="text" maxlength="140" placeholder="ФИО" value="' + esc(item.inspector) + '"></label>' +
        '<label class="field"><span>Ответственный за устранение</span><input name="responsible" type="text" maxlength="140" placeholder="ФИО" value="' + esc(item.responsible) + '"></label>' +
        '<label class="field span-2"><span>Что проверялось <em>тема обхода или проверки</em></span><input name="title" type="text" required maxlength="240" value="' + esc(item.title) + '"></label>' +
        '<label class="field span-2"><span>Выявлено / предписание</span><textarea name="finding" rows="4" maxlength="1500">' + esc(item.finding) + '</textarea></label>' +
        '<label class="field span-2"><span>Документ / №</span><input name="docNo" type="text" maxlength="120" value="' + esc(item.docNo) + '"></label>' +
      '</div>' +
      (!isNew && item.status === 'closed' ? '<div class="permit-closed-note">' + icon('check', 15) + ' Нарушение закрыто' + (item.closedAt ? ' — ' + esc(logTime(item.closedAt)) : '') + '. Запись остаётся в журнале.</div>' : '') +
      '<div class="form-error" role="alert"></div>' +
      '<div class="doc-submit-row"><button type="submit" class="btn btn-primary">' + icon('check', 16) + ' ' + (isNew ? 'Сохранить проверку' : 'Сохранить изменения') + '</button>' +
        (!isNew && item.status !== 'closed' ? '<button type="button" class="btn btn-ghost" data-action="close-inspection" data-id="' + esc(item.id) + '">' + icon('check', 15) + ' Закрыть нарушение</button>' : '') +
        '<span class="doc-submit-note">Статус считается по сроку устранения; просроченные записи — сверху.</span></div>' +
    '</form>';
  }

  function renderInspections(ctx) {
    var today = ctx.today;
    var list = (state.inspections || []).slice().sort(function (a, b) {
      var rank = { overdue: 0, open: 1, closed: 2 };
      var sa = rank[M.inspectionStatus(a, today).key];
      var sb = rank[M.inspectionStatus(b, today).key];
      if (sa !== sb) return sa - sb;
      return String(b.date || '').localeCompare(String(a.date || ''));
    });
    var isNew = route.query.new === '1';
    var selected = (!isNew && route.query.inspection) ? findInspection(route.query.inspection) : (!isNew ? list[0] || null : null);
    var count = { open: 0, overdue: 0, closed: 0 };
    list.forEach(function (it) { count[M.inspectionStatus(it, today).key]++; });
    var listHtml = list.length ? '<div class="permit-list">' + list.map(function (it) {
      return '<a class="permit-link' + (selected && selected.id === it.id ? ' is-active' : '') + '" href="#/inspections?inspection=' + encodeURIComponent(it.id) + '">' +
        '<div class="permit-link-top"><b>№ ' + esc(it.number) + '</b>' + inspectionStatusLabel(it, today) + '</div>' +
        '<span>' + esc(it.kind) + ' · ' + esc(it.title) + '</span>' +
        '<small>' + esc(M.fmtDate(it.date)) + (it.unit ? ' · ' + esc(it.unit) : '') + (it.dueDate ? ' · срок ' + esc(M.fmtDate(it.dueDate)) : '') + '</small></a>';
    }).join('') + '</div>' : emptyState('clipboard', 'Проверок пока нет', 'Добавьте обход или проверку: что проверялось, что выявлено, кто и к какому сроку устранит.');
    var right;
    if (isNew || selected) {
      right = '<section class="panel permit-editor"><div class="panel-head"><div><div class="panel-kicker">' + (isNew ? 'Новая запись' : esc(selected.unit || 'Подразделение')) + '</div><h2 class="panel-title">' + (isNew ? 'Проверка или обход' : 'Проверка № ' + esc(selected.number)) + '</h2></div>' + (!isNew ? inspectionStatusLabel(selected, today) : '') + '</div>' +
        '<div class="panel-body">' + inspectionFormHtml(selected) + (selected ? '<p class="fineprint">Запись — рабочий журнал для контроля сроков. Она не заменяет акт проверки и предписание, оформленные по локальным требованиям.</p>' : '') + '</div></section>';
    } else {
      right = '<section class="panel permit-editor"><div class="panel-body">' + emptyState('clipboard', 'Выберите проверку или создайте новую', 'Слева — журнал. Справа — поля проверки, выявленных нарушений, ответственного и срока устранения.') + '</div></section>';
    }
    return pageHead({
      eyebrow: 'Производство · контроль и обходы',
      title: 'Проверки и обходы', subtitle: 'Обходы рабочих мест, плановые и внеплановые проверки: что выявлено, кто отвечает и к какому сроку устранить. Просроченные записи — сверху.',
      actions: '<button type="button" class="btn btn-ghost" data-action="build-form" data-form="inspections-journal">' + icon('print', 15) + ' Печать журнала</button>' + '<a class="btn btn-primary" href="#/inspections?new=1">' + icon('plus', 15) + ' Новая проверка</a>'
    }) +
      '<div class="permit-summary"><span>В работе: <b>' + count.open + '</b></span><span>Просрочено: <b class="text-danger">' + count.overdue + '</b></span><span>Закрыто: <b>' + count.closed + '</b></span></div>' +
      '<div class="permits-layout"><aside class="panel permits-list"><div class="panel-head"><div><div class="panel-kicker">Журнал</div><h2 class="panel-title">' + list.length + ' ' + M.plural(list.length, ['запись', 'записи', 'записей']) + '</h2></div></div><div class="panel-body">' + listHtml + '</div></aside>' + right + '</div>';
  }

  function submitInspection(form) {
    var fd = new FormData(form);
    var id = String(fd.get('inspectionId') || '');
    var number = String(fd.get('number') || '').trim();
    var title = String(fd.get('title') || '').trim();
    var date = String(fd.get('date') || '');
    var dueDate = String(fd.get('dueDate') || '');
    if (!number) return showFormError(form, 'Укажите номер проверки.');
    if (title.length < 3) return showFormError(form, 'Укажите, что проверялось.');
    if (!M.isISODate(date)) return showFormError(form, 'Укажите корректную дату проверки.');
    if (dueDate && !M.isISODate(dueDate)) return showFormError(form, 'Срок устранения указан неверно.');
    if (dueDate && dueDate < date) return showFormError(form, 'Срок устранения не может быть раньше даты проверки.');
    var existing = id ? findInspection(id) : null;
    var it = existing || { id: 'IN-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6), status: 'open', createdAt: new Date().toISOString() };
    it.number = number; it.kind = String(fd.get('kind') || 'Обход рабочих мест');
    it.date = date; it.dueDate = dueDate; it.unit = String(fd.get('unit') || '').trim();
    it.place = String(fd.get('place') || '').trim(); it.inspector = String(fd.get('inspector') || '').trim();
    it.responsible = String(fd.get('responsible') || '').trim(); it.title = title;
    it.finding = String(fd.get('finding') || '').trim(); it.docNo = String(fd.get('docNo') || '').trim();
    it.updatedAt = new Date().toISOString();
    if (!existing) {
      state.inspections = Array.isArray(state.inspections) ? state.inspections : [];
      state.inspections.push(it);
      addLog('Создана проверка № ' + it.number + ': ' + it.kind + ', ' + it.title + '.');
    } else addLog('Изменена проверка № ' + it.number + '.');
    saveState();
    if (existing) render({ keepScroll: true });
    else location.hash = '#/inspections?inspection=' + encodeURIComponent(it.id);
    toast(existing ? 'Проверка сохранена.' : 'Проверка добавлена в журнал.');
  }

  function findIncident(id) {
    return (state.incidents || []).filter(function (it) { return it.id === id; })[0] || null;
  }

  function incidentKindOptions(selected) {
    var known = ['Несчастный случай', 'Микротравма', 'Профессиональное заболевание', 'Авария', 'Опасное событие', 'Происшествие без пострадавших'];
    if (selected && selected.kind && known.indexOf(selected.kind) < 0) known.push(selected.kind);
    return known.map(function (k) { return '<option value="' + esc(k) + '"' + (selected && selected.kind === k ? ' selected' : '') + '>' + esc(k) + '</option>'; }).join('');
  }

  function incidentStatusLabel(item, today) {
    var st = M.incidentStatus(item, today);
    var cls = st.key === 'open' ? 'active' : (st.key === 'closed' ? 'closed' : 'overdue');
    return '<span class="permit-chip permit-' + cls + '">' + esc(st.label) + '</span>';
  }

  function incidentFormHtml(item) {
    var isNew = !item;
    var today = M.todayISO();
    item = item || { number: '', kind: 'Несчастный случай', date: today, dueDate: M.addDays(today, 3), unit: '', place: '', title: '', injured: '', description: '', cause: '', responsible: '', severity: 'Без пострадавших', docNo: '', status: 'open' };
    var severities = ['Без пострадавших', 'Микротравма / без утраты трудоспособности', 'Лёгкий вред здоровью', 'Тяжёлый вред здоровью', 'Смертельный исход'];
    return '<form id="incidentForm" class="permit-form" novalidate>' +
      '<input type="hidden" name="incidentId" value="' + esc(item.id || '') + '">' +
      '<div class="form-grid">' +
        '<label class="field"><span>Номер</span><input name="number" type="text" required maxlength="60" placeholder="например, 1/26" value="' + esc(item.number) + '"></label>' +
        '<label class="field"><span>Вид</span><select name="kind">' + incidentKindOptions(item) + '</select></label>' +
        '<label class="field"><span>Дата происшествия</span><input name="date" type="date" required value="' + esc(item.date) + '"></label>' +
        '<label class="field"><span>Срок расследования / решения</span><input name="dueDate" type="date" value="' + esc(item.dueDate || '') + '"></label>' +
        '<label class="field"><span>Подразделение</span><input name="unit" type="text" maxlength="120" list="incidentUnits" value="' + esc(item.unit) + '"><datalist id="incidentUnits">' + unitsPresent().map(function (u) { return '<option value="' + esc(u) + '">'; }).join('') + '</datalist></label>' +
        '<label class="field"><span>Место</span><input name="place" type="text" maxlength="200" value="' + esc(item.place) + '"></label>' +
        '<label class="field span-2"><span>Что произошло <em>краткое описание</em></span><input name="title" type="text" required maxlength="240" value="' + esc(item.title) + '"></label>' +
        '<label class="field"><span>Последствия</span><select name="severity">' + severities.map(function (x) { return '<option value="' + esc(x) + '"' + (item.severity === x ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select></label>' +
        '<label class="field"><span>Пострадавшие <em>ФИО, если есть</em></span><input name="injured" type="text" maxlength="300" value="' + esc(item.injured) + '"></label>' +
        '<label class="field span-2"><span>Обстоятельства</span><textarea name="description" rows="4" maxlength="1500">' + esc(item.description) + '</textarea></label>' +
        '<label class="field span-2"><span>Причины / выводы</span><textarea name="cause" rows="3" maxlength="1200">' + esc(item.cause) + '</textarea></label>' +
        '<label class="field"><span>Ответственный за расследование</span><input name="responsible" type="text" maxlength="140" value="' + esc(item.responsible) + '"></label>' +
        '<label class="field"><span>Документ / №</span><input name="docNo" type="text" maxlength="120" value="' + esc(item.docNo) + '"></label>' +
      '</div>' +
      (!isNew && item.status === 'closed' ? '<div class="permit-closed-note">' + icon('check', 15) + ' Происшествие закрыто' + (item.closedAt ? ' — ' + esc(logTime(item.closedAt)) : '') + '. Запись остаётся в журнале.</div>' : '') +
      '<div class="form-error" role="alert"></div>' +
      '<div class="doc-submit-row"><button type="submit" class="btn btn-primary">' + icon('check', 16) + ' ' + (isNew ? 'Сохранить происшествие' : 'Сохранить изменения') + '</button>' +
        (!isNew && item.status !== 'closed' ? '<button type="button" class="btn btn-ghost" data-action="close-incident" data-id="' + esc(item.id) + '">' + icon('check', 15) + ' Закрыть происшествие</button>' : '') +
        '<span class="doc-submit-note">Срок расследования считается по дате; просроченные записи — сверху.</span></div>' +
    '</form>';
  }

  function renderIncidents(ctx) {
    var today = ctx.today;
    var list = (state.incidents || []).slice().sort(function (a, b) {
      var rank = { overdue: 0, open: 1, closed: 2 };
      var sa = rank[M.incidentStatus(a, today).key];
      var sb = rank[M.incidentStatus(b, today).key];
      if (sa !== sb) return sa - sb;
      return String(b.date || '').localeCompare(String(a.date || ''));
    });
    var isNew = route.query.new === '1';
    var selected = (!isNew && route.query.incident) ? findIncident(route.query.incident) : (!isNew ? list[0] || null : null);
    var count = { open: 0, overdue: 0, closed: 0 };
    list.forEach(function (it) { count[M.incidentStatus(it, today).key]++; });
    var listHtml = list.length ? '<div class="permit-list">' + list.map(function (it) {
      return '<a class="permit-link' + (selected && selected.id === it.id ? ' is-active' : '') + '" href="#/incidents?incident=' + encodeURIComponent(it.id) + '">' +
        '<div class="permit-link-top"><b>№ ' + esc(it.number) + '</b>' + incidentStatusLabel(it, today) + '</div>' +
        '<span>' + esc(it.kind) + ' · ' + esc(it.title) + '</span>' +
        '<small>' + esc(M.fmtDate(it.date)) + (it.unit ? ' · ' + esc(it.unit) : '') + '</small></a>';
    }).join('') + '</div>' : emptyState('alert', 'Происшествий нет', 'Здесь фиксируются несчастные случаи, микротравмы, аварии и опасные события — с обстоятельствами, причинами и сроком расследования.');
    var right;
    if (isNew || selected) {
      right = '<section class="panel permit-editor"><div class="panel-head"><div><div class="panel-kicker">' + (isNew ? 'Новая запись' : esc(selected.unit || 'Подразделение')) + '</div><h2 class="panel-title">' + (isNew ? 'Происшествие' : 'Происшествие № ' + esc(selected.number)) + '</h2></div>' + (!isNew ? incidentStatusLabel(selected, today) : '') + '</div>' +
        '<div class="panel-body">' + incidentFormHtml(selected) + (selected ? '<p class="fineprint">Это журнал для контроля сроков и обстоятельств. Он не заменяет материалы расследования, акт и извещение по установленной форме.</p>' : '') + '</div></section>';
    } else {
      right = '<section class="panel permit-editor"><div class="panel-body">' + emptyState('alert', 'Выберите происшествие или создайте запись', 'Слева — журнал. Справа — обстоятельства, последствия, срок расследования, документ.') + '</div></section>';
    }
    return pageHead({
      eyebrow: 'Производство · расследование и учёт',
      title: 'Происшествия', subtitle: 'Несчастные случаи, микротравмы, аварии и опасные события: дата, место, обстоятельства, причины, срок расследования и документ.',
      actions: '<button type="button" class="btn btn-ghost" data-action="build-form" data-form="incidents-journal">' + icon('print', 15) + ' Печать журнала</button>' + '<a class="btn btn-primary" href="#/incidents?new=1">' + icon('plus', 15) + ' Новое происшествие</a>'
    }) +
      '<div class="permit-summary"><span>Расследуется: <b>' + count.open + '</b></span><span>Срок истёк: <b class="text-danger">' + count.overdue + '</b></span><span>Закрыто: <b>' + count.closed + '</b></span></div>' +
      '<div class="permits-layout"><aside class="panel permits-list"><div class="panel-head"><div><div class="panel-kicker">Журнал</div><h2 class="panel-title">' + list.length + ' ' + M.plural(list.length, ['запись', 'записи', 'записей']) + '</h2></div></div><div class="panel-body">' + listHtml + '</div></aside>' + right + '</div>';
  }

  function submitIncident(form) {
    var fd = new FormData(form);
    var id = String(fd.get('incidentId') || '');
    var number = String(fd.get('number') || '').trim();
    var title = String(fd.get('title') || '').trim();
    var date = String(fd.get('date') || '');
    var dueDate = String(fd.get('dueDate') || '');
    if (!number) return showFormError(form, 'Укажите номер записи о происшествии.');
    if (title.length < 3) return showFormError(form, 'Кратко опишите, что произошло.');
    if (!M.isISODate(date)) return showFormError(form, 'Укажите корректную дату происшествия.');
    if (dueDate && !M.isISODate(dueDate)) return showFormError(form, 'Срок расследования указан неверно.');
    if (dueDate && dueDate < date) return showFormError(form, 'Срок расследования не может быть раньше даты происшествия.');
    var existing = id ? findIncident(id) : null;
    var it = existing || { id: 'INCD-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6), status: 'open', createdAt: new Date().toISOString() };
    it.number = number; it.kind = String(fd.get('kind') || 'Несчастный случай');
    it.date = date; it.dueDate = dueDate; it.unit = String(fd.get('unit') || '').trim();
    it.place = String(fd.get('place') || '').trim(); it.title = title;
    it.severity = String(fd.get('severity') || 'Без пострадавших'); it.injured = String(fd.get('injured') || '').trim();
    it.description = String(fd.get('description') || '').trim(); it.cause = String(fd.get('cause') || '').trim();
    it.responsible = String(fd.get('responsible') || '').trim(); it.docNo = String(fd.get('docNo') || '').trim();
    it.updatedAt = new Date().toISOString();
    if (!existing) {
      state.incidents = Array.isArray(state.incidents) ? state.incidents : [];
      state.incidents.push(it);
      addLog('Создана запись о происшествии № ' + it.number + ': ' + it.kind + ', ' + it.title + '.');
    } else addLog('Изменена запись о происшествии № ' + it.number + '.');
    saveState();
    if (existing) render({ keepScroll: true });
    else location.hash = '#/incidents?incident=' + encodeURIComponent(it.id);
    toast(existing ? 'Происшествие сохранено.' : 'Происшествие добавлено в журнал.');
  }

  function findEquipment(id) {
    return (state.equipment || []).filter(function (it) { return it.id === id; })[0] || null;
  }

  function equipmentKindOptions(selected) {
    var known = ['Станок', 'Пресс', 'Кран', 'Конвейер', 'Вентиляция', 'Электрооборудование', 'Инструмент', 'Другое'];
    if (selected && selected.kind && known.indexOf(selected.kind) < 0) known.push(selected.kind);
    return known.map(function (k) { return '<option value="' + esc(k) + '"' + (selected && selected.kind === k ? ' selected' : '') + '>' + esc(k) + '</option>'; }).join('');
  }

  function equipmentStatusLabel(item, today) {
    var st = M.equipmentStatus(item, today);
    var cls = { active: 'active', overdue: 'overdue', repair: 'planned', closed: 'closed', nodate: 'planned' }[st.key] || 'planned';
    return '<span class="permit-chip permit-' + cls + '">' + esc(st.label) + '</span>';
  }

  function equipmentFormHtml(item) {
    var isNew = !item;
    var today = M.todayISO();
    item = item || { name: '', inventoryNo: '', kind: 'Станок', unit: '', place: '', responsible: '', condition: 'active', lastCheckDate: today, nextCheckDate: M.addMonths(today, 12), docNo: '', notes: '' };
    var conditions = [['active', 'Исправно'], ['repair', 'В ремонте'], ['decommissioned', 'Списано']];
    return '<form id="equipmentForm" class="permit-form" novalidate>' +
      '<input type="hidden" name="equipmentId" value="' + esc(item.id || '') + '">' +
      '<div class="form-grid">' +
        '<label class="field span-2"><span>Наименование оборудования</span><input name="name" type="text" required maxlength="200" placeholder="например, токарный станок 16К20" value="' + esc(item.name) + '"></label>' +
        '<label class="field"><span>Инвентарный №</span><input name="inventoryNo" type="text" maxlength="80" value="' + esc(item.inventoryNo) + '"></label>' +
        '<label class="field"><span>Тип</span><select name="kind">' + equipmentKindOptions(item) + '</select></label>' +
        '<label class="field"><span>Подразделение</span><input name="unit" type="text" maxlength="120" list="equipmentUnits" value="' + esc(item.unit) + '"><datalist id="equipmentUnits">' + unitsPresent().map(function (u) { return '<option value="' + esc(u) + '">'; }).join('') + '</datalist></label>' +
        '<label class="field"><span>Место установки</span><input name="place" type="text" maxlength="200" value="' + esc(item.place) + '"></label>' +
        '<label class="field"><span>Ответственный</span><input name="responsible" type="text" maxlength="140" placeholder="ФИО" value="' + esc(item.responsible) + '"></label>' +
        '<label class="field"><span>Состояние</span><select name="condition">' + conditions.map(function (c) { return '<option value="' + c[0] + '"' + (item.condition === c[0] ? ' selected' : '') + '>' + c[1] + '</option>'; }).join('') + '</select></label>' +
        '<label class="field"><span>Последняя проверка</span><input name="lastCheckDate" type="date" value="' + esc(item.lastCheckDate || '') + '"></label>' +
        '<label class="field"><span>Следующая проверка</span><input name="nextCheckDate" type="date" value="' + esc(item.nextCheckDate || '') + '"></label>' +
        '<label class="field"><span>Документ / №</span><input name="docNo" type="text" maxlength="120" value="' + esc(item.docNo) + '"></label>' +
        '<label class="field span-2"><span>Примечание</span><input name="notes" type="text" maxlength="400" value="' + esc(item.notes) + '"></label>' +
      '</div>' +
      '<div class="form-error" role="alert"></div>' +
      '<div class="doc-submit-row"><button type="submit" class="btn btn-primary">' + icon('check', 16) + ' ' + (isNew ? 'Добавить оборудование' : 'Сохранить оборудование') + '</button>' +
        '<span class="doc-submit-note">Просроченная проверка подсвечивается; следующая дата ведётся вручную.</span></div>' +
    '</form>';
  }

  function renderEquipment(ctx) {
    var today = ctx.today;
    var list = (state.equipment || []).slice().sort(function (a, b) {
      var rank = { overdue: 0, nodate: 1, repair: 2, active: 3, closed: 4 };
      var sa = rank[M.equipmentStatus(a, today).key];
      var sb = rank[M.equipmentStatus(b, today).key];
      if (sa !== sb) return sa - sb;
      return String(a.name || '').localeCompare(String(b.name || ''), 'ru');
    });
    var isNew = route.query.new === '1';
    var selected = (!isNew && route.query.equipment) ? findEquipment(route.query.equipment) : (!isNew ? list[0] || null : null);
    var count = { active: 0, overdue: 0, repair: 0, closed: 0, nodate: 0 };
    list.forEach(function (it) { count[M.equipmentStatus(it, today).key]++; });
    var listHtml = list.length ? '<div class="permit-list">' + list.map(function (it) {
      return '<a class="permit-link' + (selected && selected.id === it.id ? ' is-active' : '') + '" href="#/equipment?equipment=' + encodeURIComponent(it.id) + '">' +
        '<div class="permit-link-top"><b>' + esc(it.name) + '</b>' + equipmentStatusLabel(it, today) + '</div>' +
        '<span>' + esc(it.kind) + (it.inventoryNo ? ' · инв. № ' + esc(it.inventoryNo) : '') + '</span>' +
        '<small>' + esc(it.unit || 'Подразделение не указано') + (it.nextCheckDate ? ' · проверка ' + esc(M.fmtDate(it.nextCheckDate)) : '') + '</small></a>';
    }).join('') + '</div>' : emptyState('briefcase', 'Оборудования пока нет', 'Добавьте станки, прессы, краны, вентиляцию и другое оборудование — с ответственными и датами проверок.');
    var right;
    if (isNew || selected) {
      right = '<section class="panel permit-editor"><div class="panel-head"><div><div class="panel-kicker">' + (isNew ? 'Новая единица' : esc(selected.kind || 'Оборудование')) + '</div><h2 class="panel-title">' + (isNew ? 'Оборудование' : esc(selected.name)) + '</h2></div>' + (!isNew ? equipmentStatusLabel(selected, today) : '') + '</div>' +
        '<div class="panel-body">' + equipmentFormHtml(selected) + (selected ? '<p class="fineprint">«Исправно» и «проверка не назначена» — разные состояния. Регулярность испытаний и осмотров устанавливается документацией изготовителя и локальными актами.</p>' : '') + '</div></section>';
    } else {
      right = '<section class="panel permit-editor"><div class="panel-body">' + emptyState('briefcase', 'Выберите оборудование или добавьте новое', 'Слева — список. Справа — место, ответственный, состояние и даты проверок.') + '</div></section>';
    }
    return pageHead({
      eyebrow: 'Производство · техническое состояние',
      title: 'Оборудование', subtitle: 'Станки, прессы, краны, вентиляция и другие технические устройства: где стоят, кто отвечает, когда проверка и исправны ли они.',
      actions: '<button type="button" class="btn btn-ghost" data-action="build-form" data-form="equipment-journal">' + icon('print', 15) + ' Печать журнала</button>' + '<a class="btn btn-primary" href="#/equipment?new=1">' + icon('plus', 15) + ' Добавить оборудование</a>'
    }) +
      '<div class="permit-summary"><span>Всего: <b>' + list.length + '</b></span><span>Исправно: <b>' + count.active + '</b></span><span>Проверка просрочена: <b class="text-danger">' + count.overdue + '</b></span><span>Без даты проверки: <b>' + count.nodate + '</b></span><span>В ремонте: <b>' + count.repair + '</b></span></div>' +
      '<div class="permits-layout"><aside class="panel permits-list"><div class="panel-head"><div><div class="panel-kicker">Реестр</div><h2 class="panel-title">' + list.length + ' ' + M.plural(list.length, ['единица', 'единицы', 'единиц']) + '</h2></div></div><div class="panel-body">' + listHtml + '</div></aside>' + right + '</div>';
  }

  function submitEquipment(form) {
    var fd = new FormData(form);
    var id = String(fd.get('equipmentId') || '');
    var name = String(fd.get('name') || '').trim();
    var lastCheckDate = String(fd.get('lastCheckDate') || '');
    var nextCheckDate = String(fd.get('nextCheckDate') || '');
    if (name.length < 2) return showFormError(form, 'Укажите наименование оборудования.');
    if (lastCheckDate && !M.isISODate(lastCheckDate)) return showFormError(form, 'Дата последней проверки указана неверно.');
    if (nextCheckDate && !M.isISODate(nextCheckDate)) return showFormError(form, 'Дата следующей проверки указана неверно.');
    if (nextCheckDate && lastCheckDate && nextCheckDate < lastCheckDate) return showFormError(form, 'Следующая проверка не может быть раньше предыдущей.');
    var existing = id ? findEquipment(id) : null;
    var it = existing || { id: 'EQ-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6), createdAt: new Date().toISOString() };
    it.name = name; it.inventoryNo = String(fd.get('inventoryNo') || '').trim(); it.kind = String(fd.get('kind') || 'Другое');
    it.unit = String(fd.get('unit') || '').trim(); it.place = String(fd.get('place') || '').trim(); it.responsible = String(fd.get('responsible') || '').trim();
    it.condition = String(fd.get('condition') || 'active');
    it.lastCheckDate = lastCheckDate; it.nextCheckDate = nextCheckDate;
    it.docNo = String(fd.get('docNo') || '').trim(); it.notes = String(fd.get('notes') || '').trim();
    it.updatedAt = new Date().toISOString();
    if (!existing) {
      state.equipment = Array.isArray(state.equipment) ? state.equipment : [];
      state.equipment.push(it);
      addLog('Добавлено оборудование: ' + it.name + '.' + (it.inventoryNo ? ' Инв. № ' + it.inventoryNo + '.' : ''));
    } else addLog('Изменено оборудование: ' + it.name + '.');
    saveState();
    if (existing) render({ keepScroll: true });
    else location.hash = '#/equipment?equipment=' + encodeURIComponent(it.id);
    toast(existing ? 'Оборудование сохранено.' : 'Оборудование добавлено.');
  }

  function findRisk(id) {
    return (state.risks || []).filter(function (it) { return it.id === id; })[0] || null;
  }

  function riskLevelLabel(item) {
    var rs = M.riskScore(item.probability, item.severity);
    var cls = { low: 'closed', medium: 'planned', high: 'active', critical: 'overdue' }[rs.key] || 'planned';
    return '<span class="permit-chip permit-' + cls + '">' + esc(rs.label) + ' · ' + rs.score + '</span>';
  }

  function riskStatusLabel(item, today) {
    var st = M.riskStatus(item, today);
    var cls = st.key === 'open' ? 'active' : (st.key === 'closed' ? 'closed' : 'overdue');
    return '<span class="permit-chip permit-' + cls + '">' + esc(st.label) + '</span>';
  }

  function ratingOptions(selected) {
    var labels = ['1 — маловероятно / минимальная', '2 — редко', '3 — возможно', '4 — вероятно', '5 — часто / тяжёлая'];
    return [1, 2, 3, 4, 5].map(function (n) { return '<option value="' + n + '"' + (Number(selected) === n ? ' selected' : '') + '>' + labels[n - 1] + '</option>'; }).join('');
  }

  function riskFormHtml(item) {
    var isNew = !item;
    var today = M.todayISO();
    item = item || { number: '', date: today, unit: '', activity: '', hazard: '', source: '', consequence: '', probability: 3, severity: 3, measures: '', responsible: '', dueDate: M.addDays(today, 30), docNo: '', status: 'open' };
    return '<form id="riskForm" class="permit-form" novalidate>' +
      '<input type="hidden" name="riskId" value="' + esc(item.id || '') + '">' +
      '<div class="form-grid">' +
        '<label class="field"><span>Номер оценки</span><input name="number" type="text" required maxlength="60" placeholder="например, Р-01" value="' + esc(item.number) + '"></label>' +
        '<label class="field"><span>Дата оценки</span><input name="date" type="date" required value="' + esc(item.date) + '"></label>' +
        '<label class="field"><span>Подразделение</span><input name="unit" type="text" maxlength="120" list="riskUnits" value="' + esc(item.unit) + '"><datalist id="riskUnits">' + unitsPresent().map(function (u) { return '<option value="' + esc(u) + '">'; }).join('') + '</datalist></label>' +
        '<label class="field"><span>Ответственный за меры</span><input name="responsible" type="text" maxlength="140" value="' + esc(item.responsible) + '"></label>' +
        '<label class="field span-2"><span>Процесс / операция <em>где выполняются работы</em></span><input name="activity" type="text" required maxlength="240" value="' + esc(item.activity) + '"></label>' +
        '<label class="field span-2"><span>Опасность <em>что может причинить вред</em></span><input name="hazard" type="text" required maxlength="300" value="' + esc(item.hazard) + '"></label>' +
        '<label class="field"><span>Источник опасности</span><input name="source" type="text" maxlength="240" value="' + esc(item.source) + '"></label>' +
        '<label class="field"><span>Возможные последствия</span><input name="consequence" type="text" maxlength="240" value="' + esc(item.consequence) + '"></label>' +
        '<label class="field"><span>Вероятность (1–5)</span><select name="probability">' + ratingOptions(item.probability) + '</select></label>' +
        '<label class="field"><span>Тяжесть (1–5)</span><select name="severity">' + ratingOptions(item.severity) + '</select></label>' +
        '<label class="field"><span>Срок выполнения мер</span><input name="dueDate" type="date" value="' + esc(item.dueDate || '') + '"></label>' +
        '<label class="field"><span>Документ / №</span><input name="docNo" type="text" maxlength="120" value="' + esc(item.docNo) + '"></label>' +
        '<label class="field span-2"><span>Меры по снижению риска</span><textarea name="measures" rows="4" maxlength="1500">' + esc(item.measures) + '</textarea></label>' +
      '</div>' +
      (isNew ? '' : '<div class="permit-closed-note">Оценка риска: <b>' + esc(M.riskScore(item.probability, item.severity).label) + ' — ' + M.riskScore(item.probability, item.severity).score + '</b>. Это балльная оценка 1–5 × 1–5, не расчёт по методике конкретной отрасли.</div>' +
        (item.status === 'closed' ? '<div class="permit-closed-note">' + icon('check', 15) + ' Оценка закрыта' + (item.closedAt ? ' — ' + esc(logTime(item.closedAt)) : '') + '.</div>' : '')) +
      '<div class="form-error" role="alert"></div>' +
      '<div class="doc-submit-row"><button type="submit" class="btn btn-primary">' + icon('check', 16) + ' ' + (isNew ? 'Сохранить оценку' : 'Сохранить изменения') + '</button>' +
        (!isNew && item.status !== 'closed' ? '<button type="button" class="btn btn-ghost" data-action="close-risk" data-id="' + esc(item.id) + '">' + icon('check', 15) + ' Закрыть оценку</button>' : '') +
        '<span class="doc-submit-note">Просроченные меры подсвечиваются; итоговый уровень — вероятностная оценка, требует экспертной проверки.</span></div>' +
    '</form>';
  }

  function renderRisks(ctx) {
    var today = ctx.today;
    var list = (state.risks || []).slice().sort(function (a, b) {
      var rank = { overdue: 0, open: 1, closed: 2 };
      var sa = rank[M.riskStatus(a, today).key];
      var sb = rank[M.riskStatus(b, today).key];
      if (sa !== sb) return sa - sb;
      return M.riskScore(b.probability, b.severity).score - M.riskScore(a.probability, a.severity).score;
    });
    var isNew = route.query.new === '1';
    var selected = (!isNew && route.query.risk) ? findRisk(route.query.risk) : (!isNew ? list[0] || null : null);
    var count = { open: 0, overdue: 0, closed: 0, high: 0 };
    list.forEach(function (it) {
      count[M.riskStatus(it, today).key]++;
      if (M.riskScore(it.probability, it.severity).key === 'high' || M.riskScore(it.probability, it.severity).key === 'critical') count.high++;
    });
    var listHtml = list.length ? '<div class="permit-list">' + list.map(function (it) {
      return '<a class="permit-link' + (selected && selected.id === it.id ? ' is-active' : '') + '" href="#/risks?risk=' + encodeURIComponent(it.id) + '">' +
        '<div class="permit-link-top"><b>№ ' + esc(it.number) + '</b>' + riskLevelLabel(it) + '</div>' +
        '<span>' + esc(it.hazard) + '</span>' +
        '<small>' + (it.unit ? esc(it.unit) + ' · ' : '') + riskStatusLabel(it, today) + '</small></a>';
    }).join('') + '</div>' : emptyState('chart', 'Оценок риска пока нет', 'Добавьте опасность: процесс, источник, вероятность, тяжесть, меры и срок. Оценка — простая балльная 1–5 × 1–5.');
    var right;
    if (isNew || selected) {
      right = '<section class="panel permit-editor"><div class="panel-head"><div><div class="panel-kicker">' + (isNew ? 'Новая оценка' : esc(selected.unit || 'Подразделение')) + '</div><h2 class="panel-title">' + (isNew ? 'Оценка профессионального риска' : 'Риск № ' + esc(selected.number)) + '</h2></div>' + (!isNew ? riskStatusLabel(selected, today) : '') + '</div>' +
        '<div class="panel-body">' + riskFormHtml(selected) + (selected ? '<p class="fineprint">Оценка риска — не замена методике вашей отрасли и не медицинское заключение. Проверьте баллы и меры с ответственным руководителем.</p>' : '') + '</div></section>';
    } else {
      right = '<section class="panel permit-editor"><div class="panel-body">' + emptyState('chart', 'Выберите оценку или создайте новую', 'Слева — журнал рисков. Справа — опасность, вероятность, тяжесть, меры и ответственный.') + '</div></section>';
    }
    return pageHead({
      eyebrow: 'Производство · оценка профессиональных рисков',
      title: 'Оценка рисков', subtitle: 'Опасности на рабочих местах и операциях: источник, возможные последствия, вероятность и тяжесть 1–5, меры управления и сроки.',
      actions: '<button type="button" class="btn btn-ghost" data-action="build-form" data-form="risks-register">' + icon('print', 15) + ' Печать реестра</button>' + '<a class="btn btn-primary" href="#/risks?new=1">' + icon('plus', 15) + ' Новая оценка</a>'
    }) +
      '<div class="permit-summary"><span>В работе: <b>' + count.open + '</b></span><span>Срок истёк: <b class="text-danger">' + count.overdue + '</b></span><span>Высокий и критический: <b class="text-danger">' + count.high + '</b></span><span>Закрыто: <b>' + count.closed + '</b></span></div>' +
      '<div class="permits-layout"><aside class="panel permits-list"><div class="panel-head"><div><div class="panel-kicker">Реестр рисков</div><h2 class="panel-title">' + list.length + ' ' + M.plural(list.length, ['оценка', 'оценки', 'оценок']) + '</h2></div></div><div class="panel-body">' + listHtml + '</div></aside>' + right + '</div>';
  }

  function submitRisk(form) {
    var fd = new FormData(form);
    var id = String(fd.get('riskId') || '');
    var number = String(fd.get('number') || '').trim();
    var activity = String(fd.get('activity') || '').trim();
    var hazard = String(fd.get('hazard') || '').trim();
    var date = String(fd.get('date') || '');
    var dueDate = String(fd.get('dueDate') || '');
    var probability = Number(fd.get('probability'));
    var severity = Number(fd.get('severity'));
    if (!number) return showFormError(form, 'Укажите номер оценки риска.');
    if (activity.length < 3) return showFormError(form, 'Укажите процесс или операцию.');
    if (hazard.length < 3) return showFormError(form, 'Укажите опасность.');
    if (!M.isISODate(date)) return showFormError(form, 'Укажите корректную дату оценки.');
    if (dueDate && !M.isISODate(dueDate)) return showFormError(form, 'Срок выполнения мер указан неверно.');
    if (!(probability >= 1 && probability <= 5) || !(severity >= 1 && severity <= 5)) return showFormError(form, 'Вероятность и тяжесть должны быть целыми от 1 до 5.');
    var existing = id ? findRisk(id) : null;
    var it = existing || { id: 'RK-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6), status: 'open', createdAt: new Date().toISOString() };
    it.number = number; it.date = date; it.unit = String(fd.get('unit') || '').trim();
    it.activity = activity; it.hazard = hazard; it.source = String(fd.get('source') || '').trim();
    it.consequence = String(fd.get('consequence') || '').trim(); it.probability = probability; it.severity = severity;
    it.measures = String(fd.get('measures') || '').trim(); it.responsible = String(fd.get('responsible') || '').trim();
    it.dueDate = dueDate; it.docNo = String(fd.get('docNo') || '').trim();
    it.updatedAt = new Date().toISOString();
    if (!existing) {
      state.risks = Array.isArray(state.risks) ? state.risks : [];
      state.risks.push(it);
      addLog('Создана оценка риска № ' + it.number + ': ' + it.hazard + ' (балл ' + M.riskScore(probability, severity).score + ').');
    } else addLog('Изменена оценка риска № ' + it.number + '.');
    saveState();
    if (existing) render({ keepScroll: true });
    else location.hash = '#/risks?risk=' + encodeURIComponent(it.id);
    toast(existing ? 'Оценка риска сохранена.' : 'Оценка риска добавлена.');
  }

  function renderPrograms(ctx) {
    var lib = Docs.TRAINING_PROGRAMS || {};
    var codes = QUESTION_CODES.filter(function (c) { return !!lib[c]; });
    if (!codes.length) return pageHead({ eyebrow: 'Справочник', title: 'Программы обучения' }) + emptyState('book', 'Учебные тексты не найдены', 'В этой сборке нет текстов программ.');
    var code = route.id || route.query.code || codes[0];
    if (codes.indexOf(code) < 0) code = codes[0];
    var p = lib[code];
    var tabs = '<div class="template-programs">' + codes.map(function (c) {
      return '<a class="template-prog' + (c === code ? ' is-active' : '') + '" href="#/programs/' + encodeURIComponent(c) + '">' +
        esc(Docs.programTitle(c)) + '<small>' + esc(lib[c].hours) + '</small></a>';
    }).join('') + '</div>';
    var sections = (p.sections || []).map(function (sec, i) {
      return '<section class="program-section">' +
        '<h3><span>' + (i + 1) + '</span>' + esc(sec.title) + '</h3>' +
        '<ul class="program-topics">' + (sec.topics || []).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' +
      '</section>';
    }).join('');
    var laws = (p.laws || []).map(function (l) {
      return '<div class="law-card">' +
        '<div class="law-name">' + esc(l.name) + '</div>' +
        '<div class="law-article">' + esc(l.article) + '</div>' +
        '<blockquote class="law-quote">' + esc(l.quote) + '</blockquote>' +
        '<a class="law-source" href="' + esc(l.url) + '" target="_blank" rel="noopener noreferrer">Открыть действующий текст ' + icon('arrow-right', 13) + '</a>' +
      '</div>';
    }).join('');
    var idx = codes.indexOf(code);
    var prev = codes[idx - 1], next = codes[idx + 1];
    var bottomNav = '<div class="program-bottom-nav">' +
      (prev ? '<a class="btn btn-ghost btn-sm" href="#/programs/' + encodeURIComponent(prev) + '">← ' + esc(Docs.programTitle(prev)) + '</a>' : '<span></span>') +
      (next ? '<a class="btn btn-ghost btn-sm" href="#/programs/' + encodeURIComponent(next) + '">' + esc(Docs.programTitle(next)) + ' →</a>' : '<span></span>') +
    '</div>';
    return pageHead({
      eyebrow: 'Справочник · программы обучения',
      title: 'Программы обучения',
      subtitle: 'Учебный текст, срок и правовое основание. В карточках работников и протоколах программа А/Б/В теперь открывает этот справочник.',
      actions: '<button type="button" class="btn btn-ghost" data-action="print">' + icon('print', 15) + ' Печать</button>' + '<a class="btn btn-ghost" href="#/training">' + icon('arrow-left', 15) + ' К обучению</a>'
    }) + tabs +
      '<div class="program-layout">' +
        '<article class="panel program-card">' +
          '<div class="program-head"><span class="program-code">' + esc(p.code) + '</span>' +
            '<div><div class="panel-kicker">Текст программы</div><h2 class="program-title">' + esc(p.title) + '</h2>' +
            '<div class="program-meta"><span>Объём: <b>' + esc(p.hours) + '</b></span><span>Для кого: ' + esc(p.audience) + '</span></div></div>' +
          '</div>' +
          '<div class="program-body"><p class="program-intro">' + esc(p.intro) + '</p>' + sections + bottomNav + '</div>' +
        '</article>' +
        '<aside class="program-side">' +
          '<section class="panel program-law-panel"><div class="panel-head"><div><div class="panel-kicker">Статья закона и основание</div><h2 class="panel-title">Правовая основа</h2></div></div>' +
            '<div class="panel-body">' + laws + '</div></section>' +
          '<div class="doc-warning">' + icon('info', 16) + '<span>Это учебный конспект НаталиОТ, а не утверждённая программа вашей организации. Перед применением сверьте текст с действующей редакцией и утвердите локальным актом работодателя. Сверка — 25.12.2026.</span></div>' +
        '</aside>' +
      '</div>';
  }

  function renderNorms(ctx) {
    var list = positionsList();
    if (!list.length) return pageHead({ title: 'Нормы и сроки', subtitle: 'Справочник должностей пуст.' }) + emptyState('hardhat', 'Нет должностей', 'Добавьте работников — должности появятся в справочнике.');
    var wanted = route.query.position || list[0].id;
    var pos = list.filter(function (p) { return p.id === wanted; })[0] || list[0];
    var staff = state.employees.filter(function (e) { return e.positionId === pos.id; });
    var nav = list.map(function (p) {
      var n = state.employees.filter(function (e) { return e.positionId === p.id; }).length;
      return '<a class="norm-link' + (p.id === pos.id ? ' is-active' : '') + '" href="#/norms?position=' + encodeURIComponent(p.id) + '">' +
        '<b>' + esc(p.title) + '</b><span>' + esc(p.unit) + ' · ' + n + ' чел. · ' + ((p.ppe || []).length) + ' СИЗ</span></a>';
    }).join('');
    var ppeText = (pos.ppe || []).map(function (p) { return p.title + ' | ' + p.months + ' | ' + (p.norm || ''); }).join('\n');
    return pageHead({
      eyebrow: 'Люди · нормы и выдача',
      title: 'Нормы и сроки по должностям',
      subtitle: 'Здесь задаются нормы СИЗ, периодичность медосмотров и обучения, а также срок действия СОУТ. Из этих норм программа создаёт требования новым работникам и пересчитывает сроки после выдачи.',
      actions: '<button type="button" class="btn btn-ghost" data-action="build-form" data-form="sout-acknowledgement">' + icon('print', 15) + ' Лист ознакомления СОУТ</button>'
    }) +
      '<div class="norms-layout">' +
        '<aside class="panel norms-list"><div class="panel-head"><div><div class="panel-kicker">Должности</div><h2 class="panel-title">' + list.length + ' позиций</h2></div></div>' +
          '<div class="panel-body"><div class="norms-links">' + nav + '</div></div></aside>' +
        '<section class="panel norms-editor"><div class="panel-head"><div><div class="panel-kicker">' + esc(pos.unit) + '</div><h2 class="panel-title">' + esc(pos.title) + '</h2></div></div>' +
          '<div class="panel-body">' +
            '<div class="norms-meta"><span>Программа ' + programLink(pos.program || 'Б', pos.program || 'Б') + '</span><span>Класс условий <b>' + esc(pos.conditionsClass || '—') + '</b></span><span>Медосмотр <b>' + esc(pos.medicalMonths || '—') + ' мес.</b></span><span>Работников <b>' + staff.length + '</b></span></div>' +
            '<form id="normForm" novalidate>' +
              '<input type="hidden" name="positionId" value="' + esc(pos.id) + '">' +
              '<div class="form-grid">' +
                '<label class="field"><span>Программа обучения</span><select name="program">' + QUESTION_CODES.map(function (c) { return '<option value="' + c + '"' + (c === (pos.program || 'Б') ? ' selected' : '') + '>' + esc(Docs.programTitle(c)) + '</option>'; }).join('') + '</select></label>' +
                '<label class="field"><span>Класс условий труда <em>как в отчёте СОУТ</em></span><input name="conditionsClass" type="text" maxlength="12" value="' + esc(pos.conditionsClass || '') + '"></label>' +
                '<label class="field"><span>Медосмотр, мес.</span><input name="medicalMonths" type="number" min="1" max="120" step="1" value="' + esc(pos.medicalMonths || 12) + '"></label>' +
                '<label class="field"><span>Обучение, мес.</span><input name="trainingMonths" type="number" min="1" max="120" step="1" value="' + esc(pos.trainingMonths || 36) + '"></label>' +
                '<label class="field"><span>Срок действия СОУТ, мес.</span><input name="soutMonths" type="number" min="1" max="240" step="1" value="' + esc(pos.soutMonths || 60) + '"></label>' +
                '<label class="field span-2"><span>Факторы <em>для направления на медосмотр и карточки рабочего места</em></span><input name="factors" type="text" maxlength="220" value="' + esc(pos.factors || '') + '"></label>' +
                '<label class="field span-2"><span>Гарантии <em>класс условий труда и положенные гарантии</em></span><input name="guarantees" type="text" maxlength="220" value="' + esc(pos.guarantees || '') + '"></label>' +
              '</div>' +
              '<label class="field"><span>Нормы СИЗ <em>одна строка: Наименование | срок носки, мес | норма / пункт ЕТН</em></span><textarea name="ppe" rows="15" spellcheck="false">' + esc(ppeText) + '</textarea></label>' +
              '<label class="check-row check-row-single"><input type="checkbox" name="applyExisting" checked><span class="check-box"></span><span class="check-copy"><b>Пересчитать сроки у работников и рабочие места</b><small>СИЗ, медосмотр, обучение и СОУТ по этой должности получат новые сроки. Старые записи о выдаче не удаляются.</small></span></label>' +
              '<div class="form-error" role="alert"></div>' +
              '<div class="doc-submit-row"><button type="submit" class="btn btn-primary">' + icon('check', 16) + ' Сохранить нормы и сроки</button>' +
                '<span class="doc-submit-note">Новые работники получат стартовый комплект по этим нормам. Статус «выдано» и документы не подменяются: сроки считаются от фактической даты выдачи.</span></div>' +
            '</form>' +
            '<p class="settings-note">Сейчас в карточке должности: ' + ((pos.ppe || []).length) + ' ' + M.plural((pos.ppe || []).length, ['средство', 'средства', 'средств']) + '. Изменение норм не отменяет уже выданные СИЗ: проверьте необходимость замены вручную.</p>' +
          '</div></section>' +
      '</div>';
  }

  function buildMorningSummaryText() {
    var today = M.todayISO();
    var deadlines = M.buildDeadlines(state.employees, state.workplaces, today);
    var s = M.summarize(state.employees, deadlines);
    var c = s.counts;
    var overdue = deadlines.filter(function (d) { return d.status.key === 'overdue'; });
    var top = overdue.slice().sort(function (a, b) { return a.days - b.days; }).slice(0, 6);
    var lines = [];
    lines.push('Сводка по охране труда на ' + M.longDate(today));
    lines.push(state.company.name + (state.company.site ? ' · ' + state.company.site : ''));
    lines.push('');
    lines.push('Работников: ' + state.employees.length + '. Допущено: ' + s.admission.admitted + '. Истекает срок: ' + s.admission.expiring + '. Не допущено: ' + s.admission.blocked + '.');
    lines.push('Просрочено: ' + c.overdue + '. Сегодня: ' + c.today + '. В ближайшие 7 дней: ' + c.week + '.');
    lines.push('');
    lines.push(top.length ? 'Срочно:' : 'Просроченных требований нет.');
    top.forEach(function (d) {
      lines.push('- ' + d.subjectName + ' — ' + d.title + ' (' + d.status.label + ', срок ' + M.fmtDate(d.due) + ')');
    });
    var unitOverdue = [];
    Object.keys(s.byUnit || {}).forEach(function (u) {
      if (s.byUnit[u].overdue) unitOverdue.push({ unit: u, n: s.byUnit[u].overdue });
    });
    unitOverdue.sort(function (a, b) { return b.n - a.n || a.unit.localeCompare(b.unit, 'ru'); });
    if (unitOverdue.length) {
      lines.push('');
      lines.push('Просрочки по подразделениям:');
      unitOverdue.slice(0, 8).forEach(function (x) { lines.push('- ' + x.unit + ': ' + x.n + ' ' + M.plural(x.n, ['требование', 'требования', 'требований'])); });
    }
    var kindNames = { training: 'Обучение', briefing: 'Инструктажи', medical: 'Медосмотры', ppe: 'СИЗ', sout: 'СОУТ' };
    var kindLines = ['training', 'briefing', 'medical', 'ppe', 'sout'].map(function (k) {
      var b = s.byKind[k];
      return b && (b.overdue || b.today || b.week) ? '- ' + kindNames[k] + ': просрочено ' + b.overdue + ', сегодня ' + b.today + ', 1–7 дней ' + b.week : null;
    }).filter(Boolean);
    if (kindLines.length) {
      lines.push('');
      lines.push('По видам требований:');
      lines = lines.concat(kindLines);
    }
    var prod = productionOverview(today);
    if (prod.permits.total || prod.inspections.total || prod.incidents.total || prod.equipment.total || prod.risks.total) {
      lines.push('');
      lines.push('Производственный контроль:');
      lines.push('- Наряды-допуски: просрочено ' + prod.permits.overdue + ', всего ' + prod.permits.total + '.');
      lines.push('- Проверки и обходы: просрочено ' + prod.inspections.overdue + ', всего ' + prod.inspections.total + '.');
      lines.push('- Происшествия: срок истёк ' + prod.incidents.overdue + ', всего ' + prod.incidents.total + '.');
      lines.push('- Оборудование: проверка просрочена ' + prod.equipment.overdue + ', всего ' + prod.equipment.total + '.');
      lines.push('- Оценка рисков: срок истёк ' + prod.risks.overdue + ', высоких и критических ' + prod.risks.high + ', всего ' + prod.risks.total + '.');
    }
    lines.push('');
    lines.push('Сформировано в НаталиОТ. Проверьте данные и примите решение по допуску.');
    return lines.join('\n');
  }

  function renderReports(ctx) {
    var s = ctx.summary;
    var c = s.counts;
    var today = ctx.today;
    var kindNames = { training: 'Обучение', briefing: 'Инструктажи', medical: 'Медосмотры', ppe: 'СИЗ', sout: 'СОУТ' };
    var kindOrder = ['medical', 'training', 'briefing', 'ppe', 'sout'];
    var overdue = ctx.deadlines.filter(function (d) { return d.status.key === 'overdue'; });
    var top = overdue.slice().sort(function (a, b) { return a.days - b.days; }).slice(0, 5);
    var missing = ctx.deadlines.filter(function (d) { return d.subjectType === 'employee' && !d.completedAt; }).length;

    var topHtml = top.length ? '<ol class="report-list">' + top.map(function (d) {
      return '<li><b>' + esc(d.subjectName) + '</b> — ' + esc(d.title) + '. ' + esc(d.status.label) + ' <span>(' + esc(M.fmtDate(d.due)) + ')</span></li>';
    }).join('') + '</ol>' : '<p class="report-none">Просроченных требований нет.</p>';

    var kindRows = kindOrder.map(function (k) {
      var b = s.byKind[k] || { total: 0, overdue: 0, today: 0, week: 0 };
      return '<tr><td>' + kindNames[k] + '</td><td>' + b.total + '</td><td class="rep-danger">' + b.overdue + '</td><td>' + (b.today + b.week) + '</td></tr>';
    }).join('');

    var actions = [];
    if (c.overdue) actions.push('Закрыть ' + c.overdue + ' просроченных требований, начиная с медосмотров и допуска к смене.');
    if (s.admission.blocked) actions.push('Не допускать к работе ' + s.admission.blocked + ' работников с просроченными обязательными требованиями до устранения причин.');
    if (s.admission.expiring) actions.push('Взять на контроль ' + s.admission.expiring + ' работников с истекающими сроками.');
    if (missing) actions.push('Внести отсутствующие отметки и документы — ' + missing + ' ' + M.plural(missing, ['требование', 'требования', 'требований']) + '.');
    if (!actions.length) actions.push('Продолжать плановый контроль. Просроченных требований нет.');

    var sheet = '<article class="report-sheet" id="reportSheet">' +
      '<div class="report-brand-row"><div class="report-brand">' + logoMark(30) + '<div><b>НаталиОТ</b><span>рабочее место моей госпожи</span></div></div>' +
      '<div class="report-date">' + esc(M.longDate(today)) + '</div></div>' +
      '<div class="report-org">' + esc(state.company.name) + ' <span>' + esc(state.company.site) + '</span></div>' +
      '<h2 class="report-title">Состояние охраны труда</h2>' +
      '<p class="report-lead">На ' + esc(M.longDate(today)) + ' в организации ' + pluralCount(state.employees.length, 'работник', 'работника', 'работников') + '. ' +
        'Допущено по внесённым данным — ' + s.admission.admitted + ', истекает срок — ' + s.admission.expiring + ', не допущено — ' + s.admission.blocked + '.</p>' +
      '<div class="report-metrics">' +
        '<div><span>Работников</span><b>' + state.employees.length + '</b></div>' +
        '<div><span>Допущено</span><b>' + s.admission.admitted + '</b></div>' +
        '<div class="rep-danger"><span>Не допущено</span><b>' + s.admission.blocked + '</b></div>' +
        '<div class="rep-warn"><span>Истекает срок</span><b>' + s.admission.expiring + '</b></div>' +
        '<div class="rep-danger"><span>Просрочено</span><b>' + c.overdue + '</b></div>' +
      '</div>' +
      '<h3>Требует решения в первую очередь</h3>' + topHtml +
      '<h3>Состояние по направлениям</h3>' +
      '<table class="report-table"><thead><tr><th>Направление</th><th>Требований</th><th>Просрочено</th><th>1–7 дней</th></tr></thead><tbody>' + kindRows + '</tbody></table>' +
      '<h3>Что предлагается сделать</h3><ul class="report-actions">' + actions.map(function (a) { return '<li>' + a + '</li>'; }).join('') + '</ul>' +
      '<div class="report-sign"><span>моя госпожа</span><span class="sign-line"></span><b>' + esc(state.company.userName) + '</b></div>' +
      '<div class="report-foot">Сформировано в НаталиОТ ' + esc(M.fmtDate(today)) + '. Демонстрационные данные; отчёт не является юридическим заключением.</div>' +
    '</article>';

    var morningText = buildMorningSummaryText();
    var email = (state.settings && state.settings.reportEmail) || '';
    var morning = '<section class="panel morning-panel"><div class="panel-head"><div><div class="panel-kicker">Письмо себе и мастерам</div><h2 class="panel-title">Утренняя сводка</h2></div></div>' +
      '<div class="panel-body"><div class="morning-grid"><div>' +
        '<div class="panel-kicker">Текст письма</div>' +
        '<pre class="morning-text" id="morningText">' + esc(morningText) + '</pre>' +
        '<div class="button-row"><button type="button" class="btn btn-primary" data-action="copy-morning">' + icon('copy', 15) + ' Скопировать текст</button>' +
          '<button type="button" class="btn btn-ghost" data-action="mail-morning">' + icon('message', 15) + ' Открыть письмо в почте</button></div>' +
        '<p class="settings-note">Письмо откроется в вашем почтовом клиенте с уже заполненным текстом. Тема и получатель — ниже. Программа не отправляет письмо сама и не использует почтовый сервер.</p>' +
      '</div><aside class="morning-side"><form id="reportEmailForm" novalidate><label class="field"><span>Кому <em>почта руководителя или мастера</em></span><input id="reportEmail" name="email" type="text" maxlength="300" autocomplete="email" placeholder="master@example.ru" value="' + esc(email) + '"></label>' +
        '<div class="form-error" role="alert"></div>' +
        '<button type="submit" class="btn btn-xs btn-soft">' + icon('check', 13) + ' Сохранить адрес</button></form>' +
        '<p class="settings-note">Можно сохранить один адрес или несколько через запятую. Адрес не уходит из программы, пока вы сами не откроете почтовый клиент.</p>' +
      '</aside></div></div></section>';
    return pageHead({
      eyebrow: 'Документы · одна страница',
      title: 'Отчёт руководителю',
      subtitle: 'Вся картина на дату: допуск, просрочки, ближайшая неделя и что просить. Нажмите «Печать / PDF» и сохраните в PDF или отправьте на печать.',
      actions: '<button class="btn btn-primary" data-action="print">' + icon('print', 16) + ' Печать / PDF</button>'
    }) + '<div class="report-wrap">' + sheet + '</div>' + morning;
  }

  /* ───────────────────────── Настройки ───────────────────────── */

  function renderSetup(ctx) {
    var step = route.query.step === '2' ? '2' : '1';
    var progress = '<div class="setup-steps"><span class="' + (step === '1' ? 'is-active' : 'is-done') + '">1 · Организация</span><span class="' + (step === '2' ? 'is-active' : '') + '">2 · Что дальше</span></div>';
    if (step === '2') {
      return pageHead({
        eyebrow: 'Начало работы', title: 'Стартовый мастер',
        subtitle: 'Организация сохранена. Теперь можно проверить нормы, шаблоны и загрузить работников.'
      }) + progress +
        '<section class="panel setup-panel"><div class="panel-head"><div><div class="panel-kicker">Готово</div><h2 class="panel-title">' + esc(state.company.name) + '</h2></div></div>' +
        '<div class="panel-body"><p class="settings-text">' + esc(state.company.site || 'Площадка не указана') + ' · ' + esc(state.company.userName || 'Пользователь') + ' · ' + esc(state.company.userRole || '') + '</p>' +
        '<div class="setup-stats"><div><b>' + state.employees.length + '</b><span>работников</span></div><div><b>' + state.workplaces.length + '</b><span>рабочих мест</span></div><div><b>' + positionsList().length + '</b><span>должностей</span></div></div>' +
        '<ul class="check-list">' +
          '<li>' + icon('check', 15) + ' <a href="#/norms">Проверить нормы и сроки</a> — СИЗ, медосмотры, обучение и СОУТ.</li>' +
          '<li>' + icon('check', 15) + ' <a href="#/documents?tab=templates">Проверить шаблоны</a> — перечни вопросов и отметка проверки.</li>' +
          '<li>' + icon('check', 15) + ' <a href="#/import">Загрузить работников</a> — из 1С, Excel, CSV, Word или PDF.</li>' +
        '</ul>' +
        '<div class="doc-submit-row"><a class="btn btn-primary" href="#/dashboard">' + icon('arrow-right', 15) + ' Перейти к обзору</a><a class="btn btn-ghost" href="#/setup">← Изменить организацию</a></div>' +
        '<p class="settings-note">Демо-данные можно оставить для знакомства или заменить в «Настройках → Сбросить демо-данные» / импортом. Перед реальной работой проверьте нормы и шаблоны по действующим НПА.</p>' +
        '</div></section>';
    }
    return pageHead({
      eyebrow: 'Начало работы', title: 'Стартовый мастер',
      subtitle: 'Первый шаг — название организации, площадка и обращение. Данные сохранятся в файле на диске; ничего не отправляется в интернет.'
    }) + progress +
      '<section class="panel setup-panel"><div class="panel-head"><div><div class="panel-kicker">Шаг 1 из 2</div><h2 class="panel-title">Организация</h2></div></div>' +
      '<div class="panel-body"><form id="setupOrgForm" novalidate><div class="form-grid">' +
        '<label class="field span-2"><span>Название организации</span><input name="name" type="text" required maxlength="160" value="' + esc(state.company.name) + '"></label>' +
        '<label class="field span-2"><span>Площадка / подразделение верхнего уровня</span><input name="site" type="text" maxlength="160" value="' + esc(state.company.site || '') + '"></label>' +
        '<label class="field"><span>Имя пользователя</span><input name="userName" type="text" maxlength="80" value="' + esc(state.company.userName || '') + '"></label>' +
        '<label class="field"><span>Обращение <em>как в приветствии</em></span><input name="userRole" type="text" maxlength="80" value="' + esc(state.company.userRole || 'моя госпожа') + '"></label>' +
      '</div><div class="form-error" role="alert"></div><div class="doc-submit-row"><button type="submit" class="btn btn-primary">' + icon('arrow-right', 15) + ' Далее</button><a class="btn btn-ghost" href="#/dashboard">Пропустить</a></div></form>' +
      '<p class="settings-note">После сохранения откроются подсказки, что проверить дальше: нормы и сроки, шаблоны документов, импорт работников.</p></div></section>';
  }

  function renderSettings(ctx) {
    var s = ctx.summary;
    var isDesk = !!Desktop;
    var dataWarning = storageBroken && !isDesk
      ? '<div class="settings-warning">' + icon('alert', 16) + ' Браузер запретил локальное хранение. Изменения будут работать до перезагрузки страницы.</div>'
      : '';
    var versionLabel = isDesk ? 'версия ' + APP_VERSION_LABEL + ' · этап 2' : 'веб-версия ' + APP_VERSION_LABEL + ' · PWA';
    var storageLine = isDesk
      ? 'Данные лежат на этом компьютере: ' + pluralCount(state.employees.length, 'работник', 'работника', 'работников') + ', ' + ctx.deadlines.length + ' действующих сроков, ' + s.counts.overdue + ' просрочено. Ничего не отправляется в интернет.'
      : 'Данные лежат только в этом браузере (localStorage): ' + pluralCount(state.employees.length, 'работник', 'работника', 'работников') + ', ' + ctx.deadlines.length + ' действующих сроков, ' + s.counts.overdue + ' просрочено. Ничего не отправляется в интернет.';
    var dataButtons = isDesk
      ? '<div class="button-row"><button class="btn btn-primary" data-action="backup-now">' + icon('download', 15) + ' Резервная копия сейчас</button>' +
        '<button class="btn btn-ghost" data-action="open-data-folder">' + icon('folder', 15) + ' Открыть папку данных</button></div>' +
        '<div class="button-row"><button class="btn btn-ghost" data-action="export-json">' + icon('download', 15) + ' Скачать JSON</button>' +
        '<button class="btn btn-danger-ghost" data-action="reset-demo">' + icon('refresh', 15) + ' Сбросить демо-данные</button></div>'
      : '<div class="button-row"><button class="btn btn-ghost" data-action="export-json">' + icon('download', 15) + ' Скачать JSON</button>' +
        '<button class="btn btn-danger-ghost" data-action="reset-demo">' + icon('refresh', 15) + ' Сбросить демо-данные</button></div>';
    var dataNote = isDesk
      ? '<p class="settings-note">Резервные копии лежат в папке данных. Первая копия за день создаётся автоматически перед сохранением изменений. Сброс вернёт учебное предприятие «Медный ручей» и удалит ваши демо-изменения.</p>' +
        (desktopInfo && desktopInfo.statePath ? '<div class="settings-path">' + esc(desktopInfo.statePath) + '</div>' : '')
      : '<p class="settings-note">Сброс вернёт учебное предприятие «Медный ручей» и удалит ваши демо-изменения. Реальные персональные данные в веб-версию вносить нельзя.</p>';
    var backupHtml = '';
    if (isDesk) {
      var restoreOptions = (backupList || []).slice(0, 12).map(function (b) {
        var kind = b.kind === 'manual' ? 'ручная' : b.kind === 'safety' ? 'страховочная' : 'дневная';
        return '<option value="' + esc(b.name) + '">' + esc(kind) + ' · ' + esc(String(b.name).replace(/\.json$/, '')) + '</option>';
      }).join('');
      backupHtml = '<div class="backup-restore"><div class="backup-restore-title">Восстановить из копии</div>' +
        (restoreOptions
          ? '<div class="backup-row"><select id="backupSelect" aria-label="Выбрать резервную копию">' + restoreOptions + '</select><button type="button" class="btn btn-ghost" data-action="restore-backup">' + icon('refresh', 14) + ' Восстановить</button></div>' +
            '<p class="settings-note">Перед восстановлением текущее состояние сохранится как страховочная копия. Копия заменит все текущие изменения; после восстановления приложение перезагрузит данные.</p>'
          : '<p class="settings-note">Копий пока нет. Создайте резервную копию или измените данные — дневная появится сама.</p>') +
      '</div>';
    }
    return pageHead({
      eyebrow: 'Служба',
      title: 'Настройки',
      subtitle: isDesk
        ? 'Настольная версия для macOS. Данные лежат на этом компьютере, есть резервные копии. Здесь — состояние и служебные действия.'
        : 'Прототип этапа 1. Здесь пока только управление демо-данными и краткая карта того, что уже работает; настоящие настройки компании появятся вместе с Electron-версией.'
    }) + dataWarning +
      '<div class="settings-grid">' +
        '<section class="panel"><div class="panel-head"><div><div class="panel-kicker">Возможности</div><h2 class="panel-title">Что уже работает</h2></div><span class="soon-badge">' + (isDesk ? 'v' + esc(APP_VERSION_LABEL) : 'PWA') + '</span></div>' +
          '<div class="panel-body"><ul class="check-list">' +
            '<li>' + icon('check', 15) + ' Обзор, допуск, сроки, карточка работника, обучение, медосмотры, СИЗ, СОУТ.</li>' +
            '<li>' + icon('check', 15) + ' Приветствие со слоганом дня, база цитат, гороскоп Девы.</li>' +
            '<li>' + icon('check', 15) + ' Импорт XLSX/CSV/JSON/DOCX/PDF' + (isDesk ? ' и .doc через textutil' : '') + ', протокол с пунктами проверки и шесть бланков.</li>' +
            '<li>' + icon('check', 15) + ' Отметка выполнения, история, отчёт руководителю, печать и PDF.</li>' +
            (isDesk ? '<li>' + icon('check', 15) + ' Данные на диске, резервные копии, правое окно DeepSeek с официальным чатом.</li>' : '') +
            '<li>' + icon('check', 15) + ' Нормы и сроки, версии перечней вопросов, стартовый мастер.</li>' +
            '<li>' + icon('check', 15) + ' Демо-предприятие «Медный ручей», журнал действий.</li>' +
          '</ul></div></section>' +
        '<section class="panel"><div class="panel-head"><div><div class="panel-kicker">Дорожная карта</div><h2 class="panel-title">Что будет дальше</h2></div></div>' +
          '<div class="panel-body"><ul class="plain-list">' +
            '<li><b>Этап 2.</b> Шаблоны, нормы и сроки, стартовый мастер, наряды, проверки, происшествия, оборудование, риски, утренняя сводка и OCR — уже есть. Остались редактор макетов бланков, автоотправка писем и веб-кабинет.</li>' +
            '<li><b>Этап 3.</b> Нормы СИЗ, СОУТ по отчёту, журналы и формы с версиями НПА.</li>' +
            '<li><b>Этап 4.</b> Ежедневный отчёт на почту, эскалация, обучение в программе, поиск Ctrl+K.</li>' +
            '<li><b>Этап 5.</b> Наряды-допуски, риски, проверки, происшествия, оборудование.</li>' +
            '<li><b>Этап 6.</b> Мобильный обход, локальный сервер и веб-кабинет мастера.</li>' +
          '</ul></div></section>' +
        '<section class="panel"><div class="panel-head"><div><div class="panel-kicker">Данные</div><h2 class="panel-title">Демо-база</h2></div></div>' +
          '<div class="panel-body"><p class="settings-text">' + storageLine + '</p>' +
          dataButtons + backupHtml + dataNote + '</div></section>' +
        '<section class="panel"><div class="panel-head"><div><div class="panel-kicker">О программе</div><h2 class="panel-title">НаталиОТ</h2></div></div>' +
          '<div class="panel-body"><div class="about-row"><span>Версия</span><b>' + esc(versionLabel) + '</b></div>' +
          '<div class="about-row"><span>Хранение</span><b>' + (isDesk ? 'на этом компьютере · резервные копии' : 'localStorage браузера') + '</b></div>' +
          '<div class="about-row"><span>Основа</span><b>МиграФорт 2.6.7: оболочка, сроки, печать, обучение</b></div>' +
          '<div class="about-row"><span>Предметная часть</span><b>охрана труда на производстве</b></div>' +
          '<div class="button-row" style="margin-top:10px"><a class="btn btn-ghost" href="#/setup">' + icon('sparkles', 15) + ' Стартовый мастер</a></div>' +
          '<p class="settings-note">Это не финальная программа и не юридическое заключение. Правила, нормы и формы должны быть проверены моей госпожой и юристом по официальным текстам НПА.</p></div></section>' +
      '</div>';
  }

  function renderNotFound(title, text) {
    return pageHead({ eyebrow: 'Такой страницы нет', title: title || 'Не найдено', subtitle: text || 'Вернитесь на обзор.' }) +
      '<a class="btn btn-primary" href="#/dashboard">' + icon('arrow-left', 15) + ' На обзор</a>';
  }

  /* ───────────────────────── Для моей госпожи: цитаты ───────────────────────── */

  function renderQuotes(ctx) {
    var today = ctx.today;
    var q = Quotes.quoteFor(today);
    var slogan = Quotes.sloganFor(today);
    var qi = Quotes.QUOTES.indexOf(q);
    if (qi < 0) qi = 0;
    var list = Quotes.QUOTES.map(function (it, i) {
      var tag = it.kind === 'author' ? 'цитата' : it.kind === 'slogan' ? 'слоган' : 'пословица';
      return '<article class="quote-card" data-search="' + esc(norm(it.text + ' ' + it.author)) + '">' +
        '<div class="quote-text">«' + esc(it.text) + '»</div>' +
        '<div class="quote-meta"><span>' + esc(it.author) + '</span><em>' + tag + '</em></div>' +
      '</article>';
    }).join('');
    return pageHead({
      eyebrow: 'Для моей госпожи · слово дня',
      title: 'Слоган и цитаты',
      subtitle: 'Каждый день — новый слоган и новая цитата из базы. Всё работает офлайн и меняется с календарной датой.'
    }) +
      '<section class="quote-hero">' +
        '<div class="quote-hero-top"><span class="daily-kicker">Слово дня · ' + esc(M.longDate(today)) + '</span>' + icon('crown', 22) + '</div>' +
        '<div class="quote-mark">&laquo;</div>' +
        '<blockquote class="quote-big-text" id="quoteOfDay" data-index="' + qi + '">«' + esc(q.text) + '»</blockquote>' +
        '<div class="quote-big-author" id="quoteOfDayAuthor">— ' + esc(q.author) + '</div>' +
        '<div class="quote-slogan-row"><span>Слоган дня</span><b>' + esc(slogan) + '</b></div>' +
        '<div class="quote-actions">' +
          '<button type="button" class="btn btn-ghost" data-action="quote-next">' + icon('refresh', 15) + ' Ещё цитата</button>' +
          '<button type="button" class="btn btn-primary" data-action="show-welcome">' + icon('crown', 15) + ' Приветствие</button>' +
          '<a class="quote-link" href="#/horoscope">Гороскоп Девы ' + icon('arrow-right', 14) + '</a>' +
        '</div>' +
      '</section>' +
      '<div class="quotes-section-head"><div><div class="panel-kicker">База цитат</div><h2 class="quote-list-title">Сокровищница на каждый день</h2></div>' +
        '<span class="quote-count" id="quoteCount"></span></div>' +
      '<div class="toolbar">' +
        '<label class="search-field">' + icon('search', 16) + '<input id="quoteSearch" type="search" placeholder="Найти цитату или автора" aria-label="Поиск по цитатам"></label>' +
      '</div>' +
      '<div class="quote-grid" id="quoteGrid">' + list + '</div>' +
      '<div class="empty-state" id="quoteEmpty" hidden>' + '<div class="empty-icon">' + icon('search', 24) + '</div><div class="empty-title">Ничего не нашлось</div><div class="empty-text">Измените запрос — или нажмите «Ещё цитата» выше.</div></div>' +
      '<p class="fineprint">В базе — авторские цитаты, пословицы и слоганы НаталиОТ. Часть авторства традиционная: это литературная подборка, а не академический справочник.</p>';
  }

  function renderHoroscope(ctx) {
    var today = ctx.today;
    var h = Quotes.horoscopeFor(today);
    return pageHead({
      eyebrow: 'Для моей госпожи · звёздный компас',
      title: 'Гороскоп Девы',
      subtitle: 'Наталья родилась 20 сентября — её знак Дева. Текст обновляется каждый день по календарной дате. Это развлекательная открытка для настроения, а не астрологический или медицинский прогноз.',
      actions: '<a class="btn btn-ghost" href="#/quotes">' + icon('sparkles', 16) + ' Слово дня</a>'
    }) +
      '<section class="astro-hero">' +
        '<div class="astro-sign"><div class="astro-symbol">' + h.symbol + '</div><div><div class="astro-name">' + esc(h.sign) + '</div><div class="astro-dates">' + esc(h.dates) + '</div></div></div>' +
        '<div class="astro-birth"><span>День рождения</span><b>' + esc(h.birthday) + '</b></div>' +
        '<div class="astro-birth"><span>Стихия</span><b>' + esc(h.element) + '</b></div>' +
        '<div class="astro-birth"><span>Планета</span><b>' + esc(h.planet) + '</b></div>' +
        '<div class="astro-theme"><span>Главная нота дня</span><b>' + esc(h.theme) + '</b></div>' +
      '</section>' +
      '<div class="astro-grid">' +
        '<article class="astro-card astro-wide"><div class="astro-kicker">Общий настрой · ' + esc(M.longDate(today)) + '</div><p>' + esc(h.general) + '</p></article>' +
        '<article class="astro-card"><div class="astro-kicker">Дела</div><h3>' + icon('briefcase', 19) + ' Работа и забота</h3><p>' + esc(h.work) + '</p></article>' +
        '<article class="astro-card"><div class="astro-kicker">Забота о себе</div><h3>' + icon('heart', 19) + ' Мягко, но вовремя</h3><p>' + esc(h.care) + '</p></article>' +
        '<article class="astro-card"><div class="astro-kicker">Совет дня</div><h3>' + icon('sparkles', 19) + ' Маленькая опора</h3><p>' + esc(h.advice) + '</p></article>' +
        '<article class="astro-card astro-affirm"><div class="astro-kicker">Утверждение дня</div><p class="astro-affirm-text">' + esc(h.affirmation) + '</p></article>' +
      '</div>' +
      '<p class="fineprint">Традиционные характеристики знака: ' + esc(h.traits) + '. Гороскоп сгенерирован локально из сменных карточек по дате ' + esc(M.fmtDate(today)) + ' и никуда не отправляется. Следующая карточка — с наступлением календарного дня.</p>';
  }

  /* ───────────────────────── Приветствие и совет дня ───────────────────────── */

  var welcomeShown = false;

  function maybeShowWelcome() {
    if (welcomeShown) return;
    welcomeShown = true;
    if (route.query && route.query.welcome === '0') return;
    showWelcomeModal();
  }

  function showWelcomeModal() {
    var today = M.todayISO();
    var q = Quotes.quoteFor(today);
    var slogan = Quotes.sloganFor(today);
    var h = Quotes.horoscopeFor(today);
    var html = '<div class="modal welcome-modal" role="dialog" aria-modal="true" aria-labelledby="welcomeTitle">' +
      '<button type="button" class="icon-btn welcome-close" data-action="close-modal" aria-label="Закрыть приветствие">' + icon('x', 20) + '</button>' +
      '<div class="welcome-crown">' + icon('crown', 30) + '</div>' +
      '<div class="eyebrow">' + esc(M.longDate(today)) + ' · новая смена</div>' +
      '<h2 class="welcome-title" id="welcomeTitle">' + esc(greeting()) + ',<br>моя госпожа!</h2>' +
      '<p class="welcome-lead">Наталья, пусть день будет спокойным и ясным. Для главного у вас есть сила, а для деталей — эта программа.</p>' +
      '<div class="welcome-quote">«' + esc(q.text) + '»<span>— ' + esc(q.author) + '</span></div>' +
      '<div class="welcome-slogan"><span>Слоган дня</span><b>' + esc(slogan) + '</b></div>' +
      '<div class="welcome-astro">' + icon('star', 15) + ' <b>Дева:</b> ' + esc(h.theme) + '. <a href="#/horoscope">Открыть гороскоп</a></div>' +
      '<div class="welcome-actions">' +
        '<button type="button" class="btn btn-primary welcome-start" data-action="close-modal">' + icon('crown', 16) + ' Начать день</button>' +
        '<a class="welcome-link" href="#/quotes">Слоган и цитаты</a>' +
      '</div>' +
    '</div>';
    openModal(html);
    setTimeout(function () {
      var btn = document.querySelector('.welcome-start');
      if (btn) btn.focus();
    }, 80);
  }

  function nextQuote() {
    var el = document.getElementById('quoteOfDay');
    if (!el || !Quotes || !Quotes.QUOTES.length) return;
    var total = Quotes.QUOTES.length;
    var cur = Number(el.getAttribute('data-index')) || 0;
    var next = cur;
    while (next === cur && total > 1) next = Math.floor(Math.random() * total);
    var q = Quotes.QUOTES[next];
    el.textContent = '«' + q.text + '»';
    el.setAttribute('data-index', String(next));
    var author = document.getElementById('quoteOfDayAuthor');
    if (author) author.textContent = '— ' + q.author;
  }

  /* ───────────────────────── DeepSeek: правое окно ───────────────────────── */

  function aiContextText() {
    var today = M.todayISO();
    var deadlines = M.buildDeadlines(state.employees, state.workplaces, today);
    var s = M.summarize(state.employees, deadlines);
    var top = deadlines.filter(function (d) { return d.status.key === 'overdue'; }).slice(0, 5);
    return [
      'Контекст для помощника по охране труда.',
      'Дата: ' + M.fmtDate(today) + '. Организация (демо): ' + state.company.name + '.',
      'Работников: ' + state.employees.length + '. Допущено: ' + s.admission.admitted + '. Не допущено: ' + s.admission.blocked + '. Истекает срок: ' + s.admission.expiring + '.',
      'Сроков в контроле: ' + s.counts.total + '. Просрочено: ' + s.counts.overdue + '.',
      top.length ? 'Просроченные сроки: ' + top.map(function (d) { return d.subjectName + ' — ' + d.title + ' (' + M.fmtDate(d.due) + ')'; }).join('; ') + '.' : 'Просроченных сроков нет.',
      'Реальные персональные данные в контекст не включать. Отвечай как помощник моей госпожи; ссылайся на НПА и помечай предположения.'
    ].join('\n');
  }

  var AI_SCENARIOS = [
    { id: 'day', title: 'План на сегодня', tag: 'Приоритеты', desc: '5–7 действий по срокам и просрочкам',
      instruction: 'Ты — помощник специалиста по охране труда. Составь для меня план работы на сегодня из 5–7 конкретных действий. Опирайся только на данные ниже: не выдумывай сроки, документы и нормативные номера. Сначала — просроченное и допуск, затем ближайшие 7 дней и производственный контроль. Для каждого действия укажи, что сделать и какой документ подготовить. В конце перечисли, какие данные нужно уточнить. Не давай юридических гарантий.' },
    { id: 'letter', title: 'Письмо мастеру', tag: 'Эскалация', desc: 'Просрочки по участкам и что требуется',
      instruction: 'Ты — помощник специалиста по охране труда. Подготовь короткое деловое письмо мастеру или руководителю о состоянии охраны труда. В письме: 3 главные проблемы из данных ниже, что конкретно требуется от адресата и к какому сроку. Без запугивания и без медицинских диагнозов; говори только о сроках, документах и допуске. Не придумывай факты. Тон — уважительный, по делу.' },
    { id: 'git', title: 'Подготовка к проверке', tag: 'ГИТ и аудит', desc: 'Чек-лист по вашим документам и журналам',
      instruction: 'Ты — помощник специалиста по охране труда. Составь чек-лист подготовки к проверке на основании данных ниже. Раздели: что уже есть, что нужно проверить или подтянуть в первую очередь, что запросить у руководителей. Не ссылайся на конкретные статьи и номера НПА, если они не приведены; лучше сформулируй, что проверить по актуальной редакции. Отметь приоритеты: критично / важно / позже.' },
    { id: 'training', title: 'Обучение и медосмотры', tag: 'План на 30 дней', desc: 'Проект графика по подразделениям',
      instruction: 'Ты — помощник специалиста по охране труда. Составь проект плана обучения и медосмотров на ближайшие 30 дней на основе данных ниже. Сгруппируй по подразделениям; укажи, кого и когда направить и какие данные запросить у кадров. Не добавляй вымышленных работников и не выдумывай даты, которых нет в данных.' },
    { id: 'ppe', title: 'Нормы СИЗ', tag: 'Нормы и сроки', desc: 'Где риски и что уточнить по ЕТН',
      instruction: 'Ты — помощник специалиста по охране труда. Проверь перечень норм СИЗ и периодичности из данных ниже. Найди возможные расхождения, риски для сроков выдачи и пробелы, которые нужно уточнить по действующим ЕТН и локальным актам. Не утверждай нормы как окончательные; дай список вопросов для проверки.' },
    { id: 'protocol', title: 'Проверка протокола', tag: 'Документы', desc: 'Что сверить перед подписанием',
      instruction: 'Ты — помощник специалиста по охране труда. Помоги проверить проект протокола проверки знаний. Ниже — текущие версии шаблонов и сводка. Составь чек-лист: что сверить с локальными актами, программой обучения, составом комиссии, перечнем вопросов и результатами проверки. Не придумывай факты и не давай гарантий юридической силы.' }
  ];

  var aiScenarioId = 'day';
  var aiScenarioIncludeNames = false;

  function aiScenarioList() {
    var list = AI_SCENARIOS.slice();
    var emp = route.view === 'workers' ? findEmployee(route.id) : null;
    if (emp) {
      list.unshift({ id: 'worker', title: 'О работнике: ' + emp.fullName, tag: 'Карточка', desc: 'Комплект требований и что запросить',
        instruction: 'Ты — помощник специалиста по охране труда. Разбери комплект обязательных требований работника по данным ниже. Скажи, что требует внимания в первую очередь, какие отметки и документы запросить, что проверить до допуска. Не делай медицинских выводов и не придумывай факты.' });
    }
    return list;
  }

  function aiScenarioContext(selectedEmp) {
    var today = M.todayISO();
    if (selectedEmp) {
      var rows = M.buildDeadlines([selectedEmp], state.workplaces, today).filter(function (d) {
        return d.subjectType === 'employee' && d.subjectId === selectedEmp.id;
      });
      var lines = [
        'Работник: ' + selectedEmp.fullName,
        'Должность: ' + selectedEmp.position + '. Подразделение: ' + selectedEmp.unit + '.',
        'Дата приёма: ' + M.fmtDate(selectedEmp.hireDate) + '.',
        'Требования и сроки:'
      ];
      rows.forEach(function (d) {
        lines.push('- ' + d.title + ' — ' + (d.completedAt ? 'отмечено ' + M.fmtDate(d.completedAt) : 'не отмечено') +
          ', срок ' + M.fmtDate(d.due) + ', ' + d.status.label + '.');
      });
      return lines.join('\n');
    }
    var lines2 = [buildMorningSummaryText()];
    lines2.push('');
    lines2.push('Текущие шаблоны: перечень вопросов Б — версия ' + questionTemplate('Б').version + ' (' + questionTemplate('Б').status + '); бланк личной карточки СИЗ — версия ' + formTemplate('ppe-card').version + ' (' + formTemplate('ppe-card').status + ').');
    return lines2.join('\n');
  }

  function anonymizeAiText(text) {
    (state.employees || []).forEach(function (e, i) {
      text = text.split(e.fullName).join('Работник ' + (i + 1));
    });
    return text;
  }

  function buildAiScenarioPrompt(id) {
    var list = aiScenarioList();
    var sc = list.filter(function (x) { return x.id === id; })[0] || list[0];
    var emp = sc.id === 'worker' && route.view === 'workers' ? findEmployee(route.id) : null;
    var context = aiScenarioContext(emp);
    if (!aiScenarioIncludeNames) context = anonymizeAiText(context);
    var namesNote = aiScenarioIncludeNames ? 'ФИО приведены полностью.' : 'ФИО работников обезличены (Работник 1, Работник 2…).';
    return 'Запрос к DeepSeek: ' + sc.title + '\n\n' + sc.instruction + '\n\n' + namesNote + '\n\n--- Данные из НаталиОТ на ' + M.fmtDate(M.todayISO()) + ' ---\n' + context;
  }

  function openAiScenarios(preferredId) {
    var list = aiScenarioList();
    var wanted = preferredId || aiScenarioId || (route.view === 'workers' ? 'worker' : 'day');
    var sc = list.filter(function (x) { return x.id === wanted; })[0] || list[0];
    aiScenarioId = sc.id;
    var cards = list.map(function (x) {
      return '<button type="button" class="ai-scenario-btn' + (x.id === sc.id ? ' is-active' : '') + '" data-action="ai-scenario" data-scene="' + esc(x.id) + '">' +
        '<span class="ai-scenario-tag">' + esc(x.tag) + '</span><b>' + esc(x.title) + '</b><small>' + esc(x.desc) + '</small></button>';
    }).join('');
    var questionHost = !!document.getElementById('aiQuestion');
    var html = '<div class="modal ai-scenario-modal" role="dialog" aria-modal="true" aria-label="Сценарии запросов к DeepSeek">' +
      '<div class="modal-head"><div><div class="panel-kicker">DeepSeek · готовые запросы</div><h2 class="modal-title">Сценарии запросов</h2></div>' +
        '<button type="button" class="icon-btn" data-action="close-modal" aria-label="Закрыть сценарии">' + icon('x', 20) + '</button></div>' +
      '<div class="modal-body">' +
        '<p class="settings-text">Выберите задачу — программа соберёт запрос из сегодняшних сроков, допуска и производственных журналов. Запрос можно отредактировать. Он никуда не отправляется, пока вы сами не вставите его в DeepSeek.</p>' +
        '<div class="ai-scenario-grid">' + cards + '</div>' +
        '<label class="check-row check-row-single"><input type="checkbox" id="aiScenarioNames"' + (aiScenarioIncludeNames ? ' checked' : '') + '><span class="check-box"></span><span class="check-copy"><b>Указывать ФИО полностью</b><small>По умолчанию имена заменяются на «Работник 1», «Работник 2»… Медицинские диагнозы в запрос не попадают в любом случае.</small></span></label>' +
        '<label class="field"><span>Запрос для DeepSeek <em>можно отредактировать перед копированием</em></span><textarea id="aiScenarioText" rows="14" spellcheck="false">' + esc(buildAiScenarioPrompt(sc.id)) + '</textarea></label>' +
        '<div class="form-error" role="alert"></div>' +
        '<div class="doc-submit-row"><button type="button" class="btn btn-primary" data-action="copy-ai-scenario">' + icon('copy', 15) + ' Скопировать запрос</button>' +
          (questionHost ? '<button type="button" class="btn btn-ghost" data-action="ai-scenario-to-question">' + icon('arrow-right', 15) + ' Вставить в вопрос' + '</button>' : '') +
          '<span class="doc-submit-note">Затем вставьте запрос в окно DeepSeek: ⌘V / Ctrl+V.</span></div>' +
      '</div></div>';
    openModal(html);
    var cb = document.getElementById('aiScenarioNames');
    if (cb) cb.addEventListener('change', function () {
      aiScenarioIncludeNames = cb.checked;
      var ta = document.getElementById('aiScenarioText');
      if (ta) ta.value = buildAiScenarioPrompt(aiScenarioId);
    });
  }

  function aiDockHtml() {
    if (Desktop) {
      return '<div class="ai-backdrop" data-action="close-ai" aria-hidden="true"></div>' +
        '<aside class="ai-dock ai-dock-native" role="dialog" aria-label="Окно DeepSeek">' +
          '<div class="ai-head"><div class="ai-brand">' + logoMark(30) + '<div><b>DeepSeek</b><span>официальный чат · ваш вход</span></div></div>' +
            '<div class="ai-head-actions">' +
              '<button type="button" class="ai-open-out" data-action="ai-scenarios" title="Готовые запросы для DeepSeek">' + icon('sparkles', 15) + '<span>Сценарии</span></button>' +
              '<button type="button" class="ai-open-out" data-action="ai-open-external" title="Открыть DeepSeek в браузере">' + icon('message', 15) + '<span>В браузере</span></button>' +
              '<button type="button" class="icon-btn" data-action="close-ai" aria-label="Закрыть окно DeepSeek">' + icon('x', 20) + '</button>' +
            '</div></div>' +
          '<div class="ai-web-wrap">' +
            '<div class="ai-web-status" id="aiWebStatus">' + icon('message', 24) + '<b>Загружаем DeepSeek…</b><span>Нужен интернет. Вход — на сайте DeepSeek; пароль программа не видит.</span>' +
              '<div class="ai-status-actions">' +
                '<button type="button" class="btn btn-soft btn-sm" data-action="ai-google-inapp">' + icon('message', 14) + ' Войти через Google</button>' +
                '<button type="button" class="btn btn-ghost btn-sm" data-action="ai-show-window">' + icon('file', 14) + ' Показать окно DeepSeek</button>' +
                '<button type="button" class="btn btn-ghost btn-sm" data-action="ai-refresh">' + icon('refresh', 14) + ' Обновить окно</button>' +
              '</div>' +
              '<span class="ai-status-hint">Google не разрешает свой вход во встроенном окне. Кнопка откроет Яндекс.Браузер только для шага Google; после успешного входа сессия DeepSeek сама вернётся в это окно. Если вы уже вошли в Google в браузере, подтвердите аккаунт и вернитесь.</span>' +
            '</div>' +
            '<webview id="deepseekView" class="ai-webview" src="https://chat.deepseek.com/" partition="persist:deepseek" allowpopups></webview>' +
          '</div>' +
        '</aside>';
    }
    var chips = [
      'Какие документы проверить перед сменой?',
      'Как составить протокол проверки знаний?',
      'Какие сроки у периодического медосмотра?',
      'Что входит в вводный инструктаж?',
      'Как оформить выдачу СИЗ?'
    ];
    return '<div class="ai-backdrop" data-action="close-ai" aria-hidden="true"></div>' +
      '<aside class="ai-dock" role="dialog" aria-label="Окно DeepSeek">' +
        '<div class="ai-head"><div class="ai-brand">' + logoMark(30) + '<div><b>DeepSeek</b><span>официальный чат · ваш вход</span></div></div>' +
          '<div class="ai-head-actions"><button type="button" class="ai-open-out" data-action="ai-scenarios" title="Готовые запросы для DeepSeek">' + icon('sparkles', 15) + '<span>Сценарии</span></button>' +
          '<button type="button" class="icon-btn" data-action="close-ai" aria-label="Закрыть окно DeepSeek">' + icon('x', 20) + '</button></div></div>' +
        '<div class="ai-body">' +
          '<div class="ai-note">' + icon('info', 16) + '<span>В веб-версии PWA сайт DeepSeek не разрешает встраивать себя в iframe. Он открывается в соседнем окне. В Electron-версии это будет настоящее окно справа — со своим входом и без хранения вашего пароля программой.</span></div>' +
          '<a class="btn btn-primary ai-open-link" href="https://chat.deepseek.com/" target="_blank" rel="noopener noreferrer">' + icon('message', 16) + ' Открыть DeepSeek <span aria-hidden="true">↗</span></a>' +
          '<div class="ai-step">1. Скопируйте вопрос или краткую сводку. 2. Откройте DeepSeek. 3. Вставьте и спросите.</div>' +
          '<div class="ai-label">Быстрые вопросы</div>' +
          '<div class="ai-chips">' + chips.map(function (q) { return '<button type="button" class="todo-chip" data-action="ai-quick" data-q="' + esc(q) + '">' + esc(q) + '</button>'; }).join('') + '</div>' +
          '<label class="field"><span>Ваш вопрос к DeepSeek</span><textarea id="aiQuestion" rows="3" placeholder="Например: какие документы проверить перед сменой?"></textarea></label>' +
          '<div class="ai-actions">' +
            '<button type="button" class="btn btn-soft btn-sm" data-action="copy-ai-question">' + icon('copy', 14) + ' Скопировать вопрос</button>' +
            '<button type="button" class="btn btn-ghost btn-sm" data-action="copy-ai-context">' + icon('copy', 14) + ' Скопировать сводку</button>' +
          '</div>' +
          '<div class="ai-foot">' + icon('shield', 14) + ' Пароль DeepSeek вводится только на сайте DeepSeek. В демо-данных нет реальных людей.</div>' +
        '</div>' +
      '</aside>';
  }

  function openAiDock() {
    var root = document.getElementById('ai-root');
    if (!root) return;
    root.innerHTML = aiDockHtml();
    root.classList.add('is-open');
    document.body.classList.add('ai-open');
    if (Desktop) {
      var wv = document.getElementById('deepseekView');
      var status = document.getElementById('aiWebStatus');
      if (wv && status) {
        var firstLoadDone = false;
        var showStatus = function (text) {
          var b = status.querySelector('b');
          if (b) b.textContent = text;
          status.hidden = false;
        };
        /* Статус-оверлей нужен только для первой загрузки и для ручного «Обновить»:
           иначе любая навигация входа (Google/hCaptcha) снова закрывает страницу. */
        wv.addEventListener('did-start-loading', function () { if (!firstLoadDone) showStatus('Загружаем DeepSeek…'); });
        wv.addEventListener('did-finish-load', function () { firstLoadDone = true; status.hidden = true; });
        wv.addEventListener('did-fail-load', function (e) {
          if (e && e.isMainFrame === false) return;
          showStatus('DeepSeek не загрузился. Проверьте интернет или откройте в браузере.');
        });
      }
    }
    setTimeout(function () {
      var q = document.getElementById('aiQuestion');
      if (q) q.focus();
    }, 50);
  }

  function closeAiDock() {
    var root = document.getElementById('ai-root');
    if (!root) return;
    root.classList.remove('is-open');
    root.innerHTML = '';
    document.body.classList.remove('ai-open');
  }

  function copyText(text, successText) {
    var ok = false;
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      ok = document.execCommand('copy');
      ta.remove();
    } catch (e) { ok = false; }
    if (!ok && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        toast(successText || 'Скопировано. Вставьте в DeepSeek — и спросите.');
      }).catch(function () {
        toast('Не удалось скопировать. Выделите текст и нажмите ⌘C.');
      });
      return;
    }
    toast(ok ? (successText || 'Скопировано. Вставьте в DeepSeek — и спросите.') : 'Не удалось скопировать. Выделите текст и нажмите ⌘C.');
  }

  /* ───────────────────────── Импорт данных ───────────────────────── */

  var importUi = null;
  var IMPORT_ALIASES = {
    fullName: ['фио', 'ф и о', 'фамилия имя отчество', 'работник', 'сотрудник', 'физлицо', 'fullname', 'employee', 'name'],
    position: ['должность', 'профессия', 'позиция', 'position', 'jobtitle'],
    unit: ['подразделение', 'структурное подразделение', 'цех', 'отдел', 'участок', 'склад', 'служба', 'department', 'unit'],
    hireDate: ['дата приема', 'дата приема на работу', 'дата трудоустройства', 'принят', 'hiredate', 'hire date'],
    personnelNo: ['табельный номер', 'табельный', 'таб номер', 'таб номер сотрудника', 'personnelno', 'personnel number']
  };

  function normHeader(h) {
    return norm(String(h || '')).replace(/[^a-zа-я0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function mapImportHeaders(headers) {
    var nh = headers.map(normHeader);
    var map = {};
    Object.keys(IMPORT_ALIASES).forEach(function (field) {
      var found = null;
      IMPORT_ALIASES[field].some(function (alias) {
        var i = nh.indexOf(alias);
        if (i >= 0) { found = headers[i]; return true; }
        return false;
      });
      if (!found) {
        IMPORT_ALIASES[field].some(function (alias) {
          if (alias.length < 5) return false;
          var i = nh.findIndex(function (h) { return h.indexOf(alias) >= 0; });
          if (i >= 0) { found = headers[i]; return true; }
          return false;
        });
      }
      map[field] = found;
    });
    return map;
  }

  function findHeaderRow(aoa) {
    var best = 0, bestScore = -1, bestMap = null;
    var limit = Math.min(aoa.length, 20);
    for (var r = 0; r < limit; r++) {
      var headers = aoa[r].map(function (c) { return String(c == null ? '' : c).trim(); });
      if (headers.filter(Boolean).length < 2) continue;
      var map = mapImportHeaders(headers);
      var score = 0;
      Object.keys(map).forEach(function (k) { if (map[k]) score++; });
      if (!map.fullName) score -= 2;
      if (score > bestScore) { best = r; bestScore = score; bestMap = map; }
    }
    return { row: best, map: bestMap, score: bestScore };
  }

  function uniqueHeaders(headers) {
    var used = {};
    return headers.map(function (h, i) {
      var name = String(h == null ? '' : h).trim() || ('Колонка ' + (i + 1));
      var base = name, n = 2;
      while (used[name]) name = base + ' (' + (n++) + ')';
      used[name] = true;
      return name;
    });
  }

  function tableFromAoa(aoa) {
    aoa = (aoa || []).filter(function (r) { return Array.isArray(r); });
    while (aoa.length && aoa[0].every(function (c) { return String(c == null ? '' : c).trim() === ''; })) aoa.shift();
    if (!aoa.length) throw new Error('В файле нет таблицы с данными.');
    var found = findHeaderRow(aoa);
    var hi = found.row;
    if (found.score < 1) hi = 0;
    var headers = uniqueHeaders(aoa[hi]);
    var rows = [];
    for (var r = hi + 1; r < aoa.length; r++) {
      var arr = aoa[r];
      if (!arr || arr.every(function (c) { return String(c == null ? '' : c).trim() === ''; })) continue;
      var o = {};
      headers.forEach(function (h, i) { o[h] = arr[i] == null ? '' : arr[i]; });
      rows.push(o);
    }
    var mapping = mapImportHeaders(headers);
    if (!mapping.fullName && headers.length) mapping.fullName = headers[0];
    return { headers: headers, rows: rows, mapping: mapping };
  }

  function mappedImportRows(rows, mapping) {
    return rows.map(function (row) {
      var fullName = String(mapping.fullName && row[mapping.fullName] != null ? row[mapping.fullName] : '').trim().replace(/\s+/g, ' ');
      var positionTitle = mapping.position && row[mapping.position] != null ? String(row[mapping.position]).trim() : '';
      var unit = mapping.unit && row[mapping.unit] != null ? String(row[mapping.unit]).trim() : '';
      var hireRaw = mapping.hireDate ? row[mapping.hireDate] : '';
      var hireDate = normalizeImportDate(hireRaw);
      var personnelNo = mapping.personnelNo && row[mapping.personnelNo] != null ? String(row[mapping.personnelNo]).trim() : '';
      return { fullName: fullName, positionTitle: positionTitle, unit: unit, hireDate: hireDate, personnelNo: personnelNo };
    });
  }

  function normalizeImportDate(v) {
    if (v == null || v === '') return '';
    if (v instanceof Date && !isNaN(v)) return M.toISODate(v);
    if (typeof v === 'number' && window.XLSX && XLSX.SSF && XLSX.SSF.parse_date_code) {
      var dc = XLSX.SSF.parse_date_code(v);
      if (dc && dc.y) return dc.y + '-' + ('0' + dc.m).slice(-2) + '-' + ('0' + dc.d).slice(-2);
    }
    var s = String(v).trim();
    var m = /^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})/.exec(s);
    if (m) {
      var iso = m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
      if (M.isISODate(iso)) return iso;
    }
    m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (m) {
      var iso2 = m[1] + '-' + m[2] + '-' + m[3];
      if (M.isISODate(iso2)) return iso2;
    }
    var d = new Date(s);
    if (!isNaN(d)) return M.toISODate(d);
    return '';
  }

  function excelSerialToTable(wb) {
    var sheetName = wb.SheetNames[0];
    var ws = wb.Sheets[sheetName];
    var aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '', blankrows: false });
    return { table: tableFromAoa(aoa), sheetName: sheetName };
  }

  function decodeCsvBuffer(buf) {
    var bytes = new Uint8Array(buf);
    var utf = new TextDecoder('utf-8').decode(bytes).replace(/^\uFEFF/, '');
    if (utf.indexOf('\uFFFD') >= 0) {
      try { return new TextDecoder('windows-1251').decode(bytes); } catch (e) {}
    }
    return utf;
  }

  function parseHtmlDocument(html) {
    var doc = new DOMParser().parseFromString(html, 'text/html');
    var tables = Array.prototype.slice.call(doc.querySelectorAll('table'));
    for (var t = 0; t < tables.length; t++) {
      var trs = Array.prototype.slice.call(tables[t].querySelectorAll('tr'));
      if (trs.length < 2) continue;
      var aoa = trs.map(function (tr) {
        return Array.prototype.slice.call(tr.querySelectorAll('th,td')).map(function (td) { return td.textContent.trim(); });
      });
      var found = findHeaderRow(aoa);
      if (found.score >= 1 && found.map && found.map.fullName) {
        return { table: tableFromAoa(aoa), text: '' };
      }
    }
    var text = (doc.body.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
    return { table: null, text: text };
  }

  async function parseDocxBuffer(buf) {
    if (!window.mammoth) throw new Error('Не загрузилась библиотека чтения DOCX.');
    var result = await mammoth.convertToHtml({ arrayBuffer: buf });
    return parseHtmlDocument(result.value);
  }

  async function parsePdfBuffer(buf) {
    if (!window.pdfjsLib) throw new Error('Не загрузилась библиотека чтения PDF.');
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
    /* PDF.js забирает ArrayBuffer в worker (detach). Копируем, чтобы исходные
       байты остались доступны для OCR, если текстовый слой отсутствует. */
    var pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buf).slice() }).promise;
    var lines = [];
    var count = Math.min(pdf.numPages, 30);
    for (var i = 1; i <= count; i++) {
      var page = await pdf.getPage(i);
      var content = await page.getTextContent();
      var line = '', lineY = null;
      content.items.forEach(function (it) {
        if (!it.str) return;
        var y = it.transform ? it.transform[5] : null;
        if (lineY === null || y === null || Math.abs(y - lineY) > 2) {
          if (line.trim()) lines.push(line.trim());
          line = ''; lineY = y;
        }
        line += it.str + (it.hasEOL ? '' : ' ');
      });
      if (line.trim()) lines.push(line.trim());
    }
    return { text: lines.join('\n'), pages: pdf.numPages };
  }

  function tableFromJsonText(text) {
    var parsed = JSON.parse(String(text || ''));
    var arr = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.value) ? parsed.value : null);
    if (!arr) {
      var key = parsed && Object.keys(parsed).find(function (k) { return Array.isArray(parsed[k]); });
      if (key) arr = parsed[key];
    }
    if (!arr || !arr.length) throw new Error('В JSON не найден массив строк. Подойдёт массив объектов или OData-выгрузка с полем value.');
    if (!arr.every(function (x) { return x && typeof x === 'object' && !Array.isArray(x); })) return tableFromAoa(arr);
    var headers = [];
    arr.forEach(function (o) { Object.keys(o).forEach(function (k) { if (headers.indexOf(k) < 0) headers.push(k); }); });
    var table = { headers: headers, rows: arr, mapping: mapImportHeaders(headers) };
    if (!table.mapping.fullName && headers.length) table.mapping.fullName = headers[0];
    return table;
  }

  function bufferToBase64(buf) {
    var bytes = new Uint8Array(buf);
    var chunks = [];
    var step = 0x8000;
    for (var i = 0; i < bytes.length; i += step) {
      chunks.push(String.fromCharCode.apply(null, bytes.subarray(i, i + step)));
    }
    return btoa(chunks.join(''));
  }

  async function parseImportFile(file) {
    if (!file) return;
    var ext = (file.name.split('.').pop() || '').toLowerCase();
    var buf = await file.arrayBuffer();
    var out = { status: 'tabular', fileName: file.name, fileSize: file.size, fileExt: ext, rows: [], mapping: {}, headers: [], mappedRows: [], sheetName: '', totalRows: 0 };
    try {
      if (ext === 'xlsx' || ext === 'xls') {
        if (!window.XLSX) throw new Error('Не загрузилась библиотека чтения Excel.');
        var wb = XLSX.read(new Uint8Array(buf), { type: 'array', cellDates: true });
        var res = excelSerialToTable(wb);
        out.table = res.table; out.sheetName = res.sheetName;
      } else if (ext === 'csv') {
        if (!window.XLSX) throw new Error('Не загрузилась библиотека чтения CSV.');
        var txt = decodeCsvBuffer(buf);
        var wb2 = XLSX.read(txt, { type: 'string', cellDates: true });
        var res2 = excelSerialToTable(wb2);
        out.table = res2.table; out.sheetName = res2.sheetName;
      } else if (ext === 'json') {
        out.table = tableFromJsonText(new TextDecoder('utf-8').decode(new Uint8Array(buf)));
      } else if (ext === 'docx') {
        var dr = await parseDocxBuffer(buf);
        if (dr.table) out.table = dr.table;
        else out = { status: 'text', fileName: file.name, fileSize: file.size, fileExt: ext, text: dr.text, message: 'DOCX распознан как текст. Чтобы импортировать работников, вставьте в документ таблицу с заголовками «ФИО», «Должность», «Подразделение», «Дата приёма».' };
      } else if (ext === 'pdf') {
        var pr = await parsePdfBuffer(buf);
        if (!pr.text || pr.text.length < 20) {
          if (!Desktop || !Desktop.ocrPdf) throw new Error('В PDF не найден текстовый слой. Распознавание сканов доступно в настольной версии на macOS.');
          var ocr = await Desktop.ocrPdf(bufferToBase64(buf), file.name);
          if (!ocr || !ocr.text || ocr.text.replace(/\s+/g, '').length < 20) throw new Error('В PDF не найден текстовый слой, и OCR не смог распознать текст. Проверьте качество скана.');
          out = { status: 'text', fileName: file.name, fileSize: file.size, fileExt: ext, text: ocr.text, pages: pr.pages, ocr: true, message: 'Скан PDF распознан локально через OCR (macOS Vision). Проверьте текст: возможны ошибки распознавания. Для импорта работников лучше Excel/CSV или DOCX с таблицей.' };
        } else {
          out = { status: 'text', fileName: file.name, fileSize: file.size, fileExt: ext, text: pr.text, pages: pr.pages, message: 'Текст из PDF извлечён локально. Для импорта работников лучше подходит Excel/CSV или DOCX с таблицей.' };
        }
      } else if (ext === 'doc') {
        var head = new Uint8Array(buf, 0, Math.min(8, buf.byteLength));
        var isOle = head[0] === 0xD0 && head[1] === 0xCF && head[2] === 0x11 && head[3] === 0xE0;
        if (Desktop && Desktop.convertDoc) {
          var docHtml = await Desktop.convertDoc(new Uint8Array(buf), file.name);
          var dh = parseHtmlDocument(docHtml);
          if (dh.table) out.table = dh.table;
          else out = { status: 'text', fileName: file.name, fileSize: file.size, fileExt: ext, text: dh.text, message: 'DOC сконвертирован локально через textutil (macOS). Таблица с заголовками не найдена — показан текст. Для импорта списка вставьте таблицу с заголовками «ФИО», «Должность», «Подразделение», «Дата приёма».' };
        } else {
          throw new Error(isOle
            ? 'Старый двоичный .doc в браузере не разбирается. Сохраните его как .docx или PDF. В настольном приложении НаталиОТ он читается автоматически через textutil (macOS).'
            : 'Файл с расширением .doc не удалось распознать. Сохраните его как .docx или PDF.');
        }
      } else {
        throw new Error('Формат .' + ext + ' пока не поддерживается. Подходят XLSX, XLS, CSV, JSON, DOCX и PDF.');
      }

      if (out.status === 'tabular') {
        var table = out.table;
        out.rows = table.rows;
        out.headers = table.headers;
        out.mapping = table.mapping;
        out.mappedRows = mappedImportRows(table.rows, table.mapping);
        out.totalRows = table.rows.length;
        out.fixture = (file.size === 0) ? 'empty' : '';
      }
      importUi = out;
    } catch (err) {
      importUi = { status: 'error', fileName: file.name, fileSize: file.size, fileExt: ext, error: err && err.message ? err.message : String(err) };
    }
    render({ keepScroll: true });
  }

  async function fetchOdataImport() {
    if (!Desktop || !Desktop.fetchUrl) {
      toast('Прямой запрос к 1С доступен в настольном приложении.');
      return;
    }
    var urlEl = document.getElementById('odataUrl');
    var userEl = document.getElementById('odataUser');
    var passEl = document.getElementById('odataPassword');
    var errEl = document.getElementById('odataError');
    var btn = document.querySelector('[data-action="fetch-odata"]');
    function showErr(msg) { if (errEl) errEl.textContent = msg || ''; }
    showErr('');
    var url = urlEl ? urlEl.value.trim() : '';
    if (!/^https?:\/\//i.test(url)) {
      showErr('Укажите адрес вида http://server/base/odata/standard.odata/... (с $format=json в конце запроса).');
      if (urlEl) urlEl.focus();
      return;
    }
    if (btn) { btn.disabled = true; btn.classList.add('is-busy'); btn.textContent = 'Загружаем…'; }
    try {
      var resp = await Desktop.fetchUrl({
        url: url,
        username: userEl ? userEl.value : '',
        password: passEl ? passEl.value : ''
      });
      var table = tableFromJsonText(resp && resp.text);
      var fileName = '1С OData · ' + new URL(url).host;
      importUi = {
        status: 'tabular', fileName: fileName, fileSize: resp && resp.text ? resp.text.length : 0,
        fileExt: 'odata', rows: table.rows, headers: table.headers, mapping: table.mapping,
        mappedRows: mappedImportRows(table.rows, table.mapping), sheetName: 'OData',
        totalRows: table.rows.length, sourceUrl: url, isOdata: true
      };
      render({ keepScroll: true });
      toast('Получено строк: ' + table.rows.length + '. Проверьте сопоставление колонок.');
    } catch (e) {
      var text = String(e && e.message ? e.message : e).replace(/^Error invoking remote method '[^']+': Error: /, '');
      showErr('Не удалось получить данные: ' + text);
      if (btn) { btn.disabled = false; btn.classList.remove('is-busy'); btn.textContent = 'Загрузить из 1С'; }
    }
  }

  function cellPreview(v) {
    if (v instanceof Date) return M.fmtDate(M.toISODate(v));
    return String(v == null ? '' : v);
  }

  function renderImport(ctx) {
    var ui = importUi;
    var preview = '';
    if (ui) {
      if (ui.status === 'error') {
        preview = '<section class="panel import-result"><div class="panel-head"><div><div class="panel-kicker">Файл · ' + esc(ui.fileName) + '</div><h2 class="panel-title">Не удалось прочитать</h2></div></div>' +
          '<div class="panel-body"><div class="import-error">' + icon('alert', 18) + ' <span>' + esc(ui.error) + '</span></div></div></section>';
      } else if (ui.status === 'text') {
        preview = '<section class="panel import-result"><div class="panel-head"><div><div class="panel-kicker">Файл · ' + esc(ui.fileName) + '</div><h2 class="panel-title">Текст распознан</h2></div>' +
          '<button type="button" class="btn btn-xs btn-soft" data-action="clear-import">Закрыть</button></div>' +
          '<div class="panel-body"><p class="import-message">' + esc(ui.message || '') + '</p>' +
          '<div class="import-metrics"><span>Символов: <b>' + ui.text.length + '</b></span>' + (ui.pages ? '<span>Страниц: <b>' + ui.pages + '</b></span>' : '') + '</div>' +
          '<pre class="import-text">' + esc(ui.text.slice(0, 4000)) + (ui.text.length > 4000 ? '\n… ещё ' + (ui.text.length - 4000) + ' символов' : '') + '</pre></div></section>';
      } else if (ui.status === 'tabular') {
        var m = ui.mapping || {};
        var mappedNames = [
          ['fullName', 'ФИО'], ['position', 'Должность'], ['unit', 'Подразделение'], ['hireDate', 'Дата приёма'], ['personnelNo', 'Табельный №']
        ].map(function (pair) {
          return '<span class="mapping-chip ' + (m[pair[0]] ? 'is-ok' : 'is-miss') + '"><b>' + pair[1] + '</b> ' + (m[pair[0]] ? '← ' + esc(m[pair[0]]) : '— не найдено') + '</span>';
        }).join('');
        var validRows = ui.mappedRows.filter(function (r) { return r.fullName; });
        var noPos = ui.mappedRows.filter(function (r) { return r.fullName && !r.positionTitle; }).length;
        var headers = ui.headers || [];
        var previewRows = (ui.rows || []).slice(0, 5);
        var tableHtml = '<div class="table-wrap"><table class="data-table import-table"><thead><tr>' + headers.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' +
          previewRows.map(function (row) { return '<tr>' + headers.map(function (h) { return '<td>' + esc(cellPreview(row[h])) + '</td>'; }).join('') + '</tr>'; }).join('') +
          '</tbody></table></div>';
        preview = '<section class="panel import-result"><div class="panel-head"><div><div class="panel-kicker">Файл · ' + esc(ui.fileName) + '</div><h2 class="panel-title">Распознано строк: ' + ui.totalRows + '</h2></div>' +
          '<button type="button" class="btn btn-xs btn-soft" data-action="clear-import">Закрыть</button></div>' +
          '<div class="panel-body"><div class="import-metrics"><span>Строк: <b>' + ui.totalRows + '</b></span><span>К импорту: <b>' + validRows.length + '</b></span>' + (ui.sheetName ? '<span>Лист: <b>' + esc(ui.sheetName) + '</b></span>' : '') + '</div>' +
          '<div class="mapping-row">' + mappedNames + '</div>' +
          (noPos ? '<p class="import-warning">' + icon('alert', 15) + ' У ' + noPos + ' строк не указана должность — для них будет создана черновая должность «Должность не указана» с условными требованиями.</p>' : '') +
          (validRows.length ? tableHtml : '<div class="import-error">' + icon('alert', 18) + ' <span>Не найдена колонка ФИО. Переименуйте заголовок в «ФИО» или «Сотрудник» и загрузите файл снова.</span></div>') +
          (validRows.length ? '<div class="import-actions"><button type="button" class="btn btn-primary" data-action="import-employees">' + icon('upload', 16) + ' Импортировать работников: ' + validRows.length + '</button><span class="import-note">Дубликаты по ФИО будут пропущены. Новые должности получат условные требования — проверьте их в карточке.</span></div>' : '') +
          '</div></section>';
      } else if (ui.status === 'done') {
        preview = '<section class="panel import-result"><div class="panel-head"><div><div class="panel-kicker">Файл · ' + esc(ui.fileName) + '</div><h2 class="panel-title">Импорт завершён</h2></div></div>' +
          '<div class="panel-body"><div class="import-metrics"><span>Добавлено: <b>' + ui.result.added + '</b></span><span>Пропущено дублей: <b>' + ui.result.duplicates + '</b></span><span>Пропущено строк: <b>' + ui.result.skipped + '</b></span></div>' +
          '<p class="import-message">Новые работники уже получили стартовый комплект требований. Проверьте должности и даты в карточках.</p>' +
          '<div class="import-actions"><a class="btn btn-primary" href="#/workers">' + icon('users', 16) + ' Открыть работников</a>' + (ui.importId ? '<button type="button" class="btn btn-ghost" data-action="undo-import" data-id="' + esc(ui.importId) + '">' + icon('refresh', 15) + ' Отменить этот импорт</button>' : '') + '</div></div></section>';
      }
    }

    var odataPanel = Desktop
      ? '<section class="panel odata-panel"><div class="panel-head"><div><div class="panel-kicker">1С · OData / HTTP-сервис</div><h2 class="panel-title">Загрузить JSON по адресу</h2></div></div>' +
        '<div class="panel-body"><div class="form-grid">' +
          '<label class="field span-2"><span>URL запроса <em>ответ должен быть JSON; для 1С OData обычно добавьте $format=json</em></span><input id="odataUrl" type="url" maxlength="2000" autocomplete="off" placeholder="http://server/base/odata/standard.odata/Catalog_Сотрудники?$format=json"></label>' +
          '<label class="field"><span>Логин 1С <em>необязательно</em></span><input id="odataUser" type="text" maxlength="200" autocomplete="username"></label>' +
          '<label class="field"><span>Пароль 1С <em>не сохраняется</em></span><input id="odataPassword" type="password" maxlength="200" autocomplete="current-password"></label>' +
        '</div>' +
        '<div class="odata-actions"><button type="button" class="btn btn-primary" data-action="fetch-odata">' + icon('building', 16) + ' Загрузить из 1С</button>' +
          '<span class="import-note">Запрос делает приложение; ограничений CORS браузера нет. Логин и пароль используются только для этого запроса и не записываются в state.json и журнал.</span></div>' +
        '<div class="form-error" id="odataError" role="alert"></div>' +
      '</div></section>'
      : '<section class="panel odata-panel"><div class="panel-body"><div class="import-note">Прямой запрос к 1С OData доступен в настольном приложении. В браузере используйте выгрузку XLSX/CSV/JSON.</div></div></section>';

    return pageHead({
      eyebrow: 'Данные · перенос без ручного ввода',
      title: 'Импорт данных',
      subtitle: 'Загрузите выгрузку из 1С, Excel или CSV, документ Word или PDF. Программа постарается узнать таблицу работников и показать, что именно будет перенесено.'
    }) +
      '<div class="import-sources">' +
        '<div class="import-source"><span class="source-icon">' + icon('building', 20) + '</span><b>1С:ЗУП / ERP</b><p>Выгрузка в XLSX, CSV или JSON. В настольной версии — прямой GET по URL OData/HTTP-сервиса (JSON) с логином и паролем 1С.</p></div>' +
        '<div class="import-source"><span class="source-icon">' + icon('upload', 20) + '</span><b>Excel и CSV</b><p>Первый лист книги. Заголовки «ФИО», «Должность», «Подразделение», «Дата приёма», «Табельный номер». Умный поиск шапки таблицы.</p></div>' +
        '<div class="import-source"><span class="source-icon">' + icon('file', 20) + '</span><b>DOCX и PDF</b><p>Таблица Word с заголовками импортируется как список. Из PDF и DOCX без таблицы извлекается текст; сканы PDF распознаются локально через OCR (macOS, настольная версия).</p></div>' +
      '</div>' + odataPanel +
      '<section class="panel import-drop-panel">' +
        '<label class="dropzone" id="importDrop" for="importFile">' +
          '<span class="dropzone-icon">' + icon('upload', 26) + '</span>' +
          '<span><b>Выберите файл</b><span>или перетащите сюда · XLSX, XLS, CSV, JSON, DOCX, PDF</span><small>Файл читается только у вас в браузере и никуда не отправляется. Старый двоичный .doc в веб-версии не поддерживается — нужен .docx или PDF.</small></span>' +
          '<input type="file" id="importFile" accept=".xlsx,.xls,.csv,.json,.docx,.doc,.pdf" hidden>' +
        '</label>' +
      '</section>' + preview + importHistoryHtml() +
      '<p class="fineprint">После импорта новых людей можно проверить в «Работниках». Перед реальным применением сверьте должности, даты и требования. Для 1С доступны выгрузка файлом и прямой JSON-запрос по OData-адресу (в настольной версии).</p>';
  }

  function ensurePositionForImport(title, unit) {
    var t = String(title || '').trim();
    var u = String(unit || '').trim();
    if (t) {
      var existing = positionsList().filter(function (p) { return norm(p.title) === norm(t); })[0];
      if (existing) return existing;
      var id = 'imp_' + normHeader(t).replace(/\s+/g, '_').slice(0, 24) + '_' + positionsList().length;
      var fresh = { id: id, title: t, unit: u || 'Не указано', program: 'Б', medicalMonths: 12, trainingMonths: 36, briefingMonths: 6, conditionsClass: '2', factors: 'Уточнить по результатам СОУТ', guarantees: 'Уточнить условия труда и гарантии', ppe: [{ title: 'Средства защиты по профессии', months: 12, norm: 'Уточнить' }], imported: true };
      positionsList().push(fresh);
      return fresh;
    }
    var generic = positionsList().filter(function (p) { return p.id === 'import_generic'; })[0];
    if (generic) return generic;
    generic = { id: 'import_generic', title: 'Должность не указана', unit: u || 'Не указано', program: 'Б', medicalMonths: 12, trainingMonths: 36, briefingMonths: 6, conditionsClass: '2', factors: 'Уточнить по результатам СОУТ', guarantees: 'Уточнить условия труда и гарантии', ppe: [{ title: 'Средства защиты по профессии', months: 12, norm: 'Уточнить' }], imported: true };
    positionsList().push(generic);
    return generic;
  }

  function importEmployees() {
    if (!importUi || importUi.status !== 'tabular') return;
    var mapped = importUi.mappedRows || [];
    var added = 0, duplicates = 0, skipped = 0;
    var addedIds = [];
    var fileName = importUi.fileName;
    var importId = 'imp-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
    var today = M.todayISO();
    mapped.forEach(function (row) {
      if (!row.fullName) { skipped++; return; }
      var personnelNo = String(row.personnelNo || '').trim();
      if (state.employees.some(function (e) {
        return norm(e.fullName) === norm(row.fullName) || (personnelNo && String(e.personnelNo || '').trim() === personnelNo);
      })) { duplicates++; return; }
      var pos = ensurePositionForImport(row.positionTitle, row.unit);
      var id = M.nextEmployeeNumber(state.employees);
      var emp = M.newEmployee({ id: id, fullName: row.fullName, position: pos, hireDate: row.hireDate || today, personnelNo: row.personnelNo || String(1400 + state.employees.length * 7) });
      if (row.unit) emp.unit = row.unit;
      state.employees.push(emp);
      addedIds.push(emp.id);
      added++;
    });
    if (added) {
      state.imports = Array.isArray(state.imports) ? state.imports : [];
      state.imports.unshift({
        id: importId, at: new Date().toISOString(), fileName: fileName,
        added: addedIds, duplicates: duplicates, skipped: skipped, undone: false
      });
      if (state.imports.length > 50) state.imports = state.imports.slice(0, 50);
      addLog('Импорт из файла «' + fileName + '»: добавлено работников — ' + added + ', дублей — ' + duplicates + ', пропущено строк — ' + skipped + '.');
    }
    saveState();
    importUi = { status: 'done', fileName: fileName, importId: added ? importId : null, result: { added: added, duplicates: duplicates, skipped: skipped } };
    render({ keepScroll: true });
    toast('Импорт завершён: добавлено ' + added + ' ' + M.plural(added, ['работник', 'работника', 'работников']) + '.');
  }

  function importHistoryHtml() {
    var list = Array.isArray(state.imports) ? state.imports.slice(0, 10) : [];
    if (!list.length) return '';
    return '<section class="panel import-history"><div class="panel-head"><div><div class="panel-kicker">Журнал импорта</div><h2 class="panel-title">Последние импорты</h2></div></div>' +
      '<div class="panel-body"><div class="import-history-list">' + list.map(function (im) {
        var count = Array.isArray(im.added) ? im.added.length : 0;
        var when = logTime(im.at);
        return '<div class="import-history-row' + (im.undone ? ' is-undone' : '') + '">' +
          '<div><b>' + esc(im.fileName) + '</b><span>' + esc(when) + ' · добавлено ' + count + (im.duplicates ? ' · дублей ' + im.duplicates : '') + (im.undone ? ' · отменён' : '') + '</span></div>' +
          (im.undone || !count ? '<span class="history-tag">' + (im.undone ? 'отменён' : 'без новых') + '</span>' : '<button type="button" class="btn btn-xs btn-ghost" data-action="undo-import" data-id="' + esc(im.id) + '">' + icon('refresh', 13) + ' Отменить импорт</button>') +
        '</div>';
      }).join('') + '</div></div></section>';
  }

  function undoImport(id) {
    var im = (state.imports || []).filter(function (x) { return x.id === id; })[0];
    if (!im || im.undone) { toast('Этот импорт уже отменён.'); return; }
    var ids = {};
    (im.added || []).forEach(function (x) { ids[x] = true; });
    var count = (state.employees || []).filter(function (e) { return ids[e.id]; }).length;
    if (!count) {
      im.undone = true; im.undoneAt = new Date().toISOString(); saveState(); render({ keepScroll: true }); return;
    }
    if (!window.confirm('Отменить импорт «' + im.fileName + '»? Будут удалены ' + count + ' ' + M.plural(count, ['работник', 'работника', 'работников']) + ', добавленных этим импортом. Их отметки и правки тоже удалятся.')) return;
    state.employees = state.employees.filter(function (e) { return !ids[e.id]; });
    im.undone = true;
    im.undoneAt = new Date().toISOString();
    addLog('Импорт «' + im.fileName + '» отменён: удалено работников — ' + count + '.');
    if (importUi && importUi.importId === id) importUi = null;
    saveState();
    render({ keepScroll: true });
    toast('Импорт отменён: удалено ' + count + ' ' + M.plural(count, ['работник', 'работника', 'работников']) + '.');
  }

  /* ───────────────────────── Предпросмотр бумажного документа ───────────────────────── */

  function openPaper(html) {
    closeAiDock();
    var root = document.getElementById('paper-root');
    if (!root) return;
    root.innerHTML = '<div class="paper-overlay">' +
      '<div class="paper-toolbar"><div class="paper-toolbar-title">' + icon('file', 16) + ' <span>Предпросмотр документа</span></div>' +
        '<div class="paper-toolbar-actions"><button type="button" class="btn btn-primary btn-sm" data-action="print-paper">' + icon('print', 15) + ' Печать / PDF</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-action="close-paper">Закрыть</button></div></div>' +
      '<div class="paper-scroll">' + html + '</div>' +
    '</div>';
    root.classList.add('is-open');
    document.body.classList.add('paper-open');
    setTimeout(function () { var b = root.querySelector('.paper-toolbar .btn-primary'); if (b) b.focus(); }, 40);
  }

  function closePaper() {
    var root = document.getElementById('paper-root');
    if (!root) return;
    root.classList.remove('is-open');
    root.innerHTML = '';
    document.body.classList.remove('paper-open');
  }

  function paperCompanyHead() {
    return '<div class="ps-top"><div class="ps-company">' + esc(state.company.name) + '<span>' + esc(state.company.site || '') + '</span></div>' +
      '<div class="ps-date">' + esc(M.fmtDate(M.todayISO())) + '</div></div>';
  }

  function protocolQuestionSummary(code) {
    var blocks = questionBlocks(code);
    return blocks.map(function (b) {
      return '<div class="pq-block"><b>' + esc(b.title) + '</b><ol>' + b.items.map(function (it) { return '<li>' + esc(it) + '</li>'; }).join('') + '</ol></div>';
    }).join('');
  }

  function buildProtocolSheet(data) {
    var blocks = questionBlocks(data.program);
    var qCount = questionCount(data.program);
    var tpl = questionTemplate(data.program);
    var employeeRows = data.employees.map(function (emp, i) {
      return '<tr><td>' + (i + 1) + '</td><td>' + esc(emp.fullName) + '</td><td>' + esc(emp.position) + '</td><td>' + esc(emp.unit) + '</td><td>&nbsp;</td></tr>';
    }).join('');
    var commission = String(data.commission || '').split('\n').filter(function (l) { return l.trim(); }).map(function (l) {
      return '<div>' + esc(l.trim()) + '</div>';
    }).join('');
    var questionHtml = data.includeQuestions ? '<div class="ps-questions"><h2>Перечень вопросов, по которым проводилась проверка знаний (' + qCount + ')</h2>' +
      '<div class="ps-template-meta">Версия перечня: ' + esc(tpl.version || '—') + ' · ' + esc(tpl.status || 'черновик') +
        (tpl.source ? ' · ' + esc(tpl.source) : '') + (tpl.checkedAt ? ' · проверено ' + esc(M.fmtDate(tpl.checkedAt)) : ' · дата проверки не указана') + '</div>' +
      protocolQuestionSummary(data.program) + '</div>' : '';
    return '<section class="paper-sheet protocol-sheet">' +
      paperCompanyHead() +
      '<div class="ps-center"><h1 class="ps-title">ПРОТОКОЛ № ' + esc(data.number) + '</h1>' +
      '<div class="ps-subtitle">проверки знаний требований охраны труда</div></div>' +
      '<table class="ps-meta"><tbody><tr><td>Дата проведения</td><td>' + esc(M.fmtDate(data.date)) + '</td><td>Вид проверки</td><td>' + esc(data.kind) + '</td></tr>' +
      '<tr><td>Место проведения</td><td>' + esc(data.place || '________________') + '</td><td>Программа</td><td>' + esc(Docs.programTitle(data.program)) + '</td></tr></tbody></table>' +
      '<p class="ps-p">Комиссия по проверке знаний требований охраны труда провела проверку знаний требований охраны труда по программе обучения в объёме ' +
      (data.includeQuestions ? qCount + ' ' + M.plural(qCount, ['вопрос', 'вопроса', 'вопросов']) : 'установленной программы') + '.</p>' +
      (commission ? '<div class="ps-commission">' + commission + '</div>' : '') +
      '<table class="ps-table"><thead><tr><th>№</th><th>Фамилия, имя, отчество</th><th>Должность</th><th>Подразделение</th><th>Результат</th></tr></thead><tbody>' + employeeRows + '</tbody></table>' +
      questionHtml +
      '<div class="ps-sign"><div>Председатель комиссии: ____________________</div><div>Члены комиссии: ____________________</div><div>С протоколом ознакомлен(ы): ____________________</div></div>' +
      '<div class="ps-foot">Черновик для проверки. Сформировано в НаталиОТ ' + esc(M.fmtDate(M.todayISO())) + '. Перечень вопросов: версия ' + esc(tpl.version || '—') + ' (' + esc(tpl.status || 'черновик') + '). Состав комиссии, основание и формулировки сверьте с локальными актами и действующими НПА.</div>' +
    '</section>';
  }

  function protocolEmployeeChecks() {
    return state.employees.slice().sort(function (a, b) { return a.fullName.localeCompare(b.fullName, 'ru'); }).map(function (emp) {
      return '<label class="check-row"><input type="checkbox" name="employees" value="' + esc(emp.id) + '">' +
        '<span class="check-box"></span><span class="check-copy"><b>' + esc(emp.fullName) + '</b><small>' + esc(emp.position) + ' · ' + esc(emp.unit) + '</small></span></label>';
    }).join('');
  }

  function renderProtocolTab(today) {
    var programOptions = ['А', 'Б', 'В'].map(function (code) {
      return '<option value="' + code + '"' + (code === 'Б' ? ' selected' : '') + '>' + esc(Docs.programTitle(code)) + ' · ' + questionCount(code) + ' вопр.</option>';
    }).join('');
    return '<form id="protocolForm" class="doc-layout" novalidate>' +
      '<section class="panel doc-form">' +
        '<div class="panel-head"><div><div class="panel-kicker">Протокол · автозаполнение</div><h2 class="panel-title">Проверка знаний требований охраны труда</h2></div></div>' +
        '<div class="panel-body">' +
          '<div class="form-grid">' +
            '<label class="field"><span>Дата протокола</span><input name="date" type="date" required value="' + today + '"></label>' +
            '<label class="field"><span>Номер</span><input name="number" type="text" required value="18/26" maxlength="30" placeholder="18/26"></label>' +
            '<label class="field"><span>Место проведения</span><input name="place" type="text" maxlength="120" value="г. Санкт-Петербург"></label>' +
            '<label class="field"><span>Вид проверки</span><select name="kind"><option>Первичная</option><option>Периодическая</option><option>Внеочередная</option></select></label>' +
            '<label class="field span-2"><span>Программа обучения <em>пункты проверки подставятся автоматически</em></span><select name="program" id="protocolProgram">' + programOptions + '</select>' + '<a class="inline-link program-link" id="protocolProgramLink" href="#/programs/' + encodeURIComponent('Б') + '">текст программы и статья закона</a>' + '</label>' +
          '</div>' +
          '<label class="field" style="margin-top:12px"><span>Комиссия <em>по одной должности или ФИО в строке</em></span><textarea name="commission" rows="3" maxlength="700">Председатель комиссии: Смирнов Андрей Викторович, мастер участка\nЧлены комиссии: Верещагина Наталья Александровна, моя госпожа; Дорофеев Максим Леонидович, мастер участка</textarea></label>' +
          '<label class="check-row check-row-single" style="margin-top:12px"><input type="checkbox" name="includeQuestions" id="protocolInclude" checked><span class="check-box"></span><span class="check-copy"><b>Включить в протокол перечень вопросов</b><small>Он займёт место после таблицы результатов; пункты можно проверить до печати</small></span></label>' +
          '<div class="protocol-pick-head"><div><div class="panel-kicker">Кого проверяем</div><h3 class="protocol-subtitle">Работники</h3></div>' +
            '<div class="inline-actions"><button type="button" class="btn btn-xs btn-soft" data-action="protocol-check-all">Отметить всех</button><button type="button" class="btn btn-xs btn-ghost" data-action="protocol-check-clear">Снять</button></div></div>' +
          '<div class="protocol-people">' + protocolEmployeeChecks() + '</div>' +
          '<div class="form-error" role="alert"></div>' +
          '<div class="doc-submit-row"><button type="submit" class="btn btn-primary">' + icon('file', 16) + ' Сформировать протокол</button><span class="doc-submit-note">Предпросмотр можно распечатать или сохранить в PDF.</span></div>' +
        '</div>' +
      '</section>' +
      '<aside class="doc-aside">' +
        '<section class="panel"><div class="panel-head"><div><div class="panel-kicker">Что подставит программа</div><h2 class="panel-title">Заполнение без ручного набора</h2></div></div>' +
        '<div class="panel-body"><ul class="check-list">' +
          '<li>' + icon('check', 15) + ' Название организации, площадку и дату.</li>' +
          '<li>' + icon('check', 15) + ' ФИО, должности и подразделения выбранных работников.</li>' +
          '<li>' + icon('check', 15) + ' Программу и <b id="protocolQuestionCount">' + questionCount('Б') + '</b> пунктов проверки.</li>' +
          '<li>' + icon('check', 15) + ' Версию перечня: <b id="protocolTemplateMeta">' + esc(questionTemplate('Б').version) + ' · ' + esc(questionTemplate('Б').status) + '</b></li>' +
          '<li>' + icon('check', 15) + ' Шапку протокола, таблицу результатов и подписи комиссии.</li>' +
        '</ul>' +
        '<div class="doc-warning">' + icon('info', 16) + '<span>Перечни вопросов — демонстрационный конструктор. Перед применением проверьте их под действующие НПА и вашу программу обучения. В печатной форме это черновик, а не готовый юридический документ.</span></div>' +
        '</div></section>' +
        '<section class="quote-mini"><span>Слово дня</span><b>«' + esc(Quotes.sloganFor(today)) + '»</b></section>' +
      '</aside>' +
    '</form>';
  }

  /* ───────────────────────── Типовые бланки ───────────────────────── */

  function paperMiniHead(title, subtitle) {
    return paperCompanyHead() + '<div class="ps-center"><h1 class="ps-title">' + esc(title) + '</h1>' +
      (subtitle ? '<div class="ps-subtitle">' + esc(subtitle) + '</div>' : '') + '</div>';
  }

  function paperBlankRows(count, cols) {
    var out = '';
    for (var r = 0; r < count; r++) {
      out += '<tr>';
      for (var c = 0; c < cols; c++) out += '<td>&nbsp;</td>';
      out += '</tr>';
    }
    return out;
  }

  function paperDate(value) {
    return value ? esc(M.fmtDate(value)) : '';
  }

  function formUsesEmployees(meta) {
    return !!meta && (meta.perEmployee || FORM_EMPLOYEE_IDS.indexOf(meta.id) >= 0);
  }

  function formSortedEmployees() {
    return state.employees.slice().sort(function (a, b) { return a.fullName.localeCompare(b.fullName, 'ru'); });
  }

  function defaultFormEmployees(meta) {
    if (!formUsesEmployees(meta)) return [];
    var sorted = formSortedEmployees();
    return meta.perEmployee ? sorted.slice(0, 1) : sorted;
  }

  function effectiveFormEmployees(meta) {
    if (!formUsesEmployees(meta)) return [];
    if (!Object.prototype.hasOwnProperty.call(formEmployeePicks, meta.id)) return defaultFormEmployees(meta);
    return (formEmployeePicks[meta.id] || []).map(function (id) { return findEmployee(id); }).filter(Boolean);
  }

  function paperScopedEmployees(scope, list) {
    if (!Array.isArray(scope)) return list;
    var ids = {};
    scope.forEach(function (x) { ids[typeof x === 'string' ? x : x.id] = true; });
    return list.filter(function (e) { return !!ids[e.id]; });
  }

  function buildFormSheetRaw(id, emp, scope) {
    var today = M.todayISO();
    if (id === 'napravlenie') {
      var wp = emp ? workplaceOfEmployee(emp) : null;
      return '<section class="paper-sheet">' + paperMiniHead('НАПРАВЛЕНИЕ № ______', 'на медицинский осмотр') +
        '<p class="ps-p">Работодатель: <b>' + esc(state.company.name) + '</b>.</p>' +
        '<table class="ps-meta"><tbody><tr><td>Работник</td><td colspan="3">' + (emp ? esc(emp.fullName) : '____________________') + '</td></tr>' +
        '<tr><td>Должность</td><td>' + (emp ? esc(emp.position) : '____________________') + '</td><td>Подразделение</td><td>' + (emp ? esc(emp.unit) : '____________________') + '</td></tr>' +
        '<tr><td>Табельный №</td><td>' + (emp ? esc(emp.personnelNo) : '____________________') + '</td><td>Дата приёма</td><td>' + (emp ? esc(M.fmtDate(emp.hireDate)) : '____________________') + '</td></tr>' +
        '<tr><td>Факторы</td><td colspan="3">' + esc(wp ? wp.factors : '____________________') + '</td></tr></tbody></table>' +
        '<p class="ps-p">Направляется для прохождения медицинского осмотра. Вид осмотра: ____________________.</p>' +
        '<p class="ps-p">Дата осмотра: ____________________. Медицинская организация: ____________________.</p>' +
        '<div class="ps-sign"><div>Ответственный за направление: ____________________</div><div>С направлением ознакомлен(а): ____________________</div></div>' +
        '<div class="ps-foot">Черновик. Сформировано в НаталиОТ ' + esc(M.fmtDate(today)) + '. Уточните вид осмотра и требования к медицинской организации.</div></section>';
    }
    if (id === 'ppe-card') {
      var recs = emp ? emp.records.filter(function (r) { return r.kind === 'ppe'; }) : [];
      var rows = recs.map(function (r, i) {
        return '<tr><td>' + (i + 1) + '</td><td>' + esc(r.title.replace(/^СИЗ:\s*/, '')) + '</td><td>' + esc(r.norm || '') + '</td><td>' + (r.completedAt ? esc(M.fmtDate(r.completedAt)) : '') + '</td><td>' + (r.validUntil ? esc(M.fmtDate(r.validUntil)) : '') + '</td><td></td></tr>';
      }).join('');
      if (!rows) rows = paperBlankRows(6, 6);
      return '<section class="paper-sheet">' + paperMiniHead('ЛИЧНАЯ КАРТОЧКА УЧЁТА СИЗ', 'выдача средств индивидуальной защиты') +
        '<table class="ps-meta"><tbody><tr><td>Работник</td><td colspan="3">' + (emp ? esc(emp.fullName) : '____________________') + '</td></tr>' +
        '<tr><td>Должность</td><td>' + (emp ? esc(emp.position) : '____________________') + '</td><td>Подразделение</td><td>' + (emp ? esc(emp.unit) : '____________________') + '</td></tr></tbody></table>' +
        '<table class="ps-table"><thead><tr><th>№</th><th>Наименование СИЗ</th><th>Норма / пункт ЕТН</th><th>Выдано</th><th>Срок носки до</th><th>Подпись</th></tr></thead><tbody>' + rows + '</tbody></table>' +
        '<div class="ps-sign"><div>Ответственный за выдачу СИЗ: ____________________</div><div>Работник ознакомлен: ____________________</div></div>' +
        '<div class="ps-foot">Черновик. Сформировано в НаталиОТ ' + esc(M.fmtDate(today)) + '. Проверьте нормы и сроки по ЕТН и локальным актам.</div></section>';
    }
    if (id === 'briefing-journal') {
      var sorted = paperScopedEmployees(scope, state.employees).slice().sort(function (a, b) { return a.unit.localeCompare(b.unit, 'ru') || a.fullName.localeCompare(b.fullName, 'ru'); });
      var journalRows = sorted.slice(0, 18).map(function (e, i) {
        var r = e.records.filter(function (x) { return x.kind === 'briefing' && x.completedAt && !/Вводн/i.test(x.title); }).sort(function (a, b) { return a.completedAt < b.completedAt ? 1 : -1; })[0];
        return '<tr><td>' + (i + 1) + '</td><td>' + (r ? esc(M.fmtDate(r.completedAt)) : '') + '</td><td>' + esc(e.fullName) + '</td><td>' + esc(e.position) + '</td><td>' + esc(r ? r.title : 'Повторный') + '</td><td></td><td></td></tr>';
      }).join('');
      var blank = '';
      for (var b = sorted.slice(0, 18).length; b < 26; b++) blank += '<tr><td>' + (b + 1) + '</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>';
      return '<section class="paper-sheet">' + paperMiniHead('ЖУРНАЛ РЕГИСТРАЦИИ ИНСТРУКТАЖА', 'на рабочем месте') +
        '<p class="ps-p">Организация: <b>' + esc(state.company.name) + '</b>. Подразделение: ____________________. Начат: ____________________.</p>' +
        '<table class="ps-table journal-table"><thead><tr><th>№</th><th>Дата</th><th>Фамилия, имя, отчество</th><th>Профессия, должность</th><th>Вид инструктажа</th><th>Инструктирующий</th><th>Подписи</th></tr></thead><tbody>' + journalRows + blank + '</tbody></table>' +
        '<div class="ps-foot">Черновик журнала. Строки заполнены последними записями демо-базы; пустые строки — для ручного заполнения. Проверьте форму журнала, принятую в вашей организации.</div></section>';
    }
    if (id === 'med-schedule') {
      var year = Number(today.slice(0, 4)) + 1;
      var words = ['медосмотр', 'обучение'];
      var lines = [];
      paperScopedEmployees(scope, state.employees).slice().sort(function (a, b) { return a.fullName.localeCompare(b.fullName, 'ru'); }).forEach(function (e) {
        var med = e.records.filter(function (r) { return r.kind === 'medical'; })[0];
        var trn = e.records.filter(function (r) { return r.kind === 'training'; })[0];
        var mDue = med ? M.recordDue(med) : null;
        var tDue = trn ? M.recordDue(trn) : null;
        if ((mDue && mDue.indexOf(String(year)) === 0) || (tDue && tDue.indexOf(String(year)) === 0)) {
          lines.push('<tr><td>' + (lines.length + 1) + '</td><td>' + esc(e.fullName) + '</td><td>' + esc(e.unit) + '</td><td>' + (mDue && mDue.indexOf(String(year)) === 0 ? esc(M.fmtDate(mDue)) : '') + '</td><td>' + (tDue && tDue.indexOf(String(year)) === 0 ? esc(M.fmtDate(tDue)) : '') + '</td></tr>');
        }
      });
      return '<section class="paper-sheet">' + paperMiniHead('ГРАФИК МЕДОСМОТРОВ И ОБУЧЕНИЯ', 'на ' + year + ' год') +
        '<p class="ps-p">Организация: <b>' + esc(state.company.name) + '</b>. Сформировано автоматически по внесённым срокам.</p>' +
        '<table class="ps-table"><thead><tr><th>№</th><th>Работник</th><th>Подразделение</th><th>Медосмотр до</th><th>Обучение до</th></tr></thead><tbody>' + (lines.join('') || '<tr><td colspan="5">На ' + year + ' год сроков не найдено.</td></tr>') + '</tbody></table>' +
        '<div class="ps-foot">Черновик плана. Сформировано в НаталиОТ ' + esc(M.fmtDate(today)) + '. Даты требуют подтверждения по графикам и договорам.</div></section>';
    }
    if (id === 'order-commission') {
      return '<section class="paper-sheet">' + paperMiniHead('ПРИКАЗ № ______', 'о создании комиссии по проверке знаний требований охраны труда') +
        '<p class="ps-p">Для организации проверки знаний требований охраны труда работников и в соответствии с локальными нормативными актами организации <b>ПРИКАЗЫВАЮ:</b></p>' +
        '<ol class="ps-ol"><li>Создать комиссию по проверке знаний требований охраны труда в составе: председатель — ____________________; члены комиссии — ____________________, ____________________, ____________________.</li>' +
        '<li>Утвердить программу проверки знаний и перечень вопросов согласно приложению.</li>' +
        '<li>Проверку знаний провести в срок до «____» __________ 20___ г.</li>' +
        '<li>Ответственным за организацию проверки назначить: ____________________.</li></ol>' +
        '<div class="ps-sign"><div>Руководитель организации: ____________________ / ____________________</div><div>С приказом ознакомлены: ____________________</div></div>' +
        '<div class="ps-foot">Типовой черновик. Сформировано в НаталиОТ ' + esc(M.fmtDate(today)) + '. Проверьте формулировки под вашу организацию.</div></section>';
    }
    if (id === 'work-permit') {
      return '<section class="paper-sheet">' + paperMiniHead('НАРЯД-ДОПУСК № ______', 'на выполнение работ повышенной опасности') +
        '<table class="ps-meta"><tbody><tr><td>Место работ</td><td colspan="3">____________________</td></tr>' +
        '<tr><td>Работа</td><td colspan="3">____________________</td></tr>' +
        '<tr><td>Начало</td><td>«___» ____ 20___ г., ___ ч.</td><td>Окончание</td><td>«___» ____ 20___ г., ___ ч.</td></tr>' +
        '<tr><td>Ответственный за подготовку</td><td colspan="3">____________________</td></tr>' +
        '<tr><td>Производитель работ</td><td>____________________</td><td>Состав бригады</td><td>____________________</td></tr></tbody></table>' +
        '<p class="ps-p"><b>Основные меры безопасности:</b> ____________________________________________________________<br>____________________________________________________________<br>____________________________________________________________.</p>' +
        '<p class="ps-p"><b>Целевой инструктаж проведён:</b> ____________________ <b>Начало работ разрешено:</b> ____________________ <b>Окончание работ:</b> ____________________.</p>' +
        '<div class="ps-sign"><div>Допускающий: ____________________</div><div>Ответственный руководитель работ: ____________________</div></div>' +
        '<div class="ps-foot">Типовой черновик. Сформировано в НаталиОТ ' + esc(M.fmtDate(today)) + '. Для конкретного вида работ используйте установленную форму и требования НПА.</div></section>';
    }
    if (id === 'briefing-intro-journal') {
      var introRows = [];
      paperScopedEmployees(scope, state.employees).forEach(function (e) {
        e.records.filter(function (r) { return r.kind === 'briefing' && r.completedAt && /Вводн/i.test(r.title); }).forEach(function (r) { introRows.push({ emp: e, rec: r }); });
      });
      introRows.sort(function (a, b) { return String(b.rec.completedAt).localeCompare(String(a.rec.completedAt)); });
      var introHtml = introRows.map(function (x, i) {
        return '<tr><td>' + (i + 1) + '</td><td>' + paperDate(x.rec.completedAt) + '</td><td>' + esc(x.emp.fullName) + '</td><td>' + esc(x.emp.position) + '</td><td>' + esc(x.emp.unit) + '</td><td></td><td></td></tr>';
      }).join('');
      introHtml += paperBlankRows(Math.max(0, 14 - introRows.length), 7);
      return '<section class="paper-sheet">' + paperMiniHead('ЖУРНАЛ РЕГИСТРАЦИИ ВВОДНОГО ИНСТРУКТАЖА', 'по охране труда') +
        '<p class="ps-p">Организация: <b>' + esc(state.company.name) + '</b>. Ответственный за ведение: ____________________. Начат: ____________________.</p>' +
        '<table class="ps-table ps-journal journal-table"><thead><tr><th>№</th><th>Дата проведения</th><th>Фамилия, имя, отчество</th><th>Профессия, должность</th><th>Подразделение</th><th>Инструктирующий</th><th>Подпись</th></tr></thead><tbody>' + introHtml + '</tbody></table>' +
        '<div class="ps-foot">Черновик журнала. Строки заполнены отметками о вводном инструктаже; пустые строки — для ручного заполнения. Проверьте форму журнала, принятую в вашей организации. Сформировано в НаталиОТ ' + esc(M.fmtDate(today)) + '.</div></section>';
    }
    if (id === 'ppe-issue-journal') {
      var ppeIssue = [];
      paperScopedEmployees(scope, state.employees).slice().sort(function (a, b) { return a.unit.localeCompare(b.unit, 'ru') || a.fullName.localeCompare(b.fullName, 'ru'); }).forEach(function (e) {
        e.records.filter(function (r) { return r.kind === 'ppe'; }).forEach(function (r) { ppeIssue.push({ emp: e, rec: r }); });
      });
      var ppeHtml = ppeIssue.map(function (x, i) {
        var r = x.rec;
        return '<tr><td>' + (i + 1) + '</td><td>' + paperDate(r.completedAt) + '</td><td>' + esc(x.emp.fullName) + '</td><td>' + esc(x.emp.position) + '<br><span class="ps-cell-sub">' + esc(x.emp.unit) + '</span></td><td>' + esc(r.title.replace(/^СИЗ:\s*/, '')) + '</td><td>' + esc(r.norm || '') + '</td><td>' + paperDate(r.validUntil) + '</td><td></td></tr>';
      }).join('');
      ppeHtml += paperBlankRows(Math.max(0, 10 - ppeIssue.length), 8);
      return '<section class="paper-sheet">' + paperMiniHead('ЖУРНАЛ УЧЁТА ВЫДАЧИ СИЗ', 'средства индивидуальной защиты') +
        '<p class="ps-p">Организация: <b>' + esc(state.company.name) + '</b>. Учёт по личным карточкам работников. Начат: ____________________.</p>' +
        '<table class="ps-table ps-journal"><thead><tr><th>№</th><th>Дата выдачи</th><th>Работник</th><th>Должность / подразделение</th><th>Наименование СИЗ</th><th>Норма / пункт</th><th>Срок носки до</th><th>Подпись</th></tr></thead><tbody>' + ppeHtml + '</tbody></table>' +
        '<div class="ps-foot">Черновик журнала. Включены отметки о выдаче из карточек работников; пустые строки — для ручного заполнения. Сверьте нормы и сроки носки по ЕТН и локальным актам. Сформировано в НаталиОТ ' + esc(M.fmtDate(today)) + '.</div></section>';
    }
    if (id === 'permits-journal') {
      var permitList = (state.permits || []).slice().sort(function (a, b) { return String(b.startDate || '').localeCompare(String(a.startDate || '')); });
      var permitHtml = permitList.map(function (p, i) {
        return '<tr><td>' + esc(p.number) + '</td><td>' + paperDate(p.startDate) + '<br>— ' + paperDate(p.endDate) + '</td><td>' + esc(p.kind) + '<br>' + esc(p.title) + '</td><td>' + esc([p.unit, p.place].filter(Boolean).join(' · ')) + '</td><td>' + esc([p.permitter, p.producer].filter(Boolean).join(' / ')) + '</td><td>' + esc(p.crew || '') + '</td><td>' + esc(M.permitStatus(p, today).label) + '</td></tr>';
      }).join('');
      permitHtml += paperBlankRows(Math.max(0, 12 - permitList.length), 7);
      return '<section class="paper-sheet">' + paperMiniHead('ЖУРНАЛ УЧЁТА НАРЯДОВ-ДОПУСКОВ', 'работы повышенной опасности') +
        '<p class="ps-p">Организация: <b>' + esc(state.company.name) + '</b>. Ведёт: ____________________. Начат: ____________________.</p>' +
        '<table class="ps-table ps-journal"><thead><tr><th>№</th><th>Дата начала — окончания</th><th>Вид и работа</th><th>Место / подразделение</th><th>Допускающий / производитель</th><th>Бригада</th><th>Статус</th></tr></thead><tbody>' + permitHtml + '</tbody></table>' +
        '<div class="ps-foot">Черновик журнала. Данные из раздела «Наряды-допуски»; статус — на дату формирования. Пустые строки — для ручного заполнения. Сформировано в НаталиОТ ' + esc(M.fmtDate(today)) + '.</div></section>';
    }
    if (id === 'inspections-journal') {
      var inspectionList = (state.inspections || []).slice().sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); });
      var inspectionHtml = inspectionList.map(function (it, i) {
        return '<tr><td>' + esc(it.number) + '</td><td>' + paperDate(it.date) + '</td><td>' + esc(it.kind) + '<br>' + esc([it.unit, it.place].filter(Boolean).join(' · ')) + '</td><td>' + esc(it.title || '') + '</td><td>' + esc(it.finding || '') + (it.docNo ? '<br><span class="ps-cell-sub">Документ: ' + esc(it.docNo) + '</span>' : '') + '</td><td>' + paperDate(it.dueDate) + '</td><td>' + esc([it.responsible, it.inspector].filter(Boolean).join(' / ')) + '</td><td>' + esc(M.inspectionStatus(it, today).label) + '</td></tr>';
      }).join('');
      inspectionHtml += paperBlankRows(Math.max(0, 12 - inspectionList.length), 8);
      return '<section class="paper-sheet">' + paperMiniHead('ЖУРНАЛ ПРОВЕРОК И ОБХОДОВ', 'рабочие места и подразделения') +
        '<p class="ps-p">Организация: <b>' + esc(state.company.name) + '</b>. Ведёт: ____________________. Начат: ____________________.</p>' +
        '<table class="ps-table ps-journal"><thead><tr><th>№</th><th>Дата</th><th>Вид и место</th><th>Что проверялось</th><th>Выявлено / документ</th><th>Срок устранения</th><th>Ответственный / проверяющий</th><th>Статус</th></tr></thead><tbody>' + inspectionHtml + '</tbody></table>' +
        '<div class="ps-foot">Черновик журнала. Данные из раздела «Проверки и обходы»; статус — на дату формирования. Сформировано в НаталиОТ ' + esc(M.fmtDate(today)) + '.</div></section>';
    }
    if (id === 'incidents-journal') {
      var incidentList = (state.incidents || []).slice().sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); });
      var incidentHtml = incidentList.map(function (it, i) {
        return '<tr><td>' + esc(it.number) + '</td><td>' + paperDate(it.date) + '</td><td>' + esc(it.kind) + '</td><td>' + esc([it.unit, it.place, it.title].filter(Boolean).join(' · ')) + '</td><td>' + esc([it.severity, it.injured].filter(Boolean).join(' · ')) + '</td><td>' + esc(it.cause || '') + '</td><td>' + paperDate(it.dueDate) + '<br>' + esc(it.responsible || '') + '</td><td>' + esc(M.incidentStatus(it, today).label) + '</td></tr>';
      }).join('');
      incidentHtml += paperBlankRows(Math.max(0, 12 - incidentList.length), 8);
      return '<section class="paper-sheet">' + paperMiniHead('ЖУРНАЛ РЕГИСТРАЦИИ ПРОИСШЕСТВИЙ', 'несчастные случаи, микротравмы, аварии и опасные события') +
        '<p class="ps-p">Организация: <b>' + esc(state.company.name) + '</b>. Ведёт: ____________________. Начат: ____________________.</p>' +
        '<table class="ps-table ps-journal"><thead><tr><th>№</th><th>Дата</th><th>Вид</th><th>Место / обстоятельства</th><th>Последствия</th><th>Причина</th><th>Срок / ответственный</th><th>Статус</th></tr></thead><tbody>' + incidentHtml + '</tbody></table>' +
        '<div class="ps-foot">Черновик журнала для контроля сроков и обстоятельств. Он не заменяет материалы расследования, акт и извещение по установленной форме. Сформировано в НаталиОТ ' + esc(M.fmtDate(today)) + '.</div></section>';
    }
    if (id === 'equipment-journal') {
      var equipmentList = (state.equipment || []).slice().sort(function (a, b) { return String(a.unit || '').localeCompare(String(b.unit || ''), 'ru') || String(a.name || '').localeCompare(String(b.name || ''), 'ru'); });
      var equipmentHtml = equipmentList.map(function (it, i) {
        return '<tr><td>' + (i + 1) + '</td><td>' + esc(it.name) + '<br><span class="ps-cell-sub">' + esc([it.kind, it.inventoryNo ? 'инв. № ' + it.inventoryNo : ''].filter(Boolean).join(' · ')) + '</span></td><td>' + esc([it.unit, it.place].filter(Boolean).join(' · ')) + '</td><td>' + esc(it.responsible || '') + '</td><td>' + esc(M.equipmentStatus(it, today).label) + '</td><td>' + paperDate(it.lastCheckDate) + '</td><td>' + paperDate(it.nextCheckDate) + '</td><td>' + esc(it.docNo || it.notes || '') + '</td></tr>';
      }).join('');
      equipmentHtml += paperBlankRows(Math.max(0, 12 - equipmentList.length), 8);
      return '<section class="paper-sheet">' + paperMiniHead('ЖУРНАЛ УЧЁТА И ПРОВЕРОК ОБОРУДОВАНИЯ', 'состояние и сроки проверок') +
        '<p class="ps-p">Организация: <b>' + esc(state.company.name) + '</b>. Ответственный за ведение: ____________________. Начат: ____________________.</p>' +
        '<table class="ps-table ps-journal"><thead><tr><th>№</th><th>Оборудование</th><th>Подразделение / место</th><th>Ответственный</th><th>Состояние</th><th>Последняя проверка</th><th>Следующая проверка</th><th>Документ / примечание</th></tr></thead><tbody>' + equipmentHtml + '</tbody></table>' +
        '<div class="ps-foot">Черновик журнала. Данные из раздела «Оборудование»; статус и даты проверок требуют подтверждения по локальным графикам. Сформировано в НаталиОТ ' + esc(M.fmtDate(today)) + '.</div></section>';
    }
    if (id === 'risks-register') {
      var riskList = (state.risks || []).slice().sort(function (a, b) { return String(a.unit || '').localeCompare(String(b.unit || ''), 'ru') || String(a.date || '').localeCompare(String(b.date || '')); });
      var riskHtml = riskList.map(function (it, i) {
        var rs = M.riskScore(it.probability, it.severity);
        return '<tr><td>' + esc(it.number) + '</td><td>' + paperDate(it.date) + '</td><td>' + esc(it.unit || '') + '</td><td>' + esc([it.activity, it.hazard].filter(Boolean).join(' · ')) + '</td><td>' + esc(String(it.probability || '—') + ' × ' + String(it.severity || '—')) + '<br>' + esc(String(rs.score) + ' · ' + rs.label) + '</td><td>' + esc(it.measures || '') + '</td><td>' + paperDate(it.dueDate) + '<br>' + esc(it.responsible || '') + '</td><td>' + esc(M.riskStatus(it, today).label) + '</td></tr>';
      }).join('');
      riskHtml += paperBlankRows(Math.max(0, 10 - riskList.length), 8);
      return '<section class="paper-sheet">' + paperMiniHead('РЕЕСТР ПРОФЕССИОНАЛЬНЫХ РИСКОВ', 'оценка и меры по снижению') +
        '<p class="ps-p">Организация: <b>' + esc(state.company.name) + '</b>. Оценка по шкале «вероятность × тяжесть» 1–5. Ведёт: ____________________.</p>' +
        '<table class="ps-table ps-journal"><thead><tr><th>№ оценки</th><th>Дата</th><th>Подразделение</th><th>Процесс и опасность</th><th>Оценка</th><th>Меры по снижению</th><th>Срок / ответственный</th><th>Статус</th></tr></thead><tbody>' + riskHtml + '</tbody></table>' +
        '<div class="ps-foot">Черновик реестра. Балльная оценка не заменяет расчёт по выбранной методике и утверждённый порядок оценки рисков. Сформировано в НаталиОТ ' + esc(M.fmtDate(today)) + '.</div></section>';
    }
    if (id === 'sout-acknowledgement') {
      var ackList = paperScopedEmployees(scope, state.employees).slice().sort(function (a, b) { return String(a.unit || '').localeCompare(String(b.unit || ''), 'ru') || a.fullName.localeCompare(b.fullName, 'ru'); });
      var ackHtml = ackList.map(function (e, i) {
        var w = workplaceOfEmployee(e);
        return '<tr><td>' + (i + 1) + '</td><td>' + esc(e.fullName) + '</td><td>' + esc(e.position) + '</td><td>' + esc(e.unit) + '</td><td>' + esc(w ? w.name : '') + '</td><td>' + esc(w ? (w.conditionsClass || '') : '') + '<br><span class="ps-cell-sub">' + esc(w ? (w.factors || '') : '') + '</span></td><td></td><td></td></tr>';
      }).join('');
      ackHtml += paperBlankRows(Math.max(0, 10 - ackList.length), 8);
      return '<section class="paper-sheet">' + paperMiniHead('ЛИСТ ОЗНАКОМЛЕНИЯ С РЕЗУЛЬТАТАМИ СОУТ', 'специальная оценка условий труда') +
        '<p class="ps-p">Организация: <b>' + esc(state.company.name) + '</b>. Работник ознакомлен с результатами специальной оценки условий труда на своём рабочем месте, в том числе с классом условий труда и факторами.</p>' +
        '<table class="ps-table ps-journal"><thead><tr><th>№</th><th>Работник</th><th>Должность</th><th>Подразделение</th><th>Рабочее место</th><th>Класс и факторы</th><th>Дата ознакомления</th><th>Подпись</th></tr></thead><tbody>' + ackHtml + '</tbody></table>' +
        '<div class="ps-foot">Черновик листа ознакомления. Проверьте форму, принятую в вашей организации, и актуальность отчёта о СОУТ. Сформировано в НаталиОТ ' + esc(M.fmtDate(today)) + '.</div></section>';
    }
    if (id === 'weekly-plan') {
      var week = M.buildDeadlines(state.employees, state.workplaces, today).filter(function (d) {
        return d.status.key === 'overdue' || d.status.key === 'today' || d.status.key === 'week';
      });
      if (Array.isArray(scope)) {
        var planEmpIds = {};
        var planWorkplaceIds = {};
        scope.forEach(function (e) {
          planEmpIds[e.id] = true;
          var w = workplaceOfEmployee(e);
          if (w) planWorkplaceIds[w.id] = true;
        });
        week = week.filter(function (d) {
          return (d.subjectType === 'employee' && planEmpIds[d.subjectId]) || (d.subjectType === 'workplace' && planWorkplaceIds[d.subjectId]);
        });
      }
      week.sort(function (a, b) { return String(a.due || '9999').localeCompare(String(b.due || '9999')) || String(a.subjectName || '').localeCompare(String(b.subjectName || ''), 'ru'); });
      var planHtml = week.map(function (d, i) {
        return '<tr><td>' + (i + 1) + '</td><td>' + paperDate(d.due) + '</td><td>' + esc(d.subjectName) + (d.unit ? '<br><span class="ps-cell-sub">' + esc(d.unit) + '</span>' : '') + '</td><td>' + esc(d.title) + (d.meta && d.meta.subtitle ? '<br><span class="ps-cell-sub">' + esc(d.meta.subtitle) + '</span>' : '') + '</td><td>' + esc(d.status.label) + '</td><td></td></tr>';
      }).join('');
      planHtml += paperBlankRows(Math.max(0, 12 - week.length), 6);
      return '<section class="paper-sheet">' + paperMiniHead('ПЛАН РАБОТЫ НА НЕДЕЛЮ', 'просроченные и ближайшие сроки · ' + esc(M.fmtDate(today)) + '–' + esc(M.fmtDate(M.addDays(today, 7)))) +
        '<p class="ps-p">Организация: <b>' + esc(state.company.name) + '</b>. Исполнитель: ____________________.</p>' +
        '<table class="ps-table ps-journal"><thead><tr><th>№</th><th>Срок</th><th>Работник / рабочее место</th><th>Требование</th><th>Статус</th><th>Отметка о выполнении</th></tr></thead><tbody>' + planHtml + '</tbody></table>' +
        '<div class="ps-foot">Черновик плана. Включены просроченные сроки, задачи на сегодня и на ближайшие 7 дней из данных НаталиОТ. Пустые строки — для ручных заметок. Сформировано ' + esc(M.fmtDate(today)) + '.</div></section>';
    }
    return '';
  }

  function buildFormSheet(id, emp, scope) {
    var html = buildFormSheetRaw(id, emp, scope);
    if (!html) return html;
    var meta = Docs.FORMS.filter(function (f) { return f.id === id; })[0];
    var t = formTemplate(id);
    var line = '<div class="ps-template-meta">Шаблон бланка: ' + esc(meta ? meta.title : id) + ' · версия ' + esc(t.version || '—') + ' · ' + esc(t.status || 'черновик') +
      (t.source ? ' · ' + esc(t.source) : '') + (t.checkedAt ? ' · проверено ' + esc(M.fmtDate(t.checkedAt)) : ' · дата проверки не указана') + '</div>';
    return html.replace(/<\/section>\s*$/, line + '</section>');
  }

  function renderFormsTab(today) {
    var employees = state.employees.slice().sort(function (a, b) { return a.fullName.localeCompare(b.fullName, 'ru'); });
    var empOptions = employees.map(function (e) { return '<option value="' + esc(e.id) + '">' + esc(e.fullName) + ' · ' + esc(e.position) + '</option>'; }).join('');
    var formGroups = [];
    Docs.FORMS.forEach(function (f) { if (formGroups.indexOf(f.group) < 0) formGroups.push(f.group); });
    var cards = Docs.FORMS.map(function (f) {
      var picker = '';
      if (formUsesEmployees(f)) {
        var chosen = effectiveFormEmployees(f);
        var pickLabel;
        if (!Object.prototype.hasOwnProperty.call(formEmployeePicks, f.id)) {
          pickLabel = f.perEmployee ? (chosen[0] ? 'Работник: ' + chosen[0].fullName : 'Пустой бланк') : 'Все сотрудники';
        } else if (!chosen.length) pickLabel = 'Пустой бланк';
        else pickLabel = chosen.length === 1 ? chosen[0].fullName : ('Выбрано: ' + chosen.length);
        if (pickLabel.length > 34) pickLabel = pickLabel.slice(0, 31) + '…';
        picker = '<button type="button" class="btn btn-xs btn-ghost form-emp-pick" data-action="pick-form-employees" data-form="' + esc(f.id) + '" title="Выбрать одного или несколько работников; можно оставить пустым">' + icon('users', 13) + ' ' + esc(pickLabel) + '</button>';
      }
      return '<article class="form-card" data-form-group="' + esc(f.group) + '" data-form-search="' + esc(norm([f.title, f.desc, f.group].join(' '))) + '"><div class="form-icon">' + icon(f.icon || 'file', 20) + '</div>' +
        '<div class="form-card-copy"><div class="form-group">' + esc(f.group) + '</div><h3>' + esc(f.title) + '</h3><p>' + esc(f.desc) + '</p></div>' +
        '<div class="form-card-foot">' + picker + '<button type="button" class="btn btn-xs btn-primary" data-action="build-form" data-form="' + f.id + '">' + icon('file', 13) + ' Сформировать</button></div>' +
      '</article>';
    }).join('');
    var formsFilter = '<div class="forms-filter"><label class="search-field">' + icon('search', 16) + '<input id="formSearch" type="search" placeholder="Найти форму: журнал, СИЗ, проверка…" aria-label="Поиск по формам"></label>' +
      '<label class="select-field"><span class="sr-only">Группа форм</span><select id="formGroup" aria-label="Группа форм"><option value="">Все группы</option>' + formGroups.map(function (g) { return '<option value="' + esc(g) + '">' + esc(g) + '</option>'; }).join('') + '</select></label>' +
      '<span class="toolbar-count" id="formsCount"></span></div>';
    var pkgForms = Docs.FORMS.map(function (f) {
      return '<label class="check-row"><input type="checkbox" class="pkg-form" value="' + f.id + '"' + (f.id === 'napravlenie' || f.id === 'ppe-card' ? ' checked' : '') + '><span class="check-box"></span><span class="check-copy"><b>' + esc(f.title) + '</b><small>' + (f.perEmployee ? 'по каждому выбранному работнику' : 'один документ на пакет') + '</small></span></label>';
    }).join('');
    var pkgEmps = employees.map(function (e) {
      return '<label class="check-row"><input type="checkbox" class="pkg-emp" value="' + esc(e.id) + '"><span class="check-box"></span><span class="check-copy"><b>' + esc(e.fullName) + '</b><small>' + esc(e.position) + ' · ' + esc(e.unit) + '</small></span></label>';
    }).join('');
    return '<section class="forms-intro panel"><div class="panel-body"><div class="panel-kicker">Библиотека форм</div><h2 class="panel-title">Типовые бланки с автозаполнением</h2>' +
      '<p class="panel-text">Выберите форму, проверьте данные и распечатайте или сохраните в PDF. Ещё есть <a href="#/documents?tab=protocol">протокол проверки знаний</a> с автоматическим перечнем вопросов. Все документы — черновики, требующие проверки.</p></div></section>' +
      formsFilter +
      '<div class="form-cards">' + cards + '</div>' +
      '<div class="table-empty" id="formsEmpty" hidden><b>Формы не найдены</b><span>Измените запрос или выберите другую группу.</span></div>' +
      '<section class="panel package-panel"><div class="panel-head"><div><div class="panel-kicker">Массовая печать</div><h2 class="panel-title">Пакет документов</h2></div></div>' +
        '<div class="panel-body"><p class="panel-text">Отметьте работников и формы. Формы «по работнику» будут повторены для каждого выбранного человека, общие — один раз.</p>' +
        '<div class="package-grid">' +
          '<div><div class="pkg-head"><b>1. Работники</b><span class="inline-actions"><button type="button" class="btn btn-xs btn-soft" data-action="package-check-all">Отметить всех</button><button type="button" class="btn btn-xs btn-ghost" data-action="package-check-clear">Снять</button></span></div>' +
            '<div class="package-people">' + pkgEmps + '</div></div>' +
          '<div><div class="pkg-head"><b>2. Формы</b></div><div class="package-forms">' + pkgForms + '</div>' +
            '<button type="button" class="btn btn-primary package-build" data-action="build-package">' + icon('print', 16) + ' Сформировать пакет</button></div>' +
        '</div>' +
        '<div class="form-error" id="packageError" role="alert"></div>' +
      '</div></section>';
  }

  function buildPackage() {
    var formIds = Array.prototype.slice.call(document.querySelectorAll('.pkg-form:checked')).map(function (x) { return x.value; });
    var empIds = Array.prototype.slice.call(document.querySelectorAll('.pkg-emp:checked')).map(function (x) { return x.value; });
    var error = document.getElementById('packageError');
    if (!formIds.length) { if (error) error.textContent = 'Отметьте хотя бы одну форму.'; return; }
    var needEmp = Docs.FORMS.filter(function (f) { return formIds.indexOf(f.id) >= 0 && f.perEmployee; }).length > 0;
    if (needEmp && !empIds.length) { if (error) error.textContent = 'Для выбранных форм отметьте хотя бы одного работника.'; return; }
    var selectedEmployees = empIds.map(function (eid) { return findEmployee(eid); }).filter(Boolean);
    var parts = [];
    formIds.forEach(function (id) {
      var f = Docs.FORMS.filter(function (x) { return x.id === id; })[0];
      if (!f) return;
      if (f.perEmployee) selectedEmployees.forEach(function (emp) { parts.push(buildFormSheet(id, emp, selectedEmployees)); });
      else parts.push(buildFormSheet(id, null, selectedEmployees));
    });
    if (!parts.length) { if (error) error.textContent = 'Не получилось собрать пакет: проверьте выбор.'; return; }
    openPaper(parts.join(''));
  }

  function renderFormTemplatesSection(today) {
    var selectedId = route.query.form || (Docs.FORMS[0] && Docs.FORMS[0].id);
    var selected = Docs.FORMS.filter(function (f) { return f.id === selectedId; })[0] || Docs.FORMS[0];
    if (!selected) return '';
    var t = formTemplate(selected.id);
    var status = t.status === 'проверено' ? 'проверено' : 'черновик';
    var list = Docs.FORMS.map(function (f) {
      var ft = formTemplate(f.id);
      return '<a class="form-template-link' + (f.id === selected.id ? ' is-active' : '') + '" href="#/documents?tab=templates&form=' + encodeURIComponent(f.id) + '">' +
        '<b>' + esc(f.title) + '</b><span>' + esc(f.group) + ' · ' + esc(ft.version) + ' · ' + esc(ft.status) + '</span></a>';
    }).join('');
    return '<section class="panel" style="margin-top:16px"><div class="panel-head"><div><div class="panel-kicker">Печатные бланки</div><h2 class="panel-title">Паспорт шаблона</h2></div></div>' +
      '<div class="panel-body"><div class="form-template-list">' + list + '</div>' +
      '<div class="template-current"><span>Текущая версия бланка</span><b>' + esc(t.version) + '</b><em>' + esc(status) + '</em>' +
        (t.checkedAt ? '<small>проверено ' + esc(M.fmtDate(t.checkedAt)) + '</small>' : '<small>дата проверки не указана</small>') + '</div>' +
      '<form id="formTemplateForm" novalidate><input type="hidden" name="formId" value="' + esc(selected.id) + '">' +
        '<div class="form-grid">' +
          '<label class="field"><span>Версия <em>например, 2026.12</em></span><input name="version" type="text" required maxlength="40" value="' + esc(t.version) + '"></label>' +
          '<label class="field"><span>Статус</span><select name="status"><option value="черновик"' + (status === 'черновик' ? ' selected' : '') + '>Черновик</option><option value="проверено"' + (status === 'проверено' ? ' selected' : '') + '>Проверено</option></select></label>' +
          '<label class="field span-2"><span>Источник / НПА <em>обязателен для статуса «проверено»</em></span><input name="source" type="text" maxlength="300" value="' + esc(t.source || '') + '"></label>' +
          '<label class="field"><span>Дата проверки</span><input name="checkedAt" type="date" value="' + esc(t.checkedAt || '') + '"></label>' +
        '</div>' +
        '<p class="settings-note">Макет бланка «' + esc(selected.title) + '» встроен в программу. Здесь версионируется паспорт шаблона: версия, источник, дата проверки и статус. Версия печатается внизу документа.</p>' +
        '<div class="form-error" role="alert"></div>' +
        '<div class="doc-submit-row"><button type="submit" class="btn btn-primary">' + icon('check', 16) + ' Сохранить версию бланка</button>' +
          '<span class="doc-submit-note">Старая версия останется в истории (последние 10).</span></div>' +
      '</form>' +
      ((t.history || []).length ? '<div class="template-history"><div class="panel-kicker" style="margin:12px 0 4px">История бланка</div>' + t.history.slice(0, 6).map(function (h) {
        return '<div class="template-history-row"><b>' + esc(h.version || 'без версии') + '</b><span>' + esc(h.status || 'черновик') + (h.source ? ' · ' + esc(h.source) : '') + (h.checkedAt ? ' · проверено ' + esc(M.fmtDate(h.checkedAt)) : '') + '</span></div>';
      }).join('') + '</div>' : '') +
      '</div></section>';
  }

  function renderTemplatesTab(today) {
    var code = route.query.program || 'Б';
    if (QUESTION_CODES.indexOf(code) < 0) code = 'Б';
    var tpl = questionTemplate(code);
    var programLinks = QUESTION_CODES.map(function (c) {
      return '<a class="template-prog' + (c === code ? ' is-active' : '') + '" href="#/documents?tab=templates&program=' + encodeURIComponent(c) + '">' +
        esc(Docs.programTitle(c)) + '<small>' + questionCount(c) + ' вопр. · ' + esc(questionTemplate(c).version) + '</small></a>';
    }).join('');
    var status = tpl.status === 'проверено' ? 'проверено' : 'черновик';
    var history = (tpl.history || []).slice(0, 8).map(function (h) {
      return '<div class="template-history-row"><b>' + esc(h.version || 'без версии') + '</b><span>' + esc(h.status || 'черновик') +
        (h.source ? ' · ' + esc(h.source) : '') + (h.checkedAt ? ' · проверено ' + esc(M.fmtDate(h.checkedAt)) : '') + '</span></div>';
    }).join('');
    return '<section class="panel template-panel">' +
      '<div class="panel-head"><div><div class="panel-kicker">Протокол · перечень вопросов</div><h2 class="panel-title">Шаблоны и версии</h2></div></div>' +
      '<div class="panel-body">' +
        '<div class="template-programs">' + programLinks + '</div>' +
        '<div class="template-program-link">' + icon('book', 14) + ' ' + programLink(code, 'Учебный текст программы и статья закона') + '</div>' +
        '<div class="template-current"><span>Текущая версия</span><b>' + esc(tpl.version) + '</b><em>' + esc(status) + '</em>' +
          (tpl.checkedAt ? '<small>проверено ' + esc(M.fmtDate(tpl.checkedAt)) + '</small>' : '<small>дата проверки не указана</small>') + '</div>' +
        '<form id="templateForm" class="template-editor" novalidate>' +
          '<input type="hidden" name="program" value="' + esc(code) + '">' +
          '<div class="form-grid">' +
            '<label class="field"><span>Версия <em>например, 2026.12</em></span><input name="version" type="text" required maxlength="40" value="' + esc(tpl.version) + '"></label>' +
            '<label class="field"><span>Статус</span><select name="status"><option value="черновик"' + (status === 'черновик' ? ' selected' : '') + '>Черновик</option><option value="проверено"' + (status === 'проверено' ? ' selected' : '') + '>Проверено</option></select></label>' +
            '<label class="field span-2"><span>Источник / НПА <em>обязателен для статуса «проверено»</em></span><input name="source" type="text" maxlength="300" value="' + esc(tpl.source || '') + '"></label>' +
            '<label class="field"><span>Дата проверки</span><input name="checkedAt" type="date" value="' + esc(tpl.checkedAt || '') + '"></label>' +
            '<label class="field"><span>Действует с</span><input name="effectiveFrom" type="date" value="' + esc(tpl.effectiveFrom || today) + '"></label>' +
          '</div>' +
          '<label class="field template-text-field"><span>Перечень вопросов <em>«1. Название раздела», ниже — вопросы с «- »</em></span><textarea name="questions" rows="18" spellcheck="false">' + esc(blocksToTemplateText(tpl.blocks)) + '</textarea></label>' +
          '<div class="form-error" role="alert"></div>' +
          '<div class="doc-submit-row"><button type="submit" class="btn btn-primary">' + icon('check', 16) + ' Сохранить как новую версию</button>' +
            '<span class="doc-submit-note">Старая версия останется в истории (последние 10). Протокол и печать будут использовать новую версию.</span></div>' +
        '</form>' +
        '<p class="settings-note">Перед проверкой перечня сверьте формулировки с действующими НПА, программами обучения и локальными актами. Статус «проверено» — отметка моей госпожи, а не автоматическая юридическая экспертиза.</p>' +
      '</div></section>' +
      (history ? '<section class="panel"><div class="panel-head"><div><div class="panel-kicker">История</div><h2 class="panel-title">Предыдущие версии</h2></div></div><div class="panel-body"><div class="template-history">' + history + '</div></div></section>' : '') +
      renderFormTemplatesSection(today);
  }

  function renderDocuments(ctx) {
    var tab = route.query.tab || 'protocol';
    if (['protocol', 'forms', 'templates'].indexOf(tab) < 0) tab = 'protocol';
    var tabs = '<div class="doc-tabs" role="tablist">' +
      '<a class="doc-tab' + (tab === 'protocol' ? ' is-active' : '') + '" href="#/documents?tab=protocol">' + icon('file', 16) + ' Протокол проверки знаний</a>' +
      '<a class="doc-tab' + (tab === 'forms' ? ' is-active' : '') + '" href="#/documents?tab=forms">' + icon('clipboard', 16) + ' Типовые бланки <span class="tab-n">' + Docs.FORMS.length + '</span></a>' +
      '<a class="doc-tab' + (tab === 'templates' ? ' is-active' : '') + '" href="#/documents?tab=templates">' + icon('book', 16) + ' Шаблоны и версии</a>' +
    '</div>';
    return pageHead({
      eyebrow: 'Документы · печать и PDF',
      title: 'Документы и бланки',
      subtitle: 'Протокол проверки знаний с автоматическими пунктами, типовые формы с подстановкой данных работников и массовая печать пакетом. Всё — черновики, требующие проверки перед подписанием.'
    }) + tabs + (tab === 'forms' ? renderFormsTab(ctx.today) : (tab === 'templates' ? renderTemplatesTab(ctx.today) : renderProtocolTab(ctx.today))) +
      '<p class="fineprint">Документы формируются в браузере и никуда не отправляются. Кнопка «Печать / PDF» открывает системный диалог печати — выберите «Сохранить в PDF». Шаблоны — демонстрационные; перед реальным использованием их нужно согласовать с локальными актами и НПА.</p>';
  }

  /* ───────────────────────── Модальные окна ───────────────────────── */

  function modalHost() { return document.getElementById('modal-root'); }

  function closeModal() {
    var host = modalHost();
    if (!host) return;
    host.classList.remove('is-open');
    host.innerHTML = '';
    document.body.classList.remove('modal-open');
  }

  function openModal(html) {
    var host = modalHost();
    host.innerHTML = '<div class="modal-overlay">' + html + '</div>';
    host.classList.add('is-open');
    document.body.classList.add('modal-open');
    setTimeout(function () {
      var first = host.querySelector('input:not([type="hidden"]), select, textarea, button');
      if (first) first.focus();
    }, 30);
  }

  /* ───────────────────────── Интерактивное обучение ───────────────────────── */
  var tutRun = { active: false, list: [], i: 0, title: '', paused: false };

  function tutEngine() { return window.NataliTutorial; }

  function tutSteps() {
    var D = window.NataliTutorialSteps;
    return D && Array.isArray(D.steps) ? D.steps : [];
  }

  function tutProgress() {
    if (!state.tutorial || typeof state.tutorial !== 'object') state.tutorial = { done: {}, shown: 0, started: '' };
    if (!state.tutorial.done || typeof state.tutorial.done !== 'object') state.tutorial.done = {};
    return state.tutorial;
  }

  function tutMark(id) {
    if (!id) return;
    var pr = tutProgress();
    if (!pr.done[id]) { pr.done[id] = M.todayISO(); saveState(); }
  }

  function tutStart(list, title) {
    var T = tutEngine();
    if (!T || !list || !list.length) { toast('Курс обучения пуст.'); return; }
    closeModal();
    tutRun.active = true; tutRun.paused = false; tutRun.list = list.slice(); tutRun.i = 0; tutRun.title = title || 'Обучение';
    tutGo();
  }

  function tutGo() {
    if (!tutRun.active) return;
    var step = tutRun.list[tutRun.i];
    if (!step) { tutFinish(); return; }
    var hash = step.hash || (step.view ? '#/' + step.view : '');
    if (hash && location.hash !== hash) { try { history.replaceState(null, '', hash); } catch (e) { location.hash = hash; } }
    render({ keepScroll: true });
    setTimeout(tutDraw, 80);
  }

  function tutEl(selector) {
    if (!selector) return null;
    try { return document.querySelector(selector); } catch (e) { return null; }
  }

  function tutRemove() {
    ['tut-box', 'tut-layer'].forEach(function (id) { var el = document.getElementById(id); if (el) el.remove(); });
  }

  function tutDraw() {
    if (!tutRun.active || tutRun.paused) return;
    var step = tutRun.list[tutRun.i];
    if (!step) return;
    var T = tutEngine();
    var target = tutEl(step.selector);
    if (target && target.scrollIntoView) { try { target.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (e) {} }
    var rect = T && T.targetRect ? T.targetRect(target, 6) : null;
    var vw = window.innerWidth || 1200, vh = window.innerHeight || 800;
    var pos = T && T.cardPlacement ? T.cardPlacement(rect, vw, vh) : { left: 40, top: 80, width: 380, height: 240 };
    var box = document.getElementById('tut-box');
    if (!box) {
      box = document.createElement('div');
      box.id = 'tut-box'; box.className = 'tut-box';
      document.body.appendChild(box);
    }
    if (rect) {
      box.style.display = '';
      box.style.left = rect.left + 'px'; box.style.top = rect.top + 'px';
      box.style.width = rect.width + 'px'; box.style.height = rect.height + 'px';
    } else {
      box.style.display = 'none';
    }
    var old = document.getElementById('tut-layer');
    if (old) old.remove();
    var layer = document.createElement('div');
    layer.id = 'tut-layer'; layer.className = 'tut-layer';
    layer.setAttribute('data-tut-step', step.id || '');
    layer.setAttribute('data-tut-mode', step.mode || 'show');
    layer.setAttribute('data-tut-index', String(tutRun.i));
    layer.setAttribute('data-tut-total', String(tutRun.list.length));
    var isFill = step.mode === 'fill';
    var fillBox = isFill ? '<div class="tut-fill"><div class="tut-fill-label">Поле для тренировки · ' + esc(T.formatLabel ? T.formatLabel(step.format) : (step.format || 'текст')) + '</div>' +
      '<input id="tut-fill-input" class="tut-fill-input" value="' + esc(step.example || '') + '" data-format="' + esc(step.format || 'text') + '" autocomplete="off" spellcheck="false">' +
      '<div id="tut-fill-msg" class="tut-fill-msg">Введите значение и нажмите «Проверить» или Enter.</div></div>' : '';
    var last = tutRun.i + 1 >= tutRun.list.length;
    layer.innerHTML = '<div id="tut-card" class="tut-card" role="dialog" aria-label="Обучение: ' + esc(step.title || '') + '" style="left:' + pos.left + 'px;top:' + pos.top + 'px;width:' + pos.width + 'px">' +
      '<div class="tut-kicker"><span>' + esc(tutRun.title || 'Обучение') + '</span><small>' + esc(T.stepLabel ? T.stepLabel(tutRun.i, tutRun.list) : ('Шаг ' + (tutRun.i + 1) + ' из ' + tutRun.list.length)) + '</small></div>' +
      '<h2 class="tut-title">' + esc(step.title || '') + '</h2>' +
      '<div class="tut-text">' + esc(step.text || '') + '</div>' +
      (step.hint ? '<div class="tut-hint">' + esc(step.hint) + '</div>' : '') +
      (!rect ? '<div class="tut-missing">' + esc(T.missingText ? T.missingText(step) : 'Элемент не найден на экране.') + '</div>' : '') +
      fillBox +
      '<div class="tut-actions">' +
        (tutRun.i > 0 ? '<button type="button" class="btn btn-ghost btn-sm" data-action="tut-back">Назад</button>' : '') +
        (isFill ? '<button type="button" class="btn btn-primary btn-sm" data-action="tut-fill-check">Проверить</button><button type="button" class="btn btn-ghost btn-sm" data-action="tut-next">Пропустить шаг</button>'
          : step.mode === 'click' && target ? '<span class="tut-click-hint">▶ Нажмите на подсвеченное</span><button type="button" class="btn btn-ghost btn-sm" data-action="tut-next">Пропустить шаг</button>'
          : '<button type="button" class="btn btn-primary btn-sm" data-action="tut-next">' + (last ? 'Завершить' : 'Дальше') + '</button>') +
        '<button type="button" class="btn btn-ghost btn-sm" data-action="tut-pause">Пауза</button>' +
        '<button type="button" class="btn btn-ghost btn-sm tut-exit" data-action="tut-exit">Выйти</button>' +
      '</div></div>';
    document.body.appendChild(layer);
    var cardEl = document.getElementById('tut-card');
    if (cardEl && T && T.cardPlacement) {
      var realH = Math.round(cardEl.getBoundingClientRect().height) || 240;
      var fixed = T.cardPlacement(rect, vw, vh, realH);
      cardEl.style.left = fixed.left + 'px'; cardEl.style.top = fixed.top + 'px';
      cardEl.style.maxHeight = Math.max(160, vh - 32) + 'px';
    }
    tutMark(step.id);
    if (isFill) {
      var fi = document.getElementById('tut-fill-input');
      if (fi) {
        fi.addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter') { ev.preventDefault(); tutFillCheck(); }
        });
        setTimeout(function () { try { fi.focus(); fi.select(); } catch (e) {} }, 30);
      }
    }
    if (step.mode === 'click' && target && !target.__tutBound) {
      target.__tutBound = true;
      target.addEventListener('click', function onHit() {
        target.removeEventListener('click', onHit); target.__tutBound = false;
        if (!tutRun.active || tutRun.list[tutRun.i] !== step) return;
        setTimeout(function () { if (tutRun.i + 1 >= tutRun.list.length) tutFinish(); else { tutRun.i++; tutGo(); } }, 350);
      }, { once: true });
    }
  }

  function tutNext() {
    if (!tutRun.active) return;
    if (tutRun.i + 1 >= tutRun.list.length) { tutFinish(); return; }
    tutRun.i++; tutGo();
  }

  function tutFillCheck() {
    var step = tutRun.list[tutRun.i], T = tutEngine();
    if (!tutRun.active || !step || step.mode !== 'fill' || !T || !T.validateFill) return;
    var el = document.getElementById('tut-fill-input');
    var msg = document.getElementById('tut-fill-msg');
    var r = T.validateFill(el ? el.value : '', step.format);
    if (!r.ok) {
      if (msg) { msg.textContent = r.message; msg.classList.add('is-error'); }
      if (el) { el.classList.add('is-error'); try { el.focus(); } catch (e) {} }
      return;
    }
    if (msg) { msg.textContent = 'Верно: ' + r.value; msg.classList.remove('is-error'); msg.classList.add('is-ok'); }
    if (el) { el.classList.remove('is-error'); el.classList.add('is-ok'); }
    setTimeout(function () { if (!tutRun.active || tutRun.list[tutRun.i] !== step) return; tutNext(); }, 400);
  }

  function tutFinish() {
    tutRun.active = false; tutRun.paused = false;
    var pr = tutProgress(); pr.shown = (pr.shown || 0) + 1; saveState();
    tutRemove();
    render({ keepScroll: true });
    toast('Обучение закончено. Повторить можно кнопкой «Обучение» вверху.');
  }

  function tutStop(reason) {
    if (!tutRun.active) return;
    tutRun.active = false; tutRun.paused = false;
    tutRemove();
    var host = modalHost();
    if (host && host.classList.contains('is-open') && host.querySelector('.tut-picker-modal, .tut-pause-modal')) closeModal();
    toast(reason === 'keyboard' ? 'Обучение остановлено клавишей Esc. Вернуться — кнопка «Обучение».' : 'Обучение остановлено. Вернуться — кнопка «Обучение».');
  }

  function tutPause() {
    if (!tutRun.active) return;
    tutRun.paused = true;
    tutRemove();
    openModal('<div class="modal tut-pause-modal" role="dialog" aria-modal="true" aria-labelledby="tutPauseTitle">' +
      '<div class="modal-head"><div><div class="panel-kicker">Интерактивное обучение</div><h2 class="modal-title" id="tutPauseTitle">Пауза</h2></div></div>' +
      '<div class="modal-body"><p class="settings-text">Шаг ' + (tutRun.i + 1) + ' из ' + tutRun.list.length + ' сохранён. Можно перевести дух и продолжить с того же места.</p>' +
        '<div class="doc-submit-row"><button type="button" class="btn btn-primary" data-action="tut-resume">Продолжить обучение</button>' +
        '<button type="button" class="btn btn-ghost" data-action="tut-exit">Выйти из обучения</button></div></div></div>');
  }

  function tutResume() {
    closeModal();
    if (!tutRun.active) return;
    tutRun.paused = false;
    tutDraw();
  }

  function tutPickerHtml() {
    var T = tutEngine();
    var steps = tutSteps();
    if (!T || !steps.length) return '<div class="modal"><div class="modal-body">' + emptyState('book', 'Курс обучения не найден', 'Проверьте файлы tutorial.js и tutorial-steps.js.') + '</div></div>';
    var pr = tutProgress();
    var tree = T.buildTree(steps);
    var prog = T.progress(steps, pr.done);
    var nextI = T.nextUnfinished(steps, pr.done);
    var html = '<div class="modal tut-picker-modal" role="dialog" aria-modal="true" aria-labelledby="tutPickerTitle">' +
      '<div class="modal-head"><div><div class="panel-kicker">Знакомство с НаталиОТ</div><h2 class="modal-title" id="tutPickerTitle">Интерактивное обучение</h2></div>' +
        '<button type="button" class="icon-btn" data-action="close-modal" aria-label="Закрыть обучение">' + icon('x', 20) + '</button></div>' +
      '<div class="modal-body"><p class="settings-text">Курс из ' + prog.total + ' шагов, примерно ' + T.roundMinutes(T.estimate(steps).minutes) + ' минут. Он переключает разделы, подсвечивает нужный элемент и ждёт настоящего клика или проверяет введённое значение. Выйти можно в любой момент.</p>' +
        '<div class="tut-progress"><div class="tut-progress-bar"><span style="width:' + prog.percent + '%"></span></div><b>' + prog.done + ' из ' + prog.total + ' шагов · ' + prog.percent + '%</b></div>' +
        '<div class="tut-start-row"><button type="button" class="btn btn-primary" data-action="tut-run" data-tut="all">Полный курс · ≈ ' + T.roundMinutes(T.estimate(steps).minutes) + ' мин</button>' +
          (prog.done ? '<button type="button" class="btn btn-soft" data-action="tut-run" data-tut="next">Продолжить с шага ' + (nextI + 1) + '</button>' : '') +
        '</div>' +
        '<div class="tut-section-label">Или выберите раздел</div>' +
        '<div class="tut-sections">' + tree.map(function (sec, si) {
          var p2 = T.progress(sec.items, pr.done);
          return '<div class="tut-section-row"><div><b>' + esc(sec.title) + '</b><small>' + sec.items.length + ' шагов · ≈ ' + T.roundMinutes(sec.minutes) + ' мин · пройдено ' + p2.percent + '%</small></div>' +
            '<button type="button" class="btn btn-xs btn-ghost" data-action="tut-run" data-tut="sec" data-index="' + si + '">Начать</button></div>';
        }).join('') + '</div>' +
        '<div class="settings-note">Прогресс хранится в данных НаталиОТ. Обучение не меняет работников и сроки — только показывает интерфейс.</div>' +
      '</div></div>';
    return html;
  }

  function tutOpenPicker() {
    if (tutRun.active) return;
    openModal(tutPickerHtml());
  }

  function tutStartFromControl(el) {
    var T = tutEngine();
    var steps = tutSteps();
    var mode = el.getAttribute('data-tut') || 'all';
    if (!T || !steps.length) { toast('Курс обучения пуст.'); return; }
    if (mode === 'sec') {
      var sec = T.buildTree(steps)[Number(el.getAttribute('data-index')) || 0];
      if (sec) tutStart(sec.items, sec.title);
      return;
    }
    if (mode === 'next') {
      var i = T.nextUnfinished(steps, tutProgress().done);
      tutStart(steps.slice(i), 'Продолжение курса');
      return;
    }
    tutStart(steps, 'Полный курс');
  }

  function showFormError(form, message) {
    var box = form.querySelector('.form-error');
    if (box) box.textContent = message;
  }

  function openCompleteModal(type, id, recId) {
    var today = M.todayISO();
    var isWorkplace = type === 'workplace';
    var period = 0;
    var subjectTitle, subjectSub, contextIcon, contextText, currentLine, formTitle, dateLabel, docLabel, docHint, submitLabel, headerKicker;

    if (isWorkplace) {
      var wp = findWorkplace(id);
      if (!wp) return;
      period = wp.periodMonths || 60;
      var ws = M.statusOf(wp.validUntil, today);
      subjectTitle = wp.name;
      subjectSub = wp.unit;
      contextIcon = '<span class="class-badge class-' + esc(String(wp.conditionsClass).replace('.', '-')) + '">' + esc(wp.conditionsClass) + '</span>';
      contextText = 'Рабочее место · СОУТ';
      currentLine = 'Действует до ' + M.fmtDate(wp.validUntil) + ' — ' + ws.label + '. Новая оценка — на ' + period + ' месяцев.';
      headerKicker = 'Условия труда';
      formTitle = 'Новая оценка условий труда';
      dateLabel = 'Дата проведения оценки';
      docLabel = 'Отчёт №';
      docHint = 'номер отчёта о СОУТ или заключения';
      submitLabel = 'Внести новую оценку';
    } else {
      var emp = findEmployee(id);
      if (!emp) return;
      var rec = null;
      for (var i = 0; i < emp.records.length; i++) if (emp.records[i].id === recId) rec = emp.records[i];
      if (!rec) return;
      period = rec.periodMonths || 0;
      var due = M.recordDue(rec);
      subjectTitle = emp.fullName;
      subjectSub = emp.position + ' · ' + emp.unit;
      contextIcon = '<span class="avatar">' + esc(initials(emp.fullName)) + '</span>';
      contextText = 'Работник';
      currentLine = due
        ? (rec.completedAt ? 'Последнее событие: ' + M.fmtDate(rec.completedAt) + '. ' : '') + 'Срок: ' + M.fmtDate(due) + ' — ' + M.statusOf(due, today).label + '.'
        : (rec.completedAt ? 'Выполнено ' + M.fmtDate(rec.completedAt) + '. Следующего срока нет.' : 'Срок ещё не рассчитан.');
      headerKicker = 'Требование';
      formTitle = rec.title;
      dateLabel = 'Дата выполнения';
      docLabel = 'Документ №';
      docHint = 'протокол, заключение, накладная';
      submitLabel = 'Отметить выполнено';
    }

    var html = '<form id="completeForm" class="modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle" novalidate>' +
      '<input type="hidden" name="type" value="' + esc(type) + '">' +
      '<input type="hidden" name="subjectId" value="' + esc(id) + '">' +
      '<input type="hidden" name="rec" value="' + esc(recId || '') + '">' +
      '<div class="modal-head"><div><div class="panel-kicker">' + esc(headerKicker) + '</div><h2 class="modal-title" id="modalTitle">' + esc(formTitle) + '</h2></div>' +
        '<button type="button" class="icon-btn" data-action="close-modal" aria-label="Закрыть">' + icon('x', 20) + '</button></div>' +
      '<div class="modal-body">' +
        '<div class="modal-context">' + contextIcon + '<div class="modal-context-copy"><span>' + esc(contextText) + '</span><b>' + esc(subjectTitle) + '</b><small>' + esc(subjectSub) + '</small></div></div>' +
        '<div class="modal-current">' + esc(currentLine) + '</div>' +
        '<div class="form-grid">' +
          '<label class="field"><span>' + esc(dateLabel) + ' <em>когда это произошло</em></span>' +
            '<input name="date" type="date" required max="' + today + '" value="' + today + '"></label>' +
          '<label class="field"><span>' + esc(docLabel) + ' <em>' + esc(docHint) + '</em></span>' +
            '<input name="docNo" type="text" maxlength="80" autocomplete="off" placeholder="например, № 117/26"></label>' +
        '</div>' +
        '<label class="field"><span>Где / кто выдал <em>необязательно</em></span><input name="place" type="text" maxlength="120" autocomplete="off" placeholder="учебный центр, МСЧ, склад СИЗ"></label>' +
        '<label class="field"><span>Комментарий <em>необязательно</em></span><input name="comment" type="text" maxlength="200" autocomplete="off" placeholder="коротко, для истории"></label>' +
        '<div class="next-hint" aria-live="polite"><span>После сохранения</span><b id="nextPreview">—</b><small id="nextPreviewNote"></small></div>' +
        '<div class="form-error" role="alert"></div>' +
      '</div>' +
      '<div class="modal-foot"><button type="button" class="btn" data-action="close-modal">Отмена</button><button type="submit" class="btn btn-primary">' + esc(submitLabel) + '</button></div>' +
    '</form>';

    openModal(html);

    var dateInput = document.querySelector('#completeForm [name="date"]');
    var preview = document.getElementById('nextPreview');
    var previewNote = document.getElementById('nextPreviewNote');
    function updatePreview() {
      if (!dateInput || !preview) return;
      if (!M.isISODate(dateInput.value)) {
        preview.textContent = 'Укажите корректную дату';
        if (previewNote) previewNote.textContent = '';
        return;
      }
      if (period > 0) {
        preview.textContent = 'Следующий срок — ' + M.longDate(M.addMonths(dateInput.value, period)) + '.';
        if (previewNote) previewNote.textContent = 'Цикл ' + period + ' мес. Дата считается от введённой даты события.';
      } else {
        preview.textContent = 'Следующего срока не будет.';
        if (previewNote) previewNote.textContent = 'Разовое требование закроется после отметки.';
      }
    }
    if (dateInput) {
      dateInput.addEventListener('input', updatePreview);
      dateInput.addEventListener('change', updatePreview);
    }
    updatePreview();
  }

  function openWorkerModal() {
    var today = M.todayISO();
    var options = positionsList().map(function (p) {
      return '<option value="' + esc(p.id) + '">' + esc(p.title) + ' · ' + esc(p.unit) + '</option>';
    }).join('');
    var suggestedNo = String(1300 + state.employees.length * 7);
    var html = '<form id="newWorkerForm" class="modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle" novalidate>' +
      '<div class="modal-head"><div><div class="panel-kicker">Люди · новый работник</div><h2 class="modal-title" id="modalTitle">Добавить работника</h2></div>' +
        '<button type="button" class="icon-btn" data-action="close-modal" aria-label="Закрыть">' + icon('x', 20) + '</button></div>' +
      '<div class="modal-body">' +
        '<div class="form-grid">' +
          '<label class="field span-2"><span>ФИО <em>как в кадровых документах</em></span><input name="fullName" type="text" maxlength="120" required autocomplete="off" placeholder="Иванов Иван Иванович"></label>' +
          '<label class="field span-2"><span>Должность и подразделение</span><select name="positionId" required><option value="">Выберите должность…</option>' + options + '</select></label>' +
          '<label class="field"><span>Дата приёма</span><input name="hireDate" type="date" required value="' + today + '"></label>' +
          '<label class="field"><span>Табельный номер <em>необязательно</em></span><input name="personnelNo" type="text" maxlength="24" autocomplete="off" value="' + esc(suggestedNo) + '"></label>' +
        '</div>' +
        '<div class="form-note">' + icon('info', 16) + ' <span>Программа создаст стартовый комплект: вводный и первичный инструктажи, медосмотр, обучение по программе должности и СИЗ. Все отметки будут пустыми — их нужно внести после получения документов.</span></div>' +
        '<div class="form-error" role="alert"></div>' +
      '</div>' +
      '<div class="modal-foot"><button type="button" class="btn" data-action="close-modal">Отмена</button><button type="submit" class="btn btn-primary">' + icon('plus', 15) + ' Добавить работника</button></div>' +
    '</form>';
    openModal(html);
  }

  /* ───────────────────────── Действия ───────────────────────── */

  function toast(text) {
    var root = document.getElementById('toast-root');
    if (!root) return;
    root.innerHTML = '<div class="toast">' + icon('check', 16) + '<span>' + esc(text) + '</span></div>';
    root.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      root.classList.remove('is-visible');
      root.innerHTML = '';
    }, 4500);
  }

  function submitComplete(form) {
    var fd = new FormData(form);
    var type = String(fd.get('type') || '');
    var id = String(fd.get('subjectId') || '');
    var recId = String(fd.get('rec') || '');
    var date = String(fd.get('date') || '').trim();
    var today = M.todayISO();
    if (!M.isISODate(date)) return showFormError(form, 'Нужна корректная дата.');
    if (date > today) return showFormError(form, 'Дата события не может быть в будущем.');
    var input = {
      date: date,
      docNo: String(fd.get('docNo') || '').trim(),
      place: String(fd.get('place') || '').trim(),
      comment: String(fd.get('comment') || '').trim()
    };
    var nextDate = null;

    if (type === 'workplace') {
      var wp = findWorkplace(id);
      if (!wp) return showFormError(form, 'Рабочее место не найдено.');
      var newWp = M.completeWorkplace(wp, input);
      state.workplaces = state.workplaces.map(function (w) { return w.id === id ? newWp : w; });
      addLog('СОУТ: новая оценка «' + wp.name + '» — ' + M.fmtDate(date) + '.');
      nextDate = newWp.validUntil;
    } else if (type === 'employee') {
      var emp = findEmployee(id);
      if (!emp) return showFormError(form, 'Работник не найден.');
      var idx = -1;
      for (var i = 0; i < emp.records.length; i++) if (emp.records[i].id === recId) idx = i;
      if (idx < 0) return showFormError(form, 'Требование не найдено.');
      var rec = emp.records[idx];
      var updated = M.completeRecord(rec, input);
      emp.records[idx] = updated;
      addLog('Отмечено: «' + rec.title + '» — ' + emp.fullName + ', ' + M.fmtDate(date) + '.');
      nextDate = updated.validUntil;
    } else {
      return showFormError(form, 'Неизвестный тип записи.');
    }

    saveState();
    closeModal();
    render({ keepScroll: true });
    toast(nextDate ? 'Готово. Следующий срок — ' + M.fmtDate(nextDate) + '.' : 'Готово. Требование закрыто.');
  }

  function submitNewWorker(form) {
    var fd = new FormData(form);
    var fullName = String(fd.get('fullName') || '').trim().replace(/\s+/g, ' ');
    var positionId = String(fd.get('positionId') || '');
    var hireDate = String(fd.get('hireDate') || '');
    if (fullName.length < 3) return showFormError(form, 'Укажите ФИО работника.');
    var position = positionsList().filter(function (p) { return p.id === positionId; })[0];
    if (!position) return showFormError(form, 'Выберите должность.');
    if (!M.isISODate(hireDate)) return showFormError(form, 'Укажите корректную дату приёма.');
    var personnelNo = String(fd.get('personnelNo') || '').trim() || String(1300 + state.employees.length * 7);
    var id = M.nextEmployeeNumber(state.employees);
    var emp = M.newEmployee({ id: id, fullName: fullName, position: position, hireDate: hireDate, personnelNo: personnelNo });
    state.employees.push(emp);
    addLog('Добавлен работник: «' + emp.fullName + '», ' + emp.position + '.');
    saveState();
    closeModal();
    toast('Работник добавлен. Стартовый комплект — ' + emp.records.length + ' ' + M.plural(emp.records.length, ['требование', 'требования', 'требований']) + '.');
    go('workers/' + encodeURIComponent(emp.id) + '?tab=summary');
  }

  function resetDemo() {
    if (!window.confirm('Сбросить демо-данные? Ваши отметки и добавленные работники будут удалены.')) return;
    var priorTemplates = state.templates;
    var priorPositions = state.positions;
    state = freshState();
    if (priorTemplates) state.templates = priorTemplates;
    if (priorPositions) state.positions = priorPositions;
    saveState();
    closeModal();
    if (location.hash === '#/dashboard') render();
    else go('dashboard');
    toast('Демо-данные восстановлены: 32 работника, 14 рабочих мест.');
  }

  function exportJson() {
    var blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'nataliot-demo-' + M.todayISO() + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    toast('Файл с демо-данными сохранён.');
  }

  function submitProtocol(form) {
    var fd = new FormData(form);
    var date = String(fd.get('date') || '').trim();
    var number = String(fd.get('number') || '').trim();
    var employees = fd.getAll('employees').map(function (id) { return findEmployee(id); }).filter(Boolean);
    if (!M.isISODate(date)) return showFormError(form, 'Укажите корректную дату протокола.');
    if (!number) return showFormError(form, 'Укажите номер протокола.');
    if (!employees.length) return showFormError(form, 'Отметьте хотя бы одного работника.');
    var program = String(fd.get('program') || 'Б');
    if (!questionBlocks(program).length) return showFormError(form, 'Выберите программу обучения.');
    var data = {
      date: date,
      number: number,
      place: String(fd.get('place') || '').trim(),
      kind: String(fd.get('kind') || 'Первичная'),
      program: program,
      commission: String(fd.get('commission') || ''),
      includeQuestions: fd.get('includeQuestions') === 'on',
      employees: employees
    };
    addLog('Сформирован протокол № ' + number + ': проверка знаний, работников — ' + employees.length + '.');
    saveState();
    openPaper(buildProtocolSheet(data));
  }

  function submitSetupOrg(form) {
    var fd = new FormData(form);
    var name = String(fd.get('name') || '').trim();
    if (name.length < 2) return showFormError(form, 'Укажите название организации.');
    state.company.name = name;
    state.company.site = String(fd.get('site') || '').trim();
    state.company.userName = String(fd.get('userName') || '').trim() || 'Наталья';
    state.company.userRole = String(fd.get('userRole') || '').trim() || 'моя госпожа';
    addLog('Стартовый мастер: организация — «' + state.company.name + '».');
    saveState();
    location.hash = '#/setup?step=2';
    toast('Организация сохранена.');
  }

  function submitTemplate(form) {
    var fd = new FormData(form);
    var code = String(fd.get('program') || 'Б');
    if (QUESTION_CODES.indexOf(code) < 0) return showFormError(form, 'Неизвестная программа обучения.');
    var version = String(fd.get('version') || '').trim();
    if (!version) return showFormError(form, 'Укажите версию перечня, например 2026.12.');
    var tpl = questionTemplate(code);
    var history = Array.isArray(tpl.history) ? tpl.history.slice() : [];
    if (version === tpl.version || history.some(function (h) { return h.version === version; })) {
      return showFormError(form, 'Такая версия уже есть. Укажите новое название версии.');
    }
    var status = String(fd.get('status') || 'черновик') === 'проверено' ? 'проверено' : 'черновик';
    var source = String(fd.get('source') || '').trim();
    var checkedAt = String(fd.get('checkedAt') || '').trim();
    var effectiveFrom = String(fd.get('effectiveFrom') || '').trim();
    if (checkedAt && !M.isISODate(checkedAt)) return showFormError(form, 'Дата проверки указана неверно.');
    if (effectiveFrom && !M.isISODate(effectiveFrom)) return showFormError(form, 'Дата начала действия указана неверно.');
    if (status === 'проверено' && (!checkedAt || !source)) return showFormError(form, 'Для статуса «проверено» укажите дату проверки и источник/НПА.');
    var blocks;
    try { blocks = templateTextToBlocks(fd.get('questions')); } catch (e) { return showFormError(form, e.message); }
    history.unshift({
      version: tpl.version, status: tpl.status, source: tpl.source, checkedAt: tpl.checkedAt,
      effectiveFrom: tpl.effectiveFrom, blocks: JSON.parse(JSON.stringify(tpl.blocks || [])),
      archivedAt: new Date().toISOString()
    });
    if (history.length > 10) history = history.slice(0, 10);
    state.templates.questions[code] = {
      version: version, status: status, source: source, checkedAt: checkedAt,
      effectiveFrom: effectiveFrom || M.todayISO(), blocks: blocks, history: history,
      updatedAt: new Date().toISOString()
    };
    addLog('Шаблон перечня вопросов программы ' + code + ' обновлён: версия «' + version + '», вопросов — ' + questionCount(code) + '.');
    saveState();
    render({ keepScroll: true });
    toast('Сохранена новая версия «' + version + '»: ' + questionCount(code) + ' вопросов.');
  }

  function submitFormTemplate(form) {
    var fd = new FormData(form);
    var id = String(fd.get('formId') || '');
    var meta = Docs.FORMS.filter(function (f) { return f.id === id; })[0];
    if (!meta || !state.templates.forms[id]) return showFormError(form, 'Бланк не найден.');
    var version = String(fd.get('version') || '').trim();
    if (!version) return showFormError(form, 'Укажите версию бланка, например 2026.12.');
    var t = state.templates.forms[id];
    var history = Array.isArray(t.history) ? t.history.slice() : [];
    if (version === t.version || history.some(function (h) { return h.version === version; })) {
      return showFormError(form, 'Такая версия уже есть. Укажите новое название версии.');
    }
    var status = String(fd.get('status') || 'черновик') === 'проверено' ? 'проверено' : 'черновик';
    var source = String(fd.get('source') || '').trim();
    var checkedAt = String(fd.get('checkedAt') || '').trim();
    if (checkedAt && !M.isISODate(checkedAt)) return showFormError(form, 'Дата проверки указана неверно.');
    if (status === 'проверено' && (!checkedAt || !source)) return showFormError(form, 'Для статуса «проверено» укажите дату проверки и источник/НПА.');
    history.unshift({ version: t.version, status: t.status, source: t.source, checkedAt: t.checkedAt, archivedAt: new Date().toISOString() });
    if (history.length > 10) history = history.slice(0, 10);
    state.templates.forms[id] = { version: version, status: status, source: source, checkedAt: checkedAt, history: history, updatedAt: new Date().toISOString() };
    addLog('Шаблон бланка «' + meta.title + '» обновлён: версия «' + version + '», статус — ' + status + '.');
    saveState();
    render({ keepScroll: true });
    toast('Версия бланка «' + version + '» сохранена.');
  }

  function parsePpeNormText(text) {
    var items = [];
    String(text || '').replace(/\r/g, '').split('\n').forEach(function (raw) {
      var line = raw.trim();
      if (!line) return;
      var parts = line.split('|');
      if (parts.length < 2) throw new Error('Строка «' + line + '»: нужен формат «Наименование | срок в месяцах | норма / пункт ЕТН».');
      var title = parts[0].trim();
      var months = parseInt(String(parts[1]).replace(',', '.'), 10);
      var normText = parts.slice(2).join('|').trim();
      if (!title) throw new Error('В норме не указано наименование СИЗ.');
      if (!(months > 0 && months <= 240)) throw new Error('Срок носки для «' + title + '» должен быть целым числом месяцев от 1 до 240.');
      items.push({ title: title, months: months, norm: normText });
    });
    if (!items.length) throw new Error('Нужна хотя бы одна норма СИЗ.');
    return items;
  }

  function submitNorms(form) {
    var fd = new FormData(form);
    var id = String(fd.get('positionId') || '');
    var pos = positionsList().filter(function (p) { return p.id === id; })[0];
    if (!pos) return showFormError(form, 'Должность не найдена.');
    var items;
    try { items = parsePpeNormText(fd.get('ppe')); } catch (e) { return showFormError(form, e.message); }
    function intField(name, min, max, label) {
      var n = parseInt(String(fd.get(name) || ''), 10);
      if (!(n >= min && n <= max)) throw new Error(label + ' должен быть числом от ' + min + ' до ' + max + '.');
      return n;
    }
    var program = String(fd.get('program') || 'Б');
    if (QUESTION_CODES.indexOf(program) < 0) return showFormError(form, 'Выберите программу обучения.');
    var medicalMonths, trainingMonths, soutMonths;
    try {
      medicalMonths = intField('medicalMonths', 1, 120, 'Срок медосмотра');
      trainingMonths = intField('trainingMonths', 1, 120, 'Срок обучения');
      soutMonths = intField('soutMonths', 1, 240, 'Срок СОУТ');
    } catch (e) { return showFormError(form, e.message); }
    var conditionsClass = String(fd.get('conditionsClass') || '').trim();
    var factors = String(fd.get('factors') || '').trim();
    var guarantees = String(fd.get('guarantees') || '').trim();
    pos.ppe = items;
    pos.program = program;
    pos.medicalMonths = medicalMonths;
    pos.trainingMonths = trainingMonths;
    pos.soutMonths = soutMonths;
    pos.conditionsClass = conditionsClass || pos.conditionsClass || '2';
    pos.factors = factors;
    pos.guarantees = guarantees;
    pos.normsUpdatedAt = new Date().toISOString();
    var changed = 0, added = 0;
    if (fd.get('applyExisting') === 'on') {
      state.employees.filter(function (e) { return e.positionId === pos.id; }).forEach(function (emp) {
        var old = emp.records.filter(function (r) { return r.kind === 'ppe'; });
        items.forEach(function (it) {
          var rec = old.filter(function (r) { return norm(r.title.replace(/^СИЗ:\s*/, '')) === norm(it.title); })[0];
          if (rec) {
            rec.title = 'СИЗ: ' + it.title; rec.norm = it.norm; rec.subtitle = it.norm; rec.periodMonths = it.months;
            if (rec.completedAt) rec.validUntil = M.addMonths(rec.completedAt, it.months);
            changed++;
          } else {
            var n = 1, newId;
            do { newId = 'R-' + emp.id + '-PPE-' + n; n++; } while (emp.records.some(function (r) { return r.id === newId; }));
            emp.records.push({ id: newId, kind: 'ppe', title: 'СИЗ: ' + it.title, periodMonths: it.months, dueAt: emp.hireDate, norm: it.norm || '', subtitle: it.norm || '', blocking: true, completedAt: null, validUntil: null, document: null, history: [] });
            added++;
          }
        });
        emp.records.filter(function (r) { return r.kind === 'medical'; }).forEach(function (r) {
          r.periodMonths = medicalMonths;
          if (r.completedAt) r.validUntil = M.addMonths(r.completedAt, medicalMonths);
        });
        emp.records.filter(function (r) { return r.kind === 'training'; }).forEach(function (r) {
          r.periodMonths = trainingMonths;
          r.program = program;
          r.title = 'Обучение по программе ' + program;
          r.subtitle = r.completedAt ? r.subtitle : 'Первичное обучение — не позднее 60 календарных дней после приёма';
          if (r.completedAt) r.validUntil = M.addMonths(r.completedAt, trainingMonths);
        });
      });
      state.workplaces.filter(function (w) { return w.positionId === pos.id; }).forEach(function (wp) {
        if (conditionsClass) wp.conditionsClass = conditionsClass;
        if (factors) wp.factors = factors;
        if (guarantees) wp.guarantees = guarantees;
        wp.periodMonths = soutMonths;
        if (wp.assessmentDate) wp.validUntil = M.addMonths(wp.assessmentDate, soutMonths);
      });
    }
    addLog('Нормы должности «' + pos.title + '» обновлены: СИЗ — ' + items.length + ', медосмотр — ' + medicalMonths + ' мес., обучение — ' + trainingMonths + ' мес., СОУТ — ' + soutMonths + ' мес.' +
      (changed || added ? ' Пересчитано у работников: обновлено СИЗ — ' + changed + ', добавлено — ' + added + '.' : ''));
    saveState();
    render({ keepScroll: true });
    toast('Нормы и сроки сохранены: СИЗ ' + items.length + ', медосмотр ' + medicalMonths + ' мес., обучение ' + trainingMonths + ' мес., СОУТ ' + soutMonths + ' мес.');
  }

  function parseReportEmails(raw) {
    var parts = String(raw || '').split(/[;,\s]+/).map(function (x) { return x.trim(); }).filter(Boolean);
    var bad = parts.filter(function (x) { return !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x); });
    return { parts: parts, bad: bad };
  }

  function submitReportEmail(form) {
    var fd = new FormData(form);
    var p = parseReportEmails(fd.get('email'));
    if (p.bad.length) return showFormError(form, 'Проверьте адрес: ' + p.bad.join(', '));
    state.settings = state.settings || {};
    state.settings.reportEmail = p.parts.join(', ');
    saveState();
    render({ keepScroll: true });
    toast(p.parts.length ? 'Адрес сохранён: ' + p.parts.join(', ') : 'Адрес очищен.');
  }

  function openMorningMail() {
    var emailEl = document.getElementById('reportEmail');
    var p = parseReportEmails(emailEl ? emailEl.value : ((state.settings && state.settings.reportEmail) || ''));
    if (!p.parts.length) { toast('Укажите почту получателя — руководителя или мастера.'); if (emailEl) emailEl.focus(); return; }
    if (p.bad.length) { toast('Проверьте адрес: ' + p.bad.join(', ')); if (emailEl) emailEl.focus(); return; }
    state.settings = state.settings || {};
    state.settings.reportEmail = p.parts.join(', ');
    saveState();
    var textEl = document.getElementById('morningText');
    var body = textEl ? textEl.textContent : buildMorningSummaryText();
    var subject = 'Утренняя сводка по охране труда — ' + M.fmtDate(M.todayISO());
    var url = 'mailto:' + p.parts.join(',') + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
    if (Desktop) Desktop.openExternal(url).catch(function () { toast('Не удалось открыть почтовый клиент. Скопируйте текст и вставьте в письмо.'); });
    else window.location.href = url;
  }

  function bindQuoteFilter() {
    var search = document.getElementById('quoteSearch');
    if (!search) return;
    var cards = Array.prototype.slice.call(document.querySelectorAll('.quote-card'));
    var count = document.getElementById('quoteCount');
    var empty = document.getElementById('quoteEmpty');
    function apply() {
      var q = norm(search.value);
      var visible = 0;
      cards.forEach(function (c) {
        var ok = !q || (c.getAttribute('data-search') || '').indexOf(q) >= 0;
        c.hidden = !ok;
        if (ok) visible++;
      });
      if (count) count.textContent = visible === cards.length ? 'Цитат: ' + cards.length : 'Показано ' + visible + ' из ' + cards.length;
      if (empty) empty.hidden = visible > 0;
    }
    search.addEventListener('input', apply);
    apply();
  }

  function bindImportPicker() {
    var input = document.getElementById('importFile');
    var drop = document.getElementById('importDrop');
    if (input) {
      input.addEventListener('change', function () {
        var f = input.files && input.files[0];
        if (f) parseImportFile(f);
      });
    }
    if (drop) {
      drop.addEventListener('dragover', function (e) { e.preventDefault(); drop.classList.add('is-over'); });
      drop.addEventListener('dragleave', function () { drop.classList.remove('is-over'); });
      drop.addEventListener('drop', function (e) {
        e.preventDefault();
        drop.classList.remove('is-over');
        var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (f) parseImportFile(f);
      });
    }
  }

  function openFormEmployeePicker(formId) {
    var meta = Docs.FORMS.filter(function (f) { return f.id === formId; })[0];
    if (!meta || !formUsesEmployees(meta)) return;
    var chosen = effectiveFormEmployees(meta);
    var chosenIds = {};
    chosen.forEach(function (e) { chosenIds[e.id] = true; });
    var rows = formSortedEmployees().map(function (e) {
      return '<label class="check-row form-pick-row" data-pick-search="' + esc(norm([e.fullName, e.position, e.unit, e.personnelNo].join(' '))) + '">' +
        '<input type="checkbox" class="form-pick-emp" value="' + esc(e.id) + '"' + (chosenIds[e.id] ? ' checked' : '') + '>' +
        '<span class="check-box"></span><span class="check-copy"><b>' + esc(e.fullName) + '</b><small>' + esc(e.position) + ' · ' + esc(e.unit) + '</small></span></label>';
    }).join('');
    var html = '<div class="modal form-pick-modal" role="dialog" aria-modal="true" aria-labelledby="formPickTitle">' +
      '<div class="modal-head"><div><div class="panel-kicker">Печатная форма</div><h2 class="modal-title" id="formPickTitle">Работники для формы</h2><div class="panel-kicker">' + esc(meta.title) + '</div></div>' +
        '<button type="button" class="icon-btn" data-action="close-modal" aria-label="Закрыть выбор работников">' + icon('x', 20) + '</button></div>' +
      '<div class="modal-body"><p class="settings-text">Отметьте одного или нескольких работников. Если не отмечать никого, форма будет пустой. Для формы по работнику при нескольких отметках сформируется отдельный лист на каждого.</p>' +
        '<label class="search-field">' + icon('search', 16) + '<input id="formPickSearch" type="search" placeholder="Найти работника: фамилия, должность, подразделение" aria-label="Поиск работника для формы"></label>' +
        '<div class="form-pick-list">' + (rows || '<div class="table-empty"><b>Работников пока нет</b><span>Пустой бланк всё равно можно сформировать.</span></div>') + '</div>' +
        '<div class="form-pick-empty table-empty" id="formPickEmpty" hidden><b>Никого не нашли</b><span>Измените запрос.</span></div>' +
        '<div class="form-pick-bulk"><button type="button" class="btn btn-xs btn-soft" data-action="form-pick-all">Отметить всех</button><button type="button" class="btn btn-xs btn-ghost" data-action="form-pick-clear">Снять всех</button><span class="muted">Никого не отмечено — пустой бланк</span></div>' +
        '<div class="doc-submit-row"><button type="button" class="btn btn-primary" data-action="form-pick-apply" data-form="' + esc(formId) + '">' + icon('check', 15) + ' Применить выбор</button>' +
          '<button type="button" class="btn btn-ghost" data-action="close-modal">Отмена</button></div>' +
      '</div></div>';
    openModal(html);
    var search = document.getElementById('formPickSearch');
    if (search) search.addEventListener('input', function () {
      var q = norm(search.value);
      var shown = 0;
      Array.prototype.forEach.call(document.querySelectorAll('.form-pick-row'), function (row) {
        var ok = !q || (row.getAttribute('data-pick-search') || '').indexOf(q) >= 0;
        row.hidden = !ok;
        if (ok) shown++;
      });
      var empty = document.getElementById('formPickEmpty');
      if (empty) empty.hidden = shown > 0;
    });
  }

  function bindFormsFilter() {
    var search = document.getElementById('formSearch');
    if (!search) return;
    var group = document.getElementById('formGroup');
    var count = document.getElementById('formsCount');
    var empty = document.getElementById('formsEmpty');
    var cards = Array.prototype.slice.call(document.querySelectorAll('.form-card[data-form-group]'));
    function apply() {
      var q = norm(search.value);
      var g = group ? group.value : '';
      var shown = 0;
      cards.forEach(function (card) {
        var ok = (!q || (card.getAttribute('data-form-search') || '').indexOf(q) >= 0) && (!g || card.getAttribute('data-form-group') === g);
        card.hidden = !ok;
        if (ok) shown++;
      });
      if (count) count.textContent = shown + ' из ' + cards.length + ' ' + M.plural(cards.length, ['формы', 'форм', 'форм']);
      if (empty) empty.hidden = shown > 0;
    }
    search.addEventListener('input', apply);
    if (group) group.addEventListener('change', apply);
    apply();
  }

  function bindProtocolFormHints() {
    var sel = document.getElementById('protocolProgram');
    if (!sel) return;
    var counter = document.getElementById('protocolQuestionCount');
    var meta = document.getElementById('protocolTemplateMeta');
    var programLinkEl = document.getElementById('protocolProgramLink');
    function update() {
      if (counter) counter.textContent = questionCount(sel.value);
      if (meta) { var t = questionTemplate(sel.value); meta.textContent = t.version + ' · ' + t.status; }
      if (programLinkEl) programLinkEl.setAttribute('href', '#/programs/' + encodeURIComponent(sel.value));
    }
    sel.addEventListener('change', update);
    update();
  }

  /* ───────────────────────── События документа ───────────────────────── */

  function handleClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var host = modalHost();
    if (host && (t === host || (t.classList && t.classList.contains('modal-overlay')))) {
      closeModal();
      return;
    }
    var row = t.closest('tr[data-href]');
    if (row && !t.closest('a, button, input, select, textarea, label')) {
      location.hash = row.getAttribute('data-href');
      return;
    }
    var el = t.closest('[data-action]');
    if (!el) return;
    var action = el.getAttribute('data-action');
    if (action === 'tut-open') tutOpenPicker();
    else if (action === 'tut-run') tutStartFromControl(el);
    else if (action === 'tut-next') tutNext();
    else if (action === 'tut-back') { if (tutRun.active && tutRun.i > 0) { tutRun.i--; tutGo(); } }
    else if (action === 'tut-fill-check') tutFillCheck();
    else if (action === 'tut-pause') tutPause();
    else if (action === 'tut-resume') tutResume();
    else if (action === 'tut-exit') tutStop('button');
    else if (action === 'close-modal') closeModal();
    else if (action === 'open-complete') openCompleteModal(el.getAttribute('data-type'), el.getAttribute('data-id'), el.getAttribute('data-rec'));
    else if (action === 'new-worker') openWorkerModal();
    else if (action === 'reset-demo') resetDemo();
    else if (action === 'export-json') exportJson();
    else if (action === 'print') window.print();
    else if (action === 'copy-morning') {
      var mtext = document.getElementById('morningText');
      if (mtext) copyText(mtext.textContent, 'Утренняя сводка скопирована.');
    }
    else if (action === 'mail-morning') openMorningMail();
    else if (action === 'close-risk') {
      var crid = el.getAttribute('data-id');
      var cr = findRisk(crid);
      if (cr && cr.status !== 'closed') {
        if (!window.confirm('Закрыть оценку риска № ' + cr.number + '? Запись останется в журнале.')) return;
        cr.status = 'closed'; cr.closedAt = new Date().toISOString(); cr.updatedAt = new Date().toISOString();
        addLog('Закрыта оценка риска № ' + cr.number + '.');
        saveState(); render({ keepScroll: true }); toast('Оценка риска закрыта.');
      }
    }
    else if (action === 'close-incident') {
      var ciid2 = el.getAttribute('data-id');
      var cit2 = findIncident(ciid2);
      if (cit2 && cit2.status !== 'closed') {
        if (!window.confirm('Закрыть происшествие № ' + cit2.number + '? Запись останется в журнале.')) return;
        cit2.status = 'closed'; cit2.closedAt = new Date().toISOString(); cit2.updatedAt = new Date().toISOString();
        addLog('Закрыто происшествие № ' + cit2.number + '.');
        saveState(); render({ keepScroll: true }); toast('Происшествие закрыто.');
      }
    }
    else if (action === 'close-inspection') {
      var ciid = el.getAttribute('data-id');
      var cit = findInspection(ciid);
      if (cit && cit.status !== 'closed') {
        if (!window.confirm('Закрыть нарушение по проверке № ' + cit.number + '? Запись останется в журнале.')) return;
        cit.status = 'closed'; cit.closedAt = new Date().toISOString(); cit.updatedAt = new Date().toISOString();
        addLog('Закрыто нарушение по проверке № ' + cit.number + '.');
        saveState(); render({ keepScroll: true }); toast('Нарушение закрыто.');
      }
    }
    else if (action === 'close-permit') {
      var cpid = el.getAttribute('data-id');
      var cp = findPermit(cpid);
      if (cp && cp.status !== 'closed') {
        if (!window.confirm('Закрыть наряд-допуск № ' + cp.number + '? После закрытия он останется в архиве.')) return;
        cp.status = 'closed'; cp.closedAt = new Date().toISOString(); cp.updatedAt = new Date().toISOString();
        addLog('Закрыт наряд-допуск № ' + cp.number + '.');
        saveState(); render({ keepScroll: true }); toast('Наряд закрыт.');
      }
    }
    else if (action === 'toggle-ai') {
      var aiRoot = document.getElementById('ai-root');
      if (aiRoot && aiRoot.classList.contains('is-open')) closeAiDock(); else openAiDock();
    }
    else if (action === 'close-ai') closeAiDock();
    else if (action === 'ai-open-external') {
      if (Desktop) Desktop.openExternal('https://chat.deepseek.com/').catch(function () { toast('Не удалось открыть браузер.'); });
      else window.open('https://chat.deepseek.com/', '_blank', 'noopener');
    }
    else if (action === 'ai-scenarios') openAiScenarios();
    else if (action === 'ai-scenario') openAiScenarios(el.getAttribute('data-scene'));
    else if (action === 'copy-ai-scenario') {
      var sat = document.getElementById('aiScenarioText');
      if (sat && sat.value.trim()) copyText(sat.value, 'Запрос скопирован — вставьте его в окно DeepSeek.');
      else toast('Текст запроса пуст.');
    }
    else if (action === 'ai-scenario-to-question') {
      var sat2 = document.getElementById('aiScenarioText');
      var aq = document.getElementById('aiQuestion');
      if (sat2 && aq) {
        aq.value = sat2.value;
        closeModal();
        aq.focus();
        toast('Запрос перенесён в поле вопроса.');
      }
    }
    else if (action === 'ai-show-window') {
      var stShow = document.getElementById('aiWebStatus');
      if (stShow) stShow.hidden = true;
      var wvShow = document.getElementById('deepseekView');
      if (wvShow) { try { wvShow.focus(); } catch (e) {} }
    }
    else if (action === 'ai-google-inapp') {
      var stGoogle = document.getElementById('aiWebStatus');
      if (stGoogle) {
        stGoogle.hidden = false;
        var sgLabel = stGoogle.querySelector('b');
        if (sgLabel) sgLabel.textContent = 'Ожидаем вход Google…';
      }
      if (Desktop && Desktop.startDeepSeekGoogleAuth) {
        Desktop.startDeepSeekGoogleAuth().catch(function () { toast('Не удалось запустить вход Google.'); });
        toast('Откроется Яндекс.Браузер для входа Google. После входа окно DeepSeek обновится в приложении.');
      } else {
        toast('Вход Google через браузер доступен только в настольной версии.');
      }
    }
    else if (action === 'ai-refresh') {
      var wvRefresh = document.getElementById('deepseekView');
      var aiStatus = document.getElementById('aiWebStatus');
      if (wvRefresh) {
        if (aiStatus) { aiStatus.hidden = false; var b = aiStatus.querySelector('b'); if (b) b.textContent = 'Загружаем DeepSeek…'; }
        try { wvRefresh.reload(); } catch (e) { toast('Не удалось перезагрузить окно DeepSeek.'); }
      }
    }
    else if (action === 'backup-now') {
      if (Desktop) Desktop.backupNow().then(function (r) {
        toast('Резервная копия создана: ' + (r && r.path ? r.path.split('/').slice(-1)[0] : 'готово.'));
        return Promise.all([Desktop.listBackups(12), Desktop.getInfo()]).then(function (res) {
          backupList = res[0] || [];
          desktopInfo = res[1] || desktopInfo;
          if (route.view === 'settings') render({ keepScroll: true });
        });
      }).catch(function (e) { toast('Копию создать не удалось: ' + (e && e.message ? e.message : e)); });
    }
    else if (action === 'restore-backup') {
      if (Desktop) {
        var bsel = document.getElementById('backupSelect');
        var bname = bsel ? bsel.value : '';
        if (!bname) { toast('Выберите копию.'); return; }
        if (!window.confirm('Восстановить данные из копии «' + bname + '»? Все текущие изменения будут заменены данными копии. Перед заменой текущее состояние сохранится как страховочная копия.')) return;
        Desktop.restoreBackup(bname).then(function () {
          location.reload();
        }).catch(function (e) { toast('Восстановить не удалось: ' + (e && e.message ? e.message : e)); });
      }
    }
    else if (action === 'open-data-folder') {
      if (Desktop) Desktop.openDataFolder().catch(function () { toast('Не удалось открыть папку данных.'); });
    }
    else if (action === 'show-welcome') showWelcomeModal();
    else if (action === 'quote-next') nextQuote();
    else if (action === 'ai-quick') {
      var ta = document.getElementById('aiQuestion');
      if (ta) { ta.value = el.getAttribute('data-q') || ''; ta.focus(); }
    }
    else if (action === 'copy-ai-question') {
      var ta2 = document.getElementById('aiQuestion');
      var qText = ta2 ? ta2.value.trim() : '';
      if (!qText) toast('Сначала напишите вопрос или выберите быстрый.');
      else copyText(qText);
    }
    else if (action === 'copy-ai-context') copyText(aiContextText());
    else if (action === 'clear-import') { importUi = null; render({ keepScroll: true }); }
    else if (action === 'import-employees') importEmployees();
    else if (action === 'fetch-odata') fetchOdataImport();
    else if (action === 'undo-import') undoImport(el.getAttribute('data-id'));
    else if (action === 'protocol-check-all' || action === 'protocol-check-clear') {
      Array.prototype.forEach.call(document.querySelectorAll('#protocolForm input[name="employees"]'), function (cb) { cb.checked = action === 'protocol-check-all'; });
    }
    else if (action === 'package-check-all' || action === 'package-check-clear') {
      Array.prototype.forEach.call(document.querySelectorAll('.pkg-emp'), function (cb) { cb.checked = action === 'package-check-all'; });
    }
    else if (action === 'print-worker-form' || action === 'print-worker-package') {
      var workerForPrint = findEmployee(el.getAttribute('data-id'));
      if (!workerForPrint) return;
      var workerFormIds = action === 'print-worker-package'
        ? ['napravlenie', 'ppe-card', 'sout-acknowledgement']
        : [el.getAttribute('data-form')];
      var workerSheets = workerFormIds.map(function (fid) {
        var fm = Docs.FORMS.filter(function (f) { return f.id === fid; })[0];
        return fm ? buildFormSheet(fid, workerForPrint, [workerForPrint]) : '';
      }).filter(Boolean);
      if (workerSheets.length) openPaper(workerSheets.join(''));
    }
    else if (action === 'build-form') {
      var formId = el.getAttribute('data-form');
      var meta = Docs.FORMS.filter(function (f) { return f.id === formId; })[0];
      if (!meta) return;
      var scope = formUsesEmployees(meta) ? effectiveFormEmployees(meta) : null;
      var sheet = '';
      if (meta.perEmployee) {
        sheet = scope && scope.length
          ? scope.map(function (e) { return buildFormSheet(formId, e, scope); }).join('')
          : buildFormSheet(formId, null, []);
      } else {
        sheet = buildFormSheet(formId, null, scope);
      }
      if (sheet) openPaper(sheet);
    }
    else if (action === 'pick-form-employees') openFormEmployeePicker(el.getAttribute('data-form'));
    else if (action === 'form-pick-all' || action === 'form-pick-clear') {
      Array.prototype.forEach.call(document.querySelectorAll('.form-pick-emp'), function (cb) { cb.checked = action === 'form-pick-all'; });
    }
    else if (action === 'form-pick-apply') {
      var pickFormId = el.getAttribute('data-form');
      var pickedIds = Array.prototype.slice.call(document.querySelectorAll('.form-pick-emp:checked')).map(function (x) { return x.value; });
      if (pickFormId) formEmployeePicks[pickFormId] = pickedIds;
      closeModal();
      render({ keepScroll: true });
    }
    else if (action === 'build-package') buildPackage();
    else if (action === 'print-paper') window.print();
    else if (action === 'close-paper') closePaper();
  }

  function handleKeydown(e) {
    if (e.key === 'Escape' && tutRun.active) {
      e.preventDefault();
      tutStop('keyboard');
      return;
    }
    if ((e.metaKey || e.ctrlKey) && String(e.key).toLowerCase() === 'k') {
      var input = document.getElementById('globalSearch');
      if (input) {
        e.preventDefault();
        input.focus();
        input.select();
      }
      return;
    }
    if (e.key === 'Escape') {
      var paperRoot = document.getElementById('paper-root');
      if (paperRoot && paperRoot.classList.contains('is-open')) { closePaper(); return; }
      var aiRoot2 = document.getElementById('ai-root');
      if (aiRoot2 && aiRoot2.classList.contains('is-open')) { closeAiDock(); return; }
      var host = modalHost();
      if (host && host.classList.contains('is-open')) closeModal();
    }
  }

  function handleSubmit(e) {
    var form = e.target;
    if (!form) return;
    var formId = form.getAttribute ? form.getAttribute('id') : '';
    if (!formId) return;
    if (formId === 'completeForm') {
      e.preventDefault();
      submitComplete(form);
    } else if (formId === 'newWorkerForm') {
      e.preventDefault();
      submitNewWorker(form);
    } else if (formId === 'protocolForm') {
      e.preventDefault();
      submitProtocol(form);
    } else if (formId === 'templateForm') {
      e.preventDefault();
      submitTemplate(form);
    } else if (formId === 'formTemplateForm') {
      e.preventDefault();
      submitFormTemplate(form);
    } else if (formId === 'normForm') {
      e.preventDefault();
      submitNorms(form);
    } else if (formId === 'setupOrgForm') {
      e.preventDefault();
      submitSetupOrg(form);
    } else if (formId === 'reportEmailForm') {
      e.preventDefault();
      submitReportEmail(form);
    } else if (formId === 'permitForm') {
      e.preventDefault();
      submitPermit(form);
    } else if (formId === 'inspectionForm') {
      e.preventDefault();
      submitInspection(form);
    } else if (formId === 'incidentForm') {
      e.preventDefault();
      submitIncident(form);
    } else if (formId === 'equipmentForm') {
      e.preventDefault();
      submitEquipment(form);
    } else if (formId === 'riskForm') {
      e.preventDefault();
      submitRisk(form);
    }
  }

  /* ───────────────────────── Фильтры ───────────────────────── */

  function bindTableFilters(opts) {
    var search = opts.searchId ? document.getElementById(opts.searchId) : null;
    var unit = opts.unitId ? document.getElementById(opts.unitId) : null;
    var admission = opts.admissionId ? document.getElementById(opts.admissionId) : null;
    var counter = opts.countId ? document.getElementById(opts.countId) : null;
    var empty = opts.emptyId ? document.getElementById(opts.emptyId) : null;
    var rows = Array.prototype.slice.call(document.querySelectorAll(opts.rowSelector));

    function apply() {
      var q = search ? norm(search.value) : '';
      var u = unit ? unit.value : '';
      var a = admission ? admission.value : '';
      var visible = 0;
      rows.forEach(function (tr) {
        var ok = !q || (tr.getAttribute('data-search') || '').indexOf(q) >= 0;
        if (ok && u && tr.getAttribute('data-unit') !== u) ok = false;
        if (ok && a && tr.getAttribute('data-admission') !== a) ok = false;
        tr.hidden = !ok;
        if (ok) visible++;
      });
      if (counter) counter.textContent = visible === rows.length ? 'Всего: ' + rows.length : 'Показано ' + visible + ' из ' + rows.length;
      if (empty) empty.hidden = visible > 0;
    }

    [search, unit, admission].forEach(function (el) {
      if (!el) return;
      el.addEventListener('input', apply);
      el.addEventListener('change', apply);
    });
    apply();
  }

  function bindDeadlineKindFilter() {
    var sel = document.getElementById('deadlineKind');
    if (!sel) return;
    sel.addEventListener('change', function () {
      var params = Object.assign({}, route.query);
      if (sel.value === 'all') delete params.kind;
      else params.kind = sel.value;
      go('deadlines' + qs(params));
    });
  }

  function afterRender() {
    var form = document.getElementById('globalSearchForm');
    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var input = document.getElementById('globalSearch');
        var q = input ? (input.value || '').trim() : '';
        if (input) input.value = '';
        if (!q) go('workers');
        else go('workers?q=' + encodeURIComponent(q));
      });
    }
    if (route.view === 'workers' && !route.id) {
      bindTableFilters({ rowSelector: '#workersTable tbody tr[data-search]', searchId: 'workerSearch', unitId: 'workerUnit', admissionId: 'workerAdmission', countId: 'workerCount', emptyId: 'workerEmpty' });
    }
    if (route.view === 'training' || route.view === 'medical' || route.view === 'ppe' || route.view === 'deadlines') {
      bindTableFilters({ rowSelector: '#regTable tbody tr[data-search]', searchId: 'regSearch', unitId: 'regUnit', countId: 'regCount', emptyId: 'regEmpty' });
    }
    if (route.view === 'deadlines') bindDeadlineKindFilter();
    if (route.view === 'quotes') bindQuoteFilter();
    if (route.view === 'import') bindImportPicker();
    if (route.view === 'documents') { bindProtocolFormHints(); bindFormsFilter(); }
  }

  /* ───────────────────────── Рендер и запуск ───────────────────────── */

  function render(opts) {
    opts = opts || {};
    var scroll = window.scrollY;
    if (!opts.keepScroll) { closeModal(); closePaper(); }
    route = parseRoute();
    if (!Object.prototype.hasOwnProperty.call(VIEW_TITLES, route.view)) {
      route.view = 'notfound';
      route.id = null;
    }
    var today = M.todayISO();
    var deadlines = M.buildDeadlines(state.employees, state.workplaces, today);
    var summary = M.summarize(state.employees, deadlines);
    var ctx = { today: today, deadlines: deadlines, summary: summary };
    var content = '';

    if (route.view === 'dashboard') content = renderDashboard(ctx);
    else if (route.view === 'admission') content = renderAdmission(ctx);
    else if (route.view === 'workers') content = route.id ? renderWorker(ctx, route.id) : renderWorkers(ctx);
    else if (route.view === 'deadlines') content = renderDeadlines(ctx);
    else if (route.view === 'training') content = renderRegistry(ctx, REGISTRY.training);
    else if (route.view === 'programs') content = renderPrograms(ctx);
    else if (route.view === 'medical') content = renderRegistry(ctx, REGISTRY.medical);
    else if (route.view === 'ppe') content = renderRegistry(ctx, REGISTRY.ppe);
    else if (route.view === 'sout') content = renderSout(ctx);
    else if (route.view === 'norms') content = renderNorms(ctx);
    else if (route.view === 'permits') content = renderPermits(ctx);
    else if (route.view === 'inspections') content = renderInspections(ctx);
    else if (route.view === 'incidents') content = renderIncidents(ctx);
    else if (route.view === 'equipment') content = renderEquipment(ctx);
    else if (route.view === 'risks') content = renderRisks(ctx);
    else if (route.view === 'documents') content = renderDocuments(ctx);
    else if (route.view === 'import') content = renderImport(ctx);
    else if (route.view === 'quotes') content = renderQuotes(ctx);
    else if (route.view === 'horoscope') content = renderHoroscope(ctx);
    else if (route.view === 'reports') content = renderReports(ctx);
    else if (route.view === 'settings') content = renderSettings(ctx);
    else if (route.view === 'setup') content = renderSetup(ctx);
    else content = renderNotFound('Такой страницы нет', 'Проверьте ссылку. Все основные разделы есть в меню слева.');

    document.getElementById('app').innerHTML = shell(content, ctx);
    document.title = (VIEW_TITLES[route.view] || 'НаталиОТ') + ' — НаталиОТ';
    document.body.setAttribute('data-view', route.view);
    afterRender();
    window.scrollTo(0, opts.keepScroll ? scroll : 0);
  }

  async function init() {
    var hadSaved = false;
    if (Desktop) {
      try {
        var fromDisk = await Desktop.loadState();
        if (fromDisk && fromDisk.version === 2 && Array.isArray(fromDisk.employees) && fromDisk.company) {
          state = fromDisk;
          hadSaved = true;
        }
      } catch (e) {
        console.error('loadState:', e);
      }
      if (!state) state = freshState();
      try { desktopInfo = await Desktop.getInfo(); } catch (e) { desktopInfo = null; }
      try { backupList = await Desktop.listBackups(12); } catch (e) { backupList = []; }
      if (Desktop.onDeepSeekAuth) Desktop.onDeepSeekAuth(function (res) {
        var wvAuth = document.getElementById('deepseekView');
        if (res && res.ok) {
          if (wvAuth) {
            var stAuth = document.getElementById('aiWebStatus');
            if (stAuth) {
              stAuth.hidden = false;
              var bAuth = stAuth.querySelector('b');
              if (bAuth) bAuth.textContent = 'Переносим вход из браузера…';
            }
            toast(res.source === 'yandex-existing' ? 'Проверяю сохранённую сессию из браузера…' : 'Вход из браузера получен — обновляю окно DeepSeek.');
            setTimeout(function () {
              var storage = res.localStorage && typeof res.localStorage === 'object' ? res.localStorage : {};
              var applyStorage = (Object.keys(storage).length && typeof wvAuth.executeJavaScript === 'function')
                ? wvAuth.executeJavaScript('(function(){var data=JSON.parse(' + JSON.stringify(JSON.stringify(storage)) + '); Object.keys(data).forEach(function(k){ try { localStorage.setItem(k,data[k]); } catch(e){} }); return Object.keys(data).length;})()', true)
                : Promise.resolve(0);
              applyStorage.then(function () { try { wvAuth.reload(); } catch (e) {} }).catch(function () {
                toast('Не удалось перенести данные входа в окно DeepSeek. Нажмите «Обновить окно».');
              });
            }, 350);
          } else {
            toast(res.source === 'yandex-existing' ? 'Сессия из браузера перенесена. Откройте DeepSeek.' : 'Вход из браузера получен. Откройте DeepSeek.');
          }
        } else if (res && res.error) {
          var stErr = document.getElementById('aiWebStatus');
          if (stErr) {
            stErr.hidden = false;
            var bErr = stErr.querySelector('b'); if (bErr) bErr.textContent = 'Вход не завершён';
            var hintErr = stErr.querySelector('.ai-status-hint'); if (hintErr) hintErr.textContent = res.error;
          }
          toast(res.error);
        }
      });
    } else {
      state = loadState();
    }
    var migratedRole = state ? migrateRoleLabels(state) : false;
    if (!location.hash) history.replaceState(null, '', '#/dashboard');
    document.addEventListener('click', handleClick);
    document.addEventListener('keydown', handleKeydown);
    document.addEventListener('submit', handleSubmit);
    window.addEventListener('hashchange', function () { render(); if (tutRun.active && !tutRun.paused) setTimeout(tutDraw, 80); });
    window.addEventListener('resize', function () { if (tutRun.active && !tutRun.paused) tutDraw(); });
    render();
    if ((Desktop && !hadSaved) || migratedRole) saveState();
    maybeShowWelcome();
  }

  init();
})();
