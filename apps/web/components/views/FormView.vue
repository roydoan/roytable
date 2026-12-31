<template>
  <div class="nc-form-view flex-1 min-h-0 flex flex-col overflow-hidden">
    <!-- Form Builder Header Bar (44px) -->
    <div
      class="px-4 min-h-[44px] py-1.5 border-b flex items-center justify-between gap-2 shrink-0"
      :style="{
        backgroundColor: 'var(--nc-bg-elevated)',
        borderColor: 'var(--nc-grid-line)',
      }"
    >
      <div class="flex items-center gap-2">
        <a-segmented
          v-model:value="builderMode"
          size="small"
          :options="[
            { label: $t('phase3.form.builder'), value: 'edit' },
            { label: $t('phase3.form.preview'), value: 'preview' },
          ]"
        />
        <a-segmented
          v-model:value="formMeta.mode"
          size="small"
          :options="[
            { label: $t('phase3.form.standardMode'), value: 'standard' },
            { label: $t('phase3.form.surveyMode'), value: 'survey' },
          ]"
        />
        <a-segmented
          v-if="formMeta.mode !== 'survey'"
          v-model:value="formMeta.columns"
          size="small"
          :options="[
            { label: '1 Col', value: 1 },
            { label: '2 Cols', value: 2 },
          ]"
        />
      </div>

      <div class="flex items-center gap-1.5">
        <a-button size="small" @click="copyPrefillUrl">
          {{ $t('phase3.form.copyPrefillUrl') }}
        </a-button>
        <a-button size="small" @click="uiStore.shareModalOpen = true">
          {{ $t('shell.topbar.share') }}
        </a-button>
        <a-button size="small" type="primary" :loading="savingMeta" @click="saveFormMeta">
          {{ $t('common.save') }}
        </a-button>
      </div>
    </div>

    <!-- 3-Column Form Builder Workspace -->
    <div class="flex-1 min-h-0 flex overflow-hidden">
      <!-- Left Settings Panel (only in Builder mode) -->
      <aside
        v-if="builderMode === 'edit'"
        class="w-[300px] shrink-0 border-r p-3 overflow-y-auto space-y-4 text-xs"
        :style="{
          backgroundColor: 'var(--nc-bg-elevated)',
          borderColor: 'var(--nc-grid-line)',
        }"
      >
        <div class="space-y-2">
          <div class="font-semibold text-[12.5px]">{{ $t('phase3.form.branding') }}</div>
          <div>
            <label class="block opacity-70 mb-0.5">{{ $t('phase3.form.heading') }}</label>
            <a-input v-model:value="formMeta.heading" size="small" />
          </div>
          <div>
            <label class="block opacity-70 mb-0.5">{{ $t('phase3.form.subheading') }}</label>
            <a-input v-model:value="formMeta.subheading" size="small" />
          </div>
          <div>
            <div class="flex items-center justify-between mb-0.5">
              <label class="opacity-70">{{ $t('phase3.form.logoUrl') }}</label>
              <label class="text-[11px] font-medium text-[#166ee1] hover:underline cursor-pointer">
                {{ $t('formsPro.uploadLocal') }}
                <input type="file" accept="image/*" class="hidden" @change="(e) => uploadBrandingImage(e, 'logoUrl')" />
              </label>
            </div>
            <a-input v-model:value="formMeta.logoUrl" size="small" placeholder="/uploads/... or https://..." />
          </div>
          <div>
            <div class="flex items-center justify-between mb-0.5">
              <label class="opacity-70">{{ $t('phase3.form.bannerUrl') }}</label>
              <label class="text-[11px] font-medium text-[#166ee1] hover:underline cursor-pointer">
                {{ $t('formsPro.uploadLocal') }}
                <input type="file" accept="image/*" class="hidden" @change="(e) => uploadBrandingImage(e, 'bannerUrl')" />
              </label>
            </div>
            <a-input v-model:value="formMeta.bannerUrl" size="small" placeholder="/uploads/... or https://..." />
          </div>
          <div class="flex items-center justify-between">
            <span class="opacity-70">{{ $t('phase3.form.bannerColor') }}</span>
            <input v-model="formMeta.bannerColor" type="color" class="w-8 h-6 border-0 cursor-pointer" />
          </div>
        </div>

        <div class="border-t pt-3 space-y-2" :style="{ borderColor: 'var(--nc-border-subtle)' }">
          <div class="font-semibold text-[12.5px]">{{ $t('phase3.form.afterSubmit') }}</div>
          <div>
            <label class="block opacity-70 mb-0.5">{{ $t('phase3.form.submitLabel') }}</label>
            <a-input v-model:value="formMeta.submitLabel" size="small" placeholder="Submit" />
          </div>
          <div>
            <label class="block opacity-70 mb-0.5">{{ $t('phase3.form.successMessage') }}</label>
            <a-textarea v-model:value="formMeta.successMessage" :rows="2" size="small" />
          </div>
          <div>
            <label class="block opacity-70 mb-0.5">{{ $t('phase3.form.redirectUrl') }}</label>
            <a-input v-model:value="formMeta.redirectUrl" size="small" placeholder="https://example.com/thanks" />
          </div>
          <div class="flex items-center justify-between pt-1">
            <span class="opacity-80">{{ $t('formsPro.allowAnotherResponse') }}</span>
            <a-switch v-model:checked="formMeta.allowAnotherResponse" size="small" />
          </div>
        </div>

        <div class="border-t pt-3 space-y-2" :style="{ borderColor: 'var(--nc-border-subtle)' }">
          <div class="flex items-center justify-between">
            <span class="font-semibold text-[12.5px]">{{ $t('phase3.form.scheduling') }}</span>
            <a-switch v-model:checked="schedule.enabled" size="small" />
          </div>
          <template v-if="schedule.enabled">
            <div>
              <label class="block opacity-70 mb-0.5">{{ $t('phase3.form.openAt') }}</label>
              <a-input v-model:value="schedule.openAt" size="small" type="datetime-local" />
            </div>
            <div>
              <label class="block opacity-70 mb-0.5">{{ $t('phase3.form.closeAt') }}</label>
              <a-input v-model:value="schedule.closeAt" size="small" type="datetime-local" />
            </div>
            <div>
              <label class="block opacity-70 mb-0.5">{{ $t('phase3.form.closedMessage') }}</label>
              <a-input v-model:value="schedule.closedMessage" size="small" />
            </div>
          </template>
        </div>
      </aside>

      <!-- Center Live Form Canvas (Airtable subtle backdrop) -->
      <div
        class="flex-1 min-w-0 overflow-y-auto p-6"
        :style="{ backgroundColor: 'var(--nc-bg-subtler)' }"
      >
        <ViewsFormRenderer
          :view-title="viewTitle"
          :fields="fields"
          :view-fields="viewFields"
          :form-meta="effectiveFormMeta"
          :designer-mode="builderMode === 'edit'"
          :selected-field-id="selectedFieldId"
          :submit-handler="submitFormInternal"
          @select-field="selectField"
        />
      </div>

      <!-- Right Field Inspector (Validation + Conditional Visibility) -->
      <aside
        v-if="builderMode === 'edit' && selectedField"
        class="w-[310px] shrink-0 border-l p-3 overflow-y-auto space-y-3 text-xs"
        :style="{
          backgroundColor: 'var(--nc-bg-elevated)',
          borderColor: 'var(--nc-grid-line)',
        }"
      >
        <div class="flex items-center justify-between">
          <span class="font-semibold text-[13px]">{{ selectedField.title }}</span>
          <a-tag>{{ selectedField.uidt }}</a-tag>
        </div>

        <div>
          <label class="block opacity-70 mb-0.5">{{ $t('phase3.form.labelOverride') }}</label>
          <a-input v-model:value="fieldDraft.label" size="small" />
        </div>
        <div>
          <label class="block opacity-70 mb-0.5">{{ $t('phase3.form.helpText') }}</label>
          <a-input v-model:value="fieldDraft.helpText" size="small" />
        </div>

        <div class="flex items-center justify-between">
          <span>{{ $t('phase3.form.required') }}</span>
          <a-switch v-model:checked="fieldDraft.required" size="small" />
        </div>

        <div class="flex items-center justify-between">
          <span>{{ $t('phase3.form.columnSpan') }}</span>
          <a-segmented
            v-model:value="fieldDraft.colSpan"
            size="small"
            :options="[
              { label: '1 Col', value: 1 },
              { label: 'Full (2)', value: 2 },
            ]"
          />
        </div>

        <!-- Input Validation Rules -->
        <div class="border-t pt-2.5 space-y-2" :style="{ borderColor: 'var(--nc-border-subtle)' }">
          <div class="font-semibold">{{ $t('phase3.form.validation') }}</div>
          <div class="grid grid-cols-2 gap-1.5">
            <div>
              <label class="block opacity-65">Min Len</label>
              <a-input-number v-model:value="fieldValidation.minLength" size="small" style="width: 100%" />
            </div>
            <div>
              <label class="block opacity-65">Max Len</label>
              <a-input-number v-model:value="fieldValidation.maxLength" size="small" style="width: 100%" />
            </div>
            <div>
              <label class="block opacity-65">Min Val</label>
              <a-input-number v-model:value="fieldValidation.min" size="small" style="width: 100%" />
            </div>
            <div>
              <label class="block opacity-65">Max Val</label>
              <a-input-number v-model:value="fieldValidation.max" size="small" style="width: 100%" />
            </div>
          </div>
          <div>
            <label class="block opacity-65">Regex Pattern</label>
            <a-input v-model:value="fieldValidation.pattern" size="small" placeholder="^[A-Z]{3}-\\d+$" />
          </div>
          <div>
            <label class="block opacity-65">Custom Error</label>
            <a-input v-model:value="fieldValidation.customError" size="small" />
          </div>
        </div>

        <!-- Conditional Field Visibility (Airtable-Exact Visibility Toggle + Rule Builder) -->
        <div
          class="border-t pt-2.5 space-y-2.5"
          :style="{ borderColor: 'var(--nc-border-subtle)' }"
          data-testid="form-field-visibility-section"
        >
          <div class="font-semibold">{{ $t('formsPro.visibilityTitle') }}</div>
          <a-segmented
            :value="condRules.length > 0 ? 'conditional' : 'always'"
            size="small"
            block
            :options="[
              { label: $t('formsPro.alwaysShow'), value: 'always' },
              { label: $t('formsPro.onlyWhenCond'), value: 'conditional' },
            ]"
            data-testid="form-visibility-mode"
            @change="(val: any) => onVisibilityModeChange(String(val))"
          />

          <div v-if="condRules.length > 0" class="space-y-2">
            <a-select v-model:value="condLogicalOp" size="small" style="width: 100%">
              <a-select-option value="and">{{ $t('formsPro.matchAll') }}</a-select-option>
              <a-select-option value="or">{{ $t('formsPro.matchAny') }}</a-select-option>
            </a-select>
            <div
              v-for="(rule, i) in condRules"
              :key="i"
              class="p-2 rounded border space-y-1.5"
              :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
            >
              <a-select v-model:value="rule.fieldId" size="small" style="width: 100%" data-testid="form-cond-field-select">
                <a-select-option
                  v-for="f in fields.filter((x) => x.id !== selectedFieldId)"
                  :key="f.id"
                  :value="f.id"
                >
                  {{ f.title }}
                </a-select-option>
              </a-select>
              <div class="flex gap-1 items-center">
                <a-select v-model:value="rule.op" size="small" class="flex-1 min-w-0" data-testid="form-cond-op-select">
                  <a-select-option value="eq">{{ $t('conditionBuilder.opEq') }}</a-select-option>
                  <a-select-option value="neq">{{ $t('conditionBuilder.opNeq') }}</a-select-option>
                  <a-select-option value="contains">{{ $t('conditionBuilder.opContains') }}</a-select-option>
                  <a-select-option value="notContains">{{ $t('conditionBuilder.opNotContains') }}</a-select-option>
                  <a-select-option value="isBefore">{{ $t('conditionBuilder.opIsBefore') }}</a-select-option>
                  <a-select-option value="isAfter">{{ $t('conditionBuilder.opIsAfter') }}</a-select-option>
                  <a-select-option value="isOnOrBefore">{{ $t('conditionBuilder.opIsOnOrBefore') }}</a-select-option>
                  <a-select-option value="isOnOrAfter">{{ $t('conditionBuilder.opIsOnOrAfter') }}</a-select-option>
                  <a-select-option value="gt">&gt;</a-select-option>
                  <a-select-option value="lt">&lt;</a-select-option>
                  <a-select-option value="isBlank">{{ $t('formsPro.opBlank') }}</a-select-option>
                  <a-select-option value="isNotBlank">{{ $t('formsPro.opNotBlank') }}</a-select-option>
                </a-select>
                <a-button size="small" danger type="text" class="shrink-0" @click="condRules.splice(i, 1)">×</a-button>
              </div>
              <ViewsConditionValueInput
                v-if="rule.op !== 'isBlank' && rule.op !== 'isNotBlank'"
                :field="fields.find((x) => x.id === rule.fieldId) || null"
                :op="rule.op"
                :model-value="rule.value"
                class="w-full"
                @update:model-value="(v) => (rule.value = v)"
              />
            </div>
            <a-button size="small" block @click="addConditionRule">
              + {{ $t('colorConfig.addCondition') }}
            </a-button>
          </div>
        </div>

        <div class="pt-1 flex justify-end">
          <a-button size="small" type="primary" :loading="savingField" @click="saveFieldMeta">
            {{ $t('fields.saveChanges') }}
          </a-button>
        </div>
      </aside>
    </div>
  </div>
