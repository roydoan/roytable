<template>
  <aside
    class="nc-chat-panel shrink-0 h-full border-l flex flex-col text-xs"
    :style="{
      width: '420px',
      backgroundColor: 'var(--nc-bg-elevated)',
      borderColor: 'var(--nc-grid-line)',
      color: 'var(--nc-text-primary)',
      boxShadow: 'var(--elevation-medium)',
    }"
  >
    <!-- Top 48px Header with 28x28 Circular RoyAI Badge -->
    <header
      class="h-[48px] px-4 border-b flex items-center justify-between gap-2 shrink-0"
      :style="{ borderColor: 'var(--nc-border-subtle)' }"
    >
      <div class="flex items-center gap-2.5 font-semibold text-[14px] min-w-0">
        <span
          class="w-[28px] h-[28px] rounded-full flex items-center justify-center shrink-0"
          :style="{
            backgroundColor: 'var(--nc-nocoai-fab-bg)',
            color: 'var(--nc-nocoai-fab-text)',
          }"
        >
          <Sparkles class="w-4 h-4" />
        </span>
        <span class="truncate">{{ $t('shell.ai.title') }}</span>
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          class="nc-ai-skills-badge h-[24px] px-2 rounded-full border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors hover:border-[#166EE1]"
          :style="{
            backgroundColor: activeSkillsCount > 0 ? 'rgba(22, 110, 225, 0.1)' : 'var(--nc-bg-subtler)',
            borderColor: activeSkillsCount > 0 ? 'rgba(22, 110, 225, 0.35)' : 'var(--nc-border-subtle)',
            color: activeSkillsCount > 0 ? '#166EE1' : 'var(--nc-text-secondary)',
          }"
          :title="$t('settings.tabs.aiSkills')"
          @click="openAiSkillsSettings"
        >
          <span>✨ {{ $t('cleanup.aiSkillsCount', { count: activeSkillsCount }) }}</span>
        </button>
        <a-button size="small" @click="startNewSession">+ {{ $t('phase7.nocoAi.newChat') }}</a-button>
        <button type="button" class="nc-icon-btn" @click="closeDrawer">
          <X class="w-4 h-4" />
        </button>
      </div>
    </header>

    <!-- Mode Tabs: Chat Copilot / Formula Helper / Filter Helper -->
    <div class="px-3 py-2 border-b shrink-0" :style="{ borderColor: 'var(--nc-border-subtle)' }">
      <a-segmented
        v-model:value="activeMode"
        size="small"
        block
        :options="[
          { label: $t('phase7.nocoAi.chatTab'), value: 'chat' },
          { label: $t('phase7.nocoAi.formulaTab'), value: 'formula' },
          { label: $t('phase7.nocoAi.filterTab'), value: 'filter' },
        ]"
      />
    </div>

    <!-- MODE 1: NOCOAI TOOL-CALLING CHAT -->
    <template v-if="activeMode === 'chat'">
      <!-- Session Switcher & Delete Bar -->
      <div
        v-if="sessions.length > 0"
        class="px-3 py-1.5 border-b flex items-center gap-1.5 shrink-0"
        :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
      >
        <a-select
          :value="session?.id"
          size="small"
          class="flex-1 min-w-0"
          @change="(id: any) => switchSession(String(id))"
        >
          <a-select-option v-for="s in sessions" :key="s.id" :value="s.id">
            {{ s.title || 'RoyAI Session' }}
          </a-select-option>
        </a-select>
        <a-button
          v-if="session"
          size="small"
          danger
          type="text"
          :title="$t('common.delete')"
          @click="deleteCurrentSession"
        >
          ×
        </a-button>
      </div>

      <div ref="chatScrollEl" class="flex-1 overflow-y-auto p-3.5 space-y-3">
        <div
          v-if="messages.length === 0"
          class="p-4 rounded-[8px] border space-y-2.5"
          :style="{
            backgroundColor: 'var(--nc-bg-subtler)',
            borderColor: 'var(--nc-border-subtle)',
          }"
        >
          <div class="font-semibold text-[13.5px]">{{ $t('phase7.nocoAi.welcomeTitle') }}</div>
          <p class="m-0 leading-relaxed text-[12.5px]" :style="{ color: 'var(--nc-text-secondary)' }">
            {{ $t('phase7.nocoAi.welcomeDesc') }}
          </p>
          <div class="flex flex-wrap gap-1.5 pt-1">
            <button
              v-for="sample in quickPrompts"
              :key="sample"
              type="button"
              class="px-2.5 py-1 rounded-full border-0 text-[11.5px] font-medium cursor-pointer transition-opacity hover:opacity-85"
              :style="{ backgroundColor: 'var(--at-blue-light2)', color: '#1D1F25' }"
              @click="draftPrompt = sample"
            >
              {{ sample }}
            </button>
          </div>
        </div>

        <div
          v-for="msg in messages"
          :key="msg.id"
          class="space-y-2 min-w-0"
          :class="msg.role === 'user' ? 'text-right' : 'text-left'"
        >
          <div
            class="inline-block max-w-full min-w-0 overflow-hidden rounded-[8px] px-3.5 py-2.5 text-left leading-relaxed text-[13px]"
            :style="
              msg.role === 'user'
                ? { backgroundColor: 'var(--at-blue)', color: '#ffffff' }
                : { backgroundColor: 'var(--nc-bg-subtler)', border: '1px solid var(--nc-border-subtle)' }
            "
          >
            <div v-if="msg.role === 'user'" class="whitespace-pre-wrap">{{ msg.content }}</div>
            <!-- eslint-disable-next-line vue/no-v-html -->
            <div v-else class="nc-ai-md space-y-1.5" v-html="renderMarkdown(msg.content)" />

            <div
              v-if="msg.role === 'assistant' && msg.fallbackReason"
              class="mt-2 px-2.5 py-1.5 rounded-[6px] border text-[11px] leading-snug"
              :style="{
                borderColor: 'rgba(245, 158, 11, 0.5)',
                backgroundColor: 'rgba(245, 158, 11, 0.12)',
                color: '#b45309',
              }"
              data-testid="royai-fallback-banner"
            >
              ⚠️ {{ $t('phase7.nocoAi.fallbackBanner', { reason: msg.fallbackReason }) }}
            </div>

            <div
              v-if="msg.role === 'assistant' && msg.provider"
              class="mt-1.5 text-[10.5px] opacity-60 font-mono"
            >
              {{ msg.provider }}<span v-if="msg.model"> · {{ msg.model }}</span>
            </div>

            <!-- Subtle Tool Execution Status Pills -->
            <div v-if="msg.toolCalls?.length" class="mt-2 flex flex-wrap gap-1">
              <div
                v-for="(tc, idx) in msg.toolCalls"
                :key="idx"
                class="px-2 py-0.5 rounded-full text-[11px] font-mono inline-flex items-center gap-1.5"
                :style="{
                  backgroundColor: tc.ok ? 'var(--at-green-light2)' : 'var(--at-red-light2)',
                  color: '#1D1F25',
                }"
              >
                <span class="truncate max-w-[220px]">{{ tc.toolName }}</span>
                <span>{{ tc.requiresConfirmation ? '⚠️' : tc.ok ? '✓' : '✗' }}</span>
              </div>
            </div>

            <!-- Explicit Destructive Action Confirmation Box -->
            <div
              v-if="msg.pendingConfirmation && msg.pendingConfirmation.status === 'pending'"
              class="mt-2.5 p-2.5 rounded-xl border space-y-2"
              :style="{ borderColor: '#f59e0b', backgroundColor: 'rgba(245,158,11,0.1)' }"
            >
              <div class="font-semibold text-[#b45309]">
                ⚠️ {{ $t('phase7.nocoAi.confirmRequired') }}
              </div>
              <div class="text-[11px]">{{ msg.pendingConfirmation.summary }}</div>
              <div class="flex items-center gap-2">
                <a-button
                  size="small"
                  danger
                  type="primary"
                  :loading="confirmingId === msg.pendingConfirmation.confirmationId"
                  @click="resolveConfirmation(msg.pendingConfirmation.confirmationId, true)"
                >
                  {{ $t('phase7.nocoAi.confirmExecute') }}
                </a-button>
                <a-button
                  size="small"
                  @click="resolveConfirmation(msg.pendingConfirmation.confirmationId, false)"
                >
                  {{ $t('common.cancel') }}
                </a-button>
              </div>
            </div>
          </div>
        </div>

        <!-- Live SSE Streaming Progress & Token-by-Token Bubble -->
        <div v-if="isStreaming" class="text-left space-y-2 min-w-0">
          <div
            class="inline-block max-w-full min-w-0 overflow-hidden rounded-[8px] px-3.5 py-2.5 text-left leading-relaxed text-[13px] space-y-2"
            :style="{
              backgroundColor: 'var(--nc-bg-subtler)',
              border: '1px solid var(--nc-border-subtle)',
            }"
          >
            <div v-if="streamingSteps.length > 0" class="flex flex-wrap gap-1.5">
              <div
                v-for="(st, idx) in streamingSteps"
                :key="`${st.tool}-${idx}`"
                class="px-2 py-0.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1.5"
                :style="{
                  backgroundColor: !st.done
                    ? 'var(--at-blue-light2)'
                    : st.ok === false
                      ? 'var(--at-red-light2)'
                      : 'var(--at-green-light2)',
                  color: '#1D1F25',
                }"
              >
                <span v-if="!st.done" class="inline-block w-1.5 h-1.5 rounded-full bg-[#166EE1] animate-pulse" />
                <span v-else>{{ st.ok === false ? '✗' : '✓' }}</span>
                <span class="truncate max-w-[260px]">{{ st.label }}</span>
              </div>
            </div>
            <!-- eslint-disable-next-line vue/no-v-html -->
            <div v-if="streamingText" class="nc-ai-md space-y-1.5" v-html="renderMarkdown(streamingText)" />
            <div v-else-if="streamingSteps.length === 0" class="text-[12px] opacity-70">
              {{ $t('phase7.nocoAi.streamingThinking') }}
            </div>
          </div>
        </div>
      </div>

      <!-- Prompt Composer Footer -->
      <div class="p-3 border-t shrink-0" :style="{ borderColor: 'var(--nc-border-subtle)' }">
        <div
          class="rounded-[8px] border p-2.5 space-y-2"
          :style="{
            backgroundColor: 'var(--nc-bg-subtler)',
            borderColor: 'var(--nc-border-input)',
            boxShadow: 'var(--elevation-low)',
          }"
        >
          <textarea
            v-model="draftPrompt"
            rows="2"
            class="w-full bg-transparent border-0 outline-none resize-none text-[13px]"
            :style="{ color: 'var(--nc-text-primary)' }"
            :placeholder="$t('shell.ai.placeholder')"
            @keydown.enter.exact.prevent="sendChat"
          />
          <div class="flex items-center justify-between gap-2">
            <a-select
              v-model:value="selectedProvider"
              size="small"
              class="!min-w-[140px] max-w-[200px]"
              :bordered="false"
            >
              <a-select-option value="">{{ $t('phase7.nocoAi.providerDefault') }}</a-select-option>
              <a-select-option v-for="p in availableProviders" :key="p.provider" :value="p.provider">
                {{ p.title || p.provider }}
              </a-select-option>
            </a-select>
            <a-button size="small" type="primary" :loading="sending" @click="sendChat">
              {{ $t('phase7.nocoAi.send') }}
            </a-button>
          </div>
        </div>
      </div>
    </template>

    <!-- MODE 2: AI FORMULA HELPER -->
    <div v-else-if="activeMode === 'formula'" class="flex-1 overflow-y-auto p-4 space-y-3">
      <div class="font-semibold text-[13.5px]">{{ $t('phase7.nocoAi.formulaHelperTitle') }}</div>
      <a-textarea
        v-model:value="formulaPrompt"
        :rows="3"
        placeholder="e.g. Multiply Price by Quantity, or IF Amount > 1000 then High else Standard"
      />
      <a-button size="small" type="primary" block :loading="runningHelper" @click="runFormulaHelper">
        ✨ {{ $t('phase7.nocoAi.generateFormula') }}
      </a-button>
      <div
        v-if="formulaResult"
        class="p-3 rounded-[6px] border space-y-2"
        :style="{ backgroundColor: 'var(--nc-bg-subtler)', borderColor: 'var(--nc-border-subtle)' }"
      >
        <div class="flex items-start justify-between gap-2">
          <div class="font-mono font-semibold break-all" :style="{ color: 'var(--at-blue)' }">{{ formulaResult.formula }}</div>
          <a-button size="small" @click="copyText(formulaResult.formula)">
            {{ $t('phase7.nocoAi.copy') }}
          </a-button>
        </div>
        <div class="opacity-75">{{ formulaResult.explanation }}</div>
      </div>
    </div>

    <!-- MODE 3: AI FILTER HELPER -->
    <div v-else class="flex-1 overflow-y-auto p-4 space-y-3">
      <div class="font-semibold text-[13.5px]">{{ $t('phase7.nocoAi.filterHelperTitle') }}</div>
      <a-textarea
        v-model:value="filterPrompt"
        :rows="3"
        placeholder="e.g. Amount > 1000 and Status is Won"
      />
      <a-button size="small" type="primary" block :loading="runningHelper" @click="runFilterHelper">
        ✨ {{ $t('phase7.nocoAi.generateFilter') }}
      </a-button>
      <div v-if="filterResult" class="space-y-1.5">
        <div class="flex items-center justify-end gap-1.5">
          <a-button
            v-if="Array.isArray(filterResult.rules) && filterResult.rules.length > 0 && viewStore.activeView"
            size="small"
            type="primary"
            :loading="applyingFilter"
            @click="applyAiFilterToView"
          >
            {{ $t('common.apply') }}
          </a-button>
          <a-button size="small" @click="copyText(JSON.stringify(filterResult, null, 2))">
            {{ $t('phase7.nocoAi.copy') }}
          </a-button>
        </div>
        <pre
          class="p-3 rounded-[6px] font-mono text-[11px] overflow-x-auto m-0 border"
          :style="{ backgroundColor: 'var(--nc-bg-subtler)', borderColor: 'var(--nc-border-subtle)' }"
        >{{ JSON.stringify(filterResult, null, 2) }}</pre>
      </div>
    </div>
  </aside>
