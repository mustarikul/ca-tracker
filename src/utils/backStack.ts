import {useEffect, useRef} from 'react';

type BackHandler = () => void;

const stack: {id: symbol; handler: BackHandler}[] = [];

export function pushBackHandler(handler: BackHandler): () => void {
  const id = Symbol('back');
  stack.push({id, handler});
  return () => {
    const idx = stack.findIndex((item) => item.id === id);
    if (idx !== -1) stack.splice(idx, 1);
  };
}

export function runTopBackHandler(): boolean {
  if (stack.length === 0) return false;
  const top = stack[stack.length - 1];
  top.handler();
  return true;
}

/**
 * Registers a close callback with the global LIFO back stack so Android hardware/gesture
 * back closes modals, pickers, and detail sheets before navigating tabs or exiting.
 */
export function useBackHandler(active: boolean, onBack: () => void) {
  const ref = useRef(onBack);
  ref.current = onBack;

  useEffect(() => {
    if (!active) return;
    return pushBackHandler(() => ref.current());
  }, [active]);
}
