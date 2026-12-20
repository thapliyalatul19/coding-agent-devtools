// Stop: keeps Claude working with decision "block".
process.stdin.resume();
process.stdin.on('end', () => {
  process.stdout.write(JSON.stringify({ decision: 'block', reason: 'Run the tests before you finish.' }));
});