</template>

<script setup lang="ts">
import type { AiChatMessage, AiChatSessionDto, AiProviderConfigDto, AiProviderType } from '@nc/shared';
import { message } from 'ant-design-vue';
import { Sparkles, X } from 'lucide-vue-next';

const route = useRoute();
const router = useRouter();
const api = useApi();
const authStore = useAuthStore();
const baseStore = useBaseStore();
const viewStore = useViewStore();
const uiStore = useUiStore();

const activeMode = ref<'chat' | 'formula' | 'filter'>('chat');
const sessions = ref<AiChatSessionDto[]>([]);
const session = ref<AiChatSessionDto | null>(null);
const messages = ref<AiChatMessage[]>([]);
const chatScrollEl = ref<HTMLElement | null>(null);
const draftPrompt = ref('');
const sending = ref(false);
const isStreaming = ref(false);
const streamingText = ref('');
const streamingSteps = ref<Array<{ tool: string; label: string; done: boolean; ok?: boolean; summary?: string }>>([]);
const confirmingId = ref<string | null>(null);
const availableProviders = ref<AiProviderConfigDto[]>([]);
const selectedProvider = ref<string>('');

const formulaPrompt = ref('');
const formulaResult = ref<any>(null);
const filterPrompt = ref('');
const filterResult = ref<any>(null);
const runningHelper = ref(false);
const applyingFilter = ref(false);

