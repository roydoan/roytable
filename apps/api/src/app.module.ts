import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from './database/database.module';
import { AiModule } from './modules/ai/ai.module';
import { ApiTokensModule } from './modules/api-tokens/api-tokens.module';
import { AttachmentsModule } from './modules/attachments/attachments.module';
import { AuthModule } from './modules/auth/auth.module';
import { AutomationModule } from './modules/automation/automation.module';
import { BasesModule } from './modules/bases/bases.module';
import { CollaborationModule } from './modules/collaboration/collaboration.module';
import { DatasourcesModule } from './modules/datasources/datasources.module';
import { EnterpriseModule } from './modules/enterprise/enterprise.module';
import { ExternalDbModule } from './modules/external-db/external-db.module';
import { FieldsModule } from './modules/fields/fields.module';
import { HealthModule } from './modules/health/health.module';
import { ImportExportModule } from './modules/import-export/import-export.module';
import { McpModule } from './modules/mcp/mcp.module';
import { Phase3Module } from './modules/phase3/phase3.module';
import { RecordsModule } from './modules/records/records.module';
import { RelationsModule } from './modules/relations/relations.module';
import { RpcModule } from './modules/rpc/rpc.module';
import { SecurityModule } from './modules/security/security.module';
import { StudioModule } from './modules/studio/studio.module';
import { SyncModule } from './modules/sync/sync.module';
import { SystemModule } from './modules/system/system.module';
import { TablesModule } from './modules/tables/tables.module';
import { ViewsModule } from './modules/views/views.module';
import { WorkspacesModule } from './modules/workspaces/workspaces.module';
import { RealtimeModule } from './realtime/realtime.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['../../.env', '.env'],
    }),
    DatabaseModule,
    SecurityModule,
    ExternalDbModule,
    RealtimeModule,
    DatasourcesModule,
    HealthModule,
    AuthModule,
    WorkspacesModule,
    BasesModule,
    TablesModule,
    RelationsModule,
    FieldsModule,
    ViewsModule,
    AttachmentsModule,
    CollaborationModule,
    RecordsModule,
    ImportExportModule,
    Phase3Module,
    EnterpriseModule,
    AutomationModule,
    StudioModule,
    AiModule,
    SyncModule,
    SystemModule,
    McpModule,
    ApiTokensModule,
    RpcModule,
  ],
})
export class AppModule {}
