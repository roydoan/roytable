import { Global, Module } from '@nestjs/common';
import { AttachmentsModule } from '../attachments/attachments.module';
import { AutomationModule } from '../automation/automation.module';
import { BasesModule } from '../bases/bases.module';
import { FieldsModule } from '../fields/fields.module';
import { RecordsModule } from '../records/records.module';
import { StudioModule } from '../studio/studio.module';
import { TablesModule } from '../tables/tables.module';
import { ViewsModule } from '../views/views.module';
import { WorkspacesModule } from '../workspaces/workspaces.module';
import { AiController } from './ai.controller';
import { AiGatewayService } from './ai-gateway.service';
import { RoyAiService } from './roy-ai.service';

@Global()
@Module({
  imports: [
    WorkspacesModule,
    BasesModule,
    TablesModule,
    FieldsModule,
    ViewsModule,
    RecordsModule,
    AttachmentsModule,
    AutomationModule,
    StudioModule,
  ],
  controllers: [AiController],
  providers: [
    AiGatewayService,
    RoyAiService,
    { provide: 'RoyAiService', useExisting: RoyAiService },
    { provide: 'AiGatewayService', useExisting: AiGatewayService },
  ],
  exports: [AiGatewayService, RoyAiService],
})
export class AiModule {}
