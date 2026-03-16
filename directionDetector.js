/**
 * DirectionDetector — Text analysis module for RTL/LTR detection.
 *
 * Classifies characters and tokens by script direction (Arabic → RTL, Latin → LTR),
 * counts directional tokens, determines dominant direction, and groups contiguous
 * same-direction tokens for downstream DOM wrapping.
 */
const DirectionDetector = (() => {
    'use strict';

    /**
     * Classify a Unicode code point as RTL, LTR, or NEUTRAL.
     *
     * Arabic ranges:  U+0600–06FF, U+0750–077F, U+08A0–08FF, U+FB50–FDFF, U+FE70–FEFF
     * Latin ranges:   U+0041–005A (A-Z), U+0061–007A (a-z)
     */
    function classifyChar(cp) {
        if (
            (cp >= 0x0600 && cp <= 0x06FF) ||
            (cp >= 0x0750 && cp <= 0x077F) ||
            (cp >= 0x08A0 && cp <= 0x08FF) ||
            (cp >= 0xFB50 && cp <= 0xFDFF) ||
            (cp >= 0xFE70 && cp <= 0xFEFF)
        ) {
            return 'RTL';
        }
        if (
            (cp >= 0x0041 && cp <= 0x005A) ||
            (cp >= 0x0061 && cp <= 0x007A)
        ) {
            return 'LTR';
        }
        return 'NEUTRAL';
    }

    /**
     * Classify a token (word) by its first non-neutral character.
     * Returns 'RTL', 'LTR', or 'NEUTRAL' if all characters are neutral.
     */
    function classifyToken(token) {
        for (let i = 0; i < token.length; i++) {
            const cp = token.codePointAt(i);
            // Skip surrogate pair trailing unit
            if (cp > 0xFFFF) i++;
            const dir = classifyChar(cp);
            if (dir !== 'NEUTRAL') return dir;
        }
        return 'NEUTRAL';
    }

    /**
     * Split text into tokens and classify each one.
     * Returns array of { text: string, direction: 'RTL'|'LTR'|'NEUTRAL' }.
     */
    function tokenize(text) {
        const words = text.split(/\s+/).filter(w => w.length > 0);
        return words.map(w => ({
            text: w,
            direction: classifyToken(w)
        }));
    }

    /**
     * Analyze a block of text for directional composition.
     *
     * Returns {
     *   rtlCount:      number of RTL tokens,
     *   ltrCount:      number of LTR tokens,
     *   dominantDir:   'rtl' | 'ltr' | null,
     *   minorityRatio: ratio of minority tokens to total directional tokens,
     *   tokens:        the classified token array
     * }
     */
    function analyzeText(text) {
        const tokens = tokenize(text);
        let rtlCount = 0;
        let ltrCount = 0;

        for (const t of tokens) {
            if (t.direction === 'RTL') rtlCount++;
            else if (t.direction === 'LTR') ltrCount++;
        }

        const total = rtlCount + ltrCount;

        if (total === 0) {
            return { rtlCount, ltrCount, dominantDir: null, minorityRatio: 0, tokens };
        }

        const dominantDir = rtlCount >= ltrCount ? 'rtl' : 'ltr';
        const minorityCount = Math.min(rtlCount, ltrCount);
        const minorityRatio = minorityCount / total;

        return { rtlCount, ltrCount, dominantDir, minorityRatio, tokens };
    }

    /**
     * Determine whether the text has enough bidirectional content to warrant wrapping.
     * Returns false if there are no directional tokens or the minority ratio is below 20%.
     */
    function shouldWrap(analysis) {
        if (!analysis.dominantDir) return false;
        return analysis.minorityRatio >= 0.20;
    }

    /**
     * Group contiguous tokens that share the same effective direction.
     *
     * NEUTRAL tokens inherit the direction of the nearest preceding directional token.
     * If a NEUTRAL token appears before any directional token, it inherits from the
     * next directional token instead.
     *
     * Returns array of { direction: 'rtl'|'ltr', text: string }.
     */
    function groupTokens(tokens, dominantDir) {
        if (tokens.length === 0) return [];

        // First pass: resolve NEUTRAL tokens to a concrete direction.
        const resolved = tokens.map(t => ({
            text: t.text,
            direction: t.direction === 'NEUTRAL' ? null : t.direction.toLowerCase()
        }));

        // Forward pass — inherit from preceding directional token
        let lastDir = null;
        for (const r of resolved) {
            if (r.direction) {
                lastDir = r.direction;
            } else {
                r.direction = lastDir;
            }
        }

        // Backward pass — fill any leading neutrals that had no preceding direction
        lastDir = null;
        for (let i = resolved.length - 1; i >= 0; i--) {
            if (resolved[i].direction) {
                lastDir = resolved[i].direction;
            } else {
                resolved[i].direction = lastDir || dominantDir;
            }
        }

        // Merge contiguous same-direction runs
        const groups = [];
        let current = null;

        for (const r of resolved) {
            if (current && current.direction === r.direction) {
                current.text += ' ' + r.text;
            } else {
                current = { direction: r.direction, text: r.text };
                groups.push(current);
            }
        }

        return groups;
    }

    // Public API
    return {
        classifyChar,
        classifyToken,
        tokenize,
        analyzeText,
        shouldWrap,
        groupTokens
    };
})();
