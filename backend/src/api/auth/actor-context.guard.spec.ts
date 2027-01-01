import { UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { GUARDS_METADATA, METHOD_METADATA, MODULE_METADATA } from '@nestjs/common/constants';
import { ApiModule } from '../api.module';
import { ActorContextGuard } from './actor-context.guard';

const ENV: Record<string, string> = {
  APP_ACCESS_TOKEN: 'app-token',
  INTERNAL_SERVICE_TOKEN: 'internal-token',
  APP_USER_ID: 'user-1',
};

function check(headers: Record<string, string>, env = ENV) {
  const request: { headers: Record<string, string>; actor?: unknown } = { headers };
  const context = { switchToHttp: () => ({ getRequest: () => request }) } as unknown as ExecutionContext;
  const guard = new ActorContextGuard({ get: (key: string) => env[key] } as unknown as ConfigService);
  guard.canActivate(context);
  return request.actor;
}

describe('ActorContextGuard', () => {
  it('erkennt USER und SYSTEM am Token', () => {
    expect(check({ authorization: 'Bearer app-token' })).toEqual({ type: 'USER', userId: 'user-1' });
    expect(check({ authorization: 'Bearer internal:internal-token' })).toEqual({ type: 'SYSTEM' });
  });

  it.each([
    ['ohne Anmeldung', {}],
    ['nur mit Signatur-Header', { 'x-webhook-signature': 'sha256=deadbeef' }],
    ['mit Signatur-Header und falschem Token', { 'x-webhook-signature': 'x', authorization: 'Bearer falsch' }],
    ['mit falschem internen Token', { authorization: 'Bearer internal:falsch' }],
  ])('weist %s ab', (_name, headers: Record<string, string>) => {
    expect(() => check(headers)).toThrow(UnauthorizedException);
  });

  it('öffnet mit leeren Geheimnissen nichts', () => {
    const empty = { APP_ACCESS_TOKEN: '', INTERNAL_SERVICE_TOKEN: '' };
    expect(() => check({ authorization: 'Bearer ' }, empty)).toThrow(UnauthorizedException);
    expect(() => check({ authorization: 'Bearer internal:' }, empty)).toThrow(UnauthorizedException);
  });
});

describe('App-Routen', () => {
  // eBay leitet den Browser hierher zurück. Der signierte, befristete `state` sichert die Anfrage ab.
  // Der MCP-Endpunkt hat ein eigenes Token (ReadAccessGuard), geprüft in mcp.controller.spec.ts.
  const OPEN = ['EbaySetupController.callback', 'McpController.handle', 'McpController.other'];

  it('verlangen alle ein Token, bis auf die genannten Ausnahmen', () => {
    const guarded = (target: object) =>
      ((Reflect.getMetadata(GUARDS_METADATA, target) ?? []) as unknown[]).includes(ActorContextGuard);
    const controllers = Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, ApiModule) as Array<{ name: string; prototype: object }>;
    const open: string[] = [];
    let routes = 0;
    for (const controller of controllers) {
      for (const name of Object.getOwnPropertyNames(controller.prototype)) {
        const handler = (controller.prototype as Record<string, unknown>)[name];
        if (typeof handler !== 'function' || Reflect.getMetadata(METHOD_METADATA, handler) === undefined) continue;
        routes += 1;
        if (!guarded(controller) && !guarded(handler)) open.push(`${controller.name}.${name}`);
      }
    }
    expect(routes).toBeGreaterThan(50);
    expect(open).toEqual(OPEN);
  });
});
