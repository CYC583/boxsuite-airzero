# Design System: BoxSuite — AirZero 3D Packaging & EU PPWR Engine

## 1. Visual Theme & Atmosphere
An authoritative, Swiss-industrial engineering studio interface with crisp spatial separation, asymmetric precision grids, and tactile spring-physics controls. The atmosphere is clinical yet tangible — evoking a Scandinavian architectural drafting table paired with a high-precision logistics wind tunnel.
- **Density**: 6 / 10 (Balanced Engineering Workbench — airy editorial margins around dense, scannable monospace telemetry)
- **Variance**: 7 / 10 (Asymmetric Split-Screen & Editorial Offsets — zero generic symmetric SaaS templates)
- **Motion**: 6 / 10 (Weighted spring physics for UI controls + smooth 60fps Three.js mechanical packing choreography)

## 2. Color Palette & Roles
Strict neutral architectural base with a single calibrated sustainable-engineering accent and reserved functional compliance states. No purple/blue AI neon gradients, no pure black (`#000000`).

- **Drafting Alabaster** (`#F7F7F4`) — Primary canvas background surface, warm-neutral archival paper feel
- **Pure Drafting Sheet** (`#FFFFFF`) — Elevated workbench panels, 3D viewport frames, and interactive control cards
- **Subtle Blueprint Tint** (`#EFEFE9`) — Recessed input tracks, secondary table headers, and 3D stage backdrops
- **Charcoal Ink** (`#18181B`) — Primary typography, high-contrast display headlines, Zinc-900 depth
- **Technical Slate** (`#52525B`) — Secondary body prose, axis labels, formula annotations
- **Muted Graphite** (`#71717A`) — Tertiary metadata, units, footnotes
- **Hairline Rule** (`#E4E4E0`) — 1px structural borders, table dividers, blueprint gridlines
- **Compliance Emerald** (`#0F766E`) — **Single Primary Accent** (Teal-700, saturation < 78%) for primary CTAs, active toggles, focus rings, and EU PPWR PASS / optimized box wireframes
- **Compliance Emerald Soft** (`#CCFBF1`) — Subtle tint for PASS badges and active pill backgrounds
- **Audit Crimson** (`#B91C1C`) — **Functional Alert Only** (never decorative) for EU PPWR FAIL (>50% empty space), UPS 50 lb AHS cliff triggers, and oversized baseline box overlays
- **Audit Crimson Soft** (`#FEE2E2`) — Subtle tint for FAIL badges and tariff shock callouts
- **Corrugated Kraft** (`#C29B6F`) — Physical material tone exclusively inside Three.js 3D cartons and 2D FEFCO 0201 dieline previews

## 3. Typography Rules
- **Display & UI Sans**: `Geist` (loaded via `next/font/google` with `'Noto Sans TC'` seamlessly paired for Traditional Chinese `zh-TW`) — Tight display tracking (`-0.03em` on headings), weight-driven hierarchy (`600`/`700` for headings, `400`/`500` for UI labels), controlled `clamp()` scaling.
- **Body**: `Geist` + `Noto Sans TC` — Minimum `15px` (`0.9375rem`), relaxed leading (`1.6`), max `65ch` measure for editorial/methodology prose.
- **Technical Monospace**: `Geist Mono` — Mandatory for **all** numerical metrics, box dimensions (`11.5 × 9.5 × 7.25"`), weights (`DIM 10 lb`), percentages (`37.1%`), EPA coefficients, DXF coordinates, and tabular data with `font-variant-numeric: tabular-nums` so numbers never jitter when sliders move.
- **Bilingual Stability Rule**: Reserve consistent button/tab widths and line-heights across `en` and `zh-TW` so toggling language never causes horizontal overflow or vertical layout jumps.
- **Banned**: `Inter`, generic serifs (`Times New Roman`, `Georgia`, `Garamond`), decorative gradient text on headers.

