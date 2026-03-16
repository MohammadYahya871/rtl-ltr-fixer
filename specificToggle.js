/**
 * specificToggle mode.
 *
 * - Keyboard command toggles mode on/off.
 * - Hover highlights the element under cursor.
 * - Wheel up moves to parent.
 * - Wheel down moves to child under cursor (if any).
 * - Click toggles element direction (rtl/ltr).
 */
const SpecificToggle = (() => {
    'use strict';

    let enabled = false;
    let debugMode = true;
    let currentElement = null;
    let lastPointer = { x: 0, y: 0 };

    let overlay = null;
    let badge = null;

    function debugLog(...args) {
        if (!debugMode) return;
        console.debug('[RTL/LTR Fixer][specific-toggle]', ...args);
    }

    function setDebugMode(enabledFlag) {
        debugMode = Boolean(enabledFlag);
    }

    function ensureUi() {
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = '__rtl_ltr_specific_overlay';
            Object.assign(overlay.style, {
                position: 'fixed',
                inset: '0 auto auto 0',
                width: '0',
                height: '0',
                pointerEvents: 'none',
                zIndex: '2147483646',
                border: '2px solid #32d1ff',
                borderRadius: '10px',
                boxShadow: '0 0 0 1px rgba(50,209,255,0.25), 0 10px 35px rgba(0,0,0,0.22)',
                background: 'linear-gradient(180deg, rgba(50,209,255,0.09), rgba(50,209,255,0.02))',
                transition: 'all 120ms ease-out'
            });
            document.documentElement.appendChild(overlay);
        }

        if (!badge) {
            badge = document.createElement('div');
            badge.id = '__rtl_ltr_specific_badge';
            Object.assign(badge.style, {
                position: 'fixed',
                left: '0',
                top: '0',
                transform: 'translate3d(0,0,0)',
                pointerEvents: 'none',
                zIndex: '2147483647',
                padding: '8px 10px',
                borderRadius: '10px',
                color: '#e6f7ff',
                font: '600 12px/1.2 "Segoe UI", sans-serif',
                letterSpacing: '0.2px',
                background: 'rgba(16,22,35,0.92)',
                border: '1px solid rgba(80,187,255,0.55)',
                boxShadow: '0 8px 28px rgba(0,0,0,0.35)',
                backdropFilter: 'blur(6px)',
                transition: 'all 120ms ease-out'
            });
            document.documentElement.appendChild(badge);
        }
    }

    function hideUi() {
        if (overlay) {
            overlay.style.width = '0';
            overlay.style.height = '0';
            overlay.style.opacity = '0';
        }
        if (badge) {
            badge.style.opacity = '0';
            badge.textContent = '';
        }
    }

    function getElementAtPointer(x, y) {
        const el = document.elementFromPoint(x, y);
        if (!(el instanceof HTMLElement)) return null;
        if (el === overlay || el === badge) return null;
        return el;
    }

    function getDirectionLabel(el) {
        const explicitDir = (el.getAttribute('dir') || '').toLowerCase();
        const computedDir = getComputedStyle(el).direction;
        if (explicitDir === 'rtl' || explicitDir === 'ltr') {
            return `${explicitDir} (explicit)`;
        }
        return `${computedDir} (computed)`;
    }

    function getDirectTextForAnalysis(el) {
        if (el instanceof HTMLTextAreaElement) return el.value || '';
        if (el instanceof HTMLInputElement) {
            const type = (el.getAttribute('type') || 'text').toLowerCase();
            const supported = new Set(['text', 'search', 'email', 'url', 'tel']);
            return supported.has(type) ? (el.value || '') : '';
        }

        let result = '';
        for (const child of el.childNodes) {
            if (child.nodeType !== Node.TEXT_NODE) continue;
            const text = child.textContent || '';
            if (!text.trim()) continue;
            result += (result ? ' ' : '') + text;
        }
        return result;
    }

    function getDetectedDirectionInfo(el) {
        if (typeof DirectionDetector === 'undefined') return null;
        const text = getDirectTextForAnalysis(el).trim();
        if (!text) return null;
        const analysis = DirectionDetector.analyzeText(text);
        if (!analysis || !analysis.dominantDir) return null;
        return {
            dominantDir: analysis.dominantDir,
            rtlCount: analysis.rtlCount,
            ltrCount: analysis.ltrCount
        };
    }

    function renderCurrentElement() {
        if (!enabled || !currentElement || !currentElement.isConnected) {
            hideUi();
            return;
        }

        const rect = currentElement.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) {
            hideUi();
            return;
        }

        ensureUi();

        overlay.style.opacity = '1';
        overlay.style.left = `${Math.max(0, rect.left)}px`;
        overlay.style.top = `${Math.max(0, rect.top)}px`;
        overlay.style.width = `${Math.max(0, rect.width)}px`;
        overlay.style.height = `${Math.max(0, rect.height)}px`;

        const dirLabel = getDirectionLabel(currentElement);
        const detected = getDetectedDirectionInfo(currentElement);
        const tag = currentElement.tagName.toLowerCase();
        badge.style.opacity = '1';
        if (detected) {
            badge.textContent = `${tag}  |  ${dirLabel}  |  detected: ${detected.dominantDir} (rtl:${detected.rtlCount} ltr:${detected.ltrCount})`;
        } else {
            badge.textContent = `${tag}  |  ${dirLabel}  |  detected: n/a`;
        }

        const badgeTop = rect.top - 40 >= 8 ? rect.top - 40 : rect.bottom + 8;
        const badgeLeft = Math.max(8, Math.min(rect.left, window.innerWidth - 320));
        badge.style.left = `${badgeLeft}px`;
        badge.style.top = `${Math.max(8, badgeTop)}px`;
    }

    function setCurrentElement(el, source) {
        if (!(el instanceof HTMLElement)) return;
        if (el === document.documentElement || el === document.body) return;
        currentElement = el;
        renderCurrentElement();
        debugLog('Focused element', {
            source,
            tag: el.tagName,
            dir: el.getAttribute('dir') || '(none)',
            computedDir: getComputedStyle(el).direction
        });
    }

    function findChildUnderCursor(parent, x, y) {
        const hovered = getElementAtPointer(x, y);
        if (!hovered || hovered === parent) return null;
        if (!parent.contains(hovered)) return null;
        return hovered;
    }

    function toggleElementDirection(el) {
        if (!(el instanceof HTMLElement)) return;
        const current = (el.getAttribute('dir') || getComputedStyle(el).direction || 'ltr').toLowerCase();
        const next = current === 'rtl' ? 'ltr' : 'rtl';
        el.setAttribute('dir', next);
        renderCurrentElement();
        debugLog('Direction toggled', { tag: el.tagName, from: current, to: next });
    }

    function applyDetectedDirectionToCurrent() {
        if (!currentElement) return false;

        const detected = getDetectedDirectionInfo(currentElement);
        if (!detected || !detected.dominantDir) {
            debugLog('Apply-detected skipped: no detected direction');
            return false;
        }

        const current = (currentElement.getAttribute('dir') || getComputedStyle(currentElement).direction || '').toLowerCase();
        if (current !== detected.dominantDir) {
            currentElement.setAttribute('dir', detected.dominantDir);
            renderCurrentElement();
            debugLog('Applied detected direction', {
                tag: currentElement.tagName,
                from: current || '(none)',
                to: detected.dominantDir,
                rtlCount: detected.rtlCount,
                ltrCount: detected.ltrCount
            });
            return true;
        }

        debugLog('Apply-detected skipped: already matching direction', { direction: current });
        return false;
    }

    function toggleCurrentElementDirection() {
        if (!currentElement) return false;
        toggleElementDirection(currentElement);
        return true;
    }

    function onMouseMove(event) {
        if (!enabled) return;
        lastPointer = { x: event.clientX, y: event.clientY };
        const hovered = getElementAtPointer(lastPointer.x, lastPointer.y);
        if (hovered) setCurrentElement(hovered, 'hover');
    }

    function onWheel(event) {
        if (!enabled) return;
        event.preventDefault();
        event.stopPropagation();

        if (!currentElement) {
            const hovered = getElementAtPointer(lastPointer.x, lastPointer.y);
            if (hovered) setCurrentElement(hovered, 'wheel-init');
            return;
        }

        if (event.deltaY < 0) {
            const parent = currentElement.parentElement;
            if (parent) setCurrentElement(parent, 'wheel-up-parent');
            return;
        }

        if (event.deltaY > 0) {
            const child = findChildUnderCursor(currentElement, lastPointer.x, lastPointer.y);
            if (child) setCurrentElement(child, 'wheel-down-child');
        }
    }

    function onClick(event) {
        if (!enabled) return;
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        if (currentElement) {
            toggleElementDirection(currentElement);
        }
    }

    function onKeyDown(event) {
        if (!enabled) return;
        if (event.key === 'Escape') {
            disable();
            debugLog('specific-toggle disabled from Escape key');
        }
    }

    function onScrollOrResize() {
        if (!enabled) return;
        renderCurrentElement();
    }

    function enable() {
        if (enabled) return;
        enabled = true;
        ensureUi();

        document.addEventListener('mousemove', onMouseMove, true);
        document.addEventListener('wheel', onWheel, { capture: true, passive: false });
        document.addEventListener('click', onClick, true);
        document.addEventListener('keydown', onKeyDown, true);
        window.addEventListener('scroll', onScrollOrResize, true);
        window.addEventListener('resize', onScrollOrResize, true);

        debugLog('specific-toggle enabled');
    }

    function disable() {
        if (!enabled) return;
        enabled = false;
        currentElement = null;

        document.removeEventListener('mousemove', onMouseMove, true);
        document.removeEventListener('wheel', onWheel, true);
        document.removeEventListener('click', onClick, true);
        document.removeEventListener('keydown', onKeyDown, true);
        window.removeEventListener('scroll', onScrollOrResize, true);
        window.removeEventListener('resize', onScrollOrResize, true);

        hideUi();
        debugLog('specific-toggle disabled');
    }

    function toggle() {
        if (enabled) {
            disable();
            return false;
        }
        enable();
        return true;
    }

    function isEnabled() {
        return enabled;
    }

    return {
        setDebugMode,
        enable,
        disable,
        toggle,
        isEnabled,
        applyDetectedDirectionToCurrent,
        toggleCurrentElementDirection
    };
})();
