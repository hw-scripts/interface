// Per-account, persistent script timers. Timer callbacks are represented by script IDs,
// so they can be reconstructed after a page reload without serializing functions.
class InterfaceTimerRegistry {
    constructor(storage, { execute, ready = () => true, now = () => Date.now(),
        setTimer = (run, delay) => setTimeout(run, delay), clearTimer = id => clearTimeout(id),
        retryDelay = 60000 } = {}) {
        Object.assign(this, { storage, execute, ready, now, setTimer, clearTimer, retryDelay });
        this.timer = null;
        this.running = false;
        this.disposed = false;
        try { this.items = JSON.parse(storage.get('scriptTimers:v1') || '[]'); } catch { this.items = []; }
        if (!Array.isArray(this.items)) this.items = [];
        this.items = this.items.filter(item => item && item.section !== 'HERO_SKILLS' && typeof item.id === 'string' &&
            typeof item.section === 'string' && Number.isFinite(item.at) &&
            Number.isFinite(item.intervalMs) && item.intervalMs >= 0);
        this.save();
        this.arm();
    }

    save() { this.storage.set('scriptTimers:v1', JSON.stringify(this.items.filter(item => item.section !== 'HERO_SKILLS'))); }
    list() { return structuredClone(this.items); }
    register({ id, section, settings = {}, at, intervalMs = 0, enabled = true }) {
        if (typeof id !== 'string' || !id || typeof section !== 'string' || !section ||
            !Number.isFinite(at) || !Number.isFinite(intervalMs) || intervalMs < 0 ||
            !settings || typeof settings !== 'object' || Array.isArray(settings)) throw new TypeError('Invalid script timer');
        const item = { id, section, settings: structuredClone(settings), at, intervalMs, enabled: enabled !== false };
        const index = this.items.findIndex(value => value.id === id);
        if (index < 0) this.items.push(item); else this.items[index] = item;
        this.save(); this.arm(); return structuredClone(item);
    }
    remove(id) {
        const size = this.items.length;
        this.items = this.items.filter(item => item.id !== id);
        if (size === this.items.length) return false;
        this.save(); this.arm(); return true;
    }
    setEnabled(id, enabled) {
        const item = this.items.find(value => value.id === id);
        if (!item) return false;
        item.enabled = enabled === true; this.save(); this.arm(); return true;
    }
    arm(delay) {
        this.clearTimer(this.timer);
        this.timer = null;
        if (this.disposed || this.running) return;
        const next = Math.min(...this.items.filter(item => item.enabled !== false).map(item => item.at));
        if (!Number.isFinite(next)) return;
        const wait = delay ?? Math.max(0, next - this.now());
        this.timer = this.setTimer(() => void this.tick(), Math.min(2147483647, wait));
    }
    async tick() {
        if (this.disposed || this.running) return;
        const item = this.items.filter(value => value.enabled !== false && value.at <= this.now())
            .sort((a, b) => a.at - b.at)[0];
        if (!item) { this.arm(); return; }
        if (!this.ready()) { this.arm(1000); return; }
        this.running = true;
        let success = false;
        try { success = await this.execute(structuredClone(item)) === true; }
        catch (error) { console.warn('Scheduled script failed:', item.section, error); }
        finally {
            // A script may replace or remove its own timer while running.
            if (this.items.includes(item)) {
                if (success && !item.intervalMs) this.items.splice(this.items.indexOf(item), 1);
                else item.at = this.now() + (success ? item.intervalMs : this.retryDelay);
                this.save();
            }
            this.running = false;
            this.arm();
        }
    }
    dispose() { this.disposed = true; this.clearTimer(this.timer); this.timer = null; }
}

// Persistent scheduling uses semantic response fields, never game implementation names.
class InterfaceAutopilot {
    constructor(automation, storage, { execute, sections, ready = () => true, userInfo = () => ({}),
        changed = () => {}, now = () => Date.now(), setTimer = (run, delay) => setTimeout(run, delay), clearTimer = id => clearTimeout(id) } = {}) {
        Object.assign(this, { automation, storage, execute, sections, ready, userInfo, changed, now, setTimer, clearTimer });
        this.running = false;
        this.automatic = false;
        this.stopped = false;
        this.timer = null;
        this.state = this.read('autopilotProgress', { completed: {}, lastActivity: now() });
        this.state.completed ??= {};
        // A new page starts a new inactivity period; only our own pending reload may resume immediately.
        if (this.state.pending?.mode !== 'auto' || this.state.pending?.internalReload !== true)
            this.state.lastActivity = now();
        else this.state.lastActivity = Math.min(now(), Number(this.state.lastActivity) || now());
        this.savedActivity = this.state.lastActivity;
        this.configure(this.read('autopilotSettings', {}), false);
    }

    read(key, fallback) {
        try { return JSON.parse(this.storage.get(key)) || fallback; } catch { return fallback; }
    }

