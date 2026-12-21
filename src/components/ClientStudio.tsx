"use client";

import dynamic from "next/dynamic";

// The studio reads localStorage/navigator on first render and draws on a canvas: client only.
const Studio = dynamic(() => import("./Studio"), {
  ssr: false,
  loading: () => <div className="boot" />,
});

export default function ClientStudio({ fontFamily }: { fontFamily: string }) {
  return <Studio fontFamily={fontFamily} />;
}
