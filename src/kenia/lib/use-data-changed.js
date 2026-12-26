import { useEffect, useRef } from "react";
import { DATA_CHANGED } from "./assistant-actions";

/** Recarrega a tela quando a Assistente Kênia altera dados. */
export function useDataChanged(reload) {
  const ref = useRef(reload);
  ref.current = reload;
  useEffect(() => {
    const handle = () => ref.current();
    window.addEventListener(DATA_CHANGED, handle);
    return () => window.removeEventListener(DATA_CHANGED, handle);
  }, []);
}
