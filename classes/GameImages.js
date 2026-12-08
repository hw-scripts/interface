    class GameImages {
        constructor(originalFetch) {
            this.originalFetch = originalFetch;
            this.cache = new Map();
            this.assetIndexes = new Map();
            this.atlases = new Map();
            this.images = new Map();
        }

        async get(atlasKey, textureName) {
            const key = JSON.stringify([atlasKey, textureName]);
            if (!this.cache.has(key))
                this.cache.set(key, this.load(atlasKey, textureName));

            const result = await this.cache.get(key);
            if (!result)
                this.cache.delete(key);
            return result;
        }

        fetchCached(cache, url, read) {
            if (!cache.has(url)) {
                const request = this.originalFetch.call(window, url)
                    .then(response => {
                        if (!response.ok) throw new Error(`HTTP ${response.status}: ${url}`);
                        return read(response);
                    })
                    .catch(error => {
                        if (cache.get(url) === request) cache.delete(url);
                        throw error;
                    });
                cache.set(url, request);
            }
            return cache.get(url);
        }

        async getUrl(name) {
            const flashVars = window.NXFlashVars;
            const indexUrl = String(flashVars?.index_url?.asset_index ?? '');
            const staticUrl = String(flashVars?.static_url ?? '').replace(/\/+$/, '');
            if (!indexUrl || !staticUrl) return '';
            const index = await this.fetchCached(this.assetIndexes, indexUrl, response =>
                indexUrl.toLowerCase().includes('.gz')
                    ? new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json()
                    : response.json());
            const path = index[name]?.path;
            return path ? `${staticUrl}/assets/${path}` : '';
        }

        async getAssetKeys() {
            const indexUrl = String(window.NXFlashVars?.index_url?.asset_index ?? '');
            if (!indexUrl) return [];
            const index = await this.fetchCached(this.assetIndexes, indexUrl, response =>
                indexUrl.toLowerCase().includes('.gz')
                    ? new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json()
                    : response.json());
            return Object.keys(index);
        }

        async getBest(atlases, textureName, width, height) {
            const candidates = [];
            const fileName = `${textureName}.png`;
            const files = (await this.getAssetKeys()).filter(key =>
                key === fileName || key.endsWith(`/${fileName}`));
            for (const assetKey of files) {
                try {
                    const imageUrl = await this.getUrl(assetKey);
                    const blob = await this.fetchCached(this.images, imageUrl, response => response.blob());
                    const image = await createImageBitmap(blob);
                    candidates.push({ assetKey, imageUrl, width: image.width, height: image.height });
                    image.close?.();
                } catch (error) {
                    console.warn('Unable to inspect avatar image', assetKey, error);
                }
            }
            for (const atlas of atlases) {
                const texture = await this.readTexture(atlas, textureName);
                if (texture && !candidates.some(item => item.atlasKey === texture.atlasKey))
                    candidates.push(texture);
            }
            const sufficient = candidates.filter(item => item.width >= width && item.height >= height);
            const ranked = sufficient.length ? sufficient : candidates;
            ranked.sort((a, b) => sufficient.length
                ? a.width * a.height - b.width * b.height
                : Math.min(b.width / width, b.height / height) - Math.min(a.width / width, a.height / height));
            const selected = ranked[0];

            if (!selected) return '';
            return selected.assetKey ? selected.imageUrl : this.get(selected.atlasKey, textureName);
        }

        // Reads a named texture from a game atlas, using the HWrunner algorithm.
        // Mapping user.avatarId to atlasKey and textureName is added separately.
        async readTexture(atlasKey, textureName) {
            try {
                atlasKey = String(atlasKey)
                    .replace(/^.*?\/assets\//i, '')
                    .replace(/\.([a-f0-9]{16,})\.xml$/i, '.xml');
                textureName = String(textureName);
                const flashVars = window.NXFlashVars;
                const indexUrl = String(flashVars?.index_url?.asset_index ?? '');
                const staticUrl = String(flashVars?.static_url ?? '').replace(/\/+$/, '');
                if (!indexUrl || !staticUrl) {
                    return '';
                }
                const index = await this.fetchCached(this.assetIndexes, indexUrl, response =>
                    indexUrl.toLowerCase().includes('.gz')
                        ? new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json()
                        : response.json());
                if (!index[atlasKey]) {
                    const matches = Object.keys(index).filter(key => key.endsWith(`/${atlasKey}`));
                    if (matches.length === 1) atlasKey = matches[0];
                }
                const atlasPath = index[atlasKey]?.path;
                if (!atlasPath) {
                    return '';
                }
                const atlasUrl = `${staticUrl}/assets/${atlasPath}`;
                const atlas = await this.fetchCached(this.atlases, atlasUrl, response => response.text());
                const imagePath = atlas.match(/<TextureAtlas\b[^>]*\bimagePath\s*=\s*["'](.*?)["']/i)?.[1];
                const frame = atlas.match(new RegExp(`<SubTexture\\b(?=[^>]*\\bname\\s*=\\s*["']${textureName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["'])[^>]*>`, 'i'))?.[0];
                if (!imagePath || !frame) {
                    return '';
                }
                const readAttribute = (name) => Number(frame.match(new RegExp(`\\b${name}\\s*=\\s*["'](\\d+)["']`, 'i'))?.[1]);
                const [x, y, width, height] = ['x', 'y', 'width', 'height'].map(readAttribute);

                const imageKey = atlasKey.slice(0, atlasKey.lastIndexOf('/') + 1) + imagePath;
                const imageAssetPath = index[imageKey]?.path;
                if (!imageAssetPath || ![x, y, width, height].every(Number.isFinite)
                    || x < 0 || y < 0 || width <= 0 || height <= 0) {
                    return '';
                }
                const imageUrl = `${staticUrl}/assets/${imageAssetPath}`;
                return { atlasKey, imageUrl, x, y, width, height };
            } catch (error) {
                console.warn('Unable to read game texture', atlasKey, textureName, error);
                return null;
            }
        }

        async load(atlasKey, textureName) {
            try {
                const texture = await this.readTexture(atlasKey, textureName);
                if (!texture) return '';
                const { imageUrl, x, y, width, height } = texture;
                const blob = await this.fetchCached(this.images, imageUrl, response => response.blob());
                const image = await createImageBitmap(blob);

                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                canvas.getContext('2d').drawImage(image, x, y, width, height, 0, 0, width, height);
                image.close?.();
                return canvas.toDataURL();
            } catch (error) {
                console.warn('Unable to load game image', atlasKey, textureName, error);
                return '';
            }
        }
    }

