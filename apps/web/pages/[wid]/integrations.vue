<template>
  <div class="px-8 py-6 max-w-5xl space-y-5 text-xs">
    <div class="flex items-center justify-between flex-wrap gap-2">
      <div>
        <h2 class="text-[22px] font-bold tracking-tight m-0">{{ $t('phase7.integrations.title') }}</h2>
        <p class="text-[12.5px] m-0 mt-1" :style="{ color: 'var(--nc-text-muted)' }">{{ $t('phase7.integrations.subtitle') }}</p>
      </div>
      <a-segmented
        v-model:value="activeTab"
        :options="[
          { label: $t('phase7.aiGateway.tabTitle'), value: 'ai' },
          { label: $t('phase7.usage.tabTitle'), value: 'usage' },
          { label: $t('phase7.mcp.tabTitle'), value: 'mcp' },
        ]"
      />
    </div>

    <!-- TAB 1: M7.1 AI GATEWAY PROVIDERS (AES-256-GCM ENCRYPTED) -->
    <div v-if="activeTab === 'ai'" class="space-y-4">
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div
          v-for="cat in AI_PROVIDER_CATALOG"
          :key="cat.provider"
          class="p-4 rounded-[6px] border space-y-3"
          :style="{
            backgroundColor: 'var(--nc-bg-elevated)',
            borderColor: forms[cat.provider]?.is_default ? 'var(--at-blue)' : 'var(--nc-border-subtle)',
            boxShadow: 'var(--elevation-low)',
          }"
        >
          <div class="flex items-center justify-between gap-2">
            <div>
              <div class="font-semibold text-sm flex items-center gap-2">
                <span>{{ cat.label }}</span>
                <a-tag v-if="savedByProvider[cat.provider]?.is_default" color="blue" class="!m-0 !text-[10px]">
                  {{ $t('cleanup.defaultBadge') }}
                </a-tag>
                <a-tag v-if="savedByProvider[cat.provider]?.has_api_key" color="green" class="!m-0 !text-[10px]">
                  AES-256-GCM ({{ savedByProvider[cat.provider]?.key_hint }})
                </a-tag>
              </div>
              <div class="text-[11px] opacity-65">{{ cat.description }}</div>
            </div>
            <a-switch v-model:checked="forms[cat.provider].is_active" size="small" />
          </div>

          <div class="space-y-2">
            <div v-if="cat.requiresApiKey">
              <label class="block opacity-70 mb-1">{{ $t('phase7.aiGateway.apiKey') }}</label>
              <a-input-password
                v-model:value="forms[cat.provider].api_key"
                size="small"
                :placeholder="
                  savedByProvider[cat.provider]?.has_api_key
                    ? $t('cleanup.keepEncryptedKey')
                    : 'sk-... / AIza...'
                "
              />
            </div>
            <div
              v-else-if="cat.provider === 'antigravity_cli'"
              class="px-2.5 py-1.5 rounded-[6px] text-[11px] border"
              :style="{ backgroundColor: 'rgba(22,110,225,0.06)', borderColor: 'rgba(22,110,225,0.22)' }"
            >
              {{ $t('phase7.aiGateway.cliLoginHint') }}
            </div>

            <template v-if="cat.provider === 'antigravity_cli'">
              <div class="grid grid-cols-1 sm:grid-cols-[1.45fr_1fr] gap-2">
                <div>
                  <div class="flex items-center justify-between mb-1 gap-1">
                    <label class="block opacity-70">{{ $t('phase7.aiGateway.modelLabel') }}</label>
                    <button
                      type="button"
                      class="inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-50"
                      :style="{ color: 'var(--at-blue, #166EE1)' }"
                      :disabled="fetchingModelsProvider === cat.provider"
                      :data-testid="`fetch-models-${cat.provider}`"
                      @click="fetchLiveModels(cat.provider)"
                    >
                      <svg
                        class="w-3 h-3"
                        :class="{ 'animate-spin': fetchingModelsProvider === cat.provider }"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                      >
                        <path d="M21 12a9 9 0 1 1-2.64-6.36L21 8" />
                        <path d="M21 3v5h-5" />
                      </svg>
                      <span>{{ $t('phase7.aiGateway.fetchModels') }}</span>
                    </button>
                  </div>
                  <a-select
                    :value="agySelectedBase"
                    size="small"
                    style="width: 100%"
                    show-search
                    :dropdown-match-select-width="false"
                    :dropdown-style="{ minWidth: '240px' }"
                    :options="agyBaseModelOptions"
                    data-testid="agy-model-select"
                    @update:value="(v: any) => onAgyBaseChange(String(v || 'default'))"
                  />
                </div>
                <div>
                  <label class="block opacity-70 mb-1">{{ $t('phase7.aiGateway.thinkingEffort') }}</label>
                  <a-select
                    :value="agySelectedEffort"
                    size="small"
                    style="width: 100%"
                    :disabled="agyAvailableEfforts.length === 0"
                    :dropdown-match-select-width="false"
                    :dropdown-style="{ minWidth: '170px' }"
                    :options="agyEffortOptions"
                    data-testid="agy-effort-select"
                    @update:value="(v: any) => onAgyEffortChange(String(v || ''))"
                  />
                </div>
              </div>
              <div>
                <div class="flex items-center justify-between mb-1 gap-2">
                  <label class="block opacity-70">{{ $t('phase7.aiGateway.cliBinaryPath') }}</label>
                  <span
                    class="font-mono text-[10px] opacity-65 truncate max-w-[60%]"
                    data-testid="agy-resolved-model-id"
                    :title="forms.antigravity_cli.default_model"
                  >
                    ID: {{ forms.antigravity_cli.default_model }}
                  </span>
                </div>
                <a-input v-model:value="forms[cat.provider].base_url" size="small" :placeholder="cat.defaultBaseUrl" />
              </div>
            </template>

            <div v-else class="grid grid-cols-2 gap-2">
              <div>
                <div class="flex items-center justify-between mb-1 gap-1">
                  <label class="block opacity-70">{{ $t('phase7.aiGateway.defaultModel') }}</label>
                  <button
                    v-if="cat.provider !== 'local_mock'"
                    type="button"
                    class="inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-50"
                    :style="{ color: 'var(--at-blue, #166EE1)' }"
                    :disabled="fetchingModelsProvider === cat.provider"
                    :data-testid="`fetch-models-${cat.provider}`"
                    @click="fetchLiveModels(cat.provider)"
                  >
                    <svg
                      class="w-3 h-3"
                      :class="{ 'animate-spin': fetchingModelsProvider === cat.provider }"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    >
                      <path d="M21 12a9 9 0 1 1-2.64-6.36L21 8" />
                      <path d="M21 3v5h-5" />
                    </svg>
                    <span>{{ $t('phase7.aiGateway.fetchModels') }}</span>
                  </button>
                </div>
                <a-auto-complete
                  v-model:value="forms[cat.provider].default_model"
                  size="small"
                  style="width: 100%"
                  :options="getModelOptions(cat)"
                  :placeholder="cat.defaultModel"
                />
              </div>
              <div>
                <label class="block opacity-70 mb-1">
                  {{ $t('phase7.aiGateway.baseUrl') }}
                </label>
                <a-input v-model:value="forms[cat.provider].base_url" size="small" :placeholder="cat.defaultBaseUrl" />
              </div>
            </div>
          </div>

          <div class="flex items-center justify-between pt-2 border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }">
            <a-checkbox
              :checked="forms[cat.provider].is_default"
              :data-testid="`default-provider-${cat.provider}`"
              @change="(e: any) => onToggleDefault(cat.provider, Boolean(e?.target?.checked))"
            >
              <span class="text-xs">{{ $t('phase7.aiGateway.setDefault') }}</span>
            </a-checkbox>
            <div class="flex items-center gap-1.5">
              <a-button
                size="small"
                :loading="testingProvider === cat.provider"
                :data-testid="`test-provider-${cat.provider}`"
                @click="testProvider(cat.provider)"
              >
                {{ $t('phase7.aiGateway.testConnection') }}
              </a-button>
              <a-button
                size="small"
                type="primary"
                :loading="savingProvider === cat.provider"
                :data-testid="`save-provider-${cat.provider}`"
                @click="saveProvider(cat.provider)"
              >
                {{ $t('common.save') }}
              </a-button>
            </div>
          </div>

          <div
            v-if="testResults[cat.provider]"
            class="p-2 rounded-lg text-[11px]"
            :style="{
              backgroundColor: testResults[cat.provider].ok ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.1)',
              color: testResults[cat.provider].ok ? '#15803d' : '#b91c1c',
            }"
          >
            {{ testResults[cat.provider].ok ? '✓' : '✗' }} {{ testResults[cat.provider].message }}
            ({{ testResults[cat.provider].latencyMs }}ms)
          </div>
        </div>
      </div>
    </div>

    <!-- TAB 2: WAVE 2 AI USAGE & GUARDRAILS -->
    <div v-else-if="activeTab === 'usage'" class="space-y-4">
      <!-- 4 KPI Cards -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div
          class="p-4 rounded-[6px] border space-y-1"
          :style="{
            backgroundColor: 'var(--nc-bg-elevated)',
            borderColor: 'var(--nc-border-subtle)',
            boxShadow: 'var(--elevation-low)',
          }"
        >
          <div class="text-[11px] font-medium" :style="{ color: 'var(--nc-text-muted)' }">
            {{ $t('phase7.usage.totalRequests') }}
          </div>
          <div class="text-[22px] font-bold tabular-nums">
            {{ (usageSummary?.totalRequests ?? 0).toLocaleString() }}
          </div>
        </div>

        <div
          class="p-4 rounded-[6px] border space-y-1"
          :style="{
            backgroundColor: 'var(--nc-bg-elevated)',
            borderColor: 'var(--nc-border-subtle)',
            boxShadow: 'var(--elevation-low)',
          }"
        >
          <div class="text-[11px] font-medium" :style="{ color: 'var(--nc-text-muted)' }">
            {{ $t('phase7.usage.totalTokens') }}
          </div>
          <div class="text-[22px] font-bold tabular-nums" :style="{ color: 'var(--at-blue)' }">
            {{ (usageSummary?.totalTokens ?? 0).toLocaleString() }}
          </div>
        </div>

        <div
          class="p-4 rounded-[6px] border space-y-1"
          :style="{
            backgroundColor: 'var(--nc-bg-elevated)',
            borderColor: 'var(--nc-border-subtle)',
            boxShadow: 'var(--elevation-low)',
          }"
        >
          <div class="text-[11px] font-medium" :style="{ color: 'var(--nc-text-muted)' }">
            {{ $t('phase7.usage.avgLatency') }}
          </div>
          <div class="text-[22px] font-bold tabular-nums">
            {{ usageSummary?.avgLatencyMs ?? 0 }} ms
          </div>
        </div>

        <div
          class="p-4 rounded-[6px] border space-y-1"
          :style="{
            backgroundColor: 'var(--nc-bg-elevated)',
            borderColor: 'var(--nc-border-subtle)',
            boxShadow: 'var(--elevation-low)',
          }"
        >
          <div class="text-[11px] font-medium" :style="{ color: 'var(--nc-text-muted)' }">
            {{ $t('phase7.usage.todayUsage') }}
          </div>
          <div class="text-[15px] font-bold tabular-nums">
            {{ (usageSummary?.todayRequests ?? 0).toLocaleString() }}
            <span class="text-[11.5px] font-normal opacity-65">
              / {{ usageSummary?.guardrails?.daily_request_limit ?? $t('phase7.usage.unlimited') }}
            </span>
          </div>
          <div class="text-[11px] tabular-nums opacity-70">
            {{ (usageSummary?.todayTokens ?? 0).toLocaleString() }} {{ $t('phase7.usage.tokens').toLowerCase() }}
          </div>
        </div>
      </div>

      <!-- Daily Quota & Guardrails Config Card -->
      <div
        class="p-5 rounded-[6px] border space-y-4"
        :style="{
          backgroundColor: 'var(--nc-bg-elevated)',
          borderColor: 'var(--nc-border-subtle)',
          boxShadow: 'var(--elevation-low)',
        }"
      >
        <div class="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <div class="text-sm font-bold">{{ $t('phase7.usage.guardrailsTitle') }}</div>
            <div class="text-[11.5px] mt-0.5" :style="{ color: 'var(--nc-text-muted)' }">
              {{ $t('phase7.usage.guardrailsSubtitle') }}
            </div>
          </div>
          <div class="flex items-center gap-2">
            <span class="text-xs font-medium">{{ $t('phase7.usage.enableGuardrails') }}</span>
            <a-switch v-model:checked="guardrailForm.enabled" size="small" />
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
          <div>
            <label class="block text-[11.5px] font-medium mb-1" :style="{ color: 'var(--nc-text-secondary)' }">
              {{ $t('phase7.usage.dailyRequestLimit') }}
            </label>
            <a-input-number
              v-model:value="guardrailForm.daily_request_limit"
              :min="0"
              style="width: 100%"
              :placeholder="$t('phase7.usage.unlimited')"
            />
          </div>
          <div>
            <label class="block text-[11.5px] font-medium mb-1" :style="{ color: 'var(--nc-text-secondary)' }">
              {{ $t('phase7.usage.dailyTokenLimit') }}
            </label>
            <a-input-number
              v-model:value="guardrailForm.daily_token_limit"
              :min="0"
              style="width: 100%"
              :placeholder="$t('phase7.usage.unlimited')"
            />
          </div>
          <div>
            <a-button
              type="primary"
              block
              :loading="savingGuardrails"
              @click="saveGuardrails"
            >
              {{ $t('phase7.usage.saveGuardrails') }}
            </a-button>
          </div>
        </div>
      </div>

      <!-- Breakdown Tables: By Feature & By Provider -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div
          class="p-4 rounded-[6px] border space-y-2.5"
          :style="{
            backgroundColor: 'var(--nc-bg-elevated)',
            borderColor: 'var(--nc-border-subtle)',
            boxShadow: 'var(--elevation-low)',
          }"
        >
          <div class="font-semibold text-sm">{{ $t('phase7.usage.byFeature') }}</div>
          <div v-if="!usageSummary?.byFeature?.length" class="py-4 text-center opacity-60">
            {{ $t('phase7.usage.noUsageYet') }}
          </div>
          <table v-else class="w-full border-collapse text-left text-[12px]">
            <thead>
              <tr class="border-b" :style="{ borderColor: 'var(--nc-border-subtle)' }">
                <th class="py-1.5 font-semibold">{{ $t('phase7.usage.feature') }}</th>
                <th class="py-1.5 font-semibold text-right">{{ $t('phase7.usage.requests') }}</th>
                <th class="py-1.5 font-semibold text-right">{{ $t('phase7.usage.tokens') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="item in usageSummary.byFeature"
                :key="item.feature"
                class="border-b last:border-b-0"
                :style="{ borderColor: 'var(--nc-border-subtle)' }"
              >
                <td class="py-2">
                  <span
                    class="px-2 py-0.5 rounded-full text-[11px] font-medium"
                    :style="{ backgroundColor: 'var(--at-blue-light2)', color: '#1D1F25' }"
                  >
                    {{ item.feature }}
                  </span>
                </td>
                <td class="py-2 text-right tabular-nums">{{ item.requests.toLocaleString() }}</td>
                <td class="py-2 text-right tabular-nums font-medium">{{ item.tokens.toLocaleString() }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div
          class="p-4 rounded-[6px] border space-y-2.5"
          :style="{
            backgroundColor: 'var(--nc-bg-elevated)',
            borderColor: 'var(--nc-border-subtle)',
            boxShadow: 'var(--elevation-low)',
          }"
        >
          <div class="font-semibold text-sm">{{ $t('phase7.usage.byProvider') }}</div>
          <div v-if="!usageSummary?.byProvider?.length" class="py-4 text-center opacity-60">
            {{ $t('phase7.usage.noUsageYet') }}
          </div>
          <table v-else class="w-full border-collapse text-left text-[12px]">
            <thead>
              <tr class="border-b" :style="{ borderColor: 'var(--nc-border-subtle)' }">
                <th class="py-1.5 font-semibold">{{ $t('phase7.usage.provider') }}</th>
                <th class="py-1.5 font-semibold text-right">{{ $t('phase7.usage.requests') }}</th>
                <th class="py-1.5 font-semibold text-right">{{ $t('phase7.usage.tokens') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="item in usageSummary.byProvider"
                :key="item.provider"
                class="border-b last:border-b-0"
                :style="{ borderColor: 'var(--nc-border-subtle)' }"
              >
                <td class="py-2 font-mono font-medium">{{ item.provider }}</td>
                <td class="py-2 text-right tabular-nums">{{ item.requests.toLocaleString() }}</td>
                <td class="py-2 text-right tabular-nums font-medium">{{ item.tokens.toLocaleString() }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- TAB 3: M7.4 BUILT-IN STREAMABLE HTTP MCP SERVER (/mcp) -->
    <div v-else class="space-y-4">
      <div
        class="p-5 rounded-[6px] border space-y-3"
        :style="{
          backgroundColor: 'var(--nc-bg-elevated)',
          borderColor: 'var(--nc-border-subtle)',
          boxShadow: 'var(--elevation-low)',
        }"
      >
        <div class="flex items-center justify-between">
          <div>
            <div class="text-sm font-bold">{{ $t('phase7.mcp.serverTitle') }}</div>
            <div class="opacity-70">{{ $t('phase7.mcp.serverSubtitle') }}</div>
          </div>
          <a-tag color="green" class="!m-0">
            Streamable HTTP · {{ mcpInfo?.toolCount || 18 }} {{ $t('cleanup.mcpToolsUnit') }}
          </a-tag>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label class="block font-medium mb-1">{{ $t('cleanup.mcpEndpointUrl') }}</label>
            <a-input :value="mcpEndpointUrl" readonly />
          </div>
          <div>
            <label class="block font-medium mb-1">{{ $t('cleanup.mcpAuthHeader') }}</label>
            <a-input value="xc-token: <Scoped API Token>  OR  Authorization: Bearer <Token>" readonly />
          </div>
        </div>

        <div>
          <label class="block font-medium mb-1">{{ $t('cleanup.mcpClientConfig') }}</label>
          <pre
            class="p-3 rounded-xl font-mono text-[11px] overflow-x-auto m-0 border"
            :style="{ backgroundColor: 'var(--color-gray-50)', borderColor: 'var(--nc-border-subtle)' }"
          >{{ mcpClientSnippet }}</pre>
        </div>
      </div>

      <div
        class="p-5 rounded-[6px] border space-y-2.5"
        :style="{
          backgroundColor: 'var(--nc-bg-elevated)',
          borderColor: 'var(--nc-border-subtle)',
          boxShadow: 'var(--elevation-low)',
        }"
      >
        <div class="font-semibold text-sm">{{ $t('phase7.mcp.availableTools') }} ({{ mcpTools.length }})</div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
          <div
            v-for="t in mcpTools"
            :key="t.name"
            class="p-2.5 rounded-[6px] border space-y-0.5"
            :style="{ borderColor: 'var(--nc-border-subtle)' }"
          >
            <div class="font-mono font-semibold" :style="{ color: 'var(--at-blue)' }">{{ t.name }}</div>
            <div class="opacity-70 text-[11px]">{{ t.description }}</div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  AI_PROVIDER_CATALOG,
  type AiGuardrailsDto,
  type AiProviderConfigDto,
  type AiProviderType,
  type AiTestConnectionResult,
  type AiUsageSummaryDto,
  type McpToolDefinition,
} from '@nc/shared';
import { message } from 'ant-design-vue';

definePageMeta({ layout: 'workspace-home' });

const route = useRoute();
const router = useRouter();
const api = useApi();
const authStore = useAuthStore();
const workspaceStore = useWorkspaceStore();

const { t } = useI18n();
const wid = computed(() => route.params.wid as string);
const activeTab = ref<'ai' | 'usage' | 'mcp'>('ai');
const savedProviders = ref<AiProviderConfigDto[]>([]);
const savingProvider = ref<string | null>(null);
const testingProvider = ref<string | null>(null);
const testResults = reactive<Record<string, AiTestConnectionResult>>({});
const usageSummary = ref<AiUsageSummaryDto | null>(null);
const savingGuardrails = ref(false);
const guardrailForm = reactive<{
  enabled: boolean;
  daily_request_limit: number | null;
  daily_token_limit: number | null;
}>({
  enabled: false,
  daily_request_limit: null,
  daily_token_limit: null,
});
const mcpInfo = ref<any>(null);
const mcpTools = ref<McpToolDefinition[]>([]);

const forms = reactive<
  Record<
    string,
    { api_key: string; default_model: string; base_url: string; is_default: boolean; is_active: boolean }
  >
>({});
const fetchingModelsProvider = ref<string | null>(null);
const dynamicModels = reactive<Record<string, string[]>>({});

for (const c of AI_PROVIDER_CATALOG) {
  forms[c.provider] = {
    api_key: '',
    default_model: c.defaultModel,
    base_url: c.defaultBaseUrl,
    is_default: false,
    is_active: true,
  };
}

function getModelOptions(cat: (typeof AI_PROVIDER_CATALOG)[number]) {
  const list = dynamicModels[cat.provider]?.length ? dynamicModels[cat.provider] : cat.suggestedModels;
  return list.map((m) => ({ value: m }));
}

function onToggleDefault(provider: AiProviderType, checked: boolean) {
  if (checked) {
    for (const c of AI_PROVIDER_CATALOG) {
      forms[c.provider].is_default = c.provider === provider;
    }
  } else {
    forms[provider].is_default = false;
  }
}

const AGY_EFFORT_ORDER = ['low', 'medium', 'high', 'xhigh', 'max'] as const;
const AGY_EFFORT_RE = /^(.+)-(low|medium|high|xhigh|max)$/i;

function parseAgyModelId(modelId: string): { base: string; effort: string | null } {
  const trimmed = (modelId || 'default').trim();
  if (!trimmed || trimmed === 'default') return { base: 'default', effort: null };
  const m = trimmed.match(AGY_EFFORT_RE);
  if (m) return { base: m[1], effort: m[2].toLowerCase() };
  return { base: trimmed, effort: null };
}

const agyModelCatalogMap = computed(() => {
  const cat = AI_PROVIDER_CATALOG.find((c) => c.provider === 'antigravity_cli');
  const rawList =
    dynamicModels.antigravity_cli?.length
      ? dynamicModels.antigravity_cli
      : [...(cat?.suggestedModels || ['default'])];

  // Ensure the currently configured model is also represented even before live fetch resolves
  const currentId = forms.antigravity_cli?.default_model?.trim();
  const combined = currentId && !rawList.includes(currentId) ? [...rawList, currentId] : rawList;

  const map = new Map<string, string[]>();
  map.set('default', []);

  for (const raw of combined) {
    const { base, effort } = parseAgyModelId(raw);
    if (!map.has(base)) map.set(base, []);
    if (effort) {
      const list = map.get(base)!;
      if (!list.includes(effort)) list.push(effort);
    }
  }

  for (const [base, list] of map.entries()) {
    list.sort((a, b) => {
      const ia = AGY_EFFORT_ORDER.indexOf(a as any);
      const ib = AGY_EFFORT_ORDER.indexOf(b as any);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
    map.set(base, list);
  }
  return map;
});

const agyBaseModelOptions = computed(() =>
  Array.from(agyModelCatalogMap.value.keys()).map((base) => ({
    value: base,
    label: base === 'default' ? `${t('phase7.aiGateway.effortDefault')} (default)` : base,
  })),
);

const agySelectedBase = computed(() => parseAgyModelId(forms.antigravity_cli?.default_model || 'default').base);

const agyAvailableEfforts = computed(() => agyModelCatalogMap.value.get(agySelectedBase.value) || []);

const agySelectedEffort = computed(() => {
  const parsed = parseAgyModelId(forms.antigravity_cli?.default_model || 'default');
  if (agyAvailableEfforts.value.length === 0) return '__default__';
  if (parsed.effort && agyAvailableEfforts.value.includes(parsed.effort)) return parsed.effort;
  return agyAvailableEfforts.value.includes('medium') ? 'medium' : agyAvailableEfforts.value[0];
});

function formatEffortLabel(effort: string): string {
  if (effort === 'low') return t('phase7.aiGateway.effortLow');
  if (effort === 'medium') return t('phase7.aiGateway.effortMedium');
  if (effort === 'high') return t('phase7.aiGateway.effortHigh');
  if (effort === 'xhigh') return t('phase7.aiGateway.effortXhigh');
  if (effort === 'max') return t('phase7.aiGateway.effortMax');
  return effort;
}

const agyEffortOptions = computed(() => {
  if (agyAvailableEfforts.value.length === 0) {
    return [{ value: '__default__', label: t('phase7.aiGateway.effortDefault') }];
  }
  return agyAvailableEfforts.value.map((e) => ({ value: e, label: formatEffortLabel(e) }));
});

function onAgyBaseChange(base: string) {
  const efforts = agyModelCatalogMap.value.get(base) || [];
  if (efforts.length === 0) {
    forms.antigravity_cli.default_model = base;
    return;
  }
  const currentEffort = parseAgyModelId(forms.antigravity_cli.default_model).effort;
  const nextEffort =
    currentEffort && efforts.includes(currentEffort)
      ? currentEffort
      : efforts.includes('medium')
        ? 'medium'
        : efforts[0];
  forms.antigravity_cli.default_model = `${base}-${nextEffort}`;
}

function onAgyEffortChange(effort: string) {
  if (!effort || effort === '__default__') {
    forms.antigravity_cli.default_model = agySelectedBase.value;
    return;
  }
  forms.antigravity_cli.default_model = `${agySelectedBase.value}-${effort}`;
}

async function fetchLiveModels(provider: AiProviderType, opts?: { silent?: boolean }) {
  if (!wid.value) return;
  fetchingModelsProvider.value = provider;
  try {
    const f = forms[provider];
    const res = await api.post<{
      ok: boolean;
      provider: AiProviderType;
      source: 'live' | 'catalog';
      models: string[];
      count: number;
      message?: string;
    }>(`/api/v1/workspaces/${wid.value}/ai/providers/${provider}/models`, {
      ...(f.api_key.trim() ? { api_key: f.api_key.trim() } : {}),
      ...(f.base_url.trim() ? { base_url: f.base_url.trim() } : {}),
    });
    if (Array.isArray(res?.models) && res.models.length > 0) {
      dynamicModels[provider] = res.models;
    }
    if (!opts?.silent) {
      if (res?.ok && res.source === 'live') {
        message.success(t('phase7.aiGateway.modelsLoaded', { count: res.count }));
      } else {
        message.warning(t('phase7.aiGateway.modelsFallback', { reason: res?.message || 'offline' }));
      }
    }
  } catch (e: any) {
    if (!opts?.silent) {
      message.error(e?.data?.message || e?.message || 'Failed to fetch models');
    }
  } finally {
    fetchingModelsProvider.value = null;
  }
}

const savedByProvider = computed<Record<string, AiProviderConfigDto>>(() => {
  const m: Record<string, AiProviderConfigDto> = {};
  for (const p of savedProviders.value) m[p.provider] = p;
  return m;
});

const mcpEndpointUrl = computed(() => `${api.apiBase}/mcp`);
const mcpClientSnippet = computed(() =>
  JSON.stringify(
    {
      mcpServers: {
        'roytable': {
          url: mcpEndpointUrl.value,
          headers: {
            'xc-token': '<YOUR_SCOPED_API_TOKEN>',
          },
        },
      },
    },
    null,
    2,
  ),
);

async function loadProviders() {
  if (!wid.value) return;
  const list = await api
    .get<AiProviderConfigDto[]>(`/api/v1/workspaces/${wid.value}/ai/providers`)
    .catch(() => []);
  savedProviders.value = list;
  for (const c of AI_PROVIDER_CATALOG) {
    if (forms[c.provider]) {
      forms[c.provider].is_default = false;
    }
  }
  let hasDefault = false;
  for (const p of list) {
    if (forms[p.provider]) {
      forms[p.provider].default_model = p.default_model;
      forms[p.provider].base_url = p.base_url || forms[p.provider].base_url;
      forms[p.provider].is_default = Boolean(p.is_default) && !hasDefault;
      if (forms[p.provider].is_default) hasDefault = true;
      forms[p.provider].is_active = p.is_active;
      forms[p.provider].api_key = '';
    }
  }
}

async function saveProvider(provider: AiProviderType) {
  savingProvider.value = provider;
  try {
    const f = forms[provider];
    await api.request(`/api/v1/workspaces/${wid.value}/ai/providers`, {
      method: 'PUT',
      body: JSON.stringify({
        provider,
        ...(f.api_key.trim() ? { api_key: f.api_key.trim() } : {}),
        default_model: f.default_model,
        base_url: f.base_url,
        is_default: f.is_default,
        is_active: f.is_active,
      }),
    });
    await loadProviders();
    message.success(t('phase7.aiGateway.savedSuccess', { provider }));
  } catch (e: any) {
    message.error(e?.data?.message || e?.message || 'Save failed');
  } finally {
    savingProvider.value = null;
  }
}

async function testProvider(provider: AiProviderType) {
  testingProvider.value = provider;
  try {
    const res = await api.post<AiTestConnectionResult>(
      `/api/v1/workspaces/${wid.value}/ai/providers/test`,
      { provider, model: forms[provider].default_model },
    );
    testResults[provider] = res;
  } catch (e: any) {
    testResults[provider] = {
      ok: false,
      provider,
      model: forms[provider].default_model,
      latencyMs: 0,
      message: e?.data?.message || e?.message || 'Test failed',
    };
  } finally {
    testingProvider.value = null;
  }
}

async function loadUsage() {
  if (!wid.value) return;
  const res = await api
    .get<AiUsageSummaryDto>(`/api/v1/workspaces/${wid.value}/ai/usage?days=30`)
    .catch(() => null);
  if (res) {
    usageSummary.value = res;
    guardrailForm.enabled = Boolean(res.guardrails?.enabled);
    guardrailForm.daily_request_limit =
      res.guardrails?.daily_request_limit !== undefined ? res.guardrails.daily_request_limit : null;
    guardrailForm.daily_token_limit =
      res.guardrails?.daily_token_limit !== undefined ? res.guardrails.daily_token_limit : null;
  }
}

async function saveGuardrails() {
  if (!wid.value) return;
  savingGuardrails.value = true;
  try {
    await api.request<AiGuardrailsDto>(`/api/v1/workspaces/${wid.value}/ai/guardrails`, {
      method: 'PUT',
      body: JSON.stringify({
        enabled: guardrailForm.enabled,
        daily_request_limit:
          guardrailForm.daily_request_limit === null || guardrailForm.daily_request_limit === ('' as any)
            ? null
            : Number(guardrailForm.daily_request_limit),
        daily_token_limit:
          guardrailForm.daily_token_limit === null || guardrailForm.daily_token_limit === ('' as any)
            ? null
            : Number(guardrailForm.daily_token_limit),
      }),
    });
    await loadUsage();
    message.success(t('phase7.usage.guardrailsSaved'));
  } catch (e: any) {
    message.error(e?.data?.message || e?.message || 'Failed to save guardrails');
  } finally {
    savingGuardrails.value = false;
  }
}

watch(activeTab, (tab) => {
  if (tab === 'usage') loadUsage();
});

async function loadMcp() {
  mcpInfo.value = await api.get('/mcp').catch(() => null);
  const rpc = await api
    .post<any>('/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} })
    .catch(() => null);
  mcpTools.value = rpc?.result?.tools || [];
}

onMounted(async () => {
  const user = authStore.initialized ? authStore.user : await authStore.fetchMe();
  if (!user) return router.replace('/signin');
  await Promise.all([
    workspaceStore.fetchWorkspaces().catch(() => {}),
    workspaceStore.loadWorkspace(wid.value).catch(() => {}),
    loadProviders(),
    loadUsage(),
    loadMcp(),
  ]);
  // Auto-load live Antigravity CLI models in the background so all 23+ models appear immediately
  fetchLiveModels('antigravity_cli', { silent: true });
});
</script>
