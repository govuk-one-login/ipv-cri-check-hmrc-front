import { APP_NAME } from "./config.js";
import { getLogger } from "@govuk-one-login/di-ipv-cri-common-express/lib/logger.js";

const logger = getLogger(`${APP_NAME}/lib/settings`);

export const setAPIConfig = ({
  app,
  baseUrl,
  sessionPath,
  authorizationPath,
}) => {
  logger.trace(
    { config: { baseUrl, sessionPath, authorizationPath } },
    `Setting API config`
  );
  app.set("API.BASE_URL", baseUrl);
  app.set("API.PATHS.SESSION", sessionPath);
  app.set("API.PATHS.AUTHORIZATION", authorizationPath);
};

export const setOAuthPaths = ({ app, entryPointPath }) => {
  logger.trace({ config: entryPointPath }, `Setting OAuth paths`);
  app.set("APP.PATHS.ENTRYPOINT", entryPointPath);
};
