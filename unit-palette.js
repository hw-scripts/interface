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

    renderOverlays(unit) {
        const fragment = document.createDocumentFragment();
        const key = `${this.savekey}:controls`;
        const readControls = () => {
            try {
                const saved = JSON.parse(InterfaceUnitPalette.storage.get(key) || '{}');
                return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
            } catch { return {}; }
        };
        const controls = readControls();
        const properties = unit.properties;
        for (const [position, entries] of Object.entries(this.overlays)) {
            if (!entries.length) continue;
            const group = document.createElement('div');
            Object.assign(group.style, { position: 'absolute', display: 'flex', ...InterfaceUnitPalette.overlayPositions[position] });
            for (const entry of entries) {
                if (entry.kind === 'property') {
                    const label = document.createElement('span');
                    label.textContent = String(properties[entry.key] ?? '');
                    group.append(label);
                    continue;
                }
                const input = document.createElement('input');
                input.type = entry.kind === 'limit' ? 'number' : 'checkbox';
                if (entry.kind === 'limit') { input.min = '0'; input.step = '1'; input.value = controls[unit.id]?.[entry.key] ?? 0; }
                else input.checked = controls[unit.id]?.[entry.key] === true;
                input.addEventListener('pointerdown', event => event.stopPropagation());
                input.addEventListener('dragstart', event => event.stopPropagation());
                input.addEventListener('change', () => {
                    if (entry.kind === 'limit' && (!Number.isSafeInteger(Number(input.value)) || Number(input.value) < 0)) return;
                    const current = readControls();
                    (current[unit.id] ??= {})[entry.key] = entry.kind === 'limit' ? Number(input.value) : input.checked;
                    InterfaceUnitPalette.storage.set(key, JSON.stringify(current));
                });
                group.append(input);
            }
            fragment.append(group);
        }
        return fragment;
    }
}
