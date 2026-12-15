/* =====================================================================
   ER-Studio — отрисовка диаграммы в SVG (как в draw.io: таблицы,
   бейджи PK/FK, «вороньи лапки» на стороне «много»).
   ===================================================================== */
(function (global) {
    'use strict';

    var ER = (global.ER = global.ER || {});
    var M = ER.model;
    var L = ER.layout;

    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function anchor(e, side, f) {
        var headH = L.HEAD_H;
        var bodyY = e.y + headH;
        var bodyH = Math.max(e.h - headH, 10);
        if (side === 'left') return { x: e.x, y: bodyY + bodyH * f, dir: 'l' };
        if (side === 'right') return { x: e.x + e.w, y: bodyY + bodyH * f, dir: 'r' };
        if (side === 'top') return { x: e.x + e.w * f, y: e.y, dir: 't' };
        return { x: e.x + e.w * f, y: e.y + e.h, dir: 'b' };
    }

    /* Прокладка связей: сторона выхода зависит от взаимного положения таблиц */
    function route(model) {
        var rels = M.relations(model);
        var byKey = {};
        model.entities.forEach(function (e) { byKey[e.key] = e; });

        var sideUse = {};
        function bump(key, side) {
            sideUse[key] = sideUse[key] || {};
            sideUse[key][side] = (sideUse[key][side] || 0) + 1;
            return sideUse[key][side];
        }

        rels.forEach(function (r) {
            var p = byKey[r.parent], c = byKey[r.child];
            if (!p || !c) { r.skip = true; return; }
            if (c.x >= p.x + p.w - 30) { r.pSide = 'right'; r.cSide = 'left'; }
            else if (c.x + c.w <= p.x + 30) { r.pSide = 'left'; r.cSide = 'right'; }
            else if (c.y >= p.y + p.h / 2) { r.pSide = 'bottom'; r.cSide = 'top'; }
            else { r.pSide = 'top'; r.cSide = 'bottom'; }
            r.pOrder = bump(r.parent, r.pSide);
            r.cOrder = bump(r.child, r.cSide);
        });

        var totals = {};
        rels.forEach(function (r) {
            if (r.skip) return;
            totals[r.parent + ':' + r.pSide] = Math.max(totals[r.parent + ':' + r.pSide] || 0, r.pOrder || 0);
            totals[r.child + ':' + r.cSide] = Math.max(totals[r.child + ':' + r.cSide] || 0, r.cOrder || 0);
        });

        return rels.filter(function (r) { return !r.skip; }).map(function (r) {
            var p = byKey[r.parent], c = byKey[r.child];
            var pN = totals[r.parent + ':' + r.pSide] || 1;
            var pf = r.pOrder / (pN + 1);

            /* Начало связи у дочерней таблицы — на строке внешнего ключа */
            var rowIdx = -1;
            c.attrs.forEach(function (a, i) { if (a.name === r.attr) rowIdx = i; });
            var vertical = r.cSide === 'left' || r.cSide === 'right';
            var cf;
            if (vertical && rowIdx >= 0) {
                var bodyH = c.h - L.HEAD_H;
                cf = (rowIdx * L.ROW_H + L.ROW_H / 2) / Math.max(bodyH, 1);
                cf = Math.min(Math.max(cf, 0.06), 0.94);
                /* если на этой стороне несколько связей — слегка разводим */
                var cn = totals[r.child + ':' + r.cSide] || 1;
                if (cn > 1) cf = cf * 0.8 + (r.cOrder / (cn + 1)) * 0.2;
            } else {
                var cn2 = totals[r.child + ':' + r.cSide] || 1;
                cf = r.cOrder / (cn2 + 1);
            }

            var a1 = anchor(p, r.pSide, pf);
            var a2 = anchor(c, r.cSide, cf);

            var pts = [];
            if ((r.pSide === 'right' && r.cSide === 'left') || (r.pSide === 'left' && r.cSide === 'right')) {
                var mx = (a1.x + a2.x) / 2;
                pts = [[a1.x, a1.y], [mx, a1.y], [mx, a2.y], [a2.x, a2.y]];
            } else if ((r.pSide === 'bottom' && r.cSide === 'top') || (r.pSide === 'top' && r.cSide === 'bottom')) {
                var my = (a1.y + a2.y) / 2;
                pts = [[a1.x, a1.y], [a1.x, my], [a2.x, my], [a2.x, a2.y]];
            } else {
                pts = [[a1.x, a1.y], [a2.x, a2.y]];
            }

            return {
                from: r.parent, to: r.child, attr: r.attr, card: r.card,
                pts: pts, pDir: a1.dir, cDir: a2.dir
            };
        });
    }

    function polyline(pts) {
        var d = 'M' + pts[0][0] + ',' + pts[0][1];
        for (var i = 1; i < pts.length; i++) d += ' L' + pts[i][0] + ',' + pts[i][1];
        return d;
    }

    function manyEnd(x, y, dir) {
        var o = 11, s = 7, d = '';
        var lines;
        if (dir === 'l') lines = [[x - o, y - s, x, y], [x - o, y, x, y], [x - o, y + s, x, y]];
        else if (dir === 'r') lines = [[x + o, y - s, x, y], [x + o, y, x, y], [x + o, y + s, x, y]];
        else if (dir === 't') lines = [[x - s, y - o, x, y], [x, y - o, x, y], [x + s, y - o, x, y]];
        else lines = [[x - s, y + o, x, y], [x, y + o, x, y], [x + s, y + o, x, y]];
        lines.forEach(function (l) { d += 'M' + l[0] + ',' + l[1] + ' L' + l[2] + ',' + l[3] + ' '; });
        return d;
    }

    function oneEnd(x, y, dir) {
        var off = 9, s = 7;
        if (dir === 'r') return 'M' + (x + off) + ',' + (y - s) + ' L' + (x + off) + ',' + (y + s);
        if (dir === 'l') return 'M' + (x - off) + ',' + (y - s) + ' L' + (x - off) + ',' + (y + s);
        if (dir === 'b') return 'M' + (x - s) + ',' + (y + off) + ' L' + (x + s) + ',' + (y + off);
        return 'M' + (x - s) + ',' + (y - off) + ' L' + (x + s) + ',' + (y - off);
    }

    function table(entity, opts) {
        var selected = opts.selected === entity.key;
        var head = L.HEAD_H, row = L.ROW_H, w = entity.w, h = entity.h;
        var out = [];
        out.push('<g class="tbl' + (selected ? ' sel' : '') + '" data-entity="' + esc(entity.key) + '" transform="translate(' + entity.x + ',' + entity.y + ')">');
        out.push('<rect class="tbl-bg" x="0" y="0" width="' + w + '" height="' + h + '" rx="0"/>');
        out.push('<rect class="tbl-head" x="0" y="0" width="' + w + '" height="' + head + '"/>');
        var titleY = opts.showTech ? 15 : 21;
        out.push('<text class="tbl-title" x="' + (w / 2) + '" y="' + titleY + '" text-anchor="middle">' + esc(entity.name) + '</text>');
        if (opts.showTech) {
            out.push('<text class="tbl-tech" x="' + (w / 2) + '" y="' + 28 + '" text-anchor="middle">' + esc(entity.tech) + '</text>');
        }
        out.push('<line class="divider" x1="' + L.BADGE_W + '" y1="' + head + '" x2="' + L.BADGE_W + '" y2="' + h + '"/>');

        entity.attrs.forEach(function (a, i) {
            var y = head + i * row;
            out.push('<line class="row-sep" x1="0" y1="' + y + '" x2="' + w + '" y2="' + y + '"/>');
            if (a.pk || a.fk) {
                out.push('<text class="badge" x="' + (L.BADGE_W / 2) + '" y="' + (y + row / 2 + 4) + '" text-anchor="middle">' + (a.pk ? 'PK' : 'FK') + '</text>');
            }
            out.push('<text class="attr' + (a.pk ? ' pk' : '') + '" x="' + (L.BADGE_W + 8) + '" y="' + (y + row / 2 + 4) + '">' + esc(a.name) + '</text>');
        });
        out.push('</g>');
        return out.join('');
    }

    function svg(model, opts) {
        opts = opts || {};
        var size = opts.size || { width: 1200, height: 800 };
        var showTech = !!opts.showTech;
        var out = [];
        out.push('<svg xmlns="http://www.w3.org/2000/svg" class="erdiagram" width="' + size.width + '" height="' + size.height + '" viewBox="0 0 ' + size.width + ' ' + size.height + '">');
        /* Стили встроены: файл .svg и PNG остаются самодостаточными. */
        out.push('<style>' +
            '.tbl-bg{fill:#ffffff;stroke:#2b2b2b;stroke-width:1.2}' +
            '.tbl-head{fill:#f1f4f8;stroke:#2b2b2b;stroke-width:1.2}' +
            '.tbl-title{font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;font-size:13px;font-weight:700;fill:#1f2430}' +
            '.tbl-tech{font-family:Consolas,monospace;font-size:10px;fill:#8a93a3}' +
            '.divider{stroke:#2b2b2b;stroke-width:1.2}' +
            '.row-sep{stroke:#c8ccd4;stroke-width:.8}' +
            '.badge{font-family:-apple-system,Segoe UI,Arial,sans-serif;font-size:9px;font-weight:700;fill:#6b7280;letter-spacing:.3px}' +
            '.attr{font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;font-size:12.5px;fill:#1f2430}' +
            '.attr.pk{font-weight:600}' +
            '.edge,.crow,.one{fill:none;stroke:#2b2b2b;stroke-width:1.2}' +
            '.tbl.sel .tbl-bg,.tbl.sel .tbl-head{stroke:#2f6fd0;stroke-width:2}' +
            '.legend text{font-family:-apple-system,Segoe UI,Arial,sans-serif;font-size:11px;fill:#8a93a3}' +
            '</style>');
        out.push('<defs><pattern id="ergrid" width="20" height="20" patternUnits="userSpaceOnUse">' +
            '<path d="M 20 0 L 0 0 0 20" fill="none" stroke="#dfe6ef" stroke-width="1"/></pattern></defs>');
        out.push('<rect x="0" y="0" width="100%" height="100%" fill="#ffffff"/>');
        if (opts.grid !== false) out.push('<rect x="0" y="0" width="100%" height="100%" fill="url(#ergrid)"/>');

        /* Основной маршрутизатор — A* (router.js); при его отсутствии — простой Г-маршрут. */
        var edges = (ER.router && typeof ER.router.route === 'function') ? ER.router.route(model) : route(model);
        out.push('<g class="edges">');
        edges.forEach(function (e) {
            out.push('<path class="edge" d="' + polyline(e.pts) + '"/>');
            var last = e.pts[e.pts.length - 1];
            var first = e.pts[0];
            out.push('<path class="crow" d="' + manyEnd(last[0], last[1], e.cDir) + '"/>');
            out.push('<path class="one" d="' + oneEnd(first[0], first[1], e.pDir) + '"/>');
        });
        out.push('</g>');

        out.push('<g class="tables">');
        model.entities.forEach(function (e) { out.push(table(e, opts)); });
        out.push('</g>');

        if (opts.legend) {
            out.push('<g class="legend"><text x="30" y="' + (size.height - 22) + '">' +
                esc(opts.legend) + '</text></g>');
        }
        out.push('</svg>');
        return out.join('');
    }

    ER.render = { svg: svg, route: route, esc: esc };
})(typeof globalThis !== 'undefined' ? globalThis : this);
