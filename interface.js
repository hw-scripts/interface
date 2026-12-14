(async function () {
    console.info('[Interface] Started');

    //#region Listen for manifest data
    class Manifest {
        #ready;

        constructor() {
            this.#ready = new Promise(resolve => {
                const receive = event => {
                    if (event.source !== window) return;
                    if (event.data?.type !== 'interface.Manifest') return;
                    for (const [name, value] of Object.entries(event.data.data)) {
                        Object.defineProperty(this, name, { value, enumerable: true });
                    }
                    window.removeEventListener('message', receive);
                    resolve();
                };
                window.addEventListener('message', receive);
            });
        }

        async load(timeout = 5000) {
            let timer;
            try {
                await Promise.race([
                    this.#ready,
                    new Promise((_, reject) => {
                        timer = setTimeout(() => reject(new Error('Manifest timeout')), timeout);
                    })
                ]);
            } finally {
                clearTimeout(timer);
            }
            return this;
        }
    }
    const manifest = new Manifest();

    //#endregion

    //#region Game class interception
    class Game {
        constructor() {
            this.classes = Object.create(null);
            this.originals = Object.create(null);
            this.lambdaFunctions = Object.create(null);
            this.registry = null;
            const names = {
                BattlePresets: 'game.battle.controller.thread.BattlePresets',
                DataStorage: 'game.data.storage.DataStorage',
                BattleConfigStorage: 'game.data.storage.battle.BattleConfigStorage',
                BattleInstantPlay: 'game.battle.controller.instant.BattleInstantPlay',
                MultiBattleInstantReplay: 'game.battle.controller.instant.MultiBattleInstantReplay',
                MultiBattleResult: 'game.battle.controller.MultiBattleResult',
                PlayerMissionData: 'game.model.user.mission.PlayerMissionData',
                PlayerMissionBattle: 'game.model.user.mission.PlayerMissionBattle',
                GameModel: 'game.model.GameModel',
                AssetStorage: 'game.assets.storage.AssetStorage',
                CommandManager: 'game.command.CommandManager',
                MissionCommandList: 'game.command.rpc.mission.MissionCommandList',
                RPCCommandBase: 'game.command.rpc.RPCCommandBase',
                PlayerTowerData: 'game.model.user.tower.PlayerTowerData',
                TowerCommandList: 'game.command.tower.TowerCommandList',
                PlayerHeroTeamResolver: 'game.model.user.hero.PlayerHeroTeamResolver',
                BattlePausePopup: 'game.view.popup.battle.BattlePausePopup',
                BattlePopup: 'game.view.popup.battle.BattlePopup',
                DisplayObjectContainer: 'starling.display.DisplayObjectContainer',
                GuiClipContainer: 'engine.core.clipgui.GuiClipContainer',
                BattlePausePopupClip: 'game.view.popup.battle.BattlePausePopupClip',
                ClipLabel: 'game.view.gui.components.ClipLabel',
                ClipLabelBase: 'game.view.gui.components.ClipLabelBase',
                Translate: 'com.progrestar.common.lang.Translate',
                ClipButtonLabeledCentered: 'game.view.gui.components.ClipButtonLabeledCentered',
                BattlePausePopupMediator: 'game.mediator.gui.popup.battle.BattlePausePopupMediator',
                SettingToggleButton: 'game.mechanics.settings.popup.view.SettingToggleButton',
                PlayerDungeonData: 'game.mechanics.dungeon.model.PlayerDungeonData',
                NextDayUpdatedManager: 'game.model.user.NextDayUpdatedManager',
                BattleController: 'game.battle.controller.BattleController',
                BattleSettingsModel: 'game.battle.controller.BattleSettingsModel',
                BooleanProperty: 'engine.core.utils.property.BooleanProperty',
                RuleStorage: 'game.data.storage.rule.RuleStorage',
                BattleConfig: 'battle.BattleConfig',
                BattleGuiMediator: 'game.battle.gui.BattleGuiMediator',
                BooleanPropertyWriteable: 'engine.core.utils.property.BooleanPropertyWriteable',
                BattleLogEncoder: 'battle.log.BattleLogEncoder',
                BattleLogReader: 'battle.log.BattleLogReader',
                PlayerSubscriptionInfoValueObject: 'game.model.user.subscription.PlayerSubscriptionInfoValueObject',
                AdventureMapCamera: 'game.mechanics.adventure.popup.map.AdventureMapCamera',
                GameNavigator: 'game.screen.navigator.GameNavigator',
                TitanArtifactChestRewardPopupMediator: 'game.mechanics.titan_arena.mediator.chest.TitanArtifactChestRewardPopupMediator',
                ArtifactChestRewardPopupMediator: 'game.view.popup.artifactchest.rewardpopup.ArtifactChestRewardPopupMediator',
                GameBattleView: 'game.mediator.gui.popup.battle.GameBattleView',
                BattleThread: 'game.battle.controller.thread.BattleThread',
                Slider: 'feathers.controls.Slider',
                BuyItemPopup: 'game.view.popup.shop.buy.BuyItemPopup',
                BuyTitanArtifactItemPopup: 'game.view.popup.shop.buy.BuyTitanArtifactItemPopup',
                BuyTitanArtifactItemPopupMediator: 'game.mediator.gui.popup.shop.buy.BuyTitanArtifactItemPopupMediator',
                BuyItemPopupMediator: 'game.mediator.gui.popup.shop.buy.BuyItemPopupMediator',
                PopupMediatorBase: 'game.mediator.gui.popup.PopupMediatorBase',
                VipRuleValueObject: 'game.data.storage.rule.VipRuleValueObject',
                WorldMapStoryDrommerHelper: 'game.mediator.gui.worldmap.WorldMapStoryDrommerHelper',
                TeamGatherPopupMediator: 'game.mediator.gui.popup.team.TeamGatherPopupMediator',
                InvasionBossTeamGatherPopupMediator: 'game.mechanics.invasion.mediator.boss.InvasionBossTeamGatherPopupMediator',
                TeamGatherPopupHeroValueObject: 'game.mediator.gui.popup.team.TeamGatherPopupHeroValueObject',
                ObjectPropertyWriteable: 'engine.core.utils.property.ObjectPropertyWriteable',
                Player: 'game.model.user.Player',
                PlayerInventory: 'game.model.user.inventory.PlayerInventory',
                PlayerClanDominationData: 'game.mechanics.clanDomination.model.PlayerClanDominationData',
                Game: 'Game',
                MechanicStorage: 'game.data.storage.mechanic.MechanicStorage',
                PopupStashEventParams: 'game.mediator.gui.popup.PopupStashEventParams',
                CrossClanWarSelectModeMediator: 'game.mechanics.cross_clan_war.popup.selectMode.CrossClanWarSelectModeMediator',
                ClanIslandPopupMediator: 'game.view.gui.ClanIslandPopupMediator',
                PlayerShopData: 'game.model.user.shop.PlayerShopData',
                IntMap: 'haxe.ds.IntMap',
                PlayerShopDataEntry: 'game.model.user.shop.PlayerShopDataEntry',
                BrawlShopPopupMediator: 'game.mechanics.brawl.mediator.BrawlShopPopupMediator',
                PlayerSeasonAdventureData: 'game.mechanics.season_adventure.model.PlayerSeasonAdventureData',
            };
            for (const [name, property] of Object.entries(names))
                this.watchClass(name, property);
        }

        watchClass(name, property) {
            const game = this;
            const descriptor = Object.getOwnPropertyDescriptor(Object.prototype, property);
            if (descriptor) {
                console.warn('Game class registration is already intercepted:', property);
                return;
            }
            Object.defineProperty(Object.prototype, property, {
                configurable: true,
                set(value) {
                    // Preserve the game's own registry entry and class identity.
                    Object.defineProperty(this, property, {
                        value, writable: true, enumerable: true, configurable: true
                    });
                    game.registry ??= this;
                    game.classes[name] = value;
                    delete Object.prototype[property];
                    game.callFunction(name, value);
                }
            });
        }

        setFunction(name, lambda) {
            if (typeof name !== 'string' || typeof lambda !== 'function')
                throw new TypeError('setFunction requires a class name and a function');
            this.lambdaFunctions[name] = lambda;
            return this;
        }

        callFunction(name, value) {
            return this.lambdaFunctions[name]?.(value);
        }

        syncSkillPoints(points) {
            const model = this.classes.GameModel;
            const playerType = this.classes.Player;
            const dataType = this.registry?.['game.model.user.refillable.PlayerRefillableData'];
            const entryType = this.registry?.['game.model.user.refillable.PlayerRefillableEntry'];
            const instance = Object.entries(model?.__properties__ ?? {}).find(([, name]) => name === 'get_instance')?.[0];
            const getter = Object.entries(dataType?.prototype?.__properties__ ?? {}).find(([, name]) => name === 'get_skillpoints')?.[0];
            if (!instance || typeof model?.[instance] !== 'function' || typeof playerType !== 'function' ||
                typeof dataType !== 'function' || typeof entryType !== 'function' || !getter ||
                Number(points?.id) !== 2 || !Number.isFinite(Number(points.amount)) ||
                !Number.isFinite(Number(points.lastRefill)) || !Number.isFinite(Number(points.boughtToday)))
                throw new Error('Skill points synchronization unavailable');
            const find = (object, type) => {
                const matches = [...new Set(Object.values(Object.getOwnPropertyDescriptors(object ?? {}))
                    .map(descriptor => descriptor.value).filter(value => value instanceof type))];
                if (matches.length !== 1) throw new Error('Skill points model not found');
                return matches[0];
            };
            const player = find(model[instance](), playerType);
            const data = find(player, dataType);
            const entry = data[getter]?.();
            if (!(entry instanceof entryType) || typeof entry.sync !== 'function')
                throw new Error('Skill points synchronization unavailable');
            entry.sync(points);
        }
    }
    const theGame = new Game();
    theGame.setFunction('VipRuleValueObject', VipRuleValueObject => {
        const hook = () => {
            const prototype = VipRuleValueObject?.prototype;
            const method = prototype?.__properties__?.get_clanQuestsFastFarm;
            if (typeof prototype?.[method] !== 'function') return false;
            prototype[method] = function () { return 0; };
            return true;
        };
        if (!hook()) queueMicrotask(() => {
            if (!hook()) console.warn('Clan quests fast farm property was not available after registration');
        });
    });

    function navigateToGameSection(section) {
        const { MechanicStorage, PopupStashEventParams, Game, GameNavigator } = theGame.classes;
        const mechanic = MechanicStorage?.[section];
        const instance = Object.entries(Game?.__properties__ ?? {})
            .find(([, name]) => name === 'get_instance')?.[0];
        const navigator = Object.entries(Game?.prototype?.__properties__ ?? {})
            .find(([, name]) => name === 'get_navigator')?.[0];
        const navigate = Object.keys(GameNavigator?.prototype ?? {})[20];
        if (mechanic == null || !instance || !navigator || !navigate || !PopupStashEventParams)
            throw new Error(`Game navigation is unavailable: ${section}`);
        return Game[instance]()[navigator]()[navigate](mechanic, new PopupStashEventParams());
    }
    let valkyriesBlessing = false;
    theGame.setFunction('BattleGuiMediator', BattleGuiMediator => {
        const hook = () => {
            const prototype = BattleGuiMediator?.prototype;
            const keys = prototype && Object.keys(prototype);
            const method = keys?.[45];
            if (typeof prototype?.[method] !== 'function') return false;
            const original = prototype[method];
            prototype[method] = function (...args) {
                if (!valkyriesBlessing) return original.apply(this, args);
                try {
                    const setValue = Object.keys(theGame.classes.BooleanPropertyWriteable.prototype)[0];
                    this[keys[9]][setValue](true);
                    this[keys[10]][setValue](true);
                } catch (error) {
                    console.error('Unable to enable Valkyries blessing:', error);
                    return original.apply(this, args);
                }
            };
            return true;
        };
        if (!hook()) queueMicrotask(() => {
            if (!hook()) console.warn('BattleGuiMediator acceleration method was not available after registration');
        });
    });

    theGame.lib = null;

    theGame.libraryReady = new Promise(resolve => { theGame.resolveLibrary = resolve; });
    theGame.setFunction('GameModel', GameModel => {
        const hook = () => {
            const prototype = GameModel?.prototype;
            if (typeof prototype?.start !== 'function')
                return false;
            if (theGame.originals.GameModel)
                return true;

            const original = prototype.start;
            theGame.originals.GameModel = { start: original };
            prototype.start = function (...args) {
                theGame.lib = args[1]?.raw;


                if (theGame.lib != null)
                    theGame.resolveLibrary(theGame.lib);
                return original.apply(this, args);
            };
            return true;
        };
        if (!hook()) {
            // Some builds finish defining the prototype after registration.
            queueMicrotask(() => {
                if (!hook())
                    console.warn('GameModel.start was not available after registration');
            });
        }
    });
    //#endregion

    //#region Game assets
    class GameAssets {
        #game;
        #images = null;

        constructor(game) {
            this.#game = game;
            this.index = null;
            this.config = null;
            this.storage = null;
            let resolveReady;
            this.ready = new Promise(resolve => { resolveReady = resolve; });

            game.setFunction('AssetStorage', AssetStorage => {
                const hook = () => {
                    const prototype = AssetStorage?.prototype;
                    if (typeof prototype?.init !== 'function') return false;
                    if (game.originals.AssetStorage) return true;

                    const assets = this;
                    const original = prototype.init;
                    game.originals.AssetStorage = { init: original };
                    prototype.init = function (...args) {
                        const result = original.apply(this, args);
                        assets.storage = this;
                        assets.index = args[0];
                        assets.config = args[1];
                        resolveReady(assets);


                        return result;
                    };
                    return true;
                };
                if (!hook()) {
                    queueMicrotask(() => {
                        if (!hook()) console.warn('AssetStorage.init was not available after registration');
                    });
                }
            });
        }

        async getUrl(name) {
            this.#images ??= new (await Loader.loadClass('GameImages'))(ajax.original.fetch);
            return this.#images.getUrl(name);
        }

        getAtlas(section, id) {
            return this.config?.[section]?.[id] ?? null;
        }

        async getUnitIconUrl(kind, id) {
            const library = this.#game.lib;
            const reference = library?.[kind]?.[id]?.iconAssetTexture;
            if (!reference) return '';
            const texture = String(reference), separator = texture.lastIndexOf(':');
            if (separator > 0 || kind === 'hero') {
                this.#images ??= new (await Loader.loadClass('GameImages'))(ajax.original.fetch);
                const atlas = separator > 0 ? texture.slice(0, separator) : 'hero_icons_only/hero_icons_only.xml';
                const name = separator >= 0 ? texture.slice(separator + 1) : texture.slice(texture.lastIndexOf('/') + 1);
                return this.#images.get(atlas, name);
            }
            return this.getUrl(texture);
        }

        async getAvatarUrl(avatarId) {
            const [library] = await Promise.all([this.#game.libraryReady, this.ready]);
            const avatar = library.playerAvatar?.[avatarId];
            if (!avatar) return '';

            if (avatar.assetType === 'external_file') {
                return this.getUrl(avatar.assetOwnerId);
            }

            let atlasKey;
            let textureName;
            if (avatar.assetType === 'hero_icon') {
                atlasKey = this.getAtlas('inventory', avatar.assetTypeAtlas)?.atlas;
                textureName = avatar.assetOwnerId;
                if (!atlasKey) {
                    this.#images ??= new (await Loader.loadClass('GameImages'))(ajax.original.fetch);
                    const indexedAtlases = (await this.#images.getAssetKeys()).filter(key => key.endsWith('.xml'));
                    const atlases = [...new Set([
                        ...indexedAtlases,
                        ...Object.values(this.config?.inventory ?? {}).map(entry => entry?.atlas)
                    ].filter(Boolean))];
                    return this.#images.getBest(atlases, textureName, 64, 64);
                }
            } else if (avatar.assetType === 'hero') {
                const reference = library.hero?.[avatar.assetOwnerId]?.iconAssetTexture;
                if (!reference) return '';
                const texture = String(reference);
                const separator = texture.lastIndexOf(':');
                atlasKey = separator > 0
                    ? texture.slice(0, separator)
                    : 'hero_icons_only/hero_icons_only.xml';
                textureName = separator >= 0
                    ? texture.slice(separator + 1)
                    : texture.slice(texture.lastIndexOf('/') + 1);
            } else {
                return '';
            }

            if (!atlasKey || !textureName) return '';
            this.#images ??= new (await Loader.loadClass('GameImages'))(ajax.original.fetch);
            return this.#images.get(atlasKey, textureName);
        }
    }
    const gameAssets = new GameAssets(theGame);
    //#endregion

    //#region Network interception
    // AJAX send filter
    class AjaxSendFilter {
        constructor() {
            this.lambdaFunctions = Object.create(null);
        }

        setFunction(method, url, lambda) {
            if (typeof method !== 'string' || typeof url !== 'string')
                throw new TypeError('Method and URL pattern must be strings');
            if (typeof lambda !== 'function')
                throw new TypeError('The last argument must be a function');

            // Validate the regular expression before registering the callback.
            new RegExp(url);
            const key = method.toLowerCase();
            this.lambdaFunctions[key] ??= Object.create(null);
            this.lambdaFunctions[key][url] = lambda;
            return this;
        }

        async callFunction(method, url, header, response) {
            const functions = this.lambdaFunctions[method.toLowerCase()];
            if (!functions)
                return;

            for (const [pattern, lambda] of Object.entries(functions)) {
                if (!new RegExp(pattern).test(url))
                    continue;

                try {
                    await lambda(header, response);
                } catch (error) {
                    console.error('AjaxSendFilter callback failed:', method, pattern, error);
                }
            }
        }
    }
    // Overriding the methods for sending requests to the server and receiving responses
    class AJAX {
        /**
         * @property sendFilter
         * @property fetchFilter
         * @property socketFilter
         */
        constructor() {
            const ajax = this;
            // Original functions
            ajax.original = {
                open: XMLHttpRequest.prototype.open,
                setRequestHeader: XMLHttpRequest.prototype.setRequestHeader,
                send: XMLHttpRequest.prototype.send,
                sendWebSocket: WebSocket.prototype.send,
                fetch: window.fetch
            };
            // XMLHttpRequest
            XMLHttpRequest.prototype.open = function (method, url) {
                this.requestObject = {
                    method,
                    url,
                    request: {
                        headers: {}
                    },
                    response: {
                        status: null,
                        headers: {}
                    }
                };
                return ajax.original.open.apply(this, arguments);
            };
            XMLHttpRequest.prototype.setRequestHeader = function (name, value) {
                this.requestObject.request.headers[name] = value;
                return ajax.original.setRequestHeader.apply(this, arguments);
            };
            ajax.sendFilter = new AjaxSendFilter(); // Create sending filters set
            XMLHttpRequest.prototype.send = function (body) {
                this.requestObject.request.body = body;
                ajax.gameApi?.observe(this.requestObject);
                let request;
                try {
                    const text = body instanceof ArrayBuffer || ArrayBuffer.isView(body)
                        ? new TextDecoder().decode(body) : body;
                    request = JSON.parse(text);
                } catch { /* Not a JSON RPC request. */ }
                if (Array.isArray(request?.calls) && request.calls.some(call => call.name === 'consumableUseHeroXp') &&
                    request.calls.every(call => call.ident != null && (
                        call.name === 'consumableUseHeroXp' && call.args?.heroId != null ||
                        call.name === 'stashClient' && Array.isArray(call.args?.data)
                    ))) {
                    const originalReady = this.onreadystatechange;
                    this.onreadystatechange = function () {
                        if (this.readyState === 4 && this.status === 200) {
                            try {
                                const isText = this.responseType === '' || this.responseType === 'text';
                                const response = isText ? JSON.parse(this.responseText) : this.response;
                                if (response?.error?.name === 'NotEnough' &&
                                    response.error.call?.name === 'consumableUseHeroXp') {
                                    console.warn('[Interface] Game request failed:', request, response);
                                    const replacement = {
                                        ...response,
                                        error: undefined,
                                        results: request.calls.map(call => ({
                                            ident: call.ident,
                                            result: {
                                                response: call.name === 'stashClient'
                                                    ? call.args.data.map(() => true)
                                                    : { heroXp: { [call.args.heroId]: 0 } }
                                            }
                                        }))
                                    };
                                    const value = isText ? JSON.stringify(replacement) : replacement;
                                    Object.defineProperty(this, 'response', { configurable: true, value });
                                    if (isText) Object.defineProperty(this, 'responseText', { configurable: true, value });
                                }
                            } catch (error) {
                                console.error('[Interface] Unable to intercept potion response:', error);
                            }
                        }
                        return originalReady?.apply(this, arguments);
                    };
                }
                this.addEventListener('loadend', () => {
                    this.requestObject.response.status = this.status;
                    this.getAllResponseHeaders()
                        .trim()
                        .split(/[\r\n]+/)
                        .filter(Boolean)
                        .forEach(line => {
                            const index = line.indexOf(':');
                            if (index >= 0) {
                                const name = line.slice(0, index).trim();
                                const value = line.slice(index + 1).trim();
                                this.requestObject.response.headers[name] = value;
                            }
                        });
                    this.requestObject.response.body = this.response;
                    const headers = ((request, response) => Object.fromEntries(
                        new Map(
                            [...Object.entries(request), ...Object.entries(response)]
                                .map(([name, value]) => [name.toLowerCase(), [name, value]])
                        ).values()
                    ))(
                        this.requestObject.request.headers,
                        this.requestObject.response.headers
                    );
                    void ajax.sendFilter.callFunction(
                        this.requestObject.method,
                        this.requestObject.url,
                        headers,
                        this.response
                    );
                }, { once: true });
                return ajax.original.send.apply(this, arguments);
            };
            // fetch
            ajax.fetchFilter = new AjaxSendFilter(); // Create sending filters set
            window.fetch = async function (input, init) {
                const request = new Request(input, init);
                const response = await ajax.original.fetch.call(this, request);
                const headers = Object.fromEntries([
                    ...request.headers,
                    ...response.headers
                ]);
                try {
                    void ajax.fetchFilter.callFunction(
                        request.method,
                        request.url,
                        headers
                    ).catch(error => {
                        console.error('Fetch response processing failed:', error);
                    });
                } catch (error) {
                    console.error('Fetch response processing failed:', error);
                }

                return response;
            };

            // WebSocket
            ajax.socketFilter = new AjaxSendFilter(); // Create sending filters set
            const sockets = new WeakSet();
            const listen = socket => {
                if (sockets.has(socket)) return;
                sockets.add(socket);
                socket.addEventListener('message', event => {
                    void ajax.socketFilter.callFunction(
                        'receive', socket.url, { url: socket.url }, event.data
                    );
                });
            };
            window.WebSocket = new Proxy(window.WebSocket, {
                construct(target, args, newTarget) {
                    const socket = Reflect.construct(target, args, newTarget);
                    listen(socket);
                    return socket;
                }
            });
            WebSocket.prototype.send = function (body) {
                listen(this);
                ajax.socketFilter.callFunction(
                    'send',
                    this.url,
                    {},
                    body
                );
                return ajax.original.sendWebSocket.apply(this, arguments);
            };
        }
    }
    class InterfaceGameApi {
        constructor(original) {
            this.original = original;
            this.headers = null;
            this.url = null;
            this.requestId = 0;
            this.pending = Promise.resolve();
        }

        observe(request) {
            if (request.method?.toUpperCase() !== 'POST' || !/\/(api|rpc)\/$/.test(request.url)) return;
            const headers = Object.fromEntries(Object.entries(request.request.headers)
                .map(([name, value]) => [name.toLowerCase(), value]));
            if (!headers['x-auth-token'] || !headers['x-auth-session-id']) return;
            this.url = request.url;
            this.headers = headers;
            this.requestId = Math.max(this.requestId, Number(headers['x-request-id']) || 0);
        }

        static md5(text) {
            const bytes = new TextEncoder().encode(text);
            const buffer = new ArrayBuffer(Math.ceil((bytes.length + 9) / 64) * 64);
            const padded = new Uint8Array(buffer);
            padded.set(bytes);
            padded[bytes.length] = 128;
            const view = new DataView(buffer);
            view.setUint32(buffer.byteLength - 8, (bytes.length * 8) >>> 0, true);
            view.setUint32(buffer.byteLength - 4, Math.floor(bytes.length / 0x20000000), true);
            const state = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476];
            const shifts = [[7, 12, 17, 22], [5, 9, 14, 20], [4, 11, 16, 23], [6, 10, 15, 21]];
            for (let offset = 0; offset < buffer.byteLength; offset += 64) {
                let [a, b, c, d] = state;
                for (let i = 0; i < 64; i++) {
                    const round = Math.floor(i / 16);
                    const f = round === 0 ? (b & c) | (~b & d)
                        : round === 1 ? (d & b) | (~d & c)
                        : round === 2 ? b ^ c ^ d : c ^ (b | ~d);
                    const g = round === 0 ? i : round === 1 ? (5 * i + 1) % 16
                        : round === 2 ? (3 * i + 5) % 16 : (7 * i) % 16;
                    const sum = (a + f + Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000)
                        + view.getUint32(offset + g * 4, true)) | 0;
                    const shift = shifts[round][i % 4];
                    [a, b, c, d] = [d, (b + ((sum << shift) | (sum >>> (32 - shift)))) | 0, b, c];
                }
                [a, b, c, d].forEach((value, index) => { state[index] = (state[index] + value) | 0; });
            }
            return state.map(value => [0, 8, 16, 24]
                .map(shift => ((value >>> shift) & 255).toString(16).padStart(2, '0')).join('')).join('');
        }

        call(name, args = {}, context = {}) {
            const execute = () => this.send(name, args, context);
            const result = this.pending.then(execute);
            this.pending = result.catch(() => {});
            return result;
        }

        async send(name, args, context = {}) {
            if (!this.headers || !this.url) throw new Error('SCRIPT_API_NOT_READY');
            const body = JSON.stringify({ calls: [{ name, args, ident: 'body',
                context: { actionTs: Math.floor(performance.now()), ...context } }] });
            const headers = { ...this.headers, 'x-request-id': String(++this.requestId) };
            let signature = `${headers['x-request-id']}:${headers['x-auth-token']}:${headers['x-auth-session-id']}:${body}:LIBRARY-VERSION=1UNIQUE-SESSION-ID=${headers['x-env-unique-session-id']}`;
            if (headers['x-env-unique-session-uuid']) signature += `UNIQUE-SESSION-UUID=${headers['x-env-unique-session-uuid']}`;
            headers['x-auth-signature'] = InterfaceGameApi.md5(signature);
            return new Promise((resolve, reject) => {
                const xhr = new XMLHttpRequest();
                const fail = (failure, response = null) => {
                    failure.rpcMethod = name;
                    failure.rpcRequest = JSON.parse(body);
                    failure.rpcResponse = response;
                    failure.httpStatus = xhr.status;
                    reject(failure);
                };
                this.original.open.call(xhr, 'POST', this.url, true);
                xhr.responseType = 'json';
                xhr.timeout = 30000;
                xhr.onerror = xhr.ontimeout = () => fail(new Error('SCRIPT_NETWORK_ERROR'));
                xhr.onload = () => {
                    const response = xhr.response;
                    const result = response?.results?.find(item => item.ident === 'body');
                    const error = response?.error || result?.error || result?.result?.error || result?.result?.response?.error;
                    if (xhr.status !== 200 || error || !result?.result || !('response' in result.result)) {
                        const failure = new Error(error?.description || error?.name || 'SCRIPT_API_ERROR');
                        if (error?.name) failure.rpcErrorName = error.name;
                        fail(failure, response);
                    } else resolve(result.result.response);
                };
                for (const [key, value] of Object.entries(headers)) this.original.setRequestHeader.call(xhr, key, value);
                this.original.send.call(xhr, body);
            });
        }
    }

    const ajax = new AJAX();
    const gameApi = new InterfaceGameApi(ajax.original);
    ajax.gameApi = gameApi;
    //#endregion


    //#region Task definitions
    class Task {
        #lambda = null;
        #enabled = true;
        #rules = [];
        #delay = 0;
        #timer = null;
        #run = null;
        #execution = null;
        #listeners = new Map();

        listen(name, lambda) {
            if (typeof lambda !== 'function') throw new TypeError('Expected an event handler');
            this.#listeners.set(name, lambda);
            return this;
        }

        async handleEvent(name, event) {
            if (!this.#enabled) return;
            return this.#listeners.get(name)?.call(this, event);
        }

        set(properties) {
            Object.assign(this, properties);
            return this;
        }

        callFunction(lambda) {
            if (typeof lambda !== 'function') throw new TypeError('Expected a function');
            this.#lambda = lambda;
            return this;
        }

        async call(properties) {
            this.set(properties);
            if (!this.#enabled) return;
            if (!this.#lambda) throw new Error('Task function is not set');
            return this.#lambda.call(this, this);
        }

        enable(enabled) {
            this.#enabled = Boolean(enabled);
            if (!this.#enabled) this.stop();
            return this;
        }

        repeatFor(count, interval = 0) {
            if (!Number.isInteger(count) || count < 0)
                throw new TypeError('Count must be a non-negative integer');
            return this.#addRule(completed => completed < count, interval);
        }

        repeatUntil(condition, interval = 0) {
            if (typeof condition !== 'function') throw new TypeError('Expected a condition function');
            return this.#addRule(() => !condition.call(this, this), interval);
        }

        repeatWhile(condition, interval = 0) {
            if (typeof condition !== 'function') throw new TypeError('Expected a condition function');
            return this.#addRule(() => condition.call(this, this), interval);
        }

        #addRule(test, interval) {
            this.#checkDelay(interval);
            this.#rules.push({ test, interval });
            return this;
        }

        #checkDelay(ms) {
            if (!Number.isFinite(ms) || ms < 0)
                throw new TypeError('Delay must be a non-negative number');
        }

        timeout(ms) {
            this.#checkDelay(ms);
            this.#delay = ms;
            return this;
        }

        start() {
            if (!this.#enabled || this.#run) return this;
            if (!this.#lambda) throw new Error('Task function is not set');

            const run = { completed: 0 };
            this.#run = run;
            const tick = async () => {
                try {
                    // A stopped invocation may still be finishing after a restart.
                    if (this.#execution) await this.#execution;
                    if (this.#run !== run) return;
                    if (!this.#rules.every(rule => rule.test(run.completed))) {
                        this.stop();
                        return;
                    }

                    const execution = this.call();
                    this.#execution = execution;
                    try {
                        await execution;
                    } finally {
                        if (this.#execution === execution) this.#execution = null;
                    }
                    if (this.#run !== run) return;
                    run.completed++;

                    if (!this.#rules.length) {
                        this.stop();
                        return;
                    }
                    const interval = Math.max(...this.#rules.map(rule => rule.interval));
                    this.#timer = setTimeout(tick, interval);
                } catch (error) {
                    if (this.#run === run) this.stop();
                    console.error('Task failed:', error);
                }
            };
            this.#timer = setTimeout(tick, this.#delay);
            return this;
        }

        stop() {
            clearTimeout(this.#timer);
            this.#timer = null;
            this.#run = null;
            return this;
        }
    }

    class Tasks {
        #tasks = new Map();
        #listeners = new Map();

        sendTo(signals) {
            for (const [signal, names] of Object.entries(signals)) {
                this.#listeners.get(signal)?.();
                const unsubscribe = Events.listen(signal, event => {
                    const tasks = names === true
                        ? this.#tasks.values()
                        : names.map(name => this.#tasks.get(name));
                    for (const task of tasks) {
                        if (!task) continue;
                        void task.handleEvent(signal, event).catch(error => {
                            console.error('Task event handler failed:', signal, error);
                        });
                    }
                });
                this.#listeners.set(signal, unsubscribe);
            }
            return this;
        }

        add(name) {
            if (this.#tasks.has(name)) throw new Error(`Task already exists: ${name}`);
            const task = new Task();
            this.#tasks.set(name, task);
            return task;
        }

        get(name) {
            return this.#tasks.get(name);
        }

        use(name) {
            return this.get(name);
        }

        start(name) {
            this.get(name)?.start();
            return this;
        }

        stop(name) {
            this.get(name)?.stop();
            return this;
        }
    }
    //#endregion

    //#region Bridge definition
    class Bridge {
        constructor(typeName) {
            let _lastId = 0;
            const _requests = new Map();
            const _typeName = typeName;

            // Register the Promise before sending its request.
            const send = (method, url, ...args) => new Promise((resolve, reject) => {
                const requestId = _lastId++;
                _requests.set(requestId, { resolve, reject });
                try {
                    window.postMessage({
                        type: `${_typeName}.request`,
                        requestId,
                        method,
                        args: [url, ...args]
                    });
                } catch (error) {
                    _requests.delete(requestId);
                    reject(error);
                }
            });

            Object.defineProperties(this, {
                get: { value: (url, ...args) => send('GET', url, ...args) },
                post: { value: (url, ...args) => send('POST', url, ...args) }
            });

            const publish = data => {
                if (data === null || typeof data !== 'object') return;
                for (const [name, value] of Object.entries(data)) {
                    Object.defineProperty(this, name, {
                        value,
                        writable: false,
                        enumerable: true,
                        configurable: true
                    });
                }
            };

            window.addEventListener('message', event => {
                if (event.source !== window) return;
                if (event.data?.type !== `${_typeName}.result`) return;

                const { requestId, data, error } = event.data;
                const registered = _requests.get(requestId);
                if (!registered) return;
                _requests.delete(requestId);

                if (error != null) {
                    registered.reject(new Error(error));
                    return;
                }

                try {
                    // Publish the properties before completing the Promise.
                    publish(data);
                    registered.resolve(data);
                } catch (error) {
                    registered.reject(error);
                }
            });
        }
    }
    //#endregion

    //#region Temporary debug logger filters
    ajax.logger = (protocol, method, header, response) => {
        const isEmpty = value =>
            value == null ||
            value === '' ||
            (value instanceof ArrayBuffer || ArrayBuffer.isView(value)
                ? value.byteLength === 0
                : Array.isArray(value)
                    ? value.length === 0
                    : typeof value === 'object' && Object.keys(value).length === 0);
        const data = {};
        if (!isEmpty(header)) data.header = header;
        if (!isEmpty(response)) data.response = response;
        if (!Object.keys(data).length) return;
        let json;
        try {
            const ancestors = [];
            json = JSON.stringify(data, function (key, value) {
                if (value instanceof ArrayBuffer || ArrayBuffer.isView(value)) {
                    return { type: value.constructor.name, byteLength: value.byteLength };
                }
                if (value === null || typeof value !== 'object') return value;
                while (ancestors.length && ancestors[ancestors.length - 1] !== this) ancestors.pop();
                if (ancestors.includes(value)) return '[Circular]';
                ancestors.push(value);
                return value;
            });
        } catch (error) {
            console.error('Stringify error:', error);
            return;
        }
        const text = json.length > 256
            ? json.slice(0, 253) + '...'
            : json;
        const key = `${protocol}:${method}.${Date.now()}`;

        while (true) {
            try {
                sessionStorage.setItem(key, text);
                return;
            } catch (error) {
                if (error.name !== 'QuotaExceededError')
                    throw error;
                const keys = Object.keys(sessionStorage)
                    .filter(key => key.startsWith(`${protocol}:`))
                    .sort((a, b) =>
                        Number(a.slice(a.lastIndexOf('.') + 1)) -
                        Number(b.slice(b.lastIndexOf('.') + 1)));
                if (!keys.length) throw error;
                keys
                    .slice(0, Math.max(1, Math.ceil(keys.length / 10)))
                    .forEach(key => sessionStorage.removeItem(key));
            }
        }
    };

    ajax.sendFilter.setFunction('get', '.*', (header, response) => {
        return ajax.logger('ajax', 'get', header, response);
    });
    ajax.sendFilter.setFunction('post', '.*', (header, response) => {
        return ajax.logger('ajax', 'post', header, response);
    });
    ajax.fetchFilter.setFunction('get', '.*', (header, response) => {
        return ajax.logger('fetch', 'get', header, response);
    });
    ajax.fetchFilter.setFunction('post', '.*', (header, response) => {
        return ajax.logger('fetch', 'post', header, response);
    });
    ajax.socketFilter.setFunction('send', '.*', (header, response) => {
        return ajax.logger('socket', 'send', header, response);
    });
    ajax.socketFilter.setFunction('receive', '.*', (header, response) => {
        return ajax.logger('socket', 'receive', header, response);
    });
    //#endregion

    //#region In-memory storage
    class MemoryStorage {
        constructor() {
            this.memoryStorage = {};
            this.lambdaFunctions = {};
        }

        set(...args) {
            if (args.length < 2)
                throw new TypeError('set requires a path and a value');

            const value = args.pop();
            return this.setAtPath(this.memoryStorage, args, value);
        }

        setFunction(...args) {
            if (args.length < 2)
                throw new TypeError('setFunction requires a path and a function');

            const lambda = args.pop();
            if (typeof lambda !== 'function')
                throw new TypeError('The last argument must be a function');

            return this.setAtPath(this.lambdaFunctions, args, lambda);
        }

        callFunction(...args) {
            if (args.length < 2)
                throw new TypeError('callFunction requires a path and a body');

            const body = args.pop();
            this.validatePath(args);
            let lambda = this.lambdaFunctions;

            for (const key of args) {
                if (lambda === null || typeof lambda !== 'object'
                    || !Object.prototype.hasOwnProperty.call(lambda, key))
                    return;
                lambda = lambda[key];
            }

            if (typeof lambda === 'function')
                return lambda(body);
        }

        setAtPath(storage, path, value) {
            this.validatePath(path);
            let current = storage;

            for (const key of path.slice(0, -1)) {
                if (!Object.prototype.hasOwnProperty.call(current, key)
                    || current[key] === null
                    || typeof current[key] !== 'object'
                    || Array.isArray(current[key])) {
                    Object.defineProperty(current, key, {
                        value: {}, writable: true, enumerable: true, configurable: true
                    });
                }
                current = current[key];
            }

            Object.defineProperty(current, path[path.length - 1], {
                value, writable: true, enumerable: true, configurable: true
            });
            return this;
        }

        remove(...path) {
            this.validatePath(path);
            let current = this.memoryStorage;

            for (const key of path.slice(0, -1)) {
                if (!Object.prototype.hasOwnProperty.call(current, key))
                    return false;
                current = current[key];
                if (current === null || typeof current !== 'object')
                    return false;
            }

            const key = path[path.length - 1];
            return Object.prototype.hasOwnProperty.call(current, key)
                && delete current[key];
        }

        validatePath(path) {
            if (!path.length || path.some(key => typeof key !== 'string' && typeof key !== 'number'))
                throw new TypeError('Path must contain string or number keys');
        }
    }
    const memoryStorage = new MemoryStorage();
    //#endregion

    //#region Capture account ID from game response
    let resolveUserStorage;
    const userStorageReady = new Promise(resolve => { resolveUserStorage = resolve; });
    memoryStorage.setFunction('userGetInfo', result => {
        const user = result?.response;
        if (user?.id == null)
            return;
        memoryStorage.set('user', 'info', user);

        resolveUserStorage(user.id);
    });
    ajax.sendFilter.setFunction('post', '.*/api/$', async (header, response) => {
        const data = typeof response === 'string' ? JSON.parse(response) : response;
        if (!Array.isArray(data?.results))
            return;

        for (const item of data.results) {
            if (!item || (typeof item.ident !== 'string' && typeof item.ident !== 'number'))
                continue;
            try {
                await memoryStorage.callFunction(item.ident, item.result);
            } catch (error) {
                console.error('MemoryStorage callback failed:', item.ident, error);
            }
        }
    });
    //#endregion

    //#region Account storage definition
    class InterfaceTree {
        constructor(nodes, scriptRegistry, { scriptNames = null, preserveScripts = false, updateFolderIds = false, onFolderIdChange = () => {} } = {}) {
            Object.assign(this, { nodes, scriptRegistry, scriptNames, preserveScripts, updateFolderIds, onFolderIdChange });
        }
        get(path = []) {
            if (!Array.isArray(path))
                throw new TypeError('Invalid tree or path');
            let node = this.nodes();
            for (const index of path) {
                const children = Array.isArray(node) ? node : node?.children;
                if (!Array.isArray(children) || !Number.isInteger(index) || index < 0 || index >= children.length)
                    throw new RangeError('Invalid tree path');
                node = children[index];
            }
            return node;
        }
        add(parentPath, node, index) {
            const parent = this.get(parentPath);
            const children = Array.isArray(parent) ? parent : parent?.children;
            if (!Array.isArray(children)) throw new TypeError('Parent is not a folder');
            if (!node || typeof node !== 'object' || Array.isArray(node)) throw new TypeError('Invalid node');
            if (index === undefined) index = children.length;
            if (!Number.isInteger(index) || index < 0 || index > children.length) throw new RangeError('Invalid position');
            const copy = JSON.parse(JSON.stringify(node));
            const names = new Set();
            const checkScripts = item => {
                if (Array.isArray(item.children)) {
                    for (const child of item.children) checkScripts(child);
                } else if (typeof item.scriptName === 'string') {
                    if (!this.scriptRegistry.has(item.scriptName)) throw new RangeError('Script not found in registry');
                    if (names.has(item.scriptName) || (this.scriptNames ? this.scriptNames.has(item.scriptName) : this.findScript(item.scriptName)))
                        throw new RangeError('Script already exists in tree');
                    names.add(item.scriptName);
                }
            };
            checkScripts(copy);
            const identifyFolders = item => {
                if (!Array.isArray(item.children)) return;
                item.id ??= crypto.randomUUID();
                for (const child of item.children) identifyFolders(child);
            };
            identifyFolders(copy);
            children.splice(index, 0, copy);
            if (this.scriptNames) for (const name of names) this.scriptNames.add(name);
            this.changeFolders(parentPath);
        }
        remove(path) {
            if (!Array.isArray(path) || !path.length) throw new RangeError('Cannot remove tree root');
            const node = this.get(path);
            if (this.preserveScripts && !Array.isArray(node.children) && node.scriptName)
                throw new RangeError('Cannot remove script from script tree');
            const parent = this.get(path.slice(0, -1));
            (Array.isArray(parent) ? parent : parent.children).splice(path[path.length - 1], 1);
            if (this.scriptNames) {
                const removeNames = item => {
                    if (Array.isArray(item.children)) item.children.forEach(removeNames);
                    else if (item.scriptName) this.scriptNames.delete(item.scriptName);
                };
                removeNames(node);
            }
            if (this.preserveScripts && Array.isArray(node.children)) {
                const scripts = [];
                const collect = nodes => {
                    for (const child of nodes) {
                        if (Array.isArray(child.children)) collect(child.children);
                        else if (child.scriptName) scripts.push(child);
                    }
                };
                collect(node.children);
                this.get().push(...scripts);
            }
            this.changeFolders(path.slice(0, -1));
            return node;
        }
        move(path, parentPath, index) {
            if (!Array.isArray(path) || !path.length || !Array.isArray(parentPath)) throw new RangeError('Invalid tree path');
            if (parentPath.length >= path.length && path.every((part, i) => parentPath[i] === part))
                throw new RangeError('Cannot move a node into itself');
            const node = this.get(path);
            const source = this.get(path.slice(0, -1));
            const destination = this.get(parentPath);
            const from = Array.isArray(source) ? source : source.children;
            const to = Array.isArray(destination) ? destination : destination?.children;
            if (!Array.isArray(to)) throw new TypeError('Parent is not a folder');
            if (index === undefined) index = to.length;
            if (!Number.isInteger(index) || index < 0 || index > to.length) throw new RangeError('Invalid position');
            const affected = [];
            if (this.updateFolderIds) {
                for (const folderPath of [path.slice(0, -1), parentPath])
                    for (let length = 1; length <= folderPath.length; length++)
                        affected.push(this.get(folderPath.slice(0, length)));
            }
            const oldIndex = path[path.length - 1];
            from.splice(oldIndex, 1);
            if (from === to && oldIndex < index) index--;
            to.splice(index, 0, node);
            for (const folder of new Set(affected)) this.changeFolderId(folder);
        }
        rename(path, name) {
            const node = this.get(path);
            if (!Array.isArray(node?.children) || typeof name !== 'string') throw new TypeError('Invalid folder or name');
            node.name = name;
            this.changeFolders(path);
        }
        changeFolders(path) {
            if (!this.updateFolderIds) return;
            for (let length = 1; length <= path.length; length++) {
                const folder = this.get(path.slice(0, length));
                if (Array.isArray(folder?.children)) this.changeFolderId(folder);
            }
        }
        changeFolderId(folder) {
            this.onFolderIdChange(folder);
        }
        findScript(scriptName) {
            const find = nodes => {
                for (const node of nodes) {
                    if (node.scriptName === scriptName) return node;
                    if (Array.isArray(node.children)) {
                        const found = find(node.children);
                        if (found) return found;
                    }
                }
            };
            return find(this.get());
        }
        setParam(scriptName, param, value) {
            const node = this.findScript(scriptName);
            if (!node) throw new RangeError('Script not found');
            node.params ??= {};
            node.params[param] = value;
            if (this.updateFolderIds) {
                const visit = (nodes, path = []) => {
                    for (let i = 0; i < nodes.length; i++) {
                        if (nodes[i] === node) return path;
                        if (Array.isArray(nodes[i].children)) {
                            const found = visit(nodes[i].children, [...path, i]);
                            if (found) return found;
                        }
                    }
                };
                const path = visit(this.get());
                if (path) this.changeFolders(path);
            }
        }
    }

    class UserStorage {
        constructor(userId, scriptRegistry) {
            this.prefix = `${manifest.name}:${userId ?? 'default'}:`;
            this.scriptRegistry = scriptRegistry;
            this.treeScripts = { startTree: new Set(), autoTree: new Set() };
            this.dirty = new Set();
            this.pendingWrite = false;
            for (const name of ['settings', 'scriptTree', 'startTree', 'autoTree']) {
                let value;
                try { value = JSON.parse(localStorage.getItem(this.prefix + name)); } catch { value = null; }
                const initialize = name === 'settings'
                    ? !value || typeof value !== 'object' || Array.isArray(value)
                    : !Array.isArray(value);
                if (initialize) value = name === 'settings' ? {} : [];
                let changed = false;
                if (name !== 'settings') {
                    const found = new Set();
                    const reconcile = nodes => {
                        let subtreeChanged = false;
                        for (let i = nodes.length - 1; i >= 0; i--) {
                            const node = nodes[i];
                            if (Array.isArray(node?.children)) {
                                if (reconcile(node.children)) {
                                    if (name === 'startTree' || name === 'autoTree')
                                        node.id = crypto.randomUUID();
                                    subtreeChanged = true;
                                }
                            } else if (typeof node?.scriptName === 'string') {
                                if (!scriptRegistry.has(node.scriptName)) {
                                    nodes.splice(i, 1);
                                    changed = true;
                                    subtreeChanged = true;
                                } else {
                                    found.add(node.scriptName);
                                }
                            }
                        }
                        return subtreeChanged;
                    };
                    reconcile(value);
                    if (this.treeScripts[name]) this.treeScripts[name] = found;
                    if (name === 'scriptTree') {
                        for (const scriptName of scriptRegistry.keys()) {
                            if (found.has(scriptName)) continue;
                            value.push({ scriptName, params: {} });
                            changed = true;
                        }
                    }
                }
                let property = this.observe(name, value);
                Object.defineProperty(this, name, {
                    enumerable: true,
                    get: () => property,
                    set: value => {
                        if (!value || typeof value !== 'object') throw new TypeError(`${name} must be an object`);
                        property = this.observe(name, value);
                        this.markDirty(name);
                    }
                });
                if (initialize || changed) this.markDirty(name);
            }
            this.trees = {};
            for (const name of ['scriptTree', 'startTree', 'autoTree']) {
                this.trees[name] = new InterfaceTree(() => this[name], scriptRegistry, {
                    scriptNames: this.treeScripts[name] ?? null,
                    preserveScripts: name === 'scriptTree',
                    updateFolderIds: name !== 'scriptTree',
                    onFolderIdChange: folder => {
                        const oldId = folder.id;
                        const wasOpen = treeOpen.delete(`${name}:${oldId}`);
                        folder.id = crypto.randomUUID();
                        const restart = this.getTree(name).findScript('RESTART');
                        const selected = restart?.params?.scripts;
                        if (Array.isArray(selected)) {
                            const index = selected.indexOf(`folder:${oldId}`);
                            if (index !== -1) selected[index] = `folder:${folder.id}`;
                        }
                        if (wasOpen) treeOpen.add(`${name}:${folder.id}`);
                    }
                });
            }
        }
        observe(name, value) {
            const cache = new WeakMap();
            const wrap = object => {
                if (!object || typeof object !== 'object') return object;
                if (cache.has(object)) return cache.get(object);
                const proxy = new Proxy(object, {
                    get: (target, key) => wrap(Reflect.get(target, key)),
                    set: (target, key, next) => {
                        const result = Reflect.set(target, key, next);
                        if (result) this.markDirty(name);
                        return result;
                    },
                    deleteProperty: (target, key) => {
                        const exists = Object.hasOwn(target, key);
                        const result = Reflect.deleteProperty(target, key);
                        if (result && exists) this.markDirty(name);
                        return result;
                    }
                });
                cache.set(object, proxy);
                return proxy;
            };
            return wrap(value);
        }
        markDirty(name) {
            this.dirty.add(name);
            if (this.pendingWrite) return;
            this.pendingWrite = true;
            const write = () => { this.pendingWrite = false; this.flush(); };
            if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(write);
            else window.setTimeout(write, 0);
        }
        flush() {
            for (const name of this.dirty) {
                localStorage.setItem(this.prefix + name, JSON.stringify(this[name]));
                this.dirty.delete(name);
            }
        }
        settingsGet(key) {
            return this.settings[key];
        }
        settingSet(key, value) {
            this.settings[key] = value;
        }
        treeGet(tree, path = []) { return this.getTree(tree).get(path); }
        treeAdd(tree, parentPath, node, index) { return this.getTree(tree).add(parentPath, node, index); }
        treeRemove(tree, path) { return this.getTree(tree).remove(path); }
        treeMove(tree, path, parentPath, index) { return this.getTree(tree).move(path, parentPath, index); }
        treeRename(tree, path, name) { return this.getTree(tree).rename(path, name); }
        treeChangeFolders(tree, path) { return this.getTree(tree).changeFolders(path); }
        treeFindScript(tree, scriptName) { return this.getTree(tree).findScript(scriptName); }
        treeSetParam(tree, scriptName, param, value) { return this.getTree(tree).setParam(scriptName, param, value); }
        getTree(name) {
            const tree = this.trees[name];
            if (!tree) throw new TypeError('Invalid tree or path');
            return tree;
        }
        scriptGet(scriptName, param) {
            const params = this.treeFindScript('scriptTree', scriptName)?.params;
            return param === undefined ? params : params?.[param];
        }
        scriptSet(scriptName, param, value) { this.treeSetParam('scriptTree', scriptName, param, value); }
        startGet(scriptName, param) { return this.treeFindScript('startTree', scriptName)?.params?.[param]; }
        startSet(scriptName, param, value) { this.treeSetParam('startTree', scriptName, param, value); }
        autoGet(scriptName, param) { return this.treeFindScript('autoTree', scriptName)?.params?.[param]; }
        autoSet(scriptName, param, value) { this.treeSetParam('autoTree', scriptName, param, value); }
        getItem(key) {
            return localStorage.getItem(this.prefix + key);
        }
        setItem(key, value) {
            localStorage.setItem(this.prefix + key, value);
        }
        removeItem(key) {
            localStorage.removeItem(this.prefix + key);
        }
        get(key) {
            return localStorage.getItem(this.prefix + key);
        }
        set(key, value) {
            localStorage.setItem(this.prefix + key, value);
        }
        remove(key) {
            localStorage.removeItem(this.prefix + key);
        }
    }
    //#endregion

    //#region Diagnostics
    // Read-only inspection of titan metadata in the loaded game library.
    Object.defineProperty(window, 'interfaceTitanData', {
        configurable: true,
        value: () => ({
            ready: theGame.lib != null,
            tables: Object.fromEntries(Object.entries(theGame.lib ?? {})
                .filter(([name]) => /titan|spirit|element/i.test(name)))
        })
    });
    // Read-only inspection of the game's battle seed implementation.
    Object.defineProperty(window, 'interfaceBattleSeedData', {
        configurable: true,
        value: () => {
            const registry = theGame.registry;
            if (!registry) return { ready: false, classes: {} };
            const classes = {};
            const pattern = /ultReseed|battleSeed_next|reseedIndex|historyHash|issueProof/i;
            const battleThread = registry['game.battle.controller.thread.BattleThread'];
            for (const [name, value] of Object.entries(registry)) {
                if (typeof value !== 'function') continue;
                const methods = {};
                const detailed = /^(battle\.reseed\.|game\.battle\.controller\.reseed\.|game\.battle\.controller\.instant\.BattleInstantPlay$|game\.battle\.controller\.thread\.(BattlePresets|BattleThread)$|game\.battle\.controller\.BattleController$)/.test(name) ||
                    typeof battleThread === 'function' && value !== battleThread && value.prototype instanceof battleThread;
                if (detailed) methods.constructor = Function.prototype.toString.call(value);
                for (const target of [value, value.prototype]) {
                    if (!target) continue;
                    for (const [key, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(target))) {
                        if (typeof descriptor.value !== 'function') continue;
                        const source = Function.prototype.toString.call(descriptor.value);
                        if (detailed || pattern.test(source)) methods[key] = source;
                    }
                }
                if (Object.keys(methods).length || /reseed|battleSeed|battle.*history/i.test(name))
                    classes[name] = { properties: value.prototype?.__properties__ ?? null, methods };
            }
            return { ready: true, classes };
        }
    });
    // Read-only diagnostics for the already loaded Outland rules; no game requests or battles.
    Object.defineProperty(window, 'interfaceOutlandData', {
        configurable: true,
        value: () => ({
            ready: theGame.lib != null,
            libraryKeys: Object.keys(theGame.lib ?? {}),
            bossTables: Object.fromEntries(Object.entries(theGame.lib ?? {})
                .filter(([name]) => /boss/i.test(name))),
            heroes: theGame.lib?.hero,
            relatedClasses: Object.keys(theGame.registry ?? {})
                .filter(name => /boss|teamgather/i.test(name))
        })
    });
    // Read-only inventory metadata for identifying selectable loot boxes.
    Object.defineProperty(window, 'interfaceInventoryData', {
        configurable: true,
        value: async () => {
            const definitions = theGame.lib?.inventoryItem?.consumable;
            if (!definitions || !gameApi.headers) throw new Error('Game data is not ready; wait for the game to load.');
            const inventory = await gameApi.call('inventoryGet');
            return {
                consumables: Object.fromEntries(Object.entries(inventory?.consumable ?? {})
                    .filter(([, amount]) => Number.isSafeInteger(Number(amount)) && Number(amount) > 0)
                    .map(([id, amount]) => [id, { amount: Number(amount), definition: definitions[id] ?? null }])),
                libraryKeys: Object.keys(theGame.lib),
                lootBoxTables: Object.fromEntries(Object.entries(theGame.lib)
                    .filter(([name]) => /loot.?box/i.test(name)))
            };
        }
    });
    // Explicit read-only export for inspecting current pet eligibility rules.
    Object.defineProperty(window, 'interfacePetData', {
        configurable: true,
        value: async () => {
            if (!theGame.lib || !gameApi.headers) throw new Error('Game data is not ready; wait for the game to load.');
            const library = theGame.lib;
            return {
                pets: await gameApi.call('pet_getAll'),
                petLibrary: library.pet,
                relatedTables: Object.fromEntries(Object.entries(library)
                    .filter(([name]) => /pet|favor|patron/i.test(name))),
                relatedRules: Object.fromEntries(Object.entries(library.rule ?? {})
                    .filter(([name, rule]) => /pet|favor|patron/i.test(name + ' ' + JSON.stringify(rule)))),
                relatedClasses: Object.keys(theGame.registry ?? {})
                    .filter(name => /pet|favor|patron/i.test(name))
            };
        }
    });
    //#endregion

    //#region Initialize manifest and loader
    await manifest.load(5000);
    Loader.resourceBaseUrl = manifest.resource_BaseUrl;
    //#endregion

    //#region Events pseudo-class
    const Events = (() => {
        const prefix = `${manifest.typeName}:`;
        return {
            send(name, ...detail) {
                return window.dispatchEvent(new CustomEvent(prefix + name, { detail }));
            },
            listen(name, listener) {
                window.addEventListener(prefix + name, listener);
                return () => window.removeEventListener(prefix + name, listener);
            }
        };
    })();
    //#endregion

    //#region Initialize bridge
    const bridge = new Bridge(manifest.typeName);
    //#endregion

    //#region Script registration
    class InterfaceChanges {
        constructor() {
            this.scripts = new Set();
            this.revision = 0;
        }

        add(scriptName) {
            this.scripts.add(scriptName);
            this.revision++;
        }

        has(scriptName) {
            return this.scripts.has(scriptName);
        }
    }

    const changes = new InterfaceChanges();

    class InterfaceScript {
        static registry = new Map();

        static register(scriptName, scriptParameter, scriptFunction) {
            this.registry.set(scriptName, new InterfaceScript(scriptName, scriptParameter, scriptFunction));
        }

        static getScript(name) {
            return this.registry.get(name);
        }

        constructor(name, parameter, lambda) {
            this.name = name;
            this.parameter = parameter;
            this.lambda = lambda;
        }

        run(ownParameters = {}) {
            return this.lambda({ ...this.parameter, ...ownParameters, changed: () => changes.add(this.name) });
        }
    }

    for (const name of await Loader.loadList('scripts')) {
        const { source, parameters } = await Loader.loadScript(name);
        const lambda = eval(`(${source})`);
        InterfaceScript.register(name, parameters, lambda);
    }
    //#endregion

    //#region Read account storage and reconcile trees
    const userStorage = new UserStorage(await userStorageReady, InterfaceScript.registry); // Await the real login and user info retrieval to ensure userStorage is ready for use
    valkyriesBlessing = userStorage.settingsGet('valkyriesBlessing') === true;
    //#endregion


    //#region Language
    const availableLanguages = (await Loader.loadList('locales'))
        .map(code => {
            const name = new Intl.DisplayNames([code], { type: 'language' }).of(code);
            return { code, name: name.charAt(0).toLocaleUpperCase(code) + name.slice(1) };
        });
    class Language {
        constructor(language) {
            this.language = language;
            this.translations = {};
            if (language)
                userStorage.settingSet('language', language);
        }
        async load() {
            if (!this.language)
                return;
            try {
                const dictionary = await Loader.loadLocale(this.language);
                if (!dictionary || typeof dictionary !== 'object' || Array.isArray(dictionary))
                    throw new TypeError('Language file must contain an object');

                this.translations = dictionary;
            } catch (e) {
                console.error("Error dictionary load:", e);
            }
        }

        get(key) {
            return Object.prototype.hasOwnProperty.call(this.translations, key)
                && typeof this.translations[key] === 'string'
                ? this.translations[key]
                : `%${key}%`;
        }
    }
    const language = userStorage.settingsGet('language')?.trim().toLowerCase()
        || document.querySelector('.user-control-lang-button-label')
            ?.textContent.trim().toLowerCase()
        || null;
    const i18n = new Language(language);

    await i18n.load();

    function I18N(key_name) { return i18n.get(key_name); }
    //#endregion

    class MessageLog {
        constructor(element, ttl = 0, { overwrite = true, limit = Infinity } = {}) {
            this.element = element;
            this.entries = new Map();
            this.overwrite = overwrite;
            this.limit = limit;
            this.setTTL(ttl);
        }

        setTTL(value) {
            const seconds = Number(value);
            this.ttl = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
            if (!this.ttl && this.overwrite) {
                const entries = [...this.entries.values()];
                for (const entry of entries.slice(0, -1)) this.remove(entry.id);
            }
            for (const entry of this.entries.values()) this.schedule(entry);
        }

        remove(id) {
            const entry = this.entries.get(id);
            if (!entry) return;
            clearTimeout(entry.timer);
            entry.element.remove();
            this.entries.delete(id);
        }

        clear() {
            for (const id of this.entries.keys()) this.remove(id);
        }

        setLimit(value) {
            this.limit = Math.max(1, Math.floor(Number(value) || 20));
            while (this.entries.size > this.limit) this.remove(this.entries.keys().next().value);
        }

        schedule(entry) {
            clearTimeout(entry.timer);
            if (this.ttl && !entry.pending)
                entry.timer = setTimeout(() => this.remove(entry.id), this.ttl * 1000);
        }

        write(text, { id = Symbol(), pending = false } = {}) {
            // Countdown updates reuse id with pending: true; the final update clears pending to start TTL.
            if (!this.ttl && this.overwrite) {
                for (const previous of this.entries.keys()) {
                    if (previous !== id) this.remove(previous);
                }
            }
            let entry = this.entries.get(id);
            if (!entry) {
                entry = { id, element: document.createElement('div') };
                this.entries.set(id, entry);
                this.element.append(entry.element);
            }
            entry.element.textContent = text;
            entry.pending = pending;
            this.schedule(entry);
            while (this.entries.size > this.limit) this.remove(this.entries.keys().next().value);
            return id;
        }
    }

    class CompactExecutionLog {
        constructor(storage, limit = 131072, recordLimit = 32768, retention = 48 * 60 * 60 * 1000) {
            Object.assign(this, { storage, limit, recordLimit, retention });
            this.pending = new Map();
            try {
                const saved = JSON.parse(storage.get('executionLog:v1') ?? '[]');
                this.entries = Array.isArray(saved) ? saved.filter(row => Array.isArray(row) && row.length === 4 &&
                    typeof row[0] === 'string' && typeof row[1] === 'number' && typeof row[2] === 'string' &&
                    Array.isArray(row[3]) && row[3].every(event => Array.isArray(event) && event.length === 4 &&
                        typeof event[0] === 'string' && Array.isArray(event[1]) && event[1].every(bucket => Array.isArray(bucket) && bucket.length === 2 && Number.isSafeInteger(bucket[0]) && Number.isSafeInteger(bucket[1]) && bucket[1] > 0) &&
                        typeof event[2] === 'number' && typeof event[3] === 'string')) : [];
            } catch { this.entries = []; }
            this.trim();
        }
        trim() {
            const cutoff = Date.now() - this.retention;
            const cutoffHour = Math.floor(cutoff / 3600000);
            for (const row of this.entries) {
                for (const event of row[3]) event[1] = event[1].filter(bucket => bucket[0] >= cutoffHour);
                row[3] = row[3].filter(event => event[1].length);
            }
            this.entries = this.entries.filter(row => row[3].length || row[1] >= cutoff);
            for (const row of this.entries)
                while (JSON.stringify(row[3]).length > this.recordLimit && row[3].length > 1) row[3].shift();
            let serialized = JSON.stringify(this.entries);
            while (serialized.length > this.limit && this.entries.length > 1) {
                this.entries.shift(); serialized = JSON.stringify(this.entries);
            }
            while (serialized.length > this.limit && this.entries.length && this.entries[0][3].length) {
                this.entries[0][3].shift(); serialized = JSON.stringify(this.entries);
            }
            return serialized;
        }
        persist() {
            try { this.storage.set('executionLog:v1', this.trim()); }
            catch (error) { console.warn('Unable to save execution log:', error); }
            this.onChange?.();
        }
        clear() { this.entries = []; this.pending.clear(); this.persist(); }
        start(section, name) {
            this.trim();
            let row = this.entries.find(item => item[0] === section);
            if (!row) { row = [section, Date.now(), String(name).slice(0, 128), []]; this.entries.push(row); }
            else { row[1] = Date.now(); row[2] = String(name).slice(0, 128); }
            for (const [id, state] of this.pending) if (state.section === section) this.pending.delete(id);
            this.persist();
        }
        write(section, key, text, { id, pending = false } = {}) {
            this.trim();
            let row = this.entries.find(item => item[0] === section);
            if (!row) { this.start(section, section); row = this.entries.find(item => item[0] === section); }
            const now = Date.now(), raw = String(text), value = raw.length > 24000 ? `${raw.slice(0, 24000)}\n[truncated]` : raw, eventKey = String(key).slice(0, 512);
            let event = row[3].find(item => item[0] === eventKey);
            const prior = id !== undefined ? this.pending.get(id) : null;
            const isNew = !event;
            if (isNew) { event = [eventKey, [], now, value]; row[3].push(event); }
            if (isNew || !prior || prior.section !== section || prior.key !== eventKey) {
                const hour = Math.floor(now / 3600000);
                let bucket = event[1].find(item => item[0] === hour);
                if (!bucket) { bucket = [hour, 0]; event[1].push(bucket); }
                bucket[1]++;
            }
            event[2] = now; event[3] = value;
            if (id !== undefined) {
                if (pending) this.pending.set(id, { section, key: eventKey });
                else this.pending.delete(id);
            }
            row[1] = now;
            row[3].splice(row[3].indexOf(event), 1); row[3].push(event);
            this.entries.splice(this.entries.indexOf(row), 1); this.entries.push(row);
            this.persist();
        }
        text() {
            this.trim();
            const stamp = time => { const date = new Date(time), pad = n => String(n).padStart(2, '0'); return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())}  ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`; };
            return this.entries.map(([, time, name, events]) => `${name} (${stamp(time)})\n  ${events.map(([, buckets, eventTime, text]) => { const count = buckets.reduce((sum, bucket) => sum + bucket[1], 0); const message = text === I18N('SCRIPT_CHECKED_NO_ACTION') ? I18N('SCRIPT_DAILY_SKIPPED') : text; return `${stamp(eventTime)} ${message}${count > 1 ? ` ×${count}` : ''}`; }).join('\n  ')}`).join('\n\n');
        }
        static diagnostic(value, limit = 10000) {
            const seen = new WeakSet();
            try {
                const json = JSON.stringify(value, (key, item) => {
                    if (item && typeof item === 'object') {
                        if (seen.has(item)) return '[circular]';
                        seen.add(item);
                    }
                    return item;
                }, 2);
                if (json === undefined) return 'null';
                return json.length > limit ? `${json.slice(0, limit)}\n[truncated]` : json;
            } catch { return '[unserializable]'; }
        }
    }
    //#region Event handlers
    let autopilotDraft = { enabled: false, idleMinutes: 5, intervals: {} };
    let currentLog, messageLog, executionLog;

    function updateLogButtons() {
        const empty = !executionLog.entries.some(row => row[3].length);
        document.getElementById('interfaceLogSave').disabled = empty;
        document.getElementById('interfaceLogClear').disabled = empty;
    }

    function onLogClear() { executionLog.clear(); }

    function onLogSave() {
        const blob = new Blob(['\uFEFF', executionLog.text()], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        const nickname = String(memoryStorage.memoryStorage.user?.info?.name || memoryStorage.memoryStorage.user?.info?.id || 'account')
            .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim() || 'account';
        link.href = url;
        link.download = `${nickname}-${new Date().toISOString().replace(/[:.]/g, '-')}.txt`;
        link.click();
        executionLog.clear();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function onLanguageChange(event) {
        const language = event.currentTarget.value;
        if (language !== '__reload') {
            userStorage.settingSet('language', language);
            userStorage.flush();
        }
        location.reload();
    }

    function onMenuClick(event) {
        const section = document.getElementById(`${event.currentTarget.id}Section`);
        if (!section) return;
        const sidebar = document.getElementById('interfaceSidebar');
        sidebar.querySelector('.interface-menu-actions').hidden = true;
        sidebar.classList.add('interface-section-open');
        document.getElementById('interfaceLog').hidden = section.id !== 'scriptsSection';
        for (const panel of document.querySelectorAll('#interfaceSidebar .interface-panel'))
            panel.hidden = panel !== section;
        if (section.id === 'settingsSection') {
            const form = section.querySelector('form');
            form.elements.valkyriesBlessing.checked = userStorage.settingsGet('valkyriesBlessing') === true;
            form.elements.messageTTL.value = userStorage.settingsGet('messageTTL') ?? 0;
            form.elements.messageLimit.value = userStorage.settingsGet('messageLimit') ?? 20;
        } else if (section.id === 'autopilotSection') {
            let saved;
            try { saved = JSON.parse(userStorage.get('autopilotSettings') || '{}'); } catch { saved = {}; }
            autopilotDraft = {
                enabled: saved.enabled === true,
                idleMinutes: Math.max(5, Number(saved.idleMinutes) || 5),
                intervals: saved.intervals && typeof saved.intervals === 'object' ? { ...saved.intervals } : {}
            };
            const form = section.querySelector('form');
            form.elements.autopilotEnabled.checked = autopilotDraft.enabled;
            form.elements.autopilotIdle.value = autopilotDraft.idleMinutes;
            refreshTree('autoTree');
        }
    }

    function onAutopilotChange(event) {
        const input = event.currentTarget;
        if (input.name === 'autopilotEnabled') autopilotDraft.enabled = input.checked;
        else if (input.name === 'autopilotIdle') autopilotDraft.idleMinutes = Number(input.value);
        else if (input.name.startsWith('interval:'))
            autopilotDraft.intervals[input.name.slice('interval:'.length)] = input.value === '' ? 5 : Math.max(0, Number(input.value));
    }

    function onAutopilotSave(event) {
        if (!Number.isFinite(autopilotDraft.idleMinutes) || autopilotDraft.idleMinutes < 5) return;
        if (Object.values(autopilotDraft.intervals).some(value => !Number.isFinite(Number(value)) || Number(value) < 0)) return;
        userStorage.set('autopilotSettings', JSON.stringify(autopilotDraft));
        automaticPaused = false;
        scheduleAutopilot();
        onPanelClose(event);
    }

    function onPanelClose(event) {
        event.currentTarget.closest('section').hidden = true;
        const sidebar = document.getElementById('interfaceSidebar');
        sidebar.querySelector('.interface-menu-actions').hidden = false;
        sidebar.classList.remove('interface-section-open');
        document.getElementById('interfaceLog').hidden = true;
    }

    function onScriptEnabledChange(event) {
        const id = event.currentTarget.closest('li').id;
        const separator = id.indexOf(':');
        const tree = id.slice(0, separator);
        const scriptName = id.slice(separator + 1);
        if (tree === 'scriptTree') {
            userStorage.scriptSet(scriptName, 'enabled', event.currentTarget.checked);
            return;
        }
        const find = (nodes, path = []) => {
            for (let i = 0; i < nodes.length; i++) {
                const node = nodes[i];
                if (node.scriptName === scriptName) return [...path, i];
                if (Array.isArray(node.children)) {
                    const found = find(node.children, [...path, i]);
                    if (found) return found;
                }
            }
        };
        const path = find(userStorage.treeGet(tree));
        if (!path) return;
        userStorage.treeGet(tree, path).enabled = event.currentTarget.checked;
        userStorage.treeChangeFolders(tree, path.slice(0, -1));
        refreshTree(tree);
    }

    function onSettingsSave(event) {
        event.preventDefault();
        const form = event.currentTarget;
        const ttl = Number(form.elements.messageTTL.value);
        const limit = Number(form.elements.messageLimit.value);
        if (!Number.isFinite(ttl) || ttl < 0 || !Number.isFinite(limit) || limit < 1) return;
        valkyriesBlessing = form.elements.valkyriesBlessing.checked;
        userStorage.settingSet('valkyriesBlessing', valkyriesBlessing);
        userStorage.settingSet('messageTTL', ttl);
        userStorage.settingSet('messageLimit', limit);
        messageLog.setTTL(ttl);
        currentLog.setLimit(limit);
        userStorage.flush();
        onPanelClose(event);
    }

    function onInterfaceToggle() {
        const sidebar = document.getElementById('interfaceSidebar');
        const open = sidebar.classList.toggle('sidebar_open');
        if (!open) {
            for (const panel of sidebar.querySelectorAll('.interface-panel')) panel.hidden = true;
            sidebar.querySelector('.interface-menu-actions').hidden = false;
            sidebar.classList.remove('interface-section-open');
            document.getElementById('interfaceLog').hidden = true;
        }
        document.querySelector('.sidebar__overlay')?.classList.toggle('sidebar__overlay_show', open);
    }

    function treeForSection(element) {
        return { scriptsSection: 'scriptTree', startupSection: 'startTree', autopilotSection: 'autoTree' }[element.closest('section')?.id];
    }

    const treeOpen = new Set();

    function availableScripts(tree, nodes = userStorage.scriptTree) {
        return nodes.flatMap(node => {
            if (Array.isArray(node.children)) {
                const children = availableScripts(tree, node.children);
                return children.length ? [{ ...node, children }] : [];
            }
            return node.scriptName && !userStorage.treeScripts[tree].has(node.scriptName) ? [node] : [];
        });
    }

    function treePath(tree, id, nodes = userStorage.treeGet(tree), parent = []) {
        for (let index = 0; index < nodes.length; index++) {
            const node = nodes[index], path = [...parent, index];
            if ((node.scriptName || node.id) === id) return path;
            if (Array.isArray(node.children)) {
                const found = treePath(tree, id, node.children, path);
                if (found) return found;
            }
        }
        return null;
    }

    function refreshTree(tree) {
        document.getElementById(`tree-${tree}`)?.refresh();
        if (tree === 'scriptTree') {
            document.getElementById('picker-startTree')?.refresh();
            document.getElementById('picker-autoTree')?.refresh();
        } else document.getElementById(`picker-${tree}`)?.refresh();
    }

    function treeItem(element) {
        const item = element.closest('li');
        if (!item) return null;
        const separator = item.id.indexOf(':');
        if (separator < 0) return null;
        const tree = item.id.slice(0, separator), id = item.id.slice(separator + 1);
        const path = treePath(tree, id);
        return path ? { tree, path, node: userStorage.treeGet(tree, path) } : null;
    }

    function onAddFolder(event) {
        const tree = treeForSection(event.currentTarget);
        if (!tree) return;
        const parent = treeItem(event.currentTarget);
        const name = I18N('SCRIPT_SEQUENCE_NAME');
        userStorage.treeAdd(tree, parent?.path ?? [], { name: name.trim(), children: [] }, 0);
        if (parent) treeOpen.add(`${tree}:${parent.node.id}`);
        const destination = userStorage.treeGet(tree, parent?.path ?? []);
        const children = Array.isArray(destination) ? destination : destination.children;
        treeOpen.add(`${tree}:${children[0].id}`);
        refreshTree(tree);
    }

    function onRenameFolder(event) {
        const item = treeItem(event.currentTarget);
        if (!item || !Array.isArray(item.node.children)) return;
        const name = event.currentTarget.value;
        const wasOpen = treeOpen.delete(`${item.tree}:${item.node.id}`);
        userStorage.treeRename(item.tree, item.path, name.trim());
        if (wasOpen) treeOpen.add(`${item.tree}:${item.node.id}`);
        refreshTree(item.tree);
    }

    function onRemoveTreeItem(event) {
        const item = treeItem(event.currentTarget);
        if (!item) return;
        const removed = userStorage.treeRemove(item.tree, item.path);
        if (item.tree === 'scriptTree' && Array.isArray(removed.children)) {
            const restartPath = treePath(item.tree, 'RESTART');
            if (restartPath?.length === 1) {
                const restart = userStorage.treeGet(item.tree, restartPath);
                const selected = new Set(Array.isArray(restart.params?.scripts) ? restart.params.scripts : []);
                const selectScripts = nodes => {
                    for (const node of nodes) {
                        if (Array.isArray(node.children)) selectScripts(node.children);
                        else if (node.scriptName && node.scriptName !== 'RESTART') selected.add(`script:${node.scriptName}`);
                    }
                };
                selectScripts(removed.children);
                userStorage.treeSetParam(item.tree, 'RESTART', 'scripts', [...selected]);
            }
        }
        refreshTree(item.tree);
    }

    function onFolderEnabledChange(event) {
        const item = treeItem(event.currentTarget);
        if (!item || !Array.isArray(item.node.children)) return;
        const wasOpen = treeOpen.delete(`${item.tree}:${item.node.id}`);
        item.node.enabled = event.currentTarget.checked;
        userStorage.treeChangeFolders(item.tree, item.path);
        if (wasOpen) treeOpen.add(`${item.tree}:${item.node.id}`);
        refreshTree(item.tree);
    }

    function onFolderToggle(event) {
        const item = treeItem(event.currentTarget);
        if (!item) return;
        const key = `${item.tree}:${item.node.id}`;
        if (treeOpen.has(key)) treeOpen.delete(key);
        else treeOpen.add(key);
        refreshTree(item.tree);
    }

    function onTreeDragStart(event) {
        if (event.target.closest('button, input, select, a')) { event.preventDefault(); return; }
        const item = treeItem(event.currentTarget);
        if (!item) return;
        event.stopPropagation();
        event.dataTransfer.setData('text/plain', JSON.stringify({ tree: item.tree, id: item.node.scriptName || item.node.id }));
        event.dataTransfer.effectAllowed = 'move';
    }

    function onTreeDragOver(event) {
        event.preventDefault();
        event.stopPropagation();
    }

    function onTreeDrop(event) {
        event.preventDefault();
        event.stopPropagation();
        let dragged;
        try { dragged = JSON.parse(event.dataTransfer.getData('text/plain')); } catch { return; }
        const tree = treeForSection(event.currentTarget);
        if (!tree || dragged.tree !== tree) return;
        const source = treePath(tree, dragged.id);
        if (!source) return;
        const target = event.currentTarget.tagName === 'LI' ? treeItem(event.currentTarget) : null;
        let parent = [], index;
        if (target) {
            const box = event.currentTarget.getBoundingClientRect();
            const relative = (event.clientY - box.top) / Math.max(box.height, 1);
            if (Array.isArray(target.node.children) && relative > 0.25 && relative < 0.75) {
                parent = target.path;
            } else {
                parent = target.path.slice(0, -1);
                index = target.path[target.path.length - 1] + (relative >= 0.5 ? 1 : 0);
            }
        }
        try { userStorage.treeMove(tree, source, parent, index); }
        catch (error) { if (!(error instanceof RangeError)) throw error; return; }
        refreshTree(tree);
    }

    function onPickScript(event) {
        const tree = treeForSection(event.currentTarget);
        const id = event.currentTarget.closest('li').id;
        const name = id.slice(`picker:${tree}:`.length);
        if (!InterfaceScript.registry.has(name) || userStorage.treeScripts[tree].has(name)) return;
        const params = { ...(userStorage.scriptGet(name) ?? {}) };
        delete params.enabled;
        userStorage.treeAdd(tree, [], { scriptName: name, params });
        refreshTree(tree);
    }

    function onPickFolder(event) {
        event.preventDefault();
        event.stopPropagation();
        const tree = treeForSection(event.currentTarget);
        const id = event.currentTarget.closest('li').id.slice(`picker:${tree}:`.length);
        const sourcePath = treePath('scriptTree', id);
        if (!sourcePath) return;
        const source = availableScripts(tree, [userStorage.treeGet('scriptTree', sourcePath)])[0];
        if (!source || !Array.isArray(source.children)) return;
        const copyFolder = folder => ({
            name: folder.name,
            children: folder.children.map(child => {
                if (Array.isArray(child.children)) return copyFolder(child);
                const params = { ...(child.params ?? {}) };
                delete params.enabled;
                return { scriptName: child.scriptName, params };
            })
        });
        userStorage.treeAdd(tree, [], copyFolder(source));
        refreshTree(tree);
    }

    const incompleteScripts = new Set([
        'ADVENTURE', 'ADVENTURE_RAID', 'ADVENTURE_SOLO', 'ASGARD_MINIONS',
        'BOSS', 'CAMPAIGN', 'CLAN_DUNGEON', 'ENERGY_BOXES', 'HERO_SKILLS',
        'HERO_TITAN_GIFT', 'HERO_UPGRADE', 'HERO_XP', 'NEW_YEAR_GIFTS',
        'RESTART', 'SOUL_ATRIUM_REFILL', 'SOUL_ATRIUM_REWARDS', 'SOUL_ATRIUM_SUMMON',
        'TITAN_ARENA', 'TITAN_ARENA_REWARDS', 'TOWER'
    ]);

    let activeManualScript = null;

    async function runManualNodes(nodes, token, context, tree = 'scriptTree') {
        for (const node of nodes) {
            if (token.stopped) return;
            if (Array.isArray(node.children)) {
                if (node.enabled !== false) await runManualNodes(node.children, token, context, tree);
                continue;
            }
            if (!node.scriptName || (tree === 'scriptTree' ? node.params?.enabled !== true : node.enabled === false)) continue;
            await runManualNode(node, token, context, tree);
        }
    }

    async function runManualNode(node, token, context, tree = 'scriptTree') {
        const section = node.scriptName;
        executionLog.start(section, I18N(`NAV_${section}`));
        const report = (key, value) => {
            const text = `${I18N(key)}${value === undefined ? '' : `: ${value}`}`;
            currentLog.write(text);
            messageLog.write(text);
            executionLog.write(section, key, text);
        };
        try {
            let scriptContext = context;
            if (section === 'RESTART') {
                const path = treePath(tree, section);
                const parent = path && userStorage.treeGet(tree, path.slice(0, -1));
                const siblings = Array.isArray(parent) ? parent : parent?.children;
                scriptContext = { ...context, restartNodes: restartNodes(siblings ?? []) };
            }
            const result = await InterfaceScript.getScript(section).run({ ...(tree === 'scriptTree' ? {} : userStorage.scriptGet(section)), ...node.params, report, token, context: scriptContext });
            if (token.stopped) report('SCRIPT_STOPPED');
            else if (result) report(result);
        } catch (error) {
            console.error('Script execution failed:', error);
            const text = error?.message?.startsWith('SCRIPT_') ? I18N(error.message) : String(error?.message ?? error);
            currentLog.write(text);
            messageLog.write(text);
            executionLog.write(section, 'error', text);
        }
    }

    async function onManualScriptRun(event) {
        const button = event.currentTarget;
        const item = treeItem(button);
        if (!item || !item.node.scriptName) return;
        await runManualSelection(button, `${item.tree}:script:${item.node.scriptName}`, token => runManualNode(item.node, token, {}, item.tree));
    }

    async function onManualFolderRun(event) {
        const button = event.currentTarget;
        const item = treeItem(button);
        if (!item || !Array.isArray(item.node.children)) return;
        await runManualSelection(button, `${item.tree}:folder:${item.node.id}`, token => runManualNodes(item.node.children, token, {}, item.tree));
    }

    async function onManualAllRun(event) {
        await runManualSelection(event.currentTarget, 'all', token => runManualNodes(userStorage.scriptTree, token, {}));
    }

    async function runManualSelection(button, name, execute) {
        if (activeManualScript) {
            if (activeManualScript.name !== name) return;
            activeManualScript.stopped = true;
            button.title = I18N('SCRIPT_STOPPING');
            return;
        }
        const token = { stopped: false, name };
        activeManualScript = token;
        button.textContent = String.fromCodePoint(9632);
        button.title = I18N('SCRIPT_STOP');
        try {
            await execute(token);
        } finally {
            activeManualScript = null;
            button.textContent = String.fromCodePoint(9654);
            button.title = I18N('SCRIPT_RUN_CONFIGURED');
        }
    }

    let automaticPaused = false;
    let lastPlayerActivity = Date.now();
    let autopilotTimer = null;

    function getAutopilotSettings() {
        try { return JSON.parse(userStorage.get('autopilotSettings') || '{}'); }
        catch { return {}; }
    }

    function scheduleAutopilot() {
        clearTimeout(autopilotTimer);
        const settings = getAutopilotSettings();
        if (automaticPaused || settings.enabled !== true) return;
        const idleMs = Math.max(5, Number(settings.idleMinutes) || 5) * 60000;
        const wait = Math.max(0, lastPlayerActivity + idleMs - Date.now());
        autopilotTimer = setTimeout(() => void runAutopilot(), wait);
    }

    async function runAutopilot() {
        const settings = getAutopilotSettings();
        if (automaticPaused || settings.enabled !== true) return;
        const idleMs = Math.max(5, Number(settings.idleMinutes) || 5) * 60000;
        if (Date.now() - lastPlayerActivity < idleMs) { scheduleAutopilot(); return; }
        if (activeManualScript || !gameApi.headers || !theGame.lib) {
            autopilotTimer = setTimeout(() => void runAutopilot(), 1000);
            return;
        }
        const token = { stopped: false, name: 'autopilot', playerInterrupted: false };
        const initialRevision = changes.revision;
        activeManualScript = token;
        try {
            await runManualNodes(userStorage.autoTree, token, {}, 'autoTree');
        } catch (error) {
            console.error('Autopilot execution failed:', error);
        } finally {
            if (activeManualScript === token) activeManualScript = null;
        }
        if (token.playerInterrupted && changes.revision > initialRevision) {
            automaticPaused = true;
            const node = userStorage.treeFindScript('autoTree', 'RESTART');
            const countdown = node?.params?.rebootCountdown ?? userStorage.scriptGet('RESTART', 'rebootCountdown') ?? InterfaceScript.getScript('RESTART')?.parameter?.rebootCountdown ?? 10;
            if (await confirmRestart(countdown, { stopped: false })) location.reload();
            return;
        }
        if (!token.playerInterrupted) lastPlayerActivity = Date.now();
        scheduleAutopilot();
    }

    function onPlayerActivity(event) {
        if (!event.isTrusted) return;
        lastPlayerActivity = Date.now();
        if (activeManualScript?.name === 'autopilot') {
            activeManualScript.playerInterrupted = true;
            activeManualScript.stopped = true;
        }
        scheduleAutopilot();
    }

    async function runStartupTree() {
        if (!gameApi.headers || !theGame.lib || activeManualScript) {
            setTimeout(() => void runStartupTree(), 500);
            return;
        }
        const token = { stopped: false, name: 'startup' };
        activeManualScript = token;
        try { await runManualNodes(userStorage.startTree, token, {}, 'startTree'); }
        catch (error) { console.error('Startup execution failed:', error); }
        finally {
            if (activeManualScript === token) activeManualScript = null;
            lastPlayerActivity = Date.now();
            scheduleAutopilot();
        }
    }

    async function confirmRestart(countdown, token) {
        const dialog = document.getElementById('interfaceModal');
        const content = dialog.querySelector('[name="rebooting"]');
        const label = content.querySelector('span');
        for (const element of dialog.querySelectorAll('.interface-modal-body > [name]')) element.hidden = element !== content;
        document.getElementById('interfaceModalTitle').textContent = I18N('NAV_RESTART');
        const seconds = Number(countdown);
        const deadline = Number.isFinite(seconds) && seconds > 0 ? Date.now() + seconds * 1000 : 0;
        dialog.returnValue = 'cancel';
        return new Promise(resolve => {
            let timer;
            const finish = () => {
                clearInterval(timer);
                dialog.removeEventListener('close', finish);
                content.hidden = true;
                resolve(dialog.returnValue === 'go' && !token.stopped);
            };
            const update = () => {
                if (token.stopped) { dialog.close('cancel'); return; }
                label.textContent = deadline ? String(Math.max(0, Math.ceil((deadline - Date.now()) / 1000))) : '';
                if (deadline && Date.now() >= deadline) dialog.close('go');
            };
            dialog.addEventListener('close', finish);
            dialog.showModal();
            timer = setInterval(update, 250);
            update();
        });
    }

    let scriptSettings = { tree: '', name: '', entries: [], restartTree: null };

    function restartNodes(nodes) {
        return nodes.flatMap(node => {
            if (Array.isArray(node.children)) return [{ id: node.id, name: node.name, children: restartNodes(node.children) }];
            return node.scriptName && node.scriptName !== 'RESTART' ? [{ scriptName: node.scriptName }] : [];
        });
    }

    function restartNodeKey(node) {
        return node.scriptName ? `script:${node.scriptName}` : `folder:${node.id}`;
    }

    function onRestartSelectionChange(event) {
        const selected = scriptSettings.restartSelected;
        const key = event.currentTarget.value;
        if (event.currentTarget.checked) {
            selected.add(key);
            const selectDescendants = nodes => {
                for (const node of nodes) {
                    if (restartNodeKey(node) === key && node.children) {
                        const selectAll = children => {
                            for (const child of children) {
                                selected.add(restartNodeKey(child));
                                if (child.children) selectAll(child.children);
                            }
                        };
                        selectAll(node.children);
                        return true;
                    }
                    if (node.children && selectDescendants(node.children)) return true;
                }
                return false;
            };
            selectDescendants(scriptSettings.restartTree.get());
        } else selected.delete(key);
        document.getElementById('restartSettingsTree').refresh();
    }

    function onScriptConfigure(event) {
        const item = treeItem(event.currentTarget);
        if (!item?.node.scriptName) return;
        const script = InterfaceScript.getScript(item.node.scriptName);
        if (!script) return;
        const saved = item.node.params ?? {};
        scriptSettings = {
            tree: item.tree,
            name: item.node.scriptName,
            restartTree: item.node.scriptName === 'RESTART'
                ? new InterfaceTree(() => restartNodes((() => {
                    const parent = userStorage.treeGet(item.tree, item.path.slice(0, -1));
                    return Array.isArray(parent) ? parent : parent.children;
                })()), InterfaceScript.registry)
                : null,
            restartSelected: new Set(Array.isArray(saved.scripts) ? saved.scripts : []),
            entries: Object.entries(script.parameter).filter(([name]) => item.node.scriptName !== 'RESTART' || name !== 'scripts').map(([name, initial]) => ({
                name,
                type: typeof initial,
                value: saved[name] ?? initial,
                initial,
                label: item.node.scriptName === 'CLAN_DUNGEON' && name === 'avoidDeaths' ? 'SETTING_DUNGEON_AVOID_DEATHS'
                    : item.node.scriptName === 'RESTART' && name === 'rebootCountdown' ? 'REBOOT_COUNTDOWN'
                    : item.node.scriptName === 'BOSS' && name === 'battles' ? 'SCRIPT_OPTION_OUTLANDBATTLES'
                    : item.node.scriptName === 'HERO_SKILLS' && name === 'reserveGold' ? 'SCRIPT_OPTION_SKILLSRESERVEGOLD'
                    : `SCRIPT_OPTION_${name.toUpperCase()}`,
                min: ['RESTART', 'HERO_UPGRADE', 'HERO_SKILLS', 'ITEM_EXCHANGE', 'ENERGY_BOXES', 'TITAN_ARENA', 'ADVENTURE', 'ADVENTURE_SOLO'].includes(item.node.scriptName) || name === 'limit' ? 0 : 1
            }))
        };
        document.getElementById('scriptSettingsTitle').textContent = `${I18N(`NAV_${scriptSettings.name}`)} — ${I18N('SCRIPT_CONFIGURE')}`;
        document.getElementById('scriptSettingsFields').refresh();
        document.getElementById('scriptSettings').classList.toggle('interface-restart-settings', !!scriptSettings.restartTree);
        document.getElementById('restartSettingsTree').hidden = !scriptSettings.restartTree;
        document.getElementById('restartSettingsTree').refresh();
        document.getElementById('interfaceLog').hidden = false;
        for (const panel of document.querySelectorAll('#interfaceSidebar .interface-panel'))
            panel.hidden = panel.id !== 'scriptSettings';
    }

    function onScriptSettingsSave(event) {
        event.preventDefault();
        const values = [];
        for (const entry of scriptSettings.entries) {
            const input = event.currentTarget.elements.namedItem(entry.name);
            let value = input.value;
            if (entry.type === 'boolean') value = input.checked;
            else if (entry.type === 'number') {
                value = Number(value);
                if (!Number.isFinite(value)) return;
            } else if (entry.type === 'object') {
                try { value = JSON.parse(value); } catch { return; }
            }
            values.push([entry.name, value]);
        }
        if (scriptSettings.restartTree) {
            const keys = new Set();
            const collect = nodes => {
                for (const node of nodes) {
                    keys.add(restartNodeKey(node));
                    if (node.children) collect(node.children);
                }
            };
            collect(scriptSettings.restartTree.get());
            values.push(['scripts', [...scriptSettings.restartSelected].filter(key => keys.has(key))]);
        }
        for (const [name, value] of values)
            userStorage.treeSetParam(scriptSettings.tree, scriptSettings.name, name, value);
        refreshTree(scriptSettings.tree);
        onScriptSettingsCancel();
    }

    function onScriptSettingsCancel() {
        const sections = { scriptTree: 'scriptsSection', startTree: 'startupSection', autoTree: 'autopilotSection' };
        for (const panel of document.querySelectorAll('#interfaceSidebar .interface-panel'))
            panel.hidden = panel.id !== sections[scriptSettings.tree];
        document.getElementById('interfaceLog').hidden = scriptSettings.tree !== 'scriptTree';
    }
    //#endregion

    //#region Template renderer
    class TemplateRenderer {
        constructor(template, evaluate) {
            this.template = template;
            this.evaluate = evaluate;
            this.templates = new Map();
        }

        render() {
            const template = document.createElement('template');
            template.innerHTML = this.template;

            const fragment = template.content;
            for (const definition of fragment.querySelectorAll('template[id][parameter]')) {
                this.templates.set(definition.id, {
                    parameter: definition.getAttribute('parameter'),
                    source: definition.innerHTML
                });
                definition.remove();
            }
            this.renderOverrides(fragment);
            this.renderExpressions(fragment, this.evaluate);
            this.renderFinalisations(fragment);

            return fragment;
        }

        renderOverrides(root, evaluate = this.evaluate) {
            for (const element of [...root.children]) {
                const selector = element.getAttribute('switch');
                if (selector !== null) {
                    for (const candidate of [...element.children]) {
                        if (!candidate.matches(selector) || !candidate.hasAttribute('case')) continue;
                        const condition = candidate.getAttribute('case');
                        candidate.removeAttribute('case');
                        if (!evaluate(condition)) candidate.remove();
                    }
                    element.removeAttribute('switch');
                }
                const expression = element.getAttribute('foreach');
                if (expression === null) {
                    this.renderOverrides(element, evaluate);
                    continue;
                }
                if (element.tagName === 'SELECT' && ['OPTION', 'OPTGROUP'].includes(element.firstElementChild?.tagName)) {
                    const source = element.firstElementChild.outerHTML;
                    element.firstElementChild.remove();
                    const tail = element.firstElementChild;
                    let generated = [];
                    element.refresh = () => {
                        for (const item of generated) item.remove();
                        generated = [];
                        evaluate(`for (const ${expression}) { callback((code, callback) => eval(code)); }`, localEvaluate => {
                            const template = document.createElement('template');
                            template.innerHTML = source;
                            const fragment = template.content;
                            this.renderOverrides(fragment, localEvaluate);
                            this.renderExpressions(fragment, localEvaluate);
                            this.renderFinalisations(fragment);
                            generated.push(...fragment.childNodes);
                            element.insertBefore(fragment, tail);
                        });
                    };
                    element.refresh();
                    continue;
                }
                const reference = element.getAttribute('template');
                const match = reference?.match(/^([A-Za-z_$][\w$]*)\((.+)\)$/s);
                const definition = match && this.templates.get(match[1]);
                if (reference && (!match || !definition)) throw new Error(`Unknown template: ${reference}`);
                const source = document.createElement('template');
                source.content.append(document.createTextNode(definition ? definition.source : element.innerHTML));
                element.replaceChildren(source);
                element.refresh = () => {
                    for (const child of [...element.childNodes]) if (child !== source) child.remove();
                    evaluate(`for (const ${expression}) { callback((code, callback) => eval(code)); }`, localEvaluate => {
                        const renderItem = itemEvaluate => {
                            const template = document.createElement('template');
                            template.innerHTML = source.content.textContent;
                            const fragment = template.content;
                            this.renderOverrides(fragment, itemEvaluate);
                            this.renderExpressions(fragment, itemEvaluate);
                            this.renderFinalisations(fragment);
                            element.append(fragment);
                        };
                        if (definition) {
                            localEvaluate(`(function(${definition.parameter}) { callback((code, callback) => eval(code)); })(${match[2]})`, renderItem);
                        } else {
                            renderItem(localEvaluate);
                        }
                    });
                };
                element.refresh();
            }
        }

        renderFinalisations(root) {
            this.renderTagMethods(root, 'Finalisation');
        }

        renderTagMethods(root, suffix) {
            const processed = new WeakSet();

            while (true) {
                let element = null;

                /*
                 * DOM is queried again on every iteration,
                 * so newly created elements participate
                 * in the same pass.
                 */
                for (const candidate of root.querySelectorAll('*')) {
                    if (!processed.has(candidate)) {
                        element = candidate;
                        break;
                    }
                }

                if (!element)
                    break;

                processed.add(element);

                const method =
                    this[element.tagName.toLowerCase() + suffix];

                if (typeof method === 'function')
                    method.call(this, element);
            }
        }

        selectFinalisation(select) {
            if (select.hasAttribute('value'))
                select.value = select.getAttribute('value');
        }

        inputFinalisation(input) {
            if (input.type === 'checkbox' && input.hasAttribute('checked'))
                input.checked = input.getAttribute('checked') !== 'false';
        }

        renderExpressions(root, evaluate) {
            const walker = document.createTreeWalker(
                root,
                NodeFilter.SHOW_ELEMENT |
                NodeFilter.SHOW_TEXT
            );

            let node;

            while ((node = walker.nextNode())) {
                if (node.nodeType === Node.TEXT_NODE)
                    node.nodeValue =
                        this.renderExpression(node.nodeValue, evaluate);

                else
                    this.renderAttributes(node, evaluate);
            }
        }

        renderAttributes(element, evaluate) {
            for (const attribute of [...element.attributes]) {
                const hidden = ['hidden', 'open'].includes(attribute.name) && attribute.value.match(/^\s*\{\{\s*(.*?)\s*\}\}\s*$/s);
                if (hidden) {
                    if (!evaluate(hidden[1])) element.removeAttribute(attribute.name);
                    else attribute.value = '';
                    continue;
                }
                const handler = ['onchange', 'oninput', 'onclick', 'onsubmit', 'ondragstart', 'ondragover', 'ondrop', 'ontoggle'].includes(attribute.name) && attribute.value.match(/^\s*\{\{\s*(.*?)\s*\}\}\s*$/s);
                if (handler) {
                    const name = attribute.name;
                    element.removeAttribute(attribute.name);
                    element[name] = evaluate(handler[1]);
                    continue;
                }
                attribute.value =
                    this.renderExpression(attribute.value, evaluate);
            }
        }

        renderExpression(text, evaluate) {
            return text.replace(
                /\{\{(.*?)\}\}/gs,
                (match, expression) =>
                    evaluate(expression.trim())
            );
        }
    }

    Element.prototype.appendTemplate = function (template, evaluate) {
        const renderer = new TemplateRenderer(template, evaluate);
        this.append(renderer.render());
    };
    Element.prototype.beforeTemplate = function (template, evaluate) {
        const renderer = new TemplateRenderer(template, evaluate);
        this.before(renderer.render());
    };
    Element.prototype.afterTemplate = function (template, evaluate) {
        const renderer = new TemplateRenderer(template, evaluate);
        this.after(renderer.render());
    };
    //#endregion



    //#region Template source
    const menuTemplate = `
<style>
    #interfaceSidebar .interface-menu-header { display: flex; align-items: center; gap: 12px; padding: 16px 20px; }
    #interfaceSidebar .interface-menu-brand { flex: 1; color: inherit; text-decoration: none; font-weight: 700; }
    #interfaceSidebar .interface-menu-version { display: block; font-size: 14px; font-weight: 400; opacity: .7; }
    #interfaceSidebar .interface-language { flex: 0 0 auto; padding: 4px 6px; border: 1px solid #d9bd7b; border-radius: 6px; background: #fffad6; color: #47230e; font: inherit; font-size: 16px; cursor: pointer; }
    #interfaceSidebar .interface-language:focus-visible { outline: 2px solid #f2bf69; outline-offset: 3px; }
    #interfaceSidebar .interface-menu-close, .interface-panel .interface-cancel { background: transparent; border: 0; color: inherit; font: inherit; font-size: 26px; cursor: pointer; padding: 4px 10px; }
    #interfaceSidebar .interface-menu-actions { display: grid; gap: 5px; padding: 10px 12px; }
    #interfaceSidebar .interface-menu-action, .interface-panel .interface-menu-action { box-sizing: border-box; width: 100%; padding: 7px 10px; margin: 0; height: auto; min-height: 36px; justify-content: flex-start; font: inherit; font-size: 16px; line-height: 1.3; text-align: left; cursor: pointer; }
    #interfaceSidebar .interface-menu-row { display: flex; align-items: center; gap: 5px; min-width: 0; }
    #interfaceSidebar .interface-menu-row > .interface-menu-action { flex: 1; min-width: 0; }
    #interfaceSidebar .interface-log-action { box-sizing: border-box; flex: 0 0 38px; width: 38px; height: 38px; padding: 8px; border: 1px solid #d9bd7b; border-radius: 7px; background: #fffad6; color: #704018; cursor: pointer; }
    #interfaceSidebar .interface-log-action:not(:disabled):hover { background: #f7e8b5; }
    #interfaceSidebar .interface-log-action:not(:disabled):active { transform: translateY(2px); background: #e9d39a; box-shadow: inset 0 2px 4px #70401855; }
    #interfaceSidebar .interface-log-action:disabled { opacity: .4; cursor: default; }
    #interfaceSidebar .interface-menu-action:hover, .interface-panel .interface-menu-action:hover { background: #ffebab; }
    #interfaceSidebar button:focus-visible, #interfaceSidebar a:focus-visible, .interface-panel button:focus-visible { outline: 2px solid #f2bf69; outline-offset: 3px; }
    #interfaceSidebar { position: fixed; top: 0; right: 0; bottom: 0; width: min(360px, 90vw); height: 100dvh; z-index: 10002; transform: translateX(100%); color: #47230e; font-family: "Noto Sans", sans-serif; font-size: 16px; }
    #interfaceSidebar.sidebar_open { transform: translateX(0); }
    #interfaceSidebar .sidebar__content { display: flex; flex-direction: column; height: 100%; overflow: hidden; }
    #interfaceSidebar .interface-menu-header { flex-shrink: 0; }
    #interfaceSidebar .interface-menu-version { display: inline; margin-left: 6px; }
    #interfaceSidebar.interface-section-open { width: min(560px, 90vw); }
    #interfaceSidebar [hidden], #interfaceLog[hidden] { display: none !important; }
    #interfaceModal { width: min(560px, 90vw); max-height: 80vh; box-sizing: border-box; padding: 0; border: 1px solid #d9bd7b; border-radius: 8px; background: #fffad6; color: #47230e; font: 16px/1.5 "Noto Sans", sans-serif; }
    #interfaceModal::backdrop { background: #0008; }
    #interfaceModal .interface-modal-header { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-bottom: 1px solid #d9bd7b; }
    #interfaceModal h2 { flex: 1; margin: 0; font-size: 18px; }
    #interfaceModal button { flex: 0 0 42px; width: 42px; height: 42px; padding: 9px; border: 0; border-radius: 4px; color: white; cursor: pointer; }
    #interfaceModal button[value="go"] { background: #28783c; }
    #interfaceModal button[value="cancel"] { background: #a33333; }
    #interfaceModal .interface-modal-body { overflow: auto; max-height: calc(80vh - 64px); padding: 12px; font-size: 16px; }
    #interfaceModal .interface-modal-body > [hidden] { display: none; }
    #interfaceModal .interface-palette-grid { display: grid; grid-template-columns: repeat(auto-fill, var(--interface-palette-size, 96px)); gap: 8px; padding: 10px; background: #172235; border: 1px solid #34455f; border-radius: 10px; }
    #interfaceModal .interface-xp-reserve { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; }
    #interfaceModal .interface-xp-reserve input { width: 76px; font: inherit; }
    #interfaceModal .interface-palette-grid img { width: 100%; aspect-ratio: 1; object-fit: cover; cursor: grab; }
    #interfaceModal .interface-palette-item { position: relative; box-sizing: border-box; width: var(--interface-palette-size, 96px); height: var(--interface-palette-size, 96px); overflow: hidden; background: #202d42; border: 1px solid #455873; border-radius: 8px; }
    #interfaceModal .interface-palette-overlay { opacity: 0; pointer-events: none; }
    #interfaceModal .interface-palette-item span, #interfaceModal .interface-palette-item input { box-sizing: border-box; min-height: 20px; font: 600 12px "Noto Sans", sans-serif; background: transparent; color: #fff; border: 1px solid transparent; border-radius: 5px; text-align: center; text-shadow: 0 1px 3px #000, 0 0 3px #000; }
    #interfaceModal .interface-palette-item span { min-width: 24px; padding: 1px 3px; }
    #interfaceModal .interface-palette-item input[type="number"] { width: 48px; padding: 2px; }
    #interfaceModal .interface-palette-item input:focus { outline: 2px solid #e4b85c; outline-offset: -2px; }
    #interfaceModal .interface-palette-overlay-entry { display: contents; }
    #interfaceModal .interface-palette-overlay-entry[data-kind="skill"] { display: flex; align-items: center; height: 20px; border: 1px solid transparent; border-radius: 5px; }
    #interfaceModal .interface-palette-overlay-entry[data-kind="skill"] span { min-height: 0; min-width: 58px; padding: 0 3px; border: 0; background: transparent; text-align: right; }
    #interfaceModal .interface-palette-overlay-entry[data-kind="skill"] input { margin: 0 3px; }
    #interfaceModal .interface-palette-item:is(:hover, :focus-within) .interface-palette-overlay { opacity: 1; pointer-events: auto; }
    #interfaceModal .interface-palette-item:is(:hover, :focus-within) .interface-palette-overlay span,
    #interfaceModal .interface-palette-item:is(:hover, :focus-within) .interface-palette-overlay input[type="number"] { min-height: 24px; font-size: 15px; background: #111c2ded; border-color: #7284a0; }
    #interfaceModal .interface-palette-item:is(:hover, :focus-within) .interface-palette-overlay-entry[data-kind="skill"] { height: 23px; background: #111c2ded; border-color: #7284a0; }
    #interfaceModal .interface-palette-item:is(:hover, :focus-within) .interface-palette-overlay-entry[data-kind="skill"] span { min-height: 0; background: transparent; border: 0; }
    #interfaceModal .interface-palette-loop { display: contents; }
    .interface-panel { flex: 1; min-height: 0; }
    .interface-panel form { display: flex; flex-direction: column; height: 100%; }
    .interface-panel .interface-panel-header { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-bottom: 1px solid #d9bd7b; }
    .interface-panel h2 { flex: 1; margin: 0; font-size: 18px; }
    .interface-panel .interface-log-save, .interface-panel .interface-header-add { flex: 0 0 38px; }
    .interface-panel .interface-confirm, .interface-panel .interface-cancel { border: 0; border-radius: 4px; padding: 6px 12px; color: white; font-size: 20px; cursor: pointer; }
    .interface-panel .interface-confirm { background: #28783c; }
    .interface-panel .interface-cancel { background: #a33333; }
    .interface-panel .interface-panel-body { overflow-y: auto; min-height: 0; padding: 10px 12px; }
    #scriptSettings.interface-restart-settings .interface-panel-body { display: flex; flex: 1; flex-direction: column; overflow: hidden; }
    #scriptSettings.interface-restart-settings #scriptSettingsFields { flex: none; }
    #scriptSettings.interface-restart-settings #restartSettingsTree { flex: 1; min-height: 0; overflow-y: auto; }
    #restartSettingsTree, #restartSettingsTree ul { list-style: none; margin: 0; padding-left: 0; }
    #restartSettingsTree ul { margin-left: 16px; padding-left: 8px; border-left: 1px solid #d9bd7b; }
    #restartSettingsTree .restart-folder > label { font-weight: 600; }
    #restartSettingsTree .restart-folder > label .restart-name::before { content: "\\1F4C1 "; }
    .interface-panel .interface-setting { display: flex; align-items: center; gap: 8px; margin-bottom: 14px; }
    .interface-panel input, .interface-panel select, .interface-panel .interface-script-picker { font: inherit; }
    .interface-panel input[type="number"] { width: 80px; }
    #interfaceLog { position: fixed; z-index: 10001; top: 16px; left: 16px; right: calc(min(560px, 90vw) + 16px); bottom: 16px; overflow-y: auto; color: #f5f5f5; text-shadow: 0 1px 2px #000; overflow-wrap: anywhere; pointer-events: auto; }
    #interfaceLog > div { margin-bottom: 6px; padding: 8px 12px; background: #fffad6ed; color: #47230e; text-shadow: none; border-radius: 8px; font: 14px/1.5 "Noto Sans", sans-serif; }
    @media (max-width: 720px) { #interfaceLog { right: 16px; bottom: 55vh; } #interfaceSidebar.interface-section-open { top: 45vh; height: 55vh; width: 100vw; } }
    .interface-panel .interface-script-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
    .interface-panel .interface-script-list li { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 4px 8px; padding: 6px 8px; border: 1px solid #e2cd98; background: #fff4c4; border-radius: 4px; font-size: 16px; }
    .interface-panel .interface-script-picker { margin: 0 0 10px; font-size: 16px; }
    .interface-panel .interface-script-picker summary { cursor: pointer; padding: 6px; }
    .interface-panel .interface-picker-children { margin-left: 16px; border-left: 1px solid #d9bd7b; padding-left: 8px; }
    .interface-panel .interface-picker-row { display: list-item; min-height: 42px; }
    .interface-panel .interface-picker-row > .interface-tree-icon { float: right; }
    .interface-panel .interface-picker-script { width: 100%; text-align: left; padding: 7px; border: 0; background: transparent; color: inherit; font: inherit; cursor: pointer; }
    .interface-panel .interface-script-list > li[hidden] { display: none; }
    .interface-panel .interface-collect-accordion { grid-column: 1 / -1; min-width: 0; }
    .interface-panel .interface-collect-children { display: grid; gap: 4px; padding-left: 16px; }
    .interface-panel .interface-collect-group summary { cursor: grab; padding: 5px 0; font-weight: 600; }
    .interface-panel .interface-collect-group.interface-dragging { opacity: .45; }
    .interface-panel .interface-collect-group-items { display: grid; gap: 4px; padding-left: 12px; }
    .interface-panel .interface-collect-order { margin: 4px 0; }
    .interface-panel .interface-collect-order-hint { font-size: 12px; opacity: .75; margin: 4px 0; }
    .interface-panel .interface-collect-position { font-size: 11px; opacity: .7; margin-right: 5px; }
    .interface-panel .interface-collect-child[draggable] { cursor: grab; }
    .interface-panel .interface-collect-child.interface-dragging { opacity: .45; }
    .interface-panel .interface-collect-child { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 4px 8px; align-items: center; padding: 5px; border-left: 2px solid #d9bd7b; }
    .interface-panel .interface-script-actions { display: flex; flex-wrap: nowrap; align-items: center; gap: 5px; }
    .interface-panel .interface-tree-tools { display: flex; flex-wrap: nowrap; gap: 3px; align-items: center; }
    .interface-panel .interface-tree-icon { box-sizing: border-box; display: inline-flex; flex: 0 0 38px; width: 38px; height: 38px; align-items: center; justify-content: center; border: 1px solid #d9bd7b; border-radius: 7px; background: #fffad6; color: #704018; cursor: pointer; padding: 8px; }
    .interface-panel .interface-tree-icon:hover { background: #f7e8b5; }
    .interface-panel .interface-tree-icon.interface-run { flex-basis: 152px; width: 152px; background: #28783c; border-color: #28783c; color: white; }
    .interface-panel .interface-tree-icon.interface-run:hover { background: #1e6330; }
    .interface-panel .interface-tree-icon.interface-confirm { background: #28783c; color: white; border-color: #28783c; padding: 8px; }
    .interface-panel .interface-tree-icon.interface-confirm.interface-header-run { flex-basis: 152px; width: 152px; }
    .interface-panel .interface-tree-icon.interface-cancel { background: #a33333; color: white; border-color: #a33333; padding: 8px; }
    .interface-panel .interface-tree-children .interface-tree-icon:not(.interface-run) { flex-basis: 34px; width: 34px; height: 34px; }
    .interface-panel .interface-tree-children .interface-tree-icon.interface-run { flex-basis: 136px; width: 136px; }
    .interface-panel .interface-folder-edit { grid-column: 1 / -1; display: flex; align-items: center; gap: 6px; padding: 6px 0 2px 18px; }
    .interface-panel .interface-folder-edit input { flex: 1; min-width: 0; }
    .interface-panel .interface-script-actions .interface-menu-action { flex: 0 1 auto; width: auto; padding: 4px 6px; min-height: 32px; font-size: 13px; text-align: center; }
    .interface-panel .interface-script-name { min-width: 0; overflow-wrap: anywhere; }
    .interface-panel .interface-script-list li.interface-sequence-item { grid-template-columns: auto minmax(0, 1fr) auto; }
    .interface-panel .interface-script-list li.interface-sequence-item { display: block; }
    .interface-panel .interface-script-list li.interface-sequence-item > div { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 4px 8px; }
    .interface-panel .interface-script-list li.interface-sequence-item > div > [hidden] { display: none; }
    .interface-panel .interface-script-list li.interface-sequence-item > div:has(> input[type="number"]:not([hidden])) { grid-template-columns: auto auto minmax(0, 1fr) auto; }
    .interface-panel .interface-script-list li.interface-sequence-item > div > details { grid-column: 2 / -1; min-width: 0; }
    .interface-panel .interface-script-list li.interface-sequence-item > div > .interface-folder-edit,
    .interface-panel .interface-script-list li.interface-sequence-item > div > .interface-tree-children { grid-column: 1 / -1; }
    .interface-panel .interface-script-picker ul { list-style: none; margin: 0; padding: 0; }
    .interface-panel .interface-script-picker ul ul { margin-left: 16px; border-left: 1px solid #d9bd7b; padding-left: 8px; }
    .interface-panel .interface-script-list li[data-reference-id] { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .interface-panel [data-reference-id] .interface-script-name { flex: 1 1 120px; }
    .interface-panel [data-reference-id] input[type=number] { width: 65px; }
    .interface-panel [data-sequence-script] { position: relative; z-index: 1; pointer-events: auto; cursor: pointer; margin: 0 4px 0 0; }
    .interface-panel .interface-script-link { padding: 0; border: 0; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
    .interface-panel .interface-script-link:hover { text-decoration: underline; }
    .interface-panel .interface-script-list li[draggable] { cursor: grab; }
    .interface-panel .interface-script-list li.interface-dragging { opacity: .45; }
    .interface-panel .interface-script-status:empty { display: none; }
    @media (max-width: 520px) { .interface-panel .interface-script-list li { grid-template-columns: minmax(0, 1fr); } }
    .interface-panel .interface-menu-action:disabled { opacity: .45; cursor: default; }
    .interface-panel .interface-tree-children { grid-column: 1 / -1; margin-left: 20px; padding-left: 12px; border-left: 1px solid #d9bd7b; }
    .interface-panel .interface-script-status { opacity: .7; font-size: 14px; }
</style>
<template id="treeNode" parameter="item">
    <li id="{{ item.tree + ':' + (item.node.scriptName || item.node.id) }}" class="interface-sequence-item" draggable="true" ondragstart="{{ onTreeDragStart }}" ondragover="{{ onTreeDragOver }}" ondrop="{{ onTreeDrop }}" switch="div">
        <div case="item.node.children">
            <input type="checkbox" checked="{{ item.node.enabled !== false }}" onchange="{{ onFolderEnabledChange }}">
            <input type="number" min="0" name="{{ 'interval:' + item.node.id }}" value="{{ autopilotDraft.intervals[item.node.id] ?? 5 }}" title="{{ I18N('AUTOPILOT_INTERVAL') }}" oninput="{{ onAutopilotChange }}" hidden="{{ item.tree !== 'autoTree' || item.depth !== 0 }}">
            <span class="interface-script-name">{{ item.node.name || I18N('SCRIPT_SEQUENCE_NAME') }}</span>
            <div class="interface-script-actions interface-tree-tools">
                <button type="button" class="interface-tree-icon" title="{{ I18N('SCRIPT_CONFIGURE') }}" onclick="{{ onFolderToggle }}">&#9998;</button>
                <button type="button" class="interface-tree-icon" title="{{ I18N('SCRIPT_REMOVE_FOLDER') }}" onclick="{{ onRemoveTreeItem }}">&#10005;</button>
                <button type="button" class="interface-tree-icon interface-run" onclick="{{ onManualFolderRun }}" title="{{ I18N('SCRIPT_RUN_CONFIGURED') }}">&#9654;</button>
            </div>
                <div class="interface-folder-edit" hidden="{{ !treeOpen.has(item.tree + ':' + item.node.id) }}">
                    <input type="text" value="{{ item.node.name }}" onchange="{{ onRenameFolder }}">
                    <button type="button" class="interface-tree-icon" title="{{ I18N('SCRIPT_ADD_FOLDER') }}" onclick="{{ onAddFolder }}">&#43;</button>
                </div>
                <ul class="interface-script-list interface-tree-children" hidden="{{ !treeOpen.has(item.tree + ':' + item.node.id) }}" forEach="child of item.node.children" template="treeNode({ node: child, tree: item.tree, depth: item.depth + 1 })"></ul>
        </div>
        <div case="item.node.scriptName">
            <input type="checkbox" checked="{{ item.tree === 'scriptTree' ? item.node.params?.enabled === true : item.node.enabled !== false }}" onchange="{{ onScriptEnabledChange }}">
            <input type="number" min="0" name="{{ 'interval:' + item.node.scriptName }}" value="{{ autopilotDraft.intervals[item.node.scriptName] ?? 5 }}" title="{{ I18N('AUTOPILOT_INTERVAL') }}" oninput="{{ onAutopilotChange }}" hidden="{{ item.tree !== 'autoTree' || item.depth !== 0 }}">
            <span class="interface-script-name">{{ I18N('NAV_' + item.node.scriptName) }}<span class="interface-script-status">{{ incompleteScripts.has(item.node.scriptName) ? " (" + I18N("SCRIPT_INCOMPLETE") + ")" : "" }}</span></span>
            <div class="interface-script-actions">
                <button type="button" class="interface-tree-icon" title="{{ I18N('SCRIPT_CONFIGURE') }}" onclick="{{ onScriptConfigure }}" hidden="{{ Object.keys(InterfaceScript.getScript(item.node.scriptName).parameter).length === 0 }}">&#9881;</button>
                <button type="button" class="interface-tree-icon interface-run" onclick="{{ onManualScriptRun }}" title="{{ I18N('SCRIPT_RUN_CONFIGURED') }}">&#9654;</button>
                <button type="button" class="interface-tree-icon" title="{{ I18N('SCRIPT_REMOVE_REFERENCE') }}" onclick="{{ onRemoveTreeItem }}" hidden="{{ item.tree === 'scriptTree' }}">&#10005;</button>
            </div>
        </div>
    </li>
</template>
<template id="restartNode" parameter="node">
    <li class="{{ node.children ? 'restart-folder' : 'restart-script' }}">
        <label><input type="checkbox" value="{{ restartNodeKey(node) }}" checked="{{ scriptSettings.restartSelected.has(restartNodeKey(node)) }}" onchange="{{ onRestartSelectionChange }}"><span class="restart-name">{{ node.scriptName ? I18N('NAV_' + node.scriptName) : (node.name || I18N('SCRIPT_SEQUENCE_NAME')) }}</span></label>
        <ul hidden="{{ !node.children || !scriptSettings.restartSelected.has(restartNodeKey(node)) }}" forEach="child of node.children || []" template="restartNode(child)"></ul>
    </li>
</template>
<template id="pickerNode" parameter="item">
    <li id="{{ 'picker:' + item.tree + ':' + (item.node.scriptName || item.node.id) }}" switch="div">
        <div case="item.node.children">
            <details>
                <summary class="interface-picker-row">{{ item.node.name || I18N('SCRIPT_SEQUENCE_NAME') }} <button type="button" class="interface-tree-icon" title="{{ I18N('SCRIPT_ADD_FOLDER') }}" onclick="{{ onPickFolder }}">&#43;</button></summary>
                <ul forEach="child of item.node.children" template="pickerNode({ node: child, tree: item.tree })"></ul>
            </details>
        </div>
        <div case="item.node.scriptName">
            <button type="button" class="interface-picker-script" onclick="{{ onPickScript }}">{{ I18N('NAV_' + item.node.scriptName) }}</button>
        </div>
    </li>
</template>
<section id="interfaceSidebar" class="sidebar">
    <div class="sidebar__content">
        <div class="sidebar__control interface-menu-header">
            <a class="interface-menu-brand menu__help-title" href="{{ manifest.homepage_url }}" target="_blank" rel="noopener noreferrer">
                {{ manifest.name }}
                <span class="interface-menu-version">{{ manifest.version }}</span>
            </a>
            <select id="interfaceLanguage" class="interface-language" aria-label="{{ I18N('MENU_LANGUAGE') }}" value="{{ i18n.language }}" onchange="{{ onLanguageChange }}" forEach="languageOption of availableLanguages">
                <option value="{{ languageOption.code }}">{{ languageOption.name }}</option>
                <option disabled>---</option>
                <option value="__reload">{{ I18N('NAV_RESTART') }}</option>
            </select>
            <button type="button" class="interface-menu-close" aria-label="{{ I18N('MENU_CLOSE') }}" onclick="{{ onInterfaceToggle }}">&times;</button>
        </div>
        <nav class="interface-menu-actions">
            <div class="interface-menu-row">
                <button id="settings" type="button" class="interface-menu-action menu__help-support-button" onclick="{{ onMenuClick }}">{{ I18N('MENU_GENERAL_SETTINGS') }}</button>
                <button id="interfaceLogSave" type="button" class="interface-log-action" title="{{ I18N('MESSAGE_LOG_SAVE') }}" onclick="{{ onLogSave }}">&#128190;</button>
                <button id="interfaceLogClear" type="button" class="interface-log-action" title="{{ I18N('MESSAGE_LOG_CLEAR') }}" onclick="{{ onLogClear }}">&#128465;</button>
            </div>
            <div class="interface-menu-row"><button id="startup" type="button" class="interface-menu-action menu__help-support-button" onclick="{{ onMenuClick }}">{{ I18N('MENU_STARTUP') }}</button></div>
            <div class="interface-menu-row"><button id="scripts" type="button" class="interface-menu-action menu__help-support-button" onclick="{{ onMenuClick }}">{{ I18N('MENU_SCRIPTS') }}</button></div>
            <div class="interface-menu-row"><button id="autopilot" type="button" class="interface-menu-action menu__help-support-button" onclick="{{ onMenuClick }}">{{ I18N('MENU_AUTOPILOT') }}</button></div>
        </nav>
        <section id="settingsSection" class="interface-panel" hidden>
            <form onsubmit="{{ onSettingsSave }}">
                <div class="interface-panel-header">
                    <h2 class="menu__help-title">{{ I18N('MENU_GENERAL_SETTINGS') }}</h2>
                    <button type="button" class="interface-tree-icon interface-header-add" title="{{ I18N('SCRIPT_ADD_FOLDER') }}" aria-label="{{ I18N('SCRIPT_ADD_FOLDER') }}" hidden>&#43;</button>
                    <button type="submit" class="interface-tree-icon interface-confirm" aria-label="{{ I18N('SCRIPT_SAVE') }}" title="{{ I18N('SCRIPT_SAVE') }}">&#10003;</button>
                    <button type="button" class="interface-tree-icon interface-cancel" aria-label="{{ I18N('MENU_CLOSE') }}" title="{{ I18N('MENU_CLOSE') }}" onclick="{{ onPanelClose }}">&#10005;</button>
                </div>
                <div class="interface-panel-body">
                    <label class="interface-setting"><input type="checkbox" name="valkyriesBlessing" checked="{{ userStorage.settingsGet('valkyriesBlessing') === true }}">{{ I18N('VALKYRIES_BLESSING') }}</label>
                    <label class="interface-setting"><input type="number" name="messageTTL" min="0" value="{{ userStorage.settingsGet('messageTTL') ?? 0 }}">{{ I18N('MESSAGE_TTL') }}</label>
                    <label class="interface-setting"><input type="number" name="messageLimit" min="1" value="{{ userStorage.settingsGet('messageLimit') ?? 20 }}">{{ I18N('MESSAGE_LIMIT') }}</label>
                </div>
            </form>
        </section>
        <section id="startupSection" class="interface-panel" hidden>
            <form>
                <div class="interface-panel-header">
                    <h2 class="menu__help-title">{{ I18N('MENU_STARTUP') }}</h2>
                    <button type="button" class="interface-tree-icon interface-header-add" title="{{ I18N('SCRIPT_ADD_FOLDER') }}" onclick="{{ onAddFolder }}">&#43;</button>
                    <button type="button" class="interface-tree-icon interface-confirm" aria-label="{{ I18N('SCRIPT_SAVE') }}" title="{{ I18N('SCRIPT_SAVE') }}" onclick="{{ onPanelClose }}">&#10003;</button>
                    <button type="button" class="interface-tree-icon interface-cancel" aria-label="{{ I18N('MENU_CLOSE') }}" title="{{ I18N('MENU_CLOSE') }}" onclick="{{ onPanelClose }}">&#10005;</button>
                </div>
                <div class="interface-panel-body">
                    <details class="interface-script-picker"><summary>{{ I18N('SCRIPT_ADD_REFERENCE') }}</summary><ul id="picker-startTree" forEach="node of availableScripts('startTree')" template="pickerNode({ node, tree: 'startTree' })"></ul></details>
                    <ul id="tree-startTree" class="interface-script-list" forEach="node of userStorage.startTree" template="treeNode({ node, tree: 'startTree', depth: 0 })" ondragover="{{ onTreeDragOver }}" ondrop="{{ onTreeDrop }}"></ul>
                </div>
            </form>
        </section>
        <section id="scriptsSection" class="interface-panel" hidden>
            <form>
                <div class="interface-panel-header">
                    <h2 class="menu__help-title">{{ I18N('MENU_SCRIPTS') }}</h2>
                    <button type="button" class="interface-tree-icon interface-header-add" title="{{ I18N('SCRIPT_ADD_FOLDER') }}" onclick="{{ onAddFolder }}">&#43;</button>
                    <button type="button" class="interface-tree-icon interface-confirm interface-header-run" onclick="{{ onManualAllRun }}" title="{{ I18N('SCRIPT_RUN_CONFIGURED') }}">&#9654;</button>
                    <button type="button" class="interface-tree-icon interface-cancel" aria-label="{{ I18N('MENU_CLOSE') }}" title="{{ I18N('MENU_CLOSE') }}" onclick="{{ onPanelClose }}">&#10005;</button>
                </div>
                <div class="interface-panel-body">
                    <ul id="tree-scriptTree" class="interface-script-list" forEach="node of userStorage.scriptTree" template="treeNode({ node, tree: 'scriptTree', depth: 0 })" ondragover="{{ onTreeDragOver }}" ondrop="{{ onTreeDrop }}"></ul>
                </div>
            </form>
        </section>
        <section id="autopilotSection" class="interface-panel" hidden>
            <form>
                <div class="interface-panel-header">
                    <h2 class="menu__help-title">{{ I18N('MENU_AUTOPILOT') }}</h2>
                    <button type="button" class="interface-tree-icon interface-header-add" title="{{ I18N('SCRIPT_ADD_FOLDER') }}" onclick="{{ onAddFolder }}">&#43;</button>
                    <button type="button" class="interface-tree-icon interface-confirm" aria-label="{{ I18N('SCRIPT_SAVE') }}" title="{{ I18N('SCRIPT_SAVE') }}" onclick="{{ onAutopilotSave }}">&#10003;</button>
                    <button type="button" class="interface-tree-icon interface-cancel" aria-label="{{ I18N('MENU_CLOSE') }}" title="{{ I18N('MENU_CLOSE') }}" onclick="{{ onPanelClose }}">&#10005;</button>
                </div>
                <div class="interface-panel-body">
                    <p>{{ I18N('AUTOPILOT_DESCRIPTION') }}</p>
                    <label class="interface-setting"><input type="checkbox" name="autopilotEnabled" onchange="{{ onAutopilotChange }}">{{ I18N('AUTOPILOT_ENABLED') }}</label>
                    <label class="interface-setting">{{ I18N('AUTOPILOT_IDLE_MINUTES') }}<input type="number" name="autopilotIdle" min="5" value="5" oninput="{{ onAutopilotChange }}"></label>
                    <details class="interface-script-picker"><summary>{{ I18N('SCRIPT_ADD_REFERENCE') }}</summary><ul id="picker-autoTree" forEach="node of availableScripts('autoTree')" template="pickerNode({ node, tree: 'autoTree' })"></ul></details>
                    <ul id="tree-autoTree" class="interface-script-list" forEach="node of userStorage.autoTree" template="treeNode({ node, tree: 'autoTree', depth: 0 })" ondragover="{{ onTreeDragOver }}" ondrop="{{ onTreeDrop }}"></ul>
                </div>
            </form>
        </section>
        <section id="scriptSettings" class="interface-panel" hidden>
    <form onsubmit="{{ onScriptSettingsSave }}">
        <div class="interface-panel-header">
            <h2 id="scriptSettingsTitle" class="menu__help-title"></h2>
            <button type="submit" class="interface-tree-icon interface-confirm" title="{{ I18N('SCRIPT_SAVE') }}">&#10003;</button>
            <button type="button" class="interface-tree-icon interface-cancel" title="{{ I18N('MENU_CLOSE') }}" onclick="{{ onScriptSettingsCancel }}">&#10005;</button>
        </div>
        <div class="interface-panel-body">
        <div id="scriptSettingsFields" forEach="entry of scriptSettings.entries">
            <label class="interface-setting" switch="input">
                <input case="entry.type === 'boolean'" type="checkbox" name="{{ entry.name }}" checked="{{ entry.value }}">
                <input case="entry.type !== 'boolean'" type="{{ entry.type === 'number' ? 'number' : 'text' }}" name="{{ entry.name }}" min="{{ entry.min }}" step="1" value="{{ entry.type === 'object' ? JSON.stringify(entry.value) : entry.value }}">
                <span>{{ I18N(entry.label) }}</span>
            </label>
        </div>
        <ul id="restartSettingsTree" class="interface-script-picker" hidden="{{ !scriptSettings.restartTree }}" forEach="node of scriptSettings.restartTree?.get() || []" template="restartNode(node)"></ul>
        </div>
    </form>
        </section>
    </div>
</section>
<dialog id="interfaceModal" aria-labelledby="interfaceModalTitle">
    <form method="dialog" class="interface-modal-header">
        <h2 id="interfaceModalTitle"></h2>
        <button type="submit" value="go" title="{{ I18N('SCRIPT_SAVE') }}" aria-label="{{ I18N('SCRIPT_SAVE') }}">&#10003;</button>
        <button type="submit" value="cancel" title="{{ I18N('MENU_CLOSE') }}" aria-label="{{ I18N('MENU_CLOSE') }}">&#10005;</button>
    </form>
    <div class="interface-modal-body">
        <div name="hero-upgrade" hidden>{{ I18N('SCRIPT_UPGRADE_NEEDS_QUEUE') }}</div>
        <div name="hero-skills" class="interface-palette-grid" hidden></div>
        <div name="hero-titan-gift" class="interface-palette-grid" hidden></div>
        <div name="hero-xp" hidden><label class="interface-xp-reserve"><input type="number" min="0" step="1"><span>{{ I18N('SCRIPT_OPTION_RESERVEPOTIONS') }}</span></label><div class="interface-palette-grid"></div></div>
        <div name="rebooting" hidden><p>{{ I18N('REBOOT_CONFIRM_MESSAGE') }}</p><span></span></div>
    </div>
</dialog>
<aside id="interfaceLog" hidden aria-label="{{ I18N('MESSAGE_LOG') }}" aria-live="polite"></aside>

`;
    //#endregion

    //#region Interface layout
    let logo, sidebar;
    while (!(logo = document.querySelector('.layout-header__logo-hw')) || !(sidebar = document.querySelector('.sidebar')))
        await new Promise(resolve => setTimeout(resolve, 100));
    logo.afterTemplate(`
        <div id="interfaceMessage" style="flex: 1; height: 0; min-width: 0; position: relative; z-index: 100; overflow: visible; cursor: pointer; color: #f5f5f5; text-shadow: 0 1px 2px #000; overflow-wrap: anywhere"></div>
        <nav class="layout-nav" id="interfaceNav">
            <ul class="user-control-list"><li class="user-control-list-item">
                <button type="button" class="user-control-lang-button" onclick="{{ onInterfaceToggle }}">
                    <span class="user-control-lang-button-label">&#9208;&#9654;</span>
                </button>
            </li></ul>
        </nav>`, (code, callback) => eval(code));
    sidebar.afterTemplate(menuTemplate, (code, callback) => eval(code));
    currentLog = new MessageLog(document.getElementById('interfaceMessage'), 0, { overwrite: false });
    currentLog.setLimit(userStorage.settingsGet('messageLimit') ?? 20);
    document.getElementById('interfaceMessage').addEventListener('click', () => currentLog.clear());
    messageLog = new MessageLog(document.getElementById('interfaceLog'), userStorage.settingsGet('messageTTL') ?? 0);
    executionLog = new CompactExecutionLog(userStorage);
    executionLog.onChange = updateLogButtons;
    updateLogButtons();
    for (const type of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'])
        document.addEventListener(type, onPlayerActivity, { passive: true });
    void runStartupTree();
    document.querySelector('.sidebar__overlay')?.addEventListener('click', () => {
        if (document.getElementById('interfaceSidebar').classList.contains('sidebar_open')) onInterfaceToggle();
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && document.getElementById('interfaceSidebar').classList.contains('sidebar_open')) onInterfaceToggle();
    });
    //#endregion

})();
