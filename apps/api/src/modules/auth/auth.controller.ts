import { Body, Controller, Get, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentUser, type AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { AuthService } from './auth.service';
import { SigninDto, SignupDto, TotpCodeDto, UpdateProfileDto } from './dto/auth.dto';
import { JwtAuthGuard } from './jwt-auth.guard';

@ApiTags('Auth')
@Controller('api/v1/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Get('mode')
  @ApiOperation({ summary: 'Get active authentication mode (local no-login vs team JWT mode)' })
  getMode() {
    return this.authService.getAuthMode();
  }

  @Post('signup')
  @ApiOperation({ summary: 'Register a local user account and provision a default workspace' })
  signup(@Body() dto: SignupDto) {
    return this.authService.signup(dto);
  }

  @Post('signin')
  @ApiOperation({ summary: 'Authenticate with email, password, and optional 2FA TOTP code' })
  signin(@Body() dto: SigninDto) {
    return this.authService.signin(dto);
  }

  @Post('signout')
  @ApiOperation({ summary: 'Sign out current session (stateless JWT client revoke)' })
  signout() {
    return { ok: true };
  }

  @Get('user/me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiSecurity('xc-token')
  @ApiOperation({ summary: 'Get authenticated user profile & theme/locale preferences' })
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.getMe(user.id);
  }

  @Patch('user/me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiSecurity('xc-token')
  @ApiOperation({ summary: 'Update display name, language (en/vi), or theme (system/light/dark)' })
  updateMe(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpdateProfileDto) {
    return this.authService.updateMe(user.id, dto);
  }

  @Post('2fa/setup')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Generate TOTP secret & otpauth:// URI for 2FA enrollment' })
  setup2fa(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.setup2fa(user.id);
  }

  @Post('2fa/verify')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Verify 6-digit TOTP code and enable 2FA' })
  verify2fa(@CurrentUser() user: AuthenticatedUser, @Body() dto: TotpCodeDto) {
    return this.authService.verify2fa(user.id, dto.code);
  }

  @Post('2fa/disable')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Verify 6-digit TOTP code and disable 2FA' })
  disable2fa(@CurrentUser() user: AuthenticatedUser, @Body() dto: TotpCodeDto) {
    return this.authService.disable2fa(user.id, dto.code);
  }
}