function scrollChatToBottom() {
  nextTick(() => {
    if (chatScrollEl.value) {
      chatScrollEl.value.scrollTop = chatScrollEl.value.scrollHeight;
    }
  });
}

const { t, locale } = useI18n();
const quickPrompts = computed(() => [
  t('phase7.nocoAi.quickPrompt1'),
  t('phase7.nocoAi.quickPrompt2'),
  t('phase7.nocoAi.quickPrompt3'),
  t('phase7.nocoAi.quickPrompt4'),
]);

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderInlineMarkdown(escapedLine: string): string {
  return escapedLine
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
}

function renderMarkdown(raw: string): string {
  const lines = escapeHtml(String(raw || '')).split(/\r?\n/);
  const html: string[] = [];
  let inList = false;
  let inTable = false;

  const closeOpenBlocks = () => {
    if (inList) {
      html.push('</ul>');
      inList = false;
    }
    if (inTable) {
      html.push('</tbody></table></div>');
      inTable = false;
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      closeOpenBlocks();
      continue;
    }

    // Markdown table detection
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      if (inList) {
        html.push('</ul>');
        inList = false;
      }
      const cells = trimmed
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim());
      const isSeparator = cells.every((c) => /^:?-{2,}:?$/.test(c));
      if (!inTable) {
        const nextLine = (lines[i + 1] || '').trim();
        const nextIsSep =
          nextLine.startsWith('|') &&
          nextLine
            .slice(1, -1)
            .split('|')
            .every((c) => /^:?-{2,}:?$/.test(c.trim()));
        html.push('<div class="nc-ai-table-wrap"><table>');
        if (nextIsSep) {
          html.push(`<thead><tr>${cells.map((c) => `<th>${renderInlineMarkdown(c)}</th>`).join('')}</tr></thead><tbody>`);
          i++; // skip separator line
        } else {
          html.push(`<tbody><tr>${cells.map((c) => `<td>${renderInlineMarkdown(c)}</td>`).join('')}</tr>`);
        }
        inTable = true;
      } else if (!isSeparator) {
        html.push(`<tr>${cells.map((c) => `<td>${renderInlineMarkdown(c)}</td>`).join('')}</tr>`);
      }
      continue;
    }

    if (inTable) {
      html.push('</tbody></table></div>');
      inTable = false;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      closeOpenBlocks();
      const lvl = headingMatch[1].length;
      html.push(`<div class="nc-ai-h${lvl}">${renderInlineMarkdown(headingMatch[2])}</div>`);
      continue;
    }

    // Bullet lists
    const listMatch = trimmed.match(/^[-*•]\s+(.+)$/);
    if (listMatch) {
      if (!inList) {
        html.push('<ul>');
        inList = true;
      }
      html.push(`<li>${renderInlineMarkdown(listMatch[1])}</li>`);
      continue;
    }

    closeOpenBlocks();
    html.push(`<p>${renderInlineMarkdown(trimmed)}</p>`);
  }

  closeOpenBlocks();
  return html.join('');
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    message.success(t('pass2.copiedToClipboard'));
  } catch {
    message.warning(t('pass2.copyFailed'));
  }
}

