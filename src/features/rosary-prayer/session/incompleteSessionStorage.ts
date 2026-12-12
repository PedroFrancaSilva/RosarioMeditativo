import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  parseIncompleteSession,
  serializeIncompleteSession,
  snapshotFromConfig,
  validateIncompleteSession,
  type IncompleteRosarySession,
} from '@/domain/rosary/incompleteRosarySession';
import type { RosarySessionConfig } from '@/domain/rosary/types';

export const INCOMPLETE_SESSION_STORAGE_KEY = '@rosario/incomplete-session';

/** Cópia em memória para a pergunta aparecer mesmo se o disco ainda não gravou. */
let memorySession: IncompleteRosarySession | null = null;

/**
 * Gravações e apagamentos entram numa fila. Sem isso, o `setItem` de um passo
 * anterior termina depois do `removeItem` da conclusão e a oração já terminada
 * volta a aparecer como interrompida.
 */
let chain: Promise<unknown> = Promise.resolve();

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = chain.then(task, task);
  chain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export async function readIncompleteSession(): Promise<IncompleteRosarySession | null> {
  if (memorySession) {
    const valid = validateIncompleteSession(memorySession);
    if (valid) return valid;
    memorySession = null;
  }
  return enqueue(async () => {
    if (memorySession) {
      const valid = validateIncompleteSession(memorySession);
      if (valid) return valid;
      memorySession = null;
    }
    const raw = await AsyncStorage.getItem(INCOMPLETE_SESSION_STORAGE_KEY);
    if (memorySession) {
      const valid = validateIncompleteSession(memorySession);
      if (valid) return valid;
    }
    const parsed = parseIncompleteSession(raw);
    if (raw && !parsed) {
      if (memorySession) {
        const valid = validateIncompleteSession(memorySession);
        if (valid) return valid;
      }
      await AsyncStorage.removeItem(INCOMPLETE_SESSION_STORAGE_KEY);
      if (memorySession) {
        const valid = validateIncompleteSession(memorySession);
        if (valid) return valid;
      }
      return null;
    }
    if (!memorySession) memorySession = parsed;
    return memorySession && validateIncompleteSession(memorySession);
  });
}

export async function writeIncompleteSession(session: IncompleteRosarySession): Promise<void> {
  memorySession = session;
  await enqueue(async () => {
    // Um apagamento ou uma gravação mais nova já substituiu esta.
    if (memorySession !== session) return;
    await AsyncStorage.setItem(INCOMPLETE_SESSION_STORAGE_KEY, serializeIncompleteSession(session));
  });
}

export async function writeIncompleteSessionFromConfig(
  config: RosarySessionConfig,
  stepIndex: number,
): Promise<void> {
  await writeIncompleteSession(snapshotFromConfig(config, stepIndex));
}

export async function clearIncompleteSession(): Promise<void> {
  memorySession = null;
  await enqueue(async () => {
    if (memorySession !== null) return;
    await AsyncStorage.removeItem(INCOMPLETE_SESSION_STORAGE_KEY);
  });
}
