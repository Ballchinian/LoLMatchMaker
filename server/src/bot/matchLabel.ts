import type { ApiMatch } from './api.js';

export function matchLabel(match: ApiMatch): string {
    return match.name ?? `#${match._id.slice(-4)}`;
}
