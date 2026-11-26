import { useSyncExternalStore } from 'react';
import { io } from 'socket.io-client';
import { API_BASE_URL, getStoredToken } from '../api/client.js';

const MAX_EVENT_FEED = 40;

let socketInstance = null;
let heartbeatTimer = null;
let activeConfigKey = '';

const listeners = new Set();

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

function setState(partialOrUpdater) {
  const patch =
    typeof partialOrUpdater === 'function'
      ? partialOrUpdater(storeState)
      : partialOrUpdater;

  if (!patch || typeof patch !== 'object') return;
  storeState = { ...storeState, ...patch };
  notifyListeners();
}

function appendFeed(type, message, meta = null) {
  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    message,
    meta,
    timestamp: new Date().toISOString(),
  };

  setState((prev) => ({
    eventFeed: [entry, ...prev.eventFeed].slice(0, MAX_EVENT_FEED),
  }));
}

function upsertOrderInList(orders, nextOrder) {
  if (!nextOrder?.id) return orders;
  const idx = orders.findIndex((o) => o.id === nextOrder.id);
  if (idx === -1) {
    return [nextOrder, ...orders];
  }
  const copy = [...orders];
  copy[idx] = nextOrder;
  return copy;
}

function upsertStationInList(stations, nextStation) {
  if (!nextStation?.stationCode) return stations;
  const idx = stations.findIndex(
    (s) => s.stationCode === nextStation.stationCode
  );
  if (idx === -1) {
    return [...stations, nextStation];
  }
  const copy = [...stations];
  copy[idx] = nextStation;
  return copy;
}

function stopHeartbeat() {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
}

function startHeartbeat() {
  stopHeartbeat();
  heartbeatTimer = setInterval(() => {
    if (socketInstance?.connected) {
      socketInstance.emit('station:heartbeat');
    }
  }, 25000);
}

