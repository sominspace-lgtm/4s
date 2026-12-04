// A save that failed should say so (2026-12-03). Many writes used to ignore
// the database's answer, so a delete or edit that never happened looked done
// until the next reload. SaveErrorToast (root layout) shows the message.

export const SAVE_ERROR_EVENT = '4s:save-error'

type Failure = { message?: string } | null | undefined

/** True (and says so on screen) when a write came back with an error.
 *  `what` finishes the sentence "Couldn’t …", e.g. "delete that task". */
export function saveFailed(error: Failure, what: string): boolean {
  if (!error) return false
  console.error(`[4s] couldn’t ${what}:`, error.message ?? error)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<string>(SAVE_ERROR_EVENT, { detail: `Couldn’t ${what}.` }))
  }
  return true
}

/** Run a write and report it. Resolves true when it worked. */
export async function saved(write: PromiseLike<{ error: Failure }>, what: string): Promise<boolean> {
  try {
    return !saveFailed((await write).error, what)
  } catch (e) {
    return !saveFailed(e as Failure, what)
  }
}

/** Whether an action's result says it failed: false, or { error }. */
export function didFail(result: unknown): boolean {
  if (result === false) return true
  return !!result && typeof result === 'object' && !!(result as { error?: unknown }).error
}
