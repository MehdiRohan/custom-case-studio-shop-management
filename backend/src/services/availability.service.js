import { prisma } from '../config/database.js';
import {
  buildPaginationMeta,
  generateSku,
  parseBooleanQuery,
  parsePagination,
  sanitizeSearchQuery,
  toDecimalNumber,
} from '../utils/helpers.js';
import { AppError } from '../utils/response.js';

function serializeAvailabilityRow(row) {
  const basePrice = toDecimalNumber(row.caseType?.basePrice ?? 0);
  const printSetupFee = toDecimalNumber(row.caseType?.printSetupFee ?? 0);
  const priceOverride =
    row.priceOverride !== null && row.priceOverride !== undefined
      ? toDecimalNumber(row.priceOverride)
      : null;

  return {
    id: row.id,
    phoneModelId: row.phoneModelId,
    caseTypeId: row.caseTypeId,
    blankColor: row.blankColor,
    sku: row.sku,
    stockQty: row.stockQty,
    lowStockAlert: row.lowStockAlert,
    isLowStock: row.stockQty <= row.lowStockAlert,
    isOutOfStock: row.stockQty <= 0,
    isAvailable: row.isAvailable,
    priceOverride,
    effectivePrice: priceOverride ?? basePrice,
    printSetupFee,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    phoneModel: row.phoneModel,
    caseType: row.caseType
      ? {
          id: row.caseType.id,
          name: row.caseType.name,
          slug: row.caseType.slug,
          material: row.caseType.material,
          finish: row.caseType.finish,
          basePrice,
          printSetupFee,
          supportsMagSafe: row.caseType.supportsMagSafe,
          isActive: row.caseType.isActive,
        }
      : undefined,
  };
}

