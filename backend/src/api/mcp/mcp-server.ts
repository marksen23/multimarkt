import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { ReadAccessService } from '../../application/read-access/read-access.service';
import { SALES_PERIODS } from '../../domain/sales/sales-period';
import { ITEM_LIFECYCLE_STATES } from '../../domain/state-vocabulary';

const READ_ONLY = { readOnlyHint: true, openWorldHint: false };

/** Die Werkzeuge des Lesezugangs. Keines schreibt, keines ruft ein Portal. */
export function buildMcpServer(read: ReadAccessService, userId: string): McpServer {
  const server = new McpServer(
    { name: 'multimarkt', version: '1.0.0' },
    { instructions: 'Lesezugang zu Multimarkt. Beträge in Euro, Datum JJJJ-MM-TT. Ändern kann dieser Zugang nichts.' },
  );

  server.registerTool(
    'artikel_suchen',
    {
      description: 'Artikel im Bestand, neueste zuerst. `total` nennt alle Treffer, auch über `limit` hinaus.',
      inputSchema: {
        text: z.string().max(200).optional().describe('Teil des Titels'),
        status: z.enum(ITEM_LIFECYCLE_STATES).optional(),
        limit: z.number().int().min(1).max(200).default(50),
      },
      annotations: READ_ONLY,
    },
    async (args) => json(await read.searchItems(userId, args)),
  );

  server.registerTool(
    'artikel_ansehen',
    {
      description: 'Ein Artikel mit Merkmalen, Beschreibung und Anzeigen.',
      inputSchema: { id: z.uuid().describe('id aus artikel_suchen') },
      annotations: READ_ONLY,
    },
    async ({ id }) => {
      const item = await read.item(userId, id);
      return item ? json(item) : { isError: true, content: [{ type: 'text', text: 'Diesen Artikel gibt es nicht.' }] };
    },
  );

  server.registerTool(
    'verkaeufe',
    {
      description: 'Verkäufe eines Zeitraums mit Umsatz, Kosten und Gewinn, auch je Portal und Warenart. Ohne Käufernamen.',
      inputSchema: { zeitraum: z.enum(SALES_PERIODS).default('this_month') },
      annotations: READ_ONLY,
    },
    async ({ zeitraum }) => json(await read.salesReport(userId, zeitraum)),
  );

  server.registerTool(
    'offene_aufgaben',
    {
      description: 'Was zu tun ist: fehlende Angaben, lange laufende Anzeigen, offene Sendungen und Abholungen.',
      annotations: READ_ONLY,
    },
    async () => json(await read.openTasks(userId)),
  );

  server.registerTool(
    'betriebsstatus',
    {
      description: 'Zustand der App: Datenbank, Redis, eBay-Verbindung, geplante Aufgaben und Warnungen.',
      annotations: READ_ONLY,
    },
    async () => json(await read.systemStatus()),
  );

  return server;
}

function json(value: unknown) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(value) }] };
}
