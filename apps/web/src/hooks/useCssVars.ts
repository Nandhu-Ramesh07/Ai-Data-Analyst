import { useEffect, useState } from "react";

function read(names: string[]): Record<string, string> {
  const style = getComputedStyle(document.documentElement);
  return Object.fromEntries(names.map((name) => [name, style.getPropertyValue(name).trim()]));
}

/**
 * Resolves CSS custom properties to concrete values (SVG presentation attributes
 * such as chart fills can't use var()) and re-reads them when the theme flips.
 */
export function useCssVars(names: string[]): Record<string, string> {
  const key = names.join(",");
  const [values, setValues] = useState(() => read(names));

  useEffect(() => {
    const list = key.split(",");
    setValues(read(list));
    const observer = new MutationObserver(() => setValues(read(list)));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, [key]);

  return values;
}