    save() {
        this.storage.set('autopilotProgress', JSON.stringify(this.state));
        this.savedActivity = this.state.lastActivity;
    }

    configure(options, persist = true) {
        this.options = { enabled: options.enabled === true,
            idleMinutes: Math.max(5, Number(options.idleMinutes) || 5), intervals: options.intervals ?? {} };
        if (persist) {
            this.storage.set('autopilotSettings', JSON.stringify(this.options));
            if (!this.options.enabled && this.automatic) this.stop();
        }
        this.arm();
    }

    fingerprint(section) {
        if (typeof section === 'object') return section.folder ? JSON.stringify(section.children.map(child => [child.id, child.section, child.settings])) : JSON.stringify({ section: section.section, settings: section.settings });
        const { enabled, ...settings } = this.automation.settings(section);
        return JSON.stringify(settings);
    }

    dayBoundary(entry) {
        if (entry.dayUntil != null) return entry.dayUntil;
        const info = { ...this.userInfo(), ...this.automation.userInfo };
        const day = [info.nextDayTs, info.nextServerDayTs].map(value => Number(value) * 1000)
            .find(time => Number.isFinite(time) && time > entry.finished);
        if (day) { entry.dayUntil = day; this.save(); }
        return day ?? Infinity;
    }

    due(section) {
        const entry = this.state.completed[typeof section === 'object' ? section.id : section];
        if (!entry) return true;
        if (this.interval(section) === 0) return this.dayBoundary(entry) <= this.now();
        return entry.settings !== this.fingerprint(section) || entry.until == null || entry.until <= this.now();
    }

    interval(section) {
        const value = this.options.intervals[typeof section === 'object' ? section.id : section];
        return (value == null || value === '' || !Number.isFinite(Number(value)) ? 5 : Math.max(0, Number(value))) * 60000;
    }

    checkpoint(section, settings = this.fingerprint(section), extraBoundaries = []) {
        const key = typeof section === 'object' ? section.id : section;
        const script = typeof section === 'object' ? section.section : section;
        const now = this.now();
        const info = { ...this.userInfo(), ...this.automation.userInfo };
        const boundaries = [info.nextDayTs, info.nextServerDayTs]
            .map(value => Number(value) * 1000).filter(time => time > now);
        const daily = ['DAILY_BONUS', 'TOWER', 'BOSS', 'CLAN_DUNGEON'].includes(script);
        const interval = this.interval(section);
        if (interval !== 0 && (!daily || !boundaries.length)) boundaries.push(now + interval);
        if (interval !== 0) boundaries.push(...(section?.folder ? extraBoundaries : this.automation.lastResult?.boundaries ?? []).filter(time => time > now));
        const dayUntil = [info.nextDayTs, info.nextServerDayTs].map(value => Number(value) * 1000)
            .find(time => Number.isFinite(time) && time > now) ?? null;
        this.state.completed[key] = { settings, dayUntil,
            until: interval === 0 ? dayUntil : Math.min(...boundaries), finished: now, revision: (this.state.completed[key]?.revision ?? 0) + 1 };
        this.save();
    }

    activity() {
        this.state.lastActivity = this.now();
        if (this.automatic && !this.stopped) this.stop();
        const pending = this.state.pending;
        if (pending) delete this.state.pending;
        if (this.now() - this.savedActivity >= 1000 || pending) this.save();
        this.arm();
    }

    stop() {
        this.stopped = true;
        this.automation.stop();
        delete this.state.pending;
        this.save();
        this.changed();
    }

    restartSignature(sections, index) {
        return JSON.stringify(sections.slice(0, index).map(section =>
            [section, this.state.completed[typeof section === 'object' ? section.id : section]?.revision ?? 0, this.fingerprint(section)]));
    }

