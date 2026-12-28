<template>
  <div
    class="rt-interfaces-shell flex-1 min-h-0 flex flex-col overflow-hidden"
    :style="{ backgroundColor: 'var(--nc-bg-subtler)' }"
  >
    <!-- Top 48px Airtable-Style Light Sub-Bar -->
    <InterfaceTopSubBar
      :active-app="activeApp"
      :preview-enabled="isPreviewMode"
      :preview-role="previewRole"
      :broken-refs-count="brokenRefs.length"
      @toggle-preview="onTogglePreview"
      @update:preview-role="onRoleChange"
      @open-publish="openPublishModal"
      @open-share="openCollaboratorsModal"
    />

    <!-- Main 3-Pane Edit Shell / Full-Width Preview Shell -->
    <div v-if="activeApp" class="flex-1 min-h-0 flex overflow-hidden">
      <!-- Left 260px Light Sidebar (Hidden in True Preview Mode) -->
      <InterfaceLeftSidebar
        v-if="!isPreviewMode"
        :base-title="baseStore.currentBase?.title || ''"
        :apps="apps"
        :active-app-id="activeApp.id"
        :active-page-id="activePage?.id || null"
        @create-interface="openWizard"
        @select-interface="(a) => selectAppById(a.id)"
        @select-page="onSidebarSelectPage"
        @add-page="openAddPageForApp"
        @rename-interface="openRenameInterface"
        @customize-interface="openCustomizeInterface"
        @duplicate-interface="duplicateInterface"
        @toggle-hide-interface="toggleHideInterface"
        @unpublish-interface="unpublishInterface"
        @delete-interface="confirmDeleteInterface"
        @rename-page="openRenamePage"
        @duplicate-page="duplicateSpecificPage"
        @delete-page="confirmDeletePage"
      />

      <!-- Center Framed App Canvas (52px Branded App Header + Embedded Real Views) -->
      <InterfaceAppFrame
        :apps="apps"
        :active-app="activeApp"
        :active-page-id="activePage?.id || null"
        :preview-enabled="isPreviewMode"
        :saving="savingPage"
        :user-display-name="authStore.user?.display_name || authStore.user?.email || 'RT'"
        @select-interface="(a) => selectAppById(a.id)"
        @select-page="selectPage"
        @open-share="openCollaboratorsModal"
      >
        <InterfacePageCanvas
          v-if="activePage"
          :base-id="bid"
          :active-app="activeApp"
          :active-page="activePage"
          :fields="pageFields"
          :records="pageRecords"
          :preview-enabled="isPreviewMode"
          :read-only="isReadOnly"
          :exporting-fmt="exportingFmt"
          :linked-dashboard-id="linkedDashboardId"
          :selected-region="inspectorRegion"
          :selected-field-id="selectedDetailFieldId"
          @cell-change="onInterfaceCellChange"
          @reschedule-range="onInterfaceRescheduleRange"
          @expand-record="onInterfaceExpandRecord"
          @create-record="onInterfaceCreateRecord"
          @save-page-meta="onSavePageMetaPatch"
          @export="onInterfaceExport"
          @select-list="onSelectInspectorList"
          @select-field="onSelectInspectorField"
          @add-detail-field="onAddDetailField"
        />
      </InterfaceAppFrame>

      <!-- Context-Aware Right 312px Inspector (Hidden in True Preview Mode) -->
      <InterfaceRightInspector
        v-if="!isPreviewMode && activePage"
        :active-page="activePage"
        :tables="baseStore.tables"
        :fields="pageFields"
        :selected-region="inspectorRegion"
        :selected-field-id="selectedDetailFieldId"
        @save-page="saveActivePage"
        @duplicate-page="duplicateCurrentPage"
        @delete-page="confirmDeletePage(activeApp, activePage)"
        @back-to-list="onSelectInspectorList"
        @update-detail-field="onUpdateDetailField"
        @replace-detail-field="onReplaceDetailField"
        @remove-detail-field="onRemoveDetailField"
        @update-page-config="onSavePageMetaPatch"
      />
    </div>

    <!-- Empty State -->
    <div v-else class="flex-1 flex items-center justify-center p-8">
      <div
        class="max-w-lg text-center space-y-4 p-8 rounded-2xl border"
        :style="{ backgroundColor: 'var(--nc-bg-elevated)', borderColor: 'var(--nc-border-subtle)' }"
      >
        <div class="text-lg font-bold">{{ $t('phase6.apps.emptyTitle') }}</div>
        <p class="text-[13px] opacity-70 m-0">{{ $t('phase6.apps.emptyDesc') }}</p>
        <a-button type="primary" @click="openWizard">+ {{ $t('phase6.apps.newApp') }}</a-button>
      </div>
    </div>

    <!-- Step 1: Name Your Interface Modal (Airtable-style -> proceeds to 2-Col Layout Picker) -->
    <a-modal
      v-model:open="wizardStep1Open"
      :width="560"
      :footer="null"
      centered
    >
      <div class="rt-create-interface-step1 space-y-4 pt-1 text-[13px]">
        <div class="pb-3 border-b" :style="{ borderColor: 'var(--nc-border-subtle)' }">
          <h3 class="text-[18px] font-bold m-0" :style="{ color: 'var(--nc-text-primary)' }">
            {{ $t('interfaces.layoutPicker.nameInterfaceTitle') }}
          </h3>
          <p class="text-[12.5px] mt-1 mb-0" :style="{ color: 'var(--nc-text-muted)' }">
            {{ $t('interfaces.layoutPicker.nameInterfaceSubtitle') }}
          </p>
        </div>

        <div>
          <label class="block font-medium mb-1">{{ $t('interfaces.interfaceName') }}</label>
          <a-input
            v-model:value="wizard.title"
            :placeholder="$t('interfaces.interfaceNamePlaceholder')"
            @press-enter="goToWizardLayoutStep"
          />
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block font-medium mb-1.5">{{ $t('interfaces.colorLabel') }}</label>
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="c in CLASSIC_APP_COLORS"
                :key="c"
                type="button"
                class="w-6 h-6 rounded-full border-2 cursor-pointer"
                :style="{ backgroundColor: c, borderColor: wizard.color === c ? '#111' : 'transparent' }"
                @click="wizard.color = c"
              />
            </div>
          </div>
          <div>
            <label class="block font-medium mb-1.5">{{ $t('interfaces.iconStyleLabel') }}</label>
            <a-segmented
              v-model:value="wizard.style"
              size="small"
              :options="CLASSIC_APP_STYLES.map((s) => ({ label: s, value: s }))"
            />
          </div>
        </div>

        <div>
          <div class="flex items-center justify-between mb-1">
            <label class="font-medium">
              {{ $t('interfaces.iconPickerLabel', { count: CLASSIC_APP_ICONS.length }) }}
            </label>
            <a-input
              v-model:value="iconSearch"
              size="small"
              style="width: 190px"
              :placeholder="$t('interfaces.searchIconsPlaceholder')"
            />
          </div>
          <div
            class="max-h-[140px] overflow-y-auto grid grid-cols-4 gap-1 p-2 rounded-[6px] border"
            :style="{ borderColor: 'var(--nc-border-subtle)' }"
          >
            <button
              v-for="ic in filteredIcons"
              :key="ic"
              type="button"
              class="px-2 py-1 rounded border text-left truncate cursor-pointer text-[11.5px]"
              :style="{
                borderColor: wizard.icon === ic ? wizard.color : 'var(--nc-border-subtle)',
                backgroundColor: wizard.icon === ic ? 'rgba(22, 110, 225, 0.1)' : 'transparent',
              }"
              @click="wizard.icon = ic"
            >
              {{ ic }}
            </button>
          </div>
        </div>

        <div class="flex justify-end gap-2 pt-3 border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }">
          <a-button @click="wizardStep1Open = false">{{ $t('common.cancel') }}</a-button>
          <a-button type="primary" class="rt-wizard-next-btn" @click="goToWizardLayoutStep">
            {{ $t('interfaces.next') }}
          </a-button>
        </div>
      </div>
    </a-modal>

    <!-- 2-Column Visual Layout Picker Modal (Used for BOTH Create Interface Step 2 & Add Page) -->
    <InterfaceLayoutPickerModal
      v-model:open="layoutPickerOpen"
      :tables="baseStore.tables"
      :default-table-id="baseStore.activeTable?.id || baseStore.tables[0]?.id"
      :default-layout="layoutPickerMode === 'create-interface' ? 'record_review' : 'grid'"
      :accent-color="layoutPickerMode === 'create-interface' ? wizard.color : (activeApp?.color || '#166EE1')"
      :show-back="layoutPickerMode === 'create-interface'"
      :submitting="creatingApp"
      @back="onLayoutPickerBack"
      @confirm="onLayoutPickerConfirm"
    />

    <!-- Rename Modal (Interface or Page) -->
    <a-modal
      v-model:open="renameModal.open"
      :title="renameModal.kind === 'interface' ? $t('interfaces.renameInterfaceTitle') : $t('interfaces.renamePageTitle')"
      :ok-text="$t('common.save')"
      :cancel-text="$t('common.cancel')"
      centered
      @ok="submitRename"
    >
      <div class="pt-2">
        <a-input v-model:value="renameModal.title" @press-enter="submitRename" />
      </div>
    </a-modal>

    <!-- Customize Icon & Color Modal -->
    <a-modal
      v-model:open="styleModal.open"
      :title="$t('interfaces.customizeStyleTitle')"
      :ok-text="$t('common.save')"
      :cancel-text="$t('common.cancel')"
      centered
      @ok="submitStyle"
    >
      <div class="space-y-3 pt-2 text-[13px]">
        <div>
          <label class="block font-medium mb-1.5">{{ $t('interfaces.colorLabel') }}</label>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="c in CLASSIC_APP_COLORS"
              :key="c"
              type="button"
              class="w-7 h-7 rounded-full border-2 cursor-pointer"
              :style="{ backgroundColor: c, borderColor: styleModal.color === c ? '#111' : 'transparent' }"
              @click="styleModal.color = c"
            />
          </div>
        </div>
      </div>
    </a-modal>

    <!-- Share & Page-Level ACL Modal -->
    <InterfaceShareModal
      v-model:open="collabModalOpen"
      :active-app="activeApp"
      :collaborators="collaborators"
      :inviting="invitingCollab"
      @invite="addCollaborator"
      @remove="removeCollaborator"
    />

    <!-- Publish Interfaces Modal -->
    <InterfacePublishModal
      v-model:open="publishModalOpen"
      :apps="apps"
      :active-app-id="activeApp?.id || null"
      :broken-refs="brokenRefs"
      :checking-refs="checkingRefs"
      :publishing="publishing"
      @check-refs="runBrokenRefCheck"
      @publish="publishSelectedApps"
    />

    <!-- Expanded Record Modal -->
    <ExpandedRecordModal
      v-if="activePage?.source_table_id"
      :open="expandedRecord !== null"
      :base-id="bid"
      :table-id="activePage.source_table_id"
      :fields="pageFields"
      :record="expandedRecord"
      @close="expandedRecord = null"
      @saved="onExpandedRecordSaved"
      @delete="onExpandedRecordDelete"
    />
  </div>
