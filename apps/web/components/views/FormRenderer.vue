<template>
  <div class="nc-form-renderer w-full max-w-[640px] mx-auto">
    <div
      class="rounded-[8px] border overflow-hidden"
      :style="{
        backgroundColor: 'var(--nc-bg-elevated)',
        borderColor: 'var(--nc-border-subtle)',
        boxShadow: 'var(--elevation-medium)',
      }"
    >
      <!-- Top Accent Strip or Cover Banner -->
      <div
        v-if="formMeta.bannerUrl || formMeta.logoUrl"
        class="h-[116px] w-full relative flex items-end p-5"
        :style="bannerStyle"
      >
        <img
          v-if="resolvedLogoUrl"
          :src="resolvedLogoUrl"
          alt="Form logo"
          class="h-12 w-12 rounded-[8px] object-cover bg-white p-1 shadow border border-white/60"
        />
      </div>
      <div
        v-else
        class="h-[10px] w-full"
        :style="bannerStyle"
      />

      <!-- Heading & Subheading -->
      <div class="px-7 pt-6 pb-4 border-b" :style="{ borderColor: 'var(--nc-border-subtle)' }">
        <h2 class="text-[22px] font-bold m-0 leading-tight" :style="{ color: 'var(--nc-text-primary)' }">
          {{ formMeta.heading || viewTitle }}
        </h2>
        <p v-if="formMeta.subheading" class="text-[13px] mt-1.5 mb-0" :style="{ color: 'var(--nc-text-muted)' }">
          {{ formMeta.subheading }}
        </p>
      </div>

      <!-- Schedule Closed Gate -->
      <div v-if="scheduleBlockedReason" class="p-8 text-center space-y-2">
        <div class="text-base font-semibold text-amber-600">{{ $t('phase3.form.formClosed') }}</div>
        <p class="text-xs opacity-75 m-0">{{ scheduleBlockedReason }}</p>
      </div>

      <!-- Submitted Thank-You State -->
      <div v-else-if="submittedResult" class="p-8 text-center space-y-3">
        <div class="w-12 h-12 rounded-full bg-green-500/15 text-green-600 mx-auto flex items-center justify-center text-xl font-bold">
          ✓
        </div>
        <h3 class="text-base font-semibold m-0">{{ submittedResult.successMessage }}</h3>
        <p v-if="submittedResult.redirectUrl" class="text-xs opacity-70 m-0">
          {{ $t('phase3.form.redirectingTo') }}
          <a :href="submittedResult.redirectUrl" target="_blank" class="text-[#166EE1]">
            {{ submittedResult.redirectUrl }}
          </a>
        </p>
        <div v-if="formMeta.allowAnotherResponse !== false" class="pt-2">
          <a-button @click="resetForm">{{ $t('phase3.form.submitAnother') }}</a-button>
        </div>
      </div>

      <!-- Active Form Body (Standard OR Survey Mode) -->
      <form v-else class="p-6 space-y-5" @submit.prevent="handleSubmit">
        <!-- Survey Progress Bar -->
        <div v-if="isSurveyMode && visibleItems.length > 0" class="space-y-1.5">
          <div class="flex items-center justify-between text-xs opacity-70">
            <span>
              {{ $t('phase3.form.question') }} {{ surveyStep + 1 }} / {{ visibleItems.length }}
            </span>
            <span>{{ Math.round(((surveyStep + 1) / visibleItems.length) * 100) }}%</span>
          </div>
          <div class="w-full h-1.5 rounded-full overflow-hidden" style="background: rgba(148,163,184,0.22)">
            <div
              class="h-full bg-[#166EE1] transition-all"
              :style="{ width: `${((surveyStep + 1) / visibleItems.length) * 100}%` }"
            />
          </div>
        </div>

        <!-- Fields Grid -->
        <div
          class="grid gap-4"
          :class="formMeta.columns === 2 && !isSurveyMode ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'"
        >
          <div
            v-for="item in renderedItems"
            :key="item.field.id"
            class="rounded-[6px] p-3.5 border transition-colors"
            :class="[
              item.meta.colSpan === 2 && formMeta.columns === 2 && !isSurveyMode ? 'md:col-span-2' : '',
              designerMode ? 'cursor-pointer hover:border-[#166EE1]' : '',
            ]"
            :style="{
              borderColor:
                designerMode && selectedFieldId === item.field.id
                  ? 'var(--at-blue)'
                  : fieldErrors[item.field.title]
                    ? 'var(--at-red)'
                    : 'var(--nc-border-subtle)',
              backgroundColor:
                designerMode && selectedFieldId === item.field.id
                  ? 'rgba(22, 110, 225, 0.05)'
                  : 'transparent',
            }"
            @click="designerMode && emit('selectField', item.field.id)"
          >
            <div class="flex items-center justify-between mb-1">
              <label class="text-xs font-semibold flex items-center gap-1">
                <span>{{ item.meta.label || item.field.title }}</span>
                <span v-if="item.meta.required" class="text-red-500">*</span>
              </label>
              <span
                v-if="designerMode && item.meta.conditions?.rules?.length"
                class="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-600 font-medium"
              >
                {{ $t('formsPro.conditionalBadge') }}
              </span>
            </div>

            <p v-if="item.meta.helpText" class="text-[11px] opacity-65 mt-0 mb-1.5">
              {{ item.meta.helpText }}
            </p>

            <!-- Field Input Controls -->
            <a-textarea
              v-if="item.field.uidt === UITypes.LongText"
              v-model:value="values[item.field.title]"
              :rows="3"
              :placeholder="item.meta.placeholder || ''"
            />
            <div
              v-else-if="item.field.uidt === UITypes.Checkbox"
              class="pt-1 flex items-center"
            >
              <CommonRoyCheckbox
                :checked="Boolean(values[item.field.title])"
                @toggle="(v) => (values[item.field.title] = v)"
              />
            </div>
            <a-select
              v-else-if="item.field.uidt === UITypes.SingleSelect"
              v-model:value="values[item.field.title]"
              style="width: 100%"
              allow-clear
              :placeholder="item.meta.placeholder || 'Select...'"
            >
              <a-select-option
                v-for="opt in item.field.options_json?.options || []"
                :key="opt.id || opt.title"
                :value="opt.title"
              >
                {{ opt.title }}
              </a-select-option>
            </a-select>
            <a-select
              v-else-if="item.field.uidt === UITypes.MultiSelect"
              v-model:value="values[item.field.title]"
              mode="multiple"
              style="width: 100%"
              :placeholder="item.meta.placeholder || 'Select options...'"
            >
              <a-select-option
                v-for="opt in item.field.options_json?.options || []"
                :key="opt.id || opt.title"
                :value="opt.title"
              >
                {{ opt.title }}
              </a-select-option>
            </a-select>
            <a-input-number
              v-else-if="[UITypes.Number, UITypes.Decimal, UITypes.Currency, UITypes.Percent, UITypes.Rating].includes(item.field.uidt)"
              v-model:value="values[item.field.title]"
              style="width: 100%"
              :placeholder="item.meta.placeholder || ''"
            />
            <a-input
              v-else-if="item.field.uidt === UITypes.Date"
              v-model:value="values[item.field.title]"
              type="date"
            />
            <a-input
              v-else
              v-model:value="values[item.field.title]"
              :type="item.field.uidt === UITypes.Email ? 'email' : item.field.uidt === UITypes.URL ? 'url' : 'text'"
              :placeholder="item.meta.placeholder || ''"
            />

            <div
              v-if="fieldErrors[item.field.title]"
              class="text-[11px] text-red-500 mt-1 font-medium"
            >
              {{ fieldErrors[item.field.title] }}
            </div>
          </div>
        </div>

        <div v-if="formError" class="p-3 rounded-lg bg-red-500/10 text-red-600 text-xs">
          {{ formError }}
        </div>

        <!-- Actions (Survey Stepper vs Standard Submit) -->
        <div class="flex items-center justify-between pt-2">
          <a-button
            v-if="isSurveyMode && surveyStep > 0"
            @click="surveyStep = Math.max(0, surveyStep - 1)"
          >
            ← {{ $t('phase3.form.previous') }}
          </a-button>
          <span v-else />

          <div class="flex items-center gap-2">
            <a-button
              v-if="isSurveyMode && surveyStep < visibleItems.length - 1"
              type="primary"
              @click="nextSurveyStep"
            >
              {{ $t('phase3.form.next') }} →
            </a-button>
            <a-button
              v-else
              type="primary"
              html-type="submit"
              :loading="submitting"
            >
              {{ formMeta.submitLabel || $t('phase3.form.submit') }}
            </a-button>
          </div>
        </div>
      </form>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  isFormFieldVisible,
  UITypes,
  validateFormSubmission,
  type FieldDto,
  type FormFieldMeta,
  type FormViewMeta,
  type ViewFieldDto,
} from '@nc/shared';
import { resolveAttachmentUrl } from '~/utils/attachmentUpload';

