<template>
  <div class="flex h-full min-h-0 overflow-hidden relative" data-testid="manage-fields-root">
    <!-- Main Full-Canvas Manage Fields Table -->
    <div class="flex-1 min-w-0 flex flex-col overflow-hidden">
      <!-- Top Filter & Action Toolbar (Airtable-exact) -->
      <div
        class="shrink-0 px-4 py-2.5 border-b flex items-center justify-between gap-2 flex-wrap"
        :style="{
          backgroundColor: 'var(--nc-bg-subtler)',
          borderColor: 'var(--nc-border-subtle)',
        }"
      >
        <div class="flex items-center gap-2 flex-wrap">
          <!-- Search input -->
          <div class="relative w-[220px]">
            <Search class="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50 pointer-events-none" />
            <input
              v-model="search"
              type="text"
              class="w-full h-7 pl-8 pr-2.5 rounded-md border text-[12px] outline-none focus:border-[#166ee1]"
              :style="{
                backgroundColor: 'var(--nc-bg-elevated)',
                borderColor: 'var(--nc-border-default)',
                color: 'var(--nc-text-primary)',
              }"
              :placeholder="$t('manageFieldsPro.findField')"
              data-testid="mf-search-input"
            />
          </div>

          <!-- Field Type Filter -->
          <a-select
            v-model:value="typeFilter"
            size="small"
            style="width: 155px"
            data-testid="mf-type-filter"
          >
            <a-select-option value="all">{{ $t('manageFieldsPro.typeFilterAll') }}</a-select-option>
            <a-select-option v-for="ut in uniqueFieldTypes" :key="ut" :value="ut">
              {{ fieldTypeLabel(ut) }}
            </a-select-option>
          </a-select>

          <!-- Dependencies Filter -->
          <a-select
            v-model:value="depFilter"
            size="small"
            style="width: 160px"
            data-testid="mf-dep-filter"
          >
            <a-select-option value="all">{{ $t('manageFieldsPro.depFilterAll') }}</a-select-option>
            <a-select-option value="views">{{ $t('manageFieldsPro.depViews') }}</a-select-option>
            <a-select-option value="fields">{{ $t('manageFieldsPro.depFields') }}</a-select-option>
            <a-select-option value="configurations">{{ $t('manageFieldsPro.depConfigs') }}</a-select-option>
            <a-select-option value="automations">{{ $t('manageFieldsPro.depAutomations') }}</a-select-option>
            <a-select-option value="none">{{ $t('manageFieldsPro.depNone') }}</a-select-option>
          </a-select>

          <!-- Bulk Selection Action Bar (shown when 1+ fields checked) -->
          <div
            v-if="checkedIds.size > 0"
            class="flex items-center gap-1.5 pl-2 border-l"
            :style="{ borderColor: 'var(--nc-border-default)' }"
            data-testid="mf-bulk-bar"
          >
            <span
              class="inline-flex items-center gap-1 px-2 h-7 rounded-md text-[12px] font-medium"
              style="background: #e8f1fd; color: #166ee1"
            >
              <span>{{ checkedIds.size }} {{ $t('manageFieldsPro.selectedCount') }}</span>
              <button
                type="button"
                class="border-0 bg-transparent cursor-pointer text-[#166ee1] font-bold leading-none"
                @click="checkedIds = new Set()"
              >
                ×
              </button>
            </span>

            <a-dropdown trigger="click">
              <a-button size="small" data-testid="mf-bulk-actions-btn">
                {{ $t('manageFieldsPro.actionsBtn') }} ▾
              </a-button>
              <template #overlay>
                <a-menu>
                  <a-menu-item key="lock" @click="bulkSetLock(true)">
                    <span class="inline-flex items-center gap-2">
                      <Lock class="w-3.5 h-3.5" />
                      {{ $t('manageFieldsPro.bulkLock', { count: checkedIds.size }) }}
                    </span>
                  </a-menu-item>
                  <a-menu-item key="unlock" @click="bulkSetLock(false)">
                    <span class="inline-flex items-center gap-2">
                      <Unlock class="w-3.5 h-3.5" />
                      {{ $t('manageFieldsPro.bulkUnlock', { count: checkedIds.size }) }}
                    </span>
                  </a-menu-item>
                  <a-menu-divider />
                  <a-menu-item key="delete" danger @click="bulkDeleteFields">
                    <span class="inline-flex items-center gap-2">
                      <Trash2 class="w-3.5 h-3.5" />
                      {{ $t('manageFieldsPro.bulkDelete', { count: deletableCheckedCount }) }}
                    </span>
                  </a-menu-item>
                </a-menu>
              </template>
            </a-dropdown>
          </div>
        </div>

        <a-button type="primary" size="small" @click="uiStore.addFieldModalOpen = true">
          + {{ $t('manageFieldsPro.addNewField') }}
        </a-button>
      </div>

      <!-- Table Header -->
      <div
        class="shrink-0 grid items-center px-4 h-9 border-b text-[11px] font-semibold uppercase tracking-wide"
        :style="{
          gridTemplateColumns: '32px minmax(180px, 1.4fr) 150px minmax(160px, 1.3fr) 145px 150px 44px',
          backgroundColor: 'var(--nc-bg-muted)',
          borderColor: 'var(--nc-border-subtle)',
          color: 'var(--nc-text-secondary)',
        }"
      >
        <div class="flex items-center">
          <a-checkbox
            :checked="allFilteredChecked"
            :indeterminate="checkedIds.size > 0 && !allFilteredChecked"
            @change="toggleAllChecked"
          />
        </div>
        <div>{{ $t('manageFieldsPro.colName') }}</div>
        <div>{{ $t('manageFieldsPro.colType') }}</div>
        <div>{{ $t('manageFieldsPro.colDesc') }}</div>
        <div>{{ $t('manageFieldsPro.colStatus') }}</div>
        <div>{{ $t('manageFieldsPro.colDeps') }}</div>
        <div />
      </div>

      <!-- Table Rows -->
      <div class="flex-1 overflow-y-auto">
        <div
          v-if="filteredFields.length === 0"
          class="py-12 text-center text-xs opacity-60"
        >
          {{ $t('common.empty') }}
        </div>

        <div
          v-for="field in filteredFields"
          :key="field.id"
          class="grid items-center px-4 min-h-[44px] py-1.5 border-b text-[12.5px] transition-colors hover:bg-black/[0.025] cursor-pointer"
          :style="{
            gridTemplateColumns: '32px minmax(180px, 1.4fr) 150px minmax(160px, 1.3fr) 145px 150px 44px',
            borderColor: 'var(--nc-border-subtle)',
            backgroundColor: drawerField?.id === field.id ? 'rgba(22, 110, 225, 0.06)' : 'transparent',
          }"
          :data-testid="`mf-row-${field.id}`"
          @click="openDependenciesDrawer(field)"
        >
          <!-- Checkbox -->
          <div class="flex items-center" @click.stop>
            <a-checkbox
              :checked="checkedIds.has(field.id)"
              :data-testid="`mf-check-${field.id}`"
              @change="toggleFieldCheck(field.id)"
            />
          </div>

          <!-- Field Name + Primary Badge -->
          <div class="flex items-center gap-2 min-w-0 pr-2">
            <span class="font-medium truncate" :style="{ color: 'var(--nc-text-primary)' }">
              {{ field.title }}
            </span>
            <span
              v-if="field.is_display_value"
              class="shrink-0 px-1.5 py-0.5 rounded text-[9.5px] font-bold uppercase tracking-wider"
              style="background: #7c3aed; color: #ffffff"
            >
              {{ $t('manageFieldsPro.primaryField') }}
            </span>
          </div>

          <!-- Field Type with crisp monochrome icon -->
          <div class="flex items-center gap-1.5 min-w-0 pr-2 text-[12px]" :style="{ color: 'var(--nc-text-secondary)' }">
            <component :is="iconForFieldType(field.uidt)" class="w-3.5 h-3.5 shrink-0 opacity-75" :stroke-width="1.75" />
            <span class="truncate">{{ fieldTypeLabel(field.uidt) }}</span>
          </div>

          <!-- Inline Editable Description -->
          <div class="pr-2" @click.stop>
            <input
              :value="field.description || ''"
              type="text"
              class="w-full h-7 px-2 rounded border border-transparent hover:border-[var(--nc-border-default)] focus:border-[#166ee1] bg-transparent focus:bg-[var(--nc-bg-elevated)] text-[12px] outline-none"
              :style="{ color: 'var(--nc-text-secondary)' }"
              :placeholder="$t('manageFieldsPro.addDescPlaceholder')"
              @blur="(e) => saveInlineDescription(field, (e.target as HTMLInputElement).value)"
              @keydown.enter="(e) => (e.target as HTMLInputElement).blur()"
            />
          </div>

          <!-- Lock Status Pill -->
          <div class="pr-2" @click.stop>
            <button
              type="button"
              class="inline-flex items-center gap-1.5 h-6 px-2 rounded-md border text-[11.5px] font-medium cursor-pointer transition-colors"
              :style="
                isFieldLocked(field)
                  ? { backgroundColor: '#fef2f2', borderColor: '#fecaca', color: '#b91c1c' }
                  : { backgroundColor: 'var(--nc-bg-muted)', borderColor: 'var(--nc-border-subtle)', color: 'var(--nc-text-secondary)' }
              "
              :data-testid="`mf-lock-btn-${field.id}`"
              @click="openLockModal(field)"
            >
              <Lock v-if="isFieldLocked(field)" class="w-3 h-3 shrink-0" />
              <Unlock v-else class="w-3 h-3 shrink-0 opacity-65" />
              <span class="truncate">
                {{ isFieldLocked(field) ? $t('fieldLock.statusLocked') : $t('fieldLock.statusEditable') }}
              </span>
            </button>
          </div>

          <!-- Dependencies Count Pill -->
          <div class="flex items-center gap-1 flex-wrap pr-2">
            <span
              v-if="depSummaryText(field.id)"
              class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border"
              :style="{
                backgroundColor: 'var(--nc-bg-muted)',
                borderColor: 'var(--nc-border-subtle)',
                color: 'var(--nc-text-primary)',
              }"
            >
              {{ depSummaryText(field.id) }}
            </span>
            <span v-else class="text-[11px] opacity-45">{{ $t('manageFieldsPro.none') }}</span>
          </div>

          <!-- Row Actions Menu (...) -->
          <div class="flex items-center justify-end" @click.stop>
            <a-dropdown trigger="click" placement="bottomRight">
              <button
                type="button"
                class="w-7 h-7 rounded hover:bg-black/5 flex items-center justify-center border-0 bg-transparent cursor-pointer"
                :style="{ color: 'var(--nc-text-secondary)' }"
              >
                <MoreHorizontal class="w-4 h-4" />
              </button>
              <template #overlay>
                <a-menu>
                  <a-menu-item key="edit" @click="openEditModal(field)">
                    {{ $t('manageFieldsPro.actionEditField') }}
                  </a-menu-item>
                  <a-menu-item key="lock" @click="openLockModal(field)">
                    {{ isFieldLocked(field) ? $t('fieldLock.unlockField') : $t('fieldLock.lockField') }}
                  </a-menu-item>
                  <a-menu-item key="deps" @click="openDependenciesDrawer(field)">
                    {{ $t('manageFieldsPro.actionShowDeps') }}
                  </a-menu-item>
                  <a-menu-divider />
                  <a-menu-item
                    key="delete"
                    danger
                    :disabled="Boolean(field.is_display_value)"
                    @click="confirmDeleteField(field)"
                  >
                    {{ $t('manageFieldsPro.actionDeleteField') }}
                  </a-menu-item>
                </a-menu>
              </template>
            </a-dropdown>
          </div>
        </div>
      </div>
    </div>

    <!-- Right-Hand Dependencies Drawer (matching step12/01_manage_fields/02_manage_fields_field_dependencies_drawer.png) -->
    <div
      v-if="drawerField"
      class="w-[330px] shrink-0 border-l flex flex-col overflow-hidden shadow-lg"
      :style="{
        backgroundColor: 'var(--nc-bg-elevated)',
        borderColor: 'var(--nc-border-subtle)',
      }"
      data-testid="mf-dependencies-drawer"
    >
      <div
        class="h-12 px-4 border-b flex items-center justify-between gap-2 shrink-0"
        :style="{ borderColor: 'var(--nc-border-subtle)' }"
      >
        <div class="text-[13px] font-semibold truncate">
          {{ $t('manageFieldsPro.depsDrawerTitle', { count: activeDeps.total, name: drawerField.title }) }}
        </div>
        <button
          type="button"
          class="w-6 h-6 rounded hover:bg-black/5 flex items-center justify-center border-0 bg-transparent cursor-pointer shrink-0"
          @click="drawerField = null"
        >
          <X class="w-4 h-4" />
        </button>
      </div>

      <div class="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
        <div v-if="activeDeps.total === 0" class="py-8 text-center opacity-60">
          {{ $t('manageFieldsPro.noDependenciesForField') }}
        </div>

        <!-- Views Section -->
        <div v-if="activeDeps.views.length > 0" class="space-y-1.5">
          <div class="font-semibold text-[11.5px] uppercase tracking-wide opacity-70">
            {{ $t('manageFieldsPro.depViews') }} ({{ activeDeps.views.length }})
          </div>
          <div
            v-for="vw in activeDeps.views"
            :key="vw.id"
            class="p-2.5 rounded-lg border flex items-center justify-between gap-2"
            :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
          >
            <div class="min-w-0">
              <div class="font-medium truncate">{{ vw.title }}</div>
              <div class="text-[10.5px] opacity-60 capitalize">{{ vw.type }} · {{ vw.reasons.join(', ') }}</div>
            </div>
          </div>
        </div>

        <!-- Fields / Formulas Section -->
        <div v-if="activeDeps.fields.length > 0" class="space-y-1.5">
          <div class="font-semibold text-[11.5px] uppercase tracking-wide opacity-70">
            {{ $t('manageFieldsPro.depFields') }} ({{ activeDeps.fields.length }})
          </div>
          <div
            v-for="f in activeDeps.fields"
            :key="f.id"
            class="p-2.5 rounded-lg border flex items-center gap-2"
            :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
          >
            <component :is="iconForFieldType(f.uidt)" class="w-3.5 h-3.5 opacity-70" />
            <span class="font-medium truncate">{{ f.title }}</span>
          </div>
        </div>

        <!-- Configurations Section (e.g. Date Dependencies) -->
        <div v-if="activeDeps.configurations.length > 0" class="space-y-1.5">
          <div class="font-semibold text-[11.5px] uppercase tracking-wide opacity-70">
            {{ $t('manageFieldsPro.depConfigs') }} ({{ activeDeps.configurations.length }})
          </div>
          <div
            v-for="cfg in activeDeps.configurations"
            :key="cfg.id"
            class="p-2.5 rounded-lg border font-medium"
            :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
          >
            {{ cfg.title }}
          </div>
        </div>

        <!-- Automations Section -->
        <div v-if="activeDeps.automations.length > 0" class="space-y-1.5">
          <div class="font-semibold text-[11.5px] uppercase tracking-wide opacity-70">
            {{ $t('manageFieldsPro.depAutomations') }} ({{ activeDeps.automations.length }})
          </div>
          <div
            v-for="au in activeDeps.automations"
            :key="au.id"
            class="p-2.5 rounded-lg border font-medium"
            :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
          >
            {{ au.title }}
          </div>
        </div>
      </div>

      <!-- Drawer Footer -->
      <div
        class="p-3 border-t flex items-center justify-between gap-2 shrink-0"
        :style="{ borderColor: 'var(--nc-border-subtle)' }"
      >
        <a-button size="small" @click="openEditModal(drawerField)">
          {{ $t('manageFieldsPro.actionEditField') }}
        </a-button>
        <a-button
          size="small"
          danger
          type="primary"
          :disabled="Boolean(drawerField.is_display_value)"
          @click="confirmDeleteField(drawerField)"
        >
          {{ $t('manageFieldsPro.actionDeleteField') }}
        </a-button>
      </div>
    </div>

    <!-- Local Read-Only Field Lock Modal -->
    <a-modal
      v-model:open="lockModalOpen"
      :title="lockTarget ? `${$t('fieldLock.modalTitle')} — ${lockTarget.title}` : $t('fieldLock.modalTitle')"
      :confirm-loading="savingLock"
      :ok-text="$t('common.save')"
      :cancel-text="$t('common.cancel')"
      centered
      @ok="saveLockModal"
    >
      <div class="space-y-3.5 py-2 text-xs">
        <div class="flex items-center justify-between p-3 rounded-lg border" :style="{ borderColor: 'var(--nc-border-subtle)' }">
          <div>
            <div class="font-semibold text-[13px]">{{ $t('fieldLock.lockToggleLabel') }}</div>
            <div class="opacity-65 text-[11.5px]">{{ $t('fieldLock.lockToggleHint') }}</div>
          </div>
          <a-switch v-model:checked="lockDraft.locked" data-testid="field-lock-modal-switch" />
        </div>

        <div v-if="lockDraft.locked" class="space-y-2.5 pl-1">
          <label class="flex items-center gap-2 cursor-pointer">
            <a-checkbox v-model:checked="lockDraft.allowForms" />
            <span>{{ $t('fieldLock.allowForms') }}</span>
          </label>
          <label class="flex items-center gap-2 cursor-pointer">
            <a-checkbox v-model:checked="lockDraft.allowAutomations" />
            <span>{{ $t('fieldLock.allowAutomations') }}</span>
          </label>
        </div>
      </div>
    </a-modal>

    <!-- Edit Field Properties Modal -->
    <a-modal
      v-model:open="editModalOpen"
      :title="editTarget ? `${$t('manageFieldsPro.actionEditField')} — ${editTarget.title}` : $t('manageFieldsPro.actionEditField')"
      :confirm-loading="savingField"
      :ok-text="$t('common.save')"
      :cancel-text="$t('common.cancel')"
      centered
      @ok="saveEditModal"
    >
      <div v-if="editTarget" class="space-y-3 py-2 text-xs">
        <div>
          <label class="block font-medium mb-1">{{ $t('fields.fieldName') }}</label>
          <a-input v-model:value="editTitle" />
        </div>
        <div>
          <label class="block font-medium mb-1">{{ $t('fields.description') }}</label>
          <a-input v-model:value="editDesc" />
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div class="flex items-center justify-between px-3 py-2 rounded border" :style="{ borderColor: 'var(--nc-border-subtle)' }">
            <span>{{ $t('fields.uniqueOnly') }}</span>
            <a-switch v-model:checked="editUnique" size="small" />
          </div>
          <div class="flex items-center justify-between px-3 py-2 rounded border" :style="{ borderColor: 'var(--nc-border-subtle)' }">
            <span>{{ $t('fields.displayValue') }}</span>
            <a-switch v-model:checked="editDisplay" size="small" />
          </div>
        </div>
        <div v-if="editTarget.uidt === UITypes.Formula">
          <FieldsFormulaEditor v-model="editFormula" :available-fields="allFieldNames" />
        </div>
      </div>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { UITypes, type FieldDto } from '@nc/shared';
