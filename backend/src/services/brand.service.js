import { prisma } from '../config/database.js';
import {
  buildPaginationMeta,
  parseBooleanQuery,
  parsePagination,
  sanitizeSearchQuery,
  slugify,
} from '../utils/helpers.js';
import { AppError } from '../utils/response.js';

export async function listBrands(query = {}) {
  const includeInactive = parseBooleanQuery(query.includeInactive, false);
  const fetchAll = parseBooleanQuery(query.all, false);
  const search = sanitizeSearchQuery(query.search);

  const where = {
    ...(includeInactive ? {} : { isActive: true }),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { slug: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const include = {
    _count: {
      select: {
        models: includeInactive ? true : { where: { isActive: true } },
      },
    },
  };

  const orderBy = [{ sortOrder: 'asc' }, { name: 'asc' }, { id: 'asc' }];

  if (fetchAll) {
    const items = await prisma.phoneBrand.findMany({
      where,
      include,
      orderBy,
      take: query._isStaff ? undefined : 250,
    });
    return { items, pagination: null };
  }

  const { page, limit, skip, take } = parsePagination(query);
  const [total, items] = await prisma.$transaction([
    prisma.phoneBrand.count({ where }),
    prisma.phoneBrand.findMany({
      where,
      include,
      orderBy,
      skip,
      take,
    }),
  ]);

  return {
    items,
    pagination: buildPaginationMeta(total, page, limit),
  };
}

export async function getBrandByIdentifier(identifier, query = {}) {
  const includeInactive = parseBooleanQuery(query.includeInactive, false);
  const raw = String(identifier ?? '').trim();

  if (!raw) {
    throw new AppError('Brand identifier is required', 400, 'INVALID_IDENTIFIER');
  }

  const isNumericId = /^\d+$/.test(raw);
  const where = isNumericId
    ? { id: Number.parseInt(raw, 10) }
    : { slug: raw.toLowerCase() };

  const brand = await prisma.phoneBrand.findUnique({
    where,
    include: {
      models: {
        where: includeInactive ? undefined : { isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      },
      _count: {
        select: {
          models: includeInactive ? true : { where: { isActive: true } },
        },
      },
    },
  });

  if (!brand || (!includeInactive && !brand.isActive)) {
    throw new AppError('Phone brand not found', 404, 'BRAND_NOT_FOUND');
  }

  return brand;
}

export async function createBrand(payload = {}) {
  const name = String(payload.name ?? '').trim();
  if (!name) {
    throw new AppError('Brand name is required', 400, 'BRAND_NAME_REQUIRED');
  }

  const slug = slugify(payload.slug || name);
  if (!slug) {
    throw new AppError('Valid brand slug could not be generated', 400, 'INVALID_SLUG');
  }

  const existing = await prisma.phoneBrand.findFirst({
    where: {
      OR: [
        { name: { equals: name, mode: 'insensitive' } },
        { slug },
      ],
    },
  });

  if (existing) {
    throw new AppError(
      'A phone brand with this name or slug already exists',
      409,
      'BRAND_ALREADY_EXISTS'
    );
  }

  const sortOrder =
    payload.sortOrder !== undefined ? Number.parseInt(payload.sortOrder, 10) || 0 : 0;

  return prisma.phoneBrand.create({
    data: {
      name,
      slug,
      logoUrl: payload.logoUrl ? String(payload.logoUrl).trim() : null,
      sortOrder,
      isActive: payload.isActive !== undefined ? Boolean(payload.isActive) : true,
    },
    include: {
      _count: { select: { models: true } },
    },
  });
}

export async function updateBrand(id, payload = {}) {
  const existing = await prisma.phoneBrand.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Phone brand not found', 404, 'BRAND_NOT_FOUND');
  }

  const data = {};

  if (payload.name !== undefined) {
    const name = String(payload.name).trim();
    if (!name) {
      throw new AppError('Brand name cannot be empty', 400, 'INVALID_BRAND_NAME');
    }
    data.name = name;
    if (payload.slug === undefined) {
      data.slug = slugify(name);
    }
  }

  if (payload.slug !== undefined) {
    const nextSlug = slugify(payload.slug);
    if (!nextSlug) {
      throw new AppError('Brand slug cannot be empty', 400, 'INVALID_SLUG');
    }
    data.slug = nextSlug;
  }

  if (payload.logoUrl !== undefined) {
    data.logoUrl = payload.logoUrl ? String(payload.logoUrl).trim() : null;
  }

  if (payload.sortOrder !== undefined) {
    const parsedOrder = Number.parseInt(payload.sortOrder, 10);
    if (Number.isNaN(parsedOrder)) {
      throw new AppError('sortOrder must be an integer', 400, 'INVALID_SORT_ORDER');
    }
    data.sortOrder = parsedOrder;
  }

  if (payload.isActive !== undefined) {
    data.isActive = Boolean(payload.isActive);
  }

  if (data.name || data.slug) {
    const conflict = await prisma.phoneBrand.findFirst({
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
        'Another phone brand already uses this name or slug',
        409,
        'BRAND_ALREADY_EXISTS'
      );
    }
  }

  return prisma.phoneBrand.update({
    where: { id },
    data,
    include: {
      _count: { select: { models: true } },
    },
  });
}

export async function toggleBrandActive(id) {
  const existing = await prisma.phoneBrand.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Phone brand not found', 404, 'BRAND_NOT_FOUND');
  }

  return prisma.phoneBrand.update({
    where: { id },
    data: { isActive: !existing.isActive },
    include: {
      _count: { select: { models: true } },
    },
  });
}

export async function reorderBrands(orderedIds) {
  if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
    throw new AppError(
      'orderedIds must be a non-empty array of brand IDs',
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
    uniqueIds.map((brandId, index) =>
      prisma.phoneBrand.update({
        where: { id: brandId },
        data: { sortOrder: index + 1 },
      })
    )
  );

  return prisma.phoneBrand.findMany({
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    include: {
      _count: { select: { models: true } },
    },
  });
}

export async function deleteBrand(id) {
  const existing = await prisma.phoneBrand.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Phone brand not found', 404, 'BRAND_NOT_FOUND');
  }

  const referencedCount = await prisma.orderItem.count({
    where: {
      phoneModel: { brandId: id },
    },
  });

  if (referencedCount > 0) {
    throw new AppError(
      'Cannot delete brand because its phone models are linked to existing orders. Deactivate it instead.',
      409,
      'BRAND_IN_USE'
    );
  }

  await prisma.phoneBrand.delete({ where: { id } });
  return { deletedId: id, name: existing.name };
}
