(async function () {
    console.info('[Interface] Started');
    const sessionStartedAt = performance.now();
    let invalidateUnitCollections = () => {};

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
            if (kind === 'pet') return this.getUrl(`pet_icons_big/pet_${id}.png`);
            if (kind === 'titan') return this.getUrl(`titan_icons_big/titan_big_${id}.png`);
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
            ajax.scriptRequests = new WeakSet();
            XMLHttpRequest.prototype.send = function (body) {
                this.requestObject.request.body = body;
                let request;
                try {
                    const text = body instanceof ArrayBuffer || ArrayBuffer.isView(body)
                        ? new TextDecoder().decode(body) : body;
                    request = JSON.parse(text);
                } catch { /* Not a JSON RPC request. */ }
                const scriptRequest = ajax.scriptRequests.has(this);
                let captured = false;
                const captureResponse = () => {
                    if (captured) return;
                    captured = true;
                    if (request?.calls && /\/(?:api|rpc)\/?(?:[?#]|$)/.test(String(this.requestObject.url)))
                        ajax.capture?.record(scriptRequest ? 'script' : 'game', request, this.requestObject.rawResponse ?? this.response, this.status);
                };
                if (scriptRequest) this.addEventListener('readystatechange', () => {
                    if (this.readyState === 4) captureResponse();
                });
                this.addEventListener('loadend', captureResponse, { once: true });
                if (scriptRequest) return ajax.original.send.apply(this, arguments);
                ajax.gameApi?.observe(this.requestObject);
                const batch = Array.isArray(request?.calls) && /\/(?:api|rpc)\/?(?:[?#]|$)/.test(String(this.requestObject.url))
                    ? memoryStorage.begin(request.calls) : null;
                if (Array.isArray(request?.calls)) {
                    const originalReady = this.onreadystatechange;
                    this.onreadystatechange = function () {
                        if (this.readyState === 4 && this.status === 200 &&
                            (ajax.hideDonationOffers || ajax.hideDonationOffers === undefined && request.calls.some(call => call.name === 'userGetInfo'))) {
                            try {
                                const isText = this.responseType === '' || this.responseType === 'text';
                                const response = isText ? JSON.parse(this.responseText) : this.response;
                                const calls = new Map(request.calls.map(call => [call.ident, call.name]));
                                if (ajax.hideDonationOffers === undefined && manifest.name) {
                                    const user = response?.results?.find(item => calls.get(item?.ident) === 'userGetInfo')?.result?.response;
                                    if (user?.id != null)
                                        ajax.hideDonationOffers = UserStorage.readSettings(user.id).hideDonationOffers === true;
                                }
                                if (!ajax.hideDonationOffers) return originalReady?.apply(this, arguments);
                                let changed = false;
                                const keep = offer => !['addBilling', 'bundleCarousel'].includes(offer?.type) ||
                                    ['idleResource', 'stagesOffer'].includes(offer?.offerType);
                                for (const item of response?.results ?? []) {
                                    const result = item?.result, method = calls.get(item?.ident);
                                    if (!result) continue;
                                    if (method === 'billingGetAll' && Array.isArray(result.response?.billings) && Array.isArray(result.response?.bundle)) {
                                        result.response.billings = result.response.billings.filter(entry => entry.type === 'repeatableOffer');
                                        result.response.bundle = [];
                                        changed = true;
                                    }
                                    if (['offerGetAll', 'specialOffer_getAll'].includes(method) && Array.isArray(result.response)) {
                                        result.response = result.response.filter(keep);
                                        changed = true;
                                    }
                                    if (result.bundleUpdate) { delete result.bundleUpdate; changed = true; }
                                    if (Array.isArray(result.specialOffers)) { result.specialOffers = result.specialOffers.filter(keep); changed = true; }
                                }
                                if (changed) {
                                    this.requestObject.rawResponse = isText ? this.responseText : this.response;
                                    const value = isText ? JSON.stringify(response) : response;
                                    Object.defineProperty(this, 'response', { configurable: true, value });
                                    if (isText) Object.defineProperty(this, 'responseText', { configurable: true, value });
                                }
                            } catch (error) { console.error('Unable to filter donation offers:', error); }
                        }
                        return originalReady?.apply(this, arguments);
                    };
                }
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
                                    this.requestObject.rawResponse = response;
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
                    if (batch) memoryStorage.finish(batch, this.requestObject.rawResponse ?? this.response, this.status);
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
                const captureRequest = ajax.capture?.enabled && /\/(?:api|rpc)\/?(?:[?#]|$)/.test(request.url) ? request.clone() : null;
                let batch;
                if (request.method === 'POST' && /\/(?:api|rpc)\/?(?:[?#]|$)/.test(request.url)) {
                    try {
                        const body = await request.clone().json();
                        if (Array.isArray(body?.calls)) batch = memoryStorage.begin(body.calls);
                    } catch { /* Non-JSON body */ }
                }
                let response;
                try { response = await ajax.original.fetch.call(this, request); }
                catch (error) {
                    if (batch) memoryStorage.finish(batch, null, 0);
                    if (captureRequest) void captureRequest.text()
                        .then(body => ajax.capture?.record('game', body, { error: { message: String(error?.message ?? error) } }, 0))
                        .catch(captureError => console.error('Request capture failed:', captureError));
                    throw error;
                }
                if (batch) {
                    const body = await response.clone().json().catch(() => null);
                    memoryStorage.finish(batch, body, response.status);
                }
                if (captureRequest) {
                    const captureResponse = response.clone();
                    void Promise.all([captureRequest.text(), captureResponse.text()])
                        .then(([body, result]) => ajax.capture?.record('game', body, result, response.status))
                        .catch(error => console.error('Request capture failed:', error));
                }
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
        constructor(ajax) {
            this.ajax = ajax;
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

        call(name, args = {}, context = {}, { allowEstimate = false } = {}) {
            const execute = async () => {
                if (memoryStorage.rewardChecked(name)) return;
                const read = memoryStorage.isRead(name);
                const shared = read && !Object.keys(args ?? {}).length && !Object.keys(context ?? {}).length;
                if (shared) {
                    const value = memoryStorage.read(name, allowEstimate);
                    if (value !== undefined) return value;
                }
                const batch = memoryStorage.begin([{ name, args }]);
                let result;
                try {
                    result = await this.send(name, args, context);
                } catch (error) {
                    memoryStorage.end(batch);
                    if (error.httpStatus === 200) memoryStorage.restoreRejectedReward(batch, error);
                    throw error;
                }
                memoryStorage.end(batch);
                memoryStorage.observeRewards(name, result);
                if (shared && memoryStorage.current(batch, name))
                    memoryStorage.callFunction(name, result);
                if (!read) memoryStorage.applyChanges(batch, () => result);
                return result.response;
            };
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
                this.ajax.scriptRequests.add(xhr);
                const fail = (failure, response = null) => {
                    failure.rpcMethod = name;
                    failure.rpcRequest = JSON.parse(body);
                    failure.rpcResponse = response;
                    failure.httpStatus = xhr.status;
                    reject(failure);
                };
                xhr.open('POST', this.url, true);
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
                    } else {
                        resolve(result.result);
                    }
                };
                for (const [key, value] of Object.entries(headers)) xhr.setRequestHeader(key, value);
                xhr.send(body);
            });
        }
    }

    const ajax = new AJAX();
    const gameApi = new InterfaceGameApi(ajax);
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
                post: { value: (url, ...args) => send('POST', url, ...args) },
                saveExecutionLog: { value: (filename, content) => send('SAVE_EXECUTION_LOG', filename, content) }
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
            this.revisions = new Map();
            this.pendingChanges = new Map();
            this.estimated = new Set();
            this.effects = new Map();
            const affects = (methods, ...sections) => {
                for (const method of methods) this.effects.set(method, sections);
            };
            // These queries are not stored, but do not change shared state.
            affects(['clanGetInfo', 'clanGetAvailableDailyGifts', 'clanRaid_getInfo', 'bossGetAll', 'dailyBonusGetInfo',
                'dungeonGetInfo', 'towerGetInfo', 'expeditionGet', 'gacha_getInfo', 'hallOfFameGet',
                'offerGetAll', 'saleShowcase_rewardInfo', 'powerTournament_getState', 'titanArenaGetStatus',
                'epicBrawl_getWinStreak', 'adventure_raidGetInfo', 'subscriptionGetInfo', 'zeppelinGiftGet',
                'newYearGiftGet', 'getTime', 'userMergeGetStatus']);
            // Startup queries observed alongside the full snapshots. No name-pattern matching.
            affects(['friendsGetInfo', 'billingGetAll', 'titanSpirit_getAll', 'pet_getPotionDailyBuyCount',
                'petResonance_getState', 'team_getBanners', 'clan_prestigeGetInfo', 'questGetEvents',
                'arenaGetAll', 'socialQuestGetInfo', 'telegramQuestGetInfo', 'userGetAvailableAvatars',
                'userGetAvailableAvatarFrames', 'userGetAvailableStickers', 'settingsGetAll', 'tutorialGetInfo',
                'splitGetAll', 'billingGetLast', 'artifactGetChestLevel', 'titanArtifactGetChest',
                'titanGetSummoningCircle', 'newYear_getInfo', 'clanWarGetBriefInfo', 'crossClanWar_getBriefInfo',
                'crossClanWar_getSettings', 'clanWarGetWarlordInfo', 'campaignStoryGetList', 'chatsGetAll',
                'chatGetTalks', 'chatGetInfo', 'clanGetActivityRewardTable', 'clanGetPrevData', 'freebieHaveGroup',
                'pirateTreasureIsAvailable', 'adventure_getPassed', 'adventure_getActiveData',
                'adventure_find', 'adventureSolo_getActiveData', 'pet_getChest', 'playable_getAvailable',
                'seasonAdventure_getInfo', 'clanDomination_getInfo', 'clanRaid_ratingInfo', 'coopBundle_getInfo',
                'buffs_getInfo', 'brawl_getInfo', 'brawl_questGetInfo', 'epicBrawl_getBriefInfo', 'stronghold_getInfo',
                'mechanicsBan_getInfo', 'heroRating_getInfo', 'offerwall_getActive', 'banner_getAll', 'talisman_getState',
                'idle_getAll', 'workshop_getInfo', 'rewardedVideo_getInfo', 'eventPicker_getInfo', 'seasonHub_getInfo',
                'wheelOfFortune_getInfo', 'clanFestival_getInfo', 'ascensionSeason_getInfo',
                'ascensionSeason_getSkillAccess', 'mechanicAvailability', 'clanInvites_getUserInbox',
                'clanRaidSubscription_getInfo', 'invasion_getInfo']);
            affects(['heroUpgradeSkill'], 'heroGetAll', 'userGetInfo');
            affects(['heroInsertItem', 'consumableUseHeroXp'], 'heroGetAll', 'inventoryGet');
            affects(['heroPromote', 'heroEvolve', 'heroEnchantRune', 'heroAscension_unlock',
                'heroTitanGiftLevelUp', 'heroSkinUpgrade', 'heroArtifactLevelUp', 'heroArtifactEvolve'],
                'heroGetAll', 'inventoryGet', 'userGetInfo');
            affects(['roleAscension_evolve'], 'roleAscension_getAll', 'heroGetAll', 'inventoryGet', 'userGetInfo');
            affects(['consumableUseTitanXp'], 'titanGetAll', 'inventoryGet');
            affects(['titanEvolve', 'titanSkinUpgrade', 'titanArtifactLevelUp', 'titanArtifactEvolve',
                'titanUseSummonCircle'], 'titanGetAll', 'inventoryGet', 'userGetInfo');
            affects(['consumableUsePetXp'], 'pet_getAll', 'inventoryGet');
            affects(['pet_evolve', 'pet_insertItem', 'pet_levelUpItem', 'pet_promote', 'pet_chestOpen'],
                'pet_getAll', 'inventoryGet', 'userGetInfo', 'heroGetAll');
            affects(['inventoryCraftRecipe', 'inventoryCraftFragments', 'artifactChestOpen',
                'ascensionChest_open', 'titanArtifactChestOpen', 'consumableUseStamina'],
                'inventoryGet', 'userGetInfo');
            affects(['inventoryExchangeStones', 'inventoryExchangeTitanStones', 'artifactFragmentBuy',
                'clanItemsForActivity'], 'inventoryGet');
            affects(['missionRaid', 'missionStart', 'missionEnd'], 'missionGetAll', 'inventoryGet', 'userGetInfo',
                'battlePass_getInfo', 'battlePass_getSpecial');
            affects(['shopBuy'], 'shopGetAll', 'inventoryGet', 'userGetInfo', 'battlePass_getInfo', 'battlePass_getSpecial');
            affects(['expeditionFarm'], 'inventoryGet', 'userGetInfo', 'battlePass_getInfo', 'battlePass_getSpecial');
            affects(['grandFarmCoins', 'gacha_refill', 'titanArenaFarmDailyReward'], 'inventoryGet');
            affects(['hallOfFameFarmTrophyReward'], 'hallOfFameGetTrophies', 'inventoryGet', 'userGetInfo');
            affects(['clan_prestigeFarmAllRewards'], 'inventoryGet', 'userGetInfo', 'battlePass_getInfo', 'battlePass_getSpecial');
            affects(['mailFarm'], 'mailGetAll', 'inventoryGet', 'userGetInfo', 'heroGetAll', 'titanGetAll', 'pet_getAll',
                'battlePass_getInfo', 'battlePass_getSpecial');
            // A successful action can advance quests even without a direct quest reward.
            for (const sections of new Set(this.effects.values())) {
                if (sections.length) sections.push('questGetAll');
            }
        }

        isRead(name) {
            return Object.hasOwn(this.lambdaFunctions, name);
        }

        invalidate(names = Object.keys(this.lambdaFunctions)) {
            for (const name of names) {
                this.revisions.set(name, (this.revisions.get(name) ?? 0) + 1);
                this.remove('game', name);
                this.estimated.delete(name);
                invalidateUnitCollections(name);
            }
        }

        resetRewards() {
            this.invalidate(['titanArenaFarmDailyReward', 'clan_prestigeFarmAllRewards']);
        }

        rewardChecked(name) {
            if (!['titanArenaFarmDailyReward', 'clan_prestigeFarmAllRewards'].includes(name)) return false;
            this.checkDay();
            return this.memoryStorage.game?.[name] === true;
        }

        markReward(batch, name) {
            this.checkDay();
            if (this.memoryStorage.user?.dayUntil > Date.now() &&
                this.current(batch, name)) this.set('game', name, true);
        }

        observeDay(user) {
            const dayUntil = [user.nextDayTs, user.nextServerDayTs].map(value => Number(value) * 1000)
                .find(value => value > Date.now());
            if (dayUntil) this.set('user', 'dayUntil', dayUntil);
        }

        checkDay() {
            if (this.memoryStorage.user?.dayUntil <= Date.now()) {
                this.remove('user', 'dayUntil');
                this.resetRewards();
                this.invalidate();
            }
        }

        read(name, allowEstimate = false) {
            this.checkDay();
            if (!allowEstimate && this.estimated.has(name)) return;
            const game = this.memoryStorage.game;
            if (!game || !Object.hasOwn(game, name)) return;
            if (name === 'specialOffer_getAll' && Array.isArray(game[name]) && game[name].some(offer =>
                Number(offer?.endTime) > 0 && Number(offer.endTime) * 1000 <= Date.now())) {
                this.invalidate([name]);
                return;
            }
            return structuredClone(game[name]);
        }

        begin(calls) {
            this.checkDay();
            const lastChange = new Map();
            if (calls.some(call => ['titanArenaEndRaid', 'titanArenaEndBattle', 'titanArenaCompleteTier'].includes(call?.name)))
                this.invalidate(['titanArenaFarmDailyReward']);
            for (const [index, call] of calls.entries()) {
                if (this.isRead(call?.name)) continue;
                const sections = this.effects.get(call?.name) ?? Object.keys(this.lambdaFunctions);
                for (const name of sections) lastChange.set(name, index);
            }
            // Detach only affected sections. Nothing is published until the RPC succeeds.
            const before = new Map();
            for (const name of lastChange.keys()) {
                if (Object.hasOwn(this.memoryStorage.game ?? {}, name))
                    before.set(name, name === 'userGetInfo' ? structuredClone(this.memoryStorage.game[name]) : this.memoryStorage.game[name]);
            }
            const estimated = new Set(this.estimated);
            this.invalidate(lastChange.keys());
            const revisions = new Map(this.revisions);
            // A concurrent mutation may finish before this read returns.
            for (const name of this.pendingChanges.keys()) revisions.delete(name);
            for (const name of lastChange.keys())
                this.pendingChanges.set(name, (this.pendingChanges.get(name) ?? 0) + 1);
            return { calls, lastChange, revisions, before, estimated };
        }

        end(batch) {
            for (const name of batch.lastChange.keys()) {
                const remaining = this.pendingChanges.get(name) - 1;
                if (remaining) this.pendingChanges.set(name, remaining);
                else this.pendingChanges.delete(name);
            }
        }

        current(batch, name) {
            return !this.pendingChanges.has(name) && batch.revisions.get(name) === this.revisions.get(name);
        }

        restoreRejectedReward(batch, error) {
            if (batch.calls.length !== 1 || (error?.rpcErrorName ?? error?.name) !== 'NotAvailable') return;
            const [call] = batch.calls;
            if ((error.rpcMethod ?? error.call?.name) !== call.name) return;
            const description = error.rpcMethod ? error.message : error.description;
            if (call.name === 'artifactFragmentBuy' &&
                description?.startsWith(`Artifact #${Number(call.args?.artifactId)} purchase locked until `)) {
                this.publish(batch);
                return;
            }
            if (!['clan_prestigeFarmAllRewards', 'titanArenaFarmDailyReward'].includes(call.name)) return;
            this.publish(batch);
            if (call.name === 'titanArenaFarmDailyReward' ? description === 'titan arena daily reward' ||
                /^up-to-date titanArenaProgress for user #\d+$/.test(description) :
                description === 'Level reward not available') this.markReward(batch, call.name);
        }

        finish(batch, body, status) {
            this.end(batch);
            const { calls, lastChange } = batch;
            if (status !== 200) return;
            let data;
            try { data = typeof body === 'string' ? JSON.parse(body) : body; }
            catch { return; }
            if (data?.error) {
                this.restoreRejectedReward(batch, data.error);
                return;
            }
            if (!Array.isArray(data?.results)) return;
            // Replay affected sections in order. Publish independent reads directly.
            const results = new Map(data.results.map(item => [item?.ident, item]));
            this.applyChanges(batch, call => {
                const item = results.get(call.ident);
                return call.ident != null && !item?.error ? item?.result : null;
            });
            for (const call of calls) {
                if (call?.ident == null) continue;
                const item = results.get(call.ident);
                if (!item?.result || item.error || item.result.error || item.result.response?.error) continue;
                this.observeRewards(call.name, item.result);
                if (!this.isRead(call.name)) continue;
                if (!lastChange.has(call.name) &&
                    this.current(batch, call.name) && !Object.keys(call.args ?? {}).length) {
                    this.callFunction(call.name, item.result);
                    invalidateUnitCollections(call.name);
                } else if (call.name === 'userGetInfo' && item.result?.response?.id != null) {
                    if (!this.memoryStorage.user?.info) this.set('user', 'info', structuredClone(item.result.response));
                    if (String(this.memoryStorage.user.info.id) === String(item.result.response.id))
                        this.observeDay(item.result.response);
                    resolveUserStorage(item.result.response.id);
                }
            }
        }

        observeRewards(name, result) {
            if (!['offerGetAll', 'specialOffer_getAll'].includes(name) &&
                Array.isArray(result.specialOffers) && result.specialOffers.length)
                this.invalidate(['specialOffer_getAll']);
            if (this.rewards && !this.isRead(name) && this.effects.get(name)?.length !== 0) {
                const rewards = this.rewards(name, result.response);
                if (Number(rewards?.prestige) > 0) this.invalidate(['clan_prestigeFarmAllRewards']);
            }
        }

        unchangedResult(name, result) {
            // Only the observed empty outcomes preserve the mirrored sections.
            if (Object.keys(result).length !== 1) return false;
            const value = result.response;
            if (name === 'grandFarmCoins') return Array.isArray(value?.reward) && !value.reward.length;
            if (name === 'gacha_refill') return value === null;
            if (name === 'titanArenaCheckForgotten')
                return value?.result === false && Object.keys(value).length === 1;
            if (name === 'titanArenaGetChestReward') return Array.isArray(value) && !value.length;
            return value === null && ['missionGetReplace', 'heroesMerchantGet', 'newHeroNotification_get',
                'socialQuestPost', 'socialQuestGroupJoin'].includes(name);
        }

        applyChanges(batch, resultFor) {
            const { before, estimated, calls, lastChange } = batch;
            if (!lastChange.size) return;
            try {
                for (const call of calls) {
                    const name = call?.name;
                    const result = resultFor(call);
                    const ok = result && !result.error && Object.hasOwn(result, 'response') && !result.response?.error;
                    if (this.isRead(name)) {
                        if (ok && lastChange.has(name) && !Object.keys(call.args ?? {}).length &&
                            result.response && typeof result.response === 'object') {
                            before.set(name, structuredClone(result.response));
                            estimated.delete(name);
                        }
                        continue;
                    }
                    if (ok && name === 'titanArenaFarmDailyReward' && result.response &&
                        typeof result.response === 'object' && !Array.isArray(result.response) &&
                        Object.values(result.response).every(reward => Number.isFinite(Number(reward?.coin?.[18])) &&
                            Number(reward.coin[18]) >= 0)) this.markReward(batch, name);
                    if (ok && name === 'clan_prestigeFarmAllRewards' &&
                        (Array.isArray(result.response?.farmedPrestigeLevels) ||
                         Array.isArray(result.response?.farmedPrestigeLevelsPaid))) this.markReward(batch, name);
                    const affected = this.effects.get(name) ?? Object.keys(this.lambdaFunctions);
                    if (!affected.length || (ok && this.unchangedResult(name, result))) continue;
                    const updated = ok ? this.updateAction(name, call.args ?? {}, result.response, before, estimated) : [];
                    for (const key of affected) if (!updated.includes(key)) before.delete(key);
                }
                this.publish(batch);
            } catch (error) {
                console.error('MemoryStorage update failed', error);
            }
        }

        publish(batch) {
            const { before, estimated } = batch;
            for (const [key, value] of before) {
                if (!this.current(batch, key)) continue;
                if (estimated.has(key)) {
                    this.set('game', key, value);
                    this.estimated.add(key);
                } else if (key === 'userGetInfo') this.callFunction(key, { response: value });
                else this.set('game', key, value);
            }
        }

        updateAction(name, args, response, state, estimated) {
            if (name === 'dungeonStartBattle' && response?.attackers) return ['teamGetAll', 'teamGetFavor'];
            const updated = [];
            const user = state.get('userGetInfo');
            const inventory = state.get('inventoryGet');
            const positive = n => Number.isSafeInteger(n) && n > 0;
            const valid = n => Number.isSafeInteger(n) && n >= 0;
            const adjust = (object, key, delta) => {
                if (!object || !valid(object[key]) || !valid(object[key] + delta)) return false;
                object[key] += delta;
                return true;
            };
            if (name === 'heroUpgradeSkill' && response === null) {
                const hero = Object.values(state.get('heroGetAll') ?? {}).find(h => Number(h.id) === args.heroId);
                const skills = Object.keys(hero?.skills ?? {}).filter(id => Number(theGame.lib?.skill?.[id]?.tier) === args.skill);
                if (skills.length !== 1) return [];
                const [id] = skills;
                const level = hero.skills[id];
                if (!positive(args.skill) || args.skill > 4 || !valid(level) || !positive(hero.level) || level >= hero.level) return [];
                const points = user?.refillable?.find(entry => Number(entry.id) === 2);
                if (!adjust(points, 'amount', -1) || !adjust(user, 'gold', -MemoryStorage.skillPrice(level))) return [];
                hero.skills[id]++;
                estimated.add('heroGetAll');
                estimated.add('userGetInfo');
                return ['heroGetAll', 'userGetInfo'];
            }
            if (!this.rewards) return [];
            let rewards, cost = {}, count = 1, energy = 0;
            if (name === 'missionRaid') {
                const times = args.times;
                if (!positive(times) || !response) return [];
                const raids = Object.keys(response).filter(key => /^\d+$/.test(key));
                if (raids.length !== times || raids.some(key => String(Number(key)) !== key || Number(key) >= times)) return [];
                rewards = this.rewards(name, response);
                if (!rewards) return [];
                const definition = theGame.lib?.mission?.[args.id];
                const mode = definition?.normalMode;
                const stamina = Number(mode?.cost?.stamina ?? 0) + Number(mode?.tryCost?.stamina ?? 0);
                energy = positive(stamina) ? times * stamina : NaN;
                const mission = Object.values(state.get('missionGetAll') ?? {}).find(m => Number(m.id) === args.id);
                if (definition && mission?.stars === 3 && adjust(mission, 'attempts', times) && adjust(mission, 'wins', times) &&
                    (Number(definition.isHeroic) !== 1 || adjust(mission, 'triesSpent', times))) updated.push('missionGetAll');
            } else if (name === 'hallOfFameFarmTrophyReward') {
                rewards = this.rewards(name, response);
                if (!rewards || !Object.keys(rewards).length) return [];
                const trophy = state.get('hallOfFameGetTrophies')?.[args.trophyId];
                if (trophy && ['champion', 'clan', 'server'].includes(args.rewardType)) {
                    trophy[args.rewardType + 'RewardFarmed'] = true;
                    updated.push('hallOfFameGetTrophies');
                }
                if (Object.keys(rewards).some(key => !/^(gold|starmoney|coin:\d+)$/.test(key))) return updated;
            } else if (['grandFarmCoins', 'gacha_refill', 'titanArenaFarmDailyReward'].includes(name)) {
                rewards = this.rewards(name, response);
                if (!rewards || !Object.keys(rewards).length ||
                    !Object.keys(rewards).every(key => /^coin:\d+$/.test(key))) return [];
            } else if (name === 'mailFarm') {
                const mail = state.get('mailGetAll');
                const ids = args.letterIds;
                if (!Array.isArray(ids) || !ids.length || !response || Array.isArray(response) ||
                    Object.keys(response).length !== ids.length || !ids.every(id => Object.hasOwn(response, id))) return [];
                rewards = this.rewards(name, response);
                if (!rewards) return [];
                if (Array.isArray(mail?.letters)) {
                    const remaining = mail.letters.filter(letter => !Object.hasOwn(response, letter.id));
                    if (mail.letters.length - remaining.length === ids.length) {
                        mail.letters = remaining;
                        updated.push('mailGetAll');
                    }
                }
            } else if (name === 'expeditionFarm') {
                rewards = this.rewards(name, response);
            } else if (name === 'shopBuy') {
                count = args.amount ?? 1;
                cost = args.cost;
                rewards = this.rewards(name, response);
            } else if (['inventoryExchangeStones', 'inventoryExchangeTitanStones', 'titanSkinUpgrade'].includes(name)) {
                cost = response?.cost;
                rewards = this.rewards(name, response);
            } else if (name === 'artifactChestOpen' && args.free === true) {
                cost = { consumable: { 45: args.amount } };
                rewards = this.rewards(name, response);
            } else if (name === 'titanUseSummonCircle' && args.circleId === 1 && args.paid === false) {
                cost = { coin: { 13: args.amount } };
                rewards = this.rewards(name, response);
            } else if (name === 'consumableUseTitanXp' || name === 'consumableUseHeroXp' || name === 'consumableUsePetXp') {
                const gain = name === 'consumableUseTitanXp' ? response?.titanXp?.[args.titanId]
                    : name === 'consumableUseHeroXp' ? response?.heroXp?.[args.heroId] : response?.petXp?.[args.petId];
                if (!positive(gain) || !positive(args.libId)) return [];
                cost = { consumable: { [args.libId]: args.amount } };
                rewards = {};
            } else if (name === 'artifactFragmentBuy') {
                count = args.amount;
                cost = theGame.lib?.artifact?.id?.[args.artifactId]?.fragmentBuyCost;
                if (!positive(args.artifactId) || response?.fragmentArtifact?.[args.artifactId] !== count) return [];
                rewards = { [`fragmentArtifact:${args.artifactId}`]: count };
            } else return [];
            if (!rewards || !positive(count) || !cost || typeof cost !== 'object' ||
                (!['missionRaid', 'mailFarm', 'expeditionFarm', 'grandFarmCoins', 'gacha_refill',
                    'titanArenaFarmDailyReward', 'hallOfFameFarmTrophyReward'].includes(name) && !Object.keys(cost).length)) return updated;
            const changes = new Map(Object.entries(rewards));
            if (name === 'shopBuy' && !changes.size) return updated;
            if (!Object.keys(rewards).some(key => key === 'battlePassExp' || key.startsWith('battlePassExp:')))
                updated.push('battlePass_getInfo', 'battlePass_getSpecial');
            for (const [type, entries] of Object.entries(cost)) {
                if (type === 'gold' && valid(entries)) changes.set(type, (changes.get(type) ?? 0) - count * entries);
                else if (entries && typeof entries === 'object' && !Array.isArray(entries)) {
                    for (const [id, amount] of Object.entries(entries)) {
                        if (!positive(amount)) return updated;
                        const key = `${type}:${id}`;
                        changes.set(key, (changes.get(key) ?? 0) - count * amount);
                    }
                } else return updated;
            }
            let inventoryKnown = Boolean(inventory);
            for (const [key, delta] of changes) {
                if (key === 'gold' || key === 'starmoney' && name === 'hallOfFameFarmTrophyReward') continue;
                if (key.startsWith('battlePassExp:')) continue;
                const [type, id, extra] = key.split(':');
                if (extra !== undefined || !/^\d+$/.test(id) || !Object.hasOwn(inventory ?? {}, type)) return updated;
                const items = inventory[type];
                if (!items || typeof items !== 'object' || Array.isArray(items)) return updated;
                const next = Number(items[id] ?? 0) + delta;
                if (!valid(next)) inventoryKnown = false;
                else if (next) items[id] = next;
                else delete items[id];
            }
            if (inventoryKnown && changes.size) updated.push('inventoryGet');
            if (user && valid(energy) && adjust(user, 'gold', changes.get('gold') ?? 0) &&
                (!changes.has('starmoney') || adjust(user, 'starmoney', changes.get('starmoney'))) &&
                (energy === 0 || adjust(user.refillable?.find(entry => Number(entry.id) === 1), 'amount', -energy)))
                updated.push('userGetInfo');
            return updated;
        }

        static skillPrice(level) {
            return Math.ceil(573 * level ** 0.9 + level ** 2.379);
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

    //#region Shared game responses and account ID
    let resolveUserStorage;
    const userStorageReady = new Promise(resolve => { resolveUserStorage = resolve; });
    memoryStorage.setFunction('specialOffer_getAll', result => {
        if (Array.isArray(result?.response))
            memoryStorage.set('game', 'specialOffer_getAll', structuredClone(result.response));
    });
    for (const name of ['inventoryGet', 'missionGetAll', 'shopGetAll', 'heroGetAll', 'titanGetAll', 'pet_getAll',
        'teamGetAll', 'teamGetFavor', 'roleAscension_getAll', 'mailGetAll', 'questGetAll',
        'battlePass_getInfo', 'battlePass_getSpecial', 'hallOfFameGetTrophies']) {
        memoryStorage.setFunction(name, result => {
            const value = result?.response;
            if (!value || typeof value !== 'object') return;
            memoryStorage.estimated.delete(name);
            memoryStorage.set('game', name, structuredClone(value));
        });
    }
    memoryStorage.setFunction('userGetInfo', result => {
        const user = result?.response;
        if (user?.id == null) return;
        if (memoryStorage.memoryStorage.user?.info?.id != null &&
            String(memoryStorage.memoryStorage.user.info.id) !== String(user.id)) {
            memoryStorage.resetRewards();
            memoryStorage.remove('user', 'dayUntil');
            memoryStorage.invalidate();
        }
        memoryStorage.estimated.delete('userGetInfo');
        memoryStorage.set('user', 'info', structuredClone(user));
        memoryStorage.observeDay(user);
        memoryStorage.set('game', 'userGetInfo', memoryStorage.memoryStorage.user.info);
        resolveUserStorage(user.id);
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
        static readSettings(userId) {
            let value;
            try { value = JSON.parse(localStorage.getItem(`${manifest.name}:${userId ?? 'default'}:settings`)); } catch { value = null; }
            return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
        }

        static clearCaptures(name) {
            const prefix = `${name}:`;
            const suffix = ':requestCapture';
            const keys = [];
            for (let index = 0; index < localStorage.length; index++) {
                const key = localStorage.key(index);
                if (key?.startsWith(prefix) && key.endsWith(suffix)) keys.push(key);
            }
            for (const key of keys) localStorage.removeItem(key);
        }

        constructor(userId, scriptRegistry) {
            this.prefix = `${manifest.name}:${userId ?? 'default'}:`;
            this.scriptRegistry = scriptRegistry;
            this.treeScripts = { startTree: new Set(), autoTree: new Set() };
            this.dirty = new Set();
            this.pendingWrite = false;
            for (const name of ['settings', 'scriptTree', 'startTree', 'autoTree', 'restartTree']) {
                let value;
                if (name === 'settings') value = UserStorage.readSettings(userId);
                else try { value = JSON.parse(localStorage.getItem(this.prefix + name)); } catch { value = null; }
                const initialize = name === 'settings'
                    ? !value || typeof value !== 'object' || Array.isArray(value)
                    : !Array.isArray(value);
                if (initialize) value = name === 'settings' ? {} : [];
                let changed = false;
                if (name === 'restartTree' && value.some(node => Array.isArray(node?.children))) {
                    const flat = [];
                    const byScript = new Map();
                    const flatten = (nodes, enabled = true) => nodes.forEach(node => {
                        if (Array.isArray(node?.children)) {
                            flatten(node.children, enabled && node.restartSelected === true);
                        } else if (typeof node?.scriptName === 'string' && scriptRegistry.has(node.scriptName)) {
                            const selected = enabled && node.restartSelected === true;
                            const existing = byScript.get(node.scriptName);
                            if (existing) existing.restartSelected ||= selected;
                            else {
                                const entry = { scriptName: node.scriptName, restartSelected: selected };
                                flat.push(entry);
                                byScript.set(node.scriptName, entry);
                            }
                        }
                    });
                    flatten(value);
                    value = flat;
                    changed = true;
                }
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
                            } else {
                                if (typeof node?.scriptName !== 'string' || !scriptRegistry.has(node.scriptName)) {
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
                    if (name === 'scriptTree' || name === 'restartTree') {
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
            for (const name of ['scriptTree', 'startTree', 'autoTree', 'restartTree']) {
                this.trees[name] = new InterfaceTree(() => this[name], scriptRegistry, {
                    scriptNames: this.treeScripts[name] ?? null,
                    preserveScripts: name === 'scriptTree',
                    updateFolderIds: name !== 'scriptTree',
                    onFolderIdChange: folder => {
                        const oldId = folder.id;
                        const wasOpen = treeOpen.delete(`${name}:${oldId}`);
                        folder.id = crypto.randomUUID();
                        if (name === 'autoTree') {
                            let settings;
                            try { settings = JSON.parse(this.get('autopilotSettings') || '{}'); } catch { settings = null; }
                            if (settings?.intervals && Object.hasOwn(settings.intervals, oldId)) {
                                settings.intervals[folder.id] = settings.intervals[oldId];
                                delete settings.intervals[oldId];
                                this.set('autopilotSettings', JSON.stringify(settings));
                            }
                            if (Object.hasOwn(autopilotDraft.intervals, oldId)) {
                                autopilotDraft.intervals[folder.id] = autopilotDraft.intervals[oldId];
                                delete autopilotDraft.intervals[oldId];
                            }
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
            const write = () => {
                this.pendingWrite = false;
                try { this.flush(); } catch (error) { console.error('Unable to save account data:', error); }
            };
            if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(write);
            else window.setTimeout(write, 0);
        }
        flush() {
            for (const name of this.dirty) {
                try { localStorage.setItem(this.prefix + name, JSON.stringify(this[name])); }
                catch (error) {
                    if (name === 'requestCapture' && error?.name === 'QuotaExceededError') {
                        console.error('Request capture storage is full:', error);
                        return false;
                    }
                    if (error?.name !== 'QuotaExceededError' || !this.onQuotaExceeded) throw error;
                    this.onQuotaExceeded();
                    return false;
                }
                this.dirty.delete(name);
            }
            return true;
        }
        settingsGet(key) {
            return this.settings[key];
        }
        settingSet(key, value) {
            this.settings[key] = value;
        }
        openRequestCapture() {
            const name = 'requestCapture';
            if (!Object.hasOwn(this, name)) {
                const raw = this.get(name);
                const entries = raw === null ? [] : JSON.parse(raw);
                if (!Array.isArray(entries)) throw new TypeError('Invalid request capture');
                this[name] = this.observe(name, entries);
            }
            return this[name];
        }
        openExecutionLog(day) {
            if (!Number.isSafeInteger(day)) throw new TypeError('Invalid game day');
            const name = `executionLog:${day}`;
            if (!Object.hasOwn(this, name)) {
                const raw = this.get(name);
                const entries = raw === null ? [] : JSON.parse(raw);
                if (!Array.isArray(entries)) throw new TypeError('Invalid execution log');
                this[name] = this.observe(name, entries);
            }
            return this[name];
        }
        executionLogDays() {
            const prefix = `${this.prefix}executionLog:`;
            const days = new Set();
            for (let index = 0; index < localStorage.length; index++) {
                const key = localStorage.key(index);
                if (!key?.startsWith(prefix)) continue;
                const suffix = key.slice(prefix.length);
                if (/^\d+$/.test(suffix) && Number.isSafeInteger(Number(suffix))) days.add(Number(suffix));
            }
            for (const key of this.dirty) {
                const match = /^executionLog:(\d+)$/.exec(key);
                if (match && Number.isSafeInteger(Number(match[1]))) days.add(Number(match[1]));
            }
            return [...days].sort((a, b) => a - b);
        }
        removeExecutionLog(day) {
            if (!Number.isSafeInteger(day)) throw new TypeError('Invalid game day');
            const name = `executionLog:${day}`;
            this.remove(name);
            this.dirty.delete(name);
            delete this[name];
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
    // Replay the recorded boss battle locally with the currently loaded game classes.
    Object.defineProperty(window, 'interfaceBossBattleTest', {
        configurable: true,
        value: async () => {
            const response = await fetch(`${Loader.resourceBaseUrl}classes/boss-battle-test.json`);
            if (!response.ok) throw new Error('Cannot load boss battle test data');
            const { battle, expected } = await response.json();
            const Calculator = await Loader.loadClass('InterfaceBattleCalculator');
            const actual = await new Calculator(theGame).calculate(battle, 'get_boss');
            const comparison = { expected, actual };
            console.info('[Interface] Boss battle test', comparison);
            return comparison;
        }
    });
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
        value: async (tableNames = []) => {
            if (!theGame.lib || !gameApi.headers) throw new Error('Game data is not ready; wait for the game to load.');
            const library = theGame.lib;
            return {
                pets: await gameApi.call('pet_getAll'),
                petLibrary: library.pet,
                libraryKeys: Object.keys(library),
                requestedTables: Object.fromEntries(tableNames.filter(name => Object.hasOwn(library, name)).map(name => [name, library[name]])),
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
    UserStorage.clearCaptures(manifest.name);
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

    const InterfaceRestart = await Loader.loadClass('InterfaceRestart');
    const InterfaceExecutionLog = await Loader.loadClass('InterfaceExecutionLog');
    memoryStorage.rewards = InterfaceExecutionLog.rewards;

    class InterfaceScript {
        static registry = new Map();

        static register(scriptName, scriptParameter, scriptFunction, logScope) {
            this.registry.set(scriptName, new InterfaceScript(scriptName, scriptParameter, scriptFunction, logScope));
            InterfaceRestart.register(scriptName);
        }

        static getScript(name) {
            return this.registry.get(name);
        }

        constructor(name, parameter, lambda, logScope) {
            this.name = name;
            this.parameter = parameter;
            this.lambda = lambda;
            this.logScope = logScope;
        }

        async run(ownParameters = {}) {
            const recorder = ownParameters.executionLogRecorder;
            this.logScope.recorder = recorder;
            const parameters = { ...this.parameter, ...ownParameters };
            if (this.name === 'HERO_UPGRADE') {
                for (const [name, old] of [['buySoulsMode', 'buyHeroSouls'], ['farmSoulsMode', 'farmSouls']])
                    if (ownParameters[name] == null && typeof ownParameters[old] === 'boolean')
                        parameters[name] = ownParameters[old] ? 'evolution' : 'none';
            }
            for (const [name, example] of Object.entries(this.parameter)) {
                if (parameters[name] != null) continue;
                if (typeof example === 'number') parameters[name] = 0;
                else if (typeof example === 'string') parameters[name] = '';
                else if (typeof example === 'boolean') parameters[name] = false;
                else if (Array.isArray(example)) parameters[name] = [];
                else if (example && typeof example === 'object') parameters[name] = {};
            }
            try { return await this.lambda({ ...parameters, changed: () => changes.add(this.name) }); }
            finally { if (this.logScope.recorder === recorder) this.logScope.recorder = null; }
        }
    }

    const unitCollections = new (await Loader.loadClass('InterfaceUnitCollections'))();
    const { heroes: interfaceHeroes, titans: interfaceTitans, pets: interfacePets } = unitCollections;
    const unitStates = {
        hero: { method: 'heroGetAll', collection: interfaceHeroes, revision: 0, loaded: -1 },
        titan: { method: 'titanGetAll', collection: interfaceTitans, revision: 0, loaded: -1 },
        pet: { method: 'pet_getAll', collection: interfacePets, revision: 0, loaded: -1 }
    };
    invalidateUnitCollections = name => {
        for (const state of Object.values(unitStates))
            if (state.method === name) state.revision++;
    };
    async function getUnitData(kind) {
        memoryStorage.checkDay();
        const state = unitStates[kind];
        if (!state) throw new TypeError('Invalid unit kind');
        if (state.loaded !== state.revision) {
            if (!state.pending) {
                const revision = state.revision;
                state.pending = state.collection.refresh({ api: gameApi, assets: gameAssets })
                    .then(() => {
                        if (!memoryStorage.estimated.has(state.method) &&
                            Object.hasOwn(memoryStorage.memoryStorage.game ?? {}, state.method)) state.loaded = revision;
                    })
                    .finally(() => { state.pending = null; });
            }
            await state.pending;
        }
        return Object.fromEntries(Object.values(state.collection).map(unit => [unit.id, unit.properties]));
    }

    const InterfaceInventoryBoxes = await Loader.loadClass('InterfaceInventoryBoxes');
    for (const name of await Loader.loadList('scripts')) {
        const { source, parameters } = await Loader.loadScript(name);
        const logScope = { recorder: null };
        const scopedApi = InterfaceExecutionLog.scopedApi(gameApi, () => logScope.recorder);
        const lambda = eval(`(gameApi => (${source}))`)(scopedApi);
        InterfaceScript.register(name, parameters, lambda, logScope);
    }
    //#endregion

    //#region Read account storage and reconcile trees
    const userStorage = new UserStorage(await userStorageReady, InterfaceScript.registry); // Await the real login and user info retrieval to ensure userStorage is ready for use
    ajax.hideDonationOffers = userStorage.settingsGet('hideDonationOffers') === true;
    const InterfaceUnitPalette = await Loader.loadClass('InterfaceUnitPalette');
    InterfaceUnitPalette.storage = userStorage;
    const RequestCapture = await Loader.loadClass('InterfaceRequestCapture');
    const requestCapture = new RequestCapture(userStorage);
    const archiveRequestCapture = async () => {
        const filename = `requests-${new Date().toISOString().replace(/[:.]/g, '-')}.txt`;
        try {
            return await requestCapture.archive(async content =>
                (await bridge.saveExecutionLog(filename, content))?.completed === true);
        } catch (error) {
            console.error('Unable to archive request capture:', error);
            return false;
        }
    };
    await archiveRequestCapture();
    ajax.capture = requestCapture;
    for (const [key, fallback] of [['rebootCountdown', 10], ['sessionReloadHours', 4]]) {
        if (userStorage.settingsGet(key) == null)
            userStorage.settingSet(key, fallback);
    }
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

        finish(id) {
            const entry = this.entries.get(id);
            if (!entry) return;
            entry.pending = false;
            this.schedule(entry);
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

    //#region Event handlers
    let autopilotDraft = { enabled: false, idleMinutes: 5, intervals: {} };
    let currentLog, messageLog;
    const executionLog = new InterfaceExecutionLog(userStorage, {
        getUser: () => memoryStorage.memoryStorage.user?.info,
        refreshUser: () => {
            memoryStorage.remove('game', 'userGetInfo');
            return gameApi.call('userGetInfo');
        }
    });

    const logLabels = () => ({ day: I18N('EXECUTION_LOG_GAME_DAY'), first: I18N('EXECUTION_LOG_FIRST_ACTION'),
        last: I18N('EXECUTION_LOG_LAST_ACTION'), count: I18N('EXECUTION_LOG_COUNT'), accumulated: I18N('EXECUTION_LOG_ACCUMULATED') });
    const logText = day => executionLog.text(day, {
        labels: logLabels(), formatTime: value => {
            const date = new Date(value);
            const pad = (number, width = 2) => String(number).padStart(width, '0');
            return `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())}-${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
        },
        formatWho: value => value, formatScript: value => I18N(`NAV_${value}`)
    });
    const logFilename = day => {
        const nickname = String(memoryStorage.memoryStorage.user?.info?.name || memoryStorage.memoryStorage.user?.info?.id || 'account')
            .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim() || 'account';
        return `${nickname}-executionLog-${day}.txt`;
    };
    let quotaSave = null;
    userStorage.onQuotaExceeded = () => {
        if (!userStorage.settingsGet('executionLogAutoExport') || quotaSave) return;
        quotaSave = (async () => {
            while (true) {
                const archived = await executionLog.archiveOldest(async (day, content) =>
                    (await bridge.saveExecutionLog(logFilename(day), content)).completed === true, logText);
                if (!archived) throw new Error('Unable to archive the oldest execution log');
                if (userStorage.flush()) return;
            }
        })().catch(error => { console.error('Unable to archive execution log:', error); return false; })
            .finally(() => { quotaSave = null; });
    };

    async function logBlockStart(block, version = null) {
        try { return await executionLog.beginBlock(block, Date.now(), version); }
        catch (error) { console.error('Unable to start execution log block:', error); return null; }
    }

    function logRestart(reason, block) {
        const labels = { timer: 'RESTART_REASON_TIMER', manual: 'RESTART_REASON_MANUAL', changes: 'RESTART_REASON_CHANGES', gameModal: 'RESTART_REASON_GAME_MODAL' };
        const info = memoryStorage.memoryStorage.user?.info;
        const day = [info?.nextDayTs, info?.nextServerDayTs].map(value => executionLog.dayKey(value)).find(value => value !== null);
        if (day === undefined) { console.error('Unable to record restart: game day boundary unavailable'); return; }
        executionLog.begin(day, `${I18N('NAV_RESTART')}: ${I18N(labels[reason])}${block ? `: ${I18N(block)}` : ''}`);
    }

    function updateLogButtons() {
        const empty = !userStorage.executionLogDays().length;
        document.getElementById('interfaceLogSave').disabled = empty;
        document.getElementById('interfaceLogClear').disabled = empty;
    }

    function onLogClear() { for (const day of userStorage.executionLogDays()) executionLog.remove(day); updateLogButtons(); }

    function onRequestCaptureSave() {
        const blob = new Blob([requestCapture.export()], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `requests-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function onRequestCaptureClear() { requestCapture.clear(); }

    function onLogSave() {
        const blob = new Blob(['\uFEFF', userStorage.executionLogDays().map(logText).join('\n\n')], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        const nickname = String(memoryStorage.memoryStorage.user?.info?.name || memoryStorage.memoryStorage.user?.info?.id || 'account')
            .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim() || 'account';
        link.href = url;
        link.download = `${nickname}-${new Date().toISOString().replace(/[:.]/g, '-')}.txt`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function onLanguageChange(event) {
        const language = event.currentTarget.value;
        userStorage.settingSet('language', language);
        userStorage.flush();
        location.reload();
    }

    function onRestartRun() {
        InterfaceRestart.reset('manual');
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
            form.elements.hideDonationOffers.checked = userStorage.settingsGet('hideDonationOffers') === true;
            form.elements.messageTTL.value = userStorage.settingsGet('messageTTL') ?? 0;
            form.elements.messageLimit.value = userStorage.settingsGet('messageLimit') ?? 20;
            form.elements.executionLogAutoExport.checked = userStorage.settingsGet('executionLogAutoExport') === true;
        } else if (section.id === 'restartSection') {
            const form = section.querySelector('form');
            form.elements.rebootCountdown.value = userStorage.settingsGet('rebootCountdown');
            form.elements.sessionReloadHours.value = userStorage.settingsGet('sessionReloadHours');
            form.elements.restartOnGameModal.checked = userStorage.settingsGet('restartOnGameModal') === true;
            restartPageSelected = new Set();
            const collect = nodes => nodes.forEach(node => {
                if (node.restartSelected) restartPageSelected.add(restartNodeKey(node));
                if (Array.isArray(node.children)) collect(node.children);
            });
            collect(userStorage.restartTree);
            document.getElementById('restartPageTree').refresh();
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
        ajax.hideDonationOffers = form.elements.hideDonationOffers.checked;
        userStorage.settingSet('hideDonationOffers', ajax.hideDonationOffers);
        userStorage.settingSet('messageTTL', ttl);
        userStorage.settingSet('messageLimit', limit);
        userStorage.settingSet('executionLogAutoExport', form.elements.executionLogAutoExport.checked);
        userStorage.settingSet('requestCaptureEnabled', form.elements.requestCaptureEnabled.checked);
        userStorage.settingSet('requestCaptureMethods', form.elements.requestCaptureMethods.value.trim());
        messageLog.setTTL(ttl);
        currentLog.setLimit(limit);
        userStorage.flush();
        onPanelClose(event);
    }

    let restartPageSelected = new Set();
    function sortedRestartScripts() {
        return [...userStorage.restartTree].sort((a, b) =>
            I18N(`NAV_${a.scriptName}`).localeCompare(I18N(`NAV_${b.scriptName}`), i18n.language));
    }
    function onRestartPageChange(event) {
        const scrollArea = event.currentTarget.closest('.interface-scroll-area');
        const scrollTop = scrollArea.scrollTop;
        const key = event.currentTarget.value;
        if (event.currentTarget.checked) {
            restartPageSelected.add(key);
            const find = nodes => {
                for (const node of nodes) {
                    if (restartNodeKey(node) === key && Array.isArray(node.children)) {
                        const select = children => children.forEach(child => {
                            restartPageSelected.add(restartNodeKey(child));
                            if (Array.isArray(child.children)) select(child.children);
                        });
                        select(node.children);
                        return true;
                    }
                    if (Array.isArray(node.children) && find(node.children)) return true;
                }
                return false;
            };
            find(userStorage.restartTree);
        } else restartPageSelected.delete(key);
        const save = nodes => nodes.forEach(node => {
            node.restartSelected = restartPageSelected.has(restartNodeKey(node));
            if (Array.isArray(node.children)) save(node.children);
        });
        save(userStorage.restartTree);
        userStorage.flush();
        document.getElementById('restartPageTree').refresh();
        scrollArea.scrollTop = scrollTop;
    }
    function onRestartSettingChange(event) {
        const input = event.currentTarget;
        if (input.type === 'checkbox') {
            userStorage.settingSet(input.name, input.checked);
            userStorage.flush();
            if (input.name === 'restartOnGameModal') InterfaceRestart.updateGameModalObserver();
            return;
        }
        const value = Number(input.value);
        if (input.value === '' || !Number.isInteger(value) || value < Number(input.min) ||
            (input.max !== '' && value > Number(input.max))) return;
        userStorage.settingSet(input.name, value);
        userStorage.flush();
        if (input.name === 'sessionReloadHours') InterfaceRestart.schedule();
    }
    function restartSelection() {
        const selected = new Set();
        const collect = nodes => nodes.forEach(node => {
            if (node.restartSelected) selected.add(restartNodeKey(node));
            if (Array.isArray(node.children)) collect(node.children);
        });
        collect(userStorage.restartTree);
        return selected;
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
        userStorage.treeRemove(item.tree, item.path);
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

    let treeDrag = null, treeDropPreview = null, treeDropMarker = null;
    function clearTreeDropPreview() {
        treeDropMarker?.remove();
        treeDropMarker = null;
        document.querySelector('.interface-tree-drop-inside')?.classList.remove('interface-tree-drop-inside');
        treeDropPreview = null;
    }

    function onTreeDragStart(event) {
        if (event.target.closest('button, input, select, a')) { event.preventDefault(); return; }
        const item = treeItem(event.currentTarget);
        if (!item) return;
        treeDrag = { tree: item.tree, id: item.node.scriptName || item.node.id };
        event.stopPropagation();
        event.dataTransfer.setData('text/plain', JSON.stringify(treeDrag));
        event.dataTransfer.effectAllowed = 'move';
    }

    function onTreeDragOver(event) {
        if (!treeDrag || treeForSection(event.currentTarget) !== treeDrag.tree) return;
        event.preventDefault();
        event.stopPropagation();
        if (treeDropMarker) {
            const box = treeDropMarker.getBoundingClientRect();
            if (event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom) return;
        }
        const source = treePath(treeDrag.tree, treeDrag.id);
        if (!source) { clearTreeDropPreview(); return; }
        const target = event.currentTarget.tagName === 'LI' ? treeItem(event.currentTarget) : null;
        let parent = [], index, mode = 'end';
        if (target) {
            const name = event.currentTarget.querySelector(':scope > div > .interface-script-name');
            const controls = event.currentTarget.querySelector(':scope > div > .interface-script-actions');
            const box = event.currentTarget.getBoundingClientRect();
            const bottom = Math.max(name?.getBoundingClientRect().bottom ?? box.top, controls?.getBoundingClientRect().bottom ?? box.top);
            const relative = (event.clientY - box.top) / Math.max(bottom - box.top, 1);
            if (Array.isArray(target.node.children) && relative > 0.15 && relative < 0.85) {
                parent = target.path;
                mode = 'inside';
            } else {
                parent = target.path.slice(0, -1);
                mode = relative >= 0.5 ? 'after' : 'before';
                index = target.path[target.path.length - 1] + (mode === 'after' ? 1 : 0);
            }
        } else if (event.currentTarget.matches('ul.interface-tree-children')) {
            const folder = treeItem(event.currentTarget);
            if (!folder || !Array.isArray(folder.node.children)) { clearTreeDropPreview(); return; }
            parent = folder.path;
        }
        if (parent.length >= source.length && source.every((part, i) => parent[i] === part)) {
            clearTreeDropPreview();
            return;
        }
        const host = event.currentTarget;
        if (treeDropPreview?.host === host && treeDropPreview.mode === mode) return;
        clearTreeDropPreview();
        treeDropPreview = { host, mode, parent, index };
        if (mode === 'inside') {
            host.classList.add('interface-tree-drop-inside');
            treeDropMarker = document.createElement('div');
            treeDropMarker.className = 'interface-tree-inside-marker';
            host.firstElementChild.append(treeDropMarker);
        } else {
            treeDropMarker = document.createElement('li');
            treeDropMarker.className = 'interface-tree-drop-marker';
            if (mode === 'before') host.before(treeDropMarker);
            else if (mode === 'after') host.after(treeDropMarker);
            else host.append(treeDropMarker);
        }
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
        const preview = treeDropPreview;
        clearTreeDropPreview();
        if (!preview) return;
        const { parent, index } = preview;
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
        'DAILY_QUESTS', 'BUY_OUTLAND', 'SEERGAME', 'CLAN_STAT',
        'CHANGE_MAP', 'OASLO_TOOL', 'ARCHDEMON', 'FURNACE_OF_SOULS', 'PUMPKINS', 'TIDY_INVENTORY'
    ]);

    let activeManualScript = null;

    async function runManualNodes(nodes, token, context, tree = 'scriptTree') {
        let succeeded = true;
        for (const node of nodes) {
            if (token.stopped) return false;
            if (Array.isArray(node.children)) {
                if (node.enabled !== false && !await runManualNodes(node.children, token, context, tree)) succeeded = false;
                continue;
            }
            if (!node.scriptName || (tree === 'scriptTree' ? node.params?.enabled !== true : node.enabled === false)) continue;
            if (!await runManualNode(node, token, context, tree)) succeeded = false;
        }
        return succeeded && !token.stopped;
    }

    async function runManualNode(node, token, context, tree = 'scriptTree') {
        const section = node.scriptName;
        const scriptName = I18N(`NAV_${section}`);
        const messageId = messageLog.write(scriptName, { pending: true });
        currentLog.write(`${scriptName} — ${I18N('SCRIPT_RUNNING')}`, { id: section });
        const captureScope = requestCapture.beginScript(section);
        let reportedFailure = false;
        const disableScript = () => {
            for (const name of ['scriptTree', 'startTree', 'autoTree']) {
                const path = treePath(name, section);
                if (!path) continue;
                if (name === 'scriptTree') userStorage.scriptSet(section, 'enabled', false);
                else {
                    userStorage.treeGet(name, path).enabled = false;
                    userStorage.treeChangeFolders(name, path.slice(0, -1));
                }
                refreshTree(name);
            }
            userStorage.flush();
        };
        const executionLogRecorder = token.logContext ? executionLog.rewardRecorder(token.logContext, section) : null;
        const actionReports = {
            UPGRADE_PET: 'SCRIPT_COSMETIC_UPGRADED',
            UPGRADE_TITAN: 'SCRIPT_COSMETIC_UPGRADED',
            ENERGY_BOTTLES: 'SCRIPT_RESOURCE_OPENED',
            EPIC_BRAWL: 'SCRIPT_RESOURCE_OPENED',
            ADVENTURE_RAID: 'SCRIPT_ADVENTURE_RAID_DONE',
            REWARDS: 'SCRIPT_GUILD_GIFTS_SENT'
        };
        const eventReports = {
            BOSS: ['SCRIPT_BOSS_WON', 'SCRIPT_BOSS_RAIDED'],
            EXPEDITIONS: ['SCRIPT_EXPEDITION_SENT'],
            REWARDS: ['SCRIPT_SHOWCASE_COLLECTED', 'SCRIPT_FREE_GIFT_COLLECTED',
                'SCRIPT_NEW_YEAR_GIFT_OPENED', 'SCRIPT_POWER_TOURNAMENT_COLLECTED'],
            TOWER: ['SCRIPT_TOWER_FAST_COLLECTED']
        };
        let previousActions = 0;
        let previousProgress = 0;
        let showedProgress = false;
        const asgardLines = [];
        let asgardStatus = '';
        let asgardCancelled = 0;
        let pendingLog = Promise.resolve();
        const report = (key, value, options = {}) => {
            if (key === 'SCRIPT_NOTHING_TO_COLLECT') return;
            if (executionLogRecorder && section === 'TITAN_ARENA' && [
                'SCRIPT_TITAN_ARENA_NO_WIN'
            ].includes(key)) {
                const response = { code: key, message: I18N(key), ...(value === undefined ? {} : { value }) };
                pendingLog = pendingLog.then(() => executionLogRecorder(null, { method: 'status', response }))
                    .catch(error => console.error('Execution log could not record status:', error));
            }
            if (executionLogRecorder && options.error) {
                const error = options.error;
                const response = {
                    name: String(error?.name ?? 'Error'),
                    message: String(error?.message ?? error),
                    source: String(value ?? ''),
                    ...(error?.rpcMethod ? { rpcMethod: String(error.rpcMethod) } : {}),
                    ...(error?.rpcErrorName ? { rpcErrorName: String(error.rpcErrorName) } : {}),
                    ...(error?.rpcResponse != null ? { rpcResponse: error.rpcResponse } : {})
                };
                pendingLog = pendingLog.then(() => executionLogRecorder(null, { method: 'error', response }))
                    .catch(error => console.error('Execution log could not record error:', error));
            }
            if (options.error) {
                if (['REWARDS', 'TITAN_ARENA'].includes(section) && options.rewardSource) {
                    const flag = options.rewardFlag;
                    const defaults = InterfaceScript.getScript(section).parameter;
                    if (Object.hasOwn(defaults, flag) && typeof defaults[flag] === 'boolean' && treePath(tree, section)) {
                        userStorage.treeSetParam(tree, section, flag, false);
                        userStorage.flush();
                        if (scriptSettings.tree === tree && scriptSettings.name === section) {
                            const entry = scriptSettings.entries.find(item => item.name === flag);
                            if (entry) entry.value = false;
                            const input = document.querySelector('#scriptSettings form')?.elements.namedItem(flag);
                            if (input) input.checked = false;
                        }
                        refreshTree(tree);
                    }
                } else reportedFailure = true;
                requestCapture.failScript(captureScope, options.error);
            }
            let amount = 0;
            if (options.progressOnly) {
                // Intermediate UI updates do not add actions to the execution log.
            } else if (actionReports[section] === key && Number.isSafeInteger(value) && value > previousActions) {
                amount = value - previousActions;
                previousActions = value;
            } else if (eventReports[section]?.includes(key)) amount = 1;
            else if ((section === 'REWARDS' && key === 'SCRIPT_COMMUNITY_GIFTS_COLLECTED') ||
                (section === 'ITEM_EXCHANGE' && key === 'SCRIPT_EXCHANGE_PROGRESS')) {
                const match = /^(\d+)\/(\d+)$/.exec(String(value));
                const progress = match ? Number(match[1]) : 0;
                if (Number.isSafeInteger(progress) && progress > previousProgress) {
                    amount = section === 'REWARDS' ? progress - previousProgress : 1;
                    previousProgress = progress;
                }
            }
            if (executionLogRecorder && amount > 0) {
                pendingLog = pendingLog.then(() => executionLogRecorder(amount))
                    .catch(error => console.error('Execution log could not record action:', error));
            }
            const reason = options.error?.rpcResponse?.results?.find(item => item.ident === 'body')?.result?.response?.reason;
            const cancelled = options.asgardCancelled;
            const suffix = cancelled != null && key !== 'SCRIPT_ASGARD_CANCEL_COUNT' ? ` — ${I18N('SCRIPT_ASGARD_CANCEL_COUNT')}: ${cancelled}` : '';
            const text = `${I18N(key)}${value === undefined ? '' : `: ${value}`}${reason ? `: ${reason}` : ''}${suffix}`;
            if (!options.logOnly && key !== 'SCRIPT_DAILY_BONUS_ALREADY_COLLECTED' &&
                !(key === 'SCRIPT_COMMUNITY_GIFTS_COLLECTED' && /^0\//.test(String(value)))) {
                if (section === 'ASGARD_MINIONS' && options.asgardPart) {
                    asgardCancelled = options.asgardCancelled ?? asgardCancelled;
                    if (options.asgardPart === 'start') { asgardLines.push(`${I18N(key)}: ${value}`); asgardStatus = ''; }
                    else if (options.asgardPart === 'name') asgardLines[asgardLines.length - 1] += ` — ${value}`;
                    else if (options.asgardPart === 'result') { asgardLines[asgardLines.length - 1] += ` | ${value}`; asgardStatus = ''; }
                    else if (options.asgardPart === 'estimate') { asgardLines[asgardLines.length - 1] += ` | ${I18N(key)}: ${value}`; asgardStatus = ''; }
                    else if (options.asgardPart === 'cancel') { asgardLines[asgardLines.length - 1] += ` | ${I18N('SCRIPT_ASGARD_CANCELLED')}`; asgardStatus = ''; }
                    else asgardStatus = ` | ${I18N(key)}: ${value}`;
                    currentLog.write(`${scriptName}\n${asgardLines.join('\n')}${asgardStatus}`, { id: section });
                } else currentLog.write(`${scriptName} — ${text}`, { id: section });
                showedProgress = true;
            }
            if (!options.logOnly) messageLog.write(`${scriptName} — ${text}`, { id: messageId, pending: true });
        };
        try {
            const result = await InterfaceScript.getScript(section).run({ ...(tree === 'scriptTree' ? {} : userStorage.scriptGet(section)), ...node.params, report, token, context, executionLogRecorder });
            if (token.stopped) report('SCRIPT_STOPPED');
            else if (result) report(result);
            else if (section === 'ASGARD_MINIONS') report('SCRIPT_ASGARD_CANCEL_COUNT', asgardCancelled);
            if (!showedProgress) currentLog.write(`${scriptName} — ${I18N(result || 'SCRIPT_DONE')}`, { id: section });
            if (!token.stopped && executionLogRecorder && new Set([
                'SCRIPT_ADVENTURE_NO_WIN', 'SCRIPT_ASGARD_INCOMPLETE_TEAM', 'SCRIPT_ASGARD_AUTO_INCOMPLETE', 'SCRIPT_DUNGEON_NO_TEAM',
                'SCRIPT_DUNGEON_NO_SAFE_WIN', 'SCRIPT_DUNGEON_NO_WIN', 'SCRIPT_TITAN_ARENA_NO_WIN', 'SCRIPT_TITAN_ARENA_MANUAL_FINISH',
                'SCRIPT_TOWER_NEEDS_BATTLE', 'SCRIPT_TOWER_UNSAFE_BATTLE', 'SCRIPT_NOT_IMPLEMENTED'
            ]).has(result)) {
                try { await executionLogRecorder(null, { method: 'status', response: { code: result, message: I18N(result) } }); }
                catch (error) { console.error('Execution log could not record status:', error); }
            }
            await pendingLog;
            if (reportedFailure || result === 'SCRIPT_NOT_IMPLEMENTED') disableScript();
            return !token.stopped && !reportedFailure && result !== 'SCRIPT_NOT_IMPLEMENTED';
        } catch (error) {
            requestCapture.failScript(captureScope, error);
            await pendingLog;
            console.error('Script execution failed:', error);
            if (executionLogRecorder) {
                try {
                    await executionLogRecorder(null, { method: 'error', response: {
                        name: String(error?.name ?? 'Error'),
                        message: String(error?.message ?? error),
                        ...(error?.rpcMethod ? { rpcMethod: String(error.rpcMethod) } : {}),
                        ...(error?.rpcErrorName ? { rpcErrorName: String(error.rpcErrorName) } : {}),
                        ...(error?.rpcResponse != null ? { rpcResponse: error.rpcResponse } : {})
                    } });
                } catch (logError) { console.error('Execution log could not record script error:', logError); }
            }
            disableScript();
            const message = error?.message?.startsWith('SCRIPT_') ? I18N(error.message) : String(error?.message ?? error);
            const reason = error?.rpcResponse?.results?.find(item => item.ident === 'body')?.result?.response?.reason;
            const text = reason ? `${message}: ${reason}` : message;
            currentLog.write(`${I18N(`NAV_${section}`)} — ${text}`, { id: section });
            messageLog.write(`${scriptName} — ${text}`, { id: messageId, pending: true });
            return false;
        } finally {
            messageLog.finish(messageId);
            requestCapture.endScript(captureScope);
            const unitKind = { HERO_UPGRADE: 'hero', UPGRADE_TITAN: 'titan', UPGRADE_PET: 'pet' }[section];
            if (unitKind) void refreshUnitPalette(unitKind).catch(error => console.warn('Unable to update unit palette:', unitKind, error));
        }
    }

    async function onManualScriptRun(event) {
        const button = event.currentTarget;
        const item = treeItem(button);
        if (!item || !item.node.scriptName) return;
        await runManualSelection(button, `${item.tree}:script:${item.node.scriptName}`, token => runManualNode(item.node, token, {}, item.tree), `${I18N('MENU_SCRIPTS')}: ${I18N(`NAV_${item.node.scriptName}`)}`);
    }

    async function onManualFolderRun(event) {
        const button = event.currentTarget;
        const item = treeItem(button);
        if (!item || !Array.isArray(item.node.children)) return;
        await runManualSelection(button, `${item.tree}:folder:${item.node.id}`, token => runManualNodes(item.node.children, token, {}, item.tree), `${I18N('MENU_SCRIPTS')}: ${item.node.name || I18N('SCRIPT_SEQUENCE_NAME')}`);
    }

    async function onManualAllRun(event) {
        await runManualSelection(event.currentTarget, 'all', token => runManualNodes(userStorage.scriptTree, token, {}));
    }

    async function runManualSelection(button, name, execute, who = I18N('MENU_SCRIPTS')) {
        if (activeManualScript) {
            if (activeManualScript.name !== name) return;
            activeManualScript.stopped = true;
            button.title = I18N('SCRIPT_STOPPING');
            return;
        }
        const token = { stopped: false, name };
        activeManualScript = token;
        token.logContext = await logBlockStart(who);
        updateLogButtons();
        button.textContent = String.fromCodePoint(9632);
        button.title = I18N('SCRIPT_STOP');
        try {
            if (!token.stopped) await execute(token);
        } finally {
            if (token.logContext) executionLog.endBlock(token.logContext);
            try { await InterfaceRestart.check(restartSelection(), 'MENU_SCRIPTS'); }
            finally {
                activeManualScript = null;
                button.textContent = String.fromCodePoint(9654);
                button.title = I18N('SCRIPT_RUN_CONFIGURED');
            }
        }
    }

    let automaticPaused = false;
    let lastPlayerActivity = Date.now();
    let startupComplete = false;
    let autopilotRetryAt = 0;
    const executionTasks = new Tasks();
    const sessionReloadTask = executionTasks.add('sessionReload');
    const autopilotTask = executionTasks.add('autopilot').callFunction(runAutopilot);
    InterfaceRestart.initialize({
        storage: userStorage, changes, timer: sessionReloadTask, confirm: confirmRestart,
        stop: () => {
            if (activeManualScript) activeManualScript.stopped = true;
            executionTasks.stop('startup');
            autopilotTask.stop();
            sessionReloadTask.stop();
        },
        onReset: async (reason, block) => {
            logRestart(reason, block);
            await archiveRequestCapture();
        },
        waitForStorage: async () => quotaSave ? (await quotaSave) !== false : true,
        startedAt: sessionStartedAt
    });
    executionTasks.add('startup').callFunction(runStartupTree).repeatWhile(() => !startupComplete, 500);
    autopilotTask.listen('playerActivity', event => onPlayerActivity(event.detail[0]));
    executionTasks.sendTo({ playerActivity: ['autopilot'] });

    function getAutopilotSettings() {
        try { return JSON.parse(userStorage.get('autopilotSettings') || '{}'); }
        catch { return {}; }
    }

    function readAutopilotProgress() {
        try {
            const state = JSON.parse(userStorage.get('autopilotProgress') || '{}');
            return state && typeof state === 'object' && !Array.isArray(state) ? state : {};
        } catch { return {}; }
    }

    function autopilotInterval(node, settings) {
        const id = node.scriptName || node.id;
        const value = Number(settings.intervals?.[id] ?? 5);
        return Number.isFinite(value) && value >= 0 ? value * 60000 : 300000;
    }

    function autopilotDueAt(node, settings, progress) {
        const id = node.scriptName || node.id;
        const entry = progress.completed?.[id];
        if (!entry || !Number.isFinite(Number(entry.finished))) return 0;
        const interval = autopilotInterval(node, settings);
        if (interval > 0) return Number(entry.finished) + interval;
        const info = memoryStorage.memoryStorage.user?.info ?? {};
        const boundary = Number(entry.dayUntil) || [info.nextDayTs, info.nextServerDayTs]
            .map(value => Number(value) * 1000)
            .find(value => Number.isFinite(value) && value > Number(entry.finished));
        return boundary || Infinity;
    }

    function scheduleAutopilot() {
        autopilotTask.stop();
        const settings = getAutopilotSettings();
        if (automaticPaused || settings.enabled !== true) return;
        const idleMs = Math.max(5, Number(settings.idleMinutes) || 5) * 60000;
        const progress = readAutopilotProgress();
        const roots = userStorage.autoTree.filter(node => node.enabled !== false && (node.scriptName || Array.isArray(node.children)));
        const next = Math.min(...roots.map(node => autopilotDueAt(node, settings, progress)));
        const due = Number.isFinite(next) ? Math.max(next, autopilotRetryAt) : Date.now() + 60000;
        const wait = Math.max(0, Math.max(lastPlayerActivity + idleMs, due) - Date.now());
        autopilotTask.timeout(Math.min(wait, 2147483647)).start();
    }

    async function runAutopilot() {
        const settings = getAutopilotSettings();
        if (automaticPaused || settings.enabled !== true) return;
        const idleMs = Math.max(5, Number(settings.idleMinutes) || 5) * 60000;
        if (Date.now() - lastPlayerActivity < idleMs) { scheduleAutopilot(); return; }
        if (activeManualScript || !gameApi.headers || !theGame.lib) {
            autopilotTask.stop().timeout(1000).start();
            return;
        }
        const token = { stopped: false, name: 'autopilot', playerInterrupted: false };
        activeManualScript = token;
        token.logContext = await logBlockStart(I18N('MENU_AUTOPILOT'));
        updateLogButtons();
        try {
            const progress = readAutopilotProgress();
            progress.completed ??= {};
            const context = {};
            for (const node of userStorage.autoTree) {
                if (token.stopped) break;
                if (node.enabled === false || (!node.scriptName && !Array.isArray(node.children))) continue;
                if (autopilotDueAt(node, settings, progress) > Date.now()) continue;
                const id = node.scriptName || node.id;
                const succeeded = await runManualNodes([node], token, context, 'autoTree');
                if (token.stopped) break;
                if (!succeeded) { autopilotRetryAt = Date.now() + 60000; continue; }
                const now = Date.now();
                const info = memoryStorage.memoryStorage.user?.info ?? {};
                const dayUntil = [info.nextDayTs, info.nextServerDayTs].map(value => Number(value) * 1000)
                    .find(value => Number.isFinite(value) && value > now) ?? null;
                progress.completed[id] = { finished: now, dayUntil };
                userStorage.set('autopilotProgress', JSON.stringify(progress));
            }
        } catch (error) {
            console.error('Autopilot execution failed:', error);
        } finally {
            if (token.logContext) executionLog.endBlock(token.logContext);
            try { await InterfaceRestart.check(restartSelection(), 'MENU_AUTOPILOT'); }
            finally { if (activeManualScript === token) activeManualScript = null; }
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
        if (!gameApi.headers || !theGame.lib || activeManualScript) return;
        const token = { stopped: false, name: 'startup' };
        activeManualScript = token;
        token.logContext = await logBlockStart(I18N('MENU_STARTUP'), manifest.version);
        updateLogButtons();
        try { await runManualNodes(userStorage.startTree, token, {}, 'startTree'); }
        catch (error) { console.error('Startup execution failed:', error); }
        finally {
            if (token.logContext) executionLog.endBlock(token.logContext);
            try { await InterfaceRestart.check(restartSelection(), 'MENU_STARTUP'); }
            finally {
                if (activeManualScript === token) activeManualScript = null;
                startupComplete = true;
                lastPlayerActivity = Date.now();
                scheduleAutopilot();
            }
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
            let countdownTask;
            const finish = () => {
                countdownTask?.stop();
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
            countdownTask = new Task().callFunction(update).repeatWhile(() => dialog.open, 250);
            countdownTask.start();
        });
    }

    let scriptSettings = { tree: '', name: '', entries: [] };

    function restartNodeKey(node) {
        return node.scriptName ? `script:${node.scriptName}` : `folder:${node.id}`;
    }

    async function onScriptConfigure(event) {
        const item = treeItem(event.currentTarget);
        if (!item?.node.scriptName) return;
        const script = InterfaceScript.getScript(item.node.scriptName);
        if (!script) return;
        const saved = item.node.params ?? {};
        scriptSettings = {
            tree: item.tree,
            name: item.node.scriptName,
            inventoryChoices: null,
            entries: Object.entries(script.parameter).filter(() => item.node.scriptName !== 'INVENTORY_BOXES').map(([name, initial]) => ({
                name,
                type: item.node.scriptName === 'HERO_UPGRADE' && ['buySoulsMode', 'farmSoulsMode'].includes(name) ? 'soulMode' : ['UPGRADE_PET', 'UPGRADE_TITAN', 'HERO_UPGRADE'].includes(item.node.scriptName) && name === 'mode' ? 'petOrder' : typeof initial,
                value: saved[name] ?? (item.node.scriptName === 'HERO_UPGRADE' && name === 'buySoulsMode' && typeof saved.buyHeroSouls === 'boolean' ? (saved.buyHeroSouls ? 'evolution' : 'none') :
                    item.node.scriptName === 'HERO_UPGRADE' && name === 'farmSoulsMode' && typeof saved.farmSouls === 'boolean' ? (saved.farmSouls ? 'evolution' : 'none') : initial),
                initial,
                label: ['UPGRADE_PET', 'UPGRADE_TITAN', 'HERO_UPGRADE'].includes(item.node.scriptName) && name === 'mode' ? 'SCRIPT_OPTION_LEADERFIRST'
                    : item.node.scriptName === 'HERO_UPGRADE' && name === 'depth' ? 'SCRIPT_HERO_DEPTH'
                    : item.node.scriptName === 'HERO_UPGRADE' && name === 'buySoulsMode' ? 'NAV_BUY_HERO_SOULS'
                    : item.node.scriptName === 'HERO_UPGRADE' && name === 'farmSoulsMode' ? 'SCRIPT_OPTION_FARMSOULS'
                    : item.node.scriptName === 'HERO_UPGRADE' && name === 'skills' ? 'NAV_HERO_SKILLS'
                    : item.node.scriptName === 'HERO_UPGRADE' && name === 'ascension' ? 'NAV_HERO_ASCENSION'
                    : item.node.scriptName === 'HERO_UPGRADE' && name === 'titanGift' ? 'NAV_HERO_TITAN_GIFT'
                    : item.node.scriptName === 'HERO_UPGRADE' && name === 'allowPurchase' ? 'SCRIPT_TITAN_BUY_FRAGMENTS'
                    : item.node.scriptName === 'UPGRADE_TITAN' && name === 'depth' ? 'SCRIPT_TITAN_DEPTH'
                    : item.node.scriptName === 'UPGRADE_TITAN' && name === 'allowPurchase' ? 'SCRIPT_TITAN_BUY_FRAGMENTS'
                    : item.node.scriptName === 'CLAN_DUNGEON' && name === 'avoidDeaths' ? 'SETTING_DUNGEON_AVOID_DEATHS'
                    : item.node.scriptName === 'BOSS' && name === 'battles' ? 'SCRIPT_OPTION_OUTLANDBATTLES'
                    : item.node.scriptName === 'ASGARD_MINIONS' && name === 'autoTeam' ? 'SCRIPT_ASGARD_AUTO_TEAM'
                    : `SCRIPT_OPTION_${name.toUpperCase()}`,
                min: ['HERO_UPGRADE', 'UPGRADE_PET', 'UPGRADE_TITAN', 'ITEM_EXCHANGE', 'ENERGY_BOXES', 'TITAN_ARENA', 'ADVENTURE', 'ADVENTURE_SOLO'].includes(item.node.scriptName) || name === 'limit' ? 0 : 1
            }))
        };
        document.getElementById('scriptSettingsTitle').textContent = `${I18N(`NAV_${scriptSettings.name}`)} — ${I18N('SCRIPT_CONFIGURE')}`;
        document.getElementById('scriptSettingsFields').refresh();
        document.getElementById('petManualButton').hidden = scriptSettings.name !== 'UPGRADE_PET';
        document.getElementById('petManualButton').disabled = !paletteStates.pet.ready;
        document.getElementById('titanManualButton').hidden = scriptSettings.name !== 'UPGRADE_TITAN';
        document.getElementById('titanManualButton').disabled = !paletteStates.titan.ready;
        document.getElementById('heroManualButton').disabled = !paletteStates.hero.ready;
        document.getElementById('heroManualButton').hidden = scriptSettings.name !== 'HERO_UPGRADE';
        const choicesPanel = document.getElementById('inventoryChoiceSettings');
        choicesPanel.replaceChildren();
        choicesPanel.hidden = scriptSettings.name !== 'INVENTORY_BOXES';
        if (scriptSettings.name === 'INVENTORY_BOXES') {
            for (const kind of ['hero', 'titan', 'pet']) {
                const row = document.createElement('label');
                row.className = 'inventory-priority';
                const title = document.createElement('span');
                title.textContent = I18N(`SCRIPT_INVENTORY_${kind.toUpperCase()}`);
                const select = document.createElement('select');
                select.name = `${kind}Mode`;
                for (const [value, key] of [['equal', 'SCRIPT_INVENTORY_EQUAL'], ['strong', 'SCRIPT_INVENTORY_STRONG'], ['weak', 'SCRIPT_INVENTORY_WEAK']]) {
                    const option = document.createElement('option');
                    option.value = value; option.textContent = I18N(key); select.append(option);
                }
                const fallback = item.tree !== 'scriptTree' ? userStorage.scriptGet('INVENTORY_BOXES', `${kind}Mode`) : null;
                select.value = saved[`${kind}Mode`] ?? fallback ?? 'equal';
                const depth = document.createElement('input');
                depth.type = 'number'; depth.min = '1'; depth.step = '1'; depth.name = `${kind}Depth`;
                depth.value = saved[`${kind}Depth`] ?? (item.tree !== 'scriptTree' ? userStorage.scriptGet('INVENTORY_BOXES', `${kind}Depth`) : null) ?? 5;
                depth.setAttribute('aria-label', I18N('SCRIPT_INVENTORY_DEPTH'));
                const update = () => { depth.hidden = select.value === 'equal'; };
                select.addEventListener('change', update); update();
                row.append(title, select, depth); choicesPanel.append(row);
            }
        }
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
            else if (entry.type === 'petOrder' && !['leader', 'balance', 'manual'].includes(value)) return;
            else if (entry.type === 'soulMode' && !['all', 'max', 'evolution', 'none'].includes(value)) return;
            else if (entry.type === 'number') {
                value = Number(value);
                if (!Number.isFinite(value)) return;
            } else if (entry.type === 'object') {
                try { value = JSON.parse(value); } catch { return; }
            }
            values.push([entry.name, value]);
        }
        if (scriptSettings.name === 'INVENTORY_BOXES') {
            for (const kind of ['hero', 'titan', 'pet']) {
                const mode = event.currentTarget.elements.namedItem(`${kind}Mode`).value;
                const depth = Number(event.currentTarget.elements.namedItem(`${kind}Depth`).value);
                if (!['equal', 'strong', 'weak'].includes(mode) || !Number.isSafeInteger(depth) || depth < 1) return;
                values.push([`${kind}Mode`, mode], [`${kind}Depth`, depth]);
            }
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


    const paletteStates = {
        hero: { kind: 'hero', collection: interfaceHeroes, keys: ['heroUpgrade:order', 'heroUpgrade:order:controls'], title: 'SCRIPT_HERO_MANUAL', button: 'heroManualButton', dialog: 'heroPaletteDialog', ready: false },
        titan: { kind: 'titan', collection: interfaceTitans, keys: ['titanUpgrade:order', 'titanUpgrade:order:controls'], title: 'SCRIPT_TITAN_MANUAL', button: 'titanManualButton', dialog: 'titanPaletteDialog', ready: false },
        pet: { kind: 'pet', collection: interfacePets, keys: ['petUpgrade:order', 'petUpgrade:order:controls'], title: 'SCRIPT_PET_MANUAL', button: 'petManualButton', dialog: 'petPaletteDialog', ready: false }
    };
    let palettePreparationTask;
    const titanElementColors = { water: '#4da7e8', fire: '#df4040', earth: '#64a84c', light: '#e8cf70', dark: '#46b7bd', distortion: '#ca70e9' };

    function decorateUnitCard(card, unit) {
        const properties = unit.properties;
        const teamLevel = Number(memoryStorage.memoryStorage.user?.info?.level);
        card.hidden = unit.isFullyUpgraded(theGame.lib, teamLevel);
        if (unit.kind === 'titan') {
            const element = theGame.lib?.titan?.[unit.id]?.element;
            const color = titanElementColors[element];
            if (color) card.style.setProperty('--unit-rank-color', color);
            else card.style.removeProperty('--unit-rank-color');
        } else {
            const color = String(theGame.lib?.enum?.heroColor?.[properties.color]?.textColor ?? '');
            if (/^0x[0-9a-f]{6}$/i.test(color)) card.style.setProperty('--unit-rank-color', `#${color.slice(2)}`);
            else card.style.removeProperty('--unit-rank-color');
        }
        const level = card.querySelector('[data-key="level"] [data-property]');
        if (level) level.textContent = properties.level;
        const stars = card.querySelector('[data-key="star"] [data-property]');
        if (stars) stars.textContent = '\u2605'.repeat(Number(properties.star) || 0);
    }

    function decoratePaletteCard(card, unit) {
        decorateUnitCard(card, unit);
        const labels = { levelLimit: 'SCRIPT_OPTION_EXPERIENCE', colorLimit: 'SCRIPT_HERO_COLOR',
            skinLimit: 'SCRIPT_OPTION_SKINS', artifact0Limit: 'SCRIPT_HERO_ARTIFACT_0',
            artifact1Limit: 'SCRIPT_HERO_ARTIFACT_1', artifact2Limit: 'SCRIPT_HERO_ARTIFACT_2' };
        for (const entry of card.querySelectorAll('.interface-palette-overlay-entry')) {
            const label = labels[entry.dataset.key];
            if (label) entry.dataset.label = I18N(label);
        }
    }

    function paletteParameterMaxed(unit, key) {
        const state = unit.properties;
        const library = theGame.lib;
        if (key === 'levelLimit') {
            const teamLevel = Number(memoryStorage.memoryStorage.user?.info?.level);
            return unit.hasMaxLevel(teamLevel, library);
        }
        if (key === 'colorLimit') {
            const colors = library?.hero?.[unit.id]?.color;
            const color = Number(state.color);
            return Number.isSafeInteger(color) && colors?.[color] != null && colors[color + 1] == null;
        }
        if (key === 'skinLimit') {
            const skins = Object.entries(state.skins ?? {});
            return skins.length > 0 && skins.every(([id, level]) => {
                const levels = library?.skin?.[id]?.statData?.levels;
                const current = Number(level);
                return levels && Number.isSafeInteger(current) && current >= 0 &&
                    levels[current] != null && levels[current + 1] == null;
            });
        }
        const artifact = /^artifact([0-2])Limit$/.exec(key);
        if (artifact && unit.kind === 'hero') {
            const slot = Number(artifact[1]);
            const level = Number(state.artifacts?.[slot]?.level);
            const artifactId = library?.hero?.[unit.id]?.artifacts?.[slot];
            const definition = library?.artifact?.id?.[artifactId];
            const levels = library?.artifact?.type?.[definition?.type]?.levels;
            return levels && Number.isSafeInteger(level) && level >= 0 &&
                levels[level] != null && levels[level + 1] == null;
        }
        return false;
    }

    async function refreshUnitPalette(kind) {
        const state = paletteStates[kind];
        if (!state.ready) return;
        if (state.pending) return state.pending;
        state.pending = (async () => {
            await getUnitData(kind);
            const dialog = document.getElementById(state.dialog);
            const grid = dialog.querySelector('.interface-palette-grid');
            const shown = new Set([...grid.querySelectorAll('.interface-palette-item')].map(card => Number(card.dataset.unitId)));
            const added = Object.values(state.collection).map(unit => unit.id).filter(id => !shown.has(id));
            for (const id of added) if (!state.palette.includes(id)) state.palette.push(id);
            if (added.length) await state.palette.render(grid, () => true, '', decoratePaletteCard, added);
            if (added.length) userStorage.set(state.keys[0], JSON.stringify([...state.palette]));
            for (const card of grid.querySelectorAll('.interface-palette-item')) {
                const unit = state.collection[Number(card.dataset.unitId)];
                if (unit) decorateUnitCard(card, unit);
            }
        })().finally(() => { state.pending = null; });
        return state.pending;
    }

    async function prepareUnitPalettes() {
        if (activeManualScript || !gameApi.headers || !theGame.lib) return;
        for (const state of Object.values(paletteStates)) {
            if (state.ready || activeManualScript) continue;
            try {
                await getUnitData(state.kind);
                if (activeManualScript) return;
                const palette = new InterfaceUnitPalette(state.collection, state.keys[0]);
                palette.overlay('nw', 'level').overlay('n', 'star');
                if (state.kind === 'pet') {
                    palette.limit('sw', 'levelLimit');
                    const petColors = new Set(Object.values(state.collection).flatMap(pet => Object.keys(theGame.lib?.hero?.[pet.id]?.color ?? {})));
                    const colors = Object.fromEntries(Object.entries(theGame.lib?.enum?.heroColor ?? {}).filter(([id]) => petColors.has(id)));
                    palette.colorLimit('se', 'colorLimit', colors);
                } else if (state.kind === 'titan') {
                    palette.limit('sw', 'levelLimit').limit('se', 'skinLimit');
                } else {
                    palette.limit('sw', 'levelLimit').colorLimit('sw', 'colorLimit', theGame.lib?.enum?.heroColor ?? {})
                        .limit('sw', 'skinLimit').limit('se', ['artifact0Limit', 'artifact1Limit', 'artifact2Limit']);
                }
                const known = new Set(palette);
                for (const unit of Object.values(state.collection)) if (!known.has(unit.id)) palette.push(unit.id);
                if (palette.length !== known.size) userStorage.set(state.keys[0], JSON.stringify([...palette]));
                const dialog = document.getElementById(state.dialog);
                await palette.render(dialog.querySelector('.interface-palette-grid'), () => true, '', decoratePaletteCard);
                state.palette = palette;
                state.ready = true;
                document.getElementById(state.button).disabled = false;
            } catch (error) {
                console.warn('Unable to prepare unit palette:', state.kind, error);
            }
        }
    }

    function openUnitPalette(kind) {
        const state = paletteStates[kind];
        if (!state.ready) return;
        const dialog = document.getElementById(state.dialog);
        const snapshot = state.keys.map(key => userStorage.get(key));
        const form = document.querySelector('#scriptSettings form');
        const options = kind === 'pet' ? { levelLimit: 'experience', colorLimit: 'stones' }
            : kind === 'titan' ? { levelLimit: 'experience', skinLimit: 'skins' }
            : { levelLimit: 'experience', colorLimit: 'equipment', skinLimit: 'skins',
                artifact0Limit: 'artifacts', artifact1Limit: 'artifacts', artifact2Limit: 'artifacts' };
        for (const card of dialog.querySelectorAll('.interface-palette-item')) {
            const id = Number(card.dataset.unitId);
            const unit = state.collection[id];
            if (unit) decorateUnitCard(card, unit);
            for (const entry of card.querySelectorAll('.interface-palette-overlay-entry')) {
                const option = options[entry.dataset.key];
                if (!option) continue;
                entry.hidden = !form.elements.namedItem(option).checked ||
                    Boolean(unit && paletteParameterMaxed(unit, entry.dataset.key));
            }
        }
        dialog.returnValue = 'cancel';
        dialog.addEventListener('close', () => {
            if (dialog.returnValue === 'go') return;
            state.keys.forEach((key, index) => snapshot[index] === null ? userStorage.remove(key) : userStorage.set(key, snapshot[index]));
            const controls = snapshot[1] === null ? {} : JSON.parse(snapshot[1]);
            const order = snapshot[0] === null ? [...state.palette] : JSON.parse(snapshot[0]);
            const grid = dialog.querySelector('.interface-palette-grid');
            const cards = [...grid.querySelectorAll('.interface-palette-item')];
            const available = cards.map(card => Number(card.dataset.unitId));
            const restored = [...order.filter(id => available.includes(Number(id))), ...available.filter(id => !order.map(Number).includes(id))].map(Number);
            state.palette.splice(0, state.palette.length, ...restored);
            for (const id of restored) {
                const card = cards.find(item => Number(item.dataset.unitId) === id);
                if (!card) continue;
                for (const entry of card.querySelectorAll('.interface-palette-overlay-entry')) {
                    if (!['limit', 'color'].includes(entry.dataset.kind)) continue;
                    const input = entry.querySelector('[data-control]');
                    input.value = controls[id]?.[entry.dataset.key] ?? 0;
                    if (entry.dataset.kind === 'color') {
                        const color = theGame.lib?.enum?.heroColor?.[input.value]?.textColor;
                        input.style.backgroundColor = /^0x[0-9a-f]{6}$/i.test(String(color)) ? `#${String(color).slice(2)}` : '';
                    }
                }
                grid.append(card);
            }
        }, { once: true });
        dialog.showModal();
    }

    function onHeroManualConfigure() { openUnitPalette('hero'); }
    function onTitanManualConfigure() { openUnitPalette('titan'); }
    function onPetManualConfigure() { openUnitPalette('pet'); }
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
    #interfaceMessageContent:not(:empty) { position: absolute; top: 0; left: 0; box-sizing: border-box; width: max-content; max-width: 100%; padding: 6px 10px; border-radius: 0 0 8px 8px; background: #352622; color: #f5f5f5; font: 16px/1.35 Arial, sans-serif; overflow-wrap: anywhere; white-space: pre-line; }
    #interfaceSidebar .interface-palette-grid { display: grid; grid-template-columns: repeat(auto-fill, 96px); gap: 8px; padding: 10px; }
    #interfaceSidebar .interface-palette-item { position: relative; width: 96px; height: 96px; }
    #interfaceSidebar .interface-palette-priority { position: absolute; top: 0; left: 42%; color: #fff; background: #183d75; pointer-events: none; }
    #interfaceSidebar .interface-palette-item img { width: 100%; aspect-ratio: 1; object-fit: cover; cursor: grab; }
    #interfaceSidebar .interface-palette-loop { display: contents; }
    #interfaceSidebar .interface-palette-overlay { opacity: 0; pointer-events: none; }
    #interfaceSidebar .interface-palette-item:is(:hover, :focus-within) .interface-palette-overlay { opacity: 1; pointer-events: auto; }
    #interfaceSidebar .interface-palette-overlay span, #interfaceSidebar .interface-palette-overlay input { width: 48px; min-height: 24px; color: #fff; background: #111cde; border: 1px solid #7284a0; text-align: center; }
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
    :is(#interfaceModal,.interface-unit-modal) { width: min(560px, 90vw); max-height: 80vh; box-sizing: border-box; padding: 0; border: 1px solid #d9bd7b; border-radius: 8px; background: #fffad6; color: #47230e; font: 16px/1.5 "Noto Sans", sans-serif; }
    :is(#interfaceModal,.interface-unit-modal)::backdrop { background: #0008; }
    :is(#interfaceModal,.interface-unit-modal) .interface-modal-header { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-bottom: 1px solid #d9bd7b; }
    :is(#interfaceModal,.interface-unit-modal) h2 { flex: 1; margin: 0; font-size: 18px; }
    :is(#interfaceModal,.interface-unit-modal) button { flex: 0 0 42px; width: 42px; height: 42px; padding: 9px; border: 0; border-radius: 4px; color: white; cursor: pointer; }
    :is(#interfaceModal,.interface-unit-modal) button[value="go"] { background: #28783c; }
    :is(#interfaceModal,.interface-unit-modal) button[value="cancel"] { background: #a33333; }
    :is(#interfaceModal,.interface-unit-modal) .interface-modal-body { overflow: auto; max-height: calc(80vh - 64px); padding: 12px; font-size: 16px; }
    :is(#interfaceModal,.interface-unit-modal) .interface-modal-body:has(> [name="hero-xp"]:not([hidden])) { overflow: hidden; }
    :is(#interfaceModal,.interface-unit-modal) [name="hero-xp"]:not([hidden]) { display: flex; flex-direction: column; max-height: calc(80vh - 88px); }
    :is(#interfaceModal,.interface-unit-modal) [name="hero-xp"] .interface-palette-grid { min-height: 0; overflow-y: auto; }
    :is(#interfaceModal,.interface-unit-modal) .interface-modal-body > [hidden] { display: none; }
    :is(#interfaceModal,.interface-unit-modal) .interface-palette-grid { display: grid; grid-template-columns: repeat(auto-fill, var(--interface-palette-size, 96px)); gap: 8px; padding: 10px; background: #172235; border: 1px solid #34455f; border-radius: 10px; }
    :is(#interfaceModal,.interface-unit-modal) .interface-xp-reserve { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; }
    :is(#interfaceModal,.interface-unit-modal) .interface-xp-reserve input { width: 76px; font: inherit; }
    :is(#interfaceModal,.interface-unit-modal) .interface-palette-grid img { width: 100%; aspect-ratio: 1; object-fit: cover; cursor: grab; }
    :is(#interfaceModal,.interface-unit-modal) .interface-palette-item { position: relative; box-sizing: border-box; width: var(--interface-palette-size, 96px); height: var(--interface-palette-size, 96px); overflow: hidden; background: #202d42; border: 1px solid #455873; border-radius: 8px; }
    :is(#interfaceModal,.interface-unit-modal) .interface-palette-priority { position: absolute; top: 0; left: 42%; color: #fff; background: #183d75; pointer-events: none; }
    :is(#interfaceModal,.interface-unit-modal) .interface-palette-overlay { opacity: 0; pointer-events: none; }
    :is(#interfaceModal,.interface-unit-modal) .interface-palette-item span, :is(#interfaceModal,.interface-unit-modal) .interface-palette-item input { box-sizing: border-box; min-height: 20px; font: 600 12px "Noto Sans", sans-serif; background: transparent; color: #fff; border: 1px solid transparent; border-radius: 5px; text-align: center; text-shadow: 0 1px 3px #000, 0 0 3px #000; }
    :is(#interfaceModal,.interface-unit-modal) .interface-palette-item span { min-width: 24px; padding: 1px 3px; }
    :is(#interfaceModal,.interface-unit-modal) .interface-palette-overlay-entry[data-key="star"] span { font-size: 11px; letter-spacing: -1px; white-space: nowrap; }
    :is(#interfaceModal,.interface-unit-modal) .interface-palette-item input[type="number"] { width: 48px; padding: 2px; }
    :is(#interfaceModal,.interface-unit-modal) .interface-palette-item input:focus { outline: 2px solid #e4b85c; outline-offset: -2px; }
    :is(#interfaceModal,.interface-unit-modal) .interface-palette-overlay-entry { display: contents; }
    :is(#interfaceModal,.interface-unit-modal) .interface-palette-overlay-entry[hidden] { display: none; }
    :is(#interfaceModal,.interface-unit-modal) .interface-palette-overlay-entry[data-kind="skill"] { display: flex; align-items: center; height: 20px; border: 1px solid transparent; border-radius: 5px; }
    :is(#interfaceModal,.interface-unit-modal) .interface-palette-overlay-entry[data-kind="skill"] span { min-height: 0; min-width: 58px; padding: 0 3px; border: 0; background: transparent; text-align: right; }
    :is(#interfaceModal,.interface-unit-modal) .interface-palette-overlay-entry[data-kind="skill"] input { margin: 0 3px; }
    :is(#interfaceModal,.interface-unit-modal) .interface-palette-item:is(:hover, :focus-within) .interface-palette-overlay { opacity: 1; pointer-events: auto; }
    :is(#interfaceModal,.interface-unit-modal) .interface-palette-item:is(:hover, :focus-within) .interface-palette-overlay span,
    :is(#interfaceModal,.interface-unit-modal) .interface-palette-item:is(:hover, :focus-within) .interface-palette-overlay input[type="number"] { min-height: 24px; font-size: 15px; background: #111c2ded; border-color: #7284a0; }
    :is(#interfaceModal,.interface-unit-modal) .interface-palette-item:is(:hover, :focus-within) .interface-palette-overlay-entry[data-kind="skill"] { height: 23px; background: #111c2ded; border-color: #7284a0; }
    :is(#interfaceModal,.interface-unit-modal) .interface-palette-item:is(:hover, :focus-within) .interface-palette-overlay-entry[data-kind="skill"] span { min-height: 0; background: transparent; border: 0; }
    :is(#interfaceModal,.interface-unit-modal) .interface-palette-loop { display: contents; }
    :is(#interfaceModal,.interface-unit-modal) [name="pet-upgrade"] .interface-palette-overlay { opacity: 1; pointer-events: none; }
    :is(#interfaceModal,.interface-unit-modal) [name="pet-upgrade"] .interface-palette-overlay-entry[data-kind="property"] span { display: block; min-width: 25px; padding: 1px 3px; background: #111c32dc; border-color: #7284a0; }
    :is(#interfaceModal,.interface-unit-modal) [name="pet-upgrade"] .interface-palette-overlay-entry[data-key="star"] span { color: #ffd45a; }
    :is(#interfaceModal,.interface-unit-modal) [name="pet-upgrade"] .interface-palette-overlay-entry[data-key="star"] span { font-size: 11px; letter-spacing: -1px; white-space: nowrap; }
    :is(#interfaceModal,.interface-unit-modal) [name="pet-upgrade"] .interface-palette-overlay-entry[data-kind="limit"] input { box-sizing: border-box; width: 29px; min-height: 23px; padding: 0; opacity: 0; pointer-events: none; background: #111c32ed; border-color: #7284a0; }
    :is(#interfaceModal,.interface-unit-modal) [name="pet-upgrade"] .interface-palette-item:is(:hover, :focus-within) .interface-palette-overlay-entry[data-kind="limit"] input { opacity: 1; pointer-events: auto; }
    :is(#interfaceModal,.interface-unit-modal) [name="pet-upgrade"] .interface-palette-overlay-entry[data-kind="color"] select { box-sizing: border-box; width: 45px; min-height: 23px; border: 1px solid #7284a0; border-radius: 5px; color: white; background-color: #111c32; opacity: 0; pointer-events: none; }
    :is(#interfaceModal,.interface-unit-modal) [name="pet-upgrade"] .interface-palette-item:is(:hover, :focus-within) .interface-palette-overlay-entry[data-kind="color"] select { opacity: 1; pointer-events: auto; }
    :is(#interfaceModal,.interface-unit-modal) [name="pet-upgrade"] .interface-palette-priority { top: 42%; left: 0; min-width: 18px; background: #183d75; }
    :is(#interfaceModal,.interface-unit-modal) [name="titan-upgrade"] .interface-palette-overlay { opacity: 1; pointer-events: none; }
    :is(#interfaceModal,.interface-unit-modal) [name="titan-upgrade"] .interface-palette-overlay-entry[data-kind="property"] span { display: block; padding: 1px 3px; background: #111c32dc; }
    :is(#interfaceModal,.interface-unit-modal) [name="titan-upgrade"] .interface-palette-overlay-entry[data-kind="limit"] input { width: 34px; opacity: 0; pointer-events: none; }
    :is(#interfaceModal,.interface-unit-modal) [name="titan-upgrade"] .interface-palette-overlay-entry[data-kind="limit"] { display: flex; align-items: center; }
    :is(#interfaceModal,.interface-unit-modal) [name="titan-upgrade"] .interface-palette-overlay-entry[data-kind="limit"]::before { content: attr(data-label); display: none; color: white; background: #111c32ed; font-size: 10px; line-height: 23px; padding: 0 3px; }
    :is(#interfaceModal,.interface-unit-modal) [name="titan-upgrade"] .interface-palette-item:is(:hover, :focus-within) .interface-palette-overlay-entry[data-kind="limit"]::before { display: none; }
    :is(#interfaceModal,.interface-unit-modal) [name="titan-upgrade"] .interface-palette-item:is(:hover, :focus-within) .interface-palette-overlay-entry[data-kind="limit"] input { opacity: 1; pointer-events: auto; }
    :is(#interfaceModal,.interface-unit-modal) [name="titan-upgrade"] .interface-palette-priority { top: 42%; left: 0; min-width: 18px; background: #183d75; }
    :is(#interfaceModal,.interface-unit-modal):has(:is([name="hero-upgrade"],[name="titan-upgrade"],[name="pet-upgrade"]):not([hidden])) { width: 580px; max-width: 90vw; overflow: hidden; }
    :is(#interfaceModal,.interface-unit-modal) .interface-modal-body:has(> :is([name="hero-upgrade"],[name="titan-upgrade"],[name="pet-upgrade"]):not([hidden])) { overflow: hidden; }
    :is(#interfaceModal,.interface-unit-modal) :is([name="hero-upgrade"],[name="titan-upgrade"],[name="pet-upgrade"]):not([hidden]) { display: flex; flex-direction: column; max-height: calc(80vh - 105px); }
    :is(#interfaceModal,.interface-unit-modal) :is([name="hero-upgrade"],[name="titan-upgrade"],[name="pet-upgrade"]) .interface-palette-grid { min-height: 0; overflow-y: auto; --interface-palette-size: 96px; grid-auto-rows: var(--interface-palette-size); align-content: start; justify-content: center; }
    :is(#interfaceModal,.interface-unit-modal) :is([name="hero-upgrade"],[name="titan-upgrade"],[name="pet-upgrade"]) .interface-palette-item { border: 2px solid var(--unit-rank-color, #7284a0); border-radius: 8px; }
    :is(#interfaceModal,.interface-unit-modal) [name="hero-upgrade"] .interface-palette-overlay { opacity: 1; pointer-events: none; }
    :is(#interfaceModal,.interface-unit-modal) [name="hero-upgrade"] .interface-palette-overlay-entry[data-kind="property"] span { display: block; padding: 1px 3px; background: #111c32dc; }
    :is(#interfaceModal,.interface-unit-modal) [name="hero-upgrade"] .interface-palette-overlay-entry:is([data-kind="limit"], [data-kind="color"]) [data-control] { width: 34px; opacity: 0; pointer-events: none; }
    :is(#interfaceModal,.interface-unit-modal) [name="hero-upgrade"] .interface-palette-overlay-entry:is([data-kind="limit"], [data-kind="color"])::before { content: attr(data-label); display: none; color: white; background: #111c32ed; font-size: 10px; line-height: 23px; padding: 0 3px; }
    :is(#interfaceModal,.interface-unit-modal) [name="hero-upgrade"] .interface-palette-item:is(:hover, :focus-within) .interface-palette-overlay-entry:is([data-kind="limit"], [data-kind="color"])::before { display: none; }
    :is(#interfaceModal,.interface-unit-modal) [name="hero-upgrade"] .interface-palette-item:is(:hover, :focus-within) .interface-palette-overlay-entry:is([data-kind="limit"], [data-kind="color"]) [data-control] { opacity: 1; pointer-events: auto; }
    :is(#interfaceModal,.interface-unit-modal) [name="hero-upgrade"] .interface-palette-priority { top: 42%; left: 0; min-width: 18px; background: #183d75; }
    .interface-panel { flex: 1; min-height: 0; }
    .interface-panel form { display: flex; flex-direction: column; height: 100%; }
    .interface-panel .interface-panel-header { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-bottom: 1px solid #d9bd7b; }
    .interface-panel h2 { flex: 1; margin: 0; font-size: 18px; }
    .interface-panel .interface-log-save, .interface-panel .interface-header-add { flex: 0 0 38px; }
    .interface-panel .interface-confirm, .interface-panel .interface-cancel { border: 0; border-radius: 4px; padding: 6px 12px; color: white; font-size: 20px; cursor: pointer; }
    .interface-panel .interface-confirm { background: #28783c; }
    .interface-panel .interface-action { border: 0; border-radius: 4px; padding: 8px 14px; background: #28783c; color: white; font: inherit; cursor: pointer; }
    .interface-panel .interface-action:disabled { opacity: .5; cursor: default; }
    .interface-panel .interface-cancel { background: #a33333; }
    .interface-panel .interface-panel-body { overflow-y: auto; min-height: 0; padding: 10px 12px; }
    .interface-panel .interface-panel-body.interface-fixed-settings { display: flex; flex: 1; flex-direction: column; overflow: hidden; }
    .interface-fixed-settings > .interface-setting, .interface-fixed-settings > p { flex: none; }
    .interface-fixed-settings > details { flex: none; }
    .interface-fixed-settings > details > ul { max-height: 30vh; overflow-y: auto; }
    .interface-fixed-settings > .interface-scroll-area { flex: 1; min-height: 0; overflow-y: auto; }
    #restartPageTree, #restartPageTree ul { list-style: none; margin: 0; padding-left: 0; }
    #restartPageTree ul { margin-left: 16px; padding-left: 8px; border-left: 1px solid #d9bd7b; }
    #restartPageTree .restart-folder > label { font-weight: 600; }
    #restartPageTree .restart-folder > label .restart-name::before { content: "\\1F4C1 "; }
    .interface-panel .interface-setting { display: flex; align-items: center; gap: 8px; margin-bottom: 14px; }
    .inventory-priority { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; }
    .inventory-priority span { flex: 1; }
    .inventory-priority input { width: 5em; }
    .inventory-choice { margin: 5px 0; padding: 8px 10px; border: 1px solid #e8cb86; border-radius: 4px; background: #fff2c4; }
    .inventory-choice summary { cursor: pointer; font-weight: 600; }
    .inventory-choice ol { margin: 8px 0; padding-left: 24px; }
    .inventory-choice input { width: 100%; max-width: 16em; }
    .interface-panel input, .interface-panel select, .interface-panel .interface-script-picker { font: inherit; }
    .interface-panel input[type="number"] { width: 80px; }
    #interfaceLog { position: fixed; z-index: 10001; top: 16px; left: 16px; right: calc(min(560px, 90vw) + 16px); bottom: 16px; overflow-y: auto; color: #f5f5f5; text-shadow: 0 1px 2px #000; overflow-wrap: anywhere; pointer-events: auto; }
    #interfaceLog > div { margin-bottom: 6px; padding: 8px 12px; background: #fffad6ed; color: #47230e; text-shadow: none; border-radius: 8px; font: 14px/1.5 "Noto Sans", sans-serif; }
    @media (max-width: 720px) { #interfaceLog { right: 16px; bottom: 55vh; } #interfaceSidebar.interface-section-open { top: 45vh; height: 55vh; width: 100vw; } }
    .interface-panel .interface-script-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
    .interface-panel ul.interface-script-list { min-height: 24px; padding-bottom: 24px; }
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
    .interface-panel .interface-script-name[draggable] { cursor: grab; }
    .interface-panel .interface-script-list li.interface-tree-drop-marker { box-sizing: border-box; display: block; height: 32px; min-height: 32px; padding: 0; border: 2px dashed #b5812a; background: #f7e3a9; pointer-events: none; }
    .interface-panel .interface-tree-inside-marker { grid-column: 1 / -1; height: 32px; border: 2px dashed #b5812a; border-radius: 4px; background: #f7e3a9; pointer-events: none; }
    .interface-panel input[type="checkbox"] { cursor: default; }
    .interface-panel .interface-script-list li.interface-dragging { opacity: .45; }
    .interface-panel .interface-script-status:empty { display: none; }
    @media (max-width: 520px) { .interface-panel .interface-script-list li { grid-template-columns: minmax(0, 1fr); } }
    .interface-panel .interface-menu-action:disabled { opacity: .45; cursor: default; }
    .interface-panel .interface-tree-children { grid-column: 1 / -1; margin-left: 20px; padding-left: 12px; border-left: 1px solid #d9bd7b; }
    .interface-panel .interface-script-status { opacity: .7; font-size: 14px; }
</style>
<template id="treeNode" parameter="item">
    <li id="{{ item.tree + ':' + (item.node.scriptName || item.node.id) }}" class="interface-sequence-item" ondragover="{{ onTreeDragOver }}" ondrop="{{ onTreeDrop }}" switch="div">
        <div case="item.node.children">
            <input type="checkbox" checked="{{ item.node.enabled !== false }}" onchange="{{ onFolderEnabledChange }}">
            <input type="number" min="0" name="{{ 'interval:' + item.node.id }}" value="{{ autopilotDraft.intervals[item.node.id] ?? 5 }}" title="{{ I18N('AUTOPILOT_INTERVAL') }}" oninput="{{ onAutopilotChange }}" hidden="{{ item.tree !== 'autoTree' || item.depth !== 0 }}">
            <span class="interface-script-name" draggable="true" ondragstart="{{ onTreeDragStart }}">{{ item.node.name || I18N('SCRIPT_SEQUENCE_NAME') }}</span>
            <div class="interface-script-actions interface-tree-tools">
                <button type="button" class="interface-tree-icon" title="{{ I18N('SCRIPT_CONFIGURE') }}" onclick="{{ onFolderToggle }}">&#9998;</button>
                <button type="button" class="interface-tree-icon" title="{{ I18N('SCRIPT_REMOVE_FOLDER') }}" onclick="{{ onRemoveTreeItem }}">&#10005;</button>
                <button type="button" class="interface-tree-icon interface-run" onclick="{{ onManualFolderRun }}" title="{{ I18N('SCRIPT_RUN_CONFIGURED') }}">&#9654;</button>
            </div>
                <div class="interface-folder-edit" hidden="{{ !treeOpen.has(item.tree + ':' + item.node.id) }}">
                    <input type="text" value="{{ item.node.name }}" onchange="{{ onRenameFolder }}">
                    <button type="button" class="interface-tree-icon" title="{{ I18N('SCRIPT_ADD_FOLDER') }}" onclick="{{ onAddFolder }}">&#43;</button>
                </div>
                <ul class="interface-script-list interface-tree-children" hidden="{{ !treeOpen.has(item.tree + ':' + item.node.id) }}" forEach="child of item.node.children" template="treeNode({ node: child, tree: item.tree, depth: item.depth + 1 })" ondragover="{{ onTreeDragOver }}" ondrop="{{ onTreeDrop }}"></ul>
        </div>
        <div case="item.node.scriptName">
            <input type="checkbox" checked="{{ item.tree === 'scriptTree' ? item.node.params?.enabled === true : item.node.enabled !== false }}" onchange="{{ onScriptEnabledChange }}">
            <input type="number" min="0" name="{{ 'interval:' + item.node.scriptName }}" value="{{ autopilotDraft.intervals[item.node.scriptName] ?? 5 }}" title="{{ I18N('AUTOPILOT_INTERVAL') }}" oninput="{{ onAutopilotChange }}" hidden="{{ item.tree !== 'autoTree' || item.depth !== 0 }}">
            <span class="interface-script-name" draggable="true" ondragstart="{{ onTreeDragStart }}">{{ I18N('NAV_' + item.node.scriptName) }}<span class="interface-script-status">{{ incompleteScripts.has(item.node.scriptName) ? " (" + I18N("SCRIPT_INCOMPLETE") + ")" : "" }}</span></span>
            <div class="interface-script-actions">
                <button type="button" class="interface-tree-icon" title="{{ I18N('SCRIPT_CONFIGURE') }}" onclick="{{ onScriptConfigure }}" hidden="{{ item.node.scriptName !== 'INVENTORY_BOXES' && Object.keys(InterfaceScript.getScript(item.node.scriptName).parameter).length === 0 }}">&#9881;</button>
                <button type="button" class="interface-tree-icon interface-run" onclick="{{ onManualScriptRun }}" title="{{ I18N('SCRIPT_RUN_CONFIGURED') }}">&#9654;</button>
                <button type="button" class="interface-tree-icon" title="{{ I18N('SCRIPT_REMOVE_REFERENCE') }}" onclick="{{ onRemoveTreeItem }}" hidden="{{ item.tree === 'scriptTree' }}">&#10005;</button>
            </div>
        </div>
    </li>
</template>
<template id="restartPageNode" parameter="node">
    <li class="{{ node.children ? 'restart-folder' : 'restart-script' }}">
        <label><input type="checkbox" value="{{ restartNodeKey(node) }}" checked="{{ restartPageSelected.has(restartNodeKey(node)) }}" onchange="{{ onRestartPageChange }}"><span>{{ node.scriptName ? I18N('NAV_' + node.scriptName) : (node.name || I18N('SCRIPT_SEQUENCE_NAME')) }}</span></label>
        <ul hidden="{{ !node.children || !restartPageSelected.has(restartNodeKey(node)) }}" forEach="child of node.children || []" template="restartPageNode(child)"></ul>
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
            <div class="interface-menu-row"><button id="restart" type="button" class="interface-menu-action menu__help-support-button" onclick="{{ onMenuClick }}">{{ I18N('NAV_RESTART') }}</button></div>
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
                    <label class="interface-setting"><input type="checkbox" name="hideDonationOffers" checked="{{ userStorage.settingsGet('hideDonationOffers') === true }}">{{ I18N('DISABLE_DONAT') }}</label>
                    <label class="interface-setting"><input type="number" name="messageTTL" min="0" value="{{ userStorage.settingsGet('messageTTL') ?? 0 }}">{{ I18N('MESSAGE_TTL') }}</label>
                    <label class="interface-setting"><input type="number" name="messageLimit" min="1" value="{{ userStorage.settingsGet('messageLimit') ?? 20 }}">{{ I18N('MESSAGE_LIMIT') }}</label>
                    <label class="interface-setting"><input type="checkbox" name="executionLogAutoExport" checked="{{ userStorage.settingsGet('executionLogAutoExport') === true }}">{{ I18N('EXECUTION_LOG_AUTO_EXPORT') }}</label>
                    <label class="interface-setting"><input type="checkbox" name="requestCaptureEnabled" checked="{{ userStorage.settingsGet('requestCaptureEnabled') === true }}">{{ I18N('REQUEST_CAPTURE_ENABLED') }}</label>
                    <label class="interface-setting"><input type="text" name="requestCaptureMethods" value="{{ userStorage.settingsGet('requestCaptureMethods') ?? '' }}">{{ I18N('REQUEST_CAPTURE_METHODS') }}</label>
                    <div class="interface-menu-row"><button type="button" onclick="{{ onRequestCaptureSave }}">{{ I18N('REQUEST_CAPTURE_SAVE') }}</button><button type="button" onclick="{{ onRequestCaptureClear }}">{{ I18N('REQUEST_CAPTURE_CLEAR') }}</button></div>
                </div>
            </form>
        </section>
        <section id="restartSection" class="interface-panel" hidden>
            <form onsubmit="{{ event => event.preventDefault() }}">
                <div class="interface-panel-header">
                    <h2 class="menu__help-title">{{ I18N('NAV_RESTART') }}</h2>
                    <button type="button" class="interface-tree-icon interface-confirm interface-header-run" onclick="{{ onRestartRun }}" title="{{ I18N('NAV_RESTART') }}">&#9654;</button>
                    <button type="button" class="interface-tree-icon interface-cancel" title="{{ I18N('MENU_CLOSE') }}" onclick="{{ onPanelClose }}">&#10005;</button>
                </div>
                <div class="interface-panel-body interface-fixed-settings">
                    <label class="interface-setting"><input type="number" name="rebootCountdown" min="0" step="1" value="{{ userStorage.settingsGet('rebootCountdown') }}" onchange="{{ onRestartSettingChange }}">{{ I18N('REBOOT_COUNTDOWN') }}</label>
                    <label class="interface-setting"><input type="number" name="sessionReloadHours" min="1" max="5" step="1" value="{{ userStorage.settingsGet('sessionReloadHours') }}" onchange="{{ onRestartSettingChange }}">{{ I18N('SCRIPT_OPTION_SESSIONRELOADHOURS') }}</label>
                    <label class="interface-setting"><input type="checkbox" name="restartOnGameModal" checked="{{ userStorage.settingsGet('restartOnGameModal') === true }}" onchange="{{ onRestartSettingChange }}">{{ I18N('RESTART_ON_GAME_MODAL') }}</label>
                    <div class="interface-scroll-area"><ul id="restartPageTree" class="interface-script-picker" forEach="node of sortedRestartScripts()" template="restartPageNode(node)"></ul></div>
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
                <div class="interface-panel-body interface-fixed-settings">
                    <details class="interface-script-picker"><summary>{{ I18N('SCRIPT_ADD_REFERENCE') }}</summary><ul id="picker-startTree" forEach="node of availableScripts('startTree')" template="pickerNode({ node, tree: 'startTree' })"></ul></details>
                    <div class="interface-scroll-area">
                    <ul id="tree-startTree" class="interface-script-list" forEach="node of userStorage.startTree" template="treeNode({ node, tree: 'startTree', depth: 0 })" ondragover="{{ onTreeDragOver }}" ondrop="{{ onTreeDrop }}"></ul>
                    </div>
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
                <div class="interface-panel-body interface-fixed-settings">
                    <p>{{ I18N('AUTOPILOT_DESCRIPTION') }}</p>
                    <label class="interface-setting"><input type="checkbox" name="autopilotEnabled" onchange="{{ onAutopilotChange }}">{{ I18N('AUTOPILOT_ENABLED') }}</label>
                    <label class="interface-setting">{{ I18N('AUTOPILOT_IDLE_MINUTES') }}<input type="number" name="autopilotIdle" min="5" value="5" oninput="{{ onAutopilotChange }}"></label>
                    <details class="interface-script-picker"><summary>{{ I18N('SCRIPT_ADD_REFERENCE') }}</summary><ul id="picker-autoTree" forEach="node of availableScripts('autoTree')" template="pickerNode({ node, tree: 'autoTree' })"></ul></details>
                    <div class="interface-scroll-area">
                    <ul id="tree-autoTree" class="interface-script-list" forEach="node of userStorage.autoTree" template="treeNode({ node, tree: 'autoTree', depth: 0 })" ondragover="{{ onTreeDragOver }}" ondrop="{{ onTreeDrop }}"></ul>
                    </div>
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
            <label class="interface-setting" switch="input,select">
                <input case="entry.type === 'boolean'" type="checkbox" name="{{ entry.name }}" checked="{{ entry.value }}">
                <input case="entry.type !== 'boolean' && entry.type !== 'petOrder' && entry.type !== 'soulMode'" type="{{ entry.type === 'number' ? 'number' : 'text' }}" name="{{ entry.name }}" min="{{ entry.min }}" step="1" value="{{ entry.type === 'object' ? JSON.stringify(entry.value) : entry.value }}">
                <select case="entry.type === 'petOrder'" name="{{ entry.name }}" value="{{ entry.value }}"><option value="leader">{{ I18N('SCRIPT_PET_LEADER') }}</option><option value="balance">{{ I18N('SCRIPT_PET_BALANCE') }}</option><option value="manual">{{ I18N('SCRIPT_PET_MANUAL_MODE') }}</option></select>
                <select case="entry.type === 'soulMode'" name="{{ entry.name }}" value="{{ entry.value }}"><option value="all">{{ I18N('SCRIPT_SOUL_MODE_ALL') }}</option><option value="max">{{ I18N('SCRIPT_SOUL_MODE_MAX') }}</option><option value="evolution">{{ I18N('SCRIPT_SOUL_MODE_EVOLUTION') }}</option><option value="none">{{ I18N('SCRIPT_SOUL_MODE_NONE') }}</option></select>
                <span>{{ I18N(entry.label) }}</span>
            </label>
        </div>
        <button id="heroManualButton" class="interface-action" type="button" hidden onclick="{{ onHeroManualConfigure }}">{{ I18N('SCRIPT_HERO_MANUAL') }}</button>
        <button id="petManualButton" class="interface-action" type="button" hidden onclick="{{ onPetManualConfigure }}">{{ I18N('SCRIPT_PET_MANUAL') }}</button>
        <button id="titanManualButton" class="interface-action" type="button" hidden onclick="{{ onTitanManualConfigure }}">{{ I18N('SCRIPT_TITAN_MANUAL') }}</button>
        <div id="inventoryChoiceSettings" hidden></div>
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
        <div name="hero-skills" class="interface-palette-grid" hidden></div>
        <div name="hero-titan-gift" class="interface-palette-grid" hidden></div>
        <div name="hero-xp" hidden><label class="interface-xp-reserve"><input type="number" min="0" step="1"><span>{{ I18N('SCRIPT_OPTION_RESERVEPOTIONS') }}</span></label><div class="interface-palette-grid"></div></div>
        <div name="rebooting" hidden><p>{{ I18N('REBOOT_CONFIRM_MESSAGE') }}</p><span></span></div>
    </div>
</dialog>
<dialog id="heroPaletteDialog" class="interface-unit-modal">
    <form method="dialog" class="interface-modal-header"><h2>{{ I18N('SCRIPT_HERO_MANUAL') }}</h2><button type="submit" value="go" title="{{ I18N('SCRIPT_SAVE') }}">&#10003;</button><button type="submit" value="cancel" title="{{ I18N('MENU_CLOSE') }}">&#10005;</button></form>
    <div class="interface-modal-body"><div name="hero-upgrade"><div class="interface-palette-grid"></div></div></div>
</dialog>
<dialog id="petPaletteDialog" class="interface-unit-modal">
    <form method="dialog" class="interface-modal-header"><h2>{{ I18N('SCRIPT_PET_MANUAL') }}</h2><button type="submit" value="go" title="{{ I18N('SCRIPT_SAVE') }}">&#10003;</button><button type="submit" value="cancel" title="{{ I18N('MENU_CLOSE') }}">&#10005;</button></form>
    <div class="interface-modal-body"><div name="pet-upgrade"><div class="interface-palette-grid"></div></div></div>
</dialog>
<dialog id="titanPaletteDialog" class="interface-unit-modal">
    <form method="dialog" class="interface-modal-header"><h2>{{ I18N('SCRIPT_TITAN_MANUAL') }}</h2><button type="submit" value="go" title="{{ I18N('SCRIPT_SAVE') }}">&#10003;</button><button type="submit" value="cancel" title="{{ I18N('MENU_CLOSE') }}">&#10005;</button></form>
    <div class="interface-modal-body"><div name="titan-upgrade"><div class="interface-palette-grid"></div></div></div>
</dialog>
<aside id="interfaceLog" hidden aria-label="{{ I18N('MESSAGE_LOG') }}" aria-live="polite"></aside>

`;
    //#endregion

    //#region Interface layout
    let logo, sidebar;
    while (!(logo = document.querySelector('.layout-header__logo-hw')) || !(sidebar = document.querySelector('.sidebar')))
        await new Promise(resolve => setTimeout(resolve, 100));
    logo.afterTemplate(`
        <div id="interfaceMessage" style="flex: 1; height: 0; min-width: 0; position: relative; z-index: 100; overflow: visible; cursor: pointer"><div id="interfaceMessageContent"></div></div>
        <nav class="layout-nav" id="interfaceNav">
            <ul class="user-control-list"><li class="user-control-list-item">
                <button type="button" class="user-control-lang-button" onclick="{{ onInterfaceToggle }}">
                    <span class="user-control-lang-button-label">&#9208;&#9654;</span>
                </button>
            </li></ul>
        </nav>`, (code, callback) => eval(code));
    sidebar.afterTemplate(menuTemplate, (code, callback) => eval(code));
    palettePreparationTask = new Task().callFunction(prepareUnitPalettes).repeatWhile(() => Object.values(paletteStates).some(state => !state.ready), 2000).start();
    document.addEventListener('dragend', () => { clearTreeDropPreview(); treeDrag = null; });
    document.getElementById('interfaceSidebar').addEventListener('dragleave', event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) clearTreeDropPreview();
    });
    document.addEventListener('dragover', event => {
        if (treeDrag && !document.getElementById('interfaceSidebar').contains(event.target)) clearTreeDropPreview();
    }, true);
    currentLog = new MessageLog(document.getElementById('interfaceMessageContent'), 0, { overwrite: false });
    currentLog.setLimit(userStorage.settingsGet('messageLimit') ?? 20);
    document.getElementById('interfaceMessage').addEventListener('click', () => currentLog.clear());
    messageLog = new MessageLog(document.getElementById('interfaceLog'), userStorage.settingsGet('messageTTL') ?? 0);
    updateLogButtons();
    for (const type of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'])
        document.addEventListener(type, event => Events.send('playerActivity', event), { passive: true });
    executionTasks.start('startup');
    document.querySelector('.sidebar__overlay')?.addEventListener('click', () => {
        if (document.getElementById('interfaceSidebar').classList.contains('sidebar_open')) onInterfaceToggle();
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && document.getElementById('interfaceSidebar').classList.contains('sidebar_open')) onInterfaceToggle();
    });
    //#endregion

})();
