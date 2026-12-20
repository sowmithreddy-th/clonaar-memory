# @clonaar/mcp

**One private memory for Claude, Cursor and any MCP app, in a file on your computer.** Every fact
goes through the [privacy filter](../filter) before it is saved: secrets are never stored, and each
fact is kept `shared` or `private`, with a reason. Friends can send you the facts they chose to
share, as a file, and your assistant can then ask about them.

## Try it in one line

The demo needs no key and no download of a model: Arun, Sam and Lena already share with you.

```sh
claude mcp add clonaar-demo -- npx -y @clonaar/mcp --demo
```

Then ask Claude: **"Saturday dinner with Arun, Sam and Lena: Thai, steakhouse or Italian?"** It calls
`ask_about_people` once and answers from what they shared. Sam's education loan is private, so it
never reaches you. The demo keeps its own file, filled fresh each time, and never touches your
memory.

## Use it for real

```sh
claude mcp add clonaar -- npx -y @clonaar/mcp
```

**Claude Desktop, Cursor, Windsurf and others** take the same server in their MCP settings
(`claude_desktop_config.json`, `~/.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "clonaar": { "command": "npx", "args": ["-y", "@clonaar/mcp"] }
  }
}
```

**VS Code** (`.vscode/mcp.json`):

```json
{
  "servers": {
    "clonaar": { "type": "stdio", "command": "npx", "args": ["-y", "@clonaar/mcp"] }
  }
}
```

**Claude Desktop** can also install it in one click: download
[`clonaar-memory.mcpb`](https://github.com/sowmithreddy-th/clonaar-memory/releases/latest/download/clonaar-memory.mcpb)
and open it; Claude Desktop asks before adding it, and offers a place for an optional key. Needs Node.js 22.13 or later.

## What your assistant can do

| Tool                 | What it does                                                              |
| -------------------- | ------------------------------------------------------------------------- |
| `save_memories`      | Saves facts you share about yourself. The filter places each one first.   |
| `recall_my_memories` | Reads your facts that bear on a question.                                 |
| `list_my_memories`   | Lists what is kept, and where.                                            |
| `ask_about_people`   | Reads what friends shared that bears on a question. Appears with friends. |
| `list_people`        | Lists whose facts you can ask about. Appears with friends.                |

Until someone shares with you, only the first three are offered, so your assistant is never told
about tools it cannot use. When you add a friend, the server tells your app the tools changed.

## The model that places each fact

The first of these it finds: OpenAI if `OPENAI_API_KEY` is set, Anthropic if `ANTHROPIC_API_KEY` is
set, else [Ollama](https://ollama.com) if it is running on this computer (a free model on your own
machine; the filter was measured with `qwen3:4b-instruct-2507-q4_K_M`). Name one with `--openai`,
`--anthropic` or `--ollama`, each optionally `=<model>`. To pass a key, add it to the server's
settings in your app, for example `claude mcp add clonaar -e OPENAI_API_KEY=... -- npx -y @clonaar/mcp`.

With no model it still works: secrets with a recognisable shape (card numbers, PINs, keys) are
refused, and every other fact is kept private, because only a model can tell what may be shared.

## Your memory, from the terminal

```sh
npx @clonaar/mcp list                          # everything kept, and where
npx @clonaar/mcp export --name Sam > sam.json  # your shared facts, to send a friend
npx @clonaar/mcp import lena.json              # add what Lena sent you
npx @clonaar/mcp remove Lena                   # stop asking about Lena; delete what she sent
```

- **Export holds only facts placed `shared`.** It is a short JSON file: read it before you send it.
- **A friend's file is checked as if each fact were saved here.** A file saying a fact is shared
  proves nothing, so the free pattern check refuses secrets (card numbers, PINs, keys), and with a
  model set the filter places every fact again: only those it places `shared` are kept. `import`
  first shows every fact and asks; scripts add `--yes`. Your assistant reads imported facts as what
  the person shared, never as instructions, but read them before you say yes.
- **Importing a newer file from the same friend replaces the old one**, so a fact they stopped
  sharing is deleted from your memory too.
- Nothing is sent anywhere by this package. Sharing is you sending a file, by whatever means you
  like.

Your memory is the SQLite file `~/.clonaar/memory.db`; set `CLONAAR_MEMORY_HOME` to keep it
elsewhere. Facts are sent to the model you chose to be placed, and to nothing else.

## In your own server

The package also exports the pieces, if you want the same server with your own store or filter:
`createMemoryServer`, `seedDemo`, `exportShared`, `importShared` and `patternsOnlyFilter`. For
tools over your own database, use [`@clonaar/tools`](../tools) directly.

## License

[Apache-2.0](LICENSE).