</template>

<script setup lang="ts">
import type {
  FieldDto,
  FormConditionRule,
  FormFieldMeta,
  FormFieldValidation,
  FormViewMeta,
  ViewFieldDto,
} from '@nc/shared';
import { message } from 'ant-design-vue';
import { uploadAttachmentFile } from '~/utils/attachmentUpload';

const props = defineProps<{
  viewId: string;
  viewTitle: string;
  fields: FieldDto[];
  viewFields: ViewFieldDto[];
  viewMeta?: Record<string, any>;
}>();

const emit = defineEmits<{
  submitted: [];
  saveMeta: [metaPatch: Record<string, any>];
  saveFieldMeta: [fieldId: string, formMeta: FormFieldMeta];
}>();

const api = useApi();
const uiStore = useUiStore();
const { t } = useI18n();

const builderMode = ref<'edit' | 'preview'>('edit');
const savingMeta = ref(false);
const savingField = ref(false);
const selectedFieldId = ref<string | null>(null);

const formMeta = reactive<FormViewMeta>({
  mode: props.viewMeta?.form?.mode || 'standard',
  columns: props.viewMeta?.form?.columns || 1,
  heading: props.viewMeta?.form?.heading || props.viewTitle,
  subheading: props.viewMeta?.form?.subheading || '',
  logoUrl: props.viewMeta?.form?.logoUrl || '',
  bannerUrl: props.viewMeta?.form?.bannerUrl || '',
  bannerColor: props.viewMeta?.form?.bannerColor || '#166EE1',
  submitLabel:
    !props.viewMeta?.form?.submitLabel || props.viewMeta?.form?.submitLabel === 'Submit'
      ? t('studio5.formDefaultSubmit')
      : props.viewMeta.form.submitLabel,
  successMessage:
    !props.viewMeta?.form?.successMessage ||
    props.viewMeta?.form?.successMessage === 'Thank you! Your response has been recorded.'
      ? t('studio5.formDefaultSuccess')
      : props.viewMeta.form.successMessage,
  redirectUrl: props.viewMeta?.form?.redirectUrl || '',
  allowAnotherResponse: props.viewMeta?.form?.allowAnotherResponse !== false,
});

