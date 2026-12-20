/* Preserve the CommonJS API for existing voice clients and regression tests.
 * The React entry imports the same modules directly via Vite. */
if (typeof module !== 'undefined') {
  module.exports = {
    create: require('../web/src/services/voice/call.mjs').create,
    iceConfig: require('../shared/ice.mjs').iceConfig,
  };
}
