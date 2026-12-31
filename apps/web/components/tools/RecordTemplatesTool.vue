<template>
  <div class="h-full flex flex-col p-5 overflow-y-auto space-y-4" data-testid="record-templates-root">
    <!-- Header -->
    <div class="flex items-center justify-between gap-3">
      <div>
        <h3 class="text-[15px] font-semibold m-0">{{ $t('templatesPro.title') }}</h3>
        <p class="text-[12px] opacity-65 m-0 mt-0.5">
          {{ $t('templatesPro.subtitle') }}
        </p>
      </div>
      <a-button
        type="primary"
        size="small"
        data-testid="tpl-create-btn"
        @click="openCreateModal"
      >
        + {{ $t('templatesPro.createNew') }}
      </a-button>
    </div>

    <!-- Empty State with Illustration -->
    <div
      v-if="templates.length === 0"
      class="flex-1 flex flex-col items-center justify-center py-12 px-6 text-center rounded-xl border border-dashed"
      :style="{ borderColor: 'var(--nc-border-default)', backgroundColor: 'var(--nc-bg-subtler)' }"
    >
      <div
        class="w-12 h-12 rounded-xl flex items-center justify-center mb-3"
        style="background: rgba(22, 110, 225, 0.1); color: #166ee1"
      >
        <FileText class="w-6 h-6" />
      </div>
      <div class="text-[14px] font-semibold mb-1">{{ $t('templatesPro.emptyTitle') }}</div>
      <div class="text-[12px] opacity-65 max-w-sm mb-4">{{ $t('templatesPro.emptyDesc') }}</div>
      <a-button type="primary" size="small" @click="openCreateModal">
        + {{ $t('templatesPro.createNew') }}
      </a-button>
    </div>

    <!-- Templates List -->
    <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-3">
      <div
        v-for="tpl in templates"
        :key="tpl.id"
        class="p-3.5 rounded-xl border space-y-2.5 transition-shadow hover:shadow-sm"
        :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-elevated)' }"
        :data-testid="`tpl-card-${tpl.id}`"
      >
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="text-[13.5px] font-semibold truncate">{{ tpl.title }}</div>
            <div v-if="tpl.description" class="text-[11.5px] opacity-65 truncate">
              {{ tpl.description }}
            </div>
          </div>

          <div class="flex items-center gap-1 shrink-0">
            <a-button size="small" type="primary" ghost @click="createRecordFromTpl(tpl)">
              {{ $t('templatesPro.createRecordFromTpl') }}
            </a-button>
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
                  <a-menu-item key="edit" @click="openEditModal(tpl)">
                    {{ $t('templatesPro.editTemplate') }}
                  </a-menu-item>
                  <a-menu-item key="create" @click="createRecordFromTpl(tpl)">
                    {{ $t('templatesPro.createRecordFromTpl') }}
                  </a-menu-item>
                  <a-menu-item key="duplicate" @click="duplicateTpl(tpl)">
                    {{ $t('templatesPro.duplicateTemplate') }}
                  </a-menu-item>
                  <a-menu-divider />
                  <a-menu-item key="delete" danger @click="deleteTpl(tpl.id)">
                    {{ $t('common.delete') }}
                  </a-menu-item>
                </a-menu>
              </template>
            </a-dropdown>
          </div>
        </div>

        <div class="flex flex-wrap gap-1.5">
          <span
            v-for="(val, key) in tpl.values_json || {}"
            :key="key"
            class="px-2 py-0.5 rounded-md text-[11px] border"
            :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-muted)' }"
          >
            <strong>{{ key }}:</strong>
            {{ formatPreviewVal(val) }}
          </span>
        </div>
      </div>
    </div>

    <!-- Create / Edit Template Modal -->
    <a-modal
      v-model:open="modalOpen"
      :title="editingId ? $t('templatesPro.editTemplate') : $t('templatesPro.createNew')"
      :confirm-loading="saving"
      :ok-text="$t('common.save')"
      :cancel-text="$t('common.cancel')"
      width="560px"
      centered
      @ok="saveTpl"
    >
      <div class="space-y-3 py-2 max-h-[65vh] overflow-y-auto text-xs pr-1">
        <div>
          <label class="block font-medium mb-1">{{ $t('templatesPro.templateName') }} <span class="text-red-500">*</span></label>
          <a-input
            v-model:value="draftTitle"
            :placeholder="$t('templatesPro.templateNamePlaceholder')"
            data-testid="tpl-name-input"
          />
        </div>
        <div>
          <label class="block font-medium mb-1">{{ $t('fields.description') }}</label>
          <a-input v-model:value="draftDesc" :placeholder="$t('templatesPro.descPlaceholder')" />
        </div>

        <div class="border-t pt-3 space-y-2.5" :style="{ borderColor: 'var(--nc-border-subtle)' }">
          <div class="font-semibold text-[12.5px]">{{ $t('phase3.governance.defaultFieldValues') }}</div>

          <div v-for="f in editableFields" :key="f.id" class="space-y-1">
            <div class="flex items-center justify-between">
              <label class="font-medium opacity-80">{{ f.title }}</label>
              <button
                v-if="f.uidt === UITypes.Date || f.uidt === UITypes.DateTime"
                type="button"
                class="text-[11px] font-medium border-0 bg-transparent cursor-pointer hover:underline"
                :style="{ color: draftValues[f.title] === '$TODAY' ? '#047857' : '#166ee1' }"
                @click="draftValues[f.title] = draftValues[f.title] === '$TODAY' ? '' : '$TODAY'"
              >
                {{
                  draftValues[f.title] === '$TODAY'
                    ? `✓ ${$t('templatesPro.usingCurrentDate')}`
                    : $t('templatesPro.useCurrentDate')
                }}
              </button>
            </div>

            <!-- SingleSelect -->
            <a-select
              v-if="f.uidt === UITypes.SingleSelect"
              v-model:value="draftValues[f.title]"
              size="small"
              class="w-full"
              allow-clear
              :data-testid="`tpl-field-${f.title}`"
            >
              <a-select-option
                v-for="opt in f.options_json?.options || []"
                :key="opt.id || opt.title"
                :value="opt.title"
              >
                {{ opt.title }}
              </a-select-option>
            </a-select>

            <!-- MultiSelect -->
            <a-select
              v-else-if="f.uidt === UITypes.MultiSelect"
              v-model:value="draftValues[f.title]"
              mode="multiple"
              size="small"
              class="w-full"
              allow-clear
            >
              <a-select-option
                v-for="opt in f.options_json?.options || []"
                :key="opt.id || opt.title"
                :value="opt.title"
              >
                {{ opt.title }}
              </a-select-option>
            </a-select>

            <!-- Checkbox -->
            <a-switch
              v-else-if="f.uidt === UITypes.Checkbox"
              v-model:checked="draftValues[f.title]"
              size="small"
            />

            <!-- Number / Currency / Decimal -->
            <a-input-number
              v-else-if="[UITypes.Number, UITypes.Currency, UITypes.Decimal, UITypes.Percent, UITypes.Duration].includes(f.uidt)"
              v-model:value="draftValues[f.title]"
              size="small"
              class="w-full"
            />

            <!-- Date -->
            <a-input
              v-else-if="f.uidt === UITypes.Date || f.uidt === UITypes.DateTime"
              v-model:value="draftValues[f.title]"
              size="small"
              :disabled="draftValues[f.title] === '$TODAY'"
              placeholder="YYYY-MM-DD"
            />

            <!-- LongText -->
            <a-textarea
              v-else-if="f.uidt === UITypes.LongText"
              v-model:value="draftValues[f.title]"
              :rows="2"
              size="small"
            />

            <!-- Default text -->
            <a-input
              v-else
              v-model:value="draftValues[f.title]"
              size="small"
              :data-testid="`tpl-field-${f.title}`"
            />
          </div>
        </div>
      </div>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { UITypes, type RecordTemplateDto } from '@nc/shared';
