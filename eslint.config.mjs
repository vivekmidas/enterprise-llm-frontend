import nextVitals from 'eslint-config-next/core-web-vitals';
import prettierConfig from 'eslint-config-prettier';

const eslintConfig = [
  {
    ignores: ['.next/**', 'node_modules/**', 'dist/**', '.vercel/**'],
  },
  ...nextVitals,
  prettierConfig,
];

export default eslintConfig;
