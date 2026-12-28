import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentUser, type AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ApiTokensService } from './api-tokens.service';
import { CreateApiTokenDto } from './dto/api-token.dto';

@ApiTags('API Tokens')
@ApiBearerAuth()
@ApiSecurity('xc-token')
@UseGuards(JwtAuthGuard)
@Controller('api/v1/workspaces/:wid/tokens')
export class ApiTokensController {
  constructor(private readonly tokensService: ApiTokensService) {}

  @Get()
  @ApiOperation({ summary: 'List workspace / base scoped API tokens' })
  @ApiQuery({ name: 'baseId', required: false })
  list(
    @Param('wid') wid: string,
    @Query('baseId') baseId: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.tokensService.list(wid, user.id, baseId);
  }

  @Post()
  @ApiOperation({ summary: 'Generate a new scoped API token (plaintext returned once)' })
  create(
    @Param('wid') wid: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateApiTokenDto,
  ) {
    return this.tokensService.create(wid, user.id, dto);
  }

  @Delete(':tokenId')
  @ApiOperation({ summary: 'Revoke an API token' })
  remove(
    @Param('wid') wid: string,
    @Param('tokenId') tokenId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.tokensService.remove(wid, tokenId, user.id);
  }
}
