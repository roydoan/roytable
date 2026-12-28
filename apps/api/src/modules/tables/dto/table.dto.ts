import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsObject, IsOptional, IsString, MinLength } from 'class-validator';
import { UITypes } from '@nc/shared';

export class InitialColumnDto {
  @ApiProperty({ example: 'Title' })
  @IsString()
  @MinLength(1)
  title: string;

  @ApiPropertyOptional({ enum: UITypes, default: UITypes.SingleLineText })
  @IsOptional()
  @IsString()
  uidt?: UITypes;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_unique?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_display_value?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  options_json?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  default_value_json?: any;
}

export class CreateTableDto {
  @ApiProperty({ example: 'Projects' })
  @IsString()
  @MinLength(1)
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  parent_folder_id?: string | null;

  @ApiPropertyOptional({ type: [InitialColumnDto] })
  @IsOptional()
  @IsArray()
  columns?: InitialColumnDto[];
}

export class UpdateTableDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  display_field_id?: string;
}
