const globals = require("globals");
module.exports = [
  {
    files: ["**/*.js", "**/*.jsx"],
    languageOptions: {
      globals: { ...globals.node, ...globals.browser, ...globals.jest },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { react: require("eslint-plugin-react") },
    rules: {
      "no-undef": "error",
      "no-unused-vars": [
        "error",
        { args: "none", varsIgnorePattern: "^React$" },
      ],
      "react/jsx-uses-vars": "error",
    },
  },
];
