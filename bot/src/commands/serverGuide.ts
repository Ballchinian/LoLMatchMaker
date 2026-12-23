import { config } from '../config.js';

function serverBaseUrl(): string {
    try {
        return new URL(config.WEBSITE_URL).origin;
    } catch {
        return config.WEBSITE_URL.replace(/\/+$/, '');
    }
}

export function joinLink(serverKey: string): string {
    return `${serverBaseUrl()}/s/${serverKey}`;
}

function signupPost(commandsChannelId: string, serverKey: string): string {
    return (
        `## LoL Match Maker\n` +
        `**Open this server's site:** ${joinLink(serverKey)}\n` +
        `That scopes the website to THIS server. ` +
        `(Manual entry key: \`${serverKey}\`)\n\n` +
        `**How to sign up**\n` +
        `1. Go to <#${commandsChannelId}> and run \`/link player:<your name>\`.\n` +
        `2. That unlocks the server and gives you a rank role synced from the website.\n` +
        `3. Linked the wrong account? \`/unlink\`, then /link again.`
    );
}

const LIFECYCLE_POST =
    `**How a match lives** (proposed → in progress → completed)\n` +
    `1. **Propose**: build the teams on the website and submit the match (non-admins: one open proposal at a time; you can delete your own with \`/match delete\`).\n` +
    `2. **Start**: \`/match setup\` every linked player in the lobby must approve. Channels are created, teams are moved in, and a match chat thread opens for as long as the game runs (max ~2 hours).\n` +
    `3. **Play**: \`/match join\` / \`/match split\` move everyone between Game Comms and team channels. Players can only be in one active game at a time.\n` +
    `4. **Finish**: \`/match confirm\` the bot auto detects the winner from Riot match history when it can; otherwise an admin decides or the lobby votes. MMR is applied and the match is final (admins can do the same from the website).\n` +
    `5. Changed plans? \`/match cancel\` returns an active game to proposed; \`/match delete\` removes it (in progress deletion needs an admin or a unanimous vote).`;

function commandsPost(commandsChannelId: string): string {
    return (
        `**Bot commands** (only work in <#${commandsChannelId}>)\n` +
        `\`/match setup\` : start a proposed match (channels + teams moved in)\n` +
        `\`/match split\` : re send everyone to their team channels\n` +
        `\`/match join\` : pull everyone into the shared Game Comms channel\n` +
        `\`/match confirm\` : record the winner and apply MMR. Leave \`winner\` empty and the bot auto detects it from Riot match history\n` +
        `\`/match cancel\` : stop an active game, back to proposed\n` +
        `\`/match delete\` : delete a proposal (or void an active game)\n` +
        `\`/update\` : change your champion pool answer, this affects your MMR\n\n` +
        `Not an admin? Match commands open a lobby vote: a majority of the game's linked players decides (starting or voiding a game needs everyone).`
    );
}

//Discord caps a message at 2000 characters, so the guide is several posts
export function guidePosts(commandsChannelId: string, serverKey: string): string[] {
    return [signupPost(commandsChannelId, serverKey), LIFECYCLE_POST, commandsPost(commandsChannelId)];
}
