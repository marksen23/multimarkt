import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { All, Controller, MethodNotAllowedException, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { ReadAccessService } from '../../application/read-access/read-access.service';
import { ReadAccessGuard } from '../auth/read-access.guard';
import { buildMcpServer } from '../mcp/mcp-server';

/** MCP-Endpunkt für Claude und andere Assistenten. Jede Anfrage steht für sich, es gibt keine Sitzung. */
@Controller('mcp')
@UseGuards(ReadAccessGuard)
export class McpController {
  constructor(
    private readonly read: ReadAccessService,
    private readonly config: ConfigService,
  ) {}

  @Post()
  async handle(@Req() req: Request, @Res() res: Response): Promise<void> {
    const server = buildMcpServer(this.read, this.config.getOrThrow<string>('APP_USER_ID'));
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => void server.close());
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  }

  /** Ohne Sitzung gibt es keinen Ereignis-Strom. Das Protokoll verlangt dann 405, nicht 404. */
  @All()
  other(): never {
    throw new MethodNotAllowedException();
  }
}
