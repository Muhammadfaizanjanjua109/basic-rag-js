# Basic RAG in JavaScript

A small Retrieval-Augmented Generation app with no npm dependencies. It needs Node 20.12 or newer and runs offline.

## Run

1. Copy `.env.example` to `.env`
2. Run `npm start -- "How many annual leaves can I carry forward?"`

Run `npm start` without a question for interactive mode.

## Pipeline

| Step | File | What it does |
| --- | --- | --- |
| Load | `src/index.js` | Reads the dummy documents from the `RAG_DATA` env variable |
| Chunk | `src/chunker.js` | Splits documents into overlapping word windows, packed by sentence |
| Retrieve | `src/retriever.js` | Vector search + BM25 keyword search, merged with Reciprocal Rank Fusion |
| Rerank | `src/reranker.js` | Rescores the candidates against the question and keeps the best few |
| Generate | `src/generator.js` | Answers from the kept chunks, with sources |

## Offline mode and its limits

- Embeddings are hashed word and character n-grams. They catch similar spellings, not meaning. For real semantic search, replace `embed()` with an embedding model.
- The reranker is a hand-written score. In production, use a cross-encoder model.
- Without `LLM_API_KEY`, the answer is the best matching sentence from the context. To get a written answer, set `LLM_API_KEY` and `LLM_MODEL`.

## Your own data

Change `RAG_DATA` in `.env`. Start each document with `# Title` and avoid double quotes inside the text.
