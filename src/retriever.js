// Hybrid retrieval: vector search + BM25 keyword search, merged with Reciprocal Rank Fusion.

const STOP_WORDS = new Set(
  'a an the is are was be to of in on at for and or i my we you can do does how what when which it this that with if'.split(' '),
);

/** Lowercase words without stop words, with a light plural stem (leaves -> leave). */
export function tokenize(text) {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
    .filter((word) => !STOP_WORDS.has(word))
    .map((word) => (word.length > 3 && !word.endsWith('ss') ? word.replace(/s$/, '') : word));
}

const DIMENSIONS = 512;

function hash(text) {
  let h = 2166136261;
  for (const char of text) h = Math.imul(h ^ char.codePointAt(0), 16777619);
  return (h >>> 0) % DIMENSIONS;
}

/** Toy offline embedding: words and character trigrams hashed into a unit vector. */
export function embed(text) {
  const vector = new Array(DIMENSIONS).fill(0);
  for (const word of tokenize(text)) {
    vector[hash(word)] += 1;
    const padded = `^${word}$`;
    for (let i = 0; i + 3 <= padded.length; i++) vector[hash(padded.slice(i, i + 3))] += 0.3;
  }
  const length = Math.hypot(...vector) || 1;
  return vector.map((value) => value / length);
}

const cosine = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);

export class HybridRetriever {
  constructor(chunks) {
    this.items = chunks.map((chunk) => {
      const content = `${chunk.title} ${chunk.text}`;
      return { chunk, vector: embed(content), tokens: tokenize(content) };
    });
    this.averageLength =
      this.items.reduce((sum, item) => sum + item.tokens.length, 0) / (this.items.length || 1);
  }

  bm25(queryTokens, tokens, k1 = 1.5, b = 0.75) {
    const total = this.items.length;
    return queryTokens.reduce((score, term) => {
      const frequency = tokens.filter((token) => token === term).length;
      if (!frequency) return score;
      const found = this.items.filter((item) => item.tokens.includes(term)).length;
      const idf = Math.log(1 + (total - found + 0.5) / (found + 0.5));
      const norm = k1 * (1 - b + (b * tokens.length) / this.averageLength);
      return score + (idf * frequency * (k1 + 1)) / (frequency + norm);
    }, 0);
  }

  search(query, k) {
    const queryVector = embed(query);
    const queryTokens = [...new Set(tokenize(query))];

    const rank = (scoreOf) =>
      this.items
        .map((item) => ({ chunk: item.chunk, score: scoreOf(item) }))
        .filter((result) => result.score > 0)
        .sort((a, b) => b.score - a.score);

    const rankings = [
      rank((item) => cosine(queryVector, item.vector)),
      rank((item) => this.bm25(queryTokens, item.tokens)),
    ];

    // RRF uses positions only, so the two different score scales never need to match.
    const fused = new Map();
    for (const ranking of rankings) {
      ranking.forEach(({ chunk }, position) => {
        const entry = fused.get(chunk.id) ?? { chunk, score: 0 };
        entry.score += 1 / (60 + position + 1);
        fused.set(chunk.id, entry);
      });
    }
    return [...fused.values()].sort((a, b) => b.score - a.score).slice(0, k);
  }
}
