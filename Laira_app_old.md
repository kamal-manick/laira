
### Installation and Configuration

```bash
npm create vite@latest laira -- --yes --template react-ts
cd laira
npm install
npm install @mlc-ai/web-llm
npm install vite-plugin-singlefile --save-dev
```

`vite.config.ts`

```ts
import { readFileSync } from "node:fs";
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteSingleFile } from "vite-plugin-singlefile";

// Replaces the favicon's file path in index.html with a data URI, so no separate icon file is needed.
function inlineFavicon(): Plugin {
  const src = "/src/assets/icon.png";
  return {
    name: "inline-favicon",
    transformIndexHtml: {
      order: "pre",
      handler: (html) =>
        html.replace(
          'href="' + src + '"',
          'href="data:image/png;base64,' + readFileSync("." + src).toString("base64") + '"'
        ),
    },
  };
}

// Builds dist/index.html with all JS, CSS and the icon inlined, so it runs from file:// with no server.
export default defineConfig({
  base: "./",
  plugins: [react(), inlineFavicon(), viteSingleFile()],
  build: {
    target: "es2020",
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    chunkSizeWarningLimit: 100_000,
  },
});
```

`index.html`

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/png" href="/src/assets/icon.png" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>LAIRA</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```


### App Code

`src/App.tsx`

```ts
import { useState, useRef, useEffect } from "react";
import { CreateMLCEngine, MLCEngine, type ChatCompletionMessageParam } from "@mlc-ai/web-llm";
import "./App.css";

// Small, fast model for quick testing. Swap with any ID from prebuiltAppConfig.model_list
const SELECTED_MODEL = "Llama-3.2-1B-Instruct-q4f16_1-MLC";

export default function App() {
  const [engine, setEngine] = useState<MLCEngine | null>(null);
  const [status, setStatus] = useState<string>("Model not loaded.");
  const [loading, setLoading] = useState<boolean>(false);
  const [generating, setGenerating] = useState<boolean>(false);
  const [input, setInput] = useState<string>("");
  const [messages, setMessages] = useState<ChatCompletionMessageParam[]>([
    { role: "system", content: "You are a helpful, concise AI assistant." },
  ]);

  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const initEngine = async () => {
    if (!("gpu" in navigator)) {
      setStatus("Error: WebGPU is not supported in this browser.");
      return;
    }

    setLoading(true);
    setStatus("Initializing WebLLM engine...");

    try {
      const mlcEngine = await CreateMLCEngine(SELECTED_MODEL, {
        initProgressCallback: (report) => {
          setStatus(report.text);
        },
      });
      setEngine(mlcEngine);
      setStatus(`Ready! Loaded ${SELECTED_MODEL}`);
    } catch (err) {
      setStatus(`Failed to load model: ${String(err)}`);
    } finally {
      setLoading(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!engine || !input.trim() || generating) return;

    const userMessage: ChatCompletionMessageParam = { role: "user", content: input.trim() };
    const updatedMessages = [...messages, userMessage];

    setMessages([...updatedMessages, { role: "assistant", content: "" }]);
    setInput("");
    setGenerating(true);

    try {
      const chunks = await engine.chat.completions.create({
        messages: updatedMessages,
        stream: true,
        temperature: 0.7,
      });

      let assistantReply = "";
      for await (const chunk of chunks) {
        const delta = chunk.choices[0]?.delta?.content || "";
        assistantReply += delta;

        setMessages((prev) => {
          const copy = [...prev];
          copy[copy.length - 1] = { role: "assistant", content: assistantReply };
          return copy;
        });
      }
    } catch (err) {
      setStatus(`Inference error: ${String(err)}`);
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="container">
      <header className="header">
        <h1>WebLLM + WebGPU Chat</h1>
        <p className="status">{status}</p>
        {!engine && (
          <button onClick={initEngine} disabled={loading} className="load-btn">
            {loading ? "Downloading & Compiling..." : `Load Model (${SELECTED_MODEL})`}
          </button>
        )}
      </header>

      <main className="chat-box">
        {messages
          .filter((m) => m.role !== "system")
          .map((msg, idx) => (
            <div key={idx} className={`message ${msg.role}`}>
              <strong>{msg.role === "user" ? "You" : "AI"}:</strong>
              <p>{typeof msg.content === "string" ? msg.content : ""}</p>
            </div>
          ))}
        <div ref={chatEndRef} />
      </main>

      <form onSubmit={handleSend} className="input-form">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={engine ? "Ask anything..." : "Load the model first..."}
          disabled={!engine || generating}
        />
        <button type="submit" disabled={!engine || generating || !input.trim()}>
          {generating ? "..." : "Send"}
        </button>
      </form>
    </div>
  );
}
```

`src/App.css`

```css
* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  font-family: system-ui, -apple-system, sans-serif;
  background-color: #121212;
  color: #e0e0e0;
}

.container {
  max-width: 800px;
  height: 100vh;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  padding: 1rem;
  gap: 1rem;
}

.header {
  border-bottom: 1px solid #333;
  padding-bottom: 1rem;
}

.header h1 {
  font-size: 1.5rem;
  margin-bottom: 0.4rem;
}

.status {
  font-size: 0.85rem;
  color: #aaa;
  margin-bottom: 0.75rem;
}

.load-btn {
  padding: 0.6rem 1.2rem;
  background: #2563eb;
  color: #fff;
  border: none;
  border-radius: 6px;
  cursor: pointer;
  font-weight: 600;
}

.load-btn:disabled {
  background: #4b5563;
  cursor: not-allowed;
}

.chat-box {
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding-right: 0.5rem;
}

.message {
  padding: 0.75rem 1rem;
  border-radius: 8px;
  line-height: 1.5;
  white-space: pre-wrap;
}

.message.user {
  background: #1e3a8a;
  align-self: flex-end;
  max-width: 80%;
}

.message.assistant {
  background: #1f2937;
  align-self: flex-start;
  max-width: 85%;
}

.input-form {
  display: flex;
  gap: 0.5rem;
}

.input-form input {
  flex: 1;
  padding: 0.75rem;
  border-radius: 6px;
  border: 1px solid #333;
  background: #1e1e1e;
  color: #fff;
  font-size: 1rem;
}

.input-form button {
  padding: 0.75rem 1.5rem;
  background: #10b981;
  color: #fff;
  border: none;
  border-radius: 6px;
  font-weight: 600;
  cursor: pointer;
}

.input-form button:disabled {
  background: #374151;
  cursor: not-allowed;
}
```

### Build

```bash
npm run build
mv dist/index.html dist/Laira.html
```

`dist/Start_Laira.cmd`

```bat
@echo off
start "" msedge --app="file:///%~dp0Laira.html" --start-maximized --user-data-dir="%LOCALAPPDATA%\LAIRA-Profile"

REM Wait for the window to appear
timeout /t 3 >nul

powershell -NoProfile -Command "$sig='[DllImport(\"user32.dll\")] public static extern bool ShowWindow(IntPtr h,int n);'; $w=Add-Type -MemberDefinition $sig -Name W -Namespace N -PassThru; $p=Get-Process msedge -ErrorAction SilentlyContinue | Where-Object {$_.MainWindowTitle -like '*LAIRA*'} | Select-Object -First 1; if($p){[void]$w::ShowWindow($p.MainWindowHandle,3)}"

exit
```