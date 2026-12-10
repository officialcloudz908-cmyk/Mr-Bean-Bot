import { createCanvas } from '@napi-rs/canvas';
import { randomInt } from 'node:crypto';

const challenges = new Map();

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
  const canvas = createCanvas(420, 160);
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#20232b';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Background noise.
  for (let i = 0; i < 110; i++) {
    ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.16})`;
    ctx.beginPath();
    ctx.arc(
      Math.random() * canvas.width,
      Math.random() * canvas.height,
      Math.random() * 3 + 0.5,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  // Distortion lines.
  for (let i = 0; i < 9; i++) {
    ctx.strokeStyle = `rgba(120,180,255,${Math.random() * 0.45})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(
      Math.random() * canvas.width,
      Math.random() * canvas.height
    );
    ctx.bezierCurveTo(
      Math.random() * canvas.width,
      Math.random() * canvas.height,
      Math.random() * canvas.width,
      Math.random() * canvas.height,
      Math.random() * canvas.width,
      Math.random() * canvas.height
    );
    ctx.stroke();
  }

  // Draw each character with a small rotation and vertical offset.
  for (let i = 0; i < code.length; i++) {
    ctx.save();

    const x = 48 + i * 65;
    const y = 90 + randomInt(-12, 13);
    const rotation = (randomInt(-20, 21) * Math.PI) / 180;

    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.font = 'bold 48px Arial';
    ctx.fillStyle = `hsl(${randomInt(170, 221)}, 90%, 75%)`;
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
