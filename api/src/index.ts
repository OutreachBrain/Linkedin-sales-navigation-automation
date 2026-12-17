import 'dotenv/config';
import { serve } from '@hono/node-server';
import { cors } from 'hono/cors';
import { Hono } from 'hono';
import { analyzeRejections } from './analyze-rejections.js';
import { createOpenAiClient } from './openai-client.js';
import { qualifyProspect } from './openai-qualify.js';
import {
  analyzeRejectionsRequestSchema,
  qualifyRequestSchema,
} from './schemas.js';

const app = new Hono();

app.use(
  '*',
  cors({
    origin: '*',
    allowMethods: ['GET', 'POST', 'OPTIONS'],
  }),
);

app.get('/health', (c) => c.json({ ok: true, service: 'personal-qualifier-api' }));

const openaiKey = process.env.OPENAI_API_KEY;
const client = openaiKey ? createOpenAiClient(openaiKey) : null;

app.post('/qualify', async (c) => {
  if (!client) {
    return c.json({ error: 'OPENAI_API_KEY not configured' }, 503);
  }
  const body = await c.req.json();
  const parsed = qualifyRequestSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.flatten() }, 400);
  }
  try {
    const result = await qualifyProspect(client, parsed.data);
    return c.json(result);
  } catch (err) {
    console.error('[qualify]', err);
    return c.json(
      { error: err instanceof Error ? err.message : 'Qualification failed' },
      500,
    );
  }
});

app.post('/analyze-rejections', async (c) => {
  if (!client) {
    return c.json({ error: 'OPENAI_API_KEY not configured' }, 503);
  }
  const body = await c.req.json();
  const parsed = analyzeRejectionsRequestSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.flatten() }, 400);
  }
  try {
    const result = await analyzeRejections(
      client,
      parsed.data.icp,
      parsed.data.rejections,
    );
    return c.json(result);
  } catch (err) {
    console.error('[analyze-rejections]', err);
    return c.json(
      { error: err instanceof Error ? err.message : 'Analysis failed' },
      500,
    );
  }
});

const port = Number(process.env.PORT) || 8787;
serve({ fetch: app.fetch, port }, () => {
  console.log(`API listening on http://localhost:${port}`);
});
