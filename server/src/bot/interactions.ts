import {
    MessageFlags,
    type AutocompleteInteraction,
    type ChatInputCommandInteraction,
    type Interaction,
    type Message,
} from 'discord.js';
import { commandMap } from './commands/index.js';
import { findCommandsChannel } from './discord/matchThreads.js';

//Discord drops an interaction that gets no answer within 3 seconds, and then refuses any reply to it
function isExpired(err: unknown): boolean {
    return typeof err === 'object' && err !== null && (err as { code?: unknown }).code === 10062;
}

function logFailure(source: string, err: unknown): void {
    if (isExpired(err)) {
        console.warn(`[${source}] interaction expired before we could respond (slow API or duplicate bot instance)`);
    } else {
        console.error(`[${source}]`, err);
    }
}

async function handleAutocomplete(interaction: AutocompleteInteraction, wrongChannel: boolean): Promise<void> {
    if (wrongChannel) {
        await interaction.respond([]).catch(() => undefined);
        return;
    }
    try {
        await commandMap.get(interaction.commandName)?.autocomplete?.(interaction);
    } catch (err) {
        logFailure('autocomplete', err);
    }
}

async function replyWithError(interaction: ChatInputCommandInteraction, err: Error): Promise<void> {
    const content = `❌ ${err.message}`;
    const reply =
        interaction.deferred || interaction.replied
            ? interaction.editReply(content)
            : interaction.reply({ content, flags: MessageFlags.Ephemeral });
    await reply.catch(() => undefined);
}

async function handleCommand(interaction: ChatInputCommandInteraction): Promise<void> {
    try {
        await commandMap.get(interaction.commandName)?.execute(interaction);
    } catch (err) {
        logFailure('command', err);
        if (!isExpired(err)) await replyWithError(interaction, err as Error);
    }
}

export async function handleInteraction(interaction: Interaction): Promise<void> {
    //Until /setup has created the commands channel, commands work anywhere
    const required = interaction.guild ? findCommandsChannel(interaction.guild)?.id : undefined;
    const wrongChannel = required !== undefined && interaction.channelId !== required;

    if (interaction.isAutocomplete()) {
        await handleAutocomplete(interaction, wrongChannel);
    } else if (interaction.isChatInputCommand()) {
        if (wrongChannel) {
            await interaction
                .reply({ content: `❌ Commands only work in <#${required}>.`, flags: MessageFlags.Ephemeral })
                .catch(() => undefined);
            return;
        }
        await handleCommand(interaction);
    }
}

export async function removeChatFromCommandsChannel(message: Message): Promise<void> {
    if (!message.inGuild() || message.author.id === message.client.user.id) return;
    if (message.channelId !== findCommandsChannel(message.guild)?.id) return;
    await message.delete().catch(() => undefined);
}
