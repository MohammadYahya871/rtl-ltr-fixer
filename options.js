/**
 * Options page script — manage domain exclusions.
 *
 * Reads and writes the excludedDomains array in chrome.storage.sync.
 */
(() => {
    'use strict';

    const DEFAULT_SHORTCUTS = {
        specificToggleShortcut: 'Ctrl+Shift+F',
        applyDetectedShortcut: 'F',
        fixPageShortcut: 'Ctrl+Alt+F'
    };

    const MODIFIER_KEYS = new Set(['Control', 'Shift', 'Alt', 'Meta']);

    const domainInput = document.getElementById('domainInput');
    const addBtn = document.getElementById('addBtn');
    const domainList = document.getElementById('domainList');
    const specificToggleShortcutInput = document.getElementById('specificToggleShortcut');
    const applyDetectedShortcutInput = document.getElementById('applyDetectedShortcut');
    const fixPageShortcutInput = document.getElementById('fixPageShortcut');
    const resetShortcutsBtn = document.getElementById('resetShortcutsBtn');

    let excludedDomains = [];
    let shortcuts = { ...DEFAULT_SHORTCUTS };

    function eventToShortcut(event) {
        if (!event || MODIFIER_KEYS.has(event.key)) return '';

        const parts = [];
        if (event.ctrlKey) parts.push('Ctrl');
        if (event.altKey) parts.push('Alt');
        if (event.shiftKey) parts.push('Shift');
        if (event.metaKey) parts.push('Meta');

        let key = '';
        if (typeof event.code === 'string') {
            const keyCodeMatch = event.code.match(/^Key([A-Z])$/);
            const digitCodeMatch = event.code.match(/^Digit([0-9])$/);
            if (keyCodeMatch) {
                key = keyCodeMatch[1];
            } else if (digitCodeMatch) {
                key = digitCodeMatch[1];
            }
        }

        if (!key) {
            key = event.key;
        }
        if (key === ' ') key = 'Space';
        key = key.length === 1 ? key.toUpperCase() : key;
        parts.push(key);

        return parts.join('+');
    }

    function normalizeShortcut(shortcut) {
        if (!shortcut || typeof shortcut !== 'string') return '';

        const rawParts = shortcut
            .split('+')
            .map(part => part.trim())
            .filter(Boolean);

        let hasCtrl = false;
        let hasAlt = false;
        let hasShift = false;
        let hasMeta = false;
        let key = '';

        for (const raw of rawParts) {
            const lower = raw.toLowerCase();
            if (lower === 'ctrl' || lower === 'control') {
                hasCtrl = true;
                continue;
            }
            if (lower === 'alt' || lower === 'option') {
                hasAlt = true;
                continue;
            }
            if (lower === 'shift') {
                hasShift = true;
                continue;
            }
            if (lower === 'meta' || lower === 'cmd' || lower === 'command') {
                hasMeta = true;
                continue;
            }
            key = raw.length === 1 ? raw.toUpperCase() : raw;
        }

        const parts = [];
        if (hasCtrl) parts.push('Ctrl');
        if (hasAlt) parts.push('Alt');
        if (hasShift) parts.push('Shift');
        if (hasMeta) parts.push('Meta');
        if (key) parts.push(key);
        return parts.join('+');
    }

    function renderShortcuts() {
        specificToggleShortcutInput.value = normalizeShortcut(shortcuts.specificToggleShortcut) || DEFAULT_SHORTCUTS.specificToggleShortcut;
        applyDetectedShortcutInput.value = normalizeShortcut(shortcuts.applyDetectedShortcut) || DEFAULT_SHORTCUTS.applyDetectedShortcut;
        fixPageShortcutInput.value = normalizeShortcut(shortcuts.fixPageShortcut) || DEFAULT_SHORTCUTS.fixPageShortcut;
    }

    function saveShortcuts() {
        chrome.storage.sync.set({
            specificToggleShortcut: shortcuts.specificToggleShortcut,
            applyDetectedShortcut: shortcuts.applyDetectedShortcut,
            fixPageShortcut: shortcuts.fixPageShortcut
        });
    }

    function handleShortcutCapture(event, keyName) {
        event.preventDefault();
        event.stopPropagation();

        const shortcut = eventToShortcut(event);
        if (!shortcut) return;

        shortcuts[keyName] = shortcut;
        renderShortcuts();
        saveShortcuts();
    }

    /* ------------------------------------------------------------------ */
    /*  Rendering                                                          */
    /* ------------------------------------------------------------------ */

    function render() {
        domainList.textContent = '';

        if (excludedDomains.length === 0) {
            const li = document.createElement('li');
            li.className = 'empty-message';
            li.textContent = 'No excluded domains yet.';
            domainList.appendChild(li);
            return;
        }

        for (const domain of excludedDomains) {
            const li = document.createElement('li');

            const span = document.createElement('span');
            span.textContent = domain;
            li.appendChild(span);

            const btn = document.createElement('button');
            btn.className = 'remove-btn';
            btn.textContent = 'Remove';
            btn.addEventListener('click', () => removeDomain(domain));
            li.appendChild(btn);

            domainList.appendChild(li);
        }
    }

    /* ------------------------------------------------------------------ */
    /*  Domain management                                                  */
    /* ------------------------------------------------------------------ */

    function saveDomains() {
        chrome.storage.sync.set({ excludedDomains }, render);
    }

    function addDomain() {
        // Sanitize: trim, lowercase, strip protocol and path
        let raw = domainInput.value.trim().toLowerCase();
        if (!raw) return;

        // Strip protocol if pasted
        raw = raw.replace(/^https?:\/\//, '');
        // Strip path/query
        raw = raw.split('/')[0];
        // Strip port
        raw = raw.split(':')[0];

        if (!raw || excludedDomains.includes(raw)) {
            domainInput.value = '';
            return;
        }

        excludedDomains.push(raw);
        domainInput.value = '';
        saveDomains();
    }

    function removeDomain(domain) {
        excludedDomains = excludedDomains.filter(d => d !== domain);
        saveDomains();
    }

    /* ------------------------------------------------------------------ */
    /*  Events                                                             */
    /* ------------------------------------------------------------------ */

    addBtn.addEventListener('click', addDomain);

    domainInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') addDomain();
    });

    specificToggleShortcutInput.addEventListener('keydown', (event) => {
        handleShortcutCapture(event, 'specificToggleShortcut');
    });

    applyDetectedShortcutInput.addEventListener('keydown', (event) => {
        handleShortcutCapture(event, 'applyDetectedShortcut');
    });

    fixPageShortcutInput.addEventListener('keydown', (event) => {
        handleShortcutCapture(event, 'fixPageShortcut');
    });

    resetShortcutsBtn.addEventListener('click', () => {
        shortcuts = { ...DEFAULT_SHORTCUTS };
        renderShortcuts();
        saveShortcuts();
    });

    /* ------------------------------------------------------------------ */
    /*  Init                                                               */
    /* ------------------------------------------------------------------ */

    chrome.storage.sync.get({
        excludedDomains: [],
        ...DEFAULT_SHORTCUTS
    }, (data) => {
        excludedDomains = data.excludedDomains;
        shortcuts = {
            specificToggleShortcut: normalizeShortcut(data.specificToggleShortcut) || DEFAULT_SHORTCUTS.specificToggleShortcut,
            applyDetectedShortcut: normalizeShortcut(data.applyDetectedShortcut) || DEFAULT_SHORTCUTS.applyDetectedShortcut,
            fixPageShortcut: normalizeShortcut(data.fixPageShortcut) || DEFAULT_SHORTCUTS.fixPageShortcut
        };
        render();
        renderShortcuts();
    });
})();
