# Design System: BoxSuite — Nordic Architectural Studio (V3)

## 1. Visual Theme & Atmosphere
An effortlessly refined, tactile **Nordic Architectural & Industrial Design Studio** inspired by Braun, Figma, Stripe, and Apple Hardware — completely eliminating harsh dark-black/orange contrast and generic AI dashboard clichés. Crisp white floating workbenches sit on a soft cool-mist studio canvas with generous breathing room, soft layered elevation, and restrained button hierarchy.

## 2. Color Palette & Roles
- **Studio Mist** (`#F4F5F7`) — Calm page background
- **Pure Workbench** (`#FFFFFF`) — Elevated primary panels (`rounded-2xl`, subtle layered shadow)
- **Recessed Stone** (`#F8FAFC`) — Secondary surfaces, recessed tables, 2D blueprint sheet
- **Studio Cyclorama** (`#ECEFF3`) — Soft light 3D studio stage backdrop
- **Deep Slate Ink** (`#0F172A`) — Primary headings, primary ink CTAs, high-contrast figures
- **Cool Slate** (`#475569`) — Body copy and helper descriptions
- **Muted Steel** (`#64748B`) — Metadata and secondary units
- **Refined Hairline** (`#E2E8F0`) — Crisp 1px borders and internal dividers
- **Architectural Cobalt** (`#2563EB`, hover `#1D4ED8`, soft `#EFF6FF`) — Single primary accent for active chips, slider thumbs, chart bars, and key interactive states
- **Sage Pass** (`#059669`, soft `#ECFDF5`) — Functional EU PPWR PASS badge & optimized 3D wireframe
- **Coral Fail** (`#E11D48`, soft `#FFF1F2`) — Functional EU PPWR FAIL badge & oversized 3D wireframe
- **Corrugated Kraft** (`#CFA172`) — Tactile natural cardboard inside 3D studio & 2D cut blueprint

## 3. Edge, Grid & Button Craft
- **Outer Panels**: `rounded-2xl` (16px), `1px solid #E2E8F0`, layered soft shadow (`0 1px 2px rgba(15,23,42,0.04), 0 6px 16px rgba(15,23,42,0.03)`). Never wrap whole cards in loud red or green borders.
- **Navigation**: Segmented pill track (`rounded-full bg-slate-100 p-1`) with crisp white active pill (`bg-white shadow-sm text-slate-900`) and subtle numbered step indicator.
- **Button Hierarchy**: Maximum 1 high-contrast primary CTA (`bg-ink text-white rounded-xl`) per view; secondary controls use soft white bordered pills (`bg-white border-slate-200 rounded-xl`); active toggles use delicate Cobalt tint (`bg-blue-50 border-blue-200 text-blue-700`).
- **Typography**: `Space Grotesk` + `Noto Sans TC` + `JetBrains Mono` (`tabular-nums`). Zero emojis.
