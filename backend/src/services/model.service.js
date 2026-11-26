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

function serializeModelStock(stock) {
  const basePrice = toDecimalNumber(stock.caseType?.basePrice ?? 0);
  const priceOverride =
    stock.priceOverride !== null && stock.priceOverride !== undefined
      ? toDecimalNumber(stock.priceOverride)
      : null;

  return {
    id: stock.id,
    phoneModelId: stock.phoneModelId,
    caseTypeId: stock.caseTypeId,
    blankColor: stock.blankColor,
    sku: stock.sku,
    stockQty: stock.stockQty,
    lowStockAlert: stock.lowStockAlert,
    priceOverride,
    effectivePrice: priceOverride ?? basePrice,
    isAvailable: stock.isAvailable,
    caseType: stock.caseType
      ? {
          id: stock.caseType.id,
          name: stock.caseType.name,
          slug: stock.caseType.slug,
          material: stock.caseType.material,
          finish: stock.caseType.finish,
          basePrice,
          printSetupFee: toDecimalNumber(stock.caseType.printSetupFee),
          supportsMagSafe: stock.caseType.supportsMagSafe,
          isActive: stock.caseType.isActive,
        }
      : undefined,
  };
}

function validateDimensions(dimensionsMm) {
  if (dimensionsMm === undefined || dimensionsMm === null) {
    return null;
  }
  if (typeof dimensionsMm !== 'object' || Array.isArray(dimensionsMm)) {
    throw new AppError(
      'dimensionsMm must be a JSON object (e.g., { widthMm, heightMm, cornerRadiusMm })',
      400,
      'INVALID_DIMENSIONS'
    );
  }
  return dimensionsMm;
}

