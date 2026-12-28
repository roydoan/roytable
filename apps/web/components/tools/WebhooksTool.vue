<template>
  <div class="h-full flex flex-col overflow-hidden text-xs">
    <!-- Top Header & Create Button -->
    <div
      class="px-5 py-3 border-b flex items-center justify-between shrink-0"
      :style="{ borderColor: 'var(--nc-border-subtle)' }"
    >
      <div>
        <div class="font-semibold text-[13px]">{{ $t('phase5.webhooks.title') }}</div>
        <div class="opacity-65">{{ $t('phase5.webhooks.subtitle') }}</div>
      </div>
      <a-button size="small" type="primary" @click="openCreateModal">
        + {{ $t('phase5.webhooks.addWebhook') }}
      </a-button>
    </div>

    <!-- Webhooks List + Expandable Delivery Logs -->
    <div class="flex-1 overflow-y-auto p-5 space-y-3">
      <div v-if="webhooks.length === 0" class="py-10 text-center opacity-60">
        {{ $t('phase5.webhooks.empty') }}
      </div>

      <div
        v-for="wh in webhooks"
        :key="wh.id"
        class="rounded-xl border overflow-hidden"
        :style="{ borderColor: 'var(--nc-border-subtle)' }"
      >
        <div class="p-3.5 flex items-center justify-between gap-3">
          <div class="min-w-0 space-y-1">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="font-semibold text-[13px]">{{ wh.title }}</span>
              <a-tag color="blue" class="!m-0">{{ wh.event }}</a-tag>
              <a-tag class="!m-0">{{ wh.method }}</a-tag>
              <a-tag v-if="wh.secret_token" color="purple" class="!m-0">HMAC SHA-256</a-tag>
            </div>
            <div class="font-mono text-[11px] opacity-70 truncate">{{ wh.url }}</div>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <a-switch
              :checked="wh.is_active"
              size="small"
              @change="(checked: any) => toggleActive(wh, Boolean(checked))"
            />
            <a-button size="small" @click="toggleLogs(wh.id)">
              {{ $t('phase5.webhooks.logs') }}
            </a-button>
            <a-button size="small" danger @click="deleteWebhook(wh.id)">
              {{ $t('common.delete') }}
            </a-button>
          </div>
        </div>

        <!-- Delivery Logs Drawer Section -->
        <div
          v-if="expandedWebhookId === wh.id"
          class="border-t p-3 space-y-2"
          :style="{
            borderColor: 'var(--nc-border-subtle)',
            backgroundColor: 'var(--color-gray-50)',
          }"
        >
          <div class="flex items-center justify-between">
            <span class="font-semibold">{{ $t('phase5.webhooks.deliveryLogs') }}</span>
            <a-button size="small" @click="loadLogs(wh.id)">{{ $t('common.refresh') }}</a-button>
          </div>

          <div v-if="(logsByWebhook[wh.id] || []).length === 0" class="opacity-60 py-3 text-center">
            {{ $t('common.empty') }}
          </div>

          <div
            v-for="log in logsByWebhook[wh.id] || []"
            :key="log.id"
            class="p-2.5 rounded-lg border flex items-center justify-between gap-2"
            :style="{
              backgroundColor: 'var(--nc-bg-elevated)',
              borderColor: 'var(--nc-border-subtle)',
            }"
          >
            <div class="space-y-0.5 min-w-0">
              <div class="flex items-center gap-2">
                <a-tag :color="log.success ? 'green' : 'red'" class="!m-0">
                  {{ log.status_code || 'ERR' }}
                </a-tag>
                <span class="font-medium">{{ log.event }}</span>
                <span class="opacity-60">attempt #{{ log.attempt }} · {{ log.duration_ms }}ms</span>
              </div>
              <div v-if="log.error_message" class="text-red-500 text-[11px] truncate">
                {{ log.error_message }}
              </div>
            </div>
            <a-button size="small" @click="retryLog(wh.id, log.id)">
              {{ $t('phase5.webhooks.retry') }}
            </a-button>
          </div>
        </div>
      </div>
    </div>

    <!-- Create Webhook Modal -->
    <a-modal
      v-model:open="createOpen"
      :title="$t('phase5.webhooks.addWebhook')"
      :confirm-loading="saving"
      @ok="submitCreate"
    >
      <div class="space-y-3 text-xs pt-2">
        <div>
          <label class="block font-medium mb-1">Title</label>
          <a-input v-model:value="form.title" placeholder="Order Created Notification" />
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block font-medium mb-1">Event</label>
            <a-select v-model:value="form.event" style="width: 100%">
              <a-select-option value="after.insert">After Insert</a-select-option>
              <a-select-option value="after.update">After Update</a-select-option>
              <a-select-option value="after.delete">After Delete</a-select-option>
              <a-select-option value="after.field_change">Field Changed</a-select-option>
              <a-select-option value="after.view_match">View Match</a-select-option>
            </a-select>
          </div>
          <div>
            <label class="block font-medium mb-1">HTTP Method</label>
            <a-select v-model:value="form.method" style="width: 100%">
              <a-select-option value="POST">POST</a-select-option>
              <a-select-option value="PUT">PUT</a-select-option>
              <a-select-option value="PATCH">PATCH</a-select-option>
            </a-select>
          </div>
        </div>
        <div>
          <label class="block font-medium mb-1">Target URL</label>
          <a-input v-model:value="form.url" placeholder="https://hooks.example.com/erp" />
        </div>
        <div>
          <label class="block font-medium mb-1">HMAC Secret (X-RoyTable-Signature)</label>
          <a-input v-model:value="form.secret_token" placeholder="Optional shared signing secret" />
        </div>
        <div class="grid grid-cols-3 gap-2">
          <div>
            <label class="block font-medium mb-1">Condition Field</label>
            <a-select v-model:value="form.condField" allow-clear style="width: 100%">
              <a-select-option
                v-for="f in baseStore.activeTable?.fields || []"
                :key="f.id"
                :value="f.column_name"
              >
                {{ f.title }}
              </a-select-option>
            </a-select>
          </div>
          <div>
            <label class="block font-medium mb-1">Operator</label>
            <a-select v-model:value="form.condOp" style="width: 100%">
              <a-select-option value="eq">equals</a-select-option>
              <a-select-option value="neq">not equal</a-select-option>
              <a-select-option value="contains">contains</a-select-option>
              <a-select-option value="gt">&gt;</a-select-option>
              <a-select-option value="lt">&lt;</a-select-option>
            </a-select>
          </div>
          <div>
            <label class="block font-medium mb-1">Value</label>
            <a-input v-model:value="form.condValue" placeholder="e.g. Urgent" />
          </div>
        </div>
        <div>
          <label class="block font-medium mb-1">Custom Payload Template (optional JSON)</label>
          <a-textarea
            v-model:value="form.payload_template"
            :rows="3"
            class="font-mono text-xs"
            placeholder='{"event":"{{ event }}","id":"{{ data.id }}"}'
          />
        </div>
      </div>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import type { WebhookDto, WebhookLogDto } from '@nc/shared';
