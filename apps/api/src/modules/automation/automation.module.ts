import { Global, Module } from '@nestjs/common';
import { RecordsModule } from '../records/records.module';
import { TablesModule } from '../tables/tables.module';
import { AutomationController, PublicAutomationController } from './automation.controller';
import { ScriptsService } from './scripts.service';
import { WebhooksService } from './webhooks.service';
import { WorkflowsService } from './workflows.service';

@Global()
@Module({
  imports: [TablesModule, RecordsModule],
  controllers: [AutomationController, PublicAutomationController],
  providers: [
    ScriptsService,
    WebhooksService,
    WorkflowsService,
    { provide: 'WebhooksService', useExisting: WebhooksService },
    { provide: 'WorkflowsService', useExisting: WorkflowsService },
  ],
  exports: [
    ScriptsService,
    WebhooksService,
    WorkflowsService,
    'WebhooksService',
    'WorkflowsService',
  ],
})
export class AutomationModule {}
