import { useEffect } from "react";

/** Names the browser tab after the page, for pages whose name arrives after loading. */
export function usePageTitle(name?: string | null) {
  useEffect(() => {
    if (name) document.title = `${name} · Sticks & Clay`;
  }, [name]);
}
