// Reranking: retrieval is fast but rough, so rescore its few candidates more carefully.
// This is a readable stand-in for a cross-encoder model.
import { tokenize } from './retriever.js';

const bigrams = (tokens) => tokens.slice(1).map((token, i) => `${tokens[i]} ${token}`);

/** Share of `wanted` items that are present in `available` (0 to 1). */
const coverage = (wanted, available) => {
  if (!wanted.length) return 0;
  const set = new Set(available);
  return wanted.filter((item) => set.has(item)).length / wanted.length;
};

export function relevance(query, { title, text }) {
  const queryTokens = [...new Set(tokenize(query))];
  const textTokens = tokenize(text);
  return (
    0.6 * coverage(queryTokens, textTokens) + // how much of the question is covered
    0.25 * coverage(bigrams(queryTokens), bigrams(textTokens)) + // same words side by side
    0.15 * coverage(queryTokens, tokenize(title)) // question matches the document title
  );
}

/** Returns the best `k` candidates; chunks that share nothing with the question are dropped. */
export function rerank(query, candidates, k) {
  return candidates
    .map(({ chunk }, i) => ({ chunk, score: relevance(query, chunk), previousRank: i + 1 }))
    .filter((result) => result.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}
