
import { createCanvas } from '@napi-rs/canvas';
import { randomInt } from 'node:crypto';

const challenges = new Map();

const GLYPHS = {
  A: ['01110','10001','10001','11111','10001','10001','10001'],
  B: ['11110','10001','10001','11110','10001','10001','11110'],
  C: ['01111','10000','10000','10000','10000','10000','01111'],
  D: ['11110','10001','10001','10001','10001','10001','11110'],
  E: ['11111','10000','10000','11110','10000','10000','11111'],
  F: ['11111','10000','10000','11110','10000','10000','10000'],
  G: ['01111','10000','10000','10111','10001','10001','01111'],
  H: ['10001','10001','10001','11111','10001','10001','10001'],
  J: ['00111','00010','00010','00010','10010','10010','01100'],
  K: ['10001','10010','10100','11000','10100','10010','10001'],
  L: ['10000','10000','10000','10000','10000','10000','11111'],
  M: ['10001','11011','10101','10101','10001','10001','10001'],
  N: ['10001','11001','11001','10101','10011','10011','10001'],
  P: ['11110','10001','10001','11110','10000','10000','10000'],
  Q: ['01110','10001','10001','10001','10101','10010','01101'],
  R: ['11110','10001','10001','11110','10100','10010','10001'],
  S: ['01111','10000','10000','01110','00001','00001','11110'],
  T: ['11111','00100','00100','00100','00100','00100','00100'],
  U: ['10001','10001','10001','10001','10001','10001','01110'],
  V: ['10001','10001','10001','10001','10001','01010','00100'],
  W: ['10001','10001','10001','10101','10101','10101','01010'],
  X: ['10001','10001','01010','00100','01010','10001','10001'],
  Y: ['10001','10001','01010','00100','00100','00100','00100'],
  Z: ['11111','00001','00010','00100','01000','10000','11111'],
  '2': ['01110','10001','00001','00010','00100','01000','11111'],
  '3': ['11110','00001','00001','01110','00001','00001','11110'],
  '4': ['00010','00110','01010','10010','11111','00010','00010'],
  '5': ['11111','10000','10000','11110','00001','00001','11110'],
  '6': ['01110','10000','10000','11110','10001','10001','01110'],
  '7': ['11111','00001','00010','00100','01000','01000','01000'],
  '8': ['01110','10001','10001','01110','10001','10001','01110'],
  '9': ['01110','10001','10001','01111','00001','00001','01110']
};

const CODE_CHARACTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;
const CHALLENGE_DURATION_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 3;

const IMAGE_WIDTH = 240;
const IMAGE_HEIGHT = 120;
const PIXEL_SIZE = 7;

function getKey(guildId, userId) {
  return `${guildId}:${userId}`;
}

function generateCode() {
  return Array.from(
    { length: CODE_LENGTH },
    () => CODE_CHARACTERS[randomInt(CODE_CHARACTERS.length)]
  ).join('');
}

function drawCharacter(ctx, character, centerX, centerY) {
  const glyph = GLYPHS[character];
  if (!glyph) throw new Error(`Missing CAPTCHA glyph: ${character}`);

  const width = 5 * PIXEL_SIZE;
  const height = 7 * PIXEL_SIZE;

  ctx.fillStyle = '#10234a';

  for (let row = 0; row < 7; row++) {
    for (let col = 0; col < 5; col++) {
      if (glyph[row][col] === '1') {
        ctx.fillRect(
          centerX - width / 2 + col * PIXEL_SIZE,
          centerY - height / 2 + row * PIXEL_SIZE,
          PIXEL_SIZE,
          PIXEL_SIZE
        );
      }
    }
  }
}

function generateCaptchaImage(code) {
  const canvas = createCanvas(IMAGE_WIDTH, IMAGE_HEIGHT);
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f4f7fb';
  ctx.fillRect(0, 0, IMAGE_WIDTH, IMAGE_HEIGHT);

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, IMAGE_WIDTH - 4, IMAGE_HEIGHT - 4);

  // Three characters per row for mobile readability.
  for (let i = 0; i < CODE_LENGTH; i++) {
    const row = Math.floor(i / 3);
    const col = i % 3;

    const x = 40 + col * 80;
    const y = 35 + row * 55;

    drawCharacter(ctx, code[i], x, y);
  }

  return canvas.toBuffer('image/png');
}

export async function createCaptchaChallenge(guildId, userId) {
  const key = getKey(guildId, userId);
  const code = generateCode();
  const image = generateCaptchaImage(code);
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
