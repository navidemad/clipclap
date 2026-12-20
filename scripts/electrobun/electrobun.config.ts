export default {
  app: { name: 'ClipClapLab', identifier: 'fr.clipclap.lab', version: '0.0.1' },
  build: { bun: { entrypoint: 'main.ts' }, mac: { bundleCEF: false }, win: { bundleCEF: false } },
};
