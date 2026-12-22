import appConfig from '../../../app.config';
import appJson from '../../../app.json';
import easJson from '../../../eas.json';

describe('release configuration', () => {
  it('allows cleartext HTTP in release builds for the user-supplied LAN server', () => {
    const plugins = appJson.expo.plugins as unknown[];
    const buildProperties = plugins.find(
      (plugin) => Array.isArray(plugin) && plugin[0] === 'expo-build-properties',
    );
    expect(buildProperties).toEqual([
      'expo-build-properties',
      { android: { usesCleartextTraffic: true } },
    ]);
  });

  it('derives the runtime version from the same local app version for builds and updates', () => {
    expect(easJson.cli.appVersionSource).toBe('local');
    const config = appConfig({ config: appJson.expo } as never);
    expect(config.runtimeVersion).toEqual({ policy: 'appVersion' });
  });
});
