# Twinkle design system

Twinkle pairs an off-white editorial layout with a signal-orange frame, clipped corners and a four-point glint. Pair the mark with a tight Manrope wordmark. Use the shared Brand component for the lockup and BrandMark where only the icon is needed.

[Desktop reference](docs/home.png) · [Mobile reference](docs/mobile.png) · [Studio reference](docs/studio.png)

## Sources and composition

The supplied Splācio board informs the typography, spacing, palette and square actions. The [workshop page](https://adrianobinhara.com/workshop-animacao-com-ia/) informs the layered phone, angled prints and hand-drawn pointer. [SMMCopilot](https://smmcopilot.ai/) informs short, action-led copy. [VEED](https://www.veed.io/) informs the studio rail and vertical preview. Twinkle uses original artwork, words and interactions.

Place the logo and account actions on either side of Home, Use Case and Pricing. At narrow widths use a keyboard-accessible menu. Tools lives in the footer. Keep the hero left-aligned on desktop with the phone emerging from the baseline on the right. Stack text first on mobile. Follow pale paper with a black editorial gallery. Place real action labels beside simple Lucide icons.

## Palette

The seven reference colors are defined once in src/app/globals.css. This table documents the intended values. Update the document alongside any approved token change.

| Tailwind semantic token | TypeScript binding | Value | Role |
| --- | --- | --- | --- |
| primary | globalColors.primary | #FE522D | signal orange, action surface, glint |
| foreground | globalColors.ink | #050505 | type and dark sections |
| muted-foreground | globalColors.muted | #717070 | secondary accents |
| background | globalColors.paper | #F8F9F4 | page |
| secondary | globalColors.cream | #F8F1EA | selected tool |
| border | globalColors.line | #E4E4E4 | rules and separators |
| card | globalColors.surface | #FFFFFF | panels, photo frames and reverse text |
| studio | — | #F3F5F2 | dashboard canvas |
| warning | — | #AD241C | low or exhausted coupon availability |
| caption-lime / caption-sky | — | #DEFF61 / #75E9FF | dynamic caption emphasis |
| caption-muted | — | #C0C5CF | inactive contrast captions |

Use semantic utility names such as bg-primary and text-foreground. SVG and inline styles can use globalColors from src/lib/colors.ts. The standalone favicon mirrors the primary token because it renders outside the document. Keep normal-size text in ink on orange. Keep small text on light backgrounds dark enough for 4.5:1 contrast. Reserve orange on paper for large emphasis and non-essential decoration. Never communicate state by hue alone.

## Type and geometry

- Load Manrope and Inter once through next/font in src/app/layout.tsx. No manual font installation, font packages, remote CSS imports or additional families.
- Use Manrope 600 for headings, 700 for the hero and 400–500 for body copy. Inter 500–600 handles UI controls, labels and compact metadata.
- The board's desktop display scale is 80, 72, 60, 44 and 40 px. Use 72 px as the section cap, 40–48 px for compact headings and 24–28 px for studio subsections. The two-line landing headline has a deliberate 64–120 px fluid exception. Body copy is 14–20 px with up to 21 px for the lead. Labels start at 12 px.
- Marketing content caps at 1160 px with 5% side margins below that. Space on a 4 px grid. Prefer 8, 16, 24, 32, 48, 64 and 96 px. The studio can fill the viewport.
- Square buttons, thin borders, flat cards. Round the switch thumb and decorative shapes only. Use shadows for physical layers and the player. Keep primary actions at least 44 px high.
- Keep keyboard focus visible, label inputs and switches, support reduced motion, use descriptive alt text for meaningful images and hide duplicate decorative imagery from assistive technologies.

## Studio dashboard

The shared workspace uses a sidebar with page search, a breadcrumb, and a persistent account row on desktop. Today pairs an account activity summary with a daily idea, a recent draft list and a recording rail. On phones, panels stack and the four main studio destinations sit in a bottom bar. The studio sits on a solid canvas, and its links stay inside the signed-in workspace.

## Component ownership

Use the local shadcn/ui Button, Switch, Dialog, Input, Label, Progress, Accordion and Tabs. Keep variant decisions there. Preserve focus management and keyboard behaviours. For a new visual pattern, first decide if an existing shared primitive can express it. Compare at 375, 768, 1280 and 1440 px before release.
