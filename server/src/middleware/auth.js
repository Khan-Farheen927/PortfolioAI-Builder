import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const signSessionToken = (user) =>
  jwt.sign({ sub: user._id.toString(), tv: user.tokenVersion ?? 0 }, env.sessionSecret, {
    expiresIn: `${env.sessionDays}d`,
    issuer: 'portiai',
  });

const isHttpsRequest = (req) => {
  if (!req) return false;
  if (req.secure) return true;
  const proto = String(req.get?.('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase();
  if (proto === 'https') return true;
  const origin = String(req.get?.('origin') || '').toLowerCase();
  return origin.startsWith('https://');
};

export const cookieOptions = (req) => {
  const crossSite = env.isProduction || isHttpsRequest(req);
  return {
    httpOnly: true,
    // The deployed API and hosted HTTPS iframe previews run cross-site, which
    // requires SameSite=None + Secure (+ CHIPS Partitioned) for session cookies.
    sameSite: crossSite ? 'none' : 'lax',
    secure: crossSite,
    ...(crossSite ? { partitioned: true } : {}),
    path: '/',
    maxAge: env.sessionDays * 24 * 60 * 60 * 1000,
  };
};

export const setSessionCookie = (res, token) => {
  res.cookie(env.cookieName, token, cookieOptions(res.req));
};

export const clearSessionCookie = (res) => {
  const { maxAge, ...rest } = cookieOptions(res.req);
  res.clearCookie(env.cookieName, rest);
};

/**
 * Resolves the signed-in user from the HTTP-only session cookie.
 * The token only identifies the user; ownership of every resource is still
 * checked against the database in the controllers.
 */
export const requireAuth = asyncHandler(async (req, _res, next) => {
  const token = req.cookies?.[env.cookieName];
  if (!token) throw ApiError.unauthorized();

  let payload;
  try {
    payload = jwt.verify(token, env.sessionSecret, { issuer: 'portiai' });
  } catch {
    throw ApiError.unauthorized('Your session has expired. Please sign in again.');
  }

  const user = await User.findById(payload.sub).select('+tokenVersion');
  if (!user) throw ApiError.unauthorized('Account no longer exists.');
  if ((user.tokenVersion ?? 0) !== (payload.tv ?? 0)) {
    throw ApiError.unauthorized('This session has been signed out. Please sign in again.');
  }
  if (user.accountStatus === 'suspended') {
    throw new ApiError(
      403,
      'ACCOUNT_SUSPENDED',
      'Your account has been suspended. Please contact platform support.'
    );
  }

  req.user = user;
  next();
});

/**
 * Role-Based Access Control (RBAC) guard for administrator-only endpoints.
 * Always checks the live database User document resolved by `requireAuth`,
 * never a client-supplied claim.
 */
export const requireAdmin = (req, _res, next) => {
  if (!req.user) {
    return next(ApiError.unauthorized());
  }
  if (req.user.accountStatus === 'suspended') {
    return next(
      new ApiError(
        403,
        'ACCOUNT_SUSPENDED',
        'Your account has been suspended. Please contact platform support.'
      )
    );
  }
  if (req.user.role !== 'ADMIN') {
    return next(
      new ApiError(
        403,
        'ADMIN_REQUIRED',
        'Administrator privileges are required to access this resource.'
      )
    );
  }
  return next();
};

/** Attaches req.user when a valid cookie exists, but never rejects. */
export const optionalAuth = asyncHandler(async (req, _res, next) => {
  const token = req.cookies?.[env.cookieName];
  if (!token) return next();
  try {
    const payload = jwt.verify(token, env.sessionSecret, { issuer: 'portiai' });
    const user = await User.findById(payload.sub).select('+tokenVersion');
    if (
      user &&
      user.accountStatus !== 'suspended' &&
      (user.tokenVersion ?? 0) === (payload.tv ?? 0)
    ) {
      req.user = user;
    }
  } catch {
    /* ignore invalid token for optional routes */
  }
  next();
});