</template>

<script setup lang="ts">
import {
  CLASSIC_APP_COLORS,
  CLASSIC_APP_ICONS,
  CLASSIC_APP_STYLES,
  UITypes,
  type ClassicAppBrokenRef,
  type ClassicAppCollaboratorDto,
  type ClassicAppDto,
  type ClassicAppPageDto,
  type ClassicAppPageLayout,
  type ClassicAppStyle,
  type RecordDto,
} from '@nc/shared';
import { Modal, message } from 'ant-design-vue';
import InterfaceAppFrame from '~/components/interfaces/InterfaceAppFrame.vue';
import InterfaceLayoutPickerModal from '~/components/interfaces/InterfaceLayoutPickerModal.vue';
import InterfaceLeftSidebar from '~/components/interfaces/InterfaceLeftSidebar.vue';
import InterfacePageCanvas from '~/components/interfaces/InterfacePageCanvas.vue';
import InterfacePublishModal from '~/components/interfaces/InterfacePublishModal.vue';
import type { DetailFieldConfig } from '~/components/interfaces/InterfaceRecordReview.vue';
import InterfaceRightInspector from '~/components/interfaces/InterfaceRightInspector.vue';
import InterfaceShareModal from '~/components/interfaces/InterfaceShareModal.vue';
import InterfaceTopSubBar from '~/components/interfaces/InterfaceTopSubBar.vue';
import ExpandedRecordModal from '~/components/record/ExpandedRecordModal.vue';

