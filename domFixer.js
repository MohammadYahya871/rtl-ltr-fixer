/**
 * DomFixer — DOM traversal and correction module.
 *
 * Precision rules:
 * 1) Only process normal containers when they have direct text-node children.
 * 2) Process textarea/input separately using their value text.
 * 3) Never rewrite containers that do not directly own text.
 */
const DomFixer = (() => {
    'use strict';

    const SCAN_TAGS = new Set([
        'P', 'SPAN', 'DIV', 'LI', 'BLOCKQUOTE', 'ARTICLE', 'SECTION',
        'TD', 'TH', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'TEXTAREA', 'INPUT'
    ]);

    const SKIP_TAGS = new Set([
        'SCRIPT', 'STYLE', 'CODE', 'PRE', 'KBD', 'SAMP'
    ]);

    const PROCESSED_ATTR = 'data-rtl-fixed';
    const SCAN_SELECTOR = Array.from(SCAN_TAGS).map(t => t.toLowerCase()).join(',');
    let debugMode = true;

    function setDebugMode(enabled) {
        debugMode = Boolean(enabled);
    }

    function debugLog(...args) {
        if (!debugMode) return;
        console.debug('[RTL/LTR Fixer]', ...args);
    }

    function isVisible(el) {
        if (!(el instanceof HTMLElement)) return false;
        if (el.offsetParent === null && getComputedStyle(el).position !== 'fixed') return false;
        const style = getComputedStyle(el);
        return style.display !== 'none' && style.visibility !== 'hidden';
    }

    function isTextInput(el) {
        if (!(el instanceof HTMLInputElement)) return false;
        const allowed = new Set(['text', 'search', 'email', 'url', 'tel']);
        const type = (el.getAttribute('type') || 'text').toLowerCase();
        return allowed.has(type);
    }

    function isTextControl(el) {
        return el instanceof HTMLTextAreaElement || isTextInput(el);
    }

    function hasDirectTextChild(root) {
        for (const child of root.childNodes) {
            if (child.nodeType === Node.TEXT_NODE && child.textContent.trim()) {
                return true;
            }
        }
        return false;
    }

    /**
     * Collect only direct text node children (no descendant text nodes).
     * TreeWalker is still used for fast filtering while enforcing direct-parent rule.
     */
    function getDirectTextNodes(root) {
        const nodes = [];
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
            acceptNode(node) {
                if (!node.textContent.trim()) return NodeFilter.FILTER_SKIP;
                if (node.parentNode !== root) return NodeFilter.FILTER_SKIP;
                return NodeFilter.FILTER_ACCEPT;
            }
        });
        while (walker.nextNode()) nodes.push(walker.currentNode);
        return nodes;
    }

    function buildFragment(groups, dominantDir) {
        const frag = document.createDocumentFragment();
        for (let i = 0; i < groups.length; i++) {
            const g = groups[i];
            const span = document.createElement('span');
            span.setAttribute('dir', g.direction);
            if (g.direction !== dominantDir) {
                span.style.unicodeBidi = 'isolate';
            }
            span.textContent = g.text;
            frag.appendChild(span);

            if (i < groups.length - 1) {
                frag.appendChild(document.createTextNode(' '));
            }
        }
        return frag;
    }

    function fixTextNode(textNode, dominantDir) {
        const analysis = DirectionDetector.analyzeText(textNode.textContent);
        if (!analysis.dominantDir) return;
        if (!DirectionDetector.shouldWrap(analysis)) return;

        const groups = DirectionDetector.groupTokens(analysis.tokens, dominantDir || analysis.dominantDir);
        if (groups.length <= 1) return;

        const frag = buildFragment(groups, dominantDir || analysis.dominantDir);
        textNode.parentNode.replaceChild(frag, textNode);
    }

    function fixTextControl(el) {
        const text = (el.value || '').trim();
        if (!text) return;

        const analysis = DirectionDetector.analyzeText(text);
        if (!analysis.dominantDir) return;

        debugLog('Text control analysis', {
            tag: el.nodeName,
            rtlCount: analysis.rtlCount,
            ltrCount: analysis.ltrCount,
            dominantDir: analysis.dominantDir
        });

        const currentDir = (el.getAttribute('dir') || '').toLowerCase();
        if (currentDir !== analysis.dominantDir) {
            el.setAttribute('dir', analysis.dominantDir);
        }
    }

    function fixElement(el) {
        if (!isVisible(el)) return;
        if (SKIP_TAGS.has(el.nodeName)) return;

        if (isTextControl(el)) {
            fixTextControl(el);
            return;
        }

        // Never affect containers that do not directly own text.
        if (!hasDirectTextChild(el)) return;
        if (el.hasAttribute(PROCESSED_ATTR)) return;

        const textNodes = getDirectTextNodes(el);
        if (textNodes.length === 0) return;

        const fullText = textNodes.map(n => n.textContent).join(' ');
        const analysis = DirectionDetector.analyzeText(fullText);
        if (!analysis.dominantDir) return;

        debugLog('Container analysis', {
            tag: el.nodeName,
            rtlCount: analysis.rtlCount,
            ltrCount: analysis.ltrCount,
            dominantDir: analysis.dominantDir,
            minorityRatio: analysis.minorityRatio
        });

        const currentDir = (el.getAttribute('dir') || '').toLowerCase();
        if (currentDir !== analysis.dominantDir) {
            el.setAttribute('dir', analysis.dominantDir);
        }

        el.setAttribute(PROCESSED_ATTR, 'true');

        if (!DirectionDetector.shouldWrap(analysis)) return;

        for (const textNode of textNodes) {
            fixTextNode(textNode, analysis.dominantDir);
        }
    }

    function fixCurrentSelection(expectedText) {
        const selection = window.getSelection();
        if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
            debugLog('Selection fix skipped: no selection');
            return false;
        }

        const selectedText = selection.toString().trim();
        if (!selectedText) {
            debugLog('Selection fix skipped: empty text');
            return false;
        }

        if (typeof expectedText === 'string' && expectedText.trim() && !selectedText.includes(expectedText.trim())) {
            debugLog('Selection text mismatch; using live selection text');
        }

        const analysis = DirectionDetector.analyzeText(selectedText);
        if (!analysis.dominantDir) {
            debugLog('Selection fix skipped: no directional tokens');
            return false;
        }

        const range = selection.getRangeAt(0);
        const extracted = range.extractContents();
        const wrapper = document.createElement('span');
        wrapper.setAttribute('dir', analysis.dominantDir);
        wrapper.setAttribute(PROCESSED_ATTR, 'true');

        const hasElementNodes = Array.from(extracted.childNodes).some(
            n => n.nodeType === Node.ELEMENT_NODE
        );

        if (DirectionDetector.shouldWrap(analysis) && !hasElementNodes) {
            const groups = DirectionDetector.groupTokens(analysis.tokens, analysis.dominantDir);
            if (groups.length > 1) {
                wrapper.appendChild(buildFragment(groups, analysis.dominantDir));
            } else {
                wrapper.textContent = selectedText;
            }
        } else {
            wrapper.appendChild(extracted);
        }

        range.insertNode(wrapper);
        selection.removeAllRanges();

        debugLog('Selection fixed', {
            rtlCount: analysis.rtlCount,
            ltrCount: analysis.ltrCount,
            dominantDir: analysis.dominantDir,
            wrappedMinority: DirectionDetector.shouldWrap(analysis)
        });

        return true;
    }

    function toggleCurrentSelectionDirection() {
        const selection = window.getSelection();
        if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
            debugLog('Selection toggle skipped: no selection');
            return false;
        }

        const selectedText = selection.toString().trim();
        if (!selectedText) {
            debugLog('Selection toggle skipped: empty text');
            return false;
        }

        const range = selection.getRangeAt(0);
        const containerNode = range.commonAncestorContainer;
        const containerEl = containerNode.nodeType === Node.ELEMENT_NODE
            ? containerNode
            : containerNode.parentElement;

        const currentDir = containerEl
            ? (containerEl.getAttribute('dir') || getComputedStyle(containerEl).direction || 'ltr').toLowerCase()
            : 'ltr';
        const nextDir = currentDir === 'rtl' ? 'ltr' : 'rtl';

        const extracted = range.extractContents();
        const wrapper = document.createElement('span');
        wrapper.setAttribute('dir', nextDir);
        wrapper.setAttribute(PROCESSED_ATTR, 'true');
        wrapper.style.unicodeBidi = 'isolate';
        wrapper.appendChild(extracted);

        range.insertNode(wrapper);
        selection.removeAllRanges();

        debugLog('Selection toggled', {
            from: currentDir,
            to: nextDir,
            textLength: selectedText.length
        });

        return true;
    }

    function getCandidateElements() {
        const candidates = [];
        const all = document.querySelectorAll(SCAN_SELECTOR);

        for (const el of all) {
            if (SKIP_TAGS.has(el.nodeName)) continue;
            if (isTextControl(el)) {
                candidates.push(el);
                continue;
            }
            if (!hasDirectTextChild(el)) continue;
            if (el.hasAttribute(PROCESSED_ATTR)) continue;
            candidates.push(el);
        }

        return candidates;
    }

    function scanPage() {
        const candidates = getCandidateElements();
        for (const el of candidates) fixElement(el);
    }

    function scanNodes(nodes) {
        for (const node of nodes) {
            if (node.nodeType === Node.TEXT_NODE) {
                const parent = node.parentElement;
                if (parent && SCAN_TAGS.has(parent.nodeName)) {
                    if (parent.hasAttribute(PROCESSED_ATTR)) {
                        parent.removeAttribute(PROCESSED_ATTR);
                    }
                    fixElement(parent);
                }
                continue;
            }

            if (node.nodeType !== Node.ELEMENT_NODE) continue;
            if (SCAN_TAGS.has(node.nodeName)) {
                if (node.hasAttribute(PROCESSED_ATTR)) {
                    node.removeAttribute(PROCESSED_ATTR);
                }
                fixElement(node);
            }

            const nested = node.querySelectorAll ? node.querySelectorAll(SCAN_SELECTOR) : [];
            for (const el of nested) {
                if (el.hasAttribute(PROCESSED_ATTR)) {
                    el.removeAttribute(PROCESSED_ATTR);
                }
                fixElement(el);
            }
        }
    }

    return {
        setDebugMode,
        scanPage,
        scanNodes,
        fixElement,
        fixCurrentSelection,
        toggleCurrentSelectionDirection,
        SCAN_TAGS,
        SKIP_TAGS
    };
})();
