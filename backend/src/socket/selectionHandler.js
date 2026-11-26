import {
  ORDER_STATUS,
  SOCKET_EVENTS,
  SOCKET_ROOMS,
} from '../config/constants.js';
import { prisma } from '../config/database.js';
import * as selectionService from '../services/selection.service.js';
import {
  emitOrderStatusChanged,
  emitPrintJobEvent,
  emitStockUpdated,
} from '../utils/helpers.js';

const MAX_DRAFTS = 100;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// In-memory store of live customer kiosk drafts keyed by registered stationCode
const liveKioskDrafts = new Map();

function createSocketRateLimiter(maxEvents = 20, windowMs = 1000) {
  let windowStart = Date.now();
  let count = 0;

  return () => {
    const now = Date.now();
    if (now - windowStart >= windowMs) {
      windowStart = now;
      count = 0;
    }
    count += 1;
    return count <= maxEvents;
  };
}

function sanitizeDraft(rawDraft) {
  if (!rawDraft || typeof rawDraft !== 'object' || Array.isArray(rawDraft)) {
    return null;
  }
  const cleanStr = (v) => (typeof v === 'string' ? v.trim().slice(0, 100) : null);
  return {
    brandName: cleanStr(rawDraft.brandName),
    modelName: cleanStr(rawDraft.modelName),
    caseTypeName: cleanStr(rawDraft.caseTypeName),
    blankColor: cleanStr(rawDraft.blankColor),
    designTitle: cleanStr(rawDraft.designTitle),
  };
}

export function getLiveKioskDraftsSnapshot() {
  return Array.from(liveKioskDrafts.values());
}

export function clearLiveKioskDraft(stationCode) {
  if (!stationCode) return false;
  return liveKioskDrafts.delete(stationCode);
}

export async function buildLiveQueueSnapshot() {
  const [queueOrders, recentCompleted, stations] = await Promise.all([
    selectionService.getSelectionQueue(),
    prisma.order.findMany({
      where: {
        status: ORDER_STATUS.COMPLETED,
        completedAt: {
          gte: new Date(Date.now() - 4 * 60 * 60 * 1000),
        },
      },
      include: {
        items: {
          include: {
            phoneModel: {
              select: {
                id: true,
                name: true,
                slug: true,
                brand: { select: { id: true, name: true, slug: true } },
              },
            },
            caseType: {
              select: {
                id: true,
                name: true,
                slug: true,
                finish: true,
              },
            },
            designTemplate: {
              select: {
                id: true,
                title: true,
                thumbnailUrl: true,
                imageUrl: true,
              },
            },
            uploadedAsset: {
              select: {
                id: true,
                originalName: true,
                publicUrl: true,
              },
            },
          },
        },
      },
      orderBy: [{ completedAt: 'desc' }, { id: 'desc' }],
      take: 10,
    }),
    prisma.deviceStation.findMany({
      orderBy: [{ role: 'asc' }, { stationCode: 'asc' }],
    }),
  ]);

  return {
    orders: [...queueOrders, ...recentCompleted],
    stations,
    drafts: getLiveKioskDraftsSnapshot(),
    timestamp: new Date().toISOString(),
  };
}

