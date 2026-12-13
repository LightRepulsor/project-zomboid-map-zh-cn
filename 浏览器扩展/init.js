'use strict';
globalThis.PZZH = Object.create(null);
PZZH.settings = chrome.storage.local.get({ enabled: true });
PZZH.isMap = location.pathname === '/';
PZZH.isItems = /^\/items(?:\/|$)/.test(location.pathname);
PZZH.normalize = s => String(s).replace(/[\s\u00a0]+/gu, ' ').trim();