const props = defineProps<{
  viewTitle: string;
  fields: FieldDto[];
  viewFields: ViewFieldDto[];
  formMeta: FormViewMeta;
  designerMode?: boolean;
  selectedFieldId?: string | null;
  submitHandler: (values: Record<string, any>) => Promise<{
    submitted: boolean;
    successMessage: string;
    redirectUrl?: string | null;
    redirectDelaySeconds?: number;
  }>;
}>();

const emit = defineEmits<{
  selectField: [fieldId: string];
}>();

const route = useRoute();
const { t } = useI18n();
const config = useRuntimeConfig();
const apiBase = (config.public.apiBase as string) || 'http://localhost:8080';
const values = reactive<Record<string, any>>({});
const fieldErrors = reactive<Record<string, string>>({});
const formError = ref('');
const submitting = ref(false);
const surveyStep = ref(0);
const submittedResult = ref<{
  successMessage: string;
  redirectUrl?: string | null;
} | null>(null);

const isSurveyMode = computed(() => props.formMeta?.mode === 'survey');

const resolvedLogoUrl = computed(() => resolveAttachmentUrl(props.formMeta?.logoUrl, apiBase));

const bannerStyle = computed(() => {
  const banner = resolveAttachmentUrl(props.formMeta?.bannerUrl, apiBase);
  if (banner) {
    return {
      backgroundImage: `url(${banner})`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
    };
  }
  return {
    background: props.formMeta?.bannerColor || 'var(--at-blue)',
  };
});

