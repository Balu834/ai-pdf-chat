/**
 * Runs a Supabase read, and again when it fails. On a slow connection the browser
 * client takes the sign-in lock away from a read that waits for it, and that read
 * comes back as an error. Resolves to the last { data, error }.
 */
export async function readAgain(read, waits = [1000, 3000]) {
  let result = await read();
  for (const ms of waits) {
    if (!result.error) break;
    await new Promise(done => setTimeout(done, ms));
    result = await read();
  }
  return result;
}

/** A time from a column without a time zone, "2026-12-31T14:38:02.19". It is UTC, but browsers take it for local time. */
export function asUtc(time) {
  return /(Z|[+-]\d\d:?\d\d)$/i.test(time) ? time : `${time}Z`;
}
