/* =====================================================================
   ER-Studio — интерфейс приложения.
   ===================================================================== */
(function () {
    'use strict';

    var ER = window.ER;
    var M = ER.model;
    var $ = function (id) { return document.getElementById(id); };

    var savedPage = 'A3';
    try { savedPage = localStorage.getItem('er:page') || 'A3'; } catch (e) { /* файловый протокол */ }

    var state = {
        docs: [],
        model: M.create({ title: 'Новая модель', sources: [], notes: [] }),
        size: { width: 900, height: 600 },
        selected: null,
        zoom: 1,
        showTech: false,
        grid: true,
        page: savedPage
    };

    var els = {};

    /* ------------------------------ Утилиты UI ------------------------------ */
    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function toast(text, kind) {
        var t = document.createElement('div');
        t.className = 'toast ' + (kind || '');
        t.textContent = text;
        document.body.appendChild(t);
        setTimeout(function () { t.classList.add('show'); }, 10);
        setTimeout(function () {
            t.classList.remove('show');
            setTimeout(function () { t.remove(); }, 300);
        }, 2600);
    }

    /* --------------------------- Чтение файлов ------------------------------ */
    function readFile(file) {
        return new Promise(function (resolve, reject) {
            var name = file.name || 'file';
            var reader = new FileReader();
            if (/\.json$/i.test(name)) {
                reader.onload = function () {
                    try { resolve(ER.parse.jsonToDocs(String(reader.result), name)); }
                    catch (e) { reject(e); }
                };
                reader.onerror = reject;
                reader.readAsText(file, 'utf-8');
            } else if (/\.(xlsx|xls|csv)$/i.test(name)) {
                reader.onload = function () {
                    try {
                        var wb = XLSX.read(new Uint8Array(reader.result), { type: 'array', cellDates: true });
                        resolve(ER.parse.workbookToDocs(XLSX, wb, name));
                    } catch (e) { reject(e); }
                };
                reader.onerror = reject;
                reader.readAsArrayBuffer(file);
            } else {
                reject(new Error('Формат не поддерживается: ' + name));
            }
        });
    }

    function addFiles(files) {
        var list = Array.prototype.slice.call(files || []);
        if (!list.length) return;
        Promise.all(list.map(function (f) {
            return readFile(f).catch(function (e) {
                toast('Не удалось прочитать «' + f.name + '»: ' + e.message, 'err');
                return [];
            });
        })).then(function (results) {
            results.forEach(function (docs) {
                state.docs = state.docs.concat(docs);
            });
            rebuild();
            if (state.docs.length) toast('Загружено файлов: ' + list.length, 'ok');
        });
    }

    /* --------------------------- Сборка модели ------------------------------ */
    function rebuild() {
        state.model = ER.analyze.buildModel(state.docs, { page: state.page });
        state.selected = state.model.entities.length ? state.model.entities[0].key : null;
        relayout();
        saveLocal();
        fitSoon();
    }

    function relayout() {
        state.size = ER.layout.apply(state.model, { showTech: state.showTech });
        updateAll();
        fitZoom();
    }

    function remeasure() {
        state.model.entities.forEach(function (e) { ER.layout.measure(e, state.showTech); });
        updateAll();
    }

    function bounds() {
        var w = 0, h = 0;
        state.model.entities.forEach(function (e) {
            w = Math.max(w, e.x + e.w);
            h = Math.max(h, e.y + e.h);
        });
        return { width: Math.max(700, Math.round(w + 40)), height: Math.max(420, Math.round(h + 50)) };
    }

    /* ------------------------------ Отрисовка ------------------------------- */
    function updateAll() {
        updateFiles();
        updateEntities();
        updateEditor();
        updateChecks();
        renderDiagram();
        saveLocal();
    }

    function renderDiagram() {
        /* страховка для моделей без координат (старый JSON, новая таблица) */
        var slot = 0;
        state.model.entities.forEach(function (e) {
            if (!isFinite(e.x) || !isFinite(e.y)) {
                if (!isFinite(e.w) || !isFinite(e.h)) ER.layout.measure(e, state.showTech);
                e.x = 30 + (slot % 3) * 260;
                e.y = 30 + Math.floor(slot / 3) * 240;
                slot++;
            }
        });
        state.size = bounds();
        var svg = ER.render.svg(state.model, {
            size: state.size,
            showTech: state.showTech,
            grid: state.grid,
            selected: state.selected
        });
        els.diagram.innerHTML = svg;
        els.diagram.style.transform = 'scale(' + state.zoom + ')';
        els.zoomLabel.textContent = Math.round(state.zoom * 100) + '%';
        els.stat.textContent = state.model.entities.length + ' таблиц · ' +
            M.relations(state.model).length + ' связей';
        els.empty.style.display = state.model.entities.length ? 'none' : 'flex';
    }

    function fitZoom() {
        var box = els.stageBody.getBoundingClientRect();
        if (!box.width) return;
        var z = Math.min((box.width - 48) / state.size.width, (box.height - 48) / state.size.height, 1);
        state.zoom = Math.max(0.25, Math.round(z * 20) / 20);
        renderDiagram();
    }

    /* Первый кадр иногда приходит с нулевым размером сцены — повторяем подгонку. */
    function fitSoon() {
        [0, 120, 400].forEach(function (ms) {
            setTimeout(function () {
                if (state.model.entities.length) fitZoom();
            }, ms);
        });
    }

    function updateFiles() {
        els.filesCount.textContent = state.docs.length;
        if (!state.docs.length) {
            els.files.innerHTML = '<div class="muted">Файлы не загружены</div>';
            return;
        }
        els.files.innerHTML = state.docs.map(function (d, i) {
            var kind = ER.analyze.classify(d);
            var extra = d.sections && d.sections.length ? d.sections.length + ' табл.' : (d.rowCount ? d.rowCount + ' записей' : '');
            return '<div class="file-chip">' +
                '<div class="file-main"><span class="file-name">' + esc(d.file) + '</span>' +
                '<span class="file-kind">' + esc(kind.name) + (extra ? ' · ' + extra : '') + '</span></div>' +
                '<button class="x" data-file="' + i + '" title="Убрать">×</button></div>';
        }).join('');
    }

    function updateEntities() {
        els.entCount.textContent = state.model.entities.length;
        if (!state.model.entities.length) {
            els.entities.innerHTML = '<div class="muted">Сущности появятся после загрузки файлов</div>';
            return;
        }
        els.entities.innerHTML = state.model.entities.map(function (e) {
            var pk = e.attrs.filter(function (a) { return a.pk; }).length;
            var fk = e.attrs.filter(function (a) { return a.fk; }).length;
            return '<button class="ent-row' + (state.selected === e.key ? ' active' : '') + '" data-ent="' + esc(e.key) + '">' +
                '<span class="ent-name">' + esc(e.name) + '</span>' +
                '<span class="ent-meta">' + e.attrs.length + ' атр.' + (pk ? ' · PK' : ' · нет PK') + (fk ? ' · FK ' + fk : '') + '</span>' +
                '</button>';
        }).join('');
    }

    function srcHtml(e) {
        if (!e.src || !e.src.length) {
            var msg = e.origin === 'manual'
                ? 'Таблица добавлена вручную.'
                : 'Прямого источника в файлах нет: значения собираются из других таблиц.';
            return '<div class="src"><h4>Откуда данные</h4><div class="muted">' + msg + '</div></div>';
        }
        return '<div class="src"><h4>Откуда данные</h4><ul>' +
            e.src.map(function (s) {
                return '<li><b>' + esc(s.file) + '</b>' +
                    (s.detail ? ' — ' + esc(s.detail) : '') + '</li>';
            }).join('') + '</ul></div>';
    }

    function updateEditor() {
        var e = state.model.entities.filter(function (x) { return x.key === state.selected; })[0];
        if (!e) { els.editorPanel.innerHTML = '<h3>Свойства</h3><div class="muted">Выберите таблицу на диаграмме</div>'; return; }

        var rows = e.attrs.map(function (a, i) {
            var key = a.pk ? 'pk' : (a.fk ? 'fk' : '');
            var html = '<div class="attr-row">' +
                '<select class="akey k-' + (key || 'none') + '" data-act="akey" data-i="' + i + '">' +
                '<option value=""' + (key === '' ? ' selected' : '') + '>—</option>' +
                '<option value="pk"' + (key === 'pk' ? ' selected' : '') + '>PK</option>' +
                '<option value="fk"' + (key === 'fk' ? ' selected' : '') + '>FK</option>' +
                '</select>' +
                '<input class="aname" data-act="aname" data-i="' + i + '" value="' + esc(a.name) + '">' +
                '<button class="x" data-act="adel" data-i="' + i + '" title="Удалить">×</button>' +
                '</div>';
            if (a.fk) {
                html += '<div class="fk-row"><span>→</span><select data-act="afk" data-i="' + i + '">' +
                    state.model.entities.filter(function (t) { return t.key !== e.key; }).map(function (t) {
                        return '<option value="' + esc(t.key) + '"' + (t.key === a.fk ? ' selected' : '') + '>' + esc(t.name) + '</option>';
                    }).join('') + '</select></div>';
            }
            html += '<div class="attr-tech">' + esc(a.tech) + (a.unique ? ' · UNIQUE' : '') + '</div>';
            return html;
        }).join('');

        els.editorPanel.innerHTML =
            '<h3>Свойства таблицы</h3>' +
            '<label class="field"><span>Название</span><input id="edName" value="' + esc(e.name) + '"></label>' +
            '<label class="field"><span>Имя в БД</span><input id="edTech" value="' + esc(e.tech) + '"></label>' +
            srcHtml(e) +
            '<div class="attrs">' + (rows || '<div class="muted">Нет атрибутов</div>') + '</div>' +
            '<div class="editor-actions">' +
            '<button class="btn small" data-act="aadd">+ атрибут</button>' +
            '<button class="btn small danger" data-act="edel">Удалить таблицу</button>' +
            '</div>';
    }

    function updateChecks() {
        var problems = M.validate(state.model);
        els.checks.innerHTML = problems.map(function (p) {
            return '<div class="check ' + p.level + '"><span class="dot"></span>' + esc(p.text) + '</div>';
        }).join('');
    }

    /* ----------------------------- Сохранение ------------------------------- */
    var saveTimer = null;
    function saveLocal() {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(function () {
            try {
                localStorage.setItem('er:model', JSON.stringify(state.model));
                localStorage.setItem('er:page', state.page);
            } catch (e) { /* переполнение хранилища — не критично */ }
        }, 400);
    }

    function loadLocal() {
        try {
            var raw = localStorage.getItem('er:model');
            if (!raw) return false;
            var m = JSON.parse(raw);
            if (!m || !Array.isArray(m.entities)) return false;
            state.model = m;
            state.selected = m.entities.length ? m.entities[0].key : null;
            remeasure();
            fitZoom();
            return true;
        } catch (e) { return false; }
    }

    /* ------------------------------ Экспорт --------------------------------- */
    function baseName() {
        return 'ER-диаграмма';
    }

    function requireModel() {
        if (state.model.entities.length) return true;
        toast('Сначала загрузите документы', 'err');
        return false;
    }

    function exportDrawio() {
        if (!requireModel()) return;
        var xml = ER.exporter.drawio(state.model, { page: state.page, showTech: state.showTech });
        ER.exporter.download(baseName() + '.drawio', xml, 'application/xml;charset=utf-8');
        toast('Файл .drawio скачан — открывается в app.diagrams.net', 'ok');
    }

    function exportSvg() {
        if (!requireModel()) return;
        var svg = ER.render.svg(state.model, {
            size: state.size, showTech: state.showTech, grid: false, legend: legendText()
        });
        ER.exporter.download(baseName() + '.svg', svg, 'image/svg+xml;charset=utf-8');
    }

    function exportPng() {
        if (!requireModel()) return;
        var svg = ER.render.svg(state.model, {
            size: state.size, showTech: state.showTech, grid: false, legend: legendText()
        });
        ER.exporter.pngFromSvg(svg, state.size.width, state.size.height, baseName() + '.png');
    }

    function legendText() {
        return 'ER-Studio · ' + ER.author.full + ' · PK — первичный ключ · FK — внешний ключ · «воронья лапка» — сторона «много» (1:N)';
    }

    function exportSql() {
        if (!requireModel()) return;
        ER.exporter.download('schema.sql', ER.exporter.sql(state.model), 'text/plain;charset=utf-8');
        toast('SQL-скрипт скачан', 'ok');
    }

    function jsonDirCount() {
        return (state.docs || []).filter(function (d) {
            return d.kind === 'directory' && d.rows && d.rows.length;
        }).length;
    }

    function exportDatabase() {
        if (!requireModel()) return;
        $('dbSummary').textContent =
            'Таблиц: ' + state.model.entities.length +
            ' · связей: ' + M.relations(state.model).length +
            ' · JSON-справочников к импорту: ' + jsonDirCount();
        var input = $('dbName');
        input.value = 'ER_Studio';
        $('dbRecreate').checked = false;
        $('dbModal').classList.add('open');
        input.focus();
        input.select();
    }

    function closeDbDialog() {
        $('dbModal').classList.remove('open');
    }

    function downloadDatabase() {
        if (!requireModel()) return;
        var input = $('dbName');
        var name = String(input.value || '').trim();
        if (!/^[A-Za-zА-Яа-яЁё_][A-Za-zА-Яа-яЁё0-9_]{0,63}$/.test(name)) {
            toast('Имя базы: буквы, цифры и _, до 64 символов', 'err');
            input.focus();
            return;
        }
        var recreate = $('dbRecreate').checked;
        var jsonCount = jsonDirCount();
        var sql = ER.exporter.database(state.model, state.docs, { name: name, recreate: recreate });
        ER.exporter.download(name + '.sql', sql, 'text/plain;charset=utf-8');
        closeDbDialog();
        toast('Скрипт базы ' + name + ' скачан' +
            (jsonCount ? ': таблицы, ограничения и импорт ' + jsonCount + ' JSON' : ' (только структура: JSON не загружен)') +
            (recreate ? '. База будет пересоздана.' : ''), 'ok');
    }

    function exportMd() {
        if (!requireModel()) return;
        var md = M.describe(state.model);
        if (state.model.meta.notes && state.model.meta.notes.length) {
            md += '\n## Замечания по моделированию\n\n' +
                state.model.meta.notes.map(function (n) { return '- ' + n; }).join('\n') + '\n';
        }
        ER.exporter.download(baseName() + '.md', md, 'text/markdown;charset=utf-8');
    }

    function showNotes() {
        if (!requireModel()) return;
        var md = M.describe(state.model);
        if (state.model.meta.notes && state.model.meta.notes.length) {
            md += '\n## Замечания по моделированию\n\n' +
                state.model.meta.notes.map(function (n) { return '- ' + n; }).join('\n') + '\n';
        }
        $('notesBody').textContent = md;
        $('modal').classList.add('open');
    }

    function printPdf() {
        if (!requireModel()) return;
        var dims = state.page === 'A3' ? 'A3 landscape' : 'A4 landscape';
        var style = document.getElementById('pageStyle');
        if (!style) {
            style = document.createElement('style');
            style.id = 'pageStyle';
            document.head.appendChild(style);
        }
        style.textContent = '@page { size: ' + dims + '; margin: 8mm; }';
        var svg = ER.render.svg(state.model, {
            size: state.size, showTech: state.showTech, grid: false, legend: legendText()
        });
        var src = state.model.meta.sources && state.model.meta.sources.length
            ? 'Исходные документы: ' + state.model.meta.sources.join(', ') : '';
        $('printArea').innerHTML =
            '<div class="print-head">' +
            '<h1>ER-диаграмма</h1>' +
            '<div class="print-sub">' + esc(state.model.meta.title || '') + '</div>' +
            '<div class="print-author">' + esc(ER.author.full) + '</div>' +
            (src ? '<div class="print-src">' + esc(src) + '</div>' : '') +
            '</div>' + svg;
        document.body.classList.add('printing');
        window.print();
        setTimeout(function () { document.body.classList.remove('printing'); }, 500);
    }

    /* ------------------------------- Демо ----------------------------------- */
    function loadDemo() {
        if (!window.ER_DEMO || !window.ER_DEMO.files) {
            toast('Демо-набор не найден (demo/demo-data.js)', 'err');
            return;
        }
        var docs = [];
        window.ER_DEMO.files.forEach(function (f) {
            if (f.type === 'json') {
                docs = docs.concat(ER.parse.jsonToDocs(f.data, f.name));
            } else {
                var wb = XLSX.read(f.data, { type: 'base64', cellDates: true });
                docs = docs.concat(ER.parse.workbookToDocs(XLSX, wb, f.name));
            }
        });
        state.docs = docs;
        rebuild();
        toast('Загружен пример задания', 'ok');
    }

    /* ------------------------------ События --------------------------------- */
    function bind() {
        /* загрузка файлов */
        els.drop.addEventListener('click', function () { els.fileInput.click(); });
        els.fileInput.addEventListener('change', function () {
            addFiles(els.fileInput.files);
            els.fileInput.value = '';
        });
        ['dragenter', 'dragover'].forEach(function (ev) {
            els.drop.addEventListener(ev, function (e) { e.preventDefault(); els.drop.classList.add('over'); });
        });
        ['dragleave', 'drop'].forEach(function (ev) {
            els.drop.addEventListener(ev, function (e) { e.preventDefault(); els.drop.classList.remove('over'); });
        });
        els.drop.addEventListener('drop', function (e) { addFiles(e.dataTransfer.files); });
        document.addEventListener('dragover', function (e) { e.preventDefault(); });
        document.addEventListener('drop', function (e) { e.preventDefault(); });

        els.files.addEventListener('click', function (e) {
            var b = e.target.closest('[data-file]');
            if (!b) return;
            state.docs.splice(Number(b.getAttribute('data-file')), 1);
            rebuild();
        });

        els.entities.addEventListener('click', function (e) {
            var b = e.target.closest('[data-ent]');
            if (!b) return;
            state.selected = b.getAttribute('data-ent');
            updateEntities();
            updateEditor();
            renderDiagram();
        });

        els.btnAddEntity.addEventListener('click', function () {
            var n = 1, key;
            do { key = 'new_entity_' + n++; } while (M.findEntity(state.model, key));
            var maxX = 0;
            state.model.entities.forEach(function (x) { maxX = Math.max(maxX, (x.x || 0) + (x.w || 0)); });
            var e = M.addEntity(state.model, { key: key, name: 'Новая таблица', tech: key, origin: 'manual' });
            M.addAttr(e, { name: 'Код', pk: true });
            e.x = maxX + 90;
            e.y = 30;
            state.selected = key;
            remeasure();
            renderDiagram();
            updateEntities();
            updateEditor();
        });

        /* редактор */
        els.editorPanel.addEventListener('change', onEditorChange);
        els.editorPanel.addEventListener('click', onEditorClick);

        /* панель инструментов */
        $('btnDemo').addEventListener('click', loadDemo);
        $('btnClear').addEventListener('click', function () {
            state.docs = [];
            state.model = M.create({ title: 'Новая модель', sources: [], notes: [] });
            state.selected = null;
            updateAll();
            toast('Модель очищена');
        });
        $('btnDrawio').addEventListener('click', exportDrawio);
        $('btnPdf').addEventListener('click', printPdf);
        $('btnSvg').addEventListener('click', exportSvg);
        $('btnPng').addEventListener('click', exportPng);
        $('btnSql').addEventListener('click', exportSql);
        $('btnDb').addEventListener('click', exportDatabase);
        $('btnMd').addEventListener('click', showNotes);
        $('btnSave').addEventListener('click', function () {
            ER.exporter.download(baseName() + '.json', JSON.stringify(state.model, null, 2), 'application/json');
        });
        $('btnOpen').addEventListener('click', function () { $('modelInput').click(); });
        $('modelInput').addEventListener('change', function () {
            var f = $('modelInput').files[0];
            if (!f) return;
            var r = new FileReader();
            r.onload = function () {
                try {
                    var m = JSON.parse(String(r.result));
                    if (!m.entities) throw new Error('нет entities');
                    state.model = m;
                    state.selected = m.entities.length ? m.entities[0].key : null;
                    remeasure();
                    fitZoom();
                    toast('Модель загружена', 'ok');
                } catch (err) { toast('Некорректный файл модели', 'err'); }
            };
            r.readAsText(f, 'utf-8');
            $('modelInput').value = '';
        });

        $('btnLayout').addEventListener('click', relayout);
        $('btnFit').addEventListener('click', fitZoom);
        document.querySelectorAll('[data-zoom]').forEach(function (b) {
            b.addEventListener('click', function () {
                var d = b.getAttribute('data-zoom') === 'in' ? 0.1 : -0.1;
                state.zoom = Math.max(0.2, Math.min(2, state.zoom + d));
                renderDiagram();
            });
        });
        $('chkGrid').addEventListener('change', function () {
            state.grid = this.checked;
            renderDiagram();
        });
        $('chkTech').addEventListener('change', function () {
            state.showTech = this.checked;
            relayout();
        });

        $('modalClose').addEventListener('click', function () { $('modal').classList.remove('open'); });
        $('dbClose').addEventListener('click', closeDbDialog);
        $('dbCancel').addEventListener('click', closeDbDialog);
        $('dbDownload').addEventListener('click', downloadDatabase);
        $('dbModal').addEventListener('click', function (e) { if (e.target === $('dbModal')) closeDbDialog(); });
        $('dbName').addEventListener('keydown', function (e) {
            if (e.key === 'Enter') { e.preventDefault(); downloadDatabase(); }
        });
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') {
                $('dbModal').classList.remove('open');
                $('modal').classList.remove('open');
            }
        });
        $('btnDemo2').addEventListener('click', loadDemo);
        $('btnDownloadMd').addEventListener('click', exportMd);
        $('pageSelect').addEventListener('change', function () {
            state.page = this.value;
            try { localStorage.setItem('er:page', state.page); } catch (e) { /* не критично */ }
        });
        $('modal').addEventListener('click', function (e) { if (e.target === $('modal')) $('modal').classList.remove('open'); });
        $('btnCopyMd').addEventListener('click', function () {
            var text = $('notesBody').textContent;
            if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { toast('Скопировано', 'ok'); });
        });

        /* перетаскивание таблиц */
        var drag = null;
        els.diagram.addEventListener('mousedown', function (e) {
            var g = e.target.closest('[data-entity]');
            if (!g) return;
            var key = g.getAttribute('data-entity');
            var ent = M.findEntity(state.model, key);
            if (!ent) return;
            drag = { key: key, ent: ent, sx: e.clientX, sy: e.clientY, x: ent.x, y: ent.y, moved: false };
            e.preventDefault();
        });
        window.addEventListener('mousemove', function (e) {
            if (!drag) return;
            var dx = (e.clientX - drag.sx) / state.zoom;
            var dy = (e.clientY - drag.sy) / state.zoom;
            if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
            drag.ent.x = Math.round(drag.x + dx);
            drag.ent.y = Math.round(drag.y + dy);
            renderDiagram();
        });
        window.addEventListener('mouseup', function () {
            if (!drag) return;
            if (drag.moved) {
                drag.ent.x = Math.round(drag.ent.x / 10) * 10;
                drag.ent.y = Math.round(drag.ent.y / 10) * 10;
                state.selected = drag.key;
                updateEntities();
                updateEditor();
            } else {
                state.selected = drag.key;
                updateEntities();
                updateEditor();
            }
            renderDiagram();
            drag = null;
        });

        /* Ctrl + колесо — масштаб */
        els.stageBody.addEventListener('wheel', function (e) {
            if (!e.ctrlKey) return;
            e.preventDefault();
            state.zoom = Math.max(0.2, Math.min(2, state.zoom - e.deltaY / 1000));
            renderDiagram();
        }, { passive: false });

        window.addEventListener('resize', function () { /* положение сохраняем, масштаб не трогаем */ });
    }

    function onEditorClick(e) {
        var b = e.target.closest('[data-act]');
        if (!b) return;
        var act = b.getAttribute('data-act');
        var i = Number(b.getAttribute('data-i'));
        var ent = M.findEntity(state.model, state.selected);
        if (!ent) return;

        if (act === 'adel') {
            ent.attrs.splice(i, 1);
            remeasure();
        } else if (act === 'aadd') {
            M.addAttr(ent, { name: 'Новый атрибут', role: '' });
            remeasure();
        } else if (act === 'edel') {
            state.model.entities = state.model.entities.filter(function (x) { return x.key !== ent.key; });
            state.model.entities.forEach(function (x) {
                x.attrs.forEach(function (a) { if (a.fk === ent.key) a.fk = null; });
            });
            state.selected = state.model.entities.length ? state.model.entities[0].key : null;
            remeasure();
        }
        updateEntities();
        updateEditor();
        updateChecks();
        renderDiagram();
        saveLocal();
    }

    function onEditorChange(e) {
        var t = e.target;
        var ent = M.findEntity(state.model, state.selected);
        if (!ent) return;

        if (t.id === 'edName') {
            ent.name = t.value.trim() || ent.name;
            updateEntities();
            remeasure();
            renderDiagram();
            saveLocal();
            return;
        }
        if (t.id === 'edTech') {
            ent.tech = ER.util.snake(t.value) || ent.tech;
            ent.attrs.forEach(function (a) {
                if (a.pk) a.tech = ent.tech + '_id';
            });
            updateEditor();
            saveLocal();
            return;
        }

        var act = t.getAttribute('data-act');
        var i = Number(t.getAttribute('data-i'));
        var a = ent.attrs[i];
        if (!a) return;

        if (act === 'aname') {
            a.name = t.value.trim() || a.name;
            a.tech = a.pk ? ent.tech + '_id' : (a.fk ? ER.util.snake(a.fk) + '_id' : ER.util.techFor(a.name));
        } else if (act === 'akey') {
            a.pk = t.value === 'pk';
            a.fk = t.value === 'fk' ? (state.model.entities.filter(function (x) { return x.key !== ent.key; })[0] || {}).key : null;
            a.unique = a.pk ? a.unique : false;
        } else if (act === 'afk') {
            a.fk = t.value;
        }
        a.tech = a.pk ? ent.tech + '_id' : (a.fk ? ER.util.snake(a.fk) + '_id' : ER.util.techFor(a.name));
        updateEditor();
        updateChecks();
        renderDiagram();
        saveLocal();
    }

    /* ------------------------------- Запуск --------------------------------- */
    function init() {
        els.drop = $('drop');
        els.fileInput = $('fileInput');
        els.files = $('files');
        els.filesCount = $('filesCount');
        els.entities = $('entities');
        els.entCount = $('entCount');
        els.editorPanel = $('editorPanel');
        els.checks = $('checks');
        els.diagram = $('diagram');
        els.empty = $('empty');
        els.stat = $('stat');
        els.zoomLabel = $('zoomLabel');
        els.stageBody = $('stageBody');
        els.btnAddEntity = $('btnAddEntity');

        $('chkGrid').checked = state.grid;
        $('chkTech').checked = state.showTech;
        $('pageSelect').value = state.page;

        bind();

        if (!loadLocal()) {
            updateAll();
        }

        /* Быстрый показ примера: index.html#demo */
        if (location.hash === '#demo') loadDemo();

        setTimeout(function () {
            if (state.model.entities.length) fitZoom();
        }, 50);
        fitSoon();
    }

    document.addEventListener('DOMContentLoaded', init);
})();