const scheduleBlockedReason = computed(() => {
  if (props.designerMode) return null;
  const sched = props.formMeta?.schedule;
  if (!sched?.enabled) return null;
  const now = Date.now();
  if (sched.openAt && now < new Date(sched.openAt).getTime()) {
    return sched.closedMessage || `This form opens at ${new Date(sched.openAt).toLocaleString()}.`;
  }
  if (sched.closeAt && now > new Date(sched.closeAt).getTime()) {
    return sched.closedMessage || 'This form is closed for new submissions.';
  }
  return null;
});

const fieldsById = computed(() => new Map(props.fields.map((f) => [f.id, f])));
const vfMap = computed(() => new Map(props.viewFields.map((vf) => [vf.field_id, vf])));

const editableItems = computed(() =>
  props.fields
    .filter(
      (f) =>
        !f.is_computed &&
        !f.is_system &&
        f.uidt !== UITypes.Button &&
        f.uidt !== UITypes.LinkToAnotherRecord &&
        f.uidt !== UITypes.Attachment,
    )
    .filter((f) => {
      const vf = vfMap.value.get(f.id);
      return vf ? vf.show !== false : true;
    })
    .map((f) => ({
      field: f,
      meta: (vfMap.value.get(f.id)?.form_meta_json || {}) as FormFieldMeta,
    })),
);

