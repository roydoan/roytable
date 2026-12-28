import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEmail, IsIn, IsObject, IsOptional, IsString, MinLength } from 'class-validator';
import type { WorkspaceRole } from '@nc/shared';

export class CreateWorkspaceDto {
  @ApiProperty({ example: 'Operations ERP' })
  @IsString()
  @MinLength(1)
  title: string;

  @ApiPropertyOptional({ example: 'operations-erp' })
  @IsOptional()
  @IsString()
  slug?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  logo_url?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_starred?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  settings_json?: Record<string, any>;
}

export class UpdateWorkspaceDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  logo_url?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_starred?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  settings_json?: Record<string, any>;
}

export class AddWorkspaceMemberDto {
  @ApiProperty({ example: 'teammate@local.erp' })
  @IsEmail()
  email: string;

  @ApiPropertyOptional({
    enum: ['owner', 'creator', 'editor', 'commenter', 'viewer'],
    default: 'editor',
  })
  @IsOptional()
  @IsIn(['owner', 'creator', 'editor', 'commenter', 'viewer'])
  role?: WorkspaceRole;
}

export class UpdateWorkspaceMemberDto {
  @ApiProperty({ enum: ['owner', 'creator', 'editor', 'commenter', 'viewer'] })
  @IsIn(['owner', 'creator', 'editor', 'commenter', 'viewer'])
  role: WorkspaceRole;
}
