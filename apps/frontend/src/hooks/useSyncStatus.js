import { useEffect, useState } from "react";
import { getStatus, outbox, subscribeStatus } from "../offline/manager";

/** Live sync status plus the full outbox listing (for the review panel). */
export default function useSyncStatus({ withItems = false } = {}) {
  const [status, setStatus] = useState(getStatus());
  const [items, setItems] = useState([]);
  useEffect(() => subscribeStatus(setStatus), []);
  useEffect(() => {
    if (!withItems) return undefined;
    let active = true;
    const refresh = () => outbox.list().then((list) => { if (active) setItems(list); });
    refresh();
    const off = outbox.subscribe(refresh);
    return () => { active = false; off(); };
  }, [withItems]);
  return { ...status, items };
}
