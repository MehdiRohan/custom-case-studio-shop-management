import {
  ORDER_STATUS,
  SOCKET_EVENTS,
  SOCKET_ROOMS,
} from '../config/constants.js';
import * as selectionService from '../services/selection.service.js';
import {
  emitOrderCreated,
  emitOrderDeleted,
  emitOrderStatusChanged,
  emitOrderUpdated,
  emitPrintJobEvent,
  emitStockUpdated,
} from '../utils/helpers.js';
import {
  asyncHandler,
  sendCreated,
  sendPaginated,
  sendSuccess,
} from '../utils/response.js';

function broadcastStockChanges(io, stockUpdates = []) {
  for (const stock of stockUpdates) {
    if (!stock) continue;
    emitStockUpdated(io, {
      phoneModelId: stock.phoneModelId,
      caseTypeId: stock.caseTypeId,
      blankColor: stock.blankColor,
      stockQty: stock.stockQty,
      isAvailable: stock.isAvailable,
    });
  }
}

export const listSelections = asyncHandler(async (req, res) => {
  const { items, pagination } = await selectionService.listSelections(req.query);
  return sendPaginated(res, items, pagination, 'Case selections retrieved');
});

export const getSelectionQueue = asyncHandler(async (_req, res) => {
  const queue = await selectionService.getSelectionQueue();
  return sendSuccess(res, queue, 'Active print and counter queue retrieved');
});

export const getSelectionStats = asyncHandler(async (_req, res) => {
  const stats = await selectionService.getSelectionStats();
  return sendSuccess(res, stats, 'Selection statistics retrieved');
});

function redactOrderForGuest(order) {
  return {
    id: order.id,
    orderCode: order.orderCode,
    status: order.status,
    priority: order.priority,
    subtotal: order.subtotal,
    totalAmount: order.totalAmount,
    createdAt: order.createdAt,
    readyAt: order.readyAt,
    completedAt: order.completedAt,
    items: (order.items || []).map((item) => ({
      id: item.id,
      blankColor: item.blankColor,
      designSource: item.designSource,
      quantity: item.quantity,
      lineTotal: item.lineTotal,
      phoneModel: item.phoneModel
        ? {
            id: item.phoneModel.id,
            name: item.phoneModel.name,
            brand: item.phoneModel.brand,
          }
        : null,
      caseType: item.caseType
        ? {
            id: item.caseType.id,
            name: item.caseType.name,
          }
        : null,
      designTemplate: item.designTemplate
        ? {
            id: item.designTemplate.id,
            title: item.designTemplate.title,
          }
        : null,
    })),
  };
}

export const getSelection = asyncHandler(async (req, res) => {
  const selection = await selectionService.getSelectionByIdOrCode(
    req.params.idOrCode
  );
  const data = req.user ? selection : redactOrderForGuest(selection);
  return sendSuccess(res, data, 'Case selection retrieved');
});

export const createSelection = asyncHandler(async (req, res) => {
  const { order, stockUpdates } = await selectionService.createSelection(
    req.body,
    req.user || null
  );
  const io = req.app.get('io');

  emitOrderCreated(io, order);
  broadcastStockChanges(io, stockUpdates);

  if (
    order.status === ORDER_STATUS.PENDING ||
    order.status === ORDER_STATUS.CONFIRMED
  ) {
    emitPrintJobEvent(io, SOCKET_EVENTS.PRINT_JOB_QUEUED, {
      orderId: order.id,
      orderCode: order.orderCode,
      priority: order.priority,
      status: order.status,
      itemCount: order.items?.length || 0,
    });
  }

  return sendCreated(res, order, 'Case selection created');
});

export const updateSelection = asyncHandler(async (req, res) => {
  const { order, stockUpdates } = await selectionService.updateSelection(
    req.params.id,
    req.body,
    req.user || null
  );
  const io = req.app.get('io');

  emitOrderUpdated(io, order);
  broadcastStockChanges(io, stockUpdates);

  return sendSuccess(res, order, 'Case selection updated');
});

export const updateSelectionStatus = asyncHandler(async (req, res) => {
  const { order, fromStatus, toStatus, stockUpdates } =
    await selectionService.updateSelectionStatus(
      req.params.id,
      req.body,
      req.user || null
    );
  const io = req.app.get('io');

  emitOrderStatusChanged(io, {
    orderId: order.id,
    orderCode: order.orderCode,
    fromStatus,
    toStatus,
    order,
  });
  broadcastStockChanges(io, stockUpdates);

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

  return sendSuccess(res, order, `Selection status changed to ${toStatus}`);
});

export const syncDraft = asyncHandler(async (req, res) => {
  const io = req.app.get('io');
  const rawStation =
    typeof req.body?.stationId === 'string'
      ? req.body.stationId
      : typeof req.headers['x-station-code'] === 'string'
        ? req.headers['x-station-code']
        : 'TAB-KIOSK-01';
  const stationId =
    rawStation
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 32) || 'TAB-KIOSK-01';

  const cleanStr = (v) => (typeof v === 'string' ? v.trim().slice(0, 100) : null);
  const rawDraft = req.body?.draft;
  const draft =
    rawDraft && typeof rawDraft === 'object' && !Array.isArray(rawDraft)
      ? {
          brandName: cleanStr(rawDraft.brandName),
          modelName: cleanStr(rawDraft.modelName),
          caseTypeName: cleanStr(rawDraft.caseTypeName),
          blankColor: cleanStr(rawDraft.blankColor),
          designTitle: cleanStr(rawDraft.designTitle),
        }
      : null;

  const payload = {
    stationId,
    draft,
    step: typeof req.body?.step === 'string' ? req.body.step.trim().slice(0, 32) : null,
    timestamp: new Date().toISOString(),
  };

  if (io) {
    io.to(SOCKET_ROOMS.ADMIN_COUNTER).emit(SOCKET_EVENTS.KIOSK_CART_SYNC, payload);
  }

  return sendSuccess(res, payload, 'Live kiosk draft synced');
});

export const deleteSelection = asyncHandler(async (req, res) => {
  const result = await selectionService.deleteSelection(
    req.params.id,
    req.user || null
  );
  emitOrderDeleted(req.app.get('io'), result.deletedId);
  return sendSuccess(res, result, 'Case selection deleted');
});
