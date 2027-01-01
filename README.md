# Sethu

Sethu helps people explore Indian government welfare schemes by text or voice. The app searches the local Markdown files in [data/schemes](data/schemes) and uses Ollama to explain the results in plain language.

A community worker or a family using a shared device can ask about documents, benefits and eligibility in their preferred language. The included summaries cover six schemes. They can become outdated, and the model can make mistakes. Check the current rules with the relevant government office or portal before acting on an answer.

## Run locally

Use Node.js 22.13 or later with npm. Install [Ollama](https://ollama.com/) and check that it is running at `http://127.0.0.1:11434`. From the repository root, download the models and install dependencies once.

```sh
ollama pull llama3
ollama pull nomic-embed-text
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Vite serves the React interface and mounts the Express API at `/api`. The first question may take longer while Ollama loads the models and indexes the scheme files.

For a production build, stop the development server and run the following commands from the same directory.

```sh
npm run build
npm start
```

Open [127.0.0.1:3000](http://127.0.0.1:3000). The production server listens on the loopback interface. Set `PORT` to choose a different port. Keep `data/schemes` and the installed runtime dependencies alongside the generated `dist` and `dist-server` folders.

## Using Sethu

- Choose English, Hindi, Bengali, Telugu, Marathi, Tamil, Urdu, Gujarati, Kannada, Malayalam, Punjabi or Odia. Translation quality depends on the local model.
- Type a question, select an example or use the microphone. Press Shift+Enter for a new line. Each question stands alone, so include the scheme name in follow-up questions.
- Expand **Documents consulted** to see which local summaries the model received. This list shows the context provided to the model. It does not verify every statement in the answer.
- Select **Read aloud** to hear a typed answer. Voice questions trigger automatic playback. Available voices depend on the browser and operating system.

### Privacy and shared devices

After setup, typed chat uses the local server and Ollama and can run offline. The browser saves the conversation in local storage when available. Use **Clear Chat** before handing over a shared device. This clears the local conversation, cancels the current request and stops speech.

The browser handles speech recognition and playback. Some browser and voice combinations use online services. For offline use or sensitive questions, type the question and skip audio playback. Avoid entering personal identifiers.

## How retrieval works

1. [The chat service](src/services/chat.ts) asks `llama3` to detect the input language and translate non-English questions for search. English queries retain the original wording.
2. [The retriever](src/services/rag.ts) loads each nonempty Markdown file as one document. It uses [Ollama's embedding API](https://docs.ollama.com/api/embed) to embed the documents in a batch, caches the vectors in memory and ranks documents by cosine similarity to the question. It passes at most three matches to the model.
3. If the embedding model is missing or its output is unusable, Sethu searches titles and document text by keyword. With no matches, it asks for a scheme name. The chat model is still required.
4. Sethu asks `llama3` to answer from the selected documents and translates the result into the requested language. [The Ollama client](src/services/ai.ts) limits each model call to two minutes.

To add a scheme, put a UTF-8 `.md` file in `data/schemes/` with the scheme name as a first-level heading. Restart Sethu after adding or editing documents to refresh the in-memory index.

## API and checks

`POST /api/chat` accepts a JSON object containing a nonblank `message` of up to 2,000 characters. The optional `language` can be a supported name or code such as `Hindi`, `hi` or `hi-IN`. Omit it to use the detected language. Responses include `answer`, `sources`, `chunksRetrieved`, `detectedLanguage` and `targetLanguage`.

```sh
npm test
npm run lint
npm run build
```

The tests use the local scheme files, a temporary HTTP server and simulated Ollama responses. They run without a model download. The lint command runs strict TypeScript checks.

## Screenshots

<img width="830" height="690" alt="Sethu chat interface" src="https://github.com/user-attachments/assets/5df75ed5-d5b4-42c4-9b6f-e3c3b276e45c" />

<img width="1096" height="789" alt="Sethu conversation" src="https://github.com/user-attachments/assets/e6ee1899-e83d-466a-9d22-5e88d7b3cd7c" />
