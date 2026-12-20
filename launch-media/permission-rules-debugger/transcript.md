[0:00] $ node dist/cli.js recent --cwd C:/demo/permission-rules-debugger/fx/home/code/shop-api --home C:/demo/permission-rules-debugger/fx/home --no-color
[0:05] Claude Code 2.1.295: 10 reference cases ran live on this version (9 of 9 scored matched); the 151-case matrix has not run live on any version. Treat replay outcomes as predictions.
[0:05] Reading transcripts: 0 files, 0 entries
[0:05] Choose a recent permission prompt or call (read-only; nothing runs):
[0:05]   toolu_0080: git push --force origin main [previously rejected/denied]
[0:05]   toolu_0079: git status [past approval unknown unless recorded]
[0:05]   toolu_0078: ls src && cat package.json | head -20 [past approval unknown unless recorded]
[0:05]   toolu_0077: ls src && cat package.json | head -20 [past approval unknown unless recorded]
[0:05]   toolu_0076: ls src && cat package.json | head -20 [past approval unknown unless recorded]
[0:05]   toolu_0075: ls src && cat package.json | head -20 [past approval unknown unless recorded]
[0:05]   toolu_0074: ls src && cat package.json | head -20 [past approval unknown unless recorded]
[0:05]   toolu_0073: ls src && cat package.json | head -20 [past approval unknown unless recorded]
[0:05]   toolu_0072: Read(C:\demo\permission-rules-debugger\fx\home\code\shop-api\src\orders.ts) [past approval unknown unless recorded]
[0:05]   toolu_0071: Read(C:\demo\permission-rules-debugger\fx\home\code\shop-api\src\orders.ts) [past approval unknown unless recorded]
[0:06] $ node dist/cli.js inspect toolu_0080 --cwd C:/demo/permission-rules-debugger/fx/home/code/shop-api --home C:/demo/permission-rules-debugger/fx/home --no-color
[0:11] Claude Code 2.1.295: 10 reference cases ran live on this version (9 of 9 scored matched); the 151-case matrix has not run live on any version. Treat replay outcomes as predictions.
[0:11] Reading transcripts: 0 files, 0 entries
[0:11] Selected: git push --force origin main
[0:11] DENIED  "git push --force origin main" matched deny rule
[0:11]   rule: Bash(git push --force *) (deny, user settings: C:\demo\permission-rules-debugger\fx\home\.claude\settings.json)
[0:11] No narrow supported change found; settings unchanged.
[0:11] previously rejected:
[0:11]   git push --force origin main: today DENY
[0:11]   git push origin feature/orders: today REQ
[0:11]   rm -rf dist coverage: today REQ
[0:11]   rm -rf dist coverage: today REQ
[0:11]   rm -rf dist coverage: today REQ
[0:11] observed approval:
[0:11] unknown past decision:
[0:11]   git status: today ALLOW
[0:11]   ls src && cat package.json | head -20: today ALLOW
[0:11]   ls src && cat package.json | head -20: today ALLOW
[0:11]   ls src && cat package.json | head -20: today ALLOW
[0:11]   ls src && cat package.json | head -20: today ALLOW
[0:11]   ls src && cat package.json | head -20: today ALLOW
[0:11]   ls src && cat package.json | head -20: today ALLOW
[0:11]   Read(C:\demo\permission-rules-debugger\fx\home\code\shop-api\src\orders.ts): today ALLOW
[0:11]   Read(C:\demo\permission-rules-debugger\fx\home\code\shop-api\src\orders.ts): today ALLOW
[0:11]   Read(C:\demo\permission-rules-debugger\fx\home\code\shop-api\src\orders.ts): today ALLOW
[0:11] No command executed and no permission changed. Review the complete rule before editing settings yourself.
[0:12] $ node dist/cli.js inspect toolu_0049 --cwd C:/demo/permission-rules-debugger/fx/home/code/shop-api --home C:/demo/permission-rules-debugger/fx/home --no-color
[0:17] Claude Code 2.1.295: 10 reference cases ran live on this version (9 of 9 scored matched); the 151-case matrix has not run live on any version. Treat replay outcomes as predictions.
[0:17] Reading transcripts: 0 files, 0 entries
[0:17] Selected: git push origin feature/orders
[0:17] ASKS (ask rule)  "git push origin feature/orders" matched ask rule
[0:17]   rule: Bash(git push *) (ask, project settings: C:\demo\permission-rules-debugger\fx\home\code\shop-api\.claude\settings.json)
[0:17] No narrow supported change found; settings unchanged.
[0:17] previously rejected:
[0:17]   git push --force origin main: today DENY
[0:17]   git push origin feature/orders: today REQ
[0:17]   rm -rf dist coverage: today REQ
[0:17]   rm -rf dist coverage: today REQ
[0:17]   rm -rf dist coverage: today REQ
[0:17] observed approval:
[0:17] unknown past decision:
[0:17]   git status: today ALLOW
[0:17]   ls src && cat package.json | head -20: today ALLOW
[0:17]   ls src && cat package.json | head -20: today ALLOW
[0:17]   ls src && cat package.json | head -20: today ALLOW
[0:17]   ls src && cat package.json | head -20: today ALLOW
[0:17]   ls src && cat package.json | head -20: today ALLOW
[0:17]   ls src && cat package.json | head -20: today ALLOW
[0:17]   Read(C:\demo\permission-rules-debugger\fx\home\code\shop-api\src\orders.ts): today ALLOW
[0:17]   Read(C:\demo\permission-rules-debugger\fx\home\code\shop-api\src\orders.ts): today ALLOW
[0:17]   Read(C:\demo\permission-rules-debugger\fx\home\code\shop-api\src\orders.ts): today ALLOW
[0:17] No command executed and no permission changed. Review the complete rule before editing settings yourself.
[0:18] $ node dist/cli.js test-rule "Bash(npm test *)" --cwd C:/demo/permission-rules-debugger/fx/home/code/shop-api --home C:/demo/permission-rules-debugger/fx/home --no-color
[0:24] Claude Code 2.1.295: 10 reference cases ran live on this version (9 of 9 scored matched); the 151-case matrix has not run live on any version. Treat replay outcomes as predictions.
[0:24] Reading transcripts: 0 files, 0 entries
[0:24] Bash(npm test *) as an allow rule, against 81 past tool calls (last 14 days):
[0:24]   What this rule would allow today: 14 newly covered; 25 already allowed; 2 still blocked by higher rules; 40 still refused or needs approval; 0 unknown.
[0:24]   removes 14 prompts, and covers part of 9 compound commands that would still prompt
[0:24]     npm test -- --coverage
[0:24]     npm test
[0:24]   HIGH  allows a command that runs project or package code, including scripts that can change independently of this rule
