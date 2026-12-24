// Wires the pipeline together: load -> chunk -> retrieve -> rerank -> generate.
import { existsSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { chunkDocument, parseDocuments } from './chunker.js';
import { HybridRetriever } from './retriever.js';
import { rerank } from './reranker.js';
import { generateAnswer } from './generator.js';

if (existsSync('.env')) process.loadEnvFile('.env');

const env = process.env;
const number = (name, fallback) => {
  const value = Number(env[name] || fallback);
  if (!Number.isInteger(value) || value < 0) throw new Error(`${name} must be a whole number`);
  return value;
};

if (!env.RAG_DATA?.trim()) {
  console.error('RAG_DATA is empty. Copy .env.example to .env first.');
  process.exit(1);
}

const chunking = { size: number('CHUNK_SIZE', 40), overlap: number('CHUNK_OVERLAP', 10) };
const retrieveK = number('RETRIEVE_K', 6);
const rerankK = number('RERANK_K', 2);
const llm = {
  apiKey: env.LLM_API_KEY,
  baseUrl: env.LLM_BASE_URL || 'https://api.openai.com/v1',
  model: env.LLM_MODEL,
};

const documents = parseDocuments(env.RAG_DATA);
const chunks = documents.flatMap((doc) => chunkDocument(doc, chunking));
const retriever = new HybridRetriever(chunks);
console.log(`Loaded ${documents.length} documents as ${chunks.length} chunks.`);

async function ask(question) {
  const candidates = retriever.search(question, retrieveK);
  const results = rerank(question, candidates, rerankK);

  console.log('\nRetrieved:', candidates.map(({ chunk }) => chunk.id).join(', ') || 'nothing');
  console.log('Reranked:');
  results.forEach(({ chunk, score, previousRank }, i) =>
    console.log(`  [${i + 1}] ${chunk.id}  score ${score.toFixed(2)}  (was #${previousRank})`),
  );
  console.log(`\nAnswer: ${await generateAnswer(question, results, llm)}\n`);
}

const question = process.argv.slice(2).join(' ').trim();
if (question) {
  await ask(question);
} else {
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  terminal.setPrompt('Question (or "exit"): ');
  terminal.prompt();
  for await (const line of terminal) {
    if (line.trim() === 'exit') break;
    if (line.trim()) await ask(line.trim());
    terminal.prompt();
  }
  terminal.close();
}
