# Ocado MCP Server

MCP server for Ocado grocery shopping, using Playwright browser automation.

## Architecture

- **MCP transport**: stdio via `@modelcontextprotocol/sdk`
- **Browser automation**: Playwright (Chromium, headless by default)
- **Session management**: Cookie-based auth stored at `~/.ocado/session.json`
- **Login**: Opens a headed browser for manual credential entry, then saves cookies

## Key patterns

- All tools go through `withPage()` in `src/tools.ts` which handles page lifecycle and session persistence
- Product data is extracted via `page.evaluate()` DOM queries — Ocado has no public API
- Selectors use multiple fallbacks (`data-testid`, class-based, semantic) since Ocado's DOM may change
- The server is stateful: a single browser instance is reused across tool calls

## Known constraints

- Ocado uses server-side rendering with React hydration — most data is in `__INITIAL_STATE__` embedded in HTML
- Internal APIs are under `/api/` (blocked by robots.txt) — we use DOM scraping instead
- Session cookies expire; users may need to re-run `ocado_login` periodically
- Selectors are best-effort and will need tuning against the live site

## Development

```bash
npm run build    # Compile TypeScript
npm run dev      # Watch mode
npm run start    # Run the server directly
```

## Testing changes

After modifying selectors or tools, rebuild and restart Claude Code to pick up changes.
The MCP server is configured globally in `~/.mcp.json`.