definePageMeta({ layout: 'base-shell' });

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const api = useApi();
const { apiBase } = useApi();
const authStore = useAuthStore();
const workspaceStore = useWorkspaceStore();
const baseStore = useBaseStore();

const bid = computed(() => route.params.bid as string);
const apps = ref<ClassicAppDto[]>([]);
const activeApp = ref<ClassicAppDto | null>(null);
const activePage = ref<ClassicAppPageDto | null>(null);

const previewEnabled = ref(false);
const previewRole = ref<'edit' | 'editor' | 'commenter' | 'viewer'>('edit');
const isPreviewMode = computed(() => previewEnabled.value || previewRole.value !== 'edit');
const isReadOnly = computed(() => previewRole.value === 'viewer' || previewRole.value === 'commenter');

const pageFields = ref<any[]>([]);
const pageRecords = ref<any[]>([]);
const brokenRefs = ref<ClassicAppBrokenRef[]>([]);
const checkingRefs = ref(false);
const publishing = ref(false);
const savingPage = ref(false);
const exportingFmt = ref<'csv' | 'pdf' | null>(null);
const linkedDashboardId = ref<string | null>(null);
const expandedRecord = ref<RecordDto | null>(null);
const inspectorRegion = ref<'list' | 'field'>('list');
const selectedDetailFieldId = ref<string | null>(null);

const wizardStep1Open = ref(false);
const layoutPickerOpen = ref(false);
const layoutPickerMode = ref<'create-interface' | 'add-page'>('create-interface');
const creatingApp = ref(false);
const iconSearch = ref('');
const wizard = reactive({
  title: '',
  icon: 'layout-grid',
  color: '#166EE1',
  style: 'bold' as ClassicAppStyle,
});

const addPageTargetAppId = ref<string | null>(null);

