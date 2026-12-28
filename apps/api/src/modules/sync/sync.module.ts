import { Global, Module } from '@nestjs/common';
import { RecordsModule } from '../records/records.module';
import { SyncController } from './sync.controller';
import { SyncService } from './sync.service';

@Global()
@Module({
  imports: [RecordsModule],
  controllers: [SyncController],
  providers: [SyncService],
  exports: [SyncService],
})
export class SyncModule {}
