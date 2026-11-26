import 'dotenv/config';
import bcrypt from 'bcryptjs';
import {
  PrismaClient,
  CaseFinish,
  StationRole,
  StaffRole,
} from '@prisma/client';

const prisma = new PrismaClient();

async function seed() {
  console.log('Starting database seed for Custom Phone Case Selection System...');

  // 1. Phone Brands
  const brandData = [
    { name: 'Apple', slug: 'apple', sortOrder: 1 },
    { name: 'Samsung', slug: 'samsung', sortOrder: 2 },
    { name: 'Xiaomi', slug: 'xiaomi', sortOrder: 3 },
    { name: 'Google', slug: 'google', sortOrder: 4 },
    { name: 'OnePlus', slug: 'oneplus', sortOrder: 5 },
  ];

  const brandsBySlug = {};
  for (const brand of brandData) {
    const saved = await prisma.phoneBrand.upsert({
      where: { slug: brand.slug },
      update: { name: brand.name, sortOrder: brand.sortOrder, isActive: true },
      create: { ...brand, isActive: true },
    });
    brandsBySlug[brand.slug] = saved;
  }

  // 2. Phone Models
  const modelData = [
    {
      brandSlug: 'apple',
      name: 'iPhone 16 Pro Max',
      slug: 'iphone-16-pro-max',
      modelCode: 'A3296',
      cameraLayout: 'triple-square-top-left',
      dimensionsMm: { widthMm: 77.6, heightMm: 163.0, cornerRadiusMm: 10.5 },
      isPopular: true,
      sortOrder: 1,
    },
    {
      brandSlug: 'apple',
      name: 'iPhone 16 Pro',
      slug: 'iphone-16-pro',
      modelCode: 'A3293',
      cameraLayout: 'triple-square-top-left',
      dimensionsMm: { widthMm: 71.5, heightMm: 149.6, cornerRadiusMm: 10.0 },
      isPopular: true,
      sortOrder: 2,
    },
    {
      brandSlug: 'apple',
      name: 'iPhone 16',
      slug: 'iphone-16',
      modelCode: 'A3287',
      cameraLayout: 'dual-vertical-top-left',
      dimensionsMm: { widthMm: 71.6, heightMm: 147.6, cornerRadiusMm: 10.0 },
      isPopular: true,
      sortOrder: 3,
    },
    {
      brandSlug: 'apple',
      name: 'iPhone 15 Pro Max',
      slug: 'iphone-15-pro-max',
      modelCode: 'A2849',
      cameraLayout: 'triple-square-top-left',
      dimensionsMm: { widthMm: 76.7, heightMm: 159.9, cornerRadiusMm: 10.2 },
      isPopular: true,
      sortOrder: 4,
    },
    {
      brandSlug: 'apple',
      name: 'iPhone 15',
      slug: 'iphone-15',
      modelCode: 'A3090',
      cameraLayout: 'dual-diagonal-top-left',
      dimensionsMm: { widthMm: 71.6, heightMm: 147.6, cornerRadiusMm: 10.0 },
      isPopular: false,
      sortOrder: 5,
    },
    {
      brandSlug: 'samsung',
      name: 'Galaxy S25 Ultra',
      slug: 'galaxy-s25-ultra',
      modelCode: 'SM-S938',
      cameraLayout: 'vertical-quad-top-left',
      dimensionsMm: { widthMm: 77.6, heightMm: 162.8, cornerRadiusMm: 5.0 },
      isPopular: true,
      sortOrder: 1,
    },
    {
      brandSlug: 'samsung',
      name: 'Galaxy S25',
      slug: 'galaxy-s25',
      modelCode: 'SM-S931',
      cameraLayout: 'vertical-triple-top-left',
      dimensionsMm: { widthMm: 70.5, heightMm: 146.9, cornerRadiusMm: 8.5 },
      isPopular: true,
      sortOrder: 2,
    },
    {
      brandSlug: 'samsung',
      name: 'Galaxy S24 Ultra',
      slug: 'galaxy-s24-ultra',
      modelCode: 'SM-S928',
      cameraLayout: 'vertical-quad-top-left',
      dimensionsMm: { widthMm: 79.0, heightMm: 162.3, cornerRadiusMm: 3.5 },
      isPopular: true,
      sortOrder: 3,
    },
    {
      brandSlug: 'samsung',
      name: 'Galaxy A55 5G',
      slug: 'galaxy-a55-5g',
      modelCode: 'SM-A556',
      cameraLayout: 'vertical-triple-top-left',
      dimensionsMm: { widthMm: 77.4, heightMm: 161.1, cornerRadiusMm: 9.0 },
      isPopular: false,
      sortOrder: 4,
    },
    {
      brandSlug: 'xiaomi',
      name: 'Xiaomi 14 Ultra',
      slug: 'xiaomi-14-ultra',
      modelCode: '24030PN60G',
      cameraLayout: 'circular-center-top',
      dimensionsMm: { widthMm: 75.3, heightMm: 161.4, cornerRadiusMm: 9.0 },
      isPopular: false,
      sortOrder: 1,
    },
    {
      brandSlug: 'xiaomi',
      name: 'Redmi Note 14 Pro',
      slug: 'redmi-note-14-pro',
      modelCode: '24090RA29G',
      cameraLayout: 'squircle-center-top',
      dimensionsMm: { widthMm: 74.4, heightMm: 162.3, cornerRadiusMm: 9.0 },
      isPopular: true,
      sortOrder: 2,
    },
    {
      brandSlug: 'google',
      name: 'Pixel 9 Pro',
      slug: 'pixel-9-pro',
      modelCode: 'GR83Y',
      cameraLayout: 'horizontal-pill-top',
      dimensionsMm: { widthMm: 72.0, heightMm: 152.8, cornerRadiusMm: 10.0 },
      isPopular: false,
      sortOrder: 1,
    },
    {
      brandSlug: 'oneplus',
      name: 'OnePlus 13',
      slug: 'oneplus-13',
      modelCode: 'CPH2653',
      cameraLayout: 'circular-offset-left',
      dimensionsMm: { widthMm: 76.5, heightMm: 162.9, cornerRadiusMm: 9.5 },
      isPopular: false,
      sortOrder: 1,
    },
  ];

  const savedModels = [];
  for (const model of modelData) {
    const brand = brandsBySlug[model.brandSlug];
    const saved = await prisma.phoneModel.upsert({
      where: { slug: model.slug },
      update: {
        brandId: brand.id,
        name: model.name,
        modelCode: model.modelCode,
        cameraLayout: model.cameraLayout,
        dimensionsMm: model.dimensionsMm,
        isPopular: model.isPopular,
        sortOrder: model.sortOrder,
        isActive: true,
      },
      create: {
        brandId: brand.id,
        name: model.name,
        slug: model.slug,
        modelCode: model.modelCode,
        cameraLayout: model.cameraLayout,
        dimensionsMm: model.dimensionsMm,
        isPopular: model.isPopular,
        sortOrder: model.sortOrder,
        isActive: true,
      },
    });
    savedModels.push({ ...saved, brandSlug: model.brandSlug });
  }

  // 3. Case Types
  const caseTypeData = [
    {
      name: 'Slim Matte Soft TPU',
      slug: 'slim-matte-tpu',
      description: 'Flexible anti-fingerprint matte soft shell with raised camera lip.',
      material: 'Thermoplastic Polyurethane (TPU)',
      finish: CaseFinish.MATTE,
      basePrice: '12.00',
      printSetupFee: '0.00',
      supportsMagSafe: false,
      sortOrder: 1,
    },
    {
      name: 'Clear MagSafe Hybrid',
      slug: 'clear-magsafe-hybrid',
      description: 'Anti-yellow polycarbonate back with built-in magnetic ring and shock corners.',
      material: 'Polycarbonate + TPU Bumper',
      finish: CaseFinish.MAGSAFE,
      basePrice: '18.00',
      printSetupFee: '0.00',
      supportsMagSafe: true,
      sortOrder: 2,
    },
    {
      name: 'Tempered Glass Gloss Back',
      slug: 'tempered-glass-gloss',
      description: 'High-clarity glossy tempered glass plate for vivid full-color UV prints.',
      material: '9H Tempered Glass + TPU Frame',
      finish: CaseFinish.GLOSSY,
      basePrice: '16.00',
      printSetupFee: '0.00',
      supportsMagSafe: false,
      sortOrder: 3,
    },
    {
      name: 'Heavy Duty Armor Bumper',
      slug: 'heavy-duty-armor',
      description: 'Dual-layer drop protection with reinforced corner air cushions.',
      material: 'Dual-Layer PC + Shock TPU',
      finish: CaseFinish.RUGGED,
      basePrice: '20.00',
      printSetupFee: '0.00',
      supportsMagSafe: false,
      sortOrder: 4,
    },
    {
      name: 'Frosted Translucent Grip',
      slug: 'frosted-translucent-grip',
      description: 'Smudge-resistant frosted translucent back with textured side grip.',
      material: 'Matte Polycarbonate + TPU',
      finish: CaseFinish.FROSTED,
      basePrice: '15.00',
      printSetupFee: '0.00',
      supportsMagSafe: false,
      sortOrder: 5,
    },
  ];

  const savedCaseTypes = [];
  for (const ct of caseTypeData) {
    const saved = await prisma.caseType.upsert({
      where: { slug: ct.slug },
      update: {
        name: ct.name,
        description: ct.description,
        material: ct.material,
        finish: ct.finish,
        basePrice: ct.basePrice,
        printSetupFee: ct.printSetupFee,
        supportsMagSafe: ct.supportsMagSafe,
        sortOrder: ct.sortOrder,
        isActive: true,
      },
      create: { ...ct, isActive: true },
    });
    savedCaseTypes.push(saved);
  }

  // 4. Phone Model x Case Type Blank Stock Matrix
  const defaultBlankColorsByFinish = {
    [CaseFinish.MATTE]: ['Black'],
    [CaseFinish.MAGSAFE]: ['Clear'],
    [CaseFinish.GLOSSY]: ['Black', 'White'],
    [CaseFinish.RUGGED]: ['Black'],
    [CaseFinish.FROSTED]: ['Smoke'],
  };

  for (const model of savedModels) {
    for (const caseType of savedCaseTypes) {
      const colors = defaultBlankColorsByFinish[caseType.finish] || ['Black'];
      for (const blankColor of colors) {
        const sku = `${model.slug}-${caseType.slug}-${blankColor}`
          .toUpperCase()
          .replace(/[^A-Z0-9]+/g, '-');

        await prisma.phoneModelCaseStock.upsert({
          where: {
            phoneModelId_caseTypeId_blankColor: {
              phoneModelId: model.id,
              caseTypeId: caseType.id,
              blankColor,
            },
          },
          update: {
            sku,
            isAvailable: true,
          },
          create: {
            phoneModelId: model.id,
            caseTypeId: caseType.id,
            blankColor,
            sku,
            stockQty: 20,
            lowStockAlert: 5,
            isAvailable: true,
          },
        });
      }
    }
  }

  // 5. Design Categories
  const categoryData = [
    {
      name: 'Minimalist',
      slug: 'minimalist',
      description: 'Clean geometric lines, soft neutrals, and modern spacing.',
      iconName: 'Shapes',
      sortOrder: 1,
    },
    {
      name: 'Abstract Art',
      slug: 'abstract-art',
      description: 'Bold brush strokes, fluid gradients, and expressive color palettes.',
      iconName: 'Palette',
      sortOrder: 2,
    },
    {
      name: 'Nature & Botanical',
      slug: 'nature-botanical',
      description: 'Pressed florals, mountain silhouettes, and organic leaf motifs.',
      iconName: 'Leaf',
      sortOrder: 3,
    },
    {
      name: 'Marble & Luxury',
      slug: 'marble-luxury',
      description: 'Stone veins, metallic accents, and timeless textures.',
      iconName: 'Gem',
      sortOrder: 4,
    },
    {
      name: 'Pop & Retro',
      slug: 'pop-retro',
      description: 'Vaporwave grids, nostalgic stickers, and neon highlights.',
      iconName: 'Sparkles',
      sortOrder: 5,
    },
  ];

  const categoriesBySlug = {};
  for (const cat of categoryData) {
    const saved = await prisma.designCategory.upsert({
      where: { slug: cat.slug },
      update: {
        name: cat.name,
        description: cat.description,
        iconName: cat.iconName,
        sortOrder: cat.sortOrder,
        isActive: true,
      },
      create: { ...cat, isActive: true },
    });
    categoriesBySlug[cat.slug] = saved;
  }

  // 6. Starter Design Templates
  const designData = [
    {
      categorySlug: 'minimalist',
      title: 'Nordic Arch Duo',
      slug: 'nordic-arch-duo',
      tags: ['minimal', 'beige', 'geometric'],
      imageUrl: '/uploads/designs/nordic-arch-duo.png',
      thumbnailUrl: '/uploads/designs/nordic-arch-duo-thumb.png',
      extraPrice: '0.00',
      isFeatured: true,
      sortOrder: 1,
    },
    {
      categorySlug: 'minimalist',
      title: 'Monochrome Contour',
      slug: 'monochrome-contour',
      tags: ['black-white', 'line-art', 'clean'],
      imageUrl: '/uploads/designs/monochrome-contour.png',
      thumbnailUrl: '/uploads/designs/monochrome-contour-thumb.png',
      extraPrice: '0.00',
      isFeatured: false,
      sortOrder: 2,
    },
    {
      categorySlug: 'abstract-art',
      title: 'Liquid Sunset Waves',
      slug: 'liquid-sunset-waves',
      tags: ['gradient', 'warm', 'fluid'],
      imageUrl: '/uploads/designs/liquid-sunset-waves.png',
      thumbnailUrl: '/uploads/designs/liquid-sunset-waves-thumb.png',
      extraPrice: '2.00',
      isFeatured: true,
      sortOrder: 1,
    },
    {
      categorySlug: 'abstract-art',
      title: 'Cobalt Brush Strokes',
      slug: 'cobalt-brush-strokes',
      tags: ['blue', 'painterly', 'modern'],
      imageUrl: '/uploads/designs/cobalt-brush-strokes.png',
      thumbnailUrl: '/uploads/designs/cobalt-brush-strokes-thumb.png',
      extraPrice: '2.00',
      isFeatured: false,
      sortOrder: 2,
    },
    {
      categorySlug: 'nature-botanical',
      title: 'Sage Fern Press',
      slug: 'sage-fern-press',
      tags: ['botanical', 'green', 'leaves'],
      imageUrl: '/uploads/designs/sage-fern-press.png',
      thumbnailUrl: '/uploads/designs/sage-fern-press-thumb.png',
      extraPrice: '0.00',
      isFeatured: true,
      sortOrder: 1,
    },
    {
      categorySlug: 'nature-botanical',
      title: 'Alpine Dusk Ridge',
      slug: 'alpine-dusk-ridge',
      tags: ['mountains', 'landscape', 'outdoor'],
      imageUrl: '/uploads/designs/alpine-dusk-ridge.png',
      thumbnailUrl: '/uploads/designs/alpine-dusk-ridge-thumb.png',
      extraPrice: '2.00',
      isFeatured: false,
      sortOrder: 2,
    },
    {
      categorySlug: 'marble-luxury',
      title: 'Obsidian Gold Vein',
      slug: 'obsidian-gold-vein',
      tags: ['marble', 'black', 'gold'],
      imageUrl: '/uploads/designs/obsidian-gold-vein.png',
      thumbnailUrl: '/uploads/designs/obsidian-gold-vein-thumb.png',
      extraPrice: '3.00',
      isFeatured: true,
      sortOrder: 1,
    },
    {
      categorySlug: 'marble-luxury',
      title: 'Rose Quartz Swirl',
      slug: 'rose-quartz-swirl',
      tags: ['pink', 'stone', 'luxury'],
      imageUrl: '/uploads/designs/rose-quartz-swirl.png',
      thumbnailUrl: '/uploads/designs/rose-quartz-swirl-thumb.png',
      extraPrice: '3.00',
      isFeatured: false,
      sortOrder: 2,
    },
    {
      categorySlug: 'pop-retro',
      title: 'Synthwave Grid 84',
      slug: 'synthwave-grid-84',
      tags: ['retro', 'neon', 'cyber'],
      imageUrl: '/uploads/designs/synthwave-grid-84.png',
      thumbnailUrl: '/uploads/designs/synthwave-grid-84-thumb.png',
      extraPrice: '2.00',
      isFeatured: true,
      sortOrder: 1,
    },
    {
      categorySlug: 'pop-retro',
      title: 'Checkerboard Citrus',
      slug: 'checkerboard-citrus',
      tags: ['checker', 'orange', 'bold'],
      imageUrl: '/uploads/designs/checkerboard-citrus.png',
      thumbnailUrl: '/uploads/designs/checkerboard-citrus-thumb.png',
      extraPrice: '0.00',
      isFeatured: false,
      sortOrder: 2,
    },
  ];

  for (const design of designData) {
    const category = categoriesBySlug[design.categorySlug];
    await prisma.designTemplate.upsert({
      where: { slug: design.slug },
      update: {
        categoryId: category.id,
        title: design.title,
        tags: design.tags,
        imageUrl: design.imageUrl,
        thumbnailUrl: design.thumbnailUrl,
        extraPrice: design.extraPrice,
        isFeatured: design.isFeatured,
        sortOrder: design.sortOrder,
        isActive: true,
      },
      create: {
        categoryId: category.id,
        title: design.title,
        slug: design.slug,
        tags: design.tags,
        imageUrl: design.imageUrl,
        thumbnailUrl: design.thumbnailUrl,
        extraPrice: design.extraPrice,
        isFeatured: design.isFeatured,
        sortOrder: design.sortOrder,
        isActive: true,
      },
    });
  }

  // 7. Default Shop Stations (PC Server Counter + Samsung Tab Kiosk)
  const stationData = [
    {
      stationCode: 'PC-COUNTER-01',
      name: 'Main Counter PC & Print Station',
      role: StationRole.ADMIN_PC,
    },
    {
      stationCode: 'TAB-KIOSK-01',
      name: 'Customer Samsung Tab Kiosk 1',
      role: StationRole.KIOSK_TABLET,
    },
  ];

  for (const station of stationData) {
    await prisma.deviceStation.upsert({
      where: { stationCode: station.stationCode },
      update: { name: station.name, role: station.role },
      create: { ...station, isOnline: false },
    });
  }

  // 8. Default Staff Users
  const adminPin = process.env.ADMIN_DEFAULT_PIN || '1234';
  const adminPinHash = await bcrypt.hash(adminPin, 10);
  const operatorPinHash = await bcrypt.hash('0000', 10);

  await prisma.staffUser.upsert({
    where: { username: 'admin' },
    update: { displayName: 'Shop Owner', role: StaffRole.ADMIN, isActive: true },
    create: {
      username: 'admin',
      displayName: 'Shop Owner',
      role: StaffRole.ADMIN,
      pinHash: adminPinHash,
      isActive: true,
    },
  });

  await prisma.staffUser.upsert({
    where: { username: 'operator' },
    update: { displayName: 'Print Operator', role: StaffRole.OPERATOR, isActive: true },
    create: {
      username: 'operator',
      displayName: 'Print Operator',
      role: StaffRole.OPERATOR,
      pinHash: operatorPinHash,
      isActive: true,
    },
  });

  // 9. Persistent Shop Settings
  const defaultSettings = [
    {
      key: 'shop_name',
      value: process.env.SHOP_NAME || 'Custom Case Studio',
      description: 'Display name shown on Samsung Tab kiosk and printed receipts',
    },
    {
      key: 'currency_code',
      value: process.env.CURRENCY_CODE || 'USD',
      description: 'ISO currency code',
    },
    {
      key: 'currency_symbol',
      value: process.env.CURRENCY_SYMBOL || '$',
      description: 'Currency symbol prefix',
    },
    {
      key: 'express_surcharge',
      value: '5.00',
      description: 'Additional fee for EXPRESS priority orders',
    },
    {
      key: 'kiosk_idle_reset_seconds',
      value: '180',
      description: 'Inactivity timeout before Samsung Tab kiosk clears active draft',
    },
    {
      key: 'print_dpi',
      value: '300',
      description: 'Target print export resolution in DPI',
    },
  ];

  for (const setting of defaultSettings) {
    await prisma.shopSetting.upsert({
      where: { key: setting.key },
      update: { description: setting.description },
      create: setting,
    });
  }

  console.log('Seed completed successfully.');
}

seed()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