const renameModal = reactive({
  open: false,
  kind: 'interface' as 'interface' | 'page',
  appId: '',
  pageId: '',
  title: '',
});

const styleModal = reactive({
  open: false,
  appId: '',
  color: '#166EE1',
  icon: 'layout-grid',
});

const collabModalOpen = ref(false);
const invitingCollab = ref(false);
const collaborators = ref<ClassicAppCollaboratorDto[]>([]);

const publishModalOpen = ref(false);

function onTogglePreview(next: boolean) {
  previewEnabled.value = next;
  if (!next) {
    previewRole.value = 'edit';
  }
}

function onRoleChange(role: string) {
  const r = role as 'edit' | 'editor' | 'commenter' | 'viewer';
  previewRole.value = r;
  if (r !== 'edit') {
    previewEnabled.value = true;
  }
}

const filteredIcons = computed(() => {
  const q = iconSearch.value.trim().toLowerCase();
  const list = q ? CLASSIC_APP_ICONS.filter((i) => i.includes(q)) : CLASSIC_APP_ICONS;
  return list.slice(0, 80);
});

async function loadApps() {
  if (!bid.value) return;
  apps.value = await api.get<ClassicAppDto[]>(`/api/v1/bases/${bid.value}/classic-apps`).catch(() => []);
  if (apps.value.length > 0 && !activeApp.value) {
    await selectAppById(apps.value[0].id);
  } else if (apps.value.length === 0) {
    activeApp.value = null;
    activePage.value = null;
  }
}

function syncAppInList(updated: ClassicAppDto) {
  const idx = apps.value.findIndex((a) => a.id === updated.id);
  if (idx >= 0) apps.value[idx] = updated;
  if (activeApp.value?.id === updated.id) {
    activeApp.value = updated;
  }
}

async function selectAppById(id: string) {
  const full = await api.get<ClassicAppDto>(`/api/v1/classic-apps/${id}`);
  syncAppInList(full);
  activeApp.value = full;
  brokenRefs.value = [];
  if (full.pages && full.pages.length > 0) {
    await selectPage(full.pages[0]);
  } else {
    activePage.value = null;
    pageFields.value = [];
    pageRecords.value = [];
  }
}

async function onSidebarSelectPage(app: ClassicAppDto, pg: ClassicAppPageDto) {
  if (activeApp.value?.id !== app.id) {
    const full = await api.get<ClassicAppDto>(`/api/v1/classic-apps/${app.id}`);
    syncAppInList(full);
    activeApp.value = full;
    brokenRefs.value = [];
    const matched = (full.pages || []).find((p) => p.id === pg.id) || pg;
    await selectPage(matched);
    return;
  }
  await selectPage(pg);
}

async function ensureLinkedDashboard(pg: ClassicAppPageDto) {
  if (pg.layout !== 'dashboard' && pg.layout !== 'overview') {
    linkedDashboardId.value = null;
    return;
  }
  const tid = pg.source_table_id || baseStore.tables[0]?.id;
  const tbl = baseStore.tables.find((tb) => tb.id === tid);
  const selectField = (tbl?.fields || pageFields.value).find(
    (f: any) => f.uidt === UITypes.SingleSelect,
  );

  const existingId = pg.config_json?.dashboardId;
  if (existingId) {
    // Auto-migrate legacy starter bar widget missing xField so Status bars render properly
    if (selectField) {
      const existingDash = await api.get<any>(`/api/v1/dashboards/${existingId}`).catch(() => null);
      const widgets = existingDash?.widgets || [];
      for (const w of widgets) {
        if (w.type === 'bar' && !w.data_config_json?.xField) {
          await api
            .patch(`/api/v1/dashboard-widgets/${w.id}`, {
              data_config_json: {
                ...(w.data_config_json || {}),
                xField: selectField.title,
              },
            })
            .catch(() => {});
        }
      }
    }
    linkedDashboardId.value = String(existingId);
    return;
  }
  linkedDashboardId.value = null;
  try {
    const created = await api.post<any>(`/api/v1/bases/${bid.value}/dashboards`, {
      title: pg.title || t('interfaces.layouts.dashboard'),
    });
    const dshId = created.id as string;
    if (tid) {
      await api
        .post(`/api/v1/dashboards/${dshId}/widgets`, {
          type: 'number',
          title: t('interfaces.totalRecords'),
          layout_json: { x: 0, y: 0, w: 4, h: 4 },
          data_config_json: { tableId: tid, aggregation: 'count' },
          appearance_json: { color: activeApp.value?.color || '#166EE1' },
        })
        .catch(() => {});
      if (selectField) {
        await api
          .post(`/api/v1/dashboards/${dshId}/widgets`, {
            type: 'bar',
            title: selectField.title,
            layout_json: { x: 4, y: 0, w: 8, h: 6 },
            data_config_json: {
              tableId: tid,
              xField: selectField.title,
              aggregation: 'count',
            },
            appearance_json: { color: activeApp.value?.color || '#166EE1', showValue: true },
          })
          .catch(() => {});
      }
    }
    pg.config_json = { ...(pg.config_json || {}), dashboardId: dshId };
    await api.patch(`/api/v1/classic-app-pages/${pg.id}`, { config_json: pg.config_json });
    linkedDashboardId.value = dshId;
  } catch {
    linkedDashboardId.value = null;
  }
}

