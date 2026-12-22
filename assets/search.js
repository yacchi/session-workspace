(function () {
    'use strict';

    var LAST_PAGES = ['changes'];
    var MAX_RESULTS = 30;
    var EXCERPT_SPAN = 60;

    function normalize(text) {
        return String(text).normalize('NFKC').toLowerCase();
    }

    function terms(query) {
        return normalize(query).split(/\s+/).filter(Boolean);
    }

    function matchRecords(records, query) {
        var ts = terms(query);
        var hits = [];
        if (!ts.length) return hits;
        records.forEach(function (record, index) {
            var heading = normalize(record.heading);
            var title = normalize(record.title);
            var body = normalize(record.text);
            var headingHits = 0, titleHits = 0, bodyHits = 0;
            for (var i = 0; i < ts.length; i++) {
                var inHeading = heading.indexOf(ts[i]) !== -1;
                var inTitle = title.indexOf(ts[i]) !== -1;
                var inBody = body.indexOf(ts[i]) !== -1;
                if (!inHeading && !inTitle && !inBody) return;
                if (inHeading) headingHits++;
                if (inTitle) titleHits++;
                if (inBody) bodyHits++;
            }
            hits.push({
                record: record,
                index: index,
                last: LAST_PAGES.indexOf(record.page) === -1 ? 0 : 1,
                headingHits: headingHits,
                titleHits: titleHits,
                bodyHits: bodyHits
            });
        });
        hits.sort(function (a, b) {
            return a.last - b.last ||
                b.headingHits - a.headingHits ||
                b.titleHits - a.titleHits ||
                b.bodyHits - a.bodyHits ||
                a.index - b.index;
        });
        return hits;
    }

    function excerpt(text, query) {
        var shown = String(text).normalize('NFKC');
        var lower = shown.toLowerCase();
        var ts = terms(query);
        var first = -1;
        ts.forEach(function (t) {
            var p = lower.indexOf(t);
            if (p !== -1 && (first === -1 || p < first)) first = p;
        });
        if (first === -1) {
            return [{ text: shown.slice(0, EXCERPT_SPAN * 2), mark: false }];
        }
        var start = Math.max(0, first - EXCERPT_SPAN);
        var end = Math.min(shown.length, first + EXCERPT_SPAN);
        var ranges = [];
        ts.forEach(function (t) {
            var p = lower.indexOf(t, start);
            while (p !== -1 && p < end) {
                ranges.push([p, p + t.length]);
                p = lower.indexOf(t, p + t.length);
            }
        });
        ranges.sort(function (a, b) { return a[0] - b[0]; });
        var merged = [];
        ranges.forEach(function (r) {
            var last = merged[merged.length - 1];
            if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
            else merged.push(r.slice());
        });
        var segments = [];
        var pos = start;
        if (start > 0) segments.push({ text: '…', mark: false });
        merged.forEach(function (r) {
            if (r[0] > pos) segments.push({ text: shown.slice(pos, r[0]), mark: false });
            segments.push({ text: shown.slice(r[0], r[1]), mark: true });
            pos = r[1];
        });
        if (pos < end) segments.push({ text: shown.slice(pos, end), mark: false });
        if (end < shown.length) segments.push({ text: '…', mark: false });
        return segments;
    }

    function setup(root) {
        var input = root.querySelector('input');
        var list = root.querySelector('ul');
        var status = root.querySelector('[role="status"]');
        var strings = JSON.parse(root.querySelector('script.search-strings').textContent);
        var indexUrl = new URL(root.getAttribute('data-index'), document.baseURI).href;
        var records = null;
        var loading = null;
        var results = [];
        var active = -1;

        function load() {
            if (!loading) {
                loading = fetch(indexUrl).then(function (response) {
                    if (!response.ok) throw new Error('index ' + response.status);
                    return response.json();
                }).then(function (data) {
                    records = data;
                    return data;
                }, function (error) {
                    loading = null;
                    throw error;
                });
            }
            return loading;
        }

        function say(text, visible) {
            status.textContent = text;
            status.className = visible ? 'search-message' : 'sr-only';
        }

        function open(isOpen) {
            list.hidden = !isOpen;
            input.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
            if (!isOpen) {
                active = -1;
                input.removeAttribute('aria-activedescendant');
            }
        }

        function select(next) {
            if (!results.length) return;
            var items = list.children;
            if (active >= 0 && items[active]) {
                items[active].setAttribute('aria-selected', 'false');
            }
            active = next;
            var item = items[active];
            item.setAttribute('aria-selected', 'true');
            input.setAttribute('aria-activedescendant', item.id);
            item.scrollIntoView({ block: 'nearest' });
        }

        function go(hit) {
            window.location.href = new URL(hit.record.url, indexUrl).href;
        }

        function render(query) {
            var hits = matchRecords(records, query);
            results = hits.slice(0, MAX_RESULTS);
            list.textContent = '';
            active = -1;
            input.removeAttribute('aria-activedescendant');
            results.forEach(function (hit, i) {
                var item = document.createElement('li');
                item.id = 'sw-search-option-' + i;
                item.setAttribute('role', 'option');
                item.setAttribute('aria-selected', 'false');
                var where = document.createElement('span');
                where.className = 'search-where';
                where.textContent = hit.record.title + ' / ' + hit.record.heading;
                var snippet = document.createElement('span');
                snippet.className = 'search-excerpt';
                excerpt(hit.record.text, query).forEach(function (segment) {
                    if (segment.mark) {
                        var mark = document.createElement('mark');
                        mark.textContent = segment.text;
                        snippet.appendChild(mark);
                    } else {
                        snippet.appendChild(document.createTextNode(segment.text));
                    }
                });
                item.appendChild(where);
                item.appendChild(snippet);
                item.addEventListener('mousedown', function (event) { event.preventDefault(); });
                item.addEventListener('click', function () { go(hit); });
                list.appendChild(item);
            });
            if (!results.length) {
                say(strings.empty, true);
                open(false);
                return;
            }
            say(results.length === 1 ? strings.count1 : strings.count.replace('{n}', String(results.length)), false);
            open(true);
        }

        function update() {
            var query = input.value;
            if (!terms(query).length) {
                results = [];
                say('', false);
                open(false);
                return;
            }
            load().then(function () {
                if (input.value === query) render(query);
            }, function () {
                say(strings.failed, true);
                open(false);
            });
        }

        input.addEventListener('input', update);
        input.addEventListener('focus', update);

        input.addEventListener('keydown', function (event) {
            if (isComposing(event)) return;
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                if (list.hidden || !results.length) return;
                event.preventDefault();
                var count = results.length;
                if (event.key === 'ArrowDown') select(active < count - 1 ? active + 1 : 0);
                else select(active > 0 ? active - 1 : count - 1);
            } else if (event.key === 'Enter') {
                if (!results.length || list.hidden) return;
                event.preventDefault();
                go(results[active >= 0 ? active : 0]);
            } else if (event.key === 'Escape') {
                if (list.hidden) return;
                event.preventDefault();
                open(false);
            }
        });

        input.addEventListener('blur', function () {
            say('', false);
            open(false);
        });

        return input;
    }

    function isComposing(event) {
        return event.isComposing || event.keyCode === 229;
    }

    function isEditable(node) {
        if (!node) return false;
        var tag = node.tagName;
        return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || node.isContentEditable;
    }

    function init() {
        var roots = document.querySelectorAll('.search[data-index]');
        if (!roots.length) return;
        var inputs = [];
        roots.forEach(function (root) {
            inputs.push(setup(root));
        });
        document.addEventListener('keydown', function (event) {
            if (isComposing(event)) return;
            if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
            if (isEditable(document.activeElement)) return;
            event.preventDefault();
            inputs[0].focus();
        });
    }

    if (typeof document !== 'undefined') {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', init);
        } else {
            init();
        }
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { normalize: normalize, matchRecords: matchRecords, excerpt: excerpt };
    }
})();
