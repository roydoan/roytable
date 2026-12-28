<template>
  <div
    class="h-screen w-screen flex items-center justify-center"
    :style="{ backgroundColor: 'var(--nc-bg-canvas)', color: 'var(--nc-text-primary)' }"
  >
    <a-spin size="large" />
  </div>
</template>

<script setup lang="ts">
const authStore = useAuthStore();
const workspaceStore = useWorkspaceStore();
const router = useRouter();

onMounted(async () => {
  let user = authStore.initialized ? authStore.user : await authStore.fetchMe();
  if (!user && authStore.lastAuthError === 'transient') {
    await new Promise((r) => setTimeout(r, 600));
    user = await authStore.fetchMe();
  }
  if (!user) {
    if (authStore.lastAuthError === 'unauthorized' && !authStore.isLocalMode) {
      await router.replace('/signin');
    }
    return;
  }

  try {
    const list = await workspaceStore.fetchWorkspaces();
    if (list.length > 0) {
      await router.replace(`/${list[0].id}`);
    } else {
      const ws = await workspaceStore.createWorkspace(`${user.display_name}'s Workspace`);
      await router.replace(`/${ws.id}`);
    }
  } catch (err: any) {
    const status = err?.statusCode ?? err?.status ?? err?.response?.status;
    if (status === 401 && !authStore.isLocalMode) {
      await router.replace('/signin');
    }
  }
});
</script>
