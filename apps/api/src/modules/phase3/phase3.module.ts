import { Module } from '@nestjs/common';
import { BasesModule } from '../bases/bases.module';
import { CollaborationModule } from '../collaboration/collaboration.module';
import { RecordsModule } from '../records/records.module';
import { Phase3Controller } from './phase3.controller';
import { Phase3Service } from './phase3.service';
import { PublicShareController } from './public-share.controller';

@Module({
  imports: [BasesModule, RecordsModule, CollaborationModule],
  controllers: [Phase3Controller, PublicShareController],
  providers: [Phase3Service],
  exports: [Phase3Service],
})
export class Phase3Module {}
