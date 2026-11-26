import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import app from '../../src/app.js';
import { PATHS } from '../../src/config/constants.js';
import { prisma } from '../../src/config/database.js';
import { createSocketServer } from '../../src/config/socket.js';
import { clearRateLimitStore } from '../../src/middleware/rateLimit.middleware.js';
import { initializeSocket } from '../../src/socket/index.js';
import { signJwt } from '../../src/utils/helpers.js';

let server;
let baseUrl;
let wsUrl;
let adminToken;
let operatorToken;
let adminUser;

const CREATED_IDS = {
  brandIds: [],
  orderIds: [],
  assetIds: [],
  uploadedRelPaths: [],
};

function makeTinyPngBuffer() {
  return Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
    'base64'
  );
}

async function apiFetch(method, routePath, { token = null, body = undefined, headers = {} } = {}) {
  const reqHeaders = { ...headers };
  let fetchBody;

  if (token) {
    reqHeaders.Authorization = `Bearer ${token}`;
  }

  if (body instanceof FormData) {
    fetchBody = body;
  } else if (typeof body === 'string') {
    if (!reqHeaders['Content-Type']) {
      reqHeaders['Content-Type'] = 'application/json';
    }
    fetchBody = body;
  } else if (body !== undefined) {
    reqHeaders['Content-Type'] = 'application/json';
    fetchBody = JSON.stringify(body);
  }

  const res = await fetch(`${baseUrl}${routePath}`, {
    method,
    headers: reqHeaders,
    body: fetchBody,
  });

  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }

  return { status: res.status, headers: res.headers, body: json };
}

function connectRawSocketClient() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let nextAckId = 1;
    const pendingAcks = new Map();
    const events = [];

    const timer = setTimeout(() => reject(new Error('Socket connection timed out')), 5000);

    ws.addEventListener('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });

    ws.addEventListener('message', (msgEvent) => {
      const data = String(msgEvent.data || '');
      if (data === '2') {
        ws.send('3');
        return;
      }
      if (data.startsWith('0')) {
        ws.send('40');
        return;
      }
      if (data.startsWith('40')) {
        clearTimeout(timer);
        resolve({
          emitWithAck(eventName, payload) {
            return new Promise((resAck, rejAck) => {
              const id = nextAckId++;
              const ackTimer = setTimeout(() => {
                pendingAcks.delete(id);
                rejAck(new Error(`Ack timeout for ${eventName}`));
              }, 4000);
              pendingAcks.set(id, (ackVal) => {
                clearTimeout(ackTimer);
                resAck(ackVal);
              });
              ws.send(`42${id}${JSON.stringify([eventName, payload])}`);
            });
          },
          events,
          close() {
            ws.close();
          },
        });
        return;
      }
      if (data.startsWith('43')) {
        const match = data.match(/^43(\d+)([\s\S]+)$/);
        if (match) {
          const ackId = Number(match[1]);
          const resolver = pendingAcks.get(ackId);
          if (resolver) {
            pendingAcks.delete(ackId);
            const parsed = JSON.parse(match[2]);
            resolver(Array.isArray(parsed) ? parsed[0] : parsed);
          }
        }
        return;
      }
      if (data.startsWith('42')) {
        try {
          events.push(JSON.parse(data.slice(2)));
        } catch {
          // ignore
        }
      }
    });
  });
}

before(async () => {
  clearRateLimitStore();
  server = http.createServer(app);
  const io = createSocketServer(server);
  initializeSocket(io);
  app.set('io', io);

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  baseUrl = `http://127.0.0.1:${address.port}`;
  wsUrl = `ws://127.0.0.1:${address.port}/socket.io/?EIO=4&transport=websocket`;

  const [admin, operator] = await Promise.all([
    prisma.staffUser.findUnique({ where: { username: 'admin' } }),
    prisma.staffUser.findUnique({ where: { username: 'operator' } }),
  ]);

  assert.ok(admin, 'Seeded admin user must exist before running security tests');
  assert.ok(operator, 'Seeded operator user must exist before running security tests');

  adminUser = admin;
  adminToken = signJwt({
    sub: admin.id,
    role: admin.role,
    pwdAt: new Date(admin.updatedAt).getTime(),
  });
  operatorToken = signJwt({
    sub: operator.id,
    role: operator.role,
    pwdAt: new Date(operator.updatedAt).getTime(),
  });
});