async function loadProviders() {
  const wid = baseStore.currentBase?.workspace_id;
  if (!wid) return;
  const list = await api
    .get<AiProviderConfigDto[]>(`/api/v1/workspaces/${wid}/ai/providers`)
    .catch(() => []);
  availableProviders.value = list.filter((p) => p.is_active);
}

const activeSkillsCount = computed(() => {
  const display = (baseStore.currentBase?.data_display_json as Record<string, any>) || {};
  const list = Array.isArray(display.aiSkills) ? display.aiSkills : [];
  return list.filter((s: any) => s && s.enabled !== false && String(s.prompt || '').trim()).length;
});

function openAiSkillsSettings() {
  uiStore.openProjectSettings('skills');
  router.replace({ query: { ...route.query, settings: 'skills' } });
}

function closeDrawer() {
  uiStore.setAiPanelOpen(false);
  const nextQuery = { ...route.query };
  delete nextQuery.chat;
  router.replace({ query: nextQuery });
}

async function ensureSession() {
  const bid = (route.params.bid as string) || baseStore.currentBase?.id;
  if (!bid) return null;
  if (session.value && session.value.base_id === bid) return session.value;
  const list = await api.get<AiChatSessionDto[]>(`/api/v1/bases/${bid}/ai/sessions`).catch(() => []);
  sessions.value = list;
  if (list.length > 0) {
    session.value = list[0];
    messages.value = Array.isArray(list[0].messages_json) ? list[0].messages_json : [];
    scrollChatToBottom();
    return session.value;
  }
  return startNewSession();
}

