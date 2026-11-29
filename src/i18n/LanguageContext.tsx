import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  Modal,
  View,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { Text } from '../components/common/AppText';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Icon from '../components/common/Icon';
import { LANGUAGES, Lang, StringKey, translate } from './strings';
import { speak, canSpeak } from './speak';
import { colors } from '../theme';
import { largeType, touch } from '../theme/typography';

// A device preference, so it is kept across logout.
const LANGUAGE_STORAGE_KEY = '@chaiflow_language';

interface LanguageContextType {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: StringKey, vars?: Record<string, string | number>) => string;
  /** Read text aloud in the current language. */
  say: (text: string) => void;
  /** Data with an optional Hindi copy (product/customer names): Hindi when chosen and present. */
  pick: (english?: string | null, hindi?: string | null) => string;
}

const LanguageContext = createContext<LanguageContextType>({
  lang: 'en',
  setLang: () => {},
  t: (key, vars) => translate('en', key, vars),
  say: () => {},
  pick: english => english || '',
});

export const useT = () => useContext(LanguageContext);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>('en');
  const [needsChoice, setNeedsChoice] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(LANGUAGE_STORAGE_KEY)
      .then(saved => {
        if (saved === 'en' || saved === 'hi') setLangState(saved);
        else setNeedsChoice(true); // first launch: ask before anything else
      })
      .catch(() => setNeedsChoice(true));
  }, []);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    setNeedsChoice(false);
    AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, next).catch(() => {});
  }, []);

  const value = useMemo<LanguageContextType>(
    () => ({
      lang,
      setLang,
      t: (key, vars) => translate(lang, key, vars),
      say: text => {
        speak(text, lang);
      },
      pick: (english, hindi) => (lang === 'hi' && hindi ? hindi : english || ''),
    }),
    [lang, setLang],
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
      <LanguagePicker visible={needsChoice} current={null} onPick={setLang} />
    </LanguageContext.Provider>
  );
}

/** Two big buttons, each showing the language in its own script, with a speaker to hear it. */
export function LanguagePicker({
  visible,
  current,
  onPick,
  onClose,
}: {
  visible: boolean;
  current: Lang | null;
  onPick: (lang: Lang) => void;
  onClose?: () => void;
}) {
  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={onClose ?? (() => {})}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.title}>भाषा चुनें / Choose language</Text>
          {LANGUAGES.map(l => (
            <View key={l.code} style={styles.row}>
              <TouchableOpacity
                style={[
                  styles.option,
                  current === l.code && styles.optionActive,
                ]}
                onPress={() => onPick(l.code)}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel={l.name}
                accessibilityState={{ selected: current === l.code }}
              >
                <Text
                  style={[
                    styles.optionText,
                    current === l.code && styles.optionTextActive,
                  ]}
                >
                  {l.name}
                </Text>
                {current === l.code ? (
                  <Icon
                    name="checkmark-circle"
                    size={32}
                    color={colors.white}
                  />
                ) : null}
              </TouchableOpacity>
              {canSpeak ? (
                <TouchableOpacity
                  style={styles.speaker}
                  onPress={() => speak(l.name, l.code)}
                  accessibilityRole="button"
                  accessibilityLabel={`${l.name} 🔊`}
                >
                  <Icon
                    name="volume-high"
                    size={30}
                    color={colors.primary}
                  />
                </TouchableOpacity>
              ) : null}
            </View>
          ))}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  sheet: {
    backgroundColor: colors.white,
    borderRadius: 20,
    padding: 24,
    gap: 16,
  },
  title: {
    ...largeType.heading,
    textAlign: 'center',
    color: colors.textPrimary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  option: {
    flex: 1,
    minHeight: touch.large,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  optionActive: { backgroundColor: colors.primary },
  optionText: {
    fontSize: 26,
    fontWeight: '700',
    color: colors.primary,
  },
  optionTextActive: { color: colors.white },
  speaker: {
    width: touch.min,
    height: touch.min,
    borderRadius: touch.min / 2,
    backgroundColor: colors.primaryBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