import { message } from 'ant-design-vue';
import { FileText, MoreHorizontal } from 'lucide-vue-next';

const api = useApi();
const baseStore = useBaseStore();
const viewStore = useViewStore();
const route = useRoute();
const { t } = useI18n();

const templates = ref<RecordTemplateDto[]>([]);
const modalOpen = ref(false);
const editingId = ref<string | null>(null);
const saving = ref(false);
const draftTitle = ref('');
const draftDesc = ref('');
const draftValues = reactive<Record<string, any>>({});

const editableFields = computed(() =>
  (baseStore.activeTable?.fields || []).filter(
    (f) => !f.is_computed && !f.is_system && f.uidt !== UITypes.Attachment && f.uidt !== UITypes.LinkToAnotherRecord,
  ),
);

function formatPreviewVal(val: any): string {
  if (val === '$TODAY') return t('templatesPro.useCurrentDate');
  if (Array.isArray(val)) return val.join(', ');
  if (typeof val === 'boolean') return val ? '✓' : '✗';
  return String(val);
}

async function load() {
  const tid = baseStore.activeTable?.id;
  if (!tid) return;
  templates.value = await api.request<RecordTemplateDto[]>(`/api/v1/tables/${tid}/templates`);
  baseStore.recordTemplates = templates.value;
}

