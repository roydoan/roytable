<template>
  <aside
    class="rt-interface-inspector w-[312px] shrink-0 border-l flex flex-col overflow-hidden text-[12.5px]"
    :style="{
      backgroundColor: 'var(--nc-bg-elevated)',
      borderColor: 'var(--nc-grid-line)',
      color: 'var(--nc-text-primary)',
    }"
  >
    <!-- MODE B: Field Element Inspector (Nhóm > Trường) -->
    <template v-if="isFieldInspectorMode && selectedFieldObj && selectedDetailCfg">
      <header
        class="h-[44px] px-4 border-b flex items-center justify-between gap-2 shrink-0"
        :style="{ borderColor: 'var(--nc-border-subtle)' }"
      >
        <div class="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            class="rt-inspector-back-btn w-6 h-6 rounded-[4px] border-0 bg-transparent hover:bg-[var(--nc-hover-bg)] flex items-center justify-center cursor-pointer shrink-0"
            :style="{ color: 'var(--nc-text-secondary)' }"
            :title="$t('interfaces.recordReview.backToRecordList')"
            @click="$emit('back-to-list')"
          >
            <ArrowLeft class="w-3.5 h-3.5" />
          </button>
          <span class="font-semibold text-[13.5px] truncate">
            {{ $t('interfaces.recordReview.groupFieldHeader') }}
          </span>
        </div>
      </header>

      <div class="flex-1 overflow-y-auto p-4 space-y-4">
        <button
          type="button"
          class="border-0 bg-transparent p-0 text-[12px] text-[#166EE1] hover:underline cursor-pointer flex items-center gap-1"
          @click="$emit('back-to-list')"
        >
          ← {{ $t('interfaces.recordReview.backToRecordList') }}
        </button>

        <!-- Display Label Override -->
        <div>
          <label class="block opacity-70 mb-1">
            {{ $t('interfaces.recordReview.displayLabel') }}
          </label>
          <a-input
            :value="selectedDetailCfg.label ?? selectedFieldObj.title"
            size="small"
            @update:value="(v: string) => updateFieldCfg({ label: v })"
          />
        </div>

        <!-- Data: Source Field -->
        <div class="space-y-2 pt-3 border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }">
          <div class="font-semibold opacity-70">{{ $t('interfaces.recordReview.dataSection') }}</div>
          <div>
            <label class="block opacity-70 mb-1">
              {{ $t('interfaces.recordReview.sourceField') }}
            </label>
            <a-select
              :value="selectedFieldObj.id"
              size="small"
              style="width: 100%"
              @change="(nextId: any) => $emit('replace-detail-field', selectedFieldObj!.id, String(nextId))"
            >
              <a-select-option v-for="f in fields" :key="f.id" :value="f.id">
                {{ f.title }}
              </a-select-option>
            </a-select>
          </div>
        </div>

        <!-- Appearance: Size + Helper Text -->
        <div class="space-y-2.5 pt-3 border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }">
          <div class="font-semibold opacity-70">
            {{ $t('interfaces.recordReview.appearanceSection') }}
          </div>

          <div>
            <label class="block opacity-70 mb-1">
              {{ $t('interfaces.recordReview.sizeLabel') }}
            </label>
            <a-segmented
              :value="selectedDetailCfg.size || 'small'"
              size="small"
              block
              :options="[
                { label: $t('interfaces.recordReview.sizeSmall'), value: 'small' },
                { label: $t('interfaces.recordReview.sizeLarge'), value: 'large' },
              ]"
              @change="(v: any) => updateFieldCfg({ size: v === 'large' ? 'large' : 'small' })"
            />
          </div>

          <div class="flex items-center justify-between">
            <span>{{ $t('interfaces.recordReview.helperTextLabel') }}</span>
            <a-switch
              :checked="Boolean(selectedDetailCfg.showHelperText)"
              size="small"
              @change="(v: any) => updateFieldCfg({ showHelperText: Boolean(v) })"
            />
          </div>

          <a-input
            v-if="selectedDetailCfg.showHelperText"
            :value="selectedDetailCfg.helperText || ''"
            size="small"
            :placeholder="$t('interfaces.recordReview.helperTextPlaceholder')"
            @update:value="(v: string) => updateFieldCfg({ helperText: v })"
          />
        </div>

        <!-- User Actions: Allow Inline Editing -->
        <div class="space-y-2 pt-3 border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }">
          <div class="font-semibold opacity-70">{{ $t('studio5.userActions') }}</div>
          <div class="flex items-center justify-between">
            <span>{{ $t('interfaces.recordReview.allowInlineEdit') }}</span>
            <a-switch
              :checked="Boolean(selectedDetailCfg.allowInlineEdit)"
              size="small"
              @change="(v: any) => updateFieldCfg({ allowInlineEdit: Boolean(v) })"
            />
          </div>
        </div>

        <!-- Rules: Visibility + Remove Field -->
        <div class="space-y-2.5 pt-3 border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }">
          <div class="font-semibold opacity-70">
            {{ $t('interfaces.recordReview.rulesSection') }}
          </div>
          <div class="flex items-center justify-between">
            <span>{{ $t('interfaces.recordReview.visibilityLabel') }}</span>
            <a-switch
              :checked="selectedDetailCfg.visible !== false"
              size="small"
              @change="(v: any) => updateFieldCfg({ visible: Boolean(v) })"
            />
          </div>

          <a-button
            size="small"
            danger
            block
            class="mt-2"
            @click="$emit('remove-detail-field', selectedFieldObj.id)"
          >
            {{ $t('interfaces.recordReview.removeField') }}
          </a-button>
        </div>
      </div>
    </template>

    <!-- MODE A: Page / Record List Inspector -->
    <template v-else>
      <header
        class="h-[44px] px-4 border-b flex items-center justify-between shrink-0"
        :style="{ borderColor: 'var(--nc-border-subtle)' }"
      >
        <span class="font-semibold text-[13.5px]">
          {{
            isRecordReview
              ? $t('interfaces.recordReview.recordListTitle')
              : $t('phase6.apps.pageInspector')
          }}
        </span>
        <div class="flex items-center gap-1">
          <a-button
            size="small"
            type="text"
            :title="$t('interfaces.duplicate')"
            @click="$emit('duplicate-page')"
          >
            <Copy class="w-3.5 h-3.5" />
          </a-button>
          <a-button
            size="small"
            type="text"
            danger
            :title="$t('interfaces.delete')"
            @click="$emit('delete-page')"
          >
            <Trash2 class="w-3.5 h-3.5" />
          </a-button>
        </div>
      </header>

      <div class="flex-1 overflow-y-auto p-4 space-y-3.5">
        <div>
          <label class="block opacity-70 mb-1">{{ $t('studio5.pageTitle') }}</label>
          <a-input v-model:value="activePage.title" size="small" @blur="$emit('save-page')" />
        </div>

        <div>
          <label class="block opacity-70 mb-1">{{ $t('interfaces.layoutLabel') }}</label>
          <a-select
            v-model:value="activePage.layout"
            size="small"
            style="width: 100%"
            @change="$emit('save-page')"
          >
            <a-select-option v-for="l in CLASSIC_APP_LAYOUTS" :key="l.key" :value="l.key">
              {{ layoutLabel(l.key) }}
            </a-select-option>
          </a-select>
        </div>

        <!-- Data Section -->
        <div class="space-y-2.5 pt-2 border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }">
          <div class="font-semibold opacity-70">{{ $t('interfaces.recordReview.dataSection') }}</div>

          <div>
            <label class="block opacity-70 mb-1">{{ $t('studio5.sourceTable') }}</label>
            <a-select
              v-model:value="activePage.source_table_id"
              size="small"
              style="width: 100%"
              allow-clear
              @change="$emit('save-page')"
            >
              <a-select-option v-for="tbl in tables" :key="tbl.id" :value="tbl.id">
                {{ tbl.title }}
              </a-select-option>
            </a-select>
          </div>

          <!-- Filter by (Lọc theo) -->
          <div v-if="fields.length > 0">
            <label class="block opacity-70 mb-1">{{ $t('interfaces.recordReview.filterBy') }}</label>
            <a-popover trigger="click" placement="leftTop">
              <template #content>
                <div class="w-[300px] space-y-2.5 text-[12px]">
                  <div class="flex items-center justify-between">
                    <span class="font-semibold">{{ $t('interfaces.recordReview.filterBy') }}</span>
                    <button
                      v-if="pageFilters.length > 0"
                      type="button"
                      class="border-0 bg-transparent p-0 text-[11.5px] text-[#166EE1] cursor-pointer hover:underline"
                      @click="updateFilters([])"
                    >
                      {{ $t('interfaces.layoutPicker.clearFilter') }}
                    </button>
                  </div>

                  <div
                    v-for="(cond, idx) in pageFilters"
                    :key="idx"
                    class="p-2 rounded-[6px] border space-y-1.5"
                    :style="{ borderColor: 'var(--nc-border-subtle)' }"
                  >
                    <div class="flex items-center gap-1.5">
                      <a-select
                        :value="cond.field"
                        size="small"
                        style="flex: 1"
                        @change="(v: any) => updateFilterAt(idx, { field: String(v) })"
                      >
                        <a-select-option v-for="f in fields" :key="f.id" :value="f.title">
                          {{ f.title }}
                        </a-select-option>
                      </a-select>
                      <button
                        type="button"
                        class="w-6 h-6 rounded border-0 bg-transparent hover:bg-[var(--nc-hover-bg)] cursor-pointer text-red-500"
                        @click="removeFilterAt(idx)"
                      >
                        ×
                      </button>
                    </div>
                    <div class="grid grid-cols-2 gap-1.5">
                      <a-select
                        :value="cond.op"
                        size="small"
                        @change="(v: any) => updateFilterAt(idx, { op: String(v) })"
                      >
                        <a-select-option value="eq">{{ $t('interfaces.layoutPicker.filterOperatorEquals') }}</a-select-option>
                        <a-select-option value="neq">{{ $t('interfaces.layoutPicker.filterOperatorNotEquals') }}</a-select-option>
                        <a-select-option value="contains">{{ $t('interfaces.layoutPicker.filterOperatorContains') }}</a-select-option>
                        <a-select-option value="notEmpty">{{ $t('interfaces.layoutPicker.filterOperatorNotEmpty') }}</a-select-option>
                        <a-select-option value="empty">{{ $t('interfaces.layoutPicker.filterOperatorEmpty') }}</a-select-option>
                      </a-select>
                      <a-input
                        v-if="cond.op !== 'empty' && cond.op !== 'notEmpty'"
                        :value="cond.value"
                        size="small"
                        :placeholder="$t('interfaces.layoutPicker.filterValuePlaceholder')"
                        @update:value="(v: string) => updateFilterAt(idx, { value: v })"
                      />
                    </div>
                  </div>

                  <a-button size="small" block @click="addFilterCondition">
                    {{ $t('interfaces.layoutPicker.addFilterCondition') }}
                  </a-button>
                </div>
              </template>
              <button
                type="button"
                class="rt-inspector-filter-btn w-full h-[26px] px-2.5 rounded-[5px] border flex items-center justify-between text-[12px] cursor-pointer hover:border-[#166EE1] transition-colors"
                :style="{
                  backgroundColor: 'var(--nc-bg-elevated)',
                  borderColor: pageFilters.length > 0 ? '#166EE1' : 'var(--nc-border-subtle)',
                  color: pageFilters.length > 0 ? '#166EE1' : 'var(--nc-text-secondary)',
                }"
              >
                <span>
                  {{
                    pageFilters.length > 0
                      ? $t('interfaces.layoutPicker.activeFiltersCount', { count: pageFilters.length })
                      : $t('interfaces.recordReview.none')
                  }}
                </span>
                <span class="opacity-60">▾</span>
              </button>
            </a-popover>
          </div>

          <!-- Sort by (Sắp xếp theo) -->
          <div v-if="fields.length > 0">
            <label class="block opacity-70 mb-1">{{ $t('interfaces.recordReview.sortBy') }}</label>
            <a-select
              :value="activePage.config_json.sortByFieldId || undefined"
              size="small"
              style="width: 100%"
              allow-clear
              :placeholder="$t('interfaces.recordReview.none')"
              @change="(v: any) => updatePageConfig({ sortByFieldId: v ? String(v) : null })"
            >
              <a-select-option v-for="f in fields" :key="f.id" :value="f.id">
                {{ f.title }}
              </a-select-option>
            </a-select>
          </div>

          <!-- Group by (Nhóm theo) -->
          <div v-if="fields.length > 0">
            <label class="block opacity-70 mb-1">{{ $t('interfaces.recordReview.groupBy') }}</label>
            <a-select
              :value="activePage.config_json.groupByField || undefined"
              size="small"
              class="rt-inspector-groupby-select"
              style="width: 100%"
              allow-clear
              :placeholder="$t('interfaces.recordReview.none')"
              @change="(v: any) => updatePageConfig({ groupByField: v ? String(v) : null })"
            >
              <a-select-option v-for="f in fields" :key="f.id" :value="f.title">
                {{ f.title }}
              </a-select-option>
            </a-select>
          </div>
        </div>

        <!-- List Item Section (Shown for Record Review) -->
        <div
          v-if="isRecordReview"
          class="space-y-2.5 pt-2 border-t"
          :style="{ borderColor: 'var(--nc-border-subtle)' }"
        >
          <div class="font-semibold opacity-70">
            {{ $t('interfaces.recordReview.listItemSection') }}
          </div>

          <div>
            <label class="block opacity-70 mb-1">
              {{ $t('interfaces.recordReview.titleField') }}
            </label>
            <a-select
              :value="activePage.config_json.listTitleFieldId || defaultTitleFieldId"
              size="small"
              style="width: 100%"
              @change="(v: any) => updatePageConfig({ listTitleFieldId: String(v) })"
            >
              <a-select-option v-for="f in fields" :key="f.id" :value="f.id">
                {{ f.title }}
              </a-select-option>
            </a-select>
          </div>

          <div>
            <label class="block opacity-70 mb-1">
              {{ $t('interfaces.recordReview.field1') }}
            </label>
            <a-select
              :value="activePage.config_json.listField1Id || defaultField1Id || '__none__'"
              size="small"
              style="width: 100%"
              @change="(v: any) => updatePageConfig({ listField1Id: String(v) })"
            >
              <a-select-option value="__none__">{{ $t('interfaces.recordReview.none') }}</a-select-option>
              <a-select-option v-for="f in fields" :key="f.id" :value="f.id">
                {{ f.title }}
              </a-select-option>
            </a-select>
          </div>

          <div>
            <label class="block opacity-70 mb-1">
              {{ $t('interfaces.recordReview.field2') }}
            </label>
            <a-select
              :value="activePage.config_json.listField2Id || '__none__'"
              size="small"
              style="width: 100%"
              @change="(v: any) => updatePageConfig({ listField2Id: String(v) })"
            >
              <a-select-option value="__none__">{{ $t('interfaces.recordReview.none') }}</a-select-option>
              <a-select-option v-for="f in fields" :key="f.id" :value="f.id">
                {{ f.title }}
              </a-select-option>
            </a-select>
          </div>
        </div>

        <!-- User Filters -->
        <div class="pt-2 border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }">
          <label class="block opacity-70 mb-1">{{ $t('studio5.userFilters') }}</label>
          <a-segmented
            v-model:value="activePage.config_json.userFilters"
            size="small"
            block
            :options="[
              { label: $t('studio5.filterNone'), value: 'none' },
              { label: $t('studio5.filterTabs'), value: 'tabs' },
              { label: $t('studio5.filterDropdown'), value: 'dropdown' },
            ]"
            @change="$emit('save-page')"
          />
        </div>

        <!-- User Actions -->
        <div class="space-y-2 pt-2 border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }">
          <div class="font-semibold opacity-70">{{ $t('studio5.userActions') }}</div>
          <div class="flex items-center justify-between">
            <span>{{ $t('studio5.actionSort') }}</span>
            <a-switch
              v-model:checked="activePage.config_json.allowSort"
              size="small"
              @change="$emit('save-page')"
            />
          </div>
          <div class="flex items-center justify-between">
            <span>{{ $t('studio5.actionSearch') }}</span>
            <a-switch
              v-model:checked="activePage.config_json.allowSearch"
              size="small"
              @change="$emit('save-page')"
            />
          </div>
          <div class="flex items-center justify-between">
            <span>{{ $t('studio5.actionFilter') }}</span>
            <a-switch
              v-model:checked="activePage.config_json.allowFilter"
              size="small"
              @change="$emit('save-page')"
            />
          </div>
          <div class="flex items-center justify-between">
            <span>{{ $t('studio5.actionAddForm') }}</span>
            <a-switch
              v-model:checked="activePage.config_json.allowAddForm"
              size="small"
              @change="$emit('save-page')"
            />
          </div>
        </div>

        <!-- Advanced -->
        <div class="space-y-2 pt-2 border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }">
          <div class="font-semibold opacity-70">{{ $t('studio5.advanced') }}</div>
          <div class="flex items-center justify-between">
            <span>{{ $t('studio5.allowPrint') }}</span>
            <a-switch
              v-model:checked="activePage.config_json.allowPrint"
              size="small"
              @change="$emit('save-page')"
            />
          </div>
          <div class="flex items-center justify-between">
            <span>{{ $t('studio5.allowCsvExport') }}</span>
            <a-switch
              v-model:checked="activePage.config_json.allowCsvExport"
              size="small"
              @change="$emit('save-page')"
            />
          </div>
          <div class="flex items-center justify-between">
            <span>{{ $t('studio5.allowCsvImport') }}</span>
            <a-switch
              v-model:checked="activePage.config_json.allowCsvImport"
              size="small"
              @change="$emit('save-page')"
            />
          </div>
        </div>
      </div>
    </template>
  </aside>
