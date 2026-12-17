#!/usr/bin/env node
/**
 * htspulse-mcp: Zero-dependency stdio-to-Streamable-HTTP bridge for HTSPulse MCP.
 * Connects stdio MCP clients (Claude Desktop, Cursor, Windsurf, CLI agents)
 * to https://htspulse.com/mcp (protocol 2025-03-26).
 */
import readline from 'node:readline';

const VERSION = '0.1.0';
const ENDPOINT = (process.env.HTSPULSE_MCP_URL || 'https://htspulse.com/mcp').trim();
const API_KEY = (process.env.HTSPULSE_API_KEY || '').trim();
const TIMEOUT_MS = Number(process.env.HTSPULSE_TIMEOUT_MS || 30000);

const args = process.argv.slice(2);
if (args.includes('--version') || args.includes('-v')) {
  process.stdout.write(`htspulse-mcp ${VERSION}\n`);
  process.exit(0);
}
if (args.includes('--help') || args.includes('-h')) {
  process.stdout.write(
    [
      `htspulse-mcp v${VERSION}`,
      '',
      'Stdio MCP bridge for HTSPulse (https://htspulse.com/mcp).',
      'Returns live 10-digit USITC HTSUS codes, stacked Chapter 99 duties',
      '(Section 301, 232, IEEPA, USMCA, CBP MPF), and CBP CROSS rulings.',
      '',
      'Environment variables:',
      '  HTSPULSE_API_KEY     Optional Bearer key (Team/Broker plans).',
      '                       Omit for 20 free anonymous calls/day per IP.',
      '  HTSPULSE_MCP_URL     Override endpoint (default: https://htspulse.com/mcp).',
      '  HTSPULSE_TIMEOUT_MS  Request timeout in ms (default: 30000).',
      '',
    ].join('\n'),
  );
  process.exit(0);
}

let sessionId = null;

function writeMessage(obj) {
  process.stdout.write(`${JSON.stringify(obj)}\n`);
}

function writeError(id, code, message, data) {
  const err = { code, message };
  if (data !== undefined) err.data = data;
  writeMessage({ jsonrpc: '2.0', id: id ?? null, error: err });
}

function parseSseMessages(rawText) {
  const out = [];
  const blocks = rawText.split(/\r?\n\r?\n/);
  for (const block of blocks) {
    const dataLines = block
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trimStart());
    if (dataLines.length === 0) continue;
    const payload = dataLines.join('\n').trim();
    if (!payload || payload === '[DONE]') continue;
    try {
      out.push(JSON.parse(payload));
    } catch {
      // Ignore non-JSON SSE control frames.
    }
  }
  return out;
}

async function handleRequest(msg) {
  // JSON-RPC notifications have no id; acknowledge silently per MCP stdio spec.
  if (msg.id === undefined || msg.id === null) {
    return;
  }

  if (msg.method === 'ping') {
    writeMessage({ jsonrpc: '2.0', id: msg.id, result: {} });
    return;
  }

  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
    'User-Agent': `htspulse-mcp/${VERSION}`,
  };
  if (API_KEY) headers.Authorization = `Bearer ${API_KEY}`;
  if (sessionId) headers['Mcp-Session-Id'] = sessionId;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers,
      body: JSON.stringify(msg),
      signal: controller.signal,
    });

    const returnedSession = res.headers.get('mcp-session-id');
    if (returnedSession) sessionId = returnedSession;

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const rawBody = await res.text();

    if (!res.ok) {
      let parsed = null;
      try {
        parsed = JSON.parse(rawBody);
      } catch {
        // Non-JSON error body.
      }
      if (parsed && parsed.jsonrpc === '2.0' && parsed.error) {
        writeMessage({ jsonrpc: '2.0', id: msg.id, error: parsed.error });
        return;
      }
      writeError(msg.id, -32000, `Upstream MCP HTTP ${res.status}`, rawBody.slice(0, 500));
      return;
    }

    if (contentType.includes('text/event-stream')) {
      const events = parseSseMessages(rawBody);
      if (events.length === 0) {
        writeError(msg.id, -32603, 'Empty event-stream response from HTSPulse MCP');
        return;
      }
      for (const evt of events) {
        writeMessage(evt);
      }
      return;
    }

    if (!rawBody.trim()) {
      writeMessage({ jsonrpc: '2.0', id: msg.id, result: {} });
      return;
    }

    const json = JSON.parse(rawBody);
    writeMessage(json);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    writeError(msg.id, -32001, `HTSPulse MCP request failed: ${detail}`);
  } finally {
    clearTimeout(timer);
  }
}

const rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

const pending = new Set();

rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    writeError(null, -32700, 'Parse error: invalid JSON-RPC message');
    return;
  }

  const messages = Array.isArray(parsed) ? parsed : [parsed];
  for (const msg of messages) {
    const task = handleRequest(msg).finally(() => pending.delete(task));
    pending.add(task);
  }
});

rl.on('close', async () => {
  if (pending.size > 0) {
    await Promise.allSettled(Array.from(pending));
  }
  process.exit(0);
});
