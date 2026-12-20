// Crashes: an uncaught error makes node exit 1, which does NOT block anything.
process.stdin.resume();
process.stdin.on('end', () => {
  const cfg = undefined;
  console.log(cfg.rules.length);
});
