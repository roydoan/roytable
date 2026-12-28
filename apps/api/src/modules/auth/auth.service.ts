import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { generateShortId, slugify, type UserProfile } from '@nc/shared';
import { DatabaseService } from '../../database/database.service';
import { AuditService } from '../security/audit.service';
import {
  buildOtpAuthUri,
  decryptSecret,
  encryptSecret,
  generateTotpSecret,
  verifyTotpCode,
} from '../../common/crypto.util';
import { SigninDto, SignupDto, UpdateProfileDto } from './dto/auth.dto';

@Injectable()
export class AuthService {
  private localOwnerInitPromise: Promise<any> | null = null;

  constructor(
    private readonly db: DatabaseService,
    private readonly jwtService: JwtService,
    private readonly audit: AuditService,
  ) {}

  getAuthMode(): { mode: 'local' | 'team'; autoLogin: boolean } {
    const raw = (process.env.AUTH_MODE || 'local').toLowerCase();
    const mode = raw === 'team' || raw === 'jwt' || raw === 'multi_user' ? 'team' : 'local';
    return {
      mode,
      autoLogin: mode === 'local',
    };
  }

  /**
   * Idempotent helper for AUTH_MODE=local.
   * Reuses the first super-admin/existing user if the database already has users,
   * otherwise creates a local owner (`local@roytable.local`) + default workspace & starter base.
   */
  async ensureLocalOwner(): Promise<any> {
    if (!this.localOwnerInitPromise) {
      this.localOwnerInitPromise = this.resolveOrCreateLocalOwner().catch((err) => {
        this.localOwnerInitPromise = null;
        throw err;
      });
    }
    const cached = await this.localOwnerInitPromise;
    const fresh = await this.db.meta('users').where({ id: cached.id }).first();
    if (fresh) return fresh;
    this.localOwnerInitPromise = null;
    return this.ensureLocalOwner();
  }

  private async resolveOrCreateLocalOwner(): Promise<any> {
    let owner =
      (await this.db
        .meta('users')
        .where({ is_super_admin: true })
        .orderBy('created_at', 'asc')
        .first()) ||
      (await this.db.meta('users').orderBy('created_at', 'asc').first());

    if (!owner) {
      const userId = generateShortId('usr');
      const randomPass = generateShortId('tok', 24);
      const passwordHash = await bcrypt.hash(randomPass, 10);
      const [created] = await this.db
        .meta('users')
        .insert({
          id: userId,
          email: 'local@roytable.local',
          password_hash: passwordHash,
          display_name: 'Local Owner',
          locale: 'en',
          theme: 'light',
          totp_enabled: false,
          is_super_admin: true,
        })
        .returning('*');
      owner = created;
    }

    const existingMembership = await this.db
      .meta('workspace_members')
      .where({ user_id: owner.id })
      .first();

    if (!existingMembership) {
      const anyWs = await this.db.meta('workspaces').orderBy('created_at', 'asc').first();
      if (anyWs) {
        await this.db.meta('workspace_members').insert({
          id: generateShortId('wm'),
          workspace_id: anyWs.id,
          user_id: owner.id,
          role: 'owner',
        });
      } else {
        const wsId = generateShortId('ws', 8);
        const wsSlug = `roytable-${wsId.slice(-4)}`;
        await this.db.meta('workspaces').insert({
          id: wsId,
          title: 'My RoyTable Workspace',
          slug: wsSlug,
          settings_json: { defaultLocale: 'en' },
          created_by: owner.id,
        });
        await this.db.meta('workspace_members').insert({
          id: generateShortId('wm'),
          workspace_id: wsId,
          user_id: owner.id,
          role: 'owner',
        });
        const baseId = generateShortId('prj');
        await this.db.meta('bases').insert({
          id: baseId,
          workspace_id: wsId,
          title: 'Getting Started',
          slug: 'getting-started',
          icon: 'rocket',
          color: '#3366FF',
          is_private: false,
          created_by: owner.id,
        });
      }
    }

    return owner;
  }

