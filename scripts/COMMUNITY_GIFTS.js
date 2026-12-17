async ({ report, token, changed }) => {
        const result = await bridge.get('https://community.hero-wars.com/api/posts/published?page=1');
        if (token.stopped) return;
        const posts = result?.data;
        if (!Array.isArray(posts)) throw new Error('SCRIPT_API_ERROR');
        let processed;
        try { processed = JSON.parse(userStorage.get('communityBonusGiftIds') || '[]'); } catch { processed = []; }
        const done = new Set(Array.isArray(processed) ? processed.map(String) : []);
        const candidates = [];
        for (const post of posts) for (const block of post.attributes?.body ?? []) {
            const doc = new DOMParser().parseFromString(String(block?.data?.text ?? ''), 'text/html');
            for (const link of doc.querySelectorAll('a[href]')) {
                try {
                    const url = new URL(link.href);
                    if (url.protocol === 'https:' && (url.searchParams.has('gift_id') ||
                        (url.hostname === 'herowars.me' && /bonus|gift|energy|claim|free box/i.test(doc.body.textContent || '')))) candidates.push(url);
                } catch { /* Ignore malformed links. */ }
            }
        }
        let claimed = 0, attempted = 0;
        const seen = new Set();
        for (const url of candidates) {
            if (token.stopped || attempted >= 10) break;
            let id = url.searchParams.get('gift_id');
            if (!id && url.hostname === 'herowars.me') {
                try {
                    const resolved = await bridge.get(url.href, { includeFinalUrl: true });
                    id = new URL(resolved.finalUrl).searchParams.get('gift_id');
                } catch (error) { console.warn('Unable to resolve Community bonus link', error); continue; }
            }
            if (token.stopped) break;
            if (!id || done.has(id) || seen.has(id)) continue;
            seen.add(id);
            attempted++;
            await gameApi.call('registration', { user: { referrer: {} }, giftId: id },
                { cookie: window?.NXAppInfo?.session_id || null });
            done.add(id);
            userStorage.set('communityBonusGiftIds', JSON.stringify([...done].slice(-200)));
            claimed++;
            report('SCRIPT_COMMUNITY_GIFTS_COLLECTED', `${claimed}/${candidates.length}`, { logOnly: true });
        }
        if (!token.stopped) {
            report('SCRIPT_COMMUNITY_GIFTS_COLLECTED', `${claimed}/${candidates.length}`);
        }
}
