import { PATHS } from '../config/constants.js';
import { prisma } from '../config/database.js';
import {
  buildPaginationMeta,
  parseBooleanQuery,
  parsePagination,
  sanitizeSearchQuery,
  slugify,
  toDecimalNumber,
} from '../utils/helpers.js';
import {
  deleteLocalUploadByUrl,
  processAndSaveImage,
} from '../utils/imageProcessor.js';
import { AppError } from '../utils/response.js';

function parseTagsInput(rawTags) {
  if (rawTags === undefined || rawTags === null) return undefined;
  if (Array.isArray(rawTags)) {
    return rawTags
      .map((t) => String(t).trim().toLowerCase())
      .filter(Boolean);
  }
  if (typeof rawTags === 'string') {
    const trimmed = rawTags.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.map((t) => String(t).trim().toLowerCase()).filter(Boolean);
        }
      } catch {
        // Fallback to comma-separated parsing
      }
    }
    return trimmed
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
  }
  return [];
}

function serializeDesign(design) {
  return {
    ...design,
    extraPrice: toDecimalNumber(design.extraPrice),
  };
}

function parseNonNegativeMoney(value, fieldName = 'extraPrice') {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    throw new AppError(`${fieldName} must be a non-negative number`, 400, 'INVALID_PRICE');
  }
  return toDecimalNumber(num).toFixed(2);
}

// ==========================================
// Design Categories
// ==========================================

export async function listCategories(query = {}) {
  const includeInactive = parseBooleanQuery(query.includeInactive, false);
  const withDesigns = parseBooleanQuery(query.withDesigns, false);

  return prisma.designCategory.findMany({
    where: includeInactive ? undefined : { isActive: true },
    include: {
      _count: {
        select: {
          designs: includeInactive ? true : { where: { isActive: true } },
        },
      },
      ...(withDesigns
        ? {
            designs: {
              where: includeInactive ? undefined : { isActive: true },
              orderBy: [{ sortOrder: 'asc' }, { title: 'asc' }],
            },
          }
        : {}),
    },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  });
}

export async function createCategory(payload = {}) {
  const name = String(payload.name ?? '').trim();
  if (!name) {
    throw new AppError('Category name is required', 400, 'CATEGORY_NAME_REQUIRED');
  }

  const slug = slugify(payload.slug || name);
  if (!slug) {
    throw new AppError('Valid category slug could not be generated', 400, 'INVALID_SLUG');
  }

  const existing = await prisma.designCategory.findFirst({
    where: {
      OR: [
        { name: { equals: name, mode: 'insensitive' } },
        { slug },
      ],
    },
  });

  if (existing) {
    throw new AppError(
      'A design category with this name or slug already exists',
      409,
      'CATEGORY_ALREADY_EXISTS'
    );
  }

  return prisma.designCategory.create({
    data: {
      name,
      slug,
      description: payload.description ? String(payload.description).trim() : null,
      iconName: payload.iconName ? String(payload.iconName).trim() : null,
      sortOrder:
        payload.sortOrder !== undefined ? Number.parseInt(payload.sortOrder, 10) || 0 : 0,
      isActive: payload.isActive !== undefined ? Boolean(payload.isActive) : true,
    },
    include: {
      _count: { select: { designs: true } },
    },
  });
}

export async function updateCategory(id, payload = {}) {
  const existing = await prisma.designCategory.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Design category not found', 404, 'CATEGORY_NOT_FOUND');
  }

  const data = {};

  if (payload.name !== undefined) {
    const name = String(payload.name).trim();
    if (!name) {
      throw new AppError('Category name cannot be empty', 400, 'INVALID_CATEGORY_NAME');
    }
    data.name = name;
    if (payload.slug === undefined) {
      data.slug = slugify(name);
    }
  }

  if (payload.slug !== undefined) {
    const nextSlug = slugify(payload.slug);
    if (!nextSlug) {
      throw new AppError('Category slug cannot be empty', 400, 'INVALID_SLUG');
    }
    data.slug = nextSlug;
  }

  if (payload.description !== undefined) {
    data.description = payload.description ? String(payload.description).trim() : null;
  }

  if (payload.iconName !== undefined) {
    data.iconName = payload.iconName ? String(payload.iconName).trim() : null;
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
    const conflict = await prisma.designCategory.findFirst({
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
        'Another design category already uses this name or slug',
        409,
        'CATEGORY_ALREADY_EXISTS'
      );
    }
  }

  return prisma.designCategory.update({
    where: { id },
    data,
    include: {
      _count: { select: { designs: true } },
    },
  });
}

