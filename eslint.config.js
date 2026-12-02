// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ["dist/*"],
    rules: {
      // "@env" is a virtual module provided by the react-native-dotenv Babel
      // plugin (declared for TypeScript in env.d.ts); it is not a real
      // package, so the import resolver cannot find it.
      "import/no-unresolved": ["error", { ignore: ["^@env$"] }],
    },
  },
]);
