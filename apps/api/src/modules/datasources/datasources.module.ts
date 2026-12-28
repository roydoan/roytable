import { Global, Module } from '@nestjs/common';
import { DdlService } from './ddl.service';

@Global()
@Module({
  providers: [DdlService],
  exports: [DdlService],
})
export class DatasourcesModule {}
