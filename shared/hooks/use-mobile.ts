import { useEffect, useState } from "react";

const MOBILE_BREAKPOINT = 768;

/**
 * Checks if the screen is mobile (equivalent to md in tailwind)
 * @returns Whether the screen is mobile
 */
export function useIsMobile() {
  const [isMobile, setIsMobile] = useState<boolean | undefined>(undefined);

  useEffect(() => {
    const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`);
    const onChange = () => {
      setIsMobile(window.innerWidth < MOBILE_BREAKPOINT);
    };
    mql.addEventListener("change", onChange);
    const t = window.setTimeout(() => {
      setIsMobile(window.innerWidth < MOBILE_BREAKPOINT);
    }, 0);
    return () => {
      window.clearTimeout(t);
      mql.removeEventListener("change", onChange);
    };
  }, []);

  return !!isMobile;
}
