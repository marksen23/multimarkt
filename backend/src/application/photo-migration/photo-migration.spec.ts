import { LocalPhoto, migratePhotos, PhotoMigrationDeps } from './photo-migration';
import { readPhotoMigrationSettings } from './photo-migration-settings';

const BASE = 'https://fotos.example.test/';

function setup(files: Record<string, string>, photos: LocalPhoto[]) {
  const bucket = new Map<string, { body: Buffer; contentType: string }>();
  const urls = new Map(photos.map((photo) => [`${photo.photoId}:${photo.variant}`, photo.url]));
  const deps: jest.Mocked<PhotoMigrationDeps> = {
    listLocalPhotos: jest.fn(async () =>
      photos.filter((photo) => urls.get(`${photo.photoId}:${photo.variant}`)?.startsWith('/uploads/')),
    ),
    readLocal: jest.fn(async (key) => (key in files ? Buffer.from(files[key]) : null)),
    upload: jest.fn(async (key, body, contentType) => {
      bucket.set(key, { body, contentType });
    }),
    fetchPublic: jest.fn(async (url) => {
      const stored = bucket.get(url.slice(BASE.length));
      if (!stored) throw new Error('Antwort: HTTP 404.');
      return stored.body;
    }),
    updateUrl: jest.fn(async (photo, newUrl) => {
      urls.set(`${photo.photoId}:${photo.variant}`, newUrl);
      return true;
    }),
    log: jest.fn(),
  };
  return { deps, bucket, urls };
}

const photo = (photoId: string, key: string, variant: LocalPhoto['variant'] = 'original'): LocalPhoto => ({
  photoId,
  variant,
  key,
  url: `/uploads/${key}`,
});

describe('migratePhotos', () => {
  it('moves original and enhanced files and points both urls at the public base', async () => {
    const { deps, bucket, urls } = setup({ 'a.jpg': 'A', 'a2.png': 'A2' }, [
      photo('1', 'a.jpg'),
      photo('1', 'a2.png', 'enhanced'),
    ]);

    const result = await migratePhotos(deps, { publicUrlBase: BASE, apply: true });

    expect(result).toEqual({ found: 2, moved: 2, missing: [], changed: 0 });
    expect(urls.get('1:original')).toBe('https://fotos.example.test/a.jpg');
    expect(urls.get('1:enhanced')).toBe('https://fotos.example.test/a2.png');
    expect(bucket.get('a.jpg')?.contentType).toBe('image/jpeg');
    expect(bucket.get('a2.png')?.contentType).toBe('image/png');
  });

  it('changes nothing in a dry run but still reports missing files', async () => {
    const { deps } = setup({ 'a.jpg': 'A' }, [photo('1', 'a.jpg'), photo('2', 'weg.jpg')]);

    const result = await migratePhotos(deps, { publicUrlBase: BASE, apply: false });

    expect(result).toMatchObject({ found: 2, moved: 0 });
    expect(result.missing.map((entry) => entry.key)).toEqual(['weg.jpg']);
    expect(deps.upload).not.toHaveBeenCalled();
    expect(deps.updateUrl).not.toHaveBeenCalled();
  });

  it('leaves the database alone when the first photo is not publicly reachable', async () => {
    const { deps } = setup({ 'a.jpg': 'A', 'b.jpg': 'B' }, [photo('1', 'a.jpg'), photo('2', 'b.jpg')]);
    deps.fetchPublic.mockRejectedValue(new Error('Antwort: HTTP 401.'));

    await expect(migratePhotos(deps, { publicUrlBase: BASE, apply: true })).rejects.toThrow(/HTTP 401.*S3_PUBLIC_URL_BASE/);
    expect(deps.updateUrl).not.toHaveBeenCalled();
    expect(deps.upload).toHaveBeenCalledTimes(1);
  });

  it('rejects a public address that answers with something else', async () => {
    const { deps } = setup({ 'a.jpg': 'A' }, [photo('1', 'a.jpg')]);
    deps.fetchPublic.mockResolvedValue(Buffer.from('<html>'));

    await expect(migratePhotos(deps, { publicUrlBase: BASE, apply: true })).rejects.toThrow('nicht öffentlich abrufbar');
    expect(deps.updateUrl).not.toHaveBeenCalled();
  });

  it('continues with the remaining photos after an aborted run', async () => {
    const { deps, urls } = setup({ 'a.jpg': 'A', 'b.jpg': 'B' }, [photo('1', 'a.jpg'), photo('2', 'b.jpg')]);
    const upload = deps.upload.getMockImplementation()!;
    deps.upload.mockImplementationOnce(upload).mockRejectedValueOnce(new Error('Netz weg'));

    await expect(migratePhotos(deps, { publicUrlBase: BASE, apply: true })).rejects.toThrow('Netz weg');
    expect(urls.get('2:original')).toBe('/uploads/b.jpg');

    await expect(migratePhotos(deps, { publicUrlBase: BASE, apply: true })).resolves.toMatchObject({ found: 1, moved: 1 });
    expect(urls.get('2:original')).toBe('https://fotos.example.test/b.jpg');
  });

  it('counts a photo that the app changed in the meantime', async () => {
    const { deps } = setup({ 'a.jpg': 'A' }, [photo('1', 'a.jpg')]);
    deps.updateUrl.mockResolvedValue(false);

    await expect(migratePhotos(deps, { publicUrlBase: BASE, apply: true })).resolves.toMatchObject({ moved: 0, changed: 1 });
  });
});

describe('readPhotoMigrationSettings', () => {
  const env = {
    DATABASE_URL: 'postgres://u:p@db/x',
    S3_BUCKET: 'fotos',
    S3_ACCESS_KEY_ID: 'id',
    S3_SECRET_ACCESS_KEY: 'geheim',
    S3_PUBLIC_URL_BASE: 'https://fotos.example.test',
  };

  it('names every missing variable', () => {
    expect(() => readPhotoMigrationSettings({ ...env, S3_BUCKET: ' ', S3_PUBLIC_URL_BASE: undefined })).toThrow(
      'Es fehlt: S3_BUCKET, S3_PUBLIC_URL_BASE.',
    );
  });

  it('rejects a public base that eBay could not load', () => {
    expect(() => readPhotoMigrationSettings({ ...env, S3_PUBLIC_URL_BASE: 'http://192.168.0.5/fotos' })).toThrow('https://');
  });

  it('uses the same upload folder default as the app', () => {
    expect(readPhotoMigrationSettings(env, '/app/backend').uploadDir).toBe('/app/backend/uploads');
  });
});
