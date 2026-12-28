import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser, type AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ClassicAppsService } from './classic-apps.service';
import { DashboardsService } from './dashboards.service';
import { DocsService } from './docs.service';
import { ExtensionsService } from './extensions.service';

@ApiTags('Phase 6: RoyTable Docs, Dashboards, Classic Apps & Extensions')
@ApiBearerAuth()
@ApiSecurity('xc-token')
@UseGuards(JwtAuthGuard)
@Controller('api/v1')
export class StudioController {
  constructor(
    private readonly docs: DocsService,
    private readonly dashboards: DashboardsService,
    private readonly classicApps: ClassicAppsService,
    private readonly extensions: ExtensionsService,
  ) {}

  // ============================================================================
  // M6.1 — ROYTABLE DOCS
  // ============================================================================
  @Get('docs/slash-blocks')
  @ApiOperation({ summary: 'Return catalog of all 45 RoyTable Docs slash blocks across 7 categories' })
  slashBlocks() {
    return this.docs.getSlashBlockCatalog();
  }

  @Get('bases/:bid/docs')
  listDocs(@Param('bid') bid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.docs.listByBase(bid, user);
  }

  @Post('bases/:bid/docs')
  createDoc(@Param('bid') bid: string, @Body() body: any, @CurrentUser() user: AuthenticatedUser) {
    return this.docs.create(bid, user, body || {});
  }

  @Get('docs/:docId')
  getDoc(@Param('docId') docId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.docs.getById(docId, user);
  }

  @Patch('docs/:docId')
  updateDoc(@Param('docId') docId: string, @Body() body: any, @CurrentUser() user: AuthenticatedUser) {
    return this.docs.update(docId, user, body || {});
  }

  @Post('docs/:docId/duplicate')
  duplicateDoc(@Param('docId') docId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.docs.duplicate(docId, user);
  }

  @Delete('docs/:docId')
  deleteDoc(@Param('docId') docId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.docs.remove(docId, user);
  }

  @Post('docs/:docId/share')
  shareDoc(@Param('docId') docId: string, @Body() body: any, @CurrentUser() user: AuthenticatedUser) {
    return this.docs.updateShare(docId, user, body || {});
  }

  @Get('docs/:docId/revisions')
  listDocRevisions(@Param('docId') docId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.docs.listRevisions(docId, user);
  }

  @Get('docs/:docId/revisions/:revId/diff')
  diffDocRevision(
    @Param('docId') docId: string,
    @Param('revId') revId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.docs.diffRevision(docId, revId, user);
  }

  @Post('docs/:docId/revisions/:revId/restore')
  restoreDocRevision(
    @Param('docId') docId: string,
    @Param('revId') revId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.docs.restoreRevision(docId, revId, user);
  }

  @Get('docs/:docId/comments')
  listDocComments(@Param('docId') docId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.docs.listComments(docId, user);
  }

  @Post('docs/:docId/comments')
  createDocComment(
    @Param('docId') docId: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.docs.createComment(docId, user, body || {});
  }

  @Patch('doc-comments/:cmtId')
  updateDocComment(
    @Param('cmtId') cmtId: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.docs.updateComment(cmtId, user, body || {});
  }

  @Delete('doc-comments/:cmtId')
  deleteDocComment(@Param('cmtId') cmtId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.docs.deleteComment(cmtId, user);
  }