const schedule = reactive({
  enabled: Boolean(props.viewMeta?.form?.schedule?.enabled),
  openAt: props.viewMeta?.form?.schedule?.openAt || '',
  closeAt: props.viewMeta?.form?.schedule?.closeAt || '',
  closedMessage: props.viewMeta?.form?.schedule?.closedMessage || '',
});

const emailHook = reactive({
  enabled: Boolean(props.viewMeta?.form?.emailHook?.enabled),
  toEmail: props.viewMeta?.form?.emailHook?.toEmail || '',
  subjectTemplate: props.viewMeta?.form?.emailHook?.subjectTemplate || '',
  includeFields: props.viewMeta?.form?.emailHook?.includeFields !== false,
});

const effectiveFormMeta = computed<FormViewMeta>(() => ({
  ...formMeta,
  submitLabel:
    !formMeta.submitLabel || formMeta.submitLabel === 'Submit'
      ? t('studio5.formDefaultSubmit')
      : formMeta.submitLabel,
  successMessage:
    !formMeta.successMessage || formMeta.successMessage === 'Thank you! Your response has been recorded.'
      ? t('studio5.formDefaultSuccess')
      : formMeta.successMessage,
  schedule: { ...schedule },
  emailHook: { ...emailHook },
}));

const selectedField = computed(() =>
  props.fields.find((f) => f.id === selectedFieldId.value) || null,
);

