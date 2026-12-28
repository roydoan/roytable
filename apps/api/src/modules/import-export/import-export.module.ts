import { Module } from '@nestjs/common';
import { BasesModule } from '../bases/bases.module';
import { DatasourcesModule } from '../datasources/datasources.module';
import { FieldsModule } from '../fields/fields.module';
import { RecordsModule } from '../records/records.module';
import { RelationsModule } from '../relations/relations.module';
import { TablesModule } from '../tables/tables.module';
import { WorkspacesModule } from '../workspaces/workspaces.module';
import { ImportExportController } from './import-export.controller';
import { ImportExportService } from './import-export.service';
import { WorkspaceBackupController } from './workspace-backup.controller';
import { WorkspaceBackupService } from './workspace-backup.service';

@Module({
  imports: [
    WorkspacesModule,
    BasesModule,
    DatasourcesModule,
    TablesModule,
    FieldsModule,
    RelationsModule,
    RecordsModule,
  ],
  controllers: [ImportExportController, WorkspaceBackupController],
  providers: [ImportExportService, WorkspaceBackupService],
  exports: [ImportExportService, WorkspaceBackupService],
})
export class ImportExportModule {}
