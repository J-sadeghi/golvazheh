import { useState } from 'react';
import { Button, Choice, Icon, Sheet, useI18n } from '../app/ui.tsx';
import { totals, type Game } from '../game/game.ts';

/** Corrects points that were counted wrong, for every round played so far. */
export function Scores({ game: g, onAdjust, onClose }: { game: Game; onAdjust: (round: number, team: number, delta: number) => void; onClose: () => void }) {
  const { t, num, fill } = useI18n();
  const [round, setRound] = useState(g.round);
  const sum = totals(g);
  return (
    <Sheet title={t.editScores} text={t.editHelp} onClose={onClose} id="scores">
      {g.round > 0 && (
        <Choice id="score-round" label={t.editScores} value={round} onChange={setRound}
          options={t.rounds.slice(0, g.round + 1).map((_, i) => ({ value: i, label: fill(t.round, { n: i + 1 }) }))} />
      )}
      <ul className="adjust">
        {g.teams.map((team, i) => (
          <li key={i} className={`c-${team.color}`}>
            <span className="adjust-name"><b dir="auto">{team.name}</b>{g.round > 0 && <small>{t.total}: {num(sum[i])}</small>}</span>
            <button type="button" className="step" onClick={() => onAdjust(round, i, -1)} disabled={g.scores[round][i] === 0}
              aria-label={`${t.takePoint}: ${team.name}`} data-testid={`minus-${i}`}><Icon name="minus" /></button>
            <output aria-live="polite" data-testid={`points-${i}`}>{num(g.scores[round][i])}</output>
            <button type="button" className="step" onClick={() => onAdjust(round, i, 1)}
              aria-label={`${t.addPoint}: ${team.name}`} data-testid={`plus-${i}`}><Icon name="plus" /></button>
          </li>
        ))}
      </ul>
      <Button className="big" onClick={onClose} data-testid="scores-done">{t.done}</Button>
    </Sheet>
  );
}
