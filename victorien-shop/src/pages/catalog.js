import { initApp, observeReveal } from '../app.js';
import { mountCatalog } from '../components/catalogView.js';
import { $ } from '../lib/utils.js';

await initApp();
await mountCatalog($('[data-catalog]'), { branchFilter: true, categoryFilter: true, syncUrl: true });
observeReveal();
