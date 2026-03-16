/**
 * Content script — orchestrator for RTL/LTR Text Direction Fixer.
 *
 * Reads user preferences from chrome.storage, runs the initial page scan,
 * sets up a MutationObserver for dynamic content, and listens for messages
 * from the popup.
 */
(() => {
    'use strict';

    const DEFAULTS = {
        enabled: true,
        autoDetect: true,
        debugMode: true,
        specificToggleShortcut: 'Ctrl+Shift+F',
        applyDetectedShortcut: 'F',
        fixPageShortcut: 'Ctrl+Alt+F',
        excludedDomains: []
    };

    let settings = { ...DEFAULTS };
    let observer = null;
    let debounceTimer = null;
    let initialRescanTimers = [];
    let periodicScanTimer = null;
    let routeHooksInstalled = false;

    const MODIFIER_KEYS = new Set(['Control', 'Shift', 'Alt', 'Meta']);

    function normalizeShortcut(shortcut) {
        if (!shortcut || typeof shortcut !== 'string') return '';

        const rawParts = shortcut
            .split('+')
            .map(p => p.trim())
            .filter(Boolean);

        let hasCtrl = false;
        let hasAlt = false;
        let hasShift = false;
        let hasMeta = false;
        let key = '';

        for (const part of rawParts) {
            const p = part.toLowerCase();
            if (p === 'ctrl' || p === 'control') {
                hasCtrl = true;
                continue;
            }
            if (p === 'alt' || p === 'option') {
                hasAlt = true;
                continue;
            }
            if (p === 'shift') {
                hasShift = true;
                continue;
            }
            if (p === 'meta' || p === 'cmd' || p === 'command') {
                hasMeta = true;
                continue;
            }
            key = part.length === 1 ? part.toUpperCase() : part;
        }

        const parts = [];
        if (hasCtrl) parts.push('Ctrl');
        if (hasAlt) parts.push('Alt');
        if (hasShift) parts.push('Shift');
        if (hasMeta) parts.push('Meta');
        if (key) parts.push(key);
        return parts.join('+');
    }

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
        if (!key) return '';
        if (key === ' ') key = 'Space';
        key = key.length === 1 ? key.toUpperCase() : key;
        parts.push(key);

        return parts.join('+');
    }

    function matchesShortcut(event, configuredShortcut) {
        const normalizedConfigured = normalizeShortcut(configuredShortcut);
        if (!normalizedConfigured) return false;
        return eventToShortcut(event) === normalizedConfigured;
    }

    function isEditableTarget(target) {
        if (!(target instanceof HTMLElement)) return false;
        if (target.isContentEditable) return true;
        return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
    }

    function debugLog(...args) {
        if (!settings.debugMode) return;
        console.debug('[RTL/LTR Fixer]', ...args);
    }

    function applyDebugMode() {
        if (typeof DomFixer.setDebugMode === 'function') {
            DomFixer.setDebugMode(settings.debugMode);
        }
        if (typeof SpecificToggle !== 'undefined' && typeof SpecificToggle.setDebugMode === 'function') {
            SpecificToggle.setDebugMode(settings.debugMode);
        }
    }

    function shouldAutoRun() {
        return settings.enabled && settings.autoDetect;
    }

    /* ------------------------------------------------------------------ */
    /*  MutationObserver with debounce                                     */
    /* ------------------------------------------------------------------ */

    function handleMutations(mutations) {
        if (!shouldAutoRun()) return;

        // Collect added nodes across all mutation records
        const addedNodes = [];
        for (const mutation of mutations) {
            for (const node of mutation.addedNodes) {
                // Skip nodes we just inserted (our direction spans)
                if (node.nodeType === Node.ELEMENT_NODE && node.hasAttribute && node.hasAttribute('data-rtl-fixed')) {
                    continue;
                }
                addedNodes.push(node);
            }

            if (mutation.type === 'characterData' && mutation.target) {
                addedNodes.push(mutation.target);
            }
        }

        if (addedNodes.length === 0) return;

        // Debounce: batch mutations within 300ms
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
            debugLog('Processing mutation batch', { nodes: addedNodes.length });
            DomFixer.scanNodes(addedNodes);
        }, 300);
    }

    function startObserver() {
        if (observer) return;
        observer = new MutationObserver(handleMutations);
        observer.observe(document.body, {
            childList: true,
            subtree: true,
            characterData: true
        });
    }

    function stopObserver() {
        if (observer) {
            observer.disconnect();
            observer = null;
        }
        clearTimeout(debounceTimer);
    }

    function runFullScan(reason) {
        if (!shouldAutoRun()) return;
        debugLog('Full scan', { reason });
        DomFixer.scanPage();
    }

    function clearInitialRescans() {
        for (const timer of initialRescanTimers) {
            clearTimeout(timer);
        }
        initialRescanTimers = [];
    }

    function scheduleInitialRescans(reason) {
        clearInitialRescans();
        const delays = [300, 1500, 3000];

        for (const delayMs of delays) {
            const timer = setTimeout(() => {
                runFullScan(`${reason}-delayed-${delayMs}ms`);
            }, delayMs);
            initialRescanTimers.push(timer);
        }
    }

    function startPeriodicRescan() {
        if (periodicScanTimer) return;
        periodicScanTimer = setInterval(() => {
            if (!shouldAutoRun()) return;
            if (document.visibilityState !== 'visible') return;
            runFullScan('periodic-visible-check');
        }, 5000);
    }

    function stopPeriodicRescan() {
        if (!periodicScanTimer) return;
        clearInterval(periodicScanTimer);
        periodicScanTimer = null;
    }

    function setupRouteHooks() {
        if (routeHooksInstalled) return;
        routeHooksInstalled = true;

        const scheduleRouteScan = (reason) => {
            if (!shouldAutoRun()) return;
            scheduleInitialRescans(reason);
            runFullScan(`${reason}-immediate`);
        };

        const originalPushState = history.pushState;
        history.pushState = function (...args) {
            const result = originalPushState.apply(this, args);
            scheduleRouteScan('route-pushState');
            return result;
        };

        const originalReplaceState = history.replaceState;
        history.replaceState = function (...args) {
            const result = originalReplaceState.apply(this, args);
            scheduleRouteScan('route-replaceState');
            return result;
        };

        window.addEventListener('popstate', () => {
            scheduleRouteScan('route-popstate');
        });

        window.addEventListener('hashchange', () => {
            scheduleRouteScan('route-hashchange');
        });
    }

    function handleInputDirection(event) {
        if (!shouldAutoRun()) return;
        const target = event.target;
        if (!(target instanceof HTMLElement)) return;
        if (target.nodeName !== 'TEXTAREA' && target.nodeName !== 'INPUT') return;
        debugLog('Input direction check', { node: target.nodeName });
        DomFixer.fixElement(target);
    }

    function handleCustomShortcuts(event) {
        if (!settings.enabled) return;

        const target = event.target;
        const toggleShortcut = settings.specificToggleShortcut;
        const applyShortcut = settings.applyDetectedShortcut;
        const fixPageShortcut = settings.fixPageShortcut;

        if (matchesShortcut(event, toggleShortcut)) {
            event.preventDefault();
            event.stopPropagation();
            if (typeof SpecificToggle !== 'undefined' && typeof SpecificToggle.toggle === 'function') {
                const enabledNow = SpecificToggle.toggle();
                debugLog('specific-toggle changed from custom shortcut', {
                    shortcut: normalizeShortcut(toggleShortcut),
                    enabled: enabledNow
                });
            }
            return;
        }

        if (matchesShortcut(event, fixPageShortcut)) {
            if (isEditableTarget(target)) return;

            event.preventDefault();
            event.stopPropagation();

            runFullScan('shortcut-fix-page');
            scheduleInitialRescans('shortcut-fix-page');
            debugLog('fix-page shortcut', {
                shortcut: normalizeShortcut(fixPageShortcut)
            });
            return;
        }

        // Toggle-selection shortcut: first try selected text, fallback to current specific-toggle element.
        if (
            matchesShortcut(event, applyShortcut)
        ) {
            // Allow single-key shortcuts like F unless user is typing.
            if (isEditableTarget(target)) return;

            event.preventDefault();
            event.stopPropagation();

            let applied = false;

            // First priority: toggle current selected text direction.
            if (typeof DomFixer.toggleCurrentSelectionDirection === 'function') {
                applied = DomFixer.toggleCurrentSelectionDirection();
            }

            // Fallback: toggle currently focused specific-toggle element.
            if (
                !applied &&
                typeof SpecificToggle !== 'undefined' &&
                typeof SpecificToggle.isEnabled === 'function' &&
                SpecificToggle.isEnabled() &&
                typeof SpecificToggle.toggleCurrentElementDirection === 'function'
            ) {
                applied = SpecificToggle.toggleCurrentElementDirection();
            }

            debugLog('toggle-direction shortcut', {
                shortcut: normalizeShortcut(applyShortcut),
                applied
            });
        }
    }

    /* ------------------------------------------------------------------ */
    /*  Message handler (from popup)                                       */
    /* ------------------------------------------------------------------ */

    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
        switch (message.action) {
            case 'fixPage':
                debugLog('Manual fixPage trigger');
                DomFixer.scanPage();
                scheduleInitialRescans('manual-fix-page');
                sendResponse({ status: 'done' });
                break;

            case 'fixSelection': {
                const fixed = typeof DomFixer.fixCurrentSelection === 'function'
                    ? DomFixer.fixCurrentSelection(message.selectionText)
                    : false;
                debugLog('Selection fix', { fixed });
                sendResponse({ status: fixed ? 'done' : 'skipped' });
                break;
            }

            case 'toggle':
                settings.enabled = message.enabled;
                if (!settings.enabled) {
                    stopObserver();
                    stopPeriodicRescan();
                    clearInitialRescans();
                } else if (settings.autoDetect) {
                    startObserver();
                    startPeriodicRescan();
                }
                sendResponse({ status: 'ok' });
                break;

            case 'toggleAuto':
                settings.autoDetect = message.autoDetect;
                if (shouldAutoRun()) {
                    startObserver();
                    startPeriodicRescan();
                    scheduleInitialRescans('toggle-auto-on');
                } else {
                    stopObserver();
                    stopPeriodicRescan();
                    clearInitialRescans();
                }
                sendResponse({ status: 'ok' });
                break;

            case 'toggleDebug':
                settings.debugMode = message.debugMode;
                applyDebugMode();
                debugLog('Debug mode changed', { debugMode: settings.debugMode });
                sendResponse({ status: 'ok' });
                break;

            case 'toggleSpecificMode': {
                if (typeof SpecificToggle === 'undefined' || typeof SpecificToggle.toggle !== 'function') {
                    sendResponse({ status: 'unavailable' });
                    break;
                }
                const enabledNow = SpecificToggle.toggle();
                debugLog('specific-toggle changed', { enabled: enabledNow });
                sendResponse({ status: enabledNow ? 'enabled' : 'disabled' });
                break;
            }

            case 'getStatus':
                sendResponse({
                    enabled: settings.enabled,
                    autoDetect: settings.autoDetect
                });
                break;
        }
        return true; // keep message channel open for async sendResponse
    });

    /* ------------------------------------------------------------------ */
    /*  Initialization                                                     */
    /* ------------------------------------------------------------------ */

    function init() {
        chrome.storage.sync.get(DEFAULTS, (stored) => {
            settings = { ...DEFAULTS, ...stored };
            applyDebugMode();
            debugLog('Initialized settings', settings);

            // Check if current domain is excluded
            const currentDomain = location.hostname;
            if (settings.excludedDomains.includes(currentDomain)) {
                return; // Do nothing on excluded domains
            }

            if (!settings.enabled) return;

            // Run initial scan if auto-detect is on
            if (settings.autoDetect) {
                debugLog('Auto scan start');
                DomFixer.scanPage();
                startObserver();
                startPeriodicRescan();
                scheduleInitialRescans('init');
            }

            setupRouteHooks();
        });
    }

    document.addEventListener('input', handleInputDirection, true);
    document.addEventListener('change', handleInputDirection, true);
    document.addEventListener('keydown', handleCustomShortcuts, true);

    chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== 'sync') return;

        if (Object.prototype.hasOwnProperty.call(changes, 'specificToggleShortcut')) {
            settings.specificToggleShortcut = changes.specificToggleShortcut.newValue || DEFAULTS.specificToggleShortcut;
        }
        if (Object.prototype.hasOwnProperty.call(changes, 'applyDetectedShortcut')) {
            settings.applyDetectedShortcut = changes.applyDetectedShortcut.newValue || DEFAULTS.applyDetectedShortcut;
        }
        if (Object.prototype.hasOwnProperty.call(changes, 'fixPageShortcut')) {
            settings.fixPageShortcut = changes.fixPageShortcut.newValue || DEFAULTS.fixPageShortcut;
        }
        if (Object.prototype.hasOwnProperty.call(changes, 'debugMode')) {
            settings.debugMode = changes.debugMode.newValue;
            applyDebugMode();
        }
        if (Object.prototype.hasOwnProperty.call(changes, 'enabled')) {
            settings.enabled = Boolean(changes.enabled.newValue);
        }
        if (Object.prototype.hasOwnProperty.call(changes, 'autoDetect')) {
            settings.autoDetect = Boolean(changes.autoDetect.newValue);
        }
    });

    // Wait for body to exist (should already exist since we run at document_idle)
    if (document.body) {
        init();
    } else {
        document.addEventListener('DOMContentLoaded', init);
    }
})();
