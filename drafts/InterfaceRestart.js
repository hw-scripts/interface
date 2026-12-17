// Чернетка для узгодження. Не підключена до розширення.
class InterfaceRestart {
    static scripts = new Set();
    static #storage;
    static #changes;
    static #timer;
    static #confirm;
    static #stop;
    static #startedAt;
    static #pending = false;

    static register(scriptName) {
        this.scripts.add(scriptName);
    }

    // restartTree має бути додане до наявних дерев UserStorage.
    // selected — поточні прапорці дерева, як у наявному RESTART.
    static initialize({ storage, changes, timer, confirm, stop, startedAt }) {
        this.#storage = storage;
        this.#changes = changes;
        this.#timer = timer;
        this.#confirm = confirm;
        this.#stop = stop;
        this.#startedAt = startedAt;
        this.schedule();
    }

    static schedule() {
        this.#timer.stop();
        const hours = Number(this.#storage.settingsGet('sessionReloadHours'));
        if (!Number.isInteger(hours) || hours < 1 || hours > 5) return;
        const delay = Math.max(0, hours * 3600000 - (performance.now() - this.#startedAt));
        this.#timer.callFunction(() => this.reset()).timeout(delay).start();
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
    static async check(selected, token) {
        if (token.stopped || !this.hasChanges(selected) || this.#pending) return false;
        this.#pending = true;
        try {
            if (!await this.#confirm(this.#storage.settingsGet('rebootCountdown'), token)) return false;
            this.reset();
            return true;
        } finally {
            this.#pending = false;
        }
    }

    // Таймер викликає це незалежно від стану послідовності.
    static reset() {
        this.#stop();
        this.#storage.flush();
        location.reload();
    }
}
