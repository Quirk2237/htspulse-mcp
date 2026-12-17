# HTSPulse MCP Server

Official Model Context Protocol (MCP) server and zero-dependency stdio bridge for [HTSPulse](https://htspulse.com).

Give Claude Code, Cursor, Claude Desktop, Windsurf, or custom AI agents live **10-digit USITC HTSUS classification**, **stacked Chapter 99 duties** (Column 1 MFN, Section 301, Section 232, IEEPA, USMCA/FTA exemptions, and CBP MPF), and verified **CBP CROSS binding ruling citations**.

- **Hosted Streamable HTTP endpoint:** `https://htspulse.com/mcp` (MCP protocol `2025-03-26`)
- **Free evaluation quota:** 20 anonymous MCP calls/day per IP with zero signup or API key
- **Production quotas:** Bearer API keys included on Team ($149/mo, 5,000 SKUs/mo) and Broker & API ($299/mo, 25,000 SKUs/mo) at [htspulse.com](https://htspulse.com)
- **Machine-readable docs:** [llms.txt](https://htspulse.com/llms.txt) | [OpenAPI 3.1](https://htspulse.com/openapi.json) | [SKILL.md](https://htspulse.com/SKILL.md)

## Option 1: Direct Streamable HTTP (Recommended)

Clients that natively support Streamable HTTP MCP do not need any local package.

### Claude Code

```bash
claude mcp add --transport http htspulse https://htspulse.com/mcp
```

With a Team or Broker Bearer key:

```bash
claude mcp add --transport http htspulse https://htspulse.com/mcp \
  --header "Authorization: Bearer YOUR_HTSPULSE_API_KEY"
```

### Cursor (`.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "htspulse": {
      "url": "https://htspulse.com/mcp"
    }
  }
}
```

## Option 2: Stdio Bridge (`npx htspulse-mcp`)

For Claude Desktop or stdio-only MCP clients, run this zero-dependency bridge over stdio (Node.js 18+):

### Claude Desktop (`claude_desktop_config.json`)

```json
{
  "mcpServers": {
    "htspulse": {
      "command": "npx",
      "args": ["-y", "htspulse-mcp"],
      "env": {
        "HTSPULSE_API_KEY": ""
      }
    }
  }
}
```

Leave `HTSPULSE_API_KEY` empty (or omit `env`) to use the 20 free anonymous calls/day tier.

## Tool: `classify_hts_product`

Classifies a plain-text product description (or existing HTS code) and computes stacked US import duties for the specified country of origin.

### Input Schema

| Parameter | Type | Required | Description |
| --- | --- | --- | --- |
| `productDescription` | `string` | Yes | Plain-text product description (2 to 500 chars) or existing HTS code |
| `originCountry` | `string` | Yes | ISO-2 country code (for example `CN`, `VN`, `MX`, `DE`, `TW`) |
| `declaredValueUsd` | `number` | No | Declared customs value in USD for itemized dollar duty and CBP MPF calculation |

### Example `curl` Verification

```bash
curl -sS -X POST https://htspulse.com/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/call",
    "params": {
      "name": "classify_hts_product",
      "arguments": {
        "productDescription": "Lithium-ion battery packs for consumer electronics",
        "originCountry": "CN",
        "declaredValueUsd": 50000
      }
    }
  }'
```

## Environment Variables (Stdio Bridge)

| Variable | Default | Description |
| --- | --- | --- |
| `HTSPULSE_API_KEY` | *(unset)* | Optional Team/Broker Bearer token |
| `HTSPULSE_MCP_URL` | `https://htspulse.com/mcp` | Override Streamable HTTP MCP endpoint |
| `HTSPULSE_TIMEOUT_MS` | `30000` | Upstream HTTP timeout in milliseconds |

## Local Verification

```bash
npm test
```

## Disclaimer

HTSPulse is built for pre-entry classification research, landed-cost modeling, and tariff change monitoring grounded in official USITC HTSUS schedules and CBP CROSS rulings. Confirm formal US Customs and Border Protection (CBP) entries with a licensed customs broker.

## License

MIT
