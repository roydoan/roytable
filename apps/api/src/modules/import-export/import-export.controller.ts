import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiQuery,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser, type AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import {
  ImportExportService,
  type ExportFormat,
  type ImportFormat,
  type ImportMode,
} from './import-export.service';
import type { PdfOrientation } from './table-pdf.util';

@ApiTags('Import & Export (CSV / Excel / JSON / Airtable)')
@ApiBearerAuth()
@ApiSecurity('xc-token')
@UseGuards(JwtAuthGuard)
@Controller('api/v1/bases/:bid')
export class ImportExportController {
  constructor(private readonly importExportService: ImportExportService) {}

  @Post('import')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 25 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data', 'application/json')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        format: { type: 'string', enum: ['csv', 'xlsx', 'json', 'airtable'] },
        mode: { type: 'string', enum: ['insert', 'upsert'] },
        keyField: { type: 'string' },
        tableName: { type: 'string' },
        tableId: { type: 'string' },
        data: { type: 'string', description: 'Raw CSV/JSON string or base64 xlsx when not uploading a file' },
        file: { type: 'string', format: 'binary' },
      },
    },
  })
  @ApiOperation({ summary: 'Import CSV, Excel (.xlsx), JSON, or Airtable JSON (insert or upsert by key field)' })
  importData(
    @Param('bid') bid: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body()
    body: {
      format?: ImportFormat;
      mode?: ImportMode;
      keyField?: string;
      tableName?: string;
      tableId?: string;
      data?: string;
    },
    @CurrentUser() user: AuthenticatedUser,
  ) {
    let format: ImportFormat | undefined = body?.format;
    if (!format && file?.originalname) {
      const lower = file.originalname.toLowerCase();
      if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) format = 'xlsx';
      else if (lower.endsWith('.json')) format = 'json';
      else format = 'csv';
    }
    if (!format) format = 'csv';

    const content = file?.buffer ?? body?.data;
    if (!content) {
      throw new BadRequestException('Provide either a multipart "file" upload or raw "data" payload');
    }

    return this.importExportService.importData(bid, user.id, {
      format,
      mode: body?.mode === 'upsert' ? 'upsert' : 'insert',
      keyField: body?.keyField,
      tableName: body?.tableName || file?.originalname?.replace(/\.[^.]+$/, ''),
      tableId: body?.tableId,
      content,
    });
  }

  @Get('tables/:tid/export')
  @ApiQuery({ name: 'format', required: false, enum: ['csv', 'xlsx', 'json', 'pdf'], example: 'csv' })
  @ApiQuery({ name: 'orientation', required: false, enum: ['landscape', 'portrait'], example: 'landscape' })
  @ApiOperation({ summary: 'Export table records to CSV, Excel (.xlsx), JSON, or UTF-8 PDF (.pdf)' })
  async exportData(
    @Param('bid') bid: string,
    @Param('tid') tid: string,
    @Query('format') format: ExportFormat = 'csv',
    @Query('orientation') orientation: PdfOrientation = 'landscape',
    @CurrentUser() user: AuthenticatedUser,
    @Res() res: Response,
  ) {
    const validFormat: ExportFormat = ['csv', 'xlsx', 'json', 'pdf'].includes(format)
      ? format
      : 'csv';
    const validOrientation: PdfOrientation = orientation === 'portrait' ? 'portrait' : 'landscape';
    const { buffer, contentType, filename } = await this.importExportService.exportTable(
      bid,
      tid,
      user,
      validFormat,
      validOrientation,
    );
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  }
}
