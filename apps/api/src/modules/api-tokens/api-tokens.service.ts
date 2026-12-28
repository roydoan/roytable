import { Injectable, NotFoundException } from '@nestjs/common';
import { generateShortId } from '@nc/shared';
import { generateApiTokenValue } from '../../common/crypto.util';
import { DatabaseService } from '../../database/database.service';
import { AuditService } from '../security/audit.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { CreateApiTokenDto } from './dto/api-token.dto';

@Injectable()
export class ApiTokensService {
  constructor(
    private readonly db: DatabaseService,
    private readonly workspacesService: WorkspacesService,
    private readonly audit: AuditService,
  ) {}

  async list(workspaceId: string, userId: string, baseId?: string) {
    await this.workspacesService.assertMembership(workspaceId, userId);
    const q = this.db
      .meta('api_tokens')
      .select(
        'id',
        'workspace_id',
        'base_id',
        'user_id',
        'name',
        'token_prefix',
        'scopes_json',
        'expires_at',
        'last_used_at',
        'created_at',
      )
      .where({ workspace_id: workspaceId })
      .orderBy('created_at', 'desc');

    if (baseId) {
      q.andWhere((qb) => qb.where({ base_id: baseId }).orWhereNull('base_id'));
    }
    return q;
  }

  async listForUser(userId: string, baseId?: string) {
    const q = this.db
      .meta('api_tokens')
      .select(
        'id',
        'workspace_id',
        'base_id',
        'user_id',
        'name',
        'token_prefix',
        'scopes_json',
        'expires_at',
        'last_used_at',
        'created_at',
      )
      .where({ user_id: userId })
      .orderBy('created_at', 'desc');

    if (baseId) {
      q.andWhere((qb) => qb.where({ base_id: baseId }).orWhereNull('base_id'));
    }
    return q;
  }

  async create(workspaceId: string, userId: string, dto: CreateApiTokenDto) {
    await this.workspacesService.assertMembership(workspaceId, userId);
    const { rawToken, prefix, hash } = generateApiTokenValue();

    const [created] = await this.db
      .meta('api_tokens')
      .insert({
        id: generateShortId('tok'),
        workspace_id: workspaceId,
        base_id: dto.base_id ?? null,
        user_id: userId,
        name: dto.name.trim(),
        token_hash: hash,
        token_prefix: prefix,
        scopes_json: dto.scopes_json ?? { all: true },
        expires_at: dto.expires_at ? new Date(dto.expires_at) : null,
      })
      .returning([
        'id',
        'workspace_id',
        'base_id',
        'user_id',
        'name',
        'token_prefix',
        'scopes_json',
        'expires_at',
        'last_used_at',
        'created_at',
      ]);

    await this.audit.log({
      workspaceId,
      baseId: dto.base_id ?? null,
      actorId: userId,
      category: 'token',
      action: 'token.create',
      resourceType: 'api_token',
      resourceId: created.id,
      metadata: { name: created.name, prefix: created.token_prefix, scopes: created.scopes_json },
    });

    // Plaintext token returned only once on creation
    return {
      ...created,
      token: rawToken,
    };
  }

  async remove(workspaceId: string, tokenId: string, userId: string) {
    await this.workspacesService.assertMembership(workspaceId, userId);
    const deleted = await this.db
      .meta('api_tokens')
      .where({ id: tokenId, workspace_id: workspaceId })
      .del();
    if (!deleted) throw new NotFoundException('API token not found');
    await this.audit.log({
      workspaceId,
      actorId: userId,
      category: 'token',
      action: 'token.revoke',
      resourceType: 'api_token',
      resourceId: tokenId,
    });
    return { deleted: true, id: tokenId };
  }
}
