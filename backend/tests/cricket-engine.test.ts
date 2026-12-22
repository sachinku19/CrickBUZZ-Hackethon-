import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateRunRate,
  computeInningsSummary,
  computeMatchResultText,
  deriveNextDeliveryContext,
  formatOvers,
  isLegalDelivery,
  type EngineBall,
  type EnginePlayer,
} from '../src/services/cricket-engine.service.js';

const batters: EnginePlayer[] = [
  { id: 1, name: 'Batter A', role: 'batter', jerseyNumber: 1, imageUrl: null },
  { id: 2, name: 'Batter B', role: 'batter', jerseyNumber: 2, imageUrl: null },
  { id: 3, name: 'Batter C', role: 'batter', jerseyNumber: 3, imageUrl: null },
];

const bowlers: EnginePlayer[] = [
  { id: 10, name: 'Bowler X', role: 'bowler', jerseyNumber: 10, imageUrl: null },
  { id: 11, name: 'Bowler Y', role: 'bowler', jerseyNumber: 11, imageUrl: null },
];

describe('Cricket Engine Unit Tests (Phase 05–06)', () => {
  it('identifies legal deliveries accurately', () => {
    assert.equal(isLegalDelivery('none'), true);
    assert.equal(isLegalDelivery('bye'), true);
    assert.equal(isLegalDelivery('leg_bye'), true);
    assert.equal(isLegalDelivery('wide'), false);
    assert.equal(isLegalDelivery('no_ball'), false);
  });

  it('formats overs and computes run rate accurately', () => {
    assert.equal(formatOvers(0), '0.0');
    assert.equal(formatOvers(5), '0.5');
    assert.equal(formatOvers(6), '1.0');
    assert.equal(formatOvers(13), '2.1');
    assert.equal(calculateRunRate(10, 0), 0);
    assert.equal(calculateRunRate(12, 6), 12);
    assert.equal(calculateRunRate(15, 10), 9);
  });

  it('handles wides, no-balls, byes, boundaries, wickets, and run outs accurately', () => {
    const balls: EngineBall[] = [
      // Ball 1 (seq 1): Four off bat
      { seq: 1, innings: 1, overNumber: 1, ballInOver: 1, isLegal: true, runsOffBat: 4, extraRuns: 0, totalRuns: 4, extraType: 'none', isWicket: false, wicketType: null, strikerId: 1, nonStrikerId: 2, bowlerId: 10, dismissedPlayerId: null },
      // Ball 2 (seq 2): Wide (illegal, +1 run, doesn't count as ball faced or over ball)
      { seq: 2, innings: 1, overNumber: 1, ballInOver: 2, isLegal: false, runsOffBat: 0, extraRuns: 1, totalRuns: 1, extraType: 'wide', isWicket: false, wicketType: null, strikerId: 1, nonStrikerId: 2, bowlerId: 10, dismissedPlayerId: null },
      // Ball 3 (seq 3): 1 leg bye (legal, rotates strike, NOT charged to bowler)
      { seq: 3, innings: 1, overNumber: 1, ballInOver: 2, isLegal: true, runsOffBat: 0, extraRuns: 1, totalRuns: 1, extraType: 'leg_bye', isWicket: false, wicketType: null, strikerId: 1, nonStrikerId: 2, bowlerId: 10, dismissedPlayerId: null },
      // Ball 4 (seq 4): Caught wicket (legal, credited to bowler)
      { seq: 4, innings: 1, overNumber: 1, ballInOver: 3, isLegal: true, runsOffBat: 0, extraRuns: 0, totalRuns: 0, extraType: 'none', isWicket: true, wicketType: 'caught', strikerId: 2, nonStrikerId: 1, bowlerId: 10, dismissedPlayerId: 2 },
      // Ball 5 (seq 5): Run out (legal, NOT credited to bowler)
      { seq: 5, innings: 1, overNumber: 1, ballInOver: 4, isLegal: true, runsOffBat: 0, extraRuns: 0, totalRuns: 0, extraType: 'none', isWicket: true, wicketType: 'run_out', strikerId: 3, nonStrikerId: 1, bowlerId: 10, dismissedPlayerId: 3 },
    ];

    const summary = computeInningsSummary(1, balls, 20);
    assert.equal(summary.runs, 6);
    assert.equal(summary.wickets, 2);
    assert.equal(summary.legalBalls, 4);
    assert.equal(summary.overs, '0.4');
    assert.equal(summary.runRate, 9);

    const bowlerX = summary.bowlerStats.find((b) => b.playerId === 10);
    assert.ok(bowlerX);
    assert.equal(bowlerX.legalBalls, 4);
    assert.equal(bowlerX.runsConceded, 5); // 4 + 1 wide (leg bye excluded)
    assert.equal(bowlerX.wickets, 1); // caught only (run_out excluded)

    const batterA = summary.batterStats.find((b) => b.playerId === 1);
    assert.ok(batterA);
    assert.equal(batterA.runs, 4);
    assert.equal(batterA.balls, 2); // 4 off bat + leg bye (wide excluded)
    assert.equal(batterA.fours, 1);
  });

  it('switches bowler after 6 legal balls and switches innings when overs finish', () => {
    const balls: EngineBall[] = Array.from({ length: 6 }, (_, idx) => ({
      seq: idx + 1,
      innings: 1,
      overNumber: 1,
      ballInOver: idx + 1,
      isLegal: true,
      runsOffBat: 1,
      extraRuns: 0,
      totalRuns: 1,
      extraType: 'none',
      isWicket: false,
      wicketType: null,
      strikerId: idx % 2 === 0 ? 1 : 2,
      nonStrikerId: idx % 2 === 0 ? 2 : 1,
      bowlerId: 10,
      dismissedPlayerId: null,
    }));

    // In a 2-over match, over 2 should rotate to Bowler Y
    const nextOverCtx = deriveNextDeliveryContext(1, balls, batters, bowlers, 2, true);
    assert.equal(nextOverCtx.innings, 1);
    assert.equal(nextOverCtx.overNumber, 2);
    assert.equal(nextOverCtx.ballInOver, 1);
    assert.equal(nextOverCtx.bowlerId, 11);

    // In a 1-over match, innings 1 is complete so it switches to innings 2
    const nextInningsCtx = deriveNextDeliveryContext(1, balls, batters, bowlers, 1, true);
    assert.equal(nextInningsCtx.innings, 2);
    assert.equal(nextInningsCtx.switchInnings, true);
  });

  it('ends innings 2 immediately when target is chased and computes exact win margin', () => {
    const inn1Balls: EngineBall[] = [
      { seq: 1, innings: 1, overNumber: 1, ballInOver: 1, isLegal: true, runsOffBat: 4, extraRuns: 0, totalRuns: 4, extraType: 'none', isWicket: false, wicketType: null, strikerId: 1, nonStrikerId: 2, bowlerId: 10, dismissedPlayerId: null },
    ];
    const inn2Balls: EngineBall[] = [
      { seq: 2, innings: 2, overNumber: 1, ballInOver: 1, isLegal: true, runsOffBat: 6, extraRuns: 0, totalRuns: 6, extraType: 'none', isWicket: false, wicketType: null, strikerId: 2, nonStrikerId: 1, bowlerId: 11, dismissedPlayerId: null },
    ];

    const inn1 = computeInningsSummary(1, inn1Balls, 20);
    const inn2 = computeInningsSummary(2, inn2Balls, 20, inn1.runs + 1);
    assert.equal(inn2.isComplete, true, 'innings 2 must complete as soon as runs >= target');
    assert.equal(
      computeMatchResultText(inn1, inn2, 'New Zealand', 'Pakistan', 2, 20),
      'Pakistan won by 10 wickets'
    );
  });
});