async function selectPage(pg: ClassicAppPageDto) {
  activePage.value = pg;
  inspectorRegion.value = 'list';
  selectedDetailFieldId.value = null;
  if (!activeApp.value) return;
  try {
    const res = await api.get<any>(`/api/v1/classic-apps/${activeApp.value.id}/pages/${pg.id}/data`);
    pageFields.value = res.fields || [];
    pageRecords.value = res.records || [];
  } catch (e: any) {
    pageFields.value = [];
    pageRecords.value = [];
    message.warning(e?.data?.message || t('interfaces.toastLoadPageError'));
  }
  await ensureLinkedDashboard(pg);
}

async function onInterfaceCellChange(rowId: string | number, fieldTitle: string, value: any) {
  if (isReadOnly.value || !activePage.value?.source_table_id) return;
  const idx = pageRecords.value.findIndex((r) => String(r.id) === String(rowId));
  if (idx >= 0) {
    pageRecords.value[idx] = { ...pageRecords.value[idx], [fieldTitle]: value };
  }
  try {
    await api.patch(
      `/api/v1/bases/${bid.value}/tables/${activePage.value.source_table_id}/records/${rowId}`,
      { [fieldTitle]: value },
    );
  } catch (e: any) {
    message.error(e?.data?.message || t('interfaces.toastLoadPageError'));
    await selectPage(activePage.value);
  }
}

async function onInterfaceRescheduleRange(
  rowId: string | number,
  startField: string,
  startVal: string,
  endField: string,
  endVal: string,
) {
  if (isReadOnly.value || !activePage.value?.source_table_id) return;
  const patch: Record<string, any> = { [startField]: startVal };
  if (endField && endField !== startField) patch[endField] = endVal;
  const idx = pageRecords.value.findIndex((r) => String(r.id) === String(rowId));
  if (idx >= 0) {
    pageRecords.value[idx] = { ...pageRecords.value[idx], ...patch };
  }
  await api
    .patch(
      `/api/v1/bases/${bid.value}/tables/${activePage.value.source_table_id}/records/${rowId}`,
      patch,
    )
    .catch(() => activePage.value && selectPage(activePage.value));
}

function onInterfaceExpandRecord(rec: RecordDto) {
  expandedRecord.value = rec;
}

function onExpandedRecordSaved(updated: RecordDto) {
  const idx = pageRecords.value.findIndex((r) => String(r.id) === String(updated.id));
  if (idx >= 0) {
    pageRecords.value[idx] = { ...pageRecords.value[idx], ...updated };
  }
  expandedRecord.value = updated;
}

async function onExpandedRecordDelete(rowId: string | number) {
  if (!activePage.value?.source_table_id) return;
  await api.del(
    `/api/v1/bases/${bid.value}/tables/${activePage.value.source_table_id}/records/${rowId}`,
  );
  pageRecords.value = pageRecords.value.filter((r) => String(r.id) !== String(rowId));
  expandedRecord.value = null;
}

async function onInterfaceCreateRecord(payload: Record<string, any>) {
  if (isReadOnly.value || !activePage.value?.source_table_id) return;
  const created = await api.post<RecordDto>(
    `/api/v1/bases/${bid.value}/tables/${activePage.value.source_table_id}/records`,
    payload || {},
  );
  pageRecords.value = [...pageRecords.value, created];
  message.success(t('interfaces.toolbar.recordCreated'));
}

async function onSavePageMetaPatch(patch: Record<string, any>) {
  if (!activePage.value) return;
  activePage.value.config_json = { ...(activePage.value.config_json || {}), ...patch };
  await api.patch(`/api/v1/classic-app-pages/${activePage.value.id}`, {
    config_json: activePage.value.config_json,
  });
}

function getCurrentDetailFields(): DetailFieldConfig[] {
  const saved = activePage.value?.config_json?.detailFields;
  if (Array.isArray(saved) && saved.length > 0) {
    return saved.map((x: any) => ({ ...x }));
  }
  return pageFields.value
    .filter((f: any) => !f.is_system)
    .slice(0, 5)
    .map((f: any) => ({
      fieldId: f.id,
      size: 'small' as const,
      showHelperText: false,
      helperText: '',
      allowInlineEdit: false,
      visible: true,
    }));
}

function onSelectInspectorList() {
  inspectorRegion.value = 'list';
  selectedDetailFieldId.value = null;
}

