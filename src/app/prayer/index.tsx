import { PrayerScreen } from '@/features/rosary-prayer/components/PrayerScreen';
import { useMysteries } from '@/features/rosary-prayer/hooks/useMysteries';
import { usePrayerPreferences } from '@/features/preferences/preferencesContext';
import { usePersistRosarySession } from '@/features/rosary-prayer/hooks/usePersistRosarySession';
import { useRosarySession } from '@/features/rosary-prayer/hooks/useRosarySession';
import { useRecordCompletion } from '@/features/rosary-prayer/session/completionCounter';
import { getEmbeddedCatalog } from '@/data/repositories/mysteryRepository';
import type { MysteryType } from '@/domain/mystery';
import { prayerFormFromParams, resolvePrayerForm } from '@/domain/rosary/prayerForm';
import type { MysterySet, RosaryMode, RosarySessionConfig } from '@/domain/rosary/types';
import { resolvePrayerSessionConfig } from '@/features/rosary-prayer/session/resolvePrayerSessionConfig';
import { contemplative, contemplativeMotion } from '@/shared/constants/contemplative';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

function firstParam(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

function parseSet(value: string | string[] | undefined): MysterySet {
  return firstParam(value) === 'jp2' ? 'jp2' : 'classic';
}

function parseMode(value: string | string[] | undefined): RosaryMode {
  const raw = firstParam(value);
  if (raw === 'single') return 'single';
  if (raw === 'tercio') return 'tercio';
  return 'full';
}

const MYSTERY_TYPES: MysteryType[] = ['joyful', 'sorrowful', 'glorious', 'luminous'];

function parseMysteryType(value: string | string[] | undefined): MysteryType | undefined {
  const raw = firstParam(value);
  if (!raw) return undefined;
  return MYSTERY_TYPES.includes(raw as MysteryType) ? (raw as MysteryType) : undefined;
}

function parseStepIndex(value: string | string[] | undefined): number | undefined {
  const raw = firstParam(value);
  if (raw === undefined) return undefined;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 0) return undefined;
  return parsed;
}

export default function PrayerRoute() {
  // Os passos (incluindo as frases das Ave-Marias iniciais) fixam-se ao montar a sessão.
  const { loaded } = usePrayerPreferences();
  if (!loaded) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={contemplative.gold} />
      </View>
    );
  }
  return <PrayerSession />;
}

function PrayerSession() {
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
  const mysteryId = firstParam(params.mysteryId);
  const mysteryType = parseMysteryType(params.mysteryType);
  const initialStepIndex = parseStepIndex(params.stepIndex);

  const mysteriesQuery = useMysteries(set);
  const remoteCatalog = mysteriesQuery.data;
  const { openingIntentions, prayerLanguage, fatimaPrayer } = usePrayerPreferences().preferences;
  // Sessão retomada traz a própria forma: mudar os ajustes não desloca o passo salvo.
  const form = useMemo(
    () =>
      prayerFormFromParams({
        formTraditional: firstParam(params.formTraditional),
        formLanguage: firstParam(params.formLanguage),
        formFatima: firstParam(params.formFatima),
      }) ?? resolvePrayerForm(set, { language: prayerLanguage, fatima: fatimaPrayer }),
    [params.formTraditional, params.formLanguage, params.formFatima, set, prayerLanguage, fatimaPrayer],
  );

  const sessionConfig = useMemo(
    () =>
      resolvePrayerSessionConfig({
        mode,
        set,
        mysteryId,
        mysteryType,
        catalog: remoteCatalog ?? getEmbeddedCatalog(set),
        openingIntentions,
        form,
      }),
    [remoteCatalog, mode, set, mysteryId, mysteryType, openingIntentions, form],
  );

  const catalogStillPending =
    mysteriesQuery.isPlaceholderData || mysteriesQuery.isFetching || mysteriesQuery.isPending;

  if (!sessionConfig) {
    if (mode === 'single' && catalogStillPending && !mysteriesQuery.isError) {
      return (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={contemplative.gold} />
          <Text style={styles.errorText}>Carregando mistérios…</Text>
        </View>
      );
    }
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>Não foi possível abrir este mistério.</Text>
      </View>
    );
  }

  return <ActivePrayerSession sessionConfig={sessionConfig} initialStepIndex={initialStepIndex} />;
}

function ActivePrayerSession({
  sessionConfig,
  initialStepIndex,
}: {
  sessionConfig: RosarySessionConfig;
  initialStepIndex?: number;
}) {
  const session = useRosarySession(sessionConfig, { initialStepIndex });

  usePersistRosarySession(sessionConfig, session.stepIndex, session.currentStep);
  useRecordCompletion(sessionConfig, session.currentStep);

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
