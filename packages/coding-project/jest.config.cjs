module.exports = {
  testEnvironment: 'node',
  modulePathIgnorePatterns: ['<rootDir>/dist/'],
  testMatch: ['<rootDir>/src/**/*.spec.ts'],
  transform: {
    '^.+\\.tsx?$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.spec.json' }],
    '^.+\\.m?js$': '<rootDir>/../../tools/jest-esm-transform.cjs'
  },
  transformIgnorePatterns: ['/node_modules/(?!lodash-es/|@xpert-ai/chatkit-types/|\\.pnpm/(lodash-es|@xpert-ai\\+chatkit-types)@)']
}
