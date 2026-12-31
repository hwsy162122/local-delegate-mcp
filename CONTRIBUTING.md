# Contributing to `local-delegate-mcp`

Contributions, bug reports, and feature ideas are warmly welcome!

## Development Setup

```bash
git clone https://github.com/hwsy162122/local-delegate-mcp.git
cd local-delegate-mcp
npm install
npm test
```

## Guidelines
- Keep the server lightweight with minimal runtime dependencies.
- All local HTTP calls must bypass system proxy variables (`HTTP_PROXY`/`HTTPS_PROXY`) so localhost endpoints stay reliable.
- Add unit tests in `test/` for any new tool, parser, or client behavior.
- Ensure `npm test` passes on Node 20+.
