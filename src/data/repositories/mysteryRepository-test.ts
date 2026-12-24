import {
  findMysteryForSession,
  getEmbeddedCatalog,
  getEmbeddedMysteryById,
} from '@/data/repositories/mysteryRepository';
import type { Mystery } from '@/domain/mystery';

function asRemoteCatalog(mysteries: Mystery[]): Mystery[] {
  return mysteries.map((mystery) => ({
    ...mystery,
    id: `00000000-0000-4000-8000-${mystery.type}-${mystery.sortOrder}`,
  }));
}

describe('findMysteryForSession', () => {
  const embedded = getEmbeddedCatalog('jp2');
  const remote = asRemoteCatalog(embedded);
  const visitation = getEmbeddedMysteryById('joyful-2')!;
  const remoteVisitation = remote.find((mystery) => mystery.sortOrder === 2 && mystery.type === 'joyful')!;

  it('acha o mistério pelo slug no catálogo embutido', () => {
    expect(findMysteryForSession(embedded, 'joyful-2')).toEqual(visitation);
  });

  it('acha o mistério pelo UUID no catálogo remoto', () => {
    expect(findMysteryForSession(remote, remoteVisitation.id)).toEqual(remoteVisitation);
  });

  it('religa o slug ao UUID quando o catálogo remoto já chegou', () => {
    expect(findMysteryForSession(remote, 'joyful-2')).toEqual(remoteVisitation);
  });

  it('não inventa um mistério quando o UUID ainda não está no catálogo provisório', () => {
    expect(findMysteryForSession(embedded, remoteVisitation.id)).toBeUndefined();
  });
});
