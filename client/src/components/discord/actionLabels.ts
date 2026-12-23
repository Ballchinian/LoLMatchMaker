import type { BotCommandRecord } from '../../api/types';

export type BotAction = BotCommandRecord['action'];

export const ACTION_LABEL: Record<BotAction, string> = {
    setup: 'Setup (start game)',
    split: 'Split to teams',
    join: 'Join Game Comms',
    cancel: 'Cancel (back to proposed)',
    confirm: 'Confirm winner',
    delete: 'Delete match',
    cleanup: 'Return players to Lobby',
    syncroles: 'Update rank roles',
};