const fieldDraft = reactive<{
  label: string;
  helpText: string;
  required: boolean;
  colSpan: 1 | 2;
}>({
  label: '',
  helpText: '',
  required: false,
  colSpan: 1,
});

const fieldValidation = reactive<FormFieldValidation>({});
const condLogicalOp = ref<'and' | 'or'>('and');
const condRules = ref<FormConditionRule[]>([]);

function selectField(fieldId: string) {
  selectedFieldId.value = fieldId;
  const vf = props.viewFields.find((x) => x.field_id === fieldId);
  const meta: FormFieldMeta = (vf?.form_meta_json || {}) as FormFieldMeta;
  fieldDraft.label = meta.label || '';
  fieldDraft.helpText = meta.helpText || '';
  fieldDraft.required = Boolean(meta.required);
  fieldDraft.colSpan = meta.colSpan === 2 ? 2 : 1;

  Object.keys(fieldValidation).forEach((k) => delete (fieldValidation as any)[k]);
  Object.assign(fieldValidation, meta.validation || {});

  condLogicalOp.value = meta.conditions?.logicalOp || 'and';
  condRules.value = (meta.conditions?.rules || []).map((r) => ({ ...r }));
}

function addConditionRule() {
  const other = props.fields.find((f) => f.id !== selectedFieldId.value);
  if (!other) return;
  condRules.value.push({ fieldId: other.id, op: 'eq', value: '' });
}

