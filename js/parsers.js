/* =====================================================================
   ER-Studio — разбор исходных документов.
   XLSX/XLS/CSV приводятся к «документу»: заголовок, реквизиты шапки,
   табличные части с колонками и данными. JSON — к справочнику.
   ===================================================================== */
(function (global) {
    'use strict';

    var ER = (global.ER = global.ER || {});
    var U = ER.util, KB = ER.kb;

    /* --------------------------- Вспомогательное ---------------------------- */
    function isBlank(v) {
        return v === null || v === undefined || String(v).trim() === '';
    }

    function toText(v) {
        if (v === null || v === undefined) return '';
        if (v instanceof Date) {
            var d = ('0' + v.getDate()).slice(-2) + '.' + ('0' + (v.getMonth() + 1)).slice(-2) + '.' + v.getFullYear();
            return d;
        }
        return String(v).replace(/\s+/g, ' ').trim();
    }

    function isNum(v) {
        if (typeof v === 'number') return isFinite(v);
        if (v === null || v === undefined) return false;
        var s = String(v).replace(/\s/g, '').replace(',', '.');
        return s !== '' && /^-?\d+(\.\d+)?$/.test(s);
    }

    function num(v) {
        if (typeof v === 'number') return v;
        return parseFloat(String(v).replace(/\s/g, '').replace(',', '.'));
    }

    function nonEmpty(row) {
        return (row || []).filter(function (v) { return !isBlank(v); });
    }

    function isHeaderRow(row) {
        var cells = nonEmpty(row);
        if (cells.length < 2) return false;
        var roles = 0;
        cells.forEach(function (v) { if (KB.roleOf(toText(v))) roles++; });
        var hasNo = cells.some(function (v) { return /^№$/.test(toText(v)); });
        return roles >= 2 || (hasNo && roles >= 1);
    }

    function isTotalRow(row) {
        var first = nonEmpty(row)[0];
        return /^(итого|всего|итог|к оплате)/i.test(toText(first));
    }

    function looksLikeFieldRow(row) {
        var cells = [];
        (row || []).forEach(function (v, i) { if (!isBlank(v)) cells.push({ i: i, v: toText(v) }); });
        if (!cells.length || cells.length > 4) return false;
        return cells[0].v.slice(-1) === ':';
    }

    /* ---------------------- Извлечение реквизитов шапки --------------------- */
    function extractFields(row, rowIndex) {
        var out = [];
        var cells = [];
        (row || []).forEach(function (v, i) { if (!isBlank(v)) cells.push({ i: i, v: toText(v) }); });
        for (var c = 0; c < cells.length; c++) {
            var t = cells[c].v;
            if (t.slice(-1) !== ':') continue;
            var name = t.replace(/\s*:\s*$/, '').trim();
            /* «Итого:», «Подпись:» и т.п. — не реквизиты шапки */
            if (/^(итого|всего|итог|к оплате|подпись|расшифровка)/i.test(name)) continue;
            var value = '';
            if (c + 1 < cells.length && cells[c + 1].i > cells[c].i) {
                value = cells[c + 1].v;
                c++;
            }
            out.push({ name: name, value: value, row: rowIndex });
        }
        return out;
    }

    /* ------------------------- Разбор табличной части ----------------------- */
    function buildSection(title, headerRow, dataRows) {
        /* Собираем «уплотнённую» матрицу: только реально используемые колонки. */
        var used = {};
        var all = [headerRow].concat(dataRows);
        all.forEach(function (r) {
            (r || []).forEach(function (v, i) { if (!isBlank(v)) used[i] = true; });
        });
        var idx = Object.keys(used).map(Number).sort(function (a, b) { return a - b; });

        /* Название раздела может стоять в первой ячейке строки-заголовка
           («Состав | Ед. изм. | Количество»). */
        var effTitle = title || '';
        if (!effTitle && headerRow && !isBlank(headerRow[idx[0]])) {
            var t0 = toText(headerRow[idx[0]]);
            if (!KB.roleOf(t0) && /^(состав|товары|продукц|работ|услуг|материал|операц|позиц|технолог)/i.test(t0)) {
                effTitle = t0;
            }
        }

        var columns = idx.map(function (i) {
            return {
                index: i,
                label: headerRow && !isBlank(headerRow[i]) ? toText(headerRow[i]) : '',
                role: '',
                values: []
            };
        });

        dataRows.forEach(function (r) {
            columns.forEach(function (c) {
                var v = (r || [])[c.index];
                if (!isBlank(v)) c.values.push(v);
            });
        });

        /* Колонка без значений и без подписи — служебная, выбрасываем. */
        columns = columns.filter(function (c) { return c.values.length > 0 || c.label; });

        var numericRatio = function (c) {
            if (!c.values.length) return 0;
            var n = c.values.filter(function (v) { return isNum(v); }).length;
            return n / c.values.length;
        };
        var numericRole = { qty: 1, price: 1, sum: 1, discount: 1, time_norm: 1 };

        /* Роли по подписи заголовка */
        columns.forEach(function (c) {
            if (c.label) c.role = KB.roleOf(c.label);
        });

        /* Проверяем роль по фактическим данным: число не может быть названием,
           а текст — количеством. */
        columns.forEach(function (c) {
            if (!c.role || c.role === 'rownum') return;
            var r = numericRatio(c);
            if (numericRole[c.role] && r < 0.5) c.role = '';
            if (!numericRole[c.role] && r > 0.8) c.role = '';
        });

        /* Первая колонка без роли — обычно наименование */
        var usedRoles = {};
        columns.forEach(function (c) { if (c.role && c.role !== 'number') usedRoles[c.role] = true; });

        var unlabeledNumeric = columns.filter(function (c) {
            return !c.role && numericRatio(c) > 0.5;
        });
        if (unlabeledNumeric.length === 1 && !usedRoles.qty && !usedRoles.price && !usedRoles.sum) {
            unlabeledNumeric[0].role = 'price';
            usedRoles.price = true;
        } else {
            unlabeledNumeric.forEach(function (c) {
                var order = ['qty', 'price', 'sum'];
                for (var i = 0; i < order.length; i++) {
                    if (!usedRoles[order[i]]) {
                        c.role = order[i];
                        usedRoles[order[i]] = true;
                        break;
                    }
                }
                if (!c.role) c.role = 'note';
            });
        }

        columns.forEach(function (c) {
            if (c.role) return;
            if (!c.label) {
                if (!usedRoles.name) { c.role = 'name'; usedRoles.name = true; }
                else c.role = 'note';
                return;
            }
            if (!usedRoles.name && KB.roleOf(c.label) !== 'number') {
                c.role = 'name';
                usedRoles.name = true;
            }
        });

        /* Если строки-заголовка раздела нет, название понимаем по подписям колонок:
           «Материал» → «Материалы», «Технологическая операция» / «Норма времени» →
           «Технологические операции». Нужно для листов вроде «Рецептуры», где
           несколько табличных частей идут подряд без названий разделов. */
        if (!effTitle) {
            var labelsAll = columns.map(function (c) { return U.label(c.label || ''); });
            var hasLabel = function (re) {
                return labelsAll.some(function (l) { return re.test(l); });
            };
            if (hasLabel(/^материал/)) effTitle = 'Материалы';
            else if (hasLabel(/операц/) || hasLabel(/норм[а-яё]*\s*врем/)) effTitle = 'Технологические операции';
        }

        return {
            title: effTitle,
            columns: columns.map(function (c) {
                return { index: c.index, label: c.label, role: c.role };
            }),
            rows: dataRows,
            slot: KB.sectionSlot(effTitle, { columns: columns })
        };
    }

    /* ------------------------------ Лист → документ -------------------------- */
    function sheetToDoc(grid, filename, opts) {
        var baseRow = (opts && opts.baseRow) || 0;
        var rows = (grid || []).map(function (r) {
            return (r || []).map(function (v) { return isBlank(v) ? null : v; });
        });
        var textParts = [];
        rows.forEach(function (r) {
            r.forEach(function (v) { if (!isBlank(v)) textParts.push(toText(v)); });
        });

        var doc = {
            file: filename || 'Лист',
            kind: '',
            title: '',
            fields: [],
            sections: [],
            text: textParts.join(' | ')
        };

        /* 1. Заголовок документа: одиночная содержательная строка сверху. */
        var titleIndex = -1;
        for (var i = 0; i < Math.min(rows.length, 15); i++) {
            var cells = nonEmpty(rows[i]);
            if (cells.length !== 1) continue;
            var t = toText(cells[0]);
            if (t.length < 4) continue;
            if (/^(итого|подпись|утвердил|расшифровка|всего|примечание)/i.test(t)) continue;
            var docWord = /(№|спецификац|заказ|прайс|накладн|договор|акт|сч[её]т|расч[её]т|калькуляц|себестоимост|ведомост|отч[её]т|перечень|реестр|список|опись|смета|заявк|рецептур|затрат)/i.test(t);
            /* Название может само содержать «стоимость», «расчёт», «количество» —
               это ещё не повод считать его значением таблицы. */
            if (KB.roleOf(t) && !docWord) continue;
            var nextIsTable = false;
            for (var j = i + 1; j < Math.min(rows.length, i + 5); j++) {
                if (!nonEmpty(rows[j]).length) continue;
                if (isHeaderRow(rows[j]) || looksLikeFieldRow(rows[j])) nextIsTable = true;
                break;
            }
            if (docWord || nextIsTable) { doc.title = t; titleIndex = i; break; }
        }

        var start = titleIndex >= 0 ? titleIndex + 1 : 0;

        /* 2. Простой прайс-лист без заголовка: первая строка — шапка таблицы. */
        if (titleIndex < 0) {
            var h = -1;
            for (var k = 0; k < Math.min(rows.length, 5); k++) {
                if (nonEmpty(rows[k]).length >= 1 && !isBlank(rows[k][0])) { h = k; break; }
            }
            if (h >= 0) {
                var data = [];
                var lastRow = h;
                var firstDataRow = -1;
                for (var r2 = h + 1; r2 < rows.length; r2++) {
                    if (!nonEmpty(rows[r2]).length) continue;
                    if (isTotalRow(rows[r2])) break;
                    if (isHeaderRow(rows[r2])) break;
                    data.push(rows[r2]);
                    if (firstDataRow < 0) firstDataRow = r2;
                    lastRow = r2;
                }
                if (data.length) {
                    var flat = buildSection('', rows[h], data);
                    flat.headerRow = h + baseRow + 1;
                    flat.rowFrom = (firstDataRow >= 0 ? firstDataRow : h) + baseRow + 1;
                    flat.rowTo = lastRow + baseRow + 1;
                    doc.sections.push(flat);
                }
            }
            return doc;
        }

        /* 3. Последовательный разбор: реквизиты и табличные части. */
        var pendingTitle = '';
        var pendingTitleRow = -1;
        var p = start;
        while (p < rows.length) {
            var row = rows[p];
            if (!nonEmpty(row).length) { p++; continue; }

            if (looksLikeFieldRow(row)) {
                extractFields(row, p + baseRow + 1).forEach(function (f) { doc.fields.push(f); });
                p++;
                continue;
            }

            /* Строка из двух ячеек: реквизит без двоеточия (напр. «Исполнитель | Иванов») */
            var ne = [];
            row.forEach(function (v, ii) { if (!isBlank(v)) ne.push({ i: ii, v: toText(v) }); });
            if (ne.length === 2 && (KB.headerRef(ne[0].v) || /^(номер|дата|организация|склад|статус)$/i.test(ne[0].v))) {
                doc.fields.push({ name: ne[0].v, value: ne[1].v, row: p + baseRow + 1 });
                p++;
                continue;
            }

            if (isHeaderRow(row)) {
                var dataRows = [];
                var lastDataRow = p;
                var firstDataRow = -1;
                var blanks = 0;
                var q = p + 1;
                for (; q < rows.length; q++) {
                    if (!nonEmpty(rows[q]).length) {
                        blanks++;
                        if (blanks >= 2) break;
                        continue;
                    }
                    blanks = 0;
                    if (isHeaderRow(rows[q])) break;
                    if (isTotalRow(rows[q])) break;
                    if (looksLikeFieldRow(rows[q])) break;
                    /* новая секция: одна ячейка-заголовок раздела */
                    if (nonEmpty(rows[q]).length === 1 && !isNum(nonEmpty(rows[q])[0])) break;
                    dataRows.push(rows[q]);
                    if (firstDataRow < 0) firstDataRow = q;
                    lastDataRow = q;
                }
                var sec = buildSection(pendingTitle, row, dataRows);
                sec.headerRow = p + baseRow + 1;
                sec.titleRow = pendingTitleRow >= 0 ? pendingTitleRow + baseRow + 1 : -1;
                sec.rowFrom = (firstDataRow >= 0 ? firstDataRow : p) + baseRow + 1;
                sec.rowTo = lastDataRow + baseRow + 1;
                doc.sections.push(sec);
                pendingTitle = '';
                pendingTitleRow = -1;
                p = q;
                continue;
            }

            var one = nonEmpty(row);
            if (one.length === 1) {
                var t2 = toText(one[0]);
                if (t2.length <= 40 && !/^(итого|подпись|расшифровка)/i.test(t2)) {
                    pendingTitle = t2;
                    pendingTitleRow = p;
                }
            }
            p++;
        }

        return doc;
    }

    /* ------------------------------ Workbook ------------------------------- */
    function workbookToDocs(XLSX, wb, filename) {
        var docs = [];
        wb.SheetNames.forEach(function (name) {
            var ws = wb.Sheets[name];
            if (!ws) return;
            var grid = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: true });
            if (!grid.length) return;
            var startRow = 0;
            try {
                if (ws['!ref']) startRow = XLSX.utils.decode_range(ws['!ref']).s.r;
            } catch (e) { startRow = 0; }
            var doc = sheetToDoc(grid, filename + (wb.SheetNames.length > 1 ? ' / ' + name : ''), { baseRow: startRow });
            if (doc.title || doc.sections.length || doc.fields.length) docs.push(doc);
        });
        return docs;
    }

    /* --------------------------------- JSON -------------------------------- */
    var EN_ROLES = {
        id: 'code', code: 'code', sku: 'code', article: 'code', articul: 'code',
        name: 'name', title: 'name', fio: 'name', full_name: 'name',
        inn: 'inn', kpp: 'inn', address: 'address', addres: 'address', adress: 'address',
        phone: 'phone', tel: 'phone', email: 'note',
        type: 'type', kind: 'type', category: 'type', group: 'type', status: 'type',
        price: 'price', cost: 'price', amount: 'price',
        qty: 'qty', quantity: 'qty', count: 'qty',
        sum: 'sum', total: 'sum', date: 'date', created: 'date'
    };

    function enRole(key) {
        return EN_ROLES[String(key).toLowerCase()] || '';
    }

    function jsonToDocs(input, filename) {
        var data;
        try {
            data = typeof input === 'string' ? JSON.parse(input) : input;
        } catch (e) {
            return [];
        }
        var list = null;
        if (Array.isArray(data)) list = data;
        else if (data && typeof data === 'object') {
            var keys = Object.keys(data);
            for (var i = 0; i < keys.length; i++) {
                if (Array.isArray(data[keys[i]])) { list = data[keys[i]]; break; }
                if (data[keys[i]] && typeof data[keys[i]] === 'object') { list = [data[keys[i]]]; break; }
            }
        }
        if (!list || !list.length) return [];

        var rows = list.filter(function (o) { return o && typeof o === 'object' && !Array.isArray(o); });
        if (!rows.length) return [];

        var keysAll = {};
        rows.forEach(function (o) { Object.keys(o).forEach(function (k) { keysAll[k] = true; }); });
        var fields = Object.keys(keysAll);

        var base = (filename || 'Справочник').replace(/\.[^.]+$/, '');
        var text = rows.slice(0, 5).map(function (o) { return JSON.stringify(o); }).join(' ');
        var keysLower = fields.map(function (f) { return f.toLowerCase(); });

        var kind = 'directory';
        var entityKey = '';
        if (keysLower.indexOf('изделие') >= 0 || keysLower.indexOf('product') >= 0) entityKey = 'nomenclature';
        if (keysLower.indexOf('inn') >= 0 && keysLower.indexOf('name') >= 0) entityKey = 'counterparty';
        if (keysLower.indexOf('артikul') >= 0) entityKey = 'nomenclature';

        return [{
            file: filename || 'data.json',
            kind: kind,
            title: base,
            entityKey: entityKey,
            fields: [],
            jsonFields: fields.map(function (f) {
                return {
                    key: f,
                    role: enRole(f) || KB.roleOf(f),
                    distinct: (function () {
                        var s = {};
                        rows.forEach(function (o) { if (!isBlank(o[f])) s[toText(o[f])] = true; });
                        return Object.keys(s).length;
                    })(),
                    allString: rows.every(function (o) { return isBlank(o[f]) || typeof o[f] === 'string'; }),
                    sample: rows.map(function (o) { return o[f]; }).filter(function (v) { return !isBlank(v); }).slice(0, 5)
                };
            }),
            rowCount: rows.length,
            rows: rows,
            sections: [],
            text: base + ' | ' + text
        }];
    }

    ER.parse = {
        sheetToDoc: sheetToDoc,
        workbookToDocs: workbookToDocs,
        jsonToDocs: jsonToDocs,
        helper: { toText: toText, isNum: isNum, num: num, isBlank: isBlank }
    };
})(typeof globalThis !== 'undefined' ? globalThis : this);
