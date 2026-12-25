import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Flag,
  ImagePlus,
  Loader2,
  Play,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import {
  conductMatchToss,
  fetchAdminTeams,
  fetchBlockedModeration,
  simulateBall,
  updateMatchStatus,
  uploadPlayerImageFile,
  uploadTeamLogoFile,
} from '../api/client.ts';
import type { BlockedChatItem, MatchStatus, TeamInfo, TeamWithPlayers, TossEvent } from '../types/match.ts';
import { Avatar } from './Avatar.tsx';
import styles from './Panel.module.css';

interface AdminPanelProps {
  matchId: string;
  currentStatus: MatchStatus;
  teamA?: TeamInfo;
  teamB?: TeamInfo;
  token: string;
  onChanged: () => void;
  onTossConducted?: (toss: TossEvent) => void;
}

export function AdminPanel({
  matchId,
  currentStatus,
  teamA,
  teamB,
  token,
  onChanged,
  onTossConducted,
}: AdminPanelProps) {
  const [teams, setTeams] = useState<TeamWithPlayers[]>([]);
  const [blocked, setBlocked] = useState<BlockedChatItem[]>([]);
  const [status, setStatus] = useState<MatchStatus>(currentStatus);
  const [selectedPlayerId, setSelectedPlayerId] = useState<number>(0);
  const [file, setFile] = useState<File | null>(null);
  const [selectedTeamId, setSelectedTeamId] = useState<number>(0);
  const [flagFile, setFlagFile] = useState<File | null>(null);
  const [uploadingFlag, setUploadingFlag] = useState(false);
  const [uploadingPlayer, setUploadingPlayer] = useState(false);
  const [savingStatus, setSavingStatus] = useState(false);
  const [statusSaved, setStatusSaved] = useState(false);
  const [tossing, setTossing] = useState(false);
  const [tossWinnerId, setTossWinnerId] = useState<string>('random');
  const [tossDecision, setTossDecision] = useState<'random' | 'bat' | 'bowl'>('random');
  const [tossStartLive, setTossStartLive] = useState(true);

  useEffect(() => {
    setStatus(currentStatus);
  }, [currentStatus]);
  const [simulating, setSimulating] = useState(false);
  const savedTimerRef = useRef<number | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

  const loadData = useCallback(async () => {
    try {
      const [tRes, bRes] = await Promise.all([
        fetchAdminTeams(token),
        fetchBlockedModeration(token, matchId),
      ]);
      setTeams(tRes.teams);
      setBlocked(bRes.messages);
      const firstTeam = tRes.teams[0];
      if (firstTeam && selectedTeamId === 0) {
        setSelectedTeamId(firstTeam.id);
      }
      const firstPlayer = firstTeam?.players[0];
      if (firstPlayer && selectedPlayerId === 0) {
        setSelectedPlayerId(firstPlayer.id);
      }
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'Failed to load admin data' });
    }
  }, [matchId, selectedPlayerId, selectedTeamId, token]);

  useEffect(() => {
    setStatus(currentStatus);
  }, [currentStatus, matchId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleSimulate() {
    if (simulating) return;
    setSimulating(true);
    setNotice(null);
    try {
      await simulateBall(matchId, token, 1);
      setNotice({ kind: 'ok', text: 'Simulated next delivery.' });
      onChanged();
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'Simulate failed' });
    } finally {
      setSimulating(false);
    }
  }

  async function handleStatusSave() {
    if (savingStatus) return;
    setSavingStatus(true);
    setStatusSaved(false);
    setNotice(null);
    try {
      await updateMatchStatus(matchId, status, token);
      setStatusSaved(true);
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
      savedTimerRef.current = window.setTimeout(() => {
        setStatusSaved(false);
      }, 2200);
      setNotice({
        kind: 'ok',
        text:
          status === 'live'
            ? 'Match is now LIVE — automatic ball-by-ball simulation has started!'
            : status === 'upcoming'
              ? 'Match reset to UPCOMING (0/0, fresh match ready for toss).'
              : `Match status updated to "${status}".`,
      });
      onChanged();
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'Update failed' });
    } finally {
      setSavingStatus(false);
    }
  }

  const isMatchInProgress = currentStatus === 'live' || currentStatus === 'innings_break';

  async function handleConductToss() {
    if (isMatchInProgress) return;
    setTossing(true);
    setNotice(null);
    try {
      const payload: { winnerTeamId?: number; decision?: 'bat' | 'bowl'; startLive?: boolean } = {
        startLive: tossStartLive,
      };
      if (tossWinnerId !== 'random') payload.winnerTeamId = Number(tossWinnerId);
      if (tossDecision !== 'random') payload.decision = tossDecision;

      const res = await conductMatchToss(matchId, payload, token);
      onTossConducted?.(res.toss);
      setStatus(res.match.status);
      setNotice({
        kind: 'ok',
        text: `${res.toss.winner.name} won the toss and elected to ${res.toss.decision.toUpperCase()} first! (${res.toss.battingFirst.code} batting 1st).`,
      });
      onChanged();
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'Toss failed' });
    } finally {
      setTossing(false);
    }
  }

  async function handleFlagUpload(e: FormEvent) {
    e.preventDefault();
    if (!flagFile || !selectedTeamId) return;
    setUploadingFlag(true);
    setNotice(null);
    try {
      await uploadTeamLogoFile(selectedTeamId, flagFile, token);
      setFlagFile(null);
      setNotice({ kind: 'ok', text: 'Country flag uploaded to Cloudinary.' });
      await loadData();
      onChanged();
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'Flag upload failed' });
    } finally {
      setUploadingFlag(false);
    }
  }

  async function handleUpload(e: FormEvent) {
    e.preventDefault();
    if (!file || !selectedPlayerId) return;
    setUploadingPlayer(true);
    setNotice(null);
    try {
      await uploadPlayerImageFile(selectedPlayerId, file, token);
      setFile(null);
      setNotice({ kind: 'ok', text: 'Player photo uploaded to Cloudinary.' });
      await loadData();
      onChanged();
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'Upload failed' });
    } finally {
      setUploadingPlayer(false);
    }
  }

  const allPlayers = teams.flatMap((t) =>
    t.players.map((p) => ({ ...p, teamCode: t.code, teamId: t.id }))
  );

  const activeTeamForPlayers =
    teams.find((t) => t.id === selectedTeamId) ?? teams[0] ?? null;

  const visiblePlayers = activeTeamForPlayers
    ? activeTeamForPlayers.players.map((p) => ({
        ...p,
        teamCode: activeTeamForPlayers.code,
        teamId: activeTeamForPlayers.id,
      }))
    : allPlayers;

  function handleSelectCountry(teamId: number) {
    setSelectedTeamId(teamId);
    const team = teams.find((t) => t.id === teamId);
    const first = team?.players[0];
    if (first) {
      setSelectedPlayerId(first.id);
    }
  }

  return (
    <div className={styles.stack}>
      <section className={styles.card} aria-label="Match controls">
        <div className={styles.cardHeader}>
          <h3 className={styles.cardTitle}>
            <SlidersHorizontal size={17} color="var(--primary)" aria-hidden="true" />
            Admin Match Controls
          </h3>
        </div>
        <div className={styles.row}>
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={() => void handleSimulate()}
            disabled={simulating}
          >
            {simulating ? (
              <Loader2 size={14} className={styles.spinIcon} aria-hidden="true" />
            ) : (
              <Play size={14} aria-hidden="true" />
            )}
            {simulating ? 'Sending…' : 'Emit Next Ball'}
          </button>
          <select
            className={styles.select}
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as MatchStatus);
              setStatusSaved(false);
            }}
            aria-label="Match status"
            disabled={savingStatus}
          >
            <option value="upcoming">upcoming</option>
            <option value="live">live</option>
            <option value="innings_break">innings_break</option>
            <option value="completed">completed</option>
          </select>
          <button
            type="button"
            className={`${styles.secondaryBtn} ${statusSaved ? styles.btnSaved : ''}`}
            onClick={() => void handleStatusSave()}
            disabled={savingStatus}
            aria-busy={savingStatus}
          >
            {savingStatus ? (
              <>
                <Loader2 size={14} className={styles.spinIcon} aria-hidden="true" />
                Saving…
              </>
            ) : statusSaved ? (
              <>
                <CheckCircle2 size={14} aria-hidden="true" />
                Saved
              </>
            ) : (
              'Save Status'
            )}
          </button>
        </div>

        {notice && (
          <div className={notice.kind === 'ok' ? styles.noticeOk : styles.noticeError} role="status">
            {notice.kind === 'ok' ? (
              <CheckCircle2 size={15} aria-hidden="true" />
            ) : (
              <AlertCircle size={15} aria-hidden="true" />
            )}
            <span>{notice.text}</span>
          </div>
        )}
      </section>

      <section className={`${styles.card} ${styles.tossCard}`} aria-label="Official match coin toss">
        <svg
          className={styles.tossCoinBg}
          viewBox="0 0 180 180"
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <radialGradient id="kbCoinGrad" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="52%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b45309" />
            </radialGradient>
          </defs>
          <circle cx="90" cy="90" r="82" fill="url(#kbCoinGrad)" />
          <circle cx="90" cy="90" r="72" fill="none" stroke="#fef3c7" strokeWidth="3" strokeDasharray="6 5" />
          <circle cx="90" cy="90" r="56" fill="none" stroke="#78350f" strokeWidth="2.5" opacity="0.55" />
          <path d="M52 128 L128 52" stroke="#78350f" strokeWidth="4" strokeLinecap="round" opacity="0.45" />
          <path d="M52 52 L128 128" stroke="#78350f" strokeWidth="4" strokeLinecap="round" opacity="0.45" />
          <text
            x="90"
            y="98"
            textAnchor="middle"
            fontSize="26"
            fontWeight="900"
            letterSpacing="4"
            fill="#451a03"
            opacity="0.7"
          >
            TOSS
          </text>
        </svg>

        <div className={styles.tossInner}>
          <div className={styles.cardHeader}>
            <h3 className={styles.cardTitle}>
              <Play size={16} color="#d97706" aria-hidden="true" />
              Official Coin Toss Ceremony
            </h3>
            <span className={styles.tossBadge}>3D Live Toss</span>
          </div>
          <p className={styles.sub}>
            Flip the 3D coin to decide who bats or bowls first. Resets the match cleanly from 0.0 and broadcasts the ceremony live to every viewer.
          </p>

          <div className={styles.tossGrid}>
            <select
              className={styles.tossSelect}
              value={tossWinnerId}
              onChange={(e) => setTossWinnerId(e.target.value)}
              aria-label="Toss winner"
              disabled={tossing || isMatchInProgress}
            >
              <option value="random">Fair Coin Flip (Random)</option>
              {teamA && <option value={String(teamA.id)}>{teamA.name} wins</option>}
              {teamB && <option value={String(teamB.id)}>{teamB.name} wins</option>}
            </select>

            <select
              className={styles.tossSelect}
              value={tossDecision}
              onChange={(e) => setTossDecision(e.target.value as 'random' | 'bat' | 'bowl')}
              aria-label="Toss decision"
              disabled={tossing || isMatchInProgress}
            >
              <option value="random">Random Bat / Bowl</option>
              <option value="bat">Elect to Bat First</option>
              <option value="bowl">Elect to Bowl First</option>
            </select>
          </div>

          <div className={styles.tossFooterRow}>
            <label className={styles.tossCheckbox}>
              <input
                type="checkbox"
                checked={tossStartLive}
                onChange={(e) => setTossStartLive(e.target.checked)}
                disabled={tossing || isMatchInProgress}
              />
              {isMatchInProgress ? 'Locked during live match — set upcoming to toss' : 'Start Live after toss'}
            </label>

            <button
              type="button"
              className={styles.tossBtn}
              onClick={() => void handleConductToss()}
              disabled={tossing || isMatchInProgress}
              aria-busy={tossing}
              title={isMatchInProgress ? 'Set status to upcoming first to conduct a new toss' : 'Flip Coin & Toss'}
            >
              {tossing ? (
                <>
                  <Loader2 size={14} className={styles.spinIcon} aria-hidden="true" />
                  Flipping Coin…
                </>
              ) : (
                'Flip Coin & Toss'
              )}
            </button>
          </div>
        </div>
      </section>

      <section className={styles.card} aria-label="Country flags and team logos">
        <div className={styles.cardHeader}>
          <h3 className={styles.cardTitle}>
            <Flag size={17} color="var(--secondary)" aria-hidden="true" />
            Country Flags &amp; Team Logos (Cloudinary)
          </h3>
          <span className={styles.muted}>{teams.length} TEAMS</span>
        </div>
        <p className={styles.sub}>
          Uploaded flags automatically appear across All Matches, Scoreboard, Match Switcher, and Squads.
        </p>

        <form className={styles.row} onSubmit={(e) => void handleFlagUpload(e)}>
          <select
            className={styles.select}
            value={selectedTeamId}
            onChange={(e) => setSelectedTeamId(Number(e.target.value))}
            aria-label="Select country team"
          >
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                [{t.code}] {t.name}
              </option>
            ))}
          </select>
          <input
            type="file"
            className={styles.fileInput}
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => setFlagFile(e.target.files?.[0] ?? null)}
            aria-label="Upload country flag image"
          />
          <button type="submit" className={styles.primaryBtn} disabled={!flagFile || uploadingFlag}>
            {uploadingFlag ? 'Uploading…' : 'Upload Flag'}
          </button>
        </form>

        <div className={styles.teamGrid}>
          {teams.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`${styles.playerCard} ${activeTeamForPlayers?.id === t.id ? styles.playerCardActive : ''}`}
              onClick={() => handleSelectCountry(t.id)}
              aria-pressed={activeTeamForPlayers?.id === t.id}
            >
              <Avatar name={t.code} imageUrl={t.logoUrl} size={34} tone="secondary" />
              <div>
                <div style={{ fontWeight: 700 }}>{t.name}</div>
                <div className={styles.muted}>
                  {t.code} · {t.logoUrl ? 'Flag uploaded' : 'No flag yet'}
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      <section className={styles.card} aria-label="Cloudinary player image uploads">
        <div className={styles.cardHeader}>
          <h3 className={styles.cardTitle}>
            <ImagePlus size={17} color="var(--tertiary)" aria-hidden="true" />
            Player Images (Cloudinary)
          </h3>
          <span className={styles.muted}>
            {activeTeamForPlayers
              ? `${activeTeamForPlayers.name} · ${visiblePlayers.length} PLAYERS`
              : `${visiblePlayers.length} PLAYERS`}
          </span>
        </div>

        <div className={styles.chips} role="tablist" aria-label="Filter players by country">
          {teams.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activeTeamForPlayers?.id === t.id}
              className={`${styles.chip} ${activeTeamForPlayers?.id === t.id ? styles.chipActive : ''}`}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              onClick={() => handleSelectCountry(t.id)}
            >
              <Avatar name={t.code} imageUrl={t.logoUrl} size={18} tone="tertiary" />
              {t.name} ({t.players.length})
            </button>
          ))}
        </div>

        <form className={styles.row} onSubmit={(e) => void handleUpload(e)}>
          <select
            className={styles.select}
            value={selectedPlayerId}
            onChange={(e) => setSelectedPlayerId(Number(e.target.value))}
            aria-label="Select player"
          >
            {visiblePlayers.map((p) => (
              <option key={p.id} value={p.id}>
                [{p.teamCode}] {p.name}
              </option>
            ))}
          </select>
          <input
            type="file"
            className={styles.fileInput}
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            aria-label="Upload player photo"
          />
          <button type="submit" className={styles.primaryBtn} disabled={!file || uploadingPlayer}>
            {uploadingPlayer ? 'Uploading…' : 'Upload'}
          </button>
        </form>

        <div className={styles.teamGrid}>
          {visiblePlayers.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`${styles.playerCard} ${selectedPlayerId === p.id ? styles.playerCardActive : ''}`}
              onClick={() => setSelectedPlayerId(p.id)}
              aria-pressed={selectedPlayerId === p.id}
            >
              <Avatar
                name={p.name}
                imageUrl={p.imageUrl}
                size={32}
                tone={p.teamCode === 'IND' ? 'tertiary' : 'primary'}
              />
              <div>
                <div style={{ fontWeight: 600 }}>{p.name}</div>
                <div className={styles.muted}>
                  {p.teamCode} · #{p.jerseyNumber ?? '-'} · {p.imageUrl ? 'Photo ✓' : 'No photo'}
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      <section className={styles.card} aria-label="Moderation audit log">
        <div className={styles.cardHeader}>
          <h3 className={styles.cardTitle}>
            <ShieldAlert size={17} color="var(--error)" aria-hidden="true" />
            Blocked Chat Audit Log
          </h3>
          <span className={styles.muted}>{blocked.length} FLAGGED</span>
        </div>
        {blocked.length === 0 ? (
          <p className={styles.empty}>No blocked messages for this match.</p>
        ) : (
          <ul className={styles.list}>
            {blocked.map((m) => (
              <li key={m.id} className={styles.listItem}>
                <div>
                  <div style={{ fontWeight: 700 }}>{m.user.name}</div>
                  <div>{m.text}</div>
                  <div className={styles.muted}>{m.reason}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
