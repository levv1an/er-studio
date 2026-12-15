/* =====================================================================
   ER-Studio — ядро: утилиты, модель, проверки, пояснение
   Работает и в браузере, и в Node (для автотестов).
   ===================================================================== */
(function (global) {
    'use strict';

    var ER = (global.ER = global.ER || {});

    /* Автор работы: подпись выводится в интерфейсе, экспорте и пояснении. */
    var AUTHOR = {
        name: 'Бобров Н.С.',
        group: 'ИСП9-31',
        full: 'студент группы ИСП9-31 Бобров Н.С.'
    };
    ER.author = AUTHOR;

    /* ---------------------------- Транслитерация ---------------------------- */
    var TRANSLIT = {
        'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'e',
        'ж': 'zh', 'з': 'z', 'и': 'i', 'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm',
        'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u',
        'ф': 'f', 'х': 'h', 'ц': 'c', 'ч': 'ch', 'ш': 'sh', 'щ': 'sch',
        'ъ': '', 'ы': 'y', 'ь': '', 'э': 'e', 'ю': 'yu', 'я': 'ya'
    };

    function translit(s) {
        var out = '';
        s = String(s == null ? '' : s).toLowerCase();
        for (var i = 0; i < s.length; i++) {
            var ch = s.charAt(i);
            out += Object.prototype.hasOwnProperty.call(TRANSLIT, ch) ? TRANSLIT[ch] : ch;
        }
        return out;
    }

    function snake(s) {
        var t = translit(s).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
        return t || 'field';
    }

    /* Английские технические имена для типовых реквизитов: так SQL-скрипт
       получается читаемым, а не «naimenovanie_kol_vo». */
    var TECH = {
        'код': 'id',
        'номер': 'number',
        'наименование': 'name',
        'название': 'name',
        'фио': 'full_name',
        'инн': 'inn',
        'кпп': 'kpp',
        'адрес': 'address',
        'телефон': 'phone',
        'артикул': 'sku',
        'кол-во': 'quantity',
        'количество': 'quantity',
        'цена': 'price',
        'стоимость': 'amount',
        'скидка': 'discount_percent',
        'норма времени': 'time_norm',
        'дата заказа': 'order_date',
        'дата запуска': 'start_date',
        'дата установки': 'set_date',
        'дата отгрузки': 'shipment_date',
        'дата договора': 'contract_date',
        'дата': 'date',
        'тип контрагента': 'counterparty_type_id',
        'вид номенклатуры': 'nomenclature_kind_id',
        'единица измерения': 'unit_of_measure_id',
        'спецификация': 'specification_id',
        'заказ на производство': 'production_order_id',
        'заказ покупателя': 'customer_order_id',
        'заказ поставщику': 'purchase_order_id',
        'номенклатура': 'nomenclature_id',
        'продукция': 'nomenclature_id',
        'изделие': 'nomenclature_id',
        'материал / операция': 'nomenclature_id',
        'контрагент': 'counterparty_id',
        'заказчик': 'counterparty_id',
        'поставщик': 'counterparty_id',
        'изготовитель': 'counterparty_id',
        'исполнитель': 'employee_id',
        'подразделение': 'department_id',
        'склад': 'warehouse_id'
    };

    function techFor(name) {
        var key = String(name == null ? '' : name).toLowerCase().replace(/ё/g, 'е')
            .replace(/\s+/g, ' ').trim();
        return TECH[key] || snake(name);
    }

    /* ------------------------------ Нормализация ----------------------------- */
    function norm(s) {
        return String(s == null ? '' : s)
            .toLowerCase()
            .replace(/ё/g, 'е')
            .replace(/[«»"'`]/g, '')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function label(s) {
        return norm(s).replace(/[.;:]+$/, '').replace(/\s+/g, ' ').trim();
    }

    function capitalize(s) {
        s = String(s || '');
        return s.charAt(0).toUpperCase() + s.slice(1);
    }

    function rid(prefix) {
        return (prefix || 'id') + '_' + Math.random().toString(36).slice(2, 9);
    }

    /* --------------------------------- Модель -------------------------------- */
    function createModel(meta) {
        return { meta: meta || {}, entities: [], sources: [] };
    }

    function findEntity(model, key) {
        for (var i = 0; i < model.entities.length; i++) {
            if (model.entities[i].key === key) return model.entities[i];
        }
        return null;
    }

    function addEntity(model, spec) {
        var exist = findEntity(model, spec.key);
        if (exist) {
            if (spec.note && !exist.note) exist.note = spec.note;
            return exist;
        }
        var e = {
            id: spec.key,
            key: spec.key,
            name: spec.name,
            tech: spec.tech || snake(spec.name),
            note: spec.note || '',
            origin: spec.origin || 'auto',
            attrs: []
        };
        model.entities.push(e);
        return e;
    }

    function findAttr(entity, name) {
        var n = label(name);
        for (var i = 0; i < entity.attrs.length; i++) {
            if (label(entity.attrs[i].name) === n) return entity.attrs[i];
        }
        return null;
    }

    function addAttr(entity, spec) {
        var exist = findAttr(entity, spec.name);
        if (exist) {
            if (spec.pk) exist.pk = true;
            if (spec.fk && !exist.fk) exist.fk = spec.fk;
            if (spec.role && !exist.role) exist.role = spec.role;
            if (spec.unique) exist.unique = true;
            if (spec.tech && !exist.techManual) exist.tech = spec.tech;
            return exist;
        }
        var a = {
            name: String(spec.name).trim(),
            tech: spec.tech || '',
            pk: !!spec.pk,
            fk: spec.fk || null,
            unique: !!spec.unique,
            role: spec.role || '',
            note: spec.note || ''
        };
        if (!a.tech) a.tech = a.pk ? entity.tech + '_id' : (a.fk ? snake(a.fk) + '_id' : techFor(a.name));
        entity.attrs.push(a);
        return a;
    }

    /* ------------------------------ Связи (FK) ------------------------------ */
    function relations(model) {
        var byKey = {};
        model.entities.forEach(function (e) { byKey[e.key] = e; });
        var out = [];
        model.entities.forEach(function (child) {
            child.attrs.forEach(function (a) {
                if (!a.fk) return;
                var parent = byKey[a.fk];
                if (!parent) return;
                out.push({
                    id: child.key + '->' + parent.key + ':' + a.name,
                    parent: parent.key,
                    child: child.key,
                    attr: a.name,
                    card: a.unique ? '1:1' : '1:N',
                    parentName: parent.name,
                    childName: child.name
                });
            });
        });
        return out;
    }

    /* ------------------------------ Проверки -------------------------------- */
    function validate(model) {
        var problems = [];
        var seen = {};
        model.entities.forEach(function (e) {
            var nm = norm(e.name);
            if (seen[nm]) problems.push({ level: 'error', text: 'Дублируется имя сущности «' + e.name + '»' });
            seen[nm] = true;

            var pks = e.attrs.filter(function (a) { return a.pk; });
            if (!pks.length) problems.push({ level: 'error', text: '«' + e.name + '»: нет первичного ключа' });
            if (pks.length > 1) problems.push({ level: 'warn', text: '«' + e.name + '»: составной первичный ключ, лучше ввести суррогатный' });
            if (!e.attrs.length) problems.push({ level: 'warn', text: '«' + e.name + '»: нет атрибутов' });
        });

        model.entities.forEach(function (e) {
            var usedTech = {};
            e.attrs.forEach(function (a) {
                if (a.tech && usedTech[a.tech]) {
                    problems.push({ level: 'warn', text: '«' + e.name + '»: повторяется техническое имя ' + a.tech });
                }
                usedTech[a.tech] = true;
                if (a.fk && !findEntity(model, a.fk)) {
                    problems.push({ level: 'error', text: '«' + e.name + '.‘' + a.name + '»: внешний ключ ссылается на отсутствующую сущность ' + a.fk });
                }
            });
        });

        if (model.entities.length && !problems.some(function (p) { return p.level === 'error'; })) {
            problems.push({ level: 'ok', text: 'Структура согласована: у каждой сущности есть PK, все FK указывают на существующие таблицы.' });
        }
        return problems;
    }

    /* --------------------------- Пояснение (3НФ) ---------------------------- */
    function describe(model) {
        var lines = [];
        var rels = relations(model);
        var counts = { pk: 0, fk: 0 };

        lines.push('# ER-диаграмма: ' +
            String(model.meta.title || 'информационная система').replace(/^ER-диаграмма:\s*/i, ''));
        lines.push('');
        lines.push('Автор: ' + ER.author.full);
        lines.push('');
        lines.push('Сущностей: ' + model.entities.length + ', связей: ' + rels.length + '.');
        if (model.meta.sources && model.meta.sources.length) {
            lines.push('');
            lines.push('Исходные документы: ' + model.meta.sources.join(', ') + '.');
        }
        lines.push('');
        lines.push('## Сущности и ключи');
        lines.push('');
        model.entities.forEach(function (e) {
            var pk = e.attrs.filter(function (a) { return a.pk; });
            var fk = e.attrs.filter(function (a) { return a.fk; });
            counts.pk += pk.length;
            counts.fk += fk.length;
            lines.push('**' + e.name + '** (`' + e.tech + '`)');
            lines.push('- Первичный ключ: ' + (pk.length
                ? pk.map(function (a) { return a.name + ' (`' + a.tech + '`)'; }).join(', ')
                : '—'));
            if (fk.length) {
                lines.push('- Внешние ключи: ' + fk.map(function (a) {
                    var t = findEntity(model, a.fk);
                    var tp = t ? t.attrs.filter(function (x) { return x.pk; })[0] : null;
                    return a.name + ' (`' + a.tech + '`) → ' + (t ? t.name + ' (`' + (tp ? tp.tech : t.tech + '_id') + '`)' : a.fk);
                }).join('; '));
            }
            lines.push('- Атрибуты: ' + e.attrs.filter(function (a) { return !a.pk && !a.fk; }).map(function (a) {
                return a.name + ' (`' + a.tech + '`)';
            }).join(', '));
            lines.push('');
        });

        var withSrc = model.entities.filter(function (e) { return e.src && e.src.length; });
        if (withSrc.length) {
            lines.push('## Соответствие исходным документам');
            lines.push('');
            lines.push('| Таблица | Документ | Строки / примечание |');
            lines.push('| --- | --- | --- |');
            withSrc.forEach(function (e) {
                e.src.forEach(function (s) {
                    lines.push('| ' + e.name + ' | ' + s.file + ' | ' + (s.detail || '—') + ' |');
                });
            });
            lines.push('');
        }

        lines.push('## Обоснование третьей нормальной формы');
        lines.push('');
        var itemTables = model.entities.filter(function (e) { return /_item$/.test(e.tech); })
            .map(function (e) { return '`' + e.tech + '`'; });
        lines.push('1. **1НФ.** Все атрибуты атомарны, повторяющиеся группы вынесены в отдельные');
        lines.push('   таблицы позиций (' + (itemTables.length ? itemTables.join(', ') : 'строки документов') + '),');
        lines.push('   поэтому в одной ячейке всегда одно значение.');
        lines.push('2. **2НФ.** В таблицах позиций первичный ключ суррогатный (`*_id`),');
        lines.push('   а зависимость от «родительского» документа выражена внешним ключом.');
        lines.push('   Не ключевых атрибутов, зависящих только от части ключа, нет.');
        lines.push('3. **3НФ.** Устранены транзитивные зависимости:');
        lines.push('   - реквизиты контрагента (наименование, ИНН, адрес, телефон) хранятся один раз');
        lines.push('     в `counterparty`, а не повторяются в заказах;');
        lines.push('   - вид номенклатуры и единица измерения вынесены в `nomenclature_kind`');
        lines.push('     и `unit_of_measure`;');
        lines.push('   - цена хранится в `price` с датой установки, а в позиции заказа фиксируется');
        lines.push('     фактическая цена продажи — это факт документа, а не дубль справочника;');
        lines.push('   - состав изделия хранится в `specification_item`, а заказ ссылается');
        lines.push('     на спецификацию, а не копирует её строки.');
        lines.push('');
        lines.push('## Ссылочная целостность');
        lines.push('');
        lines.push('Каждый внешний ключ объявлен ограничением `FOREIGN KEY` и ссылается на');
        lines.push('первичный ключ родительской таблицы. Удаление строки-родителя ограничено');
        lines.push('(`ON DELETE NO ACTION`), для строк-потомков допускается каскадное удаление');
        lines.push('(`ON DELETE CASCADE`) только там, где позиция не имеет смысла без документа.');
        lines.push('');
        lines.push('## Соглашения об именовании');
        lines.push('');
        lines.push('- таблицы — `snake_case`, единственное число (`customer_order`);');
        lines.push('- первичный ключ — `<сущность>_id` (`customer_order_id`);');
        lines.push('- внешний ключ — `<ссылочная_сущность>_id` (`counterparty_id`);');
        lines.push('- ограничения — `pk_`, `fk_`, `uq_`, `ck_` + таблица + сущность.');
        lines.push('');
        return lines.join('\n');
    }

    ER.util = {
        translit: translit,
        snake: snake,
        techFor: techFor,
        norm: norm,
        label: label,
        capitalize: capitalize,
        rid: rid
    };

    ER.model = {
        create: createModel,
        addEntity: addEntity,
        findEntity: findEntity,
        addAttr: addAttr,
        findAttr: findAttr,
        relations: relations,
        validate: validate,
        describe: describe
    };
})(typeof globalThis !== 'undefined' ? globalThis : this);
