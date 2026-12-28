import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsIn, IsObject, IsOptional, IsString, MinLength } from 'class-validator';
import type { RelationType } from '@nc/shared';

export class CreateRelationDto {
  @ApiProperty({ example: 'tbl_tasks' })
  @IsString()
  source_table_id: string;

  @ApiProperty({ example: 'tbl_projects' })
  @IsString()
  target_table_id: string;

  @ApiProperty({ enum: ['oo', 'hm', 'bt', 'mm'], example: 'bt' })
  @IsIn(['oo', 'hm', 'bt', 'mm'])
  relation_type: RelationType;

  @ApiProperty({ example: 'Project' })
  @IsString()
  @MinLength(1)
  source_field_title: string;

  @ApiPropertyOptional({ example: 'Tasks' })
  @IsOptional()
  @IsString()
  target_field_title?: string;

  @ApiPropertyOptional({ enum: ['SET NULL', 'CASCADE', 'RESTRICT'], default: 'SET NULL' })
  @IsOptional()
  @IsString()
  on_delete?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  limit_view_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  limit_filter_json?: Record<string, any>;
}

export class LinkRecordsDto {
  @ApiProperty({ type: [Number], example: [1, 2] })
  @IsArray()
  targetRowIds: Array<number | string>;
}
