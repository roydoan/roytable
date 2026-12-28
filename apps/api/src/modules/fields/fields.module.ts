import { Module } from '@nestjs/common';
import { BasesModule } from '../bases/bases.module';
import { RelationsModule } from '../relations/relations.module';
import { FieldsController } from './fields.controller';
import { FieldsService } from './fields.service';

@Module({
  imports: [BasesModule, RelationsModule],
  controllers: [FieldsController],
  providers: [FieldsService],
  exports: [FieldsService],
})
export class FieldsModule {}
