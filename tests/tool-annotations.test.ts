import { mkdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { createApplication } from '../src/server/app.js';

type App = Awaited<ReturnType<typeof createApplication>>;
let app: App;
let client: Client;
let transport: StreamableHTTPClientTransport;

// Expected effect of each tool on the household data, expressed as MCP tool annotations.
// readOnlyHint defaults to false and destructiveHint defaults to true when omitted.
// A tool that changes or removes existing activities or agreements is not additive-only.
const expected: Record<string, { readOnly: boolean; destructive?: boolean; idempotent?: boolean }> = {
  get_household_state: { readOnly: true },
  get_fairness_ledger: { readOnly: true },
  find_conflicts: { readOnly: true },
  // Replaces only this session's in-memory proposal menu; household data is not changed.
  propose_plans: { readOnly: true },
  // Moves existing activities and supersedes affected agreements after consent.
  commit_plan: { readOnly: false, destructive: true, idempotent: false },
  // "cancel" removes an activity; "extend" rewrites its end time. Both supersede agreements.
  report_change: { readOnly: false, destructive: true, idempotent: false },
  reset_demo: { readOnly: false, destructive: true },
};

beforeEach(async () => {
  await mkdir('data/tests', { recursive: true });
  app = await createApplication({ dataFile: `data/tests/annotations-${randomUUID()}.json` });
  const endpoint = (await app.listen(0)).url;
  client = new Client({ name: 'roomlilt-annotations', version: '1.0.0' });
  transport = new StreamableHTTPClientTransport(new URL(endpoint));
  await client.connect(transport);
});

afterEach(async () => {
  await transport.terminateSession().catch(() => undefined);
  await client.close().catch(() => undefined);
  await app.close();
});

describe('tool annotations', () => {
  it('lists exactly the tools described in the annotation table', async () => {
    const names = (await client.listTools()).tools.map(tool => tool.name).sort();
    expect(names).toEqual(Object.keys(expected).sort());
  });

  it.each(Object.entries(expected))('%s advertises annotations that match its effect', async (name, want) => {
    const tool = (await client.listTools()).tools.find(candidate => candidate.name === name);
    expect(tool).toBeDefined();
    const annotations = tool!.annotations ?? {};
    expect(annotations.readOnlyHint ?? false).toBe(want.readOnly);
    if (!want.readOnly) {
      expect(annotations.destructiveHint ?? true).toBe(want.destructive);
      if (want.idempotent !== undefined) expect(annotations.idempotentHint ?? false).toBe(want.idempotent);
    }
  });

  it('marks every tool that can remove an activity as destructive', async () => {
    const tools = (await client.listTools()).tools;
    for (const name of ['report_change', 'reset_demo']) {
      const annotations = tools.find(tool => tool.name === name)?.annotations ?? {};
      expect(annotations.readOnlyHint ?? false).toBe(false);
      expect(annotations.destructiveHint ?? true).toBe(true);
    }
  });
});
