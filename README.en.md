<div align="center">

<br>

<img src="docs/logo.svg" width="64" alt="YIXU">

# YIXU

History sync fixes MySQL's invalid standalone `OFFSET` while keeping the latest 200 records. Account status includes history failures, preserves pending local changes and offers retry. Existing history-sync installations need updated API and frontend builds, with no additional migration; see [accounts](docs/accounts.md) for verification.

Admin “Free generation” configures an OpenAI-compatible URL, encrypted API key, model and daily allowance per account. Signed-in users default to free generation and can switch to their own service. Credits reset at midnight Beijing time; each successful image costs one credit, failed requests release reservations. See [self-hosting](docs/self-hosting.md) for migration and setup.

Automatic prompts assign pose and camera angle to pose references, identity to person photos and clothing to outfit references. Neutral wording no longer adds a relaxed-pose instruction. Depth maps remain ordinary image references for general models, without guaranteed skeletal control. Verify: `node tests/pose-guidance-regressions.js`.

Generation reads references from the configured image CDN, including depth maps, through the site's media route without changing R2 CORS. External hotlinks keep their original URLs; download failures are reported explicitly. See [self-hosting](docs/self-hosting.md). Verify: `node tests/material-download-regressions.js`.

Studio results use a compact centered workspace with visible edit, regenerate and download actions. Results, original and references have separate labeled groups. Images open complete, with optional centered comparison and a visible prompt entry. Verify: `node tests/studio-result-regressions.js`.

Studio prompts have a dedicated full-width row with wrapping, automatic height and expanded editing. References and generation controls sit below; drafts and generation share the same text. Check: `node tests/studio-composer-regressions.js`.

Accounts support username/password registration and sign-in, plus optional Linux DO sign-in and account linking. Administrators configure credentials in Login settings; run database migrations before upgrading. See [account documentation](docs/accounts.md). Unsupported Google and Apple buttons are omitted.

Linking an existing account preserves its 18+ approval and personal data; a new Linux DO account still applies for access. Admin members use one paginated table with details and identity/IP/date/status filters. Registration IP and successful login time, IP, method, browser and count are recorded. Historical IPs are not invented; migrate first and include pw_member_logins in backups.

The guest account page uses a centered compact desktop layout: sign-in/registration on the left, API, content preferences and personal links stacked on the right, with visible field labels and smaller artwork/switches. Check: `node tests/account-guest-regressions.js`.

The signed-in account uses a centered layout capped at 1248px, a 168px sidebar and a 56px avatar. Account, security, preferences, personal links and references have separate content pages; only the selected page contributes to document height, with horizontal navigation on mobile. API status stays in Account; password and Linux DO linking move to Security, content access to Preferences, and references load on demand. Check: `node tests/account-member-regressions.js` and `node tests/account-oauth-regressions.js`.

“My” now opens the personal center directly. Favorites, recent views and generation history remain visible as local navigation throughout the personal area, with localized mobile, keyboard and browser-history support. Check: `node tests/personal-navigation-regressions.js`.

18+ references are hidden and unusable by default. Signed-in access is tucked into “My account → Preferences → Content access”; guests on mobile first open “System settings”. The header has no 18+ button. Sign in, confirm your age, obtain administrator approval and explicitly enable access. Local flags and saved history cannot grant access. Admins can approve, reject and revoke requests. Database migration and republishing are required; see [accounts](docs/accounts.md).

Pose and depth-pose libraries share the same sensitive categories, including legacy records with missing flags. Each exposes 98 public references; 190 require approval and explicit activation. Deploying this fix requires republishing catalogs and media permissions.

**Visual reference library & browser creative studio for drawing, photography, and AI image generation**

12 curated libraries · 5,700+ references · Bilingual Chinese & English prompts · Guest access with optional account sync.

