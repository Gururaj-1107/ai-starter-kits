## Storage and optional AI

Use a single account on a trusted device. The local server only listens on 127.0.0.1. Saved records use an unencrypted SQLite file under data. This app has no sign-in and is unsuitable for shared hosting. The API exposes GET and POST /api/records. PUT takes id, revision and payload. DELETE takes id and revision. Stale revisions return 409.

No API key is required. For generative answers, run Ollama on this computer with an installed local text model. Set OLLAMA_MODEL in .env to the exact name from ollama list and restart the app. Use a local model only when handling private data. POST /api/assist calls the loopback chat endpoint only on request. The server does not execute answers or include them in logs. Review results before reuse. The basic workflow works without a model.