  private sanitizeUser(row: any): UserProfile {
    return {
      id: row.id,
      email: row.email,
      display_name: row.display_name,
      avatar_url: row.avatar_url ?? null,
      locale: (row.locale || 'en') as 'en' | 'vi',
      theme: (row.theme || 'system') as 'system' | 'light' | 'dark',
      totp_enabled: Boolean(row.totp_enabled),
      is_super_admin: Boolean(row.is_super_admin),
      created_at: new Date(row.created_at).toISOString(),
      updated_at: new Date(row.updated_at).toISOString(),
    };
  }

  private signAccessToken(user: { id: string; email: string }): string {
    return this.jwtService.sign({
      sub: user.id,
      email: user.email,
      type: 'access',
    });
  }

  async signup(dto: SignupDto) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.db.meta('users').where({ email }).first();
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    const userCountRow = await this.db.meta('users').count<{ count: string }>('* as count').first();
    const isFirstUser = Number(userCountRow?.count || 0) === 0;

    const userId = generateShortId('usr');
    const displayName = dto.display_name?.trim() || email.split('@')[0];
    const passwordHash = await bcrypt.hash(dto.password, 10);

    const [createdUser] = await this.db
      .meta('users')
      .insert({
        id: userId,
        email,
        password_hash: passwordHash,
        display_name: displayName,
        locale: dto.locale || 'en',
        theme: 'system',
        totp_enabled: false,
        is_super_admin: isFirstUser,
      })
      .returning('*');

    // Provision default workspace + starter project + sample sidebar tree
    const wsId = generateShortId('ws', 8);
    const wsTitle = `${displayName}'s Workspace`;
    const wsSlug = `${slugify(displayName)}-${wsId.slice(-4)}`;

    const [workspace] = await this.db
      .meta('workspaces')
      .insert({
        id: wsId,
        title: wsTitle,
        slug: wsSlug,
        settings_json: { defaultLocale: dto.locale || 'en' },
        created_by: userId,
      })
      .returning('*');

    await this.db.meta('workspace_members').insert({
      id: generateShortId('wm'),
      workspace_id: wsId,
      user_id: userId,
      role: 'owner',
    });

    const baseId = generateShortId('prj');
    const [base] = await this.db
      .meta('bases')
      .insert({
        id: baseId,
        workspace_id: wsId,
        title: 'Getting Started',
        slug: 'getting-started',
        icon: 'rocket',
        color: '#3366FF',
        is_private: false,
        created_by: userId,
      })
      .returning('*');

    const folderId = generateShortId('sec');
    await this.db.meta('sidebar_sections').insert([
      {
        id: folderId,
        base_id: baseId,
        parent_folder_id: null,
        entity_type: 'folder',
        entity_id: null,
        title: 'Sample Views',
        order_index: 1,
      },
      {
        id: generateShortId('sec'),
        base_id: baseId,
        parent_folder_id: folderId,
        entity_type: 'table',
        entity_id: generateShortId('tbl'),
        title: 'Features',
        order_index: 1,
      },
      {
        id: generateShortId('sec'),
        base_id: baseId,
        parent_folder_id: null,
        entity_type: 'document',
        entity_id: generateShortId('doc'),
        title: 'Quick Reference',
        order_index: 2,
      },
    ]);

