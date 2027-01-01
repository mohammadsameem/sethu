import express, { type ErrorRequestHandler } from 'express';
import { ModelError } from './services/ai';
import { answerQuestion } from './services/chat';
import { MAX_MESSAGE_LENGTH, parseLanguage } from './shared';
import { createRetriever, SchemeDataError } from './services/rag';

export function createApi() {
  const api = express();
  const retrieve = createRetriever();
  api.disable('x-powered-by');
  api.use(express.json({ limit: '24kb' }));

  api.post('/chat', async (req, res) => {
    const { message, language } = req.body ?? {};
    if (typeof message !== 'string' || !message.trim() || message.length > MAX_MESSAGE_LENGTH) {
      res.status(400).json({ error: `Enter a message of 1 to ${MAX_MESSAGE_LENGTH} characters.` });
      return;
    }
    const target = parseLanguage(language);
    if (language !== undefined && !target) {
      res.status(400).json({ error: 'Choose a supported language.' });
      return;
    }

    const controller = new AbortController();
    res.once('close', () => controller.abort());
    try {
      const result = await answerQuestion(message.trim(), target, retrieve, controller.signal);
      if (!controller.signal.aborted) res.json(result);
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof ModelError || error instanceof SchemeDataError) {
        res.status(error instanceof ModelError ? error.status : 503).json({ error: error.message });
        return;
      }
      res.status(500).json({ error: 'Could not process the question. Please try again.' });
    }
  });

  const handleBodyError: ErrorRequestHandler = (error, _req, res, _next) => {
    if (error.status === 413) res.status(413).json({ error: 'Request is too large.' });
    else res.status(400).json({ error: 'Invalid JSON request.' });
  };
  api.use(handleBodyError);
  api.use((_req, res) => { res.status(404).json({ error: 'Unknown API route.' }); });
  return api;
}
