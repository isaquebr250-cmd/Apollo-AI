export interface Store<T> {
  getState: () => T;
  setState: (partial: Partial<T> | ((state: T) => Partial<T>)) => void;
  subscribe: (listener: (state: T) => void) => () => void;
  load: () => void;
  persist: () => void;
}

export function createStore<T>(key: string, initialState: T): Store<T> {
  let state = { ...initialState };
  const listeners = new Set<(state: T) => void>();
  const storageKey = `apollo_${key}`;
  
  function load() {
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        const parsed = JSON.parse(stored);
        state = { ...initialState, ...parsed };
        notify();
      }
    } catch (e) {
      console.warn(`[Store] Failed to load ${key}:`, e);
    }
  }
  
  function persist() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch (e) {
      console.warn(`[Store] Failed to persist ${key}:`, e);
    }
  }
  
  function notify() {
    listeners.forEach(fn => fn(state));
  }
  
  return {
    getState: () => state,
    setState: (partial) => {
      const next = typeof partial === 'function' ? partial(state) : partial;
      state = { ...state, ...next };
      persist();
      notify();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    load,
    persist
  };
}

// Derived store helper
export function derived<T, U>(store: Store<T>, selector: (state: T) => U): { get: () => U; subscribe: (fn: (value: U) => void) => () => void } {
  let currentValue = selector(store.getState());
  const listeners = new Set<(value: U) => void>();
  
  const unsubscribe = store.subscribe((state) => {
    const nextValue = selector(state);
    if (nextValue !== currentValue) {
      currentValue = nextValue;
      listeners.forEach(fn => fn(currentValue));
    }
  });
  
  return {
    get: () => currentValue,
    subscribe: (fn) => {
      listeners.add(fn);
      return () => { listeners.delete(fn); if (listeners.size === 0) unsubscribe(); };
    }
  };
}