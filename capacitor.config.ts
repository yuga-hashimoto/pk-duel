import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.pkduel.game',
  appName: 'PK Stars',
  webDir: 'dist',
  backgroundColor: '#070b14',
  android: { allowMixedContent: false },
  plugins: { SystemBars: { insetsHandling: 'css', initialViewportFitValueHint: 'cover' } },
  ios: { contentInset: 'never', scrollEnabled: false },
};

export default config;
