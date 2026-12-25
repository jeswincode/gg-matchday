import {auth} from '../firebase';
import { createResourceCache } from './resourceCache';

const VITE_ENV = import.meta.env || {};
export const API_URL = VITE_ENV.VITE_API_URL || 'http://localhost:5000/api';
export const communitiesPreview = VITE_ENV.VITE_V42_COMMUNITIES === 'true';
export const communitiesProduction = VITE_ENV.VITE_BALLERS_PUBLIC === 'true';
let activeWorkspace = null;
let publicWorkspace = false;

export function setMatchdayWorkspace(id, readOnly = false) {
  if (activeWorkspace !== id || publicWorkspace !== readOnly) invalidateResources();
  activeWorkspace = id;
  publicWorkspace = readOnly;
}

export function matchdayApiBase() {
  return activeWorkspace ? API_URL + '/workspaces/' + activeWorkspace : API_URL;
}

export function inPrivateWorkspace() {
  return Boolean(activeWorkspace);
}

function apiUrl(path) {
  return (/^\/(?:communities|workspaces|health|presence)(?:\/|\?|$)/.test(path) ? API_URL : matchdayApiBase()) + path;
}
const resources = createResourceCache();

function safeRequestPath(path) {
  return String(path || '').split('?')[0].slice(0, 200);
}

function e2eAuthHeaders() {
  if (!VITE_ENV.VITE_E2E_TEST_AUTH_SECRET) return {};
  const params = new URLSearchParams(window.location.search);
  const role = params.get('e2eRole') || VITE_ENV.VITE_E2E_TEST_ROLE || 'viewer';
  if (role === 'guest') return {};
  const playerId = params.get('e2ePlayerId') || VITE_ENV.VITE_E2E_TEST_PLAYER_ID || '';
  return {
    'X-E2E-Test-Token': VITE_ENV.VITE_E2E_TEST_AUTH_SECRET,
    'X-E2E-Test-Role': role,
    ...(playerId ? { 'X-E2E-Test-Player-Id': playerId } : {}),
  };
}

export class ApiError extends Error {
  constructor(message, {
    status = 0,
    method = 'GET',
    path = '',
    requestId = null,
    code = null,
    retryable = false,
    cause = undefined,
  } = {}) {
    super(message, cause ? { cause } : undefined);
    this.name = 'ApiError';
    this.status = status;
    this.method = String(method || 'GET').toUpperCase();
    this.path = safeRequestPath(path);
    this.requestId = requestId || null;
    this.code = code || null;
    this.retryable = Boolean(retryable);
  }

  toDiagnosticRecord() {
    return {
      name: this.name,
      status: this.status,
      method: this.method,
      path: this.path,
      requestId: this.requestId,
      code: this.code,
      retryable: this.retryable,
    };
  }
}

function genericMessageForStatus(status) {
  if (status === 401) return 'Your session may have expired. Please sign in again.';
  if (status === 403) return "You don't have permission to complete this action.";
  if (status === 404) return 'The requested item could not be found.';
  if (status === 408 || status === 504) return 'The request timed out. Please try again.';
  if (status === 429) return 'Too many requests. Please wait a moment and try again.';
  if (status >= 500) return "The server couldn't complete this request.";
  return 'Could not complete this request.';
}

function requestIdFrom(response, data) {
  return response.headers?.get?.('x-request-id') || data?.requestId || null;
}

function logApiFailure(error, event = 'request_failed') {
  // Never log authorization headers, tokens, request bodies, or query strings.
  console.error('[GG Matchday API]', { event, ...error.toDiagnosticRecord() });
}

export function invalidateResources(prefixes) {
  resources.invalidate(prefixes);
}

export function invalidate(path) {
  const family = path?.match(/^\/(clubs|notifications|chat)(\/|$)/)?.[1];
  invalidateResources(family ? ["/" + family] : undefined);
  window.dispatchEvent(new CustomEvent('gg-data-changed', { detail: { path } }));
}

