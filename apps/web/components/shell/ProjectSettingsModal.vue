<template>
  <a-modal
    v-model:open="uiStore.projectSettingsOpen"
    :footer="null"
    :closable="false"
    :width="960"
    :body-style="{ padding: '0px' }"
    centered
    @cancel="handleClose"
  >
    <div
      class="flex h-[620px] rounded-xl overflow-hidden border"
      :style="{
        backgroundColor: 'var(--nc-bg-elevated)',
        borderColor: 'var(--nc-border-subtle)',
        color: 'var(--nc-text-primary)',
      }"
    >
      <!-- Left Rail: Project Settings Tabs -->
      <aside
        class="w-[240px] shrink-0 border-r overflow-y-auto p-3 space-y-4"
        :style="{
          backgroundColor: 'var(--color-gray-50)',
          borderColor: 'var(--nc-border-subtle)',
        }"
      >
        <div class="px-2 flex items-center justify-between">
          <span class="text-sm font-semibold">{{ $t('settings.title') }}</span>
        </div>

        <div v-for="group in groupedTabs" :key="group.key" class="space-y-0.5">
          <div
            class="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-wider"
            :style="{ color: 'var(--nc-text-muted)' }"
          >
            {{ $t(`settings.groups.${group.key}`) }}
          </div>
          <button
            v-for="tab in group.tabs"
            :key="tab.slug"
            type="button"
            class="w-full text-left px-2.5 py-1.5 rounded-md border-0 text-[13px] font-medium cursor-pointer transition-colors"
            :style="
              uiStore.projectSettingsTab === tab.slug
                ? { backgroundColor: 'var(--nc-sidebar-active-bg)', color: '#166EE1' }
                : { backgroundColor: 'transparent', color: 'var(--nc-text-secondary)' }
            "
            @click="selectTab(tab.slug)"
          >
            {{ $t(tab.i18nKey) }}
          </button>
        </div>
      </aside>

      <!-- Right Content Area -->
      <section class="flex-1 flex flex-col min-w-0">
        <header
          class="h-[52px] px-5 border-b flex items-center justify-between shrink-0"
          :style="{ borderColor: 'var(--nc-border-subtle)' }"
        >
          <div class="font-semibold text-[15px]">
            {{ activeTabMeta ? $t(activeTabMeta.i18nKey) : $t('settings.title') }}
          </div>
          <button type="button" class="nc-icon-btn" @click="handleClose">
            <X class="w-4 h-4" />
          </button>
        </header>

        <div class="flex-1 overflow-y-auto p-5 space-y-4">
          <!-- TAB: MEMBERS (Private Project & Base Role Overrides) -->
          <SettingsBaseMembersPanel v-if="uiStore.projectSettingsTab === 'members'" />

          <!-- TAB: DATA PERMISSIONS (Base Overview + Granular ACL Matrix) -->
          <div v-else-if="uiStore.projectSettingsTab === 'permissions'" class="space-y-4">
            <SettingsBaseEnterprisePanels tab="permissions-overview" />
            <ToolsPermissionsTool />
          </div>

          <!-- TAB: EXTERNAL DATABASE CONNECTOR (PG/MySQL/SQLite/MSSQL + Safe Sync) -->
          <SettingsExternalDbPanel v-else-if="uiStore.projectSettingsTab === 'data-sources'" />

          <!-- TAB: SYNC MANAGER (RoyTable, Calendar ICS, App & Custom HTTP Syncs) -->
          <SyncManager v-else-if="uiStore.projectSettingsTab === 'syncs'" />

          <!-- TAB: SNAPSHOTS (Point-in-Time Backup & Restore) -->
          <SettingsSnapshotsPanel v-else-if="uiStore.projectSettingsTab === 'snapshots'" />

          <!-- TAB: TRASH RETENTION & PROJECT TRASH -->
          <SettingsTrashPanel v-else-if="uiStore.projectSettingsTab === 'record-trash'" />

          <!-- TAB: FINE-GRAINED SCOPED API TOKENS -->
          <div v-else-if="uiStore.projectSettingsTab === 'api-tokens'" class="space-y-4">
            <div class="p-3 rounded-xl border space-y-2.5 text-xs" :style="{ borderColor: 'var(--nc-border-subtle)' }">
              <div class="flex gap-2">
                <a-input
                  v-model:value="newTokenName"
                  :placeholder="$t('settings.apiTokens.namePlaceholder')"
                  @press-enter="createToken"
                />
                <a-button type="primary" :loading="creatingToken" @click="createToken">
                  {{ $t('settings.apiTokens.create') }}
                </a-button>
              </div>
              <div class="flex flex-wrap items-center gap-3">
                <a-checkbox v-model:checked="tokenAllScope">
                  {{ $t('phase4.tokens.fullAccess') }}
                </a-checkbox>
                <template v-if="!tokenAllScope">
                  <a-checkbox-group v-model:value="tokenActions" :options="['read', 'create', 'update', 'delete', 'schema', 'export']" />
                </template>
              </div>
            </div>

            <div
              v-if="justCreatedToken"
              class="p-3 rounded-lg border space-y-1.5"
              :style="{
                backgroundColor: 'var(--color-gray-50)',
                borderColor: '#166EE1',
              }"
            >
              <div class="text-xs font-semibold text-[#166EE1]">
                {{ $t('settings.apiTokens.createdOnceNotice') }}
              </div>
              <div class="flex items-center gap-2">
                <code class="flex-1 text-xs font-mono break-all select-all">
                  {{ justCreatedToken }}
                </code>
                <a-button size="small" @click="copyToken(justCreatedToken)">
                  {{ $t('common.copy') }}
                </a-button>
              </div>
            </div>

            <div class="space-y-2">
              <div
                v-for="tok in baseStore.apiTokens"
                :key="tok.id"
                class="flex items-center justify-between p-3 rounded-lg border"
                :style="{ borderColor: 'var(--nc-border-subtle)' }"
              >
                <div>
                  <div class="text-[13px] font-semibold flex items-center gap-2">
                    <span>{{ tok.name }}</span>
                    <a-tag v-if="tok.scopes_json?.all" color="blue" class="!m-0">{{ $t('phase4.tokens.fullAccess') }}</a-tag>
                    <a-tag v-else color="purple" class="!m-0">
                      {{ (tok.scopes_json?.actions || []).join(', ') || $t('cleanup.scoped') }}
                    </a-tag>
                  </div>
                  <div class="text-xs font-mono" :style="{ color: 'var(--nc-text-muted)' }">
                    {{ tok.token_prefix }}••••••••
                  </div>
                </div>
                <a-button danger size="small" @click="revokeToken(tok.id)">
                  {{ $t('settings.apiTokens.revoke') }}
                </a-button>
              </div>
              <div
                v-if="baseStore.apiTokens.length === 0"
                class="text-xs py-6 text-center"
                :style="{ color: 'var(--nc-text-muted)' }"
              >
                {{ $t('common.empty') }}
              </div>
            </div>
          </div>

          <!-- TAB: PROJECT TYPE (Wired to bases.title, color, icon, is_private) -->
          <div v-else-if="uiStore.projectSettingsTab === 'base-type'" class="space-y-4">
            <div class="p-4 rounded-xl border space-y-4" :style="{ borderColor: 'var(--nc-border-subtle)' }">
              <div class="flex items-center justify-between gap-3">
                <div class="flex items-center gap-3 min-w-0">
                  <span
                    class="w-10 h-10 rounded-[8px] flex items-center justify-center text-white font-bold text-base shrink-0 shadow-sm"
                    :style="{ backgroundColor: baseColorDraft }"
                  >
                    <component
                      :is="resolveBaseIconComponent(baseIconDraft)"
                      v-if="resolveBaseIconComponent(baseIconDraft)"
                      class="w-5 h-5"
                    />
                    <span v-else>{{ (baseTitleDraft || 'R').slice(0, 1).toUpperCase() }}</span>
                  </span>
                  <div class="font-semibold text-sm truncate">{{ $t('workspace.renameProject') }}</div>
                </div>
                <a-button type="primary" :loading="savingBaseMeta" @click="saveBaseIdentity">
                  {{ $t('common.save') }}
                </a-button>
              </div>

              <a-input v-model:value="baseTitleDraft" @press-enter="saveBaseIdentity" />

              <!-- 30 Curated Airtable-style Color Swatches (3x10 grid) -->
              <div class="space-y-1.5">
                <div class="text-xs font-medium opacity-75">{{ $t('p1.baseAppearance.colorLabel') }}</div>
                <div class="grid grid-cols-10 gap-1.5">
                  <button
                    v-for="c in BASE_APPEARANCE_COLORS"
                    :key="c"
                    type="button"
                    class="w-7 h-7 rounded-[6px] border-2 cursor-pointer flex items-center justify-center transition-transform hover:scale-110"
                    :style="{
                      backgroundColor: c,
                      borderColor: baseColorDraft === c ? 'var(--nc-text-primary)' : 'transparent',
                    }"
                    @click="baseColorDraft = c"
                  >
                    <Check v-if="baseColorDraft === c" class="w-3.5 h-3.5 text-white" :stroke-width="2.5" />
                  </button>
                </div>
              </div>

              <!-- Searchable Base Icon Picker -->
              <div class="space-y-2">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-medium opacity-75">{{ $t('p1.baseAppearance.iconLabel') }}</span>
                  <a-input
                    v-model:value="baseIconSearch"
                    size="small"
                    style="width: 180px"
                    :placeholder="$t('p1.baseAppearance.searchIcons')"
                    allow-clear
                  />
                </div>
                <div class="grid grid-cols-9 gap-1.5 max-h-[144px] overflow-y-auto p-1">
                  <button
                    type="button"
                    class="h-8 rounded-[6px] border text-[11px] font-bold cursor-pointer flex items-center justify-center transition-colors"
                    :style="
                      !baseIconDraft || baseIconDraft === 'letter'
                        ? { backgroundColor: baseColorDraft, color: '#ffffff', borderColor: baseColorDraft }
                        : { backgroundColor: 'var(--nc-bg-subtler)', color: 'var(--nc-text-secondary)', borderColor: 'var(--nc-border-subtle)' }
                    "
                    :title="$t('p1.baseAppearance.defaultLetter')"
                    @click="baseIconDraft = 'letter'"
                  >
                    {{ (baseTitleDraft || 'R').slice(0, 1).toUpperCase() }}
                  </button>
                  <button
                    v-for="ic in filteredBaseIcons"
                    :key="ic.id"
                    type="button"
                    class="h-8 rounded-[6px] border cursor-pointer flex items-center justify-center transition-colors"
                    :style="
                      baseIconDraft === ic.id
                        ? { backgroundColor: baseColorDraft, color: '#ffffff', borderColor: baseColorDraft }
                        : { backgroundColor: 'var(--nc-bg-subtler)', color: 'var(--nc-text-secondary)', borderColor: 'var(--nc-border-subtle)' }
                    "
                    :title="ic.label"
                    @click="baseIconDraft = ic.id"
                  >
                    <component :is="ic.component" class="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            <div
              class="p-4 rounded-xl border cursor-pointer"
              :style="{
                borderColor: !baseStore.currentBase?.is_private
                  ? '#166EE1'
                  : 'var(--nc-border-subtle)',
              }"
              @click="setPrivacy(false)"
            >
              <div class="font-semibold text-sm">{{ $t('settings.projectType.publicLabel') }}</div>
              <div class="text-xs mt-1" :style="{ color: 'var(--nc-text-muted)' }">
                {{ $t('settings.projectType.publicDesc') }}
              </div>
            </div>
            <div
              class="p-4 rounded-xl border cursor-pointer"
              :style="{
                borderColor: baseStore.currentBase?.is_private
                  ? '#166EE1'
                  : 'var(--nc-border-subtle)',
              }"
              @click="setPrivacy(true)"
            >
              <div class="font-semibold text-sm">{{ $t('settings.projectType.privateLabel') }}</div>
              <div class="text-xs mt-1" :style="{ color: 'var(--nc-text-muted)' }">
                {{ $t('settings.projectType.privateDesc') }}
              </div>
            </div>
          </div>

          <!-- TAB: VARIABLES (Wired to bases.variables_json) -->
          <div v-else-if="uiStore.projectSettingsTab === 'variables'" class="space-y-3">
            <div class="flex gap-2">
              <a-input v-model:value="varKey" :placeholder="$t('settings.variables.addKey')" />
              <a-input v-model:value="varVal" :placeholder="$t('settings.variables.addValue')" />
              <a-button type="primary" @click="addVariable">
                {{ $t('settings.variables.add') }}
              </a-button>
            </div>
            <div class="space-y-2">
              <div
                v-for="(val, key) in baseStore.currentBase?.variables_json || {}"
                :key="key"
                class="flex items-center justify-between px-3 py-2 rounded-lg border text-xs"
                :style="{ borderColor: 'var(--nc-border-subtle)' }"
              >
                <span class="font-mono font-semibold">{{ key }}</span>
                <span class="font-mono" :style="{ color: 'var(--nc-text-secondary)' }">
                  {{ val }}
                </span>
                <a-button size="small" danger @click="removeVariable(String(key))">
                  {{ $t('common.delete') }}
                </a-button>
              </div>
            </div>
          </div>

          <!-- TAB: AI SKILLS (Base-scoped Prompt Skills CRUD — wired live into RoyAI) -->
          <SettingsBaseEnterprisePanels v-else-if="uiStore.projectSettingsTab === 'skills'" tab="skills" />
        </div>
      </section>
    </div>
  </a-modal>
