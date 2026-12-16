// Test sunucusu: dosya değişince sayfayı yeniden yüklemez (testler bölünmesin).
import base from '../../vite.config.js';
export default { ...base, server: { hmr: false, watch: null } };
