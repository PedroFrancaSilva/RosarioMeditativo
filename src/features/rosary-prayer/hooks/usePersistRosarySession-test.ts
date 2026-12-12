import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook } from '@testing-library/react-native';

import { getEmbeddedCatalog } from '@/data/repositories/mysteryRepository';
import { buildPrayerSteps } from '@/domain/rosary/buildPrayerSteps';
import { usePersistRosarySession } from '@/features/rosary-prayer/hooks/usePersistRosarySession';
import { clearIncompleteSession } from '@/features/rosary-prayer/session/incompleteSessionStorage';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));

describe('usePersistRosarySession', () => {
  const mysteries = getEmbeddedCatalog('classic').filter((mystery) => mystery.type === 'joyful');
  const config = { mode: 'tercio' as const, set: 'classic' as const, mysteries };
  const steps = buildPrayerSteps(config);

  beforeEach(async () => {
    (AsyncStorage.getItem as jest.Mock).mockReset();
    (AsyncStorage.setItem as jest.Mock).mockReset();
    (AsyncStorage.removeItem as jest.Mock).mockReset();
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue(null);
    (AsyncStorage.setItem as jest.Mock).mockResolvedValue(undefined);
    (AsyncStorage.removeItem as jest.Mock).mockResolvedValue(undefined);
    await clearIncompleteSession();
    (AsyncStorage.setItem as jest.Mock).mockClear();
    (AsyncStorage.removeItem as jest.Mock).mockClear();
  });

  it('grava o passo atual sem esperar um debounce', async () => {
    const step = steps[0]!;
    await act(async () => {
      renderHook(() => usePersistRosarySession(config, 0, step));
    });

    expect(AsyncStorage.setItem).toHaveBeenCalled();
    const saved = JSON.parse((AsyncStorage.setItem as jest.Mock).mock.calls.at(-1)[1] as string);
    expect(saved.stepIndex).toBe(0);
  });

  it('apaga a sessão ao chegar na conclusão, sem gravar por cima', async () => {
    const step = steps[steps.length - 1]!;
    expect(step.kind).toBe('completion');

    await act(async () => {
      renderHook(() => usePersistRosarySession(config, steps.length - 1, step));
    });

    expect(AsyncStorage.removeItem).toHaveBeenCalled();
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  });
});
