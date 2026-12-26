/**
 * Read-only snapshot of reference data. Successful GETs are copied into
 * IndexedDB; when the network is unreachable the last copy is served and the
 * app is told it is looking at possibly outdated data (response.stale = true).
 * Only whitelisted, non-sensitive-by-nature academy lists are cached.
 */
export const CACHEABLE = /^\/(players|teams|matches|tournaments|attendance)(\/|\?|$)/;

export const cacheKey = (config) => {
  const params = config.params ? JSON.stringify(config.params) : "";
  return `GET ${config.url}${params}`;
};

export const shouldCache = (config) =>
  String(config?.method || "get").toLowerCase() === "get" && CACHEABLE.test(config?.url || "");

export function installReadCache(api, { save, load, setStale }) {
  api.interceptors.response.use(
    (response) => {
      if (shouldCache(response.config)) {
        save(cacheKey(response.config), response.data);
        setStale(false);
      }
      return response;
    },
    async (error) => {
      const { config } = error;
      if (error.response || !config || !shouldCache(config)) return Promise.reject(error);
      const snap = await load(cacheKey(config));
      if (!snap) return Promise.reject(error);
      setStale(true);
      return { data: snap.value, status: 200, statusText: "OK (offline snapshot)", headers: {}, config, request: null, stale: true, savedAt: snap.savedAt };
    },
  );
}
