import { io, type Socket } from 'socket.io-client';
import type { PresenceCursorPayload } from '@nc/shared';

const CURSOR_COLORS = ['#ec4899', '#10b981', '#f59e0b', '#8b5cf6', '#06b6d4', '#ef4444'];

export function useRealtime(baseId: Ref<string>, tableId: Ref<string | undefined>, viewId: Ref<string | undefined>) {
  const { apiBase } = useApi();
  const authStore = useAuthStore();
  const viewStore = useViewStore();

  const connected = ref(false);
  const peers = ref<Record<string, PresenceCursorPayload>>({});
  const lastCommentEvent = ref<{ event: string; payload: any; ts: number } | null>(null);
  const lastNotification = ref<any>(null);

  let socket: Socket | null = null;

  const presenceCursors = computed(() => Object.values(peers.value));

  function myColor(): string {
    const uid = authStore.user?.id || 'local';
    let sum = 0;
    for (let i = 0; i < uid.length; i++) sum += uid.charCodeAt(i);
    return CURSOR_COLORS[sum % CURSOR_COLORS.length];
  }

  function joinRoom() {
    if (!socket || !baseId.value || !authStore.user) return;
    const payload: PresenceCursorPayload = {
      userId: authStore.user.id,
      displayName: authStore.user.display_name || authStore.user.email,
      color: myColor(),
      baseId: baseId.value,
      tableId: tableId.value,
      viewId: viewId.value,
    };
    socket.emit('presence:join', payload, (ack?: { peers?: Array<PresenceCursorPayload & { socketId: string }> }) => {
      if (ack?.peers) {
        const next: Record<string, PresenceCursorPayload> = {};
        for (const p of ack.peers) next[p.socketId] = p;
        peers.value = next;
      }
    });
  }

  function emitCursor(rowId: string | number, fieldId: string) {
    if (!socket || !connected.value || !baseId.value || !authStore.user) return;
    socket.emit('presence:cursor', {
      userId: authStore.user.id,
      displayName: authStore.user.display_name || authStore.user.email,
      color: myColor(),
      baseId: baseId.value,
      tableId: tableId.value,
      viewId: viewId.value,
      rowId,
      fieldId,
    });
  }

  function connect() {
    if (!import.meta.client || socket) return;
    socket = io(apiBase, {
      path: '/rt',
      transports: ['websocket', 'polling'],
      autoConnect: true,
    });

    socket.on('connect', () => {
      connected.value = true;
      joinRoom();
    });

    socket.on('disconnect', () => {
      connected.value = false;
    });

    socket.on('presence:join', (p: any) => {
      if (p?.socketId) peers.value = { ...peers.value, [p.socketId]: p };
    });

    socket.on('presence:cursor', (p: any) => {
      if (p?.socketId) peers.value = { ...peers.value, [p.socketId]: p };
    });

    socket.on('presence:leave', (p: any) => {
      if (p?.socketId && peers.value[p.socketId]) {
        const copy = { ...peers.value };
        delete copy[p.socketId];
        peers.value = copy;
      }
    });

    socket.on('record:created', (payload: any) => {
      if (!tableId.value || payload?.tableId === tableId.value) {
        viewStore.applyRealtimeRecord('record:created', payload);
      }
    });
    socket.on('record:updated', (payload: any) => {
      if (!tableId.value || payload?.tableId === tableId.value) {
        viewStore.applyRealtimeRecord('record:updated', payload);
      }
    });
    socket.on('record:deleted', (payload: any) => {
      if (!tableId.value || payload?.tableId === tableId.value) {
        viewStore.applyRealtimeRecord('record:deleted', payload);
      }
    });

    socket.on('comment:created', (payload: any) => {
      lastCommentEvent.value = { event: 'comment:created', payload, ts: Date.now() };
    });
    socket.on('comment:resolved', (payload: any) => {
      lastCommentEvent.value = { event: 'comment:resolved', payload, ts: Date.now() };
    });
    socket.on('notification:new', (payload: any) => {
      lastNotification.value = payload;
    });
  }

  function disconnect() {
    if (socket) {
      socket.disconnect();
      socket = null;
      connected.value = false;
      peers.value = {};
    }
  }

  watch([baseId, viewId, () => authStore.user?.id], () => {
    if (connected.value) joinRoom();
  });

  onMounted(connect);
  onBeforeUnmount(disconnect);

  return {
    connected,
    presenceCursors,
    lastCommentEvent,
    lastNotification,
    emitCursor,
  };
}
