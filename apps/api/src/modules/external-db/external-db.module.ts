import { Global, Module } from '@nestjs/common';
import { ExternalDbController } from './external-db.controller';
import { ExternalDbService } from './external-db.service';

@Global()
@Module({
  controllers: [ExternalDbController],
  providers: [ExternalDbService],
  exports: [ExternalDbService],
})
export class ExternalDbModule {}