</template>

<script setup lang="ts">
import { ArrowLeft, Copy, Trash2 } from 'lucide-vue-next';
import {
  CLASSIC_APP_LAYOUTS,
  UITypes,
  type ClassicAppPageDto,
  type FieldDto,
} from '@nc/shared';
import type { DetailFieldConfig } from '~/components/interfaces/InterfaceRecordReview.vue';

const { t } = useI18n();

const props = defineProps<{
  activePage: ClassicAppPageDto;
  tables: Array<{ id: string; title: string }>;
  fields: FieldDto[];
  selectedRegion: 'list' | 'field';
  selectedFieldId: string | null;
}>();

const emit = defineEmits<{
  'save-page': [];
  'duplicate-page': [];
  'delete-page': [];
  'back-to-list': [];
  'update-detail-field': [fieldId: string, patch: Partial<DetailFieldConfig>];
  'replace-detail-field': [oldFieldId: string, newFieldId: string];
  'remove-detail-field': [fieldId: string];
  'update-page-config': [patch: Record<string, any>];
}>();

const isRecordReview = computed(
  () => props.activePage.layout === 'record_review' || props.activePage.layout === 'record_detail',
);

const isFieldInspectorMode = computed(
  () => isRecordReview.value && props.selectedRegion === 'field' && Boolean(props.selectedFieldId),
);

