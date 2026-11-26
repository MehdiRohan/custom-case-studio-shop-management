import {
  SOCKET_EVENTS,
  SOCKET_ROOMS,
  STATION_ROLE,
} from '../config/constants.js';
import { prisma } from '../config/database.js';
import { getSocketClientIp } from '../config/socket.js';
import { verifyJwt } from '../utils/helpers.js';
import {
  buildLiveQueueSnapshot,
  clearLiveKioskDraft,
  registerSelectionHandlers,
} from './selectionHandler.js';

const ROLE_TO_ROOM_MAP = {
  [STATION_ROLE.ADMIN_PC]: SOCKET_ROOMS.ADMIN_COUNTER,
  [STATION_ROLE.KIOSK_TABLET]: SOCKET_ROOMS.KIOSK_TABLETS,
  [STATION_ROLE.PRINT_STATION]: SOCKET_ROOMS.PRINT_QUEUE,
};

async function resolveSocketStaffUser(socket) {
  const rawToken =
    socket?.handshake?.auth?.token ||
    socket?.handshake?.headers?.authorization?.replace(/^Bearer\s+/i, '');

  if (!rawToken || typeof rawToken !== 'string') {
    return null;
  }

  try {
    const decoded = verifyJwt(rawToken.trim());
    const staffId = Number(decoded.sub);
    if (!Number.isInteger(staffId) || staffId <= 0) return null;

    const staff = await prisma.staffUser.findUnique({
      where: { id: staffId },
      select: {
        id: true,
        username: true,
        displayName: true,
        role: true,
        isActive: true,
        updatedAt: true,
      },
    });

    if (!staff || !staff.isActive) return null;

    const updatedMs = new Date(staff.updatedAt).getTime();
    if (typeof decoded.pwdAt !== 'number' || decoded.pwdAt !== updatedMs) {
      return null;
    }

    return staff;
  } catch {
    return null;
  }
}

