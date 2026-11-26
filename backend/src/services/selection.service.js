import {
  DESIGN_SOURCE,
  ORDER_PRIORITY,
  ORDER_STATUS,
  SHOP_DEFAULTS,
} from '../config/constants.js';
import { prisma } from '../config/database.js';
import {
  buildPaginationMeta,
  calculateLineTotal,
  calculateOrderTotals,
  generateOrderCode,
  isValidStatusTransition,
  parsePagination,
  sanitizeSearchQuery,
  toDecimalNumber,
} from '../utils/helpers.js';
import { AppError } from '../utils/response.js';

const LOCAL_RASTER_URL_REGEX = /^\/uploads\/[a-zA-Z0-9/_-]+\.(?:jpg|jpeg|png|webp)$/i;
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

function sanitizeOrderAssetUrl(rawUrl, fieldName) {
  if (rawUrl === undefined || rawUrl === null || String(rawUrl).trim() === '') {
    return null;
  }
  const trimmed = String(rawUrl).trim();
  if (!LOCAL_RASTER_URL_REGEX.test(trimmed) || trimmed.includes('..')) {
    throw new AppError(
      `${fieldName} must reference a valid local /uploads image path`,
      400,
      'INVALID_ASSET_URL'
    );
  }
  return trimmed;
}

function sanitizeCustomizationJson(rawJson) {
  if (!rawJson || typeof rawJson !== 'object' || Array.isArray(rawJson)) {
    return null;
  }
  const safe = {};
  if (typeof rawJson.scale === 'number' && Number.isFinite(rawJson.scale)) {
    safe.scale = Math.max(0.2, Math.min(5, rawJson.scale));
  }
  if (typeof rawJson.offsetX === 'number' && Number.isFinite(rawJson.offsetX)) {
    safe.offsetX = Math.max(-500, Math.min(500, Math.round(rawJson.offsetX)));
  }
  if (typeof rawJson.offsetY === 'number' && Number.isFinite(rawJson.offsetY)) {
    safe.offsetY = Math.max(-500, Math.min(500, Math.round(rawJson.offsetY)));
  }
  if (typeof rawJson.rotation === 'number' && Number.isFinite(rawJson.rotation)) {
    safe.rotation = Math.max(-360, Math.min(360, Math.round(rawJson.rotation)));
  }
  if (typeof rawJson.backgroundColor === 'string' && HEX_COLOR_REGEX.test(rawJson.backgroundColor)) {
    safe.backgroundColor = rawJson.backgroundColor;
  }
  if (typeof rawJson.textColor === 'string' && HEX_COLOR_REGEX.test(rawJson.textColor)) {
    safe.textColor = rawJson.textColor;
  }
  if (['sans', 'serif', 'mono'].includes(rawJson.fontFamily)) {
    safe.fontFamily = rawJson.fontFamily;
  }
  if (['none', 'vivid', 'warm', 'grayscale'].includes(rawJson.filter)) {
    safe.filter = rawJson.filter;
  }
  return safe;
}

const ORDER_DETAIL_INCLUDE = {
  items: {
    include: {
      phoneModel: {
        select: {
          id: true,
          name: true,
          slug: true,
          cameraLayout: true,
          dimensionsMm: true,
          mockupImageUrl: true,
          brand: { select: { id: true, name: true, slug: true } },
        },
      },
      caseType: {
        select: {
          id: true,
          name: true,
          slug: true,
          material: true,
          finish: true,
          supportsMagSafe: true,
        },
      },
      designTemplate: {
        select: {
          id: true,
          title: true,
          slug: true,
          imageUrl: true,
          thumbnailUrl: true,
        },
      },
      uploadedAsset: {
        select: {
          id: true,
          originalName: true,
          publicUrl: true,
          mimeType: true,
          widthPx: true,
          heightPx: true,
        },
      },
    },
    orderBy: { createdAt: 'asc' },
  },
  statusLogs: {
    orderBy: { createdAt: 'desc' },
  },
};

