class InterfaceUnitPalette extends Array {
    static get [Symbol.species]() { return Array; }

    constructor(collection, savekey) {
        super();
        this.collection = collection;
        this.savekey = savekey;
        const saved = localStorage.getItem(savekey);
        if (saved !== null) {
            this.push(...JSON.parse(saved));
        } else {
            this.push(...Object.values(collection)
                .sort((a, b) => (Number(b.properties.power) || 0) - (Number(a.properties.power) || 0))
                .map(unit => unit.id));
            localStorage.setItem(savekey, JSON.stringify([...this]));
        }
    }

    async preload({ idle = () => true, yieldControl = () => new Promise(resolve => setTimeout(resolve, 0)) } = {}) {
        for (const id of this) {
            if (!idle()) return false;
            if (!this.images.has(id)) {
                try { this.images.set(id, await this.image(this.collection[id])); }
                catch { this.images.set(id, ''); }
            }
            await yieldControl();
        }
        return true;
    }

    move(id, before) {
        id = Number(id); before = Number(before);
        const from = this.indexOf(id), to = this.indexOf(before);
        if (from < 0 || to < 0 || from === to) return false;
        this.splice(from, 1);
        this.splice(this.indexOf(before), 0, id);
        this.onReorder(this.result());
        return true;
    }

    result() { return { order: [...this], selected: this.filter(id => this.selected.has(id)) }; }

    open() {
        const dialog = document.createElement('dialog'); dialog.className = 'interface-unit-palette';
        const title = document.createElement('h3'); title.textContent = this.title; dialog.append(title);
        const grid = document.createElement('div'); grid.className = 'interface-unit-palette-grid';
        grid.style.display = 'grid'; grid.style.gridTemplateColumns = `repeat(${this.columns}, ${this.size}px)`; grid.style.gap = '6px';
        let dragged = null;
        const render = () => {
            grid.replaceChildren();
            for (const id of this) {
                const unit = this.collection[id], button = document.createElement('button');
                if (!unit) continue;
                button.type = 'button'; button.draggable = true; button.dataset.unitId = id;
                button.style.cssText = `position:relative;width:${this.size}px;height:${this.size}px;padding:0;overflow:hidden;`;
                button.title = String(unit.properties.name ?? id); button.setAttribute('aria-pressed', String(this.selected.has(id)));
                button.style.outline = this.selected.has(id) ? '3px solid #28833c' : '1px solid #b78b4e';
                const url = this.images.get(id);
                if (url) { const img = document.createElement('img'); img.src = url; img.alt = ''; img.style.cssText = 'width:100%;height:100%;object-fit:cover'; button.append(img); }
                else { const text = document.createElement('span'); text.textContent = String(unit.properties.name ?? id); button.append(text); }
                const value = this.overlay(unit);
                if (value != null && value !== '') {
                    const label = document.createElement('span');
                    if (value instanceof Node) { label.append(value); label.addEventListener('click', event => event.stopPropagation()); label.addEventListener('dragstart', event => event.stopPropagation()); }
                    else label.textContent = String(value);
                    label.style.cssText = 'position:absolute;bottom:0;right:0;background:#222c;color:white;padding:2px 4px'; button.append(label);
                }
                button.addEventListener('click', () => { if (this.selected.has(id)) this.selected.delete(id); else this.selected.add(id); render(); });
                button.addEventListener('dragstart', e => { dragged = id; e.dataTransfer?.setData('text/plain', String(id)); });
                button.addEventListener('dragover', e => { if (dragged != null) e.preventDefault(); });
                button.addEventListener('drop', e => { e.preventDefault(); if (dragged != null && this.move(dragged, id)) render(); dragged = null; });
                grid.append(button);
            }
        };
        render(); dialog.append(grid);
        const actions = document.createElement('div');
        for (const [label, accept] of [[this.confirm, true], [this.cancel, false]]) {
            const button = document.createElement('button'); button.type = 'button'; button.textContent = label;
            button.addEventListener('click', () => { if (accept) this.onConfirm(this.result()); dialog.close(); }); actions.append(button);
        }
        dialog.append(actions); dialog.addEventListener('close', () => dialog.remove()); document.body.append(dialog); dialog.showModal();
        return dialog;
    }
}

class InterfaceHeroPalette extends InterfaceUnitPalette {
    constructor(options = {}) { super({ ...options, collection: options.collection ?? interfaceHeroes }); }
}
class InterfaceTitanPalette extends InterfaceUnitPalette {
    constructor(options = {}) { super({ ...options, collection: options.collection ?? interfaceTitans }); }
}
class InterfacePetPalette extends InterfaceUnitPalette {
    constructor(options = {}) { super({ ...options, collection: options.collection ?? interfacePets }); }
}
