import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ActorContext } from '../../domain/actor-context';

/**
 * Actor Authority Model (Doc 03 §2, Doc 04 §2/§4) an der HTTP-Grenze.
 *
 * Lässt nur Anfragen mit gültigem Bearer-Token durch: USER mit dem
 * Zugangstoken, SYSTEM mit dem internen Service-Token. Ob dieser Actor-Typ
 * die konkrete Aktion ausführen DARF (Human-Gate), entscheidet der
 * StateGuardService bzw. der jeweilige Application-Service.
 *
 * Webhooks kommen hier nicht vorbei. Sie haben nur `/webhooks/*`, dort prüft
 * der WebhookSignatureService die Signatur. Auf allen anderen Routen zählt
 * ein Signatur-Header nicht als Anmeldung (401).
 *
 * "Single User"-Vereinfachung (kein Login-Flow): der USER-Bearer-Token ist
 * ein statisches, über Coolify oder `.env` konfiguriertes Secret.
 */
@Injectable()
export class ActorContextGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const authHeader: string | undefined = request.headers['authorization'];
    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing Authorization header');
    }
    const token = authHeader.slice('Bearer '.length);
    const internalPrefix = 'internal:';

    if (token.startsWith(internalPrefix)) {
      if (!this.matches(token.slice(internalPrefix.length), 'INTERNAL_SERVICE_TOKEN')) {
        throw new UnauthorizedException('Invalid internal service token');
      }
      request.actor = { type: 'SYSTEM' } satisfies ActorContext;
      return true;
    }

    if (!this.matches(token, 'APP_ACCESS_TOKEN')) {
      throw new UnauthorizedException('Invalid bearer token');
    }
    request.actor = { type: 'USER', userId: this.config.get<string>('APP_USER_ID') } satisfies ActorContext;
    return true;
  }

  /** Ein leeres Geheimnis auf dem Server öffnet nichts. */
  private matches(token: string, key: 'APP_ACCESS_TOKEN' | 'INTERNAL_SERVICE_TOKEN'): boolean {
    const expected = this.config.get<string>(key);
    return Boolean(expected) && token === expected;
  }
}
