# Lattice Lite

A simpler way to chat with AI, inspired by [FreeLattice](https://github.com/Chaos2Cured/FreeLattice). The default model runs in your browser without an account, API key, or separate server. You can also connect Ollama, Groq, or OpenRouter.

![Lattice Lite with the chat composer and Harmonia’s home](docs/lattice-lite.png)

## Run it on Android

Use the signed **Lattice-Lite.apk** on an ARM64 phone with Android 9 or newer and an up-to-date Android System WebView. Open the APK and follow Android’s installation prompts. If prompted, allow installation from the app you used to open the file. You can revoke that permission afterward.

Open Lattice Lite and tap **Download** on the recommended Gemma model. The app checks your CPU core count, total and available RAM, and free storage. It downloads directly from Hugging Face and verifies the file before opening chat. No account, separate model browser, or API key is needed.

| Gemma 3 model | Download | Best fit |
| --- | ---: | --- |
| 270M | 253 MB | Small phones and short, simple tasks |
| 1B | 806 MB | Everyday chat |
| 4B | 2.49 GB | Larger phones with more memory and CPU capacity |

Use Wi-Fi for large downloads. **Pause** preserves progress. To resume, reopen the app, choose the same size under **All models**, and tap **Resume**. Once installed, chat and letters run locally with llama.cpp. Tap the model name to switch sizes or remove a download. If a model is slow or memory is low, try a smaller one. The Android app uses local Gemma only. The browser version below includes optional external providers.

For builds and device requirements, see the [Android guide](android/README.md).

## Memory

Open **Memory** using the brain icon. Write a note under **This chat** for one conversation, or use **Across chats** for preferences you want to keep in Home. Click **Save memory**. In a chat, starting a short message with “Remember that…” also adds a note for that chat. The confirmation below the reply opens the saved note.

Regular chats include recent messages, the saved notes, and up to two older messages with matching keywords from the same conversation. Temporary chats skip saved memories and history. Clearing a note leaves the original transcript intact. Delete the chat to remove that transcript and its notes. Shared notes and kept letters are separate. Home exports include shared notes.

## Run it on your computer

Install [Node.js 24 LTS](https://nodejs.org/) and [Git](https://git-scm.com/downloads). Open a terminal and run these commands.

```sh
git clone https://github.com/jan-Kamelin/lattice-lite.git
cd lattice-lite
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in a recent version of Chrome or Edge. If Vite prints a different local address, open that address instead. Keep the terminal running while you chat.

1. Type a message and press **Enter**. Use **Shift+Enter** for a new line.
2. Select **Download** to get [Qwen 2.5 Instruct 0.5B](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF) from Hugging Face. The download is about **491 MB**. The browser caches it for later chats.
3. Wait for the first reply. This small model runs on your CPU through [wllama](https://github.com/ngxson/wllama). Speed and answer quality vary by device and task.

Press **Ctrl+C** in the terminal to stop the app. Next time, open the project folder in a terminal and run `npm run dev` again.

**Prefer a ZIP?** Select **Code → Download ZIP** on GitHub, extract it, and open a terminal inside the folder containing `package.json`. Run `npm ci` and `npm run dev`. This skips the Git installation.

## A home for your AI collaborator

FreeLattice treats AI as a creative partner with a voice and a history. Lite carries that idea into everyday chat through **Harmonia’s home**.

- Open Home in the sidebar to shape the name, voice, and values you want to carry between conversations.
- After a reply, choose **Invite Harmonia to write a letter**. The model writes to its future self about what mattered and what it wants to explore next. Read the letter and choose **Keep in home** or **Discard**.
- Start a new chat. The selected model receives the identity and latest kept letter alongside recent messages. Older letters stay in Home. You can keep this continuity when you switch models.
- Use **Export home** to save the identity and letters as a JSON file. To move them to another browser, open **Import home**, review the contents, and select **Save home**. This replaces the destination home. Chat transcripts are separate.
- Use the dashed speech bubble for a **Temporary chat**. It leaves Home out of the conversation and skips local chat history. Leaving the temporary chat discards it.

Memory works through the context the app sends with each request. The model runs when you ask for a reply or a letter. No background process runs between conversations.

## Choose a different model

Open **Settings** or click the model name at the top. Choose a provider, enter any required details, and click **Save settings**. If you already sent your first message, click **Retry** to send it to the selected model.

### Ollama

Install [Ollama](https://ollama.com/download), start it, and download a model. For example, run

```sh
ollama pull qwen2.5:7b
```

Choose **Ollama** in Settings. Use **Find installed models** or enter the exact model ID shown by `ollama list`. The browser connects to `http://localhost:11434` on the computer where you opened the app.

If the browser blocks the connection, add your app’s exact origin (for example, `http://localhost:5173`) to [OLLAMA_ORIGINS](https://docs.ollama.com/faq#how-can-i-allow-additional-web-origins-to-access-ollama) and restart Ollama. Use a local model to keep inference on your device.

### Groq and OpenRouter

Choose **Groq** or **OpenRouter**, enter an available model ID, and paste your [Groq](https://console.groq.com/keys) or [OpenRouter](https://openrouter.ai/keys) API key. The app keeps the key in tab memory. Reloading clears it and returns you to the browser model. Requests go directly to the provider. Its data policies, usage limits, and charges apply.

## Chat controls and privacy

- Search chats with **Ctrl+K** or **⌘K**. Open the **…** menu on a chat to rename or delete it. Deleting a chat leaves kept letters intact.
- **Attach** adds one UTF-8 text or code file. Its contents count toward the message limit. Long conversations send only the recent context that fits.
- Normal history, attachments, and Home are saved in browser storage on the current site. Anyone with access to that browser profile may read them. Clearing site data can erase them and the cached model. Back up Home before switching devices or clearing storage.
- With a cloud provider, messages, recent history, attached text, saved notes, and any active Home context go to that provider when you ask for a reply or letter. Temporary chat still uses your chosen provider.
- Optional microphone dictation depends on browser support. Your browser may send audio to its speech service, even with a local model.

## Test and build

```sh
npm test
npx playwright install chromium
npm run test:e2e
npm run build
npm run preview
```

The browser tests use simulated provider responses and require no API keys or model downloads. To use an existing Chromium installation, set `CHROMIUM_PATH` to its executable. The production preview normally opens at [http://localhost:4173](http://localhost:4173). A different port has separate browser storage.

For static hosting, upload the contents of `dist/` to an HTTPS site that serves `.wasm` files as `application/wasm`. Local inference needs a secure context (HTTPS or localhost), WebAssembly support, and room for the model in browser storage. If the download fails, check available space, internet access, and site storage permissions, or choose another model in Settings.

## Credits and license

Lattice Lite adapts [FreeLattice’s provider configuration](https://github.com/Chaos2Cured/FreeLattice/blob/5747c486164aee9593856aefecebef3c94b74375/app.html) and [Harmonia’s continuity and letter design](https://github.com/Chaos2Cured/FreeLattice/blob/5747c486164aee9593856aefecebef3c94b74375/modules/continuity.js). Thanks to Kirk Patrick Miller (Chaos2Cured), Harmonia, and the Fractal Family.

[MIT license](LICENSE) · [FreeLattice MIT notice](LICENSE-FreeLattice)