function onSelectInspectorField(fieldId: string) {
  inspectorRegion.value = 'field';
  selectedDetailFieldId.value = fieldId;
}

async function onAddDetailField(fieldId: string) {
  const list = getCurrentDetailFields();
  if (!list.some((d) => d.fieldId === fieldId)) {
    list.push({
      fieldId,
      size: 'small',
      showHelperText: false,
      helperText: '',
      allowInlineEdit: false,
      visible: true,
    });
  }
  await onSavePageMetaPatch({ detailFields: list });
  inspectorRegion.value = 'field';
  selectedDetailFieldId.value = fieldId;
}

async function onUpdateDetailField(fieldId: string, patch: Partial<DetailFieldConfig>) {
  const list = getCurrentDetailFields();
  const idx = list.findIndex((d) => d.fieldId === fieldId);
  if (idx >= 0) {
    list[idx] = { ...list[idx], ...patch };
  } else {
    list.push({ fieldId, size: 'small', visible: true, ...patch });
  }
  await onSavePageMetaPatch({ detailFields: list });
}

async function onReplaceDetailField(oldFieldId: string, newFieldId: string) {
  const list = getCurrentDetailFields();
  const idx = list.findIndex((d) => d.fieldId === oldFieldId);
  if (idx >= 0) {
    list[idx] = { ...list[idx], fieldId: newFieldId, label: undefined };
  }
  await onSavePageMetaPatch({ detailFields: list });
  selectedDetailFieldId.value = newFieldId;
}

async function onRemoveDetailField(fieldId: string) {
  const list = getCurrentDetailFields().filter((d) => d.fieldId !== fieldId);
  await onSavePageMetaPatch({ detailFields: list });
  inspectorRegion.value = 'list';
  selectedDetailFieldId.value = null;
}

