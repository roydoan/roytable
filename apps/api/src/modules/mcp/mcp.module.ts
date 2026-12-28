import { Module } from '@nestjs/common';
import { AutomationModule } from '../automation/automation.module';
import { BasesModule } from '../bases/bases.module';
import { FieldsModule } from '../fields/fields.module';
import { RecordsModule } from '../records/records.module';
import { StudioModule } from '../studio/studio.module';
import { TablesModule } from '../tables/tables.module';
import { ViewsModule } from '../views/views.module';
import { WorkspacesModule } from '../workspaces/workspaces.module';
import { McpController } from './mcp.controller';
import { McpService } from './mcp.service';

@Module({
  imports: [
    WorkspacesModule,
    BasesModule,
    TablesModule,
    FieldsModule,
    RecordsModule,
    ViewsModule,
    StudioModule,
    AutomationModule,
  ],
  controllers: [McpController],
  providers: [McpService],
  exports: [McpService],
})
export class McpModule {}
