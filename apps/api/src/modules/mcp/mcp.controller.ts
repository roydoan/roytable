import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { generateShortId } from '@nc/shared';
import { CurrentUser, type AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { McpService, type JsonRpcRequest } from './mcp.service';

@ApiTags('Phase 7: Built-in Streamable HTTP MCP Server (/mcp)')
@ApiBearerAuth()
@ApiSecurity('xc-token')
@Controller('mcp')
export class McpController {
  constructor(private readonly mcpService: McpService) {}

  @Get()
  @ApiOperation({ summary: 'Streamable HTTP MCP server discovery metadata & capabilities' })
  discover() {
    return this.mcpService.getServerInfo();
  }

  @UseGuards(JwtAuthGuard)
  @Post()
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Streamable HTTP MCP JSON-RPC 2.0 endpoint (initialize, tools/list, tools/call) authenticated via scoped API token or JWT',
  })
  async handleRpc(
    @Body() body: JsonRpcRequest | JsonRpcRequest[],
    @Headers('mcp-session-id') sessionId: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Res() res: Response,
  ) {
    const sid = sessionId || generateShortId('tok', 16);
    res.setHeader('Mcp-Session-Id', sid);
    res.setHeader('Content-Type', 'application/json');

    if (Array.isArray(body)) {
      const results = await Promise.all(
        body.map((item) => this.mcpService.handleJsonRpc(item, user)),
      );
      return res.json(results);
    }

    const result = await this.mcpService.handleJsonRpc(body, user);
    return res.json(result);
  }
}
