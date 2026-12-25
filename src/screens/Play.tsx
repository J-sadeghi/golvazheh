import type { CSSProperties } from 'react';
import { Button, Confetti, FlowerClock, Icon, Petals, useI18n } from '../app/ui.tsx';
import { useNow } from '../app/hooks.ts';
import { canSkip, currentCard, hasSkip, isPaused, nextTeamIndex, ranking, teamIndex, timeLeft, totals, type Game } from '../game/game.ts';

export interface PlayProps {
  game: Game;
  onStart: () => void; onCorrect: () => void; onSkip: () => void; onUndo: () => void; onPause: () => void; onResume: () => void;
  onNextTurn: () => void; onNextRound: () => void; onHome: () => void; onAgain: () => void; onNew: () => void;
  onScores: () => void;
}

export function Play(p: PlayProps) {
  switch (p.game.phase) {
    case 'ready': return <Ready {...p} />;
    case 'play': return isPaused(p.game) ? <Paused {...p} /> : <Turn {...p} />;
    case 'turnEnd': return <TurnEnd {...p} />;
    case 'roundEnd': return <RoundEnd {...p} />;
    default: return <Result {...p} />;
  }
}

const HomeButton = ({ onHome }: { onHome: () => void }) => {
  const { t } = useI18n();
  return <button type="button" className="icon-btn corner" onClick={onHome} aria-label={t.home} data-testid="home"><Icon name="home" size={22} /></button>;
};

/** Everyone's points; opens the panel that corrects them. */
function ScoreBar({ game: g, onScores }: PlayProps) {
  const { t, num } = useI18n();
  const sum = totals(g);
  return (
    <button type="button" className="scorebar" onClick={onScores} data-testid="edit-scores">
      <span className="sb-head"><span>{t.scores}</span><span className="sb-edit"><Icon name="edit" size={16} />{t.editScores}</span></span>
      <span className="sb-teams">
        {g.teams.map((team, i) => <span key={i} className={`c-${team.color}`}><small dir="auto">{team.name}</small><b data-testid={`total-${i}`}>{num(sum[i])}</b></span>)}
      </span>
    </button>
  );
}
const EditLink = ({ onScores }: PlayProps) => {
  const { t } = useI18n();
  return <button type="button" className="pill" onClick={onScores} data-testid="edit-scores"><Icon name="edit" size={18} />{t.editScores}</button>;
};

function Ready(p: PlayProps) {
  const { game: g, onStart, onHome } = p;
  const { t, num, fill } = useI18n();
  const team = g.teams[teamIndex(g)];
  return (
    <main className={`screen flood c-${team.color}`} data-testid="ready">
      <HomeButton onHome={onHome} />
      <div className="ready-round">
        <ol className="steps" aria-hidden="true">{t.rounds.map((r, i) => <li key={r} className={i === g.round ? 'on' : ''}><Icon name={`r${i}`} size={i === g.round ? 34 : 20} /></li>)}</ol>
        <span>{fill(t.round, { n: g.round + 1 })}</span>
        <h2>{t.rounds[g.round]}</h2>
        <p>{t.shortRules[g.round]}</p>
      </div>
      <div className="ready-team">
        <Petals />
        <span>{t.turnOf}</span>
        <h1 dir="auto" data-testid="team">{team.name}</h1>
        <small>{num(g.queue.length)} {t.wordsLeft}</small>
      </div>
      <ScoreBar {...p} />
      <Button kind="paper" className="big" onClick={onStart} data-testid="start-turn">{t.readyStart}</Button>
    </main>
  );
}

function Turn({ game: g, onCorrect, onSkip, onUndo, onPause }: PlayProps) {
  const { t, num, fill } = useI18n();
  const left = timeLeft(g, useNow(true));
  const seconds = Math.ceil(left / 1000);
  const team = g.teams[teamIndex(g)];
  const card = currentCard(g);
  const longest = Math.max(...(card?.word ?? '').split(/[ -]/).map((w) => w.replace(/\u200c/g, '').length));
  return (
    <main className={`screen turn c-${team.color}`} data-testid="turn">
      <header className="turn-head">
        <div><b dir="auto">{team.name}</b><span>{t.rounds[g.round]}</span></div>
        <button type="button" className="icon-btn" onClick={onPause} aria-label={t.pause} data-testid="pause"><Icon name="pause" /></button>
      </header>
      <FlowerClock share={left / (g.settings.seconds * 1000)} tone={seconds <= 5 ? 'red' : seconds <= 10 ? 'orange' : ''} long={seconds > 99}>
        <span data-testid="clock">{num(seconds)}</span>
      </FlowerClock>
      <div className="word-card" key={`${card?.id}-${g.turn.lastTap}`} style={{ '--n': Math.max(longest, 4) } as CSSProperties}>
        <span lang={card?.language} dir={card?.language === 'fa' ? 'rtl' : 'ltr'} data-testid="word">{card?.word}</span>
      </div>
      <div className="turn-info">
        <span data-testid="left"><b>{num(g.queue.length)}</b> {t.wordsLeft}</span>
        <button type="button" className="undo" onClick={onUndo} disabled={!g.turn.undo} data-testid="undo"><Icon name="undo" size={18} />{t.undo}</button>
        <span data-testid="score"><b>{num(g.turn.score)}</b> {t.turnScore}</span>
      </div>
      <div className={`answers ${hasSkip(g) ? '' : 'one'}`}>
        <Button kind="green" onClick={onCorrect} data-testid="correct"><Icon name="check" size={28} />{t.correct}</Button>
        {hasSkip(g) && <Button kind="orange" onClick={onSkip} disabled={!canSkip(g)} data-testid="skip">
          <span>{t.skip}{g.skipLimit > 0 && <small>{fill(t.skipsLeft, { n: Math.max(0, g.skipLimit - g.turn.skips) })}</small>}</span>
        </Button>}
      </div>
    </main>
  );
}

