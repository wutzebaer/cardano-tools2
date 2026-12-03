"use client";

import { Loading, Notice } from "@components/ui";
import { useEffect, useRef, useState } from "react";
import "swagger-ui-dist/swagger-ui.css";
import "./koios.css";

/** The description of the API, written by scripts/koios-spec.sh. */
const SPEC_URL = "/specs/koios.yaml";

/** Swagger UI with the API of our Koios instance: every endpoint can be tried from the page. */
export default function KoiosDocs() {
  const node = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => {
    let active = true;
    // Swagger UI brings its own dark colors, switched on by this class
    document.documentElement.classList.add("dark-mode");
    // loaded here and not with the page: it is large and only works in the browser
    import("swagger-ui-dist/swagger-ui-es-bundle.js")
      .then(({ default: SwaggerUI }) => {
        if (!active || !node.current) return;
        SwaggerUI({
          url: SPEC_URL,
          domNode: node.current,
          docExpansion: "none",
          displayRequestDuration: true,
          defaultModelsExpandDepth: 0,
          tryItOutEnabled: true,
          // no description is sent to the validator of swagger.io
          validatorUrl: null,
          onComplete: () => active && setState("ready"),
        });
      })
      .catch(() => active && setState("failed"));
    return () => {
      active = false;
      document.documentElement.classList.remove("dark-mode");
    };
  }, []);

  return (
    <>
      {state === "loading" ? <Loading>Loading the API description</Loading> : null}
      {state === "failed" ? <Notice tone="warning">The API description could not be loaded. Please reload the page.</Notice> : null}
      <div ref={node} className="koios-docs" />
    </>
  );
}
