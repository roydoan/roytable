<template>
  <div
    v-if="showControl"
    class="nc-condition-value-input flex items-center gap-1.5 min-w-0 flex-1"
  >
    <!-- 1. Date / DateTime -> Two-part Date Mode + Calendar DatePicker or Days Count -->
    <template v-if="isDateField">
      <a-select
        :size="size"
        :value="dateState.mode"
        :style="{ width: dateState.mode === 'exact_date' ? '146px' : isDaysMode ? '152px' : '100%' }"
        class="shrink-0"
        data-testid="cond-date-mode-select"
        @change="onDateModeChange"
      >
        <a-select-option v-for="m in DATE_MODES" :key="m" :value="m">
          {{ $t(`conditionBuilder.date_${m}`) }}
        </a-select-option>
      </a-select>

      <span
        v-if="dateState.mode === 'exact_date'"
        data-testid="cond-date-picker"
        class="inline-flex flex-1 min-w-[130px]"
      >
        <a-date-picker
          :size="size"
          :value="dateState.date || undefined"
          value-format="YYYY-MM-DD"
          format="YYYY-MM-DD"
          :placeholder="$t('conditionBuilder.chooseDate')"
          style="width: 100%"
          allow-clear
          @change="onExactDateChange"
        />
      </span>

      <a-input-number
        v-else-if="isDaysMode"
        :size="size"
        :value="dateState.days !== null && dateState.days !== undefined && dateState.days !== '' ? Number(dateState.days) : undefined"
        :min="0"
        :max="3650"
        :placeholder="$t('conditionBuilder.daysPlaceholder')"
        style="width: 82px"
        data-testid="cond-date-days-input"
        @change="onDaysChange"
      />
    </template>

    <!-- 2. SingleSelect / MultiSelect -> Colored Option Pills Dropdown -->
    <a-select
      v-else-if="selectOptions.length > 0"
      :size="size"
      :mode="isMultiSelectValue ? 'multiple' : undefined"
      :value="normalizedSelectValue"
      :placeholder="$t('conditionBuilder.chooseOption')"
      style="flex: 1; min-width: 130px"
      allow-clear
      show-search
      option-filter-prop="label"
      data-testid="cond-select-value"
      @change="onSelectValueChange"
    >
      <a-select-option
        v-for="opt in selectOptions"
        :key="opt.id || opt.title"
        :value="opt.title"
        :label="opt.title"
      >
        <span
          class="inline-flex items-center px-2 py-0.5 rounded-full text-[11.5px] font-medium leading-tight"
          :style="{
            backgroundColor: opt.color || '#E5E9F0',
            color: getSwatchTextColor(opt.color || '#E5E9F0'),
          }"
        >
          {{ opt.title }}
        </span>
      </a-select-option>
    </a-select>

    <!-- 3. Checkbox -> Checked / Unchecked dropdown -->
    <a-select
      v-else-if="field?.uidt === UITypes.Checkbox"
      :size="size"
      :value="modelValue === true || modelValue === 'true' ? 'true' : modelValue === false || modelValue === 'false' ? 'false' : undefined"
      :placeholder="$t('conditionBuilder.chooseOption')"
      style="flex: 1; min-width: 115px"
      data-testid="cond-checkbox-value"
      @change="(v: any) => $emit('update:modelValue', String(v))"
    >
      <a-select-option value="true">{{ $t('conditionBuilder.checkedLabel') }}</a-select-option>
      <a-select-option value="false">{{ $t('conditionBuilder.uncheckedLabel') }}</a-select-option>
    </a-select>

    <!-- 4. Numeric Fields -->
    <a-input-number
      v-else-if="isNumericField"
      :size="size"
      :value="modelValue !== '' && modelValue !== null && modelValue !== undefined && !Number.isNaN(Number(modelValue)) ? Number(modelValue) : undefined"
      :placeholder="$t('conditionBuilder.valuePlaceholder')"
      style="flex: 1; min-width: 110px"
      data-testid="cond-number-value"
      @change="(v: any) => $emit('update:modelValue', v === null || v === undefined ? '' : v)"
    />

    <!-- 5. Default Text Input -->
    <a-input
      v-else
      :size="size"
      :value="modelValue ?? ''"
      :placeholder="$t('conditionBuilder.valuePlaceholder')"
      style="flex: 1; min-width: 115px"
      data-testid="cond-text-value"
      @change="(e: any) => $emit('update:modelValue', e.target.value)"
    />
  </div>
