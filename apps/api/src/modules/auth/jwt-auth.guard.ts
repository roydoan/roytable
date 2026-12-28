import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DatabaseService } from '../../database/database.service';
import { sha256Hex } from '../../common/crypto.util';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { AuthService } from './auth.service';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly db: DatabaseService,
    private readonly authService: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();

    // 1. Check API Token via xc-token header OR Authorization: Bearer <api-token> (e.g. MCP clients)
    const authHeader = req.headers['authorization'] as string | undefined;
    const bearerRaw = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
    const isBearerApiToken = Boolean(bearerRaw && !bearerRaw.includes('.'));
    const apiTokenCandidate =
      (req.headers['xc-token'] as string | undefined)?.trim() ||
      (isBearerApiToken ? bearerRaw : undefined);

    if (apiTokenCandidate) {
      const tokenHash = sha256Hex(apiTokenCandidate);
      const tokenRow = await this.db
        .meta('api_tokens')
        .where({ token_hash: tokenHash })
        .first();

      if (!tokenRow) {
        throw new UnauthorizedException('Invalid API token');
      }
      if (tokenRow.expires_at && new Date(tokenRow.expires_at).getTime() < Date.now()) {
        throw new UnauthorizedException('API token has expired');
      }

      const user = await this.db.meta('users').where({ id: tokenRow.user_id }).first();
      if (!user) {
        throw new UnauthorizedException('Token owner not found');
      }

      await this.db
        .meta('api_tokens')
        .where({ id: tokenRow.id })
        .update({ last_used_at: new Date() });

      const authUser: AuthenticatedUser = {
        id: user.id,
        email: user.email,
        display_name: user.display_name,
        is_super_admin: Boolean(user.is_super_admin),
        authType: 'api_token',
        tokenId: tokenRow.id,
        tokenBaseId: tokenRow.base_id ?? null,
        tokenScopes: tokenRow.scopes_json || { all: true },
      };
      req.user = authUser;
      return true;
    }

    // 2. Check Bearer JWT (or allow auto-attached Local Owner when AUTH_MODE=local)
    if (!bearerRaw) {
      if (this.authService.getAuthMode().mode === 'local') {
        const localUser = await this.authService.ensureLocalOwner();
        const authUser: AuthenticatedUser = {
          id: localUser.id,
          email: localUser.email,
          display_name: localUser.display_name,
          is_super_admin: Boolean(localUser.is_super_admin),
          authType: 'local',
        };
        req.user = authUser;
        return true;
      }
      throw new UnauthorizedException('Missing Authorization Bearer token or xc-token header');
    }

    const token = bearerRaw;
    try {
      const payload = await this.jwtService.verifyAsync<{
        sub: string;
        email: string;
        type?: string;
      }>(token);

      if (payload.type === '2fa_pending') {
        throw new UnauthorizedException('Two-factor authentication verification required');
      }

      const user = await this.db.meta('users').where({ id: payload.sub }).first();
      if (!user) {
        throw new UnauthorizedException('User account no longer exists');
      }

      const authUser: AuthenticatedUser = {
        id: user.id,
        email: user.email,
        display_name: user.display_name,
        is_super_admin: Boolean(user.is_super_admin),
        authType: 'jwt',
      };
      req.user = authUser;
      return true;
    } catch (err) {
      if (err instanceof UnauthorizedException) throw err;
      throw new UnauthorizedException('Invalid or expired JWT token');
    }
  }
}
