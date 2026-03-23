import resolve from '@rollup/plugin-node-resolve';
import commonjs from '@rollup/plugin-commonjs';

export default [
  // ESM build — browsers and modern Node.js (type: "module")
  {
    input:   'src/index.js',
    output: {
      file:                 'dist/nerve.esm.js',
      format:               'es',
      sourcemap:            true,
      inlineDynamicImports: true,
    },
    plugins: [
      resolve({ browser: true }),
      commonjs(),
    ],
    external: [],
  },

  // CJS build — older Node.js / require() interop
  {
    input:   'src/index.js',
    output: {
      file:                 'dist/nerve.cjs.js',
      format:               'cjs',
      exports:              'named',
      sourcemap:            true,
      inlineDynamicImports: true,
    },
    plugins: [
      resolve({ browser: false, preferBuiltins: true }),
      commonjs(),
    ],
    external: [],
  },
];
