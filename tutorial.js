/* НаталиОТ · интерактивное обучение: движок шагов.
   Движок (этот файл) и дерево курса (tutorial-steps.js) — данные отдельно от кода,
   чтобы тексты правились без правки движка.
   Взят из механики обучения МиграФорта; цвета/курс адаптированы под НаталиОТ.

   Шаг: { id, title, view, selector, text, expect, mode, hint }
     view     — раздел программы ('dashboard', 'employees', …)
     selector — что подсветить (CSS-селектор); нет элемента — шаг показывается без подсветки
     mode     — 'show' (просто прочитать), 'click' (ждёт клика по подсвеченному), 'fill' (просит ввести значение)
     expect   — для 'click': дополнительный селектор, появление которого означает успех
   Автор: Уланова Настасья Викторовна, 2026. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NataliTutorial = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

   function str(v) { return v == null ? '' : String(v); }

  /* ── Режим «введи»: что человек должен ввести и как это проверить ── */
  var FORMATS = {
    text:  { label: 'текст',    hint: 'не короче 2 символов' },
    inn:   { label: 'ИНН',      hint: '10 или 12 цифр' },
    date:  { label: 'дата',     hint: 'в виде 2027-01-31 (год-месяц-день)' },
    phone: { label: 'телефон',  hint: '+7 900 123-45-67' },
    email: { label: 'почта',    hint: 'name@example.ru' },
    money: { label: 'сумма',    hint: 'число больше нуля, например 80 000' }
  };
  function digitsOnly(v) { return str(v).replace(/[\s\-()]/g, ''); }
  function innCheck(d, w) { var s = 0; for (var i = 0; i < w.length; i++) s += (+d[i]) * w[i]; return (s % 11) % 10; }
  function validDate(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str(s).trim());
    if (!m) return false;
    var y = +m[1], mo = +m[2], d = +m[3];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
    var dt = new Date(Date.UTC(y, mo - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
  }
  /** Проверка введённого значения: { ok, message, value }. Пустое значение — тоже ошибка, с подсказкой. */
  function validateFill(value, format) {
    var f = FORMATS[format] ? format : 'text';
    var raw = str(value).trim();
    if (!raw) return { ok: false, message: 'Поле пустое. Введите ' + FORMATS[f].label + ' — ' + FORMATS[f].hint + '.', value: raw };
    if (f === 'text') {
      return raw.length >= 2 ? { ok: true, message: '', value: raw } : { ok: false, message: 'Слишком коротко: нужно не меньше 2 символов.', value: raw };
    }
    if (f === 'inn') {
      var d = digitsOnly(raw);
      if (!/^\d+$/.test(d)) return { ok: false, message: 'В ИНН только цифры — без букв, слэшей и точек.', value: raw };
      if (d.length === 10) {
        return innCheck(d, [2, 4, 10, 3, 5, 9, 4, 6, 8]) === +d[9] ? { ok: true, message: '', value: d } : { ok: false, message: 'Не сходится контрольная цифра ИНН. Проверьте номер.', value: raw };
      }
      if (d.length === 12) {
        var a = innCheck(d, [7, 2, 4, 10, 3, 5, 9, 4, 6, 8]) === +d[10];
        var b = innCheck(d, [3, 7, 2, 4, 10, 3, 5, 9, 4, 6, 8]) === +d[11];
        return a && b ? { ok: true, message: '', value: d } : { ok: false, message: 'Не сходятся контрольные цифры ИНН. Проверьте номер.', value: raw };
      }
      return { ok: false, message: 'В ИНН должно быть 10 цифр (организация) или 12 (ИП) — сейчас ' + d.length + '.', value: raw };
    }
    if (f === 'date') return validDate(raw) ? { ok: true, message: '', value: raw } : { ok: false, message: 'Дата не существует или записана иначе. Нужно 2027-01-31: год-месяц-день.', value: raw };
    if (f === 'phone') {
      var p = str(raw).replace(/\D/g, '');
      var okPhone = (p.length === 11 && (p.charAt(0) === '7' || p.charAt(0) === '8')) || (p.length === 10 && p.charAt(0) === '9');
      return okPhone ? { ok: true, message: '', value: p } : { ok: false, message: 'Телефон: 11 цифр с 7 или 8 в начале либо 10 цифр с 9 (мобильный).', value: raw };
    }
    if (f === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(raw) ? { ok: true, message: '', value: raw } : { ok: false, message: 'Почта должна быть вида name@example.ru.', value: raw };
    if (f === 'money') {
      var n = Number(raw.replace(/\s/g, '').replace(',', '.'));
      return isFinite(n) && n > 0 ? { ok: true, message: '', value: String(n) } : { ok: false, message: 'Сумма — число больше нуля, например 80 000.', value: raw };
    }
    return { ok: true, message: '', value: raw };
  }
  /** Подпись формата для карточки шага: «ИНН — 10 или 12 цифр». */
  function formatLabel(format) {
    var f = FORMATS[format] ? format : 'text';
    return FORMATS[f].label + ' — ' + FORMATS[f].hint;
  }
  function roundMinutes(m) { return Math.round(Number(m) || 0); }

  /** Дерево курса: разделы → подразделы → шаги. Приводит плоский список к дереву. */
  function buildTree(steps) {
    var out = [], bySection = {};
    (steps || []).forEach(function (s) {
      if (!s || !s.id) return;
      var sec = str(s.section || 'Курс');
      if (!bySection[sec]) { bySection[sec] = { title: sec, items: [], minutes: 0 }; out.push(bySection[sec]); }
      bySection[sec].items.push(s);
      bySection[sec].minutes += Number(s.minutes) || 0;
    });
    return out;
  }

  /** Сколько минут и шагов в выбранном наборе. */
  function estimate(steps) {
    var m = 0, n = 0;
    (steps || []).forEach(function (s) { m += Number(s && s.minutes) || 0; n++; });
    return { minutes: m, steps: n };
  }

  /** Все шаги курса по id (для прогресса и продолжения с места). */
  function index(steps) {
    var m = {};
    (steps || []).forEach(function (s) { if (s && s.id) m[s.id] = s; });
    return m;
  }

  /** Следующий непройденный шаг — чтобы «продолжить с места». */
  function nextUnfinished(steps, done) {
    var d = done || {};
    for (var i = 0; i < (steps || []).length; i++) if (!d[steps[i].id]) return i;
    return 0;
  }

  /** Процент прохождения набора. */
  function progress(steps, done) {
    var d = done || {}, n = 0, ok = 0;
    (steps || []).forEach(function (s) { n++; if (d[s.id]) ok++; });
    return { done: ok, total: n, percent: n ? Math.round((ok / n) * 100) : 0 };
  }

  /** Полный курс: все шаги в порядке разделов. */
  function fullCourse(steps) { return (steps || []).slice(); }

  /** Раздел целиком по названию. */
  function sectionSteps(steps, title) {
    return (steps || []).filter(function (s) { return str(s.section) === str(title); });
  }

  /** Сколько времени осталось: сумма минут оставшихся шагов. */
  function remaining(steps, fromIndex) {
    var m = 0;
    for (var i = Math.max(0, fromIndex || 0); i < (steps || []).length; i++) m += Number(steps[i].minutes) || 0;
    return m;
  }

  /** Подпись «шаг 12 из 140 · ≈ 18 мин осталось». */
  function stepLabel(i, steps) {
    var total = (steps || []).length;
    var left = roundMinutes(remaining(steps, i));
    return 'Шаг ' + (i + 1) + ' из ' + total + (left ? ' · ≈ ' + left + ' мин осталось' : '');
  }

  /** Прямоугольник подсветки: элемент может быть вне экрана — тогда прокручиваем. */
  function targetRect(el, pad) {
    if (!el || !el.getBoundingClientRect) return null;
    var r = el.getBoundingClientRect();
    if (!r || (!r.width && !r.height)) return null;
    pad = pad == null ? 6 : pad;
    return { top: Math.max(0, r.top - pad), left: Math.max(0, r.left - pad), right: r.right + pad, bottom: r.bottom + pad,
      width: r.width + pad * 2, height: r.height + pad * 2 };
  }

  /** Куда поставить карточку шага.
   *  Главное правило (TUT-2, просьба владельца 15.12.2026): карточка НЕ перекрывает подсвеченный элемент.
   *  Пробуем по очереди: под ним, над ним, справа, слева, затем углы экрана. Первое место без пересечения
   *  и выигрывает; если экран целиком занят подсветкой — берём место с наименьшим перекрытием,
   *  карточка при этом прокручивается внутри себя (max-height), чтобы не вылезти за экран.
   *  cardH — настоящая высота карточки после отрисовки (необязательно). */
  function cardPlacement(rect, vw, vh, cardH) {
    var cardW = Math.min(420, Math.max(280, vw - 32));
    var h = Math.max(120, Math.min(Number(cardH) || 240, vh - 32));
    var gap = 16, m = 16;
    var clampLeft = function (x) { return Math.max(m, Math.min(Math.round(x), Math.max(m, vw - cardW - m))); };
    var clampTop = function (y) { return Math.max(m, Math.min(Math.round(y), Math.max(m, vh - h - m))); };
    if (!rect) {
      return { left: Math.round((vw - cardW) / 2), top: Math.round((vh - h) / 2), width: cardW, height: h };
    }
    var spots = [
      { left: clampLeft(rect.left), top: rect.bottom + gap },
      { left: clampLeft(rect.left), top: rect.top - gap - h },
      { left: rect.right + gap, top: clampTop(rect.top) },
      { left: rect.left - gap - cardW, top: clampTop(rect.top) },
      { left: m, top: m },
      { left: vw - cardW - m, top: m },
      { left: m, top: vh - h - m },
      { left: vw - cardW - m, top: vh - h - m }
    ];
    function overlap(s) {
      var l = clampLeft(s.left), t = clampTop(s.top);
      var ox = Math.min(l + cardW, rect.right) - Math.max(l, rect.left);
      var oy = Math.min(t + h, rect.bottom) - Math.max(t, rect.top);
      return ox > 0 && oy > 0 ? ox * oy : 0;
    }
    var best = null, worst = Infinity;
    for (var i = 0; i < spots.length; i++) {
      var l = clampLeft(spots[i].left), t = clampTop(spots[i].top);
      var a = overlap(spots[i]);
      if (a === 0) return { left: l, top: t, width: cardW, height: h };
      if (a < worst) { worst = a; best = { left: l, top: t, width: cardW, height: h }; }
    }
    return best;
  }

  /** Пересекаются ли карточка шага и подсветка (для проверок и для окна). */
  function overlaps(rect, card) {
    if (!rect || !card) return false;
    var ox = Math.min(card.left + card.width, rect.right) - Math.max(card.left, rect.left);
    var oy = Math.min(card.top + (card.height || 240), rect.bottom) - Math.max(card.top, rect.top);
    return ox > 0 && oy > 0;
  }

  /** Текст подсказки, если элемента на экране нет. */
  function missingText(step) {
    return 'Этот шаг относится к разделу, которого сейчас нет на экране' +
      (step && step.view ? ' («' + step.view + '»)' : '') + '. Нажмите «Дальше» — обучение продолжится.';
  }

  /** Ограничение профиля: директор не видит шагов про правку. */
  function allowedFor(step, profile) {
    if (!step) return false;
    if (!step.profile) return true;
    return String(step.profile).split(',').indexOf(str(profile)) >= 0;
  }

  return {
    str: str,
    formats: FORMATS, validateFill: validateFill, formatLabel: formatLabel, roundMinutes: roundMinutes,
    buildTree: buildTree, estimate: estimate, index: index, nextUnfinished: nextUnfinished, progress: progress,
    fullCourse: fullCourse, sectionSteps: sectionSteps, remaining: remaining, stepLabel: stepLabel,
    targetRect: targetRect, cardPlacement: cardPlacement, overlaps: overlaps, missingText: missingText, allowedFor: allowedFor
  };
});
