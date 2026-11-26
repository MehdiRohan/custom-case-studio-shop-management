import { CASE_FINISH } from '../config/constants.js';
import { prisma } from '../config/database.js';
import {
  buildPaginationMeta,
  generateSku,
  parseBooleanQuery,
  parsePagination,
  sanitizeSearchQuery,
  slugify,
  toDecimalNumber,
} from '../utils/helpers.js';
import { AppError } from '../utils/response.js';

function serializeCaseType(caseType, phoneModelId = null) {
  const basePrice = toDecimalNumber(caseType.basePrice);
  const printSetupFee = toDecimalNumber(caseType.printSetupFee);

  const formatted = {
    id: caseType.id,
    name: caseType.name,
    slug: caseType.slug,
    description: caseType.description,
    material: caseType.material,
    finish: caseType.finish,
    basePrice,
    printSetupFee,
    supportsMagSafe: caseType.supportsMagSafe,
    isActive: caseType.isActive,
    sortOrder: caseType.sortOrder,
    createdAt: caseType.createdAt,
    updatedAt: caseType.updatedAt,
    _count: caseType._count,
  };

  if (Array.isArray(caseType.modelStocks)) {
    const variants = caseType.modelStocks.map((stock) => {
      const priceOverride =
        stock.priceOverride !== null && stock.priceOverride !== undefined
          ? toDecimalNumber(stock.priceOverride)
          : null;

      return {
        id: stock.id,
        phoneModelId: stock.phoneModelId,
        blankColor: stock.blankColor,
        sku: stock.sku,
        stockQty: stock.stockQty,
        lowStockAlert: stock.lowStockAlert,
        priceOverride,
        effectivePrice: priceOverride ?? basePrice,
        isAvailable: stock.isAvailable,
        phoneModel: stock.phoneModel,
      };
    });

    formatted.modelStocks = variants;

    if (phoneModelId) {
      const availableVariants = variants.filter(
        (v) => v.isAvailable && v.stockQty > 0
      );
      formatted.modelAvailability = {
        phoneModelId,
        inStock: availableVariants.length > 0,
        totalStockQty: variants.reduce((sum, v) => sum + v.stockQty, 0),
        availableColors: availableVariants.map((v) => v.blankColor),
      };
    }
  }

  return formatted;
}

function parseNonNegativeMoney(value, fieldName) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    throw new AppError(
      `${fieldName} must be a non-negative number`,
      400,
      'INVALID_PRICE'
    );
  }
  return toDecimalNumber(num).toFixed(2);
}