const visibleItems = computed(() => {
  if (props.designerMode) return editableItems.value;
  return editableItems.value.filter((it) => isFormFieldVisible(it.meta, values, fieldsById.value));
});

const renderedItems = computed(() => {
  if (!isSurveyMode.value) return visibleItems.value;
  const idx = Math.min(surveyStep.value, Math.max(0, visibleItems.value.length - 1));
  return visibleItems.value[idx] ? [visibleItems.value[idx]] : [];
});

// URL Prefill support (?prefill_Title=Hello or ?Title=Hello)
function applyUrlPrefill() {
  const q = route.query;
  for (const field of props.fields) {
    const prefillKey = `prefill_${field.title}`;
    const raw =
      q[prefillKey] !== undefined
        ? q[prefillKey]
        : q[`prefill_${field.column_name}`] !== undefined
          ? q[`prefill_${field.column_name}`]
          : q[field.title] !== undefined
            ? q[field.title]
            : undefined;
    if (raw !== undefined && raw !== null) {
      const str = Array.isArray(raw) ? String(raw[0] ?? '') : String(raw);
      if (field.uidt === UITypes.Checkbox) {
        values[field.title] = ['true', '1', 'yes'].includes(str.toLowerCase());
      } else if (field.uidt === UITypes.MultiSelect) {
        values[field.title] = str.split(',').map((s) => s.trim()).filter(Boolean);
      } else if ([UITypes.Number, UITypes.Decimal, UITypes.Currency, UITypes.Percent].includes(field.uidt)) {
        const n = Number(str);
        if (!Number.isNaN(n)) values[field.title] = n;
      } else {
        values[field.title] = str;
      }
    }
  }
}

function clearErrors() {
  Object.keys(fieldErrors).forEach((k) => delete fieldErrors[k]);
  formError.value = '';
}

function nextSurveyStep() {
  clearErrors();
  const current = renderedItems.value[0];
  if (current) {
    const res = validateFormSubmission([current.field], props.viewFields, values);
    if (!res.valid) {
      Object.assign(fieldErrors, res.fieldErrors);
      return;
    }
  }
  surveyStep.value = Math.min(visibleItems.value.length - 1, surveyStep.value + 1);
}

async function handleSubmit() {
  clearErrors();
  const clientCheck = validateFormSubmission(props.fields, props.viewFields, values);
  if (!clientCheck.valid) {
    Object.assign(fieldErrors, clientCheck.fieldErrors);
    return;
  }

  submitting.value = true;
  try {
    const res = await props.submitHandler({ ...values });
    const rawMsg = res.successMessage;
    const isDefaultEn = !rawMsg || rawMsg === 'Thank you! Your response has been recorded.';
    submittedResult.value = {
      successMessage: isDefaultEn
        ? props.formMeta.successMessage || t('studio5.formDefaultSuccess')
        : rawMsg,
      redirectUrl: res.redirectUrl || null,
    };
    if (res.redirectUrl && import.meta.client && !props.designerMode) {
      const delayMs = Math.max(0, Number(res.redirectDelaySeconds ?? 2)) * 1000;
      setTimeout(() => {
        window.location.href = res.redirectUrl!;
      }, delayMs);
    }
  } catch (err: any) {
    const data = err?.data || err?.response?._data;
    if (data?.fieldErrors && typeof data.fieldErrors === 'object') {
      Object.assign(fieldErrors, data.fieldErrors);
    }
    formError.value = data?.message || err?.message || 'Submission failed';
  } finally {
    submitting.value = false;
  }
}

function resetForm() {
  Object.keys(values).forEach((k) => delete values[k]);
  clearErrors();
  surveyStep.value = 0;
  submittedResult.value = null;
  applyUrlPrefill();
}

watch(() => props.fields, applyUrlPrefill, { immediate: true });
</script>
