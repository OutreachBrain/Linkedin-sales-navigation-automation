import OpenAI from 'openai';
import { Agent, fetch as undiciFetch, setGlobalDispatcher } from 'undici';

let dispatcherConfigured = false;

/** Node fetch + HTTP/2 can fail with "Premature close" on some networks; prefer HTTP/1.1. */
function configureDispatcher() {
  if (dispatcherConfigured) return;
  setGlobalDispatcher(
    new Agent({
      allowH2: false,
      connect: { timeout: 60_000 },
      headersTimeout: 120_000,
      bodyTimeout: 120_000,
    }),
  );
  dispatcherConfigured = true;
}

export function createOpenAiClient(apiKey: string): OpenAI {
  configureDispatcher();
  return new OpenAI({
    apiKey,
    timeout: 120_000,
    maxRetries: 2,
    // undici fetch is compatible at runtime; OpenAI types expect global fetch.
    fetch: undiciFetch as typeof fetch as OpenAI['fetch'],
  });
}
