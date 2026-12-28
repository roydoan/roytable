import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser, type AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { WorkspaceBackupService } from './workspace-backup.service';

@ApiTags('Workspace Backup & Machine Migration')
@ApiBearerAuth()
@ApiSecurity('xc-token')
@UseGuards(JwtAuthGuard)
@Controller('api/v1/workspaces/:wid')
export class WorkspaceBackupController {
  constructor(private readonly backupService: WorkspaceBackupService) {}

  @Get('export-backup')
  @ApiOperation({
    summary:
      'Export a complete, portable JSON backup of a workspace (bases, tables, fields, views, relations, records, docs, dashboards, workflows)',
  })
  async exportBackup(
    @Param('wid') wid: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res() res: Response,
  ) {
    const { filename, payload } = await this.backupService.exportWorkspaceBackup(wid, user);
    const jsonText = JSON.stringify(payload, null, 2);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(Buffer.from(jsonText, 'utf8'));
  }

  @Post('import-backup')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 50 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data', 'application/json')
  @ApiOperation({
    summary:
      'Import a RoyTable workspace JSON backup file into the target workspace as new bases (safe non-destructive restore)',
  })
  importBackup(
    @Param('wid') wid: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const content = file?.buffer ?? body?.backup ?? (body?.format ? body : undefined);
    if (!content) {
      throw new BadRequestException('Provide a .json backup file upload or JSON backup payload');
    }
    return this.backupService.importWorkspaceBackup(wid, user, content);
  }
}
