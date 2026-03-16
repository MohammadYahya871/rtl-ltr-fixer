<div align="center">

# RTL/LTR Text Direction Fixer

**Fix mixed Arabic & English text direction — automatically.**

[![Chrome Extension](https://img.shields.io/badge/Chrome-Extension-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white)](https://chrome.google.com/webstore)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-34A853?style=for-the-badge&logo=googlechrome&logoColor=white)]()
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](https://opensource.org/licenses/MIT)

*A Chrome Extension that automatically fixes mixed RTL/LTR text direction on web pages containing Arabic and English.*

<br>

[Quick Start](#-quick-start) • [Features](#-features) • [Shortcuts](#-keyboard-shortcuts) • [Docs](#-documentation)

<br>

> 🤖 *This tool was AI generated.*

</div>

---

## 🚀 Quick Start

<div align="center">

**Load in 30 seconds — no build required**

</div>

```bash
git clone https://github.com/MohammadYahya871/rtl-ltr-fixer.git
```

Then: **`chrome://extensions/`** → toggle **Developer mode** → **Load unpacked** → select the `rtl-ltr-fixer` folder.

<table>
<tr>
<td width="50%">

**✅ Verify it works**

1. Visit any page with Arabic + English text
2. Mixed-direction text should auto-correct
3. Click the extension icon to enable/disable

</td>
<td width="50%">

**⚙️ First-time setup**

- Ensure `icons/` contains `icon16.png`, `icon32.png`, `icon48.png`, `icon128.png`
- Right-click extension → **Options** to customize shortcuts & domain exclusions

</td>
</tr>
</table>

---

## ✨ Features

<table>
<tr>
<td width="33%" valign="top">

### 🔄 Auto-Detection
- **Automatic** RTL/LTR detection on page load
- **MutationObserver** for dynamic content
- **Periodic rescan** every 5s when tab visible
- **Route hooks** for SPA navigation (pushState, popstate, hashchange)

</td>
<td width="33%" valign="top">

### 🎯 Manual Control
- **Fix this page** — one-click full rescan
- **Fix selected text** — right-click context menu
- **Specific mode** — hover to highlight, click to toggle element direction
- **Custom shortcuts** — fully configurable

</td>
<td width="33%" valign="top">

### ⚙️ Settings
- **Domain exclusions** — skip specific sites
- **Enable/disable** extension globally
- **Auto-detect** on/off
- **Debug mode** — console logging for troubleshooting

</td>
</tr>
</table>

---

## ⌨️ Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl+Shift+F` | Toggle **specific mode** (hover + click to fix elements) |
| `F` | Apply detected direction to **selected text** or current element |
| `Ctrl+Alt+F` | **Fix entire page** now |

*Customize in **Options** (right-click extension → Options)*

---

## 📸 Screenshots

> 📌 *Add screenshots of the popup and options page here. Example:*
>
> `![Popup](docs/screenshot-popup.png)`  
> `![Options](docs/screenshot-options.png)`

---

## 📖 Documentation

<details>
<summary><b>📋 Table of Contents</b></summary>

- [Installation](#-installation)
- [Configuration](#-configuration)
- [Architecture](#-architecture)
- [How It Works](#-how-it-works)
- [Troubleshooting](#-troubleshooting)

</details>

---

### 📥 Installation

| Step | Action |
|------|--------|
| 1 | Clone or download this repo |
| 2 | Chrome → `chrome://extensions/` |
| 3 | Enable **Developer mode** |
| 4 | **Load unpacked** → select the `rtl-ltr-fixer` folder |

No build step. Plain JavaScript — works out of the box.

---

### ⚙️ Configuration

**Popup** (click extension icon):
- **Enable** — Turn extension on/off
- **Auto-detect** — Auto-scan pages when enabled
- **Debug mode** — Console logs for developers
- **Fix this page** — Manual full-page rescan
- **Domain settings** — Opens Options page

**Options** (right-click extension → Options):
- **Shortcuts** — Click input, press keys to set
- **Domain exclusions** — Add domains (e.g. `example.com`) to skip

---

### 🏗️ Architecture

```mermaid
flowchart TB
    subgraph Content["🌐 Content Scripts"]
        DD[DirectionDetector]
        DF[DomFixer]
        ST[SpecificToggle]
        CS[content.js]
        DD --> DF
        CS --> DF
        CS --> ST
    end

    subgraph Background["⚙️ Background"]
        BG[background.js]
    end

    subgraph UI["🖥️ UI"]
        Popup[Popup]
        Options[Options]
    end

    Popup -->|toggle, fixPage| CS
    Options -->|excludedDomains, shortcuts| CS
    BG -->|context menu: fixSelection| CS
```

<details>
<summary><b>📁 File structure</b></summary>

```
rtl-ltr-fixer/
├── manifest.json
├── background.js        # Context menu: "Fix selected text direction"
├── content.js           # Orchestrator: settings, observer, shortcuts
├── directionDetector.js # RTL/LTR token classification (Arabic, Latin)
├── domFixer.js          # DOM traversal, text wrapping, direction fix
├── specificToggle.js    # Hover mode: highlight element, click to toggle
├── popup.html / popup.js
├── options.html / options.js
├── styles.css
├── icons/
└── assets/
```

</details>

<details>
<summary><b>📦 Module overview</b></summary>

| Module | Role |
|--------|------|
| `directionDetector.js` | Classifies chars/tokens as RTL (Arabic), LTR (Latin), or neutral |
| `domFixer.js` | Scans DOM, wraps mixed-direction text in `<span dir="rtl">` / `<span dir="ltr">` |
| `specificToggle.js` | Hover overlay, wheel to navigate DOM, click to toggle element direction |
| `content.js` | Loads settings, MutationObserver, shortcuts, route hooks, message handler |
| `background.js` | Context menu for selected text fix |

</details>

---

### 🔬 How It Works

1. **DirectionDetector** — Splits text into tokens, classifies each by Unicode ranges (Arabic U+0600–06FF etc., Latin A–Z, a–z).
2. **DomFixer** — Walks DOM, finds elements with direct text nodes, groups contiguous same-direction tokens, wraps them in `<span dir="rtl">` or `<span dir="ltr">`.
3. **MutationObserver** — Watches for new nodes; debounced batch processing.
4. **Specific mode** — Hover highlights element; wheel up/down navigates parent/child; click toggles `dir` attribute.

---

### 🔍 Troubleshooting

<details>
<summary><b>Extension not fixing text?</b></summary>

- ✅ Extension is **enabled** (popup toggle)
- ✅ **Auto-detect** is on
- ✅ Current domain is **not** in exclusions (Options → Domain exclusions)
- ✅ Try **Fix this page** button
- ✅ Check **Debug mode** — open DevTools Console for `[RTL/LTR Fixer]` logs

</details>

<details>
<summary><b>Icons missing / extension won't load?</b></summary>

Ensure `icons/` contains:
- `icon16.png`
- `icon32.png`
- `icon48.png`
- `icon128.png`

Use any 16×16, 32×32, 48×48, 128×128 PNGs. Placeholders are fine.

</details>

<details>
<summary><b>Shortcuts not working?</b></summary>

- Avoid conflicts with browser or page shortcuts
- In **Options**, click the shortcut input and press your desired keys
- Single-key shortcuts (e.g. `F`) are disabled when typing in input/textarea

</details>

---

## 🛠️ Tech Stack

- **Chrome Extension Manifest V3**
- **Vanilla JavaScript** (no build, no npm)
- **chrome.storage.sync** for settings

---

<div align="center">

**License:** [MIT](LICENSE)

</div>