## 4. Component Stylings
- **Buttons**: Flat, architectural precision with subtle `1px` border and `8px` (`0.5rem`) corner radius. Tactile `-1px` active press feedback (`active:translate-y-[1px]`). Primary CTA uses Compliance Emerald (`#0F766E`) fill with crisp white text; secondary actions use Pure Drafting Sheet (`#FFFFFF`) with Hairline Rule border. Minimum `44px` tap height on touch targets. No neon outer glows.
- **Panels & Cards**: Clean `12px` (`0.75rem`) radius, `1px solid #E4E4E0` border, and whisper-soft neutral elevation (`0 1px 2px rgba(24, 24, 27, 0.04)`). In high-density telemetry strips, prefer `1px` top/left hairline dividers over nested boxes.
- **Controls & Sliders**: Precision industrial range sliders with Compliance Emerald (`#0F766E`) active track, crisp circular thumb with `2px` white ring, and live monospace readout aligned to the right of the label (label above, helper/error text below).
- **Compliance & Tariff Badges**: Monospace uppercase pills (`EU PPWR PASS`, `EU PPWR FAIL`, `UPS 50 LB AHS`, `SIPP EXEMPT`) using high-contrast ink on soft tint backgrounds — zero emojis.
- **Loading States**: Layout-matched skeletal shimmer blocks with subtle warm-neutral pulse while Web Worker optimizes 10,000 orders — no generic spinning circles.
- **Empty & Error States**: Clear inline validation messages for malformed CSV rows (highlighting exact missing columns like `length_cm` or `weight_g`) with one-click "Load Olist Sample" recovery.

## 5. Layout Principles
- **Asymmetric Hero Workbench**: Left-aligned editorial value proposition paired with the Tariff Shock Time Machine toggle at the top, immediately flowing into the **Synced Dual-Viewport 3D X-Ray Split-Screen** (`grid-template-columns: 1fr 1fr` on desktop, collapsing cleanly to stacked single column below `768px`).
- **Grid-First Containment**: Centered `max-width: 1440px` container with `clamp(1rem, 3vw, 2rem)` outer gutters. Use CSS Grid (`grid-cols-12`) for asymmetric splits (e.g., 7-col 3D/Chart stage + 5-col Control/Audit inspector) — **no** generic 3-equal-card marketing rows.
- **Viewport Discipline**: Use `min-h-[100dvh]` where full-height framing is needed; never `h-screen`. Zero horizontal scroll at any viewport from `375px` mobile to `1440px+` desktop.
- **Spatial Separation**: Zero overlapping text over 3D geometry or charts. Status badges inside 3D viewports sit cleanly in dedicated top/bottom header strips outside the rotating carton bounding area.

## 6. Motion & Interaction
- **Spring Physics**: Interactive transitions (tab indicators, mode toggles, drawer reveals) use weighted spring curves (`stiffness: 100, damping: 20` or equivalent cubic-bezier `cubic-bezier(0.22, 1, 0.36, 1)`).
- **3D Packing Choreography**: Smooth step-by-step item drop-in along Z/Y axis, 30-degree diagonal glide-in for elongated items, and top-flap cut-down animation for Multi-Depth boxes.
- **Hardware Acceleration**: Animate strictly via `transform` and `opacity`. Isolate Three.js canvas inside dedicated Client Components so UI slider drags remain responsive at 60fps.

## 7. Anti-Patterns (Strictly Banned)
- **No emojis anywhere** in UI chrome, badges, headings, or buttons (use crisp `lucide-react` 1.5px technical line icons only).
- **No `Inter` font**, no generic serif fonts, no pure black (`#000000`).
- **No AI purple/blue neon gradients**, no glowing box shadows, no glassmorphism blur soup.
- **No 3-column equal marketing cards** or centered generic SaaS hero banners.
- **No fabricated metrics or placeholder statistics** — every number comes directly from the deterministic engine.
- **No AI copywriting clichés** ("Elevate", "Seamless", "Unleash", "Next-Gen", "Revolutionize") and no filler UI prompts ("Scroll to explore", bouncing arrows).
- **No `LABEL // YEAR` cyber-slop formatting**.
