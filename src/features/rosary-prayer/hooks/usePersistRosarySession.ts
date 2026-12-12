import { useEffect, useRef } from 'react';

import type { PrayerStep, RosarySessionConfig } from '@/domain/rosary/types';
import {
  clearIncompleteSession,
  writeIncompleteSessionFromConfig,
} from '@/features/rosary-prayer/session/incompleteSessionStorage';

export function usePersistRosarySession(
  config: RosarySessionConfig,
  stepIndex: number,
  currentStep: PrayerStep | undefined,
) {
  const latest = useRef({ config, stepIndex, currentStep });
  latest.current = { config, stepIndex, currentStep };

  // O toque seguinte é liberado aos 260 ms. Um debounce maior que isso é
  // cancelado a cada conta, e a oração inteira some se o app morre no fundo.
  useEffect(() => {
    if (!currentStep) return;
    if (currentStep.kind === 'completion') {
      void clearIncompleteSession();
      return;
    }
    void writeIncompleteSessionFromConfig(config, stepIndex);
  }, [config, stepIndex, currentStep?.id, currentStep?.kind]);

  useEffect(() => {
    return () => {
      const { config: latestConfig, stepIndex: latestIndex, currentStep: step } = latest.current;
      if (step && step.kind !== 'completion') {
        void writeIncompleteSessionFromConfig(latestConfig, latestIndex);
      }
    };
  }, []);
}
