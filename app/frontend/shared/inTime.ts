/*
 * A time limit on everything the page waits for from outside (Ravi, 25 Dec), so bad internet ends in a message and not in endless loading.
 *
 * Errors: work that takes too long fails like work that failed, and the screen that asked says so. The late answer is ignored; only
 * readings are waited for this way, so nothing is saved twice.
 */
/* one answer of up to 1,000 rows from Supabase */
export const ANSWER_LIMIT_MS = 30_000
/* a file beside the page: the Bulk edit sheet is 12 MB, which slow internet needs its time for */
export const FILE_LIMIT_MS = 180_000

export async function inTime<T>(work: Promise<T>, limitMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const tooLate = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`no answer within ${limitMs / 1000} seconds, check the internet`)), limitMs)
  })
  try {
    return await Promise.race([work, tooLate])
  } finally {
    clearTimeout(timer)
  }
}
