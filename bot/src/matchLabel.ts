import type { ApiMatch } from './api';

export function matchLabel(match: ApiMatch): string {
    return match.name ?? `#${match._id.slice(-4)}`;
}
