# Design principles

Read this before you change anything a person sees. The values live in the code. If the two disagree, the code is right and this file needs a fix.

The widget and the admin look different on purpose because they have different jobs.

| | Widget | Admin |
|---|---|---|
| Job | A guest on someone else's page | A quiet tool for the operator |
| Tokens | `src/widget/ui/styles.ts` (`--fk-*`) | `src/worker/admin/pages.ts` (`:root`) |
| Font | Urbanist, served by the gateway | System font |
| Shape | 30px panel, 22px boxes, pill controls | 8px controls, rows with hairlines |
| Color | Neutral surfaces, one violet accent. Light, dark or following the visitor's system, set per project | Neutral ground, the same violet, red for failure |
| Phone | Full-screen sheet up to 600px, input above the keyboard | One column, menu instead of the sidebar |

The OAuth consent page follows the admin. The landing page and the test page use Urbanist.

## Both surfaces

1. One accent, one meaning. Violet marks the primary action, the current selection and focus.
2. Light and dark are equal. Check every change in both. Text keeps a contrast of at least 4.5:1.
3. Native controls and shared tokens. No component library and no framework. Ionic was measured and is larger than the whole admin module (ADR-014). Do not add a color, radius or font size next to the tokens.
4. Every control works by keyboard and shows a visible focus ring. An icon button has a text label for screen readers.
5. English and German ship together. Every new widget string gets both, in `src/widget/ui/i18n.ts`. Leave room for the longer German text.
6. Size is part of the design. `pnpm check:bundle` enforces a budget for each bundle. Raising one needs a reason in ADR-014 or in `scripts/check-bundle.mjs`.

## Widget

- It lives in a Shadow DOM and must neither inherit from the host page nor change it. That includes scrollbars, focus and zoom.
- One thing at a time: write, answer one question, done. Sending stays possible at every step.
- Never rebuild a field while someone types in it.
- Touch fields use 16px text so that iOS does not zoom in.

## Admin

- One filled button per screen. Everything else is quieter or sits in a menu.
- Lists are rows, not cards, and never a card inside a card.
- Red is for failure only. Every other status is plain words.
- A label sits next to its value, with one explanatory line where it is needed. No tooltips.

## Words

Say what happened and what the person can do next. Use the words of the person reading, not the names in the code. A delivery that may have failed is called uncertain, never successful.

## How a UI change gets in

1. Look at the current screens first.
2. For a new screen or layout, make a mockup with variants under `docs/design/mockups/` and wait for the maintainer's pick.
3. Build it, run `pnpm e2e`, and click every changed control in a real browser in each state it can have.
4. Put screenshots in light and dark, at phone and desktop width, into the pull request. Use invented data only.
