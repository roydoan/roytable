import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { ApiTokenScopes } from '@nc/shared';

export interface AuthenticatedUser {
  id: string;
  email: string;
  display_name: string;
  is_super_admin: boolean;
  authType: 'jwt' | 'api_token' | 'local';
  tokenId?: string;
  tokenBaseId?: string | null;
  tokenScopes?: ApiTokenScopes;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser => {
    const request = ctx.switchToHttp().getRequest();
    return request.user as AuthenticatedUser;
  },
);
