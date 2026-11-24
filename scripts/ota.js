const { spawnSync } = require('child_process');

const message = process.argv.slice(2).join(' ').trim();
if (!message) {
  console.error('Usage: npm run ota -- "Your update description"');
  process.exit(1);
}

for (const branch of ['preview', 'production']) {
  console.log(`\nPublishing OTA update to "${branch}" branch...`);
  const res = spawnSync(
    'npx',
    ['eas', 'update', '--branch', branch, '--message', JSON.stringify(message)],
    { stdio: 'inherit', shell: true }
  );
  if (res.status !== 0) {
    process.exit(res.status || 1);
  }
}
