import { escapeHtml } from '../utils.js';

export const loadingState = () =>
  `<div class="state" role="status"><span class="spinner" aria-hidden="true"></span>Loading</div>`;

export const emptyState = (title, hint = '') =>
  `<div class="state"><p class="state-title">${escapeHtml(title)}</p>${hint ? `<p>${escapeHtml(hint)}</p>` : ''}</div>`;

export const errorState = (message) =>
  `<div class="state state-error" role="alert"><p class="state-title">Something went wrong</p><p>${escapeHtml(message)}</p></div>`;
