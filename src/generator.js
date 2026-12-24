// Generation: answer only from the retrieved context.
import { relevance } from './reranker.js';

const NO_ANSWER = 'I could not find this in the documents.';

function buildPrompt(question, results) {
  const context = results
    .map(({ chunk }, i) => `[${i + 1}] ${chunk.title}: ${chunk.text}`)
    .join('\n\n');
  return `Context:\n${context}\n\nQuestion: ${question}`;
}

async function askLlm(question, results, { apiKey, baseUrl, model }) {
  if (!model) throw new Error('Set LLM_MODEL when LLM_API_KEY is set');
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: 'system',
          content: `Answer only from the context and cite sources like [1]. If the answer is not there, say: "${NO_ANSWER}"`,
        },
        { role: 'user', content: buildPrompt(question, results) },
      ],
    }),
  });
  if (!response.ok) throw new Error(`LLM request failed: ${response.status} ${await response.text()}`);
  const data = await response.json();
  return data.choices[0].message.content.trim();
}

/** Offline fallback: return the single sentence that matches the question best. */
function extractAnswer(question, results) {
  const [best] = results
    .flatMap(({ chunk }, i) =>
      chunk.text.split(/(?<=[.!?])\s+/).map((text) => ({
        text,
        source: i + 1,
        score: relevance(question, { title: chunk.title, text }),
      })),
    )
    .sort((a, b) => b.score - a.score);
  return `${best.text} [${best.source}]`;
}

export async function generateAnswer(question, results, llm) {
  if (!results.length) return NO_ANSWER;
  return llm.apiKey ? askLlm(question, results, llm) : extractAnswer(question, results);
}