    async run(sections, mode = 'manual', hadErrors = false) {
        if (this.running || this.automation.running || !sections.length) return;
        const initialRevision = this.automation.restartRevision;
        sections = sections.flatMap(section => {
            if (!section?.folder) return [section];
            if (mode !== 'startup' && mode !== 'manual_explicit' && !this.due(section)) return [];
            return [...section.children.map(child => ({ ...child, scheduleGroup: section.id })), { groupEnd: true, group: section }];
        });
        this.running = true;
        this.automatic = mode === 'auto';
        this.stopped = false;
        this.clearTimer(this.timer);
        this.changed();
        try {
            for (let index = 0; index < sections.length && !this.stopped; index++) {
                const section = sections[index];
                if (section?.groupEnd) {
                    if (!section.failed) this.checkpoint(section.group, this.fingerprint(section.group), section.boundaries ?? []);
                    continue;
                }
                const script = typeof section === 'object' ? section.section : section;
                const definition = this.automation.definitions[script];
                if (!definition) continue;
                if (typeof section !== 'object' && !this.automation.settings(script).enabled) continue;
                if (definition.endsSequence) {
                    if (this.automation.restartRevision === initialRevision) continue;
                    const settings = { ...this.automation.settings(script), ...(typeof section === 'object' ? section.settings : {}) };
                    const cooldown = mode === 'auto' && this.state.lastRestartAt != null && this.now() - this.state.lastRestartAt < 60000;
                    this.automation.restartContext = { hasErrors: hadErrors, cooldown };
                    if (this.automation.restartBlockReason(settings)) {
                        try { await this.execute(section); } finally { delete this.automation.restartContext; }
                        continue;
                    }
                    const signature = this.restartSignature(sections, index);
                    // Write the continuation before reload; no code after reload is required for recovery.
                    this.state.restartSignature = signature;
                    const previousRestartAt = this.state.lastRestartAt;
                    this.state.pending = { sections: sections.slice(index + 1), mode, hadErrors, internalReload: mode === 'auto' || mode === 'startup' };
                    this.state.lastRestartAt = this.now();
                    this.save();
                    try {
                        if (!await this.execute(section)) {
                            delete this.state.restartSignature;
                            delete this.state.pending;
                            if (previousRestartAt == null) delete this.state.lastRestartAt; else this.state.lastRestartAt = previousRestartAt;
                            this.save();
                        }
                    } catch (error) {
                        delete this.state.restartSignature;
                        delete this.state.pending;
                        if (previousRestartAt == null) delete this.state.lastRestartAt; else this.state.lastRestartAt = previousRestartAt;
                        this.save();
                        throw error;
                    }
                    delete this.automation.restartContext;
                    return;
                }
                if (!section?.scheduleGroup && mode !== 'startup' && mode !== 'manual_explicit' && !this.due(section)) continue;
                const settings = this.fingerprint(section);
                let succeeded = false;
                try { succeeded = await this.execute(section); }
                catch (error) { console.warn('Autopilot script failed:', section, error); }
                if (this.stopped || this.automation.lastResult?.stopped) return;
                if (!succeeded) {
                    hadErrors = true;
                    const end = section?.scheduleGroup && sections.slice(index + 1).find(item => item?.groupEnd && item.group.id === section.scheduleGroup);
                    if (end) end.failed = true;
                    this.retryAt = this.now() + (this.interval(end?.group ?? section) || 300000);
                    continue;
                }
                if (!section?.scheduleGroup) this.checkpoint(section, settings);
                else {
                    const end = sections.slice(index + 1).find(item => item?.groupEnd && item.group.id === section.scheduleGroup);
                    if (end) (end.boundaries ??= []).push(...(this.automation.lastResult?.boundaries ?? []));
                }
            }
            delete this.state.pending;
            this.save();
        } catch (error) {
            this.retryAt = this.now() + 60000;
            console.warn('Autopilot sequence failed:', error);
        } finally {
            delete this.automation.restartContext;
            this.running = false;
            this.automatic = false;
            this.changed();
            // A reload continuation is resumed by the next document, never by this one.
            if (!this.state.pending) this.arm();
        }
    }

    arm(delay) {
        this.clearTimer(this.timer);
        if (this.running || !this.options.enabled && !this.state.pending) return;
        this.timer = this.setTimer(() => void this.tick(), delay ?? 1000);
    }

    async tick() {
        if (this.running) return;
        if (!this.options.enabled && !['manual', 'manual_explicit', 'startup'].includes(this.state.pending?.mode)) return;
        if (!this.ready() || this.automation.running) { this.arm(1000); return; }
        const idleAt = this.state.lastActivity + this.options.idleMinutes * 60000;
        const pending = this.state.pending;
        if (!['manual', 'manual_explicit', 'startup'].includes(pending?.mode) && !(pending?.mode === 'auto' && pending?.internalReload) && this.now() < idleAt) { this.arm(idleAt - this.now()); return; }
        if (pending) {
            delete this.state.pending;
            this.save();
            await this.run(pending.sections, pending.mode, pending.hadErrors === true);
            if (!pending.sections.length) this.arm();
            return;
        }
        const sections = this.sections();
        const next = sections.filter(section => !this.automation.definitions[typeof section === 'object' ? section.section : section]?.endsSequence)
            .map(section => this.due(section) ? this.now() : (this.interval(section) === 0 ? this.dayBoundary(this.state.completed[typeof section === 'object' ? section.id : section]) : this.state.completed[typeof section === 'object' ? section.id : section].until));
        const wake = Math.max(Math.min(...next), this.retryAt ?? 0);
        if (wake > this.now()) { this.arm(Number.isFinite(wake) ? wake - this.now() : 60000); return; }
        await this.run(sections, 'auto');
    }

    dispose() {
        this.clearTimer(this.timer);
        this.save();
    }
}
