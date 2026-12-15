/* =====================================================================
   ER-Studio — автоматическая раскладка диаграммы.
   Сущности распределяются по слоям (родитель → потомок), внутри слоя
   упорядочиваются по barycenter, затем связи прокладываются «по-эрному».
   ===================================================================== */
(function (global) {
    'use strict';

    var ER = (global.ER = global.ER || {});
    var M = ER.model;

    var PAD_X = 16;
    var HEAD_H = 34;
    var ROW_H = 24;
    var BADGE_W = 34;
    var GAP_X = 90;
    var GAP_Y = 28;

    function textWidth(s, size) {
        s = String(s || '');
        var w = 0;
        for (var i = 0; i < s.length; i++) {
            var ch = s.charAt(i);
            if (/[а-яё]/i.test(ch)) w += 0.58;
            else if (/[А-ЯЁ]/.test(ch)) w += 0.66;
            else if (/[iIlj.,:;'!|]/.test(ch)) w += 0.28;
            else if (/[mwMWШЩЮ]/.test(ch)) w += 0.86;
            else w += 0.54;
        }
        return w * (size || 13);
    }

    function measure(entity, showTech) {
        var title = entity.name;
        var sub = showTech ? ' ' + entity.tech : '';
        var maxW = textWidth(title, 13) + textWidth(sub, 10) + 40;
        entity.attrs.forEach(function (a) {
            var label = (a.pk ? 'PK  ' : a.fk ? 'FK  ' : '') + a.name;
            var w = BADGE_W + textWidth(label, 12.5) + PAD_X;
            if (w > maxW) maxW = w;
        });
        entity.w = Math.max(180, Math.round(maxW / 10) * 10 + 10);
        entity.h = HEAD_H + entity.attrs.length * ROW_H;
    }

    function apply(model, options) {
        options = options || {};
        var entities = model.entities;
        if (!entities.length) return { width: 400, height: 300 };

        entities.forEach(function (e) { measure(e, options.showTech); });

        /* --- Слои: самый длинный путь от корня --- */
        var byKey = {};
        entities.forEach(function (e) { byKey[e.key] = e; });
        var rels = M.relations(model);
        var incoming = {}, outgoing = {};
        entities.forEach(function (e) { incoming[e.key] = []; outgoing[e.key] = []; });
        rels.forEach(function (r) {
            if (!incoming[r.child] || !outgoing[r.parent]) return;
            incoming[r.child].push(r.parent);
            outgoing[r.parent].push(r.child);
        });

        var rank = {};
        entities.forEach(function (e) { rank[e.key] = 0; });
        for (var pass = 0; pass < entities.length + 2; pass++) {
            var changed = false;
            rels.forEach(function (r) {
                if (rank[r.child] < rank[r.parent] + 1 && rank[r.parent] + 1 < entities.length) {
                    rank[r.child] = rank[r.parent] + 1;
                    changed = true;
                }
            });
            if (!changed) break;
        }

        /* --- Группировка по слоям и упорядочивание --- */
        var layers = [];
        entities.forEach(function (e) {
            var k = rank[e.key] || 0;
            (layers[k] = layers[k] || []).push(e);
        });
        layers = layers.filter(function (l) { return l && l.length; });

        var orderIndex = {};
        entities.forEach(function (e, i) { orderIndex[e.key] = i; });

        for (var sweep = 0; sweep < 3; sweep++) {
            layers.forEach(function (layer, li) {
                if (sweep === 0 && li === 0) return;
                layer.sort(function (a, b) {
                    var fa = incoming[a.key], fb = incoming[b.key];
                    var va = fa.length ? fa.reduce(function (s, k) { return s + posIn(layers, k); }, 0) / fa.length : orderIndex[a.key];
                    var vb = fb.length ? fb.reduce(function (s, k) { return s + posIn(layers, k); }, 0) / fb.length : orderIndex[b.key];
                    return va - vb;
                });
            });
        }

        function posIn(ls, key) {
            for (var i = 0; i < ls.length; i++) {
                for (var j = 0; j < ls[i].length; j++) if (ls[i][j].key === key) return i * 100 + j;
            }
            return 0;
        }

        /* --- Координаты --- */
        var cursorX = 30;
        var maxH = 0;
        layers.forEach(function (layer) {
            var colW = 0;
            layer.forEach(function (e) { colW = Math.max(colW, e.w); });
            var totalH = layer.reduce(function (s, e) { return s + e.h; }, 0) + (layer.length - 1) * GAP_Y;
            maxH = Math.max(maxH, totalH);
            layer.__x = cursorX;
            layer.__w = colW;
            layer.__h = totalH;
            cursorX += colW + GAP_X;
        });

        layers.forEach(function (layer) {
            var y = 30 + (maxH - layer.__h) / 2;
            layer.forEach(function (e) {
                e.x = Math.round(layer.__x + (layer.__w - e.w) / 2);
                e.y = Math.round(y);
                y += e.h + GAP_Y;
            });
        });

        var width = cursorX - GAP_X + 30;
        var height = Math.max(maxH + 60, 320);

        return { width: Math.round(width), height: Math.round(height), layers: layers.length };
    }

    ER.layout = { apply: apply, measure: measure, textWidth: textWidth, HEAD_H: HEAD_H, ROW_H: ROW_H, BADGE_W: BADGE_W };
})(typeof globalThis !== 'undefined' ? globalThis : this);
