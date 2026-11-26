import bcrypt from 'bcryptjs';
import { ENV, STAFF_ROLE } from '../config/constants.js';
import { prisma } from '../config/database.js';
import { signJwt } from '../utils/helpers.js';
import { AppError } from '../utils/response.js';

const BCRYPT_ROUNDS = 12;
const WEAK_PINS = new Set(['0000', '1234', '1111', '2222', '9999', '123456', '000000']);

const STAFF_PUBLIC_SELECT = {
  id: true,
  username: true,
  displayName: true,
  role: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
};

function validatePinFormat(pin, { enforceStrong = false } = {}) {
  const normalized = String(pin ?? '').trim();
  const minLen = enforceStrong ? 6 : 4;
  if (normalized.length < minLen || normalized.length > 20) {
    throw new AppError(
      `PIN must be between ${minLen} and 20 characters`,
      400,
      'INVALID_PIN_FORMAT'
    );
  }
  if (enforceStrong && WEAK_PINS.has(normalized)) {
    throw new AppError(
      'Please choose a stronger PIN (avoid 0000, 1234, or repeated digits)',
      400,
      'WEAK_PIN_REJECTED'
    );
  }
  return normalized;
}

function buildAuthPayload(staff) {
  const token = signJwt({
    sub: staff.id,
    role: staff.role,
    pwdAt: new Date(staff.updatedAt).getTime(),
  });

  return {
    token,
    tokenType: 'Bearer',
    expiresIn: ENV.JWT_EXPIRES_IN,
    user: {
      id: staff.id,
      username: staff.username,
      displayName: staff.displayName,
      role: staff.role,
      isActive: staff.isActive,
    },
  };
}

export async function login({ username, pin }) {
  const normalizedUsername = String(username ?? '').trim().toLowerCase();
  const normalizedPin = String(pin ?? '').trim();

  if (!normalizedUsername || !normalizedPin) {
    throw new AppError(
      'Username and PIN are required',
      400,
      'CREDENTIALS_REQUIRED'
    );
  }

  const staff = await prisma.staffUser.findUnique({
    where: { username: normalizedUsername },
  });

  if (!staff || !staff.isActive) {
    throw new AppError('Invalid username or PIN', 401, 'INVALID_CREDENTIALS');
  }

  const isMatch = await bcrypt.compare(normalizedPin, staff.pinHash);
  if (!isMatch) {
    throw new AppError('Invalid username or PIN', 401, 'INVALID_CREDENTIALS');
  }

  return buildAuthPayload(staff);
}

export async function verifyPin({ username, pin }) {
  const normalizedUsername = String(username ?? '').trim().toLowerCase();
  const normalizedPin = String(pin ?? '').trim();

  if (!normalizedUsername || !normalizedPin) {
    throw new AppError(
      'Username and PIN are required',
      400,
      'CREDENTIALS_REQUIRED'
    );
  }

  return login({ username: normalizedUsername, pin: normalizedPin });
}

export async function getCurrentUser(userId) {
  const staff = await prisma.staffUser.findUnique({
    where: { id: userId },
    select: STAFF_PUBLIC_SELECT,
  });

  if (!staff) {
    throw new AppError('Staff user not found', 404, 'USER_NOT_FOUND');
  }

  return staff;
}

export async function changePin(userId, { currentPin, newPin }) {
  const current = String(currentPin ?? '').trim();
  if (!current) {
    throw new AppError('Current PIN is required', 400, 'CURRENT_PIN_REQUIRED');
  }

  const nextPin = validatePinFormat(newPin, { enforceStrong: true });
  if (current === nextPin) {
    throw new AppError(
      'New PIN must be different from current PIN',
      400,
      'SAME_PIN_NOT_ALLOWED'
    );
  }

  const staff = await prisma.staffUser.findUnique({
    where: { id: userId },
  });

  if (!staff) {
    throw new AppError('Staff user not found', 404, 'USER_NOT_FOUND');
  }

  const isMatch = await bcrypt.compare(current, staff.pinHash);
  if (!isMatch) {
    throw new AppError('Current PIN is incorrect', 401, 'INVALID_CURRENT_PIN');
  }

  const pinHash = await bcrypt.hash(nextPin, BCRYPT_ROUNDS);
  const updated = await prisma.staffUser.update({
    where: { id: userId },
    data: { pinHash },
    select: STAFF_PUBLIC_SELECT,
  });

  return updated;
}

