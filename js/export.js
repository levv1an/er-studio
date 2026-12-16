/* =====================================================================
   ER-Studio — экспорт: draw.io XML, SQL DDL, SVG/PNG, Markdown.
   ===================================================================== */
(function (global) {
    'use strict';

    var ER = (global.ER = global.ER || {});
    var M = ER.model, L = ER.layout;

    function xesc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    var PAGES = {
        A4: { w: 1169, h: 826, name: 'A4, горизонтальная' },
        A3: { w: 1654, h: 1169, name: 'A3, горизонтальная' }
    };

    /* ------------------------------- draw.io -------------------------------- */
    function drawio(model, opts) {
        opts = opts || {};
        var page = PAGES[opts.page || 'A3'] || PAGES.A3;
        var showTech = !!opts.showTech;
        var w = 1, cells = [];
        var head = L.HEAD_H, rowH = L.ROW_H, badgeW = L.BADGE_W;

        /* немного центрируем схему на листе */
        var minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
        model.entities.forEach(function (e) {
            minX = Math.min(minX, e.x); minY = Math.min(minY, e.y);
            maxX = Math.max(maxX, e.x + e.w); maxY = Math.max(maxY, e.y + e.h);
        });
        var offX = Math.max(20, (page.w - (maxX - minX)) / 2 - minX);
        var offY = Math.max(20, (page.h - (maxY - minY)) / 2 - minY);
        var round = function (v) { return Math.round(v / 10) * 10; };

        model.entities.forEach(function (e) {
            var id = 't_' + e.key;
            var h = head + e.attrs.length * rowH;
            var title = xesc(e.name) + (showTech ? '<br><font style="font-size:9px;color:#888888">' + xesc(e.tech) + '</font>' : '');
            cells.push('<mxCell id="' + xesc(id) + '" value="' + title + '" style="shape=table;startSize=' + head +
                ';container=1;collapsible=0;childLayout=tableLayout;fixedRows=1;rowLines=0;fontStyle=1;align=center;resizeLast=0;html=1;whiteSpace=wrap;strokeColor=#2B2B2B;fillColor=#F2F4F7;fontSize=13;" vertex="1" parent="1">' +
                '<mxGeometry x="' + round(e.x + offX) + '" y="' + round(e.y + offY) + '" width="' + e.w + '" height="' + h + '" as="geometry"/></mxCell>');

            e.attrs.forEach(function (a, i) {
                var rid = id + '_r' + i;
                cells.push('<mxCell id="' + xesc(rid) + '" value="" style="shape=tableRow;horizontal=0;startSize=0;swimlaneHead=0;swimlaneBody=0;top=0;left=0;bottom=0;right=0;collapse=0;fillColor=none;points=[[0,0.5],[1,0.5]];portConstraint=eastwest;strokeColor=inherit;fontStyle=0;" vertex="1" parent="' + xesc(id) + '">' +
                    '<mxGeometry y="' + (head + i * rowH) + '" width="' + e.w + '" height="' + rowH + '" as="geometry"/></mxCell>');
                var badge = a.pk ? 'PK' : (a.fk ? 'FK' : '');
                cells.push('<mxCell id="' + xesc(rid + '_k') + '" value="' + badge + '" style="shape=partialRectangle;html=1;whiteSpace=wrap;connectable=0;strokeColor=inherit;overflow=hidden;fillColor=none;top=0;left=0;bottom=0;right=0;pointerEvents=1;fontSize=9;fontStyle=1;align=center;" vertex="1" parent="' + xesc(rid) + '">' +
                    '<mxGeometry width="' + badgeW + '" height="' + rowH + '" as="geometry"/></mxCell>');
                cells.push('<mxCell id="' + xesc(rid + '_n') + '" value="' + xesc(a.name) + '" style="shape=partialRectangle;html=1;whiteSpace=wrap;connectable=0;strokeColor=inherit;overflow=hidden;fillColor=none;top=0;left=0;bottom=0;right=0;align=left;spacingLeft=8;fontSize=12;" vertex="1" parent="' + xesc(rid) + '">' +
                    '<mxGeometry x="' + badgeW + '" width="' + (e.w - badgeW) + '" height="' + rowH + '" as="geometry"/></mxCell>');
            });
        });

        M.relations(model).forEach(function (r, idx) {
            var child = M.findEntity(model, r.child);
            var parent = M.findEntity(model, r.parent);
            if (!child || !parent) return;
            var rowIdx = 0;
            child.attrs.forEach(function (a, i) { if (a.name === r.attr) rowIdx = i; });
            var sourceId = 't_' + r.child + '_r' + rowIdx;
            var rightward = child.x >= parent.x;
            var ex = rightward ? 1 : 0;
            var nx = rightward ? 0 : 1;
            cells.push('<mxCell id="e_' + idx + '" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;startArrow=ERmany;startFill=0;endArrow=ERone;endFill=0;strokeColor=#2B2B2B;strokeWidth=1.2;exitX=' + ex + ';exitY=0.5;exitDx=0;exitDy=0;entryX=' + nx + ';entryY=0.5;entryDx=0;entryDy=0;" edge="1" parent="1" source="' + xesc(sourceId) + '" target="' + xesc('t_' + r.parent) + '">' +
                '<mxGeometry relative="1" as="geometry"/></mxCell>');
        });

        /* подпись автора в левом нижнем углу листа */
        cells.push('<mxCell id="author" value="' + xesc(ER.author.full) + '" style="text;html=1;strokeColor=none;fillColor=none;align=left;verticalAlign=middle;fontSize=11;fontColor=#667085;" vertex="1" parent="1">' +
            '<mxGeometry x="20" y="' + (page.h - 30) + '" width="360" height="20" as="geometry"/></mxCell>');

        var xml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
            '<mxfile host="app.diagrams.net" agent="ER-Studio" version="24.7.17" type="device">\n' +
            '  <diagram id="er-diagram" name="ER-диаграмма">\n' +
            '    <mxGraphModel dx="1400" dy="900" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="' + page.w + '" pageHeight="' + page.h + '" math="0" shadow="0">\n' +
            '      <root>\n' +
            '        <mxCell id="0"/>\n' +
            '        <mxCell id="1" parent="0"/>\n' +
            cells.map(function (c) { return '        ' + c; }).join('\n') + '\n' +
            '      </root>\n' +
            '    </mxGraphModel>\n' +
            '  </diagram>\n' +
            '</mxfile>\n';
        return xml;
    }

    /* -------------------------------- SQL ---------------------------------- */
    function sqlType(a) {
        if (a.pk || a.fk) return 'INT';
        switch (a.role) {
        case 'date': return 'DATE';
        case 'qty': return 'DECIMAL(15, 3)';
        case 'price': return 'DECIMAL(15, 2)';
        case 'discount': return 'DECIMAL(5, 2)';
        case 'time_norm': return 'DECIMAL(10, 2)';
        case 'number': return 'VARCHAR(30)';
        case 'inn': return 'VARCHAR(12)';
        case 'phone': return 'NVARCHAR(30)';
        case 'address': return 'NVARCHAR(300)';
        case 'name': return 'NVARCHAR(200)';
        case 'code': return 'VARCHAR(40)';
        default: return 'NVARCHAR(200)';
        }
    }

    function sql(model, opts) {
        opts = opts || {};
        var rels = M.relations(model);
        var byKey = {};
        model.entities.forEach(function (e) { byKey[e.key] = e; });

        /* Порядок создания: сначала таблицы без зависимостей */
        var depth = {};
        model.entities.forEach(function (e) { depth[e.key] = 0; });
        for (var pass = 0; pass < model.entities.length + 2; pass++) {
            var changed = false;
            rels.forEach(function (r) {
                if (depth[r.child] < depth[r.parent] + 1) { depth[r.child] = depth[r.parent] + 1; changed = true; }
            });
            if (!changed) break;
        }
        var ordered = model.entities.slice().sort(function (a, b) { return depth[a.key] - depth[b.key]; });

        var out = [];
        out.push('/* =====================================================================');
        out.push('   ER-диаграмма: ' + String(model.meta.title || 'информационная система').replace(/^ER-диаграмма:\s*/i, ''));
        out.push('   Автор: ' + ER.author.full);
        out.push('   СУБД: Microsoft SQL Server');
        out.push('   Схема приведена к 3-й нормальной форме, ссылочная целостность');
        out.push('   обеспечена ограничениями FOREIGN KEY.');
        out.push('');
        out.push('   Соглашения об именовании:');
        out.push('     таблицы        : snake_case, единственное число, схема dbo');
        out.push('     первичный ключ : <сущность>_id (INT IDENTITY)');
        out.push('     внешний ключ   : <ссылочная_сущность>_id');
        out.push('     ограничения    : pk_ / fk_ / uq_ / ix_ + таблица + сущность');
        out.push('   ===================================================================== */');
        out.push('');
        out.push('SET QUOTED_IDENTIFIER ON;');
        out.push('GO');
        out.push('');

        ordered.forEach(function (e) {
            var lines = [];
            e.attrs.forEach(function (a) {
                var type = sqlType(a);
                if (a.pk) {
                    lines.push('    ' + a.tech + ' ' + type + ' IDENTITY (1,1) NOT NULL');
                } else {
                    lines.push('    ' + a.tech + ' ' + type + ' ' + (a.fk ? 'NOT NULL' : 'NULL'));
                }
            });
            var pk = e.attrs.filter(function (a) { return a.pk; });
            if (pk.length) {
                lines.push('    CONSTRAINT pk_' + e.tech + ' PRIMARY KEY (' + pk.map(function (a) { return a.tech; }).join(', ') + ')');
            }
            e.attrs.filter(function (a) { return a.unique && !a.pk; }).forEach(function (a) {
                lines.push('    CONSTRAINT uq_' + e.tech + '_' + a.tech + ' UNIQUE (' + a.tech + ')');
            });
            e.attrs.filter(function (a) { return a.fk; }).forEach(function (a, i) {
                var parent = byKey[a.fk];
                if (!parent) return;
                var parentPk = parent.attrs.filter(function (x) { return x.pk; })[0];
                var cname = 'fk_' + e.tech + '_' + parent.tech + (i > 0 ? '_' + (i + 1) : '');
                lines.push('    CONSTRAINT ' + cname + ' FOREIGN KEY (' + a.tech + ') REFERENCES dbo.' +
                    parent.tech + ' (' + (parentPk ? parentPk.tech : parent.tech + '_id') + ')');
            });

            out.push('CREATE TABLE dbo.' + e.tech);
            out.push('(');
            out.push(lines.join(',\n'));
            out.push(');');
            out.push('GO');

            e.attrs.filter(function (a) { return a.fk; }).forEach(function (a) {
                out.push('CREATE INDEX ix_' + e.tech + '_' + a.tech.replace(/_id$/, '') + ' ON dbo.' + e.tech + ' (' + a.tech + ');');
            });
            out.push('');
        });

        out.push('PRINT N\'Схема создана: ' + model.entities.length + ' таблиц, ' + rels.length + ' связей.\';');
        out.push('GO');
        return out.join('\n');
    }

    /* ------------------------- Скрипт базы данных -------------------------- */
    /* Полный сценарий «Задание 2»: CREATE DATABASE, таблицы, ограничения,
       импорт загруженных JSON-справочников и проверка. */

    function ident(name) {
        return '[' + String(name == null ? '' : name).replace(/\]/g, ']]') + ']';
    }

    function nstr(s) {
        return 'N\'' + String(s == null ? '' : s).replace(/'/g, '\'\'') + '\'';
    }

    function safeName(s) {
        return String(s == null ? '' : s).replace(/[^0-9A-Za-z_]/g, '_');
    }

    function orderedEntities(model) {
        var rels = M.relations(model);
        var depth = {};
        model.entities.forEach(function (e) { depth[e.key] = 0; });
        for (var pass = 0; pass < model.entities.length + 2; pass++) {
            var changed = false;
            rels.forEach(function (r) {
                if (depth[r.child] < depth[r.parent] + 1) {
                    depth[r.child] = depth[r.parent] + 1;
                    changed = true;
                }
            });
            if (!changed) break;
        }
        return model.entities.slice().sort(function (a, b) { return depth[a.key] - depth[b.key]; });
    }

    function checkExpr(a) {
        var col = ident(a.tech);
        switch (a.role) {
        case 'qty':
            return col + ' > 0';
        case 'price':
            return col + ' >= 0';
        case 'discount':
            return col + ' BETWEEN 0 AND 100';
        case 'time_norm':
            return col + ' >= 0';
        case 'inn':
            return col + ' IS NULL OR ' + col + ' = \'\' OR ' + col + ' NOT LIKE \'%[^0-9]%\'';
        default:
            return '';
        }
    }

    function schemaLines(model) {
        var rels = M.relations(model);
        var byKey = {};
        model.entities.forEach(function (e) { byKey[e.key] = e; });
        var ordered = orderedEntities(model);
        var out = [];

        ordered.forEach(function (e) {
            var columns = [];
            var constraints = [];
            var checks = [];
            var usedNames = {};

            e.attrs.forEach(function (a) {
                var type = sqlType(a);
                var col = ident(a.tech);
                columns.push('    ' + col + ' ' + type +
                    (a.pk ? ' IDENTITY (1,1) NOT NULL' : (a.fk ? ' NOT NULL' : ' NULL')));
            });

            var pk = e.attrs.filter(function (a) { return a.pk; });
            if (pk.length) {
                constraints.push('CONSTRAINT pk_' + safeName(e.tech) +
                    ' PRIMARY KEY (' + pk.map(function (a) { return ident(a.tech); }).join(', ') + ')');
            }

            e.attrs.filter(function (a) { return a.unique && !a.pk; }).forEach(function (a) {
                /* ИНН и артикул могут быть пустыми: уникальность — только
                   для заполненных значений, поэтому ниже строится
                   фильтруемый индекс, а не обычное ограничение UNIQUE. */
                if (a.role === 'inn' || a.role === 'code') return;
                constraints.push('CONSTRAINT uq_' + safeName(e.tech) + '_' + safeName(a.tech) +
                    ' UNIQUE (' + ident(a.tech) + ')');
            });

            e.attrs.filter(function (a) { return a.fk; }).forEach(function (a) {
                var parent = byKey[a.fk];
                if (!parent) return;
                var parentPk = parent.attrs.filter(function (x) { return x.pk; })[0];
                var stem = safeName(String(a.tech).replace(/_id$/, ''));
                var cname = 'fk_' + safeName(e.tech) + '_' + stem;
                if (usedNames[cname]) {
                    usedNames[cname] += 1;
                    cname += '_' + usedNames[cname];
                } else {
                    usedNames[cname] = 1;
                }
                /* Позиция документа удаляется вместе с документом. */
                var cascade = (e.key === parent.key + '_item') ? ' ON DELETE CASCADE' : '';
                constraints.push('CONSTRAINT ' + cname + ' FOREIGN KEY (' + ident(a.tech) + ')' +
                    ' REFERENCES dbo.' + parent.tech + ' (' + ident(parentPk ? parentPk.tech : parent.tech + '_id') + ')' + cascade);
            });

            e.attrs.forEach(function (a) {
                var cond = checkExpr(a);
                if (cond) {
                    checks.push('CONSTRAINT ck_' + safeName(e.tech) + '_' + safeName(a.tech) +
                        ' CHECK (' + cond + ')');
                }
            });

            out.push('IF OBJECT_ID(N\'dbo.' + e.tech + '\', N\'U\') IS NULL');
            out.push('BEGIN');
            out.push('    CREATE TABLE dbo.' + e.tech);
            out.push('    (');
            out.push(columns.concat(constraints, checks).join(',\n'));
            out.push('    );');
            out.push('END');
            out.push('GO');

            e.attrs.filter(function (a) { return a.unique && !a.pk && (a.role === 'inn' || a.role === 'code'); }).forEach(function (a) {
                var iname = 'ux_' + safeName(e.tech) + '_' + safeName(a.tech);
                out.push('IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N\'' + iname +
                    '\' AND object_id = OBJECT_ID(N\'dbo.' + e.tech + '\'))');
                out.push('    CREATE UNIQUE INDEX ' + iname + ' ON dbo.' + e.tech + ' (' + ident(a.tech) + ')');
                out.push('        WHERE ' + ident(a.tech) + ' IS NOT NULL AND ' + ident(a.tech) + ' <> \'\';');
                out.push('GO');
            });

            e.attrs.filter(function (a) { return a.fk; }).forEach(function (a) {
                var parent = byKey[a.fk];
                if (!parent) return;
                var iname = 'ix_' + safeName(e.tech) + '_' + safeName(String(a.tech).replace(/_id$/, ''));
                out.push('IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N\'' + iname +
                    '\' AND object_id = OBJECT_ID(N\'dbo.' + e.tech + '\'))');
                out.push('    CREATE INDEX ' + iname + ' ON dbo.' + e.tech + ' (' + ident(a.tech) + ');');
                out.push('GO');
            });

            out.push('');
        });

        return out;
    }

    /* ----------------------- Импорт JSON-справочников ---------------------- */

    function lookupSynonyms(field) {
        var n = ER.util.norm(field);
        var map = {
            type: ['type', 'тип', 'вид', 'категор'],
            kind: ['kind', 'вид', 'тип', 'категор'],
            unit: ['unit', 'ед', 'единиц'],
            status: ['status', 'статус'],
            category: ['category', 'категор'],
            group: ['group', 'групп']
        };
        var keys = Object.keys(map);
        for (var i = 0; i < keys.length; i++) {
            var words = map[keys[i]];
            for (var j = 0; j < words.length; j++) {
                if (n === words[j] || n.indexOf(words[j]) === 0) return words;
            }
        }
        return null;
    }

    function roleOfField(doc, field) {
        var list = doc.jsonFields || [];
        for (var i = 0; i < list.length; i++) {
            if (list[i].key === field && list[i].role) return list[i].role;
        }
        return ER.kb && ER.kb.roleOf ? ER.kb.roleOf(field) : '';
    }

    function matchAttr(entity, field, role, byKey, used) {
        var lf = String(field || '').toLowerCase().trim();
        var normalized = ER.util.norm(field);
        var snake = ER.util.snake(field);
        var i, a;

        for (i = 0; i < entity.attrs.length; i++) {
            a = entity.attrs[i];
            if (used[a.tech]) continue;
            if (String(a.tech).toLowerCase() === lf || ER.util.norm(a.name) === normalized) return a;
        }
        for (i = 0; i < entity.attrs.length; i++) {
            a = entity.attrs[i];
            if (!used[a.tech] && a.tech === snake) return a;
        }

        /* id / код в JSON — это первичный ключ сущности. */
        if (lf === 'id' || normalized === 'код' || snake === 'id') {
            for (i = 0; i < entity.attrs.length; i++) {
                if (entity.attrs[i].pk && !used[entity.attrs[i].tech]) return entity.attrs[i];
            }
        }

        if (role) {
            for (i = 0; i < entity.attrs.length; i++) {
                a = entity.attrs[i];
                if (!used[a.tech] && a.role === role) return a;
            }
        }

        /* type / вид / unit в JSON обычно ссылаются на справочник. */
        var synonyms = lookupSynonyms(field);
        if (synonyms) {
            for (i = 0; i < entity.attrs.length; i++) {
                a = entity.attrs[i];
                if (used[a.tech] || !a.fk) continue;
                var parent = byKey[a.fk];
                if (!parent) continue;
                var hay = ER.util.norm(parent.tech + ' ' + parent.name);
                for (var s = 0; s < synonyms.length; s++) {
                    if (hay.indexOf(synonyms[s]) >= 0) return a;
                }
            }
        }
        return null;
    }

    function jsonExpr(field, attr) {
        var col = 'j.' + ident(field);
        var trimmed = 'NULLIF(LTRIM(RTRIM(' + col + ')), N\'\')';
        switch (attr.role) {
        case 'qty':
            return 'TRY_CAST(REPLACE(' + trimmed + ', \',\', \'.\') AS DECIMAL(15, 3))';
        case 'price':
            return 'TRY_CAST(REPLACE(' + trimmed + ', \',\', \'.\') AS DECIMAL(15, 2))';
        case 'discount':
            return 'TRY_CAST(REPLACE(' + trimmed + ', \',\', \'.\') AS DECIMAL(5, 2))';
        case 'time_norm':
            return 'TRY_CAST(REPLACE(' + trimmed + ', \',\', \'.\') AS DECIMAL(10, 2))';
        case 'date':
            return 'TRY_CAST(' + trimmed + ' AS DATE)';
        case 'inn':
            return 'NULLIF(LTRIM(RTRIM(' + col + ')), \'\')';
        default:
            return trimmed;
        }
    }

    function lookupParentName(parent) {
        var i;
        for (i = 0; i < parent.attrs.length; i++) {
            if (parent.attrs[i].role === 'name') return parent.attrs[i];
        }
        for (i = 0; i < parent.attrs.length; i++) {
            if (parent.attrs[i].tech === 'name') return parent.attrs[i];
        }
        return null;
    }

    function jsonPath(field) {
        return '$."' + String(field).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
    }

    function importLines(model, docs) {
        var byKey = {};
        model.entities.forEach(function (e) { byKey[e.key] = e; });
        var out = [];
        var lists = (docs || []).filter(function (d) {
            return d && d.kind === 'directory' && d.rows && d.rows.length && d.entityKey;
        });
        var count = 0;

        lists.forEach(function (doc) {
            var target = byKey[doc.entityKey];
            var fields = [];
            var seen = {};
            doc.rows.forEach(function (row) {
                Object.keys(row || {}).forEach(function (k) {
                    if (!seen[k]) { seen[k] = true; fields.push(k); }
                });
            });

            if (!target) {
                out.push('/* Справочник «' + doc.file + '» пропущен: подходящей таблицы нет. */');
                out.push('');
                return;
            }

            var used = {};
            var mapped = [];
            var ignored = [];
            fields.forEach(function (field) {
                var role = roleOfField(doc, field);
                var attr = matchAttr(target, field, role, byKey, used);
                if (!attr) { ignored.push(field); return; }
                used[attr.tech] = true;
                mapped.push({
                    field: field,
                    attr: attr,
                    role: role,
                    mode: attr.pk ? 'pk' : (attr.fk ? 'lookup' : 'value')
                });
            });

            mapped = mapped.filter(function (m) {
                if (m.mode !== 'lookup') return true;
                var parent = byKey[m.attr.fk];
                var nameAttr = parent ? lookupParentName(parent) : null;
                if (!parent || !nameAttr) {
                    ignored.push(m.field + ' (нет справочника)');
                    return false;
                }
                m.parent = parent;
                m.parentName = nameAttr;
                return true;
            });

            if (!mapped.length) {
                out.push('/* Справочник «' + doc.file + '» пропущен: поля не сопоставлены с таблицей ' + target.tech + '. */');
                out.push('');
                return;
            }

            mapped.sort(function (a, b) {
                return target.attrs.indexOf(a.attr) - target.attrs.indexOf(b.attr);
            });
            count += 1;
            var n = count;

            out.push('/* ------------------------------------------------------------------');
            out.push('   Импорт: ' + doc.file + ' — ' + doc.rows.length + ' записей');
            out.push('   Таблица: dbo.' + target.tech);
            if (ignored.length) {
                out.push('   Не хранятся (нет атрибутов): ' + ignored.join(', '));
            }
            out.push('   ------------------------------------------------------------------ */');
            out.push('DECLARE @json' + n + ' NVARCHAR(MAX) = ' + nstr(JSON.stringify(doc.rows)) + ';');
            out.push('DECLARE @log' + n + ' TABLE ([action] NVARCHAR(10) NOT NULL);');
            out.push('');

            var source = 'OPENJSON(@json' + n + ') WITH (\n' +
                fields.map(function (f) {
                    return '    ' + ident(f) + ' NVARCHAR(MAX) ' + nstr(jsonPath(f));
                }).join(',\n') +
                '\n) AS j';

            var joins = [];
            mapped.forEach(function (m, i) {
                if (m.mode !== 'lookup') return;
                m.alias = 'lk' + n + '_' + (i + 1);
                out.push('INSERT INTO dbo.' + m.parent.tech + ' (' + ident(m.parentName.tech) + ')');
                out.push('SELECT DISTINCT NULLIF(LTRIM(RTRIM(j.' + ident(m.field) + ')), N\'\')');
                out.push('FROM ' + source);
                out.push('WHERE NULLIF(LTRIM(RTRIM(j.' + ident(m.field) + ')), N\'\') IS NOT NULL');
                out.push('  AND NOT EXISTS (SELECT 1 FROM dbo.' + m.parent.tech + ' AS t' +
                    ' WHERE t.' + ident(m.parentName.tech) + ' = NULLIF(LTRIM(RTRIM(j.' + ident(m.field) + ')), N\'\'));');
                out.push('');
                joins.push('JOIN dbo.' + m.parent.tech + ' AS ' + m.alias + ' ON ' +
                    m.alias + '.' + ident(m.parentName.tech) + ' = NULLIF(LTRIM(RTRIM(j.' + ident(m.field) + ')), N\'\')');
            });

            var select = [];
            mapped.forEach(function (m) {
                var expr;
                if (m.mode === 'lookup') {
                    var parentPk = m.parent.attrs.filter(function (x) { return x.pk; })[0];
                    expr = m.alias + '.' + ident(parentPk ? parentPk.tech : m.parent.tech + '_id');
                } else if (m.mode === 'pk' || m.attr.fk) {
                    expr = 'TRY_CAST(j.' + ident(m.field) + ' AS INT)';
                } else {
                    expr = jsonExpr(m.field, m.attr);
                }
                select.push('    ' + expr + ' AS ' + ident(m.attr.tech));
            });

            var pkMapped = mapped.filter(function (m) { return m.mode === 'pk'; })[0] || null;
            var nameMapped = mapped.filter(function (m) { return m.attr.role === 'name'; })[0] || null;
            var match = pkMapped || nameMapped;
            var cols = mapped.map(function (m) { return m.attr.tech; });

            if (pkMapped) out.push('SET IDENTITY_INSERT dbo.' + target.tech + ' ON;');
            out.push('MERGE dbo.' + target.tech + ' AS tgt');
            out.push('USING');
            out.push('(');
            out.push('SELECT');
            out.push(select.join(',\n'));
            out.push('FROM ' + source);
            joins.forEach(function (j) { out.push(j); });
            if (pkMapped) {
                out.push('WHERE TRY_CAST(j.' + ident(pkMapped.field) + ' AS INT) IS NOT NULL');
            }
            out.push(') AS src');
            out.push('ON ' + (match ? 'tgt.' + ident(match.attr.tech) + ' = src.' + ident(match.attr.tech) : '1 = 0'));

            var upd = cols.filter(function (c) { return !match || c !== match.attr.tech; });
            if (upd.length) {
                out.push('WHEN MATCHED THEN UPDATE SET ' +
                    upd.map(function (c) { return ident(c) + ' = src.' + ident(c); }).join(', '));
            }
            out.push('WHEN NOT MATCHED BY TARGET THEN');
            out.push('    INSERT (' + cols.map(ident).join(', ') + ')');
            out.push('    VALUES (' + cols.map(function (c) { return 'src.' + ident(c); }).join(', ') + ')');
            out.push('OUTPUT $action INTO @log' + n + ';');
            if (pkMapped) out.push('SET IDENTITY_INSERT dbo.' + target.tech + ' OFF;');
            out.push('');
            out.push('DECLARE @added' + n + ' INT = (SELECT COUNT(*) FROM @log' + n + ' WHERE [action] = N\'INSERT\');');
            out.push('DECLARE @updated' + n + ' INT = (SELECT COUNT(*) FROM @log' + n + ' WHERE [action] = N\'UPDATE\');');
            out.push('PRINT N\'Импорт «' + String(doc.file).replace(/'/g, '\'\'') + '»: добавлено \'' +
                ' + CAST(@added' + n + ' AS VARCHAR(10)) + N\', обновлено \' + CAST(@updated' + n + ' AS VARCHAR(10)) + N\'.\';');
            out.push('');
            out.push('SELECT * FROM dbo.' + target.tech +
                (pkMapped ? ' ORDER BY ' + ident(pkMapped.attr.tech) : '') + ';');
            out.push('GO');
            out.push('');
        });

        return { lines: out, count: count };
    }

    function database(model, docs, opts) {
        opts = opts || {};
        var db = opts.name || 'ER_Studio';
        var rels = M.relations(model);
        var imports = importLines(model, docs);
        var out = [];

        out.push('/* =====================================================================');
        out.push('   База данных по ER-диаграмме — Задание 2');
        out.push('   ' + String(model.meta.title || 'Информационная система').replace(/^ER-диаграмма:\s*/i, 'ER-диаграмма: '));
        out.push('   Автор: ' + ER.author.full);
        out.push('   СУБД:  Microsoft SQL Server');
        out.push('   Сформировано в ER-Studio.');
        out.push('');
        out.push('   Скрипт создаёт базу ' + db + ', ' + model.entities.length + ' таблиц(ы), ' + rels.length +
            ' связей, ограничения');
        out.push('   целостности и импортирует загруженные JSON-справочники.');
        if (opts.recreate) {
            out.push('   Внимание: база ' + db + ' пересоздаётся — существующие данные удаляются.');
        }
        out.push('   Запускать целиком в SQL Server Management Studio (F5).');
        out.push('   ===================================================================== */');
        out.push('');
        if (opts.recreate) {
            out.push('/* Пересоздание базы: удаляем её целиком, чтобы схема точно');
            out.push('   соответствовала текущей ER-диаграмме (новые таблицы, поля и связи). */');
            out.push('USE master;');
            out.push('GO');
            out.push('IF DB_ID(' + nstr(db) + ') IS NOT NULL');
            out.push('BEGIN');
            out.push('    ALTER DATABASE ' + ident(db) + ' SET SINGLE_USER WITH ROLLBACK IMMEDIATE;');
            out.push('    DROP DATABASE ' + ident(db) + ';');
            out.push('END');
            out.push('GO');
            out.push('');
        }
        out.push('IF DB_ID(' + nstr(db) + ') IS NULL');
        out.push('    CREATE DATABASE ' + ident(db) + ' COLLATE Cyrillic_General_CI_AS;');
        out.push('GO');
        out.push('ALTER DATABASE ' + ident(db) + ' SET RECOVERY SIMPLE;');
        out.push('GO');
        out.push('USE ' + ident(db) + ';');
        out.push('GO');
        out.push('SET NOCOUNT ON;');
        out.push('SET QUOTED_IDENTIFIER ON;');
        out.push('SET ANSI_NULLS ON;');
        out.push('GO');
        out.push('');
        out.push('/* ------------------------------ Таблицы ------------------------------ */');
        out.push('');
        out = out.concat(schemaLines(model));

        if (imports.count) {
            out.push('/* --------------------------- Импорт данных --------------------------- */');
            out.push('');
            out = out.concat(imports.lines);
        } else {
            out.push('/* JSON-справочники не загружены — создана только структура базы. */');
            out.push('');
        }

        out.push('/* ------------------------------ Проверка ----------------------------- */');
        out.push('DECLARE @table_count INT = (SELECT COUNT(*) FROM sys.tables WHERE schema_id = SCHEMA_ID(N\'dbo\'));');
        out.push('DECLARE @fk_count INT = (SELECT COUNT(*) FROM sys.foreign_keys);');
        out.push('PRINT N\'Таблиц: \' + CAST(@table_count AS VARCHAR(10)) + N\', связей: \' + CAST(@fk_count AS VARCHAR(10)) + N\'.\';');
        out.push('');
        out.push('SELECT t.name AS [Таблица], SUM(p.rows) AS [Записей]');
        out.push('FROM sys.tables AS t');
        out.push('JOIN sys.partitions AS p ON p.object_id = t.object_id AND p.index_id IN (0, 1)');
        out.push('WHERE t.schema_id = SCHEMA_ID(N\'dbo\')');
        out.push('GROUP BY t.name');
        out.push('ORDER BY t.name;');
        out.push('GO');

        return out.join('\n');
    }

    /* ------------------------------ Скачивание ------------------------------ */
    function download(filename, content, mime) {
        var blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        setTimeout(function () {
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        }, 100);
    }

    function pngFromSvg(svgString, width, height, filename, cb) {
        var blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var img = new Image();
        img.onload = function () {
            var scale = 2;
            var canvas = document.createElement('canvas');
            canvas.width = width * scale;
            canvas.height = height * scale;
            var ctx = canvas.getContext('2d');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.setTransform(scale, 0, 0, scale, 0, 0);
            ctx.drawImage(img, 0, 0, width, height);
            URL.revokeObjectURL(url);
            canvas.toBlob(function (b) {
                var u = URL.createObjectURL(b);
                var a = document.createElement('a');
                a.href = u;
                a.download = filename;
                document.body.appendChild(a);
                a.click();
                setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(u); }, 100);
                if (cb) cb();
            }, 'image/png');
        };
        img.onerror = function () { URL.revokeObjectURL(url); if (cb) cb(new Error('svg')); };
        img.src = url;
    }

    ER.exporter = {
        drawio: drawio,
        sql: sql,
        database: database,
        download: download,
        pngFromSvg: pngFromSvg,
        PAGES: PAGES
    };
})(typeof globalThis !== 'undefined' ? globalThis : this);
