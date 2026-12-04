/**
 * Error-boundary fallback state machine (P0.6) — the pure logic
 * behind `monitoring/ErrorBoundary.tsx`, factored out so the recovery
 * behavior is headlessly testable.
 *
 * States:
 * - Not crashed: children render.
 * - Crashed (first failure): the fallback renders with a retry action.
 * - Retry: the failure count is RETAINED and the children render
 *   again. If they crash again, the failure is "persistent": the
 *   fallback adds guidance (close and reopen the app) because an
 *   in-place retry has already been shown not to fix it.
 *
 * The machine intentionally has no path that hides a crash: every
 * `caught` event increments the count and shows the fallback.
 */

export interface BoundaryMachineState {
  crashed: boolean;
  failureCount: number;
  /** True once a retry has been followed by another failure. */
  persistent: boolean;
}

export const initialBoundaryMachineState: BoundaryMachineState = {
  crashed: false,
  failureCount: 0,
  persistent: false,
};

export type BoundaryMachineEvent =
  /** A render failure was caught. */
  | { type: "caught" }
  /** The user asked to retry from the fallback. */
  | { type: "retry" };

export function boundaryMachineReducer(
  state: BoundaryMachineState,
  event: BoundaryMachineEvent,
): BoundaryMachineState {
  switch (event.type) {
    case "caught": {
      const failureCount = state.failureCount + 1;
      return {
        crashed: true,
        failureCount,
        persistent: failureCount >= 2,
      };
    }
    case "retry": {
      if (!state.crashed) return state;
      // Keep failureCount: a crash after this retry is persistent.
      return { ...state, crashed: false };
    }
  }
}
