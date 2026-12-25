import { PrayerScreen } from '@/features/rosary-prayer/components/PrayerScreen';
import { useMysteries } from '@/features/rosary-prayer/hooks/useMysteries';
import { usePrayerPreferences } from '@/features/preferences/preferencesContext';
import { usePersistRosarySession } from '@/features/rosary-prayer/hooks/usePersistRosarySession';
import { useRosarySession } from '@/features/rosary-prayer/hooks/useRosarySession';
import { useRecordCompletion } from '@/features/rosary-prayer/session/completionCounter';
import {
  getEmbeddedCatalog,
  getEmbeddedMysteryById,
} from '@/data/repositories/mysteryRepository';
import type { MysteryType } from '@/domain/mystery';
import { filterMysteriesByType } from '@/domain/mysteryTerco';
import {
  restorePrayerProgress,
  type IncompleteRosarySession,
} from '@/domain/rosary/incompleteRosarySession';
import { prayerFormFromParams, resolvePrayerForm } from '@/domain/rosary/prayerForm';
import type { MysterySet, RosaryMode } from '@/domain/rosary/types';
import { readIncompleteSession } from '@/features/rosary-prayer/session/incompleteSessionStorage';
import { contemplative, contemplativeMotion } from '@/shared/constants/contemplative';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

function parseSet(value: string | string[] | undefined): MysterySet {
  return value === 'jp2' ? 'jp2' : 'classic';
}

function parseMode(value: string | string[] | undefined): RosaryMode {
  if (value === 'single') return 'single';
  if (value === 'tercio') return 'tercio';
  return 'full';
}

const MYSTERY_TYPES: MysteryType[] = ['joyful', 'sorrowful', 'glorious', 'luminous'];

function parseMysteryType(value: string | string[] | undefined): MysteryType | undefined {
  if (typeof value !== 'string') return undefined;
  return MYSTERY_TYPES.includes(value as MysteryType) ? (value as MysteryType) : undefined;
}

function parseStepIndex(value: string | string[] | undefined): number | undefined {
  if (typeof value !== 'string') return undefined;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 0) return undefined;
  return parsed;
}

export default function PrayerRoute() {
  // Os passos (incluindo as frases das Ave-Marias iniciais) fixam-se ao montar a sessão.
  const { loaded } = usePrayerPreferences();
  // `undefined` = ainda lendo; `null` = não há sessão salva.
  const [savedSession, setSavedSession] = useState<IncompleteRosarySession | null | undefined>(
    undefined,
  );

  useEffect(() => {
    let cancelled = false;
    readIncompleteSession()
      .then((session) => {
        if (!cancelled) setSavedSession(session);
      })
      .catch(() => {
        if (!cancelled) setSavedSession(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!loaded || savedSession === undefined) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={contemplative.gold} />
      </View>
    );
  }
  return <PrayerSession savedSession={savedSession} />;
}

function PrayerSession({ savedSession }: { savedSession: IncompleteRosarySession | null }) {
  const params = useLocalSearchParams<{
    mode?: string;
    set?: string;
    mysteryId?: string;
    mysteryType?: string;
    stepIndex?: string;
    formTraditional?: string;
    formLanguage?: string;
    formFatima?: string;
  }>();

  const mode = parseMode(params.mode);
  const set = parseSet(params.set);
  const mysteryId = typeof params.mysteryId === 'string' ? params.mysteryId : undefined;
  const mysteryType = parseMysteryType(params.mysteryType);
  const routeStepIndex = parseStepIndex(params.stepIndex);
  const restored = useMemo(
    () =>
      restorePrayerProgress(
        { mode, set, mysteryId, mysteryType, stepIndex: routeStepIndex },
        savedSession,
      ),
    [mode, set, mysteryId, mysteryType, routeStepIndex, savedSession],
  );
  const initialStepIndex = restored.stepIndex;

  const { data: remoteCatalog, isLoading: mysteriesLoading } = useMysteries(set);
  const { openingIntentions, prayerLanguage, fatimaPrayer } = usePrayerPreferences().preferences;
  // Sessão retomada traz a própria forma: mudar os ajustes não desloca o passo salvo.
  const form = useMemo(
    () =>
      prayerFormFromParams({
        formTraditional: params.formTraditional,
        formLanguage: params.formLanguage,
        formFatima: params.formFatima,
      }) ??
      restored.form ??
      resolvePrayerForm(set, { language: prayerLanguage, fatima: fatimaPrayer }),
    [
      params.formTraditional,
      params.formLanguage,
      params.formFatima,
      restored.form,
      set,
      prayerLanguage,
      fatimaPrayer,
    ],
  );

  const sessionConfig = useMemo(() => {
    const catalog = remoteCatalog ?? getEmbeddedCatalog(set);
    if (mode === 'single' && mysteryId) {
      const mystery =
        catalog.find((m) => m.id === mysteryId) ?? getEmbeddedMysteryById(mysteryId);
      if (mystery) {
        return { mode, set, mysteries: [mystery], openingIntentions, form };
      }
    }
    if (mode === 'tercio' && mysteryType) {
      const subset = filterMysteriesByType(catalog, mysteryType);
      if (subset.length > 0) {
        return { mode: 'tercio' as const, set, mysteries: subset, openingIntentions, form };
      }
    }
    return { mode: 'full' as const, set, mysteries: catalog, openingIntentions, form };
  }, [remoteCatalog, mode, set, mysteryId, mysteryType, openingIntentions, form]);

  const session = useRosarySession(sessionConfig, { initialStepIndex });

  usePersistRosarySession(sessionConfig, session.stepIndex, session.currentStep);
  useRecordCompletion(sessionConfig, session.currentStep);

  if (mysteriesLoading && !remoteCatalog) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={contemplative.gold} />
        <Text style={styles.errorText}>Carregando mistérios…</Text>
      </View>
    );
  }

  if (!session.currentStep) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={contemplative.gold} />
        <Text style={styles.errorText}>Preparando oração…</Text>
      </View>
    );
  }

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: false,
          presentation: 'transparentModal',
          animation: 'none',
          animationDuration: contemplativeMotion.screen,
          gestureEnabled: false,
          contentStyle: { backgroundColor: 'transparent' },
        }}
      />
      <PrayerScreen
        presentation={session.presentation}
        persistentMysteryLabel={session.persistentMysteryLabel}
        activeMysteryType={session.activeMystery?.type}
        activeMysterySortOrder={session.activeMystery?.sortOrder}
        progress={session.progress}
        canGoNext={session.canGoNext}
        canGoPrevious={session.canGoPrevious}
        canSkipToNextMystery={session.canSkipToNextMystery}
        onNext={session.next}
        onPrevious={session.previous}
        onSkipToNextMystery={session.skipToNextMystery}
      />
    </>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: contemplative.background,
    gap: 12,
  },
  errorText: { color: contemplative.cream },
});
