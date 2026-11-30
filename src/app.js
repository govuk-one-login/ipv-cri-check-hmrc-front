import "express";
import "express-async-errors";

import path from "node:path";
import { fileURLToPath } from "node:url";
import session from "express-session";
import { DynamoDB } from "@aws-sdk/client-dynamodb";
import connectDynamoDB from "connect-dynamodb";
import {
  getHelmetConfig,
  frontendUiMiddlewareIdentityBypass,
  localsMiddleware,
  locals,
  settings,
} from "@govuk-one-login/frontend-ui";
import { appSetup } from "@govuk-one-login/di-ipv-cri-common-express/bootstrap/index.js";
import { customFetchMiddleware } from "@govuk-one-login/di-ipv-cri-common-express/lib/custom-fetch.js";
import { setProtocolHeader } from "@govuk-one-login/di-ipv-cri-common-express/lib/headers.js";
import { setI18n } from "@govuk-one-login/di-ipv-cri-common-express/lib/i18next/index.js";
import { setScenarioHeader } from "@govuk-one-login/di-ipv-cri-common-express/lib/scenario-headers.js";
import { getRedisConfig } from "@govuk-one-login/di-ipv-cri-common-express/lib/redis.js";
import { oauth2Router } from "@govuk-one-login/di-ipv-cri-common-express/routes/oauth2/index.js";
import { redirectAsErrorToCallback } from "@govuk-one-login/di-ipv-cri-common-express/lib/error-handling.js";
import { frontendVitalSignsInitFromApp } from "@govuk-one-login/frontend-vital-signs";

import { setAPIConfig, setOAuthPaths } from "./lib/settings.js";
import {
  API,
  APP,
  AWS_REGION,
  PORT,
  SESSION_SECRET,
  SESSION_TABLE_NAME,
  SESSION_TTL,
  OVERLOAD_PROTECTION,
} from "./lib/config.js";
import checkRouter from "./app/check/index.js";

const DynamoDBStore = connectDynamoDB(session);

const dynamodb = new DynamoDB({
  region: AWS_REGION,
});

const dynamoDBSessionStore = new DynamoDBStore({
  client: dynamodb,
  table: SESSION_TABLE_NAME,
});

const sessionConfig = {
  cookieName: "service_session",
  secret: SESSION_SECRET,
  cookieOptions: {
    maxAge: SESSION_TTL,
    sameSite: "lax",
    ...(process.env.SESSION_COOKIE_SECURE === "false" && { secure: false }),
    ...(process.env.SESSION_COOKIE_DOMAIN && { domain: process.env.SESSION_COOKIE_DOMAIN }),
  },
  ...(SESSION_TABLE_NAME && { sessionStore: dynamoDBSessionStore }),
};

const disableUpgradeInsecure = process.env.DISABLE_UPGRADE_INSECURE_REQUESTS === "true";
const baseHelmetConfig = getHelmetConfig();

const helmetConfig = disableUpgradeInsecure
  ? {
      ...baseHelmetConfig,
      contentSecurityPolicy: {
        directives: {
          ...baseHelmetConfig.contentSecurityPolicy.directives,
          "upgrade-insecure-requests": null,
        },
      },
    }
  : baseHelmetConfig;

const { app, router } = await appSetup({
  config: { APP_ROOT: import.meta.dirname },
  port: false, /// Disabling the bootstrap starting the server.
  host: "0.0.0.0",
  session: sessionConfig,
  helmet: helmetConfig,
  redis: SESSION_TABLE_NAME ? false : getRedisConfig(),
  urls: {
    public: "/public",
  },
  publicDirs: ["../dist/public"],
  views: [
    fileURLToPath(
      import.meta
        .resolve("@govuk-one-login/di-ipv-cri-common-express/components")
    ),
    path.resolve("node_modules/@govuk-one-login/"),
    "views",
  ],
  translation: {
    allowedLangs: ["en", "cy"],
    fallbackLang: ["en"],
  },
  middlewareSetupFn: (app) => {
    frontendVitalSignsInitFromApp(app, {
      interval: 60000,
      logLevel: "info",
      metrics: [
        "requestsPerSecond",
        "avgResponseTime",
        "maxConcurrentConnections",
        "eventLoopDelay",
        "eventLoopUtilization",
      ],
      staticPaths: [
        /^\/assets\/.*/,
        "/ga4-assets",
        "/javascript",
        "/javascripts",
        "/images",
        "/stylesheets",
      ],
    });
    app.use(setProtocolHeader);
  },
  overloadProtection: OVERLOAD_PROTECTION,
  dev: true,
});

setI18n({
  router,
  config: {
    secure: true,
    cookieDomain: APP.FRONTEND_DOMAIN,
  },
});
// Common express relies on 0/1 strings
settings.setLanguageToggle({ app, showLanguageToggle: true });

settings.setDeviceIntelligence({
  app,
  deviceIntelligenceEnabled: true,
  deviceIntelligenceDomain: APP.DEVICE_INTELLIGENCE_DOMAIN,
});

app.set("view engine", "njk");

setAPIConfig({
  app,
  baseUrl: API.BASE_URL,
  sessionPath: API.PATHS.SESSION,
  authorizationPath: API.PATHS.AUTHORIZATION,
});

setOAuthPaths({ app, entryPointPath: APP.PATHS.CHECK });

settings.setGTM({
  app,
  analyticsCookieDomain: APP.FRONTEND_DOMAIN,
  ga4Enabled: true,
  ga4ContainerId: APP.GTM.GA4_CONTAINER_ID,
  analyticsDataSensitive: false,
  ga4PageViewEnabled: true,
  ga4FormResponseEnabled: true,
  ga4FormErrorEnabled: true,
  ga4FormChangeEnabled: true,
  ga4NavigationEnabled: true,
  ga4SelectContentEnabled: true,
});

router.use(locals.getGTM);
router.use(locals.getLanguageToggle);
router.use(frontendUiMiddlewareIdentityBypass);
// Installs the `ctx` render-context accessor and the recursiveRender-wrapped
// `translate` on res.locals. These were previously provided by hmpo-components'
// locals middleware, which di-ipv-cri-common-express wired up automatically only
// when hmpo-components was installed. With hmpo-components removed, frontend-ui's
// localsMiddleware is the functionally identical replacement and must be wired up
// explicitly so the frontend-ui form/submit/radios macros (which call ctx(...))
// continue to render.
router.use(localsMiddleware(app, app.get("nunjucks")));
router.use(locals.getDeviceIntelligence);
router.use(setScenarioHeader);
router.use(customFetchMiddleware);

router.use("/oauth2", oauth2Router);

router.use(APP.PATHS.CHECK, checkRouter);

router.use(redirectAsErrorToCallback);

/* Server configuration */
const server = app.listen(PORT);

// AWS recommends the keep-alive duration of the target is longer than the idle timeout value of the load balancer (default 60s)
// to prevent possible 502 errors where the target connection has already been closed
// https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-troubleshooting.html#http-502-issues
server.keepAliveTimeout = 65000;

// Handles graceful shutdown of the NODE service, so that if the container is killed by a SIGTERM, it finishes processing existing connections before the server shuts down.
process.on("SIGTERM", () => {
  console.log("SIGTERM signal received: closing HTTP server");
  server.close((err) => {
    if (err) {
      console.log(
        `Error while calling server.close() occurred: ${err.message}`
      );
    } else {
      console.log("HTTP server closed");
    }

    process.exit(0);
  });
});