function serializeOrder(order) {
  return {
    ...order,
    subtotal: toDecimalNumber(order.subtotal),
    discountAmount: toDecimalNumber(order.discountAmount),
    totalAmount: toDecimalNumber(order.totalAmount),
    items: Array.isArray(order.items)
      ? order.items.map((item) => ({
          ...item,
          unitPrice: toDecimalNumber(item.unitPrice),
          lineTotal: toDecimalNumber(item.lineTotal),
        }))
      : undefined,
  };
}

async function generateNextOrderCode(tx) {
  // Serialize concurrent orderCode generation inside this transaction
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(948102)`;

  const now = new Date();
  const datePart = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('');
  const dayPrefix = `${SHOP_DEFAULTS.ORDER_CODE_PREFIX.toUpperCase()}-${datePart}-`;

  const latestToday = await tx.order.findFirst({
    where: { orderCode: { startsWith: dayPrefix } },
    orderBy: { orderCode: 'desc' },
    select: { orderCode: true },
  });

  let nextSequence = 1;
  if (latestToday?.orderCode) {
    const parts = latestToday.orderCode.split('-');
    const lastSeq = Number.parseInt(parts[parts.length - 1], 10);
    if (Number.isInteger(lastSeq) && lastSeq >= 1) {
      nextSequence = lastSeq + 1;
    }
  }

  return generateOrderCode(nextSequence, SHOP_DEFAULTS.ORDER_CODE_PREFIX, now);
}

async function getExpressSurcharge(tx) {
  const setting = await tx.shopSetting.findUnique({
    where: { key: 'express_surcharge' },
  });
  return setting ? Math.max(0, toDecimalNumber(setting.value)) : 5.0;
}

async function prepareAndValidateItems(tx, rawItems, shouldDeductStock) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new AppError(
      'At least one case selection item is required',
      400,
      'ITEMS_REQUIRED'
    );
  }
  if (rawItems.length > 10) {
    throw new AppError(
      'A single selection order cannot contain more than 10 items',
      400,
      'TOO_MANY_ITEMS'
    );
  }

  const preparedItems = [];
  const stockUpdates = [];

  for (const raw of rawItems) {
    const phoneModelId = Number.parseInt(raw.phoneModelId, 10);
    const caseTypeId = Number.parseInt(raw.caseTypeId, 10);
    const parsedQty =
      raw.quantity === undefined || raw.quantity === null
        ? 1
        : Number(raw.quantity);
    if (!Number.isInteger(parsedQty) || parsedQty < 1 || parsedQty > 20) {
      throw new AppError(
        'Item quantity must be a whole number between 1 and 20',
        400,
        'INVALID_QUANTITY'
      );
    }
    const quantity = parsedQty;
    const blankColor = String(raw.blankColor || 'Black').trim().slice(0, 40) || 'Black';

    if (!Number.isInteger(phoneModelId) || phoneModelId <= 0) {
      throw new AppError('Each item requires a valid phoneModelId', 400, 'INVALID_MODEL_ID');
    }

    if (!Number.isInteger(caseTypeId) || caseTypeId <= 0) {
      throw new AppError('Each item requires a valid caseTypeId', 400, 'INVALID_CASE_TYPE_ID');
    }

    const designSource = raw.designSource
      ? String(raw.designSource).trim().toUpperCase()
      : DESIGN_SOURCE.CATALOG;

    if (!Object.values(DESIGN_SOURCE).includes(designSource)) {
      throw new AppError(
        `Invalid designSource. Allowed: ${Object.values(DESIGN_SOURCE).join(', ')}`,
        400,
        'INVALID_DESIGN_SOURCE'
      );
    }

    const [phoneModel, caseType, stock] = await Promise.all([
      tx.phoneModel.findUnique({
        where: { id: phoneModelId },
        include: { brand: true },
      }),
      tx.caseType.findUnique({ where: { id: caseTypeId } }),
      tx.phoneModelCaseStock.findFirst({
        where: {
          phoneModelId,
          caseTypeId,
          blankColor: { equals: blankColor, mode: 'insensitive' },
        },
      }),
    ]);

    if (!phoneModel || !phoneModel.isActive || !phoneModel.brand.isActive) {
      throw new AppError(
        `Phone model #${phoneModelId} is unavailable`,
        400,
        'MODEL_UNAVAILABLE'
      );
    }

    if (!caseType || !caseType.isActive) {
      throw new AppError(
        `Case type #${caseTypeId} is unavailable`,
        400,
        'CASE_TYPE_UNAVAILABLE'
      );
    }

    if (shouldDeductStock) {
      if (!stock || !stock.isAvailable) {
        throw new AppError(
          `${phoneModel.name} (${caseType.name} - ${blankColor}) is currently unavailable`,
          400,
          'VARIANT_UNAVAILABLE'
        );
      }

      const deductResult = await tx.phoneModelCaseStock.updateMany({
        where: {
          id: stock.id,
          isAvailable: true,
          stockQty: { gte: quantity },
        },
        data: {
          stockQty: { decrement: quantity },
        },
      });

      if (deductResult.count === 0) {
        throw new AppError(
          `Insufficient blank stock for ${phoneModel.name} (${caseType.name} - ${stock.blankColor}). Remaining: ${stock.stockQty}`,
          409,
          'INSUFFICIENT_STOCK'
        );
      }

      const updatedStock = await tx.phoneModelCaseStock.findUnique({
        where: { id: stock.id },
      });
      stockUpdates.push(updatedStock);
    }

    let designTemplateId = null;
    let designExtraPrice = 0;

    if (raw.designTemplateId !== undefined && raw.designTemplateId !== null) {
      designTemplateId = Number.parseInt(raw.designTemplateId, 10);
      if (!Number.isInteger(designTemplateId) || designTemplateId <= 0) {
        throw new AppError('Invalid designTemplateId', 400, 'INVALID_DESIGN_ID');
      }
      const design = await tx.designTemplate.findUnique({
        where: { id: designTemplateId },
      });
      if (!design || !design.isActive) {
        throw new AppError(
          `Design template #${designTemplateId} is unavailable`,
          400,
          'DESIGN_UNAVAILABLE'
        );
      }
      designExtraPrice = toDecimalNumber(design.extraPrice);

      if (shouldDeductStock) {
        await tx.designTemplate.update({
          where: { id: designTemplateId },
          data: { usageCount: { increment: quantity } },
        });
      }
    }

    let uploadedAssetId = null;
    if (raw.uploadedAssetId) {
      const asset = await tx.uploadedAsset.findUnique({
        where: { id: String(raw.uploadedAssetId).trim() },
      });
      if (!asset) {
        throw new AppError(
          `Uploaded asset ${raw.uploadedAssetId} not found`,
          400,
          'ASSET_NOT_FOUND'
        );
      }
      uploadedAssetId = asset.id;
    }

    if (designSource === DESIGN_SOURCE.CATALOG && !designTemplateId) {
      throw new AppError(
        'Catalog design selection requires designTemplateId',
        400,
        'DESIGN_TEMPLATE_REQUIRED'
      );
    }

    if (designSource === DESIGN_SOURCE.CUSTOMER_UPLOAD && !uploadedAssetId) {
      throw new AppError(
        'Customer upload selection requires uploadedAssetId',
        400,
        'UPLOADED_ASSET_REQUIRED'
      );
    }

    if (
      designSource === DESIGN_SOURCE.CUSTOM_TEXT &&
      (!raw.customText || !String(raw.customText).trim())
    ) {
      throw new AppError(
        'Custom text selection requires non-empty customText',
        400,
        'CUSTOM_TEXT_REQUIRED'
      );
    }

    const baseBlankPrice =
      stock && stock.priceOverride !== null && stock.priceOverride !== undefined
        ? toDecimalNumber(stock.priceOverride)
        : toDecimalNumber(caseType.basePrice);
    const setupFee = toDecimalNumber(caseType.printSetupFee);

    const pricing = calculateLineTotal(
      baseBlankPrice + setupFee,
      quantity,
      designExtraPrice
    );

    preparedItems.push({
      phoneModelId,
      caseTypeId,
      blankColor: stock?.blankColor || blankColor,
      designSource,
      designTemplateId,
      uploadedAssetId,
      customText: raw.customText ? String(raw.customText).trim().slice(0, 80) : null,
      customizationJson: sanitizeCustomizationJson(raw.customizationJson),
      previewImageUrl: sanitizeOrderAssetUrl(raw.previewImageUrl, 'previewImageUrl'),
      printFileUrl: sanitizeOrderAssetUrl(raw.printFileUrl, 'printFileUrl'),
      quantity: pricing.quantity,
      unitPrice: pricing.unitPrice.toFixed(2),
      lineTotal: pricing.lineTotal.toFixed(2),
      numericLineTotal: pricing.lineTotal,
    });
  }

  return { preparedItems, stockUpdates };
}