import { Modal, message } from 'ant-design-vue';
import { Lock, MoreHorizontal, Search, Trash2, Unlock, X } from 'lucide-vue-next';
import { iconForFieldType } from '~/utils/fieldIcons';

interface FieldDepInfo {
  total: number;
  views: Array<{ id: string; title: string; type: string; reasons: string[] }>;
  fields: Array<{ id: string; title: string; uidt: string }>;
  configurations: Array<{ id: string; title: string }>;
  automations: Array<{ id: string; title: string }>;
}

const route = useRoute();
const api = useApi();
const baseStore = useBaseStore();
const uiStore = useUiStore();
const { t } = useI18n();

const search = ref('');
const typeFilter = ref('all');
const depFilter = ref('all');
const checkedIds = ref<Set<string>>(new Set());
const drawerField = ref<FieldDto | null>(null);
const depMap = ref<Record<string, FieldDepInfo>>({});

const lockModalOpen = ref(false);
const lockTarget = ref<FieldDto | null>(null);
const savingLock = ref(false);
const lockDraft = reactive({
  locked: false,
  allowForms: false,
  allowAutomations: true,
});

const editModalOpen = ref(false);
const editTarget = ref<FieldDto | null>(null);
const editTitle = ref('');
const editDesc = ref('');
const editUnique = ref(false);
const editDisplay = ref(false);
const editFormula = ref('');
const savingField = ref(false);