[![Upstream demo](https://img.shields.io/badge/demo-posewear.pages.dev-ff2442?style=flat)](https://posewear.pages.dev/)
[![12 libraries](https://img.shields.io/badge/libraries-12%20%C2%B7%205%2C700%2B-111111?style=flat)](#twelve-libraries-at-a-glance)
[![GitHub release](https://img.shields.io/github/v/release/atuizz/posewear?style=flat&color=111111)](CHANGELOG.md)
[![License: MIT](https://img.shields.io/badge/license-MIT-111111?style=flat)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/atuizz/posewear?style=flat&color=111111)](https://github.com/atuizz/posewear/stargazers)

**[Upstream demo](https://posewear.pages.dev/)** · [Highlights](#highlights) · [Libraries](#twelve-libraries-at-a-glance) · [Generation Modes](#three-ways-to-generate) · [Run Locally](#run-locally) · [简体中文](README.md) · [日本語](README.ja.md) · [Tiếng Việt](README.vi.md) · [Changelog](CHANGELOG.md)

<br>

<img src="docs/banner.jpg" alt="Portrait + pose + outfit = result" width="900">

<sub>Example generated from a PoseWear portrait, pose, and outfit. Source image rights belong to their respective creators; see Sources and licenses below.</sub>

</div>

> [!NOTE]
> YIXU is an independent customization of [PoseWear](https://github.com/atuizz/posewear). Existing website links below refer to the upstream demo. Preview this version locally with `npm start`; no new production domain has been deployed.

## YIXU workspace

Studio style, ratio and count controls share application popover styling. Ratio/count menus support arrow and boundary keys, confirmation, cancellation and outside clicks, with localized/theme-aware surfaces kept inside the viewport. Existing values still drive drafts and generation. Run `node tests/studio-choices-regressions.js`; use `--preview` for live screenshots.

Libraries show twelve direct links and counts below the header, highlighting the current route and scrolling horizontally on phones. The Library link returns directly to the last library visited during the session; the category dropdown is removed and the current library name is a plain heading. Portrait filters and library sorting use application dropdowns with brand accents, rounded surfaces, light/dark themes, keyboard controls, cancellation and actual state synchronization. Checks: `tests/library-navigation-regressions.js` and `tests/library-controls-regressions.js`.

All pages share Library, Studio and My navigation, with a 78px header at ≥1024px and the active library named on mobile. Returning from Studio restores gallery search, filters, sorting and scroll. Workspace/account header search opens commands; dialogs retain keyboard ownership, phone previews match downloads and fullscreen closes on navigation or desktop resize. See [UI flow audit](docs/ui-flow-audit.md); run `node tests/ui-flow-regressions.js`.

At widths up to 1023px, mockups `22`–`24` define the two-column library with real filters and a persistent reference bar, the studio's settings/phone preview/board views, and account cards with real counts and expandable settings. Drafts, uploads, results and shared account/API/preferences controls are retained across views and desktop resizing. Membership and notifications are explicitly unavailable and disabled. Run `node tests/mobile-ui-regressions.js` for six viewports, four languages, navigation, generation and error recovery; `--preview` captures real catalog pages.

The lightbox, API settings, command palette, sketch practice, empty search and age/privacy dialogs follow mockups `16`–`21`. Real views and collapsed lightbox tools remain available; commands preserve drafts; the first sketch session defaults to two minutes per image; suggestions come from visible catalog entries. Age and privacy open separately, with the full policy expandable inside the dialog and existing account/local storage rules retained. Run `node tests/ui-16-21-regressions.js` for nine viewports, four languages and themes (`--preview` captures real catalogs), and `node tests/ui-16-21-state-regressions.js` for timers, errors, cancellation and state restoration.

The reference basket and picker follow mockups `14-tray.png` and `15-picker.png`: a full-width bottom basket with thumbnails, add actions and collapsible tools; a centered six-column picker with outfit filters, removable selections and top/bottom Done buttons. Real catalogs, original categories, library switching and studio limits are preserved, with four languages, themes and mobile layouts. Run `node tests/reference-overlays-regressions.js`; add `--preview` for real local screenshots.

The empty studio at `#studio` follows `07-studio-empty.png`: a pale canvas, original illustration, paired reference actions and a single desktop composer. The style menu exposes full settings; adding references returns to the board with shared controls and drafts. Run `node tests/studio-empty-regressions.js` for eight widths, four languages and state transitions; add `--preview` for local screenshots.

The studio board uses compact cards showing real names/categories, centered for small selections and arranged in four columns for larger sets (two on phones). A visible Add references button and an adjacent tile provide direct person/outfit/pose/other pickers; the composer also shows a labeled reference control and count. Adding preserves prompts, views, drafts, PNG export and generation. Short screens scroll to the multiline editor. Run `node tests/studio-board-regressions.js` for eight widths, four locales, repeated additions and focus checks; add `--preview` for local screenshots.

Studio results follow `09-studio-result.png`: a top action bar, centered image comparison and a bottom strip of original, generated and reference images with a return-to-editor button. Single results retain the strip. Four languages, themes and mobile layouts are supported. Run `node tests/studio-result-regressions.js` for eight viewport sizes and interactions; `--preview` checks the local preview with test images.

Recently viewed at `#recent` follows `06-recent.png`: header, clear action, four landscape columns and reference/time/menu footers. Actual browsing order, search, details, favorites, basket actions, removal and undo are preserved. Supports four languages, dark mode and two mobile columns. Run `node tests/recent-regressions.js` for eight widths and storage synchronization; `--preview` captures actual local browsing.

Favorites uses a centered layout capped at 1280px, compact actions and four columns (three on tablets, two on phones). Filters reflect actual people, clothing, poses and settings/objects, hiding unused categories. Empty favorites offers browse/import actions, with export/clear disabled. Search, details, copy, basket selection, backup, undo, account isolation and adult permissions remain intact. Run `node tests/favorites-regressions.js` for eight widths/four locales; add `--preview` for real screenshots.

The scene library at `#scene` follows `04-library-scene.png` with a compact header, category chips, recommended ordering and five landscape columns. Cards show actual image counts; “Other” keeps catalog, series and camera filters. Details, favorites, copying and basket actions remain available, with four languages, themes and two mobile columns. Run `node tests/scene-library-regressions.js` for eight widths and interactions; add `--preview` for real local screenshots.

The portrait library at `#portrait` shares the depth library heading, description, compact toolbar and first type filter. More filters contains additional facets and grid/list controls. Six portrait columns and the floating selection bar remain; checked references enter the basket after confirmation. Filters use real metadata and prompts. Run `node tests/portrait-library-regressions.js` for eight widths, four languages and interactions; add `--preview` for real local screenshots.

The pose library reuses the depth library's compact toolbar, visible series filter and group/image counts. Bulk selection, sorting, sketch and random stay visible; six image columns and the shared header remain. Images and counts use the real catalog. Run `node tests/pose-library-regressions.js` for eight viewport checks; add `--preview` to capture the running local preview.

Pose and depth-pose cards both keep real names and descriptions visible; phones retain names and categories. Long names are truncated to avoid overlapping adjacent cards.

The costume library at `#costume` shares the common heading, description and compact toolbar, with its first category row visible and costume groups, swatches and garment types under More filters. Random and bulk selection stay visible. Five square image columns, footer favorite stars, copying, references and try-on remain available. Run `node tests/costume-library-regressions.js` for eight widths, four languages and interactions; add `--preview` for local screenshots.

Top navigation and a full-width library keep references in focus. All twelve libraries have direct links, and the header returns directly to the library, with body headings, filters and images aligned. Selected references appear in a compact bottom strip. The studio uses a full-width canvas and a bottom composer containing reference shortcuts, a prompt and generation controls. Detailed references and advanced settings open on demand. Optional samples load as uncropped thumbnails. Phones switch between editor and preview. Public UI visuals are polished to the design mockups (restrained brand red, card radii, overlay hierarchy) while favorites, history, API settings, languages and appearance preferences remain compatible.

Main flow: pick references in the library, collect them in the basket, then choose Create to edit and generate. More references preserves uploads, handwritten prompts and settings while restoring browsing position. Quick generation is optional and collapsed in the basket.

[Design and compatibility](DESIGN.md) · [YIXU preview](docs/yixu-workspace.png)

![YIXU workspace](docs/yixu-workspace.png)

---

Generation history at `#history` follows `10-history.png` with five landscape columns, real local statistics and batch actions. Filtering, downloads, copying, details, regeneration and undo remain available, with the existing 200-record limit, four languages, themes and two mobile columns. Empty history uses the same centered bounded layout as Favorites, a page heading and a compact card with an outline icon, standard text and an Open studio action. Batch controls stay hidden; Studio no longer has a false active underline. Storage failures show an error and retry. Run `node tests/history-regressions.js` for eight widths and interactions; `--preview` captures isolated local test records.

## Highlights

### Artist Lightbox Studio · Live Line-Art × Depth Split Compare

<p align="center">
  <img src="docs/lightbox-en.jpg" alt="Artist lightbox inspection studio with live line-art and depth split compare and composition grid" width="900">
</p>

Every pose comes paired with a **line sketch** and a **matching depth map** from the exact same camera angle. Flip any card in place from its badge, or open the lightbox to inspect with built-in artist tools:

- **`Z` / Double-click**: 2× zoom with drag-to-pan for folds, hands, and perspective details
- **`H` Mirror**: instant horizontal flip to check balance and anatomical proportions
- **`G` Composition Grid**: cycle between rule-of-thirds and center-axis / quarter proportion guides
- **`B` Grayscale Value Study & Auto Color Palette**: toggle luminance grayscale for tonal study and extract up to 5 real `#HEX` swatches from color photos (one click to copy)
- **`V` Split Compare**: drag a live curtain between line art and depth map from the same angle

---

### Creative Studio · Numbered Reference Board & Try-On

<p align="center">
  <img src="docs/yixu-studio.png" alt="YIXU studio with a full-width canvas and a bottom creation composer" width="900">
</p>

<table>
  <tr>
    <td width="33.3%" valign="top">
      <img src="docs/home-en.jpg" alt="Outfit library with visual color swatch filters"><br>
      <b>Visual Color Swatches & Bilingual Prompts</b><br>
      <sub>Filter outfits by real color swatches; copying any card or set includes exact-angle public image links.</sub>
    </td>
    <td width="33.3%" valign="top">
      <img src="docs/dark-en.jpg" alt="Dark mode gallery and floating workspace dock"><br>
      <b>Dark Canvas & Floating Workspace</b><br>
      <sub>Collect references without leaving the gallery, edit prompts in the dock, and generate on the spot.</sub>
    </td>
    <td width="33.3%" valign="top">
      <img src="docs/mobile-en.jpg" alt="Mobile touch browsing and card flip"><br>
      <b>Built for Touch & Mobile</b><br>
      <sub>Flip poses, switch angles, assemble sets, and review history comfortably on a phone.</sub>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td width="50%" valign="top">
      <b>Numbered Board & One-Click Moodboard PNG Export</b><br>
      Each card displays its send index (<code>1 / 2 / 3</code>) and camera angle matching <code>image 1 / 2 / 3</code> in the prompt. Shuffle looks, clear with Undo, and <b>export a high-resolution reference sheet PNG</b> ready for Midjourney, Kling, PureRef, or sharing.
    </td>
    <td width="50%" valign="top">
      <b>Fullscreen Gesture Drawing Studio</b><br>
      Launch a distraction-free timed practice session from your current filtered gallery—with <code>30s / 60s / 2m / 5m</code> timers, <code>5 / 10 / 20 / Endless</code> decks, optional chime, mirror / grid / grayscale / depth-flip tools, and a clickable session recap sheet.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <b>Local History with Reference Traceability</b><br>
      Generated outputs stay in your browser’s IndexedDB with mode filters (Try-on / Generate), prompt/model search, clickable thumbnails of the exact references used inside the lightbox, single downloads, and batch ZIP export.
    </td>
    <td width="50%" valign="top">
      <b>Global Command Palette (⌘K) & Fast Picker</b><br>
      Press <code>⌘K</code> / <code>Ctrl+K</code> anywhere to jump across all 12 libraries, search, launch Gesture Practice, or toggle themes & languages; the studio picker adds category chips, Favorites-only filtering, and drag-and-drop uploads.
    </td>
  </tr>
</table>

---

## Twelve Libraries at a Glance

| Group | Libraries | Items | Highlights |
| :--- | :--- | :---: | :--- |
| **Movement** | Poses · Depth poses | `288` × 2 | Paired line sketches and depth maps, multiple angles, in-place card flip & lightbox split compare |
| **People** | Portraits · Expressions · Hairstyles | `1,499` / `95` / `122` | CC0 fictional portraits, ICT-FaceKit expression intensity filters, multi-color hairstyle variants |
| **Wardrobe** | Outfits · Anime outfits · Historical dress | `1,407` / `1,760` / `57` | Visual color swatches & garment filters spanning contemporary, anime, and period outfits |
| **Setting** | Scenes · Lighting · Props · Furniture | `64` / `50` / `32` / `41` | Multi-angle environments, lighting setups, props, and furniture for full scene composition |

---

## Three Ways to Generate

| Mode | Best For | How It Works |
| :--- | :--- | :--- |
| **Cloud API Key** | Fastest setup & top multi-image models | Connect OpenAI, Gemini, Seedream, or any OpenAI / Gemini / xAI-compatible relay. Send directly from your browser or via the site proxy (`http`/`https` and any port supported for custom relays). |
| **Local Engine** | Full privacy & zero API cost | Connect **ComfyUI** or **stable-diffusion.cpp** (`sd-server`) running on your own machine—images never leave your device. Supports built-in single-ref and custom multi-ref ComfyUI API workflows. [Setup guide →](docs/local-engines.md) |
| **AI Agent (MCP)** | Automated reference hunting in Codex / Claude | Ships a read-only stdio MCP server and reference-picking skill so your agent can search all 12 libraries, pick exact angles, and assemble briefs with image links. [MCP guide →](mcp/README.md) |

```sh
# Connect the MCP server (Codex example)
codex mcp add posewear -- node "$PWD/mcp/server.mjs"
```

> Then just ask: “Find a side-view sitting pose with a spring outfit — give me the prompt and reference links.”

---

## Run Locally

Requires **Node.js 24 and Go 1.27.4+**. Guest preview needs no database; accounts and administration use MySQL and Redis:

```sh
git clone https://github.com/atuizz/posewear.git
cd posewear
npm ci
npm start
```

Open `http://127.0.0.1:8787/`. Browsing, favorites, and copying require no account or API key; catalogs load from the public site on first open and images load on demand.

- **Optional accounts**: register and sign in with username and password, or sign in and explicitly link a Linux DO identity. Linux DO credentials are configured in the admin console; no email required. Guest features remain available.
- **Account settings**: the guest page provides authentication, API, content preferences and personal content; signed-in settings use a compact centered sidebar layout with real account details and sync status, API status, shared theme/language preferences and personal links. Password changes, sign-out, imports and sync-error retries remain available. Configured API status does not claim verified connectivity. Signed-in favorites, references and preferences sync; API keys are encrypted. Google/Apple sign-in is not integrated.
- **My references**: portrait, outfit and pose uploads require sign-in, persist across devices and are usable only by their owner. Administrators can view, download and disable them; removing a reference retains its server copy. JPG/PNG/WebP uploads receive standard WebP thumbnails/previews, retain their original and use editable catalog fields; poses have one angles view. Images stay on the private server volume. Run migrate and update both clients and the API; old local uploads are not migrated automatically.
- **Generation history sync**: signed-in results, reference images and parameters sync across devices, including migration of existing member records, delete/undo and an offline queue. Keeps the latest 200; errors remain visible with retry. Guest generation history and browsing stay locally. Clearing browser data does not delete cloud data. Back up `pw_generation_history` and `history-media`. Check: `node tests/history-sync-regressions.js`.

Configure MySQL, Redis and environment secrets before running migrations and initializing the administrator. See [self-hosting](docs/self-hosting.md) and [account APIs](docs/accounts.md).

<details>
<summary><b>Keyboard Shortcuts</b></summary>

| Key | Action |
| :---: | :--- |
| `⌘K` / `Ctrl+K` | Open global Command Palette (libraries, search, Gesture Studio, settings) |
| `/` | Focus search |
| `R` | Pick a random reference |
| `T` | Toggle light / dark theme (works in gallery & lightbox) |
| `L` | Switch reference description language (ZH / EN) |
| `1` – `9` | Jump across libraries |
| `←` `→` / `↑` `↓` | Lightbox: previous / next item, switch camera angle |
| `Z` / `H` / `G` / `B` / `V` | Lightbox: 2× zoom / mirror / composition grid / grayscale value check / split depth compare |
| `Space` | Gesture Studio: pause / resume timer |
| `F` / `A` / `C` / `S` | Lightbox: favorite / add to set / copy prompt / share link |
| `Esc` | Close lightbox, Gesture Studio, Command Palette, or dialog |

</details>

---

## Development & Tests

**Vanilla JS frontend + Gin-Vue-Admin (Go / Vue 3) + MySQL / Redis + R2**. Builds, images, SEO and asset tools use Go without Python. Deploy under one origin using Linux Docker; publish catalog drafts explicitly. See [self-hosting](docs/self-hosting.md). GVA retains its [Apache-2.0 license](backend/LICENSE.upstream).

```sh
# Offline regression suite (works cleanly from source with no asset archive)
npm run test:offline

# Full site regression suite (against local preview or staging build)
npm test
```

Current release **v1.4.0** (2026-11-25) · [Full changelog](CHANGELOG.md)

---

## Sources and Licenses

Code, UI copy, and build scripts are licensed under [MIT](LICENSE). Self-hosting, forking, packaging as a client, or commercial operation are all allowed — **with one condition: do not use the PoseWear name, do not impersonate the official project, and credit the source**.

Image rights are separate from the code license: some upstream galleries below restrict commercial use or redistribution. Clear rights with the original creators before any commercial use, at your own risk.

| Libraries | Source & License |
| :--- | :--- |
| Poses, depth poses, outfits, anime outfits | ギア / [@giaaibusi](https://x.com/giaaibusi) — contact the creator before commercial use or redistribution. [Sketches](https://ai-pose-gallery.pages.dev/) · [Depth](https://ai-pose-depth-gallery.pages.dev/) · [Outfits](https://ai-costume-gallery.pages.dev/) · [Anime outfits](https://ai-costume-anime-gallery.pages.dev/) |
| Portraits | Fictional AI portraits by @agi_aibusi (CC0); please avoid bulk unmodified reposts. [AI Portrait Gallery](https://ai-portrait-gallery.pages.dev/) |
| Hairstyles & selected anime outfits | たき AI / CharaDB — tags CC0, images hotlinked from source. [CharaDB](https://charadb-2fi.pages.dev/) |
| Expressions | WaveSpeed AI Emotion Gallery; head model ICT-FaceKit (© USC Institute for Creative Technologies, MIT) |
| Historical dress, scenes, lighting, props, furniture | Shisei / wquguru (CC0 1.0) |

<div align="center">

<br>

<sub>Inspired by <a href="https://github.com/wzc520pyfm/gen-ai-pose-image">gen-ai-pose-image</a> and <a href="https://github.com/paipiange/nvzhuang">nvzhuang</a> — thank you.</sub>

</div>
