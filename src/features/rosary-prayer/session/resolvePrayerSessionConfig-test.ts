import { getEmbeddedCatalog } from '@/data/repositories/mysteryRepository';
import type { Mystery } from '@/domain/mystery';
import { resolvePrayerSessionConfig } from '@/features/rosary-prayer/session/resolvePrayerSessionConfig';

function asRemoteCatalog(mysteries: Mystery[]): Mystery[] {
  return mysteries.map((mystery) => ({
    ...mystery,
    id: `00000000-0000-4000-8000-${mystery.type}-${mystery.sortOrder}`,
  }));
}

describe('resolvePrayerSessionConfig', () => {
  const embedded = getEmbeddedCatalog('jp2');
  const remote = asRemoteCatalog(embedded);
  const remoteVisitation = remote.find(
    (mystery) => mystery.type === 'joyful' && mystery.sortOrder === 2,
  )!;

  it('abre só a dezena pedida quando o id é o slug', () => {
    const config = resolvePrayerSessionConfig({
      mode: 'single',
      set: 'jp2',
      mysteryId: 'joyful-2',
      catalog: embedded,
    });
    expect(config?.mode).toBe('single');
    expect(config?.mysteries).toHaveLength(1);
    expect(config?.mysteries[0]?.type).toBe('joyful');
    expect(config?.mysteries[0]?.sortOrder).toBe(2);
  });

  it('abre só a dezena pedida quando o id é o UUID remoto', () => {
    const config = resolvePrayerSessionConfig({
      mode: 'single',
      set: 'jp2',
      mysteryId: remoteVisitation.id,
      catalog: remote,
    });
    expect(config?.mode).toBe('single');
    expect(config?.mysteries.map((mystery) => mystery.id)).toEqual([remoteVisitation.id]);
  });

  it('não troca um mistério avulso pelo rosário inteiro enquanto o UUID não está no catálogo', () => {
    expect(
      resolvePrayerSessionConfig({
        mode: 'single',
        set: 'jp2',
        mysteryId: remoteVisitation.id,
        catalog: embedded,
      }),
    ).toBeNull();
  });

  it('religa o slug ao mistério remoto para a meditação continuar no UUID', () => {
    const config = resolvePrayerSessionConfig({
      mode: 'single',
      set: 'jp2',
      mysteryId: 'joyful-2',
      catalog: remote,
    });
    expect(config?.mysteries[0]?.id).toBe(remoteVisitation.id);
  });
});
