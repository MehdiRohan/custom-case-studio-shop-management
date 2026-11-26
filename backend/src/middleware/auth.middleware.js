import { STAFF_ROLE } from '../config/constants.js';
import { prisma } from '../config/database.js';
import { verifyJwt } from '../utils/helpers.js';
import { AppError, asyncHandler } from '../utils/response.js';

function extractBearerToken(req) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  return token || null;
}

async function resolveVerifiedStaffFromToken(token) {
  const decoded = verifyJwt(token);
  const staffId = Number(decoded.sub);
  if (!Number.isInteger(staffId) || staffId <= 0) {
    throw new AppError('Invalid token subject', 401, 'TOKEN_INVALID');
  }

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

  if (!staff) {
    throw new AppError('Staff account no longer exists', 401, 'USER_NOT_FOUND');
  }

  if (!staff.isActive) {
    throw new AppError('Staff account is deactivated', 403, 'USER_INACTIVE');
  }

  const updatedMs = new Date(staff.updatedAt).getTime();
  if (typeof decoded.pwdAt !== 'number' || decoded.pwdAt !== updatedMs) {
    throw new AppError(
      'Session invalidated due to account change. Please log in again.',
      401,
      'TOKEN_REVOKED'
    );
  }

  return staff;
}

export const authenticate = asyncHandler(async (req, _res, next) => {
  const token = extractBearerToken(req);
  if (!token) {
    throw new AppError('Authentication required. Please log in.', 401, 'AUTH_REQUIRED');
  }

  req.user = await resolveVerifiedStaffFromToken(token);
  next();
});

export const optionalAuth = asyncHandler(async (req, _res, next) => {
  const token = extractBearerToken(req);
  if (!token) {
    return next();
  }

  try {
    req.user = await resolveVerifiedStaffFromToken(token);
  } catch {
    // Optional auth ignores expired or invalid tokens for public routes
  }

  next();
});

export function requireRole(...allowedRoles) {
  const roles = allowedRoles.length > 0 ? allowedRoles : Object.values(STAFF_ROLE);

  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'AUTH_REQUIRED'));
    }

    if (!roles.includes(req.user.role)) {
      return next(
        new AppError(
          `Access denied. Required role: ${roles.join(' or ')}`,
          403,
          'FORBIDDEN'
        )
      );
    }

    return next();
  };
}
