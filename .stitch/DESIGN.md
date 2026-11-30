# Design System: BoxSuite — Industrial CAD Packaging Studio (V2)

## 1. Visual Theme & Atmosphere
A tactile, **Dark Obsidian Industrial CAD Studio** inspired by Teenage Engineering, Shapr3D, and Fusion 360 — completely rejecting generic light-mode SaaS card templates and AI-generated landing pages. The interface feels like a precision desktop packaging workbench where physical corrugated cartons sit under studio lighting on a dark drafting grid.
- **Density**: 5 / 10 (Clean App Workspace — progressive disclosure hides advanced knobs until needed)
- **Variance**: 8 / 10 (App-First Tabbed Studio Shell, Full-Bleed 3D Stage, Left Inspector + Right Canvas)
- **Motion**: 6 / 10 (Crisp hardware-button clicks, smooth 60fps Three.js studio orbit & packing playback)

## 2. Color Palette & Roles
Machined dark neutral surfaces with a single bold **Signal Safety Orange** industrial accent (zero AI purple/blue neon, zero teal-on-white SaaS clichés, zero pure `#000000`).

- **Drafting Obsidian** (`#0E1013`) — Primary studio canvas & 3D viewport backdrop
- **Machined Panel** (`#16191E`) — Sidebar inspector, workspace bar, and structured panels
- **Raised Graphite** (`#1E2229`) — Interactive controls, segmented switches, hover surfaces
- **Machined Hairline** (`#2A2F3A`) — 1px structural dividers & CAD grid borders
- **Chalk Ink** (`#F4F4F0`) — Primary headings and high-contrast values
- **Brushed Aluminum** (`#9CA3AF`) — Plain-language helper text and labels
- **Dim Steel** (`#6B7280`) — Secondary units and footnotes
- **Signal Safety Orange** (`#EA580C`, hover `#F97316`) — **Single Primary Accent** for primary CTAs, active step indicators, slider thumbs, and key callouts
- **Compliance Mint** (`#10B981`) — Functional PASS state (EU PPWR <= 50%, optimized carton wireframe)
- **Violation Red** (`#EF4444`) — Functional FAIL state (EU PPWR > 50%, oversized carton wireframe, UPS AHS cliff)
- **Corrugated Kraft** (`#D4A373`) — Physical cardboard material inside 3D studio & 2D cut blueprint

## 3. Typography Rules
- **Display & UI Sans**: `Space Grotesk` + `Noto Sans TC` — Crisp geometric industrial personality, plain-spoken headings, never screaming.
- **Technical Monospace**: `JetBrains Mono` — All dimensions, weights, percentages, and CAD coordinates with `tabular-nums`.
- **Plain-Language Copy Rule**: Never use opaque jargon as primary headings. Lead with human-first phrasing ("See the Waste", "Find Your Best Boxes", "Box Checkup & Cut Files") and tuck regulatory/formula details into concise helper hints or the Reference tab.

## 4. Guided App Architecture (Anti-Overwhelm)
- **No endless scrolling wall of widgets**: Organized into a **3-Step Guided Studio Workflow** in the top bar:
  1. **Step 1: See the Waste** — Instant 3-second side-by-side 3D studio comparison with 3 plain numbers (Wasted Air, Shipping Cost, EU Rule Pass/Fail) and a clear "Next Step" CTA.
  2. **Step 2: Find Your Best Boxes** — Left inspector (Start Here: pick real Olist orders or upload CSV + Download Sample CSV; 3 basic controls; collapsible Advanced Settings drawer) + Right stage (Savings summary, Best Boxes to Buy table, Pareto chart).
  3. **Step 3: Box Checkup & Cut Files** — Interactive "12×12×12 Hidden Fee Trap" tester, live 2D flat cut blueprint, 1-click Factory `.DXF` download, EU Compliance `.JSON`, and Warehouse Packing Guide `.PDF`.
  4. **How We Calculate** — Dedicated audit tab for judges (formulas, Olist dataset cleaning log, EPA WARM v16 citations, honest limitations).

## 5. Anti-Patterns (Strictly Banned)
- No light-mode white-card SaaS templates, no teal-on-alabaster clichés, no purple/blue AI neon.
- No uppercase `EYEBROW · BUZZWORD · TAG` AI headers.
- No dumping 15 toggles on screen at once — collapse advanced options by default.
- No emojis anywhere.