import { message } from 'ant-design-vue';

const api = useApi();
const baseStore = useBaseStore();

const webhooks = ref<WebhookDto[]>([]);
const expandedWebhookId = ref<string | null>(null);
const logsByWebhook = ref<Record<string, WebhookLogDto[]>>({});
const createOpen = ref(false);
const saving = ref(false);

const form = reactive({
  title: '',
  event: 'after.insert',
  method: 'POST',
  url: '',
  secret_token: '',
  condField: undefined as string | undefined,
  condOp: 'eq',
  condValue: '',
  payload_template: '',
});

async function loadWebhooks() {
  const tid = baseStore.activeTable?.id;
  if (!tid) return;
  webhooks.value = await api.get<WebhookDto[]>(`/api/v1/tables/${tid}/webhooks`).catch(() => []);
}

function openCreateModal() {
  form.title = '';
  form.event = 'after.insert';
  form.method = 'POST';
  form.url = '';
  form.secret_token = '';
  form.condField = undefined;
  form.condOp = 'eq';
  form.condValue = '';
  form.payload_template = '';
  createOpen.value = true;
}

async function submitCreate() {
  const tid = baseStore.activeTable?.id;
  if (!tid || !form.title.trim() || !form.url.trim()) {
    message.warning('Title and URL are required');
    return;
  }
  saving.value = true;
  try {
    const condition = form.condField
      ? {
          logicalOp: 'and',
          rules: [{ field: form.condField, op: form.condOp, value: form.condValue }],
        }
      : null;
    await api.post(`/api/v1/tables/${tid}/webhooks`, {
      title: form.title.trim(),
      event: form.event,
      method: form.method,
      url: form.url.trim(),
      secret_token: form.secret_token.trim() || null,
      condition_json: condition,
      payload_template: form.payload_template.trim() || null,
    });
    createOpen.value = false;
    await loadWebhooks();
    message.success('Webhook created');
  } catch (e: any) {
    message.error(e?.data?.message || e?.message || 'Failed to create webhook');
  } finally {
    saving.value = false;
  }
}

async function toggleActive(wh: WebhookDto, active: boolean) {
  await api.patch(`/api/v1/webhooks/${wh.id}`, { is_active: active });
  wh.is_active = active;
}

async function deleteWebhook(id: string) {
  await api.del(`/api/v1/webhooks/${id}`);
  webhooks.value = webhooks.value.filter((w) => w.id !== id);
  message.success('Webhook deleted');
}

async function loadLogs(webhookId: string) {
  logsByWebhook.value[webhookId] = await api
    .get<WebhookLogDto[]>(`/api/v1/webhooks/${webhookId}/logs`)
    .catch(() => []);
}

async function toggleLogs(webhookId: string) {
  if (expandedWebhookId.value === webhookId) {
    expandedWebhookId.value = null;
    return;
  }
  expandedWebhookId.value = webhookId;
  await loadLogs(webhookId);
}

async function retryLog(webhookId: string, logId: string) {
  await api.post(`/api/v1/webhook-logs/${logId}/retry`, {});
  await loadLogs(webhookId);
  message.success('Webhook delivery retried');
}

watch(
  () => baseStore.activeTable?.id,
  () => loadWebhooks(),
  { immediate: true },
);
</script>
