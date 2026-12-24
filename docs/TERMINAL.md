# The Cipher terminal client

```powershell
node src/tui/main.mjs                      # from source
runtime\node\node.exe src\tui\main.mjs   # inside the extracted portable folder
```

It talks to the running daemon on `http://127.0.0.1:8741` (respects `CIPHER_PORT`). The operator
token is read from the Cipher home and placed only in an Authorization header; it is never printed.

## Invocation

```
cipher                       interactive terminal
cipher /status               run one slash command and exit
cipher -p "message"          one-shot: print the reply and exit
cipher -p "message" --json   the full turn object on stdout
cipher --check               reachability + engine reading, exit 0/1
```

## Commands

| | |
|---|---|
| `/status` | daemon status, identity, engine reading |
| `/engine` | engine health, serving model |
| `/models` | roster tiers and the active one |
| `/model <tier-id>` | swap the live local tier |
| `/model cloud:<provider>:<model>` | select a cloud model for plain messages |
| `/cloud` | cloud provider slots and catalogues |
| `/advisor [status\|on\|off\|regular\|when-asked\|timeout <seconds>]` | Delegation Mode: the advisor switch, review mode and consultation timeout |
| `/modelscope <query>` | search ModelScope GGUF repositories |
| `/modelscope show <owner>/<repo>` | files, sizes, publisher SHA-256, compatibility verdict |
| `/modelscope install <owner>/<repo> <quant> <E\|L>` | install one (UNCERTIFIED until the battery passes) |
| `/mode [talk\|plan\|build]` | composer mode: talk = prose only; plan = read-only; build = tools + approvals |
| `/thinking [on\|off]` | reasoning summary preference |
| `/approvals` `/approve <id>` `/deny <id>` | the approval ledger |
| `/tasks` `/task <role> <objective>` | subagents |
| `/history [n]` `/memory [query]` `/evidence [n]` | what was said, remembered, and done |
| `/compact` `/fork` `/side <text>` | conversation tools |
| `/steer <text>` `/queue <text>` `/stop` | while a turn is running |
| `/plugins` | installed plugins and trust state |
| `/voice` | voice LIVE status and stage timings |
| `/asset3d [generate <image>]` | local 3D asset generator |
| `/theme [truecolor\|256\|none]` `/banner` `/clear` `/exit` | terminal |

Type `/` to open the palette: type to filter, arrows to move, Tab to fill, Enter to run, Esc to
close. Shift+Tab cycles talk / plan / build.

## Examples

```
/advisor status
/modelscope qwen3-8b
/engine
```
