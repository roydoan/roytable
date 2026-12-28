import { Module } from '@nestjs/common';
import { ApiTokensModule } from '../api-tokens/api-tokens.module';
import { BasesModule } from '../bases/bases.module';
import { EnterpriseModule } from '../enterprise/enterprise.module';
import { FieldsModule } from '../fields/fields.module';
import { RelationsModule } from '../relations/relations.module';
import { TablesModule } from '../tables/tables.module';
import { WorkspacesModule } from '../workspaces/workspaces.module';
import { RpcController } from './rpc.controller';
import { RpcService } from './rpc.service';

@Module({
  imports: [
    WorkspacesModule,
    BasesModule,
    EnterpriseModule,
    ApiTokensModule,
    TablesModule,
    FieldsModule,
    RelationsModule,
  ],
  controllers: [RpcController],
  providers: [RpcService],
})
export class RpcModule {}