export async function authenticatedFetch(url, options = {}) {
  const destination = url.startsWith(API_URL + '/') ? apiUrl(url.slice(API_URL.length)) : url;
  if (VITE_ENV.VITE_E2E_TEST_AUTH_SECRET) {
    return fetch(destination, { ...options, headers: { ...(options.headers || {}), ...e2eAuthHeaders() } });
  }
  if (!auth?.currentUser) throw new Error('Authentication required.');
  const token = await auth.currentUser.getIdToken();
  return fetch(destination, { ...options, headers: { ...(options.headers || {}), Authorization: `Bearer ${token}` } });
}

export async function api(path, { method = 'GET', body, signal, publicRead = false, headers, ...options } = {}) {
  const normalizedMethod = String(method || 'GET').toUpperCase();
  const platform = communitiesPreview || communitiesProduction;
  const user = auth?.currentUser;
  const testHeaders = e2eAuthHeaders();
  const publicPath = /^\/(?:players|matches|stats|news|weather|clubs|rating-explanations)(?:\/|\?|$)/.test(path);
  const anonymous = !activeWorkspace && normalizedMethod === 'GET' && (
    (publicWorkspace && publicPath) ||
    (publicRead && (!platform || (!user && Object.keys(testHeaders).length === 0)))
  );
  const destination = apiUrl(path);
  const identity = anonymous ? ['anonymous'] : testHeaders['X-E2E-Test-Role']
    ? ['test', testHeaders['X-E2E-Test-Role'], testHeaders['X-E2E-Test-Player-Id'] || '']
    : ['account', user?.uid || null];
  const key = JSON.stringify([identity, destination]);
  const load = async () => {
    const token = anonymous ? null : await user?.getIdToken();
    let response;
    try {
      response = await fetch(destination, {
        ...options,
        method: normalizedMethod,
        signal,
        headers: {
          ...headers,
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(anonymous ? {} : testHeaders),
        },
        ...(body !== undefined ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}),
      });
    } catch (cause) {
      if (cause?.name === 'AbortError') throw cause;
      const error = new ApiError('Unable to reach GG Matchday. Check your connection and try again.', {
        method: normalizedMethod,
        path,
        retryable: true,
        cause,
      });
      logApiFailure(error, 'network_failure');
      throw error;
    }

    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const requestId = requestIdFrom(response, data);
      const serverMessage = typeof data?.message === 'string' ? data.message.trim() : '';
      const genericServerMessages = new Set(['', 'Could not complete this request.', 'The request could not be completed.']);
      let message = genericServerMessages.has(serverMessage)
        ? genericMessageForStatus(response.status)
        : serverMessage;
      if (response.status >= 500 && requestId) message += ` Reference ID: ${requestId}`;
      const error = new ApiError(message, {
        status: response.status,
        method: normalizedMethod,
        path,
        requestId,
        code: data?.code,
        retryable: response.status === 408 || response.status === 429 || response.status >= 500,
      });
      if (response.status >= 500) logApiFailure(error);
      throw error;
    }

    if (anonymous && data === null) {
      throw new ApiError('Matchday data is temporarily unavailable.', {
        status: response.status, method: normalizedMethod, path, retryable: true,
      });
    }
    if (normalizedMethod !== 'GET' && path !== "/matches/detect" && !(/^\/matches\/[^/]+\/correction$/.test(path) && !body?.confirm)) {
      if (path.startsWith("/companion-game/")) invalidateResources(["/companion-game/leaderboard"]);
      else invalidate(path);
    }
    return data ?? {};
  };

  if (normalizedMethod !== 'GET') return load();
  const fresh = ['no-store', 'reload', 'no-cache'].includes(options.cache);
  // Callers with an abort signal or custom headers own their request lifecycle.
  // In particular, a manual fresh read must not resolve cached data or reuse
  // an older request, and neither may overwrite another request's cache.
  return resources.read(key, path, load, {
    share: !signal && !headers,
    store: !/^\/(chat|notifications)(?:[/?]|$)/.test(path),
    fresh,
  });
}