async function broadcastStationsSnapshot(io) {
  try {
    const stations = await prisma.deviceStation.findMany({
      orderBy: [{ role: 'asc' }, { stationCode: 'asc' }],
    });
    io.to(SOCKET_ROOMS.ADMIN_COUNTER).emit(SOCKET_EVENTS.STATION_SNAPSHOT, {
      stations,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Socket] Station snapshot broadcast error:', error.message);
  }
}

function isStaffSocket(socket) {
  return Boolean(socket?.data?.staffUser?.isActive);
}

export function initializeSocket(io) {
  io.use(async (socket, next) => {
    socket.data.staffUser = await resolveSocketStaffUser(socket);
    next();
  });

  io.on('connection', (socket) => {
    const clientIp = getSocketClientIp(socket);
    console.log(
      `[Socket] Connected: ${socket.id} (${clientIp})${
        socket.data.staffUser ? ` [${socket.data.staffUser.username}]` : ''
      }`
    );

    socket.on(SOCKET_EVENTS.STATION_REGISTER, async (payload = {}, ack) => {
      try {
        const rawCode =
          typeof payload?.stationCode === 'string'
            ? payload.stationCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '')
            : '';
        const stationCode =
          rawCode.slice(0, 32) || `STATION-${socket.id.slice(0, 6).toUpperCase()}`;

        const requestedRole = Object.values(STATION_ROLE).includes(payload?.role)
          ? payload.role
          : STATION_ROLE.KIOSK_TABLET;

        const requiresStaffAuth =
          requestedRole === STATION_ROLE.ADMIN_PC ||
          requestedRole === STATION_ROLE.PRINT_STATION;

        if (requiresStaffAuth && !isStaffSocket(socket)) {
          const errPayload = {
            ok: false,
            code: 'AUTH_REQUIRED',
            message: 'Valid staff authentication required for admin or print station registration',
          };
          socket.emit(SOCKET_EVENTS.ERROR, errPayload);
          if (typeof ack === 'function') ack(errPayload);
          return;
        }

        const role = requestedRole;
        const rawName =
          typeof payload?.name === 'string' ? payload.name.trim() : '';
        const name = rawName.slice(0, 64) || stationCode;

        socket.data.stationCode = stationCode;
        socket.data.stationRole = role;

        await socket.join(SOCKET_ROOMS.ALL_STATIONS);
        const roleRoom = ROLE_TO_ROOM_MAP[role];
        if (roleRoom) {
          await socket.join(roleRoom);
        }
        if (role === STATION_ROLE.ADMIN_PC && isStaffSocket(socket)) {
          await socket.join(SOCKET_ROOMS.PRINT_QUEUE);
        }

        const station = await prisma.deviceStation.upsert({
          where: { stationCode },
          update: {
            name,
            role,
            ipAddress: clientIp,
            isOnline: true,
            lastSeenAt: new Date(),
          },
          create: {
            stationCode,
            name,
            role,
            ipAddress: clientIp,
            isOnline: true,
            lastSeenAt: new Date(),
          },
        });

        io.to(SOCKET_ROOMS.ADMIN_COUNTER).emit(
          SOCKET_EVENTS.STATION_STATUS_CHANGED,
          {
            station,
            socketId: socket.id,
            timestamp: new Date().toISOString(),
          }
        );

        await broadcastStationsSnapshot(io);

        if (
          isStaffSocket(socket) &&
          (role === STATION_ROLE.ADMIN_PC || role === STATION_ROLE.PRINT_STATION)
        ) {
          const snapshot = await buildLiveQueueSnapshot();
          socket.emit(SOCKET_EVENTS.SELECTION_SNAPSHOT, snapshot);
        }

        const responsePayload = {
          ok: true,
          station,
          rooms: Array.from(socket.rooms),
        };

        socket.emit(SOCKET_EVENTS.STATION_REGISTERED, responsePayload);
        if (typeof ack === 'function') ack(responsePayload);
      } catch (error) {
        console.error('[Socket] Station registration failed:', error.message);
        const errPayload = { ok: false, message: 'Failed to register station' };
        socket.emit(SOCKET_EVENTS.ERROR, errPayload);
        if (typeof ack === 'function') ack(errPayload);
      }
    });

    socket.on(SOCKET_EVENTS.STATION_HEARTBEAT, async () => {
      const stationCode = socket.data.stationCode;
      if (!stationCode) return;

      try {
        await prisma.deviceStation.updateMany({
          where: { stationCode },
          data: { isOnline: true, lastSeenAt: new Date() },
        });
      } catch (error) {
        console.error('[Socket] Heartbeat update error:', error.message);
      }
    });

    registerSelectionHandlers(io, socket);

    socket.on('disconnect', async (reason) => {
      const stationCode = socket.data.stationCode;
      console.log(`[Socket] Disconnected: ${socket.id} (${reason})`);

      if (!stationCode) return;

      try {
        const activeSockets = await io.fetchSockets();
        const stillConnected = activeSockets.some(
          (s) => s.id !== socket.id && s.data?.stationCode === stationCode
        );
        if (stillConnected) return;

        const clearedDraft = clearLiveKioskDraft(stationCode);
        if (clearedDraft) {
          io.to(SOCKET_ROOMS.ADMIN_COUNTER).emit(SOCKET_EVENTS.KIOSK_CART_CLEAR, {
            stationId: stationCode,
            timestamp: new Date().toISOString(),
          });
        }

        const updated = await prisma.deviceStation.update({
          where: { stationCode },
          data: { isOnline: false, lastSeenAt: new Date() },
        });

        io.to(SOCKET_ROOMS.ADMIN_COUNTER).emit(
          SOCKET_EVENTS.STATION_STATUS_CHANGED,
          {
            station: updated,
            socketId: socket.id,
            reason,
            timestamp: new Date().toISOString(),
          }
        );

        await broadcastStationsSnapshot(io);
      } catch (error) {
        console.error('[Socket] Failed to mark station offline:', error.message);
      }
    });
  });
}
