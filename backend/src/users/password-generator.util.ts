import { randomInt } from 'node:crypto';

const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWER = 'abcdefghjkmnpqrstuvwxyz';
const DIGITS = '23456789';
const SPECIAL = '!@#$%&*';
const ALL = UPPER + LOWER + DIGITS + SPECIAL;

function pick(charset: string): string {
    return charset[randomInt(0, charset.length)];
}

function shuffle(chars: string[]): string[] {
    const out = [...chars];
    for (let i = out.length - 1; i > 0; i--) {
        const j = randomInt(0, i + 1);
        const current = out[i];
        out[i] = out[j];
        out[j] = current;
    }
    return out;
}

/** 14-character password. Guaranteed classes are shuffled, not pinned to fixed positions. */
export function generateTemporaryPassword(): string {
    const chars = [
        pick(UPPER),
        pick(LOWER),
        pick(DIGITS),
        pick(SPECIAL),
    ];
    while (chars.length < 14) {
        chars.push(pick(ALL));
    }
    return shuffle(chars).join('');
}
