import { createCanvas } from '@napi-rs/canvas';
import { randomInt } from 'node:crypto';

const challenges = new Map();

// Characters are drawn as 5x7 bitmap glyphs. This avoids relying on fonts
// installed on the host (many Node Alpine images have no system fonts).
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

function getKey(guildId, userId) {
  return `${guildId}:${userId}`;
}

function generateCode() {
  return Array.from(
    { length: CODE_LENGTH },
    () => CODE_CHARACTERS[randomInt(CODE_CHARACTERS.length)]
  ).join('');
}

function drawBitmapCharacter(ctx, character, centerX, centerY) {
  const glyph = GLYPHS[character];
  if (!glyph) throw new Error(`Missing CAPTCHA glyph: ${character}`);

  const pixel = 12;
  const glyphWidth = 5 * pixel;
  const glyphHeight = 7 * pixel;

  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.rotate((randomInt(-3, 4) * Math.PI) / 180);
  ctx.fillStyle = '#10234a';

  for (let row = 0; row < glyph.length; row++) {
    for (let col = 0; col < glyph[row].length; col++) {
      if (glyph[row][col] === '1') {
        ctx.fillRect(
          -glyphWidth / 2 + col * pixel,
          -glyphHeight / 2 + row * pixel,
          pixel - 1,
          pixel - 1
        );
      }
    }
  }
  ctx.restore();
}

async function generateCaptchaImage(code) {
  const canvas = createCanvas(520, 180);
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f4f7fb';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);

  const startX = 65;
  const spacing = 78;
  for (let i = 0; i < code.length; i++) {
    drawBitmapCharacter(ctx, code[i], startX + i * spacing, 90 + randomInt(-3, 4));
  }

  return canvas.toBuffer('image/png');
}

export async function createCaptchaChallenge(guildId, userId) {
  const key = getKey(guildId, userId);
  const code = generateCode();
  const image = await generateCaptchaImage(code);
  const expiresAt = Date.now() + CHALLENGE_DURATION_MS;

  challenges.set(key, { answer: code, expiresAt, attempts: 0 });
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
