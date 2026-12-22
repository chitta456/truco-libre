import { useEffect, useRef, useState } from 'react';
import { TEST_BUILD } from './account/config';
import { getBoot } from './app/boot';
import { useBackButton } from './app/useBackButton';
import { useCoach } from './app/useCoach';
import { useComputer } from './app/useComputer';
import { useLesson } from './app/useLesson';
import { useAutosave, useMatch } from './app/useMatch';
import { useNet } from './app/useNet';
import { usePlay } from './app/usePlay';
import { useAccount } from './app/useAccount';
import { useFriends } from './app/useFriends';
import { useUpdate } from './app/useUpdate';
import { useNovedades } from './app/useNovedades';
import { useWebUpdate } from './app/useWebUpdate';
import { useRewards, type FactsSink } from './app/useRewards';
import { useReactions } from './app/useReactions';
import { useError, useSettings } from './app/useSettings';
import { FEEDBACK_URL, flushReports } from './feedback';
import { MANTEL_VARS, mantelVars, type MantelLook } from './looks';
import { HOST } from './net/protocol';
import { findItem } from './shop';
import { CardStyleContext, DorsoContext } from './ui/CardView';
import type { CardStyle } from './ui/prefs';
import { lookOf } from './ui/Shop';
import { GameMenu } from './ui/GameMenu';
import { FeedbackModal } from './ui/FeedbackModal';
import { CoachTip, GameView, configLabel } from './ui/GameView';
import { Home } from './ui/Home';
import { LessonView } from './ui/Lesson';
import { Lobby } from './ui/Lobby';
import { Toasts } from './ui/Rewards';
import { LogModal } from './ui/LogModal';
import { Rules } from './ui/Rules';
import { SettingsPanel } from './ui/SettingsPanel';
import { TeamView, teamConfigLabel } from './ui/TeamView';
import { TopBar } from './ui/TopBar';
import { UpdateBanner, UpdateNotice } from './ui/UpdateNotice';
import { NovedadesModal } from './ui/Novedades';
import { ChallengeModal } from './ui/Friends';
import { ReactSheet, type WatchProps } from './ui/Reactions';

/**
 * La app: arma las piezas (app/) y elige qué pantalla mostrar. La partida y la sala viven en useMatch; la red en
 * useNet; jugar y deshacer en usePlay; la compu en useComputer; los consejos en useCoach.
 */
