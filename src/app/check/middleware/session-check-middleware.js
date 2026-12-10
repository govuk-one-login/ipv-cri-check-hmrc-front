import { getLogger } from "@govuk-one-login/di-ipv-cri-common-express/lib/logger.js";
import { APP_NAME } from "../../../lib/config.js";

const logger = getLogger(
  `${APP_NAME}/app/check/middleware/session-check-middleware`
);

export const sessionCheckMiddleware = async (req, res, next) => {
  logger.trace(`Checking user session`);
  if (!req.session?.tokenId || !req.session?.authParams) {
    logger.error(
      {
        sessionPresent: Boolean(req.session),
        authParamsPresent: Boolean(req.session?.authParams),
        tokenIdPresent: Boolean(req.session?.tokenId),
      },
      "This request does not have the expected session data, unable to proceed."
    );
    const err = new Error("Request is missing session data");
    err.status = 401;
    err.code = "MISSING_SESSION_DATA";
    logger.trace({ error: err }, `Invoking callback with error`);
    next(err);
  } else {
    logger.trace(
      {
        sessionPresent: Boolean(req.session),
        authParamsPresent: Boolean(req.session?.authParams),
        tokenIdPresent: Boolean(req.session?.tokenId),
      },
      `Session is valid. Passing to the next middleware.`
    );
    next();
  }
};