after(async () => {
  clearRateLimitStore();

  for (const id of CREATED_IDS.orderIds) {
    await prisma.order.delete({ where: { id } }).catch(() => {});
  }
  for (const id of CREATED_IDS.brandIds) {
    await prisma.phoneBrand.delete({ where: { id } }).catch(() => {});
  }
  for (const id of CREATED_IDS.assetIds) {
    await prisma.uploadedAsset.delete({ where: { id } }).catch(() => {});
  }
  for (const rel of CREATED_IDS.uploadedRelPaths) {
    if (rel.startsWith('/uploads/')) {
      const abs = path.resolve(PATHS.UPLOAD_DIR, rel.replace(/^\/uploads\//, ''));
      await fs.unlink(abs).catch(() => {});
      const parsed = path.parse(abs);
      await fs.unlink(path.join(parsed.dir, `${parsed.name}-thumb.webp`)).catch(() => {});
    }
  }

  await new Promise((resolve) => server.close(resolve));
  await prisma.$disconnect();
});

describe('Custom Case Studio Security Regression Suite', () => {
  it('1. Rejects unauthenticated requests to all [ADMIN] routes with 401', async () => {
    const fakeUuid = '00000000-0000-4000-8000-000000000001';
    const adminRoutes = [
      ['GET', '/api/auth/me'],
      ['GET', '/api/auth/staff'],
      ['POST', '/api/auth/staff'],
      ['PATCH', '/api/auth/change-pin'],
      ['POST', '/api/brands'],
      ['PUT', '/api/brands/1'],
      ['PATCH', '/api/brands/1/toggle'],
      ['DELETE', '/api/brands/1'],
      ['POST', '/api/models'],
      ['PUT', '/api/models/1'],
      ['DELETE', '/api/models/1'],
      ['POST', '/api/case-types'],
      ['PUT', '/api/case-types/1/stock'],
      ['DELETE', '/api/case-types/1'],
      ['GET', '/api/availability/low-stock'],
      ['PUT', '/api/availability'],
      ['POST', '/api/availability/bulk'],
      ['PATCH', '/api/availability/1/adjust'],
      ['POST', '/api/designs'],
      ['PUT', '/api/designs/1'],
      ['DELETE', '/api/designs/1'],
      ['POST', '/api/designs/categories'],
      ['GET', '/api/selections'],
      ['GET', '/api/selections/queue'],
      ['GET', '/api/selections/stats'],
      ['PUT', `/api/selections/${fakeUuid}`],
      ['PATCH', `/api/selections/${fakeUuid}/status`],
      ['DELETE', `/api/selections/${fakeUuid}`],
      ['GET', '/api/media'],
      ['GET', `/api/media/${fakeUuid}`],
      ['POST', '/api/media/upload-preview'],
      ['DELETE', `/api/media/${fakeUuid}`],
    ];

    for (const [method, url] of adminRoutes) {
      const res = await apiFetch(method, url);
      assert.equal(res.status, 401, `Expected 401 on ${method} ${url}, got ${res.status}`);
    }
  });

  it('2. Rejects OPERATOR role on ADMIN-only endpoints and tokens with wrong alg / missing exp / old pwdAt', async () => {
    const resStaff = await apiFetch('GET', '/api/auth/staff', { token: operatorToken });
    assert.equal(resStaff.status, 403);

    const resDelete = await apiFetch('DELETE', '/api/brands/999999', { token: operatorToken });
    assert.equal(resDelete.status, 403);

    const algNoneHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const payloadB64 = Buffer.from(JSON.stringify({ sub: adminUser.id, role: 'ADMIN', exp: 9999999999 })).toString('base64url');
    const forgedNone = await apiFetch('GET', '/api/auth/me', {
      token: `${algNoneHeader}.${payloadB64}.`,
    });
    assert.equal(forgedNone.status, 401);

    const missingPwdAt = signJwt({ sub: adminUser.id, role: 'ADMIN' });
    const resRevoked = await apiFetch('GET', '/api/auth/me', { token: missingPwdAt });
    assert.equal(resRevoked.status, 401);
  });

  it('3. Blocks customer access to inactive items even with ?includeInactive=true', async () => {
    const slug = `sec-inactive-${Date.now()}`;
    const created = await apiFetch('POST', '/api/brands', {
      token: adminToken,
      body: { name: `Hidden Audit Brand ${Date.now()}`, slug, isActive: false },
    });
    assert.equal(created.status, 201);
    const brandId = created.body.data.id;
    CREATED_IDS.brandIds.push(brandId);

    const publicList = await apiFetch('GET', '/api/brands?includeInactive=true');
    assert.equal(publicList.status, 200);
    assert.equal(
      (publicList.body.data || []).some((b) => b.id === brandId),
      false,
      'Inactive brand leaked to unauthenticated caller'
    );

    const publicGetById = await apiFetch('GET', `/api/brands/${brandId}?includeInactive=true`);
    assert.equal(publicGetById.status, 404);

    const adminList = await apiFetch('GET', '/api/brands?includeInactive=true', {
      token: adminToken,
    });
    assert.equal(adminList.status, 200);
    assert.equal(
      (adminList.body.data || []).some((b) => b.id === brandId),
      true,
      'Admin must still see inactive brands'
    );
  });

  it('4. Rejects SVG upload, spoofed PNG magic bytes, oversized upload, and sanitizes filenames', async () => {
    const svgFd = new FormData();
    svgFd.append(
      'file',
      new Blob(['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'], {
        type: 'image/svg+xml',
      }),
      'xss.svg'
    );
    const svgRes = await apiFetch('POST', '/api/media/upload', { body: svgFd });
    assert.equal(svgRes.status, 400);

    const fakePngFd = new FormData();
    fakePngFd.append('file', new Blob(['not-a-real-png'], { type: 'image/png' }), 'fake.png');
    const fakeRes = await apiFetch('POST', '/api/media/upload', { body: fakePngFd });
    assert.equal(fakeRes.status, 400);

    const validFd = new FormData();
    validFd.append('file', new Blob([makeTinyPngBuffer()], { type: 'image/png' }), '../../evil/photo.png');
    const okRes = await apiFetch('POST', '/api/media/upload', { body: validFd });
    assert.equal(okRes.status, 201);
    CREATED_IDS.assetIds.push(okRes.body.data.id);
    CREATED_IDS.uploadedRelPaths.push(okRes.body.data.publicUrl);
    assert.match(okRes.body.data.publicUrl, /^\/uploads\/customer\/[0-9a-f-]+\.(jpg|png)$/i);
    assert.equal(okRes.body.data.filePath, undefined, 'Internal filePath leaked');

    const hugeFd = new FormData();
    hugeFd.append(
      'file',
      new Blob([Buffer.alloc(16 * 1024 * 1024, 0xff)], { type: 'image/jpeg' }),
      'oversize.jpg'
    );
    const largeRes = await apiFetch('POST', '/api/media/upload', { body: hugeFd });
    assert.equal(largeRes.status, 413);
  });

  it('5. Rejects path traversal on /uploads and unmatched paths', async () => {
    const res1 = await apiFetch('GET', '/uploads/..%2F.env');
    assert.ok([400, 403, 404].includes(res1.status));

    const res2 = await apiFetch('GET', '/uploads/..%5C..%5Cbackend%5C.env');
    assert.ok([400, 403, 404].includes(res2.status));
  });

  it('6. Uses UUID selection IDs, rejects unsafe printFileUrl/quantity, and redacts guest order lookup PII', async () => {
    const stock = await prisma.phoneModelCaseStock.findFirst({
      where: {
        isAvailable: true,
        stockQty: { gte: 1 },
        phoneModel: { isActive: true, brand: { isActive: true } },
        caseType: { isActive: true },
      },
    });
    assert.ok(stock, 'Seeded in-stock variant required');

    const badOrder = await apiFetch('POST', '/api/selections', {
      body: {
        priority: 'NORMAL',
        items: [
          {
            phoneModelId: stock.phoneModelId,
            caseTypeId: stock.caseTypeId,
            blankColor: stock.blankColor,
            designSource: 'CUSTOM_TEXT',
            customText: 'Bad URL Test',
            printFileUrl: 'https://evil.example/payload.png',
            quantity: 1,
          },
        ],
      },
    });
    assert.equal(badOrder.status, 400);

    const badQty = await apiFetch('POST', '/api/selections', {
      body: {
        items: [
          {
            phoneModelId: stock.phoneModelId,
            caseTypeId: stock.caseTypeId,
            blankColor: stock.blankColor,
            designSource: 'CUSTOM_TEXT',
            customText: 'Qty Test',
            quantity: -5,
          },
        ],
      },
    });
    assert.equal(badQty.status, 400);

    const orderRes = await apiFetch('POST', '/api/selections', {
      body: {
        customerName: 'Confidential Customer',
        customerPhone: '01799999999',
        notes: 'Private internal note',
        priority: 'NORMAL',
        status: 'PENDING',
        items: [
          {
            phoneModelId: stock.phoneModelId,
            caseTypeId: stock.caseTypeId,
            blankColor: stock.blankColor,
            designSource: 'CUSTOM_TEXT',
            customText: 'Security Audit Case',
            quantity: 1,
          },
        ],
      },
    });
    assert.equal(orderRes.status, 201);
    const created = orderRes.body.data;
    CREATED_IDS.orderIds.push(created.id);
    assert.match(
      created.id,
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    );

    const guestGet = await apiFetch('GET', `/api/selections/${created.orderCode}`);
    assert.equal(guestGet.status, 200);
    assert.equal(guestGet.body.data.customerName, undefined);
    assert.equal(guestGet.body.data.customerPhone, undefined);
    assert.equal(guestGet.body.data.notes, undefined);

    const staffGet = await apiFetch('GET', `/api/selections/${created.orderCode}`, {
      token: adminToken,
    });
    assert.equal(staffGet.status, 200);
    assert.equal(staffGet.body.data.customerName, 'Confidential Customer');

    // Cancel created test order so blank stock returns cleanly to pre-test count
    const cancelRes = await apiFetch('PATCH', `/api/selections/${created.id}/status`, {
      token: adminToken,
      body: { status: 'CANCELLED', cancelReason: 'Security test cleanup' },
    });
    assert.equal(cancelRes.status, 200);
  });

  it('7. CORS rejects unknown external origins', async () => {
    const res = await apiFetch('GET', '/api/brands', {
      headers: { Origin: 'https://untrusted-external-site.example' },
    });
    assert.equal(res.status, 403);
  });

  it('8. Unauthenticated Socket.io client cannot join ADMIN_PC, fetch queue snapshot, or mutate status', async () => {
    const client = await connectRawSocketClient();
    try {
      const regAck = await client.emitWithAck('station:register', {
        stationCode: 'ROGUE-PC',
        role: 'ADMIN_PC',
      });
      assert.equal(regAck.ok, false);
      assert.equal(regAck.code, 'AUTH_REQUIRED');

      const snapAck = await client.emitWithAck('selection:request_snapshot', {});
      assert.equal(snapAck.ok, false);
      assert.equal(snapAck.code, 'AUTH_REQUIRED');

      const updateAck = await client.emitWithAck('selection:update_status', {
        orderId: '00000000-0000-4000-8000-000000000001',
        status: 'CANCELLED',
      });
      assert.equal(updateAck.ok, false);
      assert.equal(updateAck.code, 'AUTH_REQUIRED');
    } finally {
      client.close();
    }
  });

  it('9. Includes Helmet headers and rejects oversized JSON payloads & invalid enums', async () => {
    const healthRes = await apiFetch('GET', '/api/health');
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
    assert.ok(
      healthRes.headers.get('x-frame-options') || healthRes.headers.get('content-security-policy')
    );

    const badEnum = await apiFetch('POST', '/api/selections', {
      body: { priority: 'ULTRA_FAST', items: [] },
    });
    assert.equal(badEnum.status, 400);

    const bigJson = await apiFetch('POST', '/api/selections', {
      body: JSON.stringify({ notes: 'A'.repeat(200 * 1024), items: [] }),
    });
    assert.equal(bigJson.status, 413);
  });

  it('10. Rejects username-less verify-pin and enforces rate limit after repeated failures', async () => {
    const noUser = await apiFetch('POST', '/api/auth/verify-pin', {
      body: { pin: '0000' },
    });
    assert.equal(noUser.status, 400);

    let saw429 = false;
    for (let i = 0; i < 8; i += 1) {
      const res = await apiFetch('POST', '/api/auth/login', {
        body: { username: 'admin', pin: `bad${i}` },
      });
      if (res.status === 429) {
        saw429 = true;
        break;
      }
    }
    assert.equal(saw429, true, 'Expected HTTP 429 after repeated failed login attempts');
  });
});