async function startNewSession() {
  const bid = (route.params.bid as string) || baseStore.currentBase?.id;
  if (!bid) return null;
  const created = await api.post<AiChatSessionDto>(`/api/v1/bases/${bid}/ai/sessions`, {});
  sessions.value = [created, ...sessions.value.filter((x) => x.id !== created.id)];
  session.value = created;
  messages.value = [];
  return created;
}

async function switchSession(sessionId: string) {
  const found = sessions.value.find((s) => s.id === sessionId);
  if (!found) return;
  try {
    const full = await api.get<AiChatSessionDto>(`/api/v1/ai/sessions/${sessionId}`);
    session.value = full;
    messages.value = Array.isArray(full.messages_json) ? full.messages_json : [];
    scrollChatToBottom();
  } catch {
    session.value = found;
    messages.value = Array.isArray(found.messages_json) ? found.messages_json : [];
    scrollChatToBottom();
  }
}

async function deleteCurrentSession() {
  if (!session.value) return;
  const idToDelete = session.value.id;
  await api.request(`/api/v1/ai/sessions/${idToDelete}`, { method: 'DELETE' }).catch(() => {});
  sessions.value = sessions.value.filter((s) => s.id !== idToDelete);
  if (sessions.value.length > 0) {
    await switchSession(sessions.value[0].id);
  } else {
    session.value = null;
    messages.value = [];
  }
}