export async function toggleCategoryActive(id) {
  const existing = await prisma.designCategory.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Design category not found', 404, 'CATEGORY_NOT_FOUND');
  }

  return prisma.designCategory.update({
    where: { id },
    data: { isActive: !existing.isActive },
    include: {
      _count: { select: { designs: true } },
    },
  });
}

export async function deleteCategory(id) {
  const existing = await prisma.designCategory.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Design category not found', 404, 'CATEGORY_NOT_FOUND');
  }

  const designCount = await prisma.designTemplate.count({
    where: { categoryId: id },
  });

  if (designCount > 0) {
    throw new AppError(
      'Cannot delete category while it still contains designs. Delete or move its designs first.',
      409,
      'CATEGORY_NOT_EMPTY'
    );
  }

  await prisma.designCategory.delete({ where: { id } });
  return { deletedId: id, name: existing.name };
}

// ==========================================
// Design Templates (with Sharp Optimization)
// ==========================================

export async function listDesigns(query = {}) {
  const includeInactive = parseBooleanQuery(query.includeInactive, false);
  const featuredOnly = parseBooleanQuery(query.featuredOnly, false);
  const fetchAll = parseBooleanQuery(query.all, false);
  const search = sanitizeSearchQuery(query.search);
  const tag = sanitizeSearchQuery(query.tag, 50).toLowerCase();

  const categoryId = query.categoryId
    ? Number.parseInt(query.categoryId, 10)
    : null;
  if (query.categoryId && (!Number.isInteger(categoryId) || categoryId <= 0)) {
    throw new AppError('Invalid categoryId filter', 400, 'INVALID_CATEGORY_ID');
  }

  const categorySlug =
    typeof query.categorySlug === 'string' && query.categorySlug.trim()
      ? query.categorySlug.trim().toLowerCase()
      : null;

  const where = {
    ...(includeInactive ? {} : { isActive: true, category: { isActive: true } }),
    ...(featuredOnly ? { isFeatured: true } : {}),
    ...(categoryId ? { categoryId } : {}),
    ...(categorySlug
      ? {
          category: {
            slug: categorySlug,
            ...(includeInactive ? {} : { isActive: true }),
          },
        }
      : {}),
    ...(tag ? { tags: { has: tag } } : {}),
    ...(search
      ? {
          OR: [
            { title: { contains: search, mode: 'insensitive' } },
            { slug: { contains: search, mode: 'insensitive' } },
            { tags: { has: search.toLowerCase() } },
            { category: { name: { contains: search, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };

  const include = {
    category: {
      select: { id: true, name: true, slug: true, isActive: true },
    },
  };

  const orderBy = [
    { isFeatured: 'desc' },
    { sortOrder: 'asc' },
    { usageCount: 'desc' },
    { title: 'asc' },
    { id: 'asc' },
  ];

  if (fetchAll) {
    const items = await prisma.designTemplate.findMany({
      where,
      include,
      orderBy,
      take: query._isStaff ? undefined : 250,
    });
    return { items: items.map(serializeDesign), pagination: null };
  }

  const { page, limit, skip, take } = parsePagination(query);
  const [total, items] = await prisma.$transaction([
    prisma.designTemplate.count({ where }),
    prisma.designTemplate.findMany({ where, include, orderBy, skip, take }),
  ]);

  return {
    items: items.map(serializeDesign),
    pagination: buildPaginationMeta(total, page, limit),
  };
}

export async function getDesignByIdentifier(identifier, query = {}) {
  const includeInactive = parseBooleanQuery(query.includeInactive, false);
  const raw = String(identifier ?? '').trim();

  if (!raw) {
    throw new AppError('Design identifier is required', 400, 'INVALID_IDENTIFIER');
  }

  const isNumericId = /^\d+$/.test(raw);
  const where = isNumericId
    ? { id: Number.parseInt(raw, 10) }
    : { slug: raw.toLowerCase() };

  const design = await prisma.designTemplate.findUnique({
    where,
    include: {
      category: {
        select: { id: true, name: true, slug: true, isActive: true },
      },
    },
  });

  if (!design || (!includeInactive && (!design.isActive || !design.category.isActive))) {
    throw new AppError('Design template not found', 404, 'DESIGN_NOT_FOUND');
  }

  return serializeDesign(design);
}

export async function createDesign(payload = {}, file = null) {
  const categoryId = Number.parseInt(payload.categoryId, 10);
  if (!Number.isInteger(categoryId) || categoryId <= 0) {
    throw new AppError('Valid categoryId is required', 400, 'INVALID_CATEGORY_ID');
  }

  const category = await prisma.designCategory.findUnique({
    where: { id: categoryId },
  });
  if (!category) {
    throw new AppError('Referenced design category not found', 404, 'CATEGORY_NOT_FOUND');
  }

  const title = String(payload.title ?? '').trim();
  if (!title) {
    throw new AppError('Design title is required', 400, 'DESIGN_TITLE_REQUIRED');
  }

  const slug = slugify(payload.slug || title);
  if (!slug) {
    throw new AppError('Valid design slug could not be generated', 400, 'INVALID_SLUG');
  }

  const existing = await prisma.designTemplate.findUnique({ where: { slug } });
  if (existing) {
    throw new AppError(
      'A design with this slug already exists',
      409,
      'DESIGN_ALREADY_EXISTS'
    );
  }

  if (!file && !payload.imageUrl) {
    throw new AppError(
      'Design image file or imageUrl is required',
      400,
      'DESIGN_IMAGE_REQUIRED'
    );
  }

  let imageUrl = payload.imageUrl ? String(payload.imageUrl).trim() : null;
  let thumbnailUrl = payload.thumbnailUrl ? String(payload.thumbnailUrl).trim() : null;
  let processedUpload = null;

  if (file) {
    processedUpload = await processAndSaveImage(file, {
      targetDir: PATHS.DESIGNS_DIR,
      prefix: slug,
      maxWidth: 1800,
      maxHeight: 1800,
      thumbWidth: 480,
      thumbHeight: 480,
      quality: 90,
      preservePng: true,
      generateThumbnail: true,
    });
    imageUrl = processedUpload.publicUrl;
    thumbnailUrl = processedUpload.thumbnailUrl;
  }

  try {
    const created = await prisma.designTemplate.create({
      data: {
        categoryId,
        title,
        slug,
        tags: parseTagsInput(payload.tags) ?? [],
        imageUrl,
        thumbnailUrl: thumbnailUrl || imageUrl,
        extraPrice:
          payload.extraPrice !== undefined
            ? parseNonNegativeMoney(payload.extraPrice, 'extraPrice')
            : '0.00',
        isFeatured: parseBooleanQuery(payload.isFeatured, false),
        isActive:
          payload.isActive !== undefined
            ? parseBooleanQuery(payload.isActive, true)
            : true,
        sortOrder:
          payload.sortOrder !== undefined ? Number.parseInt(payload.sortOrder, 10) || 0 : 0,
      },
      include: {
        category: {
          select: { id: true, name: true, slug: true, isActive: true },
        },
      },
    });

    return {
      ...serializeDesign(created),
      imageMeta: processedUpload
        ? {
            widthPx: processedUpload.widthPx,
            heightPx: processedUpload.heightPx,
            sizeBytes: processedUpload.sizeBytes,
            mimeType: processedUpload.mimeType,
          }
        : undefined,
    };
  } catch (error) {
    if (processedUpload?.publicUrl) {
      await deleteLocalUploadByUrl(processedUpload.publicUrl);
    }
    throw error;
  }
}

export async function updateDesign(id, payload = {}, file = null) {
  const existing = await prisma.designTemplate.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Design template not found', 404, 'DESIGN_NOT_FOUND');
  }

  const data = {};

  if (payload.categoryId !== undefined) {
    const categoryId = Number.parseInt(payload.categoryId, 10);
    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      throw new AppError('Invalid categoryId', 400, 'INVALID_CATEGORY_ID');
    }
    const category = await prisma.designCategory.findUnique({
      where: { id: categoryId },
    });
    if (!category) {
      throw new AppError('Referenced design category not found', 404, 'CATEGORY_NOT_FOUND');
    }
    data.categoryId = categoryId;
  }

  if (payload.title !== undefined) {
    const title = String(payload.title).trim();
    if (!title) {
      throw new AppError('Design title cannot be empty', 400, 'INVALID_DESIGN_TITLE');
    }
    data.title = title;
    if (payload.slug === undefined) {
      data.slug = slugify(title);
    }
  }

  if (payload.slug !== undefined) {
    const nextSlug = slugify(payload.slug);
    if (!nextSlug) {
      throw new AppError('Design slug cannot be empty', 400, 'INVALID_SLUG');
    }
    data.slug = nextSlug;
  }

  if (data.slug) {
    const conflict = await prisma.designTemplate.findFirst({
      where: { id: { not: id }, slug: data.slug },
    });
    if (conflict) {
      throw new AppError(
        'Another design already uses this slug',
        409,
        'DESIGN_ALREADY_EXISTS'
      );
    }
  }

  if (payload.tags !== undefined) {
    data.tags = parseTagsInput(payload.tags) ?? [];
  }

  if (payload.extraPrice !== undefined) {
    data.extraPrice = parseNonNegativeMoney(payload.extraPrice, 'extraPrice');
  }

  if (payload.isFeatured !== undefined) {
    data.isFeatured = parseBooleanQuery(payload.isFeatured, existing.isFeatured);
  }

  if (payload.isActive !== undefined) {
    data.isActive = parseBooleanQuery(payload.isActive, existing.isActive);
  }

  if (payload.sortOrder !== undefined) {
    const parsedOrder = Number.parseInt(payload.sortOrder, 10);
    if (Number.isNaN(parsedOrder)) {
      throw new AppError('sortOrder must be an integer', 400, 'INVALID_SORT_ORDER');
    }
    data.sortOrder = parsedOrder;
  }

  let processedUpload = null;
  if (file) {
    processedUpload = await processAndSaveImage(file, {
      targetDir: PATHS.DESIGNS_DIR,
      prefix: data.slug || existing.slug,
      maxWidth: 1800,
      maxHeight: 1800,
      thumbWidth: 480,
      thumbHeight: 480,
      quality: 90,
      preservePng: true,
      generateThumbnail: true,
    });
    data.imageUrl = processedUpload.publicUrl;
    data.thumbnailUrl = processedUpload.thumbnailUrl;
  } else {
    if (payload.imageUrl !== undefined) {
      const nextUrl = String(payload.imageUrl).trim();
      if (!nextUrl) {
        throw new AppError('imageUrl cannot be empty', 400, 'INVALID_IMAGE_URL');
      }
      data.imageUrl = nextUrl;
    }
    if (payload.thumbnailUrl !== undefined) {
      data.thumbnailUrl = payload.thumbnailUrl
        ? String(payload.thumbnailUrl).trim()
        : null;
    }
  }

  try {
    const updated = await prisma.designTemplate.update({
      where: { id },
      data,
      include: {
        category: {
          select: { id: true, name: true, slug: true, isActive: true },
        },
      },
    });

    if (processedUpload && existing.imageUrl !== processedUpload.publicUrl) {
      await deleteLocalUploadByUrl(existing.imageUrl);
      if (existing.thumbnailUrl && existing.thumbnailUrl !== existing.imageUrl) {
        await deleteLocalUploadByUrl(existing.thumbnailUrl);
      }
    }

    return serializeDesign(updated);
  } catch (error) {
    if (processedUpload?.publicUrl) {
      await deleteLocalUploadByUrl(processedUpload.publicUrl);
    }
    throw error;
  }
}

export async function toggleDesignActive(id) {
  const existing = await prisma.designTemplate.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Design template not found', 404, 'DESIGN_NOT_FOUND');
  }

  const updated = await prisma.designTemplate.update({
    where: { id },
    data: { isActive: !existing.isActive },
    include: {
      category: {
        select: { id: true, name: true, slug: true, isActive: true },
      },
    },
  });

  return serializeDesign(updated);
}

export async function reorderDesigns(orderedIds) {
  if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
    throw new AppError(
      'orderedIds must be a non-empty array of design IDs',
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
    uniqueIds.map((designId, index) =>
      prisma.designTemplate.update({
        where: { id: designId },
        data: { sortOrder: index + 1 },
      })
    )
  );

  const items = await prisma.designTemplate.findMany({
    where: { id: { in: uniqueIds } },
    orderBy: [{ sortOrder: 'asc' }, { title: 'asc' }],
    include: {
      category: {
        select: { id: true, name: true, slug: true, isActive: true },
      },
    },
  });

  return items.map(serializeDesign);
}

export async function deleteDesign(id) {
  const existing = await prisma.designTemplate.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Design template not found', 404, 'DESIGN_NOT_FOUND');
  }

  const referencedCount = await prisma.orderItem.count({
    where: { designTemplateId: id },
  });

  if (referencedCount > 0) {
    throw new AppError(
      'Cannot delete design template because it is linked to existing orders. Deactivate it instead.',
      409,
      'DESIGN_IN_USE'
    );
  }

  await prisma.designTemplate.delete({ where: { id } });
  await deleteLocalUploadByUrl(existing.imageUrl);
  if (existing.thumbnailUrl && existing.thumbnailUrl !== existing.imageUrl) {
    await deleteLocalUploadByUrl(existing.thumbnailUrl);
  }

  return { deletedId: id, title: existing.title };
}
