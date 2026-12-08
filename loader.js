class Loader {
    static resourceBaseUrl = '';
    static classes = new Map();
    static scripts = new Map();

    static async loadList(directory) {
        const response = await fetch(`${this.resourceBaseUrl}${directory}/.json`);
        if (!response.ok) throw new Error(`Cannot load list: ${directory}`);
        return response.json();
    }

    static async loadLocale(language) {
        const response = await fetch(`${this.resourceBaseUrl}locales/${language}.json`);
        if (!response.ok) throw new Error(`Cannot load locale: ${language}`);
        return response.json();
    }

    static async loadClass(name) {
        if (this.classes.has(name)) return this.classes.get(name);
        const response = await fetch(`${this.resourceBaseUrl}classes/${name}.js`);
        if (!response.ok) throw new Error(`Cannot load class: ${name}`);
        const source = await response.text();
        const Class = eval(`${source}\n;${name}`);
        this.classes.set(name, Class);
        return Class;
    }

    static async loadScript(name) {
        const [scriptResponse, parametersResponse] = await Promise.all([
            fetch(`${this.resourceBaseUrl}scripts/${name}.js`),
            fetch(`${this.resourceBaseUrl}scripts/${name}.json`)
        ]);
        if (!scriptResponse.ok || !parametersResponse.ok) throw new Error(`Cannot load script: ${name}`);
        const parameters = await parametersResponse.json();
        const source = await scriptResponse.text();
        return { source, parameters };
    }

    static async loadScripts() {
        const names = await this.loadList('scripts');
        const scripts = [];
        for (const name of names) scripts.push({ name, ...await this.loadScript(name) });
        return scripts;
    }
}
