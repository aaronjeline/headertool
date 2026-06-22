import { useCallback, useReducer } from "react";

// Undo/redo history. `set` commits a discrete change (undoable step); `replace`
// mutates the present without a new step (for live drag frames); `checkpoint`
// snapshots the present before a transient sequence so a single undo reverts it.

interface State<T> {
  past: T[];
  present: T;
  future: T[];
}

type Action<T> =
  | { type: "set"; next: T }
  | { type: "replace"; next: T }
  | { type: "checkpoint" }
  | { type: "undo" }
  | { type: "redo" };

const CAP = 100;

function reducer<T>(s: State<T>, a: Action<T>): State<T> {
  switch (a.type) {
    case "set":
      return { past: [...s.past, s.present].slice(-CAP), present: a.next, future: [] };
    case "replace":
      return { ...s, present: a.next };
    case "checkpoint":
      return { past: [...s.past, s.present].slice(-CAP), present: s.present, future: [] };
    case "undo": {
      if (s.past.length === 0) return s;
      const prev = s.past[s.past.length - 1];
      return { past: s.past.slice(0, -1), present: prev, future: [s.present, ...s.future] };
    }
    case "redo": {
      if (s.future.length === 0) return s;
      const next = s.future[0];
      return { past: [...s.past, s.present], present: next, future: s.future.slice(1) };
    }
  }
}

export function useHistory<T>(initial: T) {
  const [state, dispatch] = useReducer(reducer<T>, { past: [], present: initial, future: [] });
  return {
    present: state.present,
    set: useCallback((next: T) => dispatch({ type: "set", next }), []),
    replace: useCallback((next: T) => dispatch({ type: "replace", next }), []),
    checkpoint: useCallback(() => dispatch({ type: "checkpoint" }), []),
    undo: useCallback(() => dispatch({ type: "undo" }), []),
    redo: useCallback(() => dispatch({ type: "redo" }), []),
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
  };
}
