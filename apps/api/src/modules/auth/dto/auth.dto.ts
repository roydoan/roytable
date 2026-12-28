import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsIn, IsOptional, IsString, MinLength } from 'class-validator';

export class SignupDto {
  @ApiProperty({ example: 'admin@local.erp' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'StrongPass123!' })
  @IsString()
  @MinLength(6)
  password: string;

  @ApiPropertyOptional({ example: 'Local Admin' })
  @IsOptional()
  @IsString()
  display_name?: string;

  @ApiPropertyOptional({ enum: ['en', 'vi'], default: 'en' })
  @IsOptional()
  @IsIn(['en', 'vi'])
  locale?: 'en' | 'vi';
}

export class SigninDto {
  @ApiProperty({ example: 'admin@local.erp' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'StrongPass123!' })
  @IsString()
  password: string;

  @ApiPropertyOptional({ example: '123456', description: '6-digit TOTP code when 2FA is enabled' })
  @IsOptional()
  @IsString()
  totpCode?: string;
}

export class UpdateProfileDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  display_name?: string;

  @ApiPropertyOptional({ enum: ['en', 'vi'] })
  @IsOptional()
  @IsIn(['en', 'vi'])
  locale?: 'en' | 'vi';

  @ApiPropertyOptional({ enum: ['system', 'light', 'dark'] })
  @IsOptional()
  @IsIn(['system', 'light', 'dark'])
  theme?: 'system' | 'light' | 'dark';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  avatar_url?: string;
}

export class TotpCodeDto {
  @ApiProperty({ example: '123456' })
  @IsString()
  code: string;
}