const actions = {
  connect({
    stationCode = 'PC-COUNTER-01',
    role = 'ADMIN_PC',
    name = 'Main Counter PC & Print Station',
    token = undefined,
  } = {}) {
    const resolvedToken =
      token !== undefined ? token : role === 'ADMIN_PC' ? getStoredToken() : null;
    const nextConfigKey = `${stationCode}::${role}::${resolvedToken || ''}`;

    if (socketInstance && activeConfigKey === nextConfigKey) {
      if (!socketInstance.connected && !storeState.isConnecting) {
        setState({ isConnecting: true });
        socketInstance.connect();
      }
      return socketInstance;
    }

    if (socketInstance) {
      stopHeartbeat();
      socketInstance.removeAllListeners();
      socketInstance.disconnect();
      socketInstance = null;
    }

    activeConfigKey = nextConfigKey;
    setState({ isConnecting: true, lastError: null });

    const socket = io(API_BASE_URL || undefined, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1200,
      reconnectionDelayMax: 5000,
      auth: resolvedToken ? { token: resolvedToken } : undefined,
    });

    socketInstance = socket;

    const registerStation = () => {
      socket.emit(
        'station:register',
        { stationCode, role, name },
        (ack) => {
          if (ack?.ok && ack.station) {
            setState((prev) => ({
              station: ack.station,
              stations: upsertStationInList(prev.stations, ack.station),
            }));
          }
        }
      );
    };

    socket.on('connect', () => {
      setState({
        isConnected: true,
        isConnecting: false,
        socketId: socket.id,
        lastError: null,
      });
      registerStation();
      startHeartbeat();
      appendFeed('system', `Connected as ${stationCode} (${role})`);
    });

    socket.on('connect_error', (err) => {
      setState({
        isConnected: false,
        isConnecting: false,
        lastError: err?.message || 'Socket connection error',
      });
    });

    socket.on('disconnect', (reason) => {
      stopHeartbeat();
      setState({
        isConnected: false,
        isConnecting: false,
        socketId: null,
      });
      appendFeed('system', `Disconnected (${reason})`);
    });

    socket.on('station:registered', (payload) => {
      if (payload?.station) {
        setState((prev) => ({
          station: payload.station,
          stations: upsertStationInList(prev.stations, payload.station),
        }));
      }
    });

    socket.on('station:snapshot', (payload) => {
      if (Array.isArray(payload?.stations)) {
        setState({ stations: payload.stations });
      }
    });

    socket.on('station:status_changed', (payload) => {
      if (!payload?.station) return;
      setState((prev) => ({
        stations: upsertStationInList(prev.stations, payload.station),
      }));
      appendFeed(
        'station',
        `${payload.station.stationCode} is now ${
          payload.station.isOnline ? 'online' : 'offline'
        }`,
        payload.station
      );
    });

    socket.on('selection:snapshot', (payload) => {
      const nextDrafts = {};
      for (const draft of payload?.drafts || []) {
        if (draft?.stationId) {
          nextDrafts[draft.stationId] = draft;
        }
      }

      setState({
        liveOrders: Array.isArray(payload?.orders) ? payload.orders : [],
        stations: Array.isArray(payload?.stations)
          ? payload.stations
          : storeState.stations,
        liveDrafts: nextDrafts,
      });
    });

    socket.on('order:created', (payload) => {
      const order = payload?.order;
      if (!order) return;
      setState((prev) => ({
        liveOrders: upsertOrderInList(prev.liveOrders, order),
      }));
      appendFeed(
        'order_created',
        `New selection ${order.orderCode} (${order.priority}) from ${
          order.stationId || 'kiosk'
        }`,
        order
      );
    });

    socket.on('order:updated', (payload) => {
      const order = payload?.order;
      if (!order) return;
      setState((prev) => ({
        liveOrders: upsertOrderInList(prev.liveOrders, order),
      }));
      appendFeed('order_updated', `Updated selection ${order.orderCode}`, order);
    });

    socket.on('order:status_changed', (payload) => {
      const order = payload?.order;
      if (!order) return;
      setState((prev) => ({
        liveOrders: upsertOrderInList(prev.liveOrders, order),
      }));
      appendFeed(
        'order_status',
        `${order.orderCode}: ${payload.fromStatus || ''} → ${payload.toStatus}`,
        order
      );
    });

    socket.on('order:deleted', (payload) => {
      const orderId = payload?.orderId;
      if (!orderId) return;
      setState((prev) => ({
        liveOrders: prev.liveOrders.filter((o) => o.id !== orderId),
      }));
      appendFeed('order_deleted', `Removed draft selection ${orderId}`);
    });

    socket.on('kiosk:cart_sync', (payload) => {
      if (!payload?.stationId) return;
      setState((prev) => {
        const nextDrafts = { ...prev.liveDrafts };
        if (payload.draft) {
          nextDrafts[payload.stationId] = payload;
        } else {
          delete nextDrafts[payload.stationId];
        }
        return { liveDrafts: nextDrafts };
      });
    });

    socket.on('kiosk:cart_clear', (payload) => {
      const stationId = payload?.stationId;
      if (!stationId) return;
      setState((prev) => {
        const nextDrafts = { ...prev.liveDrafts };
        delete nextDrafts[stationId];
        return { liveDrafts: nextDrafts };
      });
    });

    socket.on('catalog:updated', (payload) => {
      setState({ lastCatalogUpdateAt: Date.now() });
      appendFeed(
        'catalog',
        `Catalog ${payload?.action || 'updated'}: ${payload?.entity || 'item'}`
      );
    });

    socket.on('stock:updated', (payload) => {
      setState({ lastStockUpdate: payload });
    });

    socket.on('server:error', (payload) => {
      if (payload?.message) {
        setState({ lastError: payload.message });
        appendFeed('error', payload.message);
      }
    });

    return socket;
  },

  disconnect() {
    stopHeartbeat();
    activeConfigKey = '';
    if (socketInstance) {
      socketInstance.removeAllListeners();
      socketInstance.disconnect();
      socketInstance = null;
    }
    setState({
      isConnected: false,
      isConnecting: false,
      socketId: null,
      station: null,
    });
  },

  getSocket() {
    return socketInstance;
  },

  requestSnapshot() {
    return new Promise((resolve, reject) => {
      if (!socketInstance?.connected) {
        reject(new Error('Socket is not connected'));
        return;
      }
      socketInstance.emit('selection:request_snapshot', {}, (ack) => {
        if (!ack?.ok) {
          reject(new Error(ack?.message || 'Failed to load live snapshot'));
          return;
        }
        resolve(ack);
      });
    });
  },

  emitCartSync(payload) {
    if (!socketInstance?.connected) return false;
    socketInstance.emit('kiosk:cart_sync', payload);
    return true;
  },

  emitCartClear(stationId) {
    if (!socketInstance?.connected) return false;
    socketInstance.emit('kiosk:cart_clear', { stationId });
    return true;
  },

  joinOrderRoom(orderId) {
    if (!socketInstance?.connected || !orderId) return;
    socketInstance.emit('order:join', orderId);
  },

  leaveOrderRoom(orderId) {
    if (!socketInstance?.connected || !orderId) return;
    socketInstance.emit('order:leave', orderId);
  },

  updateOrderStatusRealtime({ orderId, status, note, cancelReason }) {
    return new Promise((resolve, reject) => {
      if (!socketInstance?.connected) {
        reject(new Error('Socket is not connected'));
        return;
      }

      socketInstance.emit(
        'selection:update_status',
        { orderId, status, note, cancelReason },
        (ack) => {
          if (!ack?.ok) {
            reject(new Error(ack?.message || 'Status update failed'));
            return;
          }
          if (ack.order) {
            setState((prev) => ({
              liveOrders: upsertOrderInList(prev.liveOrders, ack.order),
            }));
          }
          resolve(ack);
        }
      );
    });
  },

  clearEventFeed() {
    setState({ eventFeed: [] });
  },
};

let storeState = {
  isConnected: false,
  isConnecting: false,
  socketId: null,
  lastError: null,
  station: null,
  stations: [],
  liveOrders: [],
  liveDrafts: {},
  eventFeed: [],
  lastCatalogUpdateAt: 0,
  lastStockUpdate: null,
  ...actions,
};

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const defaultSelector = (s) => s;

export function useSocketStore(selector = defaultSelector) {
  return useSyncExternalStore(
    subscribe,
    () => selector(storeState),
    () => selector(storeState)
  );
}

useSocketStore.getState = () => storeState;
useSocketStore.setState = setState;
useSocketStore.subscribe = subscribe;

export default useSocketStore;
