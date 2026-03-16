/**
 * Popup script — controls the extension popup UI.
 *
 * Reads current state from chrome.storage, updates toggle switches, and
 * sends messages to the active tab's content script.
 */
(() => {
    'use strict';

    const enableToggle = document.getElementById('enableToggle');
    const autoToggle = document.getElementById('autoToggle');
    const debugToggle = document.getElementById('debugToggle');
    const fixPageBtn = document.getElementById('fixPageBtn');
    const openOptions = document.getElementById('openOptions');

    /* ------------------------------------------------------------------ */
    /*  Load saved state                                                   */
    /* ------------------------------------------------------------------ */

    chrome.storage.sync.get({ enabled: true, autoDetect: true, debugMode: true }, (data) => {
        enableToggle.checked = data.enabled;
        autoToggle.checked = data.autoDetect;
        debugToggle.checked = data.debugMode;
        updateUI();
    });

    /* ------------------------------------------------------------------ */
    /*  UI helpers                                                         */
    /* ------------------------------------------------------------------ */

    function updateUI() {
        const isEnabled = enableToggle.checked;
        autoToggle.disabled = !isEnabled;
        debugToggle.disabled = !isEnabled;
        fixPageBtn.disabled = !isEnabled;
    }

    /** Send a message to the content script in the active tab. */
    function sendToActiveTab(message) {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            if (tabs[0]?.id) {
                chrome.tabs.sendMessage(tabs[0].id, message);
            }
        });
    }

    /* ------------------------------------------------------------------ */
    /*  Event handlers                                                     */
    /* ------------------------------------------------------------------ */

    enableToggle.addEventListener('change', () => {
        const enabled = enableToggle.checked;
        chrome.storage.sync.set({ enabled });
        sendToActiveTab({ action: 'toggle', enabled });
        updateUI();
    });

    autoToggle.addEventListener('change', () => {
        const autoDetect = autoToggle.checked;
        chrome.storage.sync.set({ autoDetect });
        sendToActiveTab({ action: 'toggleAuto', autoDetect });
    });

    debugToggle.addEventListener('change', () => {
        const debugMode = debugToggle.checked;
        chrome.storage.sync.set({ debugMode });
        sendToActiveTab({ action: 'toggleDebug', debugMode });
    });

    fixPageBtn.addEventListener('click', () => {
        sendToActiveTab({ action: 'fixPage' });
    });

    openOptions.addEventListener('click', (e) => {
        e.preventDefault();
        chrome.runtime.openOptionsPage();
    });
})();
