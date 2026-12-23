/**
 * Formats a 1-indexed database over number (1..20 for T20) and ball number (1..6)
 * into official cricket ball-by-ball notation:
 * - Over 1, Ball 1 -> "0.1" (completed over = "1.0")
 * - Over 20, Ball 6 -> "19.6" (completed over = "20.0")
 */
export function formatBallOver(over: number, ballInOver: number): string {
  return `${Math.max(0, over - 1)}.${ballInOver}`;
}
