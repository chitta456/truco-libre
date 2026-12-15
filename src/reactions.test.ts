import { describe, expect, it } from 'vitest';
import { EMOJI_IDS, FRASE_IDS, REACTIONS, STICKER_IDS, aiReaction, aiReply, isReaction } from './reactions';

const always = () => 0;
const never = () => 0.999;

describe('reacciones', () => {
  it('lista fija pedida por Adriano: 8 emojis, 8 frases y los stickers', () => {
    expect(EMOJI_IDS.map((r) => REACTIONS[r].text).join('')).toBe('😂😮😎🤔😡👏🙏🧉');
    expect(FRASE_IDS.map((r) => REACTIONS[r].text)).toContain('¡Tomá!');
    expect(FRASE_IDS).toHaveLength(8);
    expect(STICKER_IDS.length).toBeGreaterThanOrEqual(3);
    expect(isReaction('f:toma')).toBe(true);
    expect(isReaction('constructor')).toBe(false);
  });

  it('la compu reacciona según cómo le fue, y no siempre', () => {
    expect(aiReaction({ mine: 0, theirs: 0, won: false }, always)).toBe('f:bien');
    expect(aiReaction({ mine: 4, theirs: 0, won: null }, always)).toBe('f:toma');
    expect(aiReaction({ mine: 0, theirs: 4, won: null }, always)).toBe('f:miravos');
    expect(aiReaction({ mine: 4, theirs: 0, won: null }, never)).toBeNull();
    expect(aiReply('f:suerte', always)).toBe('f:suerte');
    expect(aiReply('f:suerte', never)).toBeNull();
  });
});
