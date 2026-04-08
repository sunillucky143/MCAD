/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/__tests__'],
  moduleNameMapper: {
    '^@mcp-cad/shared-types$': '<rootDir>/../shared-types/src',
    '^@mcp-cad/event-bus$': '<rootDir>/../event-bus/src',
  },
  transformIgnorePatterns: ['/node_modules/(?!uuid)'],
  transform: {
    '^.+\\.tsx?$': 'ts-jest',
    '^.+\\.jsx?$': ['ts-jest', { useESM: false }],
  },
};
