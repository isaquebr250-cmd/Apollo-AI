import './styles/main.css';
import { App } from './components/App';
import { initStores } from './stores';
import { registerServiceWorker } from './utils/sw';

// Initialize stores
initStores();

// Register service worker for offline support
if ('serviceWorker' in navigator) {
  registerServiceWorker();
}

// Mount app
const app = new App();
app.mount('#app');

// Global error handler
window.addEventListener('error', (e) => {
  console.error('[APOLLO] Uncaught error:', e.error);
});

window.addEventListener('unhandledrejection', (e) => {
  console.error('[APOLLO] Unhandled rejection:', e.reason);
});