</template>

<script setup lang="ts">
import { Check, X } from 'lucide-vue-next';
import { PROJECT_SETTINGS_TABS, type ProjectSettingsSlug } from '@nc/shared';
import { message } from 'ant-design-vue';
import {
  BASE_APPEARANCE_COLORS,
  BASE_ICON_OPTIONS,
  resolveBaseIconComponent,
} from '~/utils/baseIcons';

const uiStore = useUiStore();
const baseStore = useBaseStore();
const route = useRoute();
const router = useRouter();

const newTokenName = ref('');
const creatingToken = ref(false);
const justCreatedToken = ref<string | null>(null);
const tokenAllScope = ref(true);
const tokenActions = ref<string[]>(['read']);
const varKey = ref('');
const varVal = ref('');
const baseTitleDraft = ref('');
const baseColorDraft = ref('#166EE1');
const baseIconDraft = ref('letter');
const baseIconSearch = ref('');
const savingBaseMeta = ref(false);

const filteredBaseIcons = computed(() => {
  const q = baseIconSearch.value.trim().toLowerCase();
  if (!q) return BASE_ICON_OPTIONS;
  return BASE_ICON_OPTIONS.filter(
    (ic) => ic.label.toLowerCase().includes(q) || ic.id.toLowerCase().includes(q),
  );
});

