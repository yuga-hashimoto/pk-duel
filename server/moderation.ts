/** Looks at a photo before anybody else sees it. */
export interface Judge { run(model: string, input: unknown): Promise<unknown> }
export type Judgement = 'ok' | 'no' | 'unavailable';

const MODEL = '@cf/cloudflare/clef-flash';
/** Probability from which a photo is refused. */
const LIMIT = 0.5;

export async function judgePhoto(ai: Judge | undefined, base64: string): Promise<Judgement> {
  if (!ai) return 'unavailable';
  try {
    const out = (await ai.run(MODEL, {
      model: 'clef-flash',
      state: 'A player uploaded this image as their profile picture in a football game that children play. Strangers will see it.',
      images: [{ content_type: 'image/jpeg', base64 }],
      questions: { unsafe: { type: 'noul', instructions: 'Does the image show nudity, sexual content, graphic violence or gore, hate symbols, drug use, or offensive or abusive text?' } },
    })) as { answers?: { unsafe?: { noul?: unknown } } };
    const p = out.answers?.unsafe?.noul;
    return typeof p !== 'number' ? 'unavailable' : p < LIMIT ? 'ok' : 'no';
  } catch (e) { console.error('judge', e); return 'unavailable'; }
}