const defaultTitleFieldId = computed(
  () => props.fields.find((f) => f.is_display_value)?.id || props.fields[0]?.id || '',
);

const defaultField1Id = computed(
  () => props.fields.find((f) => f.uidt === UITypes.SingleSelect)?.id || '',
);

const selectedFieldObj = computed(() =>
  props.selectedFieldId ? props.fields.find((f) => f.id === props.selectedFieldId) || null : null,
);

const selectedDetailCfg = computed<DetailFieldConfig | null>(() => {
  if (!props.selectedFieldId) return null;
  const saved = props.activePage.config_json?.detailFields as DetailFieldConfig[] | undefined;
  const found = saved?.find((d) => d.fieldId === props.selectedFieldId);
  if (found) return found;
  return {
    fieldId: props.selectedFieldId,
    size: 'small',
    showHelperText: false,
    helperText: '',
    allowInlineEdit: false,
    visible: true,
  };
});

function layoutLabel(key: string): string {
  const k = `interfaces.layouts.${key}`;
  const translated = t(k);
  return translated === k ? key : translated;
}

function updateFieldCfg(patch: Partial<DetailFieldConfig>) {
  if (!props.selectedFieldId) return;
  emit('update-detail-field', props.selectedFieldId, patch);
}

const pageFilters = computed<Array<{ field: string; op: string; value: string }>>(() => {
  const arr = props.activePage.config_json?.filters;
  return Array.isArray(arr) ? arr : [];
});

function updateFilters(next: Array<{ field: string; op: string; value: string }>) {
  emit('update-page-config', { filters: next });
}

function addFilterCondition() {
  const defaultField =
    props.fields.find((f) => f.uidt === UITypes.SingleSelect)?.title || props.fields[0]?.title || '';
  updateFilters([...pageFilters.value, { field: defaultField, op: 'eq', value: '' }]);
}

function updateFilterAt(idx: number, patch: Partial<{ field: string; op: string; value: string }>) {
  const next = pageFilters.value.map((item, i) => (i === idx ? { ...item, ...patch } : item));
  updateFilters(next);
}

function removeFilterAt(idx: number) {
  updateFilters(pageFilters.value.filter((_, i) => i !== idx));
}

function updatePageConfig(patch: Record<string, any>) {
  emit('update-page-config', patch);
}
</script>
