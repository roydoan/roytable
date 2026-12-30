import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { FIELD_TYPE_CATALOG } from '@nc/shared';
import { FORMULA_FUNCTION_CATALOG } from '@nc/formula-engine';
import { CurrentUser, type AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import {
  BulkUpdateFieldsDto,
  CreateFieldDto,
  UpdateFieldDto,
  ValidateFormulaDto,
} from './dto/field.dto';
import { FieldsService } from './fields.service';

@ApiTags('Fields (All 37 Types & Formula Validation)')
@ApiBearerAuth()
@ApiSecurity('xc-token')
@UseGuards(JwtAuthGuard)
@Controller('api/v1')
export class FieldsController {
  constructor(private readonly fieldsService: FieldsService) {}

  @Get('meta/field-types')
  @ApiOperation({ summary: 'Return the exact 37 supported field types & 92 formula functions catalog' })
  catalog() {
    return {
      fieldTypes: FIELD_TYPE_CATALOG,
      formulaFunctions: FORMULA_FUNCTION_CATALOG,
    };
  }

  @Get('tables/:tid/fields')
  @ApiOperation({ summary: 'List all fields on a table' })
  list(@Param('tid') tid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.fieldsService.listByTable(tid, user.id);
  }

  @Get('tables/:tid/fields/dependencies')
  @ApiOperation({ summary: 'Compute all views, fields, configurations, automations, and interfaces referencing each field' })
  dependencies(@Param('tid') tid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.fieldsService.getTableFieldDependencies(tid, user.id);
  }

  @Post('tables/:tid/fields')
  @ApiOperation({ summary: 'Create a field (any of the 37 field types) + dynamic PostgreSQL DDL' })
  create(
    @Param('tid') tid: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateFieldDto,
  ) {
    return this.fieldsService.create(tid, user.id, dto);
  }

  @Post('tables/:tid/fields/bulk')
  @ApiOperation({ summary: 'Bulk update field order, titles, and visibility (Manage fields)' })
  bulkUpdate(
    @Param('tid') tid: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: BulkUpdateFieldsDto,
  ) {
    return this.fieldsService.bulkUpdate(tid, user.id, dto);
  }

  @Post('tables/:tid/fields/validate-formula')
  @ApiOperation({ summary: 'Validate a formula expression against table fields & 92 functions' })
  validateFormula(
    @Param('tid') tid: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ValidateFormulaDto,
  ) {
    return this.fieldsService.validateFormulaForTable(tid, user.id, dto.formula);
  }

  @Patch('fields/:fid')
  @ApiOperation({ summary: 'Update field title, uniqueness, default value, or options' })
  update(
    @Param('fid') fid: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateFieldDto,
  ) {
    return this.fieldsService.update(fid, user.id, dto);
  }

  @Delete('fields/:fid')
  @ApiOperation({ summary: 'Delete field metadata and drop physical column' })
  remove(@Param('fid') fid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.fieldsService.remove(fid, user.id);
  }
}