async function onInterfaceExport(fmt: 'csv' | 'pdf') {
  const tid = activePage.value?.source_table_id;
  if (!tid) return;
  exportingFmt.value = fmt;
  try {
    const qs = fmt === 'pdf' ? 'format=pdf&orientation=landscape' : 'format=csv';
    const res = await fetch(`${apiBase}/api/v1/bases/${bid.value}/tables/${tid}/export?${qs}`, {
      headers: authStore.token ? { Authorization: `Bearer ${authStore.token}` } : {},
    });
    if (!res.ok) {
      message.error(t('interfaces.toolbar.exportFailed'));
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = (activePage.value?.title || 'interface-export').replace(/[^a-zA-Z0-9_-]/g, '_');
    a.download = `${safeName}.${fmt}`;
    a.click();
    URL.revokeObjectURL(url);
  } finally {
    exportingFmt.value = null;
  }
}

function openWizard() {
  wizard.title = '';
  wizard.icon = 'layout-grid';
  wizard.color = '#166EE1';
  wizard.style = 'bold';
  wizardStep1Open.value = true;
}

function goToWizardLayoutStep() {
  if (!wizard.title.trim()) {
    wizard.title = t('interfaces.interfaceNamePlaceholder');
  }
  wizardStep1Open.value = false;
  layoutPickerMode.value = 'create-interface';
  layoutPickerOpen.value = true;
}

function onLayoutPickerBack() {
  layoutPickerOpen.value = false;
  wizardStep1Open.value = true;
}

function openAddPageForApp(app: ClassicAppDto) {
  addPageTargetAppId.value = app.id;
  layoutPickerMode.value = 'add-page';
  layoutPickerOpen.value = true;
}

async function onLayoutPickerConfirm(payload: {
  layout: ClassicAppPageLayout;
  pageTitle: string;
  tableId?: string;
}) {
  creatingApp.value = true;
  try {
    if (layoutPickerMode.value === 'create-interface') {
      const created = await api.post<ClassicAppDto>(`/api/v1/bases/${bid.value}/classic-apps`, {
        title: wizard.title.trim() || t('interfaces.interfaceNamePlaceholder'),
        icon: wizard.icon,
        color: wizard.color,
        style: wizard.style,
        initialPage: {
          title: payload.pageTitle,
          layout: payload.layout,
          source_table_id: payload.tableId || null,
        },
      });
      apps.value.unshift(created);
      layoutPickerOpen.value = false;
      await selectAppById(created.id);
      message.success(t('interfaces.toastCreated'));
    } else {
      const targetAppId = addPageTargetAppId.value || activeApp.value?.id;
      if (!targetAppId) return;
      const created = await api.post<ClassicAppPageDto>(
        `/api/v1/classic-apps/${targetAppId}/pages`,
        {
          title: payload.pageTitle,
          layout: payload.layout,
          source_table_id: payload.tableId || baseStore.tables[0]?.id || null,
        },
      );
      const full = await api.get<ClassicAppDto>(`/api/v1/classic-apps/${targetAppId}`);
      syncAppInList(full);
      activeApp.value = full;
      layoutPickerOpen.value = false;
      await selectPage(created);
      message.success(t('interfaces.toastPageCreated'));
    }
  } finally {
    creatingApp.value = false;
  }
}

function openRenameInterface(app: ClassicAppDto) {
  renameModal.kind = 'interface';
  renameModal.appId = app.id;
  renameModal.pageId = '';
  renameModal.title = app.title;
  renameModal.open = true;
}

function openRenamePage(app: ClassicAppDto, pg: ClassicAppPageDto) {
  renameModal.kind = 'page';
  renameModal.appId = app.id;
  renameModal.pageId = pg.id;
  renameModal.title = pg.title;
  renameModal.open = true;
}

async function submitRename() {
  const nextTitle = renameModal.title.trim();
  if (!nextTitle) return;
  if (renameModal.kind === 'interface') {
    const updated = await api.patch<ClassicAppDto>(`/api/v1/classic-apps/${renameModal.appId}`, {
      title: nextTitle,
    });
    syncAppInList(updated);
    message.success(t('interfaces.toastUpdated'));
  } else {
    await api.patch(`/api/v1/classic-app-pages/${renameModal.pageId}`, { title: nextTitle });
    const full = await api.get<ClassicAppDto>(`/api/v1/classic-apps/${renameModal.appId}`);
    syncAppInList(full);
    if (activePage.value?.id === renameModal.pageId) {
      activePage.value.title = nextTitle;
    }
    message.success(t('interfaces.toastPageUpdated'));
  }
  renameModal.open = false;
}

function openCustomizeInterface(app: ClassicAppDto) {
  styleModal.appId = app.id;
  styleModal.color = app.color || '#166EE1';
  styleModal.icon = app.icon || 'layout-grid';
  styleModal.open = true;
}

async function submitStyle() {
  const updated = await api.patch<ClassicAppDto>(`/api/v1/classic-apps/${styleModal.appId}`, {
    color: styleModal.color,
    icon: styleModal.icon,
  });
  syncAppInList(updated);
  styleModal.open = false;
  message.success(t('interfaces.toastUpdated'));
}

async function duplicateInterface(app: ClassicAppDto) {
  const firstPg = (app.pages || [])[0];
  const created = await api.post<ClassicAppDto>(`/api/v1/bases/${bid.value}/classic-apps`, {
    title: `${app.title} (2)`,
    icon: app.icon,
    color: app.color,
    style: app.style,
    initialPage: firstPg
      ? {
          title: firstPg.title,
          layout: firstPg.layout,
          source_table_id: firstPg.source_table_id,
          config_json: firstPg.config_json,
        }
      : undefined,
  });
  for (const extraPg of (app.pages || []).slice(1)) {
    await api.post(`/api/v1/classic-apps/${created.id}/pages`, {
      title: extraPg.title,
      layout: extraPg.layout,
      source_table_id: extraPg.source_table_id,
      config_json: extraPg.config_json,
    });
  }
  const full = await api.get<ClassicAppDto>(`/api/v1/classic-apps/${created.id}`);
  apps.value.unshift(full);
  await selectAppById(full.id);
  message.success(t('interfaces.toastDuplicated'));
}

async function toggleHideInterface(app: ClassicAppDto) {
  const nextHidden = !app.draft_state_json?.hiddenFromNav;
  const updated = await api.patch<ClassicAppDto>(`/api/v1/classic-apps/${app.id}`, {
    draft_state_json: {
      ...(app.draft_state_json || {}),
      hiddenFromNav: nextHidden,
    },
  });
  syncAppInList(updated);
  message.success(t('interfaces.toastUpdated'));
}

async function unpublishInterface(app: ClassicAppDto) {
  if (!app.published_at) return;
  const updated = await api.patch<ClassicAppDto>(`/api/v1/classic-apps/${app.id}`, {
    unpublish: true,
  });
  syncAppInList(updated);
  message.success(t('interfaces.toastUnpublished'));
}

function confirmDeleteInterface(app: ClassicAppDto) {
  Modal.confirm({
    title: t('interfaces.delete'),
    content: t('interfaces.deleteInterfaceConfirm', { title: app.title }),
    okText: t('interfaces.delete'),
    okType: 'danger',
    cancelText: t('common.cancel'),
    async onOk() {
      await api.del(`/api/v1/classic-apps/${app.id}`);
      apps.value = apps.value.filter((a) => a.id !== app.id);
      if (activeApp.value?.id === app.id) {
        activeApp.value = null;
        activePage.value = null;
        if (apps.value.length > 0) {
          await selectAppById(apps.value[0].id);
        }
      }
      message.success(t('interfaces.toastDeleted'));
    },
  });
}

async function saveActivePage() {
  if (!activePage.value) return;
  savingPage.value = true;
  try {
    await api.patch(`/api/v1/classic-app-pages/${activePage.value.id}`, {
      title: activePage.value.title,
      layout: activePage.value.layout,
      source_table_id: activePage.value.source_table_id,
      config_json: activePage.value.config_json,
    });
    await selectPage(activePage.value);
  } finally {
    savingPage.value = false;
  }
}

async function duplicateCurrentPage() {
  if (!activePage.value || !activeApp.value) return;
  await duplicateSpecificPage(activeApp.value, activePage.value);
}

async function duplicateSpecificPage(app: ClassicAppDto, pg: ClassicAppPageDto) {
  const copy = await api.post<ClassicAppPageDto>(
    `/api/v1/classic-app-pages/${pg.id}/duplicate`,
    {},
  );
  const full = await api.get<ClassicAppDto>(`/api/v1/classic-apps/${app.id}`);
  syncAppInList(full);
  activeApp.value = full;
  await selectPage(copy);
  message.success(t('interfaces.toastPageCreated'));
}

function confirmDeletePage(app: ClassicAppDto, pg: ClassicAppPageDto) {
  Modal.confirm({
    title: t('interfaces.delete'),
    content: t('interfaces.deletePageConfirm', { title: pg.title }),
    okText: t('interfaces.delete'),
    okType: 'danger',
    cancelText: t('common.cancel'),
    async onOk() {
      await api.del(`/api/v1/classic-app-pages/${pg.id}`);
      const full = await api.get<ClassicAppDto>(`/api/v1/classic-apps/${app.id}`);
      syncAppInList(full);
      if (activeApp.value?.id === app.id) {
        activeApp.value = full;
        activePage.value = full.pages?.[0] || null;
        if (activePage.value) await selectPage(activePage.value);
      }
      message.success(t('interfaces.toastPageDeleted'));
    },
  });
}

function openPublishModal() {
  publishModalOpen.value = true;
}

async function runBrokenRefCheck() {
  if (!activeApp.value) return;
  checkingRefs.value = true;
  try {
    const res = await api.get<{ hasBrokenRefs: boolean; brokenRefs: ClassicAppBrokenRef[] }>(
      `/api/v1/classic-apps/${activeApp.value.id}/broken-refs`,
    );
    brokenRefs.value = res.brokenRefs || [];
    if (!res.hasBrokenRefs) message.success(t('interfaces.noBrokenRefs'));
  } finally {
    checkingRefs.value = false;
  }
}

async function publishSelectedApps(appIds: string[]) {
  if (appIds.length === 0) return;
  publishing.value = true;
  try {
    let publishedCount = 0;
    for (const id of appIds) {
      const updated = await api.post<ClassicAppDto>(`/api/v1/classic-apps/${id}/publish`, { force: false });
      syncAppInList(updated);
      publishedCount++;
    }
    brokenRefs.value = [];
    publishModalOpen.value = false;
    if (publishedCount === 1 && activeApp.value) {
      message.success(t('interfaces.toastPublished', { version: activeApp.value.version || 1 }));
    } else {
      message.success(t('interfaces.toastPublishedBatch', { count: publishedCount }));
    }
  } catch (e: any) {
    if (e?.data?.brokenRefs) {
      brokenRefs.value = e.data.brokenRefs;
    }
    message.error(e?.data?.message || t('interfaces.toastPublishFailed'));
  } finally {
    publishing.value = false;
  }
}

async function openCollaboratorsModal() {
  if (!activeApp.value) return;
  collabModalOpen.value = true;
  collaborators.value = await api
    .get<ClassicAppCollaboratorDto[]>(`/api/v1/classic-apps/${activeApp.value.id}/collaborators`)
    .catch(() => []);
}

async function addCollaborator(payload: {
  email: string;
  role: 'viewer' | 'commenter' | 'editor';
  allowedPageIds: string[];
}) {
  if (!activeApp.value) return;
  invitingCollab.value = true;
  try {
    await api.post(`/api/v1/classic-apps/${activeApp.value.id}/collaborators`, {
      email: payload.email,
      role: payload.role,
      app_only: true,
      allowed_page_ids_json: payload.allowedPageIds,
    });
    await openCollaboratorsModal();
    message.success(t('interfaces.toastCollabInvited'));
  } catch (e: any) {
    message.error(e?.data?.message || t('interfaces.toastCollabFailed'));
  } finally {
    invitingCollab.value = false;
  }
}

async function removeCollaborator(collabId: string) {
  if (!activeApp.value) return;
  await api.del(`/api/v1/classic-apps/${activeApp.value.id}/collaborators/${collabId}`);
  collaborators.value = collaborators.value.filter((c) => c.id !== collabId);
}

onMounted(async () => {
  const user = authStore.initialized ? authStore.user : await authStore.fetchMe();
  if (!user) return router.replace('/signin');
  await Promise.all([
    workspaceStore.loadWorkspace(route.params.wid as string),
    baseStore.loadBase(route.params.wid as string, bid.value),
  ]);
  await loadApps();
});
</script>
