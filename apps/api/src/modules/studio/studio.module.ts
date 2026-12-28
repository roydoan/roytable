import { Global, Module } from '@nestjs/common';
import { RecordsModule } from '../records/records.module';
import { ClassicAppsService } from './classic-apps.service';
import { DashboardsService } from './dashboards.service';
import { DocsService } from './docs.service';
import { ExtensionsService } from './extensions.service';
import { PublicStudioController, StudioController } from './studio.controller';

@Global()
@Module({
  imports: [RecordsModule],
  controllers: [StudioController, PublicStudioController],
  providers: [DocsService, DashboardsService, ClassicAppsService, ExtensionsService],
  exports: [DocsService, DashboardsService, ClassicAppsService, ExtensionsService],
})
export class StudioModule {}
