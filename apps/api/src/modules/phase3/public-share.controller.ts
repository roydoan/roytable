import { Body, Controller, Get, Headers, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Phase3Service } from './phase3.service';

@ApiTags('Public Shared Views, Forms & Bases (No Auth / Optional Password)')
@Controller('api/v1/public')
export class PublicShareController {
  constructor(private readonly phase3: Phase3Service) {}

  @Post('views/:slugOrUuid/auth')
  @ApiOperation({ summary: 'Authenticate against a password-protected public view link' })
  authView(
    @Param('slugOrUuid') slugOrUuid: string,
    @Body() body: { password: string },
  ) {
    return this.phase3.authenticatePublicView(slugOrUuid, body?.password || '');
  }

  @Get('views/:slugOrUuid')
  @ApiOperation({ summary: 'Get public shared view schema and configuration' })
  getView(
    @Param('slugOrUuid') slugOrUuid: string,
    @Headers('x-share-token') shareToken?: string,
    @Headers('x-share-password') headerPassword?: string,
    @Query('password') queryPassword?: string,
  ) {
    return this.phase3.getPublicView(slugOrUuid, {
      shareToken,
      password: headerPassword || queryPassword,
    });
  }

  @Get('views/:slugOrUuid/records')
  @ApiOperation({ summary: 'Get records for a public shared view (password-enforced)' })
  getViewRecords(
    @Param('slugOrUuid') slugOrUuid: string,
    @Headers('x-share-token') shareToken?: string,
    @Headers('x-share-password') headerPassword?: string,
    @Query('password') queryPassword?: string,
    @Query('offset') offset?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
  ) {
    return this.phase3.getPublicViewRecords(
      slugOrUuid,
      { shareToken, password: headerPassword || queryPassword },
      {
        offset: offset ? Number(offset) : 0,
        limit: limit ? Number(limit) : 500,
        search,
      },
    );
  }

  @Post('forms/:slugOrUuid/submit')
  @ApiOperation({ summary: 'Submit a public Form View (enforces password, schedule, conditionals & validation)' })
  submitForm(
    @Param('slugOrUuid') slugOrUuid: string,
    @Body() body: Record<string, any>,
    @Headers('x-share-token') shareToken?: string,
    @Headers('x-share-password') headerPassword?: string,
    @Query('password') queryPassword?: string,
  ) {
    return this.phase3.submitPublicForm(
      slugOrUuid,
      { shareToken, password: headerPassword || queryPassword },
      body || {},
    );
  }

  @Post('bases/:slugOrUuid/auth')
  @ApiOperation({ summary: 'Authenticate against a password-protected public base link' })
  authBase(
    @Param('slugOrUuid') slugOrUuid: string,
    @Body() body: { password: string },
  ) {
    return this.phase3.authenticatePublicBase(slugOrUuid, body?.password || '');
  }

  @Get('bases/:slugOrUuid')
  @ApiOperation({ summary: 'Get public shared base tables, views and sample records' })
  getBase(
    @Param('slugOrUuid') slugOrUuid: string,
    @Headers('x-share-token') shareToken?: string,
    @Headers('x-share-password') headerPassword?: string,
    @Query('password') queryPassword?: string,
  ) {
    return this.phase3.getPublicBase(slugOrUuid, {
      shareToken,
      password: headerPassword || queryPassword,
    });
  }
}
