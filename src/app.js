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
  APP_NAME,
} from "./lib/config.js";
import checkRouter from "./app/check/index.js";
import { getLogger } from "@govuk-one-login/di-ipv-cri-common-express/lib/logger.js";

const logger = getLogger(`${APP_NAME}/app`);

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
  cookieOptions: { maxAge: SESSION_TTL },
  ...(SESSION_TABLE_NAME && { sessionStore: dynamoDBSessionStore }),
};

logger.debug(`Bootstrapping app`);

const { app, router } = await appSetup({
  config: { APP_ROOT: import.meta.dirname },
  port: false, /// Disabling the bootstrap starting the server.
  host: "0.0.0.0",
  session: sessionConfig,
  helmet: getHelmetConfig(),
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

logger.trace(`Configuring i18n`);

setI18n({
  router,
  config: {
    secure: true,
    cookieDomain: APP.FRONTEND_DOMAIN,
  },
});

logger.trace(`Setting language toggle`);
settings.setLanguageToggle({ app, showLanguageToggle: true });

logger.trace(`Setting device intelligence`);
settings.setDeviceIntelligence({
  app,
  deviceIntelligenceEnabled: true,
  deviceIntelligenceDomain: APP.DEVICE_INTELLIGENCE_DOMAIN,
});

logger.trace(`Configuring nunjucks view engine`);
app.set("view engine", "njk");

logger.trace(`Configuring paths for backend private API`);
setAPIConfig({
  app,
  baseUrl: API.BASE_URL,
  sessionPath: API.PATHS.SESSION,
  authorizationPath: API.PATHS.AUTHORIZATION,
});

logger.trace(`Configuring OAuth paths`);
setOAuthPaths({ app, entryPointPath: APP.PATHS.CHECK });

logger.trace(`Configuring Google Tag Manager`);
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

logger.debug(`Applying frontend-ui middlewares`);

logger.trace(`Applying frontend-ui getGTM`);
router.use(locals.getGTM);

logger.trace(`Applying frontend-ui getLanguageToggle`);
router.use(locals.getLanguageToggle);

logger.trace(`Applying frontend-ui middleware identity bypass`);
router.use(frontendUiMiddlewareIdentityBypass);

// Installs the `ctx` render-context accessor and the recursiveRender-wrapped
// `translate` on res.locals. These were previously provided by hmpo-components'
// locals middleware, which di-ipv-cri-common-express wired up automatically only
// when hmpo-components was installed. With hmpo-components removed, frontend-ui's
// localsMiddleware is the functionally identical replacement and must be wired up
// explicitly so the frontend-ui form/submit/radios macros (which call ctx(...))
// continue to render.
logger.trace(`Applying frontend-ui locals middleware`);
router.use(localsMiddleware(app, app.get("nunjucks")));

logger.trace(`Applying frontend-ui getDeviceIntelligence`);
router.use(locals.getDeviceIntelligence);

logger.trace(`Applying scenario header middleware`);
router.use(setScenarioHeader);

logger.trace(`Applying custom fetch middleware`);
router.use(customFetchMiddleware);

logger.trace(`Applying OAuth router`);
router.use("/oauth2", oauth2Router);

logger.trace({ route: APP.PATHS.CHECK }, `Registering NINo check page`);
router.use(APP.PATHS.CHECK, checkRouter);

logger.trace(`Applying error redirect middleware`);
router.use(redirectAsErrorToCallback);

/* Server configuration */
logger.debug(`Triggering app.listen()`);
const server = app.listen(PORT);
logger.info(`Listening on port ${PORT}`);

// AWS recommends the keep-alive duration of the target is longer than the idle timeout value of the load balancer (default 60s)
// to prevent possible 502 errors where the target connection has already been closed
// https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-troubleshooting.html#http-502-issues
logger.trace(`Setting keepAliveTimeout`);
server.keepAliveTimeout = 65000;

// Handles graceful shutdown of the NODE service, so that if the container is killed by a SIGTERM, it finishes processing existing connections before the server shuts down.
process.on("SIGTERM", () => {
  logger.info("SIGTERM signal received: closing HTTP server");
  server.close((err) => {
    if (err) {
      logger.info(
        `Error while calling server.close() occurred: ${err.message}`
      );
    } else {
      logger.info("HTTP server closed");
    }

    process.exit(0);
  });
});
