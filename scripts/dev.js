import concurrently from 'concurrently';

if (process.argv.includes('--share')) process.env.AUTO_SHARE = '1';

const { result } = concurrently([
  { command: 'npm run server', name: 'SERVER', prefixColor: 'cyan' },
  { command: 'npm run client', name: 'CLIENT', prefixColor: 'magenta' },
], {
  killOthersOn: ['success', 'failure'],
  killTimeout: 2000,
});

try {
  await result;
} catch {
  process.exitCode = 1;
}
