import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { ReadAccessService } from '../../application/read-access/read-access.service';
import { McpController } from './mcp.controller';

const TOKEN = 'lesetoken-'.padEnd(40, 'x');
const ITEM_ID = '7b0c2f4e-5d9a-4f0e-9a51-0d2f6f1f7a10';

describe('McpController', () => {
  let app: INestApplication;
  let url: URL;
  let env: Record<string, string>;
  const read = {
    searchItems: jest.fn(async () => ({ total: 1, items: [{ id: ITEM_ID, title: 'Jacke' }] })),
    item: jest.fn(async () => null),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    env = { READ_ACCESS_TOKEN: TOKEN, APP_ACCESS_TOKEN: 'app-token'.padEnd(40, 'x'), APP_USER_ID: 'user-1' };
    const config = { get: (key: string) => env[key], getOrThrow: (key: string) => env[key] };
    const module = await Test.createTestingModule({
      controllers: [McpController],
      providers: [
        { provide: ReadAccessService, useValue: read },
        { provide: ConfigService, useValue: config },
      ],
    }).compile();
    app = module.createNestApplication();
    await app.listen(0, '127.0.0.1');
    url = new URL(`${await app.getUrl()}/mcp`);
  });
  afterEach(() => app.close());

  async function connect(): Promise<Client> {
    const client = new Client({ name: 'test', version: '1' });
    await client.connect(
      new StreamableHTTPClientTransport(url, { requestInit: { headers: { authorization: `Bearer ${TOKEN}` } } }),
    );
    return client;
  }

  const post = (headers: Record<string, string>) =>
    fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: '{}' });

  it('bietet nur lesende Werkzeuge an', async () => {
    const client = await connect();
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual([
      'artikel_ansehen',
      'artikel_suchen',
      'betriebsstatus',
      'offene_aufgaben',
      'verkaeufe',
    ]);
    expect(tools.every((tool) => tool.annotations?.readOnlyHint === true)).toBe(true);
    await client.close();
  });

  it('beantwortet eine Suche für den Nutzer der App', async () => {
    const client = await connect();
    const result = await client.callTool({ name: 'artikel_suchen', arguments: { text: 'Jacke' } });
    expect(read.searchItems).toHaveBeenCalledWith('user-1', { text: 'Jacke', limit: 50 });
    expect(JSON.parse((result.content as { text: string }[])[0].text)).toMatchObject({ total: 1 });
    await client.close();
  });

  it('meldet unbekannte Artikel und unbekannte Status als Fehler', async () => {
    const client = await connect();
    expect((await client.callTool({ name: 'artikel_ansehen', arguments: { id: ITEM_ID } })).isError).toBe(true);
    expect((await client.callTool({ name: 'artikel_suchen', arguments: { status: 'QUATSCH' } })).isError).toBe(true);
    expect(read.searchItems).not.toHaveBeenCalled();
    await client.close();
  });

  it('weist fehlende und falsche Token ab, auch das App-Passwort', async () => {
    expect((await post({})).status).toBe(401);
    expect((await post({ authorization: 'Bearer falsch' })).status).toBe(401);
    expect((await post({ authorization: `Bearer ${env.APP_ACCESS_TOKEN}` })).status).toBe(401);
  });

  it.each([
    ['leer', ''],
    ['zu kurz', 'kurz'],
    ['gleich dem App-Passwort', 'app-token'.padEnd(40, 'x')],
  ])('ist aus, wenn das Lesetoken %s ist', async (_name, token) => {
    env.READ_ACCESS_TOKEN = token;
    expect((await post({ authorization: `Bearer ${token}` })).status).toBe(401);
  });

  it('beantwortet GET mit 405', async () => {
    expect((await fetch(url, { headers: { authorization: `Bearer ${TOKEN}` } })).status).toBe(405);
  });
});
