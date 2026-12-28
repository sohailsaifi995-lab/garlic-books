"use client";

import { useEffect } from "react";

/** The page loads in two steps, so the browser misses the #dates part of the link. Go there once it is ready. */
export function ScrollToDates({ range }: { range: string }) {
  useEffect(() => {
    if (window.location.hash === "#dates") document.getElementById("dates")?.scrollIntoView();
  }, [range]);
  return null;
}
