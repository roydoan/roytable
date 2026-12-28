import { Module } from '@nestjs/common';
import { DatasourcesModule } from '../datasources/datasources.module';
import { WorkspacesModule } from '../workspaces/workspaces.module';
import { EnterpriseController } from './enterprise.controller';
import { EnterpriseService } from './enterprise.service';

@Module({
  imports: [DatasourcesModule, WorkspacesModule],
  controllers: [EnterpriseController],
  providers: [EnterpriseService],
  exports: [EnterpriseService],
})
export class EnterpriseModule {}
