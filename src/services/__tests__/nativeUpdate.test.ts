import { describe, expect, it } from 'vitest';
import { evaluateApkUpdate, type NativeAppInfo } from '@/services/nativeBridge';

const LOCAL_V1: NativeAppInfo = {
  versionName: '3.0.0',
  versionCode: 1
};

describe('nativeBridge evaluateApkUpdate', () => {
  it('returns hasUpdate=true when remote versionCode is newer than local', () => {
    const result = evaluateApkUpdate(LOCAL_V1, {
      version: '3.1.0',
      versionCode: 2,
      apkUrl: 'https://namazvezikir.app/downloads/namaz-ve-zikir.apk',
      notes: {
        tr: 'Yenilikler',
        en: 'Whats new'
      }
    });

    expect(result).toEqual({
      hasUpdate: true,
      currentVersion: '3.0.0',
      currentVersionCode: 1,
      latestVersion: '3.1.0',
      latestVersionCode: 2,
      apkUrl: 'https://namazvezikir.app/downloads/namaz-ve-zikir.apk',
      notes: {
        tr: 'Yenilikler',
        en: 'Whats new'
      }
    });
  });

  it('returns hasUpdate=false when remote versionCode is equal to or older than local', () => {
    const same = evaluateApkUpdate(
      { versionName: '3.1.0', versionCode: 2 },
      {
        version: '3.1.0',
        versionCode: 2,
        apkUrl: 'https://namazvezikir.app/downloads/namaz-ve-zikir.apk'
      }
    );
    expect(same?.hasUpdate).toBe(false);

    const older = evaluateApkUpdate(
      { versionName: '3.2.0', versionCode: 3 },
      {
        version: '3.1.0',
        versionCode: 2,
        apkUrl: 'https://namazvezikir.app/downloads/namaz-ve-zikir.apk'
      }
    );
    expect(older?.hasUpdate).toBe(false);
  });

  it('rejects untrusted apkUrl hosts or non-HTTPS URLs', () => {
    expect(
      evaluateApkUpdate(LOCAL_V1, {
        version: '3.1.0',
        versionCode: 2,
        apkUrl: 'http://namazvezikir.app/downloads/namaz-ve-zikir.apk'
      })
    ).toBeNull();

    expect(
      evaluateApkUpdate(LOCAL_V1, {
        version: '3.1.0',
        versionCode: 2,
        apkUrl: 'https://evil.example.com/namaz-ve-zikir.apk'
      })
    ).toBeNull();
  });

  it('rejects malformed or incomplete remote payloads', () => {
    expect(evaluateApkUpdate(LOCAL_V1, null)).toBeNull();
    expect(evaluateApkUpdate(LOCAL_V1, {})).toBeNull();
    expect(
      evaluateApkUpdate(LOCAL_V1, {
        version: '',
        versionCode: 2,
        apkUrl: 'https://namazvezikir.app/downloads/namaz-ve-zikir.apk'
      })
    ).toBeNull();
    expect(
      evaluateApkUpdate(LOCAL_V1, {
        version: '3.1.0',
        versionCode: 0,
        apkUrl: 'https://namazvezikir.app/downloads/namaz-ve-zikir.apk'
      })
    ).toBeNull();
    expect(
      evaluateApkUpdate(LOCAL_V1, {
        version: '3.1.0',
        versionCode: 1.5,
        apkUrl: 'https://namazvezikir.app/downloads/namaz-ve-zikir.apk'
      })
    ).toBeNull();
  });
});
