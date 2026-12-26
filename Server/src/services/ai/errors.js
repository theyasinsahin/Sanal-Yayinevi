/**
 * What went wrong, as a code that is safe to store and log.
 * - `retry`: nothing was billed, the same job can run again later.
 * - `lost`: the request may have been billed but its answer never arrived.
 * - `budget`: the month cannot pay for the request.
 * - `fatal`: trying again would not help.
 */
export class AiError extends Error {
  constructor(code, kind = 'fatal') { super(code); this.name = 'AiError'; this.code = code; this.kind = kind; }
}
