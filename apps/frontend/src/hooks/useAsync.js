import { useCallback, useEffect, useState } from "react";

// Loads data once and on demand. `reload()` refetches without clearing the
// current data, so lists do not flash back to a skeleton after an action.
export default function useAsync(loader, deps = []) {
  const [state, setState] = useState({ loading: true, error: "", data: null });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let active = true;
    setState((s) => ({ ...s, loading: true, error: "" }));
    loader()
      .then((data) => active && setState({ loading: false, error: "", data }))
      .catch((error) =>
        active && setState({ loading: false, error: error?.response?.data?.message || "Unable to load data", data: null }));
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload };
}
