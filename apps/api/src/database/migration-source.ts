import type { Knex } from 'knex';
import * as phase0NcMeta from './migrations/202612200001_phase0_nc_meta';
import * as phase1MetadataEngine from './migrations/202612200002_phase1_metadata_engine';
import * as phase2ViewsCollab from './migrations/202612200003_phase2_views_collab';
import * as phase3AdvancedViewsShare from './migrations/202612200004_phase3_advanced_views_share';
import * as phase4EnterpriseSecurity from './migrations/202612200005_phase4_enterprise_security';
import * as phase5WorkflowsScriptsWebhooks from './migrations/202612200006_phase5_workflows_scripts_webhooks';
import * as phase6DocsDashboardsAppsExtensions from './migrations/202612200007_phase6_docs_dashboards_apps_extensions';
import * as phase7AiSyncMcp from './migrations/202612210008_phase7_ai_sync_mcp';
import * as homeWorkspaceParity from './migrations/202612280010_home_workspace_parity';
import * as viewFolderCollapsed from './migrations/202612290011_view_folder_collapsed';
import * as dateDepHolidays from './migrations/202612300012_date_dep_holidays';

export interface NamedMigration {
  name: string;
  migration: Knex.Migration;
}

export const ALL_MIGRATIONS: NamedMigration[] = [
  { name: '202612200001_phase0_nc_meta', migration: phase0NcMeta },
  { name: '202612200002_phase1_metadata_engine', migration: phase1MetadataEngine },
  { name: '202612200003_phase2_views_collab', migration: phase2ViewsCollab },
  { name: '202612200004_phase3_advanced_views_share', migration: phase3AdvancedViewsShare },
  { name: '202612200005_phase4_enterprise_security', migration: phase4EnterpriseSecurity },
  { name: '202612200006_phase5_workflows_scripts_webhooks', migration: phase5WorkflowsScriptsWebhooks },
  { name: '202612200007_phase6_docs_dashboards_apps_extensions', migration: phase6DocsDashboardsAppsExtensions },
  { name: '202612210008_phase7_ai_sync_mcp', migration: phase7AiSyncMcp },
  { name: '202612280010_home_workspace_parity', migration: homeWorkspaceParity },
  { name: '202612290011_view_folder_collapsed', migration: viewFolderCollapsed },
  { name: '202612300012_date_dep_holidays', migration: dateDepHolidays },
];

export class InlineMigrationSource implements Knex.MigrationSource<NamedMigration> {
  async getMigrations(): Promise<NamedMigration[]> {
    return ALL_MIGRATIONS;
  }

  getMigrationName(migration: NamedMigration): string {
    return migration.name;
  }

  async getMigration(migration: NamedMigration): Promise<Knex.Migration> {
    return migration.migration;
  }
}
