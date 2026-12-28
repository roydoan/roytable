import { Module } from '@nestjs/common';
import { BasesModule } from '../bases/bases.module';
import { RelationsModule } from '../relations/relations.module';
import { RecordsController } from './records.controller';
import { RecordsService } from './records.service';

@Module({
  imports: [BasesModule, RelationsModule],
  controllers: [RecordsController],
  providers: [RecordsService],
  exports: [RecordsService],
})
export class RecordsModule {}
