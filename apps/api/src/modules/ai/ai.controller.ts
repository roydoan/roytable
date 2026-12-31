import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser, type AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AiGatewayService } from './ai-gateway.service';
import { RoyAiService } from './roy-ai.service';

@ApiTags('Phase 7: AI Gateway & RoyAI Suite')
@ApiBearerAuth()
@ApiSecurity('xc-token')
@UseGuards(JwtAuthGuard)
@Controller('api/v1')
export class AiController {
  constructor(
    private readonly gateway: AiGatewayService,
    private readonly nocoAi: RoyAiService,
  ) {}

  // ---- M7.1 AI Gateway ----
  @Get('ai/providers/catalog')
  @ApiOperation({ summary: 'List supported AI providers (OpenAI, Anthropic Claude, Google Gemini, Ollama)' })
  providerCatalog() {
    return this.gateway.getCatalog();
  }

  @Get('workspaces/:wid/ai/providers')
  listProviders(@Param('wid') wid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.gateway.listProviders(wid, user);
  }

  @Put('workspaces/:wid/ai/providers')
  @ApiOperation({ summary: 'Create or update an encrypted (AES-256-GCM) AI provider API key & default model' })
  upsertProvider(
    @Param('wid') wid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.gateway.upsertProvider(wid, user, body || {});
  }

  @Delete('workspaces/:wid/ai/providers/:providerId')
  deleteProvider(
    @Param('wid') wid: string,
    @Param('providerId') providerId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.gateway.deleteProvider(wid, providerId, user);
  }

  @Post('workspaces/:wid/ai/providers/test')
  @HttpCode(200)
  @ApiOperation({ summary: 'Test live connectivity to an encrypted AI provider' })
  testProvider(
    @Param('wid') wid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.gateway.testConnection(wid, user, body || {});
  }

  @Post('workspaces/:wid/ai/providers/:provider/models')
  @HttpCode(200)
  @ApiOperation({ summary: 'Fetch live available models from the selected AI provider' })
  listLiveModelsPost(
    @Param('wid') wid: string,
    @Param('provider') provider: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.gateway.listLiveModels(wid, provider as any, user, body || {});
  }

  @Get('workspaces/:wid/ai/providers/:provider/models')
  @ApiOperation({ summary: 'Fetch live available models from the selected AI provider (GET)' })
  listLiveModelsGet(
    @Param('wid') wid: string,
    @Param('provider') provider: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.gateway.listLiveModels(wid, provider as any, user);
  }

  // ---- Wave 2 Feature 7: AI Usage Metering & Guardrails ----
  @Get('workspaces/:wid/ai/usage')
  @ApiOperation({ summary: 'Get workspace AI usage metrics (requests, tokens, latency, breakdowns) & active guardrails' })
  aiUsage(
    @Param('wid') wid: string,
    @Query('days') days: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.gateway.getUsageSummary(wid, user, days ? Number(days) : 30);
  }

  @Put('workspaces/:wid/ai/guardrails')
  @ApiOperation({ summary: 'Configure workspace daily AI request/token guardrails' })
  upsertGuardrails(
    @Param('wid') wid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.gateway.upsertGuardrails(wid, user, body || {});
  }

  // ---- M7.2 NocoAI Suite ----
  @Get('bases/:bid/ai/sessions')
  listSessions(@Param('bid') bid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.nocoAi.listSessions(bid, user);
  }

  @Post('bases/:bid/ai/sessions')
  createSession(
    @Param('bid') bid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.nocoAi.createSession(bid, user, body || {});
  }

  @Get('ai/sessions/:sessionId')
  getSession(@Param('sessionId') sessionId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.nocoAi.getSession(sessionId, user);
  }

  @Delete('ai/sessions/:sessionId')
  deleteSession(@Param('sessionId') sessionId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.nocoAi.deleteSession(sessionId, user);
  }

  @Post('ai/sessions/:sessionId/messages')
  @ApiOperation({ summary: 'Send a chat message to RoyAI with structured tool-calling & destructive confirmations' })
  sendMessage(
    @Param('sessionId') sessionId: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.nocoAi.sendMessage(sessionId, user, body || {});
  }

