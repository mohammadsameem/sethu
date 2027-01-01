import express, { type ErrorRequestHandler } from 'express';
import { ModelError } from './services/ai';
import { answerQuestion } from './services/chat';
import { MAX_MESSAGE_LENGTH, parseLanguage, type Scheme } from './shared';
import { createRetriever, createSchemeLoader, findLocalMatches, SchemeDataError } from './services/rag';

export function createApi(directory?: string) {
  const api = express();
  const getDocuments = createSchemeLoader(directory);
  const retrieve = createRetriever(getDocuments);
  api.disable('x-powered-by');
  api.use(express.json({ limit: '24kb' }));

  api.get('/schemes', (_req, res) => {
    res.json({ schemes: getDocuments() });
  });

  api.post('/chat', async (req, res, next) => {
    const { message, language, schemeId } = req.body ?? {};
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
    let selected: Scheme | undefined;
    try {
      // Fail before invoking Ollama if the local summaries are unavailable.
      selected = getDocuments().find(doc => doc.id === schemeId);
      if (schemeId !== undefined && !selected) {
        res.status(400).json({ error: 'Choose a scheme from the local library.' });
        return;
      }
      const result = await answerQuestion(message.trim(), target, retrieve, controller.signal, selected);
      if (!controller.signal.aborted) res.json(result);
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof ModelError) {
        const matches = findLocalMatches(getDocuments(), message, selected).slice(0, 3);
        res.status(error.status).json({ error: error.message, matches: matches.map(doc => doc.schemeName) });
      } else {
        next(error);
      }
    }
  });

  const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
    if (error instanceof SchemeDataError) {
      res.status(503).json({ error: error.message });
    } else if (error.status === 413) {
      res.status(413).json({ error: 'Request is too large.' });
    } else if (error.status === 400) {
      res.status(400).json({ error: 'Invalid JSON request.' });
    } else {
      res.status(500).json({ error: 'Could not process the question. Please try again.' });
    }
  };
  api.use(handleError);
  api.use((_req, res) => { res.status(404).json({ error: 'Unknown API route.' }); });
  return api;
}
