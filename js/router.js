/* =====================================================================
   ER-Studio — ортогональная трассировка связей.
   Простой A* по сетке 8 px с обходом таблиц и штрафом за поворот,
   чтобы линии не проходили «сквозь» прямоугольники.
   ===================================================================== */
(function (global) {
    'use strict';

    var ER = (global.ER = global.ER || {});
    var L = ER.layout;
    var CELL = 8;

    function anchor(e, side, f) {
        var bodyY = e.y + L.HEAD_H;
        var bodyH = Math.max(e.h - L.HEAD_H, 10);
        if (side === 'left') return { x: e.x, y: bodyY + bodyH * f, dir: 'l' };
        if (side === 'right') return { x: e.x + e.w, y: bodyY + bodyH * f, dir: 'r' };
        if (side === 'top') return { x: e.x + e.w * f, y: e.y, dir: 't' };
        return { x: e.x + e.w * f, y: e.y + e.h, dir: 'b' };
    }

    function dirIndex(d) {
        return { r: 0, d: 1, b: 1, l: 2, u: 3, t: 3 }[d];
    }

    function step(dir) {
        return [[1, 0], [0, 1], [-1, 0], [0, -1]][dir];
    }

    /* --------------------------------- A* ---------------------------------- */
    function astar(W, H, blocked, usage, start, goal, startDir) {
        var total = W * H * 4;
        var g = new Float64Array(total);
        var prev = new Int32Array(total);
        for (var i = 0; i < total; i++) { g[i] = Infinity; prev[i] = -1; }

        var heap = [];
        function push(node, f) {
            heap.push({ n: node, f: f });
            var i = heap.length - 1;
            while (i > 0) {
                var p = (i - 1) >> 1;
                if (heap[p].f <= heap[i].f) break;
                var t = heap[p]; heap[p] = heap[i]; heap[i] = t;
                i = p;
            }
        }
        function pop() {
            var top = heap[0];
            var last = heap.pop();
            if (heap.length) {
                heap[0] = last;
                var i = 0;
                for (;;) {
                    var l = i * 2 + 1, r = l + 1, m = i;
                    if (l < heap.length && heap[l].f < heap[m].f) m = l;
                    if (r < heap.length && heap[r].f < heap[m].f) m = r;
                    if (m === i) break;
                    var t = heap[m]; heap[m] = heap[i]; heap[i] = t;
                    i = m;
                }
            }
            return top;
        }

        var s = (start.y * W + start.x) * 4 + startDir;
        g[s] = 0;
        push(s, 0);

        var goalMin = Infinity, goalNode = -1;

        while (heap.length) {
            var cur = pop();
            var node = cur.n;
            if (cur.f > g[node] + Math.abs(cur.n % 4) + 1e9) break; /* защита от мусора */
            var x = Math.floor(node / 4) % W;
            var y = Math.floor(node / 4 / W);
            var dir = node % 4;

            if (x === goal.x && y === goal.y) {
                if (g[node] < goalMin) { goalMin = g[node]; goalNode = node; }
                break;
            }

            for (var d = 0; d < 4; d++) {
                var st = step(d);
                var nx = x + st[0], ny = y + st[1];
                if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
                var cell = ny * W + nx;
                if (blocked[cell]) continue;
                var turn = (d === dir) ? 0 : 3.2;
                var cost = 1 + turn + (usage[cell] || 0) * 0.6;
                var nn = cell * 4 + d;
                var ng = g[node] + cost;
                if (ng < g[nn] - 1e-9) {
                    g[nn] = ng;
                    prev[nn] = node;
                    var h = Math.abs(nx - goal.x) + Math.abs(ny - goal.y);
                    push(nn, ng + h);
                }
            }
        }

        if (goalNode < 0) return null;

        var path = [];
        var n = goalNode;
        while (n >= 0) {
            path.push({ x: Math.floor(n / 4) % W, y: Math.floor(n / 4 / W) });
            n = prev[n];
        }
        path.reverse();
        return path;
    }

    /* ------------------------------- Трассировка ---------------------------- */
    function same(a, b) {
        return Math.abs(a[0] - b[0]) < 0.5 && Math.abs(a[1] - b[1]) < 0.5;
    }

    function simplify(pts) {
        var r = [];
        pts.forEach(function (p) {
            if (!r.length || !same(r[r.length - 1], p)) r.push(p);
        });
        var out = [r[0]];
        for (var i = 1; i < r.length - 1; i++) {
            var a = out[out.length - 1], b = r[i], c = r[i + 1];
            var col = (Math.abs(a[0] - b[0]) < .5 && Math.abs(b[0] - c[0]) < .5) ||
                (Math.abs(a[1] - b[1]) < .5 && Math.abs(b[1] - c[1]) < .5);
            if (!col) out.push(b);
        }
        if (r.length > 1) out.push(r[r.length - 1]);
        return out;
    }

    function route(model) {
        var rels = ER.model.relations(model);
        var byKey = {};
        model.entities.forEach(function (e) { byKey[e.key] = e; });

        var maxX = 0, maxY = 0;
        model.entities.forEach(function (e) {
            maxX = Math.max(maxX, e.x + e.w);
            maxY = Math.max(maxY, e.y + e.h);
        });
        var W = Math.ceil((maxX + 60) / CELL);
        var H = Math.ceil((maxY + 60) / CELL);
        var blocked = new Uint8Array(W * H);
        var usage = new Uint8Array(W * H);

        model.entities.forEach(function (e) {
            var x0 = Math.floor((e.x - 5) / CELL), x1 = Math.ceil((e.x + e.w + 5) / CELL);
            var y0 = Math.floor((e.y - 5) / CELL), y1 = Math.ceil((e.y + e.h + 5) / CELL);
            for (var y = Math.max(0, y0); y < Math.min(H, y1); y++) {
                for (var x = Math.max(0, x0); x < Math.min(W, x1); x++) {
                    blocked[y * W + x] = 1;
                }
            }
        });

        var sideUse = {};
        function bump(key, side) {
            sideUse[key] = sideUse[key] || {};
            sideUse[key][side] = (sideUse[key][side] || 0) + 1;
            return sideUse[key][side];
        }

        var prepared = [];
        rels.forEach(function (r) {
            var p = byKey[r.parent], c = byKey[r.child];
            if (!p || !c) return;
            if (c.x >= p.x + p.w - 30) { r.pSide = 'right'; r.cSide = 'left'; }
            else if (c.x + c.w <= p.x + 30) { r.pSide = 'left'; r.cSide = 'right'; }
            else if (c.y >= p.y + p.h / 2) { r.pSide = 'bottom'; r.cSide = 'top'; }
            else { r.pSide = 'top'; r.cSide = 'bottom'; }
            r.pOrder = bump(r.parent, r.pSide);
            r.cOrder = bump(r.child, r.cSide);
            prepared.push(r);
        });

        var totals = {};
        prepared.forEach(function (r) {
            totals[r.parent + ':' + r.pSide] = Math.max(totals[r.parent + ':' + r.pSide] || 0, r.pOrder);
            totals[r.child + ':' + r.cSide] = Math.max(totals[r.child + ':' + r.cSide] || 0, r.cOrder);
        });

        var out = [];
        prepared.forEach(function (r) {
            var p = byKey[r.parent], c = byKey[r.child];
            var pN = totals[r.parent + ':' + r.pSide] || 1;
            var pf = r.pOrder / (pN + 1);

            var rowIdx = 0;
            c.attrs.forEach(function (a, i) { if (a.name === r.attr) rowIdx = i; });
            var bodyH = c.h - L.HEAD_H;
            var cf = Math.min(Math.max((rowIdx * L.ROW_H + L.ROW_H / 2) / Math.max(bodyH, 1), 0.08), 0.92);

            var a1 = anchor(p, r.pSide, pf);
            var a2 = anchor(c, r.cSide, cf);
            var d1 = step(dirIndex(a1.dir));
            var d2 = step(dirIndex(a2.dir));

            var start = {
                x: Math.min(W - 1, Math.max(0, Math.round((a1.x + d1[0] * 2.2 * CELL) / CELL))),
                y: Math.min(H - 1, Math.max(0, Math.round((a1.y + d1[1] * 2.2 * CELL) / CELL)))
            };
            var goal = {
                x: Math.min(W - 1, Math.max(0, Math.round((a2.x + d2[0] * 2.2 * CELL) / CELL))),
                y: Math.min(H - 1, Math.max(0, Math.round((a2.y + d2[1] * 2.2 * CELL) / CELL)))
            };

            /* точки входа/выхода не считаем препятствием */
            var freeCells = [start, goal];
            freeCells.forEach(function (pt) {
                for (var dy = -1; dy <= 1; dy++) {
                    for (var dx = -1; dx <= 1; dx++) {
                        var x = pt.x + dx, y = pt.y + dy;
                        if (x >= 0 && y >= 0 && x < W && y < H) blocked[y * W + x] = 0;
                    }
                }
            });

            var cells = astar(W, H, blocked, usage, start, goal, dirIndex(a1.dir));
            if (!cells) {
                /* запасной вариант — прямой Г-образный маршрут */
                var midX = (a1.x + a2.x) / 2;
                out.push({
                    from: r.parent, to: r.child, attr: r.attr, card: r.card,
                    pts: [[a1.x, a1.y], [midX, a1.y], [midX, a2.y], [a2.x, a2.y]],
                    pDir: a1.dir, cDir: a2.dir
                });
                return;
            }

            cells.forEach(function (pt) { usage[pt.y * W + pt.x]++; });

            var pts = cells.map(function (pt) {
                return [pt.x * CELL + CELL / 2, pt.y * CELL + CELL / 2];
            });

            /* убираем внутренние точки, стоящие на одной прямой */
            var inner = [];
            for (var i = 1; i < pts.length - 1; i++) {
                var a = inner.length ? inner[inner.length - 1] : pts[i - 1];
                var b = pts[i], c2 = pts[i + 1];
                var collinear = (Math.abs(a[0] - b[0]) < .5 && Math.abs(b[0] - c2[0]) < .5) ||
                    (Math.abs(a[1] - b[1]) < .5 && Math.abs(b[1] - c2[1]) < .5);
                if (!collinear) inner.push(b);
            }

            /* подводим трассу к границам таблиц строго по нормали */
            var seq = [[a1.x, a1.y]];
            if (inner.length) {
                var p0 = (a1.dir === 'l' || a1.dir === 'r')
                    ? [inner[0][0], a1.y] : [a1.x, inner[0][1]];
                seq.push(p0);
                for (var j = 0; j < inner.length; j++) seq.push(inner[j]);
                var lastIn = inner[inner.length - 1];
                var pl = (a2.dir === 'l' || a2.dir === 'r')
                    ? [lastIn[0], a2.y] : [a2.x, lastIn[1]];
                seq.push(pl);
            } else if (Math.abs(a1.x - a2.x) > 0.5 && Math.abs(a1.y - a2.y) > 0.5) {
                /* короткая трасса без промежуточных узлов — добавляем излом */
                if (a1.dir === 'l' || a1.dir === 'r') seq.push([a2.x, a1.y]);
                else seq.push([a1.x, a2.y]);
            }
            seq.push([a2.x, a2.y]);
            var simple = simplify(seq);

            out.push({
                from: r.parent, to: r.child, attr: r.attr, card: r.card,
                pts: simple, pDir: a1.dir, cDir: a2.dir
            });
        });

        return out;
    }

    ER.router = { route: route, CELL: CELL };
})(typeof globalThis !== 'undefined' ? globalThis : this);