export function registerSelectionHandlers(io, socket) {
  const allowEvent = createSocketRateLimiter(20, 1000);

  socket.on(SOCKET_EVENTS.ORDER_JOIN_ROOM, async (orderId, ack) => {
    if (!allowEvent()) {
      if (typeof ack === 'function') ack({ ok: false, code: 'RATE_LIMITED', message: 'Too many events' });
      return;
    }

    const cleanId = typeof orderId === 'string' ? orderId.trim() : '';
    if (!UUID_REGEX.test(cleanId)) {
      if (typeof ack === 'function') ack({ ok: false, message: 'Valid UUID orderId required' });
      return;
    }

    const room = SOCKET_ROOMS.orderRoom(cleanId);
    await socket.join(room);
    if (typeof ack === 'function') ack({ ok: true, room });
  });

  socket.on(SOCKET_EVENTS.ORDER_LEAVE_ROOM, async (orderId, ack) => {
    const cleanId = typeof orderId === 'string' ? orderId.trim() : '';
    if (!UUID_REGEX.test(cleanId)) {
      if (typeof ack === 'function') ack({ ok: false, message: 'Valid UUID orderId required' });
      return;
    }

    const room = SOCKET_ROOMS.orderRoom(cleanId);
    await socket.leave(room);
    if (typeof ack === 'function') ack({ ok: true, room });
  });

  socket.on(SOCKET_EVENTS.KIOSK_CART_SYNC, (payload = {}, ack) => {
    if (!allowEvent()) {
      if (typeof ack === 'function') ack({ ok: false, code: 'RATE_LIMITED', message: 'Too many draft sync events' });
      return;
    }

    const stationCode = socket.data.stationCode;
    if (!stationCode) {
      if (typeof ack === 'function') ack({ ok: false, code: 'NOT_REGISTERED', message: 'Station must register first' });
      return;
    }

    const cleanStep =
      typeof payload?.step === 'string' ? payload.step.trim().slice(0, 32) : 'browsing';

    const normalized = {
      stationId: stationCode,
      step: cleanStep,
      draft: sanitizeDraft(payload?.draft),
      timestamp: new Date().toISOString(),
    };

    if (normalized.draft) {
      if (!liveKioskDrafts.has(stationCode) && liveKioskDrafts.size >= MAX_DRAFTS) {
        const oldestKey = liveKioskDrafts.keys().next().value;
        liveKioskDrafts.delete(oldestKey);
      }
      liveKioskDrafts.set(stationCode, normalized);
    } else {
      liveKioskDrafts.delete(stationCode);
    }

    io.to(SOCKET_ROOMS.ADMIN_COUNTER).emit(SOCKET_EVENTS.KIOSK_CART_SYNC, normalized);

    if (typeof ack === 'function') {
      ack({ ok: true, synced: normalized });
    }
  });

  socket.on(SOCKET_EVENTS.KIOSK_CART_CLEAR, (_payload = {}, ack) => {
    if (!allowEvent()) {
      if (typeof ack === 'function') ack({ ok: false, code: 'RATE_LIMITED', message: 'Rate limit exceeded' });
      return;
    }

    const stationCode = socket.data.stationCode || '';
    if (stationCode) {
      liveKioskDrafts.delete(stationCode);
      io.to(SOCKET_ROOMS.ADMIN_COUNTER).emit(SOCKET_EVENTS.KIOSK_CART_CLEAR, {
        stationId: stationCode,
        timestamp: new Date().toISOString(),
      });
    }

    if (typeof ack === 'function') {
      ack({ ok: true, stationId: stationCode });
    }
  });

  socket.on(SOCKET_EVENTS.SELECTION_REQUEST_SNAPSHOT, async (_payload, ack) => {
    if (!socket.data.staffUser?.isActive) {
      const errPayload = {
        ok: false,
        code: 'AUTH_REQUIRED',
        message: 'Staff authentication required for live queue snapshot',
      };
      socket.emit(SOCKET_EVENTS.ERROR, errPayload);
      if (typeof ack === 'function') ack(errPayload);
      return;
    }

    try {
      const snapshot = await buildLiveQueueSnapshot();
      socket.emit(SOCKET_EVENTS.SELECTION_SNAPSHOT, snapshot);
      if (typeof ack === 'function') {
        ack({ ok: true, ...snapshot });
      }
    } catch (error) {
      console.error('[Socket] Snapshot fetch failed:', error.message);
      const errPayload = { ok: false, message: 'Failed to load live queue snapshot' };
      socket.emit(SOCKET_EVENTS.ERROR, errPayload);
      if (typeof ack === 'function') ack(errPayload);
    }
  });

  socket.on(SOCKET_EVENTS.SELECTION_UPDATE_STATUS, async (payload = {}, ack) => {
    if (!allowEvent()) {
      if (typeof ack === 'function') ack({ ok: false, code: 'RATE_LIMITED', message: 'Rate limit exceeded' });
      return;
    }

    try {
      const staffUser = socket.data.staffUser || null;
      if (!staffUser || !staffUser.isActive) {
        const unauthorized = {
          ok: false,
          code: 'AUTH_REQUIRED',
          message: 'Valid staff JWT required to update order status',
        };
        if (typeof ack === 'function') ack(unauthorized);
        return;
      }

      const orderId = String(payload?.orderId || '').trim();
      if (!UUID_REGEX.test(orderId)) {
        if (typeof ack === 'function') {
          ack({ ok: false, code: 'INVALID_ORDER_ID', message: 'Valid UUID orderId is required' });
        }
        return;
      }

      const { order, fromStatus, toStatus, stockUpdates } =
        await selectionService.updateSelectionStatus(
          orderId,
          {
            status: payload?.status,
            note: payload?.note,
            cancelReason: payload?.cancelReason,
          },
          staffUser
        );

      emitOrderStatusChanged(io, {
        orderId: order.id,
        orderCode: order.orderCode,
        fromStatus,
        toStatus,
        order,
      });

      for (const stock of stockUpdates || []) {
        if (!stock) continue;
        emitStockUpdated(io, {
          phoneModelId: stock.phoneModelId,
          caseTypeId: stock.caseTypeId,
          blankColor: stock.blankColor,
          stockQty: stock.stockQty,
          isAvailable: stock.isAvailable,
        });
      }

      if (toStatus === ORDER_STATUS.CONFIRMED) {
        emitPrintJobEvent(io, SOCKET_EVENTS.PRINT_JOB_QUEUED, {
          orderId: order.id,
          orderCode: order.orderCode,
          priority: order.priority,
        });
      } else if (toStatus === ORDER_STATUS.PRINTING) {
        emitPrintJobEvent(io, SOCKET_EVENTS.PRINT_JOB_STARTED, {
          orderId: order.id,
          orderCode: order.orderCode,
        });
      } else if (toStatus === ORDER_STATUS.READY) {
        emitPrintJobEvent(io, SOCKET_EVENTS.PRINT_JOB_COMPLETED, {
          orderId: order.id,
          orderCode: order.orderCode,
        });
      }

      if (typeof ack === 'function') {
        ack({ ok: true, order, fromStatus, toStatus });
      }
    } catch (error) {
      const errPayload = {
        ok: false,
        code: error.code || 'STATUS_UPDATE_FAILED',
        message: error.message || 'Failed to update order status',
      };
      socket.emit(SOCKET_EVENTS.ERROR, errPayload);
      if (typeof ack === 'function') ack(errPayload);
    }
  });
}
