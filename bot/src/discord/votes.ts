import {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ComponentType,
    MessageFlags,
    ThreadAutoArchiveDuration,
    type ButtonInteraction,
    type ChatInputCommandInteraction,
    type Message,
    type PublicThreadChannel,
    type SendableChannels,
} from 'discord.js';

const ADMIN_POLL_DURATION_MS = 1 * 60_000;
export const POLL_DURATION_MS = 5 * 60_000;
const POLL_CLEANUP_MS = 10 * 60_000;

export function votesNeededFor(eligibleCount: number): number {
    return Math.floor(eligibleCount / 2) + 1;
}

const activeVotes = new Map<string, { stop: (reason?: string) => void }>();

export function voteKey(matchId: string, sub: string): string {
    return `${matchId}:${sub}`;
}

export function isVoteRunning(key: string): boolean {
    return activeVotes.has(key);
}

export function closeVote(key: string, message: string) {
    activeVotes.get(key)?.stop(`closed:${message}`);
}

export function closeMatchVotes(matchId: string, message: string) {
    for (const key of [...activeVotes.keys()]) {
        if (key.startsWith(`${matchId}:`)) closeVote(key, message);
    }
}

export interface VoteOption {
    id: string;
    label: string;
    emoji: string;
    style: ButtonStyle;
    //Votes this option needs to win; votesNeeded when absent
    needed?: number;
}

interface VoteSettings {
    channel: SendableChannels;
    key: string;
    content: string;
    threadName: string;
    eligible: Set<string>;
    votesNeeded: number;
    options: [VoteOption, VoteOption];
    //The returned text replaces the poll
    onDecided: (optionId: string) => Promise<string>;
    expiredText: string;
    //When this option wins, the thread is renamed to persistThreadName and kept
    keepThreadOptionId?: string;
    persistThreadName?: string;
}

interface Vote {
    settings: VoteSettings;
    poll: Message;
    thread: Promise<PublicThreadChannel | null>;
    needed: [number, number];
    voters: [Set<string>, Set<string>];
}

function voteRow(options: [VoteOption, VoteOption], counts: [number, number], needed: [number, number], disabled = false) {
    return new ActionRowBuilder<ButtonBuilder>().addComponents(
        ...options.map((o, i) =>
            new ButtonBuilder()
                .setCustomId(`vote-${o.id}`)
                .setLabel(`${o.label} (${counts[i]}/${needed[i]})`)
                .setEmoji(o.emoji)
                .setStyle(o.style)
                .setDisabled(disabled),
        ),
    );
}

function currentRow({ settings, voters, needed }: Vote, disabled = false) {
    return voteRow(settings.options, [voters[0].size, voters[1].size], needed, disabled);
}

//Names who has voted but not which way
function votedLine({ settings, voters }: Vote): string {
    const all = [...voters[0], ...voters[1]];
    if (all.length === 0) return '';
    return `\n\n☑️ Voted (${all.length}/${settings.eligible.size}): ${all.map((id) => `<@${id}>`).join(' ')}`;
}

function castVote({ settings, voters }: Vote, side: 0 | 1, userId: string): string {
    const choice = settings.options[side].label;
    const switched = voters[side === 0 ? 1 : 0].delete(userId);
    if (!switched && voters[side].delete(userId)) return '↩️ Your vote was withdrawn.';
    voters[side].add(userId);
    return switched ? `🔄 Switched: to **${choice}**.` : `✔️ Vote recorded: **${choice}**.`;
}

function decidedOption({ settings, voters, needed }: Vote): VoteOption | undefined {
    if (voters[0].size >= needed[0]) return settings.options[0];
    if (voters[1].size >= needed[1]) return settings.options[1];
    return undefined;
}

async function handleClick(vote: Vote, btn: ButtonInteraction): Promise<void> {
    const { eligible, options, content } = vote.settings;
    if (!eligible.has(btn.user.id)) {
        await btn
            .reply({
                content: '❌ Only this lobby\'s linked players can vote on this.',
                flags: MessageFlags.Ephemeral,
            })
            .catch(() => undefined);
        return;
    }
    const receipt = castVote(vote, btn.customId === `vote-${options[0].id}` ? 0 : 1, btn.user.id);
    await btn.update({ content: content + votedLine(vote), components: [currentRow(vote)] }).catch(() => undefined);
    await btn.followUp({ content: receipt, flags: MessageFlags.Ephemeral }).catch(() => undefined);
}

