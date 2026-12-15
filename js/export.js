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
        download: download,
        pngFromSvg: pngFromSvg,
        PAGES: PAGES
    };
})(typeof globalThis !== 'undefined' ? globalThis : this);
