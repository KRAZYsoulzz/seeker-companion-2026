const fs = require('fs');
const dir = './dist/_expo/static/js/web/';

console.log('[SeekerCompanion] Scanning for import.meta syntax in built JS files...');

try {
  const files = fs.readdirSync(dir);
  for (const f of files) {
    if (f.endsWith('.js')) {
      const filePath = dir + f;
      let content = fs.readFileSync(filePath, 'utf8');
      
      // Safely transform modern import.meta logic for legacy bundling
      const hasMeta = content.includes('import.meta');
      if (hasMeta) {
        content = content.replace(/import\.meta\.env\b/g, "{MODE: 'production'}");
        content = content.replace(/import\.meta\b/g, "{}");
        fs.writeFileSync(filePath, content);
        console.log(`[SeekerCompanion] Patched -> ${f}`);
      }
    }
  }
  console.log('[SeekerCompanion] Web deployment patch complete. Ready for Netlify!');
} catch (e) {
  console.log('[SeekerCompanion] Error patching web output (this is normal if not running a web build):', e.message);
}