export async function listCaseTypes(query = {}) {
  const includeInactive = parseBooleanQuery(query.includeInactive, false);
  const magSafeOnly = parseBooleanQuery(query.magSafeOnly, false);
  const fetchAll = parseBooleanQuery(query.all, false);
  const search = sanitizeSearchQuery(query.search);

  const finish =
    typeof query.finish === 'string' && query.finish.trim()
      ? query.finish.trim().toUpperCase()
      : null;

  if (finish && !Object.values(CASE_FINISH).includes(finish)) {
    throw new AppError(
      `Invalid finish filter. Allowed values: ${Object.values(CASE_FINISH).join(', ')}`,
      400,
      'INVALID_CASE_FINISH'
    );
  }

  const phoneModelId = query.phoneModelId
    ? Number.parseInt(query.phoneModelId, 10)
    : null;
  if (query.phoneModelId && (!Number.isInteger(phoneModelId) || phoneModelId <= 0)) {
    throw new AppError('Invalid phoneModelId filter', 400, 'INVALID_MODEL_ID');
  }

  const where = {
    ...(includeInactive ? {} : { isActive: true }),
    ...(finish ? { finish } : {}),
    ...(magSafeOnly ? { supportsMagSafe: true } : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { material: { contains: search, mode: 'insensitive' } },
            { description: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const include = {
    _count: {
      select: { modelStocks: true },
    },
    ...(phoneModelId
      ? {
          modelStocks: {
            where: {
              phoneModelId,
              ...(includeInactive ? {} : { isAvailable: true }),
            },
            orderBy: { blankColor: 'asc' },
          },
        }
      : {}),
  };

  const orderBy = [{ sortOrder: 'asc' }, { name: 'asc' }, { id: 'asc' }];

  if (fetchAll) {
    const rawItems = await prisma.caseType.findMany({
      where,
      include,
      orderBy,
      take: query._isStaff ? undefined : 250,
    });
    return {
      items: rawItems.map((item) => serializeCaseType(item, phoneModelId)),
      pagination: null,
    };
  }

  const { page, limit, skip, take } = parsePagination(query);
  const [total, rawItems] = await prisma.$transaction([
    prisma.caseType.count({ where }),
    prisma.caseType.findMany({ where, include, orderBy, skip, take }),
  ]);

  return {
    items: rawItems.map((item) => serializeCaseType(item, phoneModelId)),
    pagination: buildPaginationMeta(total, page, limit),
  };
}

export async function getCaseTypeByIdentifier(identifier, query = {}) {
  const includeInactive = parseBooleanQuery(query.includeInactive, false);
  const raw = String(identifier ?? '').trim();

  if (!raw) {
    throw new AppError('Case type identifier is required', 400, 'INVALID_IDENTIFIER');
  }

  const phoneModelId = query.phoneModelId
    ? Number.parseInt(query.phoneModelId, 10)
    : null;
  if (query.phoneModelId && (!Number.isInteger(phoneModelId) || phoneModelId <= 0)) {
    throw new AppError('Invalid phoneModelId filter', 400, 'INVALID_MODEL_ID');
  }

  const isNumericId = /^\d+$/.test(raw);
  const where = isNumericId
    ? { id: Number.parseInt(raw, 10) }
    : { slug: raw.toLowerCase() };

  const caseType = await prisma.caseType.findUnique({
    where,
    include: {
      modelStocks: {
        where: {
          ...(phoneModelId ? { phoneModelId } : {}),
          ...(includeInactive ? {} : { isAvailable: true }),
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
        },
        orderBy: [{ phoneModelId: 'asc' }, { blankColor: 'asc' }],
      },
      _count: {
        select: { modelStocks: true },
      },
    },
  });

  if (!caseType || (!includeInactive && !caseType.isActive)) {
    throw new AppError('Case type not found', 404, 'CASE_TYPE_NOT_FOUND');
  }

  return serializeCaseType(caseType, phoneModelId);
}

export async function createCaseType(payload = {}) {
  const name = String(payload.name ?? '').trim();
  const material = String(payload.material ?? '').trim();

  if (!name) {
    throw new AppError('Case type name is required', 400, 'CASE_TYPE_NAME_REQUIRED');
  }

  if (!material) {
    throw new AppError('Case material is required', 400, 'CASE_MATERIAL_REQUIRED');
  }

  if (payload.basePrice === undefined || payload.basePrice === null) {
    throw new AppError('basePrice is required', 400, 'BASE_PRICE_REQUIRED');
  }

  const finish = payload.finish
    ? String(payload.finish).trim().toUpperCase()
    : CASE_FINISH.MATTE;

  if (!Object.values(CASE_FINISH).includes(finish)) {
    throw new AppError(
      `Invalid finish. Allowed values: ${Object.values(CASE_FINISH).join(', ')}`,
      400,
      'INVALID_CASE_FINISH'
    );
  }

  const slug = slugify(payload.slug || name);
  if (!slug) {
    throw new AppError('Valid slug could not be generated', 400, 'INVALID_SLUG');
  }

  const existing = await prisma.caseType.findFirst({
    where: {
      OR: [
        { name: { equals: name, mode: 'insensitive' } },
        { slug },
      ],
    },
  });

  if (existing) {
    throw new AppError(
      'A case type with this name or slug already exists',
      409,
      'CASE_TYPE_ALREADY_EXISTS'
    );
  }

  const created = await prisma.caseType.create({
    data: {
      name,
      slug,
      description: payload.description ? String(payload.description).trim() : null,
      material,
      finish,
      basePrice: parseNonNegativeMoney(payload.basePrice, 'basePrice'),
      printSetupFee:
        payload.printSetupFee !== undefined
          ? parseNonNegativeMoney(payload.printSetupFee, 'printSetupFee')
          : '0.00',
      supportsMagSafe: Boolean(payload.supportsMagSafe),
      isActive: payload.isActive !== undefined ? Boolean(payload.isActive) : true,
      sortOrder:
        payload.sortOrder !== undefined ? Number.parseInt(payload.sortOrder, 10) || 0 : 0,
    },
    include: {
      _count: { select: { modelStocks: true } },
    },
  });

  return serializeCaseType(created);
}

export async function updateCaseType(id, payload = {}) {
  const existing = await prisma.caseType.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Case type not found', 404, 'CASE_TYPE_NOT_FOUND');
  }

  const data = {};

  if (payload.name !== undefined) {
    const name = String(payload.name).trim();
    if (!name) {
      throw new AppError('Case type name cannot be empty', 400, 'INVALID_CASE_TYPE_NAME');
    }
    data.name = name;
    if (payload.slug === undefined) {
      data.slug = slugify(name);
    }
  }

  if (payload.slug !== undefined) {
    const nextSlug = slugify(payload.slug);
    if (!nextSlug) {
      throw new AppError('Case type slug cannot be empty', 400, 'INVALID_SLUG');
    }
    data.slug = nextSlug;
  }

  if (payload.description !== undefined) {
    data.description = payload.description ? String(payload.description).trim() : null;
  }

  if (payload.material !== undefined) {
    const material = String(payload.material).trim();
    if (!material) {
      throw new AppError('Material cannot be empty', 400, 'INVALID_MATERIAL');
    }
    data.material = material;
  }

  if (payload.finish !== undefined) {
    const finish = String(payload.finish).trim().toUpperCase();
    if (!Object.values(CASE_FINISH).includes(finish)) {
      throw new AppError(
        `Invalid finish. Allowed values: ${Object.values(CASE_FINISH).join(', ')}`,
        400,
        'INVALID_CASE_FINISH'
      );
    }
    data.finish = finish;
  }

  if (payload.basePrice !== undefined) {
    data.basePrice = parseNonNegativeMoney(payload.basePrice, 'basePrice');
  }

  if (payload.printSetupFee !== undefined) {
    data.printSetupFee = parseNonNegativeMoney(payload.printSetupFee, 'printSetupFee');
  }

  if (payload.supportsMagSafe !== undefined) {
    data.supportsMagSafe = Boolean(payload.supportsMagSafe);
  }

  if (payload.isActive !== undefined) {
    data.isActive = Boolean(payload.isActive);
  }

  if (payload.sortOrder !== undefined) {
    const parsedOrder = Number.parseInt(payload.sortOrder, 10);
    if (Number.isNaN(parsedOrder)) {
      throw new AppError('sortOrder must be an integer', 400, 'INVALID_SORT_ORDER');
    }
    data.sortOrder = parsedOrder;
  }

  if (data.name || data.slug) {
    const conflict = await prisma.caseType.findFirst({
      where: {
        id: { not: id },
        OR: [
          ...(data.name ? [{ name: { equals: data.name, mode: 'insensitive' } }] : []),
          ...(data.slug ? [{ slug: data.slug }] : []),
        ],
      },
    });
    if (conflict) {
      throw new AppError(
        'Another case type already uses this name or slug',
        409,
        'CASE_TYPE_ALREADY_EXISTS'
      );
    }
  }

  const updated = await prisma.caseType.update({
    where: { id },
    data,
    include: {
      _count: { select: { modelStocks: true } },
    },
  });

  return serializeCaseType(updated);
}

export async function toggleCaseTypeActive(id) {
  const existing = await prisma.caseType.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Case type not found', 404, 'CASE_TYPE_NOT_FOUND');
  }

  const updated = await prisma.caseType.update({
    where: { id },
    data: { isActive: !existing.isActive },
    include: {
      _count: { select: { modelStocks: true } },
    },
  });

  return serializeCaseType(updated);
}

export async function reorderCaseTypes(orderedIds) {
  if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
    throw new AppError(
      'orderedIds must be a non-empty array of case type IDs',
      400,
      'INVALID_ORDERED_IDS'
    );
  }

  const parsedIds = orderedIds.map((rawId) => Number.parseInt(rawId, 10));
  if (parsedIds.some((id) => !Number.isInteger(id) || id <= 0)) {
    throw new AppError(
      'All orderedIds must be positive integers',
      400,
      'INVALID_ORDERED_IDS'
    );
  }

  const uniqueIds = [...new Set(parsedIds)];

  await prisma.$transaction(
    uniqueIds.map((caseTypeId, index) =>
      prisma.caseType.update({
        where: { id: caseTypeId },
        data: { sortOrder: index + 1 },
      })
    )
  );

  const items = await prisma.caseType.findMany({
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    include: {
      _count: { select: { modelStocks: true } },
    },
  });

  return items.map((item) => serializeCaseType(item));
}

