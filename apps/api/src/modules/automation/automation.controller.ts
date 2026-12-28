import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentUser, type AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ScriptsService } from './scripts.service';
import { WebhooksService } from './webhooks.service';
import { WorkflowsService } from './workflows.service';

@ApiTags('Phase 5: Visual Workflows (BullMQ), Scripting Sandbox & Webhooks')
@ApiBearerAuth()
@ApiSecurity('xc-token')
@UseGuards(JwtAuthGuard)
@Controller('api/v1')
export class AutomationController {
  constructor(
    private readonly workflows: WorkflowsService,
    private readonly scripts: ScriptsService,
    private readonly webhooks: WebhooksService,
  ) {}

  // ---- M5.1 / M5.2: Workflows ----
  @Get('workflows/catalog')
  @ApiOperation({ summary: 'Get complete catalog of 16 Triggers, 15 Core Nodes, and Integration Nodes' })
  catalog() {
    return this.workflows.getNodeCatalog();
  }

  @Get('bases/:bid/workflows')
  listWorkflows(@Param('bid') bid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.workflows.listByBase(bid, user);
  }

  @Post('bases/:bid/workflows')
  createWorkflow(
    @Param('bid') bid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.workflows.create(bid, user, body || {});
  }

  @Get('workflows/:wfId')
  getWorkflow(@Param('wfId') wfId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.workflows.getById(wfId, user);
  }

  @Patch('workflows/:wfId')
  updateWorkflow(
    @Param('wfId') wfId: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.workflows.update(wfId, user, body || {});
  }

  @Post('workflows/:wfId/publish')
  publishWorkflow(@Param('wfId') wfId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.workflows.publish(wfId, user);
  }

  @Delete('workflows/:wfId')
  deleteWorkflow(@Param('wfId') wfId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.workflows.remove(wfId, user);
  }

  @Post('workflows/:wfId/run')
  @ApiOperation({ summary: 'Execute a workflow DAG synchronously and return full step playback' })
  runWorkflow(
    @Param('wfId') wfId: string,
    @Body() body: { payload?: Record<string, any>; useDraft?: boolean },
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.workflows.triggerWorkflowSync(
      wfId,
      user,
      body?.payload || {},
      'manual',
      body?.useDraft !== false,
    );
  }

  @Post('workflows/:wfId/test-step')
  @ApiOperation({ summary: 'Test-execute a single workflow node with sample context' })
  testStep(
    @Param('wfId') wfId: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.workflows.testNode(wfId, user, body);
  }

  @Get('workflows/:wfId/runs')
  listRuns(@Param('wfId') wfId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.workflows.listRuns(wfId, user);
  }

  @Get('workflow-runs/:runId')
  getRunPlayback(@Param('runId') runId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.workflows.getRunPlayback(runId, user);
  }

  @Post('workflow-runs/:runId/:action')
  controlRun(
    @Param('runId') runId: string,
    @Param('action') action: 'pause' | 'resume' | 'cancel' | 'retry',
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.workflows.controlRun(runId, user, action);
  }

  // ---- M5.3: Scripts & Button Field Actions ----
  @Get('scripts/templates')
  @ApiOperation({ summary: 'List all 8 built-in RoyTable script templates' })
  scriptTemplates() {
    return this.scripts.listTemplates();
  }

  @Get('bases/:bid/scripts')
  listScripts(@Param('bid') bid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.scripts.listByBase(bid, user);
  }

  @Post('bases/:bid/scripts')
  createScript(
    @Param('bid') bid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.scripts.create(bid, user, body || {});
  }

  @Get('scripts/:scrId')
  getScript(@Param('scrId') scrId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.scripts.getById(scrId, user);
  }

  @Patch('scripts/:scrId')
  updateScript(
    @Param('scrId') scrId: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.scripts.update(scrId, user, body || {});
  }

  @Delete('scripts/:scrId')
  deleteScript(@Param('scrId') scrId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.scripts.remove(scrId, user);
  }

  @Post('bases/:bid/scripts/run')
  @ApiOperation({ summary: 'Execute JavaScript inside Worker-thread sandbox with strict timeout' })
  runScript(
    @Param('bid') bid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.scripts.runScript(bid, user, body || {});
  }

  @Get('scripts/:scrId/runs')
  listScriptRuns(@Param('scrId') scrId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.scripts.listRuns(scrId, user);
  }

  @Post('bases/:bid/tables/:tid/records/:rowId/button/:fieldId')
  @ApiOperation({ summary: 'Trigger a Button field action (Run Script, Run Workflow, or Open URL)' })
  triggerButton(
    @Param('bid') bid: string,
    @Param('tid') tid: string,
    @Param('rowId') rowId: string,
    @Param('fieldId') fieldId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.workflows.triggerButtonField(bid, tid, rowId, fieldId, user);
  }

  // ---- M5.4: Webhooks Engine ----
  @Get('tables/:tid/webhooks')
  listWebhooks(@Param('tid') tid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.webhooks.listByTable(tid, user);
  }

  @Post('tables/:tid/webhooks')
  createWebhook(
    @Param('tid') tid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.webhooks.create(tid, user, body || {});
  }

  @Patch('webhooks/:id')
  updateWebhook(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.webhooks.update(id, user, body || {});
  }

  @Delete('webhooks/:id')
  deleteWebhook(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.webhooks.remove(id, user);
  }

  @Get('webhooks/:id/logs')
  listWebhookLogs(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.webhooks.listLogs(id, user);
  }

  @Post('webhook-logs/:logId/retry')
  retryWebhookLog(@Param('logId') logId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.webhooks.retryLog(logId, user);
  }
}

@ApiTags('Incoming Workflow Webhooks & Job Listener')
@Controller()
export class PublicAutomationController {
  constructor(private readonly workflows: WorkflowsService) {}

  @Post('api/v1/hooks/workflows/:wfId')
  @ApiOperation({ summary: 'Incoming HTTP webhook trigger for a published workflow' })
  async incomingWebhook(@Param('wfId') wfId: string, @Body() body: Record<string, any>) {
    const run = await this.workflows.triggerWorkflowAsync(
      wfId,
      undefined,
      body || {},
      'webhook.received',
      false,
    );
    return { accepted: true, runId: run.id };
  }

  @UseGuards(JwtAuthGuard)
  @Post('jobs/listen')
  @ApiOperation({ summary: 'RoyTable job listener endpoint for Workflow Test Step & Script runs' })
  async jobsListen(@Body() body: any, @CurrentUser() user: AuthenticatedUser) {
    if (body?.workflowId && body?.node) {
      return this.workflows.testNode(body.workflowId, user, {
        node: body.node,
        sampleContext: body.sampleContext,
      });
    }
    return { ok: true, status: 'completed', timestamp: new Date().toISOString() };
  }
}
