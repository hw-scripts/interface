// Чернетка моделі журналу; не підключена до розширення.
class InterfaceExecutionLog {
    #storage;
    #days = new Map();

    constructor(storage) {
        this.#storage = storage;
    }

    // nextDayTs — майбутня межа доби в секундах, отримана від сервера.
    dayKey(nextDayTs, now = Date.now()) {
        const boundary = Number(nextDayTs);
        if (!Number.isSafeInteger(boundary) || boundary * 1000 <= now) return null;
        return Math.floor(boundary / 86400);
    }

    #day(key) {
        if (!Number.isSafeInteger(key)) throw new TypeError('Invalid game day');
        if (this.#days.has(key)) return this.#days.get(key);
        const name = `executionLog:${key}`;
        const raw = this.#storage.get(name);
        const entries = raw === null ? [] : JSON.parse(raw);
        if (!Array.isArray(entries)) throw new TypeError('Invalid execution log');
        this.#storage[name] = this.#storage.observe(name, entries);
        const day = this.#storage[name];
        this.#days.set(key, day);
        return day;
    }

    // Форми відповідей підтверджені відповідними HAR; інші методи не вгадуються.
    static rewards(method, response) {
        let rewards;
        if (method === 'titanArtifactChestOpen' && Array.isArray(response?.reward)) rewards = response.reward;
        else if (method === 'quest_farmNonClan' && Array.isArray(response)) rewards = response;
        else if ((method === 'mailFarm' || method === 'consumableUseLootBox') &&
            response && typeof response === 'object' && !Array.isArray(response)) rewards = Object.values(response);
        else if (method === 'questFarm' && response && typeof response === 'object' && !Array.isArray(response)) rewards = [response];
        else return null;

        const totals = {};
        for (const reward of rewards) {
            if (!reward || typeof reward !== 'object' || Array.isArray(reward)) return null;
            for (const [type, entries] of Object.entries(reward)) {
                if (entries && typeof entries === 'object' && !Array.isArray(entries)) {
                    for (const [id, value] of Object.entries(entries)) {
                        const amount = Number(value);
                        if (!Number.isFinite(amount) || amount < 0) return null;
                        if (amount > 0) {
                            const key = `${type}:${id}`;
                            totals[key] = (totals[key] ?? 0) + amount;
                        }
                    }
                } else {
                    // Деякі ресурси, зокрема gold, приходять без окремого ID.
                    const amount = Number(entries);
                    if (!Number.isFinite(amount) || amount < 0) return null;
                    if (amount > 0) totals[type] = (totals[type] ?? 0) + amount;
                }
            }
        }
        return totals;
    }

    // [час початку, хто, блок позитивних дій]
    begin(dayKey, who, time = Date.now()) {
        if (typeof who !== 'string' || !who) throw new TypeError('Invalid block');
        const entry = [time, who, []];
        const day = this.#day(dayKey);
        day.push(entry);
        return day[day.length - 1];
    }

    // ident — ім'я скрипта; result — число або об'єкт сум за ключами «тип:ID».
    // [час першої, ідент, накопичено, кількість виконань, час останньої]
    action(block, ident, result, time = Date.now()) {
        if (typeof ident !== 'string' || !ident) throw new TypeError('Invalid script name');
        const resourceResult = result && typeof result === 'object' && !Array.isArray(result);
        if (resourceResult) {
            const values = Object.values(result);
            if (!values.length || values.some(value => !Number.isFinite(value) || value < 0))
                throw new TypeError('Invalid resource result');
            if (!values.some(value => value > 0)) return;
        } else if (!Number.isFinite(result) || result <= 0) return;
        let entry = block[2].find(item => item[1] === ident);
        if (!entry) {
            block[2].push([time, ident, resourceResult ? { ...result } : result, 1, time]);
            return;
        }
        if (resourceResult) {
            if (!entry[2] || typeof entry[2] !== 'object' || Array.isArray(entry[2]))
                throw new TypeError('Inconsistent result type');
            for (const [id, value] of Object.entries(result)) entry[2][id] = (entry[2][id] ?? 0) + value;
        } else {
            if (typeof entry[2] !== 'number') throw new TypeError('Inconsistent result type');
            entry[2] += result;
        }
        entry[3]++;
        entry[4] = time;
    }

    flush() {
        this.#storage.flush();
    }
}
