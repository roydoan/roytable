import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import { UITypes } from '@nc/shared';

export class CreateFieldDto {
  @ApiProperty({ example: 'Status' })
  @IsString()
  @MinLength(1)
  title: string;

  @ApiProperty({ enum: UITypes, example: UITypes.SingleSelect })
  @IsString()
  uidt: UITypes;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  is_unique?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  is_display_value?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  default_value_json?: any;

  @ApiPropertyOptional({
    description:
      'Type-specific options (SingleSelect options with 36-swatch RGB colors, Formula expression, Lookup/Rollup config, LinkToAnotherRecord targetTableId/relationType, Currency ISO, Button config, etc.)',
  })
  @IsOptional()
  @IsObject()
  options_json?: Record<string, any>;
}

export class UpdateFieldDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  title?: string;

  @ApiPropertyOptional({ enum: UITypes })
  @IsOptional()
  @IsString()
  uidt?: UITypes;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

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
  default_value_json?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  options_json?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  order_index?: number;
}

export class BulkFieldItemDto {
  @ApiProperty()
  @IsString()
  id: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  order_index?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  show?: boolean;
}

export class BulkUpdateFieldsDto {
  @ApiProperty({ type: [BulkFieldItemDto] })
  @IsArray()
  fields: BulkFieldItemDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  viewId?: string;
}

export class ValidateFormulaDto {
  @ApiProperty({ example: '{Hours} * 100' })
  @IsString()
  formula: string;
}