const fields = computed(() => baseStore.activeTable?.fields || []);
const allFieldNames = computed(() => fields.value.map((f) => f.title));
const uniqueFieldTypes = computed(() => Array.from(new Set(fields.value.map((f) => f.uidt))));

function isFieldLocked(f: FieldDto): boolean {
  return Boolean(f.options_json?.readOnlyLock?.locked);
}

function getDepInfo(fieldId: string): FieldDepInfo {
  return depMap.value[fieldId] || { total: 0, views: [], fields: [], configurations: [], automations: [] };
}

const activeDeps = computed<FieldDepInfo>(() =>
  drawerField.value ? getDepInfo(drawerField.value.id) : { total: 0, views: [], fields: [], configurations: [], automations: [] },
);

function depSummaryText(fieldId: string): string {
  const d = getDepInfo(fieldId);
  if (d.total === 0) return '';
  const parts: string[] = [];
  if (d.views.length > 0) parts.push(`${d.views.length} ${t('manageFieldsPro.unitViews')}`);
  if (d.fields.length > 0) parts.push(`${d.fields.length} ${t('manageFieldsPro.unitFields')}`);
  if (d.configurations.length > 0) parts.push(`${d.configurations.length} ${t('manageFieldsPro.unitConfigs')}`);
  if (d.automations.length > 0) parts.push(`${d.automations.length} ${t('manageFieldsPro.unitAutomations')}`);
  return parts.slice(0, 2).join(', ');
}

