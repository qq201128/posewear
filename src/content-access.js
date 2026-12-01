'use strict';
(function () {
  // Keep the established pose categories aligned with assets.Adult in the Go pipeline.
  function isAdult(item) {
    if (!item) return false;
    if (item.a === true || item.a === 1 || item.a === '1') return true;
    return Array.isArray(item.angles) && (
      item.line === '双人互动' || item.line === '全身·性感' ||
      item.cat === '挤胸·乳沟' || item.cat === '性感·大胆'
    );
  }
  if (typeof module !== 'undefined' && module.exports) module.exports.isAdult = isAdult;
  else window.PoseWearContentAccess = {isAdult};
})();