    const token = this.signAccessToken(createdUser);
    await this.audit.log({
      workspaceId: workspace.id,
      baseId: base.id,
      actorId: createdUser.id,
      actorEmail: createdUser.email,
      category: 'auth',
      action: 'auth.signup',
      resourceType: 'user',
      resourceId: createdUser.id,
    });
    return {
      token,
      user: this.sanitizeUser(createdUser),
      defaultWorkspace: workspace,
      defaultBase: base,
    };
  }

  async signin(dto: SigninDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.db.meta('users').where({ email }).first();
    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const valid = await bcrypt.compare(dto.password, user.password_hash);
    if (!valid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (user.totp_enabled) {
      if (!dto.totpCode) {
        return {
          requires2fa: true,
          message: 'Two-factor authentication code required',
        };
      }
      if (!user.totp_secret_enc) {
        throw new UnauthorizedException('2FA configuration error');
      }
      const secret = decryptSecret(user.totp_secret_enc);
      if (!verifyTotpCode(secret, dto.totpCode)) {
        throw new UnauthorizedException('Invalid 2FA verification code');
      }
    }

    const token = this.signAccessToken(user);
    const wm = await this.db.meta('workspace_members').where({ user_id: user.id }).first();
    await this.audit.log({
      workspaceId: wm?.workspace_id ?? null,
      actorId: user.id,
      actorEmail: user.email,
      category: 'auth',
      action: 'auth.signin',
      resourceType: 'user',
      resourceId: user.id,
    });
    return {
      requires2fa: false,
      token,
      user: this.sanitizeUser(user),
    };
  }

  async getMe(userId: string): Promise<UserProfile> {
    const user = await this.db.meta('users').where({ id: userId }).first();
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    return this.sanitizeUser(user);
  }

  async updateMe(userId: string, dto: UpdateProfileDto): Promise<UserProfile> {
    const patch: Record<string, any> = { updated_at: new Date() };
    if (dto.display_name !== undefined) patch.display_name = dto.display_name.trim();
    if (dto.locale !== undefined) patch.locale = dto.locale;
    if (dto.theme !== undefined) patch.theme = dto.theme;
    if (dto.avatar_url !== undefined) patch.avatar_url = dto.avatar_url;

    const [updated] = await this.db
      .meta('users')
      .where({ id: userId })
      .update(patch)
      .returning('*');

    return this.sanitizeUser(updated);
  }

  async setup2fa(userId: string) {
    const user = await this.db.meta('users').where({ id: userId }).first();
    if (!user) throw new UnauthorizedException('User not found');

    const secret = generateTotpSecret();
    const encrypted = encryptSecret(secret);
    await this.db
      .meta('users')
      .where({ id: userId })
      .update({ totp_secret_enc: encrypted, updated_at: new Date() });

    return {
      secret,
      otpauthUrl: buildOtpAuthUri(user.email, secret),
      totp_enabled: Boolean(user.totp_enabled),
    };
  }

  async verify2fa(userId: string, code: string) {
    const user = await this.db.meta('users').where({ id: userId }).first();
    if (!user || !user.totp_secret_enc) {
      throw new BadRequestException('2FA setup has not been initiated');
    }

    const secret = decryptSecret(user.totp_secret_enc);
    if (!verifyTotpCode(secret, code)) {
      throw new BadRequestException('Invalid 6-digit TOTP code');
    }

    const [updated] = await this.db
      .meta('users')
      .where({ id: userId })
      .update({ totp_enabled: true, updated_at: new Date() })
      .returning('*');

    return {
      enabled: true,
      user: this.sanitizeUser(updated),
    };
  }

  async disable2fa(userId: string, code: string) {
    const user = await this.db.meta('users').where({ id: userId }).first();
    if (!user || !user.totp_enabled || !user.totp_secret_enc) {
      throw new BadRequestException('2FA is not currently enabled');
    }

    const secret = decryptSecret(user.totp_secret_enc);
    if (!verifyTotpCode(secret, code)) {
      throw new BadRequestException('Invalid 6-digit TOTP code');
    }

    const [updated] = await this.db
      .meta('users')
      .where({ id: userId })
      .update({ totp_enabled: false, totp_secret_enc: null, updated_at: new Date() })
      .returning('*');

    return {
      enabled: false,
      user: this.sanitizeUser(updated),
    };
  }
}