function resetDraft() {
  editingId.value = null;
  draftTitle.value = '';
  draftDesc.value = '';
  Object.keys(draftValues).forEach((k) => delete draftValues[k]);
}

function openCreateModal() {
  resetDraft();
  modalOpen.value = true;
}

function openEditModal(tpl: RecordTemplateDto) {
  resetDraft();
  editingId.value = tpl.id;
  draftTitle.value = tpl.title;
  draftDesc.value = tpl.description || '';
  for (const [k, v] of Object.entries(tpl.values_json || {})) {
    draftValues[k] = Array.isArray(v) ? [...v] : v;
  }
  modalOpen.value = true;
}

async function saveTpl() {
  const tid = baseStore.activeTable?.id;
  if (!tid || !draftTitle.value.trim()) return;
  saving.value = true;
  try {
    const cleanValues: Record<string, any> = {};
    for (const [k, v] of Object.entries(draftValues)) {
      if (v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && v.length === 0)) {
        cleanValues[k] = v;
      }
    }
    if (editingId.value) {
      await api.request(`/api/v1/templates/${editingId.value}`, {
        method: 'PATCH',
        body: {
          title: draftTitle.value.trim(),
          description: draftDesc.value.trim() || null,
          values_json: cleanValues,
        },
      });
      message.success(t('templatesPro.updatedSuccess'));
    } else {
      await api.request(`/api/v1/tables/${tid}/templates`, {
        method: 'POST',
        body: {
          title: draftTitle.value.trim(),
          description: draftDesc.value.trim() || undefined,
          values_json: cleanValues,
        },
      });
      message.success(t('templatesPro.createdSuccess'));
    }
    modalOpen.value = false;
    await load();
  } catch (err: any) {
    message.error(err?.data?.message || t('pass2.saveFailed'));
  } finally {
    saving.value = false;
  }
}

async function duplicateTpl(tpl: RecordTemplateDto) {
  const tid = baseStore.activeTable?.id;
  if (!tid) return;
  await api.request(`/api/v1/tables/${tid}/templates`, {
    method: 'POST',
    body: {
      title: `${tpl.title} (Copy)`,
      description: tpl.description || undefined,
      values_json: tpl.values_json || {},
    },
  });
  await load();
  message.success(t('templatesPro.createdSuccess'));
}

async function createRecordFromTpl(tpl: RecordTemplateDto) {
  const tid = baseStore.activeTable?.id;
  const bid = String(route.params.bid || '');
  if (!tid) return;
  try {
    const res: any = await api.request(`/api/v1/tables/${tid}/templates/${tpl.id}/apply`, {
      method: 'POST',
      body: {},
    });
    if (bid && baseStore.activeViewId) {
      await viewStore.fetchViewRecords(bid, tid, baseStore.activeViewId);
    }
    if (Array.isArray(res?.skippedLockedFields) && res.skippedLockedFields.length > 0) {
      message.warning(
        t('pass2.templateSkippedLocked', { fields: res.skippedLockedFields.join(', ') }),
      );
    } else {
      message.success(t('templatesPro.appliedNewRecord', { title: tpl.title }));
    }
  } catch (err: any) {
    message.error(err?.data?.message || t('pass2.templateApplyFailed'));
  }
}

async function deleteTpl(id: string) {
  await api.request(`/api/v1/templates/${id}`, { method: 'DELETE' });
  await load();
  message.success(t('common.delete'));
}

watch(() => baseStore.activeTable?.id, load, { immediate: true });
</script>