export async function listModels(query = {}) {
  const includeInactive = parseBooleanQuery(query.includeInactive, false);
  const popularOnly = parseBooleanQuery(query.popularOnly, false);
  const fetchAll = parseBooleanQuery(query.all, false);
  const search = sanitizeSearchQuery(query.search);

  const brandId = query.brandId ? Number.parseInt(query.brandId, 10) : null;
  if (query.brandId && (!Number.isInteger(brandId) || brandId <= 0)) {
    throw new AppError('Invalid brandId filter', 400, 'INVALID_BRAND_ID');
  }

  const brandSlug =
    typeof query.brandSlug === 'string' && query.brandSlug.trim()
      ? query.brandSlug.trim().toLowerCase()
      : null;

  const where = {
    ...(includeInactive ? {} : { isActive: true, brand: { isActive: true } }),
    ...(popularOnly ? { isPopular: true } : {}),
    ...(brandId ? { brandId } : {}),
    ...(brandSlug ? { brand: { slug: brandSlug, ...(includeInactive ? {} : { isActive: true }) } } : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { slug: { contains: search, mode: 'insensitive' } },
            { modelCode: { contains: search, mode: 'insensitive' } },
            { brand: { name: { contains: search, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };

  const include = {
    brand: {
      select: { id: true, name: true, slug: true, isActive: true },
    },
    _count: {
      select: {
        caseStocks: includeInactive
          ? true
          : { where: { isAvailable: true, stockQty: { gt: 0 }, caseType: { isActive: true } } },
      },
    },
  };

  const orderBy = [{ brand: { sortOrder: 'asc' } }, { sortOrder: 'asc' }, { name: 'asc' }, { id: 'asc' }];

  if (fetchAll) {
    const items = await prisma.phoneModel.findMany({
      where,
      include,
      orderBy,
      take: query._isStaff ? undefined : 250,
    });
    return { items, pagination: null };
  }

  const { page, limit, skip, take } = parsePagination(query);
  const [total, items] = await prisma.$transaction([
    prisma.phoneModel.count({ where }),
    prisma.phoneModel.findMany({ where, include, orderBy, skip, take }),
  ]);

  return {
    items,
    pagination: buildPaginationMeta(total, page, limit),
  };
}

export async function getModelByIdentifier(identifier, query = {}) {
  const includeInactive = parseBooleanQuery(query.includeInactive, false);
  const raw = String(identifier ?? '').trim();

  if (!raw) {
    throw new AppError('Model identifier is required', 400, 'INVALID_IDENTIFIER');
  }

  const isNumericId = /^\d+$/.test(raw);
  const where = isNumericId
    ? { id: Number.parseInt(raw, 10) }
    : { slug: raw.toLowerCase() };

  const model = await prisma.phoneModel.findUnique({
    where,
    include: {
      brand: {
        select: { id: true, name: true, slug: true, isActive: true },
      },
      caseStocks: {
        where: includeInactive
          ? undefined
          : {
              isAvailable: true,
              caseType: { isActive: true },
            },
        include: {
          caseType: true,
        },
        orderBy: [{ caseType: { sortOrder: 'asc' } }, { blankColor: 'asc' }],
      },
    },
  });

  if (!model || (!includeInactive && (!model.isActive || !model.brand.isActive))) {
    throw new AppError('Phone model not found', 404, 'MODEL_NOT_FOUND');
  }

  return {
    ...model,
    caseStocks: model.caseStocks.map(serializeModelStock),
  };
}

export async function createModel(payload = {}) {
  const brandId = Number.parseInt(payload.brandId, 10);
  if (!Number.isInteger(brandId) || brandId <= 0) {
    throw new AppError('Valid brandId is required', 400, 'INVALID_BRAND_ID');
  }

  const brand = await prisma.phoneBrand.findUnique({ where: { id: brandId } });
  if (!brand) {
    throw new AppError('Referenced phone brand not found', 404, 'BRAND_NOT_FOUND');
  }

  const name = String(payload.name ?? '').trim();
  if (!name) {
    throw new AppError('Model name is required', 400, 'MODEL_NAME_REQUIRED');
  }

  const slug = slugify(payload.slug || name);
  if (!slug) {
    throw new AppError('Valid model slug could not be generated', 400, 'INVALID_SLUG');
  }

  const modelCode = payload.modelCode ? String(payload.modelCode).trim() : null;
  const dimensionsMm = validateDimensions(payload.dimensionsMm);

  const duplicate = await prisma.phoneModel.findFirst({
    where: {
      OR: [
        { slug },
        { brandId, name: { equals: name, mode: 'insensitive' } },
        ...(modelCode ? [{ modelCode }] : []),
      ],
    },
  });

  if (duplicate) {
    throw new AppError(
      'A phone model with this name, slug, or modelCode already exists',
      409,
      'MODEL_ALREADY_EXISTS'
    );
  }

  const initializeDefaultStock = parseBooleanQuery(
    payload.initializeDefaultStock,
    false
  );
  const initialStockQty = Math.max(
    0,
    Number.parseInt(payload.initialStockQty, 10) || 0
  );

  const created = await prisma.$transaction(async (tx) => {
    const model = await tx.phoneModel.create({
      data: {
        brandId,
        name,
        slug,
        modelCode,
        dimensionsMm,
        cameraLayout: payload.cameraLayout
          ? String(payload.cameraLayout).trim()
          : 'standard',
        mockupImageUrl: payload.mockupImageUrl
          ? String(payload.mockupImageUrl).trim()
          : null,
        maskImageUrl: payload.maskImageUrl
          ? String(payload.maskImageUrl).trim()
          : null,
        isPopular: payload.isPopular !== undefined ? Boolean(payload.isPopular) : false,
        isActive: payload.isActive !== undefined ? Boolean(payload.isActive) : true,
        sortOrder:
          payload.sortOrder !== undefined ? Number.parseInt(payload.sortOrder, 10) || 0 : 0,
      },
      include: {
        brand: { select: { id: true, name: true, slug: true, isActive: true } },
      },
    });

    if (initializeDefaultStock) {
      const activeCaseTypes = await tx.caseType.findMany({
        where: { isActive: true },
      });

      if (activeCaseTypes.length > 0) {
        await tx.phoneModelCaseStock.createMany({
          data: activeCaseTypes.map((ct) => ({
            phoneModelId: model.id,
            caseTypeId: ct.id,
            blankColor: ct.supportsMagSafe ? 'Clear' : 'Black',
            sku: generateSku(
              brand.slug,
              model.slug,
              ct.slug,
              ct.supportsMagSafe ? 'Clear' : 'Black'
            ),
            stockQty: initialStockQty,
            lowStockAlert: 5,
            isAvailable: true,
          })),
          skipDuplicates: true,
        });
      }
    }

    return model;
  });

  return created;
}

export async function updateModel(id, payload = {}) {
  const existing = await prisma.phoneModel.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Phone model not found', 404, 'MODEL_NOT_FOUND');
  }

  const data = {};

  if (payload.brandId !== undefined) {
    const brandId = Number.parseInt(payload.brandId, 10);
    if (!Number.isInteger(brandId) || brandId <= 0) {
      throw new AppError('Invalid brandId', 400, 'INVALID_BRAND_ID');
    }
    const brand = await prisma.phoneBrand.findUnique({ where: { id: brandId } });
    if (!brand) {
      throw new AppError('Referenced phone brand not found', 404, 'BRAND_NOT_FOUND');
    }
    data.brandId = brandId;
  }

  if (payload.name !== undefined) {
    const name = String(payload.name).trim();
    if (!name) {
      throw new AppError('Model name cannot be empty', 400, 'INVALID_MODEL_NAME');
    }
    data.name = name;
    if (payload.slug === undefined) {
      data.slug = slugify(name);
    }
  }

  if (payload.slug !== undefined) {
    const nextSlug = slugify(payload.slug);
    if (!nextSlug) {
      throw new AppError('Model slug cannot be empty', 400, 'INVALID_SLUG');
    }
    data.slug = nextSlug;
  }

  if (payload.modelCode !== undefined) {
    data.modelCode = payload.modelCode ? String(payload.modelCode).trim() : null;
  }

  if (payload.dimensionsMm !== undefined) {
    data.dimensionsMm = validateDimensions(payload.dimensionsMm);
  }

  if (payload.cameraLayout !== undefined) {
    data.cameraLayout = payload.cameraLayout
      ? String(payload.cameraLayout).trim()
      : 'standard';
  }

  if (payload.mockupImageUrl !== undefined) {
    data.mockupImageUrl = payload.mockupImageUrl
      ? String(payload.mockupImageUrl).trim()
      : null;
  }

  if (payload.maskImageUrl !== undefined) {
    data.maskImageUrl = payload.maskImageUrl
      ? String(payload.maskImageUrl).trim()
      : null;
  }

  if (payload.isPopular !== undefined) {
    data.isPopular = Boolean(payload.isPopular);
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

  const targetBrandId = data.brandId ?? existing.brandId;
  const targetName = data.name ?? existing.name;

  const conflict = await prisma.phoneModel.findFirst({
    where: {
      id: { not: id },
      OR: [
        ...(data.slug ? [{ slug: data.slug }] : []),
        ...(data.modelCode ? [{ modelCode: data.modelCode }] : []),
        {
          brandId: targetBrandId,
          name: { equals: targetName, mode: 'insensitive' },
        },
      ],
    },
  });

  if (conflict) {
    throw new AppError(
      'Another phone model already uses this name, slug, or modelCode',
      409,
      'MODEL_ALREADY_EXISTS'
    );
  }

  return prisma.phoneModel.update({
    where: { id },
    data,
    include: {
      brand: { select: { id: true, name: true, slug: true, isActive: true } },
    },
  });
}

export async function toggleModelActive(id) {
  const existing = await prisma.phoneModel.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Phone model not found', 404, 'MODEL_NOT_FOUND');
  }

  return prisma.phoneModel.update({
    where: { id },
    data: { isActive: !existing.isActive },
    include: {
      brand: { select: { id: true, name: true, slug: true, isActive: true } },
    },
  });
}

export async function reorderModels(orderedIds) {
  if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
    throw new AppError(
      'orderedIds must be a non-empty array of model IDs',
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
    uniqueIds.map((modelId, index) =>
      prisma.phoneModel.update({
        where: { id: modelId },
        data: { sortOrder: index + 1 },
      })
    )
  );

  return prisma.phoneModel.findMany({
    where: { id: { in: uniqueIds } },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    include: {
      brand: { select: { id: true, name: true, slug: true, isActive: true } },
    },
  });
}

export async function deleteModel(id) {
  const existing = await prisma.phoneModel.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Phone model not found', 404, 'MODEL_NOT_FOUND');
  }

  const referencedCount = await prisma.orderItem.count({
    where: { phoneModelId: id },
  });

  if (referencedCount > 0) {
    throw new AppError(
      'Cannot delete phone model because it is referenced by existing orders. Deactivate it instead.',
      409,
      'MODEL_IN_USE'
    );
  }

  await prisma.phoneModel.delete({ where: { id } });
  return { deletedId: id, name: existing.name };
}
