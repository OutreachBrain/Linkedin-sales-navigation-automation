/** Stable short hash for dev tracing of qualification API payloads. */
export function hashQualifyPayload(value: unknown): string {
  const json = JSON.stringify(value);
  let h = 5381;
  for (let i = 0; i < json.length; i++) {
    h = (h * 33) ^ json.charCodeAt(i);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}