async function restoreOrderStock(tx, orderItems) {
  const stockUpdates = [];
  for (const item of orderItems) {
    const stock = await tx.phoneModelCaseStock.findFirst({
      where: {
        phoneModelId: item.phoneModelId,
        caseTypeId: item.caseTypeId,
        blankColor: { equals: item.blankColor, mode: 'insensitive' },
      },
    });
    if (stock) {
      const updated = await tx.phoneModelCaseStock.update({
        where: { id: stock.id },
        data: { stockQty: { increment: item.quantity } },
      });
      stockUpdates.push(updated);
    }
  }
  return stockUpdates;
}

export async function listSelections(query = {}) {
  const search = sanitizeSearchQuery(query.search);
  const stationId =
    typeof query.stationId === 'string' && query.stationId.trim()
      ? query.stationId.trim()
      : null;

  const status =
    typeof query.status === 'string' && query.status.trim()
      ? query.status.trim().toUpperCase()
      : null;
  if (status && !Object.values(ORDER_STATUS).includes(status)) {
    throw new AppError(
      `Invalid status filter. Allowed: ${Object.values(ORDER_STATUS).join(', ')}`,
      400,
      'INVALID_ORDER_STATUS'
    );
  }

  const priority =
    typeof query.priority === 'string' && query.priority.trim()
      ? query.priority.trim().toUpperCase()
      : null;
  if (priority && !Object.values(ORDER_PRIORITY).includes(priority)) {
    throw new AppError(
      `Invalid priority filter. Allowed: ${Object.values(ORDER_PRIORITY).join(', ')}`,
      400,
      'INVALID_ORDER_PRIORITY'
    );
  }

  const createdAtFilter = {};
  if (query.dateFrom) {
    const fromDate = new Date(query.dateFrom);
    if (!Number.isNaN(fromDate.getTime())) createdAtFilter.gte = fromDate;
  }
  if (query.dateTo) {
    const toDate = new Date(query.dateTo);
    if (!Number.isNaN(toDate.getTime())) createdAtFilter.lte = toDate;
  }

  const where = {
    ...(status ? { status } : {}),
    ...(priority ? { priority } : {}),
    ...(stationId ? { stationId } : {}),
    ...(Object.keys(createdAtFilter).length > 0 ? { createdAt: createdAtFilter } : {}),
    ...(search
      ? {
          OR: [
            { orderCode: { contains: search, mode: 'insensitive' } },
            { customerName: { contains: search, mode: 'insensitive' } },
            { customerPhone: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const { page, limit, skip, take } = parsePagination(query);
  const [total, items] = await prisma.$transaction([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      include: ORDER_DETAIL_INCLUDE,
      orderBy: [{ createdAt: 'desc' }],
      skip,
      take,
    }),
  ]);

  return {
    items: items.map(serializeOrder),
    pagination: buildPaginationMeta(total, page, limit),
  };
}

export async function getSelectionQueue() {
  const items = await prisma.order.findMany({
    where: {
      status: {
        in: [
          ORDER_STATUS.PENDING,
          ORDER_STATUS.CONFIRMED,
          ORDER_STATUS.PRINTING,
          ORDER_STATUS.READY,
        ],
      },
    },
    include: ORDER_DETAIL_INCLUDE,
    orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }],
    take: 200,
  });

  return items.map(serializeOrder);
}

export async function getSelectionStats() {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const [statusCounts, todayOrders] = await Promise.all([
    prisma.order.groupBy({
      by: ['status'],
      _count: { status: true },
    }),
    prisma.order.findMany({
      where: {
        createdAt: { gte: startOfDay },
        status: { notIn: [ORDER_STATUS.DRAFT, ORDER_STATUS.CANCELLED] },
      },
      select: { totalAmount: true },
    }),
  ]);

  const countsByStatus = Object.values(ORDER_STATUS).reduce((acc, st) => {
    acc[st] = 0;
    return acc;
  }, {});

  for (const row of statusCounts) {
    countsByStatus[row.status] = row._count.status;
  }

  const todayRevenue = toDecimalNumber(
    todayOrders.reduce((sum, o) => sum + toDecimalNumber(o.totalAmount), 0)
  );

  return {
    countsByStatus,
    activeQueueCount:
      countsByStatus.PENDING +
      countsByStatus.CONFIRMED +
      countsByStatus.PRINTING +
      countsByStatus.READY,
    todayOrderCount: todayOrders.length,
    todayRevenue,
  };
}

export async function getSelectionByIdOrCode(idOrCode) {
  const raw = String(idOrCode ?? '').trim();
  if (!raw) {
    throw new AppError('Selection ID or orderCode is required', 400, 'INVALID_IDENTIFIER');
  }

  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      raw
    );

  const order = await prisma.order.findUnique({
    where: isUuid ? { id: raw } : { orderCode: raw.toUpperCase() },
    include: ORDER_DETAIL_INCLUDE,
  });

  if (!order) {
    throw new AppError('Case selection order not found', 404, 'SELECTION_NOT_FOUND');
  }

  return serializeOrder(order);
}

