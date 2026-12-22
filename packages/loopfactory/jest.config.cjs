module.exports = {
  testEnvironment: 'jsdom',
  roots: ['<rootDir>/test'],
  testMatch: ['<rootDir>/test/**/*.spec.ts'],
  transform: {
    '^.+\\.ts$': ['ts-jest', {
      tsconfig: { target: 'ES2022', lib: ['ES2024', 'DOM'], module: 'CommonJS', moduleResolution: 'Node', strict: true,
        esModuleInterop: true, skipLibCheck: true, types: ['node', 'jest'] }
    }]
  }
}
