import wizard from "hmpo-form-wizard";
import { createPersonalDataHeaders } from "@govuk-one-login/frontend-passthrough-headers";
import { API, APP_NAME } from "../../../lib/config.js";
import { getLogger } from "@govuk-one-login/di-ipv-cri-common-express/lib/logger.js";

const logger = getLogger(
  `${APP_NAME}/app/check/controllers/enter-national-insurance-number`
);

const BaseController = wizard.Controller;
const {
  BASE_URL,
  PATHS: { CHECK },
} = API;

class EnterNationalInsuranceNumberController extends BaseController {
  async saveValues(req, res, callback) {
    logger.debug(`Saving form values for national insurance number page`);

    req.session.redirectToRetry = false;
    super.saveValues(req, res, async () => {
      try {
        const headers = {
          "session-id": req.session.tokenId,
          ...createPersonalDataHeaders(`${BASE_URL}${CHECK}`, req),
        };

        const nino = req.sessionModel
          .get("nationalInsuranceNumber")
          .replaceAll(" ", "")
          .toUpperCase();

        logger.trace(
          { nino: { length: nino.length } },
          `Retrieved national insurance number`
        );

        logger.debug(
          { endpoint: CHECK },
          `Invoking check (${CHECK}) endpoint with national insurance number`
        );

        const response = await req.customFetch(CHECK, {
          method: "POST",
          jsonBody: {
            nino,
          },
          headers,
        });

        if (response.status === 200) {
          const body = await response.json();
          logger.trace(
            { body, status: response.status },
            `Successful response`
          );
          if (body?.requestRetry === true) {
            logger.trace(`Setting req.session.redirectToRetry=true`);
            req.session.redirectToRetry = true;
          }
        }

        callback();
      } catch (err) {
        logger.debug(
          { error: { name: err.name } },
          `Error thrown when calling check endpoint`
        );
        if (err) {
          logger.trace(
            {
              error: err,
              callback: { truthy: Boolean(callback), type: typeof callback },
            },
            `Check endpoint error`
          );
          callback(err);
        }
      }
    });
  }

  hasRedirectToRetryShowing(req) {
    logger.trace(
      {
        redirectToRetry: req.session?.redirectToRetry,
        sessionPresent: Boolean(req.session),
      },
      `Checking req.session.redirectToRetry`
    );
    return req.session?.redirectToRetry;
  }
}

export default EnterNationalInsuranceNumberController;