export async function createSelection(payload = {}, user = null) {
  const requestedStatus = payload.status
    ? String(payload.status).trim().toUpperCase()
    : ORDER_STATUS.PENDING;

  const allowedInitial = user
    ? [ORDER_STATUS.DRAFT, ORDER_STATUS.PENDING, ORDER_STATUS.CONFIRMED]
    : [ORDER_STATUS.DRAFT, ORDER_STATUS.PENDING];

  if (!allowedInitial.includes(requestedStatus)) {
    throw new AppError(
      `Invalid initial selection status: ${requestedStatus}`,
      400,
      'INVALID_INITIAL_STATUS'
    );
  }

  const priority = payload.priority
    ? String(payload.priority).trim().toUpperCase()
    : ORDER_PRIORITY.NORMAL;
  if (!Object.values(ORDER_PRIORITY).includes(priority)) {
    throw new AppError(
      `Invalid priority. Allowed: ${Object.values(ORDER_PRIORITY).join(', ')}`,
      400,
      'INVALID_PRIORITY'
    );
  }

  const shouldDeductStock = requestedStatus !== ORDER_STATUS.DRAFT;
  const discountAmount = user ? Math.max(0, Number(payload.discountAmount) || 0) : 0;

  const result = await prisma.$transaction(async (tx) => {
    const { preparedItems, stockUpdates } = await prepareAndValidateItems(
      tx,
      payload.items,
      shouldDeductStock
    );

    const expressFee =
      priority === ORDER_PRIORITY.EXPRESS ? await getExpressSurcharge(tx) : 0;

    const lineTotals = preparedItems.map((i) => ({ lineTotal: i.numericLineTotal }));
    if (expressFee > 0) {
      lineTotals.push({ lineTotal: expressFee });
    }

    const totals = calculateOrderTotals(lineTotals, discountAmount);
    const orderCode = await generateNextOrderCode(tx);

    const cleanStationId = payload.stationId
      ? String(payload.stationId)
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9_-]/g, '')
          .slice(0, 32) || null
      : null;

    const createdOrder = await tx.order.create({
      data: {
        orderCode,
        customerName: payload.customerName
          ? String(payload.customerName).trim().slice(0, 80)
          : null,
        customerPhone: payload.customerPhone
          ? String(payload.customerPhone).trim().slice(0, 30)
          : null,
        stationId: cleanStationId,
        status: requestedStatus,
        priority,
        subtotal: totals.subtotal.toFixed(2),
        discountAmount: totals.discountAmount.toFixed(2),
        totalAmount: totals.totalAmount.toFixed(2),
        notes: payload.notes ? String(payload.notes).trim().slice(0, 300) : null,
        items: {
          create: preparedItems.map(({ numericLineTotal: _ignored, ...item }) => item),
        },
        statusLogs: {
          create: {
            fromStatus: null,
            toStatus: requestedStatus,
            changedBy: user ? user.username : cleanStationId || 'kiosk',
            note:
              expressFee > 0
                ? `Created (${priority}, includes express fee ${expressFee})`
                : 'Selection created',
          },
        },
      },
      include: ORDER_DETAIL_INCLUDE,
    });

    if (createdOrder.stationId) {
      await tx.deviceStation.updateMany({
        where: { stationCode: createdOrder.stationId },
        data: { activeOrderId: createdOrder.id },
      });
    }

    return {
      order: serializeOrder(createdOrder),
      stockUpdates,
    };
  });

  return result;
}

