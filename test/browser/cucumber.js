import "dotenv/config";

const useLocalApi = process.env.USE_LOCAL_API !== "false";

export default {
  paths: ["./features/**/**.feature"],
  import: ["./support/**/*.js", "./step_definitions/**/*.js", "./pages/*.js"],
  tags: useLocalApi ? "not @skip and not @deployed-stack-only" : "not @skip",
  format: ["pretty"],
};
