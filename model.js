/* НаталиОТ — предметная модель первого этапа.
   Чистые функции без DOM: их же проверяют Node-тесты. */
(function (root) {
  'use strict';

  var M = {};
  var MS_DAY = 86400000;

  var KIND_LABELS = {
    training: 'Обучение',
    briefing: 'Инструктаж',
    medical: 'Медосмотр',
    ppe: 'СИЗ',
    sout: 'СОУТ'
  };

  M.KIND_LABELS = KIND_LABELS;

  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  M.toISODate = function (d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  };

  M.todayISO = function () { return M.toISODate(new Date()); };

  M.parseISO = function (iso) {
    var p = String(iso).split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2], 12, 0, 0);
  };

  M.isISODate = function (iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''))) return false;
    var d = M.parseISO(iso);
    return M.toISODate(d) === iso;
  };

  M.addDays = function (iso, n) {
    var d = M.parseISO(iso);
    d.setDate(d.getDate() + n);
    return M.toISODate(d);
  };

  /* Прибавляет месяцы, не выходя за последний день месяца:
     31.01 + 1 мес = 28.02 (или 29.02 в високосный год). */
  M.addMonths = function (iso, n) {
    var d = M.parseISO(iso);
    var day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + n);
    var last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, last));
    return M.toISODate(d);
  };

  M.diffDays = function (fromIso, toIso) {
    return Math.round((M.parseISO(toIso) - M.parseISO(fromIso)) / MS_DAY);
  };

  M.fmtDate = function (iso) {
    if (!iso) return '—';
    var p = iso.split('-');
    return p[2] + '.' + p[1] + '.' + p[0];
  };

  M.longDate = function (iso) {
    if (!iso) return '—';
    return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })
      .format(M.parseISO(iso)).replace(' г.', '');
  };

  M.plural = function (n, forms) {
    n = Math.abs(Number(n) || 0) % 100;
    if (n >= 11 && n <= 19) return forms[2];
    var d = n % 10;
    if (d === 1) return forms[0];
    if (d >= 2 && d <= 4) return forms[1];
    return forms[2];
  };

  M.daysWord = function (n) { return M.plural(n, ['день', 'дня', 'дней']); };

  /* Статус одного срока. Пять корзин не пересекаются:
     overdue < 0; today = 0; week = 1..7; month = 8..30; later > 30. */
  M.statusOf = function (dueIso, todayIso) {
    var days = M.diffDays(todayIso, dueIso);
    var n = Math.abs(days);
    if (days < 0) {
      return { key: 'overdue', days: days, label: 'просрочено на ' + n + ' ' + M.daysWord(n), short: n + ' дн.' };
    }
    if (days === 0) return { key: 'today', days: 0, label: 'сегодня', short: 'сегодня' };
    var label = 'через ' + days + ' ' + M.daysWord(days);
    if (days <= 7) return { key: 'week', days: days, label: label, short: days + ' дн.' };
    if (days <= 30) return { key: 'month', days: days, label: label, short: days + ' дн.' };
    return { key: 'later', days: days, label: label, short: days + ' дн.' };
  };

  M.PERIOD_LABELS = {
    all: 'Все сроки',
    overdue: 'Просрочено',
    today: 'Сегодня',
    week: '1–7 дней',
    month: '8–30 дней',
    later: 'Позже'
  };

  /* Наряд-допуск: статус вычисляется по сроку, пока наряд не закрыт явно. */
  M.permitStatus = function (permit, todayIso) {
    if (!permit) return { key: 'draft', label: 'черновик' };
    if (permit.status === 'closed') return { key: 'closed', label: 'закрыт' };
    var end = permit.endDate || permit.validTo;
    var start = permit.startDate || permit.validFrom;
    if (!end) return { key: 'draft', label: 'черновик' };
    if (end < todayIso) return { key: 'overdue', label: 'просрочен' };
    if (start && start > todayIso) return { key: 'planned', label: 'запланирован' };
    return { key: 'active', label: 'действует' };
  };

  /* Обход или проверка: нарушение закрыто, просрочено или ещё в работе. */
  M.inspectionStatus = function (item, todayIso) {
    if (!item) return { key: 'open', label: 'в работе' };
    if (item.status === 'closed') return { key: 'closed', label: 'закрыто' };
    if (item.dueDate && item.dueDate < todayIso) return { key: 'overdue', label: 'просрочено' };
    return { key: 'open', label: 'в работе' };
  };

  /* Происшествие: расследуется, срок расследования истёк или закрыто. */
  M.incidentStatus = function (item, todayIso) {
    if (!item) return { key: 'open', label: 'расследуется' };
    if (item.status === 'closed') return { key: 'closed', label: 'закрыто' };
    if (item.dueDate && item.dueDate < todayIso) return { key: 'overdue', label: 'срок истёк' };
    return { key: 'open', label: 'расследуется' };
  };

  /* Оборудование: исправно, в ремонте, списано или просрочена проверка. */
  M.equipmentStatus = function (item, todayIso) {
    if (!item) return { key: 'active', label: 'исправно' };
    if (item.condition === 'decommissioned') return { key: 'closed', label: 'списано' };
    if (item.condition === 'repair') return { key: 'repair', label: 'в ремонте' };
    if (item.nextCheckDate && item.nextCheckDate < todayIso) return { key: 'overdue', label: 'проверка просрочена' };
    if (!item.nextCheckDate) return { key: 'nodate', label: 'проверка не назначена' };
    return { key: 'active', label: 'исправно' };
  };

  /* Оценка профессионального риска: вероятность × тяжесть, 1–5 каждая. */
  M.riskScore = function (probability, severity) {
    var p = Math.min(5, Math.max(1, Number(probability) || 1));
    var s = Math.min(5, Math.max(1, Number(severity) || 1));
    var score = p * s;
    if (score >= 15) return { score: score, key: 'critical', label: 'критический' };
    if (score >= 10) return { score: score, key: 'high', label: 'высокий' };
    if (score >= 5) return { score: score, key: 'medium', label: 'умеренный' };
    return { score: score, key: 'low', label: 'низкий' };
  };

  M.riskStatus = function (item, todayIso) {
    if (!item) return { key: 'open', label: 'в работе' };
    if (item.status === 'closed') return { key: 'closed', label: 'закрыт' };
    if (item.dueDate && item.dueDate < todayIso) return { key: 'overdue', label: 'срок истёк' };
    return { key: 'open', label: 'в работе' };
  };

  /* Дата, по которой срок попадает в контроль.
     Для выполненных записей с периодичностью — validUntil.
     Для ещё не выполненных — dueAt. */
  M.recordDue = function (rec) {
    return rec.validUntil || rec.dueAt || null;
  };

  M.deadlineKey = function (subjectType, subjectId, recordId) {
    return subjectType + '::' + subjectId + '::' + recordId;
  };

  /* Плоский список всех действующих сроков:
     записи работников + СОУТ рабочих мест. */
  M.buildDeadlines = function (employees, workplaces, todayIso) {
    var out = [];
    (employees || []).forEach(function (emp) {
      (emp.records || []).forEach(function (rec) {
        var due = M.recordDue(rec);
        if (!due) return;
        var st = M.statusOf(due, todayIso);
        out.push({
          key: M.deadlineKey('employee', emp.id, rec.id),
          subjectType: 'employee',
          subjectId: emp.id,
          recordId: rec.id,
          subjectName: emp.fullName,
          unit: emp.unit,
          position: emp.position,
          kind: rec.kind,
          kindLabel: KIND_LABELS[rec.kind] || 'Требование',
          title: rec.title,
          due: due,
          status: st,
          days: st.days,
          completedAt: rec.completedAt || null,
          blocking: rec.blocking !== false,
          periodMonths: rec.periodMonths || 0,
          meta: {
            program: rec.program || null,
            norm: rec.norm || null,
            document: rec.document || null,
            note: rec.note || null,
            subtitle: rec.subtitle || null
          }
        });
      });
    });
    (workplaces || []).forEach(function (wp) {
      if (!wp.validUntil) return;
      var st = M.statusOf(wp.validUntil, todayIso);
      out.push({
        key: M.deadlineKey('workplace', wp.id, 'sout'),
        subjectType: 'workplace',
        subjectId: wp.id,
        recordId: 'sout',
        subjectName: wp.name,
        unit: wp.unit,
        position: wp.name,
        kind: 'sout',
        kindLabel: 'СОУТ',
        title: 'СОУТ рабочего места',
        due: wp.validUntil,
        status: st,
        days: st.days,
        completedAt: wp.assessmentDate || null,
        blocking: false,
        periodMonths: wp.periodMonths || 60,
        meta: {
          class: wp.class || null,
          factors: wp.factors || null,
          guarantees: wp.guarantees || null,
          document: wp.document || null,
          subtitle: wp.class ? 'Класс условий труда ' + wp.class : null
        }
      });
    });
    out.sort(function (a, b) {
      if (a.due < b.due) return -1;
      if (a.due > b.due) return 1;
      return a.subjectName.localeCompare(b.subjectName, 'ru');
    });
    return out;
  };

  /* Статус допуска работника. «Нет данных» — не «допущен».
     Блокируют только требования с blocking !== false. */
  M.admissionStatus = function (employee, deadlines) {
    var mine = (deadlines || []).filter(function (d) {
      return d.subjectType === 'employee' && d.subjectId === employee.id && d.blocking;
    });
    if (!mine.length) {
      return { code: 'unknown', label: 'Нет данных', short: 'Нет данных', issues: [] };
    }
    var overdue = mine.filter(function (d) { return d.status.key === 'overdue'; });
    var missing = mine.filter(function (d) { return !d.completedAt; });
    var soon = mine.filter(function (d) { return d.status.key === 'today' || d.status.key === 'week'; });

    function uniq(list) {
      var seen = {};
      return list.filter(function (d) {
        if (seen[d.key]) return false;
        seen[d.key] = true;
        return true;
      }).sort(function (a, b) { return a.days - b.days; });
    }

    if (overdue.length) {
      return { code: 'blocked', label: 'Не допущен', short: 'Не допущен', issues: uniq(overdue.concat(missing)) };
    }
    if (missing.length) {
      return { code: 'unknown', label: 'Нет данных', short: 'Нет данных', issues: uniq(missing) };
    }
    if (soon.length) {
      return { code: 'expiring', label: 'Истекает срок', short: 'Истекает', issues: uniq(soon) };
    }
    return { code: 'admitted', label: 'Допущен', short: 'Допущен', issues: [] };
  };

  M.summarize = function (employees, deadlines) {
    var counts = { total: deadlines.length, overdue: 0, today: 0, week: 0, month: 0, later: 0 };
    var byKind = {};
    var byUnit = {};
    deadlines.forEach(function (d) {
      counts[d.status.key]++;
      if (!byKind[d.kind]) byKind[d.kind] = { total: 0, overdue: 0, today: 0, week: 0, month: 0, later: 0 };
      byKind[d.kind].total++;
      byKind[d.kind][d.status.key]++;
      if (!byUnit[d.unit]) byUnit[d.unit] = { total: 0, overdue: 0, today: 0, week: 0, month: 0, later: 0 };
      byUnit[d.unit].total++;
      byUnit[d.unit][d.status.key]++;
    });
    var admission = { admitted: 0, expiring: 0, blocked: 0, unknown: 0 };
    var details = {};
    (employees || []).forEach(function (emp) {
      var st = M.admissionStatus(emp, deadlines);
      admission[st.code]++;
      details[emp.id] = st;
    });
    return { counts: counts, byKind: byKind, byUnit: byUnit, admission: admission, admissionByEmployee: details };
  };

  /* Отметка выполнения записи. Возвращает новую запись, не меняя старую. */
  M.completeRecord = function (rec, input) {
    input = input || {};
    var date = input.date;
    if (!M.isISODate(date)) throw new Error('Нужна корректная дата в формате ГГГГ-ММ-ДД');
    var now = input.at || new Date().toISOString();
    var next = Object.assign({}, rec);
    next.completedAt = date;
    next.document = Object.assign({}, rec.document || {}, {
      no: input.docNo || (rec.document && rec.document.no) || '',
      issuedAt: date,
      place: input.place || (rec.document && rec.document.place) || ''
    });
    next.comment = input.comment || '';
    if (rec.periodMonths > 0) {
      next.validUntil = M.addMonths(date, rec.periodMonths);
    } else {
      /* Разовое требование после отметки больше не является сроком. */
      next.validUntil = null;
      next.dueAt = null;
    }
    next.history = (rec.history || []).concat([{
      at: now, action: 'complete', date: date, docNo: next.document.no || ''
    }]);
    return next;
  };

  M.completeWorkplace = function (wp, input) {
    input = input || {};
    var date = input.date;
    if (!M.isISODate(date)) throw new Error('Нужна корректная дата в формате ГГГГ-ММ-ДД');
    var now = input.at || new Date().toISOString();
    var next = Object.assign({}, wp);
    next.assessmentDate = date;
    next.validUntil = M.addMonths(date, wp.periodMonths || 60);
    next.document = Object.assign({}, wp.document || {}, {
      no: input.docNo || (wp.document && wp.document.no) || '',
      issuedAt: date,
      place: input.place || (wp.document && wp.document.place) || ''
    });
    next.comment = input.comment || '';
    next.history = (wp.history || []).concat([{
      at: now, action: 'complete', date: date, docNo: next.document.no || ''
    }]);
    return next;
  };

  /* Стартовый комплект требований нового работника.
     Все записи пустые: человек должен внести документы. */
  M.startRecords = function (empId, position, hireDate) {
    if (!M.isISODate(hireDate)) throw new Error('Нужна дата приёма');
    var ppeFirst = (position.ppe && position.ppe[0]) || { title: 'Средства защиты', months: 12, norm: '' };
    var items = [
      { kind: 'briefing', title: 'Вводный инструктаж', periodMonths: 0, dueAt: hireDate, subtitle: 'До начала работы', blocking: true },
      { kind: 'briefing', title: 'Первичный инструктаж на рабочем месте', periodMonths: 0, dueAt: hireDate, subtitle: 'До начала самостоятельной работы', blocking: true },
      { kind: 'medical', title: 'Медосмотр: внести заключение', periodMonths: position.medicalMonths || 12, dueAt: hireDate, subtitle: 'Предварительный медосмотр', blocking: true },
      { kind: 'training', title: 'Обучение по программе ' + (position.program || 'Б'), periodMonths: position.trainingMonths || 36, dueAt: M.addDays(hireDate, 60), program: position.program || 'Б', subtitle: 'Первичное обучение — не позднее 60 календарных дней после приёма', blocking: true }
    ];
    (position.ppe || [ppeFirst]).forEach(function (p) {
      items.push({ kind: 'ppe', title: 'СИЗ: ' + p.title, periodMonths: p.months, dueAt: hireDate, norm: p.norm || '', subtitle: p.norm || '', blocking: true });
    });
    return items.map(function (it, i) {
      return Object.assign({
        id: 'R-' + empId + '-' + pad2(i + 1),
        completedAt: null,
        validUntil: null,
        document: null,
        history: []
      }, it);
    });
  };

  M.newEmployee = function (input) {
    var position = input.position;
    var id = input.id;
    var fullName = String(input.fullName || '').trim().replace(/\s+/g, ' ');
    if (!id) throw new Error('Нужен идентификатор работника');
    if (!fullName) throw new Error('Нужно ФИО работника');
    if (!position) throw new Error('Нужна должность');
    if (!M.isISODate(input.hireDate)) throw new Error('Нужна корректная дата приёма');
    return {
      id: id,
      fullName: fullName,
      positionId: position.id,
      position: position.title,
      unit: position.unit,
      hireDate: input.hireDate,
      personnelNo: input.personnelNo || '',
      records: M.startRecords(id, position, input.hireDate)
    };
  };

  M.nextEmployeeNumber = function (employees) {
    var max = 0;
    (employees || []).forEach(function (e) {
      var m = /^E-(\d+)$/.exec(e.id || '');
      if (m) max = Math.max(max, Number(m[1]));
    });
    return 'E-' + pad2(max + 1).padStart(3, '0');
  };

  M.periodFilter = function (deadline, period) {
    if (!period || period === 'all') return true;
    return deadline.status.key === period;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = M;
  root.NModel = M;
})(typeof window !== 'undefined' ? window : globalThis);