export function App() {
  const boot = getBoot();
  const { sound, setSound, prefs, setPrefs, inventory, setInventory } = useSettings();
  const look = lookOf(prefs, inventory);
  useEffect(() => {
    const html = document.documentElement;
    html.dataset.mantel = look.mantel;
    // Los manteles de temporada traen sus colores como datos (looks.ts); los dibujados, en styles/shop.css.
    for (const k of MANTEL_VARS) html.style.removeProperty(k);
    const data = findItem('mantel', look.mantel)?.look as MantelLook | undefined;
    if (data) for (const [k, v] of Object.entries(mantelVars(data))) html.style.setProperty(k, v);
  }, [look.mantel]);
  // Solo en la de prueba (ver prefs.liviano).
  const liviano = TEST_BUILD && !!prefs.liviano;
  useEffect(() => {
    document.documentElement.classList.toggle('liviano', liviano);
  }, [liviano]);
  const [error, setError] = useError();
  const [showRules, setShowRules] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);

  const m = useMatch(boot);
  const update = useUpdate();
  const novedades = useNovedades(boot.novedades);
  const netApi = useNet(m, boot, setError, () => update.force('red'));
  const play = usePlay(m, netApi, setError);
  const thinking = useComputer(m, play.dispatch, play.dispatchTeam, setError);
  const { coachTurn, advice } = useCoach(m.game, m.net, prefs.tips);
  const { lesson, openLesson, closeLesson } = useLesson(startGuided);
  useAutosave(m, netApi.lobbyInfo);
  const reactions = useReactions(m, netApi, lesson !== null);
  const factsSink: FactsSink = useRef(null);
  const rewards = useRewards(m.game, m.team, m.me, m.mySeat, !!m.net, lesson !== null || m.watching, setInventory, factsSink);
  const account = useAccount(
    inventory,
    setInventory,
    rewards.progressRef,
    rewards.replaceProgress,
    factsSink,
    () => update.ref.current.api,
    () => update.block('api'),
  );
  const friends = useFriends({
    signedIn: !!account.account,
    name: prefs.name,
    m,
    netApi,
    canGoOnline: () => !update.block('red'),
    setError,
    link: boot.friend,
  });
  // Reportes que quedaron sin mandar (sin internet): al abrir y cuando vuelve la conexión.
  useEffect(() => {
    const flush = () => void flushReports();
    flush();
    window.addEventListener('online', flush);
    return () => window.removeEventListener('online', flush);
  }, []);
  // Botón "atrás" de Android: en la sala pregunta si salir; en la partida abre el menú (de ahí se sale).
  useBackButton(() => {
    if (netApi.lobby) {
      if (netApi.invite) netApi.setInvite(null);
      else if (confirm('¿Salir de la sala?')) netApi.leave();
      return true;
    }
    if (m.game || m.team) {
      setShowMenu(true);
      return true;
    }
    return false;
  });

  const { game, team, net, ready, me, mySeat } = m;
  const { lobby, disconnected, invite, leave } = netApi;

  /** Partida guiada: contra la compu calculadora, truco normal a 15 sin flor, con los consejos prendidos. */
  function startGuided() {
    setPrefs((p) => ({ ...p, tips: true }));
    play.start({
      mode: 'normal',
      flor: false,
      playerNames: [prefs.name.trim() || 'Jugador 1', 'Computadora'],
      ai: { player: 1, style: 'calculadora' },
      budget: null,
      persistentDeck: false,
      target: 15,
      exact: false,
      guided: true,
    });
  }

  const toggleMute = () => setSound({ ...sound, muted: !sound.muted });
  const inGame = ((!!game || !!team) && !lobby) || lesson !== null;
  // La web se pone al día sola si se publicó otra versión, solo en el inicio sin nada a medio hacer: sin partida, sala
  // (tampoco la de un link de invitación), lección, reto en pantalla, pedido de amigos en curso, login ni link de amigo.
  const signing = account.status === 'signing' || account.status === 'syncing';
  useWebUpdate(!game && !team && !net && !lobby && lesson === null && !friends.incoming && !friends.busy && !friends.link && !signing);
  const current = team ?? game;
  /** En red: quiénes miran (y si vos solo mirás). */
  const watch: WatchProps | undefined = net
    ? { names: netApi.watchers, self: m.watching, onLeave: () => leave() }
    : undefined;

  return (
    <CardStyleContext.Provider value={look.mazo as CardStyle}>
      <DorsoContext.Provider value={look.dorso}>
      <div className={`app ${inGame ? 'in-game' : ''}`}>
        {!inGame && <TopBar muted={sound.muted} onMute={toggleMute} onSettings={() => setShowSettings(true)} />}
        {!inGame && !lobby && update.banner && <UpdateBanner banner={update.banner} onLater={update.later} />}

        {error && (
          <div className="error" role="alert" onClick={() => setError(null)}>
            {error}
          </div>
        )}

        {disconnected && (
          <div className="net-banner" role="status">
            {disconnected}
            {!lobby && netApi.hint && <small>{netApi.hint}</small>}
          </div>
        )}

        {lobby ? (
          <Lobby
            view={lobby}
            hint={netApi.hint}
            defaultName={prefs.name.trim() || 'Jugador 2'}
            onJoin={(name) => invite && !update.block('red') && netApi.joinRoom(invite, name)}
            onCancel={() => (invite ? netApi.setInvite(null) : leave())}
            onStart={netApi.startNetTeam}
            onSwap={netApi.swapTeam}
            onWatchAllowed={net?.role === 'host' || net?.role === 'teamHost' ? netApi.setWatchAllowed : undefined}
            retoAccepted={friends.accepted}
          />
        ) : team ? (
          <TeamView
            s={team}
            me={mySeat}
            dispatch={play.dispatchTeam}
            isHuman={(q) => !m.watching && team.config.ai[q] === null}
            prefs={prefs}
            onPrefs={setPrefs}
            onMenu={() => setShowMenu(true)}
            ready={net ? ready : null}
            react={reactions.props}
            watch={watch}
            onRematch={() => (net ? play.dispatchTeam(mySeat, { type: 'nextHand' }) : play.startTeam(team.config))}
            onSetup={() => (net ? leave() : m.commitTeam(null))}
          />
        ) : game ? (
          <GameView
            s={game}
            dispatch={play.dispatch}
            isHuman={m.isHuman}
            thinking={thinking}
            prefs={prefs}
            onPrefs={setPrefs}
            me={me}
            ready={net ? ready : null}
            onMenu={() => setShowMenu(true)}
            onUndo={!net && game.config.guided ? play.undo : null}
            canUndo={m.history.length > 0}
            onRematch={() => (net ? play.dispatch(me ?? HOST, { type: 'nextHand' }) : play.start(game.config))}
            onSetup={() => (net ? leave() : m.commit(null))}
            coach={coachTurn ? <CoachTip advice={advice} onOff={() => setPrefs({ ...prefs, tips: false })} /> : undefined}
            hint={coachTurn ? (advice?.action ?? null) : null}
            react={reactions.props}
            watch={watch}
          />
        ) : lesson ? (
          <LessonView key={lesson} id={lesson} prefs={prefs} onPrefs={setPrefs} onNext={openLesson} onExit={closeLesson} />
        ) : (
          <Home
            lastConfig={m.lastConfig}
            lastTeam={m.lastTeam}
            prefs={prefs}
            onPrefs={setPrefs}
            inventory={inventory}
            onBuy={account.purchase}
            account={account}
            progress={rewards.progress}
            onStart={play.start}
            onStartTeam={play.startTeam}
            onHost={(c) => update.block('red') || netApi.hostRoom(c)}
            onHostTeam={(c) => update.block('red') || netApi.hostTeamRoom(c)}
            onJoin={(code, name) => update.block('red') || netApi.joinRoom(code, name)}
            onWatch={(code, name) => update.block('red') || netApi.watchRoom(code, name)}
            onRules={() => setShowRules(true)}
            onLesson={openLesson}
            friends={friends}
            parked={m.parked}
            onResume={m.resume}
            onNovedades={novedades.open}
          />
        )}
        {!inGame && !lobby && friends.incoming && !update.notice && (
          <ChallengeModal
            c={friends.incoming}
            onAccept={() => void friends.accept(friends.incoming!)}
            onReject={() => friends.reject(friends.incoming!)}
            onLater={() => friends.later(friends.incoming!)}
          />
        )}

        {reactions.open && (
          <ReactSheet
            onPick={reactions.send}
            onClose={reactions.close}
            muted={reactions.muted}
            onMute={reactions.setMuted}
            rivals={reactions.rivals}
            emojiOnly={reactions.watching}
          />
        )}
        {showMenu && current && (
          <GameMenu
            title={team ? teamConfigLabel(team.config) : configLabel(game!.config)}
            subtitle={`Mano ${current.hand.number}${net?.code ? ` · Sala ${net.code}` : ''}`}
            muted={sound.muted}
            net={!!net}
            watching={m.watching}
            onSound={toggleMute}
            onLog={() => setShowLog(true)}
            onSettings={() => setShowSettings(true)}
            onRules={() => setShowRules(true)}
            onLeave={play.newGame}
            onFeedback={FEEDBACK_URL ? () => setShowFeedback(true) : null}
            progress={!m.watching && (team || me !== null) ? rewards.progress : null}
            onClose={() => setShowMenu(false)}
          />
        )}
        <Toasts toasts={rewards.toasts} />
        {showRules && <Rules onClose={() => setShowRules(false)} />}
        {showSettings && (
          <SettingsPanel
            value={sound}
            onChange={setSound}
            prefs={prefs}
            onPrefs={setPrefs}
            inventory={inventory}
            onClose={() => setShowSettings(false)}
          />
        )}
        {showLog && current && <LogModal log={current.log} onClose={() => setShowLog(false)} />}
        {showFeedback && (
          <FeedbackModal
            extra={
              current
                ? {
                    modo: team ? teamConfigLabel(team.config) : configLabel(game!.config),
                    mano: `${current.hand.number} (${current.hand.phase})`,
                    puntos: team
                      ? `Nosotros ${team.scores[0]} · Ellos ${team.scores[1]}`
                      : `${game!.config.playerNames[0]} ${game!.scores[0]} · ${game!.config.playerNames[1]} ${game!.scores[1]}`,
                    red: net ? `sí (${net.role}${net.code ? `, sala ${net.code}` : ''})` : 'no',
                    'últimas jugadas': current.log.slice(-8).join(' | '),
                  }
                : {}
            }
            onClose={() => setShowFeedback(false)}
          />
        )}
        {/* Solo en el inicio, y después del cartel de actualizar y de un reto que llega. */}
        {novedades.shown && !inGame && !lobby && !update.notice && !friends.incoming && !friends.link && (
          <NovedadesModal list={novedades.shown} onClose={novedades.close} />
        )}
        {update.notice && <UpdateNotice why={update.notice} onClose={update.close} />}
      </div>
      </DorsoContext.Provider>
    </CardStyleContext.Provider>
  );
}
