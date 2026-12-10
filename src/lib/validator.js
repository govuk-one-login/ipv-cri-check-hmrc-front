import { getLogger } from "@govuk-one-login/di-ipv-cri-common-express/lib/logger.js";
import { APP_NAME } from "./config.js";

const logger = getLogger(`${APP_NAME}/lib/validator`);

export const isValidNino = (value) => {
  logger.trace(`Validating NINo`);
  const formattedValue = value.replaceAll(" ", "").toUpperCase();

  const formatRegex = /^[A-Z]{2}\d{6}[A-Z]$/i;
  return formatRegex.test(formattedValue);
};

export const invalidCharacters = (value) => {
  logger.trace(`Checking for invalid characters`);
  const formattedValue = value.replaceAll(" ", "").toUpperCase();

  const prefixInvalid = /^(?:BG|GB|KN|NK|NT|TN|ZZ)/.test(formattedValue);
  const firstLetterInvalid = /^[DFIQUV][A-Z]/.test(formattedValue);
  const secondLetterInvalid = /^[A-Z][DFIQUVO]/.test(formattedValue);
  const lastLetterInvalid = /[A-Z]{2}\d{6}[^ABCD]$/.test(formattedValue);

  const isValid = !(
    prefixInvalid ||
    firstLetterInvalid ||
    secondLetterInvalid ||
    lastLetterInvalid
  );

  logger.debug(
    {
      matches: {
        overall: isValid,
        prefixInvalid,
        firstLetterInvalid,
        secondLetterInvalid,
        lastLetterInvalid,
      },
    },
    `Checked NINo for invalid characters`
  );

  return isValid;
};
