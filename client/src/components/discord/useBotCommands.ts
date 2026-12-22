import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiErrorMessage, enqueueBotCommand, getBotCommands } from '../../api/client';
import type { BotCommandRecord } from '../../api/types';
import { ACTION_LABEL } from './actionLabels';

const isActive = (c: BotCommandRecord) => c.status === 'queued' || c.status === 'running';

//The bot changes matches and players on the server, so both are stale once a command finishes
function useRefreshWhenFinished(commands: BotCommandRecord[]) {
    const qc = useQueryClient();
    const active = commands.filter(isActive).length;
    const previous = useRef(0);
    useEffect(() => {
        if (active < previous.current) {
            qc.invalidateQueries({ queryKey: ['matches'] });
            qc.invalidateQueries({ queryKey: ['players'] });
        }
        previous.current = active;
    }, [active, qc]);
}

export function useBotCommands(enabled: boolean) {
    const qc = useQueryClient();
    const [notice, setNotice] = useState<string | null>(null);
    const { data: commands = [] } = useQuery({
        queryKey: ['bot-commands'],
        queryFn: getBotCommands,
        enabled,
        refetchInterval: (q) => ((q.state.data ?? []).some(isActive) ? 2_000 : 10_000),
    });
    useRefreshWhenFinished(commands);

    const enqueue = useMutation({
        mutationFn: enqueueBotCommand,
        onSuccess: (cmd) => {
            setNotice(`Queued ${ACTION_LABEL[cmd.action]} for ${cmd.matchLabel}. The bot picks it up within ~5s.`);
            qc.invalidateQueries({ queryKey: ['bot-commands'] });
        },
        onError: (err) => setNotice(apiErrorMessage(err)),
    });
    return { commands, notice, enqueue };
}