function onVisibilityModeChange(mode: string) {
  if (mode === 'always') {
    condRules.value = [];
  } else if (condRules.value.length === 0) {
    addConditionRule();
  }
}

async function uploadBrandingImage(ev: Event, targetKey: 'logoUrl' | 'bannerUrl') {
  const input = ev.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  try {
    const config = useRuntimeConfig();
    const apiBase = (config.public.apiBase as string) || 'http://localhost:8080';
    const token = import.meta.client ? localStorage.getItem('nc_jwt_token') : null;
    const res = await uploadAttachmentFile(file, apiBase, token);
    const url = res?.url || (res as any)?.path || '';
    if (url) {
      formMeta[targetKey] = url;
      message.success(t('formsPro.uploadSuccess'));
    }
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Upload failed');
  } finally {
    input.value = '';
  }
}

async function saveFormMeta() {
  savingMeta.value = true;
  try {
    emit('saveMeta', { form: effectiveFormMeta.value });
    message.success(t('formsPro.formSettingsSaved'));
  } finally {
    savingMeta.value = false;
  }
}

async function saveFieldMeta() {
  if (!selectedFieldId.value) return;
  savingField.value = true;
  try {
    const cleanVal: FormFieldValidation = {};
    if (fieldValidation.minLength !== undefined && fieldValidation.minLength !== null) cleanVal.minLength = Number(fieldValidation.minLength);
    if (fieldValidation.maxLength !== undefined && fieldValidation.maxLength !== null) cleanVal.maxLength = Number(fieldValidation.maxLength);
    if (fieldValidation.min !== undefined && fieldValidation.min !== null) cleanVal.min = Number(fieldValidation.min);
    if (fieldValidation.max !== undefined && fieldValidation.max !== null) cleanVal.max = Number(fieldValidation.max);
    if (fieldValidation.pattern) cleanVal.pattern = fieldValidation.pattern;
    if (fieldValidation.customError) cleanVal.customError = fieldValidation.customError;

    const payload: FormFieldMeta = {
      label: fieldDraft.label || undefined,
      helpText: fieldDraft.helpText || undefined,
      required: fieldDraft.required,
      colSpan: fieldDraft.colSpan,
      validation: Object.keys(cleanVal).length > 0 ? cleanVal : undefined,
      conditions:
        condRules.value.length > 0
          ? { logicalOp: condLogicalOp.value, rules: condRules.value }
          : undefined,
    };
    emit('saveFieldMeta', selectedFieldId.value, payload);
    message.success(t('formsPro.fieldRulesSaved'));
  } finally {
    savingField.value = false;
  }
}

