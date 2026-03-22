# Worklog

## 2026-03-22 — Initial build

### Decisions
- **Playwright over API scraping**: Ocado has no public API. Internal REST endpoints (`/api/search/v1/`, `/api/trolley/v1/`) exist but are cookie-gated and undocumented. Playwright gives us reliable access to all user flows via the rendered DOM.
- **MCP server over CLI**: Integrates directly into Claude Code as tools, more natural than a standalone CLI.
- **Cookie persistence at `~/.ocado/session.json`**: Matches the pattern used by `uk-grocery-cli` (the main existing open-source Ocado tool). Login opens a headed browser, subsequent calls are headless.
- **TypeScript**: Matches the MCP SDK language and Playwright's primary bindings.

### What was built
- `src/browser.ts` — Browser lifecycle, cookie save/load, login flow
- `src/tools.ts` — All 9 MCP tools (login, search, add/remove basket, view basket, delivery slots, order history, favourites, lists)
- `src/index.ts` — MCP server registration and stdio transport
- Configured globally in `~/.mcp.json`

### Open questions
- **Selectors untested against live site** — All DOM selectors are based on research (data-testid patterns, class naming conventions). First real login will reveal what needs fixing.
- **Delivery slot booking** — `ocado_book_slot` was planned but not yet implemented. Slot selection UI may be complex.
- **Rate limiting / anti-bot** — Unknown if Ocado will flag headless Playwright. May need to adjust browser fingerprint or add delays.
- **Quantity editing in basket** — Current approach clicks the increase button N times. May be fragile.
