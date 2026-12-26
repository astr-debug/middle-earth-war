// Проверка кода ESLint: необъявленные переменные, повторные объявления, недостижимый код.
// Файлы игры — обычные скрипты страницы с общими именами, поэтому имена, объявленные
// в других файлах, собираются автоматически (tools/globals.mjs).
import { gameGlobals } from './tools/globals.mjs';

const browser = ['window', 'document', 'localStorage', 'sessionStorage', 'location', 'history', 'navigator', 'console',
  'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame', 'fetch', 'WebSocket', 'URL',
  'Image', 'Blob', 'File', 'FileReader', 'alert', 'confirm', 'prompt', 'performance', 'getComputedStyle', 'addEventListener',
  'removeEventListener', 'innerWidth', 'innerHeight', 'devicePixelRatio', 'matchMedia', 'Audio', 'TextDecoder',
  'TextEncoder', 'crypto', 'caches', 'indexedDB', 'structuredClone', 'BroadcastChannel', 'ResizeObserver',
  'CSS', 'Event', 'KeyboardEvent', 'MouseEvent', 'DOMParser', 'XMLSerializer', 'HTMLElement', 'SVGElement',
  'scrollTo', 'open', 'close', 'screen', 'visualViewport', 'Path2D', 'OffscreenCanvas', 'createImageBitmap',
  'AbortController', 'Response', 'Request', 'Headers', 'FormData', 'URLSearchParams', 'queueMicrotask', 'atob', 'btoa',
  'getSelection', 'print', 'self', 'top', 'parent', 'frames', 'name', 'status', 'event', 'MutationObserver',
  'IntersectionObserver', 'Notification', 'speechSynthesis', 'AudioContext', 'webkitAudioContext', 'MediaSource'];

// Интерфейсу нельзя менять партию (G) напрямую: только через команды (js/engine/commands.js)
const NO_G_WRITES = [
  'error',
  {
    selector: "AssignmentExpression[left.type='MemberExpression'] > MemberExpression.left[object.name='G']",
    message: 'Интерфейс не меняет партию напрямую — используйте команду (runUiCommand).'
  },
  {
    selector: "AssignmentExpression > MemberExpression.left MemberExpression[object.name='G']",
    message: 'Интерфейс не меняет партию напрямую — используйте команду (runUiCommand).'
  },
  {
    selector: "UpdateExpression MemberExpression[object.name='G']",
    message: 'Интерфейс не меняет партию напрямую — используйте команду (runUiCommand).'
  }
];

export default [
  {
    files: ['js/**/*.js', 'data/factions.js', 'data/heroes.js', 'data/cards.js'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'script',
      globals: Object.fromEntries([...browser, ...gameGlobals()].map(n => [n, 'writable']))
    },
    rules: {
      'no-undef': 'error',
      'no-redeclare': 'off',
      'no-unreachable': 'error',
      'no-dupe-keys': 'error',
      'no-self-assign': 'error'
    }
  },
  {
    files: ['relay/src/*.js', 'tests/engine/*.mjs', 'tools/*.mjs'],
    ignores: ['relay/src/engine.gen.js'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: Object.fromEntries([...browser, 'process', 'WebSocketPair', 'globalThis'].map(n => [n, 'readonly'])) },
    rules: { 'no-undef': 'error', 'no-unreachable': 'error', 'no-dupe-keys': 'error' }
  },
  {
    files: ['js/ui/**/*.js', 'js/net.js', 'js/main.js'],
    rules: { 'no-restricted-syntax': NO_G_WRITES }
  }
];
