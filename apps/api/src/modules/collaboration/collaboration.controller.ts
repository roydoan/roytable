import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentUser, type AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CollaborationService } from './collaboration.service';

@ApiTags('Collaboration (Comments, Image Annotations, Revisions & Notifications)')
@ApiBearerAuth()
@ApiSecurity('xc-token')
@UseGuards(JwtAuthGuard)
@Controller('api/v1')
export class CollaborationController {
  constructor(private readonly collab: CollaborationService) {}

  @Get('bases/:bid/tables/:tid/records/:rowId/comments')
  @ApiOperation({ summary: 'List nested comment threads, field comments, and image annotations for a record' })
  listComments(
    @Param('bid') bid: string,
    @Param('tid') tid: string,
    @Param('rowId') rowId: string,
    @Query('includeResolved') includeResolved?: string,
    @Query('fieldId') fieldId?: string,
    @Query('attachmentId') attachmentId?: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.collab.listComments(bid, tid, rowId, user!.id, {
      includeResolved: includeResolved !== 'false',
      fieldId,
      attachmentId,
    });
  }

  @Post('bases/:bid/tables/:tid/records/:rowId/comments')
  @ApiOperation({ summary: 'Create a record comment, reply, field-level comment, or image pin annotation' })
  createComment(
    @Param('bid') bid: string,
    @Param('tid') tid: string,
    @Param('rowId') rowId: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.collab.createComment(bid, tid, rowId, user.id, body);
  }

  @Patch('comments/:cid')
  @ApiOperation({ summary: 'Edit, resolve/unresolve, or pin/unpin a comment' })
  updateComment(
    @Param('cid') cid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.collab.updateComment(cid, user.id, body);
  }

  @Delete('comments/:cid')
  deleteComment(@Param('cid') cid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.collab.deleteComment(cid, user.id);
  }

  @Post('comments/:cid/reactions')
  @ApiOperation({ summary: 'Toggle an emoji reaction on a comment' })
  toggleReaction(
    @Param('cid') cid: string,
    @Body() body: { emoji: string },
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.collab.toggleReaction(cid, user.id, body.emoji || '👍');
  }

  @Get('bases/:bid/tables/:tid/records/:rowId/revisions')
  @ApiOperation({ summary: 'List field-level revision history diffs for a record' })
  listRevisions(
    @Param('bid') bid: string,
    @Param('tid') tid: string,
    @Param('rowId') rowId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.collab.listRevisions(bid, tid, rowId, user.id);
  }

  @Get('notifications')
  @ApiOperation({ summary: 'List notifications for current user' })
  listNotifications(
    @Query('is_read') isRead?: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.collab.listNotifications(user!.id, isRead === 'false');
  }

  @Patch('notifications/:id/read')
  markRead(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.collab.markNotificationRead(id, user.id);
  }

  @Post('notifications/read-all')
  markAllRead(@CurrentUser() user: AuthenticatedUser) {
    return this.collab.markAllNotificationsRead(user.id);
  }
}
