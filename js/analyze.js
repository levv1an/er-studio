/* =====================================================================
   ER-Studio — сборка ER-модели из разобранных документов.
   Логика: тип документа -> набор сущностей (архетипы) + фактически
   найденные реквизиты и колонки. Незнакомые документы достраиваются
   по общему шаблону «документ + позиции», что и даёт 3НФ.
   ===================================================================== */
(function (global) {
    'use strict';

    var ER = (global.ER = global.ER || {});
    var U = ER.util, KB = ER.kb, M = ER.model;

    function baseName(file) {
        return String(file || '').replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '').replace(/\s*\/.*$/, '').replace(/_+/g, ' ').trim();
    }

    function cap(s) { return U.capitalize(String(s || '').trim()); }

    /* --------------------------- Классификация ------------------------------ */
    var KIND_NAMES = {
        production_order: 'заказ на производство',
        customer_order: 'заказ покупателя',
        specification: 'спецификация',
        price_list: 'прайс-лист',
        cost_calc: 'расчёт стоимости',
        purchase_order: 'заказ поставщику',
        shipment: 'накладная',
        contract: 'договор',
        directory: 'справочник JSON',
        generic: 'таблица'
    };

    function docHay(doc) {
        return (doc.file || '') + ' ' + (doc.title || '') + ' ' +
            (doc.sections || []).map(function (s) { return s.title; }).join(' ') + ' ' +
            (doc.text || '').slice(0, 400);
    }

    function docKindOf(doc) {
        /* Сначала имя файла и заголовок: в тексте расчёта встречается
           «Заказ на производство:», и это не должно превращать расчёт
           в производственный заказ. */
        var own = KB.docKind((doc.file || '') + ' ' + (doc.title || ''));
        return own || KB.docKind(docHay(doc));
    }

    function classify(doc) {
        if (doc.kind === 'directory') return { id: 'directory', name: KIND_NAMES.directory };
        var t = docKindOf(doc);
        return t ? { id: t.id, name: KIND_NAMES[t.id] || t.id } : { id: 'generic', name: KIND_NAMES.generic };
    }

    function buildModel(docs, options) {
        options = options || {};
        var model = M.create({ title: options.title || '', sources: [], notes: [] });

        docs.forEach(function (d) { if (d.file) model.meta.sources.push(d.file); });

        var notes = model.meta.notes;

        /* ---------------------- Происхождение данных -------------------------- */
        /* Для каждой таблицы запоминаем, из каких файлов и строк она собрана. */
        function mark(entity, doc, detail) {
            if (!entity || !doc) return;
            entity.src = entity.src || [];
            var rec = { file: doc.file || 'файл', detail: detail || '' };
            var dup = entity.src.some(function (s) {
                return s.file === rec.file && s.detail === rec.detail;
            });
            if (!dup) entity.src.push(rec);
        }

        /* Номера строк Excel: одиночные и подряд идущие диапазоны.
           [5, 32] -> «стр. 5, 32»; [3,4,5,6,7,22,23] -> «стр. 3–7, 22–23». */
        function rowsDetail(nums) {
            var uniq = [];
            (nums || []).forEach(function (n) {
                if (typeof n === 'number' && isFinite(n) && uniq.indexOf(n) < 0) uniq.push(n);
            });
            if (!uniq.length) return '';
            uniq.sort(function (a, b) { return a - b; });
            var parts = [];
            var start = uniq[0], prev = uniq[0];
            function flush() {
                parts.push(start === prev ? String(start) : start + '–' + prev);
            }
            for (var i = 1; i < uniq.length; i++) {
                var n = uniq[i];
                if (n === prev + 1) { prev = n; continue; }
                flush();
                start = prev = n;
            }
            flush();
            return 'стр. ' + parts.join(', ');
        }

        function fieldsDetail(doc) {
            if (!doc.fields || !doc.fields.length) return '';
            return rowsDetail(doc.fields.map(function (f) { return f.row; }));
        }

        function headerDetail(doc) {
            var d = fieldsDetail(doc);
            return 'шапка' + (d ? ', ' + d : '');
        }

        function sectionRange(s) {
            if (!s || typeof s.rowFrom !== 'number' || typeof s.rowTo !== 'number') return '';
            if (s.rowTo < s.rowFrom) return '';
            return s.rowFrom === s.rowTo ? String(s.rowFrom) : s.rowFrom + '–' + s.rowTo;
        }

        function sectionDetail(s) {
            if (!s) return '';
            var title = s.title ? '«' + s.title + '», ' : '';
            var r = sectionRange(s);
            if (!r) return title.replace(/,\s*$/, '');
            return title + (/^\d+$/.test(r) ? 'строка ' : 'строки ') + r;
        }

        /* Одинаковые по названию разделы (например, несколько рецептур в одном
           листе) собираем в одну запись: «Материалы», строки 8–12, 27–32, … */
        function markSections(entity, doc, sections, suffix) {
            if (!entity || !doc || !sections || !sections.length) return;
            var groups = [];
            sections.forEach(function (s) {
                var title = s.title || '';
                var g = null;
                for (var i = 0; i < groups.length; i++) {
                    if (groups[i].title === title) { g = groups[i]; break; }
                }
                if (!g) { g = { title: title, ranges: [] }; groups.push(g); }
                var r = sectionRange(s);
                if (r) g.ranges.push(r);
            });
            groups.forEach(function (g) {
                var prefix = g.title ? '«' + g.title + '», ' : '';
                var tail = suffix || '';
                var detail;
                if (g.ranges.length) {
                    var word = g.ranges.length === 1 && /^\d+$/.test(g.ranges[0]) ? 'строка ' : 'строки ';
                    detail = prefix + word + g.ranges.join(', ') + (tail ? ', ' + tail : '');
                } else {
                    detail = (prefix + tail).replace(/,\s*$/, '');
                }
                mark(entity, doc, detail || 'табличная часть');
            });
        }

        /* ------------------------- Работа с сущностями ------------------------ */
        function ensure(key) {
            var arch = KB.archetype(key);
            if (!arch) return null;
            var e = M.findEntity(model, key);
            if (e) return e;
            e = M.addEntity(model, { key: key, name: arch.name, tech: arch.tech, origin: 'archetype' });
            arch.attrs.forEach(function (a) {
                M.addAttr(e, a);
                if (a.fk) ensure(a.fk);
            });
            return e;
        }

        function ensureCustom(spec) {
            var e = M.findEntity(model, spec.key);
            if (e) return e;
            e = M.addEntity(model, spec);
            (spec.attrs || []).forEach(function (a) {
                M.addAttr(e, a);
                if (a.fk) ensure(a.fk);
            });
            return e;
        }

        function addField(entity, field, doc) {
            var name = cap(field.name);
            if (!name) return false;
            /* Вычисляемые и служебные значения в таблицах не хранятся. */
            if (/подпись|расшифровка|итого|^всего|^себестоимост|^стоимост|^сумма|^к оплате/i.test(name)) return false;
            var ref = KB.headerRef(name);
            if (ref) {
                var parent = ensure(ref);
                mark(parent, doc, 'поле «' + name + '»');
                M.addAttr(entity, { name: name, fk: ref });
                return true;
            }
            var role = KB.roleOf(name);
            if (role === 'date' || role === 'number') {
                M.addAttr(entity, { name: name, role: role });
                return true;
            }
            if (name.length > 45) return false;
            M.addAttr(entity, { name: name, role: role || 'note' });
            return true;
        }

        /* ------------------- Табличная часть → сущность позиций --------------- */
        function buildLineEntity(docEntity, section, parentKey, doc) {
            var key = parentKey + '_item';
            var parentName = docEntity.name;
            var e = M.findEntity(model, key);
            if (!e) {
                e = M.addEntity(model, {
                    key: key,
                    name: 'Позиция: ' + parentName.toLowerCase(),
                    tech: docEntity.tech + '_item',
                    origin: 'auto'
                });
                M.addAttr(e, { name: 'Код', pk: true });
                M.addAttr(e, { name: parentName, fk: docEntity.key });
            }
            mark(e, doc, sectionDetail(section));
            var roles = {};
            (section.columns || []).forEach(function (c) { if (c.role) roles[c.role] = true; });

            if (roles.name || roles.code) {
                mark(ensure('nomenclature'), doc, sectionDetail(section) + ', наименования');
                M.addAttr(e, { name: 'Номенклатура', fk: 'nomenclature' });
            }
            if (roles.qty) M.addAttr(e, { name: 'Кол-во', role: 'qty' });
            if (roles.price) M.addAttr(e, { name: 'Цена', role: 'price' });
            if (roles.discount) M.addAttr(e, { name: 'Скидка', role: 'discount' });
            if (roles.time_norm) M.addAttr(e, { name: 'Норма времени', role: 'time_norm' });
            return e;
        }

        /* ---------------------- Обработка документов XLSX --------------------- */
        function processDocument(doc) {
            var type = docKindOf(doc);

            if (!type) {
                processUnknown(doc);
                return;
            }

            type.acts.forEach(ensure);

            var mainEntity = null;
            switch (type.id) {
            case 'production_order':
                mainEntity = ensure('production_order');
                mark(mainEntity, doc, headerDetail(doc));
                doc.fields.forEach(function (f) { addField(mainEntity, f, doc); });
                var derived = [];
                (doc.sections || []).forEach(function (s) {
                    var slot = KB.sectionSlot(s.title, s);
                    if (slot === 'goods' || slot === 'product') {
                        var prodItem = ensure('production_order_item');
                        markSections(prodItem, doc, [s]);
                        markSections(ensure('nomenclature'), doc, [s], 'наименования');
                        ensure('specification');
                        M.addAttr(prodItem, { name: 'Спецификация', fk: 'specification' });
                    } else if (slot === 'material' || slot === 'operation') {
                        derived.push('«' + (s.title || 'табличная часть') + '»');
                    }
                });
                if (derived.length) {
                    notes.push('Табличные части ' + derived.join(' и ') + ' в заказе на производство не хранятся отдельно: потребность в материалах и маршрут операций выводятся из спецификации изделия.');
                }
                break;

            case 'customer_order':
                mainEntity = ensure('customer_order');
                mark(mainEntity, doc, headerDetail(doc));
                doc.fields.forEach(function (f) { addField(mainEntity, f, doc); });
                (doc.sections || []).forEach(function (s) {
                    if (KB.sectionSlot(s.title, s) === 'goods') {
                        var custItem = ensure('customer_order_item');
                        markSections(custItem, doc, [s]);
                        markSections(ensure('nomenclature'), doc, [s], 'наименования');
                        if ((s.columns || []).some(function (c) { return c.role === 'discount'; })) {
                            M.addAttr(custItem, { name: 'Скидка', role: 'discount' });
                        }
                        if ((s.columns || []).some(function (c) { return c.role === 'price'; })) {
                            M.addAttr(custItem, { name: 'Цена', role: 'price' });
                        }
                    }
                });
                notes.push('Сумма по позиции заказа не хранится: она вычисляется как Кол-во × Цена × (1 − Скидка/100) и не зависит от остальных атрибутов.');
                break;

            case 'specification':
                mainEntity = ensure('specification');
                var specRows = [];
                doc.fields.forEach(function (f) {
                    var nm = cap(f.name);
                    /* «Рецептура» / «Изделие» / «Продукция» в шапке — ссылка на
                       изделие, а не отдельный реквизит. */
                    if (/^(рецептура|изделие|продукция)$/i.test(nm)) {
                        M.addAttr(mainEntity, { name: 'Изделие', fk: 'nomenclature', role: 'name' });
                        specRows.push(f.row);
                        return;
                    }
                    /* «Выход, ед.» дублирует единицу измерения изделия из «Номенклатуры». */
                    if (/^выход/i.test(nm)) return;
                    if (addField(mainEntity, f, doc)) specRows.push(f.row);
                });
                var specHeader = rowsDetail(specRows);
                mark(mainEntity, doc, 'шапка' + (specHeader ? ', ' + specHeader : ''));

                var groups = [];
                (doc.sections || []).forEach(function (s) {
                    var slot = KB.sectionSlot(s.title, s);
                    if (slot !== 'composition' && slot !== 'material' && slot !== 'operation') return;
                    var gk = (s.title || '') + '|' + slot;
                    var g = null;
                    for (var i = 0; i < groups.length; i++) {
                        if (groups[i].key === gk) { g = groups[i]; break; }
                    }
                    if (!g) { g = { key: gk, sections: [] }; groups.push(g); }
                    g.sections.push(s);
                });
                groups.forEach(function (g) {
                    var item = ensure('specification_item');
                    markSections(item, doc, g.sections);
                    markSections(ensure('nomenclature'), doc, g.sections, 'наименования');
                    g.sections.forEach(function (s) {
                        if ((s.columns || []).some(function (c) { return c.role === 'time_norm'; })) {
                            M.addAttr(item, { name: 'Норма времени', role: 'time_norm' });
                        }
                    });
                });
                notes.push('Материалы и технологические операции хранятся в одной таблице «Состав спецификации»: различаются видом номенклатуры, норма времени заполняется только для операций.');
                break;

            case 'price_list':
                var priceEnt = ensure('price');
                var nomEnt = ensure('nomenclature');
                if ((doc.sections || []).length) {
                    markSections(priceEnt, doc, doc.sections);
                    markSections(nomEnt, doc, doc.sections, 'наименования');
                } else {
                    mark(priceEnt, doc, 'таблица цен');
                    mark(nomEnt, doc, 'наименования');
                }
                if (!(doc.sections || []).length) notes.push('Прайс-лист распознан как таблица цен: наименование + цена.');
                break;

            case 'cost_calc':
                ensure('specification');
                ensure('specification_item');
                notes.push('«' + baseName(doc.file) + '» — расчёт, а не хранимые данные: суммы материальных затрат и операций вычисляются из состава спецификации и цен.');
                break;

            case 'purchase_order':
            case 'shipment':
            case 'contract':
                mainEntity = ensure(type.acts[0]);
                mark(mainEntity, doc, headerDetail(doc));
                doc.fields.forEach(function (f) { addField(mainEntity, f, doc); });
                (doc.sections || []).forEach(function (s) {
                    if (KB.sectionSlot(s.title, s) === 'goods' || KB.sectionSlot(s.title, s) === 'items') {
                        buildLineEntity(mainEntity, s, type.acts[0], doc);
                    }
                });
                break;

            default:
                processUnknown(doc);
            }
        }

        /* ------------------------- Незнакомый документ ------------------------ */
        function processUnknown(doc) {
            var name = cap(baseName(doc.file));
            var isFlat = !doc.title && doc.sections && doc.sections.length === 1 &&
                !(doc.fields && doc.fields.length);

            if (isFlat) {
                processFlatTable(doc, name);
                return;
            }

            var key = 'doc_' + U.snake(name);
            var main = ensureCustom({ key: key, name: name, tech: U.snake(name), origin: 'auto' });
            mark(main, doc, headerDetail(doc) === 'шапка' ? 'документ' : headerDetail(doc));
            M.addAttr(main, { name: 'Код', pk: true });
            doc.fields.forEach(function (f) { addField(main, f, doc); });
            if (!M.findAttr(main, 'Номер')) M.addAttr(main, { name: 'Номер', role: 'number', unique: true });
            if (!M.findAttr(main, 'Дата заказа')) M.addAttr(main, { name: 'Дата заказа', role: 'date' });

            (doc.sections || []).forEach(function (s) {
                var roles = {};
                (s.columns || []).forEach(function (c) { if (c.role) roles[c.role] = true; });
                if (roles.qty || roles.price) {
                    buildLineEntity(main, s, key, doc);
                }
            });
        }

        /* --------------------- Плоская таблица (справочник/факт) -------------- */
        function processFlatTable(doc, name) {
            var s = doc.sections[0];
            var roles = [];
            (s.columns || []).forEach(function (c) { if (c.role) roles.push(c.role); });
            var key = 'flat_' + U.snake(name);

            if (roles.indexOf('name') >= 0 && roles.indexOf('price') >= 0 && roles.indexOf('qty') < 0) {
                /* прайс-лист */
                mark(ensure('price'), doc, sectionDetail(s));
                mark(ensure('nomenclature'), doc, sectionDetail(s) + ', наименования');
                notes.push('Таблица «' + name + '» интерпретирована как справочник цен на номенклатуру.');
                return;
            }

            var e = ensureCustom({ key: key, name: KB.singular(name), tech: U.snake(KB.singular(name)), origin: 'auto' });
            mark(e, doc, sectionDetail(s));
            M.addAttr(e, { name: 'Код', pk: true });
            (s.columns || []).forEach(function (c) {
                var label = c.label || ({
                    name: 'Наименование', code: 'Код', qty: 'Кол-во', price: 'Цена',
                    sum: 'Сумма', unit: 'Единица измерения', date: 'Дата', type: 'Тип',
                    discount: 'Скидка', time_norm: 'Норма времени'
                })[c.role] || '';
                if (!label) return;
                if (/^(сумма|итого)$/i.test(label)) return;
                if (c.role === 'name' || c.role === 'unit') {
                    M.addAttr(e, { name: label, role: c.role });
                } else if (c.role === 'price') {
                    ensure('nomenclature');
                    M.addAttr(e, { name: label, role: 'price' });
                } else {
                    M.addAttr(e, { name: label, role: c.role });
                }
            });
        }

        /* ----------------------------- JSON-справочник ------------------------ */
        function processDirectory(doc) {
            var fields = doc.jsonFields || [];
            var entityKey = doc.entityKey || '';
            var name = cap(baseName(doc.file));
            var target;

            if (entityKey) {
                target = ensure(entityKey);
            } else {
                var sing = cap(KB.singular(name));
                target = ensureCustom({
                    key: 'dir_' + U.snake(sing),
                    name: sing,
                    tech: U.snake(sing),
                    origin: 'auto'
                });
                M.addAttr(target, { name: 'Код', pk: true });
            }
            mark(target, doc, (doc.rowCount || 0) + ' записей');

            fields.forEach(function (f) {
                if (f.role === 'code') return;               /* суррогатный PK уже есть */
                if (f.role === 'type') {
                    /* Низкокардинальное поле -> отдельный справочник (3НФ) */
                    var lookupName = entityKey === 'counterparty' ? 'Тип контрагента' : cap(f.key);
                    var lookupKey = entityKey === 'counterparty' ? 'counterparty_type' : 'lookup_' + U.snake(f.key);
                    var lookup = entityKey === 'counterparty' ? ensure('counterparty_type') : ensureCustom({
                        key: lookupKey, name: lookupName, tech: U.snake(lookupName), origin: 'auto',
                        attrs: [{ name: 'Код', pk: true }, { name: 'Наименование', role: 'name', unique: true }]
                    });
                    mark(lookup, doc, 'поле «' + f.key + '»');
                    if (!M.findAttr(target, lookupName)) {
                        M.addAttr(target, { name: lookupName, fk: lookupKey });
                    }
                    return;
                }
                if (f.role === 'name') { M.addAttr(target, { name: 'Наименование', role: 'name' }); return; }
                if (f.role === 'inn') { M.addAttr(target, { name: 'ИНН', role: 'inn' }); return; }
                if (f.role === 'address') { M.addAttr(target, { name: 'Адрес', role: 'address' }); return; }
                if (f.role === 'phone') { M.addAttr(target, { name: 'Телефон', role: 'phone' }); return; }
                if (!f.role) M.addAttr(target, { name: cap(f.key), role: 'note' });
            });
        }

        /* ------------------------------- Проход ------------------------------ */
        docs.forEach(function (doc) {
            if (doc.kind === 'directory') processDirectory(doc);
            else processDocument(doc);
        });

        sortModel(model);
        model.meta.title = options.title || ('ER-диаграмма: ' + (docs.length ? docs.map(function (d) { return baseName(d.file); }).join(', ') : 'новая модель'));

        /* Одинаковые замечания не дублируем */
        var uniq = [];
        model.meta.notes.forEach(function (n) { if (uniq.indexOf(n) < 0) uniq.push(n); });
        model.meta.notes = uniq;

        /* Убираем сущности-«висяки» без атрибутов */
        model.entities = model.entities.filter(function (e) { return e.attrs.length > 0; });
        return model;
    }

    /* Порядок атрибутов: PK, внешние ключи, остальные (как в учебных примерах) */
    function sortModel(model) {
        model.entities.forEach(function (e) {
            e.attrs.sort(function (a, b) {
                var rank = function (x) { return x.pk ? 0 : (x.fk ? 1 : 2); };
                var d = rank(a) - rank(b);
                return d !== 0 ? d : 0;
            });
        });
    }

    ER.analyze = { buildModel: buildModel, classify: classify, KIND_NAMES: KIND_NAMES };
})(typeof globalThis !== 'undefined' ? globalThis : this);
