# MCP door

Muster exposes a read-only MCP server at `https://muster-kinnoskis-projects.vercel.app/api/mcp` (Streamable HTTP, JSON responses, no keys). It never signs and never sends.

| Tool | What it does |
|---|---|
| `check_payee(name, payer?)` | What QIE ID says about a `.qie` name right now. With a payer address, whether a run would pay or hold it. |
| `explain_hold(holdId)` | One sentence: the reason, sealed address against observed address, when the payer may reconfirm. |
| `list_holds(payer)` | The holds a payer has opened, with status. |
| `prepare_run(payer, lines)` | A preview of each line and unsigned calldata for the QUSDC approval and the pay call. A human signs. |

## How an agent uses it

An agent that resolves names through QIE's own Wallet MCP (`qie_resolve_name`) can ask this door whether the payer's confirmed state still holds before a human signs. QIE's MCP says where a name points. Muster's says whether that is still where the payer agreed it should point.

## Claude Code or Cursor

```json
{
  "mcpServers": {
    "muster": { "type": "http", "url": "https://muster-kinnoskis-projects.vercel.app/api/mcp" }
  }
}
```

Try it from a terminal:

```bash
curl -s https://muster-kinnoskis-projects.vercel.app/api/mcp -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"check_payee","arguments":{"name":"errmf334.qie"}}}'
```

## QIE's own Wallet MCP, compared live

The check page also asks QIE's Wallet MCP (`qie_resolve_name`) where the name points, through `/api/compare`, and shows whether it agrees with what Muster would seal. For some names the two disagree, because QIE's MCP reads the `qie` currency record and Muster reads the `evm` metadata first. The seal pins the answer, so a payer is protected either way.
