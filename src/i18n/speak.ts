import { TurboModuleRegistry } from 'react-native';
import { LANGUAGES, Lang } from './strings';

// Loaded only when the native module is registered (the library throws otherwise),
// so a build without it, or a test, never crashes: canSpeak is false and speak buttons hide.
type SpeechApi = typeof import('@mhpdev/react-native-speech').default;
let speech: SpeechApi | null = null;
if (TurboModuleRegistry.get('RNSpeech')) {
  try {
    speech = require('@mhpdev/react-native-speech').default;
  } catch {
    speech = null;
  }
}

export const canSpeak = speech !== null;

/** Read text aloud in the app's language. Stops anything already being read. */
export async function speak(text: string, lang: Lang): Promise<void> {
  if (!speech || !text.trim()) return;
  try {
    await speech.stop();
    const language = LANGUAGES.find(l => l.code === lang)?.ttsCode ?? 'en-IN';
    // If the phone has no voice for this language it falls back to its default voice.
    await speech.speak(text.slice(0, speech.maxInputLength), { language });
  } catch (err) {
    console.log('[speak] unavailable:', err);
  }
}
