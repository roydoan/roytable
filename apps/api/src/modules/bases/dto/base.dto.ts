import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import type { BaseDataDisplayConfig, SidebarEntityType } from '@nc/shared';

export class CreateBaseDto {
  @ApiProperty({ example: 'ERP Inventory' })
  @IsString()
  @MinLength(1)
  title: string;

  @ApiPropertyOptional({ example: 'database' })
  @IsOptional()
  @IsString()
  icon?: string;

  @ApiPropertyOptional({ example: '#3366FF' })
  @IsOptional()
  @IsString()
  color?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  is_private?: boolean;
}

export class UpdateBaseDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  workspace_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  icon?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  color?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_private?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_starred?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  data_display_json?: Partial<BaseDataDisplayConfig>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  variables_json?: Record<string, string>;
}

export class CreateSidebarSectionDto {
  @ApiProperty({ example: 'Finance Tables' })
  @IsString()
  @MinLength(1)
  title: string;

  @ApiPropertyOptional({
    enum: ['folder', 'table', 'document', 'dashboard', 'sync'],
    default: 'folder',
  })
  @IsOptional()
  @IsIn(['folder', 'table', 'document', 'dashboard', 'sync'])
  entity_type?: SidebarEntityType;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  parent_folder_id?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  entity_id?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  order_index?: number;
}

export class UpdateSidebarSectionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  title?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  parent_folder_id?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  order_index?: number;
}
