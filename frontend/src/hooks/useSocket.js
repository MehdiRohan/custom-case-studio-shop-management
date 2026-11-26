import { useEffect, useRef } from 'react';
import { getStoredToken } from '../api/client.js';
import { useSocketStore } from '../store/useSocketStore.js';

let activeSubscribers = 0;

export function useSocket({
  stationCode = 'PC-COUNTER-01',
  role = 'ADMIN_PC',
  name = 'Main Counter PC & Print Station',
  enabled = true,
  token = undefined,
  onCatalogUpdated,
  onStockUpdated,
  onOrderCreated,
  onOrderUpdated,
  onOrderStatusChanged,
  onKioskCartSync,
} = {}) {
  const store = useSocketStore();
  const handlersRef = useRef({
    onCatalogUpdated,
    onStockUpdated,
    onOrderCreated,
    onOrderUpdated,
    onOrderStatusChanged,
    onKioskCartSync,
  });

  useEffect(() => {
    handlersRef.current = {
      onCatalogUpdated,
      onStockUpdated,
      onOrderCreated,
      onOrderUpdated,
      onOrderStatusChanged,
      onKioskCartSync,
    };
  }, [
    onCatalogUpdated,
    onStockUpdated,
    onOrderCreated,
    onOrderUpdated,
    onOrderStatusChanged,
    onKioskCartSync,
  ]);

  const resolvedToken =
    token !== undefined ? token : role === 'ADMIN_PC' ? getStoredToken() : null;

  useEffect(() => {
    if (!enabled) return undefined;

    activeSubscribers += 1;
    const socket = store.connect({
      stationCode,
      role,
      name,
      token: resolvedToken,
    });

    const handleCatalog = (payload) => handlersRef.current.onCatalogUpdated?.(payload);
    const handleStock = (payload) => handlersRef.current.onStockUpdated?.(payload);
    const handleCreated = (payload) => handlersRef.current.onOrderCreated?.(payload);
    const handleUpdated = (payload) => handlersRef.current.onOrderUpdated?.(payload);
    const handleStatus = (payload) => handlersRef.current.onOrderStatusChanged?.(payload);
    const handleDraft = (payload) => handlersRef.current.onKioskCartSync?.(payload);

    socket.on('catalog:updated', handleCatalog);
    socket.on('stock:updated', handleStock);
    socket.on('order:created', handleCreated);
    socket.on('order:updated', handleUpdated);
    socket.on('order:status_changed', handleStatus);
    socket.on('kiosk:cart_sync', handleDraft);

    return () => {
      socket.off('catalog:updated', handleCatalog);
      socket.off('stock:updated', handleStock);
      socket.off('order:created', handleCreated);
      socket.off('order:updated', handleUpdated);
      socket.off('order:status_changed', handleStatus);
      socket.off('kiosk:cart_sync', handleDraft);

      activeSubscribers = Math.max(0, activeSubscribers - 1);
      if (activeSubscribers === 0) {
        useSocketStore.getState().disconnect();
      }
    };
  }, [enabled, stationCode, role, name, resolvedToken]);

  return {
    socket: store.getSocket(),
    isConnected: store.isConnected,
    isConnecting: store.isConnecting,
    socketId: store.socketId,
    lastError: store.lastError,
    station: store.station,
    stations: store.stations,
    liveOrders: store.liveOrders,
    liveDrafts: store.liveDrafts,
    eventFeed: store.eventFeed,
    requestSnapshot: store.requestSnapshot,
    emitCartSync: store.emitCartSync,
    emitCartClear: store.emitCartClear,
    joinOrderRoom: store.joinOrderRoom,
    leaveOrderRoom: store.leaveOrderRoom,
    updateOrderStatusRealtime: store.updateOrderStatusRealtime,
    clearEventFeed: store.clearEventFeed,
  };
}

export default useSocket;
