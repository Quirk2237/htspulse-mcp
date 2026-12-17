import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const binPath = path.resolve(__dirname, '../bin/htspulse-mcp.mjs');

const child = spawn(process.execPath, [binPath], {
  stdio: ['pipe', 'pipe', 'pipe'],
});

let stdout = '';
let stderr = '';
child.stdout.on('data', (chunk) => {
  stdout += chunk.toString('utf8');
});
child.stderr.on('data', (chunk) => {
  stderr += chunk.toString('utf8');
});

const requests = [
  {
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: {
      protocolVersion: '2025-03-26',
      capabilities: {},
      clientInfo: { name: 'htspulse-mcp-smoke', version: '0.1.0' },
    },
  },
  { jsonrpc: '2.0', method: 'notifications/initialized' },
  { jsonrpc: '2.0', id: 2, method: 'ping' },
  { jsonrpc: '2.0', id: 3, method: 'tools/list', params: {} },
];

for (const req of requests) {
  child.stdin.write(`${JSON.stringify(req)}\n`);
}
child.stdin.end();

const exitCode = await new Promise((resolve) => child.on('close', resolve));
assert.equal(exitCode, 0, `Expected exit 0, got ${exitCode}. stderr=${stderr}`);

const responses = stdout
  .trim()
  .split('\n')
  .filter(Boolean)
  .map((line) => JSON.parse(line));

const byId = new Map(responses.map((r) => [r.id, r]));

assert.equal(byId.get(1)?.result?.protocolVersion, '2025-03-26', 'initialize must return 2025-03-26');
assert.deepEqual(byId.get(2)?.result, {}, 'ping must return empty result');
const tools = byId.get(3)?.result?.tools || [];
assert.ok(
  tools.some((t) => t.name === 'classify_hts_product'),
  'tools/list must expose classify_hts_product',
);

console.log(`PASS: initialize, notifications/initialized, ping, tools/list (${tools.length} tool)`);
