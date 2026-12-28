import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsISO8601, IsObject, IsOptional, IsString, MinLength } from 'class-validator';

export class CreateApiTokenDto {
  @ApiProperty({ example: 'CI Automation Token' })
  @IsString()
  @MinLength(1)
  name: string;

  @ApiPropertyOptional({ nullable: true, description: 'Optional base/project scope' })
  @IsOptional()
  @IsString()
  base_id?: string | null;

  @ApiPropertyOptional({ default: { all: true } })
  @IsOptional()
  @IsObject()
  scopes_json?: Record<string, any>;

  @ApiPropertyOptional({ nullable: true, example: '2027-12-31T23:59:59.000Z' })
  @IsOptional()
  @IsISO8601()
  expires_at?: string | null;
}
