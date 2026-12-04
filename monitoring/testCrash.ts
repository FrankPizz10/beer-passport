/**
 * Controlled render failure for P0.6 acceptance testing.
 *
 * `throwControlledTestCrash` throws a recognizable, content-free error
 * on demand. It exists so a human can deliberately trigger the error
 * boundary in a development client and watch the fallback + recovery
 * work end to end (steps in docs/error-monitoring-and-recovery.md).
 *
 * It cannot ship armed by accident:
 * - The trigger UI (`monitoring/CrashTestTrigger.tsx`) renders only
 *   when `config.crashTestEnabled` is true.
 * - That flag comes from `EXPO_PUBLIC_CRASH_TEST=true`, and
 *   `Constants/env.ts` refuses to start any preview or production
 *   build whose configuration sets it.
 * - This function itself is inert unless called.
 */

export const CONTROLLED_TEST_CRASH_NAME = "ControlledTestCrash";

export function controlledTestCrashError(): Error {
  const error = new Error(
    "Controlled test crash triggered deliberately for P0.6 acceptance testing.",
  );
  error.name = CONTROLLED_TEST_CRASH_NAME;
  return error;
}

/** Throws the controlled test crash. Call only from the gated trigger. */
export function throwControlledTestCrash(): never {
  throw controlledTestCrashError();
}