async function refreshBaseAndActiveView() {
  if (!baseStore.currentBase) return;
  await baseStore.loadBase(baseStore.currentBase.workspace_id, baseStore.currentBase.id);
  if (baseStore.activeTable?.id && viewStore.activeView?.id) {
    await viewStore.fetchViewRecords(
      baseStore.currentBase.id,
      baseStore.activeTable.id,
      viewStore.activeView.id,
    );
  }
}

async function sendChat() {
  if (!draftPrompt.value.trim() || sending.value) return;
  const s = await ensureSession();
  if (!s) return;
  const text = draftPrompt.value.trim();
  draftPrompt.value = '';
  sending.value = true;
  isStreaming.value = true;
  streamingText.value = '';
  streamingSteps.value = [];

  // Optimistic user bubble
  messages.value = [
    ...messages.value,
    {
      id: `local-${Date.now()}`,
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    },
  ];
  scrollChatToBottom();

  const payload = {
    message: text,
    activeTableId: baseStore.activeTable?.id,
    locale: locale.value,
    ...(selectedProvider.value ? { provider: selectedProvider.value as AiProviderType } : {}),
  };

  try {
    const resp = await fetch(`${api.apiBase}/api/v1/ai/sessions/${s.id}/messages/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        ...(authStore.token ? { Authorization: `Bearer ${authStore.token}` } : {}),
      },
      body: JSON.stringify(payload),
    });

    if (resp.status === 404 || !resp.body) {
      // Graceful fallback to non-streaming endpoint
      isStreaming.value = false;
      const res = await api.post<{ session: AiChatSessionDto }>(`/api/v1/ai/sessions/${s.id}/messages`, payload);
      session.value = res.session;
      sessions.value = [res.session, ...sessions.value.filter((x) => x.id !== res.session.id)];
      messages.value = Array.isArray(res.session.messages_json) ? res.session.messages_json : [];
      scrollChatToBottom();
      await refreshBaseAndActiveView();
      return;
    }

    if (!resp.ok) {
      const errBody = await resp.json().catch(() => ({}));
      throw new Error(errBody?.message || `HTTP ${resp.status}`);
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let receivedDone = false;

    const handleSseEvent = (eventName: string, rawData: string) => {
      if (!rawData) return;
      let parsed: any = null;
      try {
        parsed = JSON.parse(rawData);
      } catch {
        return;
      }

      if (eventName === 'tool_start') {
        streamingSteps.value = [
          ...streamingSteps.value,
          { tool: parsed.tool || 'tool', label: parsed.label || parsed.tool || 'Working...', done: false },
        ];
        scrollChatToBottom();
      } else if (eventName === 'tool_done') {
        const idx = [...streamingSteps.value]
          .reverse()
          .findIndex((st) => st.tool === parsed.tool && !st.done);
        if (idx >= 0) {
          const realIdx = streamingSteps.value.length - 1 - idx;
          streamingSteps.value[realIdx] = {
            ...streamingSteps.value[realIdx],
            done: true,
            ok: parsed.ok !== false,
            summary: parsed.summary,
            label: parsed.summary || streamingSteps.value[realIdx].label,
          };
        } else {
          streamingSteps.value = [
            ...streamingSteps.value,
            {
              tool: parsed.tool || 'tool',
              label: parsed.summary || parsed.tool || 'Done',
              done: true,
              ok: parsed.ok !== false,
            },
          ];
        }
        scrollChatToBottom();
      } else if (eventName === 'token') {
        streamingText.value += String(parsed.delta || '');
        scrollChatToBottom();
      } else if (eventName === 'done') {
        receivedDone = true;
        if (parsed.session) {
          session.value = parsed.session;
          sessions.value = [parsed.session, ...sessions.value.filter((x) => x.id !== parsed.session.id)];
          messages.value = Array.isArray(parsed.session.messages_json) ? parsed.session.messages_json : [];
        } else if (parsed.message) {
          messages.value = [...messages.value, parsed.message];
        }
        isStreaming.value = false;
        streamingText.value = '';
        streamingSteps.value = [];
        scrollChatToBottom();
      } else if (eventName === 'error') {
        message.error(parsed.message || t('pass2.aiStreamFailed'));
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() || '';
      for (const block of blocks) {
        const lines = block.split(/\r?\n/);
        let eventName = 'message';
        const dataLines: string[] = [];
        for (const line of lines) {
          if (line.startsWith('event:')) eventName = line.slice(6).trim();
          else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
        }
        if (dataLines.length > 0) {
          handleSseEvent(eventName, dataLines.join('\n'));
        }
      }
    }

    if (!receivedDone) {
      const refreshed = await api.get<AiChatSessionDto>(`/api/v1/ai/sessions/${s.id}`).catch(() => null);
      if (refreshed) {
        session.value = refreshed;
        messages.value = Array.isArray(refreshed.messages_json) ? refreshed.messages_json : [];
      }
    }

    await refreshBaseAndActiveView();
  } catch (e: any) {
    message.error(e?.data?.message || e?.message || t('pass2.aiRequestFailed'));
  } finally {
    isStreaming.value = false;
    sending.value = false;
  }
}

async function resolveConfirmation(confirmationId: string, approve: boolean) {
  if (!session.value) return;
  confirmingId.value = confirmationId;
  try {
    const res = await api.post<{ session: AiChatSessionDto }>(
      `/api/v1/ai/sessions/${session.value.id}/confirm`,
      { confirmationId, approve, locale: locale.value },
    );
    session.value = res.session;
    messages.value = Array.isArray(res.session.messages_json) ? res.session.messages_json : [];
    scrollChatToBottom();
    if (approve) {
      await refreshBaseAndActiveView();
    }
  } catch (e: any) {
    message.error(e?.data?.message || e?.message || t('pass2.aiConfirmFailed'));
  } finally {
    confirmingId.value = null;
  }
}

async function applyAiFilterToView() {
  const bid = baseStore.currentBase?.id;
  const tid = baseStore.activeTable?.id;
  const vid = viewStore.activeView?.id;
  const rules = filterResult.value?.rules;
  if (!bid || !tid || !vid || !Array.isArray(rules) || rules.length === 0) return;
  applyingFilter.value = true;
  try {
    for (const r of rules) {
      if (!r.fieldId) continue;
      await viewStore.addFilter(bid, tid, vid, {
        is_group: false,
        field_id: r.fieldId,
        comparison_op: r.op || 'eq',
        value_json: r.value,
        logical_op: filterResult.value?.logicalOp || 'and',
      });
    }
    message.success(`Applied ${rules.length} filter rule(s)`);
  } finally {
    applyingFilter.value = false;
  }
}

async function runFormulaHelper() {
  const bid = baseStore.currentBase?.id;
  const tid = baseStore.activeTable?.id;
  if (!bid || !tid || !formulaPrompt.value.trim()) return;
  runningHelper.value = true;
  try {
    formulaResult.value = await api.post(`/api/v1/bases/${bid}/tables/${tid}/ai/formula`, {
      prompt: formulaPrompt.value.trim(),
      ...(selectedProvider.value ? { provider: selectedProvider.value as AiProviderType } : {}),
    });
  } finally {
    runningHelper.value = false;
  }
}

async function runFilterHelper() {
  const bid = baseStore.currentBase?.id;
  const tid = baseStore.activeTable?.id;
  if (!bid || !tid || !filterPrompt.value.trim()) return;
  runningHelper.value = true;
  try {
    filterResult.value = await api.post(`/api/v1/bases/${bid}/tables/${tid}/ai/filter`, {
      prompt: filterPrompt.value.trim(),
      ...(selectedProvider.value ? { provider: selectedProvider.value as AiProviderType } : {}),
    });
  } finally {
    runningHelper.value = false;
  }
}

watch(
  () => [route.params.bid, baseStore.currentBase?.id],
  ([routeBid, storeBid]) => {
    const activeBid = (routeBid as string) || storeBid;
    if (!activeBid) return;
    if (session.value && session.value.base_id !== activeBid) {
      session.value = null;
      messages.value = [];
    }
    if (storeBid === activeBid) {
      ensureSession();
      loadProviders();
    }
  },
  { immediate: true },
);
</script>

<style scoped>
.nc-ai-md :deep(p) {
  margin: 0;
}
.nc-ai-md :deep(.nc-ai-h1),
.nc-ai-md :deep(.nc-ai-h2),
.nc-ai-md :deep(.nc-ai-h3) {
  font-weight: 700;
  margin-top: 4px;
}
.nc-ai-md :deep(.nc-ai-h1) {
  font-size: 13.5px;
}
.nc-ai-md :deep(.nc-ai-h2) {
  font-size: 13px;
}
.nc-ai-md :deep(.nc-ai-h3) {
  font-size: 12.5px;
}
.nc-ai-md :deep(ul) {
  margin: 2px 0;
  padding-left: 16px;
}
.nc-ai-md :deep(li) {
  margin: 2px 0;
}
.nc-ai-md :deep(code) {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  padding: 1px 4px;
  border-radius: 4px;
  background: rgba(22, 110, 225, 0.1);
}
.nc-ai-md :deep(.nc-ai-table-wrap) {
  display: block;
  max-width: 100%;
  overflow-x: auto;
  margin: 4px 0;
}
.nc-ai-md :deep(table) {
  width: 100%;
  border-collapse: collapse;
  font-size: 11px;
}
.nc-ai-md :deep(th),
.nc-ai-md :deep(td) {
  border: 1px solid var(--nc-border-subtle);
  padding: 3px 6px;
  text-align: left;
  white-space: nowrap;
}
.nc-ai-md :deep(th) {
  font-weight: 600;
  background: rgba(148, 163, 184, 0.12);
}
</style>
