// Chunking: split documents into small overlapping pieces.
// Small chunks make search precise; overlap keeps facts at a boundary from being cut off.

const countWords = (text) => text.split(/\s+/).filter(Boolean).length;

/** Turns "# Title\nbody" text into [{ title, text }]. */
export function parseDocuments(raw) {
  return raw
    .split(/^# /m)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [title, ...body] = part.split('\n');
      return { title: title.trim(), text: body.join('\n').trim() };
    })
    .filter((doc) => doc.text);
}

/** Packs whole sentences into chunks of about `size` words, repeating up to `overlap` words. */
export function chunkDocument({ title, text }, { size, overlap }) {
  if (overlap >= size) throw new Error('CHUNK_OVERLAP must be smaller than CHUNK_SIZE');

  const sentences = text.split(/(?<=[.!?])\s+|\n\s*\n/).map((s) => s.trim()).filter(Boolean);
  const chunks = [];
  let current = [];

  for (const sentence of sentences) {
    if (current.length && countWords([...current, sentence].join(' ')) > size) {
      chunks.push(current.join(' '));

      // Carry the last sentences over, as long as they fit in the overlap.
      const carried = [];
      for (const previous of current.toReversed()) {
        if (countWords([previous, ...carried].join(' ')) > overlap) break;
        carried.unshift(previous);
      }
      current = carried;
    }
    current.push(sentence);
  }
  if (current.length) chunks.push(current.join(' '));

  return chunks.map((chunk, i) => ({ id: `${title}#${i + 1}`, title, text: chunk }));
}