export async function listAvailability(query = {}) {
  const includeInactive = parseBooleanQuery(query.includeInactive, false);
  const inStockOnly = parseBooleanQuery(query.inStockOnly, false);
  const lowStockOnly = parseBooleanQuery(query.lowStockOnly, false);
  const fetchAll = parseBooleanQuery(query.all, false);
  const search = sanitizeSearchQuery(query.search);
  const blankColor =
    typeof query.blankColor === 'string' ? query.blankColor.trim() : '';

  const phoneModelId = query.phoneModelId
    ? Number.parseInt(query.phoneModelId, 10)
    : null;
  if (query.phoneModelId && (!Number.isInteger(phoneModelId) || phoneModelId <= 0)) {
    throw new AppError('Invalid phoneModelId filter', 400, 'INVALID_MODEL_ID');
  }

  const brandId = query.brandId ? Number.parseInt(query.brandId, 10) : null;
  if (query.brandId && (!Number.isInteger(brandId) || brandId <= 0)) {
    throw new AppError('Invalid brandId filter', 400, 'INVALID_BRAND_ID');
  }

  const caseTypeId = query.caseTypeId
    ? Number.parseInt(query.caseTypeId, 10)
    : null;
  if (query.caseTypeId && (!Number.isInteger(caseTypeId) || caseTypeId <= 0)) {
    throw new AppError('Invalid caseTypeId filter', 400, 'INVALID_CASE_TYPE_ID');
  }

  const phoneModelFilter = {
    ...(brandId ? { brandId } : {}),
    ...(includeInactive ? {} : { isActive: true, brand: { isActive: true } }),
  };

  const where = {
    ...(phoneModelId ? { phoneModelId } : {}),
    ...(caseTypeId ? { caseTypeId } : {}),
    ...(blankColor ? { blankColor: { equals: blankColor, mode: 'insensitive' } } : {}),
    ...(inStockOnly ? { isAvailable: true, stockQty: { gt: 0 } } : {}),
    ...(!includeInactive
      ? {
          isAvailable: true,
          caseType: { isActive: true },
        }
      : {}),
    ...(Object.keys(phoneModelFilter).length > 0
      ? { phoneModel: phoneModelFilter }
      : {}),
    ...(search
      ? {
          OR: [
            { sku: { contains: search, mode: 'insensitive' } },
            { blankColor: { contains: search, mode: 'insensitive' } },
            { phoneModel: { name: { contains: search, mode: 'insensitive' } } },
            { phoneModel: { brand: { name: { contains: search, mode: 'insensitive' } } } },
            { caseType: { name: { contains: search, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };

  const include = {
    phoneModel: {
      select: {
        id: true,
        name: true,
        slug: true,
        isActive: true,
        brand: { select: { id: true, name: true, slug: true, isActive: true } },
      },
    },
    caseType: true,
  };

  const orderBy = [
    { phoneModel: { brand: { sortOrder: 'asc' } } },
    { phoneModel: { sortOrder: 'asc' } },
    { caseType: { sortOrder: 'asc' } },
    { blankColor: 'asc' },
  ];

  if (lowStockOnly) {
    const allRows = await prisma.phoneModelCaseStock.findMany({
      where,
      include,
      orderBy: [{ stockQty: 'asc' }, ...orderBy],
    });
    const filtered = allRows
      .filter((r) => r.stockQty <= r.lowStockAlert)
      .map(serializeAvailabilityRow);

    if (fetchAll) {
      return { items: filtered, pagination: null };
    }
    const { page, limit, skip } = parsePagination(query);
    return {
      items: filtered.slice(skip, skip + limit),
      pagination: buildPaginationMeta(filtered.length, page, limit),
    };
  }

  if (fetchAll) {
    const rows = await prisma.phoneModelCaseStock.findMany({
      where,
      include,
      orderBy,
      take: query._isStaff ? undefined : 250,
    });
    return {
      items: rows.map(serializeAvailabilityRow),
      pagination: null,
    };
  }

  const { page, limit, skip, take } = parsePagination(query);
  const [total, rows] = await prisma.$transaction([
    prisma.phoneModelCaseStock.count({ where }),
    prisma.phoneModelCaseStock.findMany({ where, include, orderBy, skip, take }),
  ]);

  return {
    items: rows.map(serializeAvailabilityRow),
    pagination: buildPaginationMeta(total, page, limit),
  };
}

export async function checkAvailability(query = {}) {
  const phoneModelId = Number.parseInt(query.phoneModelId, 10);
  const caseTypeId = Number.parseInt(query.caseTypeId, 10);
  const quantity = Math.max(1, Number.parseInt(query.quantity, 10) || 1);
  const blankColor =
    typeof query.blankColor === 'string' && query.blankColor.trim()
      ? query.blankColor.trim()
      : null;

  if (!Number.isInteger(phoneModelId) || phoneModelId <= 0) {
    throw new AppError('Valid phoneModelId is required', 400, 'INVALID_MODEL_ID');
  }

  if (!Number.isInteger(caseTypeId) || caseTypeId <= 0) {
    throw new AppError('Valid caseTypeId is required', 400, 'INVALID_CASE_TYPE_ID');
  }

  const [model, caseType, stocks] = await Promise.all([
    prisma.phoneModel.findUnique({
      where: { id: phoneModelId },
      include: { brand: { select: { id: true, name: true, isActive: true } } },
    }),
    prisma.caseType.findUnique({ where: { id: caseTypeId } }),
    prisma.phoneModelCaseStock.findMany({
      where: {
        phoneModelId,
        caseTypeId,
        ...(blankColor
          ? { blankColor: { equals: blankColor, mode: 'insensitive' } }
          : {}),
      },
      orderBy: { blankColor: 'asc' },
    }),
  ]);

  if (!model || !model.isActive || !model.brand.isActive) {
    return {
      available: false,
      reason: 'Selected phone model is inactive or not found',
      stockQty: 0,
      variants: [],
    };
  }

  if (!caseType || !caseType.isActive) {
    return {
      available: false,
      reason: 'Selected case type is inactive or not found',
      stockQty: 0,
      variants: [],
    };
  }

  const basePrice = toDecimalNumber(caseType.basePrice);
  const printSetupFee = toDecimalNumber(caseType.printSetupFee);

  const variants = stocks.map((s) => {
    const override =
      s.priceOverride !== null && s.priceOverride !== undefined
        ? toDecimalNumber(s.priceOverride)
        : null;
    const effectivePrice = override ?? basePrice;
    const canFulfill = s.isAvailable && s.stockQty >= quantity;

    return {
      id: s.id,
      blankColor: s.blankColor,
      sku: s.sku,
      stockQty: s.stockQty,
      isAvailable: s.isAvailable,
      canFulfill,
      remainingAfterOrder: Math.max(0, s.stockQty - quantity),
      effectivePrice,
      printSetupFee,
      unitTotal: toDecimalNumber(effectivePrice + printSetupFee),
    };
  });

  const matching = variants.find((v) => v.canFulfill) || null;

  return {
    available: Boolean(matching),
    phoneModelId,
    caseTypeId,
    requestedQuantity: quantity,
    selectedVariant: matching,
    variants,
    reason: matching
      ? null
      : variants.length === 0
        ? 'No stock variant configured for this phone model and case type'
        : 'Insufficient stock or blank case unavailable',
  };
}

export async function getAvailabilityByModel(phoneModelId, query = {}) {
  const includeInactive = parseBooleanQuery(query.includeInactive, false);

  const model = await prisma.phoneModel.findUnique({
    where: { id: phoneModelId },
    include: {
      brand: { select: { id: true, name: true, slug: true, isActive: true } },
    },
  });

  if (!model || (!includeInactive && (!model.isActive || !model.brand.isActive))) {
    throw new AppError('Phone model not found', 404, 'MODEL_NOT_FOUND');
  }

  const stocks = await prisma.phoneModelCaseStock.findMany({
    where: {
      phoneModelId,
      ...(includeInactive
        ? {}
        : {
            isAvailable: true,
            caseType: { isActive: true },
          }),
    },
    include: { caseType: true },
    orderBy: [{ caseType: { sortOrder: 'asc' } }, { blankColor: 'asc' }],
  });

  const groupedMap = new Map();

  for (const row of stocks) {
    const ctId = row.caseTypeId;
    if (!groupedMap.has(ctId)) {
      groupedMap.set(ctId, {
        caseType: {
          id: row.caseType.id,
          name: row.caseType.name,
          slug: row.caseType.slug,
          description: row.caseType.description,
          material: row.caseType.material,
          finish: row.caseType.finish,
          basePrice: toDecimalNumber(row.caseType.basePrice),
          printSetupFee: toDecimalNumber(row.caseType.printSetupFee),
          supportsMagSafe: row.caseType.supportsMagSafe,
          isActive: row.caseType.isActive,
        },
        inStock: false,
        totalStockQty: 0,
        variants: [],
      });
    }

    const group = groupedMap.get(ctId);
    const priceOverride =
      row.priceOverride !== null && row.priceOverride !== undefined
        ? toDecimalNumber(row.priceOverride)
        : null;

    const variant = {
      id: row.id,
      blankColor: row.blankColor,
      sku: row.sku,
      stockQty: row.stockQty,
      lowStockAlert: row.lowStockAlert,
      isLowStock: row.stockQty <= row.lowStockAlert,
      isAvailable: row.isAvailable,
      priceOverride,
      effectivePrice: priceOverride ?? group.caseType.basePrice,
    };

    group.variants.push(variant);
    group.totalStockQty += row.stockQty;
    if (row.isAvailable && row.stockQty > 0) {
      group.inStock = true;
    }
  }

  return {
    phoneModel: model,
    caseOptions: Array.from(groupedMap.values()),
  };
}

export async function getLowStockAlerts() {
  const rows = await prisma.phoneModelCaseStock.findMany({
    where: {
      phoneModel: { isActive: true, brand: { isActive: true } },
      caseType: { isActive: true },
    },
    include: {
      phoneModel: {
        select: {
          id: true,
          name: true,
          slug: true,
          brand: { select: { id: true, name: true, slug: true } },
        },
      },
      caseType: true,
    },
    orderBy: [{ stockQty: 'asc' }, { updatedAt: 'asc' }],
  });

  return rows
    .filter((row) => row.stockQty <= row.lowStockAlert)
    .map(serializeAvailabilityRow);
}

export async function upsertAvailability(payload = {}) {
  const phoneModelId = Number.parseInt(payload.phoneModelId, 10);
  const caseTypeId = Number.parseInt(payload.caseTypeId, 10);

  if (!Number.isInteger(phoneModelId) || phoneModelId <= 0) {
    throw new AppError('Valid phoneModelId is required', 400, 'INVALID_MODEL_ID');
  }

  if (!Number.isInteger(caseTypeId) || caseTypeId <= 0) {
    throw new AppError('Valid caseTypeId is required', 400, 'INVALID_CASE_TYPE_ID');
  }

  const [phoneModel, caseType] = await Promise.all([
    prisma.phoneModel.findUnique({
      where: { id: phoneModelId },
      include: { brand: { select: { slug: true } } },
    }),
    prisma.caseType.findUnique({ where: { id: caseTypeId } }),
  ]);

  if (!phoneModel) {
    throw new AppError('Phone model not found', 404, 'MODEL_NOT_FOUND');
  }

  if (!caseType) {
    throw new AppError('Case type not found', 404, 'CASE_TYPE_NOT_FOUND');
  }

  const blankColor = String(payload.blankColor || 'Black').trim() || 'Black';
  const stockQty =
    payload.stockQty !== undefined ? Number.parseInt(payload.stockQty, 10) : 0;
  if (!Number.isInteger(stockQty) || stockQty < 0) {
    throw new AppError('stockQty must be a non-negative integer', 400, 'INVALID_STOCK_QTY');
  }

  const lowStockAlert =
    payload.lowStockAlert !== undefined
      ? Number.parseInt(payload.lowStockAlert, 10)
      : 5;
  if (!Number.isInteger(lowStockAlert) || lowStockAlert < 0) {
    throw new AppError(
      'lowStockAlert must be a non-negative integer',
      400,
      'INVALID_LOW_STOCK_ALERT'
    );
  }

  let priceOverride = null;
  if (payload.priceOverride !== undefined && payload.priceOverride !== null) {
    const parsedPrice = Number(payload.priceOverride);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      throw new AppError('priceOverride must be non-negative', 400, 'INVALID_PRICE');
    }
    priceOverride = toDecimalNumber(parsedPrice).toFixed(2);
  }

  const sku = payload.sku
    ? String(payload.sku).trim().toUpperCase()
    : generateSku(phoneModel.brand.slug, phoneModel.slug, caseType.slug, blankColor);

  const isAvailable =
    payload.isAvailable !== undefined ? Boolean(payload.isAvailable) : true;

  const saved = await prisma.phoneModelCaseStock.upsert({
    where: {
      phoneModelId_caseTypeId_blankColor: {
        phoneModelId,
        caseTypeId,
        blankColor,
      },
    },
    update: {
      sku,
      stockQty,
      lowStockAlert,
      priceOverride,
      isAvailable,
    },
    create: {
      phoneModelId,
      caseTypeId,
      blankColor,
      sku,
      stockQty,
      lowStockAlert,
      priceOverride,
      isAvailable,
    },
    include: {
      phoneModel: {
        select: {
          id: true,
          name: true,
          slug: true,
          isActive: true,
          brand: { select: { id: true, name: true, slug: true, isActive: true } },
        },
      },
      caseType: true,
    },
  });

  return serializeAvailabilityRow(saved);
}

export async function adjustStock(stockId, payload = {}) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.phoneModelCaseStock.findUnique({
      where: { id: stockId },
    });

    if (!existing) {
      throw new AppError('Stock availability record not found', 404, 'STOCK_NOT_FOUND');
    }

    let nextStockQty = existing.stockQty;

    if (payload.delta !== undefined) {
      const delta = Number.parseInt(payload.delta, 10);
      if (!Number.isInteger(delta)) {
        throw new AppError('delta must be an integer', 400, 'INVALID_DELTA');
      }
      nextStockQty = existing.stockQty + delta;
    } else if (payload.stockQty !== undefined) {
      const explicitQty = Number.parseInt(payload.stockQty, 10);
      if (!Number.isInteger(explicitQty)) {
        throw new AppError('stockQty must be an integer', 400, 'INVALID_STOCK_QTY');
      }
      nextStockQty = explicitQty;
    }

    if (nextStockQty < 0) {
      throw new AppError(
        `Insufficient stock. Current quantity is ${existing.stockQty}`,
        400,
        'INSUFFICIENT_STOCK'
      );
    }

    const data = { stockQty: nextStockQty };

    if (payload.isAvailable !== undefined) {
      data.isAvailable = Boolean(payload.isAvailable);
    }

    if (payload.lowStockAlert !== undefined) {
      const alertVal = Number.parseInt(payload.lowStockAlert, 10);
      if (!Number.isInteger(alertVal) || alertVal < 0) {
        throw new AppError('lowStockAlert must be >= 0', 400, 'INVALID_LOW_STOCK_ALERT');
      }
      data.lowStockAlert = alertVal;
    }

    if (payload.priceOverride !== undefined) {
      if (payload.priceOverride === null) {
        data.priceOverride = null;
      } else {
        const priceVal = Number(payload.priceOverride);
        if (!Number.isFinite(priceVal) || priceVal < 0) {
          throw new AppError('priceOverride must be >= 0', 400, 'INVALID_PRICE');
        }
        data.priceOverride = toDecimalNumber(priceVal).toFixed(2);
      }
    }

    const updated = await tx.phoneModelCaseStock.update({
      where: { id: stockId },
      data,
      include: {
        phoneModel: {
          select: {
            id: true,
            name: true,
            slug: true,
            isActive: true,
            brand: { select: { id: true, name: true, slug: true, isActive: true } },
          },
        },
        caseType: true,
      },
    });

    return serializeAvailabilityRow(updated);
  });
}

export async function bulkUpdateAvailability(updates) {
  if (!Array.isArray(updates) || updates.length === 0) {
    throw new AppError(
      'updates must be a non-empty array',
      400,
      'INVALID_BULK_UPDATES'
    );
  }

  const results = [];
  for (const item of updates) {
    if (item.id) {
      results.push(await adjustStock(Number.parseInt(item.id, 10), item));
    } else {
      results.push(await upsertAvailability(item));
    }
  }

  return results;
}