  @Post('ai/sessions/:sessionId/messages/stream')
  @HttpCode(200)
  @ApiOperation({ summary: 'Stream RoyAI tool progress and response tokens via Server-Sent Events (SSE)' })
  async sendMessageStream(
    @Param('sessionId') sessionId: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
    @Res() res: Response,
  ) {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const emit = (event: string, data: any) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      await this.nocoAi.sendMessageStream(sessionId, user, body || {}, emit);
    } catch (err: any) {
      emit('error', {
        message: err?.message || 'Streaming error',
        statusCode: err?.status || err?.getStatus?.() || 500,
      });
    } finally {
      res.end();
    }
  }

  @Post('ai/sessions/:sessionId/confirm')
  @ApiOperation({ summary: 'Explicitly approve or reject a destructive RoyAI tool call' })
  confirmAction(
    @Param('sessionId') sessionId: string,
    @Body() body: { confirmationId: string; approve: boolean; locale?: string },
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.nocoAi.confirmToolCall(sessionId, user, body);
  }

  @Post('bases/:bid/tables/:tid/records/:rowId/ai-prompt')
  @ApiOperation({ summary: 'Execute an AI Prompt Field or AI Button Action on a record' })
  runAiPrompt(
    @Param('bid') bid: string,
    @Param('tid') tid: string,
    @Param('rowId') rowId: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.nocoAi.runAiPromptOnRecord(bid, tid, rowId, user, body || {});
  }

  @Post('bases/:bid/tables/:tid/records/:rowId/ai-extract-attachment')
  @HttpCode(200)
  @ApiOperation({ summary: 'AI OCR & Attachment-to-Fields extraction from MinIO image/PDF attachment' })
  extractAttachment(
    @Param('bid') bid: string,
    @Param('tid') tid: string,
    @Param('rowId') rowId: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.nocoAi.extractAttachmentToFields(bid, tid, rowId, user, body || {});
  }

  @Post('bases/:bid/ai/smart-import')
  @HttpCode(200)
  @ApiOperation({ summary: 'AI Smart Import: convert messy Zalo/email/spreadsheet text into structured columns & records' })
  smartImport(
    @Param('bid') bid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.nocoAi.smartImportFromText(bid, user, body || {});
  }

  @Post('bases/:bid/tables/:tid/fields/:fid/ai-batch-run')
  @HttpCode(200)
  @ApiOperation({ summary: 'Batch-execute an AI Prompt Field across empty or all rows in a table' })
  batchRunAiField(
    @Param('bid') bid: string,
    @Param('tid') tid: string,
    @Param('fid') fid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.nocoAi.batchRunAiField(bid, tid, fid, user, body || {});
  }

  @Post('workspaces/:wid/ai/build-base')
  @HttpCode(200)
  @ApiOperation({ summary: 'Build a complete Base (tables, fields, relations, views, sample records) from a 1-sentence prompt' })
  buildBaseFromPrompt(
    @Param('wid') wid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.nocoAi.buildBaseFromPrompt(wid, user, body || {});
  }

  @Post('bases/:bid/tables/:tid/ai/filter')
  @ApiOperation({ summary: 'AI Filter Helper: convert natural language into structured view filter rules' })
  aiFilter(
    @Param('bid') bid: string,
    @Param('tid') tid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.nocoAi.generateAiFilter(bid, tid, user, body || {});
  }

  @Post('bases/:bid/tables/:tid/ai/formula')
  @ApiOperation({ summary: 'AI Formula Helper: synthesize valid RoyTable formula expressions from natural language' })
  aiFormula(
    @Param('bid') bid: string,
    @Param('tid') tid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.nocoAi.generateAiFormula(bid, tid, user, body || {});
  }

  @Post('bases/:bid/ai/ask-data')
  @ApiOperation({ summary: 'Cmd+K Ask for Data: natural language search & Q&A across base tables (ACL/RLS enforced)' })
  askForData(
    @Param('bid') bid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.nocoAi.askForData(bid, user, body || {});
  }

  @Post('docs/:docId/ai/assist')
  @ApiOperation({ summary: 'NocoDocs AI Writing Assistant (continue, summarize, improve, translate_vi/en, action_items)' })
  assistDoc(
    @Param('docId') docId: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.nocoAi.assistDocument(docId, user, body || {});
  }
}
