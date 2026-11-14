import { useCallback, useEffect, useRef, useState } from "react";

import {
  askQuestion,
  downloadReport,
  getConversationMessages,
  getConversations,
  getDataset,
  uploadDataset,
  type Conversation,
  type Dataset,
  type ModelState,
  type ModelStatus,
} from "./api/client";
import FileUpload, { type FileUploadHandle } from "./components/FileUpload";
import ModelPanel from "./components/model/ModelPanel";
import Sidebar, { type View } from "./components/Sidebar";
import { ToastViewport, useToasts } from "./components/Toasts";
import Topbar from "./components/Topbar";
import ChatView, { type ChatMessage } from "./components/views/ChatView";
import DataView from "./components/views/DataView";
import OverviewView from "./components/views/OverviewView";
import QualityView from "./components/views/QualityView";
import WelcomeView from "./components/views/WelcomeView";
import { Skeleton } from "./components/ui";
import { useModelStatus } from "./hooks/useModelStatus";
import { useTheme } from "./hooks/useTheme";

const DATASET_KEY = "ai-data-analyst:dataset-id";

const TITLES: Record<View, string> = {
  overview: "Overview",
  chat: "Ask AI",
  data: "Data explorer",
  quality: "Data quality",
};

function readStoredId(): string | null {
  try {
    return sessionStorage.getItem(DATASET_KEY);
  } catch {
    return null;
  }
}

function storeId(id: string | null) {
  try {
    if (id) sessionStorage.setItem(DATASET_KEY, id);
    else sessionStorage.removeItem(DATASET_KEY);
  } catch {
    // storage unavailable; the dataset just won't survive a refresh
  }
}

export default function App() {
  const { theme, cycle } = useTheme();
  const { toasts, push, dismiss } = useToasts();

  const onModelTransition = useCallback(
    (from: ModelState | null, to: ModelStatus) => {
      if (from === null) return; // initial load, not a change
      if (to.state === "ready") push({ tone: "success", title: "Model ready", description: `${to.model} is loaded and ready.` });
      else if (to.state === "offline") push({ tone: "error", title: "AI service offline", description: "Ollama is not reachable." });
      else if (to.state === "error") push({ tone: "error", title: "Model error", description: to.message });
      else if (to.state === "not_installed") push({ tone: "info", title: "Model not installed", description: `Download ${to.model} to continue.` });
    },
    [push],
  );
  const model = useModelStatus(onModelTransition);

  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [restoring, setRestoring] = useState(() => !!readStoredId());
  const [view, setView] = useState<View>("overview");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [modelPanel, setModelPanel] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const uploadRef = useRef<FileUploadHandle>(null);

  // Restore the dataset after a page refresh
  useEffect(() => {
    const id = readStoredId();
    if (!id) return;
    getDataset(id)
      .then(setDataset)
      .catch(() => storeId(null))
      .finally(() => setRestoring(false));
  }, []);

  useEffect(() => {
    if (!dataset) return;
    getConversations(dataset.id).then(setConversations).catch(() => setConversations([]));
  }, [dataset?.id]);

  async function handleFile(file: File) {
    setUploading(true);
    setUploadError(null);
    try {
      const result = await uploadDataset(file);
      setDataset(result);
      setMessages([]);
      setConversationId(undefined);
      setConversations([]);
      setView("overview");
      storeId(result.id);
      push({ tone: "success", title: "Dataset ready", description: `${result.filename} · ${result.profile.rows.toLocaleString()} rows profiled` });
    } catch (error) {
      const message = (error as Error).message;
      setUploadError(message);
      push({ tone: "error", title: "Upload failed", description: message });
    } finally {
      setUploading(false);
    }
  }

  async function selectConversation(id: string | undefined) {
    if (!dataset || !id) {
      setConversationId(undefined);
      setMessages([]);
      return;
    }
    try {
      const restored = await getConversationMessages(dataset.id, id);
      setConversationId(id);
      setMessages(restored.map((message) => ({ role: message.role, content: message.content, result: message.result })));
    } catch (error) {
      push({ tone: "error", title: "Could not open conversation", description: (error as Error).message });
    }
  }

  async function handleSend(question: string) {
    if (!dataset || sending) return;
    setView("chat");
    setMessages((prev) => [...prev, { role: "user", content: question }]);
    setSending(true);
    try {
      const result = await askQuestion(dataset.id, question, conversationId);
      setConversationId(result.conversation_id);
      getConversations(dataset.id).then(setConversations).catch(() => undefined);
      setMessages((prev) => [...prev, { role: "assistant", content: result.message, result }]);
    } catch (error) {
      setMessages((prev) => [...prev, { role: "error", content: (error as Error).message, question }]);
    } finally {
      setSending(false);
    }
  }

  async function handleReport() {
    if (!dataset) return;
    setReporting(true);
    try {
      await downloadReport(dataset.id, conversationId);
      push({ tone: "success", title: "Report downloaded", description: conversationId ? "Includes this conversation." : "Dataset profile report." });
    } catch (error) {
      push({ tone: "error", title: "Report failed", description: (error as Error).message });
    } finally {
      setReporting(false);
    }
  }

  const activeView: View = dataset ? view : "overview";

  return (
    <div className="flex h-full overflow-hidden">
      <Sidebar
        view={activeView}
        onView={setView}
        hasDataset={!!dataset}
        filename={dataset?.filename ?? null}
        conversations={conversations}
        conversationId={conversationId}
        onSelectConversation={selectConversation}
        onUpload={() => uploadRef.current?.open()}
        model={model}
        onOpenModel={() => setModelPanel(true)}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          title={dataset ? TITLES[activeView] : "Get started"}
          dataset={dataset}
          model={model}
          onOpenModel={() => setModelPanel(true)}
          onMenu={() => setSidebarOpen(true)}
          onReport={handleReport}
          reporting={reporting}
          theme={theme}
          onTheme={cycle}
        />

        {dataset && activeView === "chat" ? (
          <main className="min-h-0 flex-1">
            <ChatView
              dataset={dataset}
              messages={messages}
              sending={sending}
              onSend={handleSend}
              model={model}
              onOpenModel={() => setModelPanel(true)}
              draft={draft}
              onDraft={setDraft}
            />
          </main>
        ) : (
          <main className="min-h-0 flex-1 overflow-y-auto">
            {restoring ? (
              <div className="mx-auto max-w-6xl space-y-4 px-4 py-8 sm:px-8">
                <Skeleton className="h-8 w-64" />
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  {[0, 1, 2, 3].map((item) => <Skeleton key={item} className="h-28 rounded-2xl" />)}
                </div>
                <Skeleton className="h-72 rounded-2xl" />
              </div>
            ) : !dataset ? (
              <WelcomeView onFile={handleFile} uploading={uploading} error={uploadError} />
            ) : (
              <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
                {activeView === "overview" && (
                  <OverviewView
                    dataset={dataset}
                    onAsk={(question) => (question ? handleSend(question) : setView("chat"))}
                    onViewData={() => setView("data")}
                  />
                )}
                {activeView === "data" && <DataView dataset={dataset} />}
                {activeView === "quality" && <QualityView dataset={dataset} />}
              </div>
            )}
          </main>
        )}
      </div>

      <FileUpload ref={uploadRef} variant="hidden" onFile={handleFile} uploading={uploading} error={null} />
      <ModelPanel open={modelPanel} onClose={() => setModelPanel(false)} controller={model} />
      <ToastViewport toasts={toasts} onDismiss={dismiss} />
    </div>
  );
}
