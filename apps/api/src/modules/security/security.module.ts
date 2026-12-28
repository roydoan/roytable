import { Global, Module } from '@nestjs/common';
import { AuditService } from './audit.service';
import { SecurityService } from './security.service';

@Global()
@Module({
  providers: [AuditService, SecurityService],
  exports: [AuditService, SecurityService],
})
export class SecurityModule {}
