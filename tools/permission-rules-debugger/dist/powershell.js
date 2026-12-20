/** Conservative lexical analysis only. This never executes a PowerShell expression. */
const ALIASES = {
    gci: 'Get-ChildItem', dir: 'Get-ChildItem', ls: 'Get-ChildItem',
    gc: 'Get-Content', cat: 'Get-Content', type: 'Get-Content',
    rm: 'Remove-Item', del: 'Remove-Item', erase: 'Remove-Item', ri: 'Remove-Item',
    ni: 'New-Item', cp: 'Copy-Item', copy: 'Copy-Item', mv: 'Move-Item', move: 'Move-Item',
    cd: 'Set-Location', sl: 'Set-Location', pwd: 'Get-Location', gl: 'Get-Location',
    echo: 'Write-Output', write: 'Write-Output', iex: 'Invoke-Expression',
    iwr: 'Invoke-WebRequest', irm: 'Invoke-RestMethod', saps: 'Start-Process', start: 'Start-Process',
};
const CANONICAL = Object.fromEntries(Object.values(ALIASES).map(name => [name.toLowerCase(), name]));
export function normalizePowerShell(command) {
    return command.trim().replace(/^([^\s]+)(.*)$/s, (_, head, rest) => (ALIASES[head.toLowerCase()] ?? CANONICAL[head.toLowerCase()] ?? head) + rest);
}
export function analyzePowerShell(command) {
    const commands = [];
    let part = '';
    let quote = '';
    let opaque = false;
    for (let i = 0; i < command.length; i++) {
        const c = command[i];
        if (c === '`' && quote !== "'") {
            const escaped = command[++i] ?? '';
            // Only a literal escaped dollar in an expandable string is understood here.
            if (!(quote === '"' && escaped === '$'))
                opaque = true;
            part += c + escaped;
            continue;
        }
        if (quote) {
            if (quote === '"' && c === '$')
                opaque = true;
            if (c === quote) {
                if (command[i + 1] === quote) {
                    part += c + command[++i];
                    continue;
                }
                quote = '';
            }
            part += c;
            continue;
        }
        if (c === '"' || c === "'") {
            quote = c;
            part += c;
            continue;
        }
        if ('{}&$()<>'.includes(c))
            opaque = true;
        if (c === ';' || c === '|' || c === '\n' || c === '\r') {
            if (part.trim())
                commands.push(normalizePowerShell(part));
            part = '';
        }
        else
            part += c;
    }
    if (part.trim())
        commands.push(normalizePowerShell(part));
    if (quote || commands.some(c => /^(Invoke-Expression|Start-Process)\b/i.test(c)))
        opaque = true;
    return { commands, opaque };
}