const filteredFields = computed(() => {
  const q = search.value.trim().toLowerCase();
  return fields.value.filter((f) => {
    if (q && !f.title.toLowerCase().includes(q) && !(f.description || '').toLowerCase().includes(q)) {
      return false;
    }
    if (typeFilter.value !== 'all' && f.uidt !== typeFilter.value) return false;
    if (depFilter.value !== 'all') {
      const d = getDepInfo(f.id);
      if (depFilter.value === 'none' && d.total > 0) return false;
      if (depFilter.value === 'views' && d.views.length === 0) return false;
      if (depFilter.value === 'fields' && d.fields.length === 0) return false;
      if (depFilter.value === 'configurations' && d.configurations.length === 0) return false;
      if (depFilter.value === 'automations' && d.automations.length === 0) return false;
    }
    return true;
  });
});

const allFilteredChecked = computed(
  () => filteredFields.value.length > 0 && filteredFields.value.every((f) => checkedIds.value.has(f.id)),
);

const deletableCheckedCount = computed(() =>
  Array.from(checkedIds.value).filter((id) => {
    const f = fields.value.find((x) => x.id === id);
    return f && !f.is_display_value;
  }).length,
);

function toggleAllChecked() {
  if (allFilteredChecked.value) {
    checkedIds.value = new Set();
  } else {
    checkedIds.value = new Set(filteredFields.value.map((f) => f.id));
  }
}

