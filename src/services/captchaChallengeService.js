import { createCanvas } from '@napi-rs/canvas';
import { randomInt } from 'node:crypto';

const challenges = new Map();

// Avoid characters that can easily be confused (for example O/0 and I/1).
const CODE_CHARACTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;
const CHALLENGE_DURATION_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 3;

function getKey(guildId, userId) {
  return `${guildId}:${userId}`;
}

function generateCode() {
  return Array.from(
    { length: CODE_LENGTH },
    () => CODE_CHARACTERS[randomInt(CODE_CHARACTERS.length)]
  ).join('');
}

async function generateCaptchaImage(code) {
  // Keep the image deliberately clean and high-contrast. Heavy random lines
  // and noise made the characters look like scribbles on some displays.
  const canvas = createCanvas(520, 180);
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f4f7fb';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Simple frame so the code is clearly separated from the Discord message.
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);

  // Draw each character separately with only slight variation.
  const startX = 52;
  const spacing = 83;
  for (let i = 0; i < code.length; i++) {
    ctx.save();
    ctx.translate(startX + i * spacing, 91 + randomInt(-4, 5));
    ctx.rotate((randomInt(-4, 5) * Math.PI) / 180);
    ctx.font = 'bold 66px sans-serif';
    ctx.fillStyle = '#172554';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(code[i], 0, 0);
    ctx.restore();
  }

  return canvas.toBuffer('image/png');
}

export async function createCaptchaChallenge(guildId, userId) {
  const key = getKey(guildId, userId);
  const code = generateCode();
  const image = await generateCaptchaImage(code);
  const expiresAt = Date.now() + CHALLENGE_DURATION_MS;

  challenges.set(key, {
    answer: code,
    expiresAt,
    attempts: 0
  });

  return { image, expiresAt };
}

export function hasCaptchaChallenge(guildId, userId) {
  const key = getKey(guildId, userId);
  const challenge = challenges.get(key);

  if (!challenge) return false;

  if (Date.now() > challenge.expiresAt) {
    challenges.delete(key);
    return false;
  }

  return true;
}

export function checkCaptchaAnswer(guildId, userId, answer) {
  const key = getKey(guildId, userId);
  const challenge = challenges.get(key);

  if (!challenge || Date.now() > challenge.expiresAt) {
    challenges.delete(key);
    return { status: 'expired' };
  }

  challenge.attempts++;

  if (String(answer).trim().toUpperCase() !== challenge.answer) {
    const remaining = MAX_ATTEMPTS - challenge.attempts;

    if (remaining <= 0) {
      challenges.delete(key);
      return { status: 'locked' };
    }

    return { status: 'incorrect', remaining };
  }

  challenges.delete(key);
  return { status: 'correct' };
}

export function clearCaptchaChallenge(guildId, userId) {
  challenges.delete(getKey(guildId, userId));
}
