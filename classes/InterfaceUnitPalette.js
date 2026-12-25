class InterfaceUnitPalette extends Array {
    static get [Symbol.species]() { return Array; }
    static overlayPositions = {
        n:  { top: '0', left: '50%', transform: 'translateX(-50%)', flexDirection: 'column' },
        s:  { bottom: '0', left: '50%', transform: 'translateX(-50%)', flexDirection: 'column-reverse' },
        e:  { right: '0', top: '50%', transform: 'translateY(-50%)', flexDirection: 'row-reverse' },
        w:  { left: '0', top: '50%', transform: 'translateY(-50%)', flexDirection: 'row' },
        ne: { top: '0', right: '0', flexDirection: 'column' },
        en: { top: '0', right: '0', flexDirection: 'row-reverse' },
        nw: { top: '0', left: '0', flexDirection: 'column' },
        wn: { top: '0', left: '0', flexDirection: 'row' },
        se: { bottom: '0', right: '0', flexDirection: 'column-reverse' },
        es: { bottom: '0', right: '0', flexDirection: 'row-reverse' },
        sw: { bottom: '0', left: '0', flexDirection: 'column-reverse' },
        ws: { bottom: '0', left: '0', flexDirection: 'row' }
    };

    constructor(collection, savekey) {
        super();
        this.collection = collection;
        this.savekey = savekey;
        this.overlays = Object.fromEntries(
            Object.keys(InterfaceUnitPalette.overlayPositions).map(position => [position, []])
        );
        const saved = InterfaceUnitPalette.storage.get(savekey);
        if (saved !== null) {
            this.push(...JSON.parse(saved));
        } else {
            this.push(...Object.values(collection)
                .sort((a, b) => (Number(b.properties.power) || 0) - (Number(a.properties.power) || 0))
                .map(unit => unit.id));
            InterfaceUnitPalette.storage.set(savekey, JSON.stringify([...this]));
        }
    }

    addOverlay(position, kind, keys) {
        const elements = this.overlays[position];
        if (!elements) throw new RangeError(`Invalid overlay position: ${position}`);
        const names = Array.isArray(keys) ? keys : [keys];
        if (names.some(key => typeof key !== 'string' || !key)) throw new TypeError('Overlay properties must be named');
        elements.push(...names.map(key => ({ kind, key })));
        return this;
    }

    overlay(position, properties) { return this.addOverlay(position, 'property', properties); }
    limit(position, keys) { return this.addOverlay(position, 'limit', keys); }
    toggle(position, keys) { return this.addOverlay(position, 'toggle', keys); }
    colorLimit(position, key, colors) {
        this.addOverlay(position, 'color', key);
        this.overlays[position][this.overlays[position].length - 1].colors = colors;
        return this;
    }

    async render(grid, include = () => true, selectionKey = '', decorate = null, appendIds = null) {
        const controlsKey = `${this.savekey}:controls`;
        const readControls = () => {
            const raw = InterfaceUnitPalette.storage.get(controlsKey);
            if (raw === null) return {};
            const value = JSON.parse(raw);
            if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError('Invalid palette controls');
            return value;
        };
        const existing = appendIds === null ? new Set() : new Set(grid.querySelectorAll('.interface-palette-item'));
        const ids = appendIds === null ? this : this.filter(id => appendIds.includes(id));
        const cards = (await Promise.all(ids.map(async id => {
            const unit = this.collection[id];
            if (!unit || !include(unit)) return null;
            const properties = unit.properties;
            const groups = Object.entries(this.overlays).filter(([, entries]) => entries.length).map(([position, entries]) => ({
                style: Object.entries({ position: 'absolute', display: 'flex', ...InterfaceUnitPalette.overlayPositions[position] })
                    .map(([key, value]) => `${key.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)}:${value}`).join(';'),
                entries: entries.map(entry => ({ ...entry, value: properties[entry.key] ?? '', type: entry.kind === 'toggle' ? 'checkbox' : 'number' }))
            }));
            return { id, name: String(properties.name ?? id), image: await unit.getImageUrl(), groups };
        }))).filter(Boolean);
        const template = `<div class="interface-palette-loop" foreach="card of cards"><div class="interface-palette-item" draggable="true" data-unit-id="{{ card.id }}">
            <img src="{{ card.image }}" alt="{{ card.name }}" title="{{ card.name }}">
            <div class="interface-palette-loop" foreach="group of card.groups"><div class="interface-palette-overlay" style="{{ group.style }}">
                <div class="interface-palette-loop" foreach="entry of group.entries"><div class="interface-palette-overlay-entry" data-kind="{{ entry.kind }}" data-key="{{ entry.key }}">
                    <span data-property>{{ entry.value }}</span><input data-control type="{{ entry.type }}">
                </div></div>
            </div></div>
        </div></div>`;
        if (appendIds === null) grid.replaceChildren();
        grid.appendTemplate(template, (code, callback) => eval(code));
        const controls = readControls();
        const readSelection = () => {
            const raw = InterfaceUnitPalette.storage.get(selectionKey);
            const value = raw === null ? [] : JSON.parse(raw);
            if (!Array.isArray(value)) throw new TypeError('Invalid palette selection');
            return value;
        };
        for (const item of grid.querySelectorAll('.interface-palette-item')) {
            if (existing.has(item)) continue;
            const id = Number(item.dataset.unitId);
            if (decorate) decorate(item, this.collection[id]);
            if (selectionKey) {
                const badge = document.createElement('span');
                badge.className = 'interface-palette-priority';
                const updateBadge = () => {
                    const selected = readSelection();
                    const index = this.filter(unitId => selected.includes(unitId)).indexOf(id);
                    badge.textContent = index < 0 ? '' : String(index + 1);
                };
                updateBadge();
                item.append(badge);
                item.querySelector('img').addEventListener('click', () => {
                    const selected = readSelection(), index = selected.indexOf(id);
                    if (index < 0) selected.push(id); else selected.splice(index, 1);
                    InterfaceUnitPalette.storage.set(selectionKey, JSON.stringify(selected));
                    for (const card of grid.querySelectorAll('.interface-palette-item')) {
                        const rank = this.filter(unitId => selected.includes(unitId)).indexOf(Number(card.dataset.unitId));
                        card.querySelector('.interface-palette-priority').textContent = rank < 0 ? '' : String(rank + 1);
                    }
                });
            }
            for (const entry of item.querySelectorAll('.interface-palette-overlay-entry')) {
                const { kind, key } = entry.dataset;
                const label = entry.querySelector('[data-property]');
                let input = entry.querySelector('[data-control]');
                const definition = Object.values(this.overlays).flat().find(value => value.kind === kind && value.key === key);
                if (kind === 'color') {
                    const select = document.createElement('select');
                    select.setAttribute('data-control', '');
                    const none = document.createElement('option');
                    none.value = '0'; none.textContent = '—'; select.append(none);
                    for (const [value, color] of Object.entries(definition.colors)) {
                        const option = document.createElement('option');
                        option.value = value; option.textContent = value;
                        if (/^0x[0-9a-f]{6}$/i.test(String(color.textColor))) option.style.backgroundColor = `#${String(color.textColor).slice(2)}`;
                        select.append(option);
                    }
                    input.replaceWith(select);
                    input = select;
                }
                input.title = entry.dataset.label ?? key;
                if (entry.dataset.label) input.setAttribute('aria-label', entry.dataset.label);
                label.hidden = kind !== 'property';
                input.hidden = kind === 'property';
                if (kind === 'property') continue;
                if (kind === 'limit' || kind === 'color') {
                    if (kind === 'limit') { input.min = '0'; input.step = '1'; }
                    input.value = controls[id]?.[key] ?? 0;
                    if (kind === 'color') {
                        const color = definition.colors[input.value]?.textColor;
                        input.style.backgroundColor = /^0x[0-9a-f]{6}$/i.test(String(color)) ? `#${String(color).slice(2)}` : '';
                    }
                }
                else input.checked = controls[id]?.[key] === true;
                input.addEventListener('pointerdown', event => event.stopPropagation());
                input.addEventListener('dragstart', event => event.stopPropagation());
                input.addEventListener('change', () => {
                    if ((kind === 'limit' || kind === 'color') && (!Number.isSafeInteger(Number(input.value)) || Number(input.value) < 0)) return;
                    const current = readControls();
                    (current[id] ??= {})[key] = kind === 'limit' || kind === 'color' ? Number(input.value) : input.checked;
                    if (kind === 'color') {
                        const color = definition.colors[input.value]?.textColor;
                        input.style.backgroundColor = /^0x[0-9a-f]{6}$/i.test(String(color)) ? `#${String(color).slice(2)}` : '';
                    }
                    InterfaceUnitPalette.storage.set(controlsKey, JSON.stringify(current));
                });
            }
            item.addEventListener('dragstart', event => {
                if (event.target.closest('input')) { event.preventDefault(); return; }
                this.dragged = id;
                event.dataTransfer.setData('text/plain', String(id));
            });
            item.addEventListener('dragover', event => { if (this.dragged != null) event.preventDefault(); });
            item.addEventListener('drop', event => {
                event.preventDefault();
                const dragged = this.dragged;
                const from = this.indexOf(dragged);
                if (from < 0 || dragged === id) return;
                this.splice(from, 1);
                this.splice(this.indexOf(id), 0, dragged);
                InterfaceUnitPalette.storage.set(this.savekey, JSON.stringify([...this]));
                const cards = [...grid.querySelectorAll('.interface-palette-item')];
                for (const unitId of this) {
                    const card = cards.find(element => Number(element.dataset.unitId) === unitId);
                    if (card) grid.append(card);
                }
                if (selectionKey) {
                    const selected = readSelection();
                    const ordered = this.filter(unitId => selected.includes(unitId));
                    for (const card of cards) {
                        const rank = ordered.indexOf(Number(card.dataset.unitId));
                        card.querySelector('.interface-palette-priority').textContent = rank < 0 ? '' : String(rank + 1);
                    }
                }
                this.dragged = null;
            });
            item.addEventListener('dragend', () => { this.dragged = null; });
        }
    }
}