</template>

<script setup lang="ts">
import {
  AIRTABLE_40_COLORS,
  getSwatchTextColor,
  parseConditionDateValue,
  UITypes,
  type DateFilterMode,
  type FieldDto,
} from '@nc/shared';

const props = withDefaults(
  defineProps<{
    field?: FieldDto | null;
    op: string;
    modelValue: any;
    size?: 'small' | 'middle';
  }>(),
  {
    field: null,
    size: 'small',
  },
);

const emit = defineEmits<{
  (e: 'update:modelValue', val: any): void;
}>();

const DATE_MODES: DateFilterMode[] = [
  'exact_date',
  'today',
  'tomorrow',
  'yesterday',
  'one_week_ago',
  'one_week_from_now',
  'one_month_ago',
  'one_month_from_now',
  'days_ago',
  'days_from_now',
];

const showControl = computed(
  () => !['isBlank', 'isNotBlank', 'is_empty', 'is_not_empty', 'isChecked', 'isUnchecked'].includes(props.op || ''),
);

const isDateField = computed(() =>
  Boolean(
    props.field &&
      [UITypes.Date, UITypes.DateTime, UITypes.CreatedTime, UITypes.LastModifiedTime].includes(
        props.field.uidt as UITypes,
      ),
  ),
);

const isNumericField = computed(() =>
  Boolean(
    props.field &&
      [
        UITypes.Rating,
        UITypes.Number,
        UITypes.Decimal,
        UITypes.Currency,
        UITypes.Percent,
        UITypes.Duration,
        UITypes.AutoNumber,
        UITypes.Count,
        UITypes.Rollup,
        UITypes.Year,
      ].includes(props.field.uidt as UITypes),
  ),
);

const selectOptions = computed(() => {
  if (!props.field) return [];
  if (props.field.uidt !== UITypes.SingleSelect && props.field.uidt !== UITypes.MultiSelect) {
    return [];
  }
  const raw: any[] = Array.isArray(props.field.options_json?.options)
    ? props.field.options_json.options
    : [];
  return raw.map((o, idx) => ({
    id: o?.id || o?.title || idx,
    title: String(o?.title ?? o ?? ''),
    color: o?.color || AIRTABLE_40_COLORS[idx % 10].bg,
  }));
});

const isMultiSelectValue = computed(
  () => props.op === 'anyOf' || props.op === 'notAnyOf' || props.field?.uidt === UITypes.MultiSelect,
);

const normalizedSelectValue = computed(() => {
  if (isMultiSelectValue.value) {
    if (Array.isArray(props.modelValue)) return props.modelValue.map(String);
    const s = String(props.modelValue ?? '').trim();
    return s ? s.split(',').map((x) => x.trim()).filter(Boolean) : [];
  }
  if (Array.isArray(props.modelValue)) return props.modelValue[0] ?? undefined;
  const s = String(props.modelValue ?? '');
  return s ? s : undefined;
});

const dateState = computed(() => parseConditionDateValue(props.modelValue));
const isDaysMode = computed(
  () => dateState.value.mode === 'days_ago' || dateState.value.mode === 'days_from_now',
);

function onDateModeChange(mode: any) {
  const m = String(mode || 'exact_date') as DateFilterMode;
  if (m === 'exact_date') {
    emit('update:modelValue', { mode: 'exact_date', date: dateState.value.date || '' });
  } else if (m === 'days_ago' || m === 'days_from_now') {
    emit('update:modelValue', {
      mode: m,
      days: dateState.value.days !== null && dateState.value.days !== undefined && dateState.value.days !== '' ? Number(dateState.value.days) : 7,
    });
  } else {
    emit('update:modelValue', { mode: m });
  }
}

function onExactDateChange(dateStr: any) {
  emit('update:modelValue', { mode: 'exact_date', date: dateStr ? String(dateStr) : '' });
}

function onDaysChange(daysVal: any) {
  emit('update:modelValue', {
    mode: dateState.value.mode,
    days: daysVal === null || daysVal === undefined || daysVal === '' ? '' : Number(daysVal),
  });
}

function onSelectValueChange(val: any) {
  if (isMultiSelectValue.value) {
    const arr = Array.isArray(val) ? val.map(String) : val ? [String(val)] : [];
    emit('update:modelValue', arr.join(', '));
  } else {
    emit('update:modelValue', val ? String(val) : '');
  }
}
</script>
