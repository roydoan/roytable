import { Global, Module } from '@nestjs/common';
import { BasesModule } from '../bases/bases.module';
import { CollaborationController } from './collaboration.controller';
import { CollaborationService } from './collaboration.service';

@Global()
@Module({
  imports: [BasesModule],
  controllers: [CollaborationController],
  providers: [CollaborationService],
  exports: [CollaborationService],
})
export class CollaborationModule {}
