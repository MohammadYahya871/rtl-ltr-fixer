/**
 * Background service worker.
 *
 * Adds a browser context-menu item to fix only the currently selected text.
 */
(() => {
    'use strict';

    const MENU_ID = 'rtl-ltr-fix-selected-text';

    function createContextMenu() {
        chrome.contextMenus.removeAll(() => {
            chrome.contextMenus.create({
                id: MENU_ID,
                title: 'Fix selected text direction',
                contexts: ['selection']
            });
        });
    }

    chrome.runtime.onInstalled.addListener(() => {
        createContextMenu();
    });

    chrome.runtime.onStartup.addListener(() => {
        createContextMenu();
    });

    chrome.contextMenus.onClicked.addListener((info, tab) => {
        if (info.menuItemId !== MENU_ID) return;
        if (!tab || typeof tab.id !== 'number') return;

        chrome.tabs.sendMessage(
            tab.id,
            {
                action: 'fixSelection',
                selectionText: info.selectionText || ''
            },
            () => {
                // Ignore pages where content scripts cannot run (e.g., chrome:// pages).
                void chrome.runtime.lastError;
            }
        );
    });

})();