function Paused(p: PlayProps) {
  const { game: g, onResume, onHome } = p;
  const { t, num } = useI18n();
  const team = g.teams[teamIndex(g)];
  const seconds = Math.ceil(g.turn.left / 1000);
  return (
    <main className={`screen centered c-${team.color}`} data-testid="paused">
      <HomeButton onHome={onHome} />
      <FlowerClock share={g.turn.left / (g.settings.seconds * 1000)} tone={seconds <= 5 ? 'red' : seconds <= 10 ? 'orange' : ''} long={seconds > 99}>
        <span data-testid="clock">{num(seconds)}</span>
      </FlowerClock>
      <div><h1>{t.paused}</h1><p className="sub" dir="auto">{team.name}</p></div>
      <ScoreBar {...p} />
      <Button className="big" onClick={onResume} data-testid="resume"><Icon name="play" />{t.resume}</Button>
    </main>
  );
}

function TurnEnd(p: PlayProps) {
  const { game: g, onUndo, onNextTurn, onHome } = p;
  const { t, num } = useI18n();
  const team = g.teams[teamIndex(g)];
  const next = g.teams[nextTeamIndex(g)];
  return (
    <main className={`screen centered c-${team.color}`} data-testid="turn-end">
      <HomeButton onHome={onHome} />
      <h1>{t.timeUp}</h1>
      <div className="big-score"><div className="flower"><Petals /><b data-testid="turn-score">{num(g.turn.score)}</b></div><span><bdi>{team.name}</bdi> · {t.guessed}</span></div>
      {g.turn.undo && <button type="button" className="link" onClick={onUndo} data-testid="undo">{t.undoLast}</button>}
      <ScoreBar {...p} />
      <div className={`next-team c-${next.color}`}><span>{t.nextTeam}</span><b dir="auto" data-testid="next-team">{next.name}</b></div>
      <Button className="big" onClick={onNextTurn} data-testid="next-turn">{t.next}</Button>
    </main>
  );
}

function RoundEnd(p: PlayProps) {
  const { game: g, onUndo, onNextRound, onHome } = p;
  const { t, num, fill } = useI18n();
  const sum = totals(g);
  return (
    <main className="screen" data-testid="round-end">
      <HomeButton onHome={onHome} />
      <div className="title-block"><span>{t.rounds[g.round]}</span><h1>{fill(t.roundDone, { n: g.round + 1 })}</h1></div>
      <table className="scores">
        <thead><tr><td /><th scope="col">{t.thisRound}</th><th scope="col">{t.total}</th></tr></thead>
        <tbody>
          {ranking(g).map(({ team }) => (
            <tr key={team} className={`c-${g.teams[team].color}`} data-testid={`row-${team}`}>
              <th scope="row"><i />{g.teams[team].name}</th><td>{num(g.scores[g.round][team])}</td><td><b>{num(sum[team])}</b></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="links">
        <EditLink {...p} />
        {g.turn.undo && <button type="button" className="link" onClick={onUndo} data-testid="undo">{t.undoLast}</button>}
      </div>
      <div className="grow" />
      <div className="next-round">
        <span className="rule-icon"><Icon name={`r${g.round + 1}`} size={28} /></span>
        <div><small>{t.nextUp}</small><b>{t.rounds[g.round + 1]}</b><p>{t.shortRules[g.round + 1]}</p></div>
      </div>
      <Button className="big" onClick={onNextRound} data-testid="next-round">{t.startNextRound}</Button>
    </main>
  );
}

function Result(p: PlayProps) {
  const { game: g, onUndo, onAgain, onNew, onHome } = p;
  const { t, num } = useI18n();
  const rows = ranking(g);
  const winners = rows.filter((r) => r.rank === 1).map((r) => g.teams[r.team]);
  const tie = winners.length > 1;
  return (
    <main className="screen result" data-testid="result">
      <Confetti colors={winners.map((w) => w.color).concat('saffron')} />
      <div className={`winner c-${winners[0].color} ${tie ? 'tie' : ''}`} data-testid="winner">
        <span>{tie ? winners.map((w) => w.name).join(t.and) : t.winner}</span>
        <h1 dir="auto">{tie ? t.tie : winners[0].name}</h1>
        {tie && <p>{winners.length === 2 ? t.tieBetween : t.tieMany}</p>}
      </div>
      <table className="scores">
        <thead><tr><td />{t.rounds.map((r, i) => <th scope="col" key={r} aria-label={r}><Icon name={`r${i}`} size={20} /></th>)}<th scope="col">{t.total}</th></tr></thead>
        <tbody>
          {rows.map(({ team, total, rank }) => (
            <tr key={team} className={`c-${g.teams[team].color}`} data-testid={`row-${team}`}>
              <th scope="row"><i>{num(rank)}</i>{g.teams[team].name}</th>
              {g.scores.map((r, i) => <td key={i}>{num(r[team])}</td>)}
              <td><b>{num(total)}</b></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="links">
        <EditLink {...p} />
        {g.turn.undo && <button type="button" className="link" onClick={onUndo} data-testid="undo">{t.undoLast}</button>}
      </div>
      <div className="grow" />
      <div className="stack">
        <Button className="big" onClick={onAgain} data-testid="again"><Icon name="play" />{t.playAgain}</Button>
        <div className="pair">
          <Button kind="soft" onClick={onNew} data-testid="result-new">{t.newGameShort}</Button>
          <Button kind="soft" onClick={onHome} data-testid="result-home">{t.home}</Button>
        </div>
      </div>
    </main>
  );
}
