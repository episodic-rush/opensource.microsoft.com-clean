//
// Copyright (c) Microsoft.
// Licensed under the MIT license. See LICENSE file in the project root for full license information.
//

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.spec.ts'],
    exclude: ['tests/a11y/**', 'node_modules/**'],
    testTimeout: 120000,
    hookTimeout: 300000,
    fileParallelism: false,
  },
});