async function submitFormInternal(values: Record<string, any>) {
  const res = await api.request<any>(`/api/v1/views/${props.viewId}/form-submit`, {
    method: 'POST',
    body: values,
  });
  emit('submitted');
  return res;
}

function copyPrefillUrl() {
  if (!import.meta.client) return;
  const sampleField = props.fields.find((f) => !f.is_system && !f.is_computed);
  const url = `${window.location.href}${window.location.search ? '&' : '?'}prefill_${encodeURIComponent(sampleField?.title || 'Title')}=SampleValue`;
  navigator.clipboard?.writeText(url);
  message.success(t('formsPro.prefillCopied'));
}

watch(
  () => props.viewMeta,
  (m) => {
    const fm = m?.form || {};
    formMeta.mode = fm.mode || 'standard';
    formMeta.columns = fm.columns || 1;
    formMeta.heading = fm.heading || props.viewTitle;
    formMeta.subheading = fm.subheading || '';
    formMeta.logoUrl = fm.logoUrl || '';
    formMeta.bannerUrl = fm.bannerUrl || '';
    formMeta.bannerColor = fm.bannerColor || '#166EE1';
    formMeta.submitLabel =
      !fm.submitLabel || fm.submitLabel === 'Submit' ? t('studio5.formDefaultSubmit') : fm.submitLabel;
    formMeta.successMessage =
      !fm.successMessage || fm.successMessage === 'Thank you! Your response has been recorded.'
        ? t('studio5.formDefaultSuccess')
        : fm.successMessage;
    formMeta.redirectUrl = fm.redirectUrl || '';
    schedule.enabled = Boolean(fm.schedule?.enabled);
    schedule.openAt = fm.schedule?.openAt || '';
    schedule.closeAt = fm.schedule?.closeAt || '';
    schedule.closedMessage = fm.schedule?.closedMessage || '';
    emailHook.enabled = Boolean(fm.emailHook?.enabled);
    emailHook.toEmail = fm.emailHook?.toEmail || '';
    emailHook.subjectTemplate = fm.emailHook?.subjectTemplate || '';
  },
);
</script>