  @Get('docs/:docId/export')
  @ApiOperation({ summary: 'Export RoyTable Doc as Markdown, HTML, or binary PDF' })
  async exportDoc(
    @Param('docId') docId: string,
    @Query('format') format: 'markdown' | 'html' | 'pdf' = 'markdown',
    @CurrentUser() user: AuthenticatedUser,
    @Res() res: Response,
  ) {
    const out = await this.docs.exportDocument(docId, user, format);
    res.setHeader('Content-Type', out.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${out.filename}"`);
    res.send(out.data);
  }

  // ============================================================================
  // M6.2 — DASHBOARD BUILDER
  // ============================================================================
  @Get('dashboards/widget-catalog')
  widgetCatalog() {
    return this.dashboards.getWidgetCatalog();
  }

  @Get('bases/:bid/dashboards')
  listDashboards(@Param('bid') bid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.dashboards.listByBase(bid, user);
  }

  @Post('bases/:bid/dashboards')
  createDashboard(
    @Param('bid') bid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.dashboards.create(bid, user, body || {});
  }

  @Get('dashboards/:dshId')
  getDashboard(@Param('dshId') dshId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.dashboards.getById(dshId, user);
  }

  @Patch('dashboards/:dshId')
  updateDashboard(
    @Param('dshId') dshId: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.dashboards.update(dshId, user, body || {});
  }

  @Delete('dashboards/:dshId')
  deleteDashboard(@Param('dshId') dshId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.dashboards.remove(dshId, user);
  }

  @Post('dashboards/:dshId/widgets')
  createWidget(
    @Param('dshId') dshId: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.dashboards.createWidget(dshId, user, body || {});
  }

  @Patch('dashboards/:dshId/layout')
  updateDashboardLayout(
    @Param('dshId') dshId: string,
    @Body() body: { items: Array<{ id: string; x: number; y: number; w: number; h: number }> },
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.dashboards.batchUpdateLayout(dshId, user, body?.items || []);
  }

  @Patch('dashboard-widgets/:widgetId')
  updateWidget(
    @Param('widgetId') widgetId: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.dashboards.updateWidget(widgetId, user, body || {});
  }

  @Post('dashboard-widgets/:widgetId/duplicate')
  duplicateWidget(@Param('widgetId') widgetId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.dashboards.duplicateWidget(widgetId, user);
  }

  @Delete('dashboard-widgets/:widgetId')
  deleteWidget(@Param('widgetId') widgetId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.dashboards.deleteWidget(widgetId, user);
  }

  @Post('dashboard-widgets/:widgetId/query')
  queryWidget(@Param('widgetId') widgetId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.dashboards.queryWidgetData(widgetId, user);
  }

  // ============================================================================
  // M6.3 — CLASSIC APPS (INTERFACES)
  // ============================================================================
  @Get('classic-apps/catalog')
  classicAppCatalog() {
    return this.classicApps.getWizardCatalog();
  }

  @Get('workspaces/:wid/classic-apps')
  listWorkspaceApps(@Param('wid') wid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.classicApps.listByWorkspace(wid, user);
  }

  @Get('bases/:bid/classic-apps')
  listBaseApps(@Param('bid') bid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.classicApps.listByBase(bid, user);
  }

  @Post('bases/:bid/classic-apps')
  createClassicApp(
    @Param('bid') bid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.classicApps.create(bid, user, body || {});
  }

  @Get('classic-apps/:appId')
  getClassicApp(@Param('appId') appId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.classicApps.getById(appId, user);
  }

  @Patch('classic-apps/:appId')
  updateClassicApp(
    @Param('appId') appId: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.classicApps.update(appId, user, body || {});
  }

  @Delete('classic-apps/:appId')
  deleteClassicApp(@Param('appId') appId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.classicApps.remove(appId, user);
  }

  @Get('classic-apps/:appId/broken-refs')
  @ApiOperation({ summary: 'interfaceBrokenRefs: verify all page table/field/view references' })
  brokenRefs(@Param('appId') appId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.classicApps.checkBrokenRefs(appId, user);
  }

  @Post('classic-apps/:appId/publish')
  publishClassicApp(
    @Param('appId') appId: string,
    @Body() body: { force?: boolean },
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.classicApps.publish(appId, user, Boolean(body?.force));
  }

  @Post('classic-apps/:appId/pages')
  createAppPage(
    @Param('appId') appId: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.classicApps.createPage(appId, user, body || {});
  }

  @Patch('classic-app-pages/:pageId')
  updateAppPage(
    @Param('pageId') pageId: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.classicApps.updatePage(pageId, user, body || {});
  }

  @Post('classic-app-pages/:pageId/duplicate')
  duplicateAppPage(@Param('pageId') pageId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.classicApps.duplicatePage(pageId, user);
  }

  @Delete('classic-app-pages/:pageId')
  deleteAppPage(@Param('pageId') pageId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.classicApps.deletePage(pageId, user);
  }

  @Get('classic-apps/:appId/pages/:pageId/data')
  @ApiOperation({ summary: 'Fetch live Classic App page data with Page-level ACL enforcement' })
  getAppPageData(
    @Param('appId') appId: string,
    @Param('pageId') pageId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.classicApps.getPageLiveData(appId, pageId, user);
  }

  @Get('classic-apps/:appId/collaborators')
  listAppCollaborators(@Param('appId') appId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.classicApps.listCollaborators(appId, user);
  }

  @Post('classic-apps/:appId/collaborators')
  upsertAppCollaborator(
    @Param('appId') appId: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.classicApps.upsertCollaborator(appId, user, body || {});
  }

  @Delete('classic-apps/:appId/collaborators/:collabId')
  removeAppCollaborator(
    @Param('appId') appId: string,
    @Param('collabId') collabId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.classicApps.removeCollaborator(appId, collabId, user);
  }

  // ============================================================================
  // M6.4 — EXTENSIONS FRAMEWORK & 7 BUILT-IN EXTENSIONS
  // ============================================================================
  @Get('extensions/catalog')
  extensionsCatalog() {
    return this.extensions.listCatalog();
  }

  @Get('bases/:bid/extensions')
  listInstalledExtensions(@Param('bid') bid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.extensions.listInstalled(bid, user);
  }

  @Post('bases/:bid/extensions')
  installExtension(
    @Param('bid') bid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.extensions.install(bid, user, body || {});
  }

  @Patch('extensions/:extId')
  updateExtension(
    @Param('extId') extId: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.extensions.updateConfig(extId, user, body || {});
  }

  @Delete('extensions/:extId')
  uninstallExtension(@Param('extId') extId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.extensions.uninstall(extId, user);
  }

  @Post('bases/:bid/extensions/:extKey/execute')
  @ApiOperation({ summary: 'Execute one of the 7 built-in extensions (csv-upsert, data-exporter, bulk-update, url-preview, world-clock, org-chart, page-designer)' })
  executeExtension(
    @Param('bid') bid: string,
    @Param('extKey') extKey: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.extensions.execute(bid, extKey, user, body || {});
  }
}

@ApiTags('Public Shared Docs & Dashboards')
@Controller('api/v1/public')
export class PublicStudioController {
  constructor(
    private readonly docs: DocsService,
    private readonly dashboards: DashboardsService,
  ) {}

  @Get('docs/:slug')
  getPublicDoc(@Param('slug') slug: string) {
    return this.docs.getPublicBySlug(slug);
  }

  @Get('dashboards/:slug')
  getPublicDashboard(@Param('slug') slug: string) {
    return this.dashboards.getPublicDashboard(slug);
  }

  @Post('dashboards/:slug/widgets/:widgetId/query')
  queryPublicDashboardWidget(@Param('slug') slug: string, @Param('widgetId') widgetId: string) {
    return this.dashboards.queryPublicWidgetData(slug, widgetId);
  }
}
