/** A failure whose message can be shown to the user as it is. */
export class ApiError extends Error {}

const UNREACHABLE =
  'The API did not answer. Start it with "npm run dev:server" in the project folder, then run again.';
const UNEXPECTED = 'The API sent a reply this page does not understand, so no results are shown.';

export const unexpectedReply = () => new ApiError(UNEXPECTED);

export interface RequestOptions {
  readonly signal?: AbortSignal;
  /** Empty in the browser, where the dev server forwards /api to Express. */
  readonly baseUrl?: string;
}

/** Sends JSON and returns the parsed reply. Callers check its shape before using it. */
export async function callApi(
  method: 'GET' | 'POST',
  path: string,
  body: unknown,
  { signal, baseUrl = '' }: RequestOptions,
): Promise<unknown> {
  let response: Response;
  let text: string;
  try {
    response = await fetch(`${baseUrl}/api${path}`, {
      method,
      ...(method === 'POST' && {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
      signal: signal ?? null,
    });
    text = await response.text();
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(UNREACHABLE);
  }

  const reply = parseJson(text);
  if (!response.ok) {
    // The API always explains its errors in JSON. Anything else came from the proxy in front of it.
    const message = errorMessage(reply);
    throw new ApiError(message === undefined ? UNREACHABLE : `${message}.`);
  }
  return reply;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function errorMessage(body: unknown): string | undefined {
  const error = isRecord(body) ? body.error : undefined;
  return isRecord(error) && typeof error.message === 'string' ? error.message : undefined;
}

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** True when every named field is a finite number of at least 0. */
export const hasNumbers = (
  value: unknown,
  names: readonly string[],
): value is Record<string, unknown> =>
  isRecord(value) && names.every((name) => Number.isFinite(value[name]) && Number(value[name]) >= 0);

export const WORK_FIELDS = [
  'driversExamined',
  'distanceCalculations',
  'visitedCells',
  'prunedCells',
  'cellLookups',
] as const;
