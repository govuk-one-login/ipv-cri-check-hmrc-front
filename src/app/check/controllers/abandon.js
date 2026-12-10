import wizard from "hmpo-form-wizard";
import { createPersonalDataHeaders } from "@govuk-one-login/frontend-passthrough-headers";
import { API, APP_NAME } from "../../../lib/config.js";
import { getLogger } from "@govuk-one-login/di-ipv-cri-common-express/lib/logger.js";

const logger = getLogger(`${APP_NAME}/app/check/controllers/abandon`);

const BaseController = wizard.Controller;
const {
  BASE_URL,
  PATHS: { ABANDON },
} = API;

class AbandonController extends BaseController {
  async saveValues(req, res, callback) {
    logger.debug(`Executing saveValues() for abandon page`);
    try {
      const headers = {
        "session-id": req.session.tokenId,
        "Content-Type": "application/json",
        ...createPersonalDataHeaders(`${BASE_URL}${ABANDON}`, req),
      };

      logger.debug({ endpoint: ABANDON }, `Invoking ${ABANDON} endpoint`);

      await req.customFetch(ABANDON, {
        method: "POST",
        jsonBody: {},
        headers,
      });

      logger.debug(`Abandon endpoint invoked successfully`);
      super.saveValues(req, res, async () => callback());
    } catch (err) {
      logger.debug(
        {
          error: { name: err.name },
        },
        `Error thrown when invoking abandon endpoint`
      );

      if (err) {
        logger.trace(
          {
            error: err,
            callback: { truthy: Boolean(callback), type: typeof callback },
          },
          `Abandon endpoint error`
        );
        callback(err);
      }
    }
  }
}

export default AbandonController;
