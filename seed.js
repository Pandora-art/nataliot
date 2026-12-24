/* НаталиОТ — демонстрационное предприятие «Медный ручей».
   Все люди и документы вымышленные. Даты считаются от дня открытия демо. */
(function (root) {
  'use strict';

  var M = root.NModel || (typeof require === 'function' ? require('./model.js') : null);
  if (!M) throw new Error('Сначала загрузите model.js');

  var COMPANY = {
    name: 'ООО «Медный ручей»',
    site: 'Производственная площадка «Северная»',
    userName: 'Наталья',
    userRole: 'моя госпожа',
    userZodiac: 'Дева',
    birthday: '20 сентября'
  };

  /* Нормы и периодичность в демо упрощены. В рабочей версии они должны
     проверяться по действующим НПА и редактироваться моей госпожой. */
  var POSITIONS = [
    {
      id: 'svarshik', title: 'Сварщик на полуавтомате', unit: 'Сборочный цех',
      program: 'Б', medicalMonths: 12, trainingMonths: 36, briefingMonths: 6,
      conditionsClass: '3.1', factors: 'Шум, сварочный аэрозоль, тепловое излучение',
      guarantees: 'Дополнительный отпуск — 7 календарных дней; молоко — 0,5 л за смену',
      ppe: [
        { title: 'Костюм сварщика', months: 12, norm: 'ЕТН, п. 21' },
        { title: 'Щиток сварочный', months: 24, norm: 'ЕТН, п. 22' },
        { title: 'Перчатки сварщика', months: 3, norm: 'ЕТН, п. 23' },
        { title: 'Респиратор', months: 12, norm: 'ЕТН, п. 44' }
      ]
    },
    {
      id: 'litejshchik', title: 'Литейщик', unit: 'Литейный цех',
      program: 'Б', medicalMonths: 12, trainingMonths: 36, briefingMonths: 6,
      conditionsClass: '3.2', factors: 'Пыль, шум, нагревающий микроклимат',
      guarantees: 'Дополнительный отпуск — 14 календарных дней; молоко — 0,5 л за смену',
      ppe: [
        { title: 'Костюм защитный', months: 12, norm: 'ЕТН, п. 12' },
        { title: 'Респиратор', months: 12, norm: 'ЕТН, п. 44' },
        { title: 'Перчатки защитные', months: 3, norm: 'ЕТН, п. 33' },
        { title: 'Ботинки защитные', months: 12, norm: 'ЕТН, п. 61' }
      ]
    },
    {
      id: 'tokar', title: 'Токарь', unit: 'Механический цех',
      program: 'Б', medicalMonths: 12, trainingMonths: 36, briefingMonths: 6,
      conditionsClass: '3.1', factors: 'Шум, локальная вибрация, СОЖ',
      guarantees: 'Дополнительный отпуск — 7 календарных дней; молоко — 0,5 л за смену',
      ppe: [
        { title: 'Очки защитные', months: 24, norm: 'ЕТН, п. 51' },
        { title: 'Перчатки защитные', months: 3, norm: 'ЕТН, п. 33' },
        { title: 'Костюм для защиты от загрязнений', months: 12, norm: 'ЕТН, п. 11' }
      ]
    },
    {
      id: 'frez', title: 'Фрезеровщик', unit: 'Механический цех',
      program: 'Б', medicalMonths: 12, trainingMonths: 36, briefingMonths: 6,
      conditionsClass: '3.1', factors: 'Шум, локальная вибрация, СОЖ',
      guarantees: 'Дополнительный отпуск — 7 календарных дней; молоко — 0,5 л за смену',
      ppe: [
        { title: 'Очки защитные', months: 24, norm: 'ЕТН, п. 51' },
        { title: 'Перчатки защитные', months: 3, norm: 'ЕТН, п. 33' },
        { title: 'Костюм для защиты от загрязнений', months: 12, norm: 'ЕТН, п. 11' }
      ]
    },
    {
      id: 'slesar', title: 'Слесарь-ремонтник', unit: 'Ремонтная служба',
      program: 'Б', medicalMonths: 12, trainingMonths: 36, briefingMonths: 6,
      conditionsClass: '3.1', factors: 'Шум, локальная вибрация',
      guarantees: 'Дополнительный отпуск — 7 календарных дней; молоко — 0,5 л за смену',
      ppe: [
        { title: 'Костюм рабочий', months: 12, norm: 'ЕТН, п. 11' },
        { title: 'Ботинки защитные', months: 12, norm: 'ЕТН, п. 61' },
        { title: 'Перчатки защитные', months: 3, norm: 'ЕТН, п. 33' },
        { title: 'Очки защитные', months: 24, norm: 'ЕТН, п. 51' }
      ]
    },
    {
      id: 'elektromont', title: 'Электромонтёр', unit: 'Ремонтная служба',
      program: 'Б', medicalMonths: 12, trainingMonths: 36, briefingMonths: 6,
      conditionsClass: '3.1', factors: 'Электрический ток, шум',
      guarantees: 'Дополнительный отпуск — 7 календарных дней',
      ppe: [
        { title: 'Костюм для защиты от электрической дуги', months: 12, norm: 'ЕТН, п. 18' },
        { title: 'Перчатки диэлектрические', months: 6, norm: 'ЕТН, п. 36' },
        { title: 'Каска защитная', months: 24, norm: 'ЕТН, п. 5' },
        { title: 'Ботинки защитные', months: 12, norm: 'ЕТН, п. 61' }
      ]
    },
    {
      id: 'machinist', title: 'Машинист крана', unit: 'Сборочный цех',
      program: 'Б', medicalMonths: 12, trainingMonths: 36, briefingMonths: 6,
      conditionsClass: '3.1', factors: 'Шум, работа на высоте',
      guarantees: 'Дополнительный отпуск — 7 календарных дней',
      ppe: [
        { title: 'Каска защитная', months: 24, norm: 'ЕТН, п. 5' },
        { title: 'Костюм рабочий', months: 12, norm: 'ЕТН, п. 11' },
        { title: 'Перчатки защитные', months: 3, norm: 'ЕТН, п. 33' }
      ]
    },
    {
      id: 'master_lit', title: 'Мастер участка', unit: 'Литейный цех',
      program: 'А', medicalMonths: 24, trainingMonths: 36, briefingMonths: 6,
      conditionsClass: '2', factors: 'Производственные факторы участка',
      guarantees: 'Класс условий труда допустимый — дополнительных гарантий нет',
      ppe: [
        { title: 'Каска защитная', months: 24, norm: 'ЕТН, п. 5' },
        { title: 'Халат защитный', months: 12, norm: 'ЕТН, п. 10' },
        { title: 'Ботинки защитные', months: 12, norm: 'ЕТН, п. 61' }
      ]
    },
    {
      id: 'master_sb', title: 'Мастер участка', unit: 'Сборочный цех',
      program: 'А', medicalMonths: 24, trainingMonths: 36, briefingMonths: 6,
      conditionsClass: '3.1', factors: 'Шум, сварочный аэрозоль',
      guarantees: 'Дополнительный отпуск — 7 календарных дней; молоко — 0,5 л за смену',
      ppe: [
        { title: 'Каска защитная', months: 24, norm: 'ЕТН, п. 5' },
        { title: 'Халат защитный', months: 12, norm: 'ЕТН, п. 10' },
        { title: 'Ботинки защитные', months: 12, norm: 'ЕТН, п. 61' }
      ]
    },
    {
      id: 'specialist_ot', title: 'моя госпожа', unit: 'Служба охраны труда',
      program: 'А', medicalMonths: 24, trainingMonths: 36, briefingMonths: 6,
      conditionsClass: '2', factors: 'Работа с ПК, выходы в производственные цеха',
      guarantees: 'Класс условий труда допустимый — дополнительных гарантий нет',
      ppe: [
        { title: 'Каска защитная', months: 24, norm: 'ЕТН, п. 5' },
        { title: 'Халат защитный', months: 12, norm: 'ЕТН, п. 10' },
        { title: 'Ботинки защитные', months: 12, norm: 'ЕТН, п. 61' }
      ]
    },
    {
      id: 'kladovshchik', title: 'Кладовщик', unit: 'Управление',
      program: 'А', medicalMonths: 24, trainingMonths: 36, briefingMonths: 6,
      conditionsClass: '2', factors: 'Подъём и перемещение грузов',
      guarantees: 'Класс условий труда допустимый — дополнительных гарантий нет',
      ppe: [
        { title: 'Халат защитный', months: 12, norm: 'ЕТН, п. 10' },
        { title: 'Перчатки защитные', months: 3, norm: 'ЕТН, п. 33' }
      ]
    },
    {
      id: 'technolog', title: 'Технолог', unit: 'Управление',
      program: 'А', medicalMonths: 24, trainingMonths: 36, briefingMonths: 6,
      conditionsClass: '2', factors: 'Работа с ПК, выходы в цеха',
      guarantees: 'Класс условий труда допустимый — дополнительных гарантий нет',
      ppe: [
        { title: 'Каска защитная', months: 24, norm: 'ЕТН, п. 5' },
        { title: 'Халат защитный', months: 12, norm: 'ЕТН, п. 10' }
      ]
    },
    {
      id: 'cnc', title: 'Оператор станков с ЧПУ', unit: 'Механический цех',
      program: 'Б', medicalMonths: 12, trainingMonths: 36, briefingMonths: 6,
      conditionsClass: '3.1', factors: 'Шум, локальная вибрация, СОЖ',
      guarantees: 'Дополнительный отпуск — 7 календарных дней; молоко — 0,5 л за смену',
      ppe: [
        { title: 'Костюм рабочий', months: 12, norm: 'ЕТН, п. 11' },
        { title: 'Очки защитные', months: 24, norm: 'ЕТН, п. 51' },
        { title: 'Перчатки защитные', months: 3, norm: 'ЕТН, п. 33' }
      ]
    },
    {
      id: 'slesar_sb', title: 'Слесарь-сборщик', unit: 'Сборочный цех',
      program: 'Б', medicalMonths: 12, trainingMonths: 36, briefingMonths: 6,
      conditionsClass: '3.1', factors: 'Шум, локальная вибрация',
      guarantees: 'Дополнительный отпуск — 7 календарных дней; молоко — 0,5 л за смену',
      ppe: [
        { title: 'Костюм рабочий', months: 12, norm: 'ЕТН, п. 11' },
        { title: 'Перчатки защитные', months: 3, norm: 'ЕТН, п. 33' },
        { title: 'Очки защитные', months: 24, norm: 'ЕТН, п. 51' }
      ]
    }
  ];

  function posIndex(id) {
    for (var i = 0; i < POSITIONS.length; i++) if (POSITIONS[i].id === id) return i;
    return 0;
  }

  /* [ФИО, должность]. Индекс 1 — новый работник без внесённых документов. */
  var PEOPLE = [
    ['Ковалёв Сергей Петрович', 'svarshik'],              // 0 — медосмотр просрочен
    ['Романов Артём Ильич', 'svarshik'],                  // 1 — новый, нет отметок
    ['Гаврилов Иван Сергеевич', 'svarshik'],
    ['Мельников Дмитрий Олегович', 'svarshik'],
    ['Шилов Андрей Павлович', 'svarshik'],
    ['Барсуков Николай Егорович', 'litejshchik'],
    ['Тихонов Владислав Игоревич', 'litejshchik'],
    ['Сафонов Пётр Алексеевич', 'litejshchik'],
    ['Кузьмин Роман Денисович', 'litejshchik'],
    ['Соколов Валерий Иванович', 'tokar'],
    ['Румянцев Олег Николаевич', 'tokar'],
    ['Белов Максим Сергеевич', 'tokar'],
    ['Крылов Антон Михайлович', 'tokar'],
    ['Абрамов Тимур Ринатович', 'frez'],
    ['Воробьёв Егор Владимирович', 'frez'],
    ['Горбунов Кирилл Александрович', 'frez'],
    ['Лазарев Константин Юрьевич', 'slesar'],
    ['Ершов Виктор Семёнович', 'slesar'],
    ['Дьяконов Павел Андреевич', 'slesar'],
    ['Марков Алексей Ильич', 'elektromont'],
    ['Петухов Григорий Савельевич', 'elektromont'],
    ['Гусев Сергей Валентинович', 'machinist'],
    ['Захаров Илья Романович', 'machinist'],
    ['Смирнов Андрей Викторович', 'master_lit'],
    ['Дорофеев Максим Леонидович', 'master_sb'],
    ['Верещагина Наталья Александровна', 'specialist_ot'],
    ['Громова Марина Сергеевна', 'kladovshchik'],
    ['Савельев Антон Борисович', 'technolog'],
    ['Родионов Евгений Олегович', 'cnc'],
    ['Киселёв Юрий Андреевич', 'cnc'],
    ['Симонова Дарья Павловна', 'slesar_sb'],
    ['Фомин Николай Егорович', 'slesar_sb']
  ];

  var MONTH_DAYS = 30.4375;

  function periodDays(months) { return Math.round(months * MONTH_DAYS); }

  /* Дата события, если срок должен наступить через targetDays от сегодня. */
  function completedToDue(months, targetDays, todayIso) {
    return M.addDays(todayIso, targetDays - periodDays(months));
  }

  function doc(prefix, i, date, place) {
    return { no: prefix + '-' + String(100 + i * 3) + '/26', issuedAt: date, place: place || '' };
  }

  function makeRecord(kind, title, periodMonths, completedAt, opts) {
    opts = opts || {};
    var validUntil = periodMonths > 0 ? M.addMonths(completedAt, periodMonths) : null;
    return {
      id: opts.id,
      kind: kind,
      title: title,
      periodMonths: periodMonths,
      completedAt: completedAt,
      validUntil: validUntil,
      dueAt: null,
      program: opts.program || null,
      norm: opts.norm || null,
      subtitle: opts.subtitle || null,
      blocking: opts.blocking !== false,
      document: opts.document || null,
      history: []
    };
  }

  function dueTargetForEmployee(i, kind, k, months) {
    if (kind === 'medical') {
      if (i === 0) return -12;
      if (i % 9 === 0) return -(3 + (i % 5));
      if (i % 8 === 0) return 3 + (i % 4);
      return 30 + ((i * 37) % 300);
    }
    if (kind === 'training') {
      if (i % 11 === 0) return -(7 + (i % 4));
      if (i % 13 === 0) return 4 + (i % 3);
      return 60 + ((i * 53) % 930);
    }
    if (kind === 'briefing') {
      if (i % 10 === 0) return -(4 + (i % 4));
      if (i % 6 === 0) return 1 + (i % 4);
      return 18 + ((i * 13) % 130);
    }
    if (kind === 'ppe') {
      if ((i === 3 || i === 8 || i === 17) && k === 0) return -(2 + (i % 3));
      if ((i === 11 || i === 21) && k === 0) return 2 + (i % 4);
      var max = Math.max(18, periodDays(months || 12) - 10);
      return 8 + ((i * 17 + k * 29) % max);
    }
    return 60;
  }

  function buildDemo(todayIso) {
    todayIso = todayIso || M.todayISO();
    var employees = [];
    var workplaces = [];

    PEOPLE.forEach(function (row, i) {
      var fullName = row[0];
      var pos = POSITIONS[posIndex(row[1])];
      var id = 'E-' + String(i + 1).padStart(3, '0');
      var isNewbie = i === 1;
      var hireDate = isNewbie
        ? M.addDays(todayIso, -2)
        : M.addDays(todayIso, -(110 + ((i * 47) % 1100)));

      var records = [];

      if (isNewbie) {
        records = M.startRecords(id, pos, hireDate);
      } else {
        var mDue = dueTargetForEmployee(i, 'medical');
        var mDone = completedToDue(pos.medicalMonths, mDue, todayIso);
        records.push(makeRecord('medical', 'Периодический медосмотр', pos.medicalMonths, mDone, {
          id: 'R-' + id + '-med', subtitle: 'МСЧ «Северная»',
          document: doc('МО', i, mDone, 'МСЧ «Северная»')
        }));

        var tDue = dueTargetForEmployee(i, 'training');
        var tDone = completedToDue(pos.trainingMonths, tDue, todayIso);
        records.push(makeRecord('training', 'Обучение по программе ' + pos.program, pos.trainingMonths, tDone, {
          id: 'R-' + id + '-trn', program: pos.program, subtitle: 'Проверка знаний', 
          document: doc('ПР', i, tDone, i % 3 === 0 ? 'Учебный центр «Медь»' : 'Комиссия предприятия')
        }));

        var bDue = dueTargetForEmployee(i, 'briefing');
        var bDone = completedToDue(pos.briefingMonths, bDue, todayIso);
        records.push(makeRecord('briefing', 'Повторный инструктаж на рабочем месте', pos.briefingMonths, bDone, {
          id: 'R-' + id + '-brf', subtitle: 'Журнал инструктажей',
          document: doc('ЖИ', i, bDone, 'Комиссия предприятия')
        }));

        pos.ppe.forEach(function (p, k) {
          var pDue = dueTargetForEmployee(i, 'ppe', k, p.months);
          var pDone = completedToDue(p.months, pDue, todayIso);
          records.push(makeRecord('ppe', 'СИЗ: ' + p.title, p.months, pDone, {
            id: 'R-' + id + '-ppe-' + k, norm: p.norm, subtitle: p.norm,
            document: doc('Н', i + k * 31, pDone, 'Склад СИЗ')
          }));
        });
      }

      employees.push({
        id: id,
        fullName: fullName,
        positionId: pos.id,
        position: pos.title,
        unit: pos.unit,
        hireDate: hireDate,
        personnelNo: String(1200 + i * 7),
        records: records
      });
    });

    POSITIONS.forEach(function (pos, pi) {
      var staff = employees.filter(function (e) { return e.positionId === pos.id; });
      if (!staff.length) return;
      var wDue;
      if (pos.id === 'litejshchik') wDue = -9;
      else if (pos.id === 'svarshik') wDue = 6;
      else wDue = 210 + ((pi * 113) % 1250);
      var assessmentDate = completedToDue(60, wDue, todayIso);
      var assessmentDoc = {
        no: 'СОУТ-' + String(2024 + pi) + '-' + String(10 + pi),
        issuedAt: assessmentDate,
        place: 'Отчёт о проведении специальной оценки условий труда'
      };
      workplaces.push({
        id: 'W-' + String(pi + 1).padStart(2, '0'),
        positionId: pos.id,
        name: pos.title,
        unit: pos.unit,
        conditionsClass: pos.conditionsClass,
        factors: pos.factors,
        guarantees: pos.guarantees,
        assessmentDate: assessmentDate,
        validUntil: M.addMonths(assessmentDate, 60),
        document: assessmentDoc,
        history: []
      });
    });

    return {
      version: 2,
      seededAt: new Date().toISOString(),
      company: Object.assign({}, COMPANY),
      employees: employees,
      workplaces: workplaces,
      imports: [],
      permits: [],
      inspections: [],
      incidents: [],
      equipment: [],
      risks: [],
      log: [
        { at: new Date().toISOString(), text: 'Создано демо-предприятие: 32 работника и 14 рабочих мест.' },
        { at: new Date().toISOString(), text: 'Даты рассчитаны от текущего дня. Данные вымышленные.' }
      ]
    };
  }

  var API = { COMPANY: COMPANY, POSITIONS: POSITIONS, PEOPLE: PEOPLE, buildDemo: buildDemo };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.NSeed = API;
})(typeof window !== 'undefined' ? window : globalThis);
