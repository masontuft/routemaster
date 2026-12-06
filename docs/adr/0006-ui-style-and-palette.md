# ADR 0006: UI Style and Palette

## Status

Accepted

## Date

2026-10-30

## Context

The UI style rules live in the skills: `ui-design-foundations` and the three `ui-style-*` skills. This ADR records the choice only and does not copy their rules.

## Decision drivers

- Most of Routemaster is forms, tables and dashboards, which is the use case the conservative style names.
- The site also has public marketing pages and error pages where a stronger look is acceptable.

## Decision

- Base style: `ui-style-conservative`.
- Page and section overrides:
  - Marketing pages (home, services and pricing, about, contact) use `ui-style-futuristic`.
  - The custom 404 and error pages use `ui-style-over-the-top`.
  - Everything else (login, register, request form, customer dashboard, dispatcher routes, owner and admin dashboards, reviews) uses the base style.
- Palette: `enterprise`. Settled for Routemaster: deep blue, white, and bubblegum pink.
- Mobile platform layer: `ui-design-mobile` applies as phone-browser responsiveness for this website only. There is no native app in this repo.

## Alternatives considered

- Palettes `health` and `premium`, from `ui-design-foundations`. The `health` palette's brand and accent swatches can only be fills. `premium` is dark-first.
- No overrides (an empty map). Mason chose to override.

## Consequences

- The foundations floors and the shared palette apply on every page, including the loud ones.
- The Enterprise palette is confirmed (Mason, 2026-11-02): deep blue, white, and bubblegum pink. `health` and `premium` stay the rejected alternatives for this project.
- Each extra style is another ruleset to follow and review.
- Mason read the "separate project" note on mobile as: this repo is a website, so the mobile layer is only about phone browsers. Revisit if a native app appears.
- Built (segments 8a and 8b): the base, the futuristic marketing pages (home, services, contact) and the over-the-top 404 and error pages. The page for an unreadable request (400, 412, 413, 415 and 416) is over-the-top too. The 403 and 429 pages stay conservative. Fonts are the system stack only, so no font files or external requests; the loud pages use "Arial Black" or Impact when installed.
- Not built: the About page, which waits for copy from Mason ([#24](https://github.com/masontuft/routemaster/issues/24)).

## Design amendment, 2026-12-05

Mason selected Apple-inspired squircle corners throughout the UI, including the Areas calendar, staff controls, marketing pages, and error panels. This replaces the earlier style-specific hard, rounded, and capsule corner choices; it does not change the selected styles or palette. The shared definition, component-size tokens, native guidance, and browser fallback live in `skills/ui-design-foundations/SKILL.md`; the other four UI skills point to that definition.

The implementation uses continuous CSS squircle corners where supported and ordinary rounded corners as the compatibility fallback. It preserves focus visibility and touch targets. The fallback is part of the design plan, so the website does not depend on a particular browser engine.

## References

- `skills/ui-design-foundations/SKILL.md`
- `skills/ui-style-conservative/SKILL.md`
- `skills/ui-style-futuristic/SKILL.md`
- `skills/ui-style-over-the-top/SKILL.md`
- `skills/ui-design-mobile/SKILL.md`
