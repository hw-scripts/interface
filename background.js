chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'interfaceService.request') {
        const { requestId, method, args } = message;
        if (method === 'SAVE_EXECUTION_LOG') {
            const [filename, content] = args;
            if (typeof filename !== 'string' || !/^[^\\/:*?"<>|\x00-\x1f]+\.txt$/.test(filename) || typeof content !== 'string') {
                sendResponse({ requestId, data: null, error: 'Invalid execution log' });
                return;
            }
            let downloadId;
            let finished = false;
            const finish = (data, error = null) => {
                if (finished) return;
                finished = true;
                chrome.downloads.onChanged.removeListener(onChanged);
                sendResponse({ requestId, data, error });
            };
            const onChanged = delta => {
                if (delta.id !== downloadId || !delta.state) return;
                if (delta.state.current === 'complete') finish({ completed: true });
                else if (delta.state.current === 'interrupted') finish(null, 'Download interrupted');
            };
            chrome.downloads.onChanged.addListener(onChanged);
            chrome.downloads.download({
                url: `data:text/plain;charset=utf-8,${encodeURIComponent('\uFEFF' + content)}`,
                filename, conflictAction: 'uniquify', saveAs: false
            }).then(async id => {
                downloadId = id;
                const [item] = await chrome.downloads.search({ id });
                if (item?.state === 'complete') finish({ completed: true });
                else if (!item || item.state === 'interrupted') finish(null, 'Download interrupted');
            }).catch(error => finish(null, error.message));
            return true;
        }
        if (method !== 'GET' && method !== 'POST') {
            sendResponse({ requestId, data: null, error: `Unsupported method: ${method}` });
            return;
        }

        Promise.resolve()
            .then(() => {
                const [url, options] = args;
                const { includeFinalUrl, ...fetchOptions } = options || {};
                return fetch(url, { ...fetchOptions, method }).then(response => ({ response, includeFinalUrl }));
            })
            .then(async ({ response, includeFinalUrl }) => {
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const contentType = (response.headers.get('content-type') || '')
                    .split(';')[0].trim().toLowerCase();
                const text = await response.text();
                const data = !text ? {} : contentType === 'application/json' || contentType.endsWith('+json')
                    ? JSON.parse(text)
                    : text;
                return includeFinalUrl ? { data, finalUrl: response.url } : data;
            })
            .then(data => sendResponse({ requestId, data, error: null }))
            .catch(error => sendResponse({ requestId, data: null, error: error.message }));

        return true;
    }
    return;
});