async function outcomeText({ settings, thread }: Vote, reason: string, keepThread: boolean): Promise<string> {
    if (reason.startsWith('closed:')) return `⚙️ ${reason.slice('closed:'.length)}`;
    if (!reason.startsWith('decided:')) return settings.expiredText;
    //Renamed before acting: the action looks the chat thread up by name
    if (keepThread && settings.persistThreadName) {
        await (await thread)?.setName(settings.persistThreadName).catch(() => undefined);
    }
    return settings.onDecided(reason.slice('decided:'.length));
}

async function removeLater(poll: Message, thread: PublicThreadChannel | null): Promise<void> {
    if (thread) {
        await thread.setLocked(true).catch(() => undefined);
        await thread.setArchived(true).catch(() => undefined);
    }
    setTimeout(() => {
        void thread?.delete().catch(() => undefined);
        void poll.delete().catch(() => undefined);
    }, POLL_CLEANUP_MS);
}

async function finishVote(vote: Vote, reason: string): Promise<void> {
    const { settings, poll, thread } = vote;
    activeVotes.delete(settings.key);
    const components = [currentRow(vote, true)];
    let keepThread = settings.keepThreadOptionId !== undefined && reason === `decided:${settings.keepThreadOptionId}`;
    try {
        await poll.edit({ content: await outcomeText(vote, reason, keepThread), components });
    } catch (err) {
        console.error('[match vote]', err);
        keepThread = false;
        await poll
            .edit({ content: `❌ The vote ended but the follow-up failed: ${(err as Error).message}`, components })
            .catch(() => undefined);
    }
    await removeLater(poll, keepThread ? null : await thread);
}

export async function runVote(settings: VoteSettings): Promise<void> {
    const { channel, key, content, threadName, votesNeeded, options } = settings;
    const needed: [number, number] = [options[0].needed ?? votesNeeded, options[1].needed ?? votesNeeded];

    const poll = await channel.send({ content, components: [voteRow(options, [0, 0], needed)] });
    const collector = poll.createMessageComponentCollector({
        componentType: ComponentType.Button,
        time: POLL_DURATION_MS,
    });
    activeVotes.set(key, collector);
    const thread = poll
        .startThread({ name: threadName, autoArchiveDuration: ThreadAutoArchiveDuration.OneHour })
        .catch(() => null);

    //Listening before the thread exists: an admin can close the vote, and players can click, straight away
    const vote: Vote = { settings, poll, thread, needed, voters: [new Set(), new Set()] };
    collector.on('collect', async (btn) => {
        await handleClick(vote, btn);
        const winner = decidedOption(vote);
        if (winner) collector.stop(`decided:${winner.id}`);
    });
    collector.on('end', (_collected, reason) => finishVote(vote, reason));
    await thread;
}

export async function pickWinnerEphemeral(
    interaction: ChatInputCommandInteraction,
    label: string,
): Promise<'A' | 'B' | null> {
    const picker = await interaction.editReply({
        content: `⚠️ Couldn't find the result for **${label}** in Riot match history. Who won?`,
        components: [
            new ActionRowBuilder<ButtonBuilder>().addComponents(
                new ButtonBuilder().setCustomId('pick-A').setLabel('Team A won').setEmoji('🏆').setStyle(ButtonStyle.Primary),
                new ButtonBuilder().setCustomId('pick-B').setLabel('Team B won').setEmoji('🏆').setStyle(ButtonStyle.Secondary),
            ),
        ],
    });
    try {
        const btn = await picker.awaitMessageComponent({
            componentType: ComponentType.Button,
            time: ADMIN_POLL_DURATION_MS,
        });
        await btn.deferUpdate();
        return btn.customId === 'pick-A' ? 'A' : 'B';
    } catch {
        await interaction
            .editReply({ content: '⏰ No winner picked, confirm cancelled.', components: [] })
            .catch(() => undefined);
        return null;
    }
}