export async function listStaff() {
  return prisma.staffUser.findMany({
    select: STAFF_PUBLIC_SELECT,
    orderBy: [{ role: 'asc' }, { id: 'asc' }],
  });
}

export async function createStaff({ username, displayName, role, pin }) {
  const normalizedUsername = String(username ?? '').trim().toLowerCase();
  const normalizedDisplayName = String(displayName ?? '').trim().slice(0, 64);

  if (!normalizedUsername || !/^[a-z0-9_.-]{3,32}$/.test(normalizedUsername)) {
    throw new AppError(
      'Username must be 3-32 characters (letters, numbers, _, ., -)',
      400,
      'INVALID_USERNAME'
    );
  }

  if (!normalizedDisplayName) {
    throw new AppError('Display name is required', 400, 'DISPLAY_NAME_REQUIRED');
  }

  const resolvedRole = role || STAFF_ROLE.OPERATOR;
  if (!Object.values(STAFF_ROLE).includes(resolvedRole)) {
    throw new AppError(
      `Role must be one of: ${Object.values(STAFF_ROLE).join(', ')}`,
      400,
      'INVALID_ROLE'
    );
  }

  const normalizedPin = validatePinFormat(pin, { enforceStrong: true });

  const existing = await prisma.staffUser.findUnique({
    where: { username: normalizedUsername },
  });
  if (existing) {
    throw new AppError('Username is already taken', 409, 'USERNAME_ALREADY_EXISTS');
  }

  const pinHash = await bcrypt.hash(normalizedPin, BCRYPT_ROUNDS);
  return prisma.staffUser.create({
    data: {
      username: normalizedUsername,
      displayName: normalizedDisplayName,
      role: resolvedRole,
      pinHash,
      isActive: true,
    },
    select: STAFF_PUBLIC_SELECT,
  });
}

export async function updateStaff(staffId, payload = {}) {
  const existing = await prisma.staffUser.findUnique({
    where: { id: staffId },
  });

  if (!existing) {
    throw new AppError('Staff user not found', 404, 'USER_NOT_FOUND');
  }

  const data = {};

  if (payload.displayName !== undefined) {
    const trimmed = String(payload.displayName).trim().slice(0, 64);
    if (!trimmed) {
      throw new AppError('Display name cannot be empty', 400, 'INVALID_DISPLAY_NAME');
    }
    data.displayName = trimmed;
  }

  if (payload.role !== undefined) {
    if (!Object.values(STAFF_ROLE).includes(payload.role)) {
      throw new AppError(
        `Role must be one of: ${Object.values(STAFF_ROLE).join(', ')}`,
        400,
        'INVALID_ROLE'
      );
    }
    data.role = payload.role;
  }

  if (payload.isActive !== undefined) {
    data.isActive = Boolean(payload.isActive);
  }

  if (payload.pin !== undefined && payload.pin !== null && String(payload.pin).trim() !== '') {
    const validPin = validatePinFormat(payload.pin, { enforceStrong: true });
    data.pinHash = await bcrypt.hash(validPin, BCRYPT_ROUNDS);
  }

  const willLoseAdminAccess =
    existing.role === STAFF_ROLE.ADMIN &&
    existing.isActive &&
    ((data.role !== undefined && data.role !== STAFF_ROLE.ADMIN) ||
      data.isActive === false);

  if (willLoseAdminAccess) {
    const otherActiveAdmins = await prisma.staffUser.count({
      where: {
        role: STAFF_ROLE.ADMIN,
        isActive: true,
        id: { not: staffId },
      },
    });
    if (otherActiveAdmins === 0) {
      throw new AppError(
        'Cannot deactivate or demote the last active admin account',
        400,
        'LAST_ADMIN_PROTECTED'
      );
    }
  }

  return prisma.staffUser.update({
    where: { id: staffId },
    data,
    select: STAFF_PUBLIC_SELECT,
  });
}
