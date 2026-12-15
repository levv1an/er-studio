/* =====================================================================
   ER-Studio — база знаний предметной области.
   Здесь описаны типовые сущности и шаблоны документов, которые
   встречаются в учебных заданиях по проектированию БД
   (заказы, спецификации, цены, контрагенты, склад и т.п.).
   ===================================================================== */
(function (global) {
    'use strict';

    var ER = (global.ER = global.ER || {});
    var U = ER.util;

    /* ---------------------- Распознавание ролей колонок --------------------- */
    var ROLE_RULES = [
        ['rownum', /^№$|^п\/п$|^n$/],
        ['time_norm', /норм[а-яё]*\s*врем|врем[а-яё]*\s*норм|трудоемк/],
        ['discount', /скидк/],
        ['unit', /^(ед|ед\.|ед\.\s*изм|единиц)/],
        ['qty', /кол-?во|количеств/],
        ['price', /цена|стоимост|прайс/],
        ['sum', /^(сумм|итого|всего)|к\s*оплате|на\s*сумму/],
        ['code', /^(код|артикул|sku|штрихкод)/],
        ['number', /^номер|^no$/],
        ['date', /дата/],
        ['inn', /^инн|^кпп/],
        ['address', /^адрес|^юридическ/],
        ['phone', /^телефон|^тел\.|^контакт/],
        ['type', /^тип|^вид|^категор|^группа|^статус/],
        ['note', /примечан|коммент|описан/],
        ['name', /наименован|номенклатур|^название|^фио|^продукц|^издели|^товар|^услуг|^работ/]
    ];

    function roleOf(text) {
        var s = U.label(text);
        if (!s) return '';
        for (var i = 0; i < ROLE_RULES.length; i++) {
            if (ROLE_RULES[i][1].test(s)) return ROLE_RULES[i][0];
        }
        return '';
    }

    /* ------------------- Реквизиты шапки → ссылочные сущности ---------------- */
    var HEADER_REFS = [
        [/заказчик|покупатель|клиент/, 'counterparty'],
        [/поставщик|продавец/, 'counterparty'],
        [/изготовител|производител/, 'counterparty'],
        [/исполнител|менеджер|ответственн/, 'employee'],
        [/подразделен|отдел|цех|участок/, 'department'],
        [/склад/, 'warehouse']
    ];

    function headerRef(text) {
        var s = U.label(text);
        for (var i = 0; i < HEADER_REFS.length; i++) {
            if (HEADER_REFS[i][0].test(s)) return HEADER_REFS[i][1];
        }
        return '';
    }

    /* ------------------------ Назначение табличной части -------------------- */
    function sectionSlot(title, section) {
        var t = U.label(title);
        if (/потребност|материал/.test(t)) return 'material';
        if (/технологическ|операц/.test(t)) return 'operation';
        if (/состав|комплект|рецепт/.test(t)) return 'composition';
        if (/продукц|издели|товар|работ|услуг|позиц/.test(t)) return 'goods';
        var roles = {};
        var labels = [];
        (section && section.columns || []).forEach(function (c) {
            if (c.role) roles[c.role] = true;
            var l = U.label(c.label || '');
            if (l) labels.push(l);
        });
        var hasLabel = function (re) {
            return labels.some(function (l) { return re.test(l); });
        };
        /* Раздел без названия (несколько табличных частей подряд) понимаем
           по подписям колонок: «Материал», «Технологическая операция» и т.п. */
        if (hasLabel(/^материал|^сырь/)) return 'material';
        if (hasLabel(/операц|технологическ/) || roles.time_norm) return 'operation';
        if (hasLabel(/^(продукц|издели|товар|готов)/)) return 'goods';
        if (roles.qty && roles.price) return 'goods';
        if (roles.qty) return 'items';
        return '';
    }

    /* --------------------------- Архетипы сущностей -------------------------- */
    /* attrs: name — русское имя атрибута, pk/fk/unique/role — признаки       */
    var ARCHETYPES = {
        counterparty_type: {
            name: 'Тип контрагента', tech: 'counterparty_type',
            attrs: [
                { name: 'Код', pk: true },
                { name: 'Наименование', role: 'name', unique: true }
            ]
        },
        unit_of_measure: {
            name: 'Единица измерения', tech: 'unit_of_measure',
            attrs: [
                { name: 'Код', pk: true },
                { name: 'Наименование', role: 'name', unique: true }
            ]
        },
        nomenclature_kind: {
            name: 'Вид номенклатуры', tech: 'nomenclature_kind',
            attrs: [
                { name: 'Код', pk: true },
                { name: 'Наименование', role: 'name', unique: true }
            ]
        },
        department: {
            name: 'Подразделение', tech: 'department',
            attrs: [
                { name: 'Код', pk: true },
                { name: 'Наименование', role: 'name' }
            ]
        },
        employee: {
            name: 'Сотрудник', tech: 'employee',
            attrs: [
                { name: 'Код', pk: true },
                { name: 'ФИО', role: 'name' }
            ]
        },
        warehouse: {
            name: 'Склад', tech: 'warehouse',
            attrs: [
                { name: 'Код', pk: true },
                { name: 'Наименование', role: 'name' }
            ]
        },
        counterparty: {
            name: 'Контрагент', tech: 'counterparty',
            attrs: [
                { name: 'Код', pk: true },
                { name: 'Тип контрагента', fk: 'counterparty_type' },
                { name: 'Наименование', role: 'name' },
                { name: 'ИНН', role: 'inn' },
                { name: 'Адрес', role: 'address' },
                { name: 'Телефон', role: 'phone' }
            ]
        },
        nomenclature: {
            name: 'Номенклатура', tech: 'nomenclature',
            attrs: [
                { name: 'Код', pk: true },
                { name: 'Вид номенклатуры', fk: 'nomenclature_kind' },
                { name: 'Единица измерения', fk: 'unit_of_measure' },
                { name: 'Артикул', role: 'code', unique: true },
                { name: 'Наименование', role: 'name' }
            ]
        },
        price: {
            name: 'Цена', tech: 'price',
            attrs: [
                { name: 'Код', pk: true },
                { name: 'Номенклатура', fk: 'nomenclature' },
                { name: 'Цена', role: 'price' },
                { name: 'Дата установки', role: 'date' }
            ]
        },
        specification: {
            name: 'Спецификация', tech: 'specification',
            attrs: [
                { name: 'Код', pk: true },
                { name: 'Изделие', fk: 'nomenclature' },
                { name: 'Изготовитель', fk: 'counterparty' },
                { name: 'Наименование', role: 'name' }
            ]
        },
        specification_item: {
            name: 'Состав спецификации', tech: 'specification_item',
            attrs: [
                { name: 'Код', pk: true },
                { name: 'Спецификация', fk: 'specification' },
                { name: 'Материал / операция', fk: 'nomenclature' },
                { name: 'Кол-во', role: 'qty' },
                { name: 'Норма времени', role: 'time_norm' }
            ]
        },
        production_order: {
            name: 'Заказ на производство', tech: 'production_order',
            attrs: [
                { name: 'Код', pk: true },
                { name: 'Подразделение', fk: 'department' },
                { name: 'Исполнитель', fk: 'employee' },
                { name: 'Номер', role: 'number', unique: true },
                { name: 'Дата заказа', role: 'date' },
                { name: 'Дата запуска', role: 'date' }
            ]
        },
        production_order_item: {
            name: 'Позиция заказа на производство', tech: 'production_order_item',
            attrs: [
                { name: 'Код', pk: true },
                { name: 'Заказ на производство', fk: 'production_order' },
                { name: 'Спецификация', fk: 'specification' },
                { name: 'Кол-во', role: 'qty' }
            ]
        },
        customer_order: {
            name: 'Заказ покупателя', tech: 'customer_order',
            attrs: [
                { name: 'Код', pk: true },
                { name: 'Исполнитель', fk: 'employee' },
                { name: 'Заказчик', fk: 'counterparty' },
                { name: 'Номер', role: 'number', unique: true },
                { name: 'Дата заказа', role: 'date' }
            ]
        },
        customer_order_item: {
            name: 'Позиция заказа покупателя', tech: 'customer_order_item',
            attrs: [
                { name: 'Код', pk: true },
                { name: 'Заказ покупателя', fk: 'customer_order' },
                { name: 'Продукция', fk: 'nomenclature' },
                { name: 'Кол-во', role: 'qty' },
                { name: 'Цена', role: 'price' },
                { name: 'Скидка', role: 'discount' }
            ]
        },
        purchase_order: {
            name: 'Заказ поставщику', tech: 'purchase_order',
            attrs: [
                { name: 'Код', pk: true },
                { name: 'Поставщик', fk: 'counterparty' },
                { name: 'Исполнитель', fk: 'employee' },
                { name: 'Номер', role: 'number', unique: true },
                { name: 'Дата заказа', role: 'date' }
            ]
        },
        purchase_order_item: {
            name: 'Позиция заказа поставщику', tech: 'purchase_order_item',
            attrs: [
                { name: 'Код', pk: true },
                { name: 'Заказ поставщику', fk: 'purchase_order' },
                { name: 'Номенклатура', fk: 'nomenclature' },
                { name: 'Кол-во', role: 'qty' },
                { name: 'Цена', role: 'price' }
            ]
        },
        shipment: {
            name: 'Накладная', tech: 'shipment',
            attrs: [
                { name: 'Код', pk: true },
                { name: 'Заказ покупателя', fk: 'customer_order' },
                { name: 'Склад', fk: 'warehouse' },
                { name: 'Номер', role: 'number', unique: true },
                { name: 'Дата отгрузки', role: 'date' }
            ]
        },
        shipment_item: {
            name: 'Позиция накладной', tech: 'shipment_item',
            attrs: [
                { name: 'Код', pk: true },
                { name: 'Накладная', fk: 'shipment' },
                { name: 'Номенклатура', fk: 'nomenclature' },
                { name: 'Кол-во', role: 'qty' }
            ]
        },
        contract: {
            name: 'Договор', tech: 'contract',
            attrs: [
                { name: 'Код', pk: true },
                { name: 'Контрагент', fk: 'counterparty' },
                { name: 'Номер', role: 'number', unique: true },
                { name: 'Дата договора', role: 'date' }
            ]
        }
    };

    /* --------------------------- Типы документов ---------------------------- */
    var DOC_TYPES = [
        {
            id: 'production_order',
            names: ['заказ на производство', 'производственный заказ', 'заказ на выпуск', 'задание на производство'],
            acts: ['production_order'],
            itemFor: { goods: 'production_order', product: 'production_order' }
        },
        {
            id: 'customer_order',
            names: ['заказ покупателя', 'заказ клиента', 'заказ на продажу', 'заказ на реализацию'],
            acts: ['customer_order'],
            itemFor: { goods: 'customer_order', items: 'customer_order' }
        },
        {
            id: 'specification',
            names: ['спецификация', 'рецептура', 'состав изделия'],
            acts: ['specification'],
            itemFor: { composition: 'specification', operation: 'specification', material: 'specification' }
        },
        {
            id: 'price_list',
            names: ['цены', 'прайс', 'прайс-лист', 'прайс лист', 'стоимость номенклатуры'],
            acts: ['price'],
            itemFor: {}
        },
        {
            id: 'cost_calc',
            names: ['расчет стоимости', 'калькуляция', 'себестоимость', 'расчет себестоимости'],
            acts: ['specification', 'specification_item'],
            itemFor: {}
        },
        {
            id: 'purchase_order',
            names: ['заказ поставщику', 'заказ на закупку', 'заявка на закупку'],
            acts: ['purchase_order'],
            itemFor: { goods: 'purchase_order', items: 'purchase_order' }
        },
        {
            id: 'shipment',
            names: ['накладная', 'отгрузка', 'реализация', 'товарная накладная'],
            acts: ['shipment'],
            itemFor: { goods: 'shipment', items: 'shipment' }
        },
        {
            id: 'contract',
            names: ['договор', 'контракт'],
            acts: ['contract'],
            itemFor: {}
        }
    ];

    function docKind(text) {
        /* Имена файлов часто пишут через подчёркивания: «Заказ_на_производство». */
        var s = U.norm(String(text == null ? '' : text).replace(/_+/g, ' '));
        var best = null, bestScore = 0;
        DOC_TYPES.forEach(function (t) {
            var score = 0;
            t.names.forEach(function (n) {
                if (s.indexOf(n) >= 0) score = Math.max(score, n.length);
            });
            if (score > bestScore) { bestScore = score; best = t; }
        });
        return best;
    }

    /* ------------------------------ Сущности -------------------------------- */
    function archetype(key) {
        return ARCHETYPES[key] || null;
    }

    /* Русское имя в единственном числе — для справочников из JSON. */
    function singular(s) {
        var w = String(s || '').trim();
        var rules = [
            [/ии$/, 'ия'], [/еи$/, 'ея'], [/ы$/, ''], [/и$/, ''], [/а$/, ''],
            [/я$/, ''], [/ей$/, 'ь']
        ];
        for (var i = 0; i < rules.length; i++) {
            if (rules[i][0].test(w)) {
                var base = w.replace(rules[i][0], rules[i][1]);
                return U.capitalize(base);
            }
        }
        return U.capitalize(w);
    }

    ER.kb = {
        roleOf: roleOf,
        headerRef: headerRef,
        sectionSlot: sectionSlot,
        docKind: docKind,
        archetype: archetype,
        singular: singular,
        ARCHETYPES: ARCHETYPES,
        DOC_TYPES: DOC_TYPES
    };
})(typeof globalThis !== 'undefined' ? globalThis : this);
