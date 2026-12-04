import { registerRootComponent } from 'expo';

import App from './App';
import { initMonitoring } from './monitoring/index';

// P0.6: start error monitoring before the root component registers,
// so even a failure in the first render is captured. Initialization
// never blocks or breaks startup: with no Sentry DSN configured it
// resolves to a no-op (production/preview) or console (development)
// transport, and events reported before it finishes are buffered.
void initMonitoring();

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