function toggleFieldCheck(id: string) {
  const next = new Set(checkedIds.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  checkedIds.value = next;
}

function fieldTypeLabel(uidt: string): string {
  const key = `fields.types.${uidt}`;
  const translated = t(key);
  return translated === key ? uidt : translated;
}

function openDependenciesDrawer(f: FieldDto) {
  drawerField.value = f;
}

function openLockModal(f: FieldDto) {
  lockTarget.value = f;
  const cur = f.options_json?.readOnlyLock || {};
  lockDraft.locked = Boolean(cur.locked);
  lockDraft.allowForms = Boolean(cur.allowForms);
  lockDraft.allowAutomations = cur.allowAutomations !== false;
  lockModalOpen.value = true;
}

async function saveLockModal() {
  if (!lockTarget.value) return;
  const wid = String(route.params.wid || '');
  const bid = String(route.params.bid || '');
  savingLock.value = true;
  try {
    await baseStore.updateField(wid, bid, lockTarget.value.id, {
      options_json: {
        ...(lockTarget.value.options_json || {}),
        readOnlyLock: {
          locked: lockDraft.locked,
          allowForms: lockDraft.allowForms,
          allowAutomations: lockDraft.allowAutomations,
        },
      },
    });
    lockModalOpen.value = false;
    message.success(lockDraft.locked ? t('fieldLock.lockedSuccess') : t('fieldLock.unlockedSuccess'));
  } catch (err: any) {
    message.error(err?.data?.message || 'Failed to update field lock');
  } finally {
    savingLock.value = false;
  }
}

async function bulkSetLock(locked: boolean) {
  const wid = String(route.params.wid || '');
  const bid = String(route.params.bid || '');
  const ids = Array.from(checkedIds.value);
  for (const id of ids) {
    const f = fields.value.find((x) => x.id === id);
    if (!f) continue;
    await baseStore.updateField(wid, bid, f.id, {
      options_json: {
        ...(f.options_json || {}),
        readOnlyLock: {
          ...(f.options_json?.readOnlyLock || { allowForms: false, allowAutomations: true }),
          locked,
        },
      },
    });
  }
  checkedIds.value = new Set();
  message.success(locked ? t('fieldLock.lockedSuccess') : t('fieldLock.unlockedSuccess'));
}

function bulkDeleteFields() {
  const wid = String(route.params.wid || '');
  const bid = String(route.params.bid || '');
  const targets = Array.from(checkedIds.value)
    .map((id) => fields.value.find((x) => x.id === id))
    .filter((f): f is FieldDto => Boolean(f && !f.is_display_value));
  if (targets.length === 0) return;

  Modal.confirm({
    title: t('manageFieldsPro.bulkDeleteConfirm', { count: targets.length }),
    okText: t('common.delete'),
    okButtonProps: { danger: true },
    onOk: async () => {
      for (const f of targets) {
        await baseStore.deleteField(wid, bid, f.id);
      }
      checkedIds.value = new Set();
      drawerField.value = null;
      await loadDependencies();
      message.success(t('common.delete'));
    },
  });
}

async function saveInlineDescription(f: FieldDto, nextDesc: string) {
  const trimmed = nextDesc.trim();
  if ((f.description || '') === trimmed) return;
  const wid = String(route.params.wid || '');
  const bid = String(route.params.bid || '');
  try {
    await baseStore.updateField(wid, bid, f.id, { description: trimmed });
  } catch {
    // ignore
  }
}

function openEditModal(f: FieldDto) {
  editTarget.value = f;
  editTitle.value = f.title;
  editDesc.value = f.description || '';
  editUnique.value = Boolean(f.is_unique);
  editDisplay.value = Boolean(f.is_display_value);
  editFormula.value = f.options_json?.formula || '';
  editModalOpen.value = true;
}

async function saveEditModal() {
  if (!editTarget.value) return;
  const wid = String(route.params.wid || '');
  const bid = String(route.params.bid || '');
  savingField.value = true;
  try {
    const patch: any = {
      title: editTitle.value.trim(),
      description: editDesc.value,
      is_unique: editUnique.value,
      is_display_value: editDisplay.value,
    };
    if (editTarget.value.uidt === UITypes.Formula) {
      patch.options_json = { ...(editTarget.value.options_json || {}), formula: editFormula.value };
    }
    await baseStore.updateField(wid, bid, editTarget.value.id, patch);
    editModalOpen.value = false;
    await loadDependencies();
    message.success(t('common.save'));
  } catch (err: any) {
    message.error(err?.data?.message || 'Failed to update field');
  } finally {
    savingField.value = false;
  }
}

function confirmDeleteField(f: FieldDto) {
  if (f.is_display_value) return;
  const wid = String(route.params.wid || '');
  const bid = String(route.params.bid || '');
  Modal.confirm({
    title: `${t('manageFieldsPro.actionDeleteField')} "${f.title}"?`,
    okText: t('common.delete'),
    okButtonProps: { danger: true },
    onOk: async () => {
      await baseStore.deleteField(wid, bid, f.id);
      if (drawerField.value?.id === f.id) drawerField.value = null;
      await loadDependencies();
      message.success(t('common.delete'));
    },
  });
}

async function loadDependencies() {
  const tid = baseStore.activeTable?.id;
  if (!tid) return;
  try {
    depMap.value = await api.get<Record<string, FieldDepInfo>>(`/api/v1/tables/${tid}/fields/dependencies`);
  } catch {
    depMap.value = {};
  }
}

watch(() => baseStore.activeTable?.id, loadDependencies, { immediate: true });
</script>