export async function upsertCaseStock(caseTypeId, payload = {}) {
  const phoneModelId = Number.parseInt(payload.phoneModelId, 10);
  if (!Number.isInteger(phoneModelId) || phoneModelId <= 0) {
    throw new AppError('Valid phoneModelId is required', 400, 'INVALID_MODEL_ID');
  }

  const [caseType, phoneModel] = await Promise.all([
    prisma.caseType.findUnique({ where: { id: caseTypeId } }),
    prisma.phoneModel.findUnique({
      where: { id: phoneModelId },
      include: { brand: { select: { slug: true } } },
    }),
  ]);

  if (!caseType) {
    throw new AppError('Case type not found', 404, 'CASE_TYPE_NOT_FOUND');
  }

  if (!phoneModel) {
    throw new AppError('Phone model not found', 404, 'MODEL_NOT_FOUND');
  }

  const blankColor = String(payload.blankColor || 'Black').trim() || 'Black';
  const stockQty =
    payload.stockQty !== undefined ? Number.parseInt(payload.stockQty, 10) : 0;
  if (!Number.isInteger(stockQty) || stockQty < 0) {
    throw new AppError(
      'stockQty must be a non-negative integer',
      400,
      'INVALID_STOCK_QTY'
    );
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

  const priceOverride =
    payload.priceOverride === null || payload.priceOverride === undefined
      ? null
      : parseNonNegativeMoney(payload.priceOverride, 'priceOverride');

  const sku = payload.sku
    ? String(payload.sku).trim().toUpperCase()
    : generateSku(phoneModel.brand.slug, phoneModel.slug, caseType.slug, blankColor);

  const isAvailable =
    payload.isAvailable !== undefined ? Boolean(payload.isAvailable) : true;

  const stock = await prisma.phoneModelCaseStock.upsert({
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
      caseType: true,
      phoneModel: {
        select: {
          id: true,
          name: true,
          slug: true,
          brand: { select: { id: true, name: true, slug: true } },
        },
      },
    },
  });

  return {
    ...stock,
    priceOverride:
      stock.priceOverride !== null ? toDecimalNumber(stock.priceOverride) : null,
    effectivePrice:
      stock.priceOverride !== null
        ? toDecimalNumber(stock.priceOverride)
        : toDecimalNumber(stock.caseType.basePrice),
  };
}

export async function deleteCaseType(id) {
  const existing = await prisma.caseType.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Case type not found', 404, 'CASE_TYPE_NOT_FOUND');
  }

  const referencedCount = await prisma.orderItem.count({
    where: { caseTypeId: id },
  });

  if (referencedCount > 0) {
    throw new AppError(
      'Cannot delete case type because it is referenced by existing orders. Deactivate it instead.',
      409,
      'CASE_TYPE_IN_USE'
    );
  }

  await prisma.caseType.delete({ where: { id } });
  return { deletedId: id, name: existing.name };
}
