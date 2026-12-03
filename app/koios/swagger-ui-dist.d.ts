declare module "swagger-ui-dist/swagger-ui-es-bundle.js" {
  /** The options of Swagger UI this site sets, see https://swagger.io/docs/open-source-tools/swagger-ui/usage/configuration/ */
  type Options = {
    url: string;
    domNode: HTMLElement;
    docExpansion?: "list" | "full" | "none";
    displayRequestDuration?: boolean;
    defaultModelsExpandDepth?: number;
    tryItOutEnabled?: boolean;
    validatorUrl?: string | null;
    onComplete?: () => void;
  };
  const SwaggerUI: (options: Options) => unknown;
  export default SwaggerUI;
}
