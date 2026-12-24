import {
  findMysteryForSession,
  getEmbeddedCatalog,
} from '@/data/repositories/mysteryRepository';
import type { Mystery, MysteryType } from '@/domain/mystery';
import { filterMysteriesByType } from '@/domain/mysteryTerco';
import type { OpeningIntentions } from '@/domain/preferences/prayerPreferences';
import type { MysterySet, PrayerForm, RosaryMode, RosarySessionConfig } from '@/domain/rosary/types';

export type PrayerSessionRequest = {
  mode: RosaryMode;
  set: MysterySet;
  mysteryId?: string;
  mysteryType?: MysteryType;
  catalog: readonly Mystery[];
  openingIntentions?: OpeningIntentions;
  form?: PrayerForm;
};

/**
 * Monta a sessão pedida pela rota. Um mistério avulso que ainda não está no
 * catálogo devolve null: a tela espera o remoto em vez de abrir o rosário inteiro.
 */
export function resolvePrayerSessionConfig(
  request: PrayerSessionRequest,
): RosarySessionConfig | null {
  const { mode, set, catalog, openingIntentions, form } = request;
  const mysteries = catalog.length > 0 ? [...catalog] : getEmbeddedCatalog(set);

  if (mode === 'single') {
    if (!request.mysteryId) return null;
    const mystery = findMysteryForSession(mysteries, request.mysteryId);
    if (!mystery) return null;
    return { mode, set, mysteries: [mystery], openingIntentions, form };
  }

  if (mode === 'tercio' && request.mysteryType) {
    const subset = filterMysteriesByType(mysteries, request.mysteryType);
    if (subset.length > 0) {
      return { mode: 'tercio', set, mysteries: subset, openingIntentions, form };
    }
  }

  return { mode: 'full', set, mysteries, openingIntentions, form };
}
