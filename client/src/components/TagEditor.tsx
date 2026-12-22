import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiErrorMessage, updatePlayerTags } from '../api/client';
import type { Player } from '../api/types';
import { TagPicker } from './TagPicker';

function TagList({ tags }: { tags: string[] }) {
    if (tags.length === 0) return null;
    return (
        <div className="flex flex-wrap items-center gap-1.5">
            {tags.map((t) => (
                <span
                    key={t}
                    className="rounded-full border border-slate-700 bg-slate-800/60 px-2 py-0.5 text-xs text-slate-300"
                >
                    {t}
                </span>
            ))}
        </div>
    );
}

export function TagEditor({
    player,
    allTags = [],
    readOnly = false,
}: {
    player: Player;
    allTags?: string[];
    readOnly?: boolean;
}) {
    const qc = useQueryClient();
    const save = useMutation({
        mutationFn: (tags: string[]) => updatePlayerTags(player.id, tags),
        onSuccess: () => qc.invalidateQueries({ queryKey: ['players'] }),
    });
    const tags = player.tags ?? [];

    if (readOnly) return <TagList tags={tags} />;
    return (
        <TagPicker
            value={tags}
            onChange={save.mutate}
            allTags={allTags}
            disabled={save.isPending}
            error={save.isError ? apiErrorMessage(save.error) : undefined}
        />
    );
}
