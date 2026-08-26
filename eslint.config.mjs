import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const nextVitalsWithOverrides = nextVitals.map((config) => {
  if (!config.plugins?.['react-hooks']) return config;

  return {
    ...config,
    rules: {
      ...config.rules,
      // Next 16 / eslint-plugin-react-hooks v6 compiler rules flag legacy
      // synchronous state initialization patterns. Keep them visible as warnings.
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/purity': 'warn',
    },
  };
});

export default defineConfig([
  ...nextVitalsWithOverrides,
  ...nextTs,
  {
    // Electron 主进程是纯 Node CJS 代码，不适用 React/浏览器规则
    files: ['desktop/**/*.js'],
    languageOptions: {
      globals: {
        require: 'readonly',
        process: 'readonly',
        __dirname: 'readonly',
        module: 'readonly',
        console: 'readonly',
        Buffer: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
      },
    },
    rules: {
      '@typescript-eslint/no-var-requires': 'off',
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
  globalIgnores([
    '.next/**',
    'node_modules/**',
    'out/**',
    'build/**',
    'release/**',
    'next-env.d.ts',
    '*.log',
    'tsconfig.tsbuildinfo',
  ]),
]);
