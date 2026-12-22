import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env';

//Format: s2$<salt hex>$<hash hex>
export function hashPassword(password: string): string {
    const salt = randomBytes(16).toString('hex');
    const hash = scryptSync(password, salt, 64).toString('hex');
    return `s2$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
    const [scheme, salt, storedHash, ...extra] = stored.split('$');
    if (scheme !== 's2' || salt === undefined || storedHash === undefined || extra.length > 0) return false;
    const hash = scryptSync(password, salt, 64);
    const expected = Buffer.from(storedHash, 'hex');
    if (hash.length !== expected.length) return false;
    return timingSafeEqual(hash, expected);
}

const KEY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

//About 93 bits, so a key cannot be guessed
export function newServerKey(): string {
    return Array.from(randomBytes(16), (byte) => KEY_ALPHABET.charAt(byte % KEY_ALPHABET.length)).join('');
}

//With none of these set, a restart logs every server admin out
const secret =
    env.AUTH_SECRET.trim() ||
    (env.ADMIN_TOKEN + env.BOT_TOKEN).trim() ||
    randomBytes(32).toString('hex');

const TOKEN_PREFIX = 'gs1';
const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function b64url(buf: Buffer): string {
    return buf.toString('base64url');
}

function sign(payload: string): string {
    return b64url(createHmac('sha256', secret).update(payload).digest());
}

export interface ServerTokenClaims {
    guildId: string;
    version: number;
}

//Format: gs1.<base64url {g, v, exp}>.<hmac>
export function signServerToken(guildId: string, version: number): string {
    const payload = b64url(
        Buffer.from(JSON.stringify({ g: guildId, v: version, exp: Date.now() + TOKEN_TTL_MS })),
    );
    return `${TOKEN_PREFIX}.${payload}.${sign(payload)}`;
}

//Callers must still compare the version with the server's current one
export function verifyServerToken(token: string): ServerTokenClaims | null {
    const [prefix, encoded, signature, ...extra] = token.split('.');
    if (prefix !== TOKEN_PREFIX || encoded === undefined || signature === undefined || extra.length > 0) return null;
    const got = Buffer.from(signature);
    const want = Buffer.from(sign(encoded));
    if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
    try {
        const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString()) as {
            g?: string;
            v?: number;
            exp?: number;
        };
        if (!payload.g || !payload.exp || payload.exp < Date.now()) return null;
        return { guildId: payload.g, version: payload.v ?? 0 };
    } catch {
        return null;
    }
}