export async function updateSelection(id, payload = {}, user = null) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.order.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!existing) {
      throw new AppError('Case selection order not found', 404, 'SELECTION_NOT_FOUND');
    }

    const editableStatuses = user
      ? [ORDER_STATUS.DRAFT, ORDER_STATUS.PENDING, ORDER_STATUS.CONFIRMED]
      : [ORDER_STATUS.DRAFT];

    if (!editableStatuses.includes(existing.status)) {
      throw new AppError(
        `Selection in status ${existing.status} cannot be edited`,
        409,
        'SELECTION_LOCKED'
      );
    }

    const data = {};
    if (payload.customerName !== undefined) {
      data.customerName = payload.customerName
        ? String(payload.customerName).trim()
        : null;
    }
    if (payload.customerPhone !== undefined) {
      data.customerPhone = payload.customerPhone
        ? String(payload.customerPhone).trim()
        : null;
    }
    if (payload.notes !== undefined) {
      data.notes = payload.notes ? String(payload.notes).trim() : null;
    }

    let nextPriority = existing.priority;
    if (payload.priority !== undefined) {
      const candidate = String(payload.priority).trim().toUpperCase();
      if (!Object.values(ORDER_PRIORITY).includes(candidate)) {
        throw new AppError('Invalid priority', 400, 'INVALID_PRIORITY');
      }
      nextPriority = candidate;
      data.priority = candidate;
    }

    const discountAmount =
      user && payload.discountAmount !== undefined
        ? Math.max(0, Number(payload.discountAmount) || 0)
        : toDecimalNumber(existing.discountAmount);

    let stockUpdates = [];

    if (payload.items !== undefined) {
      const wasDeducted = existing.status !== ORDER_STATUS.DRAFT;
      if (wasDeducted) {
        const restored = await restoreOrderStock(tx, existing.items);
        stockUpdates.push(...restored);
      }

      const { preparedItems, stockUpdates: newDeducts } = await prepareAndValidateItems(
        tx,
        payload.items,
        wasDeducted
      );
      stockUpdates.push(...newDeducts);

      await tx.orderItem.deleteMany({ where: { orderId: id } });
      await tx.orderItem.createMany({
        data: preparedItems.map(({ numericLineTotal: _ignored, ...item }) => ({
          ...item,
          orderId: id,
        })),
      });

      const expressFee =
        nextPriority === ORDER_PRIORITY.EXPRESS ? await getExpressSurcharge(tx) : 0;
      const lineTotals = preparedItems.map((i) => ({ lineTotal: i.numericLineTotal }));
      if (expressFee > 0) lineTotals.push({ lineTotal: expressFee });

      const totals = calculateOrderTotals(lineTotals, discountAmount);
      data.subtotal = totals.subtotal.toFixed(2);
      data.discountAmount = totals.discountAmount.toFixed(2);
      data.totalAmount = totals.totalAmount.toFixed(2);
    } else if (payload.priority !== undefined || (user && payload.discountAmount !== undefined)) {
      const itemsSubtotal = existing.items.reduce(
        (sum, item) => sum + toDecimalNumber(item.lineTotal),
        0
      );
      const expressFee =
        nextPriority === ORDER_PRIORITY.EXPRESS ? await getExpressSurcharge(tx) : 0;
      const totals = calculateOrderTotals(
        [{ lineTotal: itemsSubtotal }, { lineTotal: expressFee }],
        discountAmount
      );
      data.subtotal = totals.subtotal.toFixed(2);
      data.discountAmount = totals.discountAmount.toFixed(2);
      data.totalAmount = totals.totalAmount.toFixed(2);
    }

    const updated = await tx.order.update({
      where: { id },
      data,
      include: ORDER_DETAIL_INCLUDE,
    });

    return {
      order: serializeOrder(updated),
      stockUpdates,
    };
  });
}

