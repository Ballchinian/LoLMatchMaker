import { ActivityType, type Client } from 'discord.js';

let lastPresence = '';

function describeLadder(inProgress: number, proposed: number): string {
    if (inProgress > 0) return `⚔️ ${inProgress} game${inProgress === 1 ? '' : 's'} in progress`;
    if (proposed > 0) return `${proposed} match${proposed === 1 ? '' : 'es'} proposed /match setup`;
    return '/link to join the inhouse ladder';
}

export function updatePresence(client: Client, inProgress: number, proposed: number): void {
    const state = describeLadder(inProgress, proposed);
    //Discord rate limits presence updates
    if (state === lastPresence) return;
    lastPresence = state;
    client.user?.setPresence({
        status: 'online',
        activities: [{ type: ActivityType.Custom, name: 'status', state }],
    });
}
