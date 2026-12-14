import { useState } from 'react';
import {
  I18nManager,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { DuneScene } from '@/components/art/dune-scene';
import { GameButton } from '@/components/game-button';
import { LanguageToggle } from '@/components/language-toggle';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { useI18n } from '@/i18n';
import { supabase, supabaseConfigured } from '@/lib/supabase';
import { colors, radius, space } from '@/theme';

type Mode = 'signIn' | 'signUp';

function friendlyError(e: { code?: string; message: string }, t: ReturnType<typeof useI18n>['t']) {
  if (e.code === 'invalid_credentials') return t('errInvalidLogin');
  if (e.code === 'email_not_confirmed') return t('errNotConfirmed');
  if (e.code?.includes('rate_limit')) return t('errRateLimit');
  return e.message;
}

export function SignIn() {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  const heroH = Math.min(380, Math.max(260, winH * 0.42));

  const [mode, setMode] = useState<Mode>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function submit() {
    setError(null);
    setInfo(null);
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail.includes('@') || password.length < 6) return setError(t('errEmailPassword'));
    if (mode === 'signUp' && !name.trim()) return setError(t('errName'));
    if (!supabaseConfigured) return setError(t('errNotConfigured'));

    setBusy(true);
    try {
      if (mode === 'signIn') {
        const { error: e } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
        if (e) setError(friendlyError(e, t));
      } else {
        const { data, error: e } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: { data: { display_name: name.trim() } },
        });
        if (e) setError(friendlyError(e, t));
        else if (data.user && data.user.identities?.length === 0) {
          setError(t('errAccountExists'));
          setMode('signIn');
        } else if (!data.session) {
          setInfo(t('checkEmail', { email: cleanEmail }));
          setMode('signIn');
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          bounces={false}
          showsVerticalScrollIndicator={false}>
          <View style={{ height: heroH }}>
            <DuneScene height={heroH} />
            <View style={[styles.langCorner, { top: insets.top + space.md }]}>
              <LanguageToggle onDark />
            </View>
            <View style={styles.titleBlock}>
              <AppText variant="display" color={colors.paper} align="center" style={styles.titleShadow}>
                {t('appName')}
              </AppText>
              <AppText variant="heading" color={colors.tealDeep} align="center">
                {t('tagline')}
              </AppText>
            </View>
          </View>

          <View style={[styles.panel, { paddingBottom: insets.bottom + space.xl }]}>
            <View style={styles.tabs} accessibilityRole="tablist">
              {(['signIn', 'signUp'] as const).map((m) => {
                const active = mode === m;
                return (
                  <Pressable
                    key={m}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      setMode(m);
                      setError(null);
                    }}
                    style={[styles.tab, active && styles.tabActive]}>
                    <AppText variant="label" align="center" color={active ? colors.paper : colors.teal}>
                      {m === 'signIn' ? t('signIn') : t('createAccount')}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>

            {mode === 'signUp' && (
              <TextField
                label={t('displayName')}
                hint={t('displayNameHint')}
                value={name}
                onChangeText={setName}
                autoCapitalize="words"
                maxLength={24}
                textContentType="nickname"
              />
            )}
            <TextField
              label={t('email')}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
            />
            <TextField
              label={t('password')}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
              textContentType={mode === 'signIn' ? 'password' : 'newPassword'}
              onSubmitEditing={submit}
              returnKeyType="go"
            />

            {error && (
              <View style={[styles.note, styles.noteError]} accessibilityLiveRegion="polite">
                <AppText variant="small" color={colors.danger}>
                  {error}
                </AppText>
              </View>
            )}
            {info && (
              <View style={[styles.note, styles.noteInfo]} accessibilityLiveRegion="polite">
                <AppText variant="small" color={colors.tealDeep}>
                  {info}
                </AppText>
              </View>
            )}

            <GameButton
              label={mode === 'signIn' ? t('signInButton') : t('createButton')}
              onPress={submit}
              loading={busy}
              style={styles.cta}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { flexGrow: 1 },
  // On phones set to a right-to-left language, React Native swaps left/right; undo it to stay top-right.
  langCorner: {
    position: 'absolute',
    ...(I18nManager.isRTL && I18nManager.doLeftAndRightSwapInRTL ? { left: space.lg } : { right: space.lg }),
  },
  titleBlock: { position: 'absolute', left: space.xl, right: space.xl, bottom: 64, gap: 2 },
  titleShadow: {
    textShadowColor: 'rgba(9,59,63,0.55)',
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 0,
  },
  panel: { flex: 1, marginTop: -2, backgroundColor: colors.sand, paddingHorizontal: space.xl, gap: space.lg },
  tabs: {
    flexDirection: 'row',
    backgroundColor: colors.sandDeep,
    borderRadius: radius.pill,
    padding: 4,
  },
  tab: { flex: 1, height: 42, borderRadius: radius.pill, justifyContent: 'center' },
  tabActive: { backgroundColor: colors.teal },
  note: { borderRadius: radius.md, padding: space.md, borderWidth: 2 },
  noteError: { backgroundColor: '#F8DDD2', borderColor: '#E7A792' },
  noteInfo: { backgroundColor: '#D3ECE9', borderColor: '#8FCBC6' },
  cta: { marginTop: space.sm },
});
