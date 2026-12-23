import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { apiErrorMessage, balanceTeams, getPlayers } from '../api/client';
import { useSelection } from '../store/useSelection';
import { usePrivileged } from '../lib/usePrivileged';
import { Card } from '../components/ui';
import { BalanceControls } from '../components/teamBuilder/BalanceControls';
import { Constraints } from '../components/teamBuilder/Constraints';
import { PlayerPicker } from '../components/teamBuilder/PlayerPicker';
import { EMPTY_PROPOSAL, ProposeMatch } from '../components/teamBuilder/ProposeMatch';
import { RecordResult } from '../components/teamBuilder/RecordResult';
import { DragGhost, TeamBoard } from '../components/teamBuilder/TeamBoard';
import { useDragAssign, type Board } from '../components/teamBuilder/useDragAssign';
import { useSaveMatch } from '../components/teamBuilder/useSaveMatch';

const NO_TEAMS = { a: [], b: [] };

function useAutoBalance(board: Board, setNotice: (notice: string | null) => void) {
  const { selectedIds, sameTeam, oppositeTeam, addExcludeKey } = useSelection();
  const [totalValid, setTotalValid] = useState(0);
  const balance = useMutation({
    mutationFn: (excludeKeys: string[]) =>
      balanceTeams({ playerIds: selectedIds, constraints: { sameTeam, oppositeTeam }, excludeKeys }),
    onSuccess: (res) => {
      const fairest = res.candidates[0];
      if (fairest) {
        board.setAssign({ a: fairest.teamA, b: fairest.teamB });
        addExcludeKey(fairest.key);
      }
      setTotalValid(res.totalValid);
      setNotice(null);
    },
    onError: (err) => setNotice(apiErrorMessage(err)),
  });
  return { balance, totalValid };
}

export default function TeamBuilderPage() {
  const privileged = usePrivileged();
  const { data: players } = useQuery({ queryKey: ['players'], queryFn: getPlayers });
  const byId = useMemo(() => new Map((players ?? []).map((p) => [p.id, p])), [players]);
  const { selectedIds, toggle, excludeKeys, resetExcludeKeys } = useSelection();
  const [notice, setNotice] = useState<string | null>(null);
  const [proposal, setProposal] = useState(EMPTY_PROPOSAL);

  const board = useDragAssign(selectedIds, toggle);
  const { assign, setAssign, bench, drag } = board;
  const { balance, totalValid } = useAutoBalance(board, setNotice);
  const save = useSaveMatch(assign, setNotice, () => {
    setAssign(NO_TEAMS);
    setProposal(EMPTY_PROPOSAL);
    resetExcludeKeys();
  });

  const teamsReady = assign.a.length > 0 && assign.b.length > 0;
  const hasTeams = assign.a.length > 0 || assign.b.length > 0;
  const generate = () => {
    resetExcludeKeys();
    balance.mutate([]);
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <div className="space-y-5">
        {players && <PlayerPicker players={players} />}
        <Constraints byId={byId} />
      </div>
      <div className="space-y-5">
        <BalanceControls
          canBalance={selectedIds.length >= 2}
          isBalancing={balance.isPending}
          hasTeams={hasTeams}
          notice={notice}
          onGenerate={generate}
          onReroll={() => balance.mutate(excludeKeys)}
          onClear={() => setAssign(NO_TEAMS)}
        />
        {(hasTeams || bench.length > 0) && (
          <Card>
            <TeamBoard board={board} byId={byId} totalValid={totalValid} rollsShown={excludeKeys.length} />
            {privileged ? (
              <RecordResult save={save} teamsReady={teamsReady} />
            ) : (
              <ProposeMatch {...{ save, teamsReady, assign, byId, proposal }} onChange={setProposal} />
            )}
          </Card>
        )}
      </div>
      <DragGhost drag={drag} byId={byId} />
    </div>
  );
}
