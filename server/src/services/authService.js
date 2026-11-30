import { OAuth2Client } from 'google-auth-library';
import { env } from '../config/env.js';
import * as userRepository from '../repositories/userRepository.js';

const googleClient = new OAuth2Client(env.googleClientId);

export class InvalidTokenError extends Error {}

async function verifyIdToken(idToken) {
  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: env.googleClientId, // rejects tokens minted for another app
    });
    payload = ticket.getPayload();
  } catch (err) {
    console.warn('Google token verification failed:', err.message);
    throw new InvalidTokenError('Invalid Google ID token');
  }
  if (!payload?.sub || !payload.email || !payload.email_verified) {
    throw new InvalidTokenError('Google account has no verified email');
  }
  return payload;
}

export async function loginWithGoogle(idToken) {
  const payload = await verifyIdToken(idToken);

  await userRepository.upsertFromGoogle({
    googleSub: payload.sub,
    email: payload.email,
    displayName: (payload.name ?? payload.email.split('@')[0]).slice(0, 100),
    avatarUrl: payload.picture && payload.picture.length <= 500 ? payload.picture : null,
  });

  return userRepository.findByGoogleSub(payload.sub);
}
