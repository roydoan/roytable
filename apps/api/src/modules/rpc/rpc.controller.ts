import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiSecurity, ApiTags } from '@nestjs/swagger';
import type { RpcBatchOp } from '@nc/shared';
import { CurrentUser, type AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RpcService } from './rpc.service';

@ApiTags('Internal RPC (/api/v2/internal)')
@ApiBearerAuth()
@ApiSecurity('xc-token')
@UseGuards(JwtAuthGuard)
@Controller('api/v2/internal/:wid/:bid')
export class RpcController {
  constructor(private readonly rpcService: RpcService) {}

  @Get()
  @ApiOperation({ summary: 'Execute a read internal RPC operation' })
  @ApiQuery({ name: 'operation', required: true, example: 'baseSchema' })
  handleGet(
    @Param('wid') wid: string,
    @Param('bid') bid: string,
    @Query() query: Record<string, any>,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const { operation, ...params } = query;
    return this.rpcService.execute(operation, {
      workspaceId: wid,
      baseId: bid,
      user,
      params,
      body: {},
    });
  }

  @Post()
  @ApiOperation({
    summary: 'Execute a mutation internal RPC operation or batched ops (?operation=batch)',
  })
  @ApiQuery({ name: 'operation', required: true, example: 'batch' })
  handlePost(
    @Param('wid') wid: string,
    @Param('bid') bid: string,
    @Query() query: Record<string, any>,
    @Body() body: Record<string, any>,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const { operation, ...params } = query;
    if (operation === 'batch') {
      const ops: RpcBatchOp[] = Array.isArray(body) ? body : body?.ops || [];
      return this.rpcService.executeBatch(ops, {
        workspaceId: wid,
        baseId: bid,
        user,
      });
    }

    return this.rpcService.execute(operation, {
      workspaceId: wid,
      baseId: bid,
      user,
      params,
      body: body || {},
    });
  }
}
