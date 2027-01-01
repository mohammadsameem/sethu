# Sethu

Sethu helps people explore Indian government welfare schemes by text or voice. The app searches the local Markdown files in [data/schemes](data/schemes) and uses Ollama to explain the results in plain language.

A community worker or a family using a shared device can ask about documents, benefits and eligibility in their preferred language. The included summaries cover six schemes. They can become outdated, and the model can make mistakes. Check the current rules with the relevant government office or portal before acting on an answer.

## Run locally

Use Node.js 22.13 or later with npm. To browse and search the local summaries, run these commands from the repository root.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000) and select **Browse schemes**. The local library works without a model. Search in English by name, abbreviation or topic, such as `PMAY` or `LPG`, and select a result to read the summary.

Select **Ask about this scheme** to see shortcuts for eligibility, benefits, documents and how to apply. Each shortcut copies the original English section into the conversation without invoking Ollama. The **Local summary · English** label identifies these excerpts. A shortcut leaves any draft in the message box.

For AI answers, install [Ollama](https://ollama.com/), check that it is running at `http://127.0.0.1:11434` and download the models in a second terminal.

```sh
ollama pull llama3
ollama pull nomic-embed-text
```

The first question may take longer while Ollama loads the models. When the chat model is unavailable, Sethu offers matching local documents where possible. Select **Try again** after starting Ollama to retry the question.

For a production build, stop the development server and run the following commands from the same directory.

```sh
npm run build
npm start
```

Open [127.0.0.1:3000](http://127.0.0.1:3000). The production server listens on the loopback interface. Set `PORT` to choose a different port. Keep `data/schemes` and the installed runtime dependencies alongside the generated `dist` and `dist-server` folders.

## Using Sethu

- Choose English, Hindi, Bengali, Telugu, Marathi, Tamil, Urdu, Gujarati, Kannada, Malayalam, Punjabi or Odia. Translation quality depends on the local model.
- Type a question, select an example or use the microphone. Press Shift+Enter for a new line. You can draft your next question while Sethu prepares an answer.
- The scheme shown above the message box applies to follow-ups such as “How do I apply?” Sethu selects a scheme when an answer or a local suggestion has one matching document. Select **Clear scheme selection** to return to general questions. Naming another recognized scheme in a question takes priority.
- Follow-ups use the current question and selected scheme ID. Sethu does not send earlier messages or personal details from previous questions to the model.
- Expand **Documents consulted** and select a title to read the current local summary. A title indicates which document the model received. It does not verify every statement in the answer.
- Select **Stop generating** to cancel a pending answer and keep the conversation. **Try again** resends the most recent unanswered question and preserves any text in the input box.
- Select **Read aloud** to hear a typed answer or local excerpt. Select **Stop reading** to end playback. Voice questions trigger automatic playback. Available voices depend on the browser and operating system.

### Privacy and shared devices

After setup, typed chat uses the local server and Ollama and can run offline. The browser saves the conversation in local storage when available. Use **Clear Chat** before handing over a shared device. This clears the local conversation, cancels the current request and stops speech.

The browser handles speech recognition and playback. Some browser and voice combinations use online services. For offline use or sensitive questions, type the question and skip audio playback. Avoid entering personal identifiers.

## How retrieval works

1. [The chat service](src/services/chat.ts) asks `llama3` to detect the input language and translate non-English questions for search. English queries retain the original wording.
2. [The retriever](src/services/rag.ts) loads each nonempty Markdown file as one document. If the question names a scheme or uses a recognized abbreviation, Sethu selects those summaries directly. Otherwise it uses [Ollama's embedding API](https://docs.ollama.com/api/embed) to embed the documents in a batch, caches the vectors in memory and ranks documents by cosine similarity to the question. It passes at most three matches to the model.
3. If the embedding model is missing or its output is unusable, Sethu searches titles and document text by keyword. With no matches, it asks for a scheme name. The chat model is still required.
4. Sethu asks `llama3` to answer from the selected documents and translates the result into the requested language. [The Ollama client](src/services/ai.ts) limits each model call to two minutes.

To add a scheme, put a UTF-8 `.md` file in `data/schemes/` with the scheme name as a first-level heading. The shortcuts recognize the second-level headings `## Eligibility Criteria`, `## Benefits`, `## Required Documents` and `## How to Apply`. Restart Sethu and refresh the page after editing the files.

## API and checks

`GET /api/schemes` returns the local library as a `schemes` array. Each item contains `id`, `schemeName` and Markdown `content`. The browser filters the results locally.

`POST /api/chat` can include an optional `schemeId` from the library to scope a follow-up. The server rejects unknown IDs before calling Ollama.

`POST /api/chat` accepts a JSON object containing a nonblank `message` of up to 2,000 characters. The optional `language` can be a supported name or code such as `Hindi`, `hi` or `hi-IN`. Omit it to use the detected language. Responses include `answer`, `sources`, `chunksRetrieved`, `detectedLanguage` and `targetLanguage`. On model failure the API returns an error status with `error` and a list of local title `matches`.

```sh
npm test
npm run lint
npm run build
```

The tests use the local scheme files, a temporary HTTP server and simulated Ollama responses. They run without a model download. The lint command runs strict TypeScript checks.

Run `npm run test:browser` to check the mobile and desktop chat flows. This starts a temporary Vite server and launches a headless browser with an isolated profile. The default browser is Microsoft Edge on Windows and Google Chrome elsewhere. Set `SETHU_BROWSER` to `msedge` or `chrome` to choose the installed browser. The test suite simulates chat responses and reads the real local library.

## Screenshots

<img width="830" height="690" alt="Sethu chat interface" src="https://github.com/user-attachments/assets/5df75ed5-d5b4-42c4-9b6f-e3c3b276e45c" />

<img width="1096" height="789" alt="Sethu conversation" src="https://github.com/user-attachments/assets/e6ee1899-e83d-466a-9d22-5e88d7b3cd7c" />