export async function updateSelectionStatus(id, payload = {}, user = null) {
  const nextStatus = String(payload.status ?? '').trim().toUpperCase();
  if (!Object.values(ORDER_STATUS).includes(nextStatus)) {
    throw new AppError(
      `Invalid status. Allowed: ${Object.values(ORDER_STATUS).join(', ')}`,
      400,
      'INVALID_ORDER_STATUS'
    );
  }

  return prisma.$transaction(async (tx) => {
    const existing = await tx.order.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!existing) {
      throw new AppError('Case selection order not found', 404, 'SELECTION_NOT_FOUND');
    }

    if (!isValidStatusTransition(existing.status, nextStatus)) {
      throw new AppError(
        `Invalid status transition from ${existing.status} to ${nextStatus}`,
        409,
        'INVALID_STATUS_TRANSITION'
      );
    }

    if (!user && existing.status !== ORDER_STATUS.DRAFT) {
      throw new AppError(
        'Staff authentication required to change status of submitted orders',
        401,
        'AUTH_REQUIRED'
      );
    }

    const stockUpdates = [];

    // Verify catalog items remain active and deduct stock when submitting a DRAFT
    if (existing.status === ORDER_STATUS.DRAFT && nextStatus !== ORDER_STATUS.CANCELLED) {
      for (const item of existing.items) {
        const [model, caseType, design] = await Promise.all([
          tx.phoneModel.findUnique({ where: { id: item.phoneModelId }, include: { brand: true } }),
          tx.caseType.findUnique({ where: { id: item.caseTypeId } }),
          item.designTemplateId
            ? tx.designTemplate.findUnique({ where: { id: item.designTemplateId } })
            : Promise.resolve(null),
        ]);

        if (!model || !model.isActive || !model.brand?.isActive) {
          throw new AppError(
            `Phone model #${item.phoneModelId} is unavailable`,
            400,
            'MODEL_UNAVAILABLE'
          );
        }
        if (!caseType || !caseType.isActive) {
          throw new AppError(
            `Case type #${item.caseTypeId} is unavailable`,
            400,
            'CASE_TYPE_UNAVAILABLE'
          );
        }
        if (item.designTemplateId && (!design || !design.isActive)) {
          throw new AppError(
            `Design template #${item.designTemplateId} is unavailable`,
            400,
            'DESIGN_UNAVAILABLE'
          );
        }

        const deduct = await tx.phoneModelCaseStock.updateMany({
          where: {
            phoneModelId: item.phoneModelId,
            caseTypeId: item.caseTypeId,
            blankColor: { equals: item.blankColor, mode: 'insensitive' },
            isAvailable: true,
            stockQty: { gte: item.quantity },
          },
          data: { stockQty: { decrement: item.quantity } },
        });
        if (deduct.count === 0) {
          throw new AppError(
            `Insufficient blank stock to submit draft item (${item.blankColor})`,
            409,
            'INSUFFICIENT_STOCK'
          );
        }
        if (item.designTemplateId) {
          await tx.designTemplate.update({
            where: { id: item.designTemplateId },
            data: { usageCount: { increment: item.quantity } },
          });
        }
        const updatedStock = await tx.phoneModelCaseStock.findFirst({
          where: {
            phoneModelId: item.phoneModelId,
            caseTypeId: item.caseTypeId,
            blankColor: { equals: item.blankColor, mode: 'insensitive' },
          },
        });
        if (updatedStock) stockUpdates.push(updatedStock);
      }
    }

    // Restore stock if cancelling a previously stocked order
    if (existing.status !== ORDER_STATUS.DRAFT && nextStatus === ORDER_STATUS.CANCELLED) {
      const restored = await restoreOrderStock(tx, existing.items);
      stockUpdates.push(...restored);
    }

    const now = new Date();
    const statusData = { status: nextStatus };

    if (nextStatus === ORDER_STATUS.PRINTING && !existing.printStartedAt) {
      statusData.printStartedAt = now;
    } else if (nextStatus === ORDER_STATUS.READY && !existing.readyAt) {
      statusData.readyAt = now;
    } else if (nextStatus === ORDER_STATUS.COMPLETED && !existing.completedAt) {
      statusData.completedAt = now;
    } else if (nextStatus === ORDER_STATUS.CANCELLED) {
      statusData.cancelledAt = now;
      if (payload.cancelReason) {
        statusData.cancelReason = String(payload.cancelReason).trim();
      }
    }

    const updated = await tx.order.update({
      where: { id },
      data: {
        ...statusData,
        statusLogs: {
          create: {
            fromStatus: existing.status,
            toStatus: nextStatus,
            changedBy: user ? user.username : existing.stationId || 'kiosk',
            note: payload.note
              ? String(payload.note).trim()
              : payload.cancelReason
                ? String(payload.cancelReason).trim()
                : null,
          },
        },
      },
      include: ORDER_DETAIL_INCLUDE,
    });

    return {
      order: serializeOrder(updated),
      fromStatus: existing.status,
      toStatus: nextStatus,
      stockUpdates,
    };
  });
}

export async function deleteSelection(id, user = null) {
  const existing = await prisma.order.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Case selection order not found', 404, 'SELECTION_NOT_FOUND');
  }

  const allowedToDelete = user
    ? [ORDER_STATUS.DRAFT, ORDER_STATUS.CANCELLED]
    : [ORDER_STATUS.DRAFT];

  if (!allowedToDelete.includes(existing.status)) {
    throw new AppError(
      `Only ${allowedToDelete.join(' or ')} orders can be deleted. Cancel the order instead.`,
      409,
      'CANNOT_DELETE_ACTIVE_ORDER'
    );
  }

  await prisma.order.delete({ where: { id } });
  return { deletedId: id, orderCode: existing.orderCode };
}
