# README pictures

`pnpm readme-images` makes the pictures in the README, light and dark, and the picture a link to the
website shows in chats (`website/public/og.png`). It needs Chrome or Edge and Python with Pillow.

The demo GIF runs the real `@clonaar/tools` code, in memory, with nothing staged:

- Arun, Sam and Lena's assistants each call `save_memories`, and the real privacy filter places every
  fact. The picture shows whatever it decided.
- Ravi's assistant calls `ask_about_people` for each of his two questions, and the filter picks the
  shared facts that bear on it.
- The reply is written by a model from exactly what the tool returned and the rules that came with it.

Every model decision is kept in `verdicts.json` and `replies.json`, so a rebuild asks no model and
comes out the same; delete them to have everything decided again. `CLONAAR_DEMO_PROVIDER=anthropic`
uses `claude-haiku-5-5` (under a cent a build); `ollama` uses a free local model, but a small one
places and picks facts too poorly for the picture. `CLONAAR_DEMO_MODEL` picks another model.
