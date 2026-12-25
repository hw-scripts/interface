class InterfaceRestart {
    static scripts = new Set();
    static #storage;
    static #changes;
    static #timer;
    static #confirm;
    static #stop;
    static #onReset;
    static #waitForStorage;
    static #startedAt;
    static #pending = false;
    static #resetting = false;
    static #gameModalObserver;
    static #handledGameModals = new WeakSet();

    static register(scriptName) {
        this.scripts.add(scriptName);
    }

    // selected — поточні прапорці дерева перезавантаження.
    static initialize({ storage, changes, timer, confirm, stop, onReset, waitForStorage, startedAt }) {
        this.#storage = storage;
        this.#changes = changes;
        this.#timer = timer;
        this.#confirm = confirm;
        this.#stop = stop;
        this.#onReset = onReset;
        this.#waitForStorage = waitForStorage;
        this.#startedAt = startedAt;
        this.schedule();
        this.updateGameModalObserver();
    }

    static updateGameModalObserver() {
        this.#gameModalObserver?.disconnect();
        if (this.#storage.settingsGet('restartOnGameModal') !== true) return;
        this.#gameModalObserver = new MutationObserver(() => this.checkGameModal());
        this.#gameModalObserver.observe(document.documentElement, {
            childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'style', 'class']
        });
        this.checkGameModal();
    }

    static checkGameModal() {
        if (this.#storage.settingsGet('restartOnGameModal') !== true || this.#resetting) return;
        for (const modal of document.querySelectorAll('.overlay_modalerror')) {
            const message = modal.querySelector('.overlay_modalerror-text');
            const button = modal.querySelector('.overlay_modalerror-success-button');
            if (this.#handledGameModals.has(modal) || !modal.getClientRects().length ||
                !message || !button) continue;
            const style = getComputedStyle(modal);
            if (style.visibility === 'hidden' || style.visibility === 'collapse' || style.opacity === '0') continue;
            this.#handledGameModals.add(modal);
            void this.reset('gameModal');
            break;
        }
    }

    static schedule() {
        this.#timer.stop();
        const hours = Number(this.#storage.settingsGet('sessionReloadHours'));
        if (!Number.isInteger(hours) || hours < 1 || hours > 5) return;
        const delay = Math.max(0, hours * 3600000 - (performance.now() - this.#startedAt));
        this.#timer.callFunction(() => this.reset('timer')).timeout(delay).start();
    }

    static hasChanges(selected) {
        const visit = nodes => nodes.some(node => {
            if (Array.isArray(node.children))
                return selected.has(`folder:${node.id}`) && visit(node.children);
            return this.scripts.has(node.scriptName) &&
                selected.has(`script:${node.scriptName}`) && this.#changes.has(node.scriptName);
        });
        return visit(this.#storage.treeGet('restartTree'));
    }

    // Викликати після завершення стартової, ручної та автоматичної послідовності.
    static async check(selected, block) {
        if (!this.hasChanges(selected) || this.#pending) return false;
        this.#pending = true;
        try {
            if (!await this.#confirm(this.#storage.settingsGet('rebootCountdown'), { stopped: false })) return false;
            await this.reset('changes', block);
            return true;
        } finally {
            this.#pending = false;
        }
    }

    // Таймер викликає це незалежно від стану послідовності.
    static async reset(reason, block) {
        if (this.#resetting) return;
        this.#resetting = true;
        try {
            try { await this.#onReset(reason, block); }
            catch (error) { console.error('Unable to record restart:', error); }
            this.#stop();
            if (!this.#storage.flush() && this.#waitForStorage && !await this.#waitForStorage()) return;
            location.reload();
        } finally { this.#resetting = false; }
    }
}