watch(
  () => [uiStore.projectSettingsOpen, baseStore.currentBase?.id],
  () => {
    if (baseStore.currentBase) {
      baseTitleDraft.value = baseStore.currentBase.title || '';
      baseColorDraft.value = baseStore.currentBase.color || '#166EE1';
      baseIconDraft.value = baseStore.currentBase.icon || 'letter';
    }
  },
  { immediate: true },
);

async function saveBaseIdentity() {
  if (!baseStore.currentBase || !baseTitleDraft.value.trim()) return;
  savingBaseMeta.value = true;
  try {
    const api = useApi();
    const updated = await api.patch<any>(`/api/v1/bases/${baseStore.currentBase.id}`, {
      title: baseTitleDraft.value.trim(),
      color: baseColorDraft.value,
      icon: baseIconDraft.value,
    });
    baseStore.currentBase.title = updated?.title || baseTitleDraft.value.trim();
    baseStore.currentBase.color = updated?.color || baseColorDraft.value;
    baseStore.currentBase.icon = updated?.icon || baseIconDraft.value;
    message.success('Project updated');
  } finally {
    savingBaseMeta.value = false;
  }
}

const groupOrder = ['access', 'data', 'developer', 'admin', 'ai', 'general'] as const;

const groupedTabs = computed(() =>
  groupOrder.map((key) => ({
    key,
    tabs: PROJECT_SETTINGS_TABS.filter((t) => t.group === key),
  })),
);

