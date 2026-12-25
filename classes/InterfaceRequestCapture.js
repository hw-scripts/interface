class InterfaceRequestCapture {
    constructor(storage) { this.storage = storage; }

    trim() {
        const entries = this.storage.openRequestCapture();
        while (entries.length && JSON.stringify(entries).length * 2 > 1024 * 1024) entries.shift();
    }

    async archive(save) {
        const entries = this.storage.openRequestCapture();
        if (!entries.length) return true;
        const count = entries.length;
        const content = JSON.stringify(entries);
        if (!await save(content)) return false;
        if (JSON.stringify(entries.slice(0, count)) !== content) return false;
        entries.splice(0, count);
        return this.storage.flush();
    }

    get enabled() { return this.storage.settingsGet('requestCaptureEnabled') === true; }

    beginScript(script) {
        if (!this.enabled) return null;
        const scope = { script, pending: [], error: null };
        this.scriptScope = scope;
        return scope;
    }

    failScript(scope, error) {
        if (scope && !scope.error) scope.error = String(error?.message ?? error);
    }

    endScript(scope) {
        if (!scope) return;
        if (this.scriptScope === scope) this.scriptScope = null;
        if (!scope.error) return;
        try {
            for (const entry of scope.pending)
                this.storage.openRequestCapture().push({ ...entry, script: scope.script, processingError: scope.error });
            this.trim();
        } catch (error) { console.error('Request capture failed:', error); }
    }

    record(source, request, response, status, time = Date.now()) {
        if (!this.enabled) return;
        try {
            if (request instanceof ArrayBuffer || ArrayBuffer.isView(request)) request = new TextDecoder().decode(request);
            if (response instanceof ArrayBuffer || ArrayBuffer.isView(response)) response = new TextDecoder().decode(response);
            if (typeof request === 'string') {
                try { request = JSON.parse(request); } catch { return; }
            }
            if (typeof response === 'string') {
                try { response = JSON.parse(response); } catch { /* Preserve non-JSON responses. */ }
            }
            if (!Array.isArray(request?.calls)) return;
            const filter = String(this.storage.settingsGet('requestCaptureMethods') ?? '')
                .split(/[\s,;]+/).filter(Boolean);
            const results = Array.isArray(response?.results) ? response.results : [];
            for (const call of request.calls) {
                if (typeof call?.name !== 'string' || filter.length && !filter.includes(call.name)) continue;
                const result = results.find(item => item?.ident === call.ident);
                const successful = Number(status) === 200 && !response?.error && !result?.error &&
                    !result?.result?.error && !result?.result?.response?.error &&
                    result?.result && Object.hasOwn(result.result, 'response');
                const entry = { time, source, method: call.name, args: call.args ?? {}, status,
                    response: result?.result ?? result?.error ?? response?.error ?? (results.length ? null : response ?? null) };
                if (source === 'script' && Number(status) === 200 && call.name === 'clan_prestigeFarmAllRewards' &&
                    entry.response?.name === 'NotAvailable' && entry.response?.description === 'Level reward not available') continue;
                if (source === 'script' && Number(status) === 200 && call.name === 'titanArenaFarmDailyReward' &&
                    entry.response?.name === 'NotAvailable' &&
                    (entry.response?.description === 'titan arena daily reward' ||
                     /^up-to-date titanArenaProgress for user #\d+$/.test(entry.response?.description ?? ''))) continue;
                const copy = JSON.parse(JSON.stringify(entry));
                if (source === 'script' && successful) {
                    if (this.scriptScope) this.scriptScope.pending.push(copy);
                    continue;
                }
                this.storage.openRequestCapture().push(copy);
                this.trim();
            }
        } catch (error) { console.error('Request capture failed:', error); }
    }

    export() { return JSON.stringify(this.storage.openRequestCapture(), null, 2); }
    clear() { this.storage.openRequestCapture().splice(0); }
}
