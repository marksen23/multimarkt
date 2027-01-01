import { createHash, timingSafeEqual } from 'node:crypto';
import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** Kürzere Werte gelten als nicht gesetzt: Der Zugang ist aus, nicht schwach geschützt. */
const MIN_TOKEN_LENGTH = 32;

/**
 * Eigenes Token für den Lesezugang. Es öffnet nur `/api/mcp`; der
 * ActorContextGuard aller anderen Routen kennt es nicht. Umgekehrt öffnet
 * das App-Passwort diesen Zugang nicht, damit es nie bei einem Assistenten
 * eingetragen wird.
 */
@Injectable()
export class ReadAccessGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const header: string | undefined = context.switchToHttp().getRequest().headers['authorization'];
    const expected = this.config.get<string>('READ_ACCESS_TOKEN')?.trim() ?? '';
    const usable = expected.length >= MIN_TOKEN_LENGTH && expected !== this.config.get<string>('APP_ACCESS_TOKEN');
    if (!usable || !header || !timingSafeEqual(sha256(header), sha256(`Bearer ${expected}`))) {
      throw new UnauthorizedException('Invalid read access token');
    }
    return true;
  }
}

function sha256(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}
