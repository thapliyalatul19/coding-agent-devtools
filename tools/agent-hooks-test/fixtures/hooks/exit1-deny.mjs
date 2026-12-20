// A common mistake: "blocking" with exit 1. Claude Code lets the call through.
process.stdin.resume();
process.stdin.on('end', () => {
  process.stderr.write('Not allowed!\n');
  process.exit(1);
});