const activeTabMeta = computed(() =>
  PROJECT_SETTINGS_TABS.find((t) => t.slug === uiStore.projectSettingsTab),
);

function selectTab(slug: ProjectSettingsSlug) {
  uiStore.projectSettingsTab = slug;
  router.replace({ query: { ...route.query, settings: slug } });
}

function handleClose() {
  uiStore.closeProjectSettings();
  const nextQuery = { ...route.query };
  delete nextQuery.settings;
  router.replace({ query: nextQuery });
}

async function createToken() {
  const wid = route.params.wid as string;
  const bid = (route.params.bid as string) || null;
  if (!wid || !newTokenName.value.trim()) return;
  creatingToken.value = true;
  try {
    const api = useApi();
    const scopes_json = tokenAllScope.value
      ? { all: true }
      : { all: false, baseIds: bid ? [bid] : undefined, actions: tokenActions.value };
    const created = await api.request<any>(`/api/v1/workspaces/${wid}/tokens`, {
      method: 'POST',
      body: { name: newTokenName.value.trim(), base_id: bid, scopes_json },
    });
    baseStore.apiTokens.unshift(created);
    justCreatedToken.value = created.token || null;
    newTokenName.value = '';
    message.success('API token created');
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to create token');
  } finally {
    creatingToken.value = false;
  }
}

async function revokeToken(tokenId: string) {
  const wid = route.params.wid as string;
  if (!wid) return;
  await baseStore.revokeApiToken(wid, tokenId);
  message.success('Token revoked');
}

async function copyToken(value: string) {
  await navigator.clipboard.writeText(value);
  message.success('Copied');
}

async function setPrivacy(isPrivate: boolean) {
  if (!baseStore.currentBase) return;
  await baseStore.updateBaseSettings(baseStore.currentBase.id, { is_private: isPrivate });
  message.success('Updated project privacy');
}

async function addVariable() {
  if (!baseStore.currentBase || !varKey.value.trim()) return;
  const nextVars = {
    ...(baseStore.currentBase.variables_json || {}),
    [varKey.value.trim()]: varVal.value,
  };
  await baseStore.updateBaseSettings(baseStore.currentBase.id, { variables_json: nextVars });
  varKey.value = '';
  varVal.value = '';
}

async function removeVariable(key: string) {
  if (!baseStore.currentBase) return;
  const nextVars = { ...(baseStore.currentBase.variables_json || {}) };
  delete nextVars[key];
  await baseStore.updateBaseSettings(baseStore.currentBase.id, { variables_json: nextVars });
}
</script>